/* ============================================================================
 * OCA SLIP ANTI-FRAUD GUARD MODULE (v217)
 * - Genuine EMVCo CRC-16/CCITT-FALSE validation (Tag 63)
 * - Strict Thai Bank Mini-QR / EMVCo parser (zero fabricated TX_ refs)
 * - Unified Slip Lock Keys across Public Kiosk & Offline Enrollment
 * - 64-bit Perceptual Hash (dHash) via Canvas for cropped/recompressed slips
 * - Blacklist persistence for fake/duplicate rejected slips
 * - Receiving Bank Account Comparison & Slip Age Guard
 * ============================================================================ */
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

  const DEFAULT_SLIP_GUARD_CONFIG = Object.freeze({
    strictCrc16: true,
    maxSlipAgeDays: 7,
    bankName: 'ธนาคารกรุงเทพ / กสิกรไทย (บัญชีโรงเรียน)',
    bankAccountName: 'โรงเรียนวิทยสถานแห่งวัฒนธรรมตะวันออก (OCA)',
    bankAccountNo: '',
    bankApiProvider: 'disabled', // 'disabled' | 'slipok' | 'easyslip'
    autoBlacklistFakeSlip: true
  });

  let _cachedSlipGuardConfig = { ...DEFAULT_SLIP_GUARD_CONFIG };

  function escapeGuardHtml(str) {
    if (typeof global.escapeHtml === 'function') return global.escapeHtml(str);
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Standard EMVCo CRC-16/CCITT-FALSE
   * Poly: 0x1021, Init: 0xFFFF, RefIn: false, RefOut: false, XorOut: 0x0000
   */
  function computeEmvCoCrc16(payloadStr) {
    const str = String(payloadStr || '');
    let crc = 0xFFFF;
    for (let i = 0; i < str.length; i++) {
      crc ^= (str.charCodeAt(i) & 0xFF) << 8;
      for (let bit = 0; bit < 8; bit++) {
        if ((crc & 0x8000) !== 0) {
          crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
        } else {
          crc = (crc << 1) & 0xFFFF;
        }
      }
    }
    return (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
  }

  /**
   * Verify Tag 63 (6304XXXX) EMVCo CRC-16 checksum on raw QR payload
   */
  function verifyEmvCoCrc16(rawQr) {
    const raw = String(rawQr || '').trim();
    if (raw.length < 12) {
      return { hasCrcTag: false, valid: false, expected: '', actual: '' };
    }
    // Standard EMVCo places 6304XXXX at the tail of the QR payload
    const tailPrefix = raw.slice(-8, -4);
    if (tailPrefix === '6304') {
      const dataPart = raw.slice(0, -4);
      const actual = raw.slice(-4).toUpperCase();
      if (!/^[0-9A-F]{4}$/.test(actual)) {
        return { hasCrcTag: true, valid: false, expected: computeEmvCoCrc16(dataPart), actual };
      }
      const expected = computeEmvCoCrc16(dataPart);
      return {
        hasCrcTag: true,
        valid: expected === actual,
        expected,
        actual
      };
    }
    return { hasCrcTag: false, valid: false, expected: '', actual: '' };
  }

  /**
   * Best-effort extraction of slip date (YYYY-MM-DD) from ITMX/bank transRef
   * Many Thai bank refs start with YYYYMMDD (e.g. 20261121...) or YYMMDD
   */
  function extractSlipDateFromRef(transRef) {
    const ref = String(transRef || '').trim();
    const mFull = ref.match(/(20[2-3]\d)(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/);
    if (mFull) {
      const y = Number(mFull[1]);
      const m = Number(mFull[2]);
      const d = Number(mFull[3]);
      const dt = new Date(y, m - 1, d);
      if (!isNaN(dt.getTime()) && dt.getFullYear() === y && dt.getMonth() === (m - 1) && dt.getDate() === d) {
        return dt;
      }
    }
    return null;
  }

  function evaluateSlipAge(slipDateOrRef, maxAgeDays) {
    const limit = Math.max(1, Number(maxAgeDays || _cachedSlipGuardConfig.maxSlipAgeDays || 7));
    let dt = null;
    if (slipDateOrRef instanceof Date && !isNaN(slipDateOrRef.getTime())) {
      dt = slipDateOrRef;
    } else if (typeof slipDateOrRef === 'string' && slipDateOrRef.trim()) {
      dt = extractSlipDateFromRef(slipDateOrRef);
      if (!dt && /^\d{4}-\d{2}-\d{2}/.test(slipDateOrRef)) {
        const parsed = new Date(slipDateOrRef);
        if (!isNaN(parsed.getTime())) dt = parsed;
      }
    }
    if (!dt) return { checked: false, ageDays: null, isExpired: false, limitDays: limit };
    const diffMs = Date.now() - dt.getTime();
    const ageDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));
    const localDateIso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    return {
      checked: true,
      dateIso: localDateIso,
      ageDays,
      isExpired: ageDays > limit,
      limitDays: limit
    };
  }

  function isValidThaiBankSlipRef(refVal, courseName) {
    const cleanRef = String(refVal || '').trim();
    const cleanCourse = String(courseName || '').trim();
    if (!cleanRef || cleanRef.length < 6) return false;
    if (cleanCourse && cleanRef === cleanCourse) return false;
    if (/^(ONLINE_SLIP_VERIFIED|ONLINE_VERIFIED|TX_|UNVERIFIED_QR|หลักสูตร)/i.test(cleanRef)) return false;
    return /^[A-Za-z0-9_-]{6,64}$/.test(cleanRef);
  }

  /**
   * Strict Thai Bank Slip QR Parser (ITMX Mini-QR Standard)
   * - Explicitly REJECTS PromptPay / Bill Payment Receive QRs (A000000677010111/112/113/12006)
   * - Requires ITMX Mini-QR AID (0006000001) with 3-digit BOT bank code + transRef (>= 6 chars)
   * - Validates EMVCo CRC-16 when Tag 63 (6304XXXX) is present and 4-hex format on Tag 91 (9104XXXX)
   * - NEVER fabricates 'TX_' refs or falls back to merchant receive Tags 29/30/51
   */
  function parseThaiBankSlipQrStrict(qrRaw, opts = {}) {
    if (!qrRaw || typeof qrRaw !== 'string') return null;
    const raw = qrRaw.trim();
    const isItmx = raw.startsWith('00') && (raw.includes('0006000001') || raw.slice(4, 16) === '000600000101');
    const isPaymentReceiveQr = !isItmx && (
      raw.includes('A000000677010111') ||
      raw.includes('A000000677010112') ||
      raw.includes('A000000677010113') ||
      raw.includes('A000000677012006') ||
      raw.startsWith('000201010211') ||
      raw.startsWith('000201010212')
    );
    if (isPaymentReceiveQr) {
      return {
        valid: false,
        crcFailed: false,
        isPaymentQr: true,
        unverifiedQr: true,
        standard: 'PROMPTPAY_RECEIVE_QR',
        bankCode: '',
        transRef: '',
        crcValid: null,
        reason: _t(
          'ภาพนี้เป็น QR Code สำหรับสแกนจ่ายเงิน (PromptPay/Bill Payment) ไม่ใช่สลิปยืนยันการโอนเงิน กรุณาแนบภาพสลิปโอนเงินจริงจากแอปธนาคาร',
          'This image is a PromptPay/Bill Payment QR code, not a bank transfer slip. Please upload the transfer receipt slip from your banking app.',
          '此图片为收款二维码，并非银行转账凭证，请上传银行应用生成的正式转账水单。'
        ),
        qrRaw: raw,
        raw
      };
    }
    if (!isItmx) {
      return null;
    }

    const strictCrc16 = (opts.strictCrc16 !== undefined)
      ? Boolean(opts.strictCrc16)
      : Boolean(_cachedSlipGuardConfig.strictCrc16);
    const crcCheck = verifyEmvCoCrc16(raw);

    if (crcCheck.hasCrcTag && !crcCheck.valid && strictCrc16) {
      return {
        valid: false,
        crcFailed: true,
        unverifiedQr: true,
        standard: 'ITMX_MINI_QR',
        bankCode: '',
        transRef: '',
        crcValid: false,
        crcResult: crcCheck,
        reason: _t(
          'รหัสตรวจสอบความถูกต้อง EMVCo CRC-16 (Tag 63) ไม่ตรงกัน — สลิปอาจถูกดัดแปลงหรือปลอมแปลง',
          'EMVCo CRC-16 (Tag 63) checksum mismatch — slip may be altered or counterfeit',
          '校验码不匹配 — 凭条可能被篡改或伪造'
        ),
        qrRaw: raw,
        raw
      };
    }
    if (raw.length >= 12 && raw.slice(-8, -4) === '9104' && !/^[0-9A-Fa-f]{4}$/.test(raw.slice(-4))) {
      return {
        valid: false,
        crcFailed: true,
        unverifiedQr: true,
        standard: 'ITMX_MINI_QR',
        bankCode: '',
        transRef: '',
        crcValid: false,
        reason: _t(
          'รูปแบบรหัสตรวจสอบท้ายสลิป (Tag 91) ไม่ถูกต้อง — สลิปอาจถูกดัดแปลง',
          'Invalid ITMX Mini-QR checksum format (Tag 91) — slip may be altered',
          '凭条校验格式无效 — 凭条可能被篡改'
        ),
        qrRaw: raw,
        raw
      };
    }

    const outerTags = {};
    let idx = 0;
    const len = raw.length;
    while (idx + 4 <= len) {
      const tag = raw.slice(idx, idx + 2);
      const valLen = parseInt(raw.slice(idx + 2, idx + 4), 10);
      if (isNaN(valLen) || valLen < 0 || idx + 4 + valLen > len) break;
      outerTags[tag] = raw.slice(idx + 4, idx + 4 + valLen);
      idx += 4 + valLen;
    }

    let bankCode = '';
    let transRef = '';
    const standard = 'ITMX_MINI_QR';

    const tag00Val = outerTags['00'] || '';
    if (tag00Val) {
      let subIdx = 0;
      const subLen = tag00Val.length;
      while (subIdx + 4 <= subLen) {
        const subTag = tag00Val.slice(subIdx, subIdx + 2);
        const subValLen = parseInt(tag00Val.slice(subIdx + 2, subIdx + 4), 10);
        if (isNaN(subValLen) || subValLen < 0 || subIdx + 4 + subValLen > subLen) break;
        const subVal = tag00Val.slice(subIdx + 4, subIdx + 4 + subValLen);
        if (subTag === '01') bankCode = subVal;
        else if (subTag === '02') transRef = subVal;
        subIdx += 4 + subValLen;
      }
    }
    if (!transRef) {
      const match = tag00Val.match(/02(\d{2})([A-Za-z0-9_-]+)/);
      if (match) {
        const vLen = parseInt(match[1], 10);
        transRef = match[2].slice(0, vLen);
      }
    }
    if (!bankCode) {
      const matchB = tag00Val.match(/01(\d{2})(\d+)/);
      if (matchB) {
        const bLen = parseInt(matchB[1], 10);
        bankCode = matchB[2].slice(0, bLen);
      }
    }

    transRef = String(transRef || '').trim();
    bankCode = String(bankCode || '').trim();
    if (!transRef || transRef.length < 6 || !/^[A-Za-z0-9_-]{6,64}$/.test(transRef) || (bankCode && !/^\d{3}$/.test(bankCode))) {
      return {
        valid: false,
        crcFailed: false,
        unverifiedQr: true,
        standard,
        bankCode,
        transRef: '',
        crcValid: crcCheck.hasCrcTag ? crcCheck.valid : null,
        crcResult: crcCheck,
        reason: _t(
          'ไม่พบรหัสอ้างอิงธุรกรรมมาตรฐานธนาคารไทย (transRef) ใน QR — กรุณาอัปโหลดสลิปโอนเงินจริงจากแอปธนาคาร',
          'Valid Thai bank transaction reference (transRef) not found in QR — please upload the genuine bank slip',
          '二维码中未找到有效的泰国银行交易参考号，请上传银行应用生成的真实转账凭证'
        ),
        qrRaw: raw,
        raw
      };
    }

    const ageInfo = evaluateSlipAge(transRef, opts.maxSlipAgeDays);
    return {
      valid: true,
      crcFailed: false,
      unverifiedQr: false,
      standard,
      bankCode,
      transRef,
      crcValid: crcCheck.hasCrcTag ? crcCheck.valid : null,
      crcResult: crcCheck,
      slipAge: ageInfo,
      qrRaw: raw,
      raw
    };
  }

  /**
   * Unified Slip Lock Key Normalizer (Public Kiosk === Offline Enrollment)
   * Canonical keys:
   *  - used_slip_ref:<ref.slice(0,35)>
   *  - used_slip_hash:<sha256.slice(0,40)>
   *  - used_slip_dhash:<dhash.slice(0,16)>
   * Also returns legacy lookup keys so older rows in fee_settings are still matched.
   */
  function normalizeSlipLockKeys(ref, sha256, dhash) {
    const cleanRef = String(ref || '').trim();
    const cleanSha = String(sha256 || '').trim().toLowerCase();
    const cleanDhash = String(dhash || '').trim().toLowerCase();

    const refKey = cleanRef ? ('used_slip_ref:' + cleanRef.slice(0, 35)) : '';
    const hashKey = cleanSha ? ('used_slip_hash:' + cleanSha.slice(0, 35)) : '';
    const dhashKey = cleanDhash ? ('used_slip_dhash:' + cleanDhash.slice(0, 16)) : '';
    const blacklistKey = cleanRef ? ('blacklist_slip:' + cleanRef.slice(0, 35)) : '';

    const lookupSet = new Set();
    if (refKey) lookupSet.add(refKey);
    if (cleanRef && cleanRef.length > 35) lookupSet.add('used_slip_ref:' + cleanRef);
    if (blacklistKey) lookupSet.add(blacklistKey);
    if (hashKey) lookupSet.add(hashKey);
    if (cleanSha) {
      lookupSet.add('used_hash:' + cleanSha.slice(0, 39));
      lookupSet.add('used_slip_hash:' + cleanSha.slice(0, 34));
      lookupSet.add('used_slip_hash:' + cleanSha);
      lookupSet.add('used_hash:' + cleanSha);
    }
    if (dhashKey) lookupSet.add(dhashKey);

    return {
      cleanRef,
      cleanSha,
      cleanDhash,
      refKey,
      hashKey,
      dhashKey,
      blacklistKey,
      allLookupKeys: Array.from(lookupSet),
      buildLockRows(studentId, amount, nowIso) {
        const ts = nowIso || new Date().toISOString();
        const lockName = ('LOCKED:' + String(studentId || '')).slice(0, 90);
        const amt = Number(amount || 0);
        const rows = [];
        if (refKey) rows.push({ key: refKey, name: lockName, amount: amt, mode: 'SLIP_LOCK', updated_at: ts });
        if (hashKey) rows.push({ key: hashKey, name: lockName, amount: amt, mode: 'SLIP_LOCK', updated_at: ts });
        if (dhashKey) rows.push({ key: dhashKey, name: lockName, amount: amt, mode: 'SLIP_LOCK', updated_at: ts });
        return rows;
      }
    };
  }

  /**
   * 64-bit Perceptual Difference Hash (dHash) via 9x8 grayscale Canvas
   * Detects reused slips even after LINE recompression or slight cropping/resizing
   */
  async function computeSlipDHash(dataUri) {
    if (!dataUri || typeof document === 'undefined') return '';
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = dataUri;
      });
      const canvas = document.createElement('canvas');
      canvas.width = 9;
      canvas.height = 8;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return '';
      ctx.drawImage(img, 0, 0, 9, 8);
      const pixels = ctx.getImageData(0, 0, 9, 8).data;
      const gray = new Float32Array(72);
      for (let i = 0; i < 72; i++) {
        const p = i * 4;
        gray[i] = pixels[p] * 0.299 + pixels[p + 1] * 0.587 + pixels[p + 2] * 0.114;
      }
      let hex = '';
      let nibble = 0;
      let bitCount = 0;
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
          const left = gray[row * 9 + col];
          const right = gray[row * 9 + col + 1];
          nibble = (nibble << 1) | (left > right ? 1 : 0);
          bitCount++;
          if (bitCount === 4) {
            hex += nibble.toString(16);
            nibble = 0;
            bitCount = 0;
          }
        }
      }
      return hex.padStart(16, '0');
    } catch (err) {
      console.warn('[OcaSlipGuard.computeSlipDHash] Warning:', err);
      return '';
    }
  }

  function hammingDistanceHex64(h1, h2) {
    const a = String(h1 || '').trim().toLowerCase();
    const b = String(h2 || '').trim().toLowerCase();
    if (a.length !== 16 || b.length !== 16) return 64;
    let dist = 0;
    for (let i = 0; i < 16; i++) {
      let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
      if (isNaN(x)) return 64;
      while (x > 0) {
        dist += (x & 1);
        x >>= 1;
      }
    }
    return dist;
  }

  function isFakeOrDuplicateRejectReason(reason) {
    const r = String(reason || '').toLowerCase();
    return (
      r.includes('สลิปซ้ำ') ||
      r.includes('ปลอม') ||
      r.includes('ไม่พบรายการโอน') ||
      r.includes('duplicate') ||
      r.includes('fake') ||
      r.includes('forged')
    );
  }

  async function loadSlipGuardConfig(force = false, sbOverride = null) {
    const chBank = (global.OcaCentralHub && typeof global.OcaCentralHub.getBankPayment === 'function')
      ? global.OcaCentralHub.getBankPayment()
      : null;
    const applyCentralFallback = (cfg) => {
      if (!chBank) return cfg;
      if ((chBank.hasDbBankName || !cfg.bankName) && chBank.bankName) cfg.bankName = String(chBank.bankName).trim();
      const chHolder = chBank.accountName || chBank.accountHolder || '';
      if ((chBank.hasDbAccountName || !cfg.bankAccountName) && chHolder) cfg.bankAccountName = String(chHolder).trim();
      if ((chBank.hasDbAccountNo || !cfg.bankAccountNo) && chBank.accountNo) cfg.bankAccountNo = String(chBank.accountNo).trim();
      return cfg;
    };
    if (!force && global._ocaSlipGuardConfigLoaded) {
      return applyCentralFallback({ ..._cachedSlipGuardConfig });
    }
    try {
      if (global.OcaAppConfig && typeof global.OcaAppConfig.get === 'function') {
        const stored = await global.OcaAppConfig.get('slip_guard_config', null, force);
        if (stored && typeof stored === 'object') {
          _cachedSlipGuardConfig = applyCentralFallback({ ...DEFAULT_SLIP_GUARD_CONFIG, ...stored });
          global._ocaSlipGuardConfigLoaded = true;
          return { ..._cachedSlipGuardConfig };
        }
      }
      const sbClient = sbOverride || global._supabase;
      if (sbClient && typeof sbClient.from === 'function') {
        const { data: row, error: err } = await sbClient.from('app_settings').select('value').eq('key', 'slip_guard_config').maybeSingle();
        if (!err && row && row.value !== undefined && row.value !== null) {
          const parsed = (typeof row.value === 'string') ? JSON.parse(row.value) : row.value;
          if (parsed && typeof parsed === 'object') {
            _cachedSlipGuardConfig = applyCentralFallback({ ...DEFAULT_SLIP_GUARD_CONFIG, ...parsed });
            global._ocaSlipGuardConfigLoaded = true;
            return { ..._cachedSlipGuardConfig };
          }
        }
      }
    } catch (err) {
      console.warn('[OcaSlipGuard.loadSlipGuardConfig] Warning:', err);
    }
    return applyCentralFallback({ ..._cachedSlipGuardConfig });
  }

  async function saveSlipGuardConfig(partialCfg) {
    const merged = {
      ...DEFAULT_SLIP_GUARD_CONFIG,
      ..._cachedSlipGuardConfig,
      ...(partialCfg || {})
    };
    merged.strictCrc16 = Boolean(merged.strictCrc16);
    merged.autoBlacklistFakeSlip = Boolean(merged.autoBlacklistFakeSlip);
    merged.maxSlipAgeDays = Math.max(1, Math.min(365, Number(merged.maxSlipAgeDays) || 7));
    merged.bankName = String(merged.bankName || '').trim().slice(0, 120);
    merged.bankAccountName = String(merged.bankAccountName || '').trim().slice(0, 120);
    merged.bankAccountNo = String(merged.bankAccountNo || '').trim().slice(0, 40);
    if (!['disabled', 'slipok', 'easyslip'].includes(merged.bankApiProvider)) {
      merged.bankApiProvider = 'disabled';
    }
    _cachedSlipGuardConfig = merged;
    global._ocaSlipGuardConfigLoaded = true;
    if (global.OcaAppConfig && typeof global.OcaAppConfig.set === 'function') {
      return await global.OcaAppConfig.set('slip_guard_config', merged, 'security');
    }
    return false;
  }

  /**
   * Blacklist a rejected fake/duplicate slip instead of deleting its lock
   */
  async function blacklistRejectedSlip(studentId, slipRef, reason) {
    const sb = global._supabase;
    if (!sb) return { blacklisted: false, count: 0 };
    const cleanSid = String(studentId || '').trim();
    const cleanRef = String(slipRef || '').trim();
    const blName = ('BLACKLISTED:' + (cleanRef || cleanSid)).slice(0, 90);
    const nowIso = new Date().toISOString();
    let updatedCount = 0;
    try {
      const { data: lockedRows, error: fetchErr } = await sb
        .from('fee_settings')
        .select('key, amount')
        .in('name', [('LOCKED:' + cleanSid).slice(0, 90), ('PENDING:' + cleanSid).slice(0, 90)]);
      if (fetchErr) console.warn('[OcaSlipGuard.blacklistRejectedSlip] fetch warning:', fetchErr);
      const upsertBatch = [];
      if (Array.isArray(lockedRows) && lockedRows.length > 0) {
        for (const r of lockedRows) {
          upsertBatch.push({
            key: r.key,
            name: blName,
            amount: Number(r.amount || 0),
            mode: 'SLIP_BLACKLIST',
            updated_at: nowIso
          });
        }
      }
      if (cleanRef) {
        const keys = normalizeSlipLockKeys(cleanRef, '', '');
        if (keys.blacklistKey) {
          upsertBatch.push({
            key: keys.blacklistKey,
            name: blName,
            amount: 0,
            mode: 'SLIP_BLACKLIST',
            updated_at: nowIso
          });
        }
      } else if (upsertBatch.length === 0 && cleanSid) {
        upsertBatch.push({
          key: ('blacklist_slip:SID_' + cleanSid).slice(0, 50),
          name: blName,
          amount: 0,
          mode: 'SLIP_BLACKLIST',
          updated_at: nowIso
        });
      }
      if (upsertBatch.length > 0) {
        const { error: upErr } = await sb.from('fee_settings').upsert(upsertBatch, { onConflict: 'key' });
        if (upErr) throw upErr;
        updatedCount = upsertBatch.length;
      }
      return { blacklisted: true, count: updatedCount, label: blName, reason: String(reason || '') };
    } catch (err) {
      console.error('[OcaSlipGuard.blacklistRejectedSlip] error:', err);
      return { blacklisted: false, count: 0, error: err.message || String(err) };
    }
  }

  async function listBlacklistedSlips() {
    const sb = global._supabase;
    if (!sb) return [];
    try {
      const { data, error } = await sb
        .from('fee_settings')
        .select('key, name, amount, mode, updated_at')
        .or('mode.eq.SLIP_BLACKLIST,name.like.BLACKLISTED:%')
        .order('updated_at', { ascending: false })
        .limit(1000);
      if (error) {
        console.warn('[OcaSlipGuard.listBlacklistedSlips] query error:', error);
        return [];
      }
      return Array.isArray(data) ? data : [];
    } catch (err) {
      console.warn('[OcaSlipGuard.listBlacklistedSlips] error:', err);
      return [];
    }
  }

  async function removeBlacklistedSlip(key) {
    const sb = global._supabase;
    if (!sb || !key) return false;
    try {
      const { error } = await sb.from('fee_settings').delete().eq('key', String(key));
      if (error) throw error;
      return true;
    } catch (err) {
      console.error('[OcaSlipGuard.removeBlacklistedSlip] error:', err);
      return false;
    }
  }

  /**
   * Render school receiving bank comparison strip + slip age / unverified QR warnings
   * inside #modalVerifySlipVariance
   */
  function buildReceivingBankComparisonHtml(info) {
    const cfg = _cachedSlipGuardConfig || DEFAULT_SLIP_GUARD_CONFIG;
    const bankName = escapeGuardHtml(cfg.bankName || 'ยังไม่ได้ตั้งค่าชื่อธนาคาร');
    const accName = escapeGuardHtml(cfg.bankAccountName || 'โรงเรียนวิทยสถานแห่งวัฒนธรรมตะวันออก (OCA)');
    const accNo = escapeGuardHtml(cfg.bankAccountNo || 'ตั้งค่าเลขบัญชีได้ที่เมนู การตั้งค่า -> ป้องกันสลิป & อีเมล');
    const ageInfo = evaluateSlipAge(info && (info.slipRef || info.createdAt), cfg.maxSlipAgeDays);
    const hasRealRef = Boolean(info && isValidThaiBankSlipRef(info.slipRef, info.course));
    const isUnverified = Boolean(info && (info.unverifiedQr || !hasRealRef));
    const providerLabel = cfg.bankApiProvider === 'slipok'
      ? 'SlipOK API (Edge Function)'
      : (cfg.bankApiProvider === 'easyslip' ? 'EasySlip API (Edge Function)' : 'ตรวจมือ + QR EMVCo (ปิด Bank API)');

    let warningsHtml = '';
    if (isUnverified) {
      warningsHtml += `<div style="margin-top:8px; padding:8px 10px; border-radius:8px; background:#FEE2E2; border:1px solid #DC2626; color:#991B1B; font-size:12px; font-weight:700; display:flex; align-items:flex-start; gap:6px;"><i class="fa-solid fa-triangle-exclamation" style="margin-top:2px;"></i><span>สลิปนี้ไม่ผ่านการแกะรหัส QR อัตโนมัติ (UNVERIFIED_QR) กรุณาตรวจสอบยอดเงินเข้าบัญชีธนาคารจริงก่อนอนุมัติ</span></div>`;
    }
    if (ageInfo.checked && ageInfo.isExpired) {
      warningsHtml += `<div style="margin-top:8px; padding:8px 10px; border-radius:8px; background:#FEF3C7; border:1px solid #D97706; color:#92400E; font-size:12px; font-weight:700; display:flex; align-items:flex-start; gap:6px;"><i class="fa-solid fa-clock-rotate-left" style="margin-top:2px;"></i><span>คำเตือนอายุสลิป: วันที่บนรหัสสลิป (${escapeGuardHtml(ageInfo.dateIso)}) เก่ากว่ากำหนด ${ageInfo.limitDays} วัน (ผ่านมาแล้ว ${ageInfo.ageDays} วัน)</span></div>`;
    }

    return `
      <div id="boxVerifySlipBankCompare" style="background:#EFF6FF; border:1px solid #3B82F6; border-radius:10px; padding:10px 12px; color:#1E3A8A; font-size:12px; line-height:1.55;">
        <div style="font-weight:800; color:#1D4ED8; margin-bottom:4px; display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
          <span><i class="fa-solid fa-building-columns"></i> บัญชีรับโอนของโรงเรียน (เทียบกับสลิป)</span>
          <span style="font-size:10.5px; background:#DBEAFE; color:#1E40AF; padding:1px 7px; border-radius:999px; font-weight:700;">${escapeGuardHtml(providerLabel)}</span>
        </div>
        <div><strong>ธนาคาร:</strong> ${bankName}</div>
        <div><strong>ชื่อบัญชี:</strong> ${accName}</div>
        <div><strong>เลขบัญชี:</strong> <span style="font-family:monospace; font-weight:800;">${accNo}</span></div>
        ${warningsHtml}
      </div>
    `;
  }

  const _deletingPendingSlips = new Set();

  /**
   * Delete a pending slip from the review queue after mandatory Security PIN verification.
   * Preserves the student's profile row and logs SLIP_DELETED to security_audit_logs.
   */
  async function deletePendingSlipWithPin(studentId) {
    const sid = String(studentId || '').trim();
    if (!sid) return false;
    if (_deletingPendingSlips.has(sid)) return false;
    _deletingPendingSlips.add(sid);
    try {
      if (typeof global.requireSecurityPinVerification !== 'function') {
        if (typeof global.showToast === 'function') {
          global.showToast('ไม่สามารถตรวจสอบ PIN ได้', 'ไม่พบโมดูลยืนยันรหัส PIN ความปลอดภัย', 'error', 4000);
        }
        return false;
      }
      const pinOk = await global.requireSecurityPinVerification(
        'ยืนยันการลบสลิปรอตรวจสอบ',
        `ลบสลิปรอตรวจสอบของนักศึกษารหัส ${sid} ออกจากคิวอย่างถาวร`
      );
      if (!pinOk) return false;

      const sb = global._supabase;
      if (!sb) throw new Error('ไม่สามารถเชื่อมต่อฐานข้อมูลได้');

      const pendingKey = (typeof global.makeFeeSettingKey === 'function' && global.OCA_CONSTANTS?.FEE_KEY_PREFIXES?.PENDING_SLIP)
        ? global.makeFeeSettingKey(global.OCA_CONSTANTS.FEE_KEY_PREFIXES.PENDING_SLIP, sid)
        : ('pending_slip:' + sid);

      const { data: livePending, error: livePendErr } = await sb
        .from('fee_settings')
        .select('key,mode')
        .eq('key', pendingKey)
        .maybeSingle();
      if (livePendErr) throw livePendErr;

      const liveMode = String(livePending?.mode || '').toUpperCase();
      if (liveMode === 'APPROVING' || liveMode === 'APPROVED') {
        if (typeof global.showToast === 'function') {
          global.showToast('ไม่สามารถลบได้', 'รายการนี้ถูกอนุมัติหรือกำลังอนุมัติโดยเจ้าหน้าที่ท่านอื่นแล้ว', 'warning', 3500);
        }
        if (typeof global.loadPendingSlipsQueue === 'function') await global.loadPendingSlipsQueue();
        return false;
      }

      const { error: delErr } = await sb
        .from('fee_settings')
        .delete()
        .like('key', 'pending_slip%:' + sid);
      if (delErr) throw delErr;

      const { error: unlockErr } = await sb
        .from('fee_settings')
        .delete()
        .in('name', [('LOCKED:' + sid).slice(0, 90), ('PENDING:' + sid).slice(0, 90)]);
      if (unlockErr) console.warn('[OcaSlipGuard.deletePendingSlipWithPin] unlock warning:', unlockErr);
      try {
        if (/^HSKEXT-/i.test(sid)) {
          const { error: exRstErr } = await sb.from('hsk_external_registrations').update({ status: 'REJECTED', reject_reason: 'ลบสลิปโดยเจ้าหน้าที่' }).eq('ref_code', sid).eq('status', 'PENDING');
          if (exRstErr) console.warn('[OcaSlipGuard.deletePendingSlipWithPin] ext reset warn:', exRstErr.message);
        } else {
          const { error: stRstErr } = await sb.from('students').update({ status: 'ACTIVE' }).eq('student_id', sid).eq('status', 'PENDING_PAYMENT_VERIFICATION');
          if (stRstErr) console.warn('[OcaSlipGuard.deletePendingSlipWithPin] student reset warn:', stRstErr.message);
        }
      } catch (_) {}

      try {
        const actor = typeof global.getAuditActor === 'function'
          ? global.getAuditActor()
          : { username: 'staff', fullName: 'Staff', role: 'CASHIER', deviceId: '', deviceInfo: '' };
        const { error: audErr } = await sb.from('security_audit_logs').insert([{
          action: 'SLIP_DELETED',
          username: actor.username,
          full_name: actor.fullName,
          role: actor.role,
          device_id: actor.deviceId,
          device_info: actor.deviceInfo,
          details: `ลบสลิปรอตรวจสอบนักศึกษารหัส ${sid} ออกจากคิว (ยืนยัน PIN แล้ว)`,
          records: 1,
          status: 'SUCCESS'
        }]);
        if (audErr) console.warn('[OcaSlipGuard.deletePendingSlipWithPin] audit log warning:', audErr);
      } catch (audCatchErr) {
        console.warn('[OcaSlipGuard.deletePendingSlipWithPin] audit exception:', audCatchErr);
      }

      if (typeof global.broadcastOcaDataSync === 'function') {
        global.broadcastOcaDataSync('fee_settings', 'DELETE', { key: pendingKey });
      }
      if (typeof global.invalidateOcaReportCaches === 'function') {
        global.invalidateOcaReportCaches('students');
      }
      if (typeof global.showToast === 'function') {
        global.showToast('ลบสลิปเรียบร้อยแล้ว', `ลบสลิปรอตรวจสอบรหัส ${sid} ออกจากคิวแล้ว`, 'trash', 3500);
      }
      if (typeof global.showActivitySuccessPopup === 'function') {
        global.showActivitySuccessPopup('ลบสลิปรอตรวจสอบแล้ว', `ลบสลิปรอตรวจสอบของนักศึกษารหัส ${sid} ออกจากคิวเรียบร้อยแล้ว`, 'trash');
      }
      if (typeof global.loadPendingSlipsQueue === 'function') global.loadPendingSlipsQueue();
      if (typeof global.renderFinancialEmbeddedSlipsQueue === 'function') global.renderFinancialEmbeddedSlipsQueue();
      return true;
    } catch (err) {
      console.error('[OcaSlipGuard.deletePendingSlipWithPin] error:', err);
      if (typeof global.showToast === 'function') {
        global.showToast('ลบสลิปไม่สำเร็จ', err.message || 'เกิดข้อผิดพลาด', 'error', 4000);
      }
      return false;
    } finally {
      _deletingPendingSlips.delete(sid);
    }
  }

  function scanSlipQrMultiPass(img) {
    if (!img || typeof global.jsQR !== 'function' || typeof document === 'undefined') return '';
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    if (w < 16 || h < 16) return '';
    const cv = document.createElement('canvas');
    const tryCrop = (sx, sy, sw, sh, maxDim, contrastBoost) => {
      const scale = Math.min(2, maxDim / Math.max(sw || 1, sh || 1));
      cv.width = Math.max(1, Math.round(sw * scale));
      cv.height = Math.max(1, Math.round(sh * scale));
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      if (!ctx) return '';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
      const imgData = ctx.getImageData(0, 0, cv.width, cv.height);
      if (contrastBoost) {
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const g = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
          const v = Math.max(0, Math.min(255, (g - 128) * 1.55 + 128));
          d[i] = d[i + 1] = d[i + 2] = v;
        }
      }
      const qr = global.jsQR(imgData.data, cv.width, cv.height, { inversionAttempts: 'attemptBoth' });
      return (qr && qr.data) ? String(qr.data).trim() : '';
    };
    try {
      const passes = [
        [0, 0, w, h, 1600, false],
        [0, Math.floor(h * 0.48), w, Math.ceil(h * 0.52), 1800, false],
        [Math.floor(w * 0.35), Math.floor(h * 0.55), Math.ceil(w * 0.65), Math.ceil(h * 0.45), 1400, true],
        [0, Math.floor(h * 0.55), Math.ceil(w * 0.65), Math.ceil(h * 0.45), 1400, true],
        [0, 0, w, Math.ceil(h * 0.52), 1400, false]
      ];
      for (const [sx, sy, sw, sh, md, cb] of passes) {
        const found = tryCrop(sx, sy, sw, sh, md, cb);
        if (found) return found;
      }
      return '';
    } finally {
      cv.width = 0;
      cv.height = 0;
    }
  }

  async function releasePendingSlipReservation(sb, studentId) {
    const sid = String(studentId || '').trim();
    if (!sb || !sid || typeof sb.rpc !== 'function') return 0;
    try {
      const { data, error } = await sb.rpc('release_pending_slip_reservation', { p_student_id: sid });
      if (error) {
        console.warn('[OcaSlipGuard.releasePendingSlipReservation] warning:', error.message || error);
        return 0;
      }
      return Number(data || 0);
    } catch (err) {
      console.warn('[OcaSlipGuard.releasePendingSlipReservation] exception:', err && err.message ? err.message : err);
      return 0;
    }
  }

  async function checkSlipDuplicateForStaff(sb, info, studentId) {
    const client = sb || global._supabase;
    const sid = String(studentId || (info && info.studentId) || '').trim();
    if (!client || typeof client.rpc !== 'function') {
      return { checked: false, error: 'Database not connected', is_duplicate: false, is_blacklisted: false, colliding_receipts: [], colliding_locks: [], colliding_pending_sids: [], similar_dhash_matches: [] };
    }
    const rawRef = String((info && info.slipRef) || '').trim();
    const cleanRef = isValidThaiBankSlipRef(rawRef, info && info.course) ? rawRef : '';
    const cleanSha = String((info && info.slipSha256) || '').trim().toLowerCase();
    const cleanDh = String((info && info.slipDhash) || '').trim().toLowerCase();
    try {
      const { data, error } = await client.rpc('check_slip_duplicate_for_staff', {
        p_student_id: sid,
        p_trans_ref: cleanRef,
        p_sha256: cleanSha,
        p_dhash: cleanDh
      });
      if (error) {
        console.error('[OcaSlipGuard.checkSlipDuplicateForStaff] RPC error:', error);
        return { checked: false, error: error.message || String(error), is_duplicate: false, is_blacklisted: false, colliding_receipts: [], colliding_locks: [], colliding_pending_sids: [], similar_dhash_matches: [] };
      }
      return {
        checked: true,
        error: '',
        is_blacklisted: Boolean(data && data.is_blacklisted),
        is_duplicate: Boolean(data && data.is_duplicate),
        colliding_receipts: Array.isArray(data && data.colliding_receipts) ? data.colliding_receipts : [],
        colliding_locks: Array.isArray(data && data.colliding_locks) ? data.colliding_locks : [],
        colliding_pending_sids: Array.isArray(data && data.colliding_pending_sids) ? data.colliding_pending_sids : [],
        similar_dhash_matches: Array.isArray(data && data.similar_dhash_matches) ? data.similar_dhash_matches : []
      };
    } catch (err) {
      console.error('[OcaSlipGuard.checkSlipDuplicateForStaff] exception:', err);
      return { checked: false, error: (err && err.message) || String(err), is_duplicate: false, is_blacklisted: false, colliding_receipts: [], colliding_locks: [], colliding_pending_sids: [], similar_dhash_matches: [] };
    }
  }

  async function assertStaffApproveSlipAllowed(sb, info, studentId) {
    const dupGate = await checkSlipDuplicateForStaff(sb, info, studentId);
    if (!dupGate.checked || dupGate.is_duplicate || dupGate.is_blacklisted) {
      throw new Error(dupGate.is_blacklisted ? 'ปฏิเสธการอนุมัติ: สลิปนี้ถูกขึ้นบัญชีดำ (BLACKLISTED)' : (!dupGate.checked ? ('ไม่สามารถตรวจสอบสลิปซ้ำกับฐานข้อมูลได้: ' + (dupGate.error || 'กรุณาลองใหม่')) : 'ปฏิเสธการอนุมัติ: ตรวจพบสลิปซ้ำในระบบ (นโยบาย 1 นักศึกษา ต่อ 1 สลิป ต่อ 1 ใบเสร็จ)'));
    }
    return dupGate;
  }

  function buildStaffDuplicateAlertHtml(dupCheck, info) {
    const blocks = [];
    const hasRealRef = Boolean(info && isValidThaiBankSlipRef(info.slipRef, info.course));
    if (dupCheck && !dupCheck.checked && dupCheck.error) {
      blocks.push(`<div style="padding:10px 12px;border-radius:10px;background:#FEE2E2;border:2px solid #DC2626;color:#991B1B;font-size:12.5px;font-weight:800;"><i class="fa-solid fa-triangle-exclamation"></i> ไม่สามารถตรวจสอบสลิปซ้ำกับฐานข้อมูลได้ (${escapeGuardHtml(dupCheck.error)}) — ระบบระงับการอนุมัติชั่วคราว กรุณารีเฟรชแล้วลองใหม่</div>`);
    }
    if (dupCheck && (dupCheck.is_duplicate || dupCheck.is_blacklisted)) {
      const details = [];
      if (dupCheck.is_blacklisted) details.push('สลิปนี้อยู่ในบัญชีดำ (BLACKLISTED)');
      if (dupCheck.colliding_receipts.length > 0) {
        const rcList = dupCheck.colliding_receipts.map(r => `#${r.receipt_no} (น.ศ. ${r.student_id})`).join(', ');
        details.push(`เคยออกใบเสร็จแล้ว: ${rcList}`);
      }
      if (dupCheck.colliding_pending_sids.length > 0) {
        details.push(`พบสลิปเดียวกันในคิวรอตรวจอีก ${dupCheck.colliding_pending_sids.length} รายการ (รหัส: ${dupCheck.colliding_pending_sids.slice(0, 6).join(', ')}${dupCheck.colliding_pending_sids.length > 6 ? '...' : ''})`);
      }
      if (dupCheck.colliding_locks.length > 0 && dupCheck.colliding_receipts.length === 0) {
        details.push(`พบล็อกสลิปเดิมในระบบ: ${dupCheck.colliding_locks.map(l => l.name || l.key).slice(0, 3).join(', ')}`);
      }
      const safeSid = escapeGuardHtml(String((info && info.studentId) || ''));
      blocks.push(`
        <div style="padding:12px 14px;border-radius:10px;background:#FEE2E2;border:2px solid #B91C1C;color:#991B1B;font-size:12.5px;line-height:1.55;">
          <div style="font-size:14px;font-weight:900;margin-bottom:4px;"><i class="fa-solid fa-ban"></i> บล็อกการอนุมัติ: ตรวจพบสลิปซ้ำ (นโยบาย 1 นักศึกษา ต่อ 1 สลิป ต่อ 1 ใบเสร็จ)</div>
          <div>${details.map(d => `• ${escapeGuardHtml(d)}`).join('<br>')}</div>
          <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" onclick="if(typeof closeVerifySlipVarianceModal==='function')closeVerifySlipVarianceModal();if(typeof rejectPendingSlip==='function')rejectPendingSlip('${safeSid}','สลิปซ้ำ/ปลอม');" style="background:#B91C1C;color:#FFFFFF;border:none;border-radius:8px;padding:7px 12px;font-size:12px;font-weight:800;cursor:pointer;"><i class="fa-solid fa-ban"></i> ปฏิเสธสลิป &amp; ขึ้นบัญชีดำ</button>
          </div>
        </div>
      `);
    } else if (!hasRealRef) {
      blocks.push(`
        <div style="padding:10px 12px;border-radius:10px;background:#FEE2E2;border:2px solid #DC2626;color:#991B1B;font-size:12.5px;font-weight:800;">
          <i class="fa-solid fa-qrcode"></i> ไม่พบ QR สลิปธนาคารมาตรฐาน (UNVERIFIED_QR) — ห้ามอนุมัติหากไม่ได้ตรวจสอบภาพสลิปจริงและยอดเงินเข้าบัญชีธนาคารแล้ว
        </div>
      `);
    }
    if (dupCheck && !dupCheck.is_duplicate && Array.isArray(dupCheck.similar_dhash_matches) && dupCheck.similar_dhash_matches.length > 0) {
      const simList = dupCheck.similar_dhash_matches.map(m => `${m.name} (ต่าง ${m.dist} บิต)`).join(', ');
      blocks.push(`
        <div style="padding:9px 12px;border-radius:10px;background:#FEF3C7;border:1.5px solid #D97706;color:#92400E;font-size:12px;font-weight:700;">
          <i class="fa-solid fa-eye"></i> คำเตือนภาพคล้ายสลิปเดิม (${escapeGuardHtml(simList)}) — อาจเป็นเทมเพลตธนาคารเดียวกัน โปรดตรวจเลข Ref วันเวลา และยอดโอนให้ชัดเจนก่อนอนุมัติ
        </div>
      `);
    }
    return blocks.join('');
  }

  async function verifySlipBeforeUpload(file, sb, opts = {}) {
    if (!file || !(file instanceof Blob)) return { blocked: true, code: 'NO_FILE', reason: _t('กรุณาเลือกไฟล์ภาพสลิปโอนเงิน', 'Please select a payment slip image.', '请选择转账凭证图片。') };
    const cfg = await loadSlipGuardConfig(false, sb).catch(() => ({ ...DEFAULT_SLIP_GUARD_CONFIG }));
    const requireBankQr = opts.requireBankQr !== false;
    const checkAge = opts.checkAge !== false;
    const reserve = Boolean(opts.reserve);
    const studentId = String(opts.studentId || '').trim();
    const amount = Number(opts.amount || 0);
    const result = { blocked: false, reserved: false, code: 'OK', reason: '', sha256: '', dhash: '', transRef: '', bankCode: '', qrRaw: '' };
    try {
      if (global.crypto && global.crypto.subtle && typeof file.arrayBuffer === 'function') {
        const buf = await file.arrayBuffer();
        const digest = await global.crypto.subtle.digest('SHA-256', buf);
        result.sha256 = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (_) {}
    let parsed = null;
    try {
      const imgUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = reject;
          im.src = imgUrl;
        });
        result.dhash = await computeSlipDHash(imgUrl) || '';
        const qrText = scanSlipQrMultiPass(img);
        if (qrText) {
          result.qrRaw = qrText;
          parsed = parseThaiBankSlipQrStrict(qrText, { strictCrc16: cfg.strictCrc16 !== false, maxSlipAgeDays: cfg.maxSlipAgeDays });
          if (parsed && parsed.valid && parsed.transRef) {
            result.transRef = parsed.transRef;
            result.bankCode = parsed.bankCode || '';
          }
        }
      } finally {
        URL.revokeObjectURL(imgUrl);
      }
    } catch (_) {
      if (requireBankQr) {
        return { ...result, blocked: true, code: 'IMAGE_DECODE_FAILED', reason: _t('ไม่สามารถอ่านภาพสลิปได้ กรุณาใช้ไฟล์ภาพต้นฉบับ (JPG/PNG/WEBP) จากแอปธนาคาร', 'Could not read slip image. Please upload an original JPG/PNG/WEBP image from your banking app.', '无法读取凭证图片，请上传银行应用生成的原始 JPG/PNG/WEBP 图片。') };
      }
    }

    if (requireBankQr) {
      if (!result.qrRaw) {
        return {
          ...result,
          blocked: true,
          code: 'NO_QR_FOUND',
          reason: _t(
            'ไม่พบ QR Code ของสลิปโอนเงินธนาคารบนภาพนี้ กรุณาอัปโหลดภาพสลิปโอนเงินต้นฉบับจากแอปธนาคารที่มี QR Code ชัดเจน (ห้ามใช้รูปอื่นหรือครอป QR ออก)',
            'No Thai bank slip QR code found in this image. Please upload the original transfer slip with a clear QR code from your banking app.',
            '此图片中未检测到泰国银行转账凭证二维码，请上传银行应用生成的清晰原图水单（请勿裁剪二维码或上传其他图片）。'
          )
        };
      }
      if (!parsed || !parsed.valid || !result.transRef) {
        const errCode = (parsed && parsed.isPaymentQr) ? 'PAYMENT_QR_NOT_SLIP' : ((parsed && parsed.crcFailed) ? 'INVALID_QR_CRC' : 'INVALID_SLIP_QR');
        return {
          ...result,
          blocked: true,
          code: errCode,
          reason: (parsed && parsed.reason) || _t(
            'QR Code บนภาพนี้ไม่ใช่สลิปยืนยันการโอนเงินของธนาคารไทย กรุณาอัปโหลดสลิปโอนเงินจริงจากแอปธนาคาร',
            'The QR code in this image is not a valid Thai bank transfer slip. Please upload a genuine bank transfer slip.',
            '图片中的二维码不是有效的泰国银行转账凭证，请上传真实银行转账水单。'
          )
        };
      }
    } else if (cfg.strictCrc16 !== false && parsed && parsed.crcFailed) {
      return {
        ...result,
        blocked: true,
        code: 'INVALID_QR_CRC',
        reason: parsed.reason || _t('QR Code บนสลิปไม่ถูกต้อง (CRC-16 ไม่ผ่าน กรุณาตรวจสอบสลิปจริง)', 'Invalid QR code on slip (CRC-16 failed). Please verify the genuine slip.', '凭证二维码无效（CRC-16 校验未通过），请核实真实凭证。')
      };
    }

    if (checkAge && parsed && parsed.slipAge && parsed.slipAge.checked && parsed.slipAge.isExpired) {
      return {
        ...result,
        blocked: true,
        code: 'SLIP_EXPIRED',
        reason: _t(
          `สลิปโอนเงินนี้เก่าเกินกำหนด (วันที่ ${parsed.slipAge.dateIso} ผ่านมาแล้ว ${parsed.slipAge.ageDays} วัน เกินกำหนด ${parsed.slipAge.limitDays} วัน) กรุณาใช้สลิปการโอนเงินล่าสุด`,
          `This transfer slip is too old (${parsed.slipAge.dateIso}, ${parsed.slipAge.ageDays} days old, limit ${parsed.slipAge.limitDays} days). Please upload a recent transfer slip.`,
          `此转账凭证已超过有效期（日期 ${parsed.slipAge.dateIso}，已过 ${parsed.slipAge.ageDays} 天，限期 ${parsed.slipAge.limitDays} 天），请上传最新转账凭证。`
        )
      };
    }

    if (sb) {
      if (studentId && typeof sb.rpc === 'function') {
        const { data: rpcRes, error: rpcErr } = await sb.rpc('verify_and_reserve_slip_fingerprint', {
          p_student_id: studentId,
          p_trans_ref: result.transRef,
          p_sha256: result.sha256,
          p_dhash: result.dhash,
          p_amount: amount,
          p_reserve: reserve
        });
        if (rpcErr) {
          console.error('[OcaSlipGuard] server RPC error:', rpcErr);
          return {
            ...result,
            blocked: true,
            code: 'VERIFY_RPC_ERROR',
            reason: _t(
              'ไม่สามารถตรวจสอบความถูกต้องของสลิปกับเซิร์ฟเวอร์ได้ชั่วคราว กรุณาลองส่งใหม่อีกครั้ง',
              'Unable to verify this transfer slip with the server right now. Please try again.',
              '暂时无法向服务器核验此转账凭证，请稍后重试。'
            )
          };
        }
        if (rpcRes && rpcRes.blocked) {
          return {
            ...result,
            blocked: true,
            code: rpcRes.code || 'DUPLICATE_SLIP',
            reason: rpcRes.reason || _t(
              'สลิปนี้ถูกใช้งานในระบบแล้ว กรุณาใช้สลิปการโอนเงินใหม่ (1 นักศึกษา ต่อ 1 สลิป)',
              'This transfer slip has already been used. Please upload a new transfer slip (1 student per 1 slip).',
              '此转账凭证已被使用，请上传新的转账凭证（每位学员限用一张独立凭证）。'
            )
          };
        }
        result.reserved = Boolean(rpcRes && rpcRes.reserved);
      } else {
        const cfg = (global.OcaSharedUtils && global.OcaSharedUtils.CONFIG) || {};
        const bUrl = (cfg.SUPABASE_URL || global.SUPABASE_URL || 'https://bapsvgjgexjhqnykilse.supabase.co') + '/functions/v1/student-auth-bridge';
        const bKey = cfg.SUPABASE_ANON_KEY || global.SUPABASE_ANON_KEY || 'sb_publishable_LLxdgD2RTMYpl8ygAK3v9w_vRAbqpWQ';
        const lockInfo = normalizeSlipLockKeys(result.transRef, result.sha256, result.dhash);
        const lockKeys = (lockInfo && Array.isArray(lockInfo.allLookupKeys)) ? lockInfo.allLookupKeys : [];
        if (lockKeys.length > 0 || result.transRef || result.sha256) {
          try {
            const resp = await fetch(bUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', apikey: bKey },
              body: JSON.stringify({ action: 'check_slip_replay', transRef: result.transRef || '', sha256: result.sha256 || '' })
            });
            const bj = await resp.json().catch(() => null);
            if (resp.ok && bj && bj.success && bj.duplicate) {
              return { ...result, blocked: true, code: bj.code || 'DUPLICATE_SLIP', reason: bj.reason || 'สลิปนี้ถูกใช้งานในระบบแล้ว กรุณาใช้สลิปการโอนเงินใหม่' };
            }
          } catch (brErr) {
            console.warn('[OcaSlipGuard] pre-auth bridge check warn:', brErr && brErr.message ? brErr.message : brErr);
          }
        }
      }
    }
    return result;
  }

  function buildPendingSlipQueueBadgesHtml(item, refCounts, hashCounts) {
    const it = item || {};
    const rc = refCounts || {};
    const hc = hashCounts || {};
    const refRaw = String(it.slipRef || '').trim();
    const isValidRef = !it.unverifiedQr && isValidThaiBankSlipRef(refRaw, it.course);
    const refKey = isValidRef ? refRaw.toUpperCase() : '';
    const hashKey = String(it.slipSha256 || '').trim().toLowerCase();
    const dupCount = Math.max(refKey ? (rc[refKey] || 0) : 0, hashKey ? (hc[hashKey] || 0) : 0);
    const qrBadge = isValidRef
      ? '<span style="background:rgba(16,185,129,0.15); border:1px solid #10B981; color:var(--accent-emerald); font-size:10px; font-weight:700; padding:1px 6px; border-radius:4px;"><i class="fa-solid fa-circle-check"></i> EMVCo Bank QR Verified</span>'
      : '<span style="background:#FEF3C7; border:1px solid #D97706; color:#92400E; font-size:10px; font-weight:800; padding:1px 6px; border-radius:4px;"><i class="fa-solid fa-triangle-exclamation"></i> ไม่พบ QR ธนาคารไทย (ต้องตรวจสลิปเอง)</span>';
    let dupBadge = '';
    if (dupCount > 1) {
      dupBadge = `<span style="background:#FEE2E2; border:1px solid #DC2626; color:#991B1B; font-size:10.5px; font-weight:800; padding:2px 7px; border-radius:4px;"><i class="fa-solid fa-ban"></i> สลิปซ้ำในคิว (${dupCount} รายการ) — ห้ามอนุมัติซ้ำ</span>`;
    } else if (isValidRef || hashKey) {
      dupBadge = '<span style="background:rgba(56,189,248,0.15); border:1px solid #0284C7; color:#0369A1; font-size:10px; font-weight:700; padding:1px 6px; border-radius:4px;"><i class="fa-solid fa-fingerprint"></i> ไม่พบซ้ำในคิว</span>';
    } else {
      dupBadge = '<span style="background:#F1F5F9; border:1px solid #94A3B8; color:#475569; font-size:10px; font-weight:700; padding:1px 6px; border-radius:4px;">ยังไม่มีรหัสอ้างอิง/Hash</span>';
    }
    return qrBadge + ' ' + dupBadge;
  }

  function computeDbAuthoritativeSlipPrice(info, ctx) {
    const it = info || {};
    const c = ctx || {};
    const submitted = Math.max(0, Number(c.submittedExpectedFee != null ? c.submittedExpectedFee : (it.expectedFee || 0)) || 0);
    const feePresets = c.feePresets || {};
    const feeItems = (feePresets && feePresets.items) || {};
    const courses = Array.isArray(c.courses) ? c.courses : [];
    const examCfgMap = c.examCfgMap || {};
    const resultShipFee = Math.max(0, Number(c.hskResultShipFee || 0));
    const cardCfgFee = Math.max(0, Number(c.cardReplaceFee || 0));
    const breakdown = [];
    const isShipFn = typeof c.isShippingDeliveryMethod === 'function'
      ? c.isShippingDeliveryMethod
      : (m) => /ส่ง|พัสดุ|ship|parcel|mail/i.test(String(m || ''));
    const isShipping = isShipFn(it.deliveryMethod || '');

    // 1. Card replacement slip
    if (it.cardFee !== undefined || /ทำบัตร|card\s*replace/i.test(String(it.course || ''))) {
      if (cardCfgFee > 0) {
        breakdown.push(`ค่าทำบัตรตามฐานข้อมูล ฿${cardCfgFee.toLocaleString('th-TH', { minimumFractionDigits: 2 })}`);
        const diff = Math.round((submitted - cardCfgFee) * 100) / 100;
        return { comparable: true, dbTotal: cardCfgFee, submitted, diff, mismatch: Math.abs(diff) >= 1, source: 'card_replace_fee', breakdown };
      }
      return { comparable: false, dbTotal: submitted, submitted, diff: 0, mismatch: false, source: 'card_replace_fee_missing', breakdown: [] };
    }

    // 2. Exam-only slip (incl. External HSK/YCT)
    const examItems = Array.isArray(it.examItems) ? it.examItems : [];
    if ((it.extHsk || it.eo) && examItems.length > 0 && Object.keys(examCfgMap).length > 0) {
      let exSum = 0;
      let allMatched = true;
      examItems.forEach((ex) => {
        const key = String((ex && (ex.code || ex.key)) || '').trim();
        if (key && Object.prototype.hasOwnProperty.call(examCfgMap, key)) {
          const p = Math.max(0, Number(examCfgMap[key] || 0));
          exSum += p;
          breakdown.push(`${String(ex.name || key).split('|').pop().trim().slice(0, 32)} ฿${p.toLocaleString('th-TH')}`);
        } else {
          allMatched = false;
        }
      });
      if (allMatched && examItems.length > 0) {
        if (isShipping && resultShipFee > 0) {
          exSum += resultShipFee;
          breakdown.push(`จัดส่งผลสอบ ฿${resultShipFee.toLocaleString('th-TH')}`);
        }
        const diff = Math.round((submitted - exSum) * 100) / 100;
        return { comparable: true, dbTotal: exSum, submitted, diff, mismatch: Math.abs(diff) >= 1, source: 'exam_cfg', breakdown };
      }
    }

    // 3. Tuition / Book course slip
    const courseTarget = String(it.courseCode || it.course || '').trim();
    const findCourse = (codeOrName) => {
      const q = String(codeOrName || '').trim().toLowerCase();
      if (!q || q === '-' || q === 'รอเลือกคอร์ส') return null;
      return courses.find((cr) =>
        String(cr.code || '').trim().toLowerCase() === q ||
        String(cr.name || '').trim().toLowerCase() === q ||
        String(cr.id || '').trim().toLowerCase() === q
      ) || null;
    };
    const multiCourses = Array.isArray(it.extraCourses) && it.extraCourses.length > 0
      ? it.extraCourses
      : (courseTarget ? [{ c: it.courseCode || '', n: it.course || '' }] : []);
    if (courses.length === 0 || multiCourses.length === 0) {
      return { comparable: false, dbTotal: submitted, submitted, diff: 0, mismatch: false, source: 'no_course_match', breakdown: [] };
    }
    let dbBase = 0;
    let dbDisc = 0;
    let dbPenalty = 0;
    let matchedCount = 0;
    const isRet = Boolean(c.isReturning);
    multiCourses.forEach((mc) => {
      const cm = findCourse((mc && (mc.c || mc.code)) || '') || findCourse((mc && (mc.n || mc.name || mc.i)) || '');
      if (!cm) return;
      matchedCount++;
      const cp = Math.max(0, Number(cm.price || 0));
      dbBase += cp;
      breakdown.push(`${cm.code || cm.name} ฿${cp.toLocaleString('th-TH')}`);
      if (typeof c.resolveCourseDiscount === 'function') {
        const dObj = c.resolveCourseDiscount(cm, it.schedule || '');
        if (dObj && dObj.active && Number(dObj.amount || 0) > 0) {
          dbDisc += Number(dObj.amount || 0);
        }
      }
      if (!isRet && typeof c.resolveLateRegPenalty === 'function' && !/ดนตรี|music/i.test(String(cm.name || ''))) {
        const pObj = c.resolveLateRegPenalty(cm);
        if (pObj && pObj.active && Number(pObj.amount || 0) > 0) {
          dbPenalty += Number(pObj.amount || 0);
        }
      }
    });
    if (matchedCount === 0 || matchedCount < multiCourses.length) {
      return { comparable: false, dbTotal: submitted, submitted, diff: 0, mismatch: false, source: 'partial_course_match', breakdown };
    }
    const regFeeCfg = feeItems.regFee || {};
    const regActive = typeof c.getFeeItemStatus === 'function' ? c.getFeeItemStatus(regFeeCfg).active : Boolean(regFeeCfg.enabled !== false);
    const dbReg = (!isRet && !it.bo && !it.bookOnly && !it.eo && regActive) ? Math.max(0, Number(regFeeCfg.amount != null ? regFeeCfg.amount : (feePresets.regFee || 0))) : 0;
    const shipCfg = feeItems.shippingFee || {};
    const shipActive = typeof c.getFeeItemStatus === 'function' ? c.getFeeItemStatus(shipCfg).active : Boolean(shipCfg.enabled !== false);
    const dbShip = (isShipping && shipActive) ? Math.max(0, Number(it.shippingFee || shipCfg.amount || feePresets.shippingFee || 0)) : 0;
    let dbExtraBooks = 0;
    if (Array.isArray(it.books) && it.books.length > 0) {
      it.books.forEach((bk) => {
        const bm = findCourse((bk && (bk.code || bk.name)) || '');
        if (bm) dbExtraBooks += Math.max(0, Number(bm.price || 0)) * Math.max(1, Number(bk.qty || 1));
      });
    }
    if (dbReg > 0) breakdown.push(`ค่าแรกเข้า ฿${dbReg.toLocaleString('th-TH')}`);
    if (dbDisc > 0) breakdown.push(`ส่วนลด -฿${dbDisc.toLocaleString('th-TH')}`);
    if (dbPenalty > 0) breakdown.push(`ค่าปรับล่าช้า +฿${dbPenalty.toLocaleString('th-TH')}`);
    if (dbShip > 0) breakdown.push(`ค่าจัดส่ง +฿${dbShip.toLocaleString('th-TH')}`);
    if (dbExtraBooks > 0) breakdown.push(`ตำราเสริม +฿${dbExtraBooks.toLocaleString('th-TH')}`);
    const dbTotal = Math.max(0, Math.round((dbBase - dbDisc + dbReg + dbPenalty + dbShip + dbExtraBooks) * 100) / 100);
    const diff = Math.round((submitted - dbTotal) * 100) / 100;
    return { comparable: true, dbTotal, submitted, diff, mismatch: Math.abs(diff) >= 1, source: 'courses_and_fee_settings', breakdown };
  }

  function buildDbPriceComparisonBannerHtml(info, submittedExpectedFee, dbPriceCheck) {
    const chk = dbPriceCheck || {};
    if (!chk.comparable) {
      return `<div id="boxVerifyDbPriceInfoBanner" style="padding:8px 11px;border-radius:10px;background:#F1F5F9;border:1px solid #94A3B8;color:#334155;font-size:11.5px;font-weight:700;display:flex;align-items:center;gap:7px;"><i class="fa-solid fa-circle-info"></i><span>${escapeGuardHtml(_t('ไม่สามารถคำนวณเทียบราคาฐานข้อมูลอัตโนมัติได้ครบทุกรายการ — กรุณาตรวจราคาจริงและยอดเงินเข้าบัญชีด้วยตนเองก่อนอนุมัติ', 'Unable to auto-calculate every database price item — please manually verify the actual price and bank credit before approving.', '无法自动核对全部数据库价格 — 请在批准前人工核对实际金额及银行到账情况'))}</span></div>`;
    }
    const subFmt = Number(submittedExpectedFee || chk.submitted || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 });
    const dbFmt = Number(chk.dbTotal || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 });
    const diffAbsFmt = Math.abs(Number(chk.diff || 0)).toLocaleString('th-TH', { minimumFractionDigits: 2 });
    const bdHtml = Array.isArray(chk.breakdown) && chk.breakdown.length > 0
      ? `<div style="margin-top:4px;font-size:11px;font-weight:600;opacity:0.9;">รายละเอียด DB: ${escapeGuardHtml(chk.breakdown.join(' • '))}</div>`
      : '';
    if (chk.mismatch) {
      const sign = Number(chk.diff || 0) < 0 ? 'ต่ำกว่า DB' : 'สูงกว่า DB';
      return `<div id="boxVerifyDbPriceMismatchBanner" style="padding:10px 12px;border-radius:10px;background:#FEE2E2;border:2px solid #B91C1C;color:#7F1D1D;font-size:12.5px;font-weight:800;line-height:1.45;">
        <div style="display:flex;align-items:center;gap:7px;font-size:13px;"><i class="fa-solid fa-shield-halved"></i><span>คำเตือน: ยอดที่ส่งมาไม่ตรงราคาฐานข้อมูล (${sign} ฿${diffAbsFmt})</span></div>
        <div style="margin-top:4px;font-family:monospace;font-size:12px;">ยอดจากคำขอ: ฿${subFmt} &nbsp;|&nbsp; ราคา DB ปัจจุบัน: ฿${dbFmt}</div>
        ${bdHtml}
        <div style="margin-top:4px;font-size:11px;">${escapeGuardHtml(_t('กรุณาตรวจสอบยอดเงินเข้าบัญชีธนาคารจริงก่อนกดอนุมัติ (อาจมีการแก้ข้อมูลฝั่งผู้ใช้ หรือมีส่วนลด/ค่าปรับเปลี่ยนหลังวันส่งสลิป)', 'Please verify the actual bank transfer received before approving (client data may have been modified or discounts/penalties changed after submission).', '请核实银行实际到账金额后再批准（可能存在客户端篡改或提交后折扣/滞纳金变更）'))}</div>
      </div>`;
    }
    return `<div id="boxVerifyDbPriceVerifiedBanner" style="padding:8px 11px;border-radius:10px;background:#ECFDF5;border:1.5px solid #10B981;color:#065F46;font-size:12px;font-weight:800;">
      <div style="display:flex;align-items:center;gap:7px;"><i class="fa-solid fa-circle-check"></i><span>ยอดตรงราคาฐานข้อมูลปัจจุบัน (฿${dbFmt})</span></div>
      ${bdHtml}
    </div>`;
  }

  global.OcaSlipGuard = {
    DEFAULT_CONFIG: DEFAULT_SLIP_GUARD_CONFIG,
    getConfigSync: () => ({ ..._cachedSlipGuardConfig }),
    loadConfig: loadSlipGuardConfig,
    saveConfig: saveSlipGuardConfig,
    verifySlipBeforeUpload,
    releasePendingSlipReservation,
    checkSlipDuplicateForStaff,
    assertStaffApproveSlipAllowed,
    buildStaffDuplicateAlertHtml,
    buildPendingSlipQueueBadgesHtml,
    computeDbAuthoritativeSlipPrice,
    buildDbPriceComparisonBannerHtml,
    isValidThaiBankSlipRef,
    scanSlipQrMultiPass,
    computeEmvCoCrc16,
    verifyEmvCoCrc16,
    parseThaiBankSlipQrStrict,
    normalizeSlipLockKeys,
    computeSlipDHash,
    hammingDistanceHex64,
    evaluateSlipAge,
    isFakeOrDuplicateRejectReason,
    blacklistRejectedSlip,
    listBlacklistedSlips,
    removeBlacklistedSlip,
    buildReceivingBankComparisonHtml,
    deletePendingSlipWithPin
  };

  // Expose top-level helpers for direct calls and Playwright verification
  global.verifyEmvCoCrc16 = verifyEmvCoCrc16;
  global.normalizeSlipLockKeys = normalizeSlipLockKeys;
  global.computeSlipDHash = computeSlipDHash;
})(window);
