/* OCA External HSK / YCT Guest Exam Registration Portal (v689) — Zero rows created in students table */
(function (global) {
  'use strict';

  const DRAFT_KEY = 'oca_ext_hsk_draft_v1';
  let _exams = [];
  let _hskResultShipFee = 0;
  let _hskResultShipEnabled = false;
  let _bankInfo = { bankName: 'ธนาคารกรุงไทย', accountName: 'โรงเรียนวิทยสถานแห่งวัฒนธรรมตะวันออก (OCA)', accountNo: '' };
  let _idCardFile = null;
  let _photoFile = null;
  let _slipFile = null;
  let _resubSlipFile = null;
  let _draftCtrl = null;
  let _isSubmitting = false;

  function sb() { return global._supabase || null; }
  let _anonUploadSb = null;
  function anonStorageClient() {
    if (_anonUploadSb) return _anonUploadSb;
    try {
      const url = (global.OcaSharedUtils && global.OcaSharedUtils.CONFIG && global.OcaSharedUtils.CONFIG.SUPABASE_URL) || global.SUPABASE_URL || 'https://bapsvgjgexjhqnykilse.supabase.co';
      const key = (global.OcaSharedUtils && global.OcaSharedUtils.CONFIG && global.OcaSharedUtils.CONFIG.SUPABASE_ANON_KEY) || global.SUPABASE_ANON_KEY || 'sb_publishable_LLxdgD2RTMYpl8ygAK3v9w_vRAbqpWQ';
      if (url && key && global.supabase && typeof global.supabase.createClient === 'function') {
        _anonUploadSb = global.supabase.createClient(url, key, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
        });
        return _anonUploadSb;
      }
    } catch (_) {}
    return sb();
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function toast(msg) {
    const el = document.getElementById('stToast');
    if (el) {
      el.textContent = msg;
      el.classList.remove('st-hidden');
      clearTimeout(el._t);
      el.classList.add('st-toast-show');
      el._t = setTimeout(() => { el.classList.remove('st-toast-show'); el.classList.add('st-hidden'); }, 3800);
    } else if (typeof global.showToast === 'function') {
      global.showToast(msg);
    }
  }

  function showErr(msg) {
    const el = document.getElementById('lblExtHskErr');
    if (!el) return;
    if (!msg) { el.textContent = ''; el.classList.add('st-hidden'); return; }
    el.textContent = msg;
    el.classList.remove('st-hidden');
  }

  function normalizeThaiDigits(s) {
    return String(s || '').replace(/[๐-๙]/g, d => String(d.charCodeAt(0) - 0x0E50));
  }

  function validateThaiCid(raw) {
    const clean = normalizeThaiDigits(raw).replace(/\D/g, '');
    if (clean.length !== 13) return false;
    if (global.OcaSharedUtils && typeof global.OcaSharedUtils.validateThaiCitizenId === 'function') {
      return global.OcaSharedUtils.validateThaiCitizenId(clean);
    }
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += Number(clean[i]) * (13 - i);
    return ((11 - (sum % 11)) % 10) === Number(clean[12]);
  }

  async function callBridge(payload) {
    const url = ((global.OcaSharedUtils && global.OcaSharedUtils.CONFIG && global.OcaSharedUtils.CONFIG.SUPABASE_URL) || global.SUPABASE_URL || 'https://bapsvgjgexjhqnykilse.supabase.co') + '/functions/v1/student-auth-bridge';
    const key = (global.OcaSharedUtils && global.OcaSharedUtils.CONFIG && global.OcaSharedUtils.CONFIG.SUPABASE_ANON_KEY) || global.SUPABASE_ANON_KEY || 'sb_publishable_LLxdgD2RTMYpl8ygAK3v9w_vRAbqpWQ';
    const hdrs = { 'Content-Type': 'application/json' };
    if (key) hdrs.apikey = key;
    const res = await fetch(url, { method: 'POST', headers: hdrs, body: JSON.stringify(payload || {}) });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  }

  function formatExamDisplayLabel(rawName) {
    const s = String(rawName || '').replace(/\+HSKK[0-9A-Za-z]*/gi, '').trim();
    if (!s.includes('|')) return s;
    const parts = s.split('|').map((p) => p.trim()).filter(Boolean);
    const level = String(parts[1] || parts[0] || s).replace(/\+HSKK[0-9A-Za-z]*/gi, '').trim();
    const fmt = parts[2] ? ` (${parts[2]})` : '';
    const time = parts[3] ? ` • เวลา ${parts[3]}` : '';
    return `${level}${fmt}${time}`;
  }

  function getExamCodePrefix(rawName) {
    const s = String(rawName || '').trim();
    const u = s.toUpperCase();
    const isYct = u.includes('YCT');
    const isComp = !isYct && (u.includes('COMPUTER') || u.includes('IBT') || s.includes('คอมพิวเตอร์') || s.includes('机考'));
    const m = u.match(/(?:HSK|YCT)\s*[-_]?\s*(\d)/) || u.match(/(\d)/);
    let lvl = m ? Number(m[1]) : 1;
    if (isYct) lvl = Math.max(1, Math.min(4, lvl));
    else if (isComp) lvl = Math.max(3, Math.min(6, lvl));
    else lvl = Math.max(1, Math.min(6, lvl));
    return { prefix: (isYct ? 'Y' : (isComp ? 'I' : 'H')) + lvl, groupKey: isYct ? 'YCT_PAPER' : (isComp ? 'HSK_COM' : 'HSK_PAPER'), level: lvl };
  }

  function todayBkkIso() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch (_) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function fmtDateBeShort(isoStr) {
    const m = String(isoStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    let y = Number(m[1]);
    if (y < 2400) y += 543;
    return `${m[3]}/${m[2]}/${y}`;
  }

  async function loadPublicExams() {
    const box = document.getElementById('listExtHskExams');
    const client = sb();
    if (!client || !box) return;
    try {
      const [{ data, error }, bankAppRes, seatRes] = await Promise.all([
        client.from('fee_settings').select('key, name, amount, mode, start_date, end_date').or('key.like.exam_cfg:%,key.like.exam_window:%,key.like.exam_seat:%,key.eq.bank_account_info,key.eq.hsk_result_shipping_fee').order('key', { ascending: true }),
        client.from('app_settings').select('value').eq('key', 'slip_guard_config').maybeSingle(),
        callBridge({ action: 'exam_seat_usage' }).catch(() => null)
      ]);
      if (error) throw error;
      if (bankAppRes && !bankAppRes.error && bankAppRes.data && bankAppRes.data.value) {
        try {
          const sgCfg = typeof bankAppRes.data.value === 'string' ? JSON.parse(bankAppRes.data.value) : bankAppRes.data.value;
          if (sgCfg && sgCfg.bankAccountNo && !_bankInfo.accountNo) _bankInfo.accountNo = String(sgCfg.bankAccountNo).trim();
          if (sgCfg && sgCfg.bankName) _bankInfo.bankName = String(sgCfg.bankName).trim();
        } catch (_) {}
      }
      const seatUsageMap = (seatRes && seatRes.success && seatRes.usage && typeof seatRes.usage === 'object') ? seatRes.usage : {};
      _exams = [];
      _hskResultShipFee = 0;
      _hskResultShipEnabled = false;
      const winMap = new Map();
      const seatLockSet = new Set();
      (data || []).forEach((r) => {
        const k = String(r.key || '');
        if (k.startsWith('exam_window:')) {
          winMap.set(k.replace(/^exam_window:/, ''), { start: String(r.start_date || ''), end: String(r.end_date || '') });
        } else if (k.startsWith('exam_seat:')) {
          const suf = k.replace(/^exam_seat:/, '').trim();
          const maxS = Math.max(0, Number(r.amount || 0));
          const usedS = Math.max(0, Number(seatUsageMap[suf.toLowerCase()] || 0));
          if (String(r.mode || '').toLowerCase() === 'locked' || (maxS > 0 && usedS >= maxS)) seatLockSet.add(suf);
        }
      });
      const todayIso = todayBkkIso();
      (data || []).forEach((r) => {
        if (r.key === 'bank_account_info' && r.name) {
          const parts = String(r.name).split('|');
          if (parts[0]) _bankInfo.accountNo = parts[0].trim();
          if (parts[1]) _bankInfo.bankName = parts[1].trim();
        } else if (r.key === 'hsk_result_shipping_fee') {
          _hskResultShipEnabled = String(r.mode || 'always').toLowerCase() !== 'disabled';
          _hskResultShipFee = _hskResultShipEnabled ? Math.max(0, Number(r.amount || 0)) : 0;
        } else if (String(r.key || '').startsWith('exam_cfg:')) {
          if (String(r.mode || '').toLowerCase() === 'disabled') return;
          const suffix = String(r.key).replace(/^exam_cfg:/, '');
          const win = winMap.get(suffix) || { start: '', end: '' };
          const isUpcoming = Boolean(win.start && todayIso < win.start);
          const isClosed = Boolean(win.end && todayIso > win.end);
          const isLocked = seatLockSet.has(suffix);
          const winOpen = !isUpcoming && !isClosed && !isLocked;
          const winStatus = isLocked ? 'locked' : (isUpcoming ? 'upcoming' : (isClosed ? 'closed' : 'open'));
          const spec = getExamCodePrefix(r.name || suffix);
          _exams.push({
            key: String(r.key),
            name: String(r.name || r.key),
            price: Number(r.amount || 0),
            mode: String(r.mode || 'Paper'),
            examDate: String(r.start_date || ''),
            admitDate: String(r.end_date || ''),
            regOpenDate: win.start,
            regCloseDate: win.end,
            winOpen,
            winStatus,
            locked: isLocked,
            prefix: spec.prefix,
            groupKey: spec.groupKey,
            level: spec.level
          });
        }
      });
      mountExtResultDeliverySelector();
      const bankEl = document.getElementById('lblExtHskBankInfo');
      if (bankEl) bankEl.textContent = `${_bankInfo.bankName} • ${_bankInfo.accountName}${_bankInfo.accountNo ? ' • ' + _bankInfo.accountNo : ''}`;
      if (_exams.length === 0) {
        box.innerHTML = '<div style="padding:12px; color:#64748B; font-size:13px;">ยังไม่มีรอบสอบ HSK / YCT เปิดรับสมัครในขณะนี้</div>';
        return;
      }
      const sections = [
        { key: 'HSK_PAPER', title: 'HSK Paper (กระดาษ) — ระดับ 1–6', color: '#0369A1', bg: '#E0F2FE' },
        { key: 'HSK_COM', title: 'HSK Computer (คอมพิวเตอร์) — ระดับ 3–6', color: '#6D28D9', bg: '#EDE9FE' },
        { key: 'YCT_PAPER', title: 'YCT Paper (กระดาษ) — ระดับ 1–4', color: '#047857', bg: '#DCFCE7' }
      ];
      let idx = 0;
      box.innerHTML = sections.map((sec) => {
        const items = _exams.filter((x) => x.groupKey === sec.key).sort((a, b) => a.level - b.level);
        if (!items.length) return '';
        const rowsHtml = items.map((ex) => {
          const i = idx++;
          const dEx = fmtDateBeShort(ex.examDate);
          const dAd = fmtDateBeShort(ex.admitDate);
          const subTxt = [dEx ? `วันสอบ ${dEx}` : '', dAd ? `รับบัตร ${dAd}` : ''].filter(Boolean).join(' • ');
          const blocked = !ex.winOpen || ex.locked;
          const statusPill = ex.winStatus === 'upcoming'
            ? `<span style="display:inline-block; margin-left:6px; padding:1px 7px; border-radius:999px; font-size:11px; font-weight:800; background:#FEF3C7; color:#92400E; border:1px solid #F59E0B;">เปิดรับสมัคร ${esc(fmtDateBeShort(ex.regOpenDate))}</span>`
            : (ex.winStatus === 'closed'
              ? '<span style="display:inline-block; margin-left:6px; padding:1px 7px; border-radius:999px; font-size:11px; font-weight:800; background:#E2E8F0; color:#475569; border:1px solid #CBD5E1;">ปิดรับสมัครแล้ว</span>'
              : (ex.winStatus === 'locked'
                ? '<span style="display:inline-block; margin-left:6px; padding:1px 7px; border-radius:999px; font-size:11px; font-weight:800; background:#E2E8F0; color:#475569; border:1px solid #CBD5E1;">ปิดรับสมัครชั่วคราว</span>'
                : ''));
          return `<label for="chkExtExam_${i}" style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; border:1.5px solid ${blocked ? '#E2E8F0' : '#CBD5E1'}; border-radius:10px; cursor:${blocked ? 'not-allowed' : 'pointer'}; background:${blocked ? '#F8FAFC' : '#FFFFFF'}; opacity:${blocked ? '0.78' : '1'};">
            <span style="display:flex; align-items:center; gap:9px; min-width:0;">
              <input type="checkbox" id="chkExtExam_${i}" data-key="${esc(ex.key)}" data-price="${ex.price}" class="ext-hsk-exam-chk" ${blocked ? 'disabled' : ''} onchange="OcaExternalExam.recalcTotal()" style="width:17px; height:17px; accent-color:#047857; flex-shrink:0;" />
              <span style="background:${sec.bg}; color:${sec.color}; border:1px solid ${sec.color}44; padding:1px 6px; border-radius:6px; font-family:monospace; font-size:11px; font-weight:800; flex-shrink:0;">${esc(ex.prefix)}</span>
              <span style="min-width:0;"><span style="display:block; font-size:13px; font-weight:700; color:#0F172A;">${esc(formatExamDisplayLabel(ex.name))}${statusPill}</span>${subTxt ? `<span style="display:block; font-size:11px; color:#64748B;">${esc(subTxt)}</span>` : ''}</span>
            </span>
            <span style="font-size:13.5px; font-weight:800; color:${blocked ? '#64748B' : '#047857'}; white-space:nowrap;">฿${ex.price.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</span>
          </label>`;
        }).join('');
        return `<div style="margin-bottom:8px;"><div style="font-size:12px; font-weight:800; color:${sec.color}; background:${sec.bg}; padding:4px 10px; border-radius:8px; margin-bottom:6px;">${esc(sec.title)}</div><div style="display:grid; gap:6px;">${rowsHtml}</div></div>`;
      }).join('');
      recalcTotal();
    } catch (err) {
      box.innerHTML = `<div style="padding:12px; color:#991B1B; font-size:13px;">โหลดรอบสอบไม่สำเร็จ: ${esc(err && err.message ? err.message : err)}</div>`;
    }
  }

  function mountExtResultDeliverySelector() {
    const form = document.getElementById('formExtHsk');
    if (!form) return;
    let box = document.getElementById('boxExtHskResultDelivery');
    if (!box) {
      box = document.createElement('div');
      box.id = 'boxExtHskResultDelivery';
      box.style.cssText = 'margin:12px 0; padding:12px 14px; border:1.5px solid #0284C7; border-radius:12px; background:#F0F9FF;';
      const totalEl = document.getElementById('lblExtHskTotal');
      const anchor = totalEl ? totalEl.closest('div') : null;
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor);
      else form.insertBefore(box, form.lastElementChild);
    }
    const feeLbl = _hskResultShipFee > 0 ? `+฿${_hskResultShipFee.toLocaleString('th-TH', { minimumFractionDigits: 2 })}` : 'ฟรี';
    box.innerHTML = [
      '<div style="font-size:13px; font-weight:800; color:#0F172A; margin-bottom:8px;"><i class="fa-solid fa-envelope-open-text" style="color:#0369A1; margin-right:6px;"></i>วิธีรับผลสอบ HSK / YCT *</div>',
      '<div style="display:flex; flex-direction:column; gap:8px;">',
      '<label style="display:flex; align-items:center; gap:8px; font-size:13px; font-weight:700; color:#0F172A; cursor:pointer;"><input type="radio" name="extHskDelivery" value="รับเอง" checked onchange="OcaExternalExam.onExtDeliveryChange()" /> รับผลสอบด้วยตนเองที่สถาบัน (ฟรี ฿0)</label>',
      _hskResultShipEnabled ? `<label style="display:flex; align-items:center; gap:8px; font-size:13px; font-weight:700; color:#0F172A; cursor:pointer;"><input type="radio" name="extHskDelivery" value="จัดส่งผลสอบ" onchange="OcaExternalExam.onExtDeliveryChange()" /> จัดส่งผลสอบทางไปรษณีย์ (${feeLbl} เหมาจ่ายต่อ 1 ใบเสร็จ)</label>` : '',
      '<div id="boxExtHskShipAddrWrap" class="st-hidden" style="margin-top:4px;"><label for="extHskShipAddr" style="display:block; font-size:12px; font-weight:700; color:#0369A1; margin-bottom:4px;">ที่อยู่จัดส่งผลสอบ (กรอกให้ครบถ้วนพร้อมรหัสไปรษณีย์) *</label><textarea id="extHskShipAddr" class="st-input" rows="2" placeholder="บ้านเลขที่ ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด รหัสไปรษณีย์" style="width:100%; box-sizing:border-box; font-size:13px;"></textarea></div>',
      '</div>'
    ].join('');
  }

  function onExtDeliveryChange() {
    const picked = document.querySelector('input[name="extHskDelivery"]:checked')?.value || 'รับเอง';
    const wrap = document.getElementById('boxExtHskShipAddrWrap');
    if (wrap) wrap.classList.toggle('st-hidden', picked !== 'จัดส่งผลสอบ');
    recalcTotal();
  }

  function recalcTotal() {
    let total = 0;
    document.querySelectorAll('.ext-hsk-exam-chk:checked').forEach((chk) => {
      total += Number(chk.getAttribute('data-price') || 0);
    });
    const picked = document.querySelector('input[name="extHskDelivery"]:checked')?.value || 'รับเอง';
    if (total > 0 && picked === 'จัดส่งผลสอบ' && _hskResultShipEnabled) {
      total += _hskResultShipFee;
    }
    const el = document.getElementById('lblExtHskTotal');
    if (el) el.textContent = `฿${total.toLocaleString('th-TH', { minimumFractionDigits: 2 })}`;
    return total;
  }

  function switchExtTab() {
    document.getElementById('panelExtHskRegister')?.classList.remove('st-hidden');
  }

  function openExternalHskView() {
    if (document.documentElement) {
      document.documentElement.classList.add('oca-view-switched');
      document.documentElement.classList.remove('oca-boot-auth', 'oca-boot-register', 'oca-boot-app');
    }
    ['viewStudentWelcome', 'viewStudentAuth', 'viewStudentRegister', 'viewStudentApp'].forEach((id) => {
      document.getElementById(id)?.classList.add('st-hidden');
    });
    document.getElementById('viewExternalHsk')?.classList.remove('st-hidden');
    try { global.scrollTo({ top: 0, behavior: 'instant' }); } catch (_) { global.scrollTo(0, 0); }
    switchExtTab('register');
    loadPublicExams();
    if (global.OcaIdCardDraft) {
      _draftCtrl = global.OcaIdCardDraft.attachDraftPersistence({
        storageKey: DRAFT_KEY,
        formRootSelector: '#panelExtHskRegister',
        mediaPrefix: 'ext_hsk_',
        onRestoreBanner: () => {
          document.getElementById('boxExtHskDraftBanner')?.classList.remove('st-hidden');
        }
      });
      if (_draftCtrl) _draftCtrl.restoreDraft();
      global.OcaIdCardDraft.loadMediaBlob('ext_hsk_idcard').then((rec) => {
        if (rec && rec.blob) {
          _idCardFile = rec.blob;
          const prev = document.getElementById('imgExtIdCardPreview');
          if (prev) { prev.src = URL.createObjectURL(rec.blob); prev.classList.remove('st-hidden'); }
          const st = document.getElementById('lblExtIdCardStatus');
          if (st) { st.textContent = 'กู้คืนสำเนาบัตรจากแบบร่างในเครื่องแล้ว'; st.style.color = '#15803D'; }
        }
      });
      global.OcaIdCardDraft.loadMediaBlob('ext_hsk_photo').then((rec) => {
        if (rec && rec.blob) {
          _photoFile = rec.blob;
          const prev = document.getElementById('imgExtPhotoPreview');
          if (prev) { prev.src = URL.createObjectURL(rec.blob); prev.classList.remove('st-hidden'); }
          const st = document.getElementById('lblExtPhotoStatus');
          if (st) { st.textContent = 'กู้คืนรูปถ่ายหน้าตรงจากแบบร่างในเครื่องแล้ว'; st.style.color = '#15803D'; }
        }
      });
      global.OcaIdCardDraft.loadMediaBlob('ext_hsk_slip').then((rec) => {
        if (rec && rec.blob) {
          _slipFile = rec.blob;
          const st = document.getElementById('lblExtSlipStatus');
          if (st) { st.textContent = 'กู้คืนสลิปโอนเงินจากแบบร่างในเครื่องแล้ว'; st.style.color = '#15803D'; }
        }
      });
    }
  }

  function closeExternalHskView() {
    if (document.documentElement) {
      document.documentElement.classList.add('oca-view-switched');
    }
    document.getElementById('viewExternalHsk')?.classList.add('st-hidden');
    document.getElementById('viewStudentAuth')?.classList.remove('st-hidden');
    try { global.scrollTo({ top: 0, behavior: 'instant' }); } catch (_) { global.scrollTo(0, 0); }
  }

  async function onIdCardSelected(inp) {
    const f = inp && inp.files && inp.files[0];
    if (!f) return;
    _idCardFile = f;
    const prev = document.getElementById('imgExtIdCardPreview');
    if (prev) { prev.src = URL.createObjectURL(f); prev.classList.remove('st-hidden'); }
    const st = document.getElementById('lblExtIdCardStatus');
    if (st) { st.textContent = 'แนบไฟล์แล้ว: ' + (f.name || 'id-card.jpg'); st.style.color = '#15803D'; }
    if (global.OcaIdCardDraft) await global.OcaIdCardDraft.saveMediaBlob('ext_hsk_idcard', f, { name: f.name || 'id-card.jpg' });
  }

  async function onPhotoSelected(inp) {
    const f = inp && inp.files && inp.files[0];
    if (!f) return;
    _photoFile = f;
    const prev = document.getElementById('imgExtPhotoPreview');
    if (prev) { prev.src = URL.createObjectURL(f); prev.classList.remove('st-hidden'); }
    const st = document.getElementById('lblExtPhotoStatus');
    if (st) { st.textContent = 'แนบรูปถ่ายแล้ว: ' + (f.name || 'photo.jpg'); st.style.color = '#15803D'; }
    if (global.OcaIdCardDraft) await global.OcaIdCardDraft.saveMediaBlob('ext_hsk_photo', f, { name: f.name || 'photo.jpg' });
  }

  async function onSlipSelected(inp) {
    const f = inp && inp.files && inp.files[0];
    if (!f) return;
    _slipFile = f;
    const st = document.getElementById('lblExtSlipStatus');
    if (st) { st.textContent = 'แนบสลิปแล้ว: ' + (f.name || 'slip.jpg'); st.style.color = '#15803D'; }
    try {
      let pv = document.getElementById('imgExtSlipPreview');
      if (!pv && inp && inp.parentNode) {
        pv = document.createElement('img');
        pv.id = 'imgExtSlipPreview';
        pv.alt = 'Slip Preview';
        pv.style.cssText = 'margin:8px auto 0; max-width:180px; max-height:220px; border-radius:8px; border:1px solid #86EFAC; display:block; object-fit:contain; background:#FFFFFF;';
        inp.parentNode.appendChild(pv);
      }
      if (pv) {
        const rd = new FileReader();
        rd.onload = () => { pv.src = String(rd.result || ''); pv.classList.remove('st-hidden'); };
        rd.readAsDataURL(f);
      }
    } catch (_) {}
    if (global.OcaIdCardDraft) await global.OcaIdCardDraft.saveMediaBlob('ext_hsk_slip', f, { name: f.name || 'slip.jpg' });
  }

  async function clearDraft() {
    _idCardFile = null;
    _photoFile = null;
    _slipFile = null;
    if (_draftCtrl) await _draftCtrl.clearDraft();
    document.getElementById('boxExtHskDraftBanner')?.classList.add('st-hidden');
    document.getElementById('imgExtIdCardPreview')?.classList.add('st-hidden');
    document.getElementById('imgExtPhotoPreview')?.classList.add('st-hidden');
    const st1 = document.getElementById('lblExtIdCardStatus');
    if (st1) { st1.textContent = 'บังคับแนบสำเนาบัตรประชาชน/พาสปอร์ตก่อนส่งใบสมัคร'; st1.style.color = '#B45309'; }
    const stP = document.getElementById('lblExtPhotoStatus');
    if (stP) { stP.textContent = 'บังคับแนบรูปถ่ายหน้าตรง (พื้นหลังเรียบ / สีขาว / สีฟ้า) ก่อนส่งใบสมัคร'; stP.style.color = '#0369A1'; }
    const st2 = document.getElementById('lblExtSlipStatus');
    if (st2) { st2.textContent = 'แนบสลิปโอนเงินต้นฉบับที่มี QR ธนาคารชัดเจน'; st2.style.color = '#475569'; }
    toast('ล้างแบบร่างเรียบร้อยแล้ว');
  }

  async function submitExternalExam(ev) {
    if (ev) ev.preventDefault();
    if (_isSubmitting) return;
    showErr('');
    const client = sb();
    if (!client) return;
    const selectedKeys = [];
    document.querySelectorAll('.ext-hsk-exam-chk:checked').forEach((chk) => {
      selectedKeys.push({ key: chk.getAttribute('data-key') });
    });
    if (selectedKeys.length === 0) { showErr('กรุณาเลือกรอบสอบ HSK / YCT อย่างน้อย 1 รายการ'); return; }
    const fullNameTh = String(document.getElementById('extHskNameTh')?.value || '').trim();
    const fullNameEn = String(document.getElementById('extHskNameEn')?.value || '').trim().toUpperCase();
    const idType = String(document.getElementById('extHskIdType')?.value || 'citizen').trim();
    const idValue = normalizeThaiDigits(document.getElementById('extHskIdNo')?.value || '').trim();
    const birthDate = String(document.getElementById('extHskDob')?.value || '').trim();
    const nationality = String(document.getElementById('extHskNationality')?.value || '').trim();
    const email = String(document.getElementById('extHskEmail')?.value || '').trim();
    const lineId = String(document.getElementById('extHskLine')?.value || '').trim();
    const phone = String(document.getElementById('extHskPhone')?.value || '').trim();
    const duration = String(document.getElementById('extHskDuration')?.value || '').trim();
    const resultDelivery = String(document.querySelector('input[name="extHskDelivery"]:checked')?.value || 'รับเอง');
    const shipAddr = String(document.getElementById('extHskShipAddr')?.value || '').trim();
    if (!fullNameTh || !fullNameEn) { showErr('กรุณากรอกชื่อ-นามสกุลทั้งภาษาไทยและภาษาอังกฤษ'); return; }
    if (idType === 'citizen' && !validateThaiCid(idValue)) { showErr('เลขบัตรประชาชน 13 หลักไม่ถูกต้อง'); return; }
    if (idType === 'passport' && idValue.replace(/[\s-]/g, '').length < 5) { showErr('กรุณากรอกเลขพาสปอร์ตให้ถูกต้อง'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) { showErr('กรุณาระบุวันเดือนปีเกิดรูปแบบ YYYY-MM-DD (เช่น 2000-01-31)'); return; }
    if (!nationality || !email || !lineId || phone.replace(/\D/g, '').length < 8 || !duration) { showErr('กรุณากรอกข้อมูลให้ครบทั้ง 7 หัวข้อ'); return; }
    if (resultDelivery === 'จัดส่งผลสอบ' && shipAddr.length < 8) { showErr('กรุณากรอกที่อยู่จัดส่งผลสอบให้ครบถ้วน'); return; }
    if (!_idCardFile) { showErr('กรุณาแนบสำเนาบัตรประชาชน / พาสปอร์ตก่อนยืนยันการสมัคร'); return; }
    if (!_photoFile) { showErr('กรุณาแนบรูปถ่ายหน้าตรงสำหรับบัตรเข้าห้องสอบ HSK / YCT'); return; }
    if (!_slipFile) { showErr('กรุณาแนบสลิปโอนเงินค่าสมัครสอบ'); return; }

    _isSubmitting = true;
    const btn = document.getElementById('btnExtHskSubmit');
    if (btn) btn.disabled = true;
    try {
      let slipRef = '';
      let slipSha256 = '';
      if (global.OcaSlipGuard && typeof global.OcaSlipGuard.verifySlipBeforeUpload === 'function') {
        const vr = await global.OcaSlipGuard.verifySlipBeforeUpload(_slipFile, client, { requireBankQr: true, checkAge: true, reserve: false, amount: recalcTotal() });
        const qrSoftCodes = new Set(['NO_QR_FOUND', 'IMAGE_DECODE_FAILED', 'INVALID_QR_CRC', 'INVALID_SLIP_QR']);
        if (vr && vr.blocked) {
          if (vr.code && qrSoftCodes.has(String(vr.code).toUpperCase()) && String(_slipFile.type || 'image/').startsWith('image/')) {
            slipRef = 'MANUAL_QR_REVIEW_' + Date.now();
            slipSha256 = (vr && vr.sha256) ? vr.sha256 : '';
          } else {
            throw new Error(vr.reason || 'สลิปโอนเงินไม่ผ่านการตรวจสอบ');
          }
        } else {
          slipRef = vr && vr.transRef ? vr.transRef : '';
          slipSha256 = vr && vr.sha256 ? vr.sha256 : '';
        }
      }
      const upClient = anonStorageClient();
      const idRes = await global.OcaIdCardDraft.uploadIdCardCopy(upClient, _idCardFile, { mode: 'anon' });
      const photoPath = `online_ext_hsk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error: pUpErr } = await upClient.storage.from('student-photos').upload(photoPath, _photoFile, { contentType: _photoFile.type || 'image/jpeg', upsert: false });
      if (pUpErr) throw pUpErr;
      const slipPath = `slips/slip_ext_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error: sUpErr } = await upClient.storage.from('payment-slips').upload(slipPath, _slipFile, { contentType: _slipFile.type || 'image/jpeg', upsert: false });
      if (sUpErr) throw sUpErr;

      const resp = await callBridge({
        action: 'hsk_ext_submit',
        payload: {
          full_name_th: fullNameTh,
          full_name_en: fullNameEn,
          id_type: idType,
          citizen_id: idType === 'citizen' ? idValue.replace(/\D/g, '') : '',
          passport_no: idType === 'passport' ? idValue.replace(/[\s-]/g, '').toUpperCase() : '',
          id_card_path: idRes.path,
          photo_url: photoPath,
          birth_date: birthDate,
          nationality,
          email,
          line_id: lineId,
          phone_number: phone,
          chinese_study_duration: duration,
          exam_items: selectedKeys,
          result_delivery_method: resultDelivery,
          shipping_address: resultDelivery === 'จัดส่งผลสอบ' ? shipAddr : '',
          slip_url: slipPath,
          slip_ref: slipRef,
          slip_sha256: slipSha256
        }
      });
      if (!resp.ok || !resp.data || !resp.data.success) {
        throw new Error((resp.data && resp.data.message) || 'ส่งใบสมัครไม่สำเร็จ');
      }
      const refCode = resp.data.ref_code;
      if (_draftCtrl) await _draftCtrl.clearDraft();
      _idCardFile = null;
      _slipFile = null;
      const doneBox = document.getElementById('boxExtHskDone');
      if (doneBox) {
        doneBox.innerHTML = `<div style="padding:14px; border-radius:12px; background:#DCFCE7; border:1.5px solid #16A34A; color:#14532D; text-align:center;"><div style="font-size:15px; font-weight:800;">ส่งใบสมัครสอบ HSK / YCT เรียบร้อยแล้ว</div><div style="margin:6px 0; font-size:20px; font-family:monospace; font-weight:900;">${esc(refCode)}</div><div style="font-size:12.5px;">กรุณาบันทึกรหัสอ้างอิงนี้ไว้ใช้ตรวจสอบสถานะการอนุมัติสลิป</div></div>`;
        doneBox.classList.remove('st-hidden');
      }
      document.getElementById('formExtHsk')?.classList.add('st-hidden');
      toast(`ส่งใบสมัครสำเร็จ รหัสอ้างอิง ${refCode}`);
    } catch (err) {
      showErr(err && err.message ? err.message : String(err));
    } finally {
      _isSubmitting = false;
      if (btn) btn.disabled = false;
    }
  }

  async function checkExternalStatus(ev) {
    if (ev) ev.preventDefault();
    const refCode = String(document.getElementById('inpExtStatusRef')?.value || '').trim().toUpperCase();
    const verify = String(document.getElementById('inpExtStatusVerify')?.value || '').trim();
    const out = document.getElementById('boxExtStatusResult');
    if (!out) return;
    out.innerHTML = '<div style="padding:10px; color:#64748B;">กำลังตรวจสอบ...</div>';
    const resp = await callBridge({ action: 'hsk_ext_status', ref_code: refCode, verify });
    if (!resp.ok || !resp.data || !resp.data.success) {
      out.innerHTML = `<div style="padding:12px; border-radius:10px; background:#FEE2E2; color:#991B1B; font-size:13px;">${esc((resp.data && resp.data.message) || 'ไม่พบข้อมูลหรือรหัสยืนยันไม่ตรง')}</div>`;
      return;
    }
    const d = resp.data;
    const stColor = d.status === 'APPROVED' ? '#166534' : (d.status === 'REJECTED' ? '#991B1B' : '#92400E');
    const stBg = d.status === 'APPROVED' ? '#DCFCE7' : (d.status === 'REJECTED' ? '#FEE2E2' : '#FEF3C7');
    const codes = Array.isArray(d.exam_reg_codes) ? d.exam_reg_codes.filter(Boolean) : [];
    const codesHtml = codes.length
      ? `<div style="margin:6px 0;"><strong>รหัสสมัครสอบ HSK/YCT:</strong> ${codes.map((c) => `<span style="display:inline-block;padding:2px 8px;border-radius:6px;background:#E0F2FE;color:#0369A1;border:1px solid #38BDF8;font-family:monospace;font-weight:900;margin:0 3px;">${esc(c)}</span>`).join('')}</div>`
      : '';
    out.innerHTML = `<div style="padding:14px; border-radius:12px; background:${stBg}; border:1px solid ${stColor}; color:${stColor}; font-size:13px; line-height:1.6;">
      <div><strong>รหัสอ้างอิง:</strong> <span style="font-family:monospace;">${esc(d.ref_code)}</span></div>
      ${codesHtml}
      <div><strong>ผู้สมัคร:</strong> ${esc(d.full_name_th)}</div>
      <div><strong>ยอดรวม:</strong> ฿${Number(d.total_amount || 0).toLocaleString()}</div>
      <div><strong>สถานะ:</strong> ${esc(d.status)}${d.receipt_no ? ` (ใบเสร็จ #${esc(d.receipt_no)})` : ''}</div>
      ${d.reject_reason ? `<div><strong>เหตุผลตีกลับ:</strong> ${esc(d.reject_reason)}</div>` : ''}
      ${d.status === 'REJECTED' ? `<div style="margin-top:10px;"><input type="file" id="inpExtResubSlip" accept="image/jpeg,image/png,image/webp" onchange="OcaExternalExam.onResubSlipSelected(this)" class="st-input" /><button type="button" class="st-btn-primary" style="margin-top:6px; width:100%;" onclick="OcaExternalExam.submitResubSlip('${esc(d.ref_code)}')">ส่งสลิปใหม่</button></div>` : ''}
    </div>`;
  }

  function onResubSlipSelected(inp) {
    _resubSlipFile = inp && inp.files && inp.files[0] ? inp.files[0] : null;
  }

  async function submitResubSlip(refCode) {
    const verify = String(document.getElementById('inpExtStatusVerify')?.value || '').trim();
    const client = sb();
    if (!_resubSlipFile || !client) { toast('กรุณาแนบสลิปโอนเงินใหม่'); return; }
    try {
      let slipRef = '';
      let slipSha256 = '';
      if (global.OcaSlipGuard && typeof global.OcaSlipGuard.verifySlipBeforeUpload === 'function') {
        const vr = await global.OcaSlipGuard.verifySlipBeforeUpload(_resubSlipFile, client, { requireBankQr: true, checkAge: true, reserve: false });
        if (vr && vr.blocked) throw new Error(vr.reason || 'สลิปไม่ผ่านการตรวจสอบ');
        slipRef = vr && vr.transRef ? vr.transRef : '';
        slipSha256 = vr && vr.sha256 ? vr.sha256 : '';
      }
      const upClient = anonStorageClient();
      const slipPath = `slips/slip_ext_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error: upErr } = await upClient.storage.from('payment-slips').upload(slipPath, _resubSlipFile, { contentType: _resubSlipFile.type || 'image/jpeg', upsert: false });
      if (upErr) throw upErr;
      const resp = await callBridge({ action: 'hsk_ext_resubmit', ref_code: refCode, verify, slip_url: slipPath, slip_ref: slipRef, slip_sha256: slipSha256 });
      if (!resp.ok || !resp.data || !resp.data.success) throw new Error((resp.data && resp.data.message) || 'ส่งสลิปใหม่ไม่สำเร็จ');
      _resubSlipFile = null;
      toast('ส่งสลิปใหม่เรียบร้อยแล้ว');
      checkExternalStatus();
    } catch (err) {
      toast(err && err.message ? err.message : String(err));
    }
  }

  global.OcaExternalExam = {
    formatExamDisplayLabel,
    openExternalHskView,
    closeExternalHskView,
    switchExtTab,
    loadPublicExams,
    recalcTotal,
    onExtDeliveryChange,
    onIdCardSelected,
    onPhotoSelected,
    onSlipSelected,
    clearDraft,
    submitExternalExam,
    checkExternalStatus,
    onResubSlipSelected,
    submitResubSlip
  };
})(window);
