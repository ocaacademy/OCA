/* OCA Staff Portal: 16-Column Financial Revenue Summary Report Builder (v719) */
(function (global) {
  'use strict';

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
    { key: 'books', label: '10. ค่าซื้อตำราเรียน', short: 'ค่าตำราเรียน', type: 'money', align: 'right' },
    { key: 'exams', label: '11. รายรับ HSK', short: 'รายรับ HSK', type: 'money', align: 'right' },
    { key: 'hsk_shipping', label: '12. ค่าส่งผลสอบ', short: 'ค่าส่งผลสอบ', type: 'money', align: 'right' },
    { key: 'book_shipping', label: '13. ค่าส่งตำรา', short: 'ค่าส่งตำรา', type: 'money', align: 'right' },
    { key: 'exam_applicants', label: '14. จำนวนผู้สอบ', short: 'ผู้สอบ (คน)', type: 'count', align: 'center' },
    { key: 'course', label: '15. คอร์สเรียน', short: 'คอร์สเรียน', type: 'text', align: 'left' },
    { key: 'course_count', label: '16. จำนวนคนต่อคอร์ส', short: 'คน/คอร์ส', type: 'course_count', align: 'center' }
  ];

  const FIN16_PRESETS = {
    all: FIN16_COLUMNS.map((c) => c.key),
    accounting: ['receipt_no', 'student_id', 'grand_total', 'payment_method', 'tuition', 'reg_fee', 'other_reg_fee', 'discount_normal', 'books', 'exams', 'hsk_shipping', 'book_shipping'],
    hsk: ['receipt_no', 'student_id', 'hsk_code', 'grand_total', 'payment_method', 'exams', 'hsk_shipping', 'exam_applicants'],
    courses: ['receipt_no', 'student_id', 'course', 'course_count', 'tuition', 'discount_normal', 'books', 'book_shipping', 'grand_total']
  };

  let _selectedCols = new Set(FIN16_PRESETS.all);
  let _rawReceipts = [];
  let _computedRows = [];
  let _loading = false;
  let _hasLoadedOnce = false;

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

  function formatPayMethod(raw) {
    const s = String(raw || '-').trim();
    const u = s.toUpperCase();
    if (u === 'TRANSFER' || u === 'BANK_TRANSFER' || s.includes('โอน')) return 'โอนเงิน';
    if (u === 'CASH' || s.includes('เงินสด')) return 'เงินสด';
    if (u === 'CREDIT' || u === 'CARD' || s.includes('บัตร')) return 'บัตรเครดิต';
    if (u === 'QR' || u === 'PROMPTPAY') return 'QR / พร้อมเพย์';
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
    // Strip shipping & transfer from other_reg_fee when saveReceipt rolled them in
    const otherRegFee = Math.max(0, rawOtherReg - rawShip - rawTransfer) + cardFee + rawTransfer;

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
    const courseLabel = (rType === 'tuition')
      ? String(r.item_code || r.item_name || '-').trim()
      : (rType === 'book' ? '-' : '-');

    return {
      receipt_no: String(r.receipt_no || '-'),
      student_id: String(r.student_id || 'บุคคลภายนอก'),
      hsk_code: hskCode || '-',
      grand_total: grandTotal,
      payment_method: formatPayMethod(r.payment_method),
      tuition,
      reg_fee: regFee,
      other_reg_fee: otherRegFee,
      discount_normal: discNormal,
      books,
      exams,
      hsk_shipping: hskShipping,
      book_shipping: bookShipping,
      exam_applicants: hasExam ? 1 : 0,
      course: courseLabel || '-',
      course_count: 0,
      _buyer: String(r.buyer_name || ''),
      _itemName: String(r.item_name || ''),
      _createdAt: String(r.created_at || ''),
      _type: rType
    };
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
  }

  function computeTotals(rows) {
    const t = {
      grand_total: 0, tuition: 0, reg_fee: 0, other_reg_fee: 0,
      discount_normal: 0, books: 0, exams: 0, hsk_shipping: 0,
      book_shipping: 0, exam_applicants: 0
    };
    const courseSet = new Set();
    rows.forEach((r) => {
      t.grand_total += r.grand_total;
      t.tuition += r.tuition;
      t.reg_fee += r.reg_fee;
      t.other_reg_fee += r.other_reg_fee;
      t.discount_normal += r.discount_normal;
      t.books += r.books;
      t.exams += r.exams;
      t.hsk_shipping += r.hsk_shipping;
      t.book_shipping += r.book_shipping;
      t.exam_applicants += r.exam_applicants;
      if (r.course && r.course !== '-') courseSet.add(r.course);
    });
    t.distinct_courses = courseSet.size;
    return t;
  }

  function renderPills() {
    const box = document.getElementById('boxFin16ColPills');
    if (!box) return;
    box.innerHTML = FIN16_COLUMNS.map((c) => {
      const active = _selectedCols.has(c.key);
      return `<button type="button" data-fin16-col="${esc(c.key)}" onclick="window.OcaFinanceReportBuilder.toggleColumn('${esc(c.key)}')" style="padding:5px 10px; border-radius:999px; font-size:11.5px; font-weight:700; cursor:pointer; white-space:nowrap; transition:all .15s; border:1px solid ${active ? '#0284C7' : '#CBD5E1'}; background:${active ? '#0369A1' : '#FFFFFF'}; color:${active ? '#FFFFFF' : '#334155'};">${active ? '<i class="fa-solid fa-check" style="margin-right:4px;font-size:10px;"></i>' : ''}${esc(c.label)}</button>`;
    }).join('');
  }

  function renderTable() {
    const kpiBox = document.getElementById('boxFin16Kpis');
    const thead = document.getElementById('theadFin16');
    const tbody = document.getElementById('tbodyFin16');
    const tfoot = document.getElementById('tfootFin16');
    const visCols = FIN16_COLUMNS.filter((c) => _selectedCols.has(c.key));
    const totals = computeTotals(_computedRows);

    if (kpiBox) {
      kpiBox.innerHTML = [
        `<div style="background:#F0FDF4;border:1px solid #86EFAC;border-radius:10px;padding:10px 12px;"><div style="font-size:11px;font-weight:700;color:#166534;">ยอดรับสุทธิรวม (${_computedRows.length} ใบเสร็จ)</div><div style="font-size:18px;font-weight:800;color:#0F172A;font-family:monospace;">฿${totals.grand_total.toLocaleString('th-TH', { maximumFractionDigits: 2 })}</div></div>`,
        `<div style="background:#EFF6FF;border:1px solid #93C5FD;border-radius:10px;padding:10px 12px;"><div style="font-size:11px;font-weight:700;color:#1E3A8A;">ค่าเรียน + ลงทะเบียน + ตำรา</div><div style="font-size:18px;font-weight:800;color:#0F172A;font-family:monospace;">฿${(totals.tuition + totals.reg_fee + totals.other_reg_fee + totals.books).toLocaleString('th-TH', { maximumFractionDigits: 2 })}</div></div>`,
        `<div style="background:#F5F3FF;border:1px solid #C4B5FD;border-radius:10px;padding:10px 12px;"><div style="font-size:11px;font-weight:700;color:#5B21B6;">รายรับ HSK / YCT (${totals.exam_applicants} คน)</div><div style="font-size:18px;font-weight:800;color:#0F172A;font-family:monospace;">฿${totals.exams.toLocaleString('th-TH', { maximumFractionDigits: 2 })}</div></div>`,
        `<div style="background:#FFFBEB;border:1px solid #FCD34D;border-radius:10px;padding:10px 12px;"><div style="font-size:11px;font-weight:700;color:#92400E;">ค่าส่งผลสอบ / ค่าส่งตำรา</div><div style="font-size:18px;font-weight:800;color:#0F172A;font-family:monospace;">฿${totals.hsk_shipping.toLocaleString()} / ฿${totals.book_shipping.toLocaleString()}</div></div>`
      ].join('');
    }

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
          if (idx === 0) return `<td style="padding:9px 10px;white-space:nowrap;">รวมทั้งหมด (${_computedRows.length} ใบ)</td>`;
          if (c.type === 'money') return `<td style="padding:9px 10px;text-align:right;font-family:monospace;white-space:nowrap;">฿${Number(totals[c.key] || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 })}</td>`;
          if (c.key === 'exam_applicants') return `<td style="padding:9px 10px;text-align:center;white-space:nowrap;">${totals.exam_applicants} คน</td>`;
          if (c.key === 'course_count') return `<td style="padding:9px 10px;text-align:center;white-space:nowrap;">${totals.distinct_courses} คอร์ส</td>`;
          return '<td style="padding:9px 10px;"></td>';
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
      for (let page = 0; page < 5; page += 1) {
        const from = page * pageSize;
        const to = from + pageSize - 1;
        const { data, error } = await _supabase
          .from('receipts')
          .select('receipt_no, receipt_type, student_id, buyer_name, item_code, item_name, base_amount, reg_fee, card_fee, other_reg_fee, transfer_fee, shipping_fee, discount_normal, grand_total, payment_method, delivery_method, claim_status, edit_notes, created_at')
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
    if (_selectedCols.has(key)) {
      if (_selectedCols.size <= 1) return;
      _selectedCols.delete(key);
    } else {
      _selectedCols.add(key);
    }
    renderPills();
    renderTable();
  }

  function applyPreset(presetName) {
    const list = FIN16_PRESETS[presetName] || FIN16_PRESETS.all;
    _selectedCols = new Set(list);
    renderPills();
    renderTable();
  }

  function applyDatePreset(preset) {
    const today = todayBkkIso();
    let start = today;
    let end = today;
    if (preset === '7d') {
      start = addDaysIso(today, -6);
    } else if (preset === 'month') {
      start = today.slice(0, 7) + '-01';
    } else if (preset === 'year') {
      start = today.slice(0, 4) + '-01-01';
    }
    const sEl = document.getElementById('inpFin16StartDate');
    const eEl = document.getElementById('inpFin16EndDate');
    if (sEl) sEl.value = start;
    if (eEl) eEl.value = end;
    loadData();
  }

  function exportCsv() {
    const visCols = FIN16_COLUMNS.filter((c) => _selectedCols.has(c.key));
    const csvEsc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const lines = [visCols.map((c) => csvEsc(c.short)).join(',')];
    _computedRows.forEach((r) => {
      lines.push(visCols.map((c) => csvEsc(r[c.key])).join(','));
    });
    const sDate = document.getElementById('inpFin16StartDate')?.value || '';
    const eDate = document.getElementById('inpFin16EndDate')?.value || '';
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `OCA_Finance_Report_${sDate}_to_${eDate}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function printA4() {
    const visCols = FIN16_COLUMNS.filter((c) => _selectedCols.has(c.key));
    const totals = computeTotals(_computedRows);
    const sDate = document.getElementById('inpFin16StartDate')?.value || '-';
    const eDate = document.getElementById('inpFin16EndDate')?.value || '-';
    const orient = visCols.length >= 8 ? 'landscape' : 'portrait';
    const ths = visCols.map((c) => `<th style="text-align:${c.align};">${esc(c.short)}</th>`).join('');
    const bodyRows = _computedRows.map((r) => '<tr>' + visCols.map((c) => {
      const val = r[c.key];
      const txt = c.type === 'money' ? fmtMoney(val) : (c.key === 'course_count' ? (val > 0 ? val + ' คน' : '-') : (c.key === 'exam_applicants' ? (val > 0 ? val : '-') : esc(val)));
      return `<td style="text-align:${c.align};">${txt}</td>`;
    }).join('') + '</tr>').join('');
    const footCells = visCols.map((c, idx) => {
      if (idx === 0) return `<td>รวม (${_computedRows.length} ใบ)</td>`;
      if (c.type === 'money') return `<td style="text-align:right;">฿${Number(totals[c.key] || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 })}</td>`;
      if (c.key === 'exam_applicants') return `<td style="text-align:center;">${totals.exam_applicants} คน</td>`;
      if (c.key === 'course_count') return `<td style="text-align:center;">${totals.distinct_courses} คอร์ส</td>`;
      return '<td></td>';
    }).join('');
    const win = global.open('', '_blank', 'width=1100,height=760');
    if (!win) return;
    win.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>รายงานสรุปรายรับการเงิน OCA</title><style>@page{size:A4 ${orient};margin:8mm;}body{font-family:sans-serif;color:#0f172a;font-size:10.5px;}h2{margin:0 0 4px;font-size:15px;}table{width:100%;border-collapse:collapse;margin-top:8px;}th,td{border:1px solid #cbd5e1;padding:4px 5px;white-space:nowrap;}th{background:#f1f5f9;}tfoot td{background:#fef3c7;font-weight:800;}.sigs{display:flex;justify-content:space-between;margin-top:28px;font-size:11px;text-align:center;}.sigs div{width:28%;border-top:1px solid #475569;padding-top:4px;}</style></head><body><h2>รายงานสรุปรายรับการเงิน — สถาบันวิทยสถานแห่งวัฒนธรรมตะวันออก (OCA)</h2><div>ช่วงวันที่: <strong>${esc(sDate)}</strong> ถึง <strong>${esc(eDate)}</strong> • พิมพ์เมื่อ: ${new Date().toLocaleString('th-TH')}</div><table><thead><tr>${ths}</tr></thead><tbody>${bodyRows}</tbody><tfoot><tr>${footCells}</tr></tfoot></table><div class="sigs"><div>ผู้จัดทำรายงาน (การเงิน)</div><div>ผู้ตรวจสอบ (หัวหน้างาน)</div><div>ผู้อนุมัติ (ผู้อำนวยการ)</div></div><script>window.onload=function(){window.print();};</script></body></html>`);
    win.document.close();
  }

  function mount() {
    if (document.getElementById('ocaFinance16ColBuilder')) return;
    const anchor = document.getElementById('boxFinancePrintToolbar');
    if (!anchor || !anchor.parentNode) return;
    const today = todayBkkIso();
    const firstOfMonth = today.slice(0, 7) + '-01';
    const wrap = document.createElement('div');
    wrap.id = 'ocaFinance16ColBuilder';
    wrap.style.cssText = 'margin:0 0 20px; padding:16px; border:1px solid #CBD5E1; border-radius:12px; background:var(--bg-card,#FFFFFF);';
    wrap.innerHTML = [
      '<div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; margin-bottom:12px;">',
      '<div><div style="font-size:15px; font-weight:800; color:var(--text-main,#0F172A);"><i class="fa-solid fa-table-columns" style="color:#0369A1; margin-right:6px;"></i>ตัวสร้างรายงานสรุปรายรับแบบกำหนดเอง (16 หัวข้อ)</div><div style="font-size:12px; color:var(--text-muted,#64748B);">เลือกช่วงวันที่จากปฏิทินและติ๊กเลือกเฉพาะหัวข้อที่ต้องการดู / พิมพ์ A4 / ส่งออก CSV (รวมรหัสสมัครสอบ HSK/YCT รายเดือน)</div></div>',
      '<div style="display:flex; gap:8px; flex-wrap:wrap;">',
      '<button type="button" id="btnFin16Print" class="oca-btn-primary" style="padding:7px 12px; font-size:12px; background:#0369A1;" onclick="window.OcaFinanceReportBuilder.printA4()"><i class="fa-solid fa-print"></i> พิมพ์ A4 (เฉพาะหัวข้อที่เลือก)</button>',
      '<button type="button" id="btnFin16Csv" class="oca-btn-secondary" style="padding:7px 12px; font-size:12px;" onclick="window.OcaFinanceReportBuilder.exportCsv()"><i class="fa-solid fa-file-csv"></i> ส่งออก CSV</button>',
      '</div></div>',
      '<div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:10px; padding:10px; background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px;">',
      '<label style="font-size:12px; font-weight:700; color:#334155;">ตั้งแต่วันที่ <input type="date" id="inpFin16StartDate" class="oca-input" value="' + firstOfMonth + '" style="height:34px; margin-left:4px;" /></label>',
      '<label style="font-size:12px; font-weight:700; color:#334155;">ถึงวันที่ <input type="date" id="inpFin16EndDate" class="oca-input" value="' + today + '" style="height:34px; margin-left:4px;" /></label>',
      '<select id="selFin16PayMethod" class="oca-input" style="height:34px; width:auto; min-width:165px; max-width:210px; font-weight:700;" onchange="window.OcaFinanceReportBuilder.recomputeAndRender()"><option value="ALL">ทุกประเภทการจ่ายเงิน</option><option value="โอน">โอนเงิน</option><option value="เงินสด">เงินสด</option><option value="บัตร">บัตรเครดิต</option><option value="QR">QR</option></select>',
      '<input type="text" id="inpFin16Search" class="oca-input" placeholder="ค้นหาเลขใบเสร็จ / รหัส น.ศ. / HSK / คอร์ส..." style="height:34px; flex:1; min-width:190px;" oninput="window.OcaFinanceReportBuilder.recomputeAndRender()" />',
      '<button type="button" id="btnFin16Load" class="oca-btn-primary" style="height:34px; padding:0 14px; font-size:12.5px; background:#047857;" onclick="window.OcaFinanceReportBuilder.loadData()"><i class="fa-solid fa-magnifying-glass"></i> โหลดข้อมูล</button>',
      '<div style="width:100%; display:flex; gap:6px; flex-wrap:wrap; align-items:center; padding-top:4px;">',
      '<span style="font-size:11.5px; font-weight:700; color:#475569;">ช่วงเวลาด่วน:</span>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyDatePreset(\'today\')">วันนี้</button>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyDatePreset(\'7d\')">7 วันล่าสุด</button>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyDatePreset(\'month\')">เดือนนี้</button>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyDatePreset(\'year\')">ปีนี้</button>',
      '<span style="font-size:11.5px; font-weight:700; color:#475569; margin-left:10px;">ชุดหัวข้อ:</span>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyPreset(\'all\')">ทั้งหมด 16</button>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyPreset(\'accounting\')">บัญชีรายรับ</button>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyPreset(\'hsk\')">เฉพาะ HSK &amp; ส่งผล</button>',
      '<button type="button" class="oca-btn-secondary" style="padding:3px 9px; font-size:11px;" onclick="window.OcaFinanceReportBuilder.applyPreset(\'courses\')">คอร์ส &amp; ตำรา</button>',
      '</div></div>',
      '<div id="boxFin16ColPills" style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px;"></div>',
      '<div id="boxFin16Kpis" style="display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:10px; margin-bottom:12px;"></div>',
      '<div class="oca-table-scroll-container oca-custom-scrollbar" style="max-height:520px; overflow:auto !important; border:1px solid #CBD5E1; border-radius:10px;">',
      '<table style="width:100%; min-width:max-content; table-layout:auto; border-collapse:collapse; font-size:12px;"><thead id="theadFin16"></thead><tbody id="tbodyFin16"></tbody><tfoot id="tfootFin16"></tfoot></table>',
      '</div>'
    ].join('');
    anchor.parentNode.insertBefore(wrap, anchor.nextSibling);
    renderPills();
    renderTable();
  }

  global.OcaFinanceReportBuilder = {
    FIN16_COLUMNS,
    FIN16_PRESETS,
    mount,
    loadData,
    recomputeAndRender,
    toggleColumn,
    applyPreset,
    applyDatePreset,
    exportCsv,
    printA4,
    parseReceiptRow
  };

  if (typeof document !== 'undefined') {
    const _initFin16 = () => {
      try { mount(); } catch (_) {}
      const sv = document.getElementById('subviewReportFinance');
      if (sv && typeof MutationObserver !== 'undefined') {
        const mo = new MutationObserver(() => {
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
  }
})(window);
