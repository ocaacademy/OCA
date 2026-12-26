/**
 * OCA Central Shared Utilities (v550)
 * Shared validators, DOB normalization, course category detection, and parcel tracking URLs.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.OcaSharedUtils = api;
    root.OCA_CENTRAL_CONFIG = api.CONFIG;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  const CONFIG = Object.freeze({
    SUPABASE_URL: 'https://bapsvgjgexjhqnykilse.supabase.co',
    SUPABASE_ANON_KEY: 'sb_publishable_LLxdgD2RTMYpl8ygAK3v9w_vRAbqpWQ',
    BUCKETS: Object.freeze({
      PAYMENT_SLIPS: 'payment-slips',
      STUDENT_PHOTOS: 'student-photos'
    }),
    SETTINGS_KEYS: Object.freeze({
      ACTIVE_TERM: 'active_academic_term',
      ENROLL_SCHEDULE: 'online_enroll_schedule',
      CASHIER_PAYEE: 'cfg_cashier_payee',
      SHIPPING_FEE: 'shippingFee',
      SHIPPING_CALC_MODE: 'shippingFeeCalcMode'
    }),
    TERMS_PER_YEAR: 5
  });

  function buildTrackingUrl(trackingNo) {
    const code = String(trackingNo || '').trim().toUpperCase();
    if (!code) return '';
    if (/^TH[0-9A-Z]+$/.test(code)) {
      return 'https://www.flashexpress.co.th/fle/tracking?se=' + encodeURIComponent(code);
    }
    if (/^[A-Z]{2}\d{9}TH$/.test(code)) {
      return 'https://track.thailandpost.co.th/?trackNumber=' + encodeURIComponent(code);
    }
    if (/^(KEX|KERRY|SHP|SDOF)[0-9A-Z-]+$/.test(code)) {
      return 'https://th.kex-express.com/th/track/?track=' + encodeURIComponent(code);
    }
    if (/^(82|83|61|62|63)\d{8,12}$/.test(code)) {
      return 'https://www.jtexpress.co.th/service/track?bills=' + encodeURIComponent(code);
    }
    return 'https://www.google.com/search?q=' + encodeURIComponent(code + ' tracking');
  }

  function validatePhone(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    return digits.length >= 8 && digits.length <= 15;
  }

  const THAI_PROVINCE_CODES = new Set([
    '10','11','12','13','14','15','16','17','18','19',
    '20','21','22','23','24','25','26','27',
    '30','31','32','33','34','35','36','37','38','39',
    '40','41','42','43','44','45','46','47','48','49',
    '50','51','52','53','54','55','56','57','58',
    '60','61','62','63','64','65','66','67',
    '70','71','72','73','74','75','76','77',
    '80','81','82','83','84','85','86',
    '90','91','92','93','94','95','96'
  ]);

  function validateThaiCitizenId(raw) {
    const norm = String(raw || '')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/[๐-๙]/g, (ch) => String(ch.charCodeAt(0) - 0x0E50))
      .replace(/[０-９]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10));
    const digits = norm.replace(/\D/g, '');
    if (!/^\d{13}$/.test(digits)) return false;
    const first = digits.charAt(0);
    if (first === '9') return false;
    const body12 = digits.slice(0, 12);
    if (/^(\d)\1{11}$/.test(body12)) return false;
    if ('01234567890123456789'.includes(body12) || '98765432109876543210'.includes(body12)) return false;
    if (/^0{7}$/.test(digits.slice(5, 12))) return false;
    const prov = digits.slice(1, 3);
    const dist = digits.slice(3, 5);
    if (first === '0') {
      if (!THAI_PROVINCE_CODES.has(prov) && !/^0[0-9]$/.test(prov)) return false;
    } else {
      if (!THAI_PROVINCE_CODES.has(prov) && prov !== '00') return false;
      if (prov !== '00' && dist === '00') return false;
    }
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      sum += parseInt(digits.charAt(i), 10) * (13 - i);
    }
    const check = (11 - (sum % 11)) % 10;
    return check === parseInt(digits.charAt(12), 10);
  }

  function validatePassportNo(raw) {
    const cleaned = String(raw || '').replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z0-9]{6,20}$/.test(cleaned)) return false;
    if (/^([A-Z0-9])\1{5,}$/.test(cleaned)) return false;
    return true;
  }

  function normalizeDobToIso(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    let d = 0, m = 0, y = 0;
    const isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    const slashMatch = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    const compactMatch = s.match(/^(\d{2})(\d{2})(\d{4})$/);
    if (isoMatch) {
      y = parseInt(isoMatch[1], 10);
      m = parseInt(isoMatch[2], 10);
      d = parseInt(isoMatch[3], 10);
    } else if (slashMatch) {
      d = parseInt(slashMatch[1], 10);
      m = parseInt(slashMatch[2], 10);
      y = parseInt(slashMatch[3], 10);
    } else if (compactMatch) {
      d = parseInt(compactMatch[1], 10);
      m = parseInt(compactMatch[2], 10);
      y = parseInt(compactMatch[3], 10);
    } else {
      return '';
    }
    if (y > 2400) y -= 543;
    if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return '';
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  function detectCourseCategory(course) {
    if (!course) return 'OTHER';
    if (course._isBookItem) return 'BOOKS';
    const codeUp = String(course.code || '').toUpperCase().trim();
    if (course._isExamItem || /^EXAM[-_]/i.test(codeUp)) return 'EXAM';
    const txt = ((course.code || '') + ' ' + (course.name || '') + ' ' + (course.level || '')).toLowerCase();
    if (txt.includes('ตำรา') || txt.includes('หนังสือ') || txt.includes('book') || txt.includes('สมุดคัด') || /^(TB|BK|BOOK)/.test(codeUp)) return 'BOOKS';
    if (txt.includes('hsk') || txt.includes('yct')) return 'HSK';
    if (txt.includes('สอบ') || txt.includes('exam') || txt.includes('test')) return 'EXAM';
    if (txt.includes('เด็ก') || txt.includes('kid') || txt.includes('เยาวชน') || /^K\d/.test(codeUp)) return 'KIDS';
    if (txt.includes('สนทนา') || txt.includes('convo') || txt.includes('สื่อสาร')) return 'CONVO';
    if (txt.includes('ศิลป') || txt.includes('วาด') || txt.includes('พู่กัน') || txt.includes('เขียนอักษร')) return 'ART';
    if (txt.includes('ดนตรี') || txt.includes('กู่เจิง') || txt.includes('ขลุ่ย') || txt.includes('ผีผา') || txt.includes('เอ้อหู') || txt.includes('หยางฉิน')) return 'MUSIC';
    if (txt.includes('ขั้นสูง') || txt.includes('ระดับสูง') || txt.includes('advanced') || /^OC3|^C3/.test(codeUp)) return 'ADV';
    if (txt.includes('ขั้นกลาง') || txt.includes('ระดับกลาง') || txt.includes('intermediate') || /^OC2|^C2/.test(codeUp)) return 'INT';
    if (txt.includes('ขั้นต้น') || txt.includes('ระดับต้น') || txt.includes('beginner') || txt.includes('พื้นฐาน') || txt.includes('พินอิน') || /^OC1|^C1/.test(codeUp)) return 'BEG';
    return 'OTHER';
  }

  function escapeHtml(raw) {
    return String(raw === null || raw === undefined ? '' : raw)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeCsvCell(val) {
    let s = String(val === null || val === undefined ? '' : val).replace(/\r?\n/g, ' ').trim();
    if (/^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function downloadCsv(filename, headers, rows) {
    if (typeof document === 'undefined' || typeof Blob === 'undefined') return false;
    const lines = [];
    if (Array.isArray(headers) && headers.length) {
      lines.push(headers.map(sanitizeCsvCell).join(','));
    }
    (Array.isArray(rows) ? rows : []).forEach((row) => {
      lines.push((Array.isArray(row) ? row : []).map(sanitizeCsvCell).join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = String(filename || 'export.csv');
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } catch (_) {}
    }, 200);
    return true;
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
    const ms = Math.max(500, Number(timeoutMs) || 15000);
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, ms) : null;
    try {
      const opts = (ctrl && !(options && options.signal))
        ? Object.assign({}, options || {}, { signal: ctrl.signal })
        : (options || {});
      return await fetch(url, opts);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  const _signedSlipCache = new Map();
  const _signedSlipInflight = new Map();
  let _slipJwtRefreshInflight = null;

  async function _ensurePrivateStorageAuthReady(supabaseClient, forceRefresh = false) {
    try {
      if (!supabaseClient || !supabaseClient.auth) return false;
      const hasWindow = typeof window !== 'undefined';
      const hasSessStore = typeof sessionStorage !== 'undefined';
      if (hasWindow && typeof window.ocaEnsureFreshStaffJwt === 'function') {
        const staffRaw = hasSessStore ? sessionStorage.getItem('oca_staff_sb_auth') : null;
        if (staffRaw) {
          return await window.ocaEnsureFreshStaffJwt(Boolean(forceRefresh));
        }
      }
      if (!forceRefresh && typeof supabaseClient.auth.getSession === 'function') {
        const sRes = await supabaseClient.auth.getSession().catch(() => null);
        if (sRes && sRes.data && sRes.data.session && sRes.data.session.access_token) {
          return true;
        }
        const hasPendingAuth = hasSessStore && Boolean(
          sessionStorage.getItem('oca_staff_sb_auth') || sessionStorage.getItem('oca_student_portal_session')
        );
        if (hasPendingAuth) {
          for (let i = 0; i < 8; i++) {
            await new Promise((r) => setTimeout(r, 250));
            const poll = await supabaseClient.auth.getSession().catch(() => null);
            if (poll && poll.data && poll.data.session && poll.data.session.access_token) {
              return true;
            }
          }
        }
        return false;
      }
      if (forceRefresh && typeof supabaseClient.auth.refreshSession === 'function') {
        if (_slipJwtRefreshInflight) return await _slipJwtRefreshInflight;
        _slipJwtRefreshInflight = (async () => {
          try {
            const { data, error } = await supabaseClient.auth.refreshSession();
            return Boolean(!error && data && data.session && data.session.access_token);
          } catch (refEx) {
            console.warn('[resolvePrivateSlipUrl] session refresh warn:', refEx && refEx.message ? refEx.message : refEx);
            return false;
          } finally {
            _slipJwtRefreshInflight = null;
          }
        })();
        return await _slipJwtRefreshInflight;
      }
    } catch (_) {}
    return false;
  }

  function clearSignedSlipCache() {
    _signedSlipCache.clear();
    _signedSlipInflight.clear();
  }

  function _extractPrivateSlipPath(relPathOrUrl) {
    if (!relPathOrUrl) return '';
    const s = String(relPathOrUrl).trim();
    if (!s || s.startsWith('data:')) return '';
    if (/^https?:\/\/[^/]+\/storage\/v1\/object\/sign\//i.test(s)) return '';
    const clean = s.replace(/^\/+/, '');
    if (/^payment-slips\//i.test(clean)) return clean.replace(/^payment-slips\//i, '').split('?')[0];
    if (/^slips\//i.test(clean)) return clean.split('?')[0];
    if (/^student_slip_/i.test(clean)) return clean.split('?')[0];
    const m = s.match(/\/(?:payment-slips|student-photos)\/((?:slips\/|student_slip_)[^?#]+)/i);
    return m ? m[1] : '';
  }

  async function resolvePrivateStorageUrl(supabaseClient, bucket, objPath, ttlSec = 3600, missingTtlMs = 15000) {
    const cleanBucket = String(bucket || '').trim();
    const cleanPath = String(objPath || '').trim().replace(/^\/+/, '');
    if (!cleanBucket || !cleanPath || !supabaseClient || !supabaseClient.storage) return '';
    const cacheKey = cleanBucket + '/' + cleanPath;
    const cached = _signedSlipCache.get(cacheKey);
    if (cached && cached.exp > Date.now()) {
      return cached.missing ? '' : (cached.url || '');
    }
    const inflight = _signedSlipInflight.get(cacheKey);
    if (inflight) return await inflight;
    const p = (async () => {
      try {
        const { data, error } = await supabaseClient.storage.from(cleanBucket).createSignedUrl(cleanPath, Number(ttlSec) || 3600);
        if (!error && data && data.signedUrl) {
          _signedSlipCache.set(cacheKey, { url: data.signedUrl, exp: Date.now() + 1800000 });
          return data.signedUrl;
        }
        _signedSlipCache.set(cacheKey, { url: '', missing: true, exp: Date.now() + (Number(missingTtlMs) || 15000) });
      } catch (_) {
        _signedSlipCache.set(cacheKey, { url: '', missing: true, exp: Date.now() + (Number(missingTtlMs) || 15000) });
      } finally {
        _signedSlipInflight.delete(cacheKey);
      }
      return '';
    })();
    _signedSlipInflight.set(cacheKey, p);
    return await p;
  }

  async function resolvePrivateSlipUrlsBatch(supabaseClient, relPathsOrUrls, ttlSec = 3600) {
    const out = new Map();
    const list = Array.isArray(relPathsOrUrls) ? relPathsOrUrls : [];
    if (!list.length || !supabaseClient || !supabaseClient.storage) return out;
    const bucket = CONFIG.BUCKETS.PAYMENT_SLIPS;
    const toSign = new Map(); // cleanPath -> [rawInputs]
    for (const raw of list) {
      if (!raw) continue;
      const s = String(raw).trim();
      if (!s) continue;
      if (s.startsWith('data:') || /^https?:\/\/[^/]+\/storage\/v1\/object\/sign\//i.test(s)) {
        out.set(raw, s);
        continue;
      }
      const objPath = _extractPrivateSlipPath(s);
      if (!objPath) continue;
      const cacheKey = bucket + '/' + objPath;
      const cached = _signedSlipCache.get(cacheKey);
      if (cached && cached.exp > Date.now()) {
        out.set(raw, cached.missing ? '' : (cached.url || ''));
        out.set(objPath, cached.missing ? '' : (cached.url || ''));
        continue;
      }
      if (!toSign.has(objPath)) toSign.set(objPath, []);
      toSign.get(objPath).push(raw);
    }
    const paths = Array.from(toSign.keys());
    if (!paths.length) return out;
    const authReady = await _ensurePrivateStorageAuthReady(supabaseClient, false);
    const missingTtl = authReady ? 15000 : 8000;
    const storageBucket = supabaseClient.storage.from(bucket);
    for (let i = 0; i < paths.length; i += 50) {
      const chunk = paths.slice(i, i + 50);
      try {
        if (typeof storageBucket.createSignedUrls === 'function') {
          const { data, error } = await storageBucket.createSignedUrls(chunk, Number(ttlSec) || 3600);
          if (!error && Array.isArray(data)) {
            data.forEach((row, idx) => {
              const p = (row && row.path) ? String(row.path) : chunk[idx];
              const signed = (row && !row.error && row.signedUrl) ? row.signedUrl : '';
              const cacheKey = bucket + '/' + p;
              _signedSlipCache.set(cacheKey, signed
                ? { url: signed, exp: Date.now() + 1800000 }
                : { url: '', missing: true, exp: Date.now() + missingTtl });
              out.set(p, signed);
              (toSign.get(p) || []).forEach((r) => out.set(r, signed));
            });
            continue;
          }
        }
      } catch (batchErr) {
        console.warn('[resolvePrivateSlipUrlsBatch] batch sign fallback:', batchErr && batchErr.message ? batchErr.message : batchErr);
      }
      await Promise.all(chunk.map(async (p) => {
        const signed = await resolvePrivateStorageUrl(supabaseClient, bucket, p, ttlSec, missingTtl);
        out.set(p, signed);
        (toSign.get(p) || []).forEach((r) => out.set(r, signed));
      }));
    }
    return out;
  }

  async function resolvePrivateSlipUrl(supabaseClient, relPathOrUrl, publicFallbackFn) {
    if (!relPathOrUrl) return '';
    const s = String(relPathOrUrl).trim();
    if (s.startsWith('data:') || /^https?:\/\/[^/]+\/storage\/v1\/object\/sign\//i.test(s)) return s;
    const objPath = _extractPrivateSlipPath(s);
    if (objPath && supabaseClient && supabaseClient.storage) {
      const authReady = await _ensurePrivateStorageAuthReady(supabaseClient, false);
      let signed = await resolvePrivateStorageUrl(
        supabaseClient,
        CONFIG.BUCKETS.PAYMENT_SLIPS,
        objPath,
        3600,
        authReady ? 15000 : 8000
      );
      if (!signed) {
        const cacheKey = CONFIG.BUCKETS.PAYMENT_SLIPS + '/' + String(objPath).trim().replace(/^\/+/, '');
        const cached = _signedSlipCache.get(cacheKey);
        if (cached && cached.missing) _signedSlipCache.delete(cacheKey);
        const refreshed = await _ensurePrivateStorageAuthReady(supabaseClient, true);
        if (refreshed) {
          signed = await resolvePrivateStorageUrl(supabaseClient, CONFIG.BUCKETS.PAYMENT_SLIPS, objPath, 3600, 15000);
        }
      }
      if (signed) return signed;
      console.warn('[resolvePrivateSlipUrl] signed URL unavailable for private slip:', objPath);
      return '';
    }
    return typeof publicFallbackFn === 'function' ? publicFallbackFn(relPathOrUrl) : s;
  }

  if (typeof window !== 'undefined') {
    window.ocaRunButtonAction = async function (btnOrId, asyncFn, opts) {
      const cfg = opts || {};
      const btn = typeof btnOrId === 'string' ? document.getElementById(btnOrId) : btnOrId;
      if (btn && btn.dataset && btn.dataset.ocaBusy === '1') return false;
      const origHtml = btn ? btn.innerHTML : '';
      const origDisabled = btn ? btn.disabled : false;
      if (btn) {
        btn.dataset.ocaBusy = '1';
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> ' + escapeHtml(cfg.loadingText || 'กำลังดำเนินการ...');
      }
      try {
        const res = await asyncFn();
        if (res !== false) {
          if (cfg.successTitle && typeof window.showToast === 'function') {
            window.showToast(cfg.successTitle, cfg.successMsg || '', 'success');
          }
          if (btn) {
            btn.innerHTML = '<i class="fa-solid fa-circle-check"></i> ' + escapeHtml(cfg.doneText || 'บันทึกสำเร็จแล้ว!');
            setTimeout(() => {
              if (btn) {
                btn.innerHTML = origHtml;
                btn.disabled = origDisabled;
                if (btn.dataset) delete btn.dataset.ocaBusy;
              }
            }, 2200);
            return res;
          }
        }
        if (btn) {
          btn.innerHTML = origHtml;
          btn.disabled = origDisabled;
          if (btn.dataset) delete btn.dataset.ocaBusy;
        }
        return res;
      } catch (err) {
        console.error('[ocaRunButtonAction]', err);
        if (typeof window.showToast === 'function') {
          window.showToast(cfg.errorTitle || 'ดำเนินการไม่สำเร็จ', (err && err.message) ? err.message : 'เกิดข้อผิดพลาด', 'error');
        }
        if (btn) {
          btn.innerHTML = origHtml;
          btn.disabled = origDisabled;
          if (btn.dataset) delete btn.dataset.ocaBusy;
        }
        return false;
      }
    };

    const _queuedMenus = [];
    window.registerOcaSystemMenu = function (menuDef) {
      if (!menuDef || !menuDef.key) return;
      const list = Array.isArray(window.OCA_SYSTEM_MENUS) ? window.OCA_SYSTEM_MENUS : _queuedMenus;
      if (!list.some(m => m && m.key === menuDef.key)) {
        list.push(Object.assign({ no: list.length + 1, icon: 'fa-circle-dot', color: '#10b981' }, menuDef));
      }
    };

    window.discoverOcaSystemMenus = function () {
      const list = window.OCA_SYSTEM_MENUS;
      if (!Array.isArray(list)) return;
      while (_queuedMenus.length > 0) {
        const item = _queuedMenus.shift();
        if (item && !list.some(m => m && m.key === item.key)) list.push(item);
      }
      document.querySelectorAll('#ocaSidebarMenu button[id^="btnNav"]').forEach(btn => {
        const oc = btn.getAttribute('onclick') || '';
        const m = oc.match(/switchNav\(\s*'([^']+)'\s*\)/);
        if (!m || !m[1]) return;
        const key = m[1].trim();
        if (!list.some(x => x && x.key === key)) {
          const label = (btn.textContent || '').replace(/\s+/g, ' ').trim() || key;
          list.push({ key, no: list.length + 1, name: label, desc: label, icon: 'fa-circle-dot', color: '#10b981' });
        }
      });
    };

    window.syncReportHubModuleCount = function () {
      const badge = document.getElementById('badgeReportHubModules');
      const desc = document.getElementById('lblReportHubMainDesc');
      const hiddenRepIds = new Set(['btnSubReportChecker', 'btnSubReportDeferral']);
      const count = Array.from(document.querySelectorAll('#subcatReports .oca-sub-item-btn'))
        .filter(b => !hiddenRepIds.has(b.id) && b.style.display !== 'none' && getComputedStyle(b).display !== 'none').length;
      if (badge && count > 0) {
        badge.textContent = count + ' โมดูลวิเคราะห์หลัก';
      }
      if (desc && count > 0 && /1[0-4](?=\s|大)/.test(desc.textContent || '')) {
        desc.textContent = (desc.textContent || '').replace(/1[0-4](?=\s|大)/, String(count));
      }
    };
    const _origApplyI18nFn = window.applySystemLanguage;
    if (typeof _origApplyI18nFn === 'function' && !_origApplyI18nFn.__ocaModSyncWrapped) {
      const _wrappedLang = function () {
        const r = _origApplyI18nFn.apply(this, arguments);
        if (typeof window.syncReportHubModuleCount === 'function') window.syncReportHubModuleCount();
        return r;
      };
      _wrappedLang.__ocaModSyncWrapped = true;
      window.applySystemLanguage = _wrappedLang;
    }

    window.syncAuditActionFilterOptions = function () {
      const sel = document.getElementById('selAuditActionFilter');
      if (!sel) return;
      const known = {
        STAFF_LEAVE_SUBMITTED: 'ยื่นใบลางาน (STAFF_LEAVE_SUBMITTED)',
        STAFF_LEAVE_STEP1_APPROVED: 'อนุมัติลางานขั้น 1 (STEP1)',
        STAFF_LEAVE_APPROVED: 'อนุมัติลางานสมบูรณ์ (APPROVED)',
        STAFF_LEAVE_REJECTED: 'ไม่อนุมัติลางาน (REJECTED)',
        STAFF_LEAVE_ATTACHMENT_ADDED: 'แนบเอกสารลางานเพิ่ม (ATTACHMENT)',
        LEAVE_APPROVERS_SAVED: 'ตั้งค่าสายอนุมัติลางาน (APPROVERS)',
        LEAVE_APPROVAL_UNAUTHORIZED: 'บล็อกการอนุมัติผิดสิทธิ์ (UNAUTHORIZED)',
        LEAVE_RETENTION_PURGE: 'ล้างประวัติลางานครบ 3 ปี (RETENTION)'
      };
      const existing = new Set(Array.from(sel.options).map(o => o.value));
      Object.keys(known).forEach(code => {
        if (!existing.has(code)) {
          const opt = document.createElement('option');
          opt.value = code;
          opt.textContent = known[code];
          sel.appendChild(opt);
          existing.add(code);
        }
      });
    };

    document.addEventListener('DOMContentLoaded', () => {
      window.discoverOcaSystemMenus();
      window.syncReportHubModuleCount();
      window.syncAuditActionFilterOptions();
      if (typeof window.syncDynamicSubmenuPermissions === 'function') {
        const origSync = window.syncDynamicSubmenuPermissions;
        window.syncDynamicSubmenuPermissions = function () {
          window.discoverOcaSystemMenus();
          return origSync.apply(this, arguments);
        };
      }
    });
    window.addEventListener('hashchange', () => {
      try {
        const curU = (typeof window.getSavedCurrentUser === 'function') ? window.getSavedCurrentUser() : null;
        if (!curU || typeof window.switchNav !== 'function') return;
        let h = String(window.location.hash || '').replace(/^#/, '').trim();
        if (h === 'reports') h = 'report';
        if (h === 'finance') h = 'financial';
        if (h === 'teacher_portal' || h === 'teacher-portal') h = 'teacher';
        if (h === 'leave') h = 'staff-leave';
        const allowed = ['dashboard', 'enroll', 'search', 'courses', 'card', 'receipts', 'financial', 'textbooks', 'shipping', 'report', 'settings', 'teacher', 'staff-leave'];
        if (allowed.includes(h)) {
          const target = (typeof window.hasUserPermission === 'function' && !window.hasUserPermission(h)) ? 'dashboard' : h;
          window.switchNav(target);
        }
      } catch (_) {}
    });
    const resolveFixedLearningModeByCourse = function (itemsOrCourse) {
      const arr = (Array.isArray(itemsOrCourse) ? itemsOrCourse : (itemsOrCourse ? [itemsOrCourse] : []))
        .filter(c => c && !c._isExamItem && String(c.level || '').toUpperCase() !== 'EXAM' && String(c.level || '').toUpperCase() !== 'BOOKS' && !/^BK-/i.test(String(c.code || '')));
      if (!arr.length) return 'Onsite';
      const modes = new Set();
      arr.forEach(c => {
        const code = String(c.code || c.id || '').trim().toUpperCase();
        const name = String(c.name || c.title || '').trim();
        const hasOn = /online/i.test(name);
        const hasOs = /onsite/i.test(name);
        if (/hybrid/i.test(name) || (hasOn && hasOs)) modes.add('Hybrid');
        else if (hasOn || /^(O[A-Z0-9]|SS)/i.test(code)) modes.add('Online');
        else modes.add('Onsite');
      });
      if (modes.has('Hybrid') || (modes.has('Online') && modes.has('Onsite'))) return 'Hybrid';
      return modes.has('Online') ? 'Online' : 'Onsite';
    };
    const formatExamDateThaiBe = function (isoStr) {
      const s = String(isoStr || '').trim();
      const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (!m) return s || '-';
      let y = Number(m[1]);
      if (y > 2400) y -= 543;
      return `${m[3]}/${m[2]}/${y}`;
    };
    const getExamRegWindowStatus = function (ex, nowDate) {
      if (!ex) return { open: true, reason: 'OPEN', labelTh: 'เปิดรับสมัคร', labelEn: 'Open', labelZh: '开放报名' };
      const openD = String(ex.regOpenDate || (ex._examMeta && ex._examMeta.regOpenDate) || '').trim();
      const closeD = String(ex.regCloseDate || (ex._examMeta && ex._examMeta.regCloseDate) || '').trim();
      const today = nowDate ? String(nowDate).slice(0, 10) : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      if (openD && today < openD) return { open: false, reason: 'NOT_YET_OPEN', labelTh: `ยังไม่เปิดรับสมัคร (เปิด ${formatExamDateThaiBe(openD)})`, labelEn: `Opens ${formatExamDateThaiBe(openD)}`, labelZh: `未开放 (${formatExamDateThaiBe(openD)})` };
      if (closeD && today > closeD) return { open: false, reason: 'CLOSED', labelTh: `ปิดรับสมัครแล้ว (ปิด ${formatExamDateThaiBe(closeD)})`, labelEn: `Closed ${formatExamDateThaiBe(closeD)}`, labelZh: `已截止 (${formatExamDateThaiBe(closeD)})` };
      return { open: true, reason: 'OPEN', labelTh: 'เปิดรับสมัคร', labelEn: 'Open', labelZh: '开放报名' };
    };
    const formatExamReceiptRemarks = function (examItems) {
      const arr = Array.isArray(examItems) ? examItems.filter(Boolean) : [];
      if (!arr.length) return '';
      return arr.map(ex => {
        const parts = [];
        const eDate = ex.examDate || ex.ed || '';
        const aDate = ex.admitCardDate || ex.ac || '';
        const time = ex.time || ex.tm || '';
        const room = ex.room || ex.rm || '';
        if (eDate) parts.push(`วันสอบ: ${formatExamDateThaiBe(eDate)}${time ? ` (${time})` : ''}`);
        if (aDate) parts.push(`วันรับบัตรสอบ: ${formatExamDateThaiBe(aDate)}`);
        if (room) parts.push(`ห้องสอบ: ${room}`);
        return parts.join(' | ');
      }).filter(Boolean).join(' / ');
    };
    window.resolveFixedLearningModeByCourse = resolveFixedLearningModeByCourse;
    const resolveCourseLearningModePolicy = function (itemsOrCourse, courseModesMap) {
      const arr = (Array.isArray(itemsOrCourse) ? itemsOrCourse : (itemsOrCourse ? [itemsOrCourse] : []))
        .filter(c => c && !c._isExamItem && String(c.level || '').toUpperCase() !== 'EXAM' && String(c.level || '').toUpperCase() !== 'BOOKS' && !/^BK-/i.test(String(c.code || '')));
      if (!arr.length) return { mode: 'Onsite', locked: true, configured: '' };
      const map = (courseModesMap && typeof courseModesMap === 'object') ? courseModesMap : {};
      let anyFlexible = false;
      let anyConfigured = '';
      const fixedModes = new Set();
      arr.forEach(c => {
        const cid = String(c.id || '').trim();
        const ccode = String(c.code || '').trim();
        const raw = String(map['course_mode_' + cid] || map['course_mode_' + ccode] || map[cid] || map[ccode] || map[cid.toUpperCase()] || map[ccode.toUpperCase()] || '').trim();
        if (/^flexible$/i.test(raw)) {
          anyFlexible = true;
          if (!anyConfigured) anyConfigured = 'Flexible';
          fixedModes.add(resolveFixedLearningModeByCourse([c]));
        } else if (/^(Onsite|Online|Hybrid)$/i.test(raw)) {
          const norm = /^online$/i.test(raw) ? 'Online' : (/^hybrid$/i.test(raw) ? 'Hybrid' : 'Onsite');
          if (!anyConfigured) anyConfigured = norm;
          fixedModes.add(norm);
        } else {
          fixedModes.add(resolveFixedLearningModeByCourse([c]));
        }
      });
      const mode = (fixedModes.has('Hybrid') || (fixedModes.has('Online') && fixedModes.has('Onsite')))
        ? 'Hybrid'
        : (fixedModes.has('Online') ? 'Online' : 'Onsite');
      return { mode, locked: !anyFlexible, configured: anyConfigured };
    };
    const ocaIsReturnedFromDrop = function (studentObj) {
      if (!studentObj) return false;
      const st = String(studentObj.status || '').trim().toUpperCase();
      if (!st || st === 'DROPPED' || st === 'DELETED' || st.includes('ดรอป') || st.includes('ลาออก')) return false;
      return /\[(?:คืนสภาพ|กลับมาจากดรอป)/.test(String(studentObj.notes || ''));
    };
    window.resolveCourseLearningModePolicy = resolveCourseLearningModePolicy;
    window.ocaIsReturnedFromDrop = ocaIsReturnedFromDrop;
    window.formatExamDateThaiBe = formatExamDateThaiBe;
    window.getExamRegWindowStatus = getExamRegWindowStatus;
    window.formatExamReceiptRemarks = formatExamReceiptRemarks;
    window.selectBatchTransferFirstN = function (nOrHalf) {
      const cbs = Array.from(document.querySelectorAll('#tbBatchTransferStudents .chk-batch-student'));
      if (!cbs.length) return;
      const count = nOrHalf === 'half' ? Math.ceil(cbs.length / 2) : Math.max(0, Math.min(cbs.length, parseInt(nOrHalf, 10) || 0));
      cbs.forEach((cb, idx) => { cb.checked = idx < count; });
      if (typeof window.updateBatchTransferCount === 'function') window.updateBatchTransferCount();
    };
  }

  function formatExcelCsvCell(val, forceText) {
    let s = val == null ? '' : String(val);
    const trimmed = s.trim();
    const isLeadingZeroId = /^0\d{7,14}$/.test(trimmed);
    const isCitizenOrLongId = /^\d{12,17}$/.test(trimmed);
    if (forceText || isLeadingZeroId || isCitizenOrLongId) {
      return `"=""${trimmed.replace(/"/g, '""')}"""`;
    }
    if (/^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    return `"${s.replace(/"/g, '""')}"`;
  }

  function downloadExcelCsv(filename, headers, rows, options) {
    const opts = options || {};
    const textCols = new Set(Array.isArray(opts.textColumns) ? opts.textColumns : []);
    const lines = [];
    lines.push((headers || []).map((h) => `"${String(h == null ? '' : h).replace(/"/g, '""')}"`).join(','));
    (rows || []).forEach((row) => {
      lines.push(row.map((cell, idx) => formatExcelCsvCell(cell, textCols.has(idx))).join(','));
    });
    if (Array.isArray(opts.totalRow) && opts.totalRow.length > 0) {
      lines.push(opts.totalRow.map((cell) => formatExcelCsvCell(cell, false)).join(','));
    }
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || 'OCA_Report.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  function exportHtmlTableToExcelCsv(tableOrSelector, filename, options) {
    const el = typeof tableOrSelector === 'string' ? document.querySelector(tableOrSelector) : tableOrSelector;
    if (!el) return false;
    const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
    const headerRow = el.querySelector('thead tr');
    const headers = headerRow ? Array.from(headerRow.querySelectorAll('th,td')).map((c) => clean(c.textContent)) : [];
    const rows = [];
    el.querySelectorAll('tbody tr').forEach((tr) => {
      if (tr.style && tr.style.display === 'none') return;
      const tds = Array.from(tr.querySelectorAll('td,th'));
      if (tds.length === 1 && tds[0].colSpan > 1) return;
      rows.push(tds.map((c) => clean(c.textContent)));
    });
    const footRow = el.querySelector('tfoot tr');
    const totalRow = footRow ? Array.from(footRow.querySelectorAll('td,th')).map((c) => clean(c.textContent)) : null;
    downloadExcelCsv(filename, headers, rows, { ...(options || {}), totalRow: totalRow || (options && options.totalRow) || null });
    return true;
  }

  return {
    CONFIG,
    buildTrackingUrl,
    validatePhone,
    validateThaiCitizenId,
    validatePassportNo,
    normalizeDobToIso,
    detectCourseCategory,
    escapeHtml,
    sanitizeCsvCell,
    downloadCsv,
    formatExcelCsvCell,
    downloadExcelCsv,
    exportHtmlTableToExcelCsv,
    fetchWithTimeout,
    resolvePrivateStorageUrl,
    clearSignedSlipCache,
    resolvePrivateSlipUrlsBatch,
    resolvePrivateSlipUrl
  };
});
