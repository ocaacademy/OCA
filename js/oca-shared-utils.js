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
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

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
    const code = String(course.code || '').toUpperCase();
    const name = String(course.name || '').toUpperCase();
    const joined = code + ' ' + name;
    if (/^(TB|BK|BOOK)|ตำรา|หนังสือ|สมุดคัด/.test(joined)) return 'BOOKS';
    if (/HSK|YCT|สอบวัดระดับ|EXAM/.test(joined)) return 'EXAM';
    if (/KID|เด็ก|KIDS|เยาวชน/.test(joined)) return 'KIDS';
    if (/ART|วาด|ศิลป|พู่กัน/.test(joined)) return 'ART';
    if (/MUSIC|ดนตรี|กู่เจิง|ขลุ่ย|เอ้อหู|หยางฉิน/.test(joined)) return 'MUSIC';
    if (/CONVO|สนทนา/.test(joined)) return 'CONVO';
    if (/ADV|สูง|ระดับสูง/.test(joined)) return 'ADV';
    if (/INT|กลาง|ระดับกลาง/.test(joined)) return 'INT';
    if (/BEG|ต้น|พื้นฐาน/.test(joined)) return 'BEG';
    return 'OTHER';
  }

  return {
    buildTrackingUrl,
    validatePhone,
    validateThaiCitizenId,
    normalizeDobToIso,
    detectCourseCategory
  };
});
