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

  function validateThaiCitizenId(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (!/^\d{13}$/.test(digits)) return false;
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      sum += parseInt(digits.charAt(i), 10) * (13 - i);
    }
    const check = (11 - (sum % 11)) % 10;
    return check === parseInt(digits.charAt(12), 10);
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

  return {
    CONFIG,
    buildTrackingUrl,
    validatePhone,
    validateThaiCitizenId,
    normalizeDobToIso,
    detectCourseCategory
  };
});
