/**
 * OCA Central Pricing & Fee Engine (v550)
 * Single source of truth shared across Staff Cashier, Public Kiosk, Student Portal, and Node.js Unit Tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.OcaPricingEngine = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  const DEFAULTS = Object.freeze({
    regFee: 300,
    shippingFee: 100,
    shippingCalcMode: 'per_item',
    discountAdult5: 200,
    discountAdult3: 100,
    discountKids: 100,
    discountArt: 100,
    discountMusic: 0
  });

  const FEE_KEYS = Object.freeze([
    'regFee', 'cardFee', 'otherRegFee', 'transferFee', 'shippingFee', 'shippingFeeCalcMode',
    'discountNormal', 'discountKids', 'discountOther',
    'lateRegPenalty', 'lateRegPenaltyKids',
    'disc_rule_adult5', 'disc_rule_adult3', 'disc_rule_kids', 'disc_rule_art', 'disc_rule_music'
  ]);

  function toLocalIsoDate(nowDate) {
    const d = nowDate instanceof Date ? nowDate : new Date();
    return new Date(d.getTime() + 7 * 3600000).toISOString().slice(0, 10);
  }

  function isShippingDelivery(method) {
    const s = String(method || '').trim().toLowerCase();
    if (!s) return false;
    if (s.includes('รับเอง') || s.includes('pickup') || s.includes('自取')) return false;
    return (
      s.includes('ส่งตำรา') ||
      s.includes('ส่งไปตามที่อยู่') ||
      s.includes('จัดส่ง') ||
      s.includes('พัสดุ') ||
      s.includes('ship') ||
      s.includes('delivery') ||
      s.includes('post') ||
      s.includes('邮寄') ||
      s.includes('寄送')
    );
  }

  function isFeeRuleActive(rule, nowDate) {
    if (!rule) return false;
    if (typeof rule !== 'object') return Number(rule) > 0;
    const mode = String(rule.mode || 'always').trim().toLowerCase();
    if (mode === 'disabled' || mode === 'off' || mode === 'false') return false;
    if (mode === 'period' || mode === 'daterange' || mode === 'date_range') {
      const today = toLocalIsoDate(nowDate);
      const start = String(rule.startDate || rule.start_date || '').split('T')[0];
      const end = String(rule.endDate || rule.end_date || '').split('T')[0];
      if (start && today < start) return false;
      if (end && today > end) return false;
    }
    return true;
  }

  function resolveShippingCalcMode(feeSource) {
    if (!feeSource || typeof feeSource !== 'object') return DEFAULTS.shippingCalcMode;
    const item = (feeSource.items && feeSource.items.shippingFeeCalcMode) || feeSource.shippingFeeCalcMode;
    if (item && String(item.mode || '').trim().toLowerCase() === 'per_order') return 'per_order';
    return 'per_item';
  }

  function calculateShippingFee(opts) {
    const cfg = opts || {};
    if (!cfg.isShipping || cfg.isExamOnly) return 0;
    const rate = Math.max(0, Number(cfg.unitRate) || 0);
    const units = Math.max(0, Number(cfg.units) || 0);
    if (rate <= 0 || units <= 0) return 0;
    const mode = String(cfg.calcMode || DEFAULTS.shippingCalcMode).trim().toLowerCase();
    if (mode === 'per_order') return rate;
    return rate * Math.max(1, units);
  }

  function calculateOrderGrandTotal(opts) {
    const p = opts || {};
    const base = Math.max(0, Number(p.baseAmount) || 0);
    const discNorm = Math.max(0, Number(p.normalDiscount) || 0);
    const discOther = Math.max(0, Number(p.otherDiscount) || 0);
    const netBase = Math.max(0, base - discNorm - discOther);
    const extras =
      Math.max(0, Number(p.regFee) || 0) +
      Math.max(0, Number(p.cardFee) || 0) +
      Math.max(0, Number(p.otherRegFee) || 0) +
      Math.max(0, Number(p.transferFee) || 0) +
      Math.max(0, Number(p.latePenalty) || 0) +
      Math.max(0, Number(p.extraBooksTotal) || 0) +
      Math.max(0, Number(p.extraExamsTotal) || 0) +
      Math.max(0, Number(p.shippingFee) || 0);
    return Math.max(0, netBase + extras);
  }

  function resolveCategoryDiscount(opts) {
    const p = opts || {};
    if (Number(p.latePenalty) > 0 || p.isNonTuitionOnly) return 0;
    if (Number(p.customCourseDisc) > 0) return Math.max(0, Number(p.customCourseDisc));
    const rules = p.feeRules || {};
    const nowDate = p.nowDate;
    const kidsRow = rules.disc_rule_kids || rules.discountKids || rules.discount_kids;
    const artRow = rules.disc_rule_art;
    const musicRow = rules.disc_rule_music;
    const adult3Row = rules.disc_rule_adult3;
    const adult5Row = rules.disc_rule_adult5 || rules.discountNormal;
    if (p.hasKids && isFeeRuleActive(kidsRow, nowDate)) return Math.max(0, Number(kidsRow.amount) || 0);
    if (p.hasArt && isFeeRuleActive(artRow, nowDate)) return Math.max(0, Number(artRow.amount) || 0);
    if (p.hasMusic && isFeeRuleActive(musicRow, nowDate)) return Math.max(0, Number(musicRow.amount) || 0);
    if (p.is3HrAdult && isFeeRuleActive(adult3Row, nowDate)) return Math.max(0, Number(adult3Row.amount) || 0);
    if (isFeeRuleActive(adult5Row, nowDate)) return Math.max(0, Number(adult5Row.amount) || 0);
    return 0;
  }

  function isMusicCourse(c) {
    if (!c) return false;
    const txt = String((c.code || '') + ' ' + (c.name || '') + ' ' + (c.level || '')).trim();
    return /กู่เจิง|ผีผา|เอ้อร์หู|ดนตรี|MUSIC|GUZHENG|PIPA|ERHU/i.test(txt);
  }

  function resolveLatePenalty(opts) {
    const p = opts || {};
    if (p.isNonTuitionOnly) return 0;
    // [v761] New students are always exempt from late registration penalty (charged entry fee only)
    if (p.isNewStudent === true) return 0;
    const items = Array.isArray(p.tuitionItems) ? p.tuitionItems : [];
    if (!items.length) return 0;
    const rules = p.feeRules || {};
    const nowDate = p.nowDate;
    const lateRuleKids = Object.prototype.hasOwnProperty.call(rules, 'lateRegPenaltyKids')
      ? rules.lateRegPenaltyKids
      : rules.lateRegPenalty;
    const lateRuleAdult = rules.lateRegPenalty;
    let baseKidsLate = isFeeRuleActive(lateRuleKids, nowDate) ? Math.max(0, Number(lateRuleKids.amount) || 0) : 0;
    let baseAdultLate = isFeeRuleActive(lateRuleAdult, nowDate) ? Math.max(0, Number(lateRuleAdult.amount) || 0) : 0;
    const customRules = Array.isArray(p.customLatePenaltyRules) ? p.customLatePenaltyRules : [];
    for (const cr of customRules) {
      if (!cr || String(cr.mode || 'always').toLowerCase() === 'disabled') continue;
      const parts = String(cr.name || '').split('|');
      const kAmt = Math.max(0, Number(parts[1] || 0));
      const aAmt = Math.max(0, Number(parts[2] ?? cr.amount ?? 0));
      const activeKids = kAmt > 0 && isFeeRuleActive({ mode: cr.mode, start_date: cr.start_date, end_date: cr.end_date, amount: kAmt }, nowDate);
      const activeAdult = aAmt > 0 && isFeeRuleActive({ mode: cr.mode, start_date: cr.start_date, end_date: cr.end_date, amount: aAmt }, nowDate);
      if (activeKids || activeAdult) {
        if (activeKids) baseKidsLate = kAmt;
        if (activeAdult) baseAdultLate = aAmt;
        break;
      }
    }
    const courseLateMap = p.courseLatePenalties || {};
    const isKidsFn = typeof p.isCourseKidsFn === 'function' ? p.isCourseKidsFn : (() => false);
    const isMusicFn = typeof p.isCourseMusicFn === 'function' ? p.isCourseMusicFn : isMusicCourse;
    return items.reduce((acc, c) => {
      // [v761] Chinese music courses are always exempt from late registration penalty
      if (isMusicFn(c)) return acc;
      const cQty = Math.max(1, Number(c && c.qty) || 1);
      const lp = courseLateMap['course_late_penalty_' + c.id] || courseLateMap['course_late_penalty_' + c.code];
      const lpMode = String((lp && lp.name) || '').trim().toLowerCase();
      if (lpMode === 'none') return acc;
      if (lp && Number(lp.amount || 0) > 0 && isFeeRuleActive(lp, nowDate)) return acc + (Number(lp.amount) * cQty);
      if (lpMode === 'kids') return acc + (baseKidsLate * cQty);
      if (lpMode === 'adult') return acc + (baseAdultLate * cQty);
      return acc + ((isKidsFn(c) ? baseKidsLate : baseAdultLate) * cQty);
    }, 0);
  }

  return {
    DEFAULTS,
    FEE_KEYS,
    isShippingDelivery,
    isFeeRuleActive,
    resolveShippingCalcMode,
    calculateShippingFee,
    calculateOrderGrandTotal,
    resolveCategoryDiscount,
    resolveLatePenalty
  };
});
