/* OCA Staff Portal: 16-Column Financial Revenue Summary Report Builder + SUM Matrix + Dual Charts + CSV-First Enhancer (v721) */
(function (global) {
  'use strict';

  function _finChartT(th, en, zh) {
    const l = String(global._currentSystemLang || (typeof document !== 'undefined' ? document.documentElement.lang : '') || 'th').toLowerCase().slice(0, 2);
    return l === 'zh' ? zh : (l === 'en' ? en : th);
  }

  const FIN16_COLUMNS = [
    { key: 'receipt_no', label: '1. เลขที่ใบเสร็จ', short: 'เลขใบเสร็จ', type: 'text', align: 'left' },
    { key: 'student_id', label: '2. รหัสนักศึกษา', short: 'รหัส น.ศ.', type: 'text', align: 'left' },
    { key: 'hsk_code', label: '3. รหัสสมัครสอบ HSK/YCT', short: 'รหัสสอบ HSK/YCT', type: 'code', align: 'left' },
    { key: 'grand_total', label: '4. จำนวนเงิน', short: 'จำนวนเงิน', type: 'money', align: 'right' },
    { key: 'payment_method', label: '5. ประเภทการจ่ายเงิน', short: 'ประเภทจ่าย', type: 'text', align: 'center' },
    { key: 'tuition', label: '6. ค่าเรียน', short: 'ค่าเรียน', type: 'money', align: 'right' },
    { key: 'reg_fee', label: '7. ค่าลงทะเบียน', short: 'ค่าลงทะเบียน', type: 'money', align: 'right' },
    { key: 'other_reg_fee', label: '8. ค่าลงทะเบียนอื่นๆ', short: 'ค่าลงทะเบียนอื่น', type: 'money', align: 'right' },
    { key: 'discount_normal', label: '9. ส่วนลดปกติ', short: 'ส่วนลดปกติ', type: 'money', align: 'right' },
    { key: 'books', label: '10. ค่าสมุดและตำราเรียน', short: 'สมุด+ตำรา', type: 'money', align: 'right' },
    { key: 'exams', label: '11. รายรับ HSK', short: 'รายรับ HSK', type: 'money', align: 'right' },
    { key: 'hsk_shipping', label: '12. ค่าส่งผลสอบ', short: 'ค่าส่งผลสอบ', type: 'money', align: 'right' },
    { key: 'book_shipping', label: '13. ค่าส่งตำรา', short: 'ค่าส่งตำรา', type: 'money', align: 'right' },
    { key: 'exam_applicants', label: '14. จำนวนผู้สอบ', short: 'ผู้สอบ (คน)', type: 'count', align: 'center' },
    { key: 'course', label: '15. คอร์สเรียน', short: 'คอร์สเรียน', type: 'text', align: 'left' },
    { key: 'course_count', label: '16. จำนวนคนต่อคอร์ส', short: 'คน/คอร์ส', type: 'course_count', align: 'center' },
    { key: 'receipt_date', label: '17. วันที่ออกใบเสร็จ', short: 'วันที่ใบเสร็จ', type: 'text', align: 'center' },
    { key: 'buyer_name', label: '18. ชื่อ-สกุลผู้ชำระ', short: 'ชื่อผู้ชำระ', type: 'text', align: 'left' },
    { key: 'discount_other', label: '19. ส่วนลดอื่นๆ', short: 'ส่วนลดอื่นๆ', type: 'money', align: 'right' },
    { key: 'payment_ref', label: '20. เลขอ้างอิงสลิป', short: 'อ้างอิงสลิป', type: 'text', align: 'left' },
    { key: 'card_fee', label: '21. ค่าทำบัตร (ชำรุด/สูญหาย)', short: 'ค่าทำบัตร', type: 'money', align: 'right' }
  ];

  const FIN16_PRESETS = {
    all: [
      'receipt_no', 'student_id', 'hsk_code', 'grand_total', 'payment_method',
      'tuition', 'reg_fee', 'other_reg_fee', 'discount_normal', 'discount_other',
      'books', 'exams', 'hsk_shipping', 'book_shipping', 'card_fee',
      'exam_applicants', 'course', 'course_count'
    ],
    all20: FIN16_COLUMNS.map((c) => c.key),
    accounting: ['receipt_no', 'receipt_date', 'student_id', 'buyer_name', 'grand_total', 'payment_method', 'tuition', 'reg_fee', 'card_fee', 'other_reg_fee', 'discount_normal', 'discount_other', 'books', 'exams', 'hsk_shipping', 'book_shipping', 'payment_ref'],
    hsk: ['receipt_no', 'receipt_date', 'student_id', 'buyer_name', 'hsk_code', 'grand_total', 'payment_method', 'exams', 'hsk_shipping', 'exam_applicants'],
    courses: ['receipt_no', 'student_id', 'course', 'course_count', 'tuition', 'discount_normal', 'books', 'book_shipping', 'grand_total'],
    clear: ['receipt_no']
  };

  const OTHER_MERGE_KEYS = ['hsk_shipping', 'book_shipping', 'card_fee'];
  let _selectedColOrder = FIN16_PRESETS.all.slice();
  const FIN16_COL_MAP = new Map(FIN16_COLUMNS.map((c) => [c.key, c]));
  const HSK_LEVEL_LABELS = {
    H1: 'HSK1 Paper', H2: 'HSK2 Paper', H3: 'HSK3 Paper', H4: 'HSK4 Paper', H5: 'HSK5 Paper', H6: 'HSK6 Paper',
    I3: 'HSK3 Com', I4: 'HSK4 Com', I5: 'HSK5 Com', I6: 'HSK6 Com',
    Y1: 'YCT1 Paper', Y2: 'YCT2 Paper', Y3: 'YCT3 Paper', Y4: 'YCT4 Paper'
  };
  const HSK_TYPE_LABELS = {
    'HSK Paper': 'HSK Paper (1-6)',
    'HSK Computer': 'HSK Com (3-6)',
    'YCT Paper': 'YCT Paper (1-4)'
  };
  let _dashHskChartMode = 'monthly';
  let _dashHskChartInst = null;
  let _dashHskLastYear = '';
  let _dashHskEntries = [];
  let _customFeeConfigs = []; // [{ key, slug, name, amount, mode }]
  let _cardReplaceFeeAmt = 100;
  let _nbBigPrice = 15;
  let _nbSmallPrice = 15;
  let _nbBigMode = '200';
  let _nbSmallMode = '200';
  let _hskShippingFeeAmt = 50;
  let _hskShippingFeeEnabled = true;
  let _lastSortedCourses = [];
  let _lastHskEntries = [];

  function getVisibleColumns() {
    return _selectedColOrder.map((k) => FIN16_COL_MAP.get(k)).filter(Boolean);
  }

  function formatDateBeFromIso(isoStr) {
    const s = String(isoStr || '').trim();
    if (!s) return '-';
    try {
      const d = new Date(s);
      if (Number.isNaN(d.getTime())) return s.slice(0, 10);
      const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
      const p = ymd.split('-');
      return p.length === 3 ? `${p[2]}/${p[1]}/${Number(p[0]) + 543}` : ymd;
    } catch (_) {
      return s.slice(0, 10);
    }
  }
  let _rawReceipts = [];
  let _computedRows = [];
  let _loading = false;
  let _hasLoadedOnce = false;
  let _hskChartMode = 'level'; // 'level' | 'type'
  let _courseChartInst = null;
  let _hskChartInst = null;

  function esc(s) {
    return typeof global.escapeHtml === 'function'
      ? global.escapeHtml(s)
      : String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function todayBkkIso() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch (_) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function addDaysIso(iso, delta) {
    const d = new Date(`${iso}T12:00:00+07:00`);
    d.setDate(d.getDate() + delta);
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    } catch (_) {
      return d.toISOString().slice(0, 10);
    }
  }

  function fmtMoney(n) {
    const v = Number(n || 0);
    if (!Number.isFinite(v) || v === 0) return '-';
    return '฿' + v.toLocaleString('th-TH', { maximumFractionDigits: 2 });
  }

  function fmtMoneyZero(n) {
    const v = Number(n || 0);
    return '฿' + (Number.isFinite(v) ? v : 0).toLocaleString('th-TH', { maximumFractionDigits: 2 });
  }

  function parseJsonTag(notes, tagName) {
    const re = new RegExp(`\\[${tagName}:(\\[[\\s\\S]*?\\])\\]`);
    const m = String(notes || '').match(re);
    if (!m) return [];
    try {
      const arr = JSON.parse(m[1]);
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function parseHskCodes(notes) {
    const m = String(notes || '').match(/\[HSK_CODE:([^\]]+)\]/i);
    if (!m) return '';
    return m[1].split(',').map((s) => s.trim().toUpperCase()).filter(Boolean).join(', ');
  }

  function classifyExamBucket(rawName, rawCode) {
    const c = String(rawCode || '').trim().toUpperCase();
    if (/^Y[1-4]/.test(c)) return { level: c.slice(0, 2), type: 'YCT Paper' };
    if (/^I[3-6]/.test(c)) return { level: c.slice(0, 2), type: 'HSK Computer' };
    if (/^H[1-6]/.test(c)) return { level: c.slice(0, 2), type: 'HSK Paper' };
    const txt = String(rawName || '');
    const u = txt.toUpperCase();
    const isYct = u.includes('YCT');
    const isComp = !isYct && (u.includes('COMPUTER') || u.includes('IBT') || txt.includes('คอมพิวเตอร์') || txt.includes('机考'));
    const m = u.match(/(?:HSK|YCT)\s*[-_]?\s*(\d)/) || u.match(/(\d)/);
    let lvl = m ? Number(m[1]) : 1;
    if (isYct) lvl = Math.max(1, Math.min(4, lvl));
    else if (isComp) lvl = Math.max(3, Math.min(6, lvl));
    else lvl = Math.max(1, Math.min(6, lvl));
    const letter = isYct ? 'Y' : (isComp ? 'I' : 'H');
    return { level: letter + lvl, type: isYct ? 'YCT Paper' : (isComp ? 'HSK Computer' : 'HSK Paper') };
  }

  function formatPayMethod(raw) {
    const s = String(raw || '-').trim();
    const u = s.toUpperCase();
    if (u === 'TRANSFER' || u === 'BANK_TRANSFER' || u === 'QR' || u === 'PROMPTPAY' || s.includes('โอน')) return 'โอนเงิน';
    if (u === 'CREDIT' || u === 'CARD' || s.includes('บัตร')) return 'บัตรเครดิต';
    if (u === 'CASH' || s.includes('เงินสด')) return 'เงินสด';
    return s || '-';
  }

  function parseReceiptRow(r) {
    const notes = String(r.edit_notes || '');
    const rType = String(r.receipt_type || 'tuition').toLowerCase();
    const grandTotal = Math.max(0, Number(r.grand_total || 0));
    const baseAmt = Math.max(0, Number(r.base_amount || 0));
    const regFee = Math.max(0, Number(r.reg_fee || 0));
    const cardFee = Math.max(0, Number(r.card_fee || 0));
    const rawShip = Math.max(0, Number(r.shipping_fee || 0));
    const rawTransfer = Math.max(0, Number(r.transfer_fee || 0));
    const rawOtherReg = Math.max(0, Number(r.other_reg_fee || 0));
    const discNormal = Math.max(0, Number(r.discount_normal || 0));
    const deliv = String(r.delivery_method || '');

    const mHskShip = notes.match(/\[HSK_SHIPPING:[^|\]]*\|฿?\s*(\d+(?:\.\d+)?)\]/i);
    const isHskShip = deliv === 'จัดส่งผลสอบ' || Boolean(mHskShip);
    const hskShipping = isHskShip ? (rawShip > 0 ? rawShip : (mHskShip ? Number(mHskShip[1]) : 0)) : 0;
    const bookShipping = !isHskShip ? rawShip : 0;
    // Separate card_fee cleanly so it is NEVER double-counted in other_reg_fee
    const otherRegFee = Math.max(0, rawOtherReg - rawShip - rawTransfer) + rawTransfer;
    const customFeeArr = parseJsonTag(notes, 'CUSTOM_FEES');
    const customFeeMap = {};
    customFeeArr.forEach((cf) => {
      if (cf && cf.slug) {
        const k = 'cf_' + String(cf.slug).replace(/[^a-zA-Z0-9_]/g, '');
        customFeeMap[k] = (customFeeMap[k] || 0) + Math.max(0, Number(cf.amount || 0));
      }
    });

    const examItems = parseJsonTag(notes, 'EXAM_ITEMS');
    const bookItems = parseJsonTag(notes, 'BOOK_ITEMS');
    const comboExamTotal = examItems.reduce((s, ex) => s + (Math.max(0, Number(ex && ex.price || 0)) * Math.max(1, Number(ex && ex.qty || 1))), 0);
    const comboBookTotal = bookItems.reduce((s, bk) => s + (Math.max(0, Number(bk && bk.price || 0)) * Math.max(1, Number(bk && bk.qty || 1))), 0);

    let exams = 0;
    let books = 0;
    let tuition = 0;
    if (rType === 'exam') {
      exams = baseAmt > 0 ? baseAmt : Math.max(0, grandTotal - hskShipping);
    } else if (rType === 'book') {
      books = baseAmt > 0 ? baseAmt : Math.max(0, grandTotal - bookShipping);
    } else {
      exams = comboExamTotal;
      books = comboBookTotal;
      tuition = Math.max(0, baseAmt - exams - books);
    }

    const hskCode = parseHskCodes(notes);
    const hasExam = rType === 'exam' || examItems.length > 0 || Boolean(hskCode);
    const courseLabel = (rType === 'tuition') ? String(r.item_code || r.item_name || '-').trim() : '-';
    const isExt = !r.student_id || /^EX/i.test(String(r.student_id || ''));

    const examEntries = [];
    if (examItems.length > 0) {
      const codeArr = hskCode ? hskCode.split(',').map((s) => s.trim()) : [];
      examItems.forEach((ex, i) => {
        const b = classifyExamBucket((ex && (ex.level || ex.name)) || '', codeArr[i] || codeArr[0] || '');
        const qty = Math.max(1, Number(ex && ex.qty || 1));
        const amt = Math.max(0, Number(ex && ex.price || 0)) * qty;
        examEntries.push({ level: b.level, type: b.type, count: qty, amount: amt, isExt });
      });
    } else if (hasExam) {
      const b = classifyExamBucket(r.item_name || '', hskCode.split(',')[0] || '');
      examEntries.push({ level: b.level, type: b.type, count: 1, amount: exams, isExt });
    }

    const mExtRef = notes.match(/\b(EX\d{2}-\d{4})\b/i);
    const displaySid = r.student_id ? String(r.student_id) : (mExtRef ? mExtRef[1].toUpperCase() : 'บุคคลภายนอก');
    const rowObj = {
      receipt_no: String(r.receipt_no || '-'),
      student_id: displaySid,
      hsk_code: hskCode || '-',
      grand_total: grandTotal,
      payment_method: formatPayMethod(r.payment_method),
      tuition,
      reg_fee: regFee,
      card_fee: cardFee,
      other_reg_fee: otherRegFee,
      discount_normal: discNormal,
      discount_other: Math.max(0, Number(r.discount_other || 0)),
      books,
      exams,
      hsk_shipping: hskShipping,
      book_shipping: bookShipping,
      exam_applicants: hasExam ? 1 : 0,
      course: courseLabel || '-',
      course_count: 0,
      receipt_date: formatDateBeFromIso(r.created_at),
      buyer_name: String(r.buyer_name || '-'),
      payment_ref: String(r.payment_ref || '-'),
      _buyer: String(r.buyer_name || ''),
      _itemName: String(r.item_name || ''),
      _createdAt: String(r.created_at || ''),
      _type: rType,
      _isExt: isExt,
      _examEntries: examEntries,
      _customFeeMap: customFeeMap
    };
    Object.keys(customFeeMap).forEach((k) => { rowObj[k] = customFeeMap[k]; });
    return rowObj;
  }

  function recomputeAndRender() {
    const payFilter = String(document.getElementById('selFin16PayMethod')?.value || 'ALL');
    const q = String(document.getElementById('inpFin16Search')?.value || '').trim().toLowerCase();

    const parsed = _rawReceipts.map(parseReceiptRow).filter((row) => {
      if (payFilter !== 'ALL' && !row.payment_method.includes(payFilter)) return false;
      if (q) {
        const hay = `${row.receipt_no} ${row.student_id} ${row.hsk_code} ${row.course} ${row._buyer} ${row._itemName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const courseCounts = new Map();
    parsed.forEach((row) => {
      if (row.course && row.course !== '-') {
        courseCounts.set(row.course, (courseCounts.get(row.course) || 0) + 1);
      }
    });
    parsed.forEach((row) => {
      row.course_count = (row.course && row.course !== '-') ? (courseCounts.get(row.course) || 0) : 0;
    });

    _computedRows = parsed;
    renderTable();
    renderCharts();
  }

  function computeTotals(rows) {
    const t = {
      grand_total: 0, tuition: 0, reg_fee: 0, card_fee: 0, other_reg_fee: 0,
      discount_normal: 0, discount_other: 0, books: 0, exams: 0, hsk_shipping: 0,
      book_shipping: 0, exam_applicants: 0
    };
    const courseSet = new Set();
    const payMap = new Map();
    rows.forEach((r) => {
      t.grand_total += r.grand_total;
      t.tuition += r.tuition;
      t.reg_fee += r.reg_fee;
      t.card_fee += r.card_fee || 0;
      t.other_reg_fee += r.other_reg_fee;
      t.discount_normal += r.discount_normal;
      t.discount_other += r.discount_other || 0;
      if (r._customFeeMap) {
        Object.keys(r._customFeeMap).forEach((k) => { t[k] = (t[k] || 0) + (r._customFeeMap[k] || 0); });
      }
      t.books += r.books;
      t.exams += r.exams;
      t.hsk_shipping += r.hsk_shipping;
      t.book_shipping += r.book_shipping;
      t.exam_applicants += r.exam_applicants;
      if (r.course && r.course !== '-') courseSet.add(r.course);
      const pm = r.payment_method || '-';
      const prev = payMap.get(pm) || { amount: 0, count: 0 };
      prev.amount += r.grand_total;
      prev.count += 1;
      payMap.set(pm, prev);
    });
    t.distinct_courses = courseSet.size;
    t.payBreakdown = Array.from(payMap.entries()).sort((a, b) => b[1].amount - a[1].amount);
    return t;
  }

  function renderPills() {
    const box = document.getElementById('boxFin16ColPills');
    if (box) {
      box.style.cssText = 'display:grid; grid-template-columns:repeat(auto-fill, minmax(210px, 1fr)); gap:6px; margin-bottom:10px; padding:10px; border:1px solid #CBD5E1; border-radius:10px; background:#F8FAFC;';
      box.innerHTML = FIN16_COLUMNS.map((c) => {
        const orderIdx = _selectedColOrder.indexOf(c.key);
        const active = orderIdx >= 0;
        const cleanLbl = c.label.replace(/^\d+\.\s*/, '');
        const badge = active
          ? `<span style="margin-left:auto; min-width:24px; text-align:center; padding:1px 6px; border-radius:999px; background:#0369A1; color:#FFFFFF; font-size:11px; font-weight:800; font-family:monospace; flex-shrink:0;">#${orderIdx + 1}</span>`
          : '';
        return `<label style="display:flex; align-items:center; gap:7px; padding:6px 9px; border-radius:8px; cursor:pointer; font-size:12px; font-weight:${active ? '700' : '500'}; color:#0F172A; background:${active ? '#E0F2FE' : '#FFFFFF'}; border:1px solid ${active ? '#38BDF8' : '#CBD5E1'}; user-select:none;">` +
          `<input type="checkbox" data-fin16-col="${esc(c.key)}" ${active ? 'checked' : ''} onchange="window.OcaFinanceReportBuilder.toggleColumn('${esc(c.key)}')" style="width:15px; height:15px; accent-color:#0369A1; cursor:pointer; flex-shrink:0;" />` +
          `<span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(cleanLbl)}</span>${badge}</label>`;
      }).join('');
    }
    const cntEl = document.getElementById('lblFin16OrderCount');
    if (cntEl) cntEl.textContent = `เลือกแล้ว ${_selectedColOrder.length} / ${FIN16_COLUMNS.length} หัวข้อ (เรียงคอลัมน์ CSV ตามลำดับที่คลิกติ๊ก)`;
    const prevEl = document.getElementById('lblFin16OrderPreview');
    if (prevEl) {
      const vis = getVisibleColumns();
      prevEl.textContent = 'ลำดับคอลัมน์ใน CSV: ' + vis.map((c, i) => `${i + 1}.${c.short}`).join('  →  ');
    }
    const mergeEl = document.getElementById('lblFin16OtherMergeNotice');
    if (mergeEl) {
      const selMerge = OTHER_MERGE_KEYS.filter((k) => _selectedColOrder.includes(k));
      if (selMerge.length === 0) {
        mergeEl.style.display = 'none';
        mergeEl.innerHTML = '';
      } else if (selMerge.length === OTHER_MERGE_KEYS.length) {
        mergeEl.style.display = 'block';
        mergeEl.style.cssText = 'display:block; font-size:12px; font-weight:700; margin:-6px 0 12px; padding:8px 12px; border-radius:8px; background:#FEF3C7; border:1.5px solid #D97706; color:#92400E;';
        mergeEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation" style="margin-right:6px;"></i>แจ้งเตือนการส่งออก CSV: เลือกครบทั้ง 3 รายการ (ค่าส่งผลสอบ + ค่าส่งตำรา + ค่าทำบัตร) — ระบบจะรวมยอดเป็น 1 คอลัมน์เดียวชื่อ &quot;ค่าอื่นๆ&quot; ในไฟล์ CSV อัตโนมัติ';
      } else {
        const names = selMerge.map((k) => (FIN16_COL_MAP.get(k)?.short || k)).join(' + ');
        mergeEl.style.cssText = 'display:block; font-size:11.5px; font-weight:700; margin:-6px 0 12px; padding:6px 12px; border-radius:8px; background:#EFF6FF; border:1px solid #3B82F6; color:#1E3A8A;';
        mergeEl.innerHTML = `<i class="fa-solid fa-circle-info" style="margin-right:6px;"></i>หมายเหตุการส่งออก CSV: รายการที่เลือก (${esc(names)}) จะถูกรวมเป็น 1 คอลัมน์เดียวชื่อ &quot;ค่าอื่นๆ&quot; ในไฟล์ CSV`;
      }
    }
  }

  function renderSumMatrix(totals) {
    const sumBox = document.getElementById('boxFin16SumMatrix');
    const payBox = document.getElementById('boxFin16PayBreakdown');
    if (sumBox) {
      const items = [
        { lbl: 'SUM จำนวนเงิน (สุทธิ)', val: fmtMoneyZero(totals.grand_total), bg: '#ECFDF5', bd: '#10B981', cl: '#065F46' },
        { lbl: 'SUM ค่าเรียน', val: fmtMoneyZero(totals.tuition), bg: '#EFF6FF', bd: '#3B82F6', cl: '#1E3A8A' },
        { lbl: 'SUM ค่าลงทะเบียน', val: fmtMoneyZero(totals.reg_fee), bg: '#F0F9FF', bd: '#0284C7', cl: '#0369A1' },
        { lbl: 'SUM ค่าทำบัตร', val: fmtMoneyZero(totals.card_fee), bg: '#FEF3C7', bd: '#D97706', cl: '#92400E' },
        { lbl: 'SUM ค่าลงทะเบียนอื่นๆ', val: fmtMoneyZero(totals.other_reg_fee), bg: '#F8FAFC', bd: '#94A3B8', cl: '#334155' },
        { lbl: 'SUM ส่วนลดปกติ', val: fmtMoneyZero(totals.discount_normal), bg: '#FEF2F2', bd: '#F87171', cl: '#991B1B' },
        { lbl: 'SUM ส่วนลดอื่นๆ', val: fmtMoneyZero(totals.discount_other), bg: '#FEF2F2', bd: '#FCA5A5', cl: '#991B1B' },
        { lbl: 'SUM ค่าสมุดและตำราเรียน', val: fmtMoneyZero(totals.books), bg: '#F0FDF4', bd: '#4ADE80', cl: '#166534' },
        { lbl: 'SUM รายรับ HSK / YCT', val: fmtMoneyZero(totals.exams), bg: '#F5F3FF', bd: '#8B5CF6', cl: '#5B21B6' },
        { lbl: 'SUM ค่าส่งผลสอบ', val: fmtMoneyZero(totals.hsk_shipping), bg: '#FFFBEB', bd: '#F59E0B', cl: '#92400E' },
        { lbl: 'SUM ค่าส่งตำรา', val: fmtMoneyZero(totals.book_shipping), bg: '#FFFBEB', bd: '#D97706', cl: '#92400E' },
        { lbl: 'รวมผู้สอบ HSK / YCT', val: `${totals.exam_applicants} คน`, bg: '#F5F3FF', bd: '#A78BFA', cl: '#5B21B6' },
        { lbl: 'รวมจำนวนคอร์ส', val: `${totals.distinct_courses} คอร์ส`, bg: '#EFF6FF', bd: '#60A5FA', cl: '#1E3A8A' },
        { lbl: 'รวมใบเสร็จทั้งหมด', val: `${_computedRows.length} ใบ`, bg: '#F1F5F9', bd: '#64748B', cl: '#0F172A' }
      ];
      _customFeeConfigs.forEach((cf) => {
        const k = 'cf_' + cf.slug;
        items.push({ lbl: `SUM ${cf.name}`, val: fmtMoneyZero(totals[k] || 0), bg: '#F0F9FF', bd: '#38BDF8', cl: '#0369A1' });
      });
      sumBox.innerHTML = items.map((it) => `<div style="background:${it.bg};border:1px solid ${it.bd};border-radius:9px;padding:7px 10px;"><div style="font-size:10.5px;font-weight:700;color:${it.cl};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(it.lbl)}</div><div style="font-size:15px;font-weight:800;color:#0F172A;font-family:monospace;white-space:nowrap;">${esc(it.val)}</div></div>`).join('');
    }
    if (payBox) {
      if (!totals.payBreakdown.length) {
        payBox.innerHTML = '';
      } else {
        payBox.innerHTML = '<span style="font-size:11.5px;font-weight:800;color:#334155;">แยกตามประเภทจ่าย:</span>' + totals.payBreakdown.map(([pm, info]) => `<span style="padding:3px 9px;border-radius:999px;background:#F1F5F9;border:1px solid #CBD5E1;font-size:11.5px;font-weight:700;color:#0F172A;white-space:nowrap;">${esc(pm)}: <strong>${fmtMoneyZero(info.amount)}</strong> (${info.count} ใบ)</span>`).join('');
      }
    }
  }

  function setHskChartMode(mode) {
    _hskChartMode = mode === 'type' ? 'type' : 'level';
    const bLvl = document.getElementById('btnFin16HskModeLevel');
    const bTyp = document.getElementById('btnFin16HskModeType');
    if (bLvl) {
      bLvl.style.background = _hskChartMode === 'level' ? '#0369A1' : '#FFFFFF';
      bLvl.style.color = _hskChartMode === 'level' ? '#FFFFFF' : '#334155';
    }
    if (bTyp) {
      bTyp.style.background = _hskChartMode === 'type' ? '#0369A1' : '#FFFFFF';
      bTyp.style.color = _hskChartMode === 'type' ? '#FFFFFF' : '#334155';
    }
    renderCharts();
  }

  function renderCharts() {
    const ChartLib = global.Chart;
    const cCanvas = document.getElementById('canvasFin16CourseChart');
    const hCanvas = document.getElementById('canvasFin16HskChart');
    const cEmpty = document.getElementById('lblFin16CourseEmpty');
    const hEmpty = document.getElementById('lblFin16HskEmpty');

    // 1. General Courses Chart
    const courseMap = new Map();
    _computedRows.forEach((r) => {
      if (r.course && r.course !== '-') {
        const prev = courseMap.get(r.course) || { count: 0, amount: 0 };
        prev.count += 1;
        prev.amount += r.tuition;
        courseMap.set(r.course, prev);
      }
    });
    const sortedCourses = Array.from(courseMap.entries()).sort((a, b) => b[1].count - a[1].count);
    _lastSortedCourses = sortedCourses;
    const popCourseBtn = document.getElementById('btnFin16AllCoursesPop');
    if (popCourseBtn) popCourseBtn.textContent = `ดูครบทุกคอร์ส (${sortedCourses.length})`;
    const topCourses = sortedCourses.slice(0, 10);
    if (sortedCourses.length > 10) {
      const rest = sortedCourses.slice(10).reduce((acc, [, v]) => ({ count: acc.count + v.count, amount: acc.amount + v.amount }), { count: 0, amount: 0 });
      topCourses.push(['อื่นๆ (คลิกดูเพิ่ม)', rest]);
    }
    if (_courseChartInst) { try { _courseChartInst.destroy(); } catch (_) {} _courseChartInst = null; }
    if (cEmpty) cEmpty.style.display = topCourses.length ? 'none' : 'flex';
    if (cCanvas) cCanvas.style.display = topCourses.length ? 'block' : 'none';
    if (ChartLib && cCanvas && topCourses.length) {
      const _cpCourse = (typeof global.ocaGetChartThemePalette === 'function') ? global.ocaGetChartThemePalette() : { tickColor: '#334155', legendColor: '#0F172A', gridColor: 'rgba(148,163,184,0.22)' };
      _courseChartInst = new ChartLib(cCanvas.getContext('2d'), {
        type: 'bar',
        data: {
          labels: topCourses.map(([k]) => k),
          datasets: [{
            label: _finChartT('ผู้สมัคร (คน)', 'Applicants', '报名人数（人）'),
            data: topCourses.map(([, v]) => v.count),
            backgroundColor: '#0284C7',
            borderRadius: 5
          }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          onClick: (_ev, els) => {
            if (els && els.length > 0 && topCourses[els[0].index] && topCourses[els[0].index][0].startsWith('อื่นๆ')) {
              openChartPopover('courses');
            }
          },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: '#0F172A',
              titleColor: '#F8FAFC',
              bodyColor: '#FFFFFF',
              borderColor: '#334155',
              borderWidth: 1,
              padding: 10,
              callbacks: {
                label: (ctx) => {
                  const rec = topCourses[ctx.dataIndex][1];
                  return ` ${rec.count} คน • ค่าเรียน ${fmtMoneyZero(rec.amount)}`;
                }
              }
            }
          },
          scales: {
            x: { beginAtZero: true, grid: { color: _cpCourse.gridColor }, ticks: { precision: 0, color: _cpCourse.tickColor } },
            y: { grid: { color: _cpCourse.gridColor }, ticks: { autoSkip: false, color: _cpCourse.legendColor, font: { size: 11, weight: '600' } } }
          }
        }
      });
    }

    // 2. HSK / YCT Stacked Chart (OCA vs External) — Always show all 14 levels separated
    const bucketMap = new Map();
    const orderKeys = _hskChartMode === 'type'
      ? ['HSK Paper', 'HSK Computer', 'YCT Paper']
      : ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'I3', 'I4', 'I5', 'I6', 'Y1', 'Y2', 'Y3', 'Y4'];
    orderKeys.forEach((k) => bucketMap.set(k, { ocaCnt: 0, extCnt: 0, ocaAmt: 0, extAmt: 0 }));
    _lastHskEntries = [];
    _computedRows.forEach((r) => {
      (r._examEntries || []).forEach((ex) => {
        _lastHskEntries.push(ex);
        const key = _hskChartMode === 'type' ? ex.type : ex.level;
        const prev = bucketMap.get(key) || { ocaCnt: 0, extCnt: 0, ocaAmt: 0, extAmt: 0 };
        if (ex.isExt) { prev.extCnt += ex.count; prev.extAmt += ex.amount; }
        else { prev.ocaCnt += ex.count; prev.ocaAmt += ex.amount; }
        bucketMap.set(key, prev);
      });
    });
    const labels = orderKeys;
    const displayLabels = labels.map((k) => HSK_LEVEL_LABELS[k] || HSK_TYPE_LABELS[k] || k);
    const hasHskData = _lastHskEntries.length > 0;
    if (_hskChartInst) { try { _hskChartInst.destroy(); } catch (_) {} _hskChartInst = null; }
    if (hEmpty) hEmpty.style.display = hasHskData ? 'none' : 'flex';
    if (hCanvas) hCanvas.style.display = hasHskData ? 'block' : 'none';
    if (ChartLib && hCanvas && hasHskData) {
      const _cpHsk = (typeof global.ocaGetChartThemePalette === 'function') ? global.ocaGetChartThemePalette() : { tickColor: '#334155', legendColor: '#0F172A', gridColor: 'rgba(148,163,184,0.22)' };
      _hskChartInst = new ChartLib(hCanvas.getContext('2d'), {
        type: 'bar',
        data: {
          labels: displayLabels,
          datasets: [
            { label: _finChartT('น.ศ. OCA', 'OCA Students', '本校学员'), data: labels.map((k) => bucketMap.get(k).ocaCnt), backgroundColor: '#0369A1', borderRadius: 4, maxBarThickness: 36 },
            { label: _finChartT('บุคคลภายนอก', 'External', '校外考生'), data: labels.map((k) => bucketMap.get(k).extCnt), backgroundColor: '#D97706', borderRadius: 4, maxBarThickness: 36 }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'top', labels: { color: _cpHsk.legendColor, boxWidth: 12, font: { size: 11 } } },
            tooltip: {
              backgroundColor: '#0F172A',
              titleColor: '#F8FAFC',
              bodyColor: '#FFFFFF',
              borderColor: '#334155',
              borderWidth: 1,
              padding: 10,
              callbacks: {
                label: (ctx) => {
                  const rec = bucketMap.get(labels[ctx.dataIndex]);
                  const isExt = ctx.datasetIndex === 1;
                  const amt = isExt ? rec.extAmt : rec.ocaAmt;
                  return ` ${ctx.dataset.label}: ${ctx.raw} คน (${fmtMoneyZero(amt)})`;
                }
              }
            }
          },
          scales: {
            x: { stacked: true, grid: { color: _cpHsk.gridColor }, ticks: { autoSkip: false, maxRotation: 35, color: _cpHsk.legendColor, font: { size: 11 } } },
            y: { stacked: true, beginAtZero: true, grid: { color: _cpHsk.gridColor }, ticks: { precision: 0, color: _cpHsk.tickColor } }
          }
        }
      });
    }
  }

  function renderTable() {
    const thead = document.getElementById('theadFin16');
    const tbody = document.getElementById('tbodyFin16');
    const tfoot = document.getElementById('tfootFin16');
    const visCols = getVisibleColumns();
    const totals = computeTotals(_computedRows);

    renderSumMatrix(totals);

    if (thead) {
      thead.innerHTML = '<tr>' + visCols.map((c) => `<th style="position:sticky;top:0;background:#F1F5F9;color:#0F172A;padding:9px 12px;white-space:nowrap !important;text-align:${c.align};border-bottom:2px solid #CBD5E1;z-index:2;">${esc(c.short)}</th>`).join('') + '</tr>';
    }

    if (tbody) {
      if (_loading) {
        tbody.innerHTML = `<tr><td colspan="${Math.max(1, visCols.length)}" style="text-align:center;padding:22px;color:#64748B;"><i class="fa-solid fa-spinner fa-spin"></i> กำลังดึงข้อมูลใบเสร็จจากฐานข้อมูล...</td></tr>`;
      } else if (!_computedRows.length) {
        tbody.innerHTML = `<tr><td colspan="${Math.max(1, visCols.length)}" style="text-align:center;padding:22px;color:#64748B;">ไม่พบข้อมูลใบเสร็จในช่วงวันที่ที่เลือก</td></tr>`;
      } else {
        tbody.innerHTML = _computedRows.map((row) => {
          const cells = visCols.map((c) => {
            const val = row[c.key];
            if (c.type === 'money') {
              return `<td style="padding:8px 12px;text-align:right;font-family:monospace;white-space:nowrap !important;${c.key === 'grand_total' ? 'font-weight:800;color:#047857;' : ''}">${fmtMoney(val)}</td>`;
            }
            if (c.type === 'code') {
              return `<td style="padding:8px 12px;white-space:nowrap !important;">${val && val !== '-' ? `<span style="background:#E0F2FE;color:#0369A1;border:1px solid #7DD3FC;padding:1px 6px;border-radius:6px;font-family:monospace;font-size:11px;font-weight:800;">${esc(val)}</span>` : '<span style="color:#94A3B8;">-</span>'}</td>`;
            }
            if (c.type === 'count') {
              return `<td style="padding:8px 12px;text-align:center;font-weight:700;white-space:nowrap !important;">${val > 0 ? val : '-'}</td>`;
            }
            if (c.type === 'course_count') {
              return `<td style="padding:8px 12px;text-align:center;font-family:monospace;font-weight:700;white-space:nowrap !important;">${val > 0 ? val + ' คน' : '-'}</td>`;
            }
            if (c.key === 'receipt_no') {
              return `<td style="padding:8px 12px;font-family:monospace;font-weight:800;white-space:nowrap !important;color:#0F172A;">${esc(val)}</td>`;
            }
            return `<td style="padding:8px 12px;text-align:${c.align};white-space:nowrap !important;">${esc(val)}</td>`;
          }).join('');
          return `<tr style="border-bottom:1px solid #E2E8F0;">${cells}</tr>`;
        }).join('');
      }
    }

    if (tfoot) {
      if (!_computedRows.length || _loading) {
        tfoot.innerHTML = '';
      } else {
        tfoot.innerHTML = '<tr style="background:#FEF3C7;color:#0F172A;font-weight:800;border-top:2px solid #D97706;">' + visCols.map((c, idx) => {
          if (idx === 0) return `<td style="padding:9px 12px;white-space:nowrap !important;">SUM รวม (${_computedRows.length} ใบ)</td>`;
          if (c.type === 'money') return `<td style="padding:9px 12px;text-align:right;font-family:monospace;white-space:nowrap !important;">${fmtMoneyZero(totals[c.key] || 0)}</td>`;
          if (c.key === 'exam_applicants') return `<td style="padding:9px 12px;text-align:center;white-space:nowrap !important;">${totals.exam_applicants} คน</td>`;
          if (c.key === 'course_count') return `<td style="padding:9px 12px;text-align:center;white-space:nowrap !important;">${totals.distinct_courses} คอร์ส</td>`;
          return '<td style="padding:9px 12px;"></td>';
        }).join('') + '</tr>';
      }
    }
  }

  async function loadData() {
    if (typeof _supabase === 'undefined' || !_supabase) return;
    const startDate = document.getElementById('inpFin16StartDate')?.value || todayBkkIso().slice(0, 7) + '-01';
    const endDate = document.getElementById('inpFin16EndDate')?.value || todayBkkIso();
    const startIso = `${startDate}T00:00:00+07:00`;
    const endIso = `${endDate}T23:59:59.999+07:00`;
    _loading = true;
    renderTable();
    try {
      const all = [];
      const pageSize = 1000;
      for (let page = 0; page < 50; page += 1) {
        const from = page * pageSize;
        const to = from + pageSize - 1;
        const { data, error } = await _supabase
          .from('receipts')
          .select('receipt_no, receipt_type, student_id, buyer_name, item_code, item_name, base_amount, reg_fee, card_fee, other_reg_fee, transfer_fee, shipping_fee, discount_normal, discount_other, grand_total, payment_method, payment_ref, delivery_method, claim_status, edit_notes, created_at')
          .gte('created_at', startIso)
          .lte('created_at', endIso)
          .order('receipt_no', { ascending: false })
          .range(from, to);
        if (error) throw error;
        const batch = Array.isArray(data) ? data : [];
        all.push(...batch);
        if (batch.length < pageSize) break;
      }
      _rawReceipts = all.filter((r) => {
        if (String(r.claim_status || '').toUpperCase() === 'VOIDED') return false;
        const n = String(r.edit_notes || '');
        return !n.includes('[ยกเลิกใบเสร็จ') && !n.includes('[VOID');
      });
      _hasLoadedOnce = true;
    } catch (err) {
      console.error('[OcaFinanceReportBuilder] load error:', err);
      if (typeof global.showToast === 'function') {
        global.showToast('โหลดรายงานรายรับไม่สำเร็จ', (err && err.message) || String(err), 'error');
      }
    } finally {
      _loading = false;
      recomputeAndRender();
    }
  }

  function toggleColumn(key) {
    const idx = _selectedColOrder.indexOf(key);
    if (idx >= 0) {
      if (_selectedColOrder.length <= 1) {
        renderPills();
        return;
      }
      _selectedColOrder.splice(idx, 1);
    } else {
      _selectedColOrder.push(key);
    }
    renderPills();
    renderTable();
    setupLegacyFinanceAccordion();
  }

  function applyPreset(presetName) {
    const list = FIN16_PRESETS[presetName] || FIN16_PRESETS.all;
    _selectedColOrder = list.slice();
    renderPills();
    renderTable();
    setupLegacyFinanceAccordion();
  }

  function applyDatePreset(preset) {
    const today = todayBkkIso();
    let start = today;
    let end = today;
    if (preset === '7d') start = addDaysIso(today, -6);
    else if (preset === 'month') start = today.slice(0, 7) + '-01';
    else if (preset === 'year') start = today.slice(0, 4) + '-01-01';
    const sEl = document.getElementById('inpFin16StartDate');
    const eEl = document.getElementById('inpFin16EndDate');
    if (sEl) sEl.value = start;
    if (eEl) eEl.value = end;
    loadData();
  }

  function _fmtDateThShort(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(iso || '-');
    return `${m[3]}/${m[2]}/${Number(m[1]) + 543}`;
  }

  function exportCsv() {
    const visCols = getVisibleColumns();
    const totals = computeTotals(_computedRows);
    const selectedOtherKeys = visCols.filter((c) => OTHER_MERGE_KEYS.includes(c.key)).map((c) => c.key);
    const exportCols = [];
    let otherInserted = false;
    visCols.forEach((c) => {
      if (OTHER_MERGE_KEYS.includes(c.key)) {
        if (!otherInserted) {
          exportCols.push({ key: '__merged_other__', short: 'ค่าอื่นๆ', type: 'money', mergedKeys: selectedOtherKeys });
          otherInserted = true;
        }
        return;
      }
      exportCols.push(c);
    });
    const headers = exportCols.map((c) => c.short);
    const dataRows = _computedRows.map((r) => exportCols.map((c) => {
      if (c.key === '__merged_other__') {
        return c.mergedKeys.reduce((acc, k) => acc + Number(r[k] || 0), 0);
      }
      return r[c.key];
    }));
    const sDate = document.getElementById('inpFin16StartDate')?.value || '';
    const eDate = document.getElementById('inpFin16EndDate')?.value || '';
    const sDateTh = _fmtDateThShort(sDate);
    const eDateTh = _fmtDateThShort(eDate);
    const ROWS_PER_PAGE = 28;
    const totalPages = Math.max(1, Math.ceil(dataRows.length / ROWS_PER_PAGE));
    const totalRow = exportCols.map((c, idx) => {
      if (idx === 0) return `รวมทั้งหมด (SUM) • ${dataRows.length} ใบ • รวม ${totalPages} หน้า`;
      if (c.key === '__merged_other__') {
        return c.mergedKeys.reduce((acc, k) => acc + Number(totals[k] || 0), 0);
      }
      if (c.type === 'money') return Number(totals[c.key] || 0);
      if (c.key === 'exam_applicants') return totals.exam_applicants;
      if (c.key === 'course_count') return totals.distinct_courses;
      return '';
    });
    if (selectedOtherKeys.length > 0 && typeof global.showToast === 'function') {
      const mNames = selectedOtherKeys.map((k) => (FIN16_COL_MAP.get(k)?.short || k)).join(' + ');
      global.showToast('รวมยอดคอลัมน์ "ค่าอื่นๆ"', `รวม ${mNames} เป็น 1 คอลัมน์ใน CSV แล้ว`, 'info');
    }
    const fname = `OCA_Finance_SUM_Report_${sDate}_to_${eDate}.csv`;
    const csvEsc = (v, isText) => {
      const s = String(v == null ? '' : v);
      const safe = (isText || /^[=+\-@\t\r]/.test(s)) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const isTextCol = (idx) => {
      const col = exportCols[idx];
      return col && (col.key === 'receipt_no' || col.key === 'student_id');
    };
    const lines = [];
    for (let p = 0; p < totalPages; p++) {
      if (p > 0) lines.push('');
      lines.push(csvEsc(`รายงานสรุปรายรับการเงิน (OCA) | ช่วงวันที่: ${sDateTh} ถึง ${eDateTh} | หน้าที่ ${p + 1} / ${totalPages}`, false));
      lines.push(headers.map((h) => csvEsc(h, false)).join(','));
      const slice = dataRows.slice(p * ROWS_PER_PAGE, (p + 1) * ROWS_PER_PAGE);
      slice.forEach((row) => lines.push(row.map((cell, ci) => csvEsc(cell, isTextCol(ci))).join(',')));
      if (p === totalPages - 1) {
        lines.push(totalRow.map((cell) => csvEsc(cell, false)).join(','));
      }
    }
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  function printA4() {
    const visCols = getVisibleColumns();
    const totals = computeTotals(_computedRows);
    const sDate = _fmtDateThShort(document.getElementById('inpFin16StartDate')?.value || '-');
    const eDate = _fmtDateThShort(document.getElementById('inpFin16EndDate')?.value || '-');
    const ROWS_PER_PAGE = 28;
    const totalPages = Math.max(1, Math.ceil(_computedRows.length / ROWS_PER_PAGE));
    const ths = visCols.map((c) => `<th style="text-align:${c.align};">${esc(c.short)}</th>`).join('');
    const footCells = visCols.map((c, idx) => {
      if (idx === 0) return `<td>รวมทั้งหมด (SUM) • ${_computedRows.length} ใบ • ${totalPages} หน้า</td>`;
      if (c.type === 'money') return `<td style="text-align:right;">${fmtMoneyZero(totals[c.key] || 0)}</td>`;
      if (c.key === 'exam_applicants') return `<td style="text-align:center;">${totals.exam_applicants} คน</td>`;
      if (c.key === 'course_count') return `<td style="text-align:center;">${totals.distinct_courses} คอร์ส</td>`;
      return '<td></td>';
    }).join('');
    const hdrHtml = (typeof global.buildOfficialOcaPrintHeaderHtml === 'function')
      ? global.buildOfficialOcaPrintHeaderHtml('รายงานสรุปรายรับการเงิน', `ช่วงวันที่: ${fmtThaiShortIso(sDate)} ถึง ${fmtThaiShortIso(eDate)}`)
      : `<h2>รายงานสรุปรายรับการเงิน (OCA)</h2><div>ช่วงวันที่: <strong>${esc(sDate)}</strong> ถึง <strong>${esc(eDate)}</strong></div>`;
    let pagesHtml = '';
    for (let p = 0; p < totalPages; p++) {
      const slice = _computedRows.slice(p * ROWS_PER_PAGE, (p + 1) * ROWS_PER_PAGE);
      const bodyRows = slice.map((r) => '<tr>' + visCols.map((c) => {
        const val = r[c.key];
        const txt = c.type === 'money' ? fmtMoney(val) : (c.key === 'course_count' ? (val > 0 ? val + ' คน' : '-') : (c.key === 'exam_applicants' ? (val > 0 ? val : '-') : esc(val)));
        return `<td style="text-align:${c.align};">${txt}</td>`;
      }).join('') + '</tr>').join('');
      const isLast = p === totalPages - 1;
      pagesHtml += `<div style="${isLast ? '' : 'page-break-after:always;break-after:page;'}">
        ${hdrHtml}
        <div style="display:flex;justify-content:space-between;font-size:10.5px;margin:4px 0;"><span>พิมพ์เมื่อ: ${new Date().toLocaleString('th-TH')}</span><strong>หน้าที่ ${p + 1} / ${totalPages}</strong></div>
        <table><thead><tr>${ths}</tr></thead><tbody>${bodyRows}</tbody>${isLast ? `<tfoot><tr>${footCells}</tr></tfoot>` : ''}</table>
        ${isLast ? '<div class="sigs"><div>ผู้จัดทำรายงาน (การเงิน)</div><div>ผู้ตรวจสอบ (หัวหน้างาน)</div><div>ผู้อนุมัติ (ผู้อำนวยการ)</div></div>' : ''}
      </div>`;
    }
    const win = global.open('', '_blank', 'width=1100,height=760');
    if (!win) return;
    win.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>รายงานสรุปรายรับการเงิน OCA</title><style>@page{size:A4 landscape;margin:8mm;}body{font-family:sans-serif;color:#0f172a;font-size:10px;margin:0;}table{width:100%;border-collapse:collapse;margin-top:4px;}th,td{border:1px solid #cbd5e1;padding:3px 5px;white-space:nowrap;}th{background:#f1f5f9;}tfoot td{background:#fef3c7;font-weight:800;}.sigs{display:flex;justify-content:space-between;margin-top:24px;font-size:11px;text-align:center;}.sigs div{width:28%;border-top:1px solid #475569;padding-top:4px;}</style></head><body>${pagesHtml}<script>window.onload=function(){window.print();};</script></body></html>`);
    win.document.close();
  }

  // [v721] CSV-First Enhancer for the 5 Staff reports that previously had Print A4 only (zero lines added to index.html)
  function mountCsvFirstButtonsOnOtherReports() {
    const targets = [
      { id: 'subviewReportAttTrack', btnId: 'btnCsvFirstAttTrack', file: 'OCA_Attendance_Tracking.csv' },
      { id: 'subviewReportDeferral', btnId: 'btnCsvFirstDeferral', file: 'OCA_Deferral_Credit_Report.csv' },
      { id: 'subviewReportExamRooms', btnId: 'btnCsvFirstExamRooms', file: 'OCA_HSK_Exam_Rooms.csv' }
    ];
    targets.forEach((cfg) => {
      const container = document.getElementById(cfg.id);
      if (!container || document.getElementById(cfg.btnId)) return;
      const printBtn = container.querySelector('.oca-btn-print, button[onclick*="print"]');
      if (!printBtn || !printBtn.parentNode) return;
      const csvBtn = document.createElement('button');
      csvBtn.type = 'button';
      csvBtn.id = cfg.btnId;
      csvBtn.className = 'oca-btn-std-csv';
      csvBtn.style.cssText = 'padding:7px 14px; font-size:12.5px; border-radius:8px; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:6px; white-space:nowrap;';
      csvBtn.innerHTML = '<i class="fa-solid fa-file-csv"></i> ส่งออก CSV (Excel)';
      csvBtn.addEventListener('click', () => {
        const tbl = container.querySelector('table');
        if (!tbl || !global.OcaSharedUtils || typeof global.OcaSharedUtils.exportHtmlTableToExcelCsv !== 'function') {
          if (typeof global.showToast === 'function') global.showToast('ไม่พบตารางข้อมูลสำหรับส่งออก', '', 'warning');
          return;
        }
        const stamp = todayBkkIso();
        global.OcaSharedUtils.exportHtmlTableToExcelCsv(tbl, cfg.file.replace('.csv', `_${stamp}.csv`));
        if (typeof global.showToast === 'function') global.showToast('ส่งออก CSV (Excel) เรียบร้อย', cfg.file, 'success');
      });
      printBtn.parentNode.insertBefore(csvBtn, printBtn);
      // Keep A4 Print functional as a secondary action
      printBtn.style.opacity = '0.9';
    });
  }

  function hideRedundantFinanceBlocks() {
    ['boxFinance4CategoryBreakdown', 'boxFinancePrintToolbar', 'btnRoleChannelCsv'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.style.setProperty('display', 'none', 'important');
    });
  }

  // [v726] Option A: Hide legacy Daily card, collapse legacy Annual + Term stats, filter out erroneous future years (2578/2579)
  function filterErroneousFutureYearsFromTermTable() {
    const actY = Number((global._ocaActiveAcademicTerm && global._ocaActiveAcademicTerm.yearBE) || (typeof global.resolveCurrentAcademicTerm === 'function' && global.resolveCurrentAcademicTerm()?.yearBE) || 0);
    const maxValidYearBE = Math.max(new Date().getFullYear() + 543, actY) + 1;
    ['tbodyFinanceTerm', 'tbodyFinanceYearly'].forEach((id) => {
      const tb = document.getElementById(id);
      if (!tb) return;
      tb.querySelectorAll('tr').forEach((tr) => {
        const m = String(tr.textContent || '').match(/\b(25\d{2})\b/);
        if (m && Number(m[1]) > maxValidYearBE) {
          tr.style.setProperty('display', 'none', 'important');
        }
      });
    });
  }

  function setupLegacyFinanceAccordion() {
    const dailyTb = document.getElementById('tbodyFinanceDaily');
    const dailyCard = dailyTb ? dailyTb.closest('.oca-table-card') : null;
    if (dailyCard) dailyCard.style.setProperty('display', 'none', 'important');
    const builder = document.getElementById('ocaFinance16ColBuilder');
    if (!builder || !builder.parentNode) return;
    if (!document.getElementById('btnToggleLegacyFinStats')) {
      const toggleBar = document.createElement('div');
      toggleBar.id = 'boxLegacyFinStatsToggleBar';
      toggleBar.style.cssText = 'margin:8px 0 12px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; padding:10px 14px; border:1px dashed #CBD5E1; border-radius:10px; background:#F8FAFC;';
      toggleBar.innerHTML = '<div style="font-size:12px; color:#475569;">สถิติย้อนหลังรายปี (2552–ปัจจุบัน) และรายเทอมถูกพับเก็บไว้เพื่อให้หน้าจอสะอาด (กรองตัดปีผิดปกติ 2578/2579 อัตโนมัติ)</div>' +
        '<button type="button" id="btnToggleLegacyFinStats" onclick="window.OcaFinanceReportBuilder.toggleLegacyFinanceStats()" style="padding:6px 12px; border-radius:8px; border:1px solid #0284C7; background:#E0F2FE; color:#0369A1; font-size:12px; font-weight:800; cursor:pointer; white-space:nowrap;"><i class="fa-solid fa-chart-line"></i> ดูสถิติย้อนหลังรายปี / รายเทอม (ผู้บริหาร)</button>';
      const drawer = document.createElement('div');
      drawer.id = 'boxLegacyFinStatsDrawer';
      drawer.style.cssText = 'display:none; margin-top:10px;';
      // Move legacy annual siblings that follow builder inside the same card
      const sibs = [];
      let cur = builder.nextSibling;
      while (cur) {
        sibs.push(cur);
        cur = cur.nextSibling;
      }
      builder.parentNode.insertBefore(toggleBar, builder.nextSibling);
      toggleBar.parentNode.insertBefore(drawer, toggleBar.nextSibling);
      sibs.forEach((n) => drawer.appendChild(n));
      // Also move legacy Term card into drawer
      const termTb = document.getElementById('tbodyFinanceTerm');
      const termCard = termTb ? termTb.closest('.oca-table-card') : null;
      if (termCard && !drawer.contains(termCard)) drawer.appendChild(termCard);
    }
    const termTbObs = document.getElementById('tbodyFinanceTerm');
    if (termTbObs && !termTbObs.__ocaYrFilterBound && typeof MutationObserver !== 'undefined') {
      termTbObs.__ocaYrFilterBound = true;
      const moYr = new MutationObserver(() => filterErroneousFutureYearsFromTermTable());
      moYr.observe(termTbObs, { childList: true });
    }
    filterErroneousFutureYearsFromTermTable();
  }

  function toggleLegacyFinanceStats() {
    const drawer = document.getElementById('boxLegacyFinStatsDrawer');
    const btn = document.getElementById('btnToggleLegacyFinStats');
    if (!drawer) return;
    const isHidden = drawer.style.display === 'none' || drawer.style.display === '';
    drawer.style.display = isHidden ? 'block' : 'none';
    if (btn) btn.innerHTML = isHidden ? '<i class="fa-solid fa-chevron-up"></i> ซ่อนสถิติย้อนหลังรายปี / รายเทอม' : '<i class="fa-solid fa-chart-line"></i> ดูสถิติย้อนหลังรายปี / รายเทอม (ผู้บริหาร)';
    if (isHidden) filterErroneousFutureYearsFromTermTable();
  }

  function mount() {
    hideRedundantFinanceBlocks();
    if (document.getElementById('ocaFinance16ColBuilder')) { setupLegacyFinanceAccordion(); return; }
    const anchor = document.getElementById('boxFinancePrintToolbar');
    if (!anchor || !anchor.parentNode) return;
    const today = todayBkkIso();
    const firstOfMonth = today.slice(0, 7) + '-01';
    const wrap = document.createElement('div');
    wrap.id = 'ocaFinance16ColBuilder';
    wrap.style.cssText = 'margin:0 0 20px; padding:16px; border:1px solid #CBD5E1; border-radius:12px; background:var(--bg-card,#FFFFFF);';
    wrap.innerHTML = [
      '<div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; margin-bottom:12px;">',
      '<div><div style="font-size:15px; font-weight:800; color:var(--text-main,#0F172A);"><i class="fa-solid fa-table-columns" style="color:#0369A1; margin-right:6px;"></i>ตัวสร้างรายงานสรุปรายรับแบบกำหนดเอง (16 หัวข้อ • SUM &amp; กราฟ)</div><div style="font-size:12px; color:var(--text-muted,#64748B);">เน้นส่งออก CSV (Excel) พร้อมแถว SUM ท้ายไฟล์ — พิมพ์ A4 เป็นปุ่มรอง</div></div>',
      '<div style="display:flex; gap:8px; flex-wrap:wrap;">',
      '<button type="button" id="btnFin16Csv" class="oca-btn-std-csv" style="padding:8px 14px; font-size:12.5px;" onclick="window.OcaFinanceReportBuilder.exportCsv()"><i class="fa-solid fa-file-csv"></i> ส่งออก CSV (Excel • รวม SUM)</button>',
      '<button type="button" id="btnFin16Print" class="oca-btn-print" style="padding:8px 12px; font-size:12px;" onclick="window.OcaFinanceReportBuilder.printA4()"><i class="fa-solid fa-print"></i> พิมพ์ A4 (ปุ่มรอง)</button>',
      '</div></div>',
      '<div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:10px; padding:10px; background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px;">',
      '<label style="font-size:12px; font-weight:700; color:#334155;">ตั้งแต่วันที่ <input type="date" id="inpFin16StartDate" class="oca-input" value="' + firstOfMonth + '" style="height:34px; margin-left:4px;" /></label>',
      '<label style="font-size:12px; font-weight:700; color:#334155;">ถึงวันที่ <input type="date" id="inpFin16EndDate" class="oca-input" value="' + today + '" style="height:34px; margin-left:4px;" /></label>',
      '<select id="selFin16PayMethod" class="oca-input" style="height:34px; width:auto; min-width:165px; max-width:210px; font-weight:700;" onchange="window.OcaFinanceReportBuilder.recomputeAndRender()"><option value="ALL">ทุกประเภทการจ่ายเงิน</option><option value="โอน">โอนเงิน</option><option value="บัตร">บัตรเครดิต</option></select>',
      '<input type="text" id="inpFin16Search" class="oca-input" placeholder="ค้นหาเลขใบเสร็จ / รหัส น.ศ. / HSK / คอร์ส..." style="height:34px; flex:1; min-width:190px;" oninput="window.OcaFinanceReportBuilder.recomputeAndRender()" />',
      '<button type="button" id="btnFin16Load" class="oca-btn-primary" style="height:34px; padding:0 14px; font-size:12.5px;" onclick="window.OcaFinanceReportBuilder.loadData()"><i class="fa-solid fa-magnifying-glass"></i> โหลดข้อมูล</button>',
      '<div style="width:100%; display:flex; gap:6px; flex-wrap:wrap; align-items:center; padding-top:4px;">',
      '<span style="font-size:11.5px; font-weight:700; color:#475569;">ช่วงเวลาด่วน:</span>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyDatePreset(\'today\')">วันนี้</button>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyDatePreset(\'7d\')">7 วันล่าสุด</button>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyDatePreset(\'month\')">เดือนนี้</button>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyDatePreset(\'year\')">ปีนี้</button>',
      '<span style="font-size:11.5px; font-weight:700; color:#475569; margin-left:10px;">ชุดหัวข้อ:</span>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyPreset(\'all\')">ทั้งหมด 16</button>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyPreset(\'all20\')">ทั้งหมด 20</button>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyPreset(\'accounting\')">บัญชีรายรับ</button>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyPreset(\'hsk\')">เฉพาะ HSK &amp; ส่งผล</button>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyPreset(\'courses\')">คอร์ส &amp; ตำรา</button>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyPreset(\'clear\')">ล้างเหลือ 1</button>',
      '</div></div>',
      '<div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px; margin-bottom:6px;">',
      '<div id="lblFin16OrderCount" style="font-size:12px; font-weight:800; color:#0F172A;"></div>',
      '</div>',
      '<div id="boxFin16ColPills"></div>',
      '<div id="lblFin16OrderPreview" style="font-size:11.5px; color:#0369A1; font-weight:700; margin:-4px 0 12px; padding:6px 10px; border-radius:8px; background:#F0F9FF; border:1px dashed #7DD3FC;"></div>',
      '<div id="lblFin16OtherMergeNotice" style="display:none;"></div>',
      '<div id="boxFin16SumMatrix" style="display:grid; grid-template-columns:repeat(auto-fit,minmax(155px,1fr)); gap:8px; margin-bottom:8px;"></div>',
      '<div id="boxFin16PayBreakdown" style="display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-bottom:12px;"></div>',
      '<div id="boxFin16ChartsGrid" style="display:grid; grid-template-columns:repeat(auto-fit,minmax(320px,1fr)); gap:12px; margin-bottom:14px;">',
      '<div style="border:1px solid var(--border-soft,#CBD5E1); border-radius:10px; padding:12px; background:var(--bg-card,#FFFFFF);"><div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px; margin-bottom:8px;"><div style="font-size:13px; font-weight:800; color:var(--text-main,#0F172A);"><i class="fa-solid fa-chart-bar" style="color:#0284C7; margin-right:6px;"></i>ผู้สมัครเรียนทั่วไป แยกตามคอร์ส (คน)</div><button type="button" id="btnFin16AllCoursesPop" onclick="window.OcaFinanceReportBuilder.openChartPopover(\'courses\')" style="padding:3px 9px; border-radius:6px; font-size:11.5px; font-weight:700; border:1px solid #0284C7; background:#E0F2FE; color:#0369A1; cursor:pointer; white-space:nowrap;">ดูครบทุกคอร์ส (0)</button></div><div style="position:relative; height:260px;"><canvas id="canvasFin16CourseChart"></canvas><div id="lblFin16CourseEmpty" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--text-muted,#64748B);font-size:12.5px;">ยังไม่มีข้อมูลคอร์สในช่วงวันที่ที่เลือก</div></div></div>',
      '<div style="border:1px solid var(--border-soft,#CBD5E1); border-radius:10px; padding:12px; background:var(--bg-card,#FFFFFF);"><div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px; margin-bottom:8px;"><div style="font-size:13px; font-weight:800; color:var(--text-main,#0F172A);"><i class="fa-solid fa-layer-group" style="color:#6D28D9; margin-right:6px;"></i>ผู้สมัครสอบ HSK / YCT (OCA vs ภายนอก)</div><div style="display:flex; gap:4px; flex-wrap:wrap;"><button type="button" id="btnFin16HskModeLevel" onclick="window.OcaFinanceReportBuilder.setHskChartMode(\'level\')" style="padding:2px 8px; border-radius:6px; font-size:11px; font-weight:700; border:1px solid #CBD5E1; background:#0369A1; color:#FFFFFF; cursor:pointer;">แยกตามระดับ</button><button type="button" id="btnFin16HskModeType" onclick="window.OcaFinanceReportBuilder.setHskChartMode(\'type\')" style="padding:2px 8px; border-radius:6px; font-size:11px; font-weight:700; border:1px solid #CBD5E1; background:#FFFFFF; color:#334155; cursor:pointer;">แยกประเภท</button><button type="button" id="btnFin16AllHskPop" onclick="window.OcaFinanceReportBuilder.openChartPopover(\'hsk\')" style="padding:2px 8px; border-radius:6px; font-size:11px; font-weight:700; border:1px solid #7C3AED; background:#EDE9FE; color:#5B21B6; cursor:pointer;">ดูครบ 14 ระดับ</button></div></div><div style="position:relative; height:260px;"><canvas id="canvasFin16HskChart"></canvas><div id="lblFin16HskEmpty" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--text-muted,#64748B);font-size:12.5px;">ยังไม่มีผู้สมัครสอบ HSK / YCT ในช่วงวันที่ที่เลือก</div></div></div>',
      '</div>',
      '<div class="oca-table-scroll-container oca-custom-scrollbar" style="max-height:520px; overflow:auto !important; border:1px solid #CBD5E1; border-radius:10px;">',
      '<table style="width:100%; min-width:max-content; table-layout:auto; border-collapse:collapse; font-size:12px;"><thead id="theadFin16"></thead><tbody id="tbodyFin16"></tbody><tfoot id="tfootFin16"></tfoot></table>',
      '</div>'
    ].join('');
    anchor.parentNode.insertBefore(wrap, anchor.nextSibling);
    renderPills();
    renderTable();
    setupLegacyFinanceAccordion();
  }

  // [v725] All-Courses & All-14-HSK-Levels Popover + Dynamic Card/Custom Fees Auto-Checkbox
  function openChartPopover(kind) {
    let modal = document.getElementById('modalFin16ChartPopover');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modalFin16ChartPopover';
      modal.style.cssText = 'position:fixed;inset:0;z-index:100020;background:rgba(2,6,23,0.72);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;';
      modal.addEventListener('click', (ev) => { if (ev.target === modal) modal.style.display = 'none'; });
      document.body.appendChild(modal);
    }
    const isHsk = kind === 'hsk';
    const title = isHsk ? 'สรุปผู้สมัครสอบ HSK / YCT ครบทั้ง 14 ระดับ' : `สรุปผู้สมัครเรียนทั่วไป ครบทุกคอร์ส (${_lastSortedCourses.length} คอร์ส)`;
    const renderBody = (filterTxt) => {
      const q = String(filterTxt || '').trim().toLowerCase();
      if (isHsk) {
        const order = ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'I3', 'I4', 'I5', 'I6', 'Y1', 'Y2', 'Y3', 'Y4'];
        const map = new Map();
        order.forEach((k) => map.set(k, { ocaCnt: 0, extCnt: 0, totalAmt: 0 }));
        _lastHskEntries.forEach((ex) => {
          const rec = map.get(ex.level) || { ocaCnt: 0, extCnt: 0, totalAmt: 0 };
          if (ex.isExt) rec.extCnt += ex.count;
          else rec.ocaCnt += ex.count;
          rec.totalAmt += ex.amount || 0;
          map.set(ex.level, rec);
        });
        const rows = order.filter((k) => !q || k.toLowerCase().includes(q) || (HSK_LEVEL_LABELS[k] || '').toLowerCase().includes(q));
        return `<table style="width:100%;border-collapse:collapse;font-size:12.5px;"><thead><tr style="background:#F1F5F9;color:#0F172A;"><th style="padding:8px;text-align:left;">ระดับ / รูปแบบ</th><th style="padding:8px;text-align:center;">น.ศ. OCA</th><th style="padding:8px;text-align:center;">บุคคลภายนอก</th><th style="padding:8px;text-align:center;">รวม (คน)</th><th style="padding:8px;text-align:right;">ยอดเงิน</th></tr></thead><tbody>` +
          rows.map((k) => { const r = map.get(k); const sum = r.ocaCnt + r.extCnt; return `<tr style="border-bottom:1px solid #E2E8F0;"><td style="padding:7px 8px;font-weight:800;color:#0369A1;white-space:nowrap;">${esc(HSK_LEVEL_LABELS[k] || k)} <span style="font-family:monospace;font-size:11px;color:#64748B;">(${k})</span></td><td style="padding:7px 8px;text-align:center;">${r.ocaCnt}</td><td style="padding:7px 8px;text-align:center;">${r.extCnt}</td><td style="padding:7px 8px;text-align:center;font-weight:800;">${sum}</td><td style="padding:7px 8px;text-align:right;font-family:monospace;">${fmtMoneyZero(r.totalAmt)}</td></tr>`; }).join('') +
          '</tbody></table>';
      }
      const maxCnt = Math.max(1, ..._lastSortedCourses.map(([, v]) => v.count));
      const rows = _lastSortedCourses.filter(([k]) => !q || k.toLowerCase().includes(q));
      if (!rows.length) return '<div style="padding:20px;text-align:center;color:#64748B;">ไม่พบคอร์สที่ค้นหา</div>';
      return `<table style="width:100%;border-collapse:collapse;font-size:12.5px;"><thead><tr style="background:#F1F5F9;color:#0F172A;"><th style="padding:8px;text-align:left;">คอร์สเรียน</th><th style="padding:8px;">สัดส่วน</th><th style="padding:8px;text-align:center;">จำนวน (คน)</th><th style="padding:8px;text-align:right;">ค่าเรียนรวม</th></tr></thead><tbody>` +
        rows.map(([k, v]) => { const pct = Math.round((v.count / maxCnt) * 100); return `<tr style="border-bottom:1px solid #E2E8F0;"><td style="padding:7px 8px;font-weight:800;color:#0F172A;white-space:nowrap;">${esc(k)}</td><td style="padding:7px 8px;width:40%;"><div style="background:#E2E8F0;height:10px;border-radius:999px;overflow:hidden;"><div style="width:${pct}%;background:#0284C7;height:100%;"></div></div></td><td style="padding:7px 8px;text-align:center;font-weight:800;">${v.count}</td><td style="padding:7px 8px;text-align:right;font-family:monospace;color:#047857;font-weight:700;">${fmtMoneyZero(v.amount)}</td></tr>`; }).join('') +
        '</tbody></table>';
    };
    modal.innerHTML = `<div style="background:#FFFFFF;color:#0F172A;border-radius:14px;max-width:680px;width:100%;max-height:82vh;display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(0,0,0,0.45);overflow:hidden;">` +
      `<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-bottom:1px solid #CBD5E1;background:#F8FAFC;"><strong style="font-size:14.5px;">${esc(title)}</strong><div style="display:flex;gap:8px;align-items:center;"><button type="button" class="oca-btn-std-csv" onclick="window.OcaFinanceReportBuilder.exportChartSummaryCsv('${isHsk ? 'hsk' : 'courses'}')" style="padding:5px 10px;border-radius:7px;font-size:12px;font-weight:700;cursor:pointer;"><i class="fa-solid fa-file-csv"></i> ส่งออก CSV</button><button type="button" onclick="document.getElementById('modalFin16ChartPopover').style.display='none'" style="background:none;border:none;font-size:18px;cursor:pointer;color:#475569;">✕</button></div></div>` +
      `<div style="padding:10px 16px;border-bottom:1px solid #E2E8F0;"><input type="text" id="inpFin16PopSearch" placeholder="${isHsk ? 'ค้นหาระดับ เช่น H1, I3, Y1...' : 'ค้นหารหัสคอร์ส เช่น C1002...'}" style="width:100%;box-sizing:border-box;padding:7px 10px;border:1px solid #CBD5E1;border-radius:8px;font-size:13px;" /></div>` +
      `<div id="boxFin16PopBody" style="padding:10px 16px;overflow:auto;flex:1;">${renderBody('')}</div></div>`;
    modal.style.display = 'flex';
    const inp = document.getElementById('inpFin16PopSearch');
    if (inp) inp.addEventListener('input', () => { const b = document.getElementById('boxFin16PopBody'); if (b) b.innerHTML = renderBody(inp.value); });
  }

  function exportChartSummaryCsv(kind) {
    const stamp = todayBkkIso();
    if (kind === 'hsk') {
      const order = ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'I3', 'I4', 'I5', 'I6', 'Y1', 'Y2', 'Y3', 'Y4'];
      const map = new Map();
      order.forEach((k) => map.set(k, { ocaCnt: 0, extCnt: 0, totalAmt: 0 }));
      _lastHskEntries.forEach((ex) => { const r = map.get(ex.level) || { ocaCnt: 0, extCnt: 0, totalAmt: 0 }; if (ex.isExt) r.extCnt += ex.count; else r.ocaCnt += ex.count; r.totalAmt += ex.amount || 0; map.set(ex.level, r); });
      const rows = order.map((k) => { const r = map.get(k); return [HSK_LEVEL_LABELS[k] || k, r.ocaCnt, r.extCnt, r.ocaCnt + r.extCnt, r.totalAmt]; });
      if (global.OcaSharedUtils && global.OcaSharedUtils.downloadExcelCsv) global.OcaSharedUtils.downloadExcelCsv(`OCA_HSK_Summary_14Levels_${stamp}.csv`, ['ระดับสอบ', 'น.ศ. OCA', 'บุคคลภายนอก', 'รวม (คน)', 'ยอดเงิน'], rows);
      return;
    }
    const rows = _lastSortedCourses.map(([k, v]) => [k, v.count, v.amount]);
    if (global.OcaSharedUtils && global.OcaSharedUtils.downloadExcelCsv) global.OcaSharedUtils.downloadExcelCsv(`OCA_Course_Summary_All_${stamp}.csv`, ['คอร์สเรียน', 'จำนวนผู้สมัคร (คน)', 'ค่าเรียนรวม'], rows);
  }

  async function loadDynamicCustomFees() {
    if (typeof _supabase === 'undefined' || !_supabase) return;
    try {
      const { data, error } = await _supabase.from('fee_settings').select('key, name, amount, mode').or('key.eq.cardFee,key.eq.hsk_result_shipping_fee,key.eq.tb:NB-BIG,key.eq.tb:NB-SMALL,key.like.custom_fee:%').order('key', { ascending: true });
      if (error) throw error;
      _customFeeConfigs = [];
      (data || []).forEach((r) => {
        if (r.key === 'cardFee') {
          _cardReplaceFeeAmt = Math.max(0, Number(r.amount || 0));
        } else if (r.key === 'hsk_result_shipping_fee') {
          _hskShippingFeeAmt = Math.max(0, Number(r.amount || 0));
          _hskShippingFeeEnabled = String(r.mode || 'always').toLowerCase() !== 'disabled';
        } else if (r.key === 'tb:NB-BIG') {
          _nbBigPrice = Math.max(0, Number(r.amount || 15));
          _nbBigMode = String(r.mode || '200');
        } else if (r.key === 'tb:NB-SMALL') {
          _nbSmallPrice = Math.max(0, Number(r.amount || 15));
          _nbSmallMode = String(r.mode || '200');
        } else if (String(r.key || '').startsWith('custom_fee:') && String(r.mode || 'always').toLowerCase() !== 'disabled') {
          const slug = String(r.key).replace(/^custom_fee:/, '').replace(/[^a-zA-Z0-9_]/g, '');
          if (!slug) return;
          const cf = { key: String(r.key), slug, name: String(r.name || slug), amount: Math.max(0, Number(r.amount || 0)), mode: String(r.mode || 'always') };
          _customFeeConfigs.push(cf);
          const colKey = 'cf_' + slug;
          if (!FIN16_COL_MAP.has(colKey)) {
            const colObj = { key: colKey, label: `ค่าใช้จ่าย: ${cf.name}`, short: cf.name.slice(0, 18), type: 'money', align: 'right' };
            FIN16_COLUMNS.push(colObj);
            FIN16_COL_MAP.set(colKey, colObj);
          }
        }
      });
      renderPills();
      renderCustomFeesTable();
      mountCashierCardAndCustomFeeBox();
    } catch (err) {
      console.warn('[loadDynamicCustomFees] warn:', err && err.message ? err.message : err);
    }
  }

  function renderCustomFeesTable() {
    const tbody = document.getElementById('tbodyCustomFeesList');
    if (tbody) {
      tbody.innerHTML = _customFeeConfigs.length
        ? _customFeeConfigs.map((cf) => `<tr style="border-bottom:1px solid #E2E8F0;"><td style="padding:7px 10px;font-weight:700;">${esc(cf.name)}</td><td style="padding:7px 10px;text-align:right;font-family:monospace;font-weight:800;color:#047857;">${fmtMoneyZero(cf.amount)}</td><td style="padding:7px 10px;text-align:center;"><button type="button" onclick="window.OcaFinanceReportBuilder.deleteCustomFee('${esc(cf.key)}')" style="padding:2px 8px;border-radius:6px;border:1px solid #FCA5A5;background:#FEE2E2;color:#991B1B;font-size:11.5px;font-weight:700;cursor:pointer;">ลบ</button></td></tr>`).join('')
        : '<tr><td colspan="3" style="padding:12px;text-align:center;color:#64748B;">ยังไม่มีหัวข้อค่าใช้จ่ายเพิ่มเติม — เพิ่มด้านบนเพื่อให้ขึ้นเป็น Checkbox อัตโนมัติในหน้าสรุปรายรับการเงิน</td></tr>';
    }
    const cardInp = document.getElementById('inpCfgCardReplaceFee');
    if (cardInp && document.activeElement !== cardInp) cardInp.value = String(_cardReplaceFeeAmt);
    const nbBigInp = document.getElementById('inpCfgNbBigPrice');
    if (nbBigInp && document.activeElement !== nbBigInp) nbBigInp.value = String(_nbBigPrice);
    const nbSmallInp = document.getElementById('inpCfgNbSmallPrice');
    if (nbSmallInp && document.activeElement !== nbSmallInp) nbSmallInp.value = String(_nbSmallPrice);
    const hskShipInp = document.getElementById('inpCfgHskShippingFee');
    if (hskShipInp && document.activeElement !== hskShipInp) hskShipInp.value = String(_hskShippingFeeAmt);
    const hskShipChk = document.getElementById('chkCfgHskShippingEnabled');
    if (hskShipChk) hskShipChk.checked = _hskShippingFeeEnabled;
  }

  async function saveHskShippingFee() {
    if (typeof _supabase === 'undefined' || !_supabase) return;
    const fee = Math.max(0, Number(document.getElementById('inpCfgHskShippingFee')?.value || 0));
    const enabled = Boolean(document.getElementById('chkCfgHskShippingEnabled')?.checked);
    const { error } = await _supabase.from('fee_settings').upsert([{
      key: 'hsk_result_shipping_fee',
      name: 'ค่าจัดส่งผลสอบ HSK / YCT (เหมาจ่ายต่อใบเสร็จ)',
      amount: fee,
      mode: enabled ? 'always' : 'disabled',
      updated_at: new Date().toISOString()
    }], { onConflict: 'key' });
    if (error) {
      if (typeof global.showToast === 'function') global.showToast('บันทึกค่าส่งผลสอบไม่สำเร็จ', error.message, 'error');
      return;
    }
    _hskShippingFeeAmt = fee;
    _hskShippingFeeEnabled = enabled;
    const hskCenterInp = document.getElementById('inpHskResultShippingFee'); if (hskCenterInp) hskCenterInp.value = String(fee);
    const hskCenterChk = document.getElementById('chkHskResultShippingEnabled'); if (hskCenterChk) hskCenterChk.checked = enabled;
    if (typeof global.ocaInvalidateFeeSettingsCache === 'function') global.ocaInvalidateFeeSettingsCache();
    if (typeof global.broadcastOcaDataSync === 'function') global.broadcastOcaDataSync('fee_settings');
    if (typeof global.logSecurityAuditAction === 'function') global.logSecurityAuditAction('HSK_SHIPPING_FEE_SAVED', `ตั้งค่าจัดส่งผลสอบ HSK/YCT (จากหน้าค่าธรรมเนียม): ฿${fee} (${enabled ? 'เปิด' : 'ปิด'})`, 1);
    if (typeof global.showToast === 'function') global.showToast('บันทึกค่าจัดส่งผลสอบ HSK/YCT เรียบร้อย', `฿${fee.toLocaleString()} (ซิงก์กับศูนย์สอบ HSK แล้ว)`, 'success');
  }

  async function saveNotebookPrices() {
    if (typeof _supabase === 'undefined' || !_supabase) return;
    const bigAmt = Math.max(0, Number(document.getElementById('inpCfgNbBigPrice')?.value || 0));
    const smallAmt = Math.max(0, Number(document.getElementById('inpCfgNbSmallPrice')?.value || 0));
    const nowIso = new Date().toISOString();
    const { error } = await _supabase.from('fee_settings').upsert([
      { key: 'tb:NB-BIG', name: 'สมุดช่องใหญ่', amount: bigAmt, mode: _nbBigMode || '200', updated_at: nowIso },
      { key: 'tb:NB-SMALL', name: 'สมุดช่องเล็ก', amount: smallAmt, mode: _nbSmallMode || '200', updated_at: nowIso }
    ], { onConflict: 'key' });
    if (error) {
      if (typeof global.showToast === 'function') global.showToast('บันทึกราคาสมุดไม่สำเร็จ', error.message, 'error');
      return;
    }
    _nbBigPrice = bigAmt;
    _nbSmallPrice = smallAmt;
    if (typeof global.ocaInvalidateFeeSettingsCache === 'function') global.ocaInvalidateFeeSettingsCache();
    if (typeof global.broadcastOcaDataSync === 'function') global.broadcastOcaDataSync('fee_settings');
    if (typeof global.logSecurityAuditAction === 'function') global.logSecurityAuditAction('FEE_SETTINGS_NOTEBOOK_PRICE_SAVED', `ตั้งราคาสมุดช่องใหญ่ ฿${bigAmt}, สมุดช่องเล็ก ฿${smallAmt}`, 2);
    if (typeof global.showToast === 'function') global.showToast('บันทึกราคาสมุดเรียบร้อย', `ช่องใหญ่ ฿${bigAmt} / ช่องเล็ก ฿${smallAmt}`, 'success');
    mountCashierCardAndCustomFeeBox(true);
  }

  async function saveCardReplaceFee() {
    if (typeof _supabase === 'undefined' || !_supabase) return;
    const amt = Math.max(0, Number(document.getElementById('inpCfgCardReplaceFee')?.value || 0));
    const { error } = await _supabase.from('fee_settings').upsert([{
      key: 'cardFee',
      name: 'ค่าทำบัตรประจำตัวนักศึกษา (ชำรุด/สูญหาย)',
      amount: amt,
      mode: 'always',
      updated_at: new Date().toISOString()
    }], { onConflict: 'key' });
    if (error) {
      if (typeof global.showToast === 'function') global.showToast('บันทึกไม่สำเร็จ', error.message, 'error');
      return;
    }
    _cardReplaceFeeAmt = amt;
    if (typeof global.ocaInvalidateFeeSettingsCache === 'function') global.ocaInvalidateFeeSettingsCache();
    if (typeof global.broadcastOcaDataSync === 'function') global.broadcastOcaDataSync('fee_settings');
    if (typeof global.logSecurityAuditAction === 'function') global.logSecurityAuditAction('FEE_SETTINGS_CARD_REPLACE_SAVED', `ตั้งค่าทำบัตรชำรุด/สูญหาย: ฿${amt}`, 1);
    if (typeof global.showToast === 'function') global.showToast('บันทึกค่าทำบัตรเรียบร้อย', `฿${amt.toLocaleString()}`, 'success');
    mountCashierCardAndCustomFeeBox(true);
  }

  async function addCustomFee() {
    if (typeof _supabase === 'undefined' || !_supabase) return;
    const name = String(document.getElementById('inpNewCustomFeeName')?.value || '').trim().slice(0, 85);
    const amt = Math.max(0, Number(document.getElementById('inpNewCustomFeeAmt')?.value || 0));
    if (!name) {
      if (typeof global.showToast === 'function') global.showToast('กรุณาระบุชื่อหัวข้อค่าใช้จ่าย', '', 'warning');
      return;
    }
    const slug = 'f_' + Date.now().toString(36);
    const { error } = await _supabase.from('fee_settings').upsert([{
      key: `custom_fee:${slug}`,
      name,
      amount: amt,
      mode: 'always',
      updated_at: new Date().toISOString()
    }], { onConflict: 'key' });
    if (error) {
      if (typeof global.showToast === 'function') global.showToast('เพิ่มหัวข้อไม่สำเร็จ', error.message, 'error');
      return;
    }
    const nEl = document.getElementById('inpNewCustomFeeName'); if (nEl) nEl.value = '';
    const aEl = document.getElementById('inpNewCustomFeeAmt'); if (aEl) aEl.value = '';
    global.broadcastOcaDataSync?.('fee_settings', 'UPSERT', { key: `custom_fee:${slug}` });
    await loadDynamicCustomFees();
    if (typeof global.showToast === 'function') global.showToast('เพิ่มหัวข้อใหม่แล้ว', `${name} (ขึ้นใน Checkbox อัตโนมัติ)`, 'success');
  }

  async function deleteCustomFee(key) {
    if (typeof _supabase === 'undefined' || !_supabase || !key) return;
    const { error } = await _supabase.from('fee_settings').delete().eq('key', key);
    if (error) {
      if (typeof global.showToast === 'function') global.showToast('ลบไม่สำเร็จ', error.message, 'error');
      return;
    }
    global.broadcastOcaDataSync?.('fee_settings', 'DELETE', { key });
    await loadDynamicCustomFees();
    if (typeof global.showToast === 'function') global.showToast('ลบหัวข้อค่าใช้จ่ายแล้ว', '', 'trash');
  }

  function mountCardAndCustomFeeManager() {
    const view = document.getElementById('subviewCourseFees');
    if (!view || document.getElementById('cardOcaCardAndCustomFeesPanel')) return;
    const card = document.createElement('div');
    card.id = 'cardOcaCardAndCustomFeesPanel';
    card.style.cssText = 'margin:16px 0; padding:14px 16px; border:1.5px solid #D97706; border-radius:12px; background:#FFFBEB;';
    card.innerHTML = [
      '<div style="font-size:14.5px; font-weight:800; color:#92400E; margin-bottom:10px;"><i class="fa-solid fa-id-card" style="margin-right:6px;"></i>ค่าทำบัตรประจำตัว, ราคาสมุด &amp; ค่าจัดส่งผลสอบ HSK/YCT</div>',
      '<div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px; padding:10px; background:#FFFFFF; border:1px solid #FDE68A; border-radius:10px; margin-bottom:12px;">',
      '<label style="font-size:12.5px; font-weight:700; color:#0F172A;">ค่าทำบัตรประจำตัวนักศึกษา (ชำรุด/สูญหาย): <input type="number" id="inpCfgCardReplaceFee" class="oca-input" min="0" step="1" value="' + _cardReplaceFeeAmt + '" style="width:105px; height:34px; font-weight:800; margin:0 4px;" /> บาท</label>',
      '<button type="button" class="oca-btn-primary" style="height:34px; padding:0 14px; font-size:12.5px; background:#047857;" onclick="window.OcaFinanceReportBuilder.saveCardReplaceFee()"><i class="fa-solid fa-floppy-disk"></i> บันทึกค่าทำบัตร</button>',
      '<span style="font-size:11.5px; color:#64748B;">(พิมพ์ลงช่อง "อื่นๆ" บนใบเสร็จกระดาษ แต่แยกหัวข้อชัดเจนในรายงานเจ้าหน้าที่ &amp; CSV)</span></div>',
      '<div style="display:flex; flex-wrap:wrap; align-items:center; gap:10px; padding:10px; background:#FFFFFF; border:1px solid #BBF7D0; border-radius:10px; margin-bottom:12px;">',
      '<span style="font-size:12.5px; font-weight:800; color:#166534;"><i class="fa-solid fa-book" style="margin-right:5px;"></i>ราคาสมุด (รวมในหมวด "ค่าสมุดและตำราเรียน"):</span>',
      '<label style="font-size:12.5px; font-weight:700; color:#0F172A;">สมุดช่องใหญ่ <input type="number" id="inpCfgNbBigPrice" class="oca-input" min="0" step="1" value="' + _nbBigPrice + '" style="width:82px; height:34px; font-weight:800; margin:0 4px;" /> บาท/เล่ม</label>',
      '<label style="font-size:12.5px; font-weight:700; color:#0F172A;">สมุดช่องเล็ก <input type="number" id="inpCfgNbSmallPrice" class="oca-input" min="0" step="1" value="' + _nbSmallPrice + '" style="width:82px; height:34px; font-weight:800; margin:0 4px;" /> บาท/เล่ม</label>',
      '<button type="button" class="oca-btn-primary" style="height:34px; padding:0 14px; font-size:12.5px; background:#15803D;" onclick="window.OcaFinanceReportBuilder.saveNotebookPrices()"><i class="fa-solid fa-floppy-disk"></i> บันทึกราคาสมุด</button>',
      '<span style="font-size:11.5px; color:#64748B;">(ซิงก์ตรงกับคลังตำราเรียนอัตโนมัติ)</span></div>',
      '<div style="display:flex; flex-wrap:wrap; align-items:center; gap:10px; padding:10px; background:#FFFFFF; border:1px solid #DDD6FE; border-radius:10px;">',
      '<span style="font-size:12.5px; font-weight:800; color:#5B21B6;"><i class="fa-solid fa-truck-fast" style="margin-right:5px;"></i>ค่าจัดส่งผลสอบ HSK / YCT (เหมาจ่ายต่อใบเสร็จ):</span>',
      '<label style="display:inline-flex; align-items:center; gap:5px; font-size:12.5px; font-weight:700; color:#0F172A; cursor:pointer;"><input type="checkbox" id="chkCfgHskShippingEnabled" ' + (_hskShippingFeeEnabled ? 'checked' : '') + ' style="width:15px; height:15px; accent-color:#6D28D9;" /> เปิดให้เลือกจัดส่ง</label>',
      '<label style="font-size:12.5px; font-weight:700; color:#0F172A;"><input type="number" id="inpCfgHskShippingFee" class="oca-input" min="0" step="1" value="' + _hskShippingFeeAmt + '" style="width:90px; height:34px; font-weight:800; margin:0 4px;" /> บาท</label>',
      '<button type="button" class="oca-btn-primary" style="height:34px; padding:0 14px; font-size:12.5px; background:#6D28D9;" onclick="window.OcaFinanceReportBuilder.saveHskShippingFee()"><i class="fa-solid fa-floppy-disk"></i> บันทึกค่าส่งผลสอบ</button>',
      '<span style="font-size:11.5px; color:#64748B;">(ซิงก์ 2 ทางกับศูนย์สอบ HSK/YCT)</span></div>'
    ].join('');
    view.insertBefore(card, view.firstChild);
    renderCustomFeesTable();
  }

  function mountCashierCardAndCustomFeeBox(forceRefresh) {
    const anchor = document.getElementById('boxRcptStudentCreditBanner');
    if (!anchor || !anchor.parentNode) return;
    let box = document.getElementById('boxCashierCardReplaceOptIn');
    if (box && !forceRefresh) return;
    if (!box) {
      box = document.createElement('div');
      box.id = 'boxCashierCardReplaceOptIn';
      box.style.cssText = 'margin-bottom:8px; padding:8px 12px; border:1px dashed #D97706; border-radius:8px; background:#FFFBEB; color:#78350F;';
      anchor.parentNode.insertBefore(box, anchor);
    }
    const cfHtml = _customFeeConfigs.map((cf) => `<label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:#0F172A;cursor:pointer;margin-right:12px;"><input type="checkbox" class="chk-cashier-custom-fee" data-slug="${esc(cf.slug)}" data-name="${esc(cf.name)}" data-amt="${cf.amount}" onchange="window.OcaFinanceReportBuilder.syncCashierOptInFees()" style="width:15px;height:15px;accent-color:#0369A1;" /> ${esc(cf.name)} (฿${cf.amount.toLocaleString()})</label>`).join('');
    const nbHtml = `<div style="width:100%;display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding-top:6px;border-top:1px dashed #FDE68A;"><span style="font-size:12px;font-weight:800;color:#166534;"><i class="fa-solid fa-book"></i> สมุดเพิ่ม:</span><label style="font-size:12px;font-weight:700;color:#0F172A;">ช่องใหญ่ (฿${_nbBigPrice}) <input type="number" id="inpCashierNbBigQty" min="0" step="1" value="0" onchange="window.OcaFinanceReportBuilder.syncCashierOptInFees()" oninput="window.OcaFinanceReportBuilder.syncCashierOptInFees()" style="width:58px;height:28px;border:1px solid #86EFAC;border-radius:6px;padding:0 6px;font-weight:800;margin-left:3px;" /> เล่ม</label><label style="font-size:12px;font-weight:700;color:#0F172A;">ช่องเล็ก (฿${_nbSmallPrice}) <input type="number" id="inpCashierNbSmallQty" min="0" step="1" value="0" onchange="window.OcaFinanceReportBuilder.syncCashierOptInFees()" oninput="window.OcaFinanceReportBuilder.syncCashierOptInFees()" style="width:58px;height:28px;border:1px solid #86EFAC;border-radius:6px;padding:0 6px;font-weight:800;margin-left:3px;" /> เล่ม</label><span id="lblCashierNbSubtotal" style="font-size:11.5px;font-weight:700;color:#15803D;"></span></div>`;
    box.innerHTML = `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;"><label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:800;color:#92400E;cursor:pointer;"><input type="checkbox" id="chkCashierCardReplace" onchange="window.OcaFinanceReportBuilder.syncCashierOptInFees()" style="width:16px;height:16px;accent-color:#D97706;" /> <i class="fa-solid fa-id-card"></i> ค่าทำบัตรประจำตัวนักศึกษา ชำรุด/สูญหาย (฿${_cardReplaceFeeAmt.toLocaleString()})</label><span style="font-size:11px;color:#64748B;">พิมพ์ลงช่อง "อื่นๆ" บนใบเสร็จกระดาษ</span>${nbHtml}${cfHtml ? `<div style="width:100%;padding-top:4px;border-top:1px dashed #FDE68A;">${cfHtml}</div>` : ''}</div>`;
  }

  function syncCashierOptInFees() {
    const chk = document.getElementById('chkCashierCardReplace');
    const hiddenChk = document.getElementById('chkRcptApplyCardFee');
    const hiddenInp = document.getElementById('inpRcptCardFee');
    if (hiddenChk) hiddenChk.checked = Boolean(chk && chk.checked);
    if (hiddenInp) hiddenInp.value = (chk && chk.checked) ? String(_cardReplaceFeeAmt) : '0';
    const bigQty = Math.max(0, Math.floor(Number(document.getElementById('inpCashierNbBigQty')?.value || 0)));
    const smallQty = Math.max(0, Math.floor(Number(document.getElementById('inpCashierNbSmallQty')?.value || 0)));
    const nbTotal = (bigQty * _nbBigPrice) + (smallQty * _nbSmallPrice);
    const nbLbl = document.getElementById('lblCashierNbSubtotal');
    if (nbLbl) nbLbl.textContent = nbTotal > 0 ? `รวมค่าสมุด ฿${nbTotal.toLocaleString()}` : '';
    if (typeof global.calcReceiptTotals === 'function') global.calcReceiptTotals();
  }

  function mountDashboardHskCard() {
    const dashTab = document.getElementById('tabDashboard');
    if (!dashTab || document.getElementById('cardDashHskChart')) return;
    const card = document.createElement('div');
    card.id = 'cardDashHskChart';
    card.className = 'oca-chart-card';
    card.style.cssText = 'margin-top:16px; padding:14px 16px; border:1px solid #CBD5E1; border-radius:12px; background:var(--bg-card,#FFFFFF);';
    card.innerHTML = [
      '<div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-bottom:10px;">',
      '<div style="font-size:14.5px; font-weight:800; color:var(--text-main,#0F172A);"><i class="fa-solid fa-file-signature" style="color:#6D28D9; margin-right:6px;"></i><span>สถิติผู้สมัครสอบ HSK / YCT ประจำปี</span> <span id="lblDashHskYear">-</span></div>',
      '<div style="display:flex; gap:6px; flex-wrap:wrap;">',
      '<button type="button" id="btnDashHskModeMonthly" onclick="window.OcaFinanceReportBuilder.setDashHskMode(\'monthly\')" style="padding:4px 10px; border-radius:8px; font-size:11.5px; font-weight:700; border:1px solid #0369A1; background:#0369A1; color:#FFFFFF; cursor:pointer;">12 เดือน แยกรายระดับ</button>',
      '<button type="button" id="btnDashHskModeLevel" onclick="window.OcaFinanceReportBuilder.setDashHskMode(\'level\')" style="padding:4px 10px; border-radius:8px; font-size:11.5px; font-weight:700; border:1px solid #CBD5E1; background:#FFFFFF; color:#334155; cursor:pointer;">รวมทั้งปี 14 ระดับ</button>',
      '<button type="button" id="btnDashHskModeType" onclick="window.OcaFinanceReportBuilder.setDashHskMode(\'type\')" style="padding:4px 10px; border-radius:8px; font-size:11.5px; font-weight:700; border:1px solid #CBD5E1; background:#FFFFFF; color:#334155; cursor:pointer;">แยกประเภท</button>',
      '</div></div>',
      '<div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(140px,1fr)); gap:8px; margin-bottom:10px;">',
      '<div style="background:#F5F3FF; border:1px solid #C4B5FD; border-radius:9px; padding:8px 10px;"><div style="font-size:11px; font-weight:700; color:#5B21B6;">รวมผู้สมัครสอบ</div><div id="kpiDashHskTotal" style="font-size:18px; font-weight:800; color:#0F172A; font-family:monospace;">0 คน</div></div>',
      '<div style="background:#EFF6FF; border:1px solid #93C5FD; border-radius:9px; padding:8px 10px;"><div style="font-size:11px; font-weight:700; color:#1E3A8A;">น.ศ. OCA</div><div id="kpiDashHskOca" style="font-size:18px; font-weight:800; color:#0369A1; font-family:monospace;">0 คน</div></div>',
      '<div style="background:#FFFBEB; border:1px solid #FCD34D; border-radius:9px; padding:8px 10px;"><div style="font-size:11px; font-weight:700; color:#92400E;">บุคคลภายนอก</div><div id="kpiDashHskExt" style="font-size:18px; font-weight:800; color:#B45309; font-family:monospace;">0 คน</div></div>',
      '</div>',
      '<div style="position:relative; height:270px;"><canvas id="canvasDashHskChart"></canvas><div id="lblDashHskEmpty" style="position:absolute; inset:0; display:flex; align-items:center; justify-content:center; color:#64748B; font-size:12.5px;">ยังไม่มีผู้สมัครสอบ HSK / YCT ในปีที่เลือก</div></div>'
    ].join('');
    dashTab.appendChild(card);
  }

  function updateDashModalityUnitNote() {
    try {
      const online = Number(String(document.getElementById('kpiModeOnline')?.textContent || '0').replace(/,/g, '')) || 0;
      const onsite = Number(String(document.getElementById('kpiModeOnsite')?.textContent || '0').replace(/,/g, '')) || 0;
      const hybrid = Number(String(document.getElementById('kpiModeHybrid')?.textContent || '0').replace(/,/g, '')) || 0;
      const totalSeats = online + onsite + hybrid;
      const totalStudents = Number(String(document.getElementById('kpiTotal')?.textContent || '0').replace(/,/g, '')) || 0;
      const modeCard = document.getElementById('kpiModeOnline')?.closest('.oca-kpi-card, .oca-chart-card, div[style*="border-radius"]');
      let noteEl = document.getElementById('lblDashModalityUnitNote');
      if (!noteEl && modeCard && modeCard.parentNode) {
        noteEl = document.createElement('div');
        noteEl.id = 'lblDashModalityUnitNote';
        noteEl.style.cssText = 'font-size:11px; color:var(--text-muted,#475569); margin-top:4px; font-weight:600;';
        modeCard.parentNode.appendChild(noteEl);
      }
      if (noteEl) {
        noteEl.textContent = totalSeats > 0 ? _finChartT(`รวม ${totalSeats.toLocaleString()} ที่นั่ง (จาก ${totalStudents.toLocaleString()} คน)`, `Total ${totalSeats.toLocaleString()} seats (from ${totalStudents.toLocaleString()} students)`, `共 ${totalSeats.toLocaleString()} 席位（来自 ${totalStudents.toLocaleString()} 人）`) : '';
      }
    } catch (_) {}
  }

  function renderDashboardHskChart() {
    mountDashboardHskCard();
    const canvas = document.getElementById('canvasDashHskChart');
    const emptyEl = document.getElementById('lblDashHskEmpty');
    const monBtn = document.getElementById('btnDashHskModeMonthly');
    const lvlBtn = document.getElementById('btnDashHskModeLevel');
    const typBtn = document.getElementById('btnDashHskModeType');
    const styleModeBtn = (b, act) => { if (!b) return; b.style.background = act ? '#0369A1' : '#FFFFFF'; b.style.color = act ? '#FFFFFF' : '#334155'; b.style.borderColor = act ? '#0369A1' : '#CBD5E1'; };
    styleModeBtn(monBtn, _dashHskChartMode === 'monthly');
    styleModeBtn(lvlBtn, _dashHskChartMode === 'level');
    styleModeBtn(typBtn, _dashHskChartMode === 'type');
    let ocaSum = 0; let extSum = 0;
    _dashHskEntries.forEach((ex) => { if (ex.isExt) extSum += ex.count; else ocaSum += ex.count; });
    const tEl = document.getElementById('kpiDashHskTotal'); if (tEl) tEl.textContent = `${(ocaSum + extSum).toLocaleString()} คน`;
    const oEl = document.getElementById('kpiDashHskOca'); if (oEl) oEl.textContent = `${ocaSum.toLocaleString()} คน`;
    const eEl = document.getElementById('kpiDashHskExt'); if (eEl) eEl.textContent = `${extSum.toLocaleString()} คน`;
    if (_dashHskChartInst) { try { _dashHskChartInst.destroy(); } catch (_) {} _dashHskChartInst = null; }
    const hasData = (ocaSum + extSum) > 0;
    if (emptyEl) emptyEl.style.display = hasData ? 'none' : 'flex';
    if (canvas) canvas.style.display = hasData ? 'block' : 'none';
    const ChartLib = global.Chart;
    if (!ChartLib || !canvas || !hasData) return;
    if (_dashHskChartMode === 'monthly') {
      const MONTHS = _finChartT(['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'], ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']);
      const groups = [
        { key: 'HSK1', label: 'HSK1', color: '#0EA5E9', match: (lv) => /^[HI]1$/.test(lv) },
        { key: 'HSK2', label: 'HSK2', color: '#0284C7', match: (lv) => /^[HI]2$/.test(lv) },
        { key: 'HSK3', label: 'HSK3', color: '#047857', match: (lv) => /^[HI]3$/.test(lv) },
        { key: 'HSK4', label: 'HSK4', color: '#D97706', match: (lv) => /^[HI]4$/.test(lv) },
        { key: 'HSK5', label: 'HSK5', color: '#7C3AED', match: (lv) => /^[HI]5$/.test(lv) },
        { key: 'HSK6', label: 'HSK6', color: '#DC2626', match: (lv) => /^[HI]6$/.test(lv) },
        { key: 'YCT', label: 'YCT1–4', color: '#14B8A6', match: (lv) => /^Y/.test(lv) }
      ];
      const buckets = groups.map(() => new Array(12).fill(0));
      _dashHskEntries.forEach((ex) => {
        const mIdx = (typeof ex.monthIdx === 'number' && ex.monthIdx >= 0 && ex.monthIdx < 12) ? ex.monthIdx : 0;
        const gIdx = groups.findIndex((g) => g.match(String(ex.level || '').toUpperCase()));
        if (gIdx >= 0) buckets[gIdx][mIdx] += ex.count;
      });
      const _cpDashM = (typeof global.ocaGetChartThemePalette === 'function') ? global.ocaGetChartThemePalette() : { tickColor: '#334155', legendColor: '#0F172A', gridColor: 'rgba(148,163,184,0.22)' };
      _dashHskChartInst = new ChartLib(canvas.getContext('2d'), {
        type: 'bar',
        data: {
          labels: MONTHS,
          datasets: groups.map((g, idx) => ({ label: g.label, data: buckets[idx], backgroundColor: g.color, borderRadius: 3, maxBarThickness: 32 }))
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'top', labels: { color: _cpDashM.legendColor, boxWidth: 11, font: { size: 11 } } },
            tooltip: { backgroundColor: '#0F172A', titleColor: '#F8FAFC', bodyColor: '#FFFFFF', borderColor: '#334155', borderWidth: 1, padding: 10 }
          },
          scales: {
            x: { stacked: true, grid: { color: _cpDashM.gridColor }, ticks: { autoSkip: false, color: _cpDashM.legendColor, font: { size: 11.5, weight: '700' } } },
            y: { stacked: true, beginAtZero: true, grid: { color: _cpDashM.gridColor }, ticks: { precision: 0, color: _cpDashM.tickColor } }
          }
        }
      });
      return;
    }
    const orderKeys = _dashHskChartMode === 'type'
      ? ['HSK Paper', 'HSK Computer', 'YCT Paper']
      : ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'I3', 'I4', 'I5', 'I6', 'Y1', 'Y2', 'Y3', 'Y4'];
    const bucketMap = new Map();
    orderKeys.forEach((k) => bucketMap.set(k, { ocaCnt: 0, extCnt: 0 }));
    _dashHskEntries.forEach((ex) => {
      const k = _dashHskChartMode === 'type' ? ex.type : ex.level;
      if (!bucketMap.has(k)) return;
      const rec = bucketMap.get(k);
      if (ex.isExt) rec.extCnt += ex.count;
      else rec.ocaCnt += ex.count;
    });
    const displayLabels = orderKeys.map((k) => HSK_LEVEL_LABELS[k] || HSK_TYPE_LABELS[k] || k);
    const _cpDashL = (typeof global.ocaGetChartThemePalette === 'function') ? global.ocaGetChartThemePalette() : { tickColor: '#334155', legendColor: '#0F172A', gridColor: 'rgba(148,163,184,0.22)' };
    _dashHskChartInst = new ChartLib(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: displayLabels,
        datasets: [
          { label: _finChartT('น.ศ. OCA', 'OCA Students', '本校学员'), data: orderKeys.map((k) => bucketMap.get(k).ocaCnt), backgroundColor: '#0369A1', borderRadius: 4, maxBarThickness: 32 },
          { label: _finChartT('บุคคลภายนอก', 'External', '校外考生'), data: orderKeys.map((k) => bucketMap.get(k).extCnt), backgroundColor: '#D97706', borderRadius: 4, maxBarThickness: 32 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top', labels: { color: _cpDashL.legendColor, boxWidth: 12, font: { size: 11 } } },
          tooltip: { backgroundColor: '#0F172A', titleColor: '#F8FAFC', bodyColor: '#FFFFFF', borderColor: '#334155', borderWidth: 1, padding: 10 }
        },
        scales: {
          x: { stacked: true, grid: { color: _cpDashL.gridColor }, ticks: { autoSkip: false, maxRotation: 35, color: _cpDashL.legendColor, font: { size: 11 } } },
          y: { stacked: true, beginAtZero: true, grid: { color: _cpDashL.gridColor }, ticks: { precision: 0, color: _cpDashL.tickColor } }
        }
      }
    });
  }

  function setDashHskMode(mode) {
    _dashHskChartMode = (mode === 'type' || mode === 'level') ? mode : 'monthly';
    renderDashboardHskChart();
  }

  async function loadDashboardHskChart(yearBE) {
    mountDashboardHskCard();
    const sel = document.getElementById('dashYearSelect');
    const actY = Number((global._ocaActiveAcademicTerm && global._ocaActiveAcademicTerm.yearBE) || (sel && sel.value) || (new Date().getFullYear() + 543));
    const yStr = /^\d{4}$/.test(String(yearBE || '')) ? String(yearBE) : String(actY);
    _dashHskLastYear = yStr;
    const lbl = document.getElementById('lblDashHskYear'); if (lbl) lbl.textContent = yStr;
    if (typeof _supabase === 'undefined' || !_supabase) return;
    try {
      const yy = yStr.slice(-2);
      const nextYy = String(Number(yy) + 1).padStart(2, '0');
      const rcRowsAll = [];
      for (let pg = 0; pg < 50; pg++) {
        const { data: chunk, error: cErr } = await _supabase.from('receipts').select('receipt_no, student_id, item_code, item_name, claim_status, grand_total, edit_notes, created_at').gte('receipt_no', yy + '00000').lt('receipt_no', nextYy + '00000').in('receipt_type', ['exam', 'hsk', 'yct']).order('receipt_no', { ascending: true }).range(pg * 1000, pg * 1000 + 999);
        if (cErr) { console.warn('[loadDashboardHskChart] rc err:', cErr.message); break; }
        if (!Array.isArray(chunk) || !chunk.length) break;
        rcRowsAll.push(...chunk);
        if (chunk.length < 1000) break;
      }
      const extRowsAll = [];
      for (let pg = 0; pg < 50; pg++) {
        const { data: chunk, error: eErr } = await _supabase.from('hsk_external_registrations').select('ref_code, receipt_no, status, total_amount, exam_reg_codes, exam_items, year_be, exam_month, created_at').eq('year_be', Number(yStr)).order('ref_code', { ascending: true }).range(pg * 1000, pg * 1000 + 999);
        if (eErr) { console.warn('[loadDashboardHskChart] ext err:', eErr.message); break; }
        if (!Array.isArray(chunk) || !chunk.length) break;
        extRowsAll.push(...chunk);
        if (chunk.length < 1000) break;
      }
      const deriveMonthIdx = (ym, iso) => {
        const m1 = String(ym || '').match(/(\d{4})-(\d{2})/);
        if (m1) return Math.max(0, Math.min(11, Number(m1[2]) - 1));
        if (iso) { const dt = new Date(iso); if (!Number.isNaN(dt.getTime())) return dt.getMonth(); }
        return 0;
      };
      const seenExtRc = new Set();
      const entries = [];
      rcRowsAll.forEach((r) => {
        if (String(r.claim_status || '').toUpperCase() === 'VOIDED' || String(r.edit_notes || '').includes('[ยกเลิกใบเสร็จ')) return;
        if (r.receipt_no) seenExtRc.add(String(r.receipt_no));
        if (r.student_id && String(r.student_id).startsWith('EX')) seenExtRc.add(String(r.student_id).toUpperCase());
        const mIdx = deriveMonthIdx('', r.created_at);
        const parsed = parseReceiptRow(r);
        (parsed._examEntries || []).forEach((ex) => entries.push({ ...ex, monthIdx: mIdx }));
      });
      extRowsAll.forEach((er) => {
        if (String(er.status || '').toUpperCase() === 'REJECTED') return;
        if ((er.receipt_no && seenExtRc.has(String(er.receipt_no))) || (er.ref_code && seenExtRc.has(String(er.ref_code).toUpperCase()))) return;
        const mIdx = deriveMonthIdx(er.exam_month, er.created_at);
        const codes = Array.isArray(er.exam_reg_codes) ? er.exam_reg_codes : (typeof er.exam_reg_codes === 'string' && er.exam_reg_codes ? er.exam_reg_codes.split(',') : []);
        codes.map((s) => String(s || '').trim()).filter(Boolean).forEach((code) => {
          const ch = code.charAt(0).toUpperCase();
          const lv = code.charAt(1);
          const prefix = ch === 'I' ? 'I' : (ch === 'Y' ? 'Y' : 'H');
          const type = ch === 'I' ? 'HSK Computer' : (ch === 'Y' ? 'YCT Paper' : 'HSK Paper');
          entries.push({ level: `${prefix}${lv}`, type, isExt: true, count: 1, amount: 0, monthIdx: mIdx });
        });
      });
      if (_dashHskLastYear === yStr) {
        _dashHskEntries = entries;
        renderDashboardHskChart();
      }
    } catch (hskErr) {
      console.warn('[loadDashboardHskChart] exception:', hskErr && hskErr.message ? hskErr.message : hskErr);
    }
  }

  // [v734] Unified Auto-Save + Right Slide-In Toast + Delta-Only Save (Zero 424-row matrix dumps)
  let _autoSaveToastHideTimer = null;
  function ocaShowAutoSaveSlideToast(state, msg) {
    if (typeof document === 'undefined') return;
    let el = document.getElementById('ocaAutoSaveSlideToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ocaAutoSaveSlideToast';
      el.style.cssText = 'position:fixed;top:76px;right:18px;z-index:100050;padding:10px 16px;border-radius:10px;font-size:13px;font-weight:700;display:flex;align-items:center;gap:8px;box-shadow:0 10px 28px rgba(0,0,0,0.28);transform:translateX(125%);opacity:0;transition:transform 0.28s cubic-bezier(.22,1,.36,1),opacity 0.25s ease;pointer-events:none;color:#FFFFFF;max-width:340px;';
      document.body.appendChild(el);
    }
    if (_autoSaveToastHideTimer) { clearTimeout(_autoSaveToastHideTimer); _autoSaveToastHideTimer = null; }
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    if (state === 'saving') {
      el.style.background = '#0F172A';
      el.style.border = '1.5px solid #38BDF8';
      el.innerHTML = `<i class="fa-solid fa-spinner fa-spin" style="color:#38BDF8;"></i><span>${esc(msg || 'กำลังบันทึกอัตโนมัติ...')}</span>`;
    } else if (state === 'error') {
      el.style.background = '#991B1B';
      el.style.border = '1.5px solid #FCA5A5';
      el.innerHTML = `<i class="fa-solid fa-circle-exclamation" style="color:#FEE2E2;"></i><span>${esc(msg || 'บันทึกไม่สำเร็จ กรุณาลองใหม่')}</span>`;
      _autoSaveToastHideTimer = setTimeout(() => { el.style.transform = 'translateX(125%)'; el.style.opacity = '0'; }, 5000);
    } else {
      el.style.background = '#065F46';
      el.style.border = '1.5px solid #34D399';
      el.innerHTML = `<i class="fa-solid fa-circle-check" style="color:#6EE7B7;"></i><span>${esc(msg || `บันทึกอัตโนมัติแล้ว (${hh}:${mm} น.)`)}</span>`;
      _autoSaveToastHideTimer = setTimeout(() => { el.style.transform = 'translateX(125%)'; el.style.opacity = '0'; }, 2500);
    }
    requestAnimationFrame(() => { el.style.transform = 'translateX(0)'; el.style.opacity = '1'; });
  }
  global.ocaShowAutoSaveSlideToast = ocaShowAutoSaveSlideToast;

  async function deltaSaveGeneralFeeKey(key) {
    if (typeof _supabase === 'undefined' || !_supabase || !key) return;
    const inpMap = {
      tuitionFee: 'cfgGeneralTuitionFee', regFee: 'cfgGeneralRegFee', cardFee: 'cfgGeneralCardFee',
      otherRegFee: 'cfgGeneralOtherRegFee', transferFee: 'cfgGeneralTransferFee', shippingFee: 'cfgGeneralShippingFee',
      discountNormal: 'cfgGeneralDiscountNormal', discountOther: 'cfgGeneralDiscountOther', lateRegPenalty: 'cfgGeneralLateRegPenalty',
      lateRegPenaltyKids: 'cfgGeneralLateRegPenaltyKids', discountKids: 'cfgGeneralDiscountKids',
      disc_rule_adult5: 'inpDiscRuleAdult5', disc_rule_adult3: 'inpDiscRuleAdult3',
      disc_rule_kids: 'inpDiscRuleKids', disc_rule_art: 'inpDiscRuleArt', disc_rule_music: 'inpDiscRuleMusic'
    };
    const nameMap = {
      tuitionFee: 'ค่าเล่าเรียนทั่วไป', regFee: 'ค่าลงทะเบียนแรกเข้า', cardFee: 'ค่าทำบัตรประจำตัวนักศึกษา (ชำรุด/สูญหาย)',
      otherRegFee: 'ค่าลงทะเบียนอื่นๆ', transferFee: 'ค่าย้ายคอร์สเรียน', shippingFee: 'ค่าจัดส่งตำราเรียน',
      discountNormal: 'ส่วนลดโปรโมชันปกติ', discountKids: 'ส่วนลดปกติคอร์สเด็ก (Kids)', discountOther: 'ส่วนลดอื่นๆ',
      lateRegPenalty: 'ค่าปรับลงทะเบียนเกินกำหนด', lateRegPenaltyKids: 'ค่าปรับลงทะเบียนเกินกำหนด (คอร์สเด็ก)',
      disc_rule_adult5: 'ส่วนลดผู้ใหญ่ 5 ชม.', disc_rule_adult3: 'ส่วนลดผู้ใหญ่ 3 ชม.',
      disc_rule_kids: 'ส่วนลดคอร์สเด็ก', disc_rule_art: 'ส่วนลดคอร์สศิลปะ', disc_rule_music: 'ส่วนลดคอร์สดนตรี'
    };
    try {
      ocaShowAutoSaveSlideToast('saving', 'กำลังบันทึกอัตราค่าธรรมเนียม...');
      const nowIso = new Date().toISOString();
      if (key === 'shippingFeeCalcMode') {
        const calcMode = document.getElementById('cfgShippingCalcMode')?.value === 'per_order' ? 'per_order' : 'per_item';
        const { error } = await _supabase.from('fee_settings').upsert([{ key, name: 'วิธีคำนวณค่าจัดส่งตำรา', amount: 0, mode: calcMode, updated_at: nowIso }], { onConflict: 'key' });
        if (error) throw error;
      } else {
        const modeHostKey = key === 'lateRegPenaltyKids' ? 'lateRegPenalty' : ((key === 'discountKids' || key.startsWith('disc_rule_')) ? 'discountNormal' : key);
        const modeEl = document.getElementById(`cfgMode_${modeHostKey}`);
        const sEl = document.getElementById(`cfgStart_${modeHostKey}`);
        const eEl = document.getElementById(`cfgEnd_${modeHostKey}`);
        const mode = (modeEl && modeEl.value) ? modeEl.value : 'always';
        const startDate = (sEl && sEl.value) ? sEl.value : null;
        const endDate = (eEl && eEl.value) ? eEl.value : null;
        if (mode === 'period' && startDate && endDate && endDate < startDate) {
          ocaShowAutoSaveSlideToast('error', 'วันสิ้นสุดต้องไม่น้อยกว่าวันเริ่มต้น');
          return;
        }
        const batchKeys = (modeHostKey === 'lateRegPenalty')
          ? ['lateRegPenalty', 'lateRegPenaltyKids']
          : ((modeHostKey === 'discountNormal')
            ? ['discountNormal', 'discountKids', 'disc_rule_adult5', 'disc_rule_adult3', 'disc_rule_kids', 'disc_rule_art', 'disc_rule_music']
            : [key]);
        const rows = batchKeys.map((k) => {
          const el = document.getElementById(inpMap[k]);
          const amt = Math.max(0, Number(el?.value || 0));
          return { key: k, name: (nameMap[k] || k).slice(0, 90), amount: amt, mode, start_date: startDate, end_date: endDate, updated_at: nowIso };
        });
        const { error } = await _supabase.from('fee_settings').upsert(rows, { onConflict: 'key' });
        if (error) throw error;
        const fp = (typeof globalFeePresets === 'object' && globalFeePresets) || global.globalFeePresets;
        if (fp) {
          fp.items = fp.items || {};
          rows.forEach((r) => {
            fp[r.key] = r.amount;
            fp.items[r.key] = { amount: r.amount, mode: r.mode, startDate: r.start_date || '', endDate: r.end_date || '', name: r.name };
            if (typeof global.broadcastOcaDataSync === 'function') global.broadcastOcaDataSync('fee_settings', 'UPDATE', r);
          });
          try { localStorage.setItem('oca_general_fee_settings', JSON.stringify(fp)); } catch (_) {}
        }
      }
      if (typeof global.ocaInvalidateFeeSettingsCache === 'function') global.ocaInvalidateFeeSettingsCache();
      ocaShowAutoSaveSlideToast('saved');
    } catch (err) {
      ocaShowAutoSaveSlideToast('error', 'บันทึกไม่สำเร็จ: ' + ((err && err.message) || err));
    }
  }

  async function deltaSaveCourseMatrixCheck(target) {
    if (typeof _supabase === 'undefined' || !_supabase || !target) return;
    const idAttr = String(target.id || '');
    const mAud = idAttr.match(/^chkFeeAudience_(kids|adult)_(.+)$/);
    const mPen = idAttr.match(/^chkFeePenalty_(kids|adult)_(.+)$/);
    if (!mAud && !mPen) return;
    const isAud = Boolean(mAud);
    const val = target.checked ? (mAud ? mAud[1] : mPen[1]) : (isAud ? 'adult' : 'none');
    const cId = mAud ? mAud[2] : mPen[2];
    const key = (isAud ? `course_audience_${cId}` : `course_late_penalty_${cId}`).slice(0, 90);
    try {
      ocaShowAutoSaveSlideToast('saving', isAud ? 'กำลังบันทึกกลุ่มส่วนลดคอร์ส...' : 'กำลังบันทึกค่าปรับคอร์ส...');
      const row = { key, name: String(val).slice(0, 20), amount: 0, mode: 'always', updated_at: new Date().toISOString() };
      const { error } = await _supabase.from('fee_settings').upsert([row], { onConflict: 'key' });
      if (error) throw error;
      if (isAud) {
        global._feeMatrixDraft = global._feeMatrixDraft || {};
        global._feeMatrixDraft[cId] = val;
      } else {
        global._feeMatrixPenaltySaved = global._feeMatrixPenaltySaved || {};
        global._feeMatrixPenaltySaved[cId] = val;
      }
      if (typeof global.ocaInvalidateFeeSettingsCache === 'function') global.ocaInvalidateFeeSettingsCache();
      global.broadcastOcaDataSync?.('fee_settings', 'UPSERT', { key });
      ocaShowAutoSaveSlideToast('saved');
    } catch (err) {
      ocaShowAutoSaveSlideToast('error', 'บันทึกคอร์สไม่สำเร็จ: ' + ((err && err.message) || err));
    }
  }

  let _autoSaveTimers = {};
  function scheduleAutoSave(slot, fn, delayMs = 800) {
    if (_autoSaveTimers[slot]) clearTimeout(_autoSaveTimers[slot]);
    _autoSaveTimers[slot] = setTimeout(() => { delete _autoSaveTimers[slot]; fn(); }, delayMs);
  }

  function mountUnifiedAutoSaveSystem() {
    if (typeof document === 'undefined') return;
    // Hide redundant save buttons across Fees, Schedules, Online Enroll Schedule (keep #btnSaveActiveGlobalTerm!)
    const hideSelectors = [
      'button[onclick="saveGeneralFeeSettings()"]',
      '#btnSaveFeeCourseDiscountMatrix',
      'button[onclick*="saveCardReplaceFee"]',
      'button[onclick*="saveNotebookPrices"]',
      'button[onclick*="saveHskShippingFee"]',
      'button[onclick="saveTermOpeningDatesFromUI()"]',
      'button[onclick="saveRoundOpenDatesFromUI()"]',
      'button[onclick="saveOnlineEnrollScheduleFromUI()"]',
      '#btnCloneCourseOffering',
      'button[onclick*="openLatePenaltyRuleModal"]',
      '#boxLatePenaltyCustomRules',
      '#listLatePenaltyCustomRules'
    ];
    // v739: Permanently clear & hide legacy late-penalty custom rules UI/cache
    try { localStorage.removeItem('oca_late_penalty_rules_v1'); } catch (_) {}
    global._ocaLatePenaltyRulesMap = {};
    if (!document.getElementById('ocaHideLegacyLatePenaltyStyle')) {
      const st = document.createElement('style');
      st.id = 'ocaHideLegacyLatePenaltyStyle';
      st.textContent = '#boxLatePenaltyCustomRules, #listLatePenaltyCustomRules, button[onclick*="openLatePenaltyRuleModal"] { display: none !important; }';
      document.head.appendChild(st);
    }
    const legacyPenBox = document.getElementById('boxLatePenaltyCustomRules');
    if (legacyPenBox) { legacyPenBox.innerHTML = ''; legacyPenBox.style.setProperty('display', 'none', 'important'); }
    global.renderLatePenaltyCustomRules = function () {
      const b = document.getElementById('boxLatePenaltyCustomRules');
      if (b) { b.innerHTML = ''; b.style.setProperty('display', 'none', 'important'); }
    };

    const sel = document.getElementById('inpFeeMatrixSearch');
    if (sel) {
      try { mountClassroomColumnPicker(); } catch (_) {}
    } else {
      try { mountClassroomColumnPicker(); } catch (_) {}
    }
    hideSelectors.forEach((sel) => {
      document.querySelectorAll(sel).forEach((btn) => { btn.style.setProperty('display', 'none', 'important'); });
    });
    const cloneBtn = document.getElementById('btnCloneCourseOffering');
    if (cloneBtn && cloneBtn.parentNode) cloneBtn.parentNode.style.setProperty('display', 'none', 'important');
    // [v780] Removed redundant per-card Auto-Save header pills (toast feedback remains active on edit)

    // A. General Fees & Discounts card (delta per changed field)
    const feesCard = document.getElementById('cardGeneralFeeSettings');
    if (feesCard && !feesCard.__ocaAutoSaveBound) {
      feesCard.__ocaAutoSaveBound = true;
      const handler = (ev) => {
        const t = ev.target;
        if (!t || !t.id || t.closest('#boxActiveGlobalTermConfig') || t.closest('#boxFeeCourseDiscountMatrix') || t.id.startsWith('inpNewCustomFee')) return;
        const mMode = t.id.match(/^cfg(?:Mode|Start|End)_(.+)$/);
        const revMap = {
          cfgGeneralTuitionFee: 'tuitionFee', cfgGeneralRegFee: 'regFee', cfgGeneralCardFee: 'cardFee',
          cfgGeneralOtherRegFee: 'otherRegFee', cfgGeneralTransferFee: 'transferFee', cfgGeneralShippingFee: 'shippingFee',
          cfgGeneralDiscountNormal: 'discountNormal', cfgGeneralDiscountOther: 'discountOther', cfgGeneralLateRegPenalty: 'lateRegPenalty',
          cfgGeneralLateRegPenaltyKids: 'lateRegPenaltyKids', cfgGeneralDiscountKids: 'discountKids', cfgShippingCalcMode: 'shippingFeeCalcMode',
          inpDiscRuleAdult5: 'disc_rule_adult5', inpDiscRuleAdult3: 'disc_rule_adult3',
          inpDiscRuleKids: 'disc_rule_kids', inpDiscRuleArt: 'disc_rule_art', inpDiscRuleMusic: 'disc_rule_music'
        };
        const feeKey = mMode ? mMode[1] : revMap[t.id];
        if (feeKey) scheduleAutoSave('fee_' + feeKey, () => deltaSaveGeneralFeeKey(feeKey));
      };
      feesCard.addEventListener('input', handler);
      feesCard.addEventListener('change', handler);
    }

    // B. Card Fee / Notebook Prices / HSK Shipping Fee
    const bindInputSave = (ids, slot, fn) => {
      ids.forEach((id) => {
        const el = document.getElementById(id);
        if (!el || el.__ocaAutoSaveBound) return;
        el.__ocaAutoSaveBound = true;
        const h = () => scheduleAutoSave(slot, fn);
        el.addEventListener('input', h);
        el.addEventListener('change', h);
      });
    };
    bindInputSave(['inpCfgCardReplaceFee'], 'card_fee', async () => { ocaShowAutoSaveSlideToast('saving', 'กำลังบันทึกค่าทำบัตร...'); await saveCardReplaceFee(); ocaShowAutoSaveSlideToast('saved'); });
    bindInputSave(['inpCfgNbBigPrice', 'inpCfgNbSmallPrice'], 'nb_prices', async () => { ocaShowAutoSaveSlideToast('saving', 'กำลังบันทึกราคาสมุด...'); await saveNotebookPrices(); ocaShowAutoSaveSlideToast('saved'); });
    bindInputSave(['inpCfgHskShippingFee', 'chkCfgHskShippingEnabled'], 'hsk_ship_cfg', async () => { ocaShowAutoSaveSlideToast('saving', 'กำลังบันทึกค่าส่งผลสอบ...'); await saveHskShippingFee(); ocaShowAutoSaveSlideToast('saved'); });

    // C. Course Discount / Penalty Matrix (delta 1-2 rows!)
    const svFees = document.getElementById('subviewCourseFees');
    if (svFees && !svFees.__ocaMatrixAutoSaveBound) {
      svFees.__ocaMatrixAutoSaveBound = true;
      svFees.addEventListener('change', (ev) => {
        const t = ev.target;
        if (t && t.id && (t.id.startsWith('chkFeeAudience_') || t.id.startsWith('chkFeePenalty_'))) {
          scheduleAutoSave('mtx_' + t.id, () => deltaSaveCourseMatrixCheck(t), 150);
        }
      });
    }

    // D. Term Dates & Round Open Dates
    const termBody = document.getElementById('bodyTermDatesAccordion');
    if (termBody && !termBody.__ocaAutoSaveBound) {
      termBody.__ocaAutoSaveBound = true;
      termBody.addEventListener('change', (ev) => {
        const t = ev.target;
        if (t && t.id && (t.id.startsWith('cfgTermDatePicker_') || t.id.startsWith('cfgTermCloseDatePicker_'))) {
          scheduleAutoSave('term_dates', () => {
            if (typeof global.saveTermOpeningDatesFromUI === 'function') {
              ocaShowAutoSaveSlideToast('saving', 'กำลังบันทึกวันเปิด-ปิดภาคเรียน...');
              global.saveTermOpeningDatesFromUI();
              setTimeout(() => ocaShowAutoSaveSlideToast('saved'), 450);
            }
          });
        }
      });
    }
    const roundGrid = document.getElementById('gridRoundOpenDates');
    if (roundGrid && !roundGrid.__ocaAutoSaveBound) {
      roundGrid.__ocaAutoSaveBound = true;
      roundGrid.addEventListener('change', (ev) => {
        const t = ev.target;
        if (t && (t.classList.contains('cfg-round-open-input') || t.classList.contains('cfg-custom-round-open-input'))) {
          scheduleAutoSave('round_dates', async () => {
            if (typeof global.saveRoundOpenDatesFromUI === 'function') {
              ocaShowAutoSaveSlideToast('saving', 'กำลังบันทึกวันเปิดรายรอบ...');
              await global.saveRoundOpenDatesFromUI();
              ocaShowAutoSaveSlideToast('saved');
            }
          });
        }
      });
    }

    // E. Online Enroll Schedule
    bindInputSave(['cfgEnrollOpenDatetime', 'cfgEnrollCloseDatetime', 'cfgEnrollNoticeMsg'], 'online_sched', async () => {
      if (typeof global.saveOnlineEnrollScheduleFromUI === 'function') {
        ocaShowAutoSaveSlideToast('saving', 'กำลังบันทึกกำหนดการรับสมัคร...');
        await global.saveOnlineEnrollScheduleFromUI();
        ocaShowAutoSaveSlideToast('saved');
      }
    });
    document.querySelectorAll('input[name="optEnrollMode"]').forEach((r) => {
      if (r.__ocaAutoSaveBound) return;
      r.__ocaAutoSaveBound = true;
      r.addEventListener('change', () => scheduleAutoSave('online_sched', async () => {
        if (typeof global.saveOnlineEnrollScheduleFromUI === 'function') {
          ocaShowAutoSaveSlideToast('saving', 'กำลังบันทึกกำหนดการรับสมัคร...');
          await global.saveOnlineEnrollScheduleFromUI();
          ocaShowAutoSaveSlideToast('saved');
        }
      }));
    });

    // F. Kiosk Category Locks
    const svLock = document.getElementById('subviewCourseKioskLocks');
    if (svLock && !svLock.__ocaAutoSaveBound) {
      svLock.__ocaAutoSaveBound = true;
      svLock.addEventListener('change', () => { ocaShowAutoSaveSlideToast('saved', 'บันทึกสถานะหมวดสมัครออนไลน์แล้ว'); });
    }

    // G. Wrap Clear-Date Buttons so clearing dates triggers immediate Auto-Save
    if (typeof global.clearLateRegPenaltyDates === 'function' && !global.clearLateRegPenaltyDates.__ocaAutoSaveWrapped) {
      const origClearLate = global.clearLateRegPenaltyDates;
      const wrappedClearLate = function () {
        const r = origClearLate.apply(this, arguments);
        scheduleAutoSave('fee_lateRegPenalty', () => deltaSaveGeneralFeeKey('lateRegPenalty'), 120);
        return r;
      };
      wrappedClearLate.__ocaAutoSaveWrapped = true;
      global.clearLateRegPenaltyDates = wrappedClearLate;
    }
    if (typeof global.clearOnlineEnrollScheduleDates === 'function' && !global.clearOnlineEnrollScheduleDates.__ocaAutoSaveWrapped) {
      const origClearOnline = global.clearOnlineEnrollScheduleDates;
      const wrappedClearOnline = function () {
        const r = origClearOnline.apply(this, arguments);
        scheduleAutoSave('online_sched', async () => {
          if (typeof global.saveOnlineEnrollScheduleFromUI === 'function') {
            ocaShowAutoSaveSlideToast('saving', 'กำลังล้างและบันทึกกำหนดการ...');
            await global.saveOnlineEnrollScheduleFromUI();
            ocaShowAutoSaveSlideToast('saved', 'ล้างช่วงเวลาและบันทึกอัตโนมัติแล้ว');
          }
        }, 120);
        return r;
      };
      wrappedClearOnline.__ocaAutoSaveWrapped = true;
      global.clearOnlineEnrollScheduleDates = wrappedClearOnline;
    }
  }

  // [v735] Full Active-Course Sync + Enhanced #inpFeeMatrixSearch (code, name, level, kids/adult)
  let _feeMatrixSyncing = false;
  function updateFeeMatrixLiveCount() {
    const tbody = document.getElementById('tbodyFeeCourseDiscountMatrix');
    const lbl = document.getElementById('lblFeeMatrixLiveCount');
    if (!tbody || !lbl) return;
    const rows = Array.from(tbody.querySelectorAll('tr[id^="rowFeeMatrix_"]'));
    const vis = rows.filter((tr) => tr.style.display !== 'none').length;
    lbl.textContent = rows.length > 0 ? `แสดง ${vis} / ${rows.length} คอร์สที่เปิดใช้งาน` : '';
  }

  function applyFeeMatrixRowFilter(rawQuery) {
    const tbody = document.getElementById('tbodyFeeCourseDiscountMatrix');
    if (!tbody) return;
    const rows = Array.from(tbody.querySelectorAll('tr[id^="rowFeeMatrix_"]'));
    if (rows.length === 0) {
      syncAllActiveCoursesToFeeMatrix();
      return;
    }
    const q = String(rawQuery || '').trim().toLowerCase();
    const qCompact = q.replace(/\s+/g, '');
    rows.forEach((tr) => {
      if (!q) { tr.style.display = ''; return; }
      const txt = String(tr.textContent || '').toLowerCase();
      const txtCompact = txt.replace(/\s+/g, '');
      const kidsChk = tr.querySelector('input[id^="chkFeeAudience_kids_"]');
      const adultChk = tr.querySelector('input[id^="chkFeeAudience_adult_"]');
      const audMatch = (q === 'เด็ก' && kidsChk && kidsChk.checked) || (q === 'ผู้ใหญ่' && adultChk && adultChk.checked);
      const match = txt.includes(q) || txtCompact.includes(qCompact) || audMatch;
      tr.style.display = match ? '' : 'none';
    });
    updateFeeMatrixLiveCount();
  }

  async function syncAllActiveCoursesToFeeMatrix() {
    if (_feeMatrixSyncing || typeof _supabase === 'undefined' || !_supabase) return;
    _feeMatrixSyncing = true;
    try {
      const { data, error } = await _supabase
        .from('courses')
        .select('id, code, name, price, linked_book, is_active')
        .eq('is_active', true)
        .order('code', { ascending: true });
      if (error || !Array.isArray(data)) return;
      const existingMap = new Map((Array.isArray(global.cachedCoursesList) ? global.cachedCoursesList : []).map((c) => [String(c.id || c.code), c]));
      const merged = data.map((c) => {
        const prev = existingMap.get(String(c.id || c.code)) || {};
        return Object.assign({}, prev, c, {
          materialType: c.linked_book || prev.materialType || 'ไม่มีอุปกรณ์',
          linkedBook: c.linked_book || prev.linkedBook || ''
        });
      });
      global.cachedCoursesList = merged;
      if (typeof global.renderFeeCourseDiscountMatrix === 'function') {
        global.renderFeeCourseDiscountMatrix('');
      }
      const inp = document.getElementById('inpFeeMatrixSearch');
      if (inp && inp.value.trim()) applyFeeMatrixRowFilter(inp.value);
      else updateFeeMatrixLiveCount();
    } catch (_) {
    } finally {
      _feeMatrixSyncing = false;
    }
  }

  // [v740] Classroom Notice & Roster Dynamic Checkbox Column Picker (NO Preset Buttons)
  const CLASSROOM_COLS = [
    { key: 'studentId', label: 'รหัสนักศึกษา', width: '92px', mono: true },
    { key: 'fullName', label: 'ชื่อ-นามสกุล', width: '' },
    { key: 'phone', label: 'เบอร์โทรหลัก', width: '115px', mono: true },
    { key: 'emergencyPhone', label: 'เบอร์ฉุกเฉิน', width: '115px', mono: true },
    { key: 'lineId', label: 'Line ID', width: '110px', mono: true },
    { key: 'enrolledAt', label: 'วันที่สมัครเรียน', width: '92px' },
    { key: 'citizenId', label: 'เลขบัตร ปชช./Passport', width: '135px', mono: true },
    { key: 'nationality', label: 'สัญชาติ', width: '72px' },
    { key: 'email', label: 'อีเมล', width: '145px' }
  ];
  const CLASSROOM_DEFAULT_COLS = ['studentId', 'fullName'];

  function getSelectedClassroomCols() {
    if (!Array.isArray(global._ocaClassroomSelectedCols) || global._ocaClassroomSelectedCols.length === 0) {
      global._ocaClassroomSelectedCols = CLASSROOM_DEFAULT_COLS.slice();
    }
    return global._ocaClassroomSelectedCols;
  }

  function renderClassroomColumnPicker() {
    const box = document.getElementById('boxClassroomColPicker');
    if (!box) return;
    const selected = getSelectedClassroomCols();
    const grid = CLASSROOM_COLS.map((c) => {
      const order = selected.indexOf(c.key);
      const on = order >= 0;
      const bg = on ? '#EFF6FF' : '#F8FAFC';
      const bd = on ? '#2563EB' : '#CBD5E1';
      const badge = on
        ? `<span style="display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 5px;border-radius:999px;background:#1D4ED8;color:#FFFFFF;font-size:11px;font-weight:800;">${order + 1}</span>`
        : '';
      return `<label data-cls-col="${c.key}" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:8px;border:1.5px solid ${bd};background:${bg};color:#0F172A;cursor:pointer;user-select:none;font-size:12.5px;font-weight:700;">
        <span style="display:inline-flex;align-items:center;gap:7px;">
          <input type="checkbox" data-cls-chk="${c.key}" ${on ? 'checked' : ''} style="width:15px;height:15px;accent-color:#1D4ED8;cursor:pointer;" />
          <span>${c.label}</span>
        </span>
        ${badge}
      </label>`;
    }).join('');
    box.innerHTML = `<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
        <div>
          <span style="font-size:13px;font-weight:800;color:#0F172A;"><i class="fa-solid fa-table-columns" style="color:#1D4ED8;margin-right:6px;"></i><span>${_finChartT('เลือกคอลัมน์รายชื่อสำหรับพิมพ์ A4 & ส่งออก CSV', 'Select Roster Columns for Print A4 & Export CSV', '选择打印与导出花名册列')}</span></span>
          <span style="font-size:11.5px;color:#475569;margin-left:8px;">${_finChartT(`(เลือกแล้ว ${selected.length}/${CLASSROOM_COLS.length} • เรียงคอลัมน์ตามลำดับที่ติ๊ก)`, `(Selected ${selected.length}/${CLASSROOM_COLS.length} • Ordered by check sequence)`, `（已选 ${selected.length}/${CLASSROOM_COLS.length} • 按勾选顺序排列）`)}</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          <button type="button" id="btnClsSelectAllCols" style="padding:4px 10px;border-radius:7px;border:1px solid #94A3B8;background:#FFFFFF;color:#0F172A;font-size:12px;font-weight:700;cursor:pointer;">เลือกทั้งหมด</button>
          <button type="button" id="btnClsResetCols" style="padding:4px 10px;border-radius:7px;border:1px solid #94A3B8;background:#FFFFFF;color:#0F172A;font-size:12px;font-weight:700;cursor:pointer;">รีเซ็ต (รหัส+ชื่อ)</button>
          <button type="button" id="btnExportClassroomRosterCsv" class="oca-btn-std-csv" style="padding:5px 12px;border-radius:7px;border:1px solid #B45309;background:#FEF3C7;color:#78350F;font-size:12px;font-weight:800;cursor:pointer;"><i class="fa-solid fa-file-csv" style="margin-right:5px;color:#78350F;"></i>ส่งออก CSV</button>
          <button type="button" id="btnExportAllTermClassroomsCsv" class="oca-btn-std-csv" style="display:none !important;"></button>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(175px,1fr));gap:7px;">${grid}</div>`;
    box.querySelectorAll('input[data-cls-chk]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const key = inp.getAttribute('data-cls-chk');
        const arr = getSelectedClassroomCols().slice();
        const idx = arr.indexOf(key);
        if (inp.checked && idx < 0) arr.push(key);
        else if (!inp.checked && idx >= 0) {
          if (arr.length <= 1) { inp.checked = true; return; }
          arr.splice(idx, 1);
        }
        global._ocaClassroomSelectedCols = arr;
        renderClassroomColumnPicker();
      });
    });
    const bAll = document.getElementById('btnClsSelectAllCols');
    if (bAll) bAll.onclick = () => { global._ocaClassroomSelectedCols = CLASSROOM_COLS.map((c) => c.key); renderClassroomColumnPicker(); };
    const bRst = document.getElementById('btnClsResetCols');
    if (bRst) bRst.onclick = () => { global._ocaClassroomSelectedCols = CLASSROOM_DEFAULT_COLS.slice(); renderClassroomColumnPicker(); };
    const bCsv = document.getElementById('btnExportClassroomRosterCsv');
    if (bCsv) bCsv.onclick = () => { exportClassroomRosterCsv(); };
    const bCsvAll = document.getElementById('btnExportAllTermClassroomsCsv');
    if (bCsvAll) bCsvAll.onclick = () => { exportAllTermClassroomsCsv(); };
  }

  async function hydrateRosterMeta(roster) {
    if (!Array.isArray(roster) || roster.length === 0) return;
    if (typeof _supabase === 'undefined' || !_supabase) return;
    const ids = roster.map((s) => s.studentId).filter(Boolean);
    if (ids.length === 0) return;
    try {
      const { data: metaRows, error: metaErr } = await _supabase
        .from('students')
        .select('student_id, phone_number, emergency_phone, line_id, email, created_at, citizen_id, passport_no, nationality')
        .in('student_id', ids);
      if (!metaErr && Array.isArray(metaRows)) {
        const metaMap = new Map(metaRows.map((r) => [String(r.student_id), r]));
        roster.forEach((s) => {
          const m = metaMap.get(String(s.studentId));
          if (!m) return;
          if (!s.phone && m.phone_number) s.phone = m.phone_number;
          if (!s.emergencyPhone && m.emergency_phone) s.emergencyPhone = m.emergency_phone;
          if (!s.lineId && m.line_id) s.lineId = m.line_id;
          if (!s.email && m.email) s.email = m.email;
          if (!s.enrolledAt && m.created_at) s.enrolledAt = m.created_at;
          if (m.passport_no && String(m.passport_no).trim().length > String(s.citizenId || '').trim().length) s.citizenId = m.passport_no;
          else if (!s.citizenId && (m.citizen_id || m.passport_no)) s.citizenId = m.citizen_id || m.passport_no;
          if (!s.nationality && m.nationality) s.nationality = m.nationality;
        });
      }
    } catch (_) {}
  }

  function formatRosterCellValue(s, key) {
    if (!s) return '-';
    if (key === 'studentId') return String(s.studentId || '-');
    if (key === 'fullName') return String(s.fullName || '-');
    if (key === 'phone') return String(s.phone || '-');
    if (key === 'emergencyPhone') return String(s.emergencyPhone || '-');
    if (key === 'lineId') return String(s.lineId || '-');
    if (key === 'email') return String(s.email || '-');
    if (key === 'citizenId') return String(s.citizenId || '-');
    if (key === 'nationality') return String(s.nationality || '-');
    if (key === 'enrolledAt') {
      if (!s.enrolledAt) return '-';
      const d = new Date(s.enrolledAt);
      if (isNaN(d.getTime())) return String(s.enrolledAt).slice(0, 10);
      return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear() + 543}`;
    }
    return '-';
  }

  async function exportClassroomRosterCsv() {
    if (document.getElementById('selModalRosterCourse')?.value === '__ALL_TERM__') return exportAllTermClassroomsCsv();
    const roster = (typeof currentRosterStudents !== 'undefined' && Array.isArray(currentRosterStudents)) ? currentRosterStudents : [];
    if (roster.length === 0) {
      if (typeof global.showToast === 'function') global.showToast('ไม่มีรายชื่อ', 'กรุณาเลือกคอร์สที่มีนักศึกษาก่อนส่งออก CSV', 'warning');
      return;
    }
    await hydrateRosterMeta(roster);
    const cols = getSelectedClassroomCols().map((k) => CLASSROOM_COLS.find((c) => c.key === k)).filter(Boolean);
    const csvCell = (v) => {
      const s = String(v == null ? '' : v);
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const lines = [cols.map((c) => csvCell(c.label)).join(',')];
    roster.forEach((s) => {
      lines.push(cols.map((c) => csvCell(formatRosterCellValue(s, c.key))).join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `OCA_Classroom_Roster_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function fetchAllTermClassroomGroups() {
    if (typeof _supabase === 'undefined' || !_supabase) return { yearBE: '', termNo: 1, groups: [], totalStudents: 0 };
    const actYT = (typeof global.getResolvedActiveYearTerm === 'function') ? global.getResolvedActiveYearTerm() : { yearBE: String(new Date().getFullYear() + 543), term: '1' };
    const selYT = document.getElementById('selRosterYearTerm')?.value || `${actYT.yearBE}_${actYT.term}`;
    const [yearBE, termNo] = String(selYT).split('_').map((x) => Number(x) || 1);
    const yr = String(yearBE || actYT.yearBE).slice(-2);
    const tPrefix = yr + String(termNo || actYT.term);
    const nextTPrefix = (termNo < 5) ? (yr + String(termNo + 1)) : (String(Number(yr) + 1) + '0');
    const schedFilter = String(document.getElementById('selRosterSchedule')?.value || 'ALL').trim();
    const modeFilter = String(document.getElementById('selRosterLearningMode')?.value || 'ALL').trim();

    // Query 1: paginated indexed term range on receipts (avoids 1,000-row silent truncation)
    const rcRows = [];
    for (let pg = 0; pg < 10; pg++) {
      const { data: chunk, error: rcErr } = await _supabase
        .from('receipts')
        .select('receipt_no, student_id, buyer_name, item_code, item_name, schedule, class_group, room, teacher_name, learning_mode, claim_status, receipt_type, edit_notes, created_at')
        .gte('receipt_no', tPrefix + '0000')
        .lt('receipt_no', nextTPrefix + '0000')
        .order('receipt_no', { ascending: true })
        .range(pg * 1000, pg * 1000 + 999);
      if (rcErr) throw rcErr;
      if (!Array.isArray(chunk) || chunk.length === 0) break;
      rcRows.push(...chunk);
      if (chunk.length < 1000) break;
    }

    const groupMap = new Map();
    const allSidSet = new Set();
    const skipTypes = new Set(['exam', 'hsk', 'yct', 'book', 'books', 'textbook', 'textbooks']);

    (rcRows || []).forEach((r) => {
      if (String(r.claim_status || '').toUpperCase() === 'VOIDED') return;
      if (String(r.edit_notes || '').includes('[ยกเลิกใบเสร็จ')) return;
      const rType = String(r.receipt_type || 'tuition').trim().toLowerCase();
      if (skipTypes.has(rType)) return;
      const sid = String(r.student_id || '').trim();
      if (!sid) return;
      const courseCode = String(r.item_code || r.item_name || '').trim();
      if (!courseCode || courseCode === '-') return;
      const sched = String(r.schedule || '-').trim();
      const mode = String(r.learning_mode || '').trim();
      if (schedFilter && schedFilter !== 'ALL' && !sched.toUpperCase().includes(schedFilter.toUpperCase())) return;
      if (modeFilter && modeFilter !== 'ALL' && mode.toUpperCase() !== modeFilter.toUpperCase()) return;
      const grp = String(r.class_group || 'A').trim() || 'A';
      const gKey = `${courseCode.toUpperCase()}|${sched.toUpperCase()}|${grp.toUpperCase()}`;
      if (!groupMap.has(gKey)) {
        const cfg = (typeof global.getSavedCourseClassroomConfig === 'function')
          ? global.getSavedCourseClassroomConfig(selYT, courseCode, sched)
          : null;
        groupMap.set(gKey, {
          courseCode,
          itemName: String(r.item_name || courseCode).trim(),
          schedule: sched,
          classGroup: grp,
          room: String((cfg && cfg.room) || r.room || '-').trim() || '-',
          instructor: String((cfg && cfg.instructor) || r.teacher_name || '-').trim() || '-',
          studentsMap: new Map()
        });
      }
      const g = groupMap.get(gKey);
      if (!g.studentsMap.has(sid)) {
        g.studentsMap.set(sid, { studentId: sid, fullName: String(r.buyer_name || '-').trim(), enrolledAt: r.created_at || '' });
        allSidSet.add(sid);
      }
    });

    // Query 2: batched students lookup (chunk by 200)
    const metaMap = new Map();
    const allSids = Array.from(allSidSet);
    for (let i = 0; i < allSids.length; i += 200) {
      const chunk = allSids.slice(i, i + 200);
      const { data: stRows, error: stErr } = await _supabase
        .from('students')
        .select('student_id, prefix, full_name, phone_number, emergency_phone, line_id, email, created_at, citizen_id, passport_no, nationality')
        .in('student_id', chunk);
      if (!stErr && Array.isArray(stRows)) {
        stRows.forEach((st) => metaMap.set(String(st.student_id), st));
      }
    }

    const groups = Array.from(groupMap.values()).map((g) => {
      const students = Array.from(g.studentsMap.values()).map((s) => {
        const m = metaMap.get(s.studentId);
        if (!m) return s;
        const fullName = (typeof global.formatStudentNameWithPrefix === 'function')
          ? global.formatStudentNameWithPrefix(m.prefix, m.full_name || s.fullName)
          : `${m.prefix || ''}${m.full_name || s.fullName}`.trim();
        const cid = (m.passport_no && String(m.passport_no).trim().length > String(m.citizen_id || '').trim().length)
          ? m.passport_no
          : (m.citizen_id || m.passport_no || '-');
        return {
          studentId: s.studentId,
          fullName: fullName || '-',
          phone: m.phone_number || '-',
          emergencyPhone: m.emergency_phone || '-',
          lineId: m.line_id || '-',
          email: m.email || '-',
          enrolledAt: m.created_at || s.enrolledAt || '',
          citizenId: cid,
          nationality: m.nationality || '-'
        };
      });
      students.sort((a, b) => String(a.studentId).localeCompare(String(b.studentId), undefined, { numeric: true }));
      return {
        courseCode: g.courseCode,
        itemName: g.itemName,
        schedule: g.schedule,
        classGroup: g.classGroup,
        room: g.room,
        instructor: g.instructor,
        students
      };
    });
    groups.sort((a, b) =>
      String(a.courseCode).localeCompare(String(b.courseCode), undefined, { numeric: true }) ||
      String(a.schedule).localeCompare(String(b.schedule), undefined, { numeric: true }) ||
      String(a.classGroup).localeCompare(String(b.classGroup), undefined, { numeric: true })
    );
    const totalStudents = groups.reduce((acc, g) => acc + g.students.length, 0);
    return { yearBE, termNo, groups, totalStudents };
  }

  async function printAllTermClassroomsNow() {
    try {
      if (typeof global.showToast === 'function') global.showToast('กำลังเตรียมข้อมูลทุกคอร์ส...', 'กรุณารอสักครู่', 'loading', 3500);
      const { yearBE, termNo, groups, totalStudents } = await fetchAllTermClassroomGroups();
      if (!groups || groups.length === 0) {
        if (typeof global.showToast === 'function') global.showToast('ไม่พบข้อมูล', 'ไม่พบคอร์สที่มีนักศึกษาลงทะเบียนในภาคเรียนนี้', 'warning');
        return;
      }
      if (typeof global.showToast === 'function') global.showToast(`เตรียมพิมพ์ทั้งหมด ${groups.length} คอร์ส/กลุ่ม`, `รวม ${totalStudents} คน`, 'success', 3000);
      const cols = getSelectedClassroomCols().map((k) => CLASSROOM_COLS.find((c) => c.key === k)).filter(Boolean);
      const dateRange = (document.getElementById('txtRosterDateRange')?.value || '').trim() || '-';
      const now = new Date();
      const printDateStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear() + 543}`;
      const officialHdr = (typeof global.buildOfficialOcaPrintHeaderHtml === 'function')
        ? global.buildOfficialOcaPrintHeaderHtml('ใบแจ้งห้องเรียน / รายชื่อนักศึกษาประจำห้องเรียน', '')
        : '<h2 style="text-align:center;margin:0 0 8px 0;">ใบแจ้งห้องเรียน / รายชื่อนักศึกษาประจำห้องเรียน</h2>';
      const thHtml = cols.map((c) => `<th style="padding:4px 6px;${c.width ? 'width:' + c.width + ';' : ''}white-space:nowrap;font-weight:700;font-size:12px;text-align:left;border-bottom:1px solid #000000;">${esc(c.label)}</th>`).join('');
      const pagesHtml = groups.map((g, idx) => {
        const brk = idx < groups.length - 1 ? 'page-break-after:always;break-after:page;' : '';
        const rowsHtml = g.students.map((s) => `<tr style="height:24px;line-height:22px;page-break-inside:avoid;break-inside:avoid;">${cols.map((c) => `<td style="padding:2px 6px;font-size:11.5px;${c.mono ? 'font-family:monospace;' : ''}vertical-align:middle;word-break:break-word;">${esc(formatRosterCellValue(s, c.key))}</td>`).join('')}</tr>`).join('');
        return `<div class="oca-roster-print-sheet" style="font-family:'Prompt','Noto Sans Thai','Sarabun',sans-serif;color:#000000;width:100%;max-width:100%;margin:0;padding:2mm 3mm;box-sizing:border-box;background:#ffffff;${brk}">
          ${officialHdr}
          <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;font-size:13px;">
            <div><span>รายชื่อนักศึกษาประจำภาคการศึกษาที่</span> &nbsp; <strong>${termNo}/${yearBE}</strong></div>
            <div><span>วันที่</span> &nbsp; <strong>${esc(dateRange)}</strong></div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px;font-size:12.5px;line-height:1.5;">
            <div style="flex:1;">
              <div style="display:flex;flex-wrap:wrap;gap:14px;">
                <div><span>รหัสวิชา</span> &nbsp; <strong>${esc(g.courseCode)}</strong></div>
                <div><span>กลุ่มเรียน</span> &nbsp; <strong>${esc(g.classGroup)}</strong></div>
                <div><span>วันเรียน</span> &nbsp; <strong>${esc(g.schedule.replace('SCH-0', '').replace('SCH-', ''))}</strong></div>
              </div>
              <div style="margin-top:2px;"><span>อาจารย์</span> &nbsp; <strong>${esc(g.instructor)}</strong></div>
            </div>
            <div style="text-align:right;min-width:130px;">
              <span style="font-size:12px;">เลขที่ห้อง</span> &nbsp;
              <strong style="font-size:19px;font-family:'Prompt',monospace,sans-serif;text-decoration:underline;font-weight:800;">${esc(g.room)}</strong>
            </div>
          </div>
          <div style="border-top:1.5px solid #000000;border-bottom:1px solid #000000;height:3px;margin-bottom:4px;"></div>
          <table style="width:100%;max-width:100%;border-collapse:collapse;table-layout:fixed;word-break:break-word;font-size:12.5px;">
            <thead><tr style="text-align:left;border-bottom:1px solid #000000;">${thHtml}</tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <div style="border-top:1px solid #000000;margin-top:6px;padding-top:6px;font-size:13px;">
            <span>จำนวนนักศึกษา</span> &nbsp; <strong>${g.students.length} คน</strong>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:24px;font-size:11.5px;margin-top:18px;color:#222222;">
            <div>หน้าที่ : ${idx + 1} / ${groups.length}</div>
            <div>${printDateStr}</div>
          </div>
        </div>`;
      }).join('');
      const printContainer = document.getElementById('printClassroomRosterContainer');
      if (!printContainer) return;
      let pStyle = document.getElementById('ocaReportPrintPageStyle');
      if (!pStyle) {
        pStyle = document.createElement('style');
        pStyle.id = 'ocaReportPrintPageStyle';
        document.head.appendChild(pStyle);
      }
      pStyle.textContent = '@page { size: A4 portrait; margin: 6mm; }';
      printContainer.innerHTML = pagesHtml;
      if (typeof global.runOcaInlinePrint === 'function') {
        global.runOcaInlinePrint('printing-classroom-roster', printContainer, pStyle);
      } else {
        window.print();
      }
    } catch (err) {
      if (typeof global.showToast === 'function') global.showToast('เกิดข้อผิดพลาด', err && err.message ? err.message : 'ไม่สามารถดึงข้อมูลได้', 'error');
    }
  }

  async function exportAllTermClassroomsCsv() {
    try {
      if (typeof global.showToast === 'function') global.showToast('กำลังสร้าง CSV ทุกคอร์ส...', 'กรุณารอสักครู่', 'loading', 3500);
      const { yearBE, termNo, groups, totalStudents } = await fetchAllTermClassroomGroups();
      if (!groups || groups.length === 0) {
        if (typeof global.showToast === 'function') global.showToast('ไม่พบข้อมูล', 'ไม่พบคอร์สที่มีนักศึกษาลงทะเบียนในภาคเรียนนี้', 'warning');
        return;
      }
      const cols = getSelectedClassroomCols().map((k) => CLASSROOM_COLS.find((c) => c.key === k)).filter(Boolean);
      const csvCell = (v) => {
        const s = String(v == null ? '' : v);
        const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
        return `"${safe.replace(/"/g, '""')}"`;
      };
      const header = ['รหัสคอร์ส', 'รอบเวลาเรียน', 'กลุ่มเรียน', 'เลขที่ห้อง', 'อาจารย์ผู้สอน', ...cols.map((c) => c.label)];
      const lines = [header.map(csvCell).join(',')];
      groups.forEach((g) => {
        g.students.forEach((s) => {
          const row = [g.courseCode, g.schedule, g.classGroup, g.room, g.instructor, ...cols.map((c) => formatRosterCellValue(s, c.key))];
          lines.push(row.map(csvCell).join(','));
        });
      });
      const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `OCA_All_Classrooms_${yearBE}_T${termNo}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      if (typeof global.showToast === 'function') global.showToast(`ส่งออก CSV สำเร็จ`, `${groups.length} คอร์ส/กลุ่ม (${totalStudents} รายการ)`, 'success', 3000);
    } catch (err) {
      if (typeof global.showToast === 'function') global.showToast('ส่งออก CSV ไม่สำเร็จ', err && err.message ? err.message : '', 'error');
    }
  }

  function mountClassroomColumnPicker() {
    if (typeof document === 'undefined') return;
    const oldSel = document.getElementById('selClassroomPrintFormat');
    if (oldSel) oldSel.style.setProperty('display', 'none', 'important');
    const oldSaveBtn = document.getElementById('btnSaveRosterConfig');
    if (oldSaveBtn) oldSaveBtn.style.setProperty('display', 'none', 'important');
    const dupCsvBtn = document.getElementById('btnCsvFirstClassroom');
    if (dupCsvBtn && dupCsvBtn.parentNode) dupCsvBtn.remove();
    const view = document.getElementById('subviewReportClassroom');
    if (!view) return;
    if (!document.getElementById('btnPrintAllTermClassrooms')) {
      const singlePrintBtn = view.querySelector('button[onclick*="printClassroomNoticeNow"]');
      if (singlePrintBtn && singlePrintBtn.parentNode) {
        const btnAll = document.createElement('button');
        btnAll.type = 'button';
        btnAll.id = 'btnPrintAllTermClassrooms';
        btnAll.className = 'oca-btn-gold-submit oca-btn-primary';
        btnAll.style.cssText = 'display:none !important;';
        btnAll.innerHTML = '<i class="fa-solid fa-layer-group"></i> พิมพ์ทุกคอร์สในเทอมนี้ (A4)';
        btnAll.onclick = () => { printAllTermClassroomsNow(); };
        singlePrintBtn.parentNode.insertBefore(btnAll, singlePrintBtn);
      }
    }
    const selYT = document.getElementById('selRosterYearTerm');
    if (selYT && !selYT.__ocaUserPickedBound) {
      selYT.__ocaUserPickedBound = true;
      selYT.addEventListener('change', (ev) => { if (ev && ev.isTrusted) selYT.__ocaUserPicked = true; });
    }
    if (selYT && !selYT.__ocaUserPicked && global._ocaActiveAcademicTerm && global._ocaActiveAcademicTerm.yearBE && global._ocaActiveAcademicTerm.term) {
      const targetYT = `${global._ocaActiveAcademicTerm.yearBE}_${global._ocaActiveAcademicTerm.term}`;
      if (selYT.value !== targetYT && Array.from(selYT.options).some((o) => o.value === targetYT)) {
        selYT.value = targetYT;
        if (typeof global.populateClassroomEnrolledCourses === 'function') {
          try { global.populateClassroomEnrolledCourses(); } catch (_) {}
        }
      }
    }
    if (view && !view.__ocaStuckGuardBound && typeof MutationObserver !== 'undefined') {
      view.__ocaStuckGuardBound = true;
      const moCls = new MutationObserver(() => {
        if (view.offsetParent === null) return;
        const yt = document.getElementById('selRosterYearTerm');
        if (yt && !yt.__ocaUserPicked && global._ocaActiveAcademicTerm && global._ocaActiveAcademicTerm.yearBE && global._ocaActiveAcademicTerm.term) {
          const targetYT = `${global._ocaActiveAcademicTerm.yearBE}_${global._ocaActiveAcademicTerm.term}`;
          if (yt.value !== targetYT && Array.from(yt.options).some((o) => o.value === targetYT)) {
            yt.value = targetYT;
            if (typeof global.populateClassroomEnrolledCourses === 'function') {
              try { global.populateClassroomEnrolledCourses(); } catch (_) {}
            }
          }
        }
        const sc = document.getElementById('selModalRosterCourse');
        if (sc && sc.options.length === 1 && String(sc.options[0].textContent || '').includes('กำลังค้นหาคอร์ส')) {
          setTimeout(() => {
            const sc2 = document.getElementById('selModalRosterCourse');
            if (sc2 && sc2.options.length === 1 && String(sc2.options[0].textContent || '').includes('กำลังค้นหาคอร์ส')) {
              if (!sc2.__ocaRetriedOnce && typeof global.populateClassroomEnrolledCourses === 'function') {
                sc2.__ocaRetriedOnce = true;
                try { global.populateClassroomEnrolledCourses(); } catch (_) {}
              } else {
                sc2.innerHTML = '<option value="">-- ไม่พบคอร์สที่มีการสมัครเรียนในภาคเรียนนี้ --</option>';
              }
            }
          }, 10000);
        }
      });
      moCls.observe(view, { attributes: true, attributeFilter: ['style', 'class'] });
    }
    if (!document.getElementById('boxClassroomColPicker')) {
      const box = document.createElement('div');
      box.id = 'boxClassroomColPicker';
      box.className = 'no-print';
      box.style.cssText = 'margin:0 0 16px 0;padding:12px 14px;border:1.5px solid #93C5FD;border-radius:12px;background:#FFFFFF;color:#0F172A;';
      const hdr = view.querySelector('.oca-table-header-row');
      if (hdr && hdr.nextSibling) view.insertBefore(box, hdr.nextSibling);
      else view.insertBefore(box, view.firstChild);
    }
    renderClassroomColumnPicker();
    if (typeof global.printClassroomNoticeNow === 'function' && !global.printClassroomNoticeNow.__ocaDynamicColsWrapped) {
      const origPrintFn = global.printClassroomNoticeNow;
      const wrappedPrintFn = async function () {
        const roster = (typeof currentRosterStudents !== 'undefined' && Array.isArray(currentRosterStudents)) ? currentRosterStudents : [];
        await hydrateRosterMeta(roster);
        const realWinPrint = global.print ? global.print.bind(global) : null;
        if (realWinPrint) {
          global.print = function () {
            try {
              const container = document.getElementById('printClassroomRosterContainer');
              const tbl = container ? container.querySelector('table') : null;
              if (tbl) {
                const cols = getSelectedClassroomCols().map((k) => CLASSROOM_COLS.find((c) => c.key === k)).filter(Boolean);
                const th = cols.map((c) => `<th style="padding:4px 6px;${c.width ? 'width:' + c.width + ';' : ''}white-space:nowrap;font-weight:700;font-size:12px;text-align:left;border-bottom:1px solid #000000;">${esc(c.label)}</th>`).join('');
                const trs = roster.length === 0
                  ? `<tr><td colspan="${cols.length}" style="text-align:center;padding:24px;color:#555555;font-style:italic;">ยังไม่มีนักศึกษาลงทะเบียนในคอร์สนี้</td></tr>`
                  : roster.map((s) => `<tr style="height:24px;line-height:22px;page-break-inside:avoid;break-inside:avoid;">${cols.map((c) => `<td style="padding:2px 6px;font-size:11.5px;${c.mono ? 'font-family:monospace;' : ''}vertical-align:middle;word-break:break-word;">${esc(formatRosterCellValue(s, c.key))}</td>`).join('')}</tr>`).join('');
                const thead = tbl.querySelector('thead');
                const tbody = tbl.querySelector('tbody');
                if (thead) thead.innerHTML = `<tr style="text-align:left;border-bottom:1px solid #000000;">${th}</tr>`;
                if (tbody) tbody.innerHTML = trs;
              }
            } catch (_) {}
            return realWinPrint();
          };
        }
        try {
          return await origPrintFn.apply(this, arguments);
        } finally {
          if (realWinPrint) global.print = realWinPrint;
        }
      };
      wrappedPrintFn.__ocaDynamicColsWrapped = true;
      global.printClassroomNoticeNow = wrappedPrintFn;
    }
  }

  // [v741] Cashier Receipt Auto-Tick/Untick by Date Period + Late Penalty Status Card + Overlap Fix
  function getCashierSelectedCourseObj() {
    const selC = document.getElementById('selRcptCourse');
    const cId = selC ? selC.value : '';
    if (!cId) return null;
    const list1 = (typeof receiptCoursesList !== 'undefined' && Array.isArray(receiptCoursesList)) ? receiptCoursesList : [];
    const list2 = Array.isArray(global.cachedCoursesList) ? global.cachedCoursesList : [];
    return list1.find((c) => c.id === cId || c.code === cId) || list2.find((c) => c.id === cId || c.code === cId) || null;
  }

  function fmtThaiShortIso(iso) {
    const s = String(iso || '').trim();
    if (!s) return '';
    if (typeof global.formatThaiShortDate === 'function') {
      const r = global.formatThaiShortDate(s);
      if (r && r !== '-') return r;
    }
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return s;
    const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const y = Number(m[1]);
    return `${Number(m[3])} ${months[Number(m[2]) - 1] || m[2]} ${y < 2400 ? y + 543 : y}`;
  }
  function renderLatePenaltyStatusCard() {
    const card = document.getElementById('cardRcptLatePenaltyStatus');
    if (!card) return;
    const cObj = getCashierSelectedCourseObj();
    const lp = (typeof global.resolveLateRegPenalty === 'function') ? global.resolveLateRegPenalty(cObj) : null;
    const fpItems = (global.globalFeePresets && global.globalFeePresets.items) || {};
    const rawPen = fpItems.lateRegPenalty || {};
    const kidsAmt = Number((fpItems.lateRegPenaltyKids && fpItems.lateRegPenaltyKids.amount) || 100);
    const adultAmt = Number(rawPen.amount || 200);
    const chkOther = document.getElementById('chkRcptApplyOtherRegFee');
    const isApplied = !!(chkOther && chkOther.checked && Number(document.getElementById('inpRcptOtherRegFee')?.value || 0) > 0);
    let badgeBg = '#F1F5F9', badgeFg = '#334155', badgeBd = '#CBD5E1', statusText = 'ปิดใช้งาน';
    if (lp && lp.active && Number(lp.amount) > 0) {
      badgeBg = '#ECFDF5'; badgeFg = '#065F46'; badgeBd = '#10B981';
      statusText = lp.mode === 'always' ? 'ใช้ตลอดไป' : (lp.endDate ? `กำลังใช้งาน (ถึง ${fmtThaiShortIso(lp.endDate)})` : 'กำลังใช้งาน');
    } else if (rawPen.mode === 'period') {
      badgeBg = '#FEF2F2'; badgeFg = '#991B1B'; badgeBd = '#FCA5A5';
      statusText = rawPen.endDate ? `นอกช่วงเวลา (${rawPen.startDate ? fmtThaiShortIso(rawPen.startDate) : ''} – ${fmtThaiShortIso(rawPen.endDate)})` : 'นอกช่วงเวลา';
    }
    const curAmt = (lp && lp.active) ? Number(lp.amount || 0) : 0;
    const appliedNote = isApplied
      ? `<span style="color:#065F46;font-weight:800;">✓ ติ๊กเข้าข้อ 3 อัตโนมัติแล้ว (฿${curAmt.toLocaleString()})</span>`
      : `<span style="color:#475569;font-weight:600;">ไม่ได้คิดค่าปรับในใบเสร็จนี้ (฿0)</span>`;
    card.innerHTML = `<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;">
        <span style="font-size:12.5px;font-weight:800;color:#92400E;"><i class="fa-solid fa-clock-rotate-left" style="margin-right:5px;"></i>ค่าปรับลงทะเบียนเกินกำหนด (เด็ก ฿${kidsAmt.toLocaleString()} / ผู้ใหญ่ ฿${adultAmt.toLocaleString()})</span>
        <span style="font-size:11px;font-weight:800;padding:2px 8px;border-radius:999px;background:${badgeBg};color:${badgeFg};border:1px solid ${badgeBd};">${esc(statusText)}</span>
      </div>
      <div style="font-size:11.5px;margin-top:4px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px;">${appliedNote}<span style="color:#64748B;">เชื่อมกับข้อ 3. ค่าลงทะเบียนอื่นๆ</span></div>`;
  }

  function applyCashierPeriodAutoTick() {
    if (!global._ocaRcptManualOverride) global._ocaRcptManualOverride = {};
    const cObj = getCashierSelectedCourseObj();
    const lp = (typeof global.resolveLateRegPenalty === 'function') ? global.resolveLateRegPenalty(cObj) : null;
    const fpItems = (global.globalFeePresets && global.globalFeePresets.items) || {};
    const baseOther = Number((fpItems.otherRegFee && fpItems.otherRegFee.amount) || 0);
    // 1. Late Penalty -> tile 3 (otherRegFee)
    if (!global._ocaRcptManualOverride.otherRegFee) {
      const chkO = document.getElementById('chkRcptApplyOtherRegFee');
      const inpO = document.getElementById('inpRcptOtherRegFee');
      const bdgO = document.getElementById('badgeAmount_otherRegFee');
      const tileO = document.getElementById('tileRcptOtherRegFee');
      if (chkO && inpO) {
        if (lp && lp.active && Number(lp.amount) > 0) {
          chkO.checked = true;
          inpO.value = String(lp.amount);
          if (bdgO) bdgO.innerHTML = `${lp.amount} ฿ <i class="fa-solid fa-lock" style="font-size:9px;"></i>`;
          if (tileO) tileO.classList.add('active');
        } else if (baseOther === 0) {
          chkO.checked = false;
          inpO.value = '0';
          if (tileO) tileO.classList.remove('active');
        }
      }
    }
    // 2. Normal Discount -> tile 5 (discountNormal)
    if (!global._ocaRcptManualOverride.discountNormal && !global._rcptDiscountNormalUserEdited) {
      const schedId = (typeof global.getSelectedScheduleId === 'function') ? global.getSelectedScheduleId('selRcptSchedule') : '';
      const normDisc = (typeof global.resolveCourseDiscount === 'function') ? global.resolveCourseDiscount(cObj, schedId) : null;
      const chkD = document.getElementById('chkRcptApplyDiscountNormal');
      const inpD = document.getElementById('inpRcptDiscountNormal');
      const tileD = document.getElementById('tileRcptDiscountNormal');
      if (chkD && inpD && normDisc) {
        if (normDisc.active && Number(normDisc.amount) > 0) {
          chkD.checked = true;
          inpD.value = String(normDisc.amount);
          if (tileD) tileD.classList.add('active');
        } else {
          chkD.checked = false;
          inpD.value = '0';
          if (tileD) tileD.classList.remove('active');
        }
      }
    }
    renderLatePenaltyStatusCard();
  }

  // [v743] Preload OCA institute logo as Data URL so ALL inline & about:blank printed reports render logo cleanly
  let _logoPreloadStarted = false;
  function preloadOcaLogoDataUrl() {
    if (global._ocaLogoDataUrl && String(global._ocaLogoDataUrl).startsWith('data:image/')) return global._ocaLogoDataUrl;
    if (typeof document === 'undefined' || _logoPreloadStarted) return '';
    _logoPreloadStarted = true;
    try {
      const absUrl = new URL('./oca_logo.png', global.location.href).href;
      const tryCanvas = (imgEl) => {
        try {
          if (!imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) return false;
          const cv = document.createElement('canvas');
          cv.width = imgEl.naturalWidth;
          cv.height = imgEl.naturalHeight;
          const ctx = cv.getContext('2d');
          ctx.drawImage(imgEl, 0, 0);
          global._ocaLogoDataUrl = cv.toDataURL('image/png');
          return true;
        } catch (_) { return false; }
      };
      const existing = Array.from(document.querySelectorAll('img')).find((im) => String(im.getAttribute('src') || im.src || '').includes('oca_logo.png') && im.complete && im.naturalWidth > 0);
      if (existing && tryCanvas(existing)) return global._ocaLogoDataUrl;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => { tryCanvas(img); };
      img.src = absUrl;
    } catch (_) {}
    return '';
  }

  function installPrintLogoDataUrlPatch() {
    if (typeof document === 'undefined') return;
    preloadOcaLogoDataUrl();
    if (typeof global.buildOfficialOcaPrintHeaderHtml === 'function' && !global.buildOfficialOcaPrintHeaderHtml.__ocaLogoPatched) {
      const origHdr = global.buildOfficialOcaPrintHeaderHtml;
      const wrappedHdr = function () {
        let html = origHdr.apply(this, arguments);
        try {
          const absUrl = new URL('./oca_logo.png', global.location.href).href;
          const bestSrc = (global._ocaLogoDataUrl && String(global._ocaLogoDataUrl).startsWith('data:image/')) ? global._ocaLogoDataUrl : absUrl;
          html = String(html || '').replace(/src=["'](?:\.\/)?oca_logo\.png["']/gi, `src="${bestSrc}"`);
        } catch (_) {}
        return html;
      };
      wrappedHdr.__ocaLogoPatched = true;
      global.buildOfficialOcaPrintHeaderHtml = wrappedHdr;
    }
  }

  // [v743] Filter Cashier Receipt Schedule Dropdown (#selRcptSchedule) by selected course
  let _rcptMasterScheduleOpts = null;
  function _resolveSchedIdFromOption(opt) {
    if (!opt) return '';
    if (opt.dataset && opt.dataset.scheduleId) return String(opt.dataset.scheduleId).toUpperCase().trim();
    const raw = String(opt.value || '').trim();
    const m = raw.match(/^(SCH-\d+)/i) || String(opt.textContent || '').match(/^(SCH-\d+)/i);
    if (m) return m[1].toUpperCase();
    const list = Array.isArray(global.cachedSchedulesList) ? global.cachedSchedulesList : [];
    const found = list.find((s) => s && (String(s.id || '').trim() === raw || String(s.name || '').trim() === raw || String(s.day_time || '').trim() === raw));
    return found && found.id ? String(found.id).toUpperCase().trim() : '';
  }

  function filterReceiptSchedulesForSelectedCourse() {
    if (typeof document === 'undefined') return;
    const selS = document.getElementById('selRcptSchedule');
    const selC = document.getElementById('selRcptCourse');
    if (!selS) return;
    if ((!_rcptMasterScheduleOpts || _rcptMasterScheduleOpts.length <= 2) && selS.options.length > 2) {
      _rcptMasterScheduleOpts = Array.from(selS.options).map((o) => ({
        value: o.value,
        text: o.textContent,
        scheduleId: _resolveSchedIdFromOption(o)
      }));
    }
    if (!_rcptMasterScheduleOpts || _rcptMasterScheduleOpts.length === 0) return;
    const prevVal = selS.value;
    const cObj = getCashierSelectedCourseObj();
    const cCode = String((cObj && (cObj.code || cObj.id)) || (selC && selC.value) || '').trim().toUpperCase();
    const year = String(document.getElementById('selRcptYear')?.value || (global._ocaActiveAcademicTerm && global._ocaActiveAcademicTerm.yearBE) || '').trim();
    const term = String(document.getElementById('selRcptTerm')?.value || (global._ocaActiveAcademicTerm && global._ocaActiveAcademicTerm.term) || '').trim();
    const matchedIds = new Set();
    if (cCode) {
      const termMap = (typeof global.getScheduleCoursesMapForTerm === 'function' && term && year)
        ? global.getScheduleCoursesMapForTerm(term, year)
        : ((global._ocaScheduleCoursesByTermMap && global._ocaScheduleCoursesByTermMap[`${year}_${term}`]) || global._ocaScheduleCoursesMap || {});
      if (termMap && typeof termMap === 'object') {
        Object.keys(termMap).forEach((schKey) => {
          const arr = termMap[schKey];
          if (!Array.isArray(arr)) return;
          if (arr.some((item) => String(item || '').trim().toUpperCase() === cCode)) {
            matchedIds.add(String(schKey).toUpperCase().trim());
          }
        });
      }
      if (typeof global.getCourseGroupInstructorList === 'function') {
        try {
          const gl = global.getCourseGroupInstructorList(cCode, 'ALL', term, year);
          if (Array.isArray(gl)) {
            gl.forEach((g) => { if (g && g.scheduleId) matchedIds.add(String(g.scheduleId).toUpperCase().trim()); });
          }
        } catch (_) {}
      }
    }
    const useList = (cCode && matchedIds.size > 0)
      ? _rcptMasterScheduleOpts.filter((o) => !o.value || (o.scheduleId && matchedIds.has(o.scheduleId)))
      : _rcptMasterScheduleOpts;
    const finalOpts = (useList.length > 1) ? useList : _rcptMasterScheduleOpts;
    selS.innerHTML = '';
    finalOpts.forEach((o) => {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.text;
      if (o.scheduleId) opt.dataset.scheduleId = o.scheduleId;
      selS.appendChild(opt);
    });
    const nonEmpty = finalOpts.filter((o) => o.value);
    if (prevVal && nonEmpty.some((o) => o.value === prevVal)) {
      selS.value = prevVal;
    } else if (cCode && matchedIds.size > 0 && nonEmpty.length === 1) {
      selS.value = nonEmpty[0].value;
    } else {
      selS.value = '';
    }
    if (typeof global.syncReceiptGroupTeacherRoom === 'function') {
      try { global.syncReceiptGroupTeacherRoom(); } catch (_) {}
    }
  }

  // [v744] Filter Transfer Modal Schedule & Group by selected destination course
  let _transferMasterScheduleOpts = null;
  function _getMatchedScheduleIdsForCourse(cCode, term, year) {
    const matchedIds = new Set();
    if (!cCode) return matchedIds;
    const termMap = (typeof global.getScheduleCoursesMapForTerm === 'function' && term && year)
      ? global.getScheduleCoursesMapForTerm(term, year)
      : ((global._ocaScheduleCoursesByTermMap && global._ocaScheduleCoursesByTermMap[`${year}_${term}`]) || global._ocaScheduleCoursesMap || {});
    if (termMap && typeof termMap === 'object') {
      Object.keys(termMap).forEach((schKey) => {
        const arr = termMap[schKey];
        if (Array.isArray(arr) && arr.some((item) => String(item || '').trim().toUpperCase() === cCode)) {
          matchedIds.add(String(schKey).toUpperCase().trim());
        }
      });
    }
    if (typeof global.getCourseGroupInstructorList === 'function') {
      try {
        const gl = global.getCourseGroupInstructorList(cCode, 'ALL', term, year);
        if (Array.isArray(gl)) gl.forEach((g) => { if (g && g.scheduleId) matchedIds.add(String(g.scheduleId).toUpperCase().trim()); });
      } catch (_) {}
    }
    return matchedIds;
  }

  function filterTransferSchedulesAndGroups() {
    if (typeof document === 'undefined') return;
    const selC = document.getElementById('selTransferNewCourse');
    const selS = document.getElementById('selTransferNewSchedule');
    const selG = document.getElementById('selTransferNewGroup');
    if (!selS) return;
    if ((!_transferMasterScheduleOpts || _transferMasterScheduleOpts.length <= 2) && selS.options.length > 2) {
      _transferMasterScheduleOpts = Array.from(selS.options).map((o) => ({
        value: o.value, text: o.textContent, scheduleId: _resolveSchedIdFromOption(o)
      }));
    }
    if (!_transferMasterScheduleOpts || _transferMasterScheduleOpts.length === 0) return;
    const prevVal = selS.value;
    const cCode = String((selC && selC.value) || '').trim().toUpperCase();
    const year = String(document.getElementById('inpTransferNewYearBE')?.value || (global._ocaActiveAcademicTerm && global._ocaActiveAcademicTerm.yearBE) || '').trim();
    const term = String(document.getElementById('selTransferNewTerm')?.value || (global._ocaActiveAcademicTerm && global._ocaActiveAcademicTerm.term) || '').trim();
    const matchedIds = _getMatchedScheduleIdsForCourse(cCode, term, year);
    const useList = (cCode && matchedIds.size > 0)
      ? _transferMasterScheduleOpts.filter((o) => !o.value || o.value === 'ALL' || (o.scheduleId && matchedIds.has(o.scheduleId)))
      : _transferMasterScheduleOpts;
    const finalOpts = useList.length > 1 ? useList : _transferMasterScheduleOpts;
    selS.innerHTML = '';
    finalOpts.forEach((o) => {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.text;
      if (o.scheduleId) opt.dataset.scheduleId = o.scheduleId;
      selS.appendChild(opt);
    });
    const nonEmpty = finalOpts.filter((o) => o.value && o.value !== 'ALL');
    if (prevVal && nonEmpty.some((o) => o.value === prevVal)) selS.value = prevVal;
    else if (cCode && matchedIds.size > 0 && nonEmpty.length === 1) selS.value = nonEmpty[0].value;
    else selS.value = finalOpts[0] ? finalOpts[0].value : '';
    if (selG && selG.tagName === 'SELECT' && cCode && typeof global.getCourseGroupInstructorList === 'function') {
      try {
        const sId = _resolveSchedIdFromOption(selS.options[selS.selectedIndex]) || selS.value || 'ALL';
        const gl = global.getCourseGroupInstructorList(cCode, sId, term, year);
        if (Array.isArray(gl) && gl.length > 0) {
          const prevG = selG.value;
          const sections = Array.from(new Set(gl.map((g) => String((g && g.section) || '').trim()).filter(Boolean)));
          if (sections.length > 0) {
            selG.innerHTML = sections.map((sec) => `<option value="${esc(sec)}">กลุ่ม ${esc(sec)}</option>`).join('');
            selG.value = sections.includes(prevG) ? prevG : sections[0];
          }
        }
      } catch (_) {}
    }
  }

  // [v744] Filter Classroom Notice Schedule Dropdown (#selRosterSchedule) by selected course
  let _rosterMasterScheduleOpts = null;
  function filterRosterSchedulesForCourse() {
    if (typeof document === 'undefined') return;
    const selC = document.getElementById('selModalRosterCourse');
    const selS = document.getElementById('selRosterSchedule');
    if (!selS) return;
    if ((!_rosterMasterScheduleOpts || _rosterMasterScheduleOpts.length <= 2) && selS.options.length > 2) {
      _rosterMasterScheduleOpts = Array.from(selS.options).map((o) => ({
        value: o.value, text: o.textContent, scheduleId: _resolveSchedIdFromOption(o)
      }));
    }
    if (!_rosterMasterScheduleOpts || _rosterMasterScheduleOpts.length === 0) return;
    const prevVal = selS.value;
    const cCode = String((selC && selC.value) || '').trim().toUpperCase();
    const selYT = String(document.getElementById('selRosterYearTerm')?.value || '');
    const [year, term] = selYT.split('_');
    const matchedIds = _getMatchedScheduleIdsForCourse(cCode, term, year);
    const useList = (cCode && matchedIds.size > 0)
      ? _rosterMasterScheduleOpts.filter((o) => !o.value || o.value === 'ALL' || (o.scheduleId && matchedIds.has(o.scheduleId)))
      : _rosterMasterScheduleOpts;
    const finalOpts = useList.length > 1 ? useList : _rosterMasterScheduleOpts;
    selS.innerHTML = '';
    finalOpts.forEach((o) => {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.text;
      if (o.scheduleId) opt.dataset.scheduleId = o.scheduleId;
      selS.appendChild(opt);
    });
    if (prevVal && finalOpts.some((o) => o.value === prevVal)) selS.value = prevVal;
    else selS.value = finalOpts[0] ? finalOpts[0].value : '';
  }

  function mountCashierLatePenaltyAndAutoTick() {
    if (typeof document === 'undefined') return;
    if (!document.getElementById('ocaCashierFeeTileFixStyle')) {
      const st = document.createElement('style');
      st.id = 'ocaCashierFeeTileFixStyle';
      st.textContent = '#tileRcptDiscountNormal .oca-fee-tile-left{flex:1 1 0;min-width:0;flex-wrap:wrap;align-items:flex-start;}#lblRcptDiscountNormalTitle{white-space:normal;line-height:1.35;min-width:0;}#lblRcptDiscountExpiredNotice{display:none!important;}#tileRcptOtherRegFee .oca-fee-tile-left{flex:1 1 0;min-width:0;flex-wrap:wrap;align-items:center;gap:4px;}#badgeRcptFeeStatus_otherRegFee{white-space:nowrap!important;flex-shrink:0!important;max-width:none!important;}';
      document.head.appendChild(st);
    } else {
      const stExisting = document.getElementById('ocaCashierFeeTileFixStyle');
      if (stExisting && !stExisting.textContent.includes('#lblRcptDiscountExpiredNotice{display:none!important;}')) {
        stExisting.textContent = '#tileRcptDiscountNormal .oca-fee-tile-left{flex:1 1 0;min-width:0;flex-wrap:wrap;align-items:flex-start;}#lblRcptDiscountNormalTitle{white-space:normal;line-height:1.35;min-width:0;}#lblRcptDiscountExpiredNotice{display:none!important;}#tileRcptOtherRegFee .oca-fee-tile-left{flex:1 1 0;min-width:0;flex-wrap:wrap;align-items:center;gap:4px;}#badgeRcptFeeStatus_otherRegFee{white-space:nowrap!important;flex-shrink:0!important;max-width:none!important;}';
      }
    }
    ['selRcptYear', 'selRcptTerm'].forEach((id) => {
      const el = document.getElementById(id);
      if (el && !el.__ocaSchedFilterBound) {
        el.__ocaSchedFilterBound = true;
        el.addEventListener('change', () => setTimeout(filterReceiptSchedulesForSelectedCourse, 50));
      }
    });
    filterReceiptSchedulesForSelectedCourse();
    ['selTransferNewCourse', 'inpTransferNewYearBE', 'selTransferNewTerm'].forEach((id) => {
      const el = document.getElementById(id);
      if (el && !el.__ocaTrSchedFilterBound) {
        el.__ocaTrSchedFilterBound = true;
        el.addEventListener('change', () => setTimeout(filterTransferSchedulesAndGroups, 40));
      }
    });
    if (typeof global.onTransferDestinationChange === 'function' && !global.onTransferDestinationChange.__ocaTrSchedWrapped) {
      const origTr = global.onTransferDestinationChange;
      const wrappedTr = function () {
        try { filterTransferSchedulesAndGroups(); } catch (_) {}
        return origTr.apply(this, arguments);
      };
      wrappedTr.__ocaTrSchedWrapped = true;
      global.onTransferDestinationChange = wrappedTr;
    }
    ['selModalRosterCourse', 'selRosterYearTerm'].forEach((id) => {
      const el = document.getElementById(id);
      if (el && !el.__ocaRosSchedFilterBound) {
        el.__ocaRosSchedFilterBound = true;
        el.addEventListener('change', () => setTimeout(filterRosterSchedulesForCourse, 80));
      }
    });
    filterRosterSchedulesForCourse();
    const tile5 = document.getElementById('tileRcptDiscountNormal');
    if (tile5 && tile5.parentNode && !document.getElementById('cardRcptLatePenaltyStatus')) {
      const card = document.createElement('div');
      card.id = 'cardRcptLatePenaltyStatus';
      card.style.cssText = 'grid-column:1/-1;padding:8px 12px;border-radius:10px;border:1.5px solid #F59E0B;background:#FFFBEB;color:#0F172A;margin-top:2px;';
      if (tile5.nextSibling) tile5.parentNode.insertBefore(card, tile5.nextSibling);
      else tile5.parentNode.appendChild(card);
    }
    if (typeof global.onReceiptTileClicked === 'function' && !global.onReceiptTileClicked.__ocaOverrideWrapped) {
      const origClick = global.onReceiptTileClicked;
      const wrappedClick = function (feeKey) {
        if (!global._ocaRcptManualOverride) global._ocaRcptManualOverride = {};
        if (feeKey === 'otherRegFee' || feeKey === 'discountNormal') global._ocaRcptManualOverride[feeKey] = true;
        const r = origClick.apply(this, arguments);
        setTimeout(renderLatePenaltyStatusCard, 30);
        return r;
      };
      wrappedClick.__ocaOverrideWrapped = true;
      global.onReceiptTileClicked = wrappedClick;
    }
    if (typeof global.onReceiptCourseChanged === 'function' && !global.onReceiptCourseChanged.__ocaOverrideWrapped) {
      const origCourse = global.onReceiptCourseChanged;
      const wrappedCourse = function () {
        global._ocaRcptManualOverride = {};
        const r = origCourse.apply(this, arguments);
        setTimeout(() => { filterReceiptSchedulesForSelectedCourse(); applyCashierPeriodAutoTick(); if (typeof global.calcReceiptTotals === 'function') global.calcReceiptTotals(); }, 60);
        return r;
      };
      wrappedCourse.__ocaOverrideWrapped = true;
      global.onReceiptCourseChanged = wrappedCourse;
    }
    if (typeof global.updateReceiptFeeStatusBadges === 'function' && !global.updateReceiptFeeStatusBadges.__ocaAutoTickWrapped) {
      const origUpd = global.updateReceiptFeeStatusBadges;
      const wrappedUpd = function () {
        const r = origUpd.apply(this, arguments);
        try {
          applyCashierPeriodAutoTick();
          if (typeof global.calcReceiptTotals === 'function') global.calcReceiptTotals();
          if (typeof global.updateReceiptLivePreview === 'function') global.updateReceiptLivePreview();
        } catch (_) {}
        return r;
      };
      wrappedUpd.__ocaAutoTickWrapped = true;
      global.updateReceiptFeeStatusBadges = wrappedUpd;
    }
    renderLatePenaltyStatusCard();
  }

  function bindFeeMatrixSearchEnhancer() {
    const inp = document.getElementById('inpFeeMatrixSearch');
    if (!inp) return;
    if (String(inp.placeholder || '').includes('ประเภทค่าธรรมเนียม')) {
      inp.placeholder = 'ค้นหารหัส / ชื่อคอร์สเรียน (เช่น C1001, CE101)...';
    }
    if (!document.getElementById('lblFeeMatrixLiveCount') && inp.parentNode) {
      const lbl = document.createElement('div');
      lbl.id = 'lblFeeMatrixLiveCount';
      lbl.style.cssText = 'font-size:11px; color:#0369A1; font-weight:700; margin-top:4px; text-align:right;';
      inp.parentNode.appendChild(lbl);
    }
    if (!inp.__ocaSearchEnhanced) {
      inp.__ocaSearchEnhanced = true;
      inp.removeAttribute('oninput');
      inp.addEventListener('input', () => applyFeeMatrixRowFilter(inp.value));
    }
    updateFeeMatrixLiveCount();
  }

  global.OcaFinanceReportBuilder = {
    FIN16_COLUMNS,
    FIN16_PRESETS,
    HSK_LEVEL_LABELS,
    mount,
    mountUnifiedAutoSaveSystem,
    syncAllActiveCoursesToFeeMatrix,
    showAutoSaveSlideToast: ocaShowAutoSaveSlideToast,
    mountDashboardHskCard,
    mountClassroomColumnPicker,
    renderClassroomColumnPicker,
    exportClassroomRosterCsv,
    fetchAllTermClassroomGroups,
    printAllTermClassroomsNow,
    exportAllTermClassroomsCsv,
    mountCashierLatePenaltyAndAutoTick,
    installPrintLogoDataUrlPatch,
    preloadOcaLogoDataUrl,
    filterReceiptSchedulesForSelectedCourse,
    filterTransferSchedulesAndGroups,
    filterRosterSchedulesForCourse,
    loadDashboardHskChart,
    updateDashModalityUnitNote,
    setDashHskMode,
    toggleLegacyFinanceStats,
    filterErroneousFutureYearsFromTermTable,
    mountCsvFirstButtonsOnOtherReports,
    mountCardAndCustomFeeManager,
    mountCashierCardAndCustomFeeBox,
    syncCashierOptInFees,
    loadDynamicCustomFees,
    saveCardReplaceFee,
    saveNotebookPrices,
    saveHskShippingFee,
    addCustomFee,
    deleteCustomFee,
    openChartPopover,
    exportChartSummaryCsv,
    loadData,
    recomputeAndRender,
    toggleColumn,
    applyPreset,
    applyDatePreset,
    setHskChartMode,
    exportCsv,
    printA4,
    parseReceiptRow
  };

  if (typeof document !== 'undefined') {
    const _initFin16 = () => {
      try { mount(); } catch (_) {}
      try { mountCsvFirstButtonsOnOtherReports(); } catch (_) {}
      try { mountCardAndCustomFeeManager(); } catch (_) {}
      try { mountCashierCardAndCustomFeeBox(); } catch (_) {}
      try { loadDynamicCustomFees(); } catch (_) {}
      try { mountDashboardHskCard(); loadDashboardHskChart(); } catch (_) {}
      try { mountUnifiedAutoSaveSystem(); bindFeeMatrixSearchEnhancer(); mountCashierLatePenaltyAndAutoTick(); installPrintLogoDataUrlPatch(); } catch (_) {}
      setTimeout(() => { try { mountUnifiedAutoSaveSystem(); bindFeeMatrixSearchEnhancer(); mountCashierLatePenaltyAndAutoTick(); installPrintLogoDataUrlPatch(); } catch (_) {} }, 1500);
      const svFeesView = document.getElementById('subviewCourseFees');
      if (svFeesView && typeof MutationObserver !== 'undefined') {
        const moFees = new MutationObserver(() => {
          if (svFeesView.offsetParent !== null) {
            bindFeeMatrixSearchEnhancer();
            syncAllActiveCoursesToFeeMatrix();
          }
        });
        moFees.observe(svFeesView, { attributes: true, attributeFilter: ['style', 'class'] });
      }
      if (typeof global.loadDashData === 'function' && !global.loadDashData.__ocaDashHskWrapped) {
        const origDash = global.loadDashData;
        const wrappedDash = function (targetYear) {
          const r = origDash.apply(this, arguments);
          setTimeout(() => {
            const yr = targetYear || document.getElementById('dashYearSelect')?.value;
            updateDashModalityUnitNote();
            loadDashboardHskChart(yr);
            if (typeof global.mountAndRenderRetentionChartCards === 'function') global.mountAndRenderRetentionChartCards(yr);
          }, 350);
          return r;
        };
        wrappedDash.__ocaDashHskWrapped = true;
        global.loadDashData = wrappedDash;
      }
      const sv = document.getElementById('subviewReportFinance');
      if (sv && typeof MutationObserver !== 'undefined') {
        const mo = new MutationObserver(() => {
          hideRedundantFinanceBlocks();
          if (sv.offsetParent !== null && !_hasLoadedOnce && !_loading) {
            mount();
            loadData();
          }
        });
        mo.observe(sv, { attributes: true, attributeFilter: ['style', 'class'] });
      }
      const finTab = document.getElementById('tabFinancial');
      if (finTab && typeof MutationObserver !== 'undefined') {
        const mo2 = new MutationObserver(() => {
          hideRedundantFinanceBlocks();
          const s = document.getElementById('subviewReportFinance');
          if (s && s.offsetParent !== null && !_hasLoadedOnce && !_loading) {
            mount();
            loadData();
          }
        });
        mo2.observe(finTab, { attributes: true, attributeFilter: ['style', 'class'] });
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => setTimeout(_initFin16, 400));
    } else {
      setTimeout(_initFin16, 400);
    }
    setTimeout(hideRedundantFinanceBlocks, 1200);
  }
})(window);
