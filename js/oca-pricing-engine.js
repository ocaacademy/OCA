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
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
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

  return {
    DEFAULTS,
    FEE_KEYS,
    isShippingDelivery,
    isFeeRuleActive,
    resolveShippingCalcMode,
    calculateShippingFee,
    calculateOrderGrandTotal
  };
});
