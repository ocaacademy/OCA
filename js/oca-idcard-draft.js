/* OCA Shared Module: Private National ID / Passport Card Upload, Staff Signed Viewer & Local Auto-Draft Persistence (v688) */
(function (global) {
  'use strict';

  function _t(th, en, zh) {
    let lang = String(global._currentSystemLang || '').toLowerCase();
    if (!lang) {
      try { lang = String(localStorage.getItem('oca_student_lang') || localStorage.getItem('oca_lang') || 'th').toLowerCase(); } catch (_) { lang = 'th'; }
    }
    if (lang === 'en') return en || th;
    if (lang === 'zh') return zh || en || th;
    return th;
  }

  const IDB_NAME = 'oca_reg_draft_media_v1';
  const IDB_STORE = 'media_blobs';
  const BUCKET_ID_CARDS = 'student-id-cards';
  const MAX_BYTES = 5 * 1024 * 1024;
  const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

  function openMediaDb() {
    return new Promise((resolve, reject) => {
      if (typeof global.indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = global.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    });
  }

  async function saveMediaBlob(slotKey, blob, meta) {
    if (!slotKey || !blob) return false;
    try {
      const db = await openMediaDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put({ blob, meta: meta || {}, savedAt: Date.now() }, String(slotKey));
        tx.oncomplete = () => { try { db.close(); } catch (_) {} resolve(true); };
        tx.onerror = () => { try { db.close(); } catch (_) {} resolve(false); };
      });
    } catch (_) {
      return false;
    }
  }

  async function loadMediaBlob(slotKey) {
    if (!slotKey) return null;
    try {
      const db = await openMediaDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(String(slotKey));
        req.onsuccess = () => { try { db.close(); } catch (_) {} resolve(req.result || null); };
        req.onerror = () => { try { db.close(); } catch (_) {} resolve(null); };
      });
    } catch (_) {
      return null;
    }
  }

  async function deleteMediaBlob(slotKey) {
    if (!slotKey) return false;
    try {
      const db = await openMediaDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(String(slotKey));
        tx.oncomplete = () => { try { db.close(); } catch (_) {} resolve(true); };
        tx.onerror = () => { try { db.close(); } catch (_) {} resolve(false); };
      });
    } catch (_) {
      return false;
    }
  }

  async function clearMediaByPrefix(prefix) {
    const p = String(prefix || '');
    if (!p) return false;
    try {
      const db = await openMediaDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) return;
          if (String(cursor.key || '').startsWith(p)) cursor.delete();
          cursor.continue();
        };
        tx.oncomplete = () => { try { db.close(); } catch (_) {} resolve(true); };
        tx.onerror = () => { try { db.close(); } catch (_) {} resolve(false); };
      });
    } catch (_) {
      return false;
    }
  }

  function serializeDraftFields(rootEl) {
    const data = {};
    if (!rootEl || typeof rootEl.querySelectorAll !== 'function') return data;
    const nodes = rootEl.querySelectorAll('input, select, textarea');
    nodes.forEach((el) => {
      if (!el || !el.id) return;
      const tag = String(el.tagName || '').toUpperCase();
      const type = String(el.type || '').toLowerCase();
      if (tag === 'INPUT' && (type === 'password' || type === 'file' || type === 'hidden' || type === 'submit' || type === 'button')) return;
      if (el.readOnly || el.disabled) return;
      if (tag === 'INPUT' && (type === 'checkbox' || type === 'radio')) {
        data[el.id] = { t: 'bool', v: Boolean(el.checked) };
      } else {
        const v = el.value != null ? String(el.value) : '';
        if (v.length <= 2000) data[el.id] = { t: 'val', v };
      }
    });
    return data;
  }

  function shouldPersistDraftEntry(type) {
    const t = String(type || '').toLowerCase();
    return t !== 'password' && t !== 'file' && t !== 'hidden' && t !== 'submit' && t !== 'button';
  }

  function attachDraftPersistence(opts) {
    const o = opts || {};
    const storageKey = String(o.storageKey || '').trim();
    const formRootSelector = String(o.formRootSelector || '').trim();
    const mediaPrefix = String(o.mediaPrefix || storageKey || '').trim();
    if (!storageKey || !formRootSelector) return null;

    let saveTimer = null;
    const saveNow = () => {
      try {
        const root = document.querySelector(formRootSelector);
        if (!root) return;
        const fields = serializeDraftFields(root);
        if (Object.keys(fields).length === 0) return;
        localStorage.setItem(storageKey, JSON.stringify({ fields, savedAt: Date.now() }));
      } catch (_) {}
    };
    const scheduleSave = () => {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(saveNow, 250);
    };

    const restoreDraft = () => {
      try {
        const raw = localStorage.getItem(storageKey);
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        if (!parsed || !parsed.fields || typeof parsed.fields !== 'object') return false;
        const root = document.querySelector(formRootSelector);
        if (!root) return false;
        let restoredCount = 0;
        Object.keys(parsed.fields).forEach((id) => {
          const el = root.querySelector('#' + (global.CSS && global.CSS.escape ? global.CSS.escape(id) : id));
          const entry = parsed.fields[id];
          if (!el || !entry || !shouldPersistDraftEntry(el.type)) return;
          if (entry.t === 'bool') {
            if (Boolean(el.checked) !== Boolean(entry.v)) {
              el.checked = Boolean(entry.v);
              restoredCount++;
            }
          } else if (typeof entry.v === 'string' && entry.v !== '') {
            if (String(el.value || '') !== entry.v) {
              el.value = entry.v;
              restoredCount++;
            }
          }
        });
        if (restoredCount > 0 && typeof o.onRestoreBanner === 'function') {
          o.onRestoreBanner({ count: restoredCount, savedAt: parsed.savedAt || Date.now() });
        }
        return restoredCount > 0;
      } catch (_) {
        return false;
      }
    };

    const clearDraft = async () => {
      try { localStorage.removeItem(storageKey); } catch (_) {}
      if (mediaPrefix) await clearMediaByPrefix(mediaPrefix);
    };

    const root = document.querySelector(formRootSelector);
    if (root && !root.dataset.ocaDraftBound) {
      root.dataset.ocaDraftBound = '1';
      root.addEventListener('input', scheduleSave);
      root.addEventListener('change', scheduleSave);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') saveNow();
      });
      global.addEventListener('pagehide', saveNow);
    }

    return { saveNow, restoreDraft, clearDraft };
  }

  async function validateImageMagic(file) {
    if (!file || typeof file.slice !== 'function') return false;
    try {
      const buf = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      if (buf.length < 4) return false;
      const isJpeg = buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF;
      const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47;
      const isWebp = buf.length >= 12 && buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50;
      return isJpeg || isPng || isWebp;
    } catch (_) {
      return false;
    }
  }

  async function compressIdCardImage(fileOrBlob) {
    if (!fileOrBlob) throw new Error('No image selected');
    const url = URL.createObjectURL(fileOrBlob);
    try {
      const img = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error('Invalid image file'));
        im.src = url;
      });
      const natW = img.naturalWidth || img.width || 0;
      const natH = img.naturalHeight || img.height || 0;
      const longSide = Math.max(natW, natH);
      const shortSide = Math.min(natW, natH);
      if (shortSide < 240 || longSide < 360) {
        throw new Error(_t(
          'ภาพสำเนาบัตรความละเอียดต่ำเกินไป กรุณาถ่ายภาพบัตรประชาชนหรือพาสปอร์ตให้ชัดเจน',
          'ID copy resolution is too low. Please take a clearer photo of your ID card or passport.',
          '证件复印件分辨率过低，请重新拍摄清晰的身份证或护照照片。'
        ));
      }
      const aspect = shortSide > 0 ? (longSide / shortSide) : 0;
      if (aspect < 1.15 || aspect > 2.15) {
        throw new Error(_t(
          'สัดส่วนภาพไม่เหมือนบัตรประชาชนหรือพาสปอร์ต (กรุณาถ่ายเฉพาะตัวบัตรแนวนอน ไม่ใช่ภาพแคปหน้าจอเต็ม)',
          'Image aspect ratio does not match an ID card or passport. Please crop horizontally to the card.',
          '图片比例不符合身份证或护照标准（请横向仅拍摄证件本身，勿上传整屏截图）。'
        ));
      }
      const maxW = 1400;
      const scale = img.width > maxW ? (maxW / img.width) : 1;
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      try {
        const probeC = document.createElement('canvas');
        probeC.width = 24; probeC.height = 16;
        const pCtx = probeC.getContext('2d');
        pCtx.drawImage(canvas, 0, 0, 24, 16);
        const px = pCtx.getImageData(0, 0, 24, 16).data;
        let sum = 0, sumSq = 0, nPx = 24 * 16;
        for (let i = 0; i < px.length; i += 4) {
          const luma = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
          sum += luma; sumSq += luma * luma;
        }
        const mean = sum / nPx;
        const std = Math.sqrt(Math.max(0, (sumSq / nPx) - mean * mean));
        if (std < 12) {
          throw new Error(_t(
            'ภาพที่แนบไม่มีรายละเอียดของบัตรประชาชน (ภาพสีพื้น/มืดหรือสว่างล้วน) กรุณาถ่ายภาพบัตรจริง',
            'The attached image lacks ID card details (solid/dark/overexposed). Please photograph the actual card.',
            '所附图片缺乏证件细节（纯色/过暗/过曝），请拍摄真实证件。'
          ));
        }
      } catch (probeErr) {
        if (probeErr && probeErr.message && /(ไม่มีรายละเอียดของบัตร|lacks ID card details|缺乏证件细节)/.test(probeErr.message)) throw probeErr;
      }
      const outBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
      return outBlob || fileOrBlob;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  let _anonIdCardClient = null;
  function _getAnonStorageClient(fallbackSb) {
    if (_anonIdCardClient) return _anonIdCardClient;
    try {
      const cfg = (global.OcaSharedUtils && global.OcaSharedUtils.CONFIG) || {};
      const url = cfg.SUPABASE_URL || global.SUPABASE_URL || 'https://bapsvgjgexjhqnykilse.supabase.co';
      const key = cfg.SUPABASE_ANON_KEY || global.SUPABASE_ANON_KEY || 'sb_publishable_LLxdgD2RTMYpl8ygAK3v9w_vRAbqpWQ';
      if (url && key && global.supabase && typeof global.supabase.createClient === 'function') {
        _anonIdCardClient = global.supabase.createClient(url, key, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
        });
        return _anonIdCardClient;
      }
    } catch (err) {
      console.warn('[OcaIdCardDraft] anon client init warn:', err && err.message ? err.message : err);
    }
    return fallbackSb;
  }

  async function uploadIdCardCopy(sb, fileOrBlob, opts) {
    if (!sb || !sb.storage) throw new Error('Supabase storage client unavailable');
    if (!fileOrBlob) throw new Error(_t('กรุณาแนบไฟล์สำเนาบัตรประชาชน / พาสปอร์ต', 'Please attach an ID card or passport copy.', '请上传身份证或护照复印件。'));
    const fType = String(fileOrBlob.type || '').toLowerCase();
    if (fType && !ALLOWED_MIME.includes(fType) && fType !== 'image/jpg') {
      throw new Error(_t('รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WEBP เท่านั้น', 'Only JPG, PNG, or WEBP image files are supported.', '仅支持 JPG、PNG 或 WEBP 图片格式。'));
    }
    if (Number(fileOrBlob.size || 0) > MAX_BYTES) {
      throw new Error(_t('ไฟล์สำเนาบัตรประชาชนต้องมีขนาดไม่เกิน 5 MB', 'ID card copy must not exceed 5 MB.', '证件复印件文件大小不能超过 5 MB。'));
    }
    const okMagic = await validateImageMagic(fileOrBlob);
    if (!okMagic) {
      throw new Error(_t('ไฟล์ที่เลือกไม่ใช่รูปภาพที่ถูกต้อง', 'Selected file is not a valid image.', '所选文件不是有效的图片。'));
    }
    const compressed = await compressIdCardImage(fileOrBlob);
    const o = opts || {};
    const sidClean = String(o.studentId || '').replace(/[^0-9A-Za-z]/g, '').slice(0, 20);
    const rand = Math.random().toString(36).slice(2, 8);
    const mode = o.mode === 'anon' ? 'anon' : 'auth';
    const path = mode === 'anon'
      ? `idcard_reg_${Date.now()}_${rand}.jpg`
      : `idcard_${sidClean || 'stu'}_${Date.now()}_${rand}.jpg`;
    const targetClient = mode === 'anon' ? _getAnonStorageClient(sb) : sb;
    const { error } = await targetClient.storage.from(BUCKET_ID_CARDS).upload(path, compressed, {
      contentType: 'image/jpeg',
      upsert: mode !== 'anon'
    });
    if (error) throw error;
    return { path, bucket: BUCKET_ID_CARDS };
  }

  const _signedUrlCache = new Map();

  async function resolveIdCardStoragePath(sb, studentId) {
    const sid = String(studentId || '').trim();
    if (!sb || !sid) return '';
    try {
      const { data, error } = await sb.from('fee_settings').select('name').eq('key', 'student_id_card:' + sid).maybeSingle();
      if (!error && data && data.name) return String(data.name).trim();
    } catch (_) {}
    if (/^HSK/i.test(sid) || !/^\d{7}$/.test(sid)) {
      try {
        const { data: extRow, error: extErr } = await sb
          .from('hsk_external_registrations')
          .select('id_card_path')
          .eq('ref_code', sid.toUpperCase())
          .maybeSingle();
        if (!extErr && extRow && extRow.id_card_path) return String(extRow.id_card_path).trim();
      } catch (_) {}
    }
    return '';
  }

  async function getIdCardSignedUrl(sb, studentId, forceRefresh) {
    const sid = String(studentId || '').trim();
    if (!sb || !sid) return '';
    const cacheKey = sid.toUpperCase();
    const cached = _signedUrlCache.get(cacheKey);
    if (!forceRefresh && cached && (Date.now() - cached.ts) < 240000) return cached.url || '';
    try {
      const path = await resolveIdCardStoragePath(sb, sid);
      if (!path) {
        _signedUrlCache.set(cacheKey, { url: '', path: '', ts: Date.now() });
        return '';
      }
      const { data: signed, error: sErr } = await sb.storage.from(BUCKET_ID_CARDS).createSignedUrl(path, 300);
      if (sErr || !signed || !signed.signedUrl) return '';
      _signedUrlCache.set(cacheKey, { url: signed.signedUrl, path, ts: Date.now() });
      return signed.signedUrl;
    } catch (_) {
      return '';
    }
  }

  async function saveIdCardMetaKey(sb, studentId, storagePath) {
    const sid = String(studentId || '').trim();
    const path = String(storagePath || '').trim().slice(0, 95);
    if (!sb || !sid || !path) throw new Error('Invalid ID card metadata');
    const { error } = await sb.from('fee_settings').upsert([{
      key: 'student_id_card:' + sid,
      name: path,
      amount: 0,
      mode: 'ID_CARD',
      updated_at: new Date().toISOString()
    }], { onConflict: 'key' });
    if (error) throw error;
    _signedUrlCache.delete(sid.toUpperCase());
    return true;
  }

  async function hasIdCardCopy(sb, studentId) {
    const path = await resolveIdCardStoragePath(sb, studentId);
    return Boolean(path);
  }

  async function openIdCardSignedPreview(sb, studentId) {
    const sid = String(studentId || '').trim();
    const toast = typeof global.showToast === 'function' ? global.showToast : null;
    if (!sb || !sid) return false;
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    try {
      const url = await getIdCardSignedUrl(sb, sid, false);
      let modal = document.getElementById('modalOcaIdCardLightbox');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modalOcaIdCardLightbox';
        modal.className = 'oca-custom-modal-backdrop';
        modal.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.72);display:none;align-items:center;justify-content:center;padding:16px;';
        modal.addEventListener('click', (ev) => {
          if (ev.target === modal) modal.style.display = 'none';
        });
        document.body.appendChild(modal);
      }
      const inpId = 'inpLightboxIdCardUpload';
      const bodyHtml = url
        ? `<div style="text-align:center;margin-bottom:14px;">
            <img src="${esc(url)}" alt="ID Card ${esc(sid)}" style="max-width:100%;max-height:66vh;border-radius:10px;border:1.5px solid #CBD5E1;background:#F8FAFC;object-fit:contain;" />
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;">
            <a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="oca-btn-std-neutral" style="display:inline-flex;align-items:center;gap:6px;padding:7px 14px;font-size:13px;font-weight:700;border-radius:8px;text-decoration:none;"><i class="fa-solid fa-up-right-from-square"></i> ${esc(_t('เปิดแท็บใหม่', 'Open in new tab', '在新标签页打开'))}</a>
            <label for="${inpId}" class="oca-btn-std-edit" style="display:inline-flex;align-items:center;gap:6px;padding:7px 14px;font-size:13px;font-weight:700;border-radius:8px;cursor:pointer;"><i class="fa-solid fa-upload"></i> ${esc(_t('เปลี่ยนรูปสำเนาบัตร', 'Replace ID copy', '更换证件照'))}</label>
            <input id="${inpId}" type="file" accept="image/jpeg,image/png,image/webp" style="display:none;" />
            <button type="button" class="oca-btn-std-neutral" style="padding:7px 14px;font-size:13px;font-weight:700;border-radius:8px;cursor:pointer;" onclick="document.getElementById('modalOcaIdCardLightbox').style.display='none'">${esc(_t('ปิด', 'Close', '关闭'))}</button>
          </div>`
        : `<div style="padding:20px;border-radius:10px;border:1.5px dashed #D97706;background:#FFFBEB;color:#78350F;text-align:center;margin-bottom:14px;">
            <div style="font-size:32px;margin-bottom:8px;"><i class="fa-regular fa-id-card"></i></div>
            <div style="font-size:14px;font-weight:800;margin-bottom:4px;">${esc(_t('ไม่พบสำเนาบัตรประชาชน', 'ID card copy not found', '未找到证件复印件'))}</div>
            <div style="font-size:12.5px;">${esc(_t(`รหัส ${sid} ยังไม่ได้แนบสำเนาบัตรประชาชนในระบบ สามารถอัปโหลดได้ทันทีด้านล่าง`, `ID ${sid} has no ID copy uploaded yet. You can upload one below.`, `编号 ${sid} 尚未上传证件复印件，请在下方上传。`))}</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;">
            <label for="${inpId}" class="oca-btn-std-add" style="display:inline-flex;align-items:center;gap:6px;padding:7px 14px;font-size:13px;font-weight:800;border-radius:8px;cursor:pointer;"><i class="fa-solid fa-upload"></i> ${esc(_t('อัปโหลดสำเนาบัตร', 'Upload ID copy', '上传证件照'))}</label>
            <input id="${inpId}" type="file" accept="image/jpeg,image/png,image/webp" style="display:none;" />
            <button type="button" class="oca-btn-std-neutral" style="padding:7px 14px;font-size:13px;font-weight:700;border-radius:8px;cursor:pointer;" onclick="document.getElementById('modalOcaIdCardLightbox').style.display='none'">${esc(_t('ปิด', 'Close', '关闭'))}</button>
          </div>`;
      modal.innerHTML = `<div style="width:100%;max-width:680px;background:#FFFFFF;border-radius:14px;padding:18px;box-shadow:0 20px 45px rgba(15,23,42,0.35);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid #E2E8F0;">
          <h3 style="margin:0;font-size:15px;font-weight:800;color:#0F172A;"><i class="fa-regular fa-id-card" style="color:#047857;margin-right:6px;"></i>${esc(_t('สำเนาบัตรประชาชน', 'ID Card / Passport Copy', '身份证 / 护照复印件'))} • ${esc(sid)}</h3>
          <button type="button" style="border:none;background:transparent;font-size:20px;line-height:1;color:#64748B;cursor:pointer;" onclick="document.getElementById('modalOcaIdCardLightbox').style.display='none'" aria-label="${esc(_t('ปิด', 'Close', '关闭'))}">&times;</button>
        </div>
        ${bodyHtml}
      </div>`;
      modal.style.display = 'flex';
      const inp = modal.querySelector('#' + inpId);
      if (inp) {
        inp.addEventListener('change', async () => {
          const f = inp.files && inp.files[0];
          if (!f) return;
          try {
            if (toast) toast(_t('กำลังอัปโหลดสำเนาบัตร...', 'Uploading ID copy...', '正在上传证件复印件...'), sid, 'info');
            const res = await uploadIdCardCopy(sb, f, { studentId: sid, mode: 'auth' });
            await saveIdCardMetaKey(sb, sid, res.path);
            if (toast) toast(_t('บันทึกสำเนาบัตรเรียบร้อยแล้ว', 'ID copy saved successfully', '证件复印件已保存'), sid, 'success');
            await openIdCardSignedPreview(sb, sid);
          } catch (err) {
            if (toast) toast(_t('อัปโหลดสำเนาบัตรไม่สำเร็จ', 'ID copy upload failed', '证件复印件上传失败'), err && err.message ? err.message : String(err), 'error');
          } finally {
            inp.value = '';
          }
        });
      }
      return Boolean(url);
    } catch (err) {
      if (toast) toast(_t('เปิดสำเนาบัตรไม่สำเร็จ', 'Failed to open ID copy', '无法打开证件复印件'), err && err.message ? err.message : String(err), 'error');
      return false;
    }
  }

  async function renderInlineIdCardPreview(containerEl, sb, studentId, opts) {
    if (!containerEl) return;
    const cfg = opts || {};
    const sid = String(studentId || '').trim();
    if (!sb || !sid || sid === '-') {
      containerEl.innerHTML = '';
      return;
    }
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const compact = Boolean(cfg.compact);
    const canUpload = Boolean(cfg.canUpload);
    const url = await getIdCardSignedUrl(sb, sid, Boolean(cfg.forceRefresh));
    const maxW = compact ? '210px' : '260px';
    const inpId = 'inpInlineIdCard_' + sid.replace(/[^0-9A-Za-z_-]/g, '');
    const cardHtml = url
      ? `<div style="display:flex; flex-direction:column; gap:6px; align-items:flex-start;">
          <img src="${esc(url)}" alt="ID Card ${esc(sid)}" data-oca-hover="idcard" data-idcard-sid="${esc(sid)}" data-idcard-url="${esc(url)}" onclick="window.OcaIdCardDraft && window.OcaIdCardDraft.openIdCardSignedPreview(window._supabase || null, '${esc(sid)}')" style="width:100%; max-width:${maxW}; aspect-ratio:1.586/1; object-fit:contain; border-radius:10px; border:1.5px solid #059669; background:#F8FAFC; cursor:zoom-in; box-shadow:0 2px 8px rgba(15,23,42,0.12);" title="ชี้เมาส์เพื่อขยาย หรือคลิกเปิดภาพเต็มจอ" />
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            <span style="font-size:11px; font-weight:800; color:#166534; background:#DCFCE7; border:1px solid #86EFAC; padding:1px 7px; border-radius:999px;">✓ ${esc(_t('แนบสำเนาบัตรแล้ว', 'ID copy attached', '已上传证件复印件'))}</span>
            <button type="button" onclick="window.OcaIdCardDraft && window.OcaIdCardDraft.openIdCardSignedPreview(window._supabase || null, '${esc(sid)}')" style="font-size:11px; font-weight:700; padding:2px 8px; border-radius:6px; border:1px solid #047857; background:#047857; color:#FFFFFF; cursor:pointer;"><i class="fa-solid fa-magnifying-glass-plus"></i> ${esc(_t('ขยายเต็มจอ', 'Zoom', '放大查看'))}</button>
            ${canUpload ? `<label for="${inpId}" style="font-size:11px; font-weight:700; padding:2px 8px; border-radius:6px; border:1px solid #D97706; background:#FEF3C7; color:#0F172A; cursor:pointer;"><i class="fa-solid fa-upload"></i> ${esc(_t('เปลี่ยนรูป', 'Replace', '更换'))}</label><input id="${inpId}" type="file" accept="image/jpeg,image/png,image/webp" style="display:none;" />` : ''}
          </div>
        </div>`
      : `<div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; padding:8px 10px; border-radius:10px; border:1.5px dashed #D97706; background:#FFFBEB; color:#78350F; font-size:11.5px; font-weight:700;">
          <span><i class="fa-solid fa-id-card"></i> ${esc(_t('ยังไม่ได้แนบสำเนาบัตรประชาชน', 'ID copy not attached yet', '尚未上传证件复印件'))}</span>
          ${canUpload ? `<label for="${inpId}" style="font-size:11px; font-weight:800; padding:3px 9px; border-radius:6px; border:1px solid #D97706; background:#FBBF24; color:#0F172A; cursor:pointer;"><i class="fa-solid fa-upload"></i> ${esc(_t('แนบสำเนาบัตร', 'Attach ID', '上传证件'))}</label><input id="${inpId}" type="file" accept="image/jpeg,image/png,image/webp" style="display:none;" />` : ''}
        </div>`;
    containerEl.innerHTML = cardHtml;
    if (canUpload) {
      const inp = containerEl.querySelector('#' + inpId);
      if (inp) {
        inp.addEventListener('change', async () => {
          const f = inp.files && inp.files[0];
          if (!f) return;
          const toast = typeof global.showToast === 'function' ? global.showToast : null;
          try {
            if (toast) toast('กำลังอัปโหลดสำเนาบัตร...', sid, 'info');
            const res = await uploadIdCardCopy(sb, f, { studentId: sid, mode: 'auth' });
            await saveIdCardMetaKey(sb, sid, res.path);
            await renderInlineIdCardPreview(containerEl, sb, sid, { ...cfg, forceRefresh: true });
            if (toast) toast('บันทึกสำเนาบัตรเรียบร้อยแล้ว', sid, 'success');
            if (typeof cfg.onUploaded === 'function') cfg.onUploaded(res.path);
          } catch (err) {
            if (toast) toast('อัปโหลดสำเนาบัตรไม่สำเร็จ', err && err.message ? err.message : String(err), 'error');
          } finally {
            inp.value = '';
          }
        });
      }
    }
  }

  let _lastStaffDetailSid = '';
  function mountStaffStudentDetailIdCard() {
    const badgeEl = document.getElementById('stCardBadgeId');
    const citEl = document.getElementById('stCardCitizenId');
    if (!badgeEl || !citEl) return;
    let box = document.getElementById('boxStaffDetailIdCard');
    if (!box) {
      const hostCard = citEl.closest('div[style*="grid"], div[style*="border"], div') || citEl.parentNode;
      if (!hostCard || !hostCard.parentNode) return;
      box = document.createElement('div');
      box.id = 'boxStaffDetailIdCard';
      box.style.cssText = 'margin-top:10px; padding-top:10px; border-top:1px dashed var(--border-soft, #CBD5E1); display:block;';
      hostCard.parentNode.insertBefore(box, hostCard.nextSibling);
    }
    const syncNow = () => {
      const sid = String(badgeEl.textContent || '').trim();
      if (!sid || sid === '-' || sid === _lastStaffDetailSid) return;
      _lastStaffDetailSid = sid;
      if (global._supabase) renderInlineIdCardPreview(box, global._supabase, sid, { canUpload: true, compact: true });
    };
    syncNow();
    if (!badgeEl.__ocaIdCardObs && typeof MutationObserver !== 'undefined') {
      const obs = new MutationObserver(syncNow);
      obs.observe(badgeEl, { childList: true, characterData: true, subtree: true });
      badgeEl.__ocaIdCardObs = obs;
    }
  }

  function resolveMultiGroupFallback(groups, requestedGroup) {
    const secKey = String(requestedGroup || '').replace(/^กลุ่ม\s*/i, '').trim().toUpperCase();
    const list = Array.isArray(groups) ? groups : [];
    if (secKey && secKey !== 'WAIT_ASSIGN') {
      const found = list.find((g) => g && String(g.section || '').replace(/^กลุ่ม\s*/i, '').trim().toUpperCase() === secKey);
      if (found) return { classGroup: String(found.section || secKey).trim(), teacherName: String(found.lecturerName || '').trim(), room: String(found.room || '').trim() };
      return { classGroup: secKey, teacherName: '', room: '' };
    }
    if (list.length === 1 && list[0]) {
      return { classGroup: String(list[0].section || 'A').trim(), teacherName: String(list[0].lecturerName || '').trim(), room: String(list[0].room || '').trim() };
    }
    if (list.length > 1) {
      return { classGroup: 'WAIT_ASSIGN', teacherName: '', room: '' };
    }
    return { classGroup: 'A', teacherName: '', room: '' };
  }

  function mountStaffEnrollIdCardAndDraft() {
    const tab = document.getElementById('tabEnroll');
    if (!tab || document.getElementById('boxStaffEnrollIdCard')) return;
    const anchorInput = tab.querySelector('#inpEnrollCitizenId, #citizenId, input[name="citizenId"], input[placeholder*="บัตรประชาชน"]');
    const targetParent = anchorInput ? anchorInput.closest('div') : null;
    if (!targetParent || !targetParent.parentNode) return;

    const wrap = document.createElement('div');
    wrap.id = 'boxStaffEnrollIdCard';
    wrap.style.cssText = 'grid-column: 1 / -1; margin-top: 8px; padding: 12px 14px; border-radius: 12px; background: #FFFBEB; border: 1.5px dashed #D97706;';
    wrap.innerHTML = [
      '<label for="inpStaffEnrollIdCard" style="display:flex; align-items:center; gap:6px; font-size:13px; font-weight:800; color:#92400E; margin-bottom:6px;">',
      '<i class="fa-solid fa-id-card"></i> สำเนาบัตรประชาชน / พาสปอร์ต <span style="color:#DC2626;">*</span>',
      '</label>',
      '<div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">',
      '<input id="inpStaffEnrollIdCard" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" style="font-size:12.5px; color:#0F172A;" />',
      '<span id="lblStaffEnrollIdCardStatus" style="font-size:12px; font-weight:700; color:#B45309;">ยังไม่ได้แนบไฟล์ (บังคับสำหรับนักศึกษาใหม่)</span>',
      '</div>',
      '<img id="imgStaffEnrollIdCardPreview" alt="ID Card Preview" style="display:none; margin-top:8px; max-height:140px; border-radius:8px; border:1px solid #CBD5E1; object-fit:contain;" />'
    ].join('');
    targetParent.parentNode.insertBefore(wrap, targetParent.nextSibling);

    const fileInp = wrap.querySelector('#inpStaffEnrollIdCard');
    const statusEl = wrap.querySelector('#lblStaffEnrollIdCardStatus');
    const prevEl = wrap.querySelector('#imgStaffEnrollIdCardPreview');
    const slotKey = 'staff_enroll_idcard';

    const showPreview = (blob, label) => {
      if (!blob) return;
      global._ocaStaffIdCardFile = blob;
      if (statusEl) {
        statusEl.textContent = label || 'แนบสำเนาบัตรประชาชนแล้ว';
        statusEl.style.color = '#15803D';
      }
      if (prevEl) {
        prevEl.src = URL.createObjectURL(blob);
        prevEl.style.display = 'block';
      }
    };

    if (fileInp) {
      fileInp.addEventListener('change', async () => {
        const f = fileInp.files && fileInp.files[0];
        if (!f) return;
        showPreview(f, 'แนบไฟล์แล้ว: ' + (f.name || 'id-card.jpg'));
        await saveMediaBlob(slotKey, f, { name: f.name || 'id-card.jpg' });
      });
    }

    const draftCtrl = attachDraftPersistence({
      storageKey: 'oca_staff_enroll_draft_v1',
      formRootSelector: '#tabEnroll',
      mediaPrefix: 'staff_enroll_',
      onRestoreBanner: () => {
        if (typeof global.showToast === 'function') {
          global.showToast('กู้คืนแบบร่างการลงทะเบียน', 'ระบบดึงข้อมูลที่กรอกค้างไว้กลับมาให้แล้ว', 'info', 3500);
        }
      }
    });
    if (draftCtrl) {
      draftCtrl.restoreDraft();
      global._ocaStaffEnrollDraftCtrl = draftCtrl;
    }
    loadMediaBlob(slotKey).then((rec) => {
      if (rec && rec.blob) showPreview(rec.blob, 'กู้คืนรูปสำเนาบัตรจากแบบร่างในเครื่องแล้ว');
    });
  }

  global.ocaViewStudentIdCard = (sid) => openIdCardSignedPreview(global._supabase, sid);
  global.OcaIdCardDraft = {
    BUCKET_ID_CARDS,
    saveMediaBlob,
    loadMediaBlob,
    deleteMediaBlob,
    clearMediaByPrefix,
    serializeDraftFields,
    shouldPersistDraftEntry,
    attachDraftPersistence,
    compressIdCardImage,
    uploadIdCardCopy,
    saveIdCardMetaKey,
    hasIdCardCopy,
    resolveIdCardStoragePath,
    getIdCardSignedUrl,
    openIdCardSignedPreview,
    renderInlineIdCardPreview,
    mountStaffStudentDetailIdCard,
    resolveMultiGroupFallback,
    mountStaffEnrollIdCardAndDraft
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        try { mountStaffEnrollIdCardAndDraft(); } catch (_) {}
        try { mountStaffStudentDetailIdCard(); } catch (_) {}
      });
    } else {
      try { mountStaffEnrollIdCardAndDraft(); } catch (_) {}
      try { mountStaffStudentDetailIdCard(); } catch (_) {}
    }
  }
})(window);
