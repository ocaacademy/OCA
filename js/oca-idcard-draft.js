/* OCA Shared Module: Private National ID / Passport Card Upload, Staff Signed Viewer & Local Auto-Draft Persistence (v688) */
(function (global) {
  'use strict';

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
      const outBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
      return outBlob || fileOrBlob;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function uploadIdCardCopy(sb, fileOrBlob, opts) {
    if (!sb || !sb.storage) throw new Error('Supabase storage client unavailable');
    if (!fileOrBlob) throw new Error('กรุณาแนบไฟล์สำเนาบัตรประชาชน / พาสปอร์ต');
    const fType = String(fileOrBlob.type || '').toLowerCase();
    if (fType && !ALLOWED_MIME.includes(fType) && fType !== 'image/jpg') {
      throw new Error('รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WEBP เท่านั้น');
    }
    if (Number(fileOrBlob.size || 0) > MAX_BYTES) {
      throw new Error('ไฟล์สำเนาบัตรประชาชนต้องมีขนาดไม่เกิน 5 MB');
    }
    const okMagic = await validateImageMagic(fileOrBlob);
    if (!okMagic) {
      throw new Error('ไฟล์ที่เลือกไม่ใช่รูปภาพที่ถูกต้อง');
    }
    const compressed = await compressIdCardImage(fileOrBlob);
    const o = opts || {};
    const sidClean = String(o.studentId || '').replace(/[^0-9A-Za-z]/g, '').slice(0, 20);
    const rand = Math.random().toString(36).slice(2, 8);
    const mode = o.mode === 'anon' ? 'anon' : 'auth';
    const path = mode === 'anon'
      ? `idcard_reg_${Date.now()}_${rand}.jpg`
      : `idcard_${sidClean || 'stu'}_${Date.now()}_${rand}.jpg`;
    const { error } = await sb.storage.from(BUCKET_ID_CARDS).upload(path, compressed, {
      contentType: 'image/jpeg',
      upsert: true
    });
    if (error) throw error;
    return { path, bucket: BUCKET_ID_CARDS };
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
    return true;
  }

  async function hasIdCardCopy(sb, studentId) {
    const sid = String(studentId || '').trim();
    if (!sb || !sid) return false;
    try {
      const { data, error } = await sb.from('fee_settings').select('name').eq('key', 'student_id_card:' + sid).maybeSingle();
      if (error) return false;
      return Boolean(data && data.name);
    } catch (_) {
      return false;
    }
  }

  async function openIdCardSignedPreview(sb, studentId) {
    const sid = String(studentId || '').trim();
    const toast = typeof global.showToast === 'function' ? global.showToast : null;
    if (!sb || !sid) return false;
    try {
      const { data, error } = await sb.from('fee_settings').select('name').eq('key', 'student_id_card:' + sid).maybeSingle();
      if (error) throw error;
      const path = data && data.name ? String(data.name).trim() : '';
      if (!path) {
        if (toast) toast('ไม่พบสำเนาบัตรประชาชน', `รหัส ${sid} ยังไม่ได้แนบสำเนาบัตรประชาชนในระบบ`, 'warning');
        return false;
      }
      const { data: signed, error: sErr } = await sb.storage.from(BUCKET_ID_CARDS).createSignedUrl(path, 300);
      if (sErr || !signed || !signed.signedUrl) throw (sErr || new Error('Signed URL failed'));
      const win = global.open(signed.signedUrl, '_blank', 'noopener,noreferrer');
      if (!win && toast) toast('เบราว์เซอร์บล็อกป๊อปอัป', 'กรุณาอนุญาตป๊อปอัปเพื่อดูสำเนาบัตรประชาชน', 'warning');
      return true;
    } catch (err) {
      if (toast) toast('เปิดสำเนาบัตรไม่สำเร็จ', err && err.message ? err.message : String(err), 'error');
      return false;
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
    openIdCardSignedPreview,
    resolveMultiGroupFallback,
    mountStaffEnrollIdCardAndDraft
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        try { mountStaffEnrollIdCardAndDraft(); } catch (_) {}
      });
    } else {
      try { mountStaffEnrollIdCardAndDraft(); } catch (_) {}
    }
  }
})(window);
