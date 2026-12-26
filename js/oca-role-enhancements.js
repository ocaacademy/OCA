// =========================================================================
// OCA 7-Role Operational Enhancements Suite (v536)
// Roles 2-5: Front-Desk QR Lookup & Slip SLA, Finance Daily Channel & Retention,
// Teacher Monthly Summary, Registrar Seat-Cap Manager.
// =========================================================================
(function (global) {
  'use strict';

  function esc(val) {
    if (global.OcaSharedUtils && typeof global.OcaSharedUtils.escapeHtml === 'function') {
      return global.OcaSharedUtils.escapeHtml(val);
    }
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getSb() {
    return (typeof _supabase !== 'undefined' && _supabase) ? _supabase : global._supabase;
  }

  function closeRoleModal() {
    const el = document.getElementById('ocaRoleSuiteModal');
    if (el) el.remove();
  }

  function showRoleModal(title, bodyHtml, maxWidth) {
    closeRoleModal();
    const wrap = document.createElement('div');
    wrap.id = 'ocaRoleSuiteModal';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.style.cssText = 'position:fixed;inset:0;z-index:99990;background:rgba(2,44,34,0.62);display:flex;align-items:center;justify-content:center;padding:16px;';
    wrap.innerHTML = `
      <div style="background:#FFFFFF;color:#0F172A;border-radius:16px;border:1.5px solid #D4AF37;width:100%;max-width:${Number(maxWidth || 720)}px;max-height:88dvh;display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(0,0,0,0.35);overflow:hidden;">
        <div style="background:#022C22;color:#FFFFFF;padding:14px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <strong style="font-size:15px;font-weight:800;color:#FDE68A;">${esc(title)}</strong>
          <button type="button" id="btnCloseRoleSuiteModal" aria-label="ปิดหน้าต่าง" style="background:rgba(255,255,255,0.16);color:#FFFFFF;border:1px solid rgba(255,255,255,0.3);border-radius:8px;width:30px;height:30px;cursor:pointer;font-weight:800;">✕</button>
        </div>
        <div id="ocaRoleSuiteModalBody" class="oca-custom-scrollbar" style="padding:16px 18px;overflow-y:auto;flex:1;color:#0F172A;">
          ${bodyHtml}
        </div>
      </div>`;
    wrap.addEventListener('click', (ev) => {
      if (ev.target === wrap) closeRoleModal();
    });
    document.body.appendChild(wrap);
    const closeBtn = document.getElementById('btnCloseRoleSuiteModal');
    if (closeBtn) closeBtn.addEventListener('click', closeRoleModal);
  }

  function sanitizeCsvVal(v) {
    if (global.OcaSharedUtils && typeof global.OcaSharedUtils.sanitizeCsvCell === 'function') {
      return global.OcaSharedUtils.sanitizeCsvCell(v);
    }
    let s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  }

  function downloadUtf8Csv(filename, rows) {
    const csvBody = '\uFEFF' + rows.map((cols) => cols.map(sanitizeCsvVal).join(',')).join('\r\n');
    const blob = new Blob([csvBody], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ── ROLE 2: Front-Desk Quick Card QR / Barcode Lookup ──────────────────
  function applyScannedStudentId(rawText, targetMode) {
    const m = String(rawText || '').match(/\b\d{7}\b/);
    const sid = m ? m[0] : String(rawText || '').replace(/\D/g, '').slice(0, 7);
    if (!sid || sid.length < 7) return false;
    closeRoleModal();
    if (targetMode === 'receipts') {
      const inp = document.getElementById('inpRcptStudentSearch');
      if (inp) {
        inp.value = sid;
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        if (typeof global.onReceiptStudentSearchNow === 'function') global.onReceiptStudentSearchNow(sid);
      }
    } else {
      const selYear = document.getElementById('selSearchYear');
      if (selYear && selYear.value !== 'ALL') {
        selYear.value = 'ALL';
        global._userExplicitlySelectedAllYears = true;
      }
      const inp = document.getElementById('inpSearchQuery');
      if (inp) {
        inp.value = sid;
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        if (typeof global.onSearchQueryInput === 'function') global.onSearchQueryInput(sid);
        if (typeof global.doSearchStatus === 'function') global.doSearchStatus();
      }
    }
    if (typeof global.showToast === 'function') global.showToast('พบเลขประจำตัวนักศึกษา ' + sid, 'success');
    return true;
  }

  function openQuickCardQrLookup(targetMode) {
    const mode = targetMode === 'receipts' ? 'receipts' : 'search';
    showRoleModal('สแกน QR บัตรนักศึกษา (ค้นหาด่วนหน้าเคาน์เตอร์)', `
      <div style="display:flex;flex-direction:column;gap:12px;">
        <p style="margin:0;font-size:13px;color:#334155;">ยิงบาร์โค้ด/QR จากเครื่องสแกน หรือวางข้อความจากบัตรนักศึกษาแล้วกด Enter เพื่อเปิดข้อมูลทันที</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input id="inpRoleQrScanText" type="text" placeholder="สแกน QR หรือพิมพ์รหัส น.ศ. 7 หลัก..." style="flex:1;min-width:220px;padding:10px 12px;border:1.5px solid #047857;border-radius:10px;font-size:14px;color:#0F172A;background:#FFFFFF;" />
          <button type="button" id="btnRoleQrApply" style="background:#047857;color:#FFFFFF;border:none;border-radius:10px;padding:10px 16px;font-weight:700;cursor:pointer;">ค้นหาทันที</button>
          <button type="button" id="btnRoleQrCam" style="background:#0369A1;color:#FFFFFF;border:none;border-radius:10px;padding:10px 14px;font-weight:700;cursor:pointer;"><i class="fa-solid fa-camera"></i> เปิดกล้องสแกน</button>
        </div>
        <div id="boxRoleQrCamWrap" style="display:none;text-align:center;">
          <video id="vidRoleQrCam" playsinline muted style="width:100%;max-width:340px;border-radius:12px;border:2px solid #047857;background:#000;"></video>
          <div style="font-size:12px;color:#475569;margin-top:6px;">กำลังส่อง QR บนบัตรนักศึกษา...</div>
        </div>
      </div>
    `, 540);
    const inp = document.getElementById('inpRoleQrScanText');
    const applyBtn = document.getElementById('btnRoleQrApply');
    const camBtn = document.getElementById('btnRoleQrCam');
    let streamRef = null;
    let camReqSeq = 0;
    let rafId = 0;
    const stopCam = () => {
      camReqSeq += 1;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (streamRef) {
        try { streamRef.getTracks().forEach((t) => t.stop()); } catch (_) {}
        streamRef = null;
      }
      const vid = document.getElementById('vidRoleQrCam');
      if (vid) vid.srcObject = null;
    };
    const origClose = document.getElementById('btnCloseRoleSuiteModal');
    if (origClose) origClose.addEventListener('click', stopCam);
    if (inp) {
      inp.focus();
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (applyScannedStudentId(inp.value, mode)) stopCam();
        }
      });
    }
    if (applyBtn) {
      applyBtn.addEventListener('click', () => {
        if (applyScannedStudentId(inp ? inp.value : '', mode)) stopCam();
      });
    }
    if (camBtn) {
      camBtn.addEventListener('click', async () => {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          if (typeof global.showToast === 'function') global.showToast('อุปกรณ์นี้ไม่รองรับกล้องในเบราว์เซอร์', 'error');
          return;
        }
        stopCam();
        const reqSeq = ++camReqSeq;
        try {
          const nextStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
          if (reqSeq !== camReqSeq || !document.getElementById('ocaRoleSuiteModal')) {
            try { nextStream.getTracks().forEach((t) => t.stop()); } catch (_) {}
            return;
          }
          streamRef = nextStream;
          const wrap = document.getElementById('boxRoleQrCamWrap');
          const vid = document.getElementById('vidRoleQrCam');
          if (!wrap || !vid) { stopCam(); return; }
          wrap.style.display = 'block';
          vid.srcObject = streamRef;
          await vid.play();
          if (reqSeq !== camReqSeq || !document.getElementById('ocaRoleSuiteModal')) { stopCam(); return; }
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          const tick = () => {
            if (reqSeq !== camReqSeq || !streamRef || !document.getElementById('ocaRoleSuiteModal')) { stopCam(); return; }
            if (vid.readyState === vid.HAVE_ENOUGH_DATA && typeof global.jsQR === 'function') {
              canvas.width = vid.videoWidth;
              canvas.height = vid.videoHeight;
              ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = global.jsQR(imgData.data, imgData.width, imgData.height);
              if (code && code.data && applyScannedStudentId(code.data, mode)) {
                stopCam();
                return;
              }
            }
            rafId = requestAnimationFrame(tick);
          };
          rafId = requestAnimationFrame(tick);
        } catch (err) {
          if (reqSeq !== camReqSeq) return;
          if (typeof global.showToast === 'function') global.showToast('ไม่สามารถเปิดกล้องได้: ' + (err.message || err), 'error');
        }
      });
    }
  }

  // ── ROLE 3a: Daily Channel Reconciliation Export (Cash vs Transfer/QR) ──
  async function exportDailyChannelReconciliation() {
    const sb = getSb();
    if (!sb) return;
    try {
      const now = new Date();
      const bkkToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(now);
      const bkkYm = bkkToday.slice(0, 7);
      const startIso = new Date(`${bkkYm}-01T00:00:00+07:00`).toISOString();
      const data = [];
      for (let page = 0; page < 10; page++) {
        const from = page * 1000;
        const { data: chunk, error } = await sb
          .from('receipts')
          .select('created_at, payment_method, grand_total, claim_status, edit_notes')
          .gte('created_at', startIso)
          .order('receipt_no', { ascending: false })
          .range(from, from + 999);
        if (error) throw error;
        if (!Array.isArray(chunk) || chunk.length === 0) break;
        data.push(...chunk);
        if (chunk.length < 1000) break;
      }
      const byDay = new Map();
      (data || []).forEach((r) => {
        if (String(r.claim_status || '').toUpperCase() === 'VOIDED' || String(r.edit_notes || '').includes('[ยกเลิกใบเสร็จ')) return;
        const dKey = r.created_at ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date(r.created_at)) : 'unknown';
        if (!byDay.has(dKey)) byDay.set(dKey, { cash: 0, transfer: 0, other: 0, count: 0 });
        const bucket = byDay.get(dKey);
        const amt = Number(r.grand_total || 0);
        const pm = String(r.payment_method || '').toLowerCase();
        if (/cash|เงินสด/.test(pm)) bucket.cash += amt;
        else if (/transfer|qr|promptpay|โอน/.test(pm)) bucket.transfer += amt;
        else bucket.other += amt;
        bucket.count += 1;
      });
      const csvRows = [['Date', 'Receipts', 'Cash (THB)', 'Transfer / QR (THB)', 'Other (THB)', 'Grand Total (THB)']];
      Array.from(byDay.keys()).sort().reverse().forEach((d) => {
        const b = byDay.get(d);
        csvRows.push([d, b.count, b.cash.toFixed(2), b.transfer.toFixed(2), b.other.toFixed(2), (b.cash + b.transfer + b.other).toFixed(2)]);
      });
      downloadUtf8Csv(`oca_daily_channel_${bkkYm}.csv`, csvRows);
      if (typeof global.showToast === 'function') global.showToast(`ส่งออกสรุปรายวันแยกช่องทางชำระเงินสำเร็จ (${byDay.size} วัน)`, 'success');
    } catch (err) {
      if (typeof global.showToast === 'function') global.showToast('ไม่สามารถดึงข้อมูลสรุปช่องทางได้: ' + (err.message || err), 'error');
    }
  }

  // ── ROLE 3b: Term-to-Term Student Retention Analysis ───────────────────
  async function openTermRetentionModal(customPrevKey, customCurKey) {
    const sb = getSb();
    if (!sb) return;
    const act = ocaResolveAuthoritativeActiveTerm();
    const parseTk = (k) => {
      if (typeof k !== 'string') return null;
      const m = k.match(/^(\d{4})[\/:](\d)$/);
      return m ? { year: Number(m[1]), term: Number(m[2]) } : null;
    };
    const prevOf = (y, t) => (t > 1 ? { year: y, term: t - 1 } : { year: y - 1, term: 5 });
    const safePrevKey = typeof customPrevKey === 'string' ? customPrevKey : '';
    const safeCurKey = typeof customCurKey === 'string' ? customCurKey : '';
    let cur = parseTk(safeCurKey) || { year: Number(act.yearBE), term: Number(act.term) };
    let prev = parseTk(safePrevKey) || prevOf(cur.year, cur.term);
    const buildTermOpts = (selectedKey) => {
      const topY = Math.max(Number(act.yearBE), cur.year, new Date().getFullYear() + 543) + 1;
      const minY = Math.max(2565, topY - 4);
      const list = [];
      for (let y = topY; y >= minY; y--) {
        for (let t = 5; t >= 1; t--) {
          const k = `${y}/${t}`;
          const tag = (y === Number(act.yearBE) && t === Number(act.term)) ? ' (เทอมปัจจุบัน)' : '';
          list.push(`<option value="${k}" ${k === selectedKey ? 'selected' : ''}>เทอม ${t}/${y}${tag}</option>`);
        }
      }
      return list.join('');
    };
    showRoleModal('วิเคราะห์อัตราการเรียนต่อระหว่างเทอม (Retention)', '<div style="padding:20px;text-align:center;">กำลังคำนวณข้อมูลจริงจากฐานใบเสร็จ...</div>', 700);
    try {
      const fetchRetRows = (minNo, maxNo, cols) => (typeof global.fetchAllPaginatedSupabaseRows === 'function'
        ? global.fetchAllPaginatedSupabaseRows(() => sb.from('receipts').select(cols).gte('receipt_no', minNo).lt('receipt_no', maxNo).or('claim_status.is.null,claim_status.neq.VOIDED').order('receipt_no', { ascending: true }), 1000, 15000)
        : sb.from('receipts').select(cols).gte('receipt_no', minNo).lt('receipt_no', maxNo).or('claim_status.is.null,claim_status.neq.VOIDED').limit(1000).then(({ data, error }) => { if (error) throw error; return data || []; }));
      const loadPair = (p, c) => {
        const pPfx = String(p.year).slice(-2) + String(p.term);
        const pNext = p.term < 5 ? (String(p.year).slice(-2) + String(p.term + 1)) : (String(p.year + 1).slice(-2) + '0');
        const cPfx = String(c.year).slice(-2) + String(c.term);
        const cNext = c.term < 5 ? (String(c.year).slice(-2) + String(c.term + 1)) : (String(c.year + 1).slice(-2) + '0');
        return Promise.all([
          fetchRetRows(pPfx + '0000', pNext + '0000', 'student_id, buyer_name, item_code, item_name, receipt_type, claim_status, edit_notes'),
          fetchRetRows(cPfx + '0000', cNext + '0000', 'student_id, item_name, receipt_type, claim_status, edit_notes'),
        ]);
      };
      let [prevData, curData] = await loadPair(prev, cur);
      if ((!prevData || prevData.length === 0) && !safePrevKey) {
        const { data: prevLatest, error: err2 } = await sb
          .from('receipts')
          .select('year_be, term')
          .eq('receipt_type', 'tuition')
          .or('claim_status.is.null,claim_status.neq.VOIDED')
          .gte('year_be', 2536)
          .in('term', [1, 2, 3, 4, 5])
          .or(`year_be.lt.${cur.year},and(year_be.eq.${cur.year},term.lt.${cur.term})`)
          .order('year_be', { ascending: false })
          .order('term', { ascending: false })
          .limit(1);
        if (!err2 && Array.isArray(prevLatest) && prevLatest[0] && prevLatest[0].year_be && prevLatest[0].term) {
          prev = { year: Number(prevLatest[0].year_be), term: Number(prevLatest[0].term) };
          [prevData, curData] = await loadPair(prev, cur);
        }
      }
      const prevKey = `${prev.year}/${prev.term}`;
      const curKey = `${cur.year}/${cur.term}`;
      const isValidRetRc = (r) => {
        if (!r || String(r.claim_status || '').toUpperCase() === 'VOIDED' || String(r.edit_notes || '').includes('[ยกเลิกใบเสร็จ') || !r.student_id) return false;
        const rt = String(r.receipt_type || '').trim().toLowerCase();
        return (!rt || rt === 'tuition') && !String(r.item_name || '').includes('ค่าธรรมเนียมย้ายคอร์ส');
      };
      const curSet = new Set();
      (curData || []).forEach((r) => { if (isValidRetRc(r)) curSet.add(String(r.student_id)); });
      const prevMap = new Map();
      (prevData || []).forEach((r) => { if (isValidRetRc(r)) prevMap.set(String(r.student_id), { name: r.buyer_name || '-', code: r.item_code || '-' }); });
      let returned = 0;
      const droppedList = [];
      prevMap.forEach((info, sid) => {
        if (curSet.has(sid)) returned += 1;
        else droppedList.push([sid, info.name, info.code]);
      });
      const totalPrev = prevMap.size;
      const pct = totalPrev > 0 ? ((returned * 100) / totalPrev).toFixed(1) : '0.0';
      const body = document.getElementById('ocaRoleSuiteModalBody');
      if (!body) return;
      body.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:12px;padding:10px 12px;background:#F8FAFC;border:1px solid #CBD5E1;border-radius:10px;">
          <label style="font-size:12px;font-weight:700;color:#334155;">เทอมก่อน:
            <select id="selRetPrevTerm" class="oca-input" style="height:32px;width:auto;min-width:140px;font-size:12.5px;font-weight:700;margin-left:4px;">${buildTermOpts(prevKey)}</select>
          </label>
          <span style="font-weight:800;color:#64748B;">→</span>
          <label style="font-size:12px;font-weight:700;color:#065F46;">เทอมเป้าหมาย:
            <select id="selRetCurTerm" class="oca-input" style="height:32px;width:auto;min-width:165px;font-size:12.5px;font-weight:700;margin-left:4px;">${buildTermOpts(curKey)}</select>
          </label>
          <button type="button" id="btnRecalcRetention" style="height:32px;padding:0 12px;border:none;border-radius:8px;background:#0369A1;color:#FFFFFF;font-size:12px;font-weight:700;cursor:pointer;">คำนวณใหม่</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:14px;">
          <div style="background:#F8FAFC;border:1px solid #CBD5E1;border-radius:10px;padding:12px;">
            <div style="font-size:12px;color:#475569;">เทอมก่อน (${esc(prev.term + '/' + prev.year)})</div>
            <div style="font-size:22px;font-weight:800;color:#0F172A;">${totalPrev.toLocaleString()} คน</div>
          </div>
          <div style="background:#ECFDF5;border:1px solid #10B981;border-radius:10px;padding:12px;">
            <div style="font-size:12px;color:#065F46;">กลับมาเรียนต่อ (${esc(cur.term + '/' + cur.year)})</div>
            <div style="font-size:22px;font-weight:800;color:#047857;">${returned.toLocaleString()} คน (${pct}%)</div>
          </div>
          <div style="background:#FEF3C7;border:1px solid #F59E0B;border-radius:10px;padding:12px;">
            <div style="font-size:12px;color:#92400E;">ยังไม่ลงเทอมใหม่</div>
            <div style="font-size:22px;font-weight:800;color:#92400E;">${droppedList.length.toLocaleString()} คน</div>
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;">
          <button type="button" id="btnExportNonReturningCsv" class="oca-btn-std-csv" style="border-radius:10px;padding:9px 14px;font-weight:700;cursor:pointer;">
            <i class="fa-solid fa-file-csv"></i> ดาวน์โหลดรายชื่อ น.ศ. ที่ยังไม่ลงเทอมใหม่ (${droppedList.length} คน)
          </button>
        </div>
      `;
      const recalcBtn = document.getElementById('btnRecalcRetention');
      const selPrevEl = document.getElementById('selRetPrevTerm');
      const selCurEl = document.getElementById('selRetCurTerm');
      const triggerRecalc = () => openTermRetentionModal(selPrevEl?.value, selCurEl?.value);
      if (recalcBtn) recalcBtn.addEventListener('click', triggerRecalc);
      if (selCurEl) {
        selCurEl.addEventListener('change', () => {
          const parsed = parseTk(selCurEl.value);
          const autoPrev = parsed ? prevOf(parsed.year, parsed.term) : prev;
          openTermRetentionModal(`${autoPrev.year}/${autoPrev.term}`, selCurEl.value);
        });
      }
      if (selPrevEl) selPrevEl.addEventListener('change', triggerRecalc);
      const expBtn = document.getElementById('btnExportNonReturningCsv');
      if (expBtn) {
        expBtn.addEventListener('click', () => {
          const fname = `oca_non_returning_${prev.year}_${prev.term}_to_${cur.year}_${cur.term}.csv`;
          if (global.OcaSharedUtils && typeof global.OcaSharedUtils.downloadExcelCsv === 'function') {
            global.OcaSharedUtils.downloadExcelCsv(fname, ['รหัสนักศึกษา', 'ชื่อ-สกุล', 'รหัสคอร์สเทอมก่อน'], droppedList, { textColumns: [0] });
          } else {
            downloadUtf8Csv(fname, [['Student ID', 'Full Name', 'Previous Course'], ...droppedList]);
          }
        });
      }
    } catch (err) {
      const body = document.getElementById('ocaRoleSuiteModalBody');
      if (body) body.innerHTML = `<div style="color:#B91C1C;padding:12px;">ไม่สามารถโหลดข้อมูล Retention ได้: ${esc(err.message || err)}</div>`;
    }
  }

  // ── ROLE 4: Teacher Monthly Hours Self-Service Summary ──────────────────
  async function openTeacherMonthlySummary(targetYm) {
    const sb = getSb();
    if (!sb) return;
    const lang = (global._currentSystemLang || 'th').toLowerCase();
    const t = (th, en, zh) => (lang === 'en' ? en : (lang === 'zh' ? zh : th));
    showRoleModal(t('สรุปชั่วโมงการสอนประจำเดือน (Teacher Self-Service)', 'Monthly Teaching Hours Summary', '月度授课工时统计'), `<div style="padding:20px;text-align:center;">${esc(t('กำลังโหลดบันทึกเวลา...', 'Loading timesheet...', '正在加载考勤记录...'))}</div>`, 660);
    try {
      const curUser = (typeof global.getSavedCurrentUser === 'function' ? global.getSavedCurrentUser() : null) || ((typeof currentUser !== 'undefined' && currentUser) ? currentUser : null);
      const uname = String((curUser && curUser.username) || '').trim().toLowerCase();
      if (!uname) {
        const body = document.getElementById('ocaRoleSuiteModalBody');
        if (body) body.innerHTML = `<div style="padding:16px;color:#64748B;">${esc(t('ไม่พบข้อมูลผู้ใช้งานปัจจุบัน', 'Current user not found', '未找到当前用户信息'))}</div>`;
        return;
      }
      const bkkToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
      const ym = (typeof targetYm === 'string' && /^\d{4}-\d{2}$/.test(targetYm)) ? targetYm : bkkToday.slice(0, 7);
      const [yy, mm] = ym.split('-').map(Number);
      const nextYm = mm === 12 ? `${yy + 1}-01` : `${yy}-${String(mm + 1).padStart(2, '0')}`;
      const monthStartIso = new Date(`${ym}-01T00:00:00+07:00`).toISOString();
      const monthEndIso = new Date(`${nextYm}-01T00:00:00+07:00`).toISOString();
      const escapedUname = uname.replace(/[%_]/g, (m) => `\\${m}`);
      const { data, error } = await sb
        .from('security_audit_logs')
        .select('action, username, created_at, details')
        .in('action', ['TEACHER_CLOCK_IN', 'TEACHER_CLOCK_OUT'])
        .ilike('username', escapedUname)
        .gte('created_at', monthStartIso)
        .lt('created_at', monthEndIso)
        .order('created_at', { ascending: true })
        .limit(1000);
      if (error) throw error;
      const byDay = new Map();
      const fmtTime = (ts) => ts ? new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ts)) + (lang === 'th' ? ' น.' : '') : '-';
      (data || []).forEach((r) => {
        if (String(r.username || '').trim().toLowerCase() !== uname) return;
        const dKey = r.created_at ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date(r.created_at)) : '';
        if (!dKey.startsWith(ym)) return;
        if (!byDay.has(dKey)) byDay.set(dKey, { events: [], note: '' });
        const slot = byDay.get(dKey);
        const ts = Date.parse(r.created_at);
        if (Number.isFinite(ts)) slot.events.push({ type: r.action === 'TEACHER_CLOCK_IN' ? 'IN' : 'OUT', ts });
        if (r.details && !slot.note) {
          try {
            const p = JSON.parse(r.details);
            slot.note = String((p && (p.auth_note || p.note || p.location)) || '').slice(0, 60);
          } catch (_) {
            slot.note = String(r.details).slice(0, 60);
          }
        }
      });
      const rows = Array.from(byDay.entries()).sort((a, b) => b[0].localeCompare(a[0]));
      let totalHours = 0;
      const bodyRows = rows.map(([dKey, slot]) => {
        slot.events.sort((a, b) => a.ts - b.ts);
        let dayMs = 0;
        let openIn = null;
        const pairs = [];
        slot.events.forEach((ev) => {
          if (ev.type === 'IN') {
            if (openIn === null) openIn = ev.ts;
          } else if (ev.type === 'OUT' && openIn !== null && ev.ts > openIn) {
            dayMs += (ev.ts - openIn);
            pairs.push(`${fmtTime(openIn)}–${fmtTime(ev.ts)}`);
            openIn = null;
          }
        });
        const hrs = dayMs / 3600000;
        totalHours += hrs;
        const pairStr = pairs.length ? pairs.join(', ') : (openIn !== null ? '' : (slot.events[0] ? `${slot.events[0].type} ${fmtTime(slot.events[0].ts)}` : '-'));
        const openStr = openIn !== null ? (pairs.length ? `, +IN ${fmtTime(openIn)}` : `IN ${fmtTime(openIn)}`) : '';
        const desc = `${pairStr}${openStr}${slot.note ? ` (${slot.note})` : ''}`;
        return `<tr><td style="padding:7px 8px;border-bottom:1px solid #E2E8F0;">${esc(dKey)}</td><td style="padding:7px 8px;border-bottom:1px solid #E2E8F0;">${esc(desc)}</td><td style="padding:7px 8px;border-bottom:1px solid #E2E8F0;text-align:right;font-weight:700;">${hrs.toFixed(2)} ${esc(t('ชม.', 'hrs', '小时'))}</td></tr>`;
      }).join('');
      const body = document.getElementById('ocaRoleSuiteModalBody');
      if (!body) return;
      body.innerHTML = `
        <div style="background:#ECFDF5;border:1px solid #10B981;border-radius:10px;padding:12px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div style="display:flex;align-items:center;gap:8px;">
            <input type="month" value="${esc(ym)}" onchange="if(this.value)window.openTeacherMonthlySummary(this.value)" style="padding:4px 8px;border:1px solid #10B981;border-radius:6px;font-weight:700;color:#065F46;background:#fff;">
            <span style="font-weight:700;color:#065F46;">(${rows.length} ${esc(t('วัน', 'days', '天'))})</span>
          </div>
          <strong style="font-size:18px;color:#047857;">${esc(t('รวม', 'Total', '合计'))} ${totalHours.toFixed(2)} ${esc(t('ชั่วโมง', 'hours', '小时'))}</strong>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead><tr style="background:#F1F5F9;color:#0F172A;"><th style="padding:8px;text-align:left;">${esc(t('วันที่', 'Date', '日期'))}</th><th style="padding:8px;text-align:left;">${esc(t('รายละเอียด', 'Details', '详情'))}</th><th style="padding:8px;text-align:right;">${esc(t('ชั่วโมง', 'Hours', '工时'))}</th></tr></thead>
          <tbody>${bodyRows || `<tr><td colspan="3" style="padding:16px;text-align:center;color:#64748B;">${esc(t('ยังไม่มีบันทึกชั่วโมงสอนในเดือนนี้', 'No teaching hours recorded this month', '本月暂无授课工时记录'))}</td></tr>`}</tbody>
        </table>
      `;
    } catch (err) {
      const body = document.getElementById('ocaRoleSuiteModalBody');
      if (body) body.innerHTML = `<div style="color:#B91C1C;padding:12px;">${esc(t('ไม่สามารถโหลดสรุปชั่วโมงได้:', 'Failed to load hours summary:', '无法加载工时统计：'))} ${esc(err.message || err)}</div>`;
    }
  }

  // ── ROLE 5: Registrar Seat-Cap Manager per Course ───────────────────────
  async function openSeatCapManager() {
    const sb = getSb();
    if (!sb) return;
    showRoleModal('กำหนดจำนวนรับสูงสุดต่อคอร์ส (Seat Cap Manager)', '<div style="padding:20px;text-align:center;">กำลังโหลดข้อมูลคอร์สและจำนวนรับ...</div>', 760);
    try {
      const [cRes, capRes] = await Promise.all([
        sb.from('courses').select('code, name, is_active').eq('is_active', true).order('code').limit(200),
        sb.from('fee_settings').select('key, amount').like('key', 'seat_cap:%').limit(500),
      ]);
      if (cRes.error) throw cRes.error;
      if (capRes.error) throw capRes.error;
      const capMap = new Map();
      (capRes.data || []).forEach((r) => capMap.set(String(r.key).replace('seat_cap:', ''), Number(r.amount || 0)));
      const rowsHtml = (cRes.data || []).map((c) => {
        const capVal = capMap.get(c.code) || 0;
        return `
          <tr>
            <td style="padding:7px 8px;border-bottom:1px solid #E2E8F0;font-weight:700;color:#0369A1;">${esc(c.code)}</td>
            <td style="padding:7px 8px;border-bottom:1px solid #E2E8F0;">${esc(c.name)}</td>
            <td style="padding:7px 8px;border-bottom:1px solid #E2E8F0;text-align:right;">
              <input type="number" min="0" max="999" data-seat-code="${esc(c.code)}" data-seat-name="${esc(c.name)}" value="${capVal}" style="width:84px;padding:5px 8px;border:1px solid #CBD5E1;border-radius:8px;text-align:right;color:#0F172A;background:#FFFFFF;" />
            </td>
          </tr>`;
      }).join('');
      const body = document.getElementById('ocaRoleSuiteModalBody');
      if (!body) return;
      body.innerHTML = `
        <p style="margin:0 0 10px;font-size:12.5px;color:#475569;">กำหนด 0 = ไม่จำกัดที่นั่ง • ค่าที่ตั้งจะบันทึกในฐานข้อมูลกลาง <code>fee_settings</code> ทันที</p>
        <div style="max-height:52dvh;overflow-y:auto;border:1px solid #E2E8F0;border-radius:10px;">
          <table style="width:100%;border-collapse:collapse;font-size:13px;">
            <thead><tr style="background:#F1F5F9;color:#0F172A;position:sticky;top:0;"><th style="padding:8px;text-align:left;">รหัส</th><th style="padding:8px;text-align:left;">ชื่อคอร์ส</th><th style="padding:8px;text-align:right;">รับสูงสุด (คน)</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
        <div style="margin-top:12px;display:flex;justify-content:flex-end;">
          <button type="button" id="btnSaveSeatCaps" class="oca-btn-std-save" style="border-radius:10px;padding:10px 18px;font-weight:700;cursor:pointer;"><i class="fa-solid fa-floppy-disk" style="margin-right:6px;"></i>บันทึก Seat Cap ทั้งหมด</button>
        </div>
      `;
      const saveBtn = document.getElementById('btnSaveSeatCaps');
      if (saveBtn) {
        saveBtn.addEventListener('click', async () => {
          saveBtn.disabled = true;
          try {
            const inputs = Array.from(body.querySelectorAll('input[data-seat-code]'));
            const payload = inputs.map((inp) => ({
              key: ('seat_cap:' + inp.getAttribute('data-seat-code')).slice(0, 50),
              name: String(inp.getAttribute('data-seat-name') || '').slice(0, 90),
              amount: Math.max(0, Number(inp.value || 0)),
              mode: 'SEAT_CAP',
              updated_at: new Date().toISOString(),
            }));
            const { error: upErr } = await sb.from('fee_settings').upsert(payload, { onConflict: 'key' });
            if (upErr) throw upErr;
            global.broadcastOcaDataSync?.('fee_settings', 'UPSERT', { key: 'cl_room_seat_caps' });
            if (typeof global.showToast === 'function') global.showToast('บันทึก Seat Cap สำเร็จ (' + payload.length + ' คอร์ส)', 'success');
            closeRoleModal();
          } catch (saveErr) {
            if (typeof global.showToast === 'function') global.showToast('บันทึก Seat Cap ล้มเหลว: ' + (saveErr.message || saveErr), 'error');
          } finally {
            saveBtn.disabled = false;
          }
        });
      }
    } catch (err) {
      const body = document.getElementById('ocaRoleSuiteModalBody');
      if (body) body.innerHTML = `<div style="color:#B91C1C;padding:12px;">โหลด Seat Cap ไม่สำเร็จ: ${esc(err.message || err)}</div>`;
    }
  }

  function injectBtn(container, id, label, bg, fg, handler) {
    if (!container || document.getElementById(id)) return;
    const btn = document.createElement('button');
    btn.id = id;
    btn.type = 'button';
    btn.innerHTML = label;
    btn.style.cssText = `background:${bg};color:${fg};border:none;border-radius:10px;padding:8px 12px;font-size:12.5px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;`;
    btn.addEventListener('click', handler);
    container.appendChild(btn);
  }

  function mountRoleToolbars() {
    try {
      const finBar = document.querySelector('#tabFinancial > div:first-child');
      injectBtn(finBar, 'btnRoleChannelCsv', '<i class="fa-solid fa-cash-register"></i> สรุปเงินสด vs โอน (CSV)', '#FEF3C7', '#78350F', exportDailyChannelReconciliation);
      document.getElementById('btnRoleChannelCsv')?.classList.add('oca-btn-std-csv');
      injectBtn(finBar, 'btnRoleRetentionReport', '<i class="fa-solid fa-chart-line"></i> วิเคราะห์อัตราเรียนต่อ', '#0F172A', '#FDE68A', openTermRetentionModal);

      const teacherBar = document.querySelector('#tabTeacher .oca-tp-control-ribbon') || document.querySelector('#tabTeacher > div:first-child');
      injectBtn(teacherBar, 'btnRoleTeacherHours', '<i class="fa-solid fa-clock"></i> สรุปชั่วโมงสอนเดือนนี้', '#047857', '#FFFFFF', openTeacherMonthlySummary);
      if (typeof ocaBindReceiptRoomCapacityListener === 'function') ocaBindReceiptRoomCapacityListener();
      if (typeof ocaPromoteTeacherMenuToTopLevel === 'function') ocaPromoteTeacherMenuToTopLevel();
      if (typeof ocaRenderTeacherGroupSwitcherBar === 'function') ocaRenderTeacherGroupSwitcherBar();
      ocaHideDuplicateStaffButtons();
      ocaApplyTeacherPortalRoleView();
      mountAndRenderRetentionChartCards();
      if (typeof global.OcaAutoSync === 'object' && global.OcaAutoSync && typeof global.OcaAutoSync.start === 'function') {
        global.OcaAutoSync.start();
      }
    } catch (_) {}
  }

  // [v800] Inline 5-Term Retention Combo Bar+Line Chart on BOTH Dashboard & Finance
  let _retChartsInst = { dash: null, fin: null };
  let _retLatestNonReturning = [];
  function buildRetentionCardHtml(prefix) {
    const csvBtn = prefix !== 'Dash'
      ? `<button type="button" class="oca-btn-std-csv" onclick="window.OcaRoleEnhancements && window.OcaRoleEnhancements.exportRetentionLatestCsv()" style="height:32px;padding:0 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px;"><i class="fa-solid fa-file-csv"></i> ส่งออก CSV ยังไม่ลงเทอมใหม่</button>`
      : '';
    const yearPill = prefix !== 'Dash'
      ? `<span id="lbl${prefix}RetYear" style="display:inline-flex;align-items:center;height:32px;padding:0 11px;border-radius:999px;background:#ECFDF5;color:#065F46;border:1px solid #A7F3D0;font-size:12px;font-weight:800;">ปีการศึกษา -</span>`
      : '';
    const subDesc = prefix === 'Dash'
      ? 'เปรียบเทียบนักศึกษาเทอมก่อนที่กลับมาเรียนต่อทั้ง 5 เทอม (ยึดตามปีการศึกษาด้านบนแดชบอร์ด)'
      : 'เปรียบเทียบนักศึกษาเทอมก่อนที่กลับมาเรียนต่อทั้ง 5 เทอม ประจำปีที่เจ้าหน้าที่ตั้งค่า';
    return `<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid var(--border-soft,#E2E8F0);">
      <div>
        <div style="font-size:15px;font-weight:800;color:var(--text-main,#0F172A);display:flex;align-items:center;gap:8px;"><i class="fa-solid fa-chart-column" style="color:#047857;"></i><span>วิเคราะห์อัตราการเรียนต่อระหว่างเทอม (ครบ 5 เทอม)</span></div>
        <div style="font-size:12px;color:var(--text-muted,#64748B);margin-top:2px;">${subDesc}</div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        ${yearPill}
        ${csvBtn}
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px;">
      <div class="oca-kpi-tone-blue" style="background:#EFF6FF;border:1px solid #93C5FD;border-radius:10px;padding:9px 12px;"><div class="oca-kpi-tone-title" style="font-size:11.5px;font-weight:700;color:#1E3A8A;">เฉลี่ยอัตราเรียนต่อทั้งปี (5 เทอม)</div><div id="kpi${prefix}RetAvg" class="oca-kpi-tone-val" style="font-size:20px;font-weight:800;color:#0369A1;font-family:monospace;">0.0%</div></div>
      <div class="oca-kpi-tone-green" style="background:#ECFDF5;border:1px solid #A7F3D0;border-radius:10px;padding:9px 12px;"><div class="oca-kpi-tone-title" style="font-size:11.5px;font-weight:700;color:#065F46;">กลับมาเรียนต่อสะสม</div><div id="kpi${prefix}RetSum" class="oca-kpi-tone-val" style="font-size:20px;font-weight:800;color:#047857;font-family:monospace;">0 คน</div></div>
      <div class="oca-kpi-tone-amber" style="background:#FFFBEB;border:1px solid #FCD34D;border-radius:10px;padding:9px 12px;"><div class="oca-kpi-tone-title" style="font-size:11.5px;font-weight:700;color:#92400E;">ยังไม่ลงเทอมถัดไป (เทอมล่าสุด)</div><div id="kpi${prefix}RetWait" class="oca-kpi-tone-val" style="font-size:20px;font-weight:800;color:#B45309;font-family:monospace;">0 คน</div></div>
    </div>
    <div style="position:relative;height:285px;width:100%;"><canvas id="canvas${prefix}Retention5T"></canvas></div>`;
  }
  async function mountAndRenderRetentionChartCards(targetYearBE) {
    const sb = getSb();
    const act = ocaResolveAuthoritativeActiveTerm();
    const yearBE = Number(targetYearBE || (document.getElementById('dashYearSelect')?.value) || act.yearBE || (new Date().getFullYear() + 543));
    const yy = String(yearBE).slice(-2);
    const prevYy = String(yearBE - 1).slice(-2);
    // Request sequence guard: prevents stale async renders (e.g. 2569) from overwriting newer year (2570)
    const _reqSeq = (mountAndRenderRetentionChartCards._seq = (mountAndRenderRetentionChartCards._seq || 0) + 1);
    const _cacheMap = (mountAndRenderRetentionChartCards._cache = mountAndRenderRetentionChartCards._cache || new Map());
    const dashTab = document.getElementById('tabDashboard');
    if (dashTab && !document.getElementById('cardDashRetention5T')) {
      const c = document.createElement('div');
      c.id = 'cardDashRetention5T';
      c.className = 'oca-chart-card';
      c.style.cssText = 'margin-top:16px;padding:14px 16px;border:1px solid #CBD5E1;border-radius:12px;background:var(--bg-card,#FFFFFF);';
      c.innerHTML = buildRetentionCardHtml('Dash');
      dashTab.appendChild(c);
    }
    const finAnchor = document.getElementById('boxFin16ChartsGrid') || document.getElementById('tabFinancial');
    if (finAnchor && !document.getElementById('cardFinRetention5T')) {
      const cf = document.createElement('div');
      cf.id = 'cardFinRetention5T';
      cf.className = 'oca-chart-card';
      cf.style.cssText = 'margin:14px 0;padding:14px 16px;border:1px solid #CBD5E1;border-radius:12px;background:var(--bg-card,#FFFFFF);';
      cf.innerHTML = buildRetentionCardHtml('Fin');
      if (finAnchor.id === 'boxFin16ChartsGrid' && finAnchor.parentNode) finAnchor.parentNode.insertBefore(cf, finAnchor.nextSibling);
      else finAnchor.appendChild(cf);
    }
    if (!sb) return;
    try {
      const _rLang = String(global._currentSystemLang || document.documentElement.lang || 'th').toLowerCase().slice(0, 2);
      const _retChartT = (th, en, zh) => (_rLang === 'zh' ? zh : (_rLang === 'en' ? en : th));
      const _retLbl = (n, prev) => _retChartT(`เทอม ${n} (เทียบ ${prev})`, `Term ${n} (vs ${prev})`, `第${n}学期（对比 ${prev}）`);
      const pairs = [
        { p: `${prevYy}5`, c: `${yy}1`, termNo: 1, prevTerm: `5/${prevYy}`, lbl: _retLbl(1, `5/${prevYy}`) },
        { p: `${yy}1`, c: `${yy}2`, termNo: 2, prevTerm: `1/${yy}`, lbl: _retLbl(2, `1/${yy}`) },
        { p: `${yy}2`, c: `${yy}3`, termNo: 3, prevTerm: `2/${yy}`, lbl: _retLbl(3, `2/${yy}`) },
        { p: `${yy}3`, c: `${yy}4`, termNo: 4, prevTerm: `3/${yy}`, lbl: _retLbl(4, `3/${yy}`) },
        { p: `${yy}4`, c: `${yy}5`, termNo: 5, prevTerm: `4/${yy}`, lbl: _retLbl(5, `4/${yy}`) }
      ];
      const retArr = [], waitArr = [], pctArr = [];
      let totalRet = 0, pctSum = 0, pctCnt = 0, latestWait = 0;
      _retLatestNonReturning = [];
      let _retLatestTermPair = null;
      global._retLastLoadedYearBE = yearBE;

      // JWT Ready Guard: wait for Staff access token before firing SECURITY DEFINER RPC
      let hasStaffToken = false;
      try {
        hasStaffToken = (typeof sessionStorage !== 'undefined') && Boolean(sessionStorage.getItem('oca_staff_sb_auth'));
        if (hasStaffToken && sb.auth && typeof sb.auth.getSession === 'function') {
          const _sessRes = await sb.auth.getSession();
          hasStaffToken = Boolean(_sessRes && _sessRes.data && _sessRes.data.session && _sessRes.data.session.access_token);
        }
      } catch (_) { hasStaffToken = false; }
      if (!hasStaffToken) {
        if (!mountAndRenderRetentionChartCards._jwtRetried) {
          mountAndRenderRetentionChartCards._jwtRetried = true;
          setTimeout(() => { mountAndRenderRetentionChartCards(targetYearBE); }, 1500);
        }
        return;
      }
      mountAndRenderRetentionChartCards._jwtRetried = false;

      // Fast path: 5m in-memory + sessionStorage cache + in-flight dedup (prevents boot stampede timeouts!)
      let usedFastRpc = false;
      try {
        const retSsKey = `oca_ret5_cache_v1_${yearBE}`;
        let cachedEntry = _cacheMap.get(yearBE);
        if (!cachedEntry || (Date.now() - cachedEntry.ts) >= 300000) {
          try {
            const ssRaw = sessionStorage.getItem(retSsKey);
            if (ssRaw) {
              const ssObj = JSON.parse(ssRaw);
              if (ssObj && ssObj.ts && Array.isArray(ssObj.data) && ssObj.data.length === 5 && (Date.now() - ssObj.ts) < 300000) {
                cachedEntry = ssObj;
                _cacheMap.set(yearBE, ssObj);
              }
            }
          } catch (_) {}
        }
        let rpcData = null;
        let rpcErr = null;
        if (cachedEntry && (Date.now() - cachedEntry.ts) < 300000) {
          rpcData = cachedEntry.data;
        } else {
          const _inflightMap = (mountAndRenderRetentionChartCards._inflight = mountAndRenderRetentionChartCards._inflight || new Map());
          let p = _inflightMap.get(yearBE);
          if (!p) {
            p = Promise.resolve(sb.rpc('get_oca_retention_5term_summary', { p_year_be: yearBE }))
              .finally(() => { _inflightMap.delete(yearBE); });
            _inflightMap.set(yearBE, p);
          }
          const r = await p;
          rpcData = r && r.data;
          rpcErr = r && r.error;
          if (!rpcErr && Array.isArray(rpcData) && rpcData.length === 5) {
            const entry = { ts: Date.now(), data: rpcData };
            _cacheMap.set(yearBE, entry);
            try { sessionStorage.setItem(retSsKey, JSON.stringify(entry)); } catch (_) {}
          }
        }
        if (_reqSeq !== mountAndRenderRetentionChartCards._seq) return;
        if (!rpcErr && Array.isArray(rpcData) && rpcData.length === 5) {
          usedFastRpc = true;
          rpcData.forEach((row) => {
            const prevTotal = Math.max(0, Number(row && row.prev_total || 0));
            const ret = Math.max(0, Number(row && row.returned || 0));
            const wait = Math.max(0, prevTotal - ret);
            const pct = prevTotal > 0 ? Number(((ret * 100) / prevTotal).toFixed(1)) : 0;
            retArr.push(ret); waitArr.push(wait); pctArr.push(pct);
            totalRet += ret;
            if (prevTotal > 0) {
              pctSum += pct; pctCnt += 1; latestWait = wait;
              _retLatestTermPair = { prevKey: String(row.prev_key || ''), curKey: String(row.cur_key || '') };
            }
          });
          global._retLatestTermPair = _retLatestTermPair;
        }
      } catch (_) { usedFastRpc = false; }
      if (_reqSeq !== mountAndRenderRetentionChartCards._seq) return;

      if (!usedFastRpc) {
        const minRc = `${prevYy}50000`;
        const maxRc = `${String(yearBE + 1).slice(-2)}00000`;
        const rows = (typeof global.fetchAllPaginatedSupabaseRows === 'function')
          ? await global.fetchAllPaginatedSupabaseRows(() => sb.from('receipts').select('receipt_no, student_id, buyer_name, item_code, item_name, receipt_type, claim_status, edit_notes').gte('receipt_no', minRc).lt('receipt_no', maxRc).or('claim_status.is.null,claim_status.neq.VOIDED').order('receipt_no', { ascending: true }), 1000, 15000)
          : [];
        const bucket = new Map();
        (rows || []).forEach((r) => {
          if (!r || !r.student_id || String(r.claim_status || '').toUpperCase() === 'VOIDED' || String(r.edit_notes || '').includes('[ยกเลิกใบเสร็จ')) return;
          const rt = String(r.receipt_type || '').trim().toLowerCase();
          if (rt && rt !== 'tuition') return;
          if (String(r.item_name || '').includes('ค่าธรรมเนียมย้ายคอร์ส')) return;
          const rc = String(r.receipt_no || '');
          if (rc.length < 3) return;
          const key = rc.slice(0, 3);
          if (!bucket.has(key)) bucket.set(key, new Map());
          bucket.get(key).set(String(r.student_id), [String(r.student_id), r.buyer_name || '-', r.item_code || '-']);
        });
        if (_reqSeq !== mountAndRenderRetentionChartCards._seq) return;
        pairs.forEach((pr) => {
          const pMap = bucket.get(pr.p) || new Map();
          const cMap = bucket.get(pr.c) || new Map();
          let ret = 0; const dropped = [];
          pMap.forEach((info, sid) => { if (cMap.has(sid)) ret += 1; else dropped.push(info); });
          const wait = Math.max(0, pMap.size - ret);
          const pct = pMap.size > 0 ? Number(((ret * 100) / pMap.size).toFixed(1)) : 0;
          retArr.push(ret); waitArr.push(wait); pctArr.push(pct);
          totalRet += ret;
          if (pMap.size > 0) { pctSum += pct; pctCnt += 1; latestWait = wait; _retLatestNonReturning = dropped; }
        });
      }
      const avgPct = pctCnt > 0 ? (pctSum / pctCnt).toFixed(1) : '0.0';
      const ChartLib = global.Chart;
      ['Dash', 'Fin'].forEach((pfx) => {
        const yEl = document.getElementById(`lbl${pfx}RetYear`); if (yEl) yEl.textContent = `ปีการศึกษา ${yearBE}`;
        const aEl = document.getElementById(`kpi${pfx}RetAvg`); if (aEl) aEl.textContent = `${avgPct}%`;
        const sEl = document.getElementById(`kpi${pfx}RetSum`); if (sEl) sEl.textContent = `${totalRet.toLocaleString()} คน`;
        const wEl = document.getElementById(`kpi${pfx}RetWait`); if (wEl) wEl.textContent = `${latestWait.toLocaleString()} คน`;
        const cv = document.getElementById(`canvas${pfx}Retention5T`);
        if (!ChartLib || !cv) return;
        const key = pfx === 'Dash' ? 'dash' : 'fin';
        if (_retChartsInst[key]) { try { _retChartsInst[key].destroy(); } catch (_) {} _retChartsInst[key] = null; }
        const _cp = ocaGetChartThemePalette();
        _retChartsInst[key] = new ChartLib(cv.getContext('2d'), {
          data: {
            labels: pairs.map((x) => x.lbl),
            datasets: [
              { type: 'bar', label: _retChartT('กลับมาเรียนต่อ (คน)', 'Returning (students)', '续报人数（人）'), data: retArr, backgroundColor: '#047857', borderRadius: 6, maxBarThickness: 44, stack: 'ret', yAxisID: 'y' },
              { type: 'bar', label: _retChartT('ยังไม่ลงเทอมถัดไป (คน)', 'Not Enrolled (students)', '未续报人数（人）'), data: waitArr, backgroundColor: '#F59E0B', borderRadius: 6, maxBarThickness: 44, stack: 'ret', yAxisID: 'y' },
              { type: 'line', label: _retChartT('อัตราเรียนต่อ (%)', 'Retention Rate (%)', '续报率（%）'), data: pctArr, borderColor: _cp.yRightColor, backgroundColor: _cp.yRightColor, borderWidth: 2.5, pointRadius: 5, tension: 0.3, yAxisID: 'yPct' }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: { legend: { position: 'top', labels: { color: _cp.legendColor, boxWidth: 12, font: { size: 11.5 } } }, tooltip: { backgroundColor: '#0F172A', titleColor: '#F8FAFC', bodyColor: '#FFFFFF', padding: 10 } },
            scales: {
              x: { stacked: true, grid: { color: _cp.gridColor }, ticks: { color: _cp.tickColor, font: { size: 11.5, weight: '700' } } },
              y: { stacked: true, beginAtZero: true, grid: { color: _cp.gridColor }, ticks: { precision: 0, color: _cp.tickColor } },
              yPct: { position: 'right', min: 0, max: 100, grid: { drawOnChartArea: false }, ticks: { color: _cp.yRightColor, callback: (v) => v + '%' } }
            }
          }
        });
      });
    } catch (e) { console.warn('[Retention5T] load warn:', e && e.message ? e.message : e); }
  }
  async function exportRetentionLatestCsv() {
    try {
      const sb = getSb();
      const pair = global._retLatestTermPair;
      if ((!Array.isArray(_retLatestNonReturning) || _retLatestNonReturning.length === 0) && sb && pair && pair.prevKey && pair.curKey) {
        const fetchPrefix = async (pfx) => {
          const lo = `${pfx}0000`;
          const hi = `${pfx}9999`;
          return (typeof global.fetchAllPaginatedSupabaseRows === 'function')
            ? await global.fetchAllPaginatedSupabaseRows(() => sb.from('receipts').select('receipt_no, student_id, buyer_name, item_code, item_name, receipt_type, claim_status, edit_notes').gte('receipt_no', lo).lte('receipt_no', hi).or('claim_status.is.null,claim_status.neq.VOIDED').order('receipt_no', { ascending: true }), 1000, 10000)
            : [];
        };
        const [prevRows, curRows] = await Promise.all([fetchPrefix(pair.prevKey), fetchPrefix(pair.curKey)]);
        const isValidTuition = (r) => {
          if (!r || !r.student_id || String(r.claim_status || '').toUpperCase() === 'VOIDED' || String(r.edit_notes || '').includes('[ยกเลิกใบเสร็จ')) return false;
          const rt = String(r.receipt_type || '').trim().toLowerCase();
          if (rt && rt !== 'tuition') return false;
          if (String(r.item_name || '').includes('ค่าธรรมเนียมย้ายคอร์ส')) return false;
          return true;
        };
        const curSet = new Set();
        (curRows || []).forEach((r) => { if (isValidTuition(r)) curSet.add(String(r.student_id)); });
        const prevMap = new Map();
        (prevRows || []).forEach((r) => { if (isValidTuition(r)) prevMap.set(String(r.student_id), [String(r.student_id), r.buyer_name || '-', r.item_code || '-']); });
        const dropped = [];
        prevMap.forEach((info, sid) => { if (!curSet.has(sid)) dropped.push(info); });
        _retLatestNonReturning = dropped;
      }
      if (!Array.isArray(_retLatestNonReturning) || _retLatestNonReturning.length === 0) {
        if (typeof global.showToast === 'function') global.showToast('ไม่มีรายชื่อนักศึกษาที่ยังไม่ลงเทอมถัดไป', '', 'info');
        return;
      }
      if (global.OcaSharedUtils && global.OcaSharedUtils.downloadExcelCsv) {
        global.OcaSharedUtils.downloadExcelCsv(`OCA_NonReturning_${new Date().toISOString().slice(0, 10)}.csv`, ['รหัสนักศึกษา', 'ชื่อ-นามสกุล', 'รหัสคอร์สเดิม'], _retLatestNonReturning);
      }
    } catch (err) {
      if (typeof global.showToast === 'function') global.showToast('ส่งออก CSV ไม่สำเร็จ', (err && err.message) || '', 'error');
    }
  }
  function ocaGetChartThemePalette() {
    const isDark = (document.documentElement && document.documentElement.getAttribute('data-theme') === 'dark') ||
      (document.body && document.body.getAttribute('data-theme') === 'dark');
    return {
      isDark: Boolean(isDark),
      tickColor: isDark ? '#E2E8F0' : '#334155',
      legendColor: isDark ? '#F1F5F9' : '#0F172A',
      gridColor: isDark ? 'rgba(148,163,184,0.18)' : 'rgba(148,163,184,0.22)',
      yRightColor: isDark ? '#38BDF8' : '#0369A1'
    };
  }
  function ocaSyncAllChartJsThemes() {
    const ChartLib = global.Chart;
    if (!ChartLib || !ChartLib.instances) return;
    const pal = ocaGetChartThemePalette();
    const list = Array.isArray(ChartLib.instances) ? ChartLib.instances : Object.values(ChartLib.instances);
    list.forEach((inst) => {
      if (!inst || !inst.config || !inst.config.options) return;
      try {
        const opts = inst.config.options;
        if (opts.plugins && opts.plugins.legend && opts.plugins.legend.labels) {
          opts.plugins.legend.labels.color = pal.legendColor;
        }
        if (opts.scales && typeof opts.scales === 'object') {
          Object.keys(opts.scales).forEach((sKey) => {
            const sc = opts.scales[sKey];
            if (!sc || typeof sc !== 'object') return;
            sc.ticks = Object.assign({}, sc.ticks || {}, {
              color: (sKey === 'yPct' || sc.position === 'right') ? pal.yRightColor : pal.tickColor
            });
            if (sc.grid && sc.grid.display !== false && sc.grid.drawOnChartArea !== false) {
              sc.grid = Object.assign({}, sc.grid, { color: pal.gridColor });
            }
          });
        }
        if (typeof inst.update === 'function') inst.update('none');
      } catch (_) {}
    });
  }
  global.ocaGetChartThemePalette = ocaGetChartThemePalette;
  global.ocaSyncAllChartJsThemes = ocaSyncAllChartJsThemes;
  if (typeof MutationObserver === 'function' && document.documentElement && !global._ocaChartThemeObs) {
    let _ctTimer = null;
    global._ocaChartThemeObs = new MutationObserver(() => {
      if (_ctTimer) clearTimeout(_ctTimer);
      _ctTimer = setTimeout(() => { ocaSyncAllChartJsThemes(); }, 30);
    });
    global._ocaChartThemeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }
  global.mountAndRenderRetentionChartCards = mountAndRenderRetentionChartCards;
  global.OcaRoleEnhancements = global.OcaRoleEnhancements || {};
  global.OcaRoleEnhancements.mountAndRenderRetentionChartCards = mountAndRenderRetentionChartCards;
  global.OcaRoleEnhancements.exportRetentionLatestCsv = exportRetentionLatestCsv;

  // [v801] Option A: Non-teacher roles see ONLY Clock-In/Out & Attendance History table (no duplicate Student Attendance UI)
  function ocaApplyTeacherPortalRoleView() {
    try {
      const u = (typeof global.curUser === 'function' ? global.curUser() : null) || global.loggedInUser || global.currentUser || {};
      const role = String(u.role || '').trim();
      const isTeacherRole = /teacher|ครู/i.test(role);
      const attPanel = document.getElementById('panelTeacherAttendance');
      const crmPanel = document.getElementById('panelTeacherContacts');
      const tabAttBtn = document.getElementById('btnTeacherTabAttendance');
      const tabSwitcher = tabAttBtn ? tabAttBtn.closest('div[style*="border-radius"], div[style*="justify-content:space-between"]') : null;
      if (!isTeacherRole && role) {
        if (attPanel) attPanel.style.display = 'none';
        if (crmPanel) crmPanel.style.display = 'none';
        if (tabSwitcher) tabSwitcher.style.display = 'none';
      } else {
        if (attPanel && attPanel.style.display === 'none' && !document.getElementById('btnTeacherTabContacts')?.classList.contains('active')) {
          attPanel.style.display = '';
        }
        if (tabSwitcher) tabSwitcher.style.display = '';
      }
      const grpBar = document.getElementById('ocaTeacherMultiGroupBar');
      const ddWrap = document.querySelector('#tabTeacher .oca-tp-course-group-select-wrap');
      if (ddWrap) ddWrap.style.display = (grpBar && grpBar.style.display !== 'none') ? 'none' : '';
    } catch (_) {}
  }
  global.ocaApplyTeacherPortalRoleView = ocaApplyTeacherPortalRoleView;
  function ocaHideDuplicateStaffButtons() {
    [
      '#btnRoleChannelCsv',
      '#btnRoleRetentionReport',
      '#btnOpenDailyShiftClosingReceipts',
      '#btnRoleTeacherHours',
      '#btnFinShortcutExamReg',
      '#btnFinShortcutTextbookSales',
      '#btnOpenDailyShiftClosingFin',
      '#modalTransferCourse button[onclick*="transferJumpToCashierReceipt"]',
      'button[onclick*="applyDefaultTerm695ToCourseModal"]',
      'button[onclick*="applyDefaultTerm695ToCourseGroupManager"]',
      '#btnRefreshFinSlipsQueue',
      '#btnRefreshClaimLogs',
      '#txtRefreshContactsBtn',
      'button[onclick*="loadExamConfigsFromDb"]',
      'button[onclick*="loadKioskCategoryLocksFromDb"]',
      'button[onclick*="loadTextbooksData()"]',
      'button[onclick*="loadCourseBreakdownReport()"]',
      'button[onclick*="loadDeferralReport()"]',
      'button[onclick*="loadTextbookSalesReport(true)"]',
      'button[onclick*="loadExamRegReport(true)"]',
      'button[onclick*="loadExamRoomsReport(true)"]',
      'button[onclick*="loadMinistryReport(true)"]',
      'button[onclick*="renderAppSettingsInspector"]'
    ].forEach((sel) => {
      document.querySelectorAll(sel).forEach((el) => {
        el.style.setProperty('display', 'none', 'important');
      });
    });
  }
  global.ocaHideDuplicateStaffButtons = ocaHideDuplicateStaffButtons;

  // [v700/v714] OcaAutoSync: Background delta watcher (10s on slip views, 20s elsewhere) + Realtime broadcast + visibilitychange + global slip badge sync
  const OcaAutoSync = (function () {
    const _lastSig = Object.create(null);
    let _lastGlobalSlipSig = '';
    let _started = false;
    let _hiddenAt = 0;
    let _checking = false;
    let _debounceTimer = null;
    let _tickCount = 0;

    function isVisible(id) {
      const el = document.getElementById(id);
      if (!el) return false;
      const st = window.getComputedStyle(el);
      return st.display !== 'none' && st.visibility !== 'hidden' && el.offsetParent !== null;
    }

    function detectActiveViewKey() {
      if (isVisible('tabHskCenter')) return 'hsk';
      if (isVisible('tabFinancial')) return 'financial';
      if (isVisible('tabReport')) return 'report';
      if (isVisible('tabTextbooks')) return 'textbooks';
      if (isVisible('tabTeacher')) return 'teacher';
      if (isVisible('tabCourses')) return 'courses';
      return 'other';
    }

    function refreshActiveView(viewKey, silent) {
      try {
        if (viewKey === 'hsk') {
          global._ocaFinSlipsCache = null;
          if (global.OcaExternalExamStaff && typeof global.OcaExternalExamStaff.loadHskCenterData === 'function') {
            global.OcaExternalExamStaff.loadHskCenterData();
          }
        } else if (viewKey === 'financial') {
          global._ocaFinSlipsCache = null;
          if (typeof global.loadPendingSlipsQueue === 'function') global.loadPendingSlipsQueue();
          if (typeof global.renderFinancialEmbeddedSlipsQueue === 'function') global.renderFinancialEmbeddedSlipsQueue(false);
        } else if (viewKey === 'report') {
          if (isVisible('subviewReportNewStudents') && global.OcaNewStudentsReport && typeof global.OcaNewStudentsReport.openReportSubTab === 'function') {
            global.OcaNewStudentsReport.openReportSubTab();
          } else if (isVisible('subviewReportMinistry') && typeof global.loadMinistryReport === 'function') {
            global.loadMinistryReport(true);
          } else if (isVisible('subviewReportCourseBreakdown') && typeof global.loadCourseBreakdownReport === 'function') {
            global.loadCourseBreakdownReport();
          } else if (isVisible('subviewReportDeferral') && typeof global.loadDeferralReport === 'function') {
            global.loadDeferralReport();
          } else if (isVisible('subviewReportTextbookSales') && typeof global.loadTextbookSalesReport === 'function') {
            global.loadTextbookSalesReport(true);
          } else if (isVisible('subviewReportExamReg') && typeof global.loadExamRegReport === 'function') {
            global.loadExamRegReport(true);
          } else if (isVisible('subviewReportExamRooms') && typeof global.loadExamRoomsReport === 'function') {
            global.loadExamRoomsReport(true);
          }
        } else if (viewKey === 'textbooks') {
          if (typeof global.loadTextbookClaimLogs === 'function') global.loadTextbookClaimLogs(true);
          if (typeof global.loadTextbooksData === 'function') global.loadTextbooksData();
        } else if (viewKey === 'teacher') {
          if (typeof global.loadTeacherCourseContacts === 'function') global.loadTeacherCourseContacts();
        } else if (viewKey === 'courses') {
          if (typeof global.loadExamConfigsFromDb === 'function') global.loadExamConfigsFromDb(true);
          if (typeof global.loadKioskCategoryLocksFromDb === 'function') global.loadKioskCategoryLocksFromDb(true);
        }
        if (!silent && typeof global.showToast === 'function') {
          const msg = (viewKey === 'financial' || viewKey === 'hsk')
            ? 'มีสลิปโอนเงินใหม่เข้ามา — อัปเดตคิวอัตโนมัติแล้ว'
            : 'อัปเดตข้อมูลล่าสุดอัตโนมัติแล้ว';
          global.showToast(msg, '', '✓', 2600);
        }
      } catch (err) {
        console.warn('[OcaAutoSync] refresh err:', err && err.message ? err.message : err);
      }
    }

    async function checkNow(forceTick) {
      if (_checking || document.visibilityState !== 'visible') return;
      const _rtJoined = Boolean(global._ocaRealtimeChannel && global._ocaRealtimeChannel.state === 'joined');
      if (!forceTick && _rtJoined && (Date.now() - Number(OcaAutoSync._lastCheckAt || 0)) < 40000) return;
      const sb = getSb();
      if (!sb) return;
      const user = typeof global.getSavedCurrentUser === 'function' ? global.getSavedCurrentUser() : null;
      if (!user) return;
      const viewKey = detectActiveViewKey();
      _tickCount = (_tickCount + 1) % 10;
      if (!forceTick && !_rtJoined && viewKey !== 'financial' && viewKey !== 'hsk' && (_tickCount % 5 !== 0)) return;
      if (!forceTick && !_rtJoined && (viewKey === 'financial' || viewKey === 'hsk') && (_tickCount % 2 !== 0)) return;
      OcaAutoSync._lastCheckAt = Date.now();
      _checking = true;
      try {
        if (viewKey === 'other' || viewKey === 'report' || viewKey === 'textbooks' || viewKey === 'teacher' || viewKey === 'courses') {
          const [{ data: pRow }, { data: eRow }] = await Promise.all([
            sb.from('fee_settings').select('updated_at').like('key', 'pending_slip%').order('updated_at', { ascending: false }).limit(1),
            sb.from('hsk_external_registrations').select('updated_at').order('updated_at', { ascending: false }).limit(1)
          ]);
          const gSig = `${(pRow && pRow[0] && pRow[0].updated_at) || ''}|${(eRow && eRow[0] && eRow[0].updated_at) || ''}`;
          const selfRecent = (Date.now() - Number(global._ocaLastSelfSyncTs || 0)) < 6000;
          if (_lastGlobalSlipSig && gSig !== '|' && gSig !== _lastGlobalSlipSig && !selfRecent) {
            global._ocaFinSlipsCache = null;
            if (typeof global.loadPendingSlipsQueue === 'function') global.loadPendingSlipsQueue();
            if (global.OcaExternalExamStaff && typeof global.OcaExternalExamStaff.loadHskCenterData === 'function') {
              global.OcaExternalExamStaff.loadHskCenterData();
            }
            if (typeof global.showToast === 'function') {
              global.showToast('มีสลิปโอนเงินใหม่เข้ามา', 'อัปเดตตัวเลขแจ้งเตือนที่เมนูซ้ายแล้ว', 'info', 3000);
            }
          }
          _lastGlobalSlipSig = gSig;
          return;
        }
        const parts = [];
        if (viewKey === 'financial') {
          const [{ data: pRow }, { data: rRow }] = await Promise.all([
            sb.from('fee_settings').select('updated_at').like('key', 'pending_slip%').order('updated_at', { ascending: false }).limit(1),
            sb.from('receipts').select('created_at').order('created_at', { ascending: false }).limit(1)
          ]);
          parts.push((pRow && pRow[0] && pRow[0].updated_at) || '', (rRow && rRow[0] && rRow[0].created_at) || '');
        } else if (viewKey === 'hsk') {
          const [{ data: eRow }, { data: pRow }, { data: rRow }] = await Promise.all([
            sb.from('hsk_external_registrations').select('updated_at').order('updated_at', { ascending: false }).limit(1),
            sb.from('fee_settings').select('updated_at').like('key', 'pending_slip%').order('updated_at', { ascending: false }).limit(1),
            sb.from('receipts').select('created_at').eq('receipt_type', 'exam').order('created_at', { ascending: false }).limit(1)
          ]);
          parts.push((eRow && eRow[0] && eRow[0].updated_at) || '', (pRow && pRow[0] && pRow[0].updated_at) || '', (rRow && rRow[0] && rRow[0].created_at) || '');
        }
        const sig = parts.join('|');
        const prev = _lastSig[viewKey];
        const selfRecent = (Date.now() - Number(global._ocaLastSelfSyncTs || 0)) < 8000;
        const hasRealData = Boolean(sig.replace(/\|/g, '').trim());
        _lastSig[viewKey] = sig;
        if (prev !== undefined && hasRealData && prev !== sig && !selfRecent) {
          refreshActiveView(viewKey, false);
        }
      } catch (err) {
        console.warn('[OcaAutoSync] checkNow warn:', err && err.message ? err.message : err);
      } finally {
        _checking = false;
      }
    }

    function notifyTableChanged(tableName, record) {
      if ((Date.now() - Number(global._ocaLastSelfSyncTs || 0)) < 8000) return;
      const t = String(tableName || '').toLowerCase();
      if (t === 'fee_settings') {
        const k = String((record && record.key) || '').toLowerCase();
        if (k && !/^(pending_slip|exam_cfg|kiosk_cat_lock|online_enroll)/.test(k)) return;
      }
      if (_debounceTimer) clearTimeout(_debounceTimer);
      _debounceTimer = setTimeout(() => {
        const viewKey = detectActiveViewKey();
        if (t === 'fee_settings' || t === 'receipts' || t === 'hsk_external_registrations') {
          global._ocaFinSlipsCache = null;
        }
        if (viewKey === 'other') {
          if (t === 'fee_settings' && typeof global.loadPendingSlipsQueue === 'function') global.loadPendingSlipsQueue();
          if ((t === 'fee_settings' || t === 'hsk_external_registrations') && global.OcaExternalExamStaff && typeof global.OcaExternalExamStaff.loadHskCenterData === 'function') {
            global.OcaExternalExamStaff.loadHskCenterData();
          }
          return;
        }
        if (['students', 'receipts', 'fee_settings', 'hsk_external_registrations', 'textbooks', 'courses'].includes(t)) {
          refreshActiveView(viewKey, true);
        }
      }, 1200);
    }

    function start() {
      if (_started) return;
      _started = true;
      if (global._ocaAutoSyncTimer) clearInterval(global._ocaAutoSyncTimer);
      global._ocaAutoSyncTimer = setInterval(() => checkNow(false), 10000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          _hiddenAt = Date.now();
        } else if (document.visibilityState === 'visible' && _hiddenAt && Date.now() - _hiddenAt > 10000) {
          checkNow(true);
        }
      });
      if (typeof global.handleRealtimeBroadcast === 'function' && !global.handleRealtimeBroadcast.__ocaAutoSyncWrapped) {
        const origB = global.handleRealtimeBroadcast;
        const wrappedB = function (tbl, payload) {
          const r = origB.apply(this, arguments);
          notifyTableChanged(tbl);
          return r;
        };
        wrappedB.__ocaAutoSyncWrapped = true;
        global.handleRealtimeBroadcast = wrappedB;
      }
    }

    return { start, checkNow, notifyTableChanged };
  })();
  global.OcaAutoSync = OcaAutoSync;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountRoleToolbars);
    else mountRoleToolbars();
  }

  // [v633] 1. Staff-configurable Learning Mode per Course (course_mode_<id> in fee_settings)
  global._ocaCourseModesMap = global._ocaCourseModesMap || {};
  function ocaEnsureCourseModeField() {
    const selAud = document.getElementById('selCourseAudience');
    if (!selAud || !selAud.parentElement || document.getElementById('selCourseLearningMode')) return document.getElementById('selCourseLearningMode');
    const wrap = document.createElement('div');
    wrap.style.cssText = 'grid-column:span 3 / span 3;';
    wrap.innerHTML = `<label class="oca-label" for="selCourseLearningMode" style="margin-bottom:5px; font-size:12px;">รูปแบบการเรียน (Learning Mode) *</label>
      <select id="selCourseLearningMode" class="oca-input" style="height:34px; font-size:12px; color-scheme:light; background-color:#ffffff; background:#ffffff; color:#0f172a; font-weight:600;">
        <option value="Onsite">Onsite (เรียนที่สถาบัน)</option>
        <option value="Online">Online (เรียนออนไลน์)</option>
        <option value="Hybrid">Hybrid (เรียนผสมผสาน)</option>
        <option value="Flexible">Flexible (ให้นักศึกษาเลือกเองได้)</option>
      </select>`;
    selAud.parentElement.parentNode.insertBefore(wrap, selAud.parentElement.nextSibling);
    return document.getElementById('selCourseLearningMode');
  }
  function ocaSyncCourseLearningModeForModal(item) {
    const sel = ocaEnsureCourseModeField();
    if (!sel) return;
    if (!item) { sel.value = 'Onsite'; return; }
    const map = global._ocaCourseModesMap || {};
    const cid = String(item.id || '').trim();
    const ccode = String(item.code || '').trim();
    const saved = String(map['course_mode_' + cid] || map['course_mode_' + ccode] || map[cid] || map[ccode] || '').trim();
    if (/^(Onsite|Online|Hybrid|Flexible)$/i.test(saved)) {
      sel.value = /^flexible$/i.test(saved) ? 'Flexible' : (/^online$/i.test(saved) ? 'Online' : (/^hybrid$/i.test(saved) ? 'Hybrid' : 'Onsite'));
    } else if (typeof global.resolveFixedLearningModeByCourse === 'function') {
      sel.value = global.resolveFixedLearningModeByCourse(item);
    } else {
      sel.value = 'Onsite';
    }
  }
  async function ocaSaveCourseLearningMode(courseId, courseCode) {
    const sel = document.getElementById('selCourseLearningMode');
    if (!sel || !courseId) return;
    const modeVal = String(sel.value || 'Onsite').trim();
    const key = ('course_mode_' + String(courseId).trim().toUpperCase()).slice(0, 50);
    global._ocaCourseModesMap = global._ocaCourseModesMap || {};
    global._ocaCourseModesMap[key] = modeVal;
    global._ocaCourseModesMap[String(courseId).trim().toUpperCase()] = modeVal;
    if (courseCode) global._ocaCourseModesMap[String(courseCode).trim().toUpperCase()] = modeVal;
    if (typeof _supabase !== 'undefined' && _supabase) {
      try {
        const { error } = await _supabase.from('fee_settings').upsert([
          { key, name: modeVal.slice(0, 90), amount: 0, mode: 'always', updated_at: new Date().toISOString() }
        ], { onConflict: 'key' });
        if (error) console.warn('[ocaSaveCourseLearningMode]', error.message || error);
        else if (typeof global.broadcastOcaDataSync === 'function') global.broadcastOcaDataSync('fee_settings', 'UPDATE', { key });
      } catch (err) {
        console.warn('[ocaSaveCourseLearningMode] err:', err);
      }
    }
  }
  function ocaApplyReceiptCourseLearningMode(courseObj) {
    const sel = document.getElementById('selRcptLearningMode');
    if (!sel || !courseObj || typeof global.resolveCourseLearningModePolicy !== 'function') return;
    const pol = global.resolveCourseLearningModePolicy(courseObj, global._ocaCourseModesMap || {});
    let lockTag = document.getElementById('badgeRcptModeLock');
    if (!lockTag && sel.parentElement) {
      lockTag = document.createElement('span');
      lockTag.id = 'badgeRcptModeLock';
      lockTag.style.cssText = 'display:none; margin-left:6px; padding:1px 7px; border-radius:999px; font-size:10.5px; font-weight:800; background:#FEF3C7; color:#92400E; border:1px solid #FCD34D;';
      const lbl = sel.parentElement.querySelector('label');
      if (lbl) lbl.appendChild(lockTag);
    }
    if (pol && (pol.mode === 'Online' || pol.mode === 'Onsite')) {
      sel.value = pol.mode;
      sel.disabled = true;
      sel.setAttribute('data-oca-locked-mode', pol.mode);
      sel.style.opacity = '0.88';
      sel.style.cursor = 'not-allowed';
      if (lockTag) { lockTag.innerHTML = `<i class="fa-solid fa-lock"></i> ล็อก ${pol.mode}`; lockTag.style.display = 'inline-flex'; }
    } else {
      sel.disabled = false;
      sel.removeAttribute('data-oca-locked-mode');
      sel.style.opacity = '';
      sel.style.cursor = '';
      if (lockTag) lockTag.style.display = 'none';
      if (pol && pol.mode && /^(Onsite|Online|Hybrid)$/.test(pol.mode)) sel.value = pol.mode;
    }
    if (typeof global.updateReceiptLivePreview === 'function') global.updateReceiptLivePreview();
  }

  // [v633] 2. 6-Layer Group Transfer Safeguards + 1-Click Undo
  function _getGroupTransferRoomCapacity(roomNo) {
    const rm = String(roomNo || '').trim().toUpperCase();
    if (!rm || !Array.isArray(global.cachedClassroomsList)) return 0;
    const hit = global.cachedClassroomsList.find(c => String(c && (c.roomNo || c.room_no || c.id) || '').trim().toUpperCase() === rm);
    return hit ? Math.max(0, Number(hit.capacity || 0)) : 0;
  }
  function _ensureUndoGroupTransferBtn() {
    const snap = global._ocaLastGroupTransferSnapshot;
    const modal = document.getElementById('modalGroupTransfer');
    if (!modal) return;
    let btn = document.getElementById('btnUndoLastGroupTransfer');
    if (!Array.isArray(snap) || snap.length === 0) { if (btn) btn.remove(); return; }
    if (!btn) {
      const host = document.getElementById('btnExecuteBatchTransfer')?.parentElement || modal;
      btn = document.createElement('button');
      btn.id = 'btnUndoLastGroupTransfer';
      btn.type = 'button';
      btn.className = 'oca-btn-cancel-custom';
      btn.style.cssText = 'padding:7px 14px; font-size:12px; font-weight:700; margin-right:8px; border:1px solid #F59E0B; color:#B45309; background:#FEF3C7; display:inline-flex; align-items:center; gap:5px;';
      btn.onclick = () => global.ocaUndoLastGroupTransfer();
      host.insertBefore(btn, host.firstChild);
    }
    btn.innerHTML = `<i class="fa-solid fa-rotate-left"></i> ย้อนกลับการย้ายล่าสุด (${snap.length} คน)`;
  }
  function ocaRecordGroupTransferUndo(snapshot) {
    if (!Array.isArray(snapshot) || !snapshot.length) return;
    global._ocaLastGroupTransferSnapshot = snapshot;
    _ensureUndoGroupTransferBtn();
  }
  async function ocaUndoLastGroupTransfer() {
    const snap = global._ocaLastGroupTransferSnapshot;
    if (!Array.isArray(snap) || !snap.length) return;
    if (!(await global.showConfirmModal(`ยืนยันย้อนกลับการย้ายกลุ่มล่าสุด (${snap.length} คน) กลับกลุ่มเดิมหรือไม่?`))) return;
    try {
      for (const s of snap) {
        let q = _supabase.from('receipts').update({ class_group: s.class_group || null, room: s.room || '', teacher_name: s.teacher_name || null }).eq('id', s.id);
        if (s.year_be) q = q.eq('year_be', Number(s.year_be));
        if (s.term) q = q.eq('term', Number(s.term));
        const { data: undoRows, error } = await q.select('id');
        if (error) throw error;
        if (!undoRows || !undoRows.length) throw new Error('ไม่สามารถย้อนกลับข้อมูลใบเสร็จได้ (สิทธิ์หมดอายุหรือไม่พบแถวข้อมูล — กรุณาเข้าสู่ระบบใหม่)');
        if (typeof ocaSyncRelatedGroupReceipts === 'function' && s.student_id && s.year_be && s.term) {
          await ocaSyncRelatedGroupReceipts(_supabase, { studentIds: [s.student_id], itemCode: s.item_code || '', yearBE: s.year_be, term: s.term, classGroup: s.class_group || '', room: s.room || '', teacherName: s.teacher_name || '', excludeIds: [s.id] });
        }
      }
      try {
        const officer = (typeof global.getAuditActor === 'function') ? global.getAuditActor() : { username: 'Staff', fullName: 'Staff' };
        const { error: aErr } = await _supabase.from('security_audit_logs').insert([{
          action: 'GROUP_TRANSFER_UNDO', username: officer.username, full_name: officer.fullName, role: officer.role || 'Staff',
          device_id: 'OCA-SECURE', device_info: navigator ? navigator.userAgent : 'Browser',
          details: `ย้อนกลับการย้ายกลุ่ม ${snap.length} คน`, records: snap.length, status: 'SUCCESS'
        }]);
        if (aErr) console.warn('[GROUP_TRANSFER_UNDO] audit warn:', aErr.message);
      } catch (_) {}
      global._ocaLastGroupTransferSnapshot = null;
      global._ocaClassroomOccupancyState = null;
      _ensureUndoGroupTransferBtn();
      if (typeof global.broadcastOcaDataSync === 'function') global.broadcastOcaDataSync('receipts', 'UPDATE', {});
      if (typeof ocaRefreshCachesAfterTransfer === 'function') ocaRefreshCachesAfterTransfer();
      if (typeof global.loadBatchTransferStudents === 'function') global.loadBatchTransferStudents();
      if (typeof global.populateTeacherCourseGroupDropdown === 'function') { try { global.populateTeacherCourseGroupDropdown(); } catch (_) {} }
      if (typeof global.loadTeacherClassroomStudents === 'function') { try { global.loadTeacherClassroomStudents(); } catch (_) {} }
      if (typeof global.loadTeacherCourseContacts === 'function') { try { global.loadTeacherCourseContacts(true); } catch (_) {} }
      if (typeof global.onRosterFilterChanged === 'function' && document.getElementById('tbodyRosterPreview')) { try { global.onRosterFilterChanged('transfer'); } catch (_) {} }
      if (typeof global.ocaRefreshClassroomOccupancyMap === 'function') global.ocaRefreshClassroomOccupancyMap(true);
      if (typeof global.showToast === 'function') global.showToast('ย้อนกลับสำเร็จ', `คืนค่ากลุ่มเดิมให้ ${snap.length} คนเรียบร้อยแล้ว`, 'success');
    } catch (err) {
      if (typeof global.showToast === 'function') global.showToast('ย้อนกลับไม่สำเร็จ', err?.message || String(err), 'error');
    }
  }
  async function ocaGuardBatchGroupTransfer(checkedBoxes, targetSec, targetRoom, targetTeacher, y, t) {
    const cache = Array.isArray(global._batchTransferStudentsCache) ? global._batchTransferStudentsCache : [];
    const tNorm = String(targetSec || '').replace(/^กลุ่ม\s*/i, '').trim().toUpperCase();
    const filteredBoxes = checkedBoxes.filter(b => {
      const row = cache.find(r => String(r.id) === String(b.dataset.id));
      if (!row) return true;
      if (String(row.claim_status || '').toUpperCase() === 'VOIDED') return false;
      const curSec = String(row.class_group || '').replace(/^กลุ่ม\s*/i, '').trim().toUpperCase();
      return curSec !== tNorm;
    });
    if (filteredBoxes.length === 0) {
      if (typeof global.showModal === 'function') global.showModal('แจ้งเตือน', `นักศึกษาที่เลือกอยู่ในกลุ่ม ${targetSec} อยู่แล้ว หรือใบเสร็จถูกยกเลิก`, 'warning');
      return { proceed: false };
    }
    const sids = filteredBoxes.map(b => b.dataset.sid).filter(Boolean).sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
    const rangeTxt = sids.length ? `${sids[0]}${sids.length > 1 ? ' – ' + sids[sids.length - 1] : ''}` : '-';
    const srcCounts = {};
    const courseSet = new Set();
    filteredBoxes.forEach(b => {
      const row = cache.find(r => String(r.id) === String(b.dataset.id)) || {};
      const cg = String(row.class_group || '').trim() || 'กลุ่มอื่นๆ';
      srcCounts[cg] = (srcCounts[cg] || 0) + 1;
      if (row.item_code) courseSet.add(String(row.item_code).trim());
    });
    const srcSummary = Object.entries(srcCounts).map(([g, c]) => `${g === 'WAIT_ASSIGN' ? 'กลุ่มอื่นๆ' : 'กลุ่ม ' + g} (${c} คน)`).join(', ');
    const courseTxt = Array.from(courseSet).join(', ') || '-';
    const warnings = [];
    if (!targetTeacher || /^อาจารย์ประจำกลุ่ม\s*/.test(targetTeacher)) warnings.push('[คำเตือน] กลุ่มปลายทางยังไม่ได้ระบุครูผู้สอนจริงในตารางสอน');
    const cap = _getGroupTransferRoomCapacity(targetRoom);
    if (cap > 0 && filteredBoxes.length > cap) warnings.push(`[คำเตือน] จำนวนคนที่จะย้าย (${filteredBoxes.length} คน) เกินความจุห้อง ${targetRoom} (${cap} ที่นั่ง)`);
    const skipped = checkedBoxes.length - filteredBoxes.length;
    if (skipped > 0) warnings.push(`(กรองออกอัตโนมัติ ${skipped} คนที่อยู่กลุ่มเดิมหรือถูกยกเลิก)`);
    const msg = `สรุปภาพรวมก่อนยืนยันการโอนย้ายกลุ่มเรียน:\n• ปี/เทอม: ${y || '-'}/${t || '-'} | คอร์ส: ${courseTxt}\n• จำนวนที่ย้าย: ${filteredBoxes.length} คน (รหัส ${rangeTxt})\n• ต้นทาง: ${srcSummary || '-'}\n• ปลายทาง: กลุ่ม ${targetSec} | ห้อง ${targetRoom || '-'} | อ.${targetTeacher || '-'}${warnings.length ? '\n\n' + warnings.join('\n') : ''}`;
    if (!(await global.showConfirmModal(msg))) return { proceed: false };
    // [v769] Item 28: Zero-PIN confirmation policy active (legacy verify_security_pin RPC disabled by policy flag)
    const _requireLegacyPin = false;
    if (_requireLegacyPin && filteredBoxes.length >= 10 && typeof _supabase !== 'undefined' && _supabase) {
      const { data: okPin, error: pinErr } = await _supabase.rpc('verify_security_pin', { p_pin: '' });
      if (pinErr || okPin !== true) return { proceed: false };
    }
    const snapshot = filteredBoxes.map(b => {
      const row = cache.find(r => String(r.id) === String(b.dataset.id)) || {};
      return { id: b.dataset.id, student_id: b.dataset.sid, item_code: row.item_code || '', class_group: row.class_group || '', room: row.room || '', teacher_name: row.teacher_name || '', year_be: y, term: t };
    });
    return { proceed: true, filteredBoxes, snapshot };
  }
  async function ocaGuardIndividualGroupTransfer(rc, targetSec, targetRoom, targetTeacher) {
    if (String(rc.claim_status || '').toUpperCase() === 'VOIDED') {
      if (typeof global.showModal === 'function') global.showModal('ไม่สามารถย้ายได้', 'ใบเสร็จรายการนี้ถูกยกเลิก (VOIDED) แล้ว', 'warning');
      return { proceed: false };
    }
    const curSec = String(rc.class_group || '').replace(/^กลุ่ม\s*/i, '').trim().toUpperCase();
    const tNorm = String(targetSec || '').replace(/^กลุ่ม\s*/i, '').trim().toUpperCase();
    if (curSec && curSec === tNorm) {
      if (typeof global.showModal === 'function') global.showModal('แจ้งเตือน', `นักศึกษาอยู่ในกลุ่ม ${targetSec} อยู่แล้ว กรุณาเลือกกลุ่มปลายทางอื่น`, 'warning');
      return { proceed: false };
    }
    const cap = _getGroupTransferRoomCapacity(targetRoom);
    const liveRoom = (global._ocaClassroomOccupancyState && global._ocaClassroomOccupancyState.byRoom) ? global._ocaClassroomOccupancyState.byRoom[String(targetRoom || '').trim().toUpperCase()] : null;
    const curPeak = liveRoom ? Number(liveRoom.peakOccupancy || 0) : 0;
    const indWarnParts = [];
    if (!targetTeacher || /^อาจารย์ประจำกลุ่ม\s*/.test(targetTeacher)) indWarnParts.push('[คำเตือน] กลุ่มปลายทางยังไม่ได้ระบุครูผู้สอนจริงในตารางสอน');
    if (cap > 0 && curPeak + 1 > cap) indWarnParts.push(`[คำเตือน] เกินความจุห้อง ${targetRoom} (${curPeak + 1}/${cap} คน) — ยังสามารถย้ายต่อได้`);
    const warn = indWarnParts.length ? '\n\n' + indWarnParts.join('\n') : '';
    const msg = `ยืนยันการย้ายกลุ่มรายบุคคล?\n• นักศึกษา: ${rc.student_id} (${rc.buyer_name})\n• จาก: กลุ่ม ${curSec || '-'} | ห้อง ${rc.room || '-'} | อ.${rc.teacher_name || '-'}\n• ไปยัง: กลุ่ม ${targetSec} | ห้อง ${targetRoom || '-'} | อ.${targetTeacher || '-'}${warn}`;
    if (!(await global.showConfirmModal(msg))) return { proceed: false };
    return { proceed: true, snapshot: [{ id: rc.id, student_id: rc.student_id, item_code: rc.item_code || '', class_group: rc.class_group || '', room: rc.room || '', teacher_name: rc.teacher_name || '', year_be: rc.year_be, term: rc.term }] };
  }

  // [v633] 3. Restore Dropped Student & Assign Group Modal
  async function ocaOpenRestoreDroppedStudentModal(studentId, studentName) {
    studentId = String(studentId || '').trim();
    if (!studentId || typeof _supabase === 'undefined' || !_supabase) return;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(studentId);
    const { data: stRow, error: stErr } = await _supabase.from('students').select('*').eq(isUuid ? 'id' : 'student_id', studentId).maybeSingle();
    if (stErr || !stRow) {
      if (typeof global.showToast === 'function') global.showToast('ไม่พบข้อมูลนักศึกษา', stErr?.message || studentId, 'error');
      return;
    }
    const realSid = stRow.student_id || studentId;
    const { data: rcList } = await _supabase.from('receipts').select('*').eq('student_id', realSid).eq('receipt_type', 'tuition').order('created_at', { ascending: false }).limit(5);
    const lastRc = Array.isArray(rcList) ? (rcList.find(r => String(r.claim_status || '').toUpperCase() !== 'VOIDED') || null) : null;
    const curTerm = (typeof global.resolveCurrentAcademicTerm === 'function') ? global.resolveCurrentAcademicTerm(global.cachedTermOpenDates, global.cachedTermCloseDates) : { yearBE: new Date().getFullYear() + 543, term: 1 };
    let courses = Array.isArray(global.cachedCoursesList) && global.cachedCoursesList.length > 0 ? global.cachedCoursesList : [];
    let scheds = Array.isArray(global.cachedSchedulesList) && global.cachedSchedulesList.length > 0 ? global.cachedSchedulesList : [];
    let roomsList = Array.isArray(global.cachedClassroomsList) && global.cachedClassroomsList.length > 0 ? global.cachedClassroomsList : [];
    if (courses.length === 0) {
      const { data: cData, error: cErr } = await _supabase.from('courses').select('id, code, name, is_active').eq('is_active', true).order('code', { ascending: true });
      if (!cErr && Array.isArray(cData)) courses = cData;
    }
    if (scheds.length === 0) {
      const { data: sData, error: sErr } = await _supabase.from('schedules').select('id, name, day_time, is_active').eq('is_active', true).order('id', { ascending: true });
      if (!sErr && Array.isArray(sData)) scheds = sData;
    }
    if (roomsList.length === 0) {
      const { data: rData, error: rErr } = await _supabase.from('fee_settings').select('key, name').like('key', 'cl_room_%').order('key', { ascending: true });
      if (!rErr && Array.isArray(rData)) roomsList = rData.map(r => ({ roomNo: String(r.key || '').replace('cl_room_', ''), name: r.name || '' }));
    }
    const rawEnrolled = String((lastRc && lastRc.item_code) || stRow.current_course || '').trim();
    const bracketMatch = rawEnrolled.match(/^\[([A-Za-z0-9_-]+)\]/);
    const matchedCourse = courses.find(c => {
      const cc = String(c.code || c.id || '').trim();
      const cn = String(c.name || '').trim();
      return (cc && (cc === rawEnrolled || (bracketMatch && cc === bracketMatch[1]) || rawEnrolled.startsWith(cc + ' '))) || (cn && cn === rawEnrolled);
    });
    const defCourse = matchedCourse ? String(matchedCourse.code || matchedCourse.id) : (bracketMatch ? bracketMatch[1] : rawEnrolled);
    const defCourseLabel = matchedCourse
      ? `${matchedCourse.code || matchedCourse.id} — ${matchedCourse.name || ''}`
      : (rawEnrolled || '-');
    const defSched = String((lastRc && lastRc.schedule) || stRow.current_schedule || '').trim();
    const defRoom = String((lastRc && lastRc.room) || '').trim();
    let modal = document.getElementById('modalRestoreDropAssign');
    if (modal) modal.remove();
    modal = document.createElement('div');
    modal.id = 'modalRestoreDropAssign';
    modal.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,0.65);display:flex;align-items:center;justify-content:center;padding:16px;';
    const schedOpts = scheds.map(s => {
      const sLbl = String(s.name || s.day_time || s.id || '');
      const isSel = defSched && (String(s.id) === defSched || sLbl === defSched || sLbl.includes(defSched) || defSched.includes(sLbl));
      return `<option value="${esc(s.id)}" data-name="${esc(sLbl)}" ${isSel ? 'selected' : ''}>${esc(sLbl)}</option>`;
    }).join('') || (defSched ? `<option value="${esc(defSched)}" data-name="${esc(defSched)}" selected>${esc(defSched)}</option>` : '<option value="" data-name="">- ไม่พบรอบเวลา -</option>');
    const roomOptsHtml = '<option value="">-- ใช้ห้องตามกลุ่มเรียน --</option>' + roomsList
      .slice()
      .sort((a, b) => String(a.roomNo || '').localeCompare(String(b.roomNo || ''), undefined, { numeric: true }))
      .map(r => `<option value="${esc(r.roomNo)}" ${String(r.roomNo) === defRoom ? 'selected' : ''}>ห้อง ${esc(r.roomNo)}${r.name && !String(r.name).includes(String(r.roomNo)) ? ' — ' + esc(r.name) : ''}</option>`)
      .join('');
    modal.innerHTML = `<div style="background:#FFFFFF;color:#0F172A;border-radius:14px;width:100%;max-width:520px;box-shadow:0 20px 50px rgba(0,0,0,0.35);overflow:hidden;">
      <div style="background:linear-gradient(135deg,#024731,#012C1E);color:#FDE68A;padding:14px 18px;display:flex;justify-content:space-between;align-items:center;">
        <strong><i class="fa-solid fa-rotate-left"></i> คืนสภาพนักศึกษากลับมาเรียน & จัดกลุ่ม</strong>
        <button type="button" id="btnCloseRestoreDrop" style="background:transparent;border:none;color:#FDE68A;font-size:18px;cursor:pointer;">&times;</button>
      </div>
      <div style="padding:16px 18px;display:grid;gap:10px;font-size:13px;">
        <div style="background:#FEF3C7;border:1px solid #F59E0B;border-radius:8px;padding:8px 12px;color:#0F172A;"><strong>${esc(stRow.full_name || studentName || realSid)}</strong> (${esc(realSid)}) · สถานะเดิม: <strong>${esc(stRow.status || 'DROPPED')}</strong></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <label>ปีการศึกษา<input id="inpRdYear" type="number" class="oca-input" value="${curTerm.yearBE}" style="width:100%;height:34px;color:#0F172A;background:#fff;"></label>
          <label>เทอม<input id="inpRdTerm" type="number" min="1" max="6" class="oca-input" value="${curTerm.term}" style="width:100%;height:34px;color:#0F172A;background:#fff;"></label>
        </div>
        <label>คอร์สเรียนเดิมที่สมัครไว้ (ล็อกตามสิทธิ์เดิม)<input id="selRdCourseDisplay" type="text" class="oca-input" value="${esc(defCourseLabel)}" readonly style="width:100%;height:36px;color:#0F172A;background:#F1F5F9;font-weight:700;cursor:not-allowed;"><input id="selRdCourse" type="hidden" value="${esc(defCourse)}"></label>
        <label>รอบเวลาเรียน<select id="selRdSched" class="oca-input" style="width:100%;height:36px;color:#0F172A;background:#fff;">${schedOpts}</select></label>
        <label>กลุ่มเรียน / อาจารย์<select id="selRdGroup" class="oca-input" style="width:100%;height:36px;color:#0F172A;background:#fff;"></select></label>
        <label>ห้องเรียน (เลือกเปลี่ยนได้)<select id="selRdRoom" class="oca-input" style="width:100%;height:36px;color:#0F172A;background:#fff;">${roomOptsHtml}</select></label>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
          <button type="button" id="btnCancelRestoreDrop" class="oca-btn-cancel-custom" style="padding:7px 14px;">ยกเลิก</button>
          <button type="button" id="btnConfirmRestoreDrop" class="oca-btn-gold-submit" style="padding:7px 16px;">ยืนยันคืนสภาพ & จัดเข้ากลุ่ม</button>
        </div>
      </div>
    </div>`;
    document.body.appendChild(modal);
    const syncRoomFromSelectedGroup = () => {
      const gOpt = document.getElementById('selRdGroup')?.selectedOptions?.[0];
      const rmSel = document.getElementById('selRdRoom');
      if (!rmSel || !gOpt) return;
      const gRm = String(gOpt.dataset.room || '').trim();
      if (!gRm) return;
      const hasOpt = Array.from(rmSel.options).some(o => o.value === gRm);
      if (!hasOpt) {
        const opt = document.createElement('option');
        opt.value = gRm;
        opt.textContent = `ห้อง ${gRm}`;
        rmSel.appendChild(opt);
      }
      rmSel.value = gRm;
    };
    const refreshGroups = () => {
      const c = document.getElementById('selRdCourse')?.value || defCourse;
      const s = document.getElementById('selRdSched')?.value || 'ALL';
      const y = document.getElementById('inpRdYear')?.value || curTerm.yearBE;
      const t = document.getElementById('inpRdTerm')?.value || curTerm.term;
      const grpSel = document.getElementById('selRdGroup');
      if (!grpSel) return;
      const list = (typeof global.getCourseGroupInstructorList === 'function') ? (global.getCourseGroupInstructorList(c, s, t, y) || []) : [];
      if (list.length > 0) {
        grpSel.innerHTML = list.map(g => `<option value="${esc(g.section || 'A')}" data-room="${esc(g.room || '')}" data-teacher="${esc(g.lecturerName || '')}">กลุ่ม ${esc(g.section || 'A')} — ห้อง ${esc(g.room || '-')} (${esc(g.lecturerName || 'ไม่ระบุครู')})</option>`).join('');
      } else {
        grpSel.innerHTML = '<option value="A" data-room="" data-teacher="">กลุ่ม A (ยังไม่กำหนดครูในตารางสอน)</option>';
      }
      syncRoomFromSelectedGroup();
    };
    ['selRdSched', 'inpRdYear', 'inpRdTerm'].forEach(id => document.getElementById(id)?.addEventListener('change', refreshGroups));
    document.getElementById('selRdGroup')?.addEventListener('change', syncRoomFromSelectedGroup);
    refreshGroups();
    document.getElementById('btnCloseRestoreDrop').onclick = () => modal.remove();
    document.getElementById('btnCancelRestoreDrop').onclick = () => modal.remove();
    document.getElementById('btnConfirmRestoreDrop').onclick = async () => {
      const btn = document.getElementById('btnConfirmRestoreDrop');
      btn.disabled = true;
      try {
        const y = Number(document.getElementById('inpRdYear')?.value) || curTerm.yearBE;
        const t = String(document.getElementById('inpRdTerm')?.value || curTerm.term);
        const cCode = document.getElementById('selRdCourse')?.value || defCourse;
        const sSel = document.getElementById('selRdSched');
        const sName = sSel?.selectedOptions?.[0]?.dataset?.name || sSel?.value || defSched;
        const gOpt = document.getElementById('selRdGroup')?.selectedOptions?.[0];
        const gSec = gOpt?.value || 'A';
        const gRoom = String(document.getElementById('selRdRoom')?.value || gOpt?.dataset?.room || '').trim();
        const gTeacher = gOpt?.dataset?.teacher || '';
        const now = new Date();
        const pad = n => String(n).padStart(2, '0');
        const dateStr = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear() + 543}`;
        const officer = (typeof global.getAuditActor === 'function') ? global.getAuditActor() : { username: 'Staff', fullName: 'Staff' };
        const restoreNote = `[กลับมาจากดรอป ${dateStr}: เทอม ${y}/${t} | ${cCode} | กลุ่ม ${gSec}${gRoom ? ' (' + gRoom + ')' : ''}] โดย ${officer.username || officer.fullName}`;
        const nextNotes = [stRow.notes || '', restoreNote].filter(Boolean).join(' | ');
        const { data: restStuRows, error: uErr } = await _supabase.from('students').update({ status: 'กำลังเรียน', current_course: cCode, current_schedule: sName, year_be: y, term: t, notes: nextNotes }).eq('student_id', realSid).select('student_id');
        if (uErr) throw uErr;
        if (!restStuRows || !restStuRows.length) throw new Error('ไม่สามารถคืนสภาพนักศึกษาได้ (สิทธิ์หมดอายุหรือไม่พบข้อมูล — กรุณาเข้าสู่ระบบใหม่)');
        if (lastRc && lastRc.id) {
          const { data: restRcRows, error: rErr } = await _supabase.from('receipts').update({ year_be: y, term: t, item_code: cCode, schedule: sName, class_group: gSec, room: gRoom, teacher_name: gTeacher || null }).eq('id', lastRc.id).select('id');
          if (rErr) console.warn('[ocaOpenRestoreDroppedStudentModal] receipt update warn:', rErr.message);
          else if (!restRcRows || !restRcRows.length) console.warn('[ocaOpenRestoreDroppedStudentModal] receipt update matched 0 rows:', lastRc.id);
        }
        global._ocaClassroomOccupancyState = null;
        try {
          const { error: aErr } = await _supabase.from('security_audit_logs').insert([{
            action: 'RESTORE_AND_ASSIGN_GROUP', username: officer.username, full_name: officer.fullName, role: officer.role || 'Staff',
            device_id: 'OCA-SECURE', device_info: navigator ? navigator.userAgent : 'Browser',
            details: `คืนสภาพ ${realSid} กลับมาจากดรอป → เทอม ${y}/${t} ${cCode} กลุ่ม ${gSec} (${gRoom})`, records: 1, status: 'SUCCESS'
          }]);
          if (aErr) console.warn('[RESTORE_AND_ASSIGN_GROUP] audit warn:', aErr.message);
        } catch (_) {}
        if (Array.isArray(global.cachedSearchStudentsData)) {
          const hit = global.cachedSearchStudentsData.find(x => x.studentId === realSid || x.id === studentId);
          if (hit) { hit.status = 'กำลังเรียน'; hit.notes = nextNotes; hit.course = cCode; hit.schedule = sName; hit.classGroup = gSec; hit.room = gRoom; }
        }
        if (global.activeSearchStudent && (global.activeSearchStudent.studentId === realSid || global.activeSearchStudent.id === studentId)) {
          global.activeSearchStudent.status = 'กำลังเรียน'; global.activeSearchStudent.notes = nextNotes;
          if (typeof global.displayStudentDetailCard === 'function') global.displayStudentDetailCard(global.activeSearchStudent);
        }
        if (typeof global.broadcastOcaDataSync === 'function') {
          global.broadcastOcaDataSync('students', 'UPDATE', { student_id: realSid });
          global.broadcastOcaDataSync('receipts', 'UPDATE', { student_id: realSid, class_group: gSec });
        }
        if (global.OcaStudentNotify && typeof global.OcaStudentNotify.notifyStudentEvent === 'function') {
          global.OcaStudentNotify.notifyStudentEvent(realSid, 'PROFILE_UPDATED', 'คืนสภาพการเรียนเรียบร้อย', `จัดเข้ากลุ่ม ${gSec}${gRoom ? ' (ห้อง ' + gRoom + ')' : ''}`, { url: './student/?tab=schedule' });
        }
        if (typeof global.filterAndRenderSearchStudents === 'function') global.filterAndRenderSearchStudents();
        if (typeof global.showToast === 'function') global.showToast('คืนสภาพ & จัดกลุ่มสำเร็จ', `${realSid} → กลุ่ม ${gSec}`, 'success');
        modal.remove();
      } catch (err) {
        btn.disabled = false;
        if (typeof global.showToast === 'function') global.showToast('คืนสภาพไม่สำเร็จ', err?.message || String(err), 'error');
      }
    };
  }

  // [v634] 4. Report 12 Decoupled Year/Term Selector (prevents old-year leak from Report 11)
  function ocaEnsureExamRoomYearTermControls() {
    if (document.getElementById('selReportExamRoomYear')) return;
    const lvlSel = document.getElementById('selReportExamRoomLevel');
    const host = lvlSel ? lvlSel.parentElement : null;
    if (!host) return;
    const curTerm = (typeof global.resolveCurrentAcademicTerm === 'function') ? global.resolveCurrentAcademicTerm() : { yearBE: String(new Date().getFullYear() + 543), term: '1' };
    const curY = Number(curTerm.yearBE || (new Date().getFullYear() + 543));
    const curT = String(curTerm.term || '1');
    const selY = document.createElement('select');
    selY.id = 'selReportExamRoomYear';
    selY.className = 'oca-input';
    selY.setAttribute('aria-label', 'ปีการศึกษาห้องสอบ');
    selY.style.cssText = 'width:105px; height:34px; font-size:12.5px; font-weight:700;';
    for (let y = curY + 2; y >= curY - 3; y--) {
      const opt = document.createElement('option');
      opt.value = String(y);
      opt.textContent = String(y);
      if (y === curY) opt.selected = true;
      selY.appendChild(opt);
    }
    selY.onchange = () => { if (typeof global.loadExamRoomsReport === 'function') global.loadExamRoomsReport(true); };
    const selT = document.createElement('select');
    selT.id = 'selReportExamRoomTerm';
    selT.className = 'oca-input';
    selT.setAttribute('aria-label', 'ภาคเรียนห้องสอบ');
    selT.style.cssText = 'width:105px; height:34px; font-size:12.5px; font-weight:700;';
    [['ALL', 'ทุกเทอม'], ['1', 'เทอม 1'], ['2', 'เทอม 2'], ['3', 'เทอม 3'], ['4', 'เทอม 4'], ['5', 'เทอม 5']].forEach(([v, lbl]) => {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = lbl;
      if (v === curT) opt.selected = true;
      selT.appendChild(opt);
    });
    selT.onchange = () => { if (typeof global.loadExamRoomsReport === 'function') global.loadExamRoomsReport(true); };
    host.insertBefore(selT, lvlSel);
    host.insertBefore(selY, selT);
  }

  // [v634] 5. Real-Time Classroom Occupancy, Over-Capacity Red Soft-Warning & Delete Protection
  let _classroomOccPromise = null;
  function _getActiveTermInfoForRoom() {
    const yt = (typeof global.getResolvedActiveYearTerm === 'function') ? global.getResolvedActiveYearTerm() : { yearBE: String(new Date().getFullYear() + 543), term: '1' };
    return { yearBE: String(yt.yearBE || (new Date().getFullYear() + 543)), term: String(yt.term || '1') };
  }
  function _normRoomKey(r) {
    return String(r || '').trim().toUpperCase();
  }
  function _getSchedDisplayLabel(schedId) {
    const sid = String(schedId || '').trim();
    if (!sid || sid === 'UNSPECIFIED') return 'ไม่ระบุรอบ';
    const list = Array.isArray(global.cachedSchedulesList) && global.cachedSchedulesList.length > 0
      ? global.cachedSchedulesList
      : (Array.isArray(global.OFFICIAL_DEFAULT_SCHEDULES) ? global.OFFICIAL_DEFAULT_SCHEDULES : []);
    const hit = list.find(s => String(s.id || '').toUpperCase() === sid.toUpperCase() || String(s.name || '').trim() === sid);
    const lbl = hit ? String(hit.name || hit.day_time || sid) : sid;
    return lbl.length > 26 ? lbl.slice(0, 26) + '...' : lbl;
  }
  async function ocaRefreshClassroomOccupancyMap(force = false) {
    const { yearBE, term } = _getActiveTermInfoForRoom();
    const termKey = `${yearBE}_${term}`;
    const prev = global._ocaClassroomOccupancyState;
    if (!force && prev && prev.termKey === termKey && (Date.now() - (prev.loadedAt || 0) < 30000)) return prev;
    if (_classroomOccPromise) return _classroomOccPromise;
    _classroomOccPromise = (async () => {
      const byRoom = {};
      const ensureRoom = (rk) => {
        if (!byRoom[rk]) byRoom[rk] = { roomKey: rk, slotStudents: {}, slotTotalMap: {}, peakOccupancy: 0, totalDistinctStudents: new Set(), usagesMap: {}, usages: [] };
        return byRoom[rk];
      };
      // 1. Seed from course-group-instructor configuration map for active term
      const termMapAll = global._courseGroupInstructorByTermMap || {};
      const tMap = termMapAll[termKey] || termMapAll[`${yearBE}/${term}`] || {};
      Object.keys(tMap).forEach(pairKey => {
        const parts = pairKey.split('::');
        const cCode = String(parts[0] || '').trim().toUpperCase();
        const sId = String(parts[1] || 'ALL').trim().toUpperCase();
        const groups = Array.isArray(tMap[pairKey]) ? tMap[pairKey] : [];
        groups.forEach(g => {
          const rk = _normRoomKey(g && g.room);
          if (!rk) return;
          const sec = String((g && g.section) || 'A').trim().toUpperCase() || 'A';
          const rmObj = ensureRoom(rk);
          const uKey = `${cCode}::${sId}::${sec}`;
          if (!rmObj.usagesMap[uKey]) {
            rmObj.usagesMap[uKey] = { courseCode: cCode, scheduleId: sId, scheduleLabel: _getSchedDisplayLabel(sId), section: sec, teacherName: String((g && g.lecturerName) || '').trim(), students: new Set(), studentCount: 0, slotTotal: 0 };
          }
        });
      });
      // 2. Count live non-voided tuition receipts for active term
      if (typeof _supabase !== 'undefined' && _supabase) {
        try {
          const yr2 = yearBE.slice(-2);
          const tNo = Number(term) || 1;
          const tPrefix = yr2 + String(tNo);
          const nextTPrefix = tNo < 5 ? (yr2 + String(tNo + 1)) : (String(Number(yr2) + 1).padStart(2, '0') + '0');
          const runQuery = () => {
            if (typeof global.fetchAllPaginatedSupabaseRows === 'function') {
              return global.fetchAllPaginatedSupabaseRows(() => _supabase.from('receipts')
                .select('student_id, item_code, schedule, class_group, room, teacher_name, claim_status, edit_notes, receipt_type')
                .gte('receipt_no', tPrefix + '0000')
                .lt('receipt_no', nextTPrefix + '0000')
                .or('claim_status.is.null,claim_status.neq.VOIDED')
                .order('receipt_no', { ascending: false }), 1000, 15000);
            }
            return _supabase.from('receipts')
              .select('student_id, item_code, schedule, class_group, room, teacher_name, claim_status, edit_notes, receipt_type')
              .gte('receipt_no', tPrefix + '0000')
              .lt('receipt_no', nextTPrefix + '0000')
              .or('claim_status.is.null,claim_status.neq.VOIDED')
              .limit(1000)
              .then(({ data, error }) => { if (error) throw error; return data || []; });
          };
          const rows = await runQuery();
          const restored = await ocaFetchRestoredDropRowsForTerm(yearBE, term);
          if (restored && Array.isArray(restored.receipts) && restored.receipts.length > 0) {
            const seenIds = new Set((rows || []).map(x => `${x.student_id || ''}::${x.item_code || ''}`));
            restored.receipts.forEach(rr => { if (!seenIds.has(`${rr.student_id || ''}::${rr.item_code || ''}`)) rows.push(rr); });
          }
          (rows || []).forEach(r => {
            if (!r) return;
            if (typeof global.isReceiptVoided === 'function' && global.isReceiptVoided(r)) return;
            const rt = String(r.receipt_type || '').trim().toLowerCase();
            if (rt && rt !== 'tuition') return;
            const rk = _normRoomKey(r.room);
            if (!rk) return;
            const sid = String(r.student_id || '').trim();
            if (!sid) return;
            const cCode = String(r.item_code || '').trim().toUpperCase() || '-';
            const sIdRaw = (typeof global.resolveCanonicalScheduleId === 'function' ? global.resolveCanonicalScheduleId(r.schedule) : '') || String(r.schedule || '').trim() || 'UNSPECIFIED';
            const sId = String(sIdRaw).toUpperCase();
            const sec = String(r.class_group || 'A').replace(/^กลุ่ม\s*/i, '').trim().toUpperCase() || 'A';
            const rmObj = ensureRoom(rk);
            if (!rmObj.slotStudents[sId]) rmObj.slotStudents[sId] = new Set();
            rmObj.slotStudents[sId].add(sid);
            rmObj.totalDistinctStudents.add(sid);
            const uKey = `${cCode}::${sId}::${sec}`;
            if (!rmObj.usagesMap[uKey]) {
              rmObj.usagesMap[uKey] = { courseCode: cCode, scheduleId: sId, scheduleLabel: _getSchedDisplayLabel(sId), section: sec, teacherName: String(r.teacher_name || '').trim(), students: new Set(), studentCount: 0, slotTotal: 0 };
            }
            rmObj.usagesMap[uKey].students.add(sid);
            if (!rmObj.usagesMap[uKey].teacherName && r.teacher_name) rmObj.usagesMap[uKey].teacherName = String(r.teacher_name).trim();
          });
        } catch (err) {
          console.warn('[ocaRefreshClassroomOccupancyMap] warn:', err?.message || err);
        }
      }
      // 3. Finalize per-slot totals & peak occupancy (never sum across different time slots)
      Object.keys(byRoom).forEach(rk => {
        const rmObj = byRoom[rk];
        let peak = 0;
        Object.keys(rmObj.slotStudents).forEach(sId => {
          const cnt = rmObj.slotStudents[sId].size;
          rmObj.slotTotalMap[sId] = cnt;
          if (cnt > peak) peak = cnt;
        });
        rmObj.peakOccupancy = peak;
        rmObj.totalStudentCount = rmObj.totalDistinctStudents.size;
        const rawUsages = Object.values(rmObj.usagesMap).map(u => ({
          courseCode: u.courseCode,
          scheduleId: u.scheduleId,
          scheduleLabel: u.scheduleLabel,
          section: u.section,
          teacherName: u.teacherName,
          studentCount: u.students.size,
          slotTotal: rmObj.slotTotalMap[u.scheduleId] || u.students.size
        }));
        const hasSpecificSlot = new Set(rawUsages.filter(u => String(u.scheduleId || '').toUpperCase() !== 'ALL').map(u => `${u.courseCode}::${u.section}`));
        rmObj.usages = rawUsages
          .filter(u => !(String(u.scheduleId || '').toUpperCase() === 'ALL' && Number(u.studentCount || 0) === 0 && hasSpecificSlot.has(`${u.courseCode}::${u.section}`)))
          .sort((a, b) => b.studentCount - a.studentCount || a.courseCode.localeCompare(b.courseCode));
      });
      const nextState = { termKey, yearBE, term, loadedAt: Date.now(), byRoom };
      global._ocaClassroomOccupancyState = nextState;
      _classroomOccPromise = null;
      if (document.getElementById('tbodyClassrooms') && typeof global.ocaRenderClassroomsTableEnhanced === 'function') {
        global.ocaRenderClassroomsTableEnhanced();
      }
      if (typeof global.ocaCheckReceiptRoomCapacityWarning === 'function') {
        global.ocaCheckReceiptRoomCapacityWarning();
      }
      ocaSyncClassroomOverCapSidebarBadges();
      return nextState;
    })().catch(err => {
      _classroomOccPromise = null;
      console.warn('[ocaRefreshClassroomOccupancyMap] failed:', err?.message || err);
      return prev || { termKey, byRoom: {}, loadedAt: 0 };
    });
    return _classroomOccPromise;
  }

  function ocaRenderClassroomsTableEnhanced() {
    const tbody = document.getElementById('tbodyClassrooms');
    const badge = document.getElementById('classroomsCountBadge');
    const list = Array.isArray(global.cachedClassroomsList) ? global.cachedClassroomsList : [];
    if (badge) badge.textContent = `${list.length} ห้อง`;
    if (!tbody) return;
    const esc = (s) => (typeof global.escapeHtml === 'function' ? global.escapeHtml(String(s ?? '')) : String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])));
    const lang = global._currentSystemLang || 'th';
    const emptyMsg = lang === 'zh' ? '暂无教室记录，请点击 “+ 新增教室”' : (lang === 'en' ? 'No classrooms found. Please click "+ New Classroom"' : 'ยังไม่มีรายการห้องเรียน กรุณากด "+ เพิ่มห้องเรียนใหม่"');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:25px; color:var(--text-muted);"><i class="fa-solid fa-door-open" style="margin-right:6px;"></i> ${emptyMsg}</td></tr>`;
      return;
    }
    const { yearBE, term } = _getActiveTermInfoForRoom();
    const termKey = `${yearBE}_${term}`;
    const state = global._ocaClassroomOccupancyState;
    if (!state || state.termKey !== termKey || (Date.now() - (state.loadedAt || 0) > 30000)) {
      if (!_classroomOccPromise) ocaRefreshClassroomOccupancyMap(false);
    }
    const byRoom = (state && state.termKey === termKey && state.byRoom) ? state.byRoom : {};
    tbody.innerHTML = list.map(r => {
      const safeRoomNo = esc(r.roomNo || '');
      const cap = Math.max(1, Number(r.capacity) || 30);
      const rmInfo = byRoom[_normRoomKey(r.roomNo)] || null;
      const peak = rmInfo ? Number(rmInfo.peakOccupancy || 0) : 0;
      const usages = rmInfo && Array.isArray(rmInfo.usages) ? rmInfo.usages : [];
      const isOver = peak > cap;
      const isNear = !isOver && peak >= Math.ceil(cap * 0.85) && peak > 0;
      const pct = Math.min(100, Math.round((peak / cap) * 100));
      const rowBg = isOver ? 'background:rgba(239,68,68,0.08);' : '';
      const barColor = isOver ? '#DC2626' : (isNear ? '#D97706' : '#059669');
      const capBadge = isOver
        ? `<div style="display:inline-flex; align-items:center; gap:4px; margin-top:4px; padding:2px 8px; border-radius:999px; background:#FEE2E2; color:#B91C1C; border:1px solid #EF4444; font-size:10.5px; font-weight:800; white-space:nowrap;"><i class="fa-solid fa-triangle-exclamation"></i> เกินความจุ +${peak - cap} คน</div>`
        : (isNear
          ? `<div style="display:inline-flex; align-items:center; gap:4px; margin-top:4px; padding:2px 8px; border-radius:999px; background:#FEF3C7; color:#92400E; border:1px solid #F59E0B; font-size:10.5px; font-weight:700; white-space:nowrap;">ใกล้เต็ม</div>`
          : '');
      const loadingHint = (!state || state.termKey !== termKey);
      const capHtml = `
        <div style="font-family:monospace; font-size:13px; font-weight:800; color:${isOver ? '#B91C1C' : 'var(--text-main)'}; white-space:nowrap;">${loadingHint ? `... / ${cap}` : `${peak} / ${cap}`} คน</div>
        <div style="width:92px; height:6px; border-radius:999px; background:rgba(148,163,184,0.28); margin:4px auto 0 auto; overflow:hidden;"><div style="width:${pct}%; height:100%; background:${barColor}; border-radius:999px;"></div></div>
        ${capBadge}
      `;
      let usageHtml = '';
      if (loadingHint) {
        usageHtml = '<span style="font-size:11.5px; color:var(--text-muted);"><i class="fa-solid fa-spinner fa-spin"></i> กำลังคำนวณจำนวน น.ศ. ...</span>';
      } else if (usages.length === 0) {
        usageHtml = `<span style="display:inline-flex; align-items:center; gap:4px; padding:2px 8px; border-radius:10px; background:rgba(148,163,184,0.12); color:var(--text-muted); border:1px solid rgba(148,163,184,0.28); font-size:11px;">ยังไม่มีคอร์สใช้งานในเทอม ${esc(term)}/${esc(yearBE)}</span>`;
      } else {
        usageHtml = `<div style="display:flex; flex-wrap:wrap; gap:5px; align-items:center;">` + usages.slice(0, 6).map(u => {
          const uOver = u.slotTotal > cap;
          const chipStyle = uOver
            ? 'background:#FEE2E2; color:#B91C1C; border:1px solid #EF4444;'
            : 'background:rgba(56,189,248,0.12); color:#0369A1; border:1px solid rgba(56,189,248,0.35);';
          return `<span style="display:inline-flex; align-items:center; flex-wrap:wrap; gap:4px; line-height:1.35; padding:2px 8px; border-radius:8px; font-size:11px; font-weight:700; ${chipStyle}" title="${esc(u.teacherName || '')}"><span style="font-family:monospace; flex-shrink:0; white-space:nowrap;">${esc(u.courseCode)}</span> กลุ่ม ${esc(u.section)} &bull; ${esc(u.scheduleLabel)} <strong style="flex-shrink:0; white-space:nowrap;">(${u.studentCount} คน)</strong></span>`;
        }).join('') + (usages.length > 6 ? `<button type="button" class="oca-room-more-pill" data-room="${safeRoomNo}" onclick="window.OcaRoleEnhancements && window.OcaRoleEnhancements.openRoomUsagesPopover(this, this.dataset.room)">+${usages.length - 6} รายการ <i class="fa-solid fa-chevron-down" style="font-size:9px;"></i></button>` : '') + `</div>`;
      }
      const rawRmName = String(r.name || '').trim();
      const normRmNo = String(r.roomNo || '').trim();
      const isDupName = !rawRmName || rawRmName === normRmNo || rawRmName === `ห้องเรียน ${normRmNo}` || rawRmName.toLowerCase() === `room ${normRmNo.toLowerCase()}`;
      const rawNote = String(r.notes || '').trim();
      const showNote = rawNote && rawNote !== 'ปกติ';
      const subDesc = [isDupName ? '' : rawRmName, showNote ? rawNote : ''].filter(Boolean).join(' • ');
      return `
        <tr style="border-bottom:1px solid rgba(255,255,255,0.05);">
          <td style="padding:10px 16px 10px 20px; white-space:normal;">
            <div style="font-weight:800; color:#0284C7; font-family:monospace; font-size:13.5px; white-space:nowrap;">${safeRoomNo}</div>
            ${subDesc ? `<div style="font-size:11.5px; color:var(--text-muted); margin-top:2px;">${esc(subDesc)}</div>` : ''}
          </td>
          <td style="display:none; padding:10px 16px; font-size:13px; color:var(--text-main);">
            <div style="font-weight:600;">${esc(r.name || '-')}</div>
            <div style="font-size:11px; color:var(--text-muted);">${esc(r.notes || '')}</div>
          </td>
          <td style="display:none; padding:10px 12px; text-align:center;">${capHtml}</td>
          <td style="padding:10px 14px; font-size:12px; color:var(--text-muted);">${usageHtml}</td>
          <td style="padding:10px 16px; text-align:center;">
            <div style="display:flex; justify-content:center; gap:6px;">
              <button type="button" aria-label="แก้ไขห้องเรียน" class="oca-btn-action" style="padding:4px 8px; font-size:11px; color:#0284C7; background:rgba(56,189,248,0.15); border:1px solid rgba(56,189,248,0.3); border-radius:6px; cursor:pointer;" data-room-no="${safeRoomNo}" onclick="openClassroomModal(this.dataset.roomNo)" title="แก้ไขห้องเรียน"><i class="fa-solid fa-pen-to-square"></i></button>
              <button type="button" aria-label="ลบห้องเรียน" class="oca-btn-action" style="padding:4px 8px; font-size:11px; color:#DC2626; background:rgba(239,68,68,0.15); border:1px solid rgba(239,68,68,0.3); border-radius:6px; cursor:pointer;" data-room-no="${safeRoomNo}" onclick="deleteClassroomItem(this.dataset.roomNo)" title="ลบห้องเรียน"><i class="fa-solid fa-trash-can"></i></button>
            </div>
          </td>
        </tr>`;
    }).join('');
  }

  // [v802] Interactive Popover showing ALL course/schedule usages of a classroom
  function openRoomUsagesPopover(anchorEl, roomNo) {
    const esc = (s) => (typeof global.escapeHtml === 'function' ? global.escapeHtml(String(s ?? '')) : String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])));
    const { yearBE, term } = _getActiveTermInfoForRoom();
    const state = global._ocaClassroomOccupancyState;
    const byRoom = (state && state.termKey === `${yearBE}_${term}` && state.byRoom) ? state.byRoom : {};
    const rmInfo = byRoom[_normRoomKey(roomNo)] || { usages: [] };
    const usages = Array.isArray(rmInfo.usages) ? rmInfo.usages : [];
    let modal = document.getElementById('modalOcaRoomUsagesPopover');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modalOcaRoomUsagesPopover';
      modal.style.cssText = 'display:none;position:fixed;inset:0;z-index:100060;background:rgba(15,23,42,0.62);align-items:center;justify-content:center;padding:16px;';
      modal.addEventListener('click', (ev) => { if (ev.target === modal) modal.style.display = 'none'; });
      document.body.appendChild(modal);
    }
    let onlyWithStudents = false;
    let query = '';
    const renderRows = () => {
      const q = query.trim().toLowerCase();
      const rows = usages.filter(u => {
        if (onlyWithStudents && !(Number(u.studentCount || 0) > 0)) return false;
        if (q && !`${u.courseCode} ${u.section} ${u.scheduleLabel} ${u.teacherName || ''}`.toLowerCase().includes(q)) return false;
        return true;
      });
      const tbody = modal.querySelector('#tbodyRoomUsagesPop');
      const cntEl = modal.querySelector('#lblRoomUsagesPopCount');
      if (cntEl) cntEl.textContent = `${rows.length} / ${usages.length} รายการ`;
      if (!tbody) return;
      tbody.innerHTML = rows.length ? rows.map(u => `<tr style="border-bottom:1px solid #EEF2F6;"><td style="padding:7px 10px;font-family:monospace;font-weight:800;color:#0369A1;">${esc(u.courseCode)}</td><td style="padding:7px 10px;text-align:center;font-weight:700;">${esc(u.section)}</td><td style="padding:7px 10px;color:#334155;">${esc(u.scheduleLabel)}</td><td style="padding:7px 10px;color:#475569;">${esc(u.teacherName || '-')}</td><td style="padding:7px 10px;text-align:right;font-family:monospace;font-weight:800;color:${u.studentCount > 0 ? '#047857' : '#64748B'};">${Number(u.studentCount || 0)}</td></tr>`).join('') : '<tr><td colspan="5" style="text-align:center;padding:20px;color:#64748B;">ไม่พบรายการที่ตรงเงื่อนไข</td></tr>';
    };
    const withStCnt = usages.filter(u => Number(u.studentCount || 0) > 0).length;
    modal.innerHTML = `<div style="width:100%;max-width:740px;max-height:84vh;background:#FFFFFF;color:#0F172A;border:1px solid #CBD5E1;border-radius:14px;overflow:hidden;box-shadow:0 20px 50px rgba(15,23,42,0.32);display:flex;flex-direction:column;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;background:#EEF4F0;border-bottom:1.5px solid #CBE0D5;">
        <div><strong style="font-size:15px;color:#064E3B;"><i class="fa-solid fa-door-open" style="margin-right:6px;"></i>คอร์ส / รอบที่ใช้ห้อง ${esc(roomNo)}</strong><span id="lblRoomUsagesPopCount" style="margin-left:8px;font-size:12px;font-weight:800;color:#0369A1;"></span></div>
        <button type="button" id="btnCloseRoomUsagesPop" style="border:none;background:transparent;font-size:20px;color:#334155;cursor:pointer;" aria-label="ปิด">&times;</button>
      </div>
      <div style="padding:10px 16px;border-bottom:1px solid #E2E8F0;display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
        <input type="text" id="inpRoomUsagesSearch" placeholder="ค้นหารหัสคอร์ส, กลุ่ม, รอบ, ครู..." style="flex:1 1 220px;height:36px;padding:0 11px;border:1px solid #CBD5E1;border-radius:8px;font-size:13px;" />
        <button type="button" id="btnRoomPopAll" style="height:34px;padding:0 12px;border-radius:8px;border:1px solid #064E3B;background:#064E3B;color:#FFFFFF;font-size:12px;font-weight:700;cursor:pointer;">ทั้งหมด (${usages.length})</button>
        <button type="button" id="btnRoomPopActive" style="height:34px;padding:0 12px;border-radius:8px;border:1px solid #CBD5E1;background:#FFFFFF;color:#334155;font-size:12px;font-weight:700;cursor:pointer;">เฉพาะที่มี น.ศ. (${withStCnt})</button>
      </div>
      <div style="overflow:auto;flex:1;max-height:58vh;"><table style="width:100%;border-collapse:collapse;font-size:12.5px;"><thead><tr style="position:sticky;top:0;background:#F8FAFC;border-bottom:1.5px solid #CBD5E1;"><th style="padding:8px 10px;text-align:left;">รหัสคอร์ส</th><th style="padding:8px 10px;text-align:center;">กลุ่ม</th><th style="padding:8px 10px;text-align:left;">รอบเวลา</th><th style="padding:8px 10px;text-align:left;">ครูผู้สอน</th><th style="padding:8px 10px;text-align:right;">น.ศ. (คน)</th></tr></thead><tbody id="tbodyRoomUsagesPop"></tbody></table></div>
    </div>`;
    modal.querySelector('#btnCloseRoomUsagesPop')?.addEventListener('click', () => { modal.style.display = 'none'; });
    modal.querySelector('#inpRoomUsagesSearch')?.addEventListener('input', (ev) => { query = ev.target.value || ''; renderRows(); });
    const bAll = modal.querySelector('#btnRoomPopAll');
    const bAct = modal.querySelector('#btnRoomPopActive');
    const syncToggle = () => {
      if (bAll) { bAll.style.background = !onlyWithStudents ? '#064E3B' : '#FFFFFF'; bAll.style.color = !onlyWithStudents ? '#FFFFFF' : '#334155'; bAll.style.borderColor = !onlyWithStudents ? '#064E3B' : '#CBD5E1'; }
      if (bAct) { bAct.style.background = onlyWithStudents ? '#047857' : '#FFFFFF'; bAct.style.color = onlyWithStudents ? '#FFFFFF' : '#334155'; bAct.style.borderColor = onlyWithStudents ? '#047857' : '#CBD5E1'; }
    };
    bAll?.addEventListener('click', () => { onlyWithStudents = false; syncToggle(); renderRows(); });
    bAct?.addEventListener('click', () => { onlyWithStudents = true; syncToggle(); renderRows(); });
    renderRows();
    modal.style.display = 'flex';
  }
  global.OcaRoleEnhancements = global.OcaRoleEnhancements || {};
  global.OcaRoleEnhancements.openRoomUsagesPopover = openRoomUsagesPopover;

  function ocaBindReceiptRoomCapacityListener() {
    const inpRoom = document.getElementById('txtRcptRoom');
    if (!inpRoom || inpRoom.dataset.ocaCapBound === '1') return;
    inpRoom.dataset.ocaCapBound = '1';
    inpRoom.addEventListener('input', () => ocaCheckReceiptRoomCapacityWarning());
    inpRoom.addEventListener('change', () => ocaCheckReceiptRoomCapacityWarning());
  }

  function ocaCheckReceiptRoomCapacityWarning() {
    ocaBindReceiptRoomCapacityListener();
    const inpRoom = document.getElementById('txtRcptRoom');
    if (!inpRoom) return;
    let warnEl = document.getElementById('ocaReceiptRoomCapWarning');
    const rmRaw = String(inpRoom.value || '').trim();
    if (!rmRaw || (typeof global.receiptCurrentType !== 'undefined' && global.receiptCurrentType !== 'tuition')) {
      if (warnEl) warnEl.style.display = 'none';
      return;
    }
    const cap = _getGroupTransferRoomCapacity(rmRaw);
    if (!cap) {
      if (warnEl) warnEl.style.display = 'none';
      return;
    }
    const { yearBE, term } = _getActiveTermInfoForRoom();
    const state = global._ocaClassroomOccupancyState;
    if (!state || state.termKey !== `${yearBE}_${term}`) {
      if (!_classroomOccPromise) ocaRefreshClassroomOccupancyMap(false);
      if (warnEl) warnEl.style.display = 'none';
      return;
    }
    const rmInfo = state.byRoom[_normRoomKey(rmRaw)];
    if (!rmInfo) {
      if (warnEl) warnEl.style.display = 'none';
      return;
    }
    const selS = document.getElementById('selRcptSchedule');
    const sVal = String(selS?.value || '').trim();
    const optS = selS && selS.selectedIndex >= 0 ? selS.options[selS.selectedIndex] : null;
    let sId = (optS && optS.dataset && optS.dataset.scheduleId) ? optS.dataset.scheduleId : '';
    if (!sId && typeof global.resolveCanonicalScheduleId === 'function') sId = global.resolveCanonicalScheduleId(sVal) || '';
    const sKey = String(sId || sVal || '').toUpperCase();
    const curCount = (sKey && rmInfo.slotTotalMap && rmInfo.slotTotalMap[sKey] !== undefined) ? Number(rmInfo.slotTotalMap[sKey]) : Number(rmInfo.peakOccupancy || 0);
    if (curCount < cap) {
      if (warnEl) warnEl.style.display = 'none';
      return;
    }
    if (!warnEl) {
      warnEl = document.createElement('div');
      warnEl.id = 'ocaReceiptRoomCapWarning';
      warnEl.setAttribute('role', 'status');
      warnEl.style.cssText = 'margin-top:6px; padding:7px 10px; border-radius:8px; background:#FEE2E2; color:#B91C1C; border:1.5px solid #EF4444; font-size:11.5px; font-weight:700; line-height:1.4;';
      const host = inpRoom.parentElement || inpRoom;
      host.appendChild(warnEl);
    }
    const esc = (s) => (typeof global.escapeHtml === 'function' ? global.escapeHtml(String(s ?? '')) : String(s ?? ''));
    const overBy = Math.max(0, (curCount + 1) - cap);
    warnEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> เกินความจุห้อง ${esc(rmRaw)} (ปัจจุบัน ${curCount}/${cap} คน${overBy > 0 ? ', เกิน +' + overBy + ' คน' : ''}) — ยังสามารถรับสมัครเพิ่มต่อได้ แล้วค่อยแยกกลุ่มเรียนภายหลังในเมนู จัดการห้องเรียน`;
    warnEl.style.display = 'block';
  }

  async function ocaDeleteClassroomWithUsageCheck(roomNo) {
    await ocaRefreshClassroomOccupancyMap(false);
    const { yearBE, term } = _getActiveTermInfoForRoom();
    const state = global._ocaClassroomOccupancyState;
    const rmInfo = (state && state.byRoom) ? state.byRoom[_normRoomKey(roomNo)] : null;
    const usages = (rmInfo && Array.isArray(rmInfo.usages)) ? rmInfo.usages : [];
    const totalStudents = rmInfo ? Number(rmInfo.totalStudentCount || 0) : 0;
    if (usages.length > 0 || totalStudents > 0) {
      const lines = usages.slice(0, 8).map(u => `• ${u.courseCode} กลุ่ม ${u.section} (${u.scheduleLabel}) — ${u.studentCount} คน`).join('\n');
      const extra = usages.length > 8 ? `\n• และอีก ${usages.length - 8} รายการ...` : '';
      const warnMsg = `[คำเตือน] ห้องเรียน ${roomNo} ยังมีคอร์สหรือนักศึกษาใช้งานอยู่ในเทอม ${term}/${yearBE}!\n` +
        `จำนวนนักศึกษารวม: ${totalStudents} คน (${usages.length} กลุ่มเรียน)\n\n` +
        `${lines}${extra}\n\n` +
        `หมายเหตุ: การลบจะนำห้องนี้ออกจากตัวเลือกใหม่ แต่ประวัติเลขห้องในใบเสร็จเก่าจะยังคงอยู่\n` +
        `ต้องการดำเนินการลบห้องเรียน ${roomNo} ต่อหรือไม่?`;
      return await global.showConfirmModal(warnMsg);
    }
    return await global.showConfirmModal(`ยืนยันการลบห้องเรียน ${roomNo} หรือไม่?`);
  }

  // [v635] 6. Bulk HSK/YCT Exam Registration Open-Close Window ("Apply All")
  function ocaMountExamBulkWindowPanel() {
    if (document.getElementById('ocaExamBulkWindowPanel')) return;
    const editIdEl = document.getElementById('inpExamEditId');
    const formCard = editIdEl ? editIdEl.parentElement : null;
    if (!formCard || !formCard.parentElement) return;
    const panel = document.createElement('div');
    panel.id = 'ocaExamBulkWindowPanel';
    panel.style.cssText = 'background:rgba(4,120,87,0.08); border:1.5px solid rgba(4,120,87,0.35); border-radius:12px; padding:12px 14px; margin-bottom:14px;';
    panel.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
        <div style="font-size:13px; font-weight:800; color:var(--text-main);">
          <i class="fa-solid fa-calendar-check" style="color:#047857; margin-right:6px;"></i>กำหนดวันเปิด-ปิดรับสมัครแบบกลุ่ม (Apply All)
        </div>
        <div style="font-size:11.5px; color:var(--text-muted);">กรอกครั้งเดียวแล้วนำไปใช้กับทุกระดับที่เลือก — เว้นว่างช่องที่ไม่บังคับเพื่อคงค่าเดิมของแต่ละระดับ</div>
      </div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(195px, 1fr)); gap:8px; align-items:end;">
        <div style="min-width:0;">
          <label for="selExamBulkScope" style="font-size:11px; font-weight:700; color:var(--text-muted); display:block; margin-bottom:4px;">ขอบเขตระดับสอบ</label>
          <select id="selExamBulkScope" class="oca-input" style="width:100%; height:34px; font-size:12.5px; font-weight:700; padding-right:34px; box-sizing:border-box; text-overflow:ellipsis;">
            <option value="ALL">ทุกระดับ (HSK/YCT)</option>
            <option value="HSK">เฉพาะ HSK</option>
            <option value="YCT">เฉพาะ YCT</option>
          </select>
        </div>
        <div>
          <label for="inpExamBulkRegOpen" style="font-size:11px; font-weight:700; color:var(--text-muted); display:block; margin-bottom:4px;">วันเปิดรับสมัคร</label>
          <input type="date" id="inpExamBulkRegOpen" class="oca-input" style="width:100%; height:34px; font-size:12.5px;">
        </div>
        <div>
          <label for="inpExamBulkRegClose" style="font-size:11px; font-weight:700; color:var(--text-muted); display:block; margin-bottom:4px;">วันปิดรับสมัคร</label>
          <input type="date" id="inpExamBulkRegClose" class="oca-input" style="width:100%; height:34px; font-size:12.5px;">
        </div>
        <div>
          <label for="inpExamBulkAdmitDate" style="font-size:11px; font-weight:700; color:var(--text-muted); display:block; margin-bottom:4px;">วันรับบัตรสอบ (ไม่บังคับ)</label>
          <input type="date" id="inpExamBulkAdmitDate" class="oca-input" style="width:100%; height:34px; font-size:12.5px;">
        </div>
        <div>
          <label for="inpExamBulkExamDate" style="font-size:11px; font-weight:700; color:var(--text-muted); display:block; margin-bottom:4px;">วันสอบ (ไม่บังคับ)</label>
          <input type="date" id="inpExamBulkExamDate" class="oca-input" style="width:100%; height:34px; font-size:12.5px;">
        </div>
        <div>
          <button type="button" id="btnApplyExamBulkWindow" onclick="if(typeof window.ocaApplyExamBulkWindow==='function')window.ocaApplyExamBulkWindow();" style="width:100%; height:34px; padding:0 12px; border-radius:8px; border:none; background:#047857; color:#FFFFFF; font-size:12px; font-weight:800; cursor:pointer; white-space:nowrap;">
            <i class="fa-solid fa-layer-group" style="margin-right:4px;"></i>นำไปใช้กับทุกระดับที่เลือก
          </button>
        </div>
      </div>
    `;
    formCard.parentElement.insertBefore(panel, formCard);
  }

  async function ocaApplyExamBulkWindow() {
    const scope = String(document.getElementById('selExamBulkScope')?.value || 'ALL').trim().toUpperCase();
    const regOpen = String(document.getElementById('inpExamBulkRegOpen')?.value || '').trim();
    const regClose = String(document.getElementById('inpExamBulkRegClose')?.value || '').trim();
    const admitDate = String(document.getElementById('inpExamBulkAdmitDate')?.value || '').trim();
    const examDate = String(document.getElementById('inpExamBulkExamDate')?.value || '').trim();
    if (!regOpen && !regClose && !admitDate && !examDate) {
      if (typeof global.showToast === 'function') global.showToast('กรุณาระบุวันที่', 'โปรดเลือกอย่างน้อย 1 ช่องวันที่ก่อนกดนำไปใช้', 'warning');
      return;
    }
    if (regOpen && regClose && regOpen > regClose) {
      if (typeof global.showToast === 'function') global.showToast('ช่วงวันที่ไม่ถูกต้อง', 'วันเปิดรับสมัครต้องไม่เกินวันปิดรับสมัคร', 'warning');
      return;
    }
    const allList = Array.isArray(global._ocaExamConfigs) ? global._ocaExamConfigs : [];
    const targets = allList.filter(ex => ex && ex.id && (scope === 'ALL' || String(ex.group || '').toUpperCase() === scope));
    if (targets.length === 0) {
      if (typeof global.showToast === 'function') global.showToast('ไม่พบรอบสอบ', `ไม่พบรอบสอบในขอบเขต ${scope}`, 'warning');
      return;
    }
    const scopeLabel = scope === 'ALL' ? 'ทุกระดับทั้งหมด' : `เฉพาะ ${scope}`;
    const confirmMsg = `ยืนยันนำวันที่ไปใช้กับรอบสอบ ${targets.length} รายการ (${scopeLabel})?\n` +
      (regOpen || regClose ? `• เปิด-ปิดรับสมัคร: ${regOpen || '(คงเดิม)'} ถึง ${regClose || '(คงเดิม)'}\n` : '') +
      (admitDate ? `• วันรับบัตรสอบ: ${admitDate}\n` : '') +
      (examDate ? `• วันสอบ: ${examDate}\n` : '') +
      `\n(ยังสามารถแก้ไขแยกเฉพาะบางระดับด้านล่างได้ภายหลัง)`;
    if (typeof global.showConfirmModal === 'function' && !(await global.showConfirmModal(confirmMsg))) return;
    const btn = document.getElementById('btnApplyExamBulkWindow');
    if (btn) btn.disabled = true;
    try {
      const rows = [];
      targets.forEach(ex => {
        const nextOpen = regOpen || ex.regOpenDate || '';
        const nextClose = regClose || ex.regCloseDate || '';
        const modeVal = ex.isActive ? 'always' : 'disabled';
        rows.push({
          key: `exam_window:${ex.id}`,
          name: 'WINDOW',
          amount: 0,
          mode: modeVal,
          start_date: nextOpen || null,
          end_date: nextClose || null
        });
        if (examDate || admitDate) {
          const nextExam = examDate || ex.examDate || '';
          const nextAdmit = admitDate || ex.admitCardDate || '';
          const packedName = `${ex.group || 'HSK'}|${ex.level || ''}|${ex.format || 'Paper'}|${ex.time || ''}|${ex.room || ''}`.slice(0, 90);
          rows.push({
            key: `exam_cfg:${ex.id}`,
            name: packedName,
            amount: Math.max(0, Number(ex.price) || 0),
            mode: modeVal,
            start_date: nextExam || null,
            end_date: nextAdmit || null
          });
          rows.push({
            key: `exam_meta:${ex.id}`,
            name: String(ex.note || '').trim().slice(0, 90),
            amount: 0,
            mode: modeVal,
            start_date: nextExam || null,
            end_date: nextAdmit || null
          });
        }
      });
      if (typeof _supabase !== 'undefined' && _supabase) {
        const { error } = await _supabase.from('fee_settings').upsert(rows, { onConflict: 'key' });
        if (error) throw error;
      }
      targets.forEach(ex => {
        if (regOpen) ex.regOpenDate = regOpen;
        if (regClose) ex.regCloseDate = regClose;
        if (examDate) ex.examDate = examDate;
        if (admitDate) ex.admitCardDate = admitDate;
      });
      if (typeof global.renderCourseExamsTable === 'function') global.renderCourseExamsTable();
      if (typeof global.populateOfflineReceiptExamDropdown === 'function') global.populateOfflineReceiptExamDropdown();
      if (typeof global.broadcastOcaDataSync === 'function') global.broadcastOcaDataSync('fee_settings');
      if (typeof global.logSecurityAuditAction === 'function') {
        global.logSecurityAuditAction('EXAM_BULK_WINDOW_SAVED', `กำหนดวันเปิด-ปิดรับสมัครสอบแบบกลุ่ม (${scopeLabel}) จำนวน ${targets.length} รายการ`, targets.length);
      }
      if (typeof global.showToast === 'function') {
        global.showToast('อัปเดตทุกระดับสำเร็จ', `นำไปใช้กับรอบสอบ ${targets.length} รายการ (${scopeLabel}) เรียบร้อยแล้ว`, 'success');
      }
    } catch (err) {
      console.error('[ocaApplyExamBulkWindow] error:', err);
      if (typeof global.showToast === 'function') global.showToast('อัปเดตไม่สำเร็จ', err?.message || String(err), 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  // [v636] 7. Pending Student ID Card Queue & Safe Batch CR-80 Card Printing (Zero Photo Mix-Up)
  const OCA_CARD_BATCH_MAX = 30;
  function _getCardQueueEsc(s) {
    return typeof global.escapeHtml === 'function'
      ? global.escapeHtml(String(s ?? ''))
      : String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function _hasValidCardPhotoUrl(url) {
    const u = String(url || '').trim();
    return Boolean(u && (u.startsWith('http') || u.startsWith('data:image/') || u.length > 50));
  }
  function _updatePendingCardSelectedCount() {
    const boxes = Array.from(document.querySelectorAll('#tbodyPendingCardQueue input.oca-pending-card-chk:checked'));
    const btn = document.getElementById('btnOpenBatchCardPrint');
    if (btn) btn.innerHTML = `<i class="fa-solid fa-print" style="margin-right:5px;"></i>ตรวจสอบและพิมพ์บัตรแบบชุด (${boxes.length} ใบ)`;
  }
  function _renderPendingCardQueueRows() {
    const tbody = document.getElementById('tbodyPendingCardQueue');
    const badge = document.getElementById('badgePendingCardCount');
    if (!tbody) return;
    const all = Array.isArray(global._ocaPendingCardStudents) ? global._ocaPendingCardStudents : [];
    const photoFilter = String(document.getElementById('selPendingCardPhotoFilter')?.value || 'READY');
    const q = String(document.getElementById('inpPendingCardSearch')?.value || '').trim().toLowerCase();
    const filtered = all.filter(st => {
      if (photoFilter === 'READY' && !st.hasPhoto) return false;
      if (photoFilter === 'NO_PHOTO' && st.hasPhoto) return false;
      if (q) {
        const hay = `${st.studentId} ${st.fullName} ${st.course || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (badge) badge.textContent = `${filtered.length} / ${all.length} คน`;
    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:18px; color:var(--text-muted);">ไม่พบนักศึกษารอออกบัตรตามเงื่อนไขที่เลือก</td></tr>';
      _updatePendingCardSelectedCount();
      return;
    }
    tbody.innerHTML = filtered.map(st => {
      const escSid = _getCardQueueEsc(st.studentId);
      const thumb = st.hasPhoto
        ? `<img src="${_getCardQueueEsc(st.photoUrl)}" alt="${escSid}" loading="lazy" style="width:34px; height:42px; object-fit:cover; border-radius:4px; border:1px solid rgba(148,163,184,0.4); background:#02231c;" onerror="this.style.display='none';">`
        : `<div style="width:34px; height:42px; border-radius:4px; border:1px dashed rgba(245,158,11,0.7); background:rgba(245,158,11,0.08); display:flex; align-items:center; justify-content:center; color:#B45309; font-size:13px;"><i class="fa-solid fa-camera"></i></div>`;
      const pill = st.hasPhoto
        ? '<span style="display:inline-flex; align-items:center; gap:4px; padding:2px 8px; border-radius:999px; background:#D1FAE5; color:#065F46; border:1px solid #10B981; font-size:11px; font-weight:700; white-space:nowrap;">พร้อมพิมพ์</span>'
        : '<span style="display:inline-flex; align-items:center; gap:4px; padding:2px 8px; border-radius:999px; background:#FEF3C7; color:#92400E; border:1px solid #F59E0B; font-size:11px; font-weight:700; white-space:nowrap;">รอรูปถ่าย</span>';
      return `
        <tr style="border-bottom:1px solid rgba(148,163,184,0.18);">
          <td style="text-align:center; padding:6px 8px;">
            <input type="checkbox" class="oca-pending-card-chk" data-sid="${escSid}" ${st.hasPhoto ? '' : 'disabled title="ยังไม่มีรูปถ่าย กรุณาเพิ่มรูปก่อนพิมพ์แบบชุด"'} onchange="if(typeof window.ocaOnPendingCardChkChange==='function')window.ocaOnPendingCardChkChange(this);">
          </td>
          <td style="text-align:center; padding:6px 8px;">${thumb}</td>
          <td style="font-family:monospace; font-weight:800; padding:6px 10px; white-space:nowrap;">${escSid}</td>
          <td style="padding:6px 10px; font-weight:600;">${_getCardQueueEsc(st.fullName || '-')}</td>
          <td style="padding:6px 10px; font-size:12px;">${_getCardQueueEsc(st.course || '-')}</td>
          <td style="text-align:center; padding:6px 8px;">${pill}</td>
          <td style="text-align:center; padding:6px 8px; white-space:nowrap;">
            <button type="button" data-sid="${escSid}" onclick="if(typeof window.ocaPickPendingCardStudent==='function')window.ocaPickPendingCardStudent(this.dataset.sid);" style="padding:3px 9px; border-radius:6px; border:1px solid #0284C7; background:rgba(56,189,248,0.14); color:#0369A1; font-size:11px; font-weight:700; cursor:pointer;"><i class="fa-solid fa-id-card"></i> ดึงไปแก้/แตะบัตร</button>
          </td>
        </tr>`;
    }).join('');
    _updatePendingCardSelectedCount();
  }
  function ocaOnPendingCardChkChange(chk) {
    if (chk && chk.checked) {
      const checkedCnt = document.querySelectorAll('#tbodyPendingCardQueue input.oca-pending-card-chk:checked').length;
      if (checkedCnt > OCA_CARD_BATCH_MAX) {
        chk.checked = false;
        if (typeof global.showToast === 'function') global.showToast('จำกัดชุดละไม่เกิน 30 ใบ', 'กรุณาพิมพ์ชุดนี้ก่อน แล้วค่อยเลือกชุดถัดไป', 'warning');
      }
    }
    _updatePendingCardSelectedCount();
  }
  function ocaSelectBatchPendingCards(limit = OCA_CARD_BATCH_MAX) {
    const cap = Math.min(OCA_CARD_BATCH_MAX, Math.max(1, Number(limit) || OCA_CARD_BATCH_MAX));
    const boxes = Array.from(document.querySelectorAll('#tbodyPendingCardQueue input.oca-pending-card-chk:not(:disabled)'));
    boxes.forEach((b, i) => { b.checked = i < cap; });
    _updatePendingCardSelectedCount();
  }
  function ocaClearBatchPendingCards() {
    document.querySelectorAll('#tbodyPendingCardQueue input.oca-pending-card-chk').forEach(b => { b.checked = false; });
    _updatePendingCardSelectedCount();
  }
  function ocaPickPendingCardStudent(studentId) {
    const list = Array.isArray(global._ocaPendingCardStudents) ? global._ocaPendingCardStudents : [];
    const hit = list.find(s => String(s.studentId) === String(studentId));
    if (hit && typeof global.selectStudentForCard === 'function') {
      global.selectStudentForCard(hit);
      const studio = document.querySelector('#tabCard .oca-card-studio-grid');
      if (studio && typeof studio.scrollIntoView === 'function') studio.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
  function ocaMountPendingCardQueuePanel() {
    if (document.getElementById('ocaPendingCardQueueCard')) return;
    const grid = document.querySelector('#tabCard .oca-card-studio-grid');
    if (!grid || !grid.parentElement) return;
    const card = document.createElement('div');
    card.id = 'ocaPendingCardQueueCard';
    card.className = 'oca-chart-card';
    card.style.cssText = 'margin-bottom:16px; padding:16px;';
    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <span style="font-size:14px; font-weight:800; color:var(--text-main);"><i class="fa-solid fa-layer-group" style="color:var(--color-gold); margin-right:6px;"></i>คิวรายชื่อนักศึกษารอออกบัตร (ยังไม่มีบัตร MIFARE และยังไม่เคยพิมพ์บัตร)</span>
          <span id="badgePendingCardCount" style="font-size:11.5px; font-family:monospace; font-weight:800; padding:2px 9px; border-radius:999px; background:#E0F2FE; color:#0369A1; border:1px solid #38BDF8;">0 คน</span>
        </div>
        <div style="font-size:11.5px; color:var(--text-muted);">พิมพ์ชุดละไม่เกิน ${OCA_CARD_BATCH_MAX} ใบ • 1 ใบ = 1 หน้า CR-80 (85.6mm x 54mm) • Preload รูปครบก่อนพิมพ์</div>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:10px;">
        <select id="selPendingCardPhotoFilter" class="oca-input" style="height:34px; font-size:12px; font-weight:700; width:195px;" onchange="if(typeof window.ocaRenderPendingCardQueue==='function')window.ocaRenderPendingCardQueue();">
          <option value="READY">พร้อมพิมพ์ (มีรูปแล้ว)</option>
          <option value="NO_PHOTO">ยังไม่มีรูปถ่าย</option>
          <option value="ALL">ทั้งหมด</option>
        </select>
        <input type="text" id="inpPendingCardSearch" class="oca-input" style="height:34px; font-size:12px; width:200px;" placeholder="กรองรหัส / ชื่อ / คอร์ส..." oninput="if(typeof window.ocaRenderPendingCardQueue==='function')window.ocaRenderPendingCardQueue();">
        <button type="button" class="oca-btn-secondary" style="height:34px; padding:0 11px; font-size:12px;" onclick="if(typeof window.ocaSelectBatchPendingCards==='function')window.ocaSelectBatchPendingCards(${OCA_CARD_BATCH_MAX});"><i class="fa-solid fa-check-double"></i> เลือก ${OCA_CARD_BATCH_MAX} คนแรก (มีรูป)</button>
        <button type="button" class="oca-btn-cancel-custom" style="height:34px; padding:0 11px; font-size:12px;" onclick="if(typeof window.ocaClearBatchPendingCards==='function')window.ocaClearBatchPendingCards();">ล้างที่เลือก</button>
        <button type="button" id="btnOpenBatchCardPrint" class="oca-btn-print" onclick="if(typeof window.ocaOpenBatchCardPrintPreview==='function')window.ocaOpenBatchCardPrintPreview();" style="height:34px; padding:0 14px; font-size:12px; font-weight:800; border-radius:8px; cursor:pointer; margin-left:auto; white-space:nowrap;"><i class="fa-solid fa-print" style="margin-right:5px;"></i>ตรวจสอบและพิมพ์บัตรแบบชุด (0 ใบ)</button>
      </div>
      <div class="oca-table-scroll-container oca-custom-scrollbar" style="max-height:280px; overflow-y:auto !important; overflow-x:auto !important; border:1px solid rgba(148,163,184,0.28); border-radius:8px;">
        <table id="tablePendingCardQueue" class="oca-table" style="width:100%; border-collapse:collapse; font-size:12.5px;">
          <thead>
            <tr>
              <th style="position:sticky; top:0; z-index:2; width:40px; text-align:center;">เลือก</th>
              <th style="position:sticky; top:0; z-index:2; width:56px; text-align:center;">รูป</th>
              <th style="position:sticky; top:0; z-index:2; width:105px; white-space:nowrap;">รหัสนักศึกษา</th>
              <th style="position:sticky; top:0; z-index:2; min-width:160px;">ชื่อ - นามสกุล</th>
              <th style="position:sticky; top:0; z-index:2; min-width:130px;">คอร์สเรียน</th>
              <th style="position:sticky; top:0; z-index:2; width:96px; text-align:center;">สถานะรูป</th>
              <th style="position:sticky; top:0; z-index:2; width:135px; text-align:center;">จัดการ</th>
            </tr>
          </thead>
          <tbody id="tbodyPendingCardQueue"><tr><td colspan="7" style="text-align:center; padding:18px; color:var(--text-muted);">กำลังโหลดคิวรอออกบัตร...</td></tr></tbody>
        </table>
      </div>
    `;
    grid.parentElement.insertBefore(card, grid);
    ocaLoadPendingCardQueue(false);
  }
  async function ocaLoadPendingCardQueue(force = false) {
    const tbody = document.getElementById('tbodyPendingCardQueue');
    if (!force && Array.isArray(global._ocaPendingCardStudents) && (Date.now() - (global._ocaPendingCardLoadedAt || 0) < 30000)) {
      _renderPendingCardQueueRows();
      return global._ocaPendingCardStudents;
    }
    if (tbody) tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:18px; color:var(--text-muted);"><i class="fa-solid fa-spinner fa-spin"></i> กำลังดึงรายชื่อนักศึกษารอออกบัตร...</td></tr>';
    if (typeof _supabase === 'undefined' || !_supabase) {
      global._ocaPendingCardStudents = [];
      _renderPendingCardQueueRows();
      return [];
    }
    try {
      const yt = (typeof global.getResolvedActiveYearTerm === 'function') ? global.getResolvedActiveYearTerm() : { yearBE: String(new Date().getFullYear() + 543), term: '1' };
      const yr2 = String(yt.yearBE || (new Date().getFullYear() + 543)).slice(-2);
      const tNo = Number(yt.term) || 1;
      const tPrefix = yr2 + String(tNo);
      const nextTPrefix = tNo < 5 ? (yr2 + String(tNo + 1)) : (String(Number(yr2) + 1).padStart(2, '0') + '0');
      const cols = 'student_id, prefix, full_name, current_course, current_schedule, year_be, term, status, smart_card_uid, photo_url, notes';
      const fetchStudents = () => {
        if (typeof global.fetchAllPaginatedSupabaseRows === 'function') {
          return global.fetchAllPaginatedSupabaseRows(() => _supabase.from('students').select(cols).gte('student_id', tPrefix + '0000').lt('student_id', nextTPrefix + '0000').order('student_id', { ascending: true }), 1000, 10000);
        }
        return _supabase.from('students').select(cols).gte('student_id', tPrefix + '0000').lt('student_id', nextTPrefix + '0000').order('student_id', { ascending: true }).limit(1000).then(({ data, error }) => { if (error) throw error; return data || []; });
      };
      const [rows, auditRes] = await Promise.all([
        fetchStudents(),
        _supabase.from('security_audit_logs').select('details').eq('action', 'PRINT_STUDENT_CARD').order('created_at', { ascending: false }).limit(1000)
      ]);
      const _cardHaveIds = new Set((rows || []).map(s => String(s && s.student_id || '').trim()).filter(Boolean));
      const _retCardRows = await ocaFetchReturningStudentsForRange(tPrefix + '0000', nextTPrefix + '0000', cols, _cardHaveIds);
      if (Array.isArray(_retCardRows) && _retCardRows.length > 0) rows.push(..._retCardRows);
      const printedSids = new Set();
      if (!auditRes.error && Array.isArray(auditRes.data)) {
        auditRes.data.forEach(log => {
          const matches = String(log.details || '').match(/\b\d{7}\b/g);
          if (matches) matches.forEach(id => printedSids.add(id));
        });
      }
      const pending = [];
      (rows || []).forEach(s => {
        if (!s || !s.student_id) return;
        const stUp = String(s.status || '').trim().toUpperCase();
        const notes = String(s.notes || '');
        if (stUp === 'DELETED' || stUp === 'DROPPED' || stUp === 'CANCELLED' || stUp === 'SLIP_REJECTED' || notes.includes('[DELETED_ARCHIVE]')) return;
        if (String(s.smart_card_uid || '').trim()) return;
        if (notes.includes('[CARD_PRINTED') || printedSids.has(String(s.student_id).trim())) return;
        const fullName = typeof global.formatStudentNameWithPrefix === 'function' ? global.formatStudentNameWithPrefix(s.prefix, s.full_name) : (s.full_name || '');
        const photoUrl = String(s.photo_url || '').trim();
        pending.push({
          studentId: String(s.student_id).trim(),
          id: String(s.student_id).trim(),
          fullName,
          rawName: s.full_name || '',
          prefix: s.prefix || '',
          course: s.current_course || '-',
          schedule: s.current_schedule || '-',
          yearBE: s.year_be || String(yt.yearBE),
          term: s.term || String(yt.term),
          smartCardUid: '',
          photoUrl,
          hasPhoto: _hasValidCardPhotoUrl(photoUrl),
          notes
        });
      });
      pending.sort((a, b) => String(a.studentId).localeCompare(String(b.studentId), undefined, { numeric: true }));
      global._ocaPendingCardStudents = pending;
      global._ocaPendingCardLoadedAt = Date.now();
      _renderPendingCardQueueRows();
      ocaSyncPendingCardSidebarBadges();
      return pending;
    } catch (err) {
      console.warn('[ocaLoadPendingCardQueue] error:', err?.message || err);
      if (tbody) tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:18px; color:#B91C1C;">โหลดคิวไม่สำเร็จ: ${_getCardQueueEsc(err?.message || String(err))}</td></tr>`;
      return [];
    }
  }
  function ocaSyncPendingCardSidebarBadges() {
    const readyCnt = (Array.isArray(global._ocaPendingCardStudents) ? global._ocaPendingCardStudents : []).filter(s => s && s.hasPhoto).length;
    ['badgeCatRegPendingCards', 'badgeNavCardPending'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.textContent = String(readyCnt);
        el.style.display = readyCnt > 0 ? 'inline-block' : 'none';
      }
    });
  }
  function ocaSyncClassroomOverCapSidebarBadges() {
    const list = Array.isArray(global.cachedClassroomsList) ? global.cachedClassroomsList : [];
    const state = global._ocaClassroomOccupancyState;
    const byRoom = (state && state.byRoom) ? state.byRoom : {};
    let overCapCnt = 0;
    list.forEach(r => {
      if (!r) return;
      const cap = Math.max(1, Number(r.capacity) || 30);
      const rmInfo = byRoom[_normRoomKey(r.roomNo)] || null;
      const peak = rmInfo ? Number(rmInfo.peakOccupancy || 0) : 0;
      if (cap > 0 && peak > cap) overCapCnt++;
    });
    ['badgeCatAcadOverCap', 'badgeSubRoomsOverCap'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.textContent = String(overCapCnt);
        el.style.display = overCapCnt > 0 ? 'inline-block' : 'none';
      }
    });
  }
  let _ocaActionBadgesInFlight = false;
  global.ocaRefreshStaffActionBadges = async function(opts = {}) {
    if (_ocaActionBadgesInFlight) return;
    _ocaActionBadgesInFlight = true;
    try {
      const tasks = [];
      if (opts.canCard && typeof ocaLoadPendingCardQueue === 'function') {
        tasks.push(ocaLoadPendingCardQueue(false).catch(() => {}));
      }
      if (opts.canCourses && typeof ocaRefreshClassroomOccupancyMap === 'function') {
        tasks.push(ocaRefreshClassroomOccupancyMap(false).catch(() => {}));
      }
      if (tasks.length > 0) await Promise.all(tasks);
      if (opts.canCard) ocaSyncPendingCardSidebarBadges();
      if (opts.canCourses) ocaSyncClassroomOverCapSidebarBadges();
    } finally {
      _ocaActionBadgesInFlight = false;
    }
  };
  global.ocaSyncPendingCardSidebarBadges = ocaSyncPendingCardSidebarBadges;
  global.ocaSyncClassroomOverCapSidebarBadges = ocaSyncClassroomOverCapSidebarBadges;

  function ocaPreloadCardPhotoVerified(url, timeoutMs = 10000) {
    const cleanUrl = String(url || '').trim();
    if (!_hasValidCardPhotoUrl(cleanUrl)) return Promise.resolve({ ok: false, reason: 'NO_PHOTO' });
    return new Promise(resolve => {
      let done = false;
      const finish = (res) => { if (!done) { done = true; clearTimeout(timer); resolve(res); } };
      const timer = setTimeout(() => finish({ ok: false, reason: 'TIMEOUT' }), timeoutMs);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (!img.complete || !(img.naturalWidth > 0)) return finish({ ok: false, reason: 'EMPTY' });
        if (typeof img.decode === 'function') {
          img.decode().then(() => finish({ ok: true, src: cleanUrl }), () => finish({ ok: true, src: cleanUrl }));
        } else {
          finish({ ok: true, src: cleanUrl });
        }
      };
      img.onerror = () => finish({ ok: false, reason: 'LOAD_ERROR' });
      img.src = cleanUrl;
    });
  }
  async function ocaOpenBatchCardPrintPreview() {
    const checkedSids = Array.from(document.querySelectorAll('#tbodyPendingCardQueue input.oca-pending-card-chk:checked')).map(b => String(b.dataset.sid || '').trim()).filter(Boolean).slice(0, OCA_CARD_BATCH_MAX);
    if (!checkedSids.length) {
      if (typeof global.showToast === 'function') global.showToast('กรุณาเลือกนักศึกษา', 'ติ๊กเลือกนักศึกษาที่มีรูปถ่ายอย่างน้อย 1 คนก่อนพิมพ์แบบชุด', 'warning');
      return;
    }
    const all = Array.isArray(global._ocaPendingCardStudents) ? global._ocaPendingCardStudents : [];
    const selected = checkedSids.map(sid => all.find(s => s.studentId === sid)).filter(Boolean);
    const oldModal = document.getElementById('modalBatchCardPrintPreview');
    if (oldModal) oldModal.remove();
    const modal = document.createElement('div');
    modal.id = 'modalBatchCardPrintPreview';
    modal.style.cssText = 'position:fixed; inset:0; z-index:9999; background:rgba(15,23,42,0.72); display:flex; align-items:center; justify-content:center; padding:16px;';
    modal.innerHTML = `
      <div style="background:var(--bg-card,#FFFFFF); color:var(--text-main,#0F172A); border-radius:14px; width:100%; max-width:920px; max-height:88vh; display:flex; flex-direction:column; border:1px solid rgba(148,163,184,0.35); overflow:hidden;">
        <div style="padding:14px 18px; border-bottom:1px solid rgba(148,163,184,0.28); display:flex; justify-content:space-between; align-items:center;">
          <div style="font-size:15px; font-weight:800;"><i class="fa-solid fa-shield-halved" style="color:#047857; margin-right:6px;"></i>ตรวจสอบรูปถ่ายและรายชื่อก่อนพิมพ์บัตรชุด (CR-80 85.6mm x 54mm)</div>
          <button type="button" onclick="document.getElementById('modalBatchCardPrintPreview')?.remove();" style="border:none; background:transparent; font-size:18px; cursor:pointer; color:var(--text-muted);"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div id="batchCardPreloadStatus" style="padding:12px 18px; font-size:13px; font-weight:700; color:#0369A1; background:rgba(56,189,248,0.1); border-bottom:1px solid rgba(56,189,248,0.25);">กำลังโหลดและตรวจสอบรูปถ่าย 0 / ${selected.length} ใบ...</div>
        <div id="batchCardPreviewGrid" style="padding:14px 18px; overflow-y:auto; flex:1; display:grid; grid-template-columns:repeat(auto-fill, minmax(165px, 1fr)); gap:10px;"></div>
        <div style="padding:12px 18px; border-top:1px solid rgba(148,163,184,0.28); display:flex; justify-content:flex-end; gap:10px; align-items:center;">
          <button type="button" class="oca-btn-cancel-custom" onclick="document.getElementById('modalBatchCardPrintPreview')?.remove();" style="height:38px; padding:0 16px;">ยกเลิก</button>
          <button type="button" id="btnConfirmBatchCardPrint" disabled style="height:38px; padding:0 18px; border-radius:8px; border:none; background:#047857; color:#FFFFFF; font-size:13px; font-weight:800; cursor:pointer; opacity:0.6;"><i class="fa-solid fa-print" style="margin-right:5px;"></i>กำลังตรวจสอบรูป...</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    const statusEl = document.getElementById('batchCardPreloadStatus');
    const gridEl = document.getElementById('batchCardPreviewGrid');
    const confirmBtn = document.getElementById('btnConfirmBatchCardPrint');
    const verifiedList = [];
    let failedCount = 0;
    for (let i = 0; i < selected.length; i++) {
      const st = selected[i];
      if (statusEl) statusEl.textContent = `กำลังโหลดและตรวจสอบรูปถ่าย ${i + 1} / ${selected.length} ใบ (${st.studentId})...`;
      const res = await ocaPreloadCardPhotoVerified(st.photoUrl, 10000);
      const tile = document.createElement('div');
      if (res.ok) {
        verifiedList.push({ ...st, verifiedPhotoUrl: res.src });
        tile.style.cssText = 'border:1.5px solid #10B981; border-radius:10px; padding:8px; text-align:center; background:rgba(16,185,129,0.06);';
        tile.innerHTML = `<img src="${_getCardQueueEsc(res.src)}" alt="${_getCardQueueEsc(st.studentId)}" style="width:72px; height:90px; object-fit:cover; border-radius:6px; border:1px solid #10B981; margin:0 auto 6px auto; display:block;"><div style="font-family:monospace; font-weight:800; font-size:12.5px;">${_getCardQueueEsc(st.studentId)}</div><div style="font-size:11.5px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${_getCardQueueEsc(st.fullName)}</div><div style="font-size:10.5px; font-weight:700; color:#047857; margin-top:3px;"><i class="fa-solid fa-circle-check"></i> รูปพร้อมพิมพ์</div>`;
      } else {
        failedCount++;
        tile.style.cssText = 'border:1.5px solid #EF4444; border-radius:10px; padding:8px; text-align:center; background:#FEE2E2; color:#B91C1C;';
        tile.innerHTML = `<div style="width:72px; height:90px; border-radius:6px; border:1px dashed #DC2626; margin:0 auto 6px auto; display:flex; align-items:center; justify-content:center; font-size:20px;"><i class="fa-solid fa-image-slash"></i></div><div style="font-family:monospace; font-weight:800; font-size:12.5px;">${_getCardQueueEsc(st.studentId)}</div><div style="font-size:11.5px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${_getCardQueueEsc(st.fullName)}</div><div style="font-size:10.5px; font-weight:800; margin-top:3px;">คัดออก: โหลดรูปไม่ได้ (${_getCardQueueEsc(res.reason)})</div>`;
      }
      if (gridEl) gridEl.appendChild(tile);
    }
    if (statusEl) {
      statusEl.textContent = `พร้อมพิมพ์จริง ${verifiedList.length} ใบ` + (failedCount ? ` (คัดออกอัตโนมัติ ${failedCount} ใบเนื่องจากโหลดรูปไม่สำเร็จ)` : ' — ทุกรูปโหลดและตรวจสอบครบถ้วนแล้ว');
      statusEl.style.color = failedCount ? '#92400E' : '#065F46';
      statusEl.style.background = failedCount ? '#FEF3C7' : '#D1FAE5';
    }
    if (confirmBtn) {
      confirmBtn.disabled = verifiedList.length === 0;
      confirmBtn.style.opacity = verifiedList.length ? '1' : '0.5';
      confirmBtn.innerHTML = `<i class="fa-solid fa-print" style="margin-right:5px;"></i>ยืนยันสั่งพิมพ์บัตรชุด (${verifiedList.length} ใบ)`;
      confirmBtn.onclick = () => { modal.remove(); ocaExecuteBatchCardPrint(verifiedList); };
    }
  }
  // [v672] Print-Only AI Maroon (#800000) background helper for CR-80 cards (never overwrites DB or Student Portal photo)
  async function ocaConvertPhotoToPrintMaroon(src) {
    if (!src || typeof src !== 'string' || src.startsWith('data:image/svg') || typeof global.processPortraitToMaroonDataUri !== 'function') {
      return src;
    }
    try {
      let dataUrl = src;
      if (/^https?:\/\//i.test(src)) {
        const res = await fetch(src, { mode: 'cors', cache: 'no-cache' });
        if (!res.ok) return src;
        const blob = await res.blob();
        dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(reader.error || new Error('read failed'));
          reader.readAsDataURL(blob);
        });
      }
      if (!dataUrl || !dataUrl.startsWith('data:image/')) return src;
      const maroon = await global.processPortraitToMaroonDataUri(dataUrl, '#800000');
      return maroon || src;
    } catch (err) {
      console.warn('[ocaConvertPhotoToPrintMaroon] fallback to original photo:', err);
      return src;
    }
  }
  global.ocaConvertPhotoToPrintMaroon = ocaConvertPhotoToPrintMaroon;

  async function ocaExecuteBatchCardPrint(verifiedList) {
    const list = Array.isArray(verifiedList) ? verifiedList.slice(0, OCA_CARD_BATCH_MAX) : [];
    const printContainer = document.getElementById('printCardContainer');
    const cardFront = document.getElementById('cardFrontView');
    if (!list.length || !printContainer || !cardFront) return;
    const issueDate = (typeof global.updateCardDefaultIssueDate === 'function' ? global.updateCardDefaultIssueDate() : (document.getElementById('inpCardIssueDate')?.value || '-'));
    printContainer.innerHTML = '';
    const calibratedSelectors = ['#cardFrontFirstName', '#cardFrontLastName', '#cardFrontStudentId', '#cardFrontPhotoBox', '#cardFrontIssueDate'];
    for (let idx = 0; idx < list.length; idx++) {
      const st = list[idx];
      if (typeof global.showToast === 'function') {
        global.showToast('เตรียมพิมพ์บัตร CR-80', `กำลังปรับพื้นหลังแดงเลือดหมู AI (${idx + 1}/${list.length})...`, 'loading', 1500);
      }
      const parts = typeof global.parseStudentNameParts === 'function' ? global.parseStudentNameParts(st.fullName || st.rawName || '') : { firstName: st.fullName || '-', lastName: '' };
      const clone = cardFront.cloneNode(true);
      clone.className = 'oca-cr80-card landscape';
      clone.style.boxShadow = 'none';
      clone.style.borderRadius = '0px';
      clone.style.border = 'none';
      clone.style.margin = '0';
      clone.style.background = 'transparent';
      clone.style.backgroundImage = 'none';
      const setTxt = (sel, txt) => { const el = clone.querySelector(sel); if (el) el.textContent = txt || '-'; };
      setTxt('#cardFrontFirstName', parts.firstName || '-');
      setTxt('#cardFrontLastName', parts.lastName || '-');
      setTxt('#cardFrontStudentId', typeof global.toArabicDigits === 'function' ? global.toArabicDigits(st.studentId) : st.studentId);
      setTxt('#cardFrontIssueDate', issueDate);
      const photoEl = clone.querySelector('#cardFrontPhoto');
      const fbEl = clone.querySelector('#cardFrontPhotoFallback');
      const rawPhoto = st.verifiedPhotoUrl || st.photoUrl;
      if (photoEl) { photoEl.src = await ocaConvertPhotoToPrintMaroon(rawPhoto); photoEl.style.display = 'block'; }
      if (fbEl) fbEl.style.display = 'none';
      calibratedSelectors.forEach(sel => { const el = clone.querySelector(sel); if (el) el.style.transform = ''; });
      clone.removeAttribute('id');
      clone.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
      const pageDiv = document.createElement('div');
      pageDiv.className = 'cr80-card-page landscape' + (idx === list.length - 1 ? ' cr80-page-last' : '');
      if (idx < list.length - 1) pageDiv.style.cssText = 'page-break-after:always; break-after:page;';
      const scaler = document.createElement('div');
      scaler.className = 'cr80-card-scaler';
      scaler.appendChild(clone);
      pageDiv.appendChild(scaler);
      printContainer.appendChild(pageDiv);
    }
    let pageStyleEl = document.getElementById('dynamicCardPrintPageStyle');
    if (!pageStyleEl) { pageStyleEl = document.createElement('style'); pageStyleEl.id = 'dynamicCardPrintPageStyle'; document.head.appendChild(pageStyleEl); }
    pageStyleEl.textContent = '@page { size: 85.6mm 54mm !important; margin: 0mm !important; }';
    document.body.classList.add('printing-cr80-card');
    const imgs = Array.from(printContainer.querySelectorAll('img'));
    await Promise.all(imgs.map(img => (typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve())));
    if (typeof global.logSecurityAuditAction === 'function') {
      global.logSecurityAuditAction('PRINT_STUDENT_CARD', `พิมพ์บัตรประจำตัวนักศึกษาแบบชุด (CR-80) จำนวน ${list.length} ใบ: ${list.map(x => x.studentId).join(', ').slice(0, 400)}`, list.length);
    }
    let fallbackTimer = null;
    const cleanup = () => {
      if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
      document.body.classList.remove('printing-cr80-card');
      if (printContainer) printContainer.innerHTML = '';
      if (pageStyleEl && pageStyleEl.parentNode) pageStyleEl.parentNode.removeChild(pageStyleEl);
      window.removeEventListener('afterprint', cleanup);
      ocaMarkStudentsCardPrinted(list.map(x => x.studentId));
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    fallbackTimer = setTimeout(cleanup, 30000);
    setTimeout(() => window.print(), 150);
  }
  async function ocaMarkStudentsCardPrinted(studentIds) {
    const ids = Array.from(new Set((Array.isArray(studentIds) ? studentIds : []).map(x => String(x || '').trim()).filter(Boolean)));
    if (!ids.length) return;
    const tagDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const tag = `[CARD_PRINTED:${tagDate}]`;
    if (typeof _supabase !== 'undefined' && _supabase) {
      try {
        const { data: rows, error: selErr } = await _supabase.from('students').select('student_id, notes').in('student_id', ids);
        if (selErr) throw selErr;
        for (const r of (rows || [])) {
          const curNotes = String(r.notes || '').trim();
          if (curNotes.includes('[CARD_PRINTED')) continue;
          const nextNotes = curNotes ? `${curNotes} ${tag}` : tag;
          const { error: updErr } = await _supabase.from('students').update({ notes: nextNotes }).eq('student_id', r.student_id);
          if (updErr) console.warn('[ocaMarkStudentsCardPrinted] update warn:', updErr.message);
          else {
            global.broadcastOcaDataSync?.('students', 'UPDATE', { student_id: r.student_id });
            if (global.OcaStudentNotify && typeof global.OcaStudentNotify.notifyStudentEvent === 'function') {
              global.OcaStudentNotify.notifyStudentEvent(r.student_id, 'CARD_READY', 'บัตรนักศึกษาพร้อมรับแล้ว', 'สถาบันดำเนินการพิมพ์บัตรประจำตัวนักศึกษาเรียบร้อยแล้ว สามารถติดต่อรับบัตรได้ที่สถาบัน', { url: './student/?tab=card' });
            }
          }
        }
      } catch (err) {
        console.warn('[ocaMarkStudentsCardPrinted] error:', err?.message || err);
      }
    }
    if (Array.isArray(global._ocaPendingCardStudents)) {
      const doneSet = new Set(ids);
      global._ocaPendingCardStudents = global._ocaPendingCardStudents.filter(s => !doneSet.has(String(s.studentId)));
      _renderPendingCardQueueRows();
    }
  }

  // [v637] 8. Cross-Term Restored-Drop Sync & Optional Keep-Until Deadline Field
  async function ocaFetchRestoredDropRowsForTerm(yearBE, termNo) {
    if (typeof _supabase === 'undefined' || !_supabase) return { students: [], receipts: [] };
    try {
      const yNum = Number(yearBE) || 0;
      const tNum = Number(termNo) || 0;
      if (!yNum || !tNum) return { students: [], receipts: [] };
      const { data: stRows, error: stErr } = await _supabase.from('students')
        .select('student_id, prefix, full_name, current_course, current_schedule, year_be, term, status, notes')
        .gte('student_id', '6800000')
        .eq('year_be', yNum)
        .eq('term', tNum)
        .ilike('notes', '%กลับมาจากดรอป%')
        .limit(200);
      if (stErr) { console.warn('[ocaFetchRestoredDropRowsForTerm] students warn:', stErr.message); return { students: [], receipts: [] }; }
      const activeSt = (stRows || []).filter(s => s && s.student_id && !/DELETED|DROPPED|CANCELLED/i.test(String(s.status || '')));
      if (!activeSt.length) return { students: [], receipts: [] };
      const sids = activeSt.map(s => String(s.student_id).trim()).filter(Boolean);
      const { data: rcRows, error: rcErr } = await _supabase.from('receipts')
        .select('student_id, buyer_name, item_code, item_name, room, class_group, teacher_name, schedule, year_be, term, claim_status, edit_notes, learning_mode, receipt_type, created_at')
        .in('student_id', sids)
        .eq('year_be', yNum)
        .eq('term', tNum)
        .or('claim_status.is.null,claim_status.neq.VOIDED')
        .order('created_at', { ascending: false })
        .limit(400);
      if (rcErr) { console.warn('[ocaFetchRestoredDropRowsForTerm] receipts warn:', rcErr.message); return { students: activeSt, receipts: [] }; }
      const latestBySid = new Map();
      (rcRows || []).forEach(r => {
        if (!r || !r.student_id) return;
        const rt = String(r.receipt_type || '').trim().toLowerCase();
        if (rt && rt !== 'tuition') return;
        if (String(r.item_name || '').includes('ค่าธรรมเนียมย้ายคอร์ส')) return;
        if (typeof global.isReceiptVoided === 'function' && global.isReceiptVoided(r)) return;
        const sid = String(r.student_id).trim();
        if (!latestBySid.has(sid)) latestBySid.set(sid, r);
      });
      return { students: activeSt, receipts: Array.from(latestBySid.values()) };
    } catch (err) {
      console.warn('[ocaFetchRestoredDropRowsForTerm] err:', err?.message || err);
      return { students: [], receipts: [] };
    }
  }
  function ocaEnsureDropDeadlineField() {
    const remEl = document.getElementById('inpDropReasonRemarks');
    if (!remEl || !remEl.parentElement) return;
    let wrap = document.getElementById('wrapDropKeepUntil');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'wrapDropKeepUntil';
      wrap.style.cssText = 'margin-top:8px;';
      wrap.innerHTML = '<label for="inpDropKeepUntil" style="display:block; font-size:12px; font-weight:700; color:#0F172A; margin-bottom:4px;"><i class="fa-solid fa-calendar-day" style="color:#B45309; margin-right:4px;"></i>เก็บสิทธิ์ถึงเทอม/วันที่ (ไม่บังคับ)</label><input type="text" id="inpDropKeepUntil" class="oca-input" maxlength="60" placeholder="เช่น เทอม 1/2570 หรือ 31/03/2570" style="width:100%; height:36px; font-size:12.5px; background:#FFFFFF; color:#0F172A;">';
      remEl.parentElement.appendChild(wrap);
    }
    const inp = document.getElementById('inpDropKeepUntil');
    if (inp) inp.value = '';
  }

  // [v638] 9. Year Filters for Receipt History & Shipping Orders (carry-over pending parcels preserved)
  function _getActiveYearBeStr() {
    const yt = (typeof global.getResolvedActiveYearTerm === 'function') ? global.getResolvedActiveYearTerm() : null;
    return String((yt && yt.yearBE) || (new Date().getFullYear() + 543));
  }
  function _buildYearFilterSelect(id, ariaLabel, onChangeFn) {
    const curY = Number(_getActiveYearBeStr()) || (new Date().getFullYear() + 543);
    const sel = document.createElement('select');
    sel.id = id;
    sel.className = 'oca-input';
    sel.setAttribute('aria-label', ariaLabel);
    sel.style.cssText = 'height:36px; font-size:12.5px; font-weight:700; width:auto; min-width:118px; flex-shrink:0;';
    const allOpt = document.createElement('option');
    allOpt.value = 'ALL';
    allOpt.textContent = 'ทุกปี พ.ศ.';
    sel.appendChild(allOpt);
    for (let y = curY + 2; y >= curY - 3; y--) {
      const opt = document.createElement('option');
      opt.value = String(y);
      opt.textContent = `ปี ${y}`;
      if (y === curY) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.onchange = onChangeFn;
    return sel;
  }
  function _extractReceiptRowYearBe(row) {
    if (!row) return '';
    const rawY = row.yearBe || row.year_be || '';
    if (/^\d{4}$/.test(String(rawY))) return String(rawY);
    const rcNo = String(row.receiptNo || row.receipt_no || '').trim();
    if (/^\d{7}$/.test(rcNo)) return '25' + rcNo.slice(0, 2);
    const dt = String(row.createdAt || row.created_at || '').trim();
    if (/^\d{4}-/.test(dt)) {
      const yAd = Number(dt.slice(0, 4));
      if (yAd > 1900 && yAd < 2400) return String(yAd + 543);
    }
    return '';
  }
  function ocaEnsureReceiptHistoryYearFilter() {
    if (document.getElementById('selReceiptsHistoryYear')) return;
    const inp = document.getElementById('inpRcptHistSearch');
    if (!inp) return;
    const host = (inp.parentElement && inp.parentElement.parentElement) ? inp.parentElement.parentElement : inp.parentElement;
    if (!host) return;
    const sel = _buildYearFilterSelect('selReceiptsHistoryYear', 'กรองปี พ.ศ. ประวัติใบเสร็จ', () => {
      if (typeof global.filterReceiptHistoryTable === 'function') global.filterReceiptHistoryTable(true);
    });
    host.insertBefore(sel, inp.parentElement && inp.parentElement.parentElement === host ? inp.parentElement : inp);
  }
  function ocaFilterReceiptsHistoryByYear(list) {
    ocaEnsureReceiptHistoryYearFilter();
    const arr = Array.isArray(list) ? list : [];
    const sel = document.getElementById('selReceiptsHistoryYear');
    const yr = sel ? String(sel.value || 'ALL') : 'ALL';
    if (yr === 'ALL') return arr;
    return arr.filter(r => {
      const ry = _extractReceiptRowYearBe(r);
      return !ry || ry === yr;
    });
  }
  function ocaEnsureShippingYearFilter() {
    if (document.getElementById('selShippingYear')) return;
    const statusSel = document.getElementById('selShippingStatus');
    if (!statusSel || !statusSel.parentElement) return;
    const sel = _buildYearFilterSelect('selShippingYear', 'กรองปี พ.ศ. รายการจัดส่งพัสดุ', () => {
      if (typeof global.filterShippingOrders === 'function') global.filterShippingOrders(true);
    });
    sel.style.height = '40px';
    sel.style.width = '130px';
    sel.style.flex = '0 0 auto';
    sel.style.borderRadius = '8px';
    sel.style.boxSizing = 'border-box';
    statusSel.parentElement.insertBefore(sel, statusSel);
  }
  function ocaFilterShippingOrdersByYear(list) {
    ocaEnsureShippingYearFilter();
    const arr = Array.isArray(list) ? list : [];
    const sel = document.getElementById('selShippingYear');
    const yr = sel ? String(sel.value || 'ALL') : 'ALL';
    if (yr === 'ALL') return arr;
    return arr.filter(item => {
      if (!item) return false;
      const st = String(item.status || '').toUpperCase();
      const hasTrack = Boolean(String(item.trackingNo || item.tracking_number || '').trim());
      const isPending = !hasTrack && !['SHIPPED', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'VOIDED'].includes(st);
      if (isPending) return true;
      const ry = _extractReceiptRowYearBe(item);
      return !ry || ry === yr;
    });
  }

  function ocaNotifyShippedStudents(updatedRows, trackingNo, receiptNos) {
    if (!global.OcaStudentNotify || typeof global.OcaStudentNotify.notifyStudentEvent !== 'function') return;
    const sids = Array.from(new Set((Array.isArray(updatedRows) ? updatedRows : []).map(r => String((r && r.student_id) || '').trim()).filter(Boolean)));
    const trk = String(trackingNo || '').trim();
    const hasRealTrack = Boolean(trk && trk.toUpperCase() !== 'SHIPPED');
    const rcList = Array.isArray(receiptNos) ? receiptNos.map(x => String(x || '').trim()).filter(Boolean) : [];
    const rcSuffix = rcList.length === 1 ? ` (ใบเสร็จ #${rcList[0]})` : '';
    const msg = hasRealTrack ? `เลขพัสดุ: ${trk}${rcSuffix}` : `สถาบันดำเนินการจัดส่งตำราเรียนให้คุณแล้ว${rcSuffix}`;
    sids.forEach(sid => {
      global.OcaStudentNotify.notifyStudentEvent(sid, 'SHIPPING_UPDATED', 'จัดส่งตำราเรียนเรียบร้อยแล้ว', msg, {
        ref: hasRealTrack ? trk : '',
        url: './student/?tab=finance'
      });
    });
  }

  async function ocaLockApprovedSlipGuard(info, studentId, receiptNo, amount) {
    if (!info || typeof global._supabase === 'undefined' || !global._supabase) return false;
    const guard = global.OcaSlipGuard;
    if (!guard || typeof guard.normalizeSlipLockKeys !== 'function') return false;
    try {
      const sid = String(studentId || info.studentId || '').trim();
      const rcTag = receiptNo ? `${sid}#${receiptNo}` : sid;
      const amt = Math.max(0, Number(amount || info.expectedFee || 0));
      const nowIso = new Date().toISOString();
      const byKey = new Map();
      const courseName = String(info.course || '').trim();
      const addRows = (refVal, shaVal, dhashVal) => {
        const cleanRef = String(refVal || '').trim();
        const isRealRef = Boolean(
          cleanRef &&
          cleanRef !== 'ONLINE_SLIP_VERIFIED' &&
          cleanRef !== 'ONLINE_VERIFIED' &&
          cleanRef !== courseName &&
          /^[A-Za-z0-9_-]{6,64}$/.test(cleanRef)
        );
        const safeRef = isRealRef ? cleanRef : '';
        const cleanSha = String(shaVal || '').trim();
        const cleanDh = String(dhashVal || '').trim();
        if (!safeRef && !cleanSha && !cleanDh) return;
        const lockInfo = guard.normalizeSlipLockKeys(safeRef, cleanSha, cleanDh);
        const rows = (lockInfo && typeof lockInfo.buildLockRows === 'function')
          ? lockInfo.buildLockRows(rcTag, amt, nowIso)
          : [];
        rows.forEach(r => { if (r && r.key) byKey.set(r.key, r); });
      };
      addRows(info.slipRef, info.slipSha256, info.slipDhash);
      addRows(info.topupSlipRef, info.topupSlipSha256, info.topupSlipDhash);
      const lockRows = Array.from(byKey.values());
      if (lockRows.length === 0) return false;
      const { error: lockErr } = await global._supabase
        .from('fee_settings')
        .upsert(lockRows, { onConflict: 'key' });
      if (lockErr) {
        console.warn('[ocaLockApprovedSlipGuard] upsert warning:', lockErr.message || lockErr);
        return false;
      }
      return true;
    } catch (err) {
      console.warn('[ocaLockApprovedSlipGuard] exception:', err && err.message ? err.message : err);
      return false;
    }
  }

  function ocaBroadcastStudentForceLogout(studentId) {
    const sid = String(studentId || '').trim();
    const sb = global._supabase;
    if (!sid || !sb || typeof sb.channel !== 'function') return;
    try {
      const ch = sb.channel('oca_student_notif_' + sid);
      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        clearTimeout(safetyTimer);
        try { if (typeof sb.removeChannel === 'function') sb.removeChannel(ch); } catch (_) {}
      };
      const safetyTimer = setTimeout(cleanup, 6000);
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          ch.send({
            type: 'broadcast',
            event: 'student_force_logout',
            payload: { studentId: sid, reason: 'DELETED', ts: Date.now() }
          }).then(cleanup, cleanup);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          cleanup();
        } else if (status === 'CLOSED') {
          cleaned = true;
          clearTimeout(safetyTimer);
        }
      });
    } catch (_) {}
  }

  function ocaBuildVerifySlipGroupSelectHtml(info) {
    if (!info || typeof global.getCourseGroupInstructorList !== 'function') return '';
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
    const rawCode = String(info.courseCode || '').trim() || (String(info.course || '').match(/\b([A-Z]{1,3}\d{3,4}[A-Z]?)\b/i) || [])[1] || '';
    const act = (typeof global.resolveCurrentAcademicTerm === 'function' ? global.resolveCurrentAcademicTerm() : null) || { yearBE: 2570, term: 1 };
    const yBE = Number(info.yearBE || act.yearBE) || act.yearBE;
    const tNo = Number(info.term || act.term) || act.term;
    const gList = rawCode ? (global.getCourseGroupInstructorList(rawCode, info.schedule || '', tNo, yBE) || []) : [];
    if (!Array.isArray(gList) || gList.length === 0) return '';
    const curSec = String(info.groupSection || '').replace(/^กลุ่ม\s*/i, '').trim().toUpperCase();
    const opts = gList.map(g => {
      const sec = String(g.section || 'A').replace(/^กลุ่ม\s*/i, '').trim().toUpperCase() || 'A';
      const room = String(g.room || '').trim();
      const lec = String(g.lecturerName || '').trim();
      const val = esc(JSON.stringify({ section: sec, room, lecturerName: lec }));
      const sel = (curSec && curSec === sec) ? ' selected' : '';
      const label = `กลุ่ม ${esc(sec)}${room ? ' — ห้อง ' + esc(room) : ''}${lec ? ' (อ.' + esc(lec) + ')' : ''}`;
      return `<option value="${val}"${sel}>${label}</option>`;
    }).join('');
    return `<div style="background:var(--bg-subcard); border:1px solid var(--border-soft); border-radius:12px; padding:12px 14px;">
      <label for="selVerifySlipGroupRoom" style="display:block; font-size:12.5px; font-weight:700; color:var(--text-main); margin-bottom:6px;"><i class="fa-solid fa-users-rectangle" style="color:var(--color-gold); margin-right:6px;"></i>กลุ่มเรียน &amp; ห้องเรียน (ตรวจสอบก่อนออกใบเสร็จ)</label>
      <select id="selVerifySlipGroupRoom" class="oca-input" style="width:100%; box-sizing:border-box; font-size:13px; padding-right:28px; text-overflow:ellipsis;">
        <option value="">อัตโนมัติ (ยึดกลุ่มเดิมของ น.ศ. / กลุ่มแรกในรอบเวลา)</option>
        ${opts}
      </select>
    </div>`;
  }
  function ocaReadVerifySlipGroupSelection() {
    const el = document.getElementById('selVerifySlipGroupRoom');
    if (!el || !el.value) return null;
    try {
      const obj = JSON.parse(el.value);
      return (obj && obj.section) ? { section: String(obj.section).trim(), room: String(obj.room || '').trim(), lecturerName: String(obj.lecturerName || '').trim() } : null;
    } catch (_) { return null; }
  }

  global.ocaBuildVerifySlipGroupSelectHtml = ocaBuildVerifySlipGroupSelectHtml;
  global.ocaReadVerifySlipGroupSelection = ocaReadVerifySlipGroupSelection;
  global.ocaNotifyShippedStudents = ocaNotifyShippedStudents;
  global.ocaLockApprovedSlipGuard = ocaLockApprovedSlipGuard;
  global.ocaBroadcastStudentForceLogout = ocaBroadcastStudentForceLogout;
  global.ocaEnsureReceiptHistoryYearFilter = ocaEnsureReceiptHistoryYearFilter;
  global.ocaFilterReceiptsHistoryByYear = ocaFilterReceiptsHistoryByYear;
  global.ocaEnsureShippingYearFilter = ocaEnsureShippingYearFilter;
  global.ocaFilterShippingOrdersByYear = ocaFilterShippingOrdersByYear;
  global.ocaFetchRestoredDropRowsForTerm = ocaFetchRestoredDropRowsForTerm;
  global.ocaEnsureDropDeadlineField = ocaEnsureDropDeadlineField;
  global.ocaMountPendingCardQueuePanel = ocaMountPendingCardQueuePanel;
  global.ocaLoadPendingCardQueue = ocaLoadPendingCardQueue;
  global.ocaRenderPendingCardQueue = _renderPendingCardQueueRows;
  global.ocaOnPendingCardChkChange = ocaOnPendingCardChkChange;
  global.ocaSelectBatchPendingCards = ocaSelectBatchPendingCards;
  global.ocaClearBatchPendingCards = ocaClearBatchPendingCards;
  global.ocaPickPendingCardStudent = ocaPickPendingCardStudent;
  global.ocaPreloadCardPhotoVerified = ocaPreloadCardPhotoVerified;
  global.ocaOpenBatchCardPrintPreview = ocaOpenBatchCardPrintPreview;
  global.ocaExecuteBatchCardPrint = ocaExecuteBatchCardPrint;
  global.ocaMarkStudentsCardPrinted = ocaMarkStudentsCardPrinted;
  global.ocaBindReceiptRoomCapacityListener = ocaBindReceiptRoomCapacityListener;
  global.ocaMountExamBulkWindowPanel = ocaMountExamBulkWindowPanel;
  global.ocaApplyExamBulkWindow = ocaApplyExamBulkWindow;
  global.ocaEnsureExamRoomYearTermControls = ocaEnsureExamRoomYearTermControls;
  global.ocaRefreshClassroomOccupancyMap = ocaRefreshClassroomOccupancyMap;
  global.ocaRenderClassroomsTableEnhanced = ocaRenderClassroomsTableEnhanced;
  global.ocaCheckReceiptRoomCapacityWarning = ocaCheckReceiptRoomCapacityWarning;
  global.ocaDeleteClassroomWithUsageCheck = ocaDeleteClassroomWithUsageCheck;
  global.ocaSyncCourseLearningModeForModal = ocaSyncCourseLearningModeForModal;
  global.ocaSaveCourseLearningMode = ocaSaveCourseLearningMode;
  global.ocaApplyReceiptCourseLearningMode = ocaApplyReceiptCourseLearningMode;
  global.ocaGuardBatchGroupTransfer = ocaGuardBatchGroupTransfer;
  global.ocaGuardIndividualGroupTransfer = ocaGuardIndividualGroupTransfer;
  global.ocaRecordGroupTransferUndo = ocaRecordGroupTransferUndo;
  global.ocaUndoLastGroupTransfer = ocaUndoLastGroupTransfer;
  // [v658] Alphabetical Class Group Sorter (A..Z first, then numeric 1, 2, 10, empty last)
  function sortClassGroupList(list) {
    if (!Array.isArray(list) || list.length <= 1) return list;
    return list.slice().sort((a, b) => {
      const sa = String((a && (a.section || a.group || a.class_group)) || '').trim();
      const sb = String((b && (b.section || b.group || b.class_group)) || '').trim();
      if (!sa && !sb) return 0;
      if (!sa) return 1;
      if (!sb) return -1;
      const aNum = /^\d/.test(sa);
      const bNum = /^\d/.test(sb);
      if (aNum !== bNum) return aNum ? 1 : -1;
      return sa.localeCompare(sb, 'en', { numeric: true, sensitivity: 'base' });
    });
  }

  // [v659] Auto-Clone Course & Class-Group Layout on New Term / New Year (Zero Overwrite, Zero Student Carry-Over)
  let _autoSeedInFlightKey = '';
  const _autoSeedDoneKeys = new Set();
  async function ocaRefreshEmptyTermRolloverBanner() {
    try {
      const existing = document.getElementById('ocaEmptyTermRolloverBanner');
      if (existing) existing.remove();
      if (typeof sessionStorage === 'undefined' || !sessionStorage.getItem('oca_staff_sb_auth')) return;
      if (typeof global.cloneScheduleCoursesFromPrevTerm !== 'function') return;
      const curU = (typeof global.getSavedCurrentUser === 'function') ? global.getSavedCurrentUser() : null;
      if (!curU) return;
      const roleLow = String(curU.role || '').toLowerCase();
      const canManageCourses = (typeof global.hasUserPermission === 'function' && (global.hasUserPermission('courses') || global.hasUserPermission('settings')))
        || ['admin', 'academic', 'registrar'].some(k => roleLow.includes(k));
      if (!canManageCourses) return;

      const curYT = (typeof global.resolveCurrentAcademicTerm === 'function' ? global.resolveCurrentAcademicTerm() : null) || {};
      const activeY = String(curYT.yearBE || (new Date().getFullYear() + 543)).trim();
      const activeT = String(curYT.term || '1').trim();
      const selY = document.getElementById('selCourseFilterYear');
      const selT = document.getElementById('selCourseFilterTerm');
      const yBE = String((selY && selY.value) || activeY).trim();
      const tNo = String((selT && selT.value) || activeT).trim();
      // Only auto-clone for the ACTIVE academic term (never mutate DB while previewing an older term)
      if (yBE !== activeY || tNo !== activeT) return;
      const termKey = `${yBE}_${tNo}`;
      const cgMap = global._courseGroupInstructorByTermMap || {};
      const curGroups = cgMap[termKey] || {};
      const hasCurGroups = Object.keys(curGroups).length > 0;
      // Strictly earlier terms only (k < termKey) — never reverse-clone a future term into an older term
      const prevKeys = Object.keys(cgMap).filter(k => k < termKey && /^\d{4}_\d$/.test(k) && cgMap[k] && Object.keys(cgMap[k]).length > 0).sort();
      if (hasCurGroups || prevKeys.length === 0 || _autoSeedDoneKeys.has(termKey) || _autoSeedInFlightKey === termKey) return;

      _autoSeedInFlightKey = termKey;
      try {
        const res = await global.cloneScheduleCoursesFromPrevTerm(yBE, tNo, { silentAutoSeed: true });
        if (res && res.seeded) {
          _autoSeedDoneKeys.add(termKey);
          if (typeof global.renderCoursesTable === 'function' && Array.isArray(global.cachedCoursesList)) {
            global.renderCoursesTable(global.cachedCoursesList);
          }
          if (typeof global.renderSchedulesTable === 'function' && Array.isArray(global.cachedSchedulesList)) {
            global.renderSchedulesTable(global.cachedSchedulesList);
          }
          const srcLabel = String(res.srcKey || prevKeys[prevKeys.length - 1]).replace('_', '/');
          const lang = String(global._currentSystemLang || 'th').toLowerCase();
          const tTitle = lang === 'en' ? 'New Term Layout Auto-Copied' : (lang === 'zh' ? '已自动复制新学期课程分组' : 'ดึงผังคอร์ส & กลุ่มอัตโนมัติแล้ว');
          const tBody = lang === 'en'
            ? `Copied course & group layout from ${srcLabel} to ${yBE}/${tNo}. Student rosters start at 0.`
            : (lang === 'zh' ? `已从 ${srcLabel} 自动复制课程与分组至 ${yBE}/${tNo}，新学期学生人数从 0 开始。` : `ดึงผังคอร์สและกลุ่มเรียนจาก ${srcLabel} มาให้ปี ${yBE}/${tNo} แก้ไขต่อได้ทันที (รายชื่อนักเรียนเริ่มที่ 0)`);
          if (typeof global.showToast === 'function') global.showToast(tTitle, tBody, 'success');
          if (typeof global.logConfigAuditEvent === 'function') {
            await global.logConfigAuditEvent('คัดลอกผังคอร์ส & กลุ่มอัตโนมัติ (ขึ้นเทอมใหม่)', `จาก ${srcLabel} → ${yBE}/${tNo}`);
          }
        }
      } finally {
        _autoSeedInFlightKey = '';
      }
    } catch (_) {
      _autoSeedInFlightKey = '';
    }
  }

  function ocaResetRolloverState() {
    _autoSeedInFlightKey = '';
    _autoSeedDoneKeys.clear();
  }
  global.ocaResetRolloverState = ocaResetRolloverState;

  // Auto-check rollover ONLY when changing Course Manager filter (NOT Global Active Year/Term preview before Save)
  if (typeof document !== 'undefined') {
    document.addEventListener('change', (ev) => {
      const id = ev && ev.target ? ev.target.id : '';
      if (id === 'selCourseFilterYear' || id === 'selCourseFilterTerm') {
        setTimeout(ocaRefreshEmptyTermRolloverBanner, 250);
      }
    });
    setTimeout(ocaRefreshEmptyTermRolloverBanner, 2800);
  }

  // [v662] Shared Returning-Student & Deferral-By-Year Helpers (2570+)
  async function ocaFetchReturningStudentsForRange(minId, maxId, cols, existingIdsSet) {
    try {
      if (typeof _supabase === 'undefined' || !_supabase) return [];
      const rcRows = (typeof global.fetchAllPaginatedSupabaseRows === 'function')
        ? await global.fetchAllPaginatedSupabaseRows(() => _supabase.from('receipts')
          .select('student_id, receipt_type, claim_status, edit_notes, item_name')
          .gte('receipt_no', minId).lt('receipt_no', maxId)
          .or('claim_status.is.null,claim_status.neq.VOIDED')
          .order('receipt_no', { ascending: true }), 1000, 15000)
        : await _supabase.from('receipts')
          .select('student_id, receipt_type, claim_status, edit_notes, item_name')
          .gte('receipt_no', minId).lt('receipt_no', maxId)
          .or('claim_status.is.null,claim_status.neq.VOIDED').limit(1000)
          .then(({ data, error }) => { if (error) throw error; return data || []; });
      if (!Array.isArray(rcRows) || rcRows.length === 0) return [];
      const have = existingIdsSet instanceof Set ? existingIdsSet : new Set();
      const missingIds = Array.from(new Set(rcRows.filter(r => {
        if (!r || (typeof global.isReceiptVoided === 'function' && global.isReceiptVoided(r))) return false;
        const rt = String(r.receipt_type || '').trim().toLowerCase();
        return (!rt || rt === 'tuition') && !String(r.item_name || '').includes('ค่าธรรมเนียมย้ายคอร์ส');
      }).map(r => String(r.student_id || '').trim()).filter(id => id && !have.has(id))));
      if (missingIds.length === 0 || typeof global.fetchBatchedSupabaseIn !== 'function') return [];
      const fetched = await global.fetchBatchedSupabaseIn('students', cols, 'student_id', missingIds, 80);
      return (fetched || []).filter(s => s && !(typeof global.isStudentDeleted === 'function' && global.isStudentDeleted(s)));
    } catch (err) {
      console.warn('[ocaFetchReturningStudentsForRange] warn:', err);
      return [];
    }
  }

  async function ocaFetchDeferralsByYearBE(yrNum, defCols) {
    try {
      if (typeof _supabase === 'undefined' || !_supabase || Number(yrNum) < 2570) return [];
      const { data, error } = await _supabase.from('students')
        .select(defCols)
        .eq('year_be', Number(yrNum))
        .in('status', ['DROPPED', 'TRANSFERRED', 'ย้ายเทอม', 'ย้ายกลุ่ม'])
        .limit(500);
      if (error) { console.warn('[ocaFetchDeferralsByYearBE] warn:', error.message); return []; }
      return Array.isArray(data) ? data : [];
    } catch (err) {
      console.warn('[ocaFetchDeferralsByYearBE] warn:', err);
      return [];
    }
  }

  async function ocaMergeReturningMinistryStudents(students, yearFilter, isActiveFn) {
    if (!Array.isArray(students) || Number(yearFilter) < 2570) return students.length;
    const yp = String(yearFilter).slice(-2), np = String(Number(yp) + 1).padStart(2, '0');
    const cols = 'student_id, prefix, full_name, citizen_id, current_course, current_schedule, status, created_at, notes';
    const raw = await ocaFetchReturningStudentsForRange(yp + '00000', np + '00000', cols, new Set(students.map(s => String(s && s.student_id || '').trim())));
    const filtered = typeof isActiveFn === 'function' ? raw.filter(isActiveFn) : raw;
    if (filtered.length > 0) {
      students.push(...filtered);
      students.sort((a, b) => String(a.student_id || '').localeCompare(String(b.student_id || ''), undefined, { numeric: true }));
    }
    return students.length;
  }

  // [v671] Merge DB cl_room_* master list with any rooms active in course-group schedule maps
  function ocaMergeCourseScheduleRooms(rooms) {
    const out = Array.isArray(rooms) ? rooms.slice() : [];
    const seen = new Set(out.map(r => String((r && r.roomNo) || '').trim().toUpperCase()).filter(Boolean));
    const addRoom = (rawRm) => {
      const rm = String(rawRm || '').trim();
      const key = rm.toUpperCase();
      if (!rm || seen.has(key)) return;
      seen.add(key);
      out.push({
        roomNo: rm,
        name: rm === '1111' ? 'ห้องรอจัดสรร / ชั่วคราว (1111)' : (key === 'ONLINE' ? 'ห้องเรียนออนไลน์ Zoom' : 'ห้องเรียน ' + rm),
        capacity: key === 'ONLINE' ? 100 : 30,
        notes: 'จากผังคอร์สเรียน'
      });
    };
    const maps = [];
    if (global._courseGroupInstructorByTermMap && typeof global._courseGroupInstructorByTermMap === 'object') {
      maps.push(global._courseGroupInstructorByTermMap);
    }
    if (global.cachedCourseGroupInstructorMap && typeof global.cachedCourseGroupInstructorMap === 'object') {
      maps.push(global.cachedCourseGroupInstructorMap);
    }
    maps.forEach(m => {
      Object.values(m).forEach(val => {
        if (Array.isArray(val)) {
          val.forEach(g => { if (g && g.room) addRoom(g.room); });
        } else if (val && typeof val === 'object') {
          Object.values(val).forEach(arr => {
            if (Array.isArray(arr)) arr.forEach(g => { if (g && g.room) addRoom(g.room); });
          });
        }
      });
    });
    out.sort((a, b) => String((a && a.roomNo) || '').localeCompare(String((b && b.roomNo) || ''), undefined, { numeric: true }));
    return out;
  }

  // [v674] Student Cohort Type (NEW vs RETURNING) for Search Status badge & filter
  function ocaGetStudentCohortType(studentId, yearBE, termNo) {
    const sid = String(studentId || '').trim();
    const act = (typeof ocaResolveAuthoritativeActiveTerm === 'function') ? ocaResolveAuthoritativeActiveTerm() : { yearBE: '', term: '' };
    const yr = String(yearBE || act.yearBE || '').trim();
    const t = String(termNo || act.term || '').trim();
    if (!/^\d{4}$/.test(yr) || sid.length < 2) return '';
    if (/^\d{7}$/.test(sid) && /^[1-5]$/.test(t)) {
      const actPrefix3 = yr.slice(-2) + t;
      return sid.slice(0, 3) >= actPrefix3 ? 'NEW' : 'RETURNING';
    }
    return sid.slice(0, 2) === yr.slice(-2) ? 'NEW' : 'RETURNING';
  }
  function ocaRenderStudentCohortBadgeHtml(studentId, yearBE, status) {
    const st = String(status || '').trim();
    const stUp = st.toUpperCase();
    if (stUp === 'DROPPED' || st === 'ดรอป' || st === 'ดรอปเรียน' || st === 'พักการเรียน' || st === 'ลาออก' || st === 'ยกเลิก') {
      return ' <span style="display:inline-block;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:700;background:#FEE2E2;color:#991B1B;border:1px solid #FCA5A5;vertical-align:middle;white-space:nowrap;">ดรอปเรียน</span>';
    }
    const t = ocaGetStudentCohortType(studentId, yearBE);
    if (t === 'NEW') {
      return ' <span style="display:inline-block;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:700;background:#DCFCE7;color:#166534;border:1px solid #86EFAC;vertical-align:middle;white-space:nowrap;">น.ศ.ใหม่</span>';
    }
    if (t === 'RETURNING') {
      return ' <span style="display:inline-block;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:700;background:#E0F2FE;color:#0369A1;border:1px solid #7DD3FC;vertical-align:middle;white-space:nowrap;">ต่อคอร์ส</span>';
    }
    return '';
  }
  // [v695] Point 1: Same-price course transfer never issues a new receipt
  function ocaSyncTransferReceiptCheckboxState() {
    const selFee = document.getElementById('selTransferFeeType');
    const inpCustom = document.getElementById('inpTransferCustomFee');
    const chkRcpt = document.getElementById('chkTransferIssueReceipt');
    if (!chkRcpt) return;
    let feeVal = 0;
    if (selFee && selFee.value === 'custom') {
      feeVal = Number(inpCustom ? inpCustom.value : 0) || 0;
    } else if (selFee) {
      feeVal = Number(selFee.value || 0) || 0;
    }
    if (feeVal <= 0) {
      chkRcpt.checked = false;
      chkRcpt.disabled = true;
    } else {
      chkRcpt.disabled = false;
      chkRcpt.checked = true;
    }
  }
  global.ocaSyncTransferReceiptCheckboxState = ocaSyncTransferReceiptCheckboxState;

  function ocaApplyTransferTuitionDiff(diff) {
    global._ocaTransferZeroDiffAck = false;
    const d = Number(diff || 0);
    const selFee = document.getElementById('selTransferFeeType');
    const boxCustom = document.getElementById('boxTransferCustomFee');
    const inpCustom = document.getElementById('inpTransferCustomFee');
    const chkRcpt = document.getElementById('chkTransferIssueReceipt');
    if (d > 0) {
      global._ocaTransferAutoPriceDiff = d;
      if (selFee) selFee.value = 'custom';
      if (boxCustom) boxCustom.style.display = 'block';
      if (inpCustom) inpCustom.value = String(d);
      if (chkRcpt) { chkRcpt.disabled = false; chkRcpt.checked = true; }
    } else {
      global._ocaTransferAutoPriceDiff = 0;
      if (selFee) selFee.value = '0';
      if (boxCustom) boxCustom.style.display = 'none';
      if (inpCustom) inpCustom.value = '';
      if (chkRcpt) { chkRcpt.checked = false; chkRcpt.disabled = (d === 0); }
    }
  }
  global.ocaApplyTransferTuitionDiff = ocaApplyTransferTuitionDiff;

  // [v695] Point 2: Shared tuition receipt sync & cache invalidation on course transfer
  async function ocaSyncTuitionReceiptOnTransfer(supabaseClient, opts) {
    if (!supabaseClient || !opts || !opts.studentId || !opts.newCourse) return null;
    const sid = String(opts.studentId).trim();
    const { data: rRaw, error: rErr } = await supabaseClient
      .from('receipts')
      .select('receipt_no, edit_notes, item_code, item_name, receipt_type, claim_status, year_be, term, schedule, class_group, teacher_name, room')
      .eq('student_id', sid)
      .order('receipt_no', { ascending: false })
      .limit(20);
    if (rErr) throw rErr;
    const isVoidFn = typeof global.isReceiptVoided === 'function'
      ? global.isReceiptVoided
      : (r) => String(r && r.claim_status || '').toUpperCase() === 'VOIDED';
    const skipNo = String(opts.skipReceiptNo || '').trim();
    const activeTuition = (rRaw || []).filter(r =>
      r &&
      String(r.receipt_type || '').trim().toLowerCase() === 'tuition' &&
      !isVoidFn(r) &&
      String(r.claim_status || '').trim().toUpperCase() !== 'VOIDED' &&
      (!skipNo || String(r.receipt_no || '').trim() !== skipNo)
    );
    if (activeTuition.length === 0) return null;
    const targetY = Number(opts.newYearBE || 0);
    const targetT = Number(opts.newTerm || 0);
    const oldNorm = String(opts.oldCourse || '').trim().toUpperCase();
    let targetRc = null;
    if (targetY > 0 && targetT > 0) {
      const sameTerm = activeTuition.filter(r => Number(r.year_be || 0) === targetY && Number(r.term || 0) === targetT);
      if (sameTerm.length > 0) {
        if (oldNorm) {
          targetRc = sameTerm.find(r => {
            const ic = String(r.item_code || '').trim().toUpperCase();
            const iname = String(r.item_name || '').trim().toUpperCase();
            return (ic && (ic === oldNorm || oldNorm.includes(ic))) || (iname && iname.includes(oldNorm));
          }) || sameTerm[0];
        } else {
          targetRc = sameTerm[0];
        }
      }
    }
    if (!targetRc) {
      if (oldNorm) {
        targetRc = activeTuition.find(r => {
          const ic = String(r.item_code || '').trim().toUpperCase();
          const iname = String(r.item_name || '').trim().toUpperCase();
          return (ic && (ic === oldNorm || oldNorm.includes(ic))) || (iname && iname.includes(oldNorm));
        }) || activeTuition[0];
      } else {
        targetRc = activeTuition[0];
      }
    }
    let tRoom = String(opts.room || '').trim();
    let tGrp = String(opts.classGroup || '').trim();
    let tTeacher = String(opts.teacherName || '').trim();
    const newCourse = String(opts.newCourse || '').trim();
    const newSchedule = String(opts.newSchedule || '').trim();
    if ((!tRoom || !tGrp || !tTeacher) && typeof global.getCourseGroupInstructorList === 'function') {
      try {
        const actYT = (typeof global.resolveCurrentAcademicTerm === 'function' ? global.resolveCurrentAcademicTerm() : null) || { yearBE: 2570, term: 1 };
        const canonSch = (typeof global.resolveCanonicalScheduleId === 'function' ? global.resolveCanonicalScheduleId(newSchedule) : '') || newSchedule || 'SCH-01';
        const gList = global.getCourseGroupInstructorList(newCourse, canonSch, targetT || targetRc.term || actYT.term, targetY || targetRc.year_be || actYT.yearBE);
        if (Array.isArray(gList) && gList.length > 0) {
          const mg = (tGrp ? gList.find(g => String(g.section || '').trim().toUpperCase() === tGrp.toUpperCase()) : null) || gList[0];
          if (!tRoom && mg.room) tRoom = String(mg.room).trim();
          if (!tGrp && mg.section) tGrp = String(mg.section).trim();
          if (!tTeacher && mg.lecturerName) tTeacher = String(mg.lecturerName).trim();
        }
      } catch (_) {}
    }
    const isNewTextbook = opts.textbookOption === 'new';
    const rNote = `${targetRc.edit_notes || ''} [ย้ายคอร์ส: ${opts.oldCourse || '-'} -> ${newCourse}${isNewTextbook ? ' | สิทธิ์ตำราใหม่' : ''}]`.trim();
    const rcUpdatePayload = {
      item_code: newCourse,
      item_name: `ค่าเล่าเรียนและอุปกรณ์ (${newCourse})`,
      edit_notes: rNote,
      ...(newSchedule ? { schedule: newSchedule } : {}),
      ...(tRoom ? { room: tRoom } : {}),
      ...(tGrp ? { class_group: tGrp } : {}),
      ...(tTeacher ? { teacher_name: tTeacher } : {}),
      ...(isNewTextbook ? {
        claim_status: 'PENDING',
        claimed_at: null,
        claimed_by: null,
        material_type: 'หนังสือและสมุด'
      } : {})
    };
    const { error: uErr } = await supabaseClient.from('receipts').update(rcUpdatePayload).eq('receipt_no', targetRc.receipt_no);
    if (uErr) throw uErr;
    global.broadcastOcaDataSync?.('receipts', 'UPDATE', { receipt_no: targetRc.receipt_no, student_id: opts.studentId || '' });
    return targetRc.receipt_no;
  }
  global.ocaSyncTuitionReceiptOnTransfer = ocaSyncTuitionReceiptOnTransfer;

  function ocaRefreshCachesAfterTransfer() {
    try {
      if (typeof global.cachedReceiptsData !== 'undefined') global.cachedReceiptsData = [];
      if (typeof global.cachedStudentReportData !== 'undefined') global.cachedStudentReportData = [];
      if (global._ocaCoreCacheDirty && typeof global._ocaCoreCacheDirty === 'object') {
        global._ocaCoreCacheDirty.receipts = true;
        global._ocaCoreCacheDirty.students = true;
        global._ocaCoreCacheDirty.courses = true;
      }
      if (typeof global.ocaInvalidateRpcCaches === 'function') global.ocaInvalidateRpcCaches();
      if (typeof global.invalidateOcaReportCaches === 'function') {
        global.invalidateOcaReportCaches('students');
        global.invalidateOcaReportCaches('receipts');
      }
      if (typeof global.onRosterFilterChanged === 'function') global.onRosterFilterChanged();
      if (typeof global.renderCoursesTable === 'function' && Array.isArray(global.cachedCoursesList) && global.cachedCoursesList.length > 0) {
        global.renderCoursesTable(global.cachedCoursesList);
      }
      if (typeof global.refreshCourseGroupManagerCounts === 'function') global.refreshCourseGroupManagerCounts();
    } catch (_) {}
  }
  global.ocaRefreshCachesAfterTransfer = ocaRefreshCachesAfterTransfer;

  // [v695] Point 3: Alphabetical teacher name sorting helper (keeps 'ไม่ระบุผู้สอน' / 'อื่นๆ' at end)
  function ocaSortTeachersAlpha(list) {
    if (!Array.isArray(list)) return [];
    const getName = (item) => {
      if (typeof item === 'string') return item.trim();
      if (!item || typeof item !== 'object') return '';
      return String(item.label || item.fullName || item.full_name || item.name || item.username || '').trim();
    };
    const tailOrder = (name) => {
      if (name === 'ไม่ระบุผู้สอน') return 1;
      if (name === 'อื่นๆ' || name === 'Other') return 2;
      return 0;
    };
    return list.slice().sort((a, b) => {
      const na = getName(a);
      const nb = getName(b);
      const ta = tailOrder(na);
      const tb = tailOrder(nb);
      if (ta !== tb) return ta - tb;
      return na.localeCompare(nb, 'th', { sensitivity: 'base' });
    });
  }
  global.ocaSortTeachersAlpha = ocaSortTeachersAlpha;

  // [v699] Point 6: Promote 'ระบบสำหรับครูผู้สอน' (#btnNavTeacher) to top-level sidebar menu with matching gold FA icon
  function ocaPromoteTeacherMenuToTopLevel() {
    try {
      const btn = document.getElementById('btnNavTeacher');
      if (!btn) return;
      btn.classList.add('oca-main-top-item');
      const oldSvg = btn.querySelector('svg.oca-duotone-svg');
      if (oldSvg) {
        const ico = document.createElement('i');
        ico.className = 'fa-solid fa-chalkboard-user oca-main-menu-fa';
        ico.setAttribute('aria-hidden', 'true');
        oldSvg.replaceWith(ico);
      }
      const existingTopLi = document.getElementById('liNavTeacherTop');
      if (existingTopLi && existingTopLi.contains(btn)) return;
      const catEl = document.getElementById('catAcademic') || btn.closest('div.oca-cat-submenu');
      const catLi = catEl ? catEl.closest('li.oca-sidebar-group') : btn.closest('li.oca-sidebar-group');
      const topUl = catLi ? catLi.parentNode : document.querySelector('ul.oca-sidebar-nav');
      if (!topUl) return;
      const li = existingTopLi || document.createElement('li');
      li.id = 'liNavTeacherTop';
      li.className = 'oca-sidebar-top-item';
      li.appendChild(btn);
      if (catLi && catLi.parentNode === topUl) {
        topUl.insertBefore(li, catLi.nextSibling);
      } else {
        topUl.appendChild(li);
      }
      if (typeof global.applyUserPermissions === 'function') {
        const curUser = typeof global.getSavedCurrentUser === 'function' ? global.getSavedCurrentUser() : null;
        if (curUser) {
          const allowed = typeof global.hasUserPermission === 'function' ? global.hasUserPermission('teacher') : true;
          btn.style.display = allowed ? '' : 'none';
          li.style.display = allowed ? '' : 'none';
        }
      }
    } catch (_) {}
  }
  global.ocaPromoteTeacherMenuToTopLevel = ocaPromoteTeacherMenuToTopLevel;

  // [v697] Point 6: Teacher New-Student-in-Group Alert (Click-to-Acknowledge) & Strict Multi-Group Switcher
  global._ocaTeacherAckCache = global._ocaTeacherAckCache || new Map();

  function ocaGetCurrentTeacherGroupKey() {
    const sel = document.getElementById('selTeacherCourseGroup');
    const val = String((sel && sel.value) || 'ALL').trim();
    if (!val || val === 'ALL') return '';
    const act = (typeof global.resolveCurrentAcademicTerm === 'function' ? global.resolveCurrentAcademicTerm() : null) || { yearBE: 2570, term: 1 };
    const yy = String(act.yearBE || 2570).slice(-2);
    const t = String(act.term || 1).replace(/\D/g, '') || '1';
    const safeVal = val.replace(/[^A-Za-z0-9:_-]/g, '_').replace(/::/g, '_').slice(0, 24);
    return `${yy}${t}_${safeVal}`;
  }
  global.ocaGetCurrentTeacherGroupKey = ocaGetCurrentTeacherGroupKey;

  async function ocaLoadTeacherGroupAckSet(groupKey) {
    const gk = String(groupKey || ocaGetCurrentTeacherGroupKey() || '').trim();
    if (!gk) return new Set();
    if (global._ocaTeacherAckCache.has(gk)) return global._ocaTeacherAckCache.get(gk);
    const set = new Set();
    const sb = getSb();
    if (sb) {
      try {
        const prefix = `t_ack:${gk}:`;
        const { data, error } = await sb.from('fee_settings').select('key').like('key', `${prefix}%`).limit(1000);
        if (error) console.warn('[ocaLoadTeacherGroupAckSet]', error.message);
        (data || []).forEach((r) => {
          const sid = String(r.key || '').slice(prefix.length).trim();
          if (sid) set.add(sid);
        });
      } catch (err) {
        console.warn('[ocaLoadTeacherGroupAckSet] err:', err && err.message ? err.message : err);
      }
    }
    global._ocaTeacherAckCache.set(gk, set);
    return set;
  }
  global.ocaLoadTeacherGroupAckSet = ocaLoadTeacherGroupAckSet;

  async function ocaAckTeacherNewStudent(studentId, groupKey, btnEl) {
    const sid = String(studentId || '').trim();
    const gk = String(groupKey || ocaGetCurrentTeacherGroupKey() || '').trim();
    if (!sid || !gk) return;
    if (!global._ocaTeacherAckCache.has(gk)) global._ocaTeacherAckCache.set(gk, new Set());
    global._ocaTeacherAckCache.get(gk).add(sid);
    if (btnEl) {
      btnEl.classList.add('is-acked');
      btnEl.innerHTML = '<i class="fa-solid fa-check"></i> รับทราบแล้ว';
      btnEl.disabled = true;
    }
    document.querySelectorAll(`.oca-tp-new-in-group-badge[data-ack-sid="${sid.replace(/"/g, '')}"]`).forEach((el) => {
      el.classList.add('is-acked');
      el.innerHTML = '<i class="fa-solid fa-check"></i> รับทราบแล้ว';
    });
    const sb = getSb();
    if (sb) {
      try {
        const key = `t_ack:${gk}:${sid}`.slice(0, 50);
        const { error } = await sb.from('fee_settings').upsert([{ key, name: 'ACK', amount: 1, mode: 'teacher_ack', updated_at: new Date().toISOString() }], { onConflict: 'key' });
        if (error) throw error;
        global.broadcastOcaDataSync?.('fee_settings', 'UPSERT', { key });
      } catch (err) {
        console.warn('[ocaAckTeacherNewStudent] save err:', err && err.message ? err.message : err);
      }
    }
    ocaRenderTeacherGroupSwitcherBar();
  }
  global.ocaAckTeacherNewStudent = ocaAckTeacherNewStudent;

  function ocaRenderTeacherNewStudentBadgeHtml(student, isContacted) {
    const sid = String((student && student.student_id) || '').trim();
    if (!sid || isContacted) return '';
    const gk = ocaGetCurrentTeacherGroupKey();
    if (!gk) return '';
    const ackSet = global._ocaTeacherAckCache.get(gk);
    if (ackSet && ackSet.has(sid)) {
      return `<span class="oca-tp-new-in-group-badge is-acked" data-ack-sid="${esc(sid)}"><i class="fa-solid fa-check"></i> รับทราบแล้ว</span>`;
    }
    return `<button type="button" class="oca-tp-new-in-group-badge" data-ack-sid="${esc(sid)}" onclick="window.ocaAckTeacherNewStudent('${esc(sid)}','${esc(gk)}',this)" title="คลิกเพื่อรับทราบว่าเห็นนักศึกษาใหม่ในกลุ่มนี้แล้ว"><i class="fa-solid fa-bell"></i> น.ศ. ใหม่เข้ากลุ่ม • รอติดต่อ</button>`;
  }
  global.ocaRenderTeacherNewStudentBadgeHtml = ocaRenderTeacherNewStudentBadgeHtml;

  function ocaRenderTeacherGroupSwitcherBar() {
    try {
      const sel = document.getElementById('selTeacherCourseGroup');
      const tab = document.getElementById('tabTeacher');
      if (!sel || !tab) return;
      let bar = document.getElementById('ocaTeacherMultiGroupBar');
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'ocaTeacherMultiGroupBar';
        const anchor = tab.querySelector('.oca-tp-control-ribbon') || sel.closest('div');
        if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(bar, anchor.nextSibling);
        else tab.insertBefore(bar, tab.firstChild);
      }
      const opts = Array.from(sel.options || []).filter((o) => o && o.value && o.value !== 'ALL');
      if (opts.length === 0) { bar.style.display = 'none'; return; }
      bar.style.display = 'flex';
      const curVal = sel.value;
      const curOpt = opts.find((o) => o.value === curVal) || opts[0];
      const gk = ocaGetCurrentTeacherGroupKey();
      const ackSet = global._ocaTeacherAckCache.get(gk) || new Set();
      if (gk && !global._ocaTeacherAckCache.has(gk)) {
        ocaLoadTeacherGroupAckSet(gk).then(() => { if (typeof global.renderTeacherAttendanceTable === 'function') global.renderTeacherAttendanceTable(); });
      }
      const roster = Array.isArray(global._teacherRosterData) ? global._teacherRosterData : [];
      const unackedCnt = gk ? roster.filter((s) => s && s.student_id && !ackSet.has(String(s.student_id).trim())).length : 0;
      const pillsHtml = opts.length > 1 ? `<div class="oca-tp-grp-pills">${opts.map((o) => {
        const isAct = o.value === curVal;
        return `<button type="button" class="oca-tp-grp-pill ${isAct ? 'is-active' : ''}" onclick="const s=document.getElementById('selTeacherCourseGroup');if(s){s.value='${esc(o.value)}';if(typeof window.onTeacherCourseGroupChange==='function'){window.onTeacherCourseGroupChange();}else{s.dispatchEvent(new Event('change',{bubbles:true}));}}if(typeof window.ocaRenderTeacherGroupSwitcherBar==='function')window.ocaRenderTeacherGroupSwitcherBar();">${esc(o.textContent.trim().slice(0, 48))}</button>`;
      }).join('')}</div>` : '';
      const activeText = curOpt ? curOpt.textContent.trim() : '-';
      const cntBadge = unackedCnt > 0 ? `<span style="background:#F59E0B;color:#0F172A;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:800;">รอรับทราบ/ติดต่อ: ${unackedCnt} คน</span>` : `<span style="background:#DCFCE7;color:#166534;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:800;">รับทราบครบแล้ว</span>`;
      bar.innerHTML = `${pillsHtml}<div id="ocaTeacherActiveGroupBanner"><span><i class="fa-solid fa-layer-group" style="color:#0369A1;margin-right:6px;"></i>กำลังดูกลุ่ม: ${esc(activeText)}</span>${cntBadge}</div>`;
    } catch (_) {}
  }
  global.ocaRenderTeacherGroupSwitcherBar = ocaRenderTeacherGroupSwitcherBar;
  function ocaSetSearchStudentTypeFilter(val) {
    const sel = document.getElementById('selSearchStudentType');
    if (sel) sel.value = val || '';
    if (typeof global.filterAndRenderSearchStudents === 'function') global.filterAndRenderSearchStudents();
  }
  function ocaRenderSearchCohortSummaryBar(baseList, activeType) {
    const el = document.getElementById('ocaSearchCohortSummaryBar');
    if (!el) return;
    const rows = Array.isArray(baseList) ? baseList : [];
    const selYrRaw = String(document.getElementById('selSearchYear')?.value || '').trim();
    const shortYr = /^\d{4}$/.test(selYrRaw) ? selYrRaw.slice(-2) : '';
    let newCnt = 0;
    let retCnt = 0;
    rows.forEach(s => {
      const t = ocaGetStudentCohortType(s && (s.studentId || s.student_id), s && (s.yearBE || s.year_be) || selYrRaw);
      if (t === 'NEW') newCnt++;
      else if (t === 'RETURNING') retCnt++;
    });
    const act = String(activeType || '').trim();
    const mkBtn = (val, label, cnt, bg, fg, bd, actBg) => {
      const isAct = act === val;
      return `<button type="button" onclick="window.ocaSetSearchStudentTypeFilter('${val}')" style="display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:999px;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;border:1px solid ${isAct ? actBg : bd};background:${isAct ? actBg : bg};color:${isAct ? '#FFFFFF' : fg};">${label}: <span>${cnt.toLocaleString()}</span> คน</button>`;
    };
    const newLbl = shortYr ? `น.ศ.ใหม่ (${shortYr})` : 'น.ศ.ใหม่';
    el.innerHTML = mkBtn('', 'ทั้งหมด', rows.length, '#F1F5F9', '#0F172A', '#CBD5E1', '#0F3D2E')
      + mkBtn('NEW', newLbl, newCnt, '#DCFCE7', '#166534', '#86EFAC', '#15803D')
      + mkBtn('RETURNING', 'ต่อคอร์ส', retCnt, '#E0F2FE', '#0369A1', '#7DD3FC', '#0369A1');
  }
  // [v676] Receipt-vs-Registry breakdown line for Search Student Status (explains Dashboard vs Search count gap)
  const _ocaYearRcSidCache = {};
  async function ocaLoadYearReceiptSidSet(yearBE) {
    const yr = String(yearBE || '').trim();
    if (!/^\d{4}$/.test(yr) || Number(yr) < 2570 || typeof _supabase === 'undefined' || !_supabase) return null;
    if (_ocaYearRcSidCache[yr] && (Date.now() - _ocaYearRcSidCache[yr].ts) < 60000) return _ocaYearRcSidCache[yr].set;
    const yp = yr.slice(-2), np = String(Number(yp) + 1).padStart(2, '0');
    try {
      const rows = (typeof global.fetchAllPaginatedSupabaseRows === 'function')
        ? await global.fetchAllPaginatedSupabaseRows(() => _supabase.from('receipts')
          .select('student_id, receipt_type, claim_status, edit_notes, item_name')
          .gte('receipt_no', yp + '00000').lt('receipt_no', np + '00000')
          .order('receipt_no', { ascending: true }), 1000, 15000)
        : [];
      const set = new Set();
      (rows || []).forEach(r => {
        if (!r || (typeof global.isReceiptVoided === 'function' && global.isReceiptVoided(r))) return;
        const rt = String(r.receipt_type || '').trim().toLowerCase();
        if (rt && rt !== 'tuition') return;
        if (String(r.item_name || '').includes('ค่าธรรมเนียมย้ายคอร์ส')) return;
        if (String(r.item_name || '').includes('ค่าธรรมเนียมย้ายคอร์ส')) return;
        const sid = String(r.student_id || '').trim();
        if (sid) set.add(sid);
      });
      _ocaYearRcSidCache[yr] = { ts: Date.now(), set };
      return set;
    } catch (err) {
      console.warn('[ocaLoadYearReceiptSidSet] warn:', err && err.message ? err.message : err);
      return null;
    }
  }
  async function ocaUpdateSearchReceiptBreakdown(list) {
    const el = document.getElementById('ocaSearchReceiptBreakdown');
    if (!el) return;
    const yr = String(document.getElementById('selSearchYear')?.value || '').trim();
    const rows = Array.isArray(list) ? list : [];
    if (!/^\d{4}$/.test(yr) || Number(yr) < 2570 || rows.length === 0) { el.textContent = ''; return; }
    const seq = (ocaUpdateSearchReceiptBreakdown._seq = (ocaUpdateSearchReceiptBreakdown._seq || 0) + 1);
    const set = await ocaLoadYearReceiptSidSet(yr);
    if (seq !== ocaUpdateSearchReceiptBreakdown._seq) return;
    if (!set) { el.textContent = ''; return; }
    let withRc = 0;
    rows.forEach(s => { if (set.has(String((s && (s.studentId || s.student_id)) || '').trim())) withRc++; });
    const noRc = rows.length - withRc;
    el.textContent = `ในรายการนี้ ${rows.length.toLocaleString()} คน · มีใบเสร็จปี ${yr} ${withRc.toLocaleString()} คน (ตรงกับแดชบอร์ด) · ยังไม่มีใบเสร็จปี ${yr} ${noRc.toLocaleString()} คน`;
    el.title = 'แดชบอร์ดนับเฉพาะผู้ที่มีใบเสร็จค่าเล่าเรียนของปีนี้ ส่วนหน้านี้นับจากทะเบียนนักศึกษา';
  }
  // [v755] Shared Staff Web Push helpers (non-ASCII Chinese username encoding, multi-device hash & logout cleanup)
  async function ocaEncodeStaffPushUserKey(username) {
    const clean = String(username || '').toLowerCase().trim();
    if (!clean) return '';
    if (/^[a-z0-9_.-]+$/.test(clean)) return clean.slice(0, 40);
    try {
      if (global.crypto && global.crypto.subtle) {
        const digest = await global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(clean));
        const hex = Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
        return 'u_' + hex.slice(0, 16);
      }
    } catch (_) {}
    return clean.replace(/[^a-z0-9_.-]/g, '').slice(0, 40);
  }
  async function ocaComputePushDeviceHash(endpoint) {
    const ep = String(endpoint || '').trim();
    if (!ep) return 'dev0';
    try {
      if (global.crypto && global.crypto.subtle) {
        const digest = await global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(ep));
        return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 8);
      }
    } catch (_) {}
    let h = 2166136261;
    for (let i = 0; i < ep.length; i++) { h ^= ep.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16).padStart(8, '0').slice(0, 8);
  }
  async function ocaCleanupCurrentStaffDevicePush(user) {
    try {
      if (!user || !user.username || typeof _supabase === 'undefined' || !_supabase) return;
      if (!('serviceWorker' in navigator)) return;
      const reg = await navigator.serviceWorker.ready;
      const curSub = (reg && reg.pushManager) ? await reg.pushManager.getSubscription() : null;
      const userKey = await ocaEncodeStaffPushUserKey(user.username);
      if (!userKey) return;
      if (curSub && curSub.endpoint) {
        const devHash = await ocaComputePushDeviceHash(curSub.endpoint);
        const { error: delDevErr } = await _supabase.from('fee_settings').delete().like('key', `staff_push_sub:${userKey}:${devHash}:%`);
        if (delDevErr) console.warn('[StaffWebPush] logout device delete warn:', delDevErr.message);
        const { data: legacyRows, error: legErr } = await _supabase.from('fee_settings').select('key').like('key', `staff_push_sub:${userKey}:%`).limit(50);
        if (!legErr && Array.isArray(legacyRows)) {
          const legacyKeys = legacyRows.map(r => String(r && r.key || '')).filter(k => k.split(':').length === 3);
          if (legacyKeys.length > 0) {
            const { error: delLegErr } = await _supabase.from('fee_settings').delete().in('key', legacyKeys);
            if (delLegErr) console.warn('[StaffWebPush] logout legacy delete warn:', delLegErr.message);
          }
        }
        try { await curSub.unsubscribe(); } catch (_) {}
      }
    } catch (err) {
      console.warn('[StaffWebPush] logout cleanup warn:', err && err.message ? err.message : err);
    }
  }
  async function ocaPruneStaffPushDevices(userKey, maxDevices) {
    try {
      if (!userKey || typeof _supabase === 'undefined' || !_supabase) return;
      const { data: rows, error } = await _supabase.from('fee_settings').select('key, updated_at').like('key', `staff_push_sub:${userKey}:%`).limit(200);
      if (error || !Array.isArray(rows) || rows.length === 0) return;
      const devLatest = new Map();
      const legacyKeys = [];
      for (const r of rows) {
        const k = String(r && r.key || '');
        const parts = k.split(':');
        if (parts.length === 3) { legacyKeys.push(k); continue; }
        if (parts.length >= 4) {
          const dh = parts[2];
          const ts = Date.parse(r.updated_at || '') || 0;
          const prev = devLatest.get(dh) || { ts: 0, keys: [] };
          prev.ts = Math.max(prev.ts, ts);
          prev.keys.push(k);
          devLatest.set(dh, prev);
        }
      }
      const delKeys = legacyKeys.slice();
      const sorted = Array.from(devLatest.entries()).sort((a, b) => b[1].ts - a[1].ts);
      const cap = Math.max(1, Number(maxDevices || 3));
      if (sorted.length > cap) {
        sorted.slice(cap).forEach(([, info]) => delKeys.push(...info.keys));
      }
      if (delKeys.length > 0) {
        const { error: dErr } = await _supabase.from('fee_settings').delete().in('key', delKeys);
        if (dErr) console.warn('[StaffWebPush] prune devices warn:', dErr.message);
      }
    } catch (err) {
      console.warn('[StaffWebPush] prune warn:', err && err.message ? err.message : err);
    }
  }
  global.ocaEncodeStaffPushUserKey = ocaEncodeStaffPushUserKey;
  global.ocaComputePushDeviceHash = ocaComputePushDeviceHash;
  global.ocaCleanupCurrentStaffDevicePush = ocaCleanupCurrentStaffDevicePush;
  global.ocaPruneStaffPushDevices = ocaPruneStaffPushDevices;

  if (typeof navigator !== 'undefined' && navigator.serviceWorker && typeof navigator.serviceWorker.addEventListener === 'function') {
    navigator.serviceWorker.addEventListener('message', (ev) => {
      if (!ev || !ev.data || ev.data.type !== 'OCA_PUSH_SUB_CHANGED') return;
      const u = (typeof global.getSavedCurrentUser === 'function') ? global.getSavedCurrentUser() : null;
      if (u && u.username && typeof global.syncStaffWebPushSubscription === 'function' && typeof global.isStaffPhoneNotifyEnabled === 'function' && global.isStaffPhoneNotifyEnabled()) {
        global.syncStaffWebPushSubscription(u, true);
      }
    });
  }

  // [v677/v755] Staff Phone Notification Self-Test (APK Bridge + Real Cloud Web Push Dispatch)
  async function ocaTestStaffPhoneNotification(ev) {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    const u = (typeof global.getSavedCurrentUser === 'function') ? global.getSavedCurrentUser() : null;
    if (!u || !u.username) return;
    const uname = await ocaEncodeStaffPushUserKey(u.username);
    const apkBridge = (typeof global.OcaAndroidBridge === 'object' && global.OcaAndroidBridge && typeof global.OcaAndroidBridge.showNotification === 'function') ? global.OcaAndroidBridge : null;
    if (apkBridge) {
      if (typeof apkBridge.hasNotificationPermission === 'function' && !apkBridge.hasNotificationPermission()) {
        if (typeof apkBridge.requestNotificationPermission === 'function') apkBridge.requestNotificationPermission();
        if (typeof global.showToast === 'function') global.showToast('กรุณาอนุญาตสิทธิ์แจ้งเตือนของแอป Android', 'กด "อนุญาต" แล้วลองกดทดสอบอีกครั้ง', 'warning');
        return;
      }
      apkBridge.showNotification('ทดสอบแจ้งเตือน OCA Staff', `บัญชี ${u.username} พร้อมรับแจ้งเตือนบนแอป Android แล้ว`);
      if (typeof global.showToast === 'function') global.showToast('ส่งแจ้งเตือนทดสอบเข้าแอป Android แล้ว', 'หากยังไม่เห็น โปรดตรวจตั้งค่าแจ้งเตือนของเครื่อง', 'success');
      return;
    }
    const NotifApi = (typeof global.Notification !== 'undefined') ? global.Notification : null;
    if (!NotifApi || NotifApi.permission !== 'granted') {
      if (typeof global.showToast === 'function') global.showToast('ยังไม่ได้เปิดสิทธิ์แจ้งเตือน', 'กรุณากดปุ่ม "เปิดใช้งาน" และกดอนุญาตในเบราว์เซอร์ก่อน', 'warning');
      return;
    }
    let cloudSent = 0;
    let cloudDevices = 0;
    let cloudInvoked = false;
    try {
      if (typeof _supabase !== 'undefined' && _supabase && _supabase.functions && typeof _supabase.functions.invoke === 'function') {
        cloudInvoked = true;
        const { data: fnData, error: fnErr } = await _supabase.functions.invoke('send-staff-push', {
          body: {
            category: 'leave',
            testSelf: true,
            title: 'ทดสอบแจ้งเตือน OCA Staff',
            body: `บัญชี ${u.username} พร้อมรับแจ้งเตือนบนมือถือแล้ว`
          }
        });
        if (!fnErr && fnData) {
          cloudSent = Number(fnData.sent || 0);
          cloudDevices = Number(fnData.devices || 0);
        } else if (fnErr) {
          console.warn('[ocaTestStaffPhoneNotification] push fnErr:', fnErr.message || fnErr);
        }
      }
    } catch (pushErr) {
      console.warn('[ocaTestStaffPhoneNotification] push invoke warning:', pushErr && pushErr.message ? pushErr.message : pushErr);
    }
    const hasCloudSub = cloudSent > 0;
    if (!hasCloudSub && typeof global.triggerStaffPhoneNotification === 'function') {
      global.triggerStaffPhoneNotification('leave', 'ทดสอบแจ้งเตือน OCA Staff', `บัญชี ${u.username} (แจ้งเตือนเฉพาะตอนเปิดหน้าเว็บ)`, 'test-' + Date.now());
    }
    if (typeof global.showToast === 'function') {
      global.showToast(
        hasCloudSub ? `ส่ง Cloud Push ทดสอบสำเร็จ (${cloudSent}/${cloudDevices || cloudSent} อุปกรณ์)` : 'ส่งแจ้งเตือนบนหน้าเว็บแล้ว (ยังไม่พบ Push Cloud)',
        hasCloudSub ? `บัญชี ${u.username} (${uname}) พร้อมรับแจ้งเตือนแม้ปิดหน้าเว็บ` : (cloudInvoked ? 'ลองกดปิดแล้วเปิดสวิตช์แจ้งเตือนใหม่อีกครั้งเพื่อซิงก์เครื่องขึ้นเซิร์ฟเวอร์' : 'ไม่สามารถเชื่อมต่อ Edge Function ได้ชั่วคราว'),
        hasCloudSub ? 'success' : 'warning'
      );
    }
  }
  // [v679] Shared lazy-loader for courses & schedules when any modal opens before #tabCourses
  let _ocaCsLoadPromise = null;
  async function ocaEnsureCoursesAndSchedulesLoaded(force = false) {
    const hasC = Array.isArray(global.cachedCoursesList) && global.cachedCoursesList.length > 0;
    const hasS = Array.isArray(global.cachedSchedulesList) && global.cachedSchedulesList.length > 0;
    if (!force && hasC && hasS && global._ocaDbSchedulesHydrated) {
      return { courses: global.cachedCoursesList, schedules: global.cachedSchedulesList };
    }
    if (_ocaCsLoadPromise) return _ocaCsLoadPromise;
    _ocaCsLoadPromise = (async () => {
      try {
        if (typeof _supabase !== 'undefined' && _supabase) {
          const [cRes, sRes] = await Promise.all([
            (!force && hasC) ? Promise.resolve({ data: global.cachedCoursesList, error: null }) : _supabase.from('courses').select('id, code, name, price, linked_book, is_active').eq('is_active', true).order('code', { ascending: true }),
            (!force && hasS && global._ocaDbSchedulesHydrated) ? Promise.resolve({ data: global.cachedSchedulesList, error: null }) : _supabase.from('schedules').select('id, name, day_time, is_active').eq('is_active', true).order('id', { ascending: true })
          ]);
          if (!cRes.error && Array.isArray(cRes.data)) {
            if (cRes.data.length > 0) global.cachedCoursesList = cRes.data;
            global._ocaDbCoursesHydrated = true;
          }
          if (!sRes.error && Array.isArray(sRes.data) && sRes.data.length > 0) {
            global.cachedSchedulesList = sRes.data;
            global._ocaDbSchedulesHydrated = true;
          }
        }
      } catch (err) {
        console.warn('[ocaEnsureCoursesAndSchedulesLoaded] warn:', err && err.message ? err.message : err);
      } finally {
        _ocaCsLoadPromise = null;
      }
      return {
        courses: Array.isArray(global.cachedCoursesList) ? global.cachedCoursesList : [],
        schedules: Array.isArray(global.cachedSchedulesList) ? global.cachedSchedulesList : []
      };
    })();
    return _ocaCsLoadPromise;
  }
  function ocaMatchesScheduleFilter(receiptSched, schedId, schedulesList) {
    const sUp = String(schedId || '').trim().toUpperCase();
    if (!sUp || sUp === 'ALL') return true;
    const scRaw = String(receiptSched || '').trim();
    const scUp = scRaw.toUpperCase();
    if (scUp.includes(sUp)) return true;
    const list = Array.isArray(schedulesList) && schedulesList.length > 0 ? schedulesList : (Array.isArray(global.cachedSchedulesList) ? global.cachedSchedulesList : []);
    const schObj = list.find(x => String(x && x.id || '').trim().toUpperCase() === sUp);
    if (!schObj) return false;
    const norm = (v) => String(v || '').toLowerCase().replace(/[\s:.\-–—น]/g, '');
    const targetLabel = norm(schObj.name || schObj.day_time || '');
    const normR = norm(scRaw);
    if (!targetLabel || !normR) return false;
    return normR === targetLabel || normR.includes(targetLabel) || targetLabel.includes(normR);
  }
  function ocaResolveCanonicalCourseMatch(coursesList, info) {
    if (!Array.isArray(coursesList) || coursesList.length === 0 || !info) return null;
    const norm = (s) => String(s || '').replace(/（/g, '(').replace(/）/g, ')').replace(/\s+/g, '').toLowerCase();
    const rawCode = String(info.courseCode || info.course_code || info.code || '').trim().toUpperCase();
    if (rawCode) {
      const byCode = coursesList.find((c) => c && (String(c.code || '').trim().toUpperCase() === rawCode || String(c.id || '').trim().toUpperCase() === rawCode));
      if (byCode) return byCode;
    }
    const rawCourse = String(info.course || info.courseName || '').trim();
    if (!rawCourse) return null;
    const exact = coursesList.find((c) => c && (c.name === rawCourse || c.code === rawCourse || c.id === rawCourse));
    if (exact) return exact;
    const normCourse = norm(rawCourse);
    const byNorm = coursesList.find((c) => c && (norm(c.name) === normCourse || norm(c.code) === normCourse || norm(c.id) === normCourse));
    if (byNorm) return byNorm;
    const mCode = (rawCode || rawCourse).match(/\b([A-Z]{1,3}\d{3,4}[A-Z]?)\b/i);
    if (mCode) {
      const tok = mCode[1].toUpperCase();
      const byTok = coursesList.find((c) => c && (String(c.code || '').trim().toUpperCase() === tok || String(c.id || '').trim().toUpperCase() === tok));
      if (byTok) return byTok;
    }
    return null;
  }
  // [v704] Full-chain helpers: sync all related tuition receipts on group transfer & roster instructor->group sync
  async function ocaSyncRelatedGroupReceipts(sb, opts) {
    if (!sb || !opts || !Array.isArray(opts.studentIds) || opts.studentIds.length === 0) return 0;
    const sids = Array.from(new Set(opts.studentIds.map((x) => String(x || '').trim()).filter(Boolean)));
    const y = Number(opts.yearBE || 0);
    const t = Number(opts.term || 0);
    if (!sids.length || !y || !t) return 0;
    const itemCodeUp = String(opts.itemCode || '').trim().toUpperCase();
    const excludeSet = new Set((Array.isArray(opts.excludeIds) ? opts.excludeIds : []).map(String));
    let q = sb.from('receipts')
      .select('id, student_id, item_code, item_name, receipt_type, claim_status, edit_notes')
      .in('student_id', sids)
      .eq('year_be', y)
      .eq('term', t)
      .or('claim_status.is.null,claim_status.neq.VOIDED');
    const { data: rows, error: fErr } = await q;
    if (fErr) throw fErr;
    const isVoidFn = typeof global.isReceiptVoided === 'function' ? global.isReceiptVoided : () => false;
    const targetIds = (rows || []).filter((r) => {
      if (!r || !r.id || excludeSet.has(String(r.id))) return false;
      if (isVoidFn(r) || String(r.claim_status || '').toUpperCase() === 'VOIDED') return false;
      const rt = String(r.receipt_type || '').trim().toLowerCase();
      if (rt && rt !== 'tuition') return false;
      if (itemCodeUp && String(r.item_code || '').trim().toUpperCase() !== itemCodeUp) return false;
      return true;
    }).map((r) => r.id);
    if (targetIds.length === 0) return 0;
    const payload = {
      class_group: String(opts.classGroup || '').trim(),
      room: String(opts.room || '').trim(),
      teacher_name: opts.teacherName ? String(opts.teacherName).trim() : null
    };
    const { data: upd, error: uErr } = await sb.from('receipts').update(payload).in('id', targetIds).select('id');
    if (uErr) throw uErr;
    global.broadcastOcaDataSync?.('receipts', 'UPDATE', { item_code: opts.itemCode || '' });
    return Array.isArray(upd) ? upd.length : 0;
  }
  function ocaMatchesRosterInstructor(rowTeacher, selectedInstructor) {
    const sel = String(selectedInstructor || '').trim();
    if (!sel) return true;
    const rt = String(rowTeacher || '').trim();
    if (!rt) return false;
    if (rt === sel || rt.includes(sel) || sel.includes(rt)) return true;
    const matchFn = typeof global.isLecturerAssignedToTeacher === 'function' ? global.isLecturerAssignedToTeacher : null;
    return matchFn ? Boolean(matchFn(rt, { fullName: sel, username: sel })) : false;
  }
  function ocaHandleRosterInstructorChange(val) {
    const cleanVal = String(val || '').trim();
    const inp = document.getElementById('txtRosterInstructor');
    if (inp) inp.value = cleanVal;
    try {
      const selYT = document.getElementById('selRosterYearTerm')?.value || '';
      const [yStr, tStr] = selYT.split('_');
      const courseVal = document.getElementById('selModalRosterCourse')?.value || '';
      const schedVal = document.getElementById('selRosterSchedule')?.value || 'ALL';
      const inpGrp = document.getElementById('txtRosterGroup');
      const inpRoom = document.getElementById('txtRosterRoom');
      if (cleanVal && !courseVal) {
        if (inpGrp) inpGrp.value = '';
        if (inpRoom) inpRoom.value = '';
      } else if (cleanVal && courseVal && typeof global.getCourseGroupInstructorList === 'function') {
        const gList = global.getCourseGroupInstructorList(courseVal, schedVal, Number(tStr) || 1, Number(yStr) || 2570) || [];
        const matched = gList.find((g) => ocaMatchesRosterInstructor(g && g.lecturerName, cleanVal));
        if (matched) {
          if (inpGrp && matched.section) inpGrp.value = String(matched.section).trim();
          if (inpRoom && matched.room) inpRoom.value = String(matched.room).trim();
        }
      }
    } catch (_) {}
    if (typeof global.onRosterFilterChanged === 'function') global.onRosterFilterChanged('instructor');
  }
  global.ocaMatchesRosterInstructor = ocaMatchesRosterInstructor;
  function ocaSyncRosterGroupMetadata(courseVal, schedVal, termNo, yearBE, targetGrpFilter, triggerSource) {
    try {
      const gList = (courseVal && typeof global.getCourseGroupInstructorList === 'function')
        ? (global.getCourseGroupInstructorList(courseVal, schedVal, termNo, yearBE) || [])
        : [];
      const dl = document.getElementById('dlRosterGroups');
      if (dl) {
        const secs = Array.from(new Set(gList.map((g) => String((g && g.section) || '').trim()).filter(Boolean)));
        dl.innerHTML = secs.map((s) => `<option value="${esc(s)}"></option>`).join('');
      }
      if (!targetGrpFilter) return false;
      const mg = gList.find((g) => String((g && g.section) || '').replace(/^กลุ่ม\s*/i, '').trim().toUpperCase() === targetGrpFilter);
      if (!mg) return false;
      const inpRoom = document.getElementById('txtRosterRoom');
      const inpInst = document.getElementById('txtRosterInstructor');
      const selInst = document.getElementById('selRosterInstructor');
      if (inpRoom && mg.room) inpRoom.value = String(mg.room).trim();
      if (triggerSource !== 'instructor' && mg.lecturerName) {
        const lec = String(mg.lecturerName).trim();
        if (inpInst) inpInst.value = lec;
        if (selInst) {
          selInst.value = lec;
          if (!selInst.value) {
            for (let i = 0; i < selInst.options.length; i++) {
              if (selInst.options[i].text.includes(lec) || lec.includes(selInst.options[i].value)) { selInst.selectedIndex = i; break; }
            }
          }
        }
      }
      return true;
    } catch (_) { return false; }
  }
  // [v705] Option 2 Strict Course-Only Transfer Guard + Redirect to Individual Group Transfer
  function _ocaExtractCanonicalCourseCode(rawCourse, rawCode) {
    const r = String(rawCourse || '').trim();
    const rc = String(rawCode || '').trim();
    if (!r && !rc) return '';
    try {
      if (typeof ocaResolveCanonicalCourseMatch === 'function' && Array.isArray(global.cachedCoursesList)) {
        const m = ocaResolveCanonicalCourseMatch(global.cachedCoursesList, { course: r, courseCode: rc });
        if (m && (m.code || m.id)) return String(m.code || m.id).trim().toUpperCase();
      }
    } catch (_) {}
    const mTok = (rc || r).match(/\b([A-Z]{1,3}\d{3,4}[A-Z]?)\b/i);
    if (mTok) return mTok[1].toUpperCase();
    return (rc || r).replace(/[\s\-_()（）]/g, '').toUpperCase();
  }
  function ocaIsSameCanonicalCourse(oldCourse, oldCourseCode, newCourse) {
    const a = _ocaExtractCanonicalCourseCode(oldCourse, oldCourseCode);
    const b = _ocaExtractCanonicalCourseCode(newCourse, '');
    return Boolean(a && b && a === b);
  }
  function ocaOpenIndividualGroupTransferForStudent(studentId) {
    const sid = String(studentId || '').trim();
    if (!sid) return;
    try { if (typeof global.closeTransferCourseModal === 'function') global.closeTransferCourseModal(); } catch (_) {}
    try { if (typeof global.closeQuickEditRoomModal === 'function') global.closeQuickEditRoomModal(); } catch (_) {}
    try { if (typeof global.closeClassroomCheckerModal === 'function') global.closeClassroomCheckerModal(); } catch (_) {}
    if (typeof global.openGroupTransferModal === 'function') global.openGroupTransferModal();
    if (typeof global.switchGroupTransferTab === 'function') global.switchGroupTransferTab('individual');
    const inp = document.getElementById('inpIndividualTransferSearch');
    if (inp) inp.value = sid;
    setTimeout(() => {
      if (typeof global.searchIndividualStudent === 'function') global.searchIndividualStudent();
    }, 80);
  }
  function ocaSyncTransferSameCourseGuard(studentObj) {
    const selCourse = document.getElementById('selTransferNewCourse');
    const btnSubmit = document.getElementById('btnSubmitTransferCourse');
    const boxDiff = document.getElementById('boxTransferPriceDiff');
    const oldCourse = (studentObj && (studentObj.course || studentObj.current_course)) || '';
    const oldCode = (studentObj && (studentObj.courseCode || studentObj.item_code)) || '';
    const sid = (studentObj && (studentObj.studentId || studentObj.id)) || (document.getElementById('lblTransferStudentId')?.textContent || '').trim();
    const newCourse = selCourse ? selCourse.value.trim() : '';
    const isSame = Boolean(newCourse && ocaIsSameCanonicalCourse(oldCourse, oldCode, newCourse));
    let guardBox = document.getElementById('ocaSameCourseTransferGuardBox');
    if (!guardBox && selCourse && selCourse.parentNode) {
      guardBox = document.createElement('div');
      guardBox.id = 'ocaSameCourseTransferGuardBox';
      guardBox.style.cssText = 'display:none;margin-top:8px;padding:10px 12px;border-radius:8px;background:#FEF2F2;border:1.5px solid #FCA5A5;color:#991B1B;font-size:12px;font-weight:600;line-height:1.45;';
      if (boxDiff && boxDiff.parentNode) boxDiff.parentNode.insertBefore(guardBox, boxDiff);
      else selCourse.parentNode.appendChild(guardBox);
    }
    if (isSame) {
      if (btnSubmit) { btnSubmit.disabled = true; btnSubmit.style.opacity = '0.5'; }
      if (guardBox) {
        guardBox.style.display = 'block';
        guardBox.innerHTML = `<div style="margin-bottom:8px;"><i class="fa-solid fa-ban" style="margin-right:6px;"></i><strong>คอร์สปลายทางตรงกับคอร์สเดิม</strong> — เมนูย้ายคอร์สใช้สำหรับเปลี่ยนคอร์สเรียนเท่านั้น หากต้องการย้ายกลุ่มเรียน/ห้อง/อาจารย์ กรุณาใช้เมนู <strong>โอนย้ายกลุ่มเรียน (รายบุคคล)</strong></div><button type="button" onclick="window.ocaOpenIndividualGroupTransferForStudent('${esc(sid)}')" style="display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:7px;border:1px solid #D97706;background:#FEF3C7;color:#0F172A;font-size:12px;font-weight:800;cursor:pointer;"><i class="fa-solid fa-people-arrows"></i> ไปหน้าย้ายกลุ่มรายบุคคลทันที →</button>`;
      }
      if (boxDiff) boxDiff.style.display = 'none';
    } else {
      if (btnSubmit) { btnSubmit.disabled = false; btnSubmit.style.opacity = ''; }
      if (guardBox) { guardBox.style.display = 'none'; guardBox.innerHTML = ''; }
    }
    return isSame;
  }
  // [v707] Client-side TTL caches for heavy Supabase RPCs (cloud storage metrics: 10m, exact table counts: 2m)
  let _ocaCloudMetricsCache = null;
  let _ocaCloudMetricsInflight = null;
  function ocaCachedCloudStorageMetrics(sb, force) {
    if (!sb || typeof sb.rpc !== 'function') return Promise.resolve({ data: null, error: null });
    const now = Date.now();
    if (!force && _ocaCloudMetricsCache && (now - _ocaCloudMetricsCache.ts) < 600000) {
      return Promise.resolve(_ocaCloudMetricsCache.res);
    }
    if (!force && _ocaCloudMetricsInflight) return _ocaCloudMetricsInflight;
    _ocaCloudMetricsInflight = sb.rpc('get_oca_cloud_storage_metrics').then((res) => {
      if (res && !res.error && res.data) _ocaCloudMetricsCache = { ts: Date.now(), res };
      _ocaCloudMetricsInflight = null;
      return res;
    }, (err) => {
      _ocaCloudMetricsInflight = null;
      return { data: null, error: err };
    });
    return _ocaCloudMetricsInflight;
  }
  let _ocaExactCountsCache = null;
  let _ocaExactCountsInflight = null;
  function ocaCachedExactTableCounts(sb, force) {
    if (!sb || typeof sb.rpc !== 'function') return Promise.resolve({ data: null, error: null });
    const now = Date.now();
    if (!force && _ocaExactCountsCache && (now - _ocaExactCountsCache.ts) < 120000) {
      return Promise.resolve(_ocaExactCountsCache.res);
    }
    if (!force && _ocaExactCountsInflight) return _ocaExactCountsInflight;
    const runExactCounts = (isRetry) => sb.rpc('get_oca_exact_table_counts').then((res) => {
      if (res && !res.error && res.data) {
        _ocaExactCountsCache = { ts: Date.now(), res };
        _ocaExactCountsInflight = null;
        return res;
      }
      const errMsg = String((res && res.error && (res.error.message || res.error.code)) || '');
      if (res && res.error) console.warn('[ocaCachedExactTableCounts] RPC error:', res.error.message || res.error);
      if (!isRetry && /57014|timeout/i.test(errMsg)) return runExactCounts(true);
      _ocaExactCountsInflight = null;
      return res;
    }, (err) => {
      const errMsg = String((err && (err.message || err.code)) || err || '');
      console.warn('[ocaCachedExactTableCounts] RPC exception:', errMsg);
      if (!isRetry && /57014|timeout/i.test(errMsg)) return runExactCounts(true);
      _ocaExactCountsInflight = null;
      return { data: null, error: err };
    });
    _ocaExactCountsInflight = runExactCounts(false);
    return _ocaExactCountsInflight;
  }
  const _ocaFeeSettingsCache = {};
  const _ocaFeeSettingsInflight = {};
  function ocaCachedFeeSettingsQuery(cacheKey, queryFn, ttlMs, force) {
    if (typeof queryFn !== 'function') return Promise.resolve({ data: null, error: null });
    const key = String(cacheKey || 'default');
    const ttl = Math.max(0, Number(ttlMs) || 45000);
    const now = Date.now();
    if (!force && _ocaFeeSettingsCache[key] && (now - _ocaFeeSettingsCache[key].ts) < ttl) {
      return Promise.resolve(_ocaFeeSettingsCache[key].res);
    }
    if (!force && _ocaFeeSettingsInflight[key]) return _ocaFeeSettingsInflight[key];
    const exec = () => (typeof global.withSupabaseRetry === 'function'
      ? global.withSupabaseRetry(queryFn, { retries: 2, baseDelayMs: 450 })
      : Promise.resolve().then(queryFn));
    _ocaFeeSettingsInflight[key] = Promise.resolve().then(exec).then((res) => {
      if (res && !res.error) _ocaFeeSettingsCache[key] = { ts: Date.now(), res };
      delete _ocaFeeSettingsInflight[key];
      return res;
    }, (err) => {
      delete _ocaFeeSettingsInflight[key];
      throw err;
    });
    return _ocaFeeSettingsInflight[key];
  }
  function ocaInvalidateFeeSettingsCache(prefix) {
    const p = prefix ? String(prefix) : '';
    Object.keys(_ocaFeeSettingsCache).forEach((k) => { if (!p || k.startsWith(p)) delete _ocaFeeSettingsCache[k]; });
  }
  function ocaInvalidateRpcCaches() {
    _ocaExactCountsCache = null;
    ocaInvalidateFeeSettingsCache();
  }

  global.ocaCachedFeeSettingsQuery = ocaCachedFeeSettingsQuery;
  global.ocaInvalidateFeeSettingsCache = ocaInvalidateFeeSettingsCache;
  global.ocaCachedCloudStorageMetrics = ocaCachedCloudStorageMetrics;
  global.ocaCachedExactTableCounts = ocaCachedExactTableCounts;
  global.ocaInvalidateRpcCaches = ocaInvalidateRpcCaches;
  global.ocaIsSameCanonicalCourse = ocaIsSameCanonicalCourse;
  global.ocaOpenIndividualGroupTransferForStudent = ocaOpenIndividualGroupTransferForStudent;
  global.ocaSyncTransferSameCourseGuard = ocaSyncTransferSameCourseGuard;
  global.ocaSyncRelatedGroupReceipts = ocaSyncRelatedGroupReceipts;
  global.ocaHandleRosterInstructorChange = ocaHandleRosterInstructorChange;
  global.ocaSyncRosterGroupMetadata = ocaSyncRosterGroupMetadata;
  global.ocaResolveCanonicalCourseMatch = ocaResolveCanonicalCourseMatch;
  global.ocaMatchesScheduleFilter = ocaMatchesScheduleFilter;
  global.ocaEnsureCoursesAndSchedulesLoaded = ocaEnsureCoursesAndSchedulesLoaded;
  global.ocaTestStaffPhoneNotification = ocaTestStaffPhoneNotification;
  global.ocaUpdateSearchReceiptBreakdown = ocaUpdateSearchReceiptBreakdown;
  global.ocaSetSearchStudentTypeFilter = ocaSetSearchStudentTypeFilter;
  global.ocaRenderSearchCohortSummaryBar = ocaRenderSearchCohortSummaryBar;
  global.ocaGetStudentCohortType = ocaGetStudentCohortType;
  global.ocaRenderStudentCohortBadgeHtml = ocaRenderStudentCohortBadgeHtml;
  global.ocaMergeCourseScheduleRooms = ocaMergeCourseScheduleRooms;
  global.ocaMergeReturningMinistryStudents = ocaMergeReturningMinistryStudents;
  global.ocaFetchReturningStudentsForRange = ocaFetchReturningStudentsForRange;
  global.ocaFetchDeferralsByYearBE = ocaFetchDeferralsByYearBE;
  global.sortClassGroupList = sortClassGroupList;
  global.ocaRefreshEmptyTermRolloverBanner = ocaRefreshEmptyTermRolloverBanner;
  global.ocaOpenRestoreDroppedStudentModal = ocaOpenRestoreDroppedStudentModal;

  // [v713] Multi-Slip Attachment (Image-Only, Staff-Verified) & Multi-Slip Receipt Viewer Engine
  function ocaNormalizeSlipStoragePath(rawVal) {
    const s = String(rawVal || '').trim();
    if (!s || s.startsWith('data:')) return '';
    if (/\/(?:payment-slips|student-photos)\//.test(s)) {
      return (s.split(/\/(?:payment-slips|student-photos)\//)[1] || '').split('?')[0].replace(/^\/+/, '').slice(0, 90);
    }
    return s.replace(/^\/+/, '').replace(/^(?:payment-slips|student-photos)\//, '').split('?')[0].slice(0, 90);
  }

  function ocaGetSlipCountForReceipt(receiptNo) {
    const rNo = String(receiptNo || '').trim();
    if (!rNo) return 0;
    if (global._receiptSlipsCountMap && typeof global._receiptSlipsCountMap.get === 'function') {
      const cnt = Number(global._receiptSlipsCountMap.get(rNo) || 0);
      if (cnt > 0) return cnt;
    }
    if (global._receiptSlipsMap && typeof global._receiptSlipsMap.has === 'function' && global._receiptSlipsMap.has(rNo)) return 1;
    return 0;
  }

  function ocaBuildReceiptSlipBadgeText(receiptNo) {
    const cnt = ocaGetSlipCountForReceipt(receiptNo);
    return cnt > 1 ? `สลิป (${cnt})` : 'สลิป';
  }

  async function ocaResolveSlipPathSafe(rawVal) {
    const s = String(rawVal || '').trim();
    if (!s) return '';
    if (typeof global.resolvePrivateSlipUrl === 'function') {
      return await global.resolvePrivateSlipUrl(s).catch(() => s);
    }
    return s;
  }

  async function ocaFetchPendingExtraSlips(targetId) {
    const cleanId = String(targetId || '').trim().replace(/[^0-9A-Za-z_-]/g, '');
    if (!cleanId || typeof global._supabase === 'undefined' || !global._supabase) return [];
    try {
      const { data, error } = await global._supabase
        .from('fee_settings')
        .select('key, name, amount, mode, updated_at')
        .or(`key.eq.pending_slip_topup:${cleanId},key.like.pending_slip_extra:${cleanId}:%`)
        .order('key', { ascending: true });
      if (error || !Array.isArray(data)) return [];
      const rows = data.filter((r) => r && r.name);
      const out = [];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const m = String(r.key || '').match(/:(\d+)$/);
        const idx = m ? Number(m[1]) : (i + 2);
        const url = await ocaResolveSlipPathSafe(r.name);
        out.push({ key: r.key, idx, path: String(r.name), url, amount: Number(r.amount || 0), updatedAt: r.updated_at || '' });
      }
      out.sort((a, b) => a.idx - b.idx);
      return out;
    } catch (_) {
      return [];
    }
  }

  async function ocaTransferPendingSlipsToReceipt(targetId, receiptNo, primarySlipPath, primaryAmount, primaryMode) {
    const cleanId = String(targetId || '').trim().replace(/[^0-9A-Za-z_-]/g, '');
    const cleanRc = String(receiptNo || '').trim();
    if (!cleanId || !cleanRc || typeof global._supabase === 'undefined' || !global._supabase) return 0;
    try {
      const { data: extraRows, error: exErr } = await global._supabase
        .from('fee_settings')
        .select('key, name, amount, mode')
        .or(`key.eq.pending_slip_topup:${cleanId},key.like.pending_slip_extra:${cleanId}:%`)
        .order('key', { ascending: true });
      if (exErr) console.warn('[ocaTransferPendingSlipsToReceipt] read warn:', exErr.message);
      const validExtras = (Array.isArray(extraRows) ? extraRows : []).filter((r) => r && r.name);
      const nowIso = new Date().toISOString();
      const upsertRows = [];
      if (primarySlipPath) {
        const normPrimary = ocaNormalizeSlipStoragePath(primarySlipPath);
        if (normPrimary) {
          upsertRows.push({
            key: 'receipt_slip:' + cleanRc,
            name: normPrimary,
            amount: Number(primaryAmount || 0),
            mode: String(primaryMode || 'ONLINE_VERIFIED').slice(0, 50),
            updated_at: nowIso
          });
        }
      }
      validExtras.forEach((r, idx) => {
        const normPath = ocaNormalizeSlipStoragePath(r.name);
        if (!normPath) return;
        upsertRows.push({
          key: `receipt_slip:${cleanRc}:${idx + 2}`,
          name: normPath,
          amount: Number(r.amount || 0),
          mode: 'SLIP_EXTRA',
          updated_at: nowIso
        });
      });
      if (upsertRows.length > 0) {
        const { error: upErr } = await global._supabase.from('fee_settings').upsert(upsertRows, { onConflict: 'key' });
        if (upErr) console.warn('[ocaTransferPendingSlipsToReceipt] upsert warn:', upErr.message);
      }
      if (validExtras.length > 0) {
        const delKeys = validExtras.map((r) => r.key).filter(Boolean);
        const { error: delErr } = await global._supabase.from('fee_settings').delete().in('key', delKeys);
        if (delErr) console.warn('[ocaTransferPendingSlipsToReceipt] delete warn:', delErr.message);
      }
      global.broadcastOcaDataSync?.('fee_settings', 'UPDATE', { key: 'pending_slip:' + String(targetId || '') });
      const totalCount = 1 + validExtras.length;
      if (!global._receiptSlipsCountMap) global._receiptSlipsCountMap = new Map();
      global._receiptSlipsCountMap.set(cleanRc, totalCount);
      if (primarySlipPath && global._receiptSlipsMap && !global._receiptSlipsMap.has(cleanRc)) {
        global._receiptSlipsMap.set(cleanRc, { name: ocaNormalizeSlipStoragePath(primarySlipPath), amount: Number(primaryAmount || 0), mode: String(primaryMode || 'ONLINE_VERIFIED') });
      }
      return totalCount;
    } catch (err) {
      console.warn('[ocaTransferPendingSlipsToReceipt] exception:', err);
      return 1;
    }
  }

  async function ocaRenderReceiptMultiSlips(receiptNo, primaryUrl, imgEl, statusBadgeEl) {
    const cleanRc = String(receiptNo || '').trim();
    if (!imgEl || !imgEl.parentElement) return;
    let host = document.getElementById('boxOcaReceiptExtraSlips');
    if (!host) {
      host = document.createElement('div');
      host.id = 'boxOcaReceiptExtraSlips';
      host.style.cssText = 'margin-top:12px; text-align:left;';
      imgEl.parentElement.appendChild(host);
    }
    host.innerHTML = '';
    if (!cleanRc || typeof global._supabase === 'undefined' || !global._supabase) return;
    try {
      const { data, error } = await global._supabase
        .from('fee_settings')
        .select('key, name, amount, updated_at')
        .like('key', `receipt_slip:${cleanRc}:%`)
        .order('key', { ascending: true });
      if (error || !Array.isArray(data) || data.length === 0) return;
      const resolved = [];
      for (let i = 0; i < data.length; i++) {
        const row = data[i];
        if (!row || !row.name) continue;
        const url = await ocaResolveSlipPathSafe(row.name);
        if (url) resolved.push({ idx: i + 2, url });
      }
      if (resolved.length === 0) return;
      const totalSlips = (primaryUrl ? 1 : 0) + resolved.length;
      if (statusBadgeEl) {
        statusBadgeEl.style.display = 'inline-flex';
        statusBadgeEl.innerHTML = `<i class="fa-solid fa-circle-check"></i> มีสลิปคู่ใบเสร็จ (${totalSlips} ใบ · Verified)`;
      }
      if (!global._receiptSlipsCountMap) global._receiptSlipsCountMap = new Map();
      global._receiptSlipsCountMap.set(cleanRc, totalSlips);
      const esc = (v) => (typeof global.escapeHtml === 'function' ? global.escapeHtml(v) : String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
      host.innerHTML = `<div style="border-top:1.5px dashed #0284C7; padding-top:10px; margin-top:8px;">
        <div style="font-size:12.5px; font-weight:800; color:#0369A1; margin-bottom:8px;"><i class="fa-solid fa-paperclip"></i> สลิปโอนเพิ่มที่แนบคู่ใบเสร็จนี้ (รวมทั้งหมด ${totalSlips} ใบ)</div>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:10px;">
          ${resolved.map((s) => `<div style="background:var(--bg-card); border:1.5px solid #38BDF8; border-radius:10px; padding:8px; text-align:center;">
            <div style="font-size:11.5px; font-weight:800; color:#0369A1; margin-bottom:6px;">สลิปใบที่ ${s.idx} (โอนเพิ่ม)</div>
            <img src="${esc(s.url)}" data-url="${esc(s.url)}" alt="Extra Slip ${s.idx}" onclick="if(typeof zoomSlipModal==='function')zoomSlipModal(this.dataset.url)" style="max-height:200px; width:100%; object-fit:contain; border-radius:8px; cursor:pointer; background:#FFFFFF;" title="คลิกเพื่อขยายภาพสลิปใบที่ ${s.idx}" />
          </div>`).join('')}
        </div>
      </div>`;
    } catch (_) {}
  }

  function ocaOpenAttachExtraSlipModal(targetId, contextType) {
    const cleanId = String(targetId || '').trim().replace(/[^0-9A-Za-z_-]/g, '');
    if (!cleanId) return;
    const ctx = String(contextType || 'general');
    const esc = (v) => (typeof global.escapeHtml === 'function' ? global.escapeHtml(v) : String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
    let modal = document.getElementById('modalOcaAttachExtraSlip');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modalOcaAttachExtraSlip';
      modal.style.cssText = 'position:fixed; inset:0; z-index:100020; background:rgba(2,6,23,0.78); backdrop-filter:blur(4px); display:none; align-items:center; justify-content:center; padding:16px;';
      document.body.appendChild(modal);
    }
    modal.dataset.targetId = cleanId;
    modal.dataset.contextType = ctx;
    modal.innerHTML = `<div style="background:var(--bg-card, #FFFFFF); color:var(--text-main, #0F172A); border:1px solid var(--border-soft, #CBD5E1); border-radius:16px; max-width:460px; width:100%; padding:20px; box-shadow:0 24px 60px rgba(0,0,0,0.45);">
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--border-soft, #E2E8F0); padding-bottom:10px; margin-bottom:14px;">
        <div style="font-size:15.5px; font-weight:800; display:flex; align-items:center; gap:8px;">
          <i class="fa-solid fa-paperclip" style="color:#D97706;"></i>
          <span>แนบสลิปโอนเพิ่ม</span>
          <span style="font-family:monospace; font-size:12px; padding:2px 8px; border-radius:999px; background:#FEF3C7; color:#78350F; border:1px solid #F59E0B;">${esc(cleanId)}</span>
        </div>
        <button type="button" onclick="document.getElementById('modalOcaAttachExtraSlip').style.display='none'" style="background:none; border:none; font-size:18px; cursor:pointer; color:var(--text-muted, #64748B);" title="ปิดหน้าต่าง">✕</button>
      </div>
      <div style="border:2px dashed #059669; border-radius:12px; padding:16px; text-align:center; background:var(--bg-subcard, #F8FAFC); margin-bottom:12px;">
        <label for="inpOcaExtraSlipFile" style="display:block; cursor:pointer;">
          <div style="font-size:24px; color:#047857; margin-bottom:6px;"><i class="fa-solid fa-cloud-arrow-up"></i></div>
          <div style="font-size:13px; font-weight:800; color:var(--text-main, #0F172A);">คลิกเพื่อเลือกรูปสลิปโอนเพิ่ม (JPG / PNG)</div>
          <div style="font-size:12px; color:var(--text-muted, #64748B); margin-top:2px;">แนบรูปภาพอย่างเดียว • ไม่ต้องกรอกจำนวนเงิน</div>
        </label>
        <input type="file" id="inpOcaExtraSlipFile" accept="image/*" style="margin-top:10px; max-width:100%; font-size:12px;" />
        <img id="imgOcaExtraSlipPreview" alt="Preview" style="display:none; max-height:200px; max-width:100%; margin:10px auto 0; border-radius:8px; border:1px solid #CBD5E1; object-fit:contain;" />
      </div>
      <div id="boxOcaExtraSlipStatus" style="font-size:12px; padding:8px 10px; border-radius:8px; background:rgba(16,185,129,0.1); border:1px solid rgba(5,150,105,0.35); color:var(--text-main, #0F172A); margin-bottom:14px;">
        <i class="fa-solid fa-shield-halved" style="color:#047857; margin-right:5px;"></i>ระบบตรวจ QR และกันสลิปซ้ำอัตโนมัติก่อนบันทึก เจ้าหน้าที่ตรวจสอบยอดเงินเองก่อนกดอนุมัติ
      </div>
      <div style="display:flex; justify-content:flex-end; gap:8px;">
        <button type="button" class="oca-btn-secondary" style="padding:8px 14px; font-size:12.5px;" onclick="document.getElementById('modalOcaAttachExtraSlip').style.display='none'">ยกเลิก</button>
        <button type="button" id="btnOcaSubmitExtraSlip" class="oca-btn-std-save" style="padding:8px 16px; font-size:12.5px; font-weight:800; border-radius:8px; cursor:pointer;" onclick="window.ocaSubmitAttachExtraSlip()">
          <i class="fa-solid fa-floppy-disk" style="margin-right:4px;"></i>บันทึกรูปสลิปเพิ่ม
        </button>
      </div>
    </div>`;
    const fileInp = modal.querySelector('#inpOcaExtraSlipFile');
    const prevImg = modal.querySelector('#imgOcaExtraSlipPreview');
    if (fileInp && prevImg) {
      fileInp.onchange = () => {
        const f = fileInp.files && fileInp.files[0];
        if (!f) { prevImg.style.display = 'none'; return; }
        const rd = new FileReader();
        rd.onload = () => { prevImg.src = rd.result; prevImg.style.display = 'block'; };
        rd.readAsDataURL(f);
      };
    }
    modal.style.display = 'flex';
  }

  async function ocaSubmitAttachExtraSlip() {
    const modal = document.getElementById('modalOcaAttachExtraSlip');
    if (!modal) return;
    const cleanId = modal.dataset.targetId || '';
    const ctx = modal.dataset.contextType || 'general';
    const fileInp = document.getElementById('inpOcaExtraSlipFile');
    const btn = document.getElementById('btnOcaSubmitExtraSlip');
    const statusEl = document.getElementById('boxOcaExtraSlipStatus');
    const file = fileInp && fileInp.files && fileInp.files[0];
    if (!file) {
      if (typeof global.showToast === 'function') global.showToast('กรุณาเลือกรูปสลิปก่อน', 'โปรดเลือกไฟล์รูปภาพสลิปโอนเพิ่ม', 'warning');
      return;
    }
    if (!btn || btn.disabled) return;
    btn.disabled = true;
    const origHtml = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> กำลังตรวจและอัปโหลด...';
    try {
      if (global.OcaSlipGuard && typeof global.OcaSlipGuard.verifySlipBeforeUpload === 'function') {
        const guardRes = await global.OcaSlipGuard.verifySlipBeforeUpload(global._supabase, file, cleanId);
        if (guardRes && guardRes.blocked) {
          if (statusEl) {
            statusEl.style.background = '#FEF2F2';
            statusEl.style.borderColor = '#FCA5A5';
            statusEl.style.color = '#991B1B';
            statusEl.textContent = guardRes.reason || 'สลิปนี้ซ้ำหรือไม่ผ่านการตรวจสอบ';
          }
          if (typeof global.showToast === 'function') global.showToast('ไม่สามารถแนบสลิปนี้ได้', guardRes.reason || 'พบสลิปซ้ำในระบบ', 'error');
          return;
        }
      }
      const extMatch = String(file.name || '').toLowerCase().match(/\.(jpg|jpeg|png|webp)$/);
      const ext = extMatch ? extMatch[1] : 'jpg';
      const storagePath = `slips/extra_${cleanId}_${Date.now()}.${ext}`.slice(0, 90);
      if (typeof global.ocaEnsureFreshStaffJwt === 'function') await global.ocaEnsureFreshStaffJwt();
      const { error: upErr } = await global._supabase.storage.from('payment-slips').upload(storagePath, file, {
        upsert: true,
        contentType: file.type || 'image/jpeg'
      });
      if (upErr) throw upErr;
      const existing = await ocaFetchPendingExtraSlips(cleanId);
      const maxIdx = existing.reduce((m, x) => Math.max(m, Number(x.idx || 1)), 1);
      const nextIdx = maxIdx + 1;
      const key = `pending_slip_extra:${cleanId}:${nextIdx}`;
      const { error: fsErr } = await global._supabase.from('fee_settings').upsert([{
        key,
        name: storagePath,
        amount: 0,
        mode: 'SLIP_EXTRA',
        updated_at: new Date().toISOString()
      }], { onConflict: 'key' });
      if (fsErr) throw fsErr;
      global.broadcastOcaDataSync?.('fee_settings', 'UPSERT', { key });
      if (typeof global.logSecurityAuditAction === 'function') {
        global.logSecurityAuditAction('SLIP_EXTRA_ATTACHED', `แนบสลิปโอนเพิ่ม (ใบที่ ${nextIdx}) ให้รายการ ${cleanId}`, 1);
      }
      global._ocaFinSlipsCache = null;
      modal.style.display = 'none';
      if (typeof global.showToast === 'function') {
        global.showToast(`แนบสลิปใบที่ ${nextIdx} เรียบร้อย`, `บันทึกรูปสลิปเพิ่มให้รายการ ${cleanId} แล้ว`, 'success');
      }
      if (ctx === 'hsk_ext' || ctx === 'hsk_oca') {
        if (global.OcaExternalExamStaff && typeof global.OcaExternalExamStaff.loadHskCenterData === 'function') {
          await global.OcaExternalExamStaff.loadHskCenterData();
        }
      }
      if (typeof global.renderFinancialEmbeddedSlipsQueue === 'function') {
        global.renderFinancialEmbeddedSlipsQueue(false);
      }
      const verifyModal = document.getElementById('modalVerifySlipVariance');
      if (verifyModal && verifyModal.style.display === 'flex' && typeof global.openVerifySlipVarianceModal === 'function') {
        global.openVerifySlipVarianceModal(cleanId);
      }
    } catch (err) {
      console.error('[ocaSubmitAttachExtraSlip] error:', err);
      if (typeof global.showToast === 'function') global.showToast('อัปโหลดสลิปไม่สำเร็จ', (err && err.message) || String(err), 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  }

  function ocaRenderFinCatExamsSplit(kpis, breakdown) {
    const elEx = document.getElementById('kpiFinCatExams');
    if (!elEx || !elEx.parentElement) return;
    let sub = document.getElementById('lblFinCatExamsSplit');
    if (!sub) {
      sub = document.createElement('div');
      sub.id = 'lblFinCatExamsSplit';
      sub.style.cssText = 'font-size:11px; color:var(--text-muted); margin-top:3px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;';
      elEx.parentElement.appendChild(sub);
    }
    const k = kpis || {};
    const b = breakdown || {};
    const ocaAmt = Number(k.examsOcaTotal ?? b.examsOca ?? 0);
    const extAmt = Number(k.examsExtTotal ?? b.examsExt ?? 0);
    const fmt = (n) => '฿' + Math.max(0, Number(n) || 0).toLocaleString('en-US');
    sub.textContent = `น.ศ. OCA ${fmt(ocaAmt)} · ภายนอก ${fmt(extAmt)}`;
  }

  global.ocaRenderFinCatExamsSplit = ocaRenderFinCatExamsSplit;
  global.ocaNormalizeSlipStoragePath = ocaNormalizeSlipStoragePath;
  global.ocaGetSlipCountForReceipt = ocaGetSlipCountForReceipt;
  global.ocaBuildReceiptSlipBadgeText = ocaBuildReceiptSlipBadgeText;
  global.ocaFetchPendingExtraSlips = ocaFetchPendingExtraSlips;
  global.ocaTransferPendingSlipsToReceipt = ocaTransferPendingSlipsToReceipt;
  global.ocaRenderReceiptMultiSlips = ocaRenderReceiptMultiSlips;
  global.ocaOpenAttachExtraSlipModal = ocaOpenAttachExtraSlipModal;
  global.ocaSubmitAttachExtraSlip = ocaSubmitAttachExtraSlip;

  // [v727] Authoritative Staff-Configured Academic Year/Term Sync for Dashboard + Term-Isolated Pending Slips Queue
  function ocaResolveAuthoritativeActiveTerm() {
    try {
      const w = global._ocaActiveAcademicTerm;
      if (w && Number(w.yearBE) >= 2560 && Number(w.term) >= 1) {
        return { yearBE: Number(w.yearBE), term: Number(w.term), key: `${Number(w.yearBE)}/${Number(w.term)}` };
      }
      const fp = (typeof globalFeePresets !== 'undefined' && globalFeePresets) || global.globalFeePresets;
      const actRow = fp && (fp.active_academic_term || (fp.items && fp.items.active_academic_term));
      if (actRow && actRow.name && String(actRow.name).includes(':')) {
        const parts = String(actRow.name).split(':');
        const y = Number(parts[0]);
        const t = Number(parts[1]);
        if (y >= 2560 && t >= 1) return { yearBE: y, term: t, key: `${y}/${t}` };
      }
      if (typeof global.resolveCurrentAcademicTerm === 'function') {
        const res = global.resolveCurrentAcademicTerm();
        if (res && Number(res.yearBE) >= 2560 && Number(res.term) >= 1) {
          return { yearBE: Number(res.yearBE), term: Number(res.term), key: `${Number(res.yearBE)}/${Number(res.term)}` };
        }
      }
    } catch (_) {}
    const fbY = new Date().getFullYear() + 543;
    return { yearBE: fbY, term: 1, key: `${fbY}/1` };
  }

  function ocaSyncDashboardToActiveAcademicYear(force) {
    try {
      const sel = document.getElementById('dashYearSelect');
      if (!sel) return;
      if (!sel.__ocaManualListenerBound) {
        sel.__ocaManualListenerBound = true;
        sel.addEventListener('change', (e) => {
          if (e && e.isTrusted) global._ocaUserManualDashYear = true;
        });
      }
      const act = ocaResolveAuthoritativeActiveTerm();
      const targetStr = String(act.yearBE);
      const lastSynced = global._ocaLastSyncedActiveYearStr || '';
      if (lastSynced && lastSynced !== targetStr) {
        global._ocaUserManualDashYear = false;
      }
      global._ocaLastSyncedActiveYearStr = targetStr;
      if (!force && global._ocaUserManualDashYear) return;
      if (!Array.from(sel.options).some((o) => String(o.value) === targetStr)) {
        const opt = document.createElement('option');
        opt.value = targetStr;
        opt.textContent = targetStr;
        sel.insertBefore(opt, sel.firstChild);
      }
      const changed = String(sel.value || '') !== targetStr;
      sel.value = targetStr;
      const elChartYear = document.getElementById('dashChartYear');
      if (elChartYear) elChartYear.textContent = targetStr;
      const elYearBadge = document.getElementById('dashKpiYearBadge');
      if (elYearBadge) {
        const lang = global._currentSystemLang || 'th';
        const prefix = lang === 'zh' ? '学年 ' : (lang === 'en' ? 'Year ' : 'ปี ');
        elYearBadge.textContent = prefix + targetStr;
      }
      if ((force || changed) && typeof global.loadDashData === 'function') {
        global.loadDashData(targetStr);
      }
      if (typeof mountAndRenderRetentionChartCards === 'function') {
        mountAndRenderRetentionChartCards(act.yearBE);
      }
    } catch (_) {}
  }

  async function ocaBootstrapAuthoritativeActiveTerm() {
    try {
      if (typeof _supabase === 'undefined' || !_supabase) return;
      const { data, error } = await _supabase
        .from('fee_settings')
        .select('key, name, amount, mode')
        .eq('key', 'active_academic_term')
        .maybeSingle();
      if (error || !data || !data.name || !String(data.name).includes(':')) return;
      const parts = String(data.name).split(':');
      const yBE = Number(parts[0]);
      const tNo = Number(parts[1]);
      if (yBE >= 2560 && tNo >= 1 && tNo <= 5) {
        global._ocaActiveAcademicTerm = { yearBE: yBE, term: tNo };
        if (typeof globalFeePresets === 'object' && globalFeePresets) {
          globalFeePresets.active_academic_term = { amount: Number(data.amount || 0), name: data.name, mode: data.mode || 'always' };
          if (globalFeePresets.items) globalFeePresets.items.active_academic_term = globalFeePresets.active_academic_term;
        }
        if (typeof global.syncAllTermDropdownsWithOpenDates === 'function') {
          global.syncAllTermDropdownsWithOpenDates(true);
        }
        ocaSyncDashboardToActiveAcademicYear(true);
        ocaUpdateFeesReadOnlyTermBanner();
        if (typeof global._ocaReloadActiveCourseTerms === 'function') global._ocaReloadActiveCourseTerms(yBE);
      }
    } catch (_) {}
  }

  function ocaUpdateFeesReadOnlyTermBanner() {
    const lbl = document.getElementById('lblFeesReadOnlyActiveTerm');
    if (!lbl) return;
    const act = ocaResolveAuthoritativeActiveTerm();
    lbl.textContent = `กำลังเปิดรับสมัคร: เทอม ${act.term} / ${act.yearBE}`;
  }

  function ocaCentralizeActiveTermAndFeesUi() {
    try {
      // 1. Move #boxActiveGlobalTermConfig into #cardTermOpeningClosingDates (Single Source of Truth in Schedules tab)
      const activeBox = document.getElementById('boxActiveGlobalTermConfig');
      const schedCard = document.getElementById('cardTermOpeningClosingDates');
      const schedBody = document.getElementById('bodyTermDatesAccordion');
      const feesCard = document.getElementById('cardGeneralFeeSettings');
      if (activeBox && schedCard && !schedCard.contains(activeBox)) {
        if (feesCard && !document.getElementById('boxFeesReadOnlyActiveTermBanner')) {
          const ro = document.createElement('div');
          ro.id = 'boxFeesReadOnlyActiveTermBanner';
          ro.style.cssText = 'display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; padding:10px 14px; margin-bottom:14px; border-radius:10px; background:#F0F9FF; border:1px solid #7DD3FC; color:#0F172A; font-size:12.5px;';
          ro.innerHTML = '<span><i class="fa-solid fa-calendar-check" style="color:#0369A1; margin-right:6px;"></i><strong id="lblFeesReadOnlyActiveTerm">กำลังเปิดรับสมัคร...</strong> <span style="color:#475569;">(ควบคุมรวมศูนย์ที่เมนู กำหนดเทอมการศึกษา)</span></span>' +
            '<button type="button" class="oca-btn-secondary" style="padding:4px 12px; font-size:12px; font-weight:700;" onclick="if(typeof switchCourseSubView===\'function\')switchCourseSubView(\'schedules\')"><i class="fa-solid fa-arrow-right-arrow-left" style="margin-right:4px;"></i>ไปเปลี่ยนเทอมที่ กำหนดเทอมการศึกษา</button>';
          if (activeBox.parentNode) activeBox.parentNode.insertBefore(ro, activeBox);
        }
        if (schedBody && schedBody.parentNode === schedCard) {
          schedCard.insertBefore(activeBox, schedBody);
        } else {
          schedCard.insertBefore(activeBox, schedCard.firstChild);
        }
        activeBox.style.marginTop = '12px';
        activeBox.style.marginBottom = '12px';
        const schedNote = schedBody ? schedBody.querySelector('.oca-staff-note') : null;
        if (schedNote) {
          schedNote.innerHTML = '<i class="fa-solid fa-circle-info" style="margin-right:4px;"></i><strong>ศูนย์กลางควบคุมภาคเรียน:</strong> เลือกและบันทึก "เทอมปัจจุบัน" ที่กล่องด้านบน แล้วกำหนดวันเปิด–ปิดเรียนของทั้ง 5 ภาคเรียนด้านล่างให้ตรงกันในหน้าเดียว';
        }
      }
      ocaUpdateFeesReadOnlyTermBanner();
      // 2. Hide duplicate legacy custom fee button (#btnAddCustomGeneralFee) in Fees tab
      const oldBtn = document.getElementById('btnAddCustomGeneralFee');
      if (oldBtn) oldBtn.style.setProperty('display', 'none', 'important');
    } catch (_) {}
  }

  function ocaEnsureFinSlipTermFilterUi() {
    const toolbar = document.getElementById('finSlipsToolbar');
    if (toolbar && !document.getElementById('selFinSlipTermFilter')) {
      const act = ocaResolveAuthoritativeActiveTerm();
      const sel = document.createElement('select');
      sel.id = 'selFinSlipTermFilter';
      sel.className = 'oca-input';
      sel.style.cssText = 'flex:1 1 165px; min-width:140px; height:38px; font-size:12.5px; font-weight:700; margin:0; box-sizing:border-box;';
      sel.setAttribute('aria-label', 'กรองสลิปตามเทอม');
      sel.innerHTML = `<option value="${act.key}">เทอม ${act.term}/${act.yearBE} (ปัจจุบัน)</option><option value="ALL">ทุกเทอม (รวมค้างเก่า)</option>`;
      sel.value = act.key;
      sel.addEventListener('change', () => {
        global._ocaUserSelectedSlipTerm = sel.value;
        ocaApplyFinSlipsTermFilter();
      });
      toolbar.insertBefore(sel, toolbar.firstChild);
    }
    const qBox = document.getElementById('boxFinancialEmbeddedSlipsQueue');
    if (qBox && qBox.parentNode && !document.getElementById('bannerFinOldTermSlips')) {
      const banner = document.createElement('div');
      banner.id = 'bannerFinOldTermSlips';
      banner.style.cssText = 'display:none; margin-bottom:10px; padding:10px 12px; border-radius:8px; background:#FFFBEB; border:1.5px solid #D97706; color:#78350F; font-size:12.5px; font-weight:700; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;';
      qBox.parentNode.insertBefore(banner, qBox);
    }
  }

  function ocaDetectSlipCardTermKey(cardEl, actKey) {
    const attrKey = String(cardEl.getAttribute('data-term-key') || '').trim();
    if (/^25\d{2}\/[1-5]$/.test(attrKey)) return attrKey;
    const txt = String(cardEl.textContent || '');
    const m1 = txt.match(/(?:เทอม|ภาคเรียนที่)\s*([1-5])\s*[/\-]\s*(25\d{2})/);
    if (m1) return `${m1[2]}/${m1[1]}`;
    const m2 = txt.match(/\b([1-5])\/(25\d{2})\b/);
    if (m2) return `${m2[2]}/${m2[1]}`;
    if (!cardEl.classList.contains('oca-fin-slip-card')) {
      const mSid = txt.match(/\b(\d{2})([1-5])\d{4}\b/);
      if (mSid && Number(mSid[1]) >= 60 && Number(mSid[1]) <= 99) {
        return `25${mSid[1]}/${mSid[2]}`;
      }
    }
    return actKey;
  }

  let _ocaFilteringSlipsTerm = false;
  function ocaApplyFinSlipsTermFilter() {
    if (_ocaFilteringSlipsTerm) return;
    _ocaFilteringSlipsTerm = true;
    try {
      ocaEnsureFinSlipTermFilterUi();
      const qBox = document.getElementById('boxFinancialEmbeddedSlipsQueue');
      const sel = document.getElementById('selFinSlipTermFilter');
      const banner = document.getElementById('bannerFinOldTermSlips');
      if (!qBox || !sel) return;
      const act = ocaResolveAuthoritativeActiveTerm();
      const actKey = act.key;
      const cards = Array.from(qBox.querySelectorAll('.oca-fin-slip-card, .oca-fin-checked-slip-card'));
      const countsByTerm = {};
      const pendingByTerm = {};
      cards.forEach((card) => {
        const tk = ocaDetectSlipCardTermKey(card, actKey);
        card.dataset.ocaTermKey = tk;
        countsByTerm[tk] = (countsByTerm[tk] || 0) + 1;
        const isPending = card.classList.contains('oca-fin-slip-card');
        if (isPending) pendingByTerm[tk] = (pendingByTerm[tk] || 0) + 1;
        if (!card.querySelector('.oca-slip-term-tag')) {
          const [yy, tt] = tk.split('/');
          const tag = document.createElement('span');
          tag.className = 'oca-slip-term-tag';
          tag.textContent = `เทอม ${tt}/${yy}`;
          tag.style.cssText = tk === actKey
            ? 'display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:800;background:#E0F2FE;color:#0369A1;border:1px solid #7DD3FC;vertical-align:middle;'
            : 'display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:800;background:#FEF3C7;color:#92400E;border:1px solid #F59E0B;vertical-align:middle;';
          const headerTarget = card.querySelector('strong, .oca-slip-title, div > span') || card;
          if (headerTarget && headerTarget.parentNode && headerTarget !== card) {
            headerTarget.parentNode.insertBefore(tag, headerTarget.nextSibling);
          } else {
            card.insertBefore(tag, card.firstChild);
          }
        }
      });
      const allKeys = Array.from(new Set([actKey, ...Object.keys(countsByTerm)])).sort().reverse();
      const desiredVal = global._ocaUserSelectedSlipTerm || actKey;
      const prevSig = Array.from(sel.options).map((o) => o.value + ':' + o.textContent).join('|');
      const opts = allKeys.map((k) => {
        const [yy, tt] = k.split('/');
        const cnt = countsByTerm[k] || 0;
        const lbl = k === actKey ? `เทอม ${tt}/${yy} (ปัจจุบัน · ${cnt})` : `เทอม ${tt}/${yy} (${cnt})`;
        return { value: k, text: lbl };
      });
      opts.push({ value: 'ALL', text: `ทุกเทอม (รวม ${cards.length} รายการ)` });
      const nextSig = opts.map((o) => o.value + ':' + o.text).join('|');
      if (prevSig !== nextSig) {
        sel.innerHTML = opts.map((o) => `<option value="${o.value}">${o.text}</option>`).join('');
      }
      sel.value = opts.some((o) => o.value === desiredVal) ? desiredVal : actKey;
      const chosen = sel.value;
      cards.forEach((card) => {
        const show = chosen === 'ALL' || card.dataset.ocaTermKey === chosen;
        card.style.display = show ? '' : 'none';
      });
      const oldTerms = allKeys.filter((k) => k !== actKey && (pendingByTerm[k] || 0) > 0);
      if (banner) {
        if (oldTerms.length > 0 && chosen === actKey) {
          const pills = oldTerms.map((k) => {
            const [yy, tt] = k.split('/');
            return `<button type="button" onclick="window.OcaRoleSuite && (window._ocaUserSelectedSlipTerm='${k}', document.getElementById('selFinSlipTermFilter').value='${k}', window.ocaApplyFinSlipsTermFilter())" style="padding:3px 10px;border-radius:999px;border:1px solid #D97706;background:#FFFFFF;color:#92400E;font-size:11.5px;font-weight:800;cursor:pointer;">เทอม ${tt}/${yy} (${pendingByTerm[k]} ใบ) — คลิกดู</button>`;
          }).join(' ');
          banner.innerHTML = `<span><i class="fa-solid fa-triangle-exclamation" style="margin-right:6px;"></i>มีสลิปค้างตรวจจากเทอมเก่า (แยกไว้ไม่ปนกับเทอมปัจจุบัน):</span><span style="display:flex;gap:6px;flex-wrap:wrap;">${pills}</span>`;
          banner.style.display = 'flex';
        } else {
          banner.style.display = 'none';
        }
      }
    } catch (_) {
    } finally {
      _ocaFilteringSlipsTerm = false;
    }
  }

  function ocaInitV727Hooks() {
    ocaEnsureFinSlipTermFilterUi();
    const qBox = document.getElementById('boxFinancialEmbeddedSlipsQueue');
    if (qBox && !qBox.__ocaTermObsBound && typeof MutationObserver !== 'undefined') {
      qBox.__ocaTermObsBound = true;
      const mo = new MutationObserver(() => {
        if (!_ocaFilteringSlipsTerm) ocaApplyFinSlipsTermFilter();
      });
      mo.observe(qBox, { childList: true });
    }
    if (typeof global.syncAllTermDropdownsWithOpenDates === 'function' && !global.syncAllTermDropdownsWithOpenDates.__ocaV727Wrapped) {
      const origSync = global.syncAllTermDropdownsWithOpenDates;
      const wrappedSync = function (forceSync) {
        const res = origSync.apply(this, arguments);
        if (forceSync) {
          global._ocaUserManualDashYear = false;
          const act = ocaResolveAuthoritativeActiveTerm();
          global._ocaUserSelectedSlipTerm = act.key;
        }
        ocaSyncDashboardToActiveAcademicYear(Boolean(forceSync));
        ocaUpdateFeesReadOnlyTermBanner();
        ocaApplyFinSlipsTermFilter();
        return res;
      };
      wrappedSync.__ocaV727Wrapped = true;
      global.syncAllTermDropdownsWithOpenDates = wrappedSync;
    }
  // =========================================================================
  // [v769] Item 12: 5-Term Course Matrix + Row-Based Fee Settings (1-5 Terms)
  //        & Items 18, 20, 21, 22, 24
  // =========================================================================
  const _ocaCourseTermsCache = {};
  const _ocaTermFeeWinsCache = {};
  const _OCA_THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

  function _ocaThaiOrIsoToIso(val) {
    const raw = String(val || '').trim();
    if (!raw || raw === '-') return '';
    const isoM = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoM) {
      let y = parseInt(isoM[1], 10);
      if (y > 2400) y -= 543;
      return `${y}-${isoM[2]}-${isoM[3]}`;
    }
    const parts = raw.split(/\s+/);
    if (parts.length >= 3) {
      const d = parseInt(parts[0], 10);
      const mi = _OCA_THAI_MONTHS.indexOf(parts[1]);
      let y = parseInt(parts[2], 10);
      if (y > 2400) y -= 543;
      if (!isNaN(d) && mi >= 0 && !isNaN(y)) return `${y}-${String(mi + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return '';
  }

  function _ocaIsoToThaiShort(iso) {
    const clean = _ocaThaiOrIsoToIso(iso);
    if (!clean) return '';
    const p = clean.split('-');
    const y = parseInt(p[0], 10) + 543;
    const mi = parseInt(p[1], 10) - 1;
    const d = parseInt(p[2], 10);
    return (mi >= 0 && mi < 12) ? `${d} ${_OCA_THAI_MONTHS[mi]} ${y}` : clean;
  }

  function ocaIsCourseOpenInTerm(course, yearBE, termNo) {
    if (!course) return false;
    const act = ocaResolveAuthoritativeActiveTerm();
    const yr = String(yearBE || act.yearBE || '2570').trim();
    const t = Number(termNo || act.term || 1);
    const code = String(course.code || course.id || '').trim().toUpperCase();
    if (!code) return true;
    const key = `${yr}_${code}`;
    if (!Object.prototype.hasOwnProperty.call(_ocaCourseTermsCache, key)) return true;
    return _ocaCourseTermsCache[key].includes(t);
  }
  global.ocaIsCourseOpenInTerm = ocaIsCourseOpenInTerm;

  async function _loadCourseTermsForYear(yearBE) {
    const yr = String(yearBE || '2570').trim();
    if (typeof _supabase === 'undefined' || !_supabase) return;
    try {
      const _q = () => _supabase.from('fee_settings').select('key, name').like('key', `course_terms_${yr}_%`);
      const { data, error } = await ocaCachedFeeSettingsQuery(`course_terms_${yr}`, _q, 30000, false);
      if (error || !Array.isArray(data)) {
        if (error) console.warn('[_loadCourseTermsForYear] error:', error.message || error);
        return;
      }
      data.forEach((r) => {
        const code = String(r.key || '').replace(`course_terms_${yr}_`, '').trim().toUpperCase();
        if (!code) return;
        const parsed = String(r.name || '').split(',').map(x => Number(x.trim())).filter(n => n >= 1 && n <= 5);
        _ocaCourseTermsCache[`${yr}_${code}`] = parsed;
      });
    } catch (err) {
      console.warn('[_loadCourseTermsForYear] exception:', err && err.message ? err.message : err);
    }
  }
  global._ocaReloadActiveCourseTerms = (yr) => {
    _loadCourseTermsForYear(yr).then(() => {
      if (typeof global.renderGroupedReceiptCourses === 'function' && Array.isArray(global.receiptCoursesList)) {
        global.renderGroupedReceiptCourses(global.receiptCoursesList, document.getElementById('inpRcptCourseSearch')?.value || '');
      }
    });
  };

  async function _saveCourseTermsRow(yearBE, code, termsArr) {
    if (typeof _supabase === 'undefined' || !_supabase) return;
    const yr = String(yearBE || '2570').trim();
    const cleanCode = String(code || '').trim().toUpperCase();
    const uniq = Array.from(new Set(termsArr.filter(n => n >= 1 && n <= 5))).sort((a, b) => a - b);
    _ocaCourseTermsCache[`${yr}_${cleanCode}`] = uniq;
    const key = `course_terms_${yr}_${cleanCode}`;
    const { error } = await _supabase.from('fee_settings').upsert([{ key, name: uniq.join(',').slice(0, 90), amount: uniq.length, mode: 'COURSE_TERMS', updated_at: new Date().toISOString() }], { onConflict: 'key' });
    if (error) { global.showToast?.('บันทึกตารางคอร์สไม่สำเร็จ', error.message, 'error'); return; }
    ocaInvalidateFeeSettingsCache(`course_terms_${yr}`);
    global.broadcastOcaDataSync?.('fee_settings', 'UPDATE', { key });
    if (typeof global.renderGroupedReceiptCourses === 'function' && Array.isArray(global.receiptCoursesList)) {
      global.renderGroupedReceiptCourses(global.receiptCoursesList, document.getElementById('inpRcptCourseSearch')?.value || '');
    }
    const hint = document.getElementById('lblCourseTermMatrixHint');
    if (hint) hint.textContent = '';
  }

  function _buildCentralizedEnrollNotice(kind, yearBE, term, mode, startIso, endIso) {
    const kindLabel = kind === 'new' ? 'นักศึกษาใหม่' : 'นักศึกษาเก่า';
    const m0 = String(mode || 'SCHEDULED').trim().toUpperCase().split('|')[0];
    const yr = String(yearBE || '2570').trim();
    const t = String(term || '1').trim();
    if (m0 === 'FORCE_CLOSED') return `ปิดรับสมัคร${kindLabel}ชั่วคราว (เทอม ${t}/${yr})`.slice(0, 90);
    if (m0 === 'ALWAYS_OPEN') return `เปิดรับสมัคร${kindLabel} เทอม ${t}/${yr}`.slice(0, 90);
    const sTh = startIso ? _ocaIsoToThaiShort(startIso) : '';
    const eTh = endIso ? _ocaIsoToThaiShort(endIso) : '';
    if (sTh || eTh) return `รับสมัคร${kindLabel} เทอม ${t}/${yr}: ${sTh || '...'} - ${eTh || '...'}`.slice(0, 90);
    return `ยังไม่กำหนดวันรับสมัคร${kindLabel} เทอม ${t}/${yr}`.slice(0, 90);
  }
  function _syncAllCentralYearBadges(yearBE) {
    const yr = String(yearBE || ocaResolveAuthoritativeActiveTerm().yearBE || '2570').trim();
    document.querySelectorAll('[data-central-year-badge]').forEach(el => {
      el.textContent = `ปีการศึกษา ${yr}`;
    });
    const tdSel = document.getElementById('selTermDatesYear');
    if (tdSel && String(tdSel.value) !== yr) {
      if (!Array.from(tdSel.options).some(o => String(o.value) === yr)) {
        const opt = document.createElement('option');
        opt.value = yr;
        opt.textContent = yr;
        tdSel.appendChild(opt);
      }
      tdSel.value = yr;
      if (typeof global.onTermDatesYearChange === 'function') {
        try { global.onTermDatesYearChange(yr); } catch (_) {}
      }
    }
  }
  function _renderCourseTermMatrixRows() {
    const tbody = document.getElementById('tbodyCourseTermMatrix');
    const sumEl = document.getElementById('boxCourseTermMatrixSummary');
    if (!tbody) return;
    const act = ocaResolveAuthoritativeActiveTerm();
    const yr = String(act.yearBE || '2570').trim();
    _syncAllCentralYearBadges(yr);
    const q = String(document.getElementById('inpCourseTermMatrixSearch')?.value || '').trim().toLowerCase();
    const allCourses = (Array.isArray(global.cachedCoursesList) ? global.cachedCoursesList : []).filter(c => c && c.is_active !== false);
    const sorted = allCourses.slice().sort((a, b) => String(a.code || a.id || '').localeCompare(String(b.code || b.id || ''), 'en', { numeric: true, sensitivity: 'base' }));
    const getTerms = (code) => {
      const k = `${yr}_${String(code || '').trim().toUpperCase()}`;
      return Array.isArray(_ocaCourseTermsCache[k]) ? _ocaCourseTermsCache[k] : [1, 2, 3, 4, 5];
    };
    if (sumEl) {
      sumEl.innerHTML = [1, 2, 3, 4, 5].map(t => {
        const cnt = sorted.filter(c => getTerms(c.code || c.id).includes(t)).length;
        const isLive = (yr === String(act.yearBE) && String(t) === String(act.term));
        return `<span class="oca-term-pill${isLive ? ' live' : ''}">เทอม ${t}${isLive ? ' (LIVE)' : ''}: ${cnt} คอร์ส</span>`;
      }).join('');
    }
    const filtered = q ? sorted.filter(c => `${c.code || ''} ${c.name || ''}`.toLowerCase().includes(q)) : sorted;
    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:18px; color:var(--text-muted);">ไม่พบรายวิชาที่ตรงกับคำค้นหา</td></tr>';
      return;
    }
    tbody.innerHTML = filtered.map(c => {
      const code = String(c.code || c.id || '').trim().toUpperCase();
      const tList = getTerms(code);
      const allOn = tList.length === 5;
      return `<tr>
        <td style="font-family:monospace; font-weight:800; color:var(--accent-sky, #0369A1); white-space:nowrap;">${esc(code)}</td>
        <td><div style="font-weight:700; color:var(--text-main);">${esc(c.name || code)}</div></td>
        ${[1, 2, 3, 4, 5].map(t => `<td style="text-align:center;"><input type="checkbox" class="chk-ctm-cell" data-code="${esc(code)}" data-term="${t}" ${tList.includes(t) ? 'checked' : ''} style="width:16px; height:16px; accent-color:#047857; cursor:pointer;" aria-label="${esc(code)} เทอม ${t}"></td>`).join('')}
        <td style="text-align:center;"><input type="checkbox" class="chk-ctm-all" data-code="${esc(code)}" ${allOn ? 'checked' : ''} style="width:16px; height:16px; accent-color:#D97706; cursor:pointer;" aria-label="ทุกเทอม ${esc(code)}"></td>
      </tr>`;
    }).join('');
    tbody.querySelectorAll('.chk-ctm-cell').forEach(cb => {
      cb.addEventListener('change', async (ev) => {
        const code = ev.currentTarget.dataset.code;
        const t = Number(ev.currentTarget.dataset.term);
        const cur = getTerms(code).slice();
        const idx = cur.indexOf(t);
        if (ev.currentTarget.checked && idx < 0) cur.push(t);
        if (!ev.currentTarget.checked && idx >= 0) cur.splice(idx, 1);
        await _saveCourseTermsRow(yr, code, cur);
        _renderCourseTermMatrixRows();
      });
    });
    tbody.querySelectorAll('.chk-ctm-all').forEach(cb => {
      cb.addEventListener('change', async (ev) => {
        const code = ev.currentTarget.dataset.code;
        await _saveCourseTermsRow(yr, code, ev.currentTarget.checked ? [1, 2, 3, 4, 5] : []);
        _renderCourseTermMatrixRows();
      });
    });
  }

  async function ocaMountCourseTermMatrix() {
    const catView = document.getElementById('subviewCourseCatalog');
    if (!catView) return;
    let card = document.getElementById('cardCourseTermMatrix');
    const act = ocaResolveAuthoritativeActiveTerm();
    if (!card) {
      card = document.createElement('div');
      card.id = 'cardCourseTermMatrix';
      card.className = 'oca-term-matrix-card';
      const yNow = Number(act.yearBE || 2570);
      card.innerHTML = [
        '<div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; padding-bottom:10px; border-bottom:1px solid var(--border-soft);">',
        '  <div><div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;"><strong style="font-size:15px;"><i class="fa-solid fa-table-cells" style="color:var(--color-gold); margin-right:6px;"></i>ตารางกำหนดคอร์สเรียนเปิดสอนรายเทอม (เทอม 1–5)</strong></div><div style="font-size:12px; color:var(--text-muted); margin-top:2px;">ติ๊กเลือกเทอม 1–5 รายรหัสคอร์สล่วงหน้าได้ทันที โดยไม่กระทบเทอมที่กำลังเปิดรับสมัครอยู่</div></div>',
        `  <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;"><input type="search" id="inpCourseTermMatrixSearch" class="oca-input" placeholder="ค้นหารหัส / ชื่อคอร์ส..." style="height:34px; width:210px; font-size:12.5px;"></div>`,
        '</div>',
        '<div id="boxCourseTermMatrixSummary" style="display:flex; flex-wrap:wrap; gap:6px; margin:10px 0;"></div>',
        '<div class="oca-table-scroll-container oca-custom-scrollbar" style="max-height:360px; overflow:auto; border:1px solid var(--border-soft); border-radius:10px;">',
        '  <table class="oca-fee-term-table"><thead><tr><th style="text-align:left;">รหัสคอร์ส</th><th style="text-align:left;">ชื่อรายวิชา</th><th style="text-align:center;">เทอม 1</th><th style="text-align:center;">เทอม 2</th><th style="text-align:center;">เทอม 3</th><th style="text-align:center;">เทอม 4</th><th style="text-align:center;">เทอม 5</th><th style="text-align:center;">ทุกเทอม</th></tr></thead><tbody id="tbodyCourseTermMatrix"></tbody></table>',
        '</div>',
        '<div id="lblCourseTermMatrixHint" hidden style="display:none; font-size:11.5px; color:var(--text-muted); margin-top:8px;"></div>'
      ].join('');
      catView.appendChild(card);
      document.getElementById('inpCourseTermMatrixSearch')?.addEventListener('input', _renderCourseTermMatrixRows);
    }
    const yr = String(act.yearBE || '2570');
    _syncAllCentralYearBadges(yr);
    await _loadCourseTermsForYear(yr);
    _renderCourseTermMatrixRows();
  }

  async function _loadTermFeeWindowsForYear(yearBE) {
    const yr = String(yearBE || '2570').trim();
    if (typeof _supabase === 'undefined' || !_supabase) return;
    try {
      const _q = () => _supabase.from('fee_settings').select('key, name').like('key', `term_fee_win_${yr}_%`);
      const { data, error } = await ocaCachedFeeSettingsQuery(`term_fee_win_${yr}`, _q, 30000, false);
      if (error || !Array.isArray(data)) {
        if (error) console.warn('[_loadTermFeeWindowsForYear] error:', error.message || error);
        return;
      }
      data.forEach((r) => {
        const parts = String(r.name || '').split('|');
        _ocaTermFeeWinsCache[r.key] = { dStart: parts[0] || '', dEnd: parts[1] || '', pStart: parts[2] || '', pEnd: parts[3] || '' };
      });
    } catch (err) {
      console.warn('[_loadTermFeeWindowsForYear] exception:', err && err.message ? err.message : err);
    }
  }

  async function _syncDiscountAndPenaltyLiveRows(rec, opts) {
    if (typeof _supabase === 'undefined' || !_supabase) return { error: null };
    const safeRec = rec || {};
    const dStart = safeRec.dStart || '';
    const dEnd = safeRec.dEnd || '';
    const pStart = safeRec.pStart || '';
    const pEnd = safeRec.pEnd || '';
    const dMode = (dStart || dEnd) ? 'period' : 'disabled';
    const pMode = (pStart || pEnd) ? 'period' : 'disabled';
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) { el.value = val || ''; el.dispatchEvent(new Event('change', { bubbles: true })); } };
    if (!opts || opts.syncDom !== false) {
      setVal('cfgMode_discountNormal', dMode);
      setVal('cfgStart_discountNormal', dStart);
      setVal('cfgEnd_discountNormal', dEnd);
      setVal('cfgStart_discountKids', dStart);
      setVal('cfgEnd_discountKids', dEnd);
      setVal('cfgMode_lateRegPenalty', pMode);
      setVal('cfgStart_lateRegPenalty', pStart);
      setVal('cfgEnd_lateRegPenalty', pEnd);
      setVal('cfgStart_lateRegPenaltyKids', pStart);
      setVal('cfgEnd_lateRegPenaltyKids', pEnd);
    }
    const items = (global.globalFeePresets && global.globalFeePresets.items) || {};
    const readNum = (elIds, fallback) => {
      for (const id of elIds) {
        const el = document.getElementById(id);
        if (el && el.value !== '' && !isNaN(Number(el.value))) return Math.max(0, Number(el.value));
      }
      const n = Number(fallback);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    };
    const disc1 = readNum(['inpRowDisc1', 'cfgGeneralDiscountKids'], items.discountKids ? items.discountKids.amount : 100);
    const disc2 = readNum(['inpRowDisc2', 'cfgGeneralDiscountNormal'], items.discountNormal ? items.discountNormal.amount : 200);
    const pen1 = readNum(['inpRowPen1', 'cfgGeneralLateRegPenaltyKids'], items.lateRegPenaltyKids ? items.lateRegPenaltyKids.amount : 100);
    const pen2 = readNum(['inpRowPen2', 'cfgGeneralLateRegPenalty'], items.lateRegPenalty ? items.lateRegPenalty.amount : 200);
    const adult3Amt = readNum(['inpDiscRuleAdult3'], items.disc_rule_adult3 ? items.disc_rule_adult3.amount : disc1);
    const artAmt = readNum(['inpDiscRuleArt'], items.disc_rule_art ? items.disc_rule_art.amount : disc1);
    const musicAmt = readNum(['inpDiscRuleMusic'], items.disc_rule_music ? items.disc_rule_music.amount : 0);
    const nowIso = new Date().toISOString();
    const batchRows = [
      { key: 'discountNormal', name: 'ส่วนลด อัตรา 2', amount: disc2, mode: dMode, start_date: dStart || null, end_date: dEnd || null, updated_at: nowIso },
      { key: 'discountKids', name: 'ส่วนลด อัตรา 1', amount: disc1, mode: dMode, start_date: dStart || null, end_date: dEnd || null, updated_at: nowIso },
      { key: 'disc_rule_adult5', name: 'ส่วนลดผู้ใหญ่ 5 ชม.', amount: disc2, mode: dMode, start_date: dStart || null, end_date: dEnd || null, updated_at: nowIso },
      { key: 'disc_rule_adult3', name: 'ส่วนลดผู้ใหญ่ 3 ชม.', amount: adult3Amt, mode: dMode, start_date: dStart || null, end_date: dEnd || null, updated_at: nowIso },
      { key: 'disc_rule_kids', name: 'ส่วนลดคอร์สเด็ก', amount: disc1, mode: dMode, start_date: dStart || null, end_date: dEnd || null, updated_at: nowIso },
      { key: 'disc_rule_art', name: 'ส่วนลดคอร์สศิลปะ', amount: artAmt, mode: dMode, start_date: dStart || null, end_date: dEnd || null, updated_at: nowIso },
      { key: 'disc_rule_music', name: 'ส่วนลดคอร์สดนตรี', amount: musicAmt, mode: dMode, start_date: dStart || null, end_date: dEnd || null, updated_at: nowIso },
      { key: 'lateRegPenalty', name: 'ค่าปรับ อัตรา 2', amount: pen2, mode: pMode, start_date: pStart || null, end_date: pEnd || null, updated_at: nowIso },
      { key: 'lateRegPenaltyKids', name: 'ค่าปรับ อัตรา 1', amount: pen1, mode: pMode, start_date: pStart || null, end_date: pEnd || null, updated_at: nowIso },
    ];
    const { error: syncErr } = await _supabase.from('fee_settings').upsert(batchRows, { onConflict: 'key' });
    if (!syncErr) {
      if (global.globalFeePresets && typeof global.globalFeePresets === 'object') {
        if (!global.globalFeePresets.items) global.globalFeePresets.items = {};
        batchRows.forEach(r => {
          global.globalFeePresets.items[r.key] = { amount: r.amount, name: r.name, mode: r.mode, startDate: r.start_date || '', endDate: r.end_date || '' };
        });
      }
      if (typeof global.updateFeeMatrixRateBadges === 'function') global.updateFeeMatrixRateBadges();
      if (typeof global.updateFeeSettingStatusPreview === 'function') {
        global.updateFeeSettingStatusPreview('discountNormal');
        global.updateFeeSettingStatusPreview('lateRegPenalty');
      }
    }
    return { error: syncErr };
  }

  async function _saveTermFeeWindowRow(yearBE, termNo, rec) {
    if (typeof _supabase === 'undefined' || !_supabase) return;
    const yr = String(yearBE || '2570').trim();
    const key = `term_fee_win_${yr}_${termNo}`;
    _ocaTermFeeWinsCache[key] = rec;
    const payload = `${rec.dStart || ''}|${rec.dEnd || ''}|${rec.pStart || ''}|${rec.pEnd || ''}`.slice(0, 90);
    const { error } = await _supabase.from('fee_settings').upsert([{ key, name: payload, amount: 0, mode: 'TERM_FEE_WIN', updated_at: new Date().toISOString() }], { onConflict: 'key' });
    if (error) { global.showToast?.('บันทึกช่วงวันที่ไม่สำเร็จ', error.message, 'error'); return; }
    ocaInvalidateFeeSettingsCache(`term_fee_win_${yr}`);
    const act = ocaResolveAuthoritativeActiveTerm();
    if (yr === String(act.yearBE) && String(termNo) === String(act.term)) {
      const { error: syncErr } = await _syncDiscountAndPenaltyLiveRows(rec);
      if (syncErr) global.showToast?.('ซิงก์ช่วงวันที่เข้าอัตรากลางไม่สำเร็จ', syncErr.message, 'warning');
    }
    global.broadcastOcaDataSync?.('fee_settings', 'UPDATE', { key });
    const stEl = document.getElementById('lblRowFeeSaveHint');
    if (stEl) stEl.textContent = '';
  }

  function _renderTermFeeWindowTable() {
    const tbody = document.getElementById('tbodyRowFeeTermSchedule');
    if (!tbody) return;
    const act = ocaResolveAuthoritativeActiveTerm();
    const yr = String(act.yearBE || '2570').trim();
    _syncAllCentralYearBadges(yr);
    tbody.innerHTML = [1, 2, 3, 4, 5].map(t => {
      const key = `term_fee_win_${yr}_${t}`;
      const isLive = (yr === String(act.yearBE) && String(t) === String(act.term));
      const rec = _ocaTermFeeWinsCache[key] || {
        dStart: isLive ? (document.getElementById('cfgStart_discountNormal')?.value || '') : '',
        dEnd: isLive ? (document.getElementById('cfgEnd_discountNormal')?.value || '') : '',
        pStart: isLive ? (document.getElementById('cfgStart_lateRegPenalty')?.value || '') : '',
        pEnd: isLive ? (document.getElementById('cfgEnd_lateRegPenalty')?.value || '') : '',
      };
      const configured = Boolean(rec.dStart || rec.dEnd || rec.pStart || rec.pEnd);
      return `<tr class="${isLive ? 'is-live' : ''}" data-ft-term="${t}">
        <td style="font-weight:800; white-space:nowrap;">เทอม ${t} ${isLive ? '<span class="oca-term-live-badge" style="margin-left:4px;">LIVE</span>' : ''}</td>
        <td style="white-space:nowrap;"><div style="display:inline-flex; align-items:center; gap:5px;"><input type="date" class="oca-input inp-ft-ds" value="${esc(rec.dStart)}" style="height:32px; font-size:12px; width:132px;"><span>–</span><input type="date" class="oca-input inp-ft-de" value="${esc(rec.dEnd)}" style="height:32px; font-size:12px; width:132px;"></div></td>
        <td style="white-space:nowrap;"><div style="display:inline-flex; align-items:center; gap:5px;"><input type="date" class="oca-input inp-ft-ps" value="${esc(rec.pStart)}" style="height:32px; font-size:12px; width:132px;"><span>–</span><input type="date" class="oca-input inp-ft-pe" value="${esc(rec.pEnd)}" style="height:32px; font-size:12px; width:132px;"></div></td>
        <td style="text-align:center; white-space:nowrap;"><span style="padding:2px 9px; border-radius:999px; font-size:11px; font-weight:700; background:${configured ? 'rgba(16,185,129,0.16)' : 'rgba(148,163,184,0.16)'}; color:${configured ? '#047857' : 'var(--text-muted)'};">${configured ? 'ตั้งค่าแล้ว' : 'ยังไม่ตั้ง'}</span></td>
      </tr>`;
    }).join('');
    tbody.querySelectorAll('tr[data-ft-term]').forEach(tr => {
      const t = Number(tr.dataset.ftTerm);
      tr.querySelectorAll('input[type="date"]').forEach(inp => {
        inp.addEventListener('change', async () => {
          const rec = {
            dStart: tr.querySelector('.inp-ft-ds')?.value || '',
            dEnd: tr.querySelector('.inp-ft-de')?.value || '',
            pStart: tr.querySelector('.inp-ft-ps')?.value || '',
            pEnd: tr.querySelector('.inp-ft-pe')?.value || '',
          };
          await _saveTermFeeWindowRow(yr, t, rec);
          _renderTermFeeWindowTable();
        });
      });
    });
  }

  async function ocaMountRowBasedFeeSettings() {
    const feeView = document.getElementById('subviewCourseFees');
    if (!feeView) return;
    // Hide legacy cards 1, 3, 4 (Item 21) & remove kids/adult labels (Item 24)
    ['cfgGeneralTuitionFee', 'cfgGeneralOtherRegFee', 'cfgGeneralDiscountOther'].forEach(id => {
      const inp = document.getElementById(id);
      const card = inp && (inp.closest('[style*="border-radius"]') || inp.parentElement?.parentElement);
      if (card) card.style.display = 'none';
    });
    const renameLbl = (sel, txt) => { const el = document.querySelector(sel); if (el) el.textContent = txt; };
    renameLbl('label[for="cfgGeneralDiscountKids"] span', 'ส่วนลด (อัตรา 1 ฿)');
    renameLbl('label[for="cfgGeneralDiscountNormal"] span', 'ส่วนลด (อัตรา 2 ฿)');
    renameLbl('label[for="cfgGeneralLateRegPenaltyKids"] span', 'ค่าปรับ (อัตรา 1 ฿)');
    renameLbl('label[for="cfgGeneralLateRegPenalty"] span', 'ค่าปรับ (อัตรา 2 ฿)');
    feeView.querySelectorAll('th, td, label, span, option').forEach(el => {
      if (el.childElementCount === 0 && el.textContent && /คอร์สเด็ก|คอร์สผู้ใหญ่/.test(el.textContent)) {
        el.textContent = el.textContent.replace(/คอร์สเด็ก/g, 'อัตรา 1').replace(/คอร์สผู้ใหญ่/g, 'อัตรา 2');
      }
    });

    const act = ocaResolveAuthoritativeActiveTerm();
    let panel = document.getElementById('cardFeeSettingsRowView');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'cardFeeSettingsRowView';
      panel.className = 'oca-fee-row-panel';
      const yNow = Number(act.yearBE || 2570);
      panel.innerHTML = [
        '<div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; padding-bottom:10px; border-bottom:1px solid var(--border-soft); margin-bottom:12px;">',
        '  <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;"><strong style="font-size:15.5px;"><i class="fa-solid fa-sliders" style="color:var(--color-gold); margin-right:6px;"></i>ตั้งค่าอัตราค่าธรรมเนียม ส่วนลด และค่าปรับ (แบบแถว)</strong></div>',
        '</div>',
        '<div style="font-size:12px; font-weight:800; color:var(--text-muted); margin-bottom:6px;">1. อัตราค่าธรรมเนียมกลาง (ใช้ตลอดปี ไม่ต้องตั้งแยกเทอม)</div>',
        '<div class="oca-fee-rows-box">',
        '  <div class="oca-fee-row-item"><div style="font-weight:700;">ค่าแรกเข้า (นักศึกษาใหม่)</div><div style="display:flex; align-items:center; gap:6px;"><input type="number" id="inpRowRegFee" class="oca-input" min="0" style="width:105px; height:32px; text-align:right; font-weight:800;"><span>บาท</span></div><label class="oca-fee-toggle-wrap" title="เปิดหรือปิดการเก็บค่าแรกเข้า"><input type="checkbox" id="chkRowRegFeeActive" checked style="width:17px;height:17px;accent-color:#047857;cursor:pointer;"><span id="lblRowRegFeeStatus" class="oca-fee-toggle-pill">เปิดใช้งาน</span></label></div>',
        '  <div class="oca-fee-row-item"><div style="font-weight:700;">ค่าจัดส่งตำราเรียน</div><div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;"><input type="number" id="inpRowShipFee" class="oca-input" min="0" style="width:105px; height:32px; text-align:right; font-weight:800;"><span>บาท</span><select id="selRowShipCalcMode" class="oca-input" style="height:32px; width:auto; font-size:12px; font-weight:700;"><option value="per_item">คิดตามจำนวนเล่ม/ชุด</option><option value="per_order">เหมาจ่ายต่อบิล</option></select></div><label class="oca-fee-toggle-wrap" title="เปิดหรือปิดการคิดค่าจัดส่งตำราเรียน"><input type="checkbox" id="chkRowShipFeeActive" checked style="width:17px;height:17px;accent-color:#047857;cursor:pointer;"><span id="lblRowShipFeeStatus" class="oca-fee-toggle-pill">เปิดใช้งาน</span></label></div>',
        '</div>',
        '<div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px;">',
        '  <div style="font-size:12px; font-weight:800; color:var(--text-muted);">2. ส่วนลด &amp; ค่าปรับลงทะเบียนเกินกำหนด (กำหนดช่วงวันที่แยกเทอม 1–5)</div>',
        '  <div style="display:flex; flex-wrap:wrap; align-items:center; gap:12px; font-size:12px; font-weight:700;">',
        '    <span style="display:inline-flex; align-items:center; gap:4px; color:#047857;">ส่วนลด: <input type="number" id="inpRowDisc1" class="oca-input" min="0" style="width:74px; height:30px; text-align:right; font-weight:800;"> / <input type="number" id="inpRowDisc2" class="oca-input" min="0" style="width:74px; height:30px; text-align:right; font-weight:800;"> ฿</span>',
        '    <span style="display:inline-flex; align-items:center; gap:4px; color:#B45309;">ค่าปรับ: <input type="number" id="inpRowPen1" class="oca-input" min="0" style="width:74px; height:30px; text-align:right; font-weight:800;"> / <input type="number" id="inpRowPen2" class="oca-input" min="0" style="width:74px; height:30px; text-align:right; font-weight:800;"> ฿</span>',
        '  </div>',
        '</div>',
        '<div class="oca-table-scroll-container oca-custom-scrollbar" style="overflow-x:auto; border:1px solid var(--border-soft); border-radius:10px;">',
        '  <table class="oca-fee-term-table"><thead><tr><th style="text-align:left;">เทอม</th><th style="text-align:left;">ช่วงวันที่ส่วนลด (เริ่ม – สิ้นสุด)</th><th style="text-align:left;">ช่วงวันที่ค่าปรับ (เริ่ม – สิ้นสุด)</th><th style="text-align:center;">สถานะ</th></tr></thead><tbody id="tbodyRowFeeTermSchedule"></tbody></table>',
        '</div>',
        '<div id="lblRowFeeSaveHint" style="font-size:11.5px; color:var(--text-muted); margin-top:8px;">ยกเว้นค่าปรับอัตโนมัติสำหรับนักศึกษาใหม่และคอร์สดนตรีจีน • ตั้งช่วงวันเทอม 2–5 ล่วงหน้าได้โดยไม่กระทบเทอมที่เปิดอยู่</div>'
      ].join('');
      const hostCard = document.getElementById('cardGeneralFeeSettings');
      if (hostCard && hostCard.parentNode) {
        hostCard.parentNode.insertBefore(panel, hostCard);
        hostCard.style.display = 'none';
        const extraHost = document.createElement('div');
        extraHost.id = 'cardFeeMatrixAndCustomHost';
        extraHost.className = 'oca-fee-row-panel';
        extraHost.style.marginTop = '14px';
        const customBox = document.getElementById('boxCustomGeneralFeeItems');
        if (customBox) {
          const customHdr = document.createElement('div');
          customHdr.id = 'hdrCustomGeneralFeeHost';
          customHdr.style.cssText = 'font-size:12.5px; font-weight:800; color:#B45309; margin-bottom:8px; display:none;';
          customHdr.innerHTML = '<i class="fa-solid fa-triangle-exclamation" style="margin-right:6px;"></i>ค่าธรรมเนียมเพิ่มเติมเดิม (หากซ้ำกับค่าแรกเข้าให้ลบออกได้)';
          extraHost.appendChild(customHdr);
          extraHost.appendChild(customBox);
        }
        const matrixTbl = document.getElementById('tableFeeCourseDiscountMatrix');
        const matrixCard = matrixTbl ? matrixTbl.closest('.oca-table-scroll-container')?.parentElement : null;
        if (matrixCard) extraHost.appendChild(matrixCard);
        extraHost.querySelectorAll('th, td, label, span, option').forEach(el => {
          if (el.childElementCount === 0 && el.textContent && /คอร์สเด็ก|คอร์สผู้ใหญ่/.test(el.textContent)) {
            el.textContent = el.textContent.replace(/คอร์สเด็ก/g, 'อัตรา 1').replace(/คอร์สผู้ใหญ่/g, 'อัตรา 2');
          }
        });
        hostCard.parentNode.insertBefore(extraHost, hostCard);
      }
      const shipModeRow = document.getElementById('selRowShipCalcMode');
      const shipModeOld = document.getElementById('cfgShippingCalcMode');
      if (shipModeRow && shipModeOld) {
        shipModeRow.value = shipModeOld.value === 'per_order' ? 'per_order' : 'per_item';
        shipModeRow.addEventListener('change', async () => {
          const modeVal = shipModeRow.value === 'per_order' ? 'per_order' : 'per_item';
          shipModeOld.value = modeVal;
          shipModeOld.dispatchEvent(new Event('change', { bubbles: true }));
          if (typeof _supabase !== 'undefined' && _supabase) {
            const dbMode = modeVal === 'per_order' ? 'per_order' : 'always';
            const { error } = await _supabase.from('fee_settings').upsert([{ key: 'shippingFeeCalcMode', name: 'รูปแบบคำนวณค่าจัดส่ง', amount: 0, mode: dbMode, updated_at: new Date().toISOString() }], { onConflict: 'key' });
            if (error) { global.showToast?.('บันทึกรูปแบบค่าจัดส่งไม่สำเร็จ', error.message, 'error'); return; }
            if (global.globalFeePresets && typeof global.globalFeePresets === 'object') {
              if (!global.globalFeePresets.items) global.globalFeePresets.items = {};
              global.globalFeePresets.items.shippingFeeCalcMode = { amount: 0, name: 'รูปแบบคำนวณค่าจัดส่ง', mode: dbMode, startDate: '', endDate: '' };
            }
            global.broadcastOcaDataSync?.('fee_settings', 'UPDATE', { key: 'shippingFeeCalcMode' });
            const stEl = document.getElementById('lblRowFeeSaveHint');
            if (stEl) stEl.textContent = '';
          }
        });
      }
      const bindMirror = (rowId, targetId, dbKey, dbLabel, pairedKey, pairedLabel, pairedInputId) => {
        const rEl = document.getElementById(rowId);
        const tEl = document.getElementById(targetId);
        if (!rEl || !tEl) return;
        rEl.value = tEl.value || '0';
        rEl.addEventListener('change', async () => {
          tEl.value = rEl.value;
          tEl.dispatchEvent(new Event('input', { bubbles: true }));
          tEl.dispatchEvent(new Event('change', { bubbles: true }));
          if (pairedInputId) {
            const pEl = document.getElementById(pairedInputId);
            if (pEl) pEl.value = rEl.value;
          }
          if (dbKey && typeof _supabase !== 'undefined' && _supabase) {
            const amt = Math.max(0, Number(rEl.value) || 0);
            const items = (global.globalFeePresets && global.globalFeePresets.items) || {};
            const existing = items[dbKey] || {};
            const isBaseFee = (dbKey === 'regFee' || dbKey === 'shippingFee');
            const toggleId = dbKey === 'regFee' ? 'chkRowRegFeeActive' : (dbKey === 'shippingFee' ? 'chkRowShipFeeActive' : '');
            const toggleEl = toggleId ? document.getElementById(toggleId) : null;
            const keepMode = isBaseFee
              ? ((toggleEl && !toggleEl.checked) ? 'disabled' : 'always')
              : String(existing.mode || 'always').trim().toLowerCase();
            const keepStart = isBaseFee ? null : (existing.startDate || existing.start_date || null);
            const keepEnd = isBaseFee ? null : (existing.endDate || existing.end_date || null);
            const nowIso = new Date().toISOString();
            const rowsToSave = [{ key: dbKey, name: String(dbLabel || dbKey).slice(0, 90), amount: amt, mode: keepMode, start_date: keepStart, end_date: keepEnd, updated_at: nowIso }];
            if (pairedKey) {
              rowsToSave.push({ key: pairedKey, name: String(pairedLabel || pairedKey).slice(0, 90), amount: amt, mode: keepMode, start_date: keepStart, end_date: keepEnd, updated_at: nowIso });
            }
            const { error } = await _supabase.from('fee_settings').upsert(rowsToSave, { onConflict: 'key' });
            if (error) { global.showToast?.('บันทึกอัตราค่าธรรมเนียมไม่สำเร็จ', error.message, 'error'); return; }
            if (global.globalFeePresets && typeof global.globalFeePresets === 'object') {
              if (!global.globalFeePresets.items) global.globalFeePresets.items = {};
              rowsToSave.forEach(r => {
                global.globalFeePresets.items[r.key] = { amount: r.amount, name: r.name, mode: r.mode, startDate: r.start_date || '', endDate: r.end_date || '' };
              });
            }
            if (typeof global.updateFeeMatrixRateBadges === 'function') global.updateFeeMatrixRateBadges();
            global.broadcastOcaDataSync?.('fee_settings', 'UPDATE', { key: dbKey });
            const stEl = document.getElementById('lblRowFeeSaveHint');
            if (stEl) stEl.textContent = '';
          }
        });
      };
      bindMirror('inpRowRegFee', 'cfgGeneralRegFee', 'regFee', 'ค่าแรกเข้า (นักศึกษาใหม่)');
      bindMirror('inpRowShipFee', 'cfgGeneralShippingFee', 'shippingFee', 'ค่าจัดส่งตำราเรียน');
      bindMirror('inpRowDisc1', 'cfgGeneralDiscountKids', 'discountKids', 'ส่วนลด อัตรา 1', 'disc_rule_kids', 'ส่วนลดคอร์สเด็ก', 'inpDiscRuleKids');
      bindMirror('inpRowDisc2', 'cfgGeneralDiscountNormal', 'discountNormal', 'ส่วนลด อัตรา 2', 'disc_rule_adult5', 'ส่วนลดผู้ใหญ่ 5 ชม.', 'inpDiscRuleAdult5');
      bindMirror('inpRowPen1', 'cfgGeneralLateRegPenaltyKids', 'lateRegPenaltyKids', 'ค่าปรับ อัตรา 1');
      bindMirror('inpRowPen2', 'cfgGeneralLateRegPenalty', 'lateRegPenalty', 'ค่าปรับ อัตรา 2');
      const syncBaseFeeToggleVisual = (chkId, lblId, inpId, isOn) => {
        const chk = document.getElementById(chkId);
        const lbl = document.getElementById(lblId);
        const inp = document.getElementById(inpId);
        if (chk) chk.checked = Boolean(isOn);
        if (lbl) {
          lbl.textContent = isOn ? 'เปิดใช้งาน' : 'ปิดใช้งาน';
          lbl.classList.toggle('is-off', !isOn);
        }
        if (inp) inp.style.opacity = isOn ? '1' : '0.55';
      };
      const bindBaseFeeToggle = (chkId, lblId, modeSelId, inpId, dbKey, dbLabel) => {
        const chk = document.getElementById(chkId);
        if (!chk) return;
        const curMode = String((global.globalFeePresets?.items?.[dbKey]?.mode) || document.getElementById(modeSelId)?.value || 'always').trim().toLowerCase();
        syncBaseFeeToggleVisual(chkId, lblId, inpId, curMode !== 'disabled');
        if (chk.__ocaBaseFeeToggleBound) return;
        chk.__ocaBaseFeeToggleBound = true;
        chk.addEventListener('change', async () => {
          const isOn = Boolean(chk.checked);
          const nextMode = isOn ? 'always' : 'disabled';
          syncBaseFeeToggleVisual(chkId, lblId, inpId, isOn);
          const modeSel = document.getElementById(modeSelId);
          if (modeSel) {
            modeSel.value = nextMode;
            modeSel.dispatchEvent(new Event('change', { bubbles: true }));
          }
          if (typeof _supabase !== 'undefined' && _supabase) {
            const amt = Math.max(0, Number(document.getElementById(inpId)?.value) || 0);
            const nowIso = new Date().toISOString();
            const row = { key: dbKey, name: String(dbLabel || dbKey).slice(0, 90), amount: amt, mode: nextMode, start_date: null, end_date: null, updated_at: nowIso };
            const { error } = await _supabase.from('fee_settings').upsert([row], { onConflict: 'key' });
            if (error) { global.showToast?.('บันทึกสถานะค่าธรรมเนียมไม่สำเร็จ', error.message, 'error'); return; }
            if (global.globalFeePresets && typeof global.globalFeePresets === 'object') {
              if (!global.globalFeePresets.items) global.globalFeePresets.items = {};
              global.globalFeePresets.items[dbKey] = { amount: amt, name: row.name, mode: nextMode, startDate: '', endDate: '' };
            }
            global.broadcastOcaDataSync?.('fee_settings', 'UPDATE', { key: dbKey });
            const stEl = document.getElementById('lblRowFeeSaveHint');
            if (stEl) stEl.textContent = '';
          }
        });
      };
      bindBaseFeeToggle('chkRowRegFeeActive', 'lblRowRegFeeStatus', 'cfgMode_regFee', 'inpRowRegFee', 'regFee', 'ค่าแรกเข้า (นักศึกษาใหม่)');
      bindBaseFeeToggle('chkRowShipFeeActive', 'lblRowShipFeeStatus', 'cfgMode_shippingFee', 'inpRowShipFee', 'shippingFee', 'ค่าจัดส่งตำราเรียน');
      let _feeMatrixAutoSaveTimer = null;
      const _scheduleFeeMatrixAutoSave = () => {
        if (_feeMatrixAutoSaveTimer) clearTimeout(_feeMatrixAutoSaveTimer);
        _feeMatrixAutoSaveTimer = setTimeout(async () => {
          try {
            if (typeof global.saveFeeCourseDiscountMatrix === 'function') {
              await global.saveFeeCourseDiscountMatrix(true);
              const stEl = document.getElementById('lblRowFeeSaveHint');
              if (stEl) stEl.textContent = '';
            }
          } catch (err) {
            console.warn('[_scheduleFeeMatrixAutoSave]', err);
          }
        }, 450);
      };
      const matrixTbody = document.getElementById('tbodyFeeCourseDiscountMatrix');
      if (matrixTbody && !matrixTbody.__ocaAutoSaveBound) {
        matrixTbody.__ocaAutoSaveBound = true;
        matrixTbody.addEventListener('change', (ev) => {
          if (ev.target && ev.target.matches('input, select')) _scheduleFeeMatrixAutoSave();
        });
      }
      ['autoAssignDiscountsByPrefix', 'setAllCourseAudience', 'setAllCourseLatePenalty', 'resetCourseDiscountMatrix'].forEach(fnName => {
        if (typeof global[fnName] === 'function' && !global[fnName].__ocaAutoSaveWrapped) {
          const _origFn = global[fnName];
          const _wrapFn = function () {
            const out = _origFn.apply(this, arguments);
            _scheduleFeeMatrixAutoSave();
            return out;
          };
          _wrapFn.__ocaAutoSaveWrapped = true;
          global[fnName] = _wrapFn;
        }
      });
      _syncAllCentralYearBadges(act.yearBE || '2570');
    } else {
      [['inpRowRegFee', 'cfgGeneralRegFee'], ['inpRowShipFee', 'cfgGeneralShippingFee'], ['inpRowDisc1', 'cfgGeneralDiscountKids'], ['inpRowDisc2', 'cfgGeneralDiscountNormal'], ['inpRowPen1', 'cfgGeneralLateRegPenaltyKids'], ['inpRowPen2', 'cfgGeneralLateRegPenalty']].forEach(([rId, tId]) => {
        const rEl = document.getElementById(rId); const tEl = document.getElementById(tId);
        if (rEl && tEl && document.activeElement !== rEl) rEl.value = tEl.value || '0';
      });
      [['chkRowRegFeeActive', 'lblRowRegFeeStatus', 'cfgMode_regFee', 'inpRowRegFee', 'regFee'], ['chkRowShipFeeActive', 'lblRowShipFeeStatus', 'cfgMode_shippingFee', 'inpRowShipFee', 'shippingFee']].forEach(([chkId, lblId, modeSelId, inpId, dbKey]) => {
        const chk = document.getElementById(chkId);
        const lbl = document.getElementById(lblId);
        const inp = document.getElementById(inpId);
        if (chk && document.activeElement !== chk) {
          const curMode = String((global.globalFeePresets?.items?.[dbKey]?.mode) || document.getElementById(modeSelId)?.value || 'always').trim().toLowerCase();
          const isOn = curMode !== 'disabled';
          chk.checked = isOn;
          if (lbl) { lbl.textContent = isOn ? 'เปิดใช้งาน' : 'ปิดใช้งาน'; lbl.classList.toggle('is-off', !isOn); }
          if (inp) inp.style.opacity = isOn ? '1' : '0.55';
        }
      });
      const smR = document.getElementById('selRowShipCalcMode');
      const smO = document.getElementById('cfgShippingCalcMode');
      if (smR && smO && document.activeElement !== smR) smR.value = smO.value === 'per_order' ? 'per_order' : 'per_item';
    }
    const cBox = document.getElementById('boxCustomGeneralFeeItems');
    const cHdr = document.getElementById('hdrCustomGeneralFeeHost');
    if (cHdr && cBox) cHdr.style.display = cBox.children.length > 0 ? 'block' : 'none';
    const yr = document.getElementById('selRowFeeYear')?.value || act.yearBE || '2570';
    await _loadTermFeeWindowsForYear(yr);
    _renderTermFeeWindowTable();
  }

  function exportDeferralSummaryCsv() {
    const tbody = document.getElementById('tbodyReportDeferral');
    if (!tbody) return;
    const rows = Array.from(tbody.querySelectorAll('tr')).map(tr => Array.from(tr.querySelectorAll('td')).map(td => String(td.textContent || '').replace(/\s+/g, ' ').trim())).filter(r => r.length > 1);
    if (!rows.length) { global.showToast?.('ไม่มีข้อมูลสำหรับส่งออก', 'ไม่พบรายการดรอปเรียนในช่วงที่เลือก', 'warning'); return; }
    const y = document.getElementById('selReportDeferralYear')?.value || 'ALL';
    const t = document.getElementById('selReportDeferralTerm')?.value || 'ALL';
    const header = ['ลำดับ', 'รหัสนักศึกษา', 'ชื่อ-นามสกุล', 'คอร์สเรียน', 'ปี/เทอม', 'สถานะ / หมายเหตุ'];
    const csvEsc = (v) => { const s = String(v ?? ''); const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s; return `"${safe.replace(/"/g, '""')}"`; };
    const csv = '\uFEFF' + [header.map(csvEsc).join(','), ...rows.map(r => r.map(csvEsc).join(','))].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = `OCA_Deferral_Report_${y}_${t}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    global.showToast?.('ส่งออกรายงานดรอปเรียน CSV แล้ว', `${rows.length} รายการ`, 'success');
  }
  global.exportDeferralSummaryCsv = exportDeferralSummaryCsv;

  function ocaHideAllDockedFullPages() {
    ['tabTransferHub', 'tabNoticeBoardPage', 'tabHskLevelLocksPage'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.style.display = 'none'; el.classList.remove('active'); }
    });
  }
  async function ocaOpenDockedFullPageView(tabId, sidebarBtnId, openFn, modalId) {
    const refTab = document.getElementById('tabSearch') || document.querySelector('.oca-view-tab');
    const canvas = refTab && refTab.parentElement;
    if (!canvas) { if (typeof openFn === 'function') await openFn(); return; }
    let host = document.getElementById(tabId);
    if (!host) {
      host = document.createElement('div');
      host.id = tabId;
      host.className = 'oca-view-tab oca-docked-fullpage-host';
      host.style.display = 'none';
      canvas.appendChild(host);
    }
    if (typeof global.switchNav === 'function' && !global.switchNav.__ocaFullPageDockWrapped) {
      const _origSwitchNav = global.switchNav;
      const _wrapSwitchNav = function () {
        ocaHideAllDockedFullPages();
        return _origSwitchNav.apply(this, arguments);
      };
      _wrapSwitchNav.__ocaFullPageDockWrapped = true;
      global.switchNav = _wrapSwitchNav;
    }
    document.querySelectorAll('.oca-view-tab').forEach(v => { v.style.display = 'none'; v.classList.remove('active'); });
    host.style.display = 'block';
    host.classList.add('active');
    document.querySelectorAll('.oca-sidebar .oca-menu-item-btn, .oca-sub-item-btn').forEach(el => el.classList.remove('active'));
    const sbBtn = document.getElementById(sidebarBtnId);
    if (sbBtn) sbBtn.classList.add('active');
    if (typeof global.toggleSidebar === 'function' && global.innerWidth <= 1024) global.toggleSidebar(false);
    if (typeof openFn === 'function') await openFn();
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('oca-docked-fullpage-modal');
      if (modal.parentElement !== host) host.appendChild(modal);
      modal.style.padding = '0';
      modal.style.display = 'block';
      const innerBox = modal.firstElementChild;
      if (innerBox && innerBox.style) {
        innerBox.style.width = '100%';
        innerBox.style.maxWidth = '100%';
        innerBox.style.maxHeight = 'none';
      }
      modal.querySelectorAll('#btnCloseHskLevelLocksModal, [onclick*="closeGroupTransferModal"], [onclick*="closeStaffManagerModal"], button[title*="ปิด"]').forEach(btn => {
        btn.hidden = true;
        btn.style.setProperty('display', 'none', 'important');
      });
    }
  }
  global.ocaOpenDockedFullPageView = ocaOpenDockedFullPageView;
  function ocaMountTransferHubSubmenu() {
    const regRail = document.querySelector('#catRegistration .oca-tree-rail');
    if (!regRail) return;
    if (!document.getElementById('btnSubNavTransferHub')) {
      const b = document.createElement('button');
      b.type = 'button';
      b.id = 'btnSubNavTransferHub';
      b.className = 'oca-menu-item-btn';
      b.innerHTML = '<svg class="oca-duotone-svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="8" fill="#022c22"/><path d="M10 15h17l-4.5-4.5" fill="none" stroke="#E5D3B3" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M30 25H13l4.5 4.5" fill="none" stroke="#D4B996" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span style="white-space:normal; line-height:1.25;">เปลี่ยนคอร์สและเลื่อนภาคการเรียน</span>';
      b.addEventListener('click', () => {
        ocaOpenDockedFullPageView('tabTransferHub', 'btnSubNavTransferHub', () => {
          if (typeof global.openGroupTransferModal === 'function') global.openGroupTransferModal();
          ocaMountTransferHubActionsTab();
        }, 'modalGroupTransfer');
      });
      regRail.appendChild(b);
    }
    const noticeBtn = document.getElementById('btnNavNoticeBoard');
    if (noticeBtn && !noticeBtn.__ocaDockedWired) {
      noticeBtn.__ocaDockedWired = true;
      noticeBtn.removeAttribute('onclick');
      noticeBtn.addEventListener('click', () => {
        ocaOpenDockedFullPageView('tabNoticeBoardPage', 'btnNavNoticeBoard', () => {
          if (global.OcaNoticeBoard && typeof global.OcaNoticeBoard.openStaffManagerModal === 'function') {
            global.OcaNoticeBoard.openStaffManagerModal();
          }
        }, 'modalOcaNoticeManager');
      });
    }
    if (!document.getElementById('btnSubNavDeferralSummary')) {
      const bd = document.createElement('button');
      bd.type = 'button';
      bd.id = 'btnSubNavDeferralSummary';
      bd.className = 'oca-sub-item-btn';
      bd.style.paddingLeft = '30px';
      bd.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" style="margin-right:2px; flex-shrink:0;"><rect width="24" height="24" rx="5" fill="#022c22"/><circle cx="12" cy="12" r="6.8" fill="none" stroke="#D4B996" stroke-width="1.9"/><polyline points="12,8 12,12 15,14" stroke="#E5D3B3" stroke-width="1.9" stroke-linecap="round" fill="none"/></svg><span style="white-space:normal; line-height:1.25;">สรุปจำนวนนักศึกษาดรอปเรียน</span>';
      bd.addEventListener('click', () => {
        if (typeof global.navigateToReportSubTab === 'function') {
          global.navigateToReportSubTab('deferral', document.getElementById('btnSubReportDeferral'));
        }
      });
      regRail.appendChild(bd);
    }
  }

  function ocaMountTransferHubActionsTab() {
    const tabBatch = document.getElementById('btnTabBatchTransfer');
    const viewIndiv = document.getElementById('viewIndividualTransfer');
    if (!tabBatch || !viewIndiv || document.getElementById('btnTabStudentStatusActions')) return;
    const tabBar = tabBatch.parentElement;
    const bodyEl = viewIndiv.parentElement;
    if (!tabBar || !bodyEl) return;
    tabBar.style.flexWrap = 'wrap';
    const tabBtn = document.createElement('button');
    tabBtn.type = 'button';
    tabBtn.id = 'btnTabStudentStatusActions';
    tabBtn.style.cssText = 'padding:8px 16px; font-size:12.5px; font-weight:700; border-radius:8px; cursor:pointer; background:transparent; color:var(--text-muted); border:1px solid rgba(255,255,255,0.18); display:inline-flex; align-items:center; gap:6px;';
    tabBtn.innerHTML = '<i class="fa-solid fa-user-gear"></i> ย้ายคอร์ส / ดรอปเรียน / คืนสภาพ';
    tabBar.appendChild(tabBtn);

    const defBtn = document.createElement('button');
    defBtn.type = 'button';
    defBtn.id = 'btnHubJumpDeferralSummary';
    defBtn.style.cssText = 'margin-left:auto; padding:6px 12px; font-size:12px; font-weight:700; border-radius:8px; cursor:pointer; background:rgba(217,119,6,0.12); color:#B45309; border:1px solid rgba(217,119,6,0.35); display:inline-flex; align-items:center; gap:5px;';
    defBtn.innerHTML = '<i class="fa-solid fa-chart-column"></i> สรุปจำนวนนักศึกษาดรอปเรียน';
    defBtn.addEventListener('click', () => {
      if (typeof global.closeGroupTransferModal === 'function') global.closeGroupTransferModal();
      if (typeof global.navigateToReportSubTab === 'function') global.navigateToReportSubTab('deferral', document.getElementById('btnSubReportDeferral'));
    });
    tabBar.appendChild(defBtn);

    const panel = document.createElement('div');
    panel.id = 'viewStudentStatusActions';
    panel.style.display = 'none';
    panel.innerHTML = [
      '<div style="background:var(--bg-subcard); border:1px solid var(--border-soft); border-radius:10px; padding:14px; margin-bottom:12px;">',
      '  <div style="font-size:13px; font-weight:800; color:var(--text-main); margin-bottom:6px;"><i class="fa-solid fa-magnifying-glass" style="color:var(--color-gold); margin-right:6px;"></i>ค้นหานักศึกษาเพื่อย้ายคอร์ส / ดรอปเรียน / คืนสภาพ</div>',
      '  <div style="display:flex; gap:8px; flex-wrap:wrap;"><input type="search" id="inpHubActionStudentSearch" class="oca-input" placeholder="พิมพ์รหัสนักศึกษา หรือชื่อ-นามสกุล..." style="flex:1; min-width:220px; height:36px;"><button type="button" id="btnHubActionStudentSearch" class="oca-btn-gold-submit" style="height:36px; padding:0 16px; font-size:12.5px;">ค้นหา</button></div>',
      '</div>',
      '<div id="boxHubActionStudentResults" class="oca-table-scroll-container oca-custom-scrollbar" style="max-height:360px; overflow:auto; border:1px solid var(--border-soft); border-radius:10px; padding:10px; color:var(--text-muted); font-size:12.5px;">พิมพ์รหัสนักศึกษาหรือชื่อเพื่อค้นหารายการ</div>'
    ].join('');
    bodyEl.appendChild(panel);

    const renderResults = async () => {
      const box = document.getElementById('boxHubActionStudentResults');
      const q = String(document.getElementById('inpHubActionStudentSearch')?.value || '').trim().toLowerCase();
      if (!box) return;
      let list = Array.isArray(global.cachedSearchStudentsData) ? global.cachedSearchStudentsData : [];
      if (q && list.length > 0) {
        list = list.filter(s => String(s.studentId || s.student_id || '').toLowerCase().includes(q) || String(s.fullName || s.full_name || '').toLowerCase().includes(q));
      }
      if ((!list || list.length === 0) && q && typeof _supabase !== 'undefined' && _supabase) {
        const cleanQ = q.replace(/[,()%'"\\]/g, '');
        if (cleanQ) {
          const { data, error } = await _supabase.from('students').select('student_id, full_name, status, current_course').or(`student_id.ilike.%${cleanQ}%,full_name.ilike.%${cleanQ}%`).limit(25);
          if (!error && Array.isArray(data)) list = data;
        }
      }
      const sliced = list.slice(0, 30);
      if (!sliced.length) { box.innerHTML = '<div style="text-align:center; padding:18px;">ไม่พบนักศึกษาที่ตรงกับคำค้นหา</div>'; return; }
      box.innerHTML = sliced.map(s => {
        const sid = String(s.studentId || s.student_id || '').trim();
        const nm = String(s.fullName || s.full_name || '-').trim();
        const crs = String(s.course || s.current_course || '').trim();
        const stRaw = String(s.status || '').trim();
        const isDrop = stRaw.toUpperCase() === 'DROPPED' || stRaw.includes('ดรอป');
        const stBadge = isDrop
          ? '<span style="background:#FEE2E2;color:#991B1B;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;">ดรอปเรียน</span>'
          : `<span style="background:#DCFCE7;color:#166534;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;">${esc(stRaw || 'กำลังเรียน')}</span>`;
        const actBtn = isDrop
          ? `<button type="button" data-hub-act="restore" data-sid="${esc(sid)}" data-name="${esc(nm)}" style="background:#047857;color:#FFFFFF;border:none;border-radius:7px;padding:5px 10px;font-size:11.5px;font-weight:800;cursor:pointer;">คืนสภาพ</button>`
          : `<button type="button" data-hub-act="drop" data-sid="${esc(sid)}" data-name="${esc(nm)}" data-crs="${esc(crs)}" style="background:#DC2626;color:#FFFFFF;border:none;border-radius:7px;padding:5px 10px;font-size:11.5px;font-weight:800;cursor:pointer;">ดรอปเรียน</button>`;
        return `<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:9px 10px;border-bottom:1px solid var(--border-soft);">
          <div><strong style="font-family:monospace;color:var(--text-main);">${esc(sid)}</strong> <span style="font-weight:700;color:var(--text-main);margin-left:6px;">${esc(nm)}</span> ${stBadge}${crs ? ` <span class="oca-course-code-pill" style="margin-left:4px;">${esc(crs)}</span>` : ''}</div>
          <div style="display:flex;gap:6px;">
            <button type="button" data-hub-act="transfer" data-sid="${esc(sid)}" style="background:#0369A1;color:#FFFFFF;border:none;border-radius:7px;padding:5px 10px;font-size:11.5px;font-weight:800;cursor:pointer;">ย้ายคอร์ส</button>
            ${actBtn}
          </div>
        </div>`;
      }).join('');
      box.querySelectorAll('button[data-hub-act]').forEach(btn => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.hubAct;
          const sid = btn.dataset.sid;
          const nm = btn.dataset.name;
          const crs = btn.dataset.crs || '';
          if (act === 'transfer' && typeof global.openTransferCourseModal === 'function') global.openTransferCourseModal(sid);
          else if (act === 'drop' && typeof global.confirmDropStudent === 'function') global.confirmDropStudent(sid, nm, crs);
          else if (act === 'restore' && typeof global.restoreDroppedStudent === 'function') global.restoreDroppedStudent(sid, nm);
        });
      });
    };
    document.getElementById('btnHubActionStudentSearch')?.addEventListener('click', renderResults);
    document.getElementById('inpHubActionStudentSearch')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderResults(); } });

    const setTabActive = (showActions) => {
      const vb = document.getElementById('viewBatchTransfer');
      const vi = document.getElementById('viewIndividualTransfer');
      if (showActions) {
        if (vb) vb.style.display = 'none';
        if (vi) vi.style.display = 'none';
        panel.style.display = 'block';
        tabBtn.style.background = 'linear-gradient(135deg, #E5B80B 0%, #C49200 100%)';
        tabBtn.style.color = '#031B14';
        tabBtn.style.borderColor = '#FCD34D';
        renderResults();
      } else {
        panel.style.display = 'none';
        tabBtn.style.background = 'transparent';
        tabBtn.style.color = 'var(--text-muted)';
        tabBtn.style.borderColor = 'rgba(255,255,255,0.18)';
      }
    };
    tabBtn.addEventListener('click', () => setTabActive(true));
    if (typeof global.switchGroupTransferTab === 'function' && !global.switchGroupTransferTab.__ocaV769Wrapped) {
      const _origGT = global.switchGroupTransferTab;
      const _wrapGT = function () { setTabActive(false); return _origGT.apply(this, arguments); };
      _wrapGT.__ocaV769Wrapped = true;
      global.switchGroupTransferTab = _wrapGT;
    }
  }

  function ocaNormalizeStudentTerminologyUi() {
    const root = document.getElementById('oca-app-root');
    if (!root || typeof document.createTreeWalker === 'undefined') return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const p = node.parentElement;
        if (!p || /^(SCRIPT|STYLE|CODE|TEXTAREA|OPTION)$/i.test(p.tagName)) return NodeFilter.FILTER_REJECT;
        return node.nodeValue && node.nodeValue.includes('นักเรียน') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    const targets = [];
    while (walker.nextNode()) targets.push(walker.currentNode);
    targets.forEach(n => { n.nodeValue = n.nodeValue.replace(/นักเรียน/g, 'นักศึกษา'); });
    root.querySelectorAll('[title*="นักเรียน"],[placeholder*="นักเรียน"]').forEach(el => {
      if (el.title && el.title.includes('นักเรียน')) el.title = el.title.replace(/นักเรียน/g, 'นักศึกษา');
      if (el.placeholder && el.placeholder.includes('นักเรียน')) el.placeholder = el.placeholder.replace(/นักเรียน/g, 'นักศึกษา');
    });
  }

    ocaCentralizeActiveTermAndFeesUi();
    ocaBootstrapAuthoritativeActiveTerm();
    ocaSyncDashboardToActiveAcademicYear(false);
    ocaApplyFinSlipsTermFilter();
    ocaMountTransferHubSubmenu();
    // [v769] Item 28: Zero-PIN Confirmation Popup for ALL Staff delete/critical actions (with activity details)
    if (typeof global.requireSecurityPinVerification === 'function' && !global.requireSecurityPinVerification.__ocaZeroPinWrapped) {
      const _zeroPinConfirm = function (actionTitle, actionDesc) {
        return new Promise((resolve) => {
          const modal = document.getElementById('modalVerifySecurityPin');
          const titleEl = document.getElementById('lblVerifyPinTitle');
          const descEl = document.getElementById('lblVerifyPinDesc');
          const inpEl = document.getElementById('inpVerifySecurityPin');
          const errEl = document.getElementById('lblVerifyPinError');
          const btnOk = document.getElementById('btnConfirmVerifyPin');
          const btnCancel = document.getElementById('btnCancelVerifyPin');
          const btnClose = document.getElementById('btnCloseVerifyPinModal');
          if (!modal || !btnOk) { resolve(false); return; }
          if (titleEl) titleEl.textContent = actionTitle || 'ยืนยันการดำเนินการ';
          if (descEl) descEl.textContent = actionDesc || 'กรุณาตรวจสอบรายละเอียดกิจกรรมที่ต้องการลบ/ดำเนินการก่อนกดยืนยัน';
          const inpWrap = inpEl ? (inpEl.closest('.oca-pass-wrap') || inpEl.parentElement) : null;
          if (inpWrap) inpWrap.style.display = 'none';
          const lblPin = modal.querySelector('label[for="inpVerifySecurityPin"]');
          if (lblPin) lblPin.style.display = 'none';
          if (errEl) { errEl.textContent = ''; errEl.style.display = 'none'; }
          btnOk.textContent = 'ยืนยันดำเนินการ';
          let settled = false;
          const cleanup = (ok) => {
            if (settled) return;
            settled = true;
            modal.style.display = 'none';
            btnOk.onclick = null;
            if (btnCancel) btnCancel.onclick = null;
            if (btnClose) btnClose.onclick = null;
            document.removeEventListener('keydown', onEsc);
            resolve(ok);
          };
          const onEsc = (e) => { if (e.key === 'Escape') cleanup(false); };
          btnOk.onclick = () => cleanup(true);
          if (btnCancel) btnCancel.onclick = () => cleanup(false);
          if (btnClose) btnClose.onclick = () => cleanup(false);
          document.addEventListener('keydown', onEsc);
          modal.style.display = 'flex';
        });
      };
      _zeroPinConfirm.__ocaZeroPinWrapped = true;
      global.requireSecurityPinVerification = _zeroPinConfirm;
    }
    // [v776] Group 2 Menu 1 (Item 26): 5-Term Online Enrollment Schedule — STRICTLY SEPARATE Returning vs New Student
    const _ocaEnroll5Cache = {};
    const _ocaEnrollLiveFallback = { ret: null, newSt: null };
    async function _loadEnroll5ForYear(yr) {
      if (typeof _supabase === 'undefined' || !_supabase) return;
      try {
        const _q = () => _supabase
          .from('fee_settings')
          .select('key, name, mode, start_date, end_date')
          .or(`key.like.term_enroll_win_${yr}_%,key.in.(online_enroll_schedule,online_enroll_schedule_new)`);
        const { data, error } = await ocaCachedFeeSettingsQuery(`enroll5_${yr}`, _q, 30000, false);
        if (error || !Array.isArray(data)) return;
        data.forEach(r => {
          if (r.key === 'online_enroll_schedule') {
            _ocaEnrollLiveFallback.ret = r;
            const mSel = document.getElementById('selEnroll5RetMode');
            const m0 = String(r.mode || 'SCHEDULED').split('|')[0];
            if (mSel && document.activeElement !== mSel) mSel.value = ['ALWAYS_OPEN', 'FORCE_CLOSED'].includes(m0) ? m0 : 'SCHEDULED';
            const nInp = document.getElementById('inpEnroll5RetNotice');
            if (nInp && document.activeElement !== nInp && r.name) nInp.value = String(r.name).replace(/นักเรียน/g, 'นักศึกษา');
          } else if (r.key === 'online_enroll_schedule_new') {
            _ocaEnrollLiveFallback.newSt = r;
            const mSel = document.getElementById('selEnroll5NewMode');
            const m0 = String(r.mode || 'SCHEDULED').split('|')[0];
            if (mSel && document.activeElement !== mSel) mSel.value = ['ALWAYS_OPEN', 'FORCE_CLOSED'].includes(m0) ? m0 : 'SCHEDULED';
            const nInp = document.getElementById('inpEnroll5NewNotice');
            if (nInp && document.activeElement !== nInp && r.name) nInp.value = String(r.name).replace(/นักเรียน/g, 'นักศึกษา');
          } else {
            const p = String(r.name || '').split('|');
            _ocaEnroll5Cache[r.key] = { rS: p[0] || '', rE: p[1] || '', nS: p[2] || '', nE: p[3] || '' };
          }
        });
      } catch (err) {
        console.warn('[_loadEnroll5ForYear] exception:', err && err.message ? err.message : err);
      }
    }
    async function _saveEnroll5Ret(yr, t, rS, rE) {
      if (typeof _supabase === 'undefined' || !_supabase) return;
      const key = `term_enroll_win_${yr}_${t}`;
      const existing = _ocaEnroll5Cache[key] || { rS: '', rE: '', nS: '', nE: '' };
      const next = { rS: rS || '', rE: rE || '', nS: existing.nS || '', nE: existing.nE || '' };
      _ocaEnroll5Cache[key] = next;
      const nowIso = new Date().toISOString();
      const payload = `${next.rS}|${next.rE}|${next.nS}|${next.nE}`.slice(0, 90);
      const rows = [{ key, name: payload, amount: 0, mode: 'TERM_ENROLL_WIN', updated_at: nowIso }];
      const act = ocaResolveAuthoritativeActiveTerm();
      const isLive = (String(yr) === String(act.yearBE) && String(t) === String(act.term));
      if (isLive) {
        const retGlobalMode = document.getElementById('selEnroll5RetMode')?.value || 'SCHEDULED';
        const retMode = (retGlobalMode === 'SCHEDULED' && (next.rS || next.rE)) ? 'SCHEDULED|00:00|00:00' : retGlobalMode;
        const retNotice = _buildCentralizedEnrollNotice('ret', yr, t, retMode, next.rS, next.rE);
        const nInp = document.getElementById('inpEnroll5RetNotice');
        if (nInp) nInp.value = retNotice;
        const retRow = { key: 'online_enroll_schedule', name: retNotice, mode: retMode, start_date: next.rS || null, end_date: next.rE || null, amount: 0, updated_at: nowIso };
        rows.push(retRow);
        _ocaEnrollLiveFallback.ret = retRow;
        const cachedObj = { mode: retMode, startDate: next.rS || '', endDate: next.rE || '', noticeMsg: retNotice };
        global.CACHED_ONLINE_ENROLL_SCHEDULE = cachedObj;
        try { localStorage.setItem('oca_online_enroll_schedule', JSON.stringify(cachedObj)); } catch (_) {}
      }
      const { error } = await _supabase.from('fee_settings').upsert(rows, { onConflict: 'key' });
      const st = document.getElementById('lblEnroll5RetHint');
      if (error) { global.showToast?.('บันทึกเวลารับสมัคร น.ศ.เก่าไม่สำเร็จ', error.message, 'error'); return; }
      ocaInvalidateFeeSettingsCache(`enroll5_${yr}`);
      if (st) st.textContent = `✓ บันทึกเฉพาะ น.ศ.เก่า เทอม ${t}/${yr} เรียบร้อย (ไม่กระทบ น.ศ.ใหม่)`;
      global.broadcastOcaDataSync?.('fee_settings', 'UPDATE', { key: 'online_enroll_schedule' });
    }
    async function _saveEnroll5New(yr, t, nS, nE) {
      if (typeof _supabase === 'undefined' || !_supabase) return;
      const key = `term_enroll_win_${yr}_${t}`;
      const existing = _ocaEnroll5Cache[key] || { rS: '', rE: '', nS: '', nE: '' };
      const next = { rS: existing.rS || '', rE: existing.rE || '', nS: nS || '', nE: nE || '' };
      _ocaEnroll5Cache[key] = next;
      const nowIso = new Date().toISOString();
      const payload = `${next.rS}|${next.rE}|${next.nS}|${next.nE}`.slice(0, 90);
      const rows = [{ key, name: payload, amount: 0, mode: 'TERM_ENROLL_WIN', updated_at: nowIso }];
      const act = ocaResolveAuthoritativeActiveTerm();
      const isLive = (String(yr) === String(act.yearBE) && String(t) === String(act.term));
      if (isLive) {
        const newGlobalMode = document.getElementById('selEnroll5NewMode')?.value || 'SCHEDULED';
        const newMode = (newGlobalMode === 'SCHEDULED' && (next.nS || next.nE)) ? 'SCHEDULED|00:00|00:00' : newGlobalMode;
        const newNotice = _buildCentralizedEnrollNotice('new', yr, t, newMode, next.nS, next.nE);
        const nInp = document.getElementById('inpEnroll5NewNotice');
        if (nInp) nInp.value = newNotice;
        const newRow = { key: 'online_enroll_schedule_new', name: newNotice, mode: newMode, start_date: next.nS || null, end_date: next.nE || null, amount: 0, updated_at: nowIso };
        rows.push(newRow);
        _ocaEnrollLiveFallback.newSt = newRow;
      }
      const { error } = await _supabase.from('fee_settings').upsert(rows, { onConflict: 'key' });
      const st = document.getElementById('lblEnroll5NewHint');
      if (error) { global.showToast?.('บันทึกเวลารับสมัคร น.ศ.ใหม่ไม่สำเร็จ', error.message, 'error'); return; }
      ocaInvalidateFeeSettingsCache(`enroll5_${yr}`);
      if (st) st.textContent = `✓ บันทึกเฉพาะ น.ศ.ใหม่ เทอม ${t}/${yr} เรียบร้อย (ไม่กระทบ น.ศ.เก่า)`;
      global.broadcastOcaDataSync?.('fee_settings', 'UPDATE', { key: 'online_enroll_schedule_new' });
    }
    function _renderEnroll5Table() {
      const act = ocaResolveAuthoritativeActiveTerm();
      const yr = String(act.yearBE || '2570').trim();
      _syncAllCentralYearBadges(yr);
      const tbodyRet = document.getElementById('tbodyEnroll5RetTerms');
      const tbodyNew = document.getElementById('tbodyEnroll5NewTerms');
      const mkBadge = (hasSet, isLive) => `<span style="display:inline-block; white-space:nowrap; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; background:${hasSet ? 'rgba(16,185,129,0.16)' : 'rgba(148,163,184,0.16)'}; color:${hasSet ? '#065F46' : 'var(--text-muted)'};">${hasSet ? (isLive ? 'ใช้งานอยู่' : 'ตั้งล่วงหน้าแล้ว') : 'ยังไม่ตั้ง'}</span>`;
      if (tbodyRet) {
        tbodyRet.innerHTML = [1, 2, 3, 4, 5].map(t => {
          const key = `term_enroll_win_${yr}_${t}`;
          const isLive = (yr === String(act.yearBE) && String(t) === String(act.term));
          const liveRet = (isLive && (_ocaEnrollLiveFallback.ret || global.CACHED_ONLINE_ENROLL_SCHEDULE)) || null;
          const cached = _ocaEnroll5Cache[key];
          const rS = (cached && cached.rS !== undefined) ? cached.rS : (liveRet ? String(liveRet.start_date || liveRet.startDate || '').split('T')[0] : '');
          const rE = (cached && cached.rE !== undefined) ? cached.rE : (liveRet ? String(liveRet.end_date || liveRet.endDate || '').split('T')[0] : '');
          return `<tr class="${isLive ? 'is-live' : ''}" data-enr-ret-term="${t}">
            <td style="font-weight:800; white-space:nowrap;">เทอม ${t}${isLive ? ' <span class="oca-term-live-badge" style="margin-left:3px;">LIVE</span>' : ''}</td>
            <td style="white-space:nowrap;"><div class="oca-enroll5-date-pair"><input type="date" class="oca-input inp-enr-rs" value="${esc(rS)}" style="height:31px; font-size:12px; width:118px;"><span>–</span><input type="date" class="oca-input inp-enr-re" value="${esc(rE)}" style="height:31px; font-size:12px; width:118px;"></div></td>
            <td style="text-align:center; white-space:nowrap;">${mkBadge(Boolean(rS || rE), isLive)}</td>
          </tr>`;
        }).join('');
        tbodyRet.querySelectorAll('tr[data-enr-ret-term]').forEach(tr => {
          const t = Number(tr.dataset.enrRetTerm);
          tr.querySelectorAll('input[type="date"]').forEach(inp => {
            inp.addEventListener('change', async () => {
              await _saveEnroll5Ret(yr, t, tr.querySelector('.inp-enr-rs')?.value || '', tr.querySelector('.inp-enr-re')?.value || '');
              _renderEnroll5Table();
            });
          });
        });
      }
      if (tbodyNew) {
        tbodyNew.innerHTML = [1, 2, 3, 4, 5].map(t => {
          const key = `term_enroll_win_${yr}_${t}`;
          const isLive = (yr === String(act.yearBE) && String(t) === String(act.term));
          const liveNew = (isLive && _ocaEnrollLiveFallback.newSt) || null;
          const cached = _ocaEnroll5Cache[key];
          const nS = (cached && cached.nS !== undefined) ? cached.nS : (liveNew ? String(liveNew.start_date || liveNew.startDate || '').split('T')[0] : '');
          const nE = (cached && cached.nE !== undefined) ? cached.nE : (liveNew ? String(liveNew.end_date || liveNew.endDate || '').split('T')[0] : '');
          return `<tr class="${isLive ? 'is-live' : ''}" data-enr-new-term="${t}">
            <td style="font-weight:800; white-space:nowrap;">เทอม ${t}${isLive ? ' <span class="oca-term-live-badge" style="margin-left:3px;">LIVE</span>' : ''}</td>
            <td style="white-space:nowrap;"><div class="oca-enroll5-date-pair"><input type="date" class="oca-input inp-enr-ns" value="${esc(nS)}" style="height:31px; font-size:12px; width:118px;"><span>–</span><input type="date" class="oca-input inp-enr-ne" value="${esc(nE)}" style="height:31px; font-size:12px; width:118px;"></div></td>
            <td style="text-align:center; white-space:nowrap;">${mkBadge(Boolean(nS || nE), isLive)}</td>
          </tr>`;
        }).join('');
        tbodyNew.querySelectorAll('tr[data-enr-new-term]').forEach(tr => {
          const t = Number(tr.dataset.enrNewTerm);
          tr.querySelectorAll('input[type="date"]').forEach(inp => {
            inp.addEventListener('change', async () => {
              await _saveEnroll5New(yr, t, tr.querySelector('.inp-enr-ns')?.value || '', tr.querySelector('.inp-enr-ne')?.value || '');
              _renderEnroll5Table();
            });
          });
        });
      }
    }
    async function ocaMount5TermEnrollSchedule() {
      const host = document.getElementById('cardOnlineEnrollSchedule');
      if (!host) return;
      const act = ocaResolveAuthoritativeActiveTerm();
      let panel = document.getElementById('cardEnrollSchedule5Terms');
      if (!panel) {
        Array.from(host.children).forEach(ch => { ch.style.display = 'none'; });
        panel = document.createElement('div');
        panel.id = 'cardEnrollSchedule5Terms';
        const yNow = Number(act.yearBE || 2570);
        panel.innerHTML = [
          '<div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; padding-bottom:12px; border-bottom:1px solid var(--border-soft); margin-bottom:14px;">',
          '  <div><div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;"><strong style="font-size:15px; color:var(--text-main);"><i class="fa-solid fa-calendar-check" style="color:var(--color-gold); margin-right:6px;"></i>กำหนดวันเปิด-ปิดรับสมัครออนไลน์ 5 เทอม (แยกตั้งค่าอิสระ น.ศ.เก่า / น.ศ.ใหม่)</strong></div><div style="font-size:12px; color:var(--text-muted); margin-top:2px;">ทั้ง 2 กล่องแยกโหมดเปิด-ปิดและวันที่ทั้ง 5 เทอมออกจากกัน • ข้อความประกาศและปีการศึกษาดึงจากข้อมูลศูนย์กลางอัตโนมัติ • ตัดรอบเที่ยงคืน (00:00 น.)</div></div>',
          '</div>',
          '<div class="oca-enroll5-grid">',
          '  <div id="cardEnroll5Returning" style="background:var(--bg-subcard); border:1px solid rgba(5,150,105,0.35); border-top:3px solid #047857; border-radius:12px; padding:16px; min-width:0; box-sizing:border-box;">',
          '    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:10px;">',
          '      <strong style="font-size:13.5px; color:#065F46;"><i class="fa-solid fa-user-check" style="margin-right:5px;"></i>นักศึกษาเก่า (เมนูลงทะเบียนและแนบสลิป)</strong>',
          '      <select id="selEnroll5RetMode" class="oca-input" style="height:32px; width:auto; font-size:12px; font-weight:700;"><option value="SCHEDULED">ตามตาราง 5 เทอม</option><option value="ALWAYS_OPEN">เปิดตลอดเวลา</option><option value="FORCE_CLOSED">ปิดชั่วคราว</option></select>',
          '    </div>',
          '    <input type="hidden" id="inpEnroll5RetNotice">',
          '    <div class="oca-table-scroll-container oca-custom-scrollbar" style="overflow-x:auto; border:1px solid var(--border-soft); border-radius:8px;">',
          '      <table class="oca-fee-term-table"><thead><tr><th style="text-align:left;">เทอม</th><th style="text-align:left;">วันเปิด – วันปิด (00:00 น.)</th><th style="text-align:center;">สถานะ</th></tr></thead><tbody id="tbodyEnroll5RetTerms"></tbody></table>',
          '    </div>',
          '    <div id="lblEnroll5RetHint" style="font-size:11.5px; color:var(--text-muted); margin-top:6px;">บันทึกแยกอิสระสำหรับนักศึกษาเก่าเท่านั้น (ไม่กระทบนักศึกษาใหม่)</div>',
          '  </div>',
          '  <div id="cardEnroll5NewStudent" style="background:var(--bg-subcard); border:1px solid rgba(3,105,161,0.35); border-top:3px solid #0369A1; border-radius:12px; padding:16px; min-width:0; box-sizing:border-box;">',
          '    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:10px;">',
          '      <strong style="font-size:13.5px; color:#0369A1;"><i class="fa-solid fa-user-plus" style="margin-right:5px;"></i>นักศึกษาใหม่ (ปุ่มลงทะเบียนใหม่หน้า Login)</strong>',
          '      <select id="selEnroll5NewMode" class="oca-input" style="height:32px; width:auto; font-size:12px; font-weight:700;"><option value="SCHEDULED">ตามตาราง 5 เทอม</option><option value="ALWAYS_OPEN">เปิดตลอดเวลา</option><option value="FORCE_CLOSED">ปิดชั่วคราว</option></select>',
          '    </div>',
          '    <input type="hidden" id="inpEnroll5NewNotice">',
          '    <div class="oca-table-scroll-container oca-custom-scrollbar" style="overflow-x:auto; border:1px solid var(--border-soft); border-radius:8px;">',
          '      <table class="oca-fee-term-table"><thead><tr><th style="text-align:left;">เทอม</th><th style="text-align:left;">วันเปิด – วันปิด (00:00 น.)</th><th style="text-align:center;">สถานะ</th></tr></thead><tbody id="tbodyEnroll5NewTerms"></tbody></table>',
          '    </div>',
          '    <div id="lblEnroll5NewHint" style="font-size:11.5px; color:var(--text-muted); margin-top:6px;">บันทึกแยกอิสระสำหรับนักศึกษาใหม่เท่านั้น (ไม่กระทบนักศึกษาเก่า)</div>',
          '  </div>',
          '</div>'
        ].join('');
        host.appendChild(panel);
        const curRetMode = String((global.CACHED_ONLINE_ENROLL_SCHEDULE && global.CACHED_ONLINE_ENROLL_SCHEDULE.mode) || 'SCHEDULED').split('|')[0];
        const mRetSel = document.getElementById('selEnroll5RetMode'); if (mRetSel) mRetSel.value = ['ALWAYS_OPEN', 'FORCE_CLOSED'].includes(curRetMode) ? curRetMode : 'SCHEDULED';
        const syncRetOverride = async () => {
          const curAct = ocaResolveAuthoritativeActiveTerm();
          const curYr = String(curAct.yearBE || '2570');
          const tLive = Number(curAct.term || 1);
          const rec = _ocaEnroll5Cache[`term_enroll_win_${curYr}_${tLive}`] || { rS: '', rE: '' };
          await _saveEnroll5Ret(curYr, tLive, rec.rS, rec.rE);
        };
        const syncNewOverride = async () => {
          const curAct = ocaResolveAuthoritativeActiveTerm();
          const curYr = String(curAct.yearBE || '2570');
          const tLive = Number(curAct.term || 1);
          const rec = _ocaEnroll5Cache[`term_enroll_win_${curYr}_${tLive}`] || { nS: '', nE: '' };
          await _saveEnroll5New(curYr, tLive, rec.nS, rec.nE);
        };
        document.getElementById('selEnroll5RetMode')?.addEventListener('change', syncRetOverride);
        document.getElementById('selEnroll5NewMode')?.addEventListener('change', syncNewOverride);
      }
      const yr = String(act.yearBE || '2570');
      _syncAllCentralYearBadges(yr);
      await _loadEnroll5ForYear(yr);
      _renderEnroll5Table();
    }

    // [v769] Group 2 Menu 2 (Item 13 upgrade): 5-Term Per-Round Open Dates Table for Receipts
    const _ocaRoundOpen5Cache = {};
    async function _loadRoundOpen5ForYear(yr) {
      if (typeof _supabase === 'undefined' || !_supabase) return;
      try {
        const _q = () => _supabase.from('fee_settings').select('key, name, start_date').like('key', `round_open_date_${yr}_%`);
        const { data, error } = await ocaCachedFeeSettingsQuery(`round_open5_${yr}`, _q, 30000, false);
      if (error || !Array.isArray(data)) {
        if (error) console.warn('[_loadRoundOpen5ForYear] error:', error.message || error);
        return;
      }
      global._ocaRoundOpenDatesMap = global._ocaRoundOpenDatesMap || {};
      data.forEach(r => {
        const iso = _ocaThaiOrIsoToIso(r.start_date || r.name || '');
        _ocaRoundOpen5Cache[r.key] = iso;
        const mapKey = String(r.key || '').replace('round_open_date_', '');
        if (iso && mapKey) global._ocaRoundOpenDatesMap[mapKey] = _ocaIsoToThaiShort(iso);
      });
    } catch (err) {
      console.warn('[_loadRoundOpen5ForYear] exception:', err && err.message ? err.message : err);
    }
    }
    async function _saveRoundOpen5Cell(yr, t, schIds, dateVal) {
      if (typeof _supabase === 'undefined' || !_supabase) return;
      const cleanIso = _ocaThaiOrIsoToIso(dateVal);
      const thaiText = cleanIso ? _ocaIsoToThaiShort(cleanIso) : '';
      const nowIso = new Date().toISOString();
      const act = ocaResolveAuthoritativeActiveTerm();
      const isLive = (String(yr) === String(act.yearBE) && String(t) === String(act.term));
      const rows = [];
      global._ocaRoundOpenDatesMap = global._ocaRoundOpenDatesMap || {};
      schIds.forEach(sid => {
        const yk = `round_open_date_${yr}_${t}_${sid}`;
        _ocaRoundOpen5Cache[yk] = cleanIso;
        rows.push({ key: yk.slice(0, 95), name: thaiText, start_date: cleanIso || null, amount: 0, mode: 'always', updated_at: nowIso });
        if (thaiText) global._ocaRoundOpenDatesMap[`${yr}_${t}_${sid}`] = thaiText;
        else delete global._ocaRoundOpenDatesMap[`${yr}_${t}_${sid}`];
        if (isLive) {
          rows.push({ key: `round_open_date_${sid}`.slice(0, 95), name: thaiText, start_date: cleanIso || null, amount: 0, mode: 'always', updated_at: nowIso });
          rows.push({ key: `round_open_date_t${t}_${sid}`.slice(0, 95), name: thaiText, start_date: cleanIso || null, amount: 0, mode: 'always', updated_at: nowIso });
          if (thaiText) {
            global._ocaRoundOpenDatesMap[sid] = thaiText;
            global._ocaRoundOpenDatesMap[`t${t}_${sid}`] = thaiText;
          } else {
            delete global._ocaRoundOpenDatesMap[sid];
            delete global._ocaRoundOpenDatesMap[`t${t}_${sid}`];
          }
        }
      });
      try { localStorage.setItem('oca_round_open_dates_v1', JSON.stringify(global._ocaRoundOpenDatesMap)); } catch (_) {}
      const { error } = await _supabase.from('fee_settings').upsert(rows, { onConflict: 'key' });
      const st = document.getElementById('lblRoundOpen5Hint');
      if (error) { global.showToast?.('บันทึกวันเปิดเรียนรายรอบไม่สำเร็จ', error.message, 'error'); return; }
      ocaInvalidateFeeSettingsCache(`round_open5_${yr}`);
      if (isLive && typeof global.onReceiptScheduleChanged === 'function') global.onReceiptScheduleChanged();
      if (st) st.textContent = '';
      global.broadcastOcaDataSync?.('fee_settings', 'UPDATE', { key: `round_open_date_${yr}_${t}` });
    }
    const _ocaSchedTermsCache = {};
    async function _loadSchedTermsForYear(yr) {
      if (typeof _supabase === 'undefined' || !_supabase) return;
      try {
        const _q = () => _supabase.from('fee_settings').select('key, name').like('key', `sched_terms_${yr}_%`);
        const { data, error } = await ocaCachedFeeSettingsQuery(`sched_terms_${yr}`, _q, 30000, false);
        if (error || !Array.isArray(data)) return;
        data.forEach(r => {
          const sid = String(r.key || '').replace(`sched_terms_${yr}_`, '').trim();
          if (!sid) return;
          _ocaSchedTermsCache[`${yr}_${sid}`] = String(r.name || '').split(',').map(x => Number(x.trim())).filter(n => n >= 1 && n <= 5);
        });
      } catch (_) {}
    }
    async function _saveSchedTermsGroup(yr, schIds, termsArr) {
      if (typeof _supabase === 'undefined' || !_supabase) return;
      const uniq = Array.from(new Set((termsArr || []).filter(n => n >= 1 && n <= 5))).sort((a, b) => a - b);
      const nowIso = new Date().toISOString();
      const rows = schIds.map(sid => {
        _ocaSchedTermsCache[`${yr}_${sid}`] = uniq;
        return { key: `sched_terms_${yr}_${sid}`.slice(0, 95), name: uniq.join(',').slice(0, 90), amount: uniq.length, mode: 'SCHED_TERMS', updated_at: nowIso };
      });
      const { error } = await _supabase.from('fee_settings').upsert(rows, { onConflict: 'key' });
      const st = document.getElementById('lblRoundOpen5Hint');
      if (error) { global.showToast?.('บันทึกเทอมที่เปิดใช้รอบเรียนไม่สำเร็จ', error.message, 'error'); return; }
      ocaInvalidateFeeSettingsCache(`sched_terms_${yr}`);
      if (st) st.textContent = `✓ บันทึกรอบเรียน [${schIds.join(', ')}] สำหรับเทอม [${uniq.join(', ') || 'ยังไม่เปิด'}] เรียบร้อย`;
      global.broadcastOcaDataSync?.('fee_settings', 'UPDATE', { key: `sched_terms_${yr}` });
    }
      global.ocaIsScheduleOpenInTerm = (scheduleId, yearBE, termNo) => {
      const act = ocaResolveAuthoritativeActiveTerm();
      const yr = String(yearBE || act.yearBE || '2570').trim();
      const t = Number(termNo || act.term || 1);
      const sid = String(scheduleId || '').trim();
      if (!sid) return true;
      const k = `${yr}_${sid}`;
      if (!Object.prototype.hasOwnProperty.call(_ocaSchedTermsCache, k)) return true;
      return _ocaSchedTermsCache[k].includes(t);
    };
    function _filterReceiptScheduleOptionsByTerm() {
      try {
        const selS = document.getElementById('selRcptSchedule');
        if (!selS) return;
        const act = ocaResolveAuthoritativeActiveTerm();
        const yr = document.getElementById('selRcptYear')?.value || act.yearBE;
        const t = document.getElementById('selRcptTerm')?.value || act.term;
        const schList = Array.isArray(global.cachedSchedulesList) ? global.cachedSchedulesList : [];
        Array.from(selS.options || []).forEach(opt => {
          if (!opt.value) return;
          let sid = (opt.dataset && (opt.dataset.scheduleId || opt.dataset.id)) || '';
          if (!sid) {
            const m = String(opt.value || '').match(/^(SCH-\d+)/i);
            if (m) sid = m[1].toUpperCase();
            else {
              const found = schList.find(s => s && (s.id === opt.value || s.name === opt.value || s.day_time === opt.value));
              if (found && found.id) sid = String(found.id).trim();
            }
          }
          if (!sid) return;
          const open = global.ocaIsScheduleOpenInTerm(sid, yr, t);
          opt.hidden = !open;
          opt.disabled = !open;
        });
        if (selS.selectedIndex >= 0 && selS.options[selS.selectedIndex] && selS.options[selS.selectedIndex].disabled) {
          selS.value = '';
        }
      } catch (_) {}
    }
    ['selRcptTerm', 'selRcptYear'].forEach(id => {
      const el = document.getElementById(id);
      if (el && !el.__ocaSchedTermsTermBound) {
        el.__ocaSchedTermsTermBound = true;
        el.addEventListener('change', _filterReceiptScheduleOptionsByTerm);
      }
    });
    if (typeof global.onReceiptCourseChanged === 'function' && !global.onReceiptCourseChanged.__ocaSchedTermsRcptWrapped) {
      const _origRcptCourseChg = global.onReceiptCourseChanged;
      const _wrapRcptCourseChg = function () {
        const out = _origRcptCourseChg.apply(this, arguments);
        _filterReceiptScheduleOptionsByTerm();
        return out;
      };
      _wrapRcptCourseChg.__ocaSchedTermsRcptWrapped = true;
      global.onReceiptCourseChanged = _wrapRcptCourseChg;
    }
    function _renderRoundOpen5Table() {
      const tbody = document.getElementById('tbodyRoundOpen5Terms');
      if (!tbody) return;
      const act = ocaResolveAuthoritativeActiveTerm();
      const yr = String(act.yearBE || '2570').trim();
      const liveTerm = Number(act.term || 1);
      const list = (Array.isArray(global.cachedSchedulesList) ? global.cachedSchedulesList : []).filter(s => s && s.is_active !== false);
      const groupsMap = new Map();
      list.forEach(s => {
        const label = String(s.day_time || s.name || s.id || '').trim();
        if (!label) return;
        const norm = label.replace(/\s+/g, ' ').toLowerCase();
        if (!groupsMap.has(norm)) groupsMap.set(norm, { label, ids: [] });
        const sid = String(s.id || label).trim();
        if (sid && !groupsMap.get(norm).ids.includes(sid)) groupsMap.get(norm).ids.push(sid);
      });
      const groups = Array.from(groupsMap.values());
      groups.forEach(g => g.ids.sort((a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' })));
      if (!groups.length) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:16px; color:var(--text-muted);">กำลังโหลดรอบเวลาเรียน...</td></tr>';
        return;
      }
      const getGroupTerms = (g) => {
        for (const id of g.ids) {
          const k = `${yr}_${id}`;
          if (Object.prototype.hasOwnProperty.call(_ocaSchedTermsCache, k)) return _ocaSchedTermsCache[k];
        }
        return [1, 2, 3, 4, 5];
      };
      tbody.innerHTML = groups.map((g, idx) => {
        const pillsHtml = g.ids.map(id => `<span class="oca-sched-code-pill" title="เชื่อมโยงกับเวลาที่เปิดสอน (Class Schedules)">${esc(id)}</span>`).join('');
        const rawVal = g.ids.map(id =>
          _ocaRoundOpen5Cache[`round_open_date_${yr}_${liveTerm}_${id}`]
          || (global._ocaRoundOpenDatesMap && (global._ocaRoundOpenDatesMap[`${yr}_${liveTerm}_${id}`] || global._ocaRoundOpenDatesMap[`t${liveTerm}_${id}`] || global._ocaRoundOpenDatesMap[id]))
          || ''
        ).find(Boolean) || '';
        const isoVal = _ocaThaiOrIsoToIso(rawVal);
        const terms = getGroupTerms(g);
        const chks = [1, 2, 3, 4, 5].map(t => `<td style="text-align:center;${t === liveTerm ? ' background:rgba(16,185,129,0.06);' : ''}"><input type="checkbox" class="chk-ro5-term" data-gidx="${idx}" data-term="${t}" ${terms.includes(t) ? 'checked' : ''} style="width:17px; height:17px; accent-color:#047857; cursor:pointer;"></td>`).join('');
        const allChecked = terms.length === 5;
        return `<tr><td style="white-space:nowrap;"><div style="font-weight:700;">${esc(g.label)}</div><div class="oca-sched-code-pills-row">${pillsHtml}</div></td><td style="text-align:center; white-space:nowrap; background:rgba(16,185,129,0.06);"><input type="date" class="oca-input inp-ro5-date" data-gidx="${idx}" data-term="${liveTerm}" value="${esc(isoVal)}" style="height:30px; font-size:11.5px; width:124px;"></td>${chks}<td style="text-align:center;"><input type="checkbox" class="chk-ro5-all" data-gidx="${idx}" ${allChecked ? 'checked' : ''} style="width:17px; height:17px; accent-color:#0369A1; cursor:pointer;"></td></tr>`;
      }).join('');
      tbody.querySelectorAll('.inp-ro5-date').forEach(inp => {
        inp.addEventListener('change', async () => {
          const g = groups[Number(inp.dataset.gidx)];
          if (g) {
            try { await _saveRoundOpen5Cell(yr, liveTerm, g.ids, inp.value); }
            catch (err) { console.warn('[_saveRoundOpen5Cell]', err); }
          }
        });
      });
      tbody.querySelectorAll('.chk-ro5-term').forEach(chk => {
        chk.addEventListener('change', async () => {
          const g = groups[Number(chk.dataset.gidx)];
          if (!g) return;
          const tr = chk.closest('tr');
          const next = Array.from(tr.querySelectorAll('.chk-ro5-term')).filter(el => el.checked).map(el => Number(el.dataset.term));
          const allChk = tr.querySelector('.chk-ro5-all');
          if (allChk) allChk.checked = next.length === 5;
          await _saveSchedTermsGroup(yr, g.ids, next);
        });
      });
      tbody.querySelectorAll('.chk-ro5-all').forEach(allChk => {
        allChk.addEventListener('change', async () => {
          const g = groups[Number(allChk.dataset.gidx)];
          if (!g) return;
          const tr = allChk.closest('tr');
          const next = allChk.checked ? [1, 2, 3, 4, 5] : [];
          tr.querySelectorAll('.chk-ro5-term').forEach(el => { el.checked = allChk.checked; });
          await _saveSchedTermsGroup(yr, g.ids, next);
        });
      });
    }
    async function ocaMount5TermRoundOpenDates() {
      const host = document.getElementById('boxPerRoundOpenDates');
      if (!host) return;
      // [v782] Swap card order: Term Dates -> Online Enroll 5 Terms -> Per-Round Open Dates -> Class Schedules
      const enrollCard = document.getElementById('cardOnlineEnrollSchedule');
      let hostCard = document.getElementById('cardPerRoundOpenDatesHost');
      if (!hostCard && enrollCard && enrollCard.parentNode) {
        hostCard = document.createElement('div');
        hostCard.id = 'cardPerRoundOpenDatesHost';
        hostCard.className = 'oca-chart-card';
        hostCard.style.cssText = 'border:1px solid rgba(56,189,248,0.28); background:var(--bg-card);';
        enrollCard.parentNode.insertBefore(hostCard, enrollCard.nextSibling);
      }
      if (hostCard && host.parentNode !== hostCard) {
        host.style.marginTop = '0';
        host.style.paddingTop = '0';
        host.style.borderTop = 'none';
        hostCard.appendChild(host);
      }
      if (typeof global.renderSchedulesTable === 'function' && !global.renderSchedulesTable.__ocaRoundOpen5SyncWrapped) {
        const _origRenderScheds = global.renderSchedulesTable;
        const _wrapRenderScheds = function () {
          const out = _origRenderScheds.apply(this, arguments);
          try { _renderRoundOpen5Table(); } catch (_) {}
          return out;
        };
        _wrapRenderScheds.__ocaRoundOpen5SyncWrapped = true;
        global.renderSchedulesTable = _wrapRenderScheds;
      }
      if (typeof global.renderRoundOpenDatesInputs === 'function' && !global.renderRoundOpenDatesInputs.__ocaRoundOpen5SyncWrapped) {
        const _origRenderRO = global.renderRoundOpenDatesInputs;
        const _wrapRenderRO = function () {
          const out = _origRenderRO.apply(this, arguments);
          try { _renderRoundOpen5Table(); } catch (_) {}
          return out;
        };
        _wrapRenderRO.__ocaRoundOpen5SyncWrapped = true;
        global.renderRoundOpenDatesInputs = _wrapRenderRO;
      }
      const act = ocaResolveAuthoritativeActiveTerm();
      let panel = document.getElementById('cardRoundOpenDates5Terms');
      if (!panel) {
        const oldGrid = document.getElementById('gridRoundOpenDates');
        const oldTermSel = document.getElementById('selRoundOpenDateTerm');
        if (oldGrid) oldGrid.style.display = 'none';
        if (oldTermSel) oldTermSel.style.display = 'none';
        const oldAddBtn = document.getElementById('btnAddCustomRoundOpenDate');
        if (oldAddBtn) oldAddBtn.style.display = 'none';
        host.querySelectorAll('button[onclick*="saveRoundOpenDatesFromUI"]').forEach(b => { b.style.display = 'none'; });
        panel = document.createElement('div');
        panel.id = 'cardRoundOpenDates5Terms';
        const yNow = Number(act.yearBE || 2570);
        const ths = [1, 2, 3, 4, 5].map(t => `<th style="text-align:center;">เทอม ${t}${String(t) === String(act.term) ? ' <span class="oca-term-live-badge" style="font-size:9.5px; padding:1px 5px;">LIVE</span>' : ''}</th>`).join('');
        panel.innerHTML = [
          '<div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px;">',
          '  <span style="font-size:11.5px; color:var(--text-muted); font-weight:600;"><i class="fa-solid fa-link" style="color:#0369A1; margin-right:4px;"></i>เชื่อมโยงอัตโนมัติกับเวลาที่เปิดสอน (Class Schedules) • ติ๊กเลือกเทอมที่ต้องการนำรอบเรียนไปใช้</span>',
          '</div>',
          '<div class="oca-table-scroll-container oca-custom-scrollbar oca-round-open5-wrap">',
          `  <table class="oca-fee-term-table oca-round-open5-table"><thead><tr id="trRoundOpen5Head"><th style="text-align:left;">รอบเวลาเรียน (ยุบรอบที่ตรงกัน)</th><th style="text-align:center;">วันเปิดเรียน (เทอม ${act.term} <span class="oca-term-live-badge" style="font-size:9px; padding:1px 5px;">LIVE</span>)</th>${ths}<th style="text-align:center;">ทุกเทอม</th></tr></thead><tbody id="tbodyRoundOpen5Terms"></tbody></table>`,
          '</div>',
          '<div id="lblRoundOpen5Hint" style="font-size:11.5px; color:var(--text-muted); margin-top:6px;">เลือกวันเปิดเรียนสำหรับดึงไปแสดงในใบเสร็จเทอม LIVE และติ๊กช่องเทอม 1–5 เพื่อเลือกรอบเรียนที่เปิดใช้ในแต่ละเทอม</div>'
        ].join('');
        if (oldGrid && oldGrid.parentNode) oldGrid.parentNode.insertBefore(panel, oldGrid);
        else host.appendChild(panel);
      }
      const yr = String(act.yearBE || '2570');
      _syncAllCentralYearBadges(yr);
      await Promise.all([_loadRoundOpen5ForYear(yr), _loadSchedTermsForYear(yr)]);
      _renderRoundOpen5Table();
    }
    // [v769] Item 31: Move HSK/YCT Kiosk exam lock control into HSK Center sidebar group (full per-level modal)
    function ocaMountHskExamLockShortcut() {
      const rail = document.querySelector('#subcatHskCenter .oca-tree-rail');
      if (!rail || document.getElementById('btnSubHskExamLockToggle')) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.id = 'btnSubHskExamLockToggle';
      b.className = 'oca-sub-item-btn';
      b.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" style="margin-right:2px; flex-shrink:0;"><rect width="24" height="24" rx="5" fill="#022c22"/><rect x="6.5" y="11" width="11" height="8" rx="2" fill="#D4B996"/><path d="M8.5 11V8.5a3.5 3.5 0 0 1 7 0V11" fill="none" stroke="#E5D3B3" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="15" r="1.2" fill="#022c22"/></svg><span style="white-space:normal; line-height:1.25;">ล็อก/ปลดล็อกระดับสอบ HSK/YCT</span>';
      b.addEventListener('click', () => {
        ocaOpenDockedFullPageView('tabHskLevelLocksPage', 'btnSubHskExamLockToggle', () => {
          if (global.OcaExternalExamStaff && typeof global.OcaExternalExamStaff.openHskLevelLocksModal === 'function') {
            return global.OcaExternalExamStaff.openHskLevelLocksModal();
          } else if (typeof global.toggleKioskCategoryLock === 'function') {
            return global.toggleKioskCategoryLock('exam');
          }
        }, 'modalHskCenterLevelLocks');
      });
      rail.appendChild(b);
    }
    // [v769] Item 32: Ensure report subnav checker pill stays hidden too
    const _hideCheckerPill = () => {
      const p = document.getElementById('btnReportSubnavChecker');
      if (p) p.style.display = 'none';
    };
    // [v772/v791] Auto-renumber visible sidebar submenus sequentially (1..N) & sync inner report headings
    const _reportBtnToSubviewMap = {
      btnSubReportClassroom: 'subviewReportClassroom',
      btnSubReportTeacher: 'subviewReportTeacher',
      btnSubReportAttTrack: 'subviewReportAttTrack',
      btnSubReportAttendance: 'subviewReportAttTrack',
      btnSubReportTeacherTracker: 'subviewReportTeacherTracker',
      btnSubReportTermTimetable: 'subviewReportTermTimetable',
      btnSubReportCourseBreakdown: 'subviewReportCourseBreakdown',
      btnSubReportMinistry: 'subviewReportMinistry',
      btnSubReportTextbookSales: 'subviewReportTextbookSales',
      btnSubReportLeave: 'subviewReportStaffLeave',
      btnSubReportStaffLeave: 'subviewReportStaffLeave',
      btnSubReportNewStudents: 'subviewReportNewStudents',
      btnSubReportExamReg: 'subviewReportExamReg',
      btnSubReportExamRooms: 'subviewReportExamRooms'
    };
    function ocaRenumberVisibleSidebarSubmenus() {
      const hiddenIds = new Set(['btnSubReportChecker', 'btnSubReportDeferral', 'btnSubHskExamLockToggle']);
      ['subcatReports', 'subcatHskCenter'].forEach((cid) => {
        const container = document.getElementById(cid);
        if (!container) return;
        let num = 1;
        container.querySelectorAll('button.oca-sub-item-btn').forEach((btn) => {
          if (hiddenIds.has(btn.id)) {
            btn.style.setProperty('display', 'none', 'important');
            return;
          }
          if (btn.style.display === 'none') return;
          if (typeof global.getComputedStyle === 'function' && global.getComputedStyle(btn).display === 'none') return;
          const span = btn.querySelector('span:not(.oca-cat-badge)');
          if (!span) return;
          const raw = String(span.textContent || '').replace(/^\d+\.\s*/, '').trim();
          if (!raw) return;
          let baseTh = span.dataset.ocaBaseTh || '';
          if (!baseTh) {
            baseTh = (typeof global.getThaiSourceString === 'function') ? global.getThaiSourceString(raw) : raw;
            baseTh = String(baseTh || raw).replace(/^\d+\.\s*/, '').trim();
            if (/[\u0E00-\u0E7F]/.test(baseTh)) span.dataset.ocaBaseTh = baseTh;
          }
          const curLang = (typeof global._currentSystemLang === 'string' && global._currentSystemLang) || 'th';
          const localizedBase = (curLang !== 'th' && baseTh && typeof global.translateSingleString === 'function')
            ? global.translateSingleString(baseTh, curLang)
            : (baseTh || raw);
          span.textContent = `${num}. ${localizedBase}`;
          if (span.firstChild && span.firstChild.nodeType === 3 && baseTh) {
            span.firstChild._origTh = `${num}. ${baseTh}`;
          }
          const targetViewId = _reportBtnToSubviewMap[btn.id];
          if (targetViewId) {
            const viewEl = document.getElementById(targetViewId);
            if (viewEl) {
              const applyHeadingNum = (el, node, leadSpace) => {
                if (!el || !node) return;
                const rawH = String(node.nodeValue || '').replace(/^\s*\d+\.\s*/, '').trim();
                let hBaseTh = (el.dataset && el.dataset.ocaBaseTh) || '';
                if (!hBaseTh) {
                  const seed = String(node._origTh || node.nodeValue || '').replace(/^\s*\d+\.\s*/, '').trim();
                  const resolved = (typeof global.getThaiSourceString === 'function') ? global.getThaiSourceString(seed) : seed;
                  hBaseTh = String(resolved || seed).replace(/^\s*\d+\.\s*/, '').trim();
                  if (/[\u0E00-\u0E7F]/.test(hBaseTh) && el.dataset) el.dataset.ocaBaseTh = hBaseTh;
                }
                let locHeading = (curLang !== 'th' && hBaseTh && typeof global.translateSingleString === 'function')
                  ? global.translateSingleString(hBaseTh, curLang)
                  : (hBaseTh || rawH);
                locHeading = String(locHeading || rawH).replace(/^\s*\d+\.\s*/, '').trim();
                node.nodeValue = `${leadSpace}${num}. ${locHeading}`;
                if (hBaseTh) node._origTh = `${num}. ${hBaseTh}`;
              };
              const heading = viewEl.querySelector('h2 > span:first-of-type, h3 > span:first-of-type, .oca-chart-header span');
              if (heading && heading.childElementCount === 0 && heading.firstChild && heading.firstChild.nodeType === 3 && ((heading.dataset && heading.dataset.ocaBaseTh) || /^\d+\.\s+/.test(String(heading.textContent || '').trim()))) {
                applyHeadingNum(heading, heading.firstChild, '');
              } else {
                const directH = viewEl.querySelector('h2, h3');
                if (directH) {
                  for (const node of Array.from(directH.childNodes)) {
                    if (node.nodeType === 3 && ((directH.dataset && directH.dataset.ocaBaseTh && node.nodeValue && node.nodeValue.trim()) || /^\s*\d+\.\s+/.test(node.nodeValue || ''))) {
                      const lead = (node.previousSibling && node.previousSibling.nodeType === 1) ? ' ' : '';
                      applyHeadingNum(directH, node, lead);
                      break;
                    }
                  }
                }
              }
            }
          }
          num += 1;
        });
      });
      if (typeof global.syncReportHubModuleCount === 'function') global.syncReportHubModuleCount();
    }
    // [v791/v796] Option 2 Hybrid Unified OCA Action Button Standard (Icon+Label headers, Icon-Only 32x32 table rows)
    function ocaStandardizeActionButtons(root) {
      const scope = root && root.querySelectorAll ? root : document.getElementById('oca-app-root') || document;
      const stripConflictingInline = (btn) => {
        if (!btn || !btn.style) return;
        btn.classList.remove('oca-btn-mgmt-add');
        btn.style.removeProperty('background');
        btn.style.removeProperty('background-color');
        btn.style.removeProperty('border');
        btn.style.removeProperty('border-color');
        btn.style.removeProperty('color');
        btn.style.removeProperty('border-radius');
        btn.querySelectorAll('span:not([class*="badge"]), i').forEach((ch) => {
          if (!ch.style) return;
          ch.style.removeProperty('background');
          ch.style.removeProperty('background-color');
          ch.style.removeProperty('color');
        });
      };
      scope.querySelectorAll('button').forEach((btn) => {
        if (btn.dataset && btn.dataset.stdDone === '1') return;
        if (btn.closest('.oca-sidebar') || btn.classList.contains('oca-menu-item-btn') || btn.classList.contains('oca-sub-item-btn') || btn.getAttribute('role') === 'tab' || btn.hasAttribute('data-std-skip')) return;
        const txt = String(btn.textContent || '').replace(/\s+/g, ' ').trim();
        if (!txt) return;
        const inRow = Boolean(btn.closest('tbody td'));
        const setIconOnly = (cls, iconCls, tip) => {
          stripConflictingInline(btn);
          btn.classList.add(cls, 'oca-btn-std-icon');
          if (!btn.title) btn.title = tip;
          if (!btn.getAttribute('aria-label')) btn.setAttribute('aria-label', tip);
          btn.innerHTML = `<i class="${iconCls}"></i>`;
          if (btn.dataset) btn.dataset.stdDone = '1';
        };
        const ensureHeaderIcon = (cls, iconCls) => {
          stripConflictingInline(btn);
          btn.classList.add(cls);
          if (!btn.querySelector('i, svg')) {
            const ic = document.createElement('i');
            ic.className = iconCls;
            ic.style.marginRight = '6px';
            btn.insertBefore(ic, btn.firstChild);
          }
          if (btn.dataset) btn.dataset.stdDone = '1';
        };
        const applyStdClass = (cls) => {
          stripConflictingInline(btn);
          btn.classList.add(cls);
          if (btn.dataset) btn.dataset.stdDone = '1';
        };
        if (inRow && txt.length <= 16 && btn.querySelectorAll('span, div').length === 0) {
          if (/^(แก้ไข|Edit|编辑)$/i.test(txt)) return setIconOnly('oca-btn-std-edit', 'fa-solid fa-pen-to-square', txt);
          if (/^(ลบ|Delete|删除)$/i.test(txt)) return setIconOnly('oca-btn-std-danger', 'fa-solid fa-trash-can', txt);
          if (/^(พิมพ์|พิมพ์\s*A5|พิมพ์ใบเสร็จ|Print|打印)$/i.test(txt)) return setIconOnly('oca-btn-std-print', 'fa-solid fa-print', txt);
          if (/^(ดู|ดูรายละเอียด|View|查看)$/i.test(txt)) return setIconOnly('oca-btn-std-neutral', 'fa-solid fa-eye', txt);
          if (/^(อนุมัติ|Approve|批准)$/i.test(txt)) return setIconOnly('oca-btn-std-save', 'fa-solid fa-check', txt);
          if (/^(ปฏิเสธ|Reject|拒绝)$/i.test(txt)) return setIconOnly('oca-btn-std-danger', 'fa-solid fa-xmark', txt);
        } else if (!inRow) {
          const inModal = Boolean(btn.closest('.oca-custom-modal-backdrop, .oca-modal-overlay'));
          if (/^(พิมพ์\s*A4|พิมพ์\s*A5|พิมพ์หัวเข็ม|พิมพ์ใบเสร็จ|พิมพ์ใบแจ้ง|พิมพ์รายชื่อ|พิมพ์รายงาน|พิมพ์บัตร|พิมพ์ใบปิดกะ|พิมพ์คู่มือ|พิมพ์ทั้งหมด|พิมพ์ทุกคอร์ส|สั่งพิมพ์|Print\s*A4|打印)/i.test(txt)) {
            return ensureHeaderIcon('oca-btn-std-print', 'fa-solid fa-print');
          }
          if (/^(ส่งออก\s*CSV|Export\s*CSV|ดาวน์โหลด\s*CSV|ส่งออก\s*Excel|导出\s*CSV)/i.test(txt)) {
            return ensureHeaderIcon('oca-btn-std-csv', 'fa-solid fa-file-csv');
          }
          if (/^(\+\s*เพิ่ม|เพิ่ม|สร้างใหม่|Add\b|新增|添加)/i.test(txt) && txt.length <= 28) {
            return ensureHeaderIcon('oca-btn-std-add', 'fa-solid fa-plus');
          }
          if (/^(อนุมัติ|ยืนยัน|บันทึก|Approve|Confirm|Save)/i.test(txt) && txt.length <= 28) {
            return applyStdClass('oca-btn-std-save');
          }
          if (/^(ปฏิเสธ|ยืนยันลบ|ลบรายการ|ล็อกปิดรับ|ยกเลิกใบเสร็จ|ดรอป|Reject|Confirm Delete|Void)/i.test(txt) && txt.length <= 28) {
            return applyStdClass('oca-btn-std-danger');
          }
          if (/^(แก้ไข|Edit|编辑)/i.test(txt) && txt.length <= 20) {
            return ensureHeaderIcon('oca-btn-std-edit', 'fa-solid fa-pen-to-square');
          }
          if (inModal && txt.length <= 20 && !/^[✕×]$/.test(txt)) {
            if (/^(ยกเลิก|ปิด|ปิดหน้าต่าง|Cancel|Close|取消|关闭)$/i.test(txt)) {
              return applyStdClass('oca-btn-std-neutral');
            }
          }
          if (/^(รีเฟรช|ดูสำเนาบัตร|Refresh|View ID)/i.test(txt) && txt.length <= 24) {
            return applyStdClass('oca-btn-std-neutral');
          }
        }
      });
    }
    global.ocaStandardizeActionButtons = ocaStandardizeActionButtons;
    global.ocaRunUiConsistencyAudit = function () {
      const vw = window.innerWidth || document.documentElement.clientWidth || 1440;
      const viewportTier = vw <= 640 ? 'mobile' : (vw <= 1024 ? 'tablet' : 'desktop');
      const duplicateIcons = [];
      const duplicateActionBars = [];
      const overflowModals = [];
      const lowContrastItems = [];
      const untranslatedThaiNodes = [];
      const seenBars = new Set();
      const parseRgb = (s) => {
        const m = String(s || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
        return m ? { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) } : null;
      };
      const relLum = (c) => {
        const f = (v) => { const n = v / 255; return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4); };
        return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
      };
      const getEffectiveBg = (el) => {
        let cur = el;
        while (cur && cur.nodeType === 1) {
          const c = parseRgb(window.getComputedStyle(cur).backgroundColor);
          if (c && c.a >= 0.85) return c;
          cur = cur.parentElement;
        }
        return { r: 255, g: 255, b: 255, a: 1 };
      };
      const activeLang = String(global._currentSystemLang || document.documentElement.lang || 'th').toLowerCase().slice(0, 2);
      document.querySelectorAll('button').forEach((btn) => {
        if (!btn || btn.offsetParent === null) return;
        const isNavOrDrop = btn.closest('.oca-sidebar') || btn.classList.contains('oca-sidebar-cat-btn') || btn.classList.contains('oca-has-subcat') || btn.classList.contains('oca-menu-item-btn');
        if (!isNavOrDrop) {
          const icons = Array.from(btn.querySelectorAll('i[class*="fa-"], svg')).filter((el) => {
            const c = String(el.className || '');
            return !c.includes('fa-chevron-') && !c.includes('fa-caret-') && !c.includes('fa-angle-');
          });
          if (icons.length > 1) {
            duplicateIcons.push({ id: btn.id || '', text: String(btn.textContent || '').trim().slice(0, 40), iconCount: icons.length });
          }
        }
        const parent = btn.parentElement;
        if (parent && !seenBars.has(parent)) {
          seenBars.add(parent);
          const visCsv = Array.from(parent.querySelectorAll(':scope > button.oca-btn-std-csv')).filter((b) => b.offsetParent !== null);
          const visPrint = Array.from(parent.querySelectorAll(':scope > button.oca-btn-print')).filter((b) => b.offsetParent !== null);
          if (visCsv.length > 1) duplicateActionBars.push({ type: 'csv', count: visCsv.length, parentId: parent.id || parent.className || '' });
          if (visPrint.length > 1) duplicateActionBars.push({ type: 'print', count: visPrint.length, parentId: parent.id || parent.className || '' });
        }
      });
      document.querySelectorAll('.oca-custom-modal-backdrop > div, [id^="modal"]').forEach((m) => {
        if (!m || m.offsetParent === null) return;
        const cs = window.getComputedStyle(m);
        if (cs.display === 'none' || cs.visibility === 'hidden') return;
        const rect = m.getBoundingClientRect();
        if (rect.width > 0 && (rect.right > vw + 2 || rect.left < -2)) {
          overflowModals.push({ id: m.id || '', left: Math.round(rect.left), right: Math.round(rect.right), vw });
        }
      });
      document.querySelectorAll('button, h1, h2, h3, label').forEach((el) => {
        if (!el || el.offsetParent === null) return;
        const txt = String(el.textContent || '').replace(/\s+/g, ' ').trim();
        if (!txt) return;
        if (lowContrastItems.length < 15) {
          const cs = window.getComputedStyle(el);
          const fg = parseRgb(cs.color);
          const bg = getEffectiveBg(el);
          if (fg && bg) {
            const l1 = relLum(fg), l2 = relLum(bg);
            const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
            if (ratio < 4.5 && !String(cs.backgroundImage || '').includes('gradient')) {
              lowContrastItems.push({ tag: el.tagName.toLowerCase(), id: el.id || '', text: txt.slice(0, 32), ratio: Number(ratio.toFixed(2)) });
            }
          }
        }
        if ((activeLang === 'en' || activeLang === 'zh') && untranslatedThaiNodes.length < 15 && !el.closest('tbody td') && /[\u0E00-\u0E7F]/.test(txt)) {
          untranslatedThaiNodes.push({ tag: el.tagName.toLowerCase(), id: el.id || '', text: txt.slice(0, 40) });
        }
      });
      const untranslatedChartLabels = [];
      if ((activeLang === 'en' || activeLang === 'zh') && global.Chart && global.Chart.instances) {
        const instList = Array.isArray(global.Chart.instances) ? global.Chart.instances : Object.values(global.Chart.instances);
        instList.forEach((ch) => {
          if (!ch || !ch.data) return;
          const lbls = Array.isArray(ch.data.labels) ? ch.data.labels : [];
          lbls.forEach((lb) => { if (untranslatedChartLabels.length < 15 && /[\u0E00-\u0E7F]/.test(String(lb || ''))) untranslatedChartLabels.push({ kind: 'axis', text: String(lb).slice(0, 40) }); });
          const dss = Array.isArray(ch.data.datasets) ? ch.data.datasets : [];
          dss.forEach((ds) => { if (untranslatedChartLabels.length < 15 && /[\u0E00-\u0E7F]/.test(String(ds && ds.label || ''))) untranslatedChartLabels.push({ kind: 'legend', text: String(ds.label).slice(0, 40) }); });
        });
      }
      const untranslatedControlItems = [];
      const buttonChildViolations = [];
      document.querySelectorAll('button span, button i').forEach((ch) => {
        if (!ch || ch.offsetParent === null || buttonChildViolations.length >= 20) return;
        const pBtn = ch.closest('button');
        if (!pBtn || pBtn.closest('.oca-sidebar') || pBtn.classList.contains('oca-menu-item-btn') || pBtn.classList.contains('oca-sub-item-btn') || pBtn.classList.contains('oca-kiosk-choice-card') || pBtn.classList.contains('oca-print-preset-card')) return;
        if (ch.matches('[class*="badge"], .oca-nav-badge, .oca-cat-chevron, .oca-subcat-chevron')) return;
        const chTxt = String(ch.textContent || '').trim();
        const chCs = window.getComputedStyle(ch);
        const childBg = parseRgb(chCs.backgroundColor);
        const btnBg = getEffectiveBg(pBtn);
        if (childBg && childBg.a >= 0.15 && (Math.abs(childBg.r - btnBg.r) + Math.abs(childBg.g - btnBg.g) + Math.abs(childBg.b - btnBg.b) > 18)) {
          buttonChildViolations.push({ kind: 'stray-bg', btnId: pBtn.id || '', text: String(pBtn.textContent || '').trim().slice(0, 32), childBg: chCs.backgroundColor, btnBg: `rgb(${btnBg.r}, ${btnBg.g}, ${btnBg.b})` });
        }
        if (chTxt || ch.tagName === 'I') {
          const fg = parseRgb(chCs.color);
          const effBg = getEffectiveBg(ch);
          if (fg && effBg && !String(chCs.backgroundImage || '').includes('gradient')) {
            const l1 = relLum(fg), l2 = relLum(effBg);
            const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
            if (ratio < 4.5) {
              buttonChildViolations.push({ kind: 'low-contrast', btnId: pBtn.id || '', text: String(pBtn.textContent || '').trim().slice(0, 32), ratio: Number(ratio.toFixed(2)) });
            }
          }
        }
      });
      if (activeLang === 'en' || activeLang === 'zh') {
        document.querySelectorAll('select').forEach((sel) => {
          if (!sel || sel.offsetParent === null || sel.closest('[data-i18n-locked]')) return;
          sel.querySelectorAll('optgroup[label]').forEach((og) => {
            const lb = String(og.getAttribute('label') || '');
            if (untranslatedControlItems.length < 15 && /[\u0E00-\u0E7F]/.test(lb)) untranslatedControlItems.push({ kind: 'optgroup', id: sel.id || '', text: lb.slice(0, 40) });
          });
          Array.from(sel.options || []).forEach((opt) => {
            if (untranslatedControlItems.length >= 15) return;
            if (sel.id === 'selModalRosterCourse' && opt.value && opt.value !== '__ALL_TERM__') return;
            const ot = String(opt.textContent || '').trim();
            if (/[\u0E00-\u0E7F]/.test(ot)) untranslatedControlItems.push({ kind: 'option', id: sel.id || '', text: ot.slice(0, 40) });
          });
        });
        document.querySelectorAll('[placeholder], [title]').forEach((el) => {
          if (!el || el.offsetParent === null || el.closest('[data-i18n-locked]') || untranslatedControlItems.length >= 15) return;
          ['placeholder', 'title'].forEach((attr) => {
            const av = el.getAttribute(attr);
            if (av && untranslatedControlItems.length < 15 && /[\u0E00-\u0E7F]/.test(av)) untranslatedControlItems.push({ kind: attr, id: el.id || '', text: av.slice(0, 40) });
          });
        });
      }
      const overflowPx = Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const ok = duplicateIcons.length === 0 && duplicateActionBars.length === 0 && overflowPx === 0 && overflowModals.length === 0 && lowContrastItems.length === 0 && buttonChildViolations.length === 0 && untranslatedThaiNodes.length === 0 && untranslatedChartLabels.length === 0 && untranslatedControlItems.length === 0;
      return { ok, viewportTier, overflowPx, duplicateIcons, duplicateActionBars, overflowModals, lowContrastItems, buttonChildViolations, untranslatedThaiNodes, untranslatedChartLabels, untranslatedControlItems };
    };
    global.ocaSyncAllChartsLanguage = function (langOverride) {
      const l = String(langOverride || global._currentSystemLang || document.documentElement.lang || 'th').toLowerCase().slice(0, 2);
      const tr = (th, en, zh) => (l === 'zh' ? zh : (l === 'en' ? en : th));
      const dsMap = [
        ['กลับมาเรียนต่อ', 'Returning (students)', '续报人数（人）', 'กลับมาเรียนต่อ (คน)'],
        ['ยังไม่ลงเทอมถัดไป', 'Not Enrolled (students)', '未续报人数（人）', 'ยังไม่ลงเทอมถัดไป (คน)'],
        ['อัตราเรียนต่อ', 'Retention Rate (%)', '续报率（%）', 'อัตราเรียนต่อ (%)'],
        ['Returning (students)', 'Returning (students)', '续报人数（人）', 'กลับมาเรียนต่อ (คน)'],
        ['Not Enrolled (students)', 'Not Enrolled (students)', '未续报人数（人）', 'ยังไม่ลงเทอมถัดไป (คน)'],
        ['Retention Rate (%)', 'Retention Rate (%)', '续报率（%）', 'อัตราเรียนต่อ (%)'],
        ['续报人数', 'Returning (students)', '续报人数（人）', 'กลับมาเรียนต่อ (คน)'],
        ['未续报人数', 'Not Enrolled (students)', '未续报人数（人）', 'ยังไม่ลงเทอมถัดไป (คน)'],
        ['续报率', 'Retention Rate (%)', '续报率（%）', 'อัตราเรียนต่อ (%)'],
        ['น.ศ. OCA', 'OCA Students', '本校学员', 'น.ศ. OCA'],
        ['OCA Students', 'OCA Students', '本校学员', 'น.ศ. OCA'],
        ['本校学员', 'OCA Students', '本校学员', 'น.ศ. OCA'],
        ['บุคคลภายนอก', 'External', '校外考生', 'บุคคลภายนอก'],
        ['External', 'External', '校外考生', 'บุคคลภายนอก'],
        ['校外考生', 'External', '校外考生', 'บุคคลภายนอก'],
        ['ผู้สมัคร (คน)', 'Applicants', '报名人数（人）', 'ผู้สมัคร (คน)'],
        ['Applicants', 'Applicants', '报名人数（人）', 'ผู้สมัคร (คน)'],
        ['报名人数', 'Applicants', '报名人数（人）', 'ผู้สมัคร (คน)']
      ];
      if (!global.Chart || !global.Chart.instances) return;
      const TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
      const EN_M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const ZH_M = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
      const instList = Array.isArray(global.Chart.instances) ? global.Chart.instances : Object.values(global.Chart.instances);
      instList.forEach((ch) => {
        if (!ch || !ch.data) return;
        let changed = false;
        if (Array.isArray(ch.data.labels)) {
          ch.data.labels = ch.data.labels.map((lb) => {
            const s = String(lb || '').trim();
            const mIdx = TH_M.indexOf(s) >= 0 ? TH_M.indexOf(s) : (EN_M.indexOf(s) >= 0 ? EN_M.indexOf(s) : ZH_M.indexOf(s));
            if (mIdx >= 0) { const nextM = tr(TH_M[mIdx], EN_M[mIdx], ZH_M[mIdx]); if (nextM !== lb) changed = true; return nextM; }
            const m = s.match(/(?:เทอม|Term|第)\s*(\d+)\s*(?:学期)?\s*[（(]\s*(?:เทียบ|vs|对比)\s*([^)）]+)[)）]/i);
            if (m) { changed = true; return tr(`เทอม ${m[1]} (เทียบ ${m[2].trim()})`, `Term ${m[1]} (vs ${m[2].trim()})`, `第${m[1]}学期（对比 ${m[2].trim()}）`); }
            return lb;
          });
        }
        if (Array.isArray(ch.data.datasets)) {
          ch.data.datasets.forEach((ds) => {
            if (!ds || !ds.label) return;
            const s = String(ds.label);
            for (const row of dsMap) {
              if (s.includes(row[0])) { const next = tr(row[3], row[1], row[2]); if (next !== ds.label) { ds.label = next; changed = true; } break; }
            }
          });
        }
        if (changed && typeof ch.update === 'function') { try { ch.update('none'); } catch (_) {} }
      });
      if (global.OcaFinanceReportBuilder && typeof global.OcaFinanceReportBuilder.updateDashModalityUnitNote === 'function') {
        try { global.OcaFinanceReportBuilder.updateDashModalityUnitNote(); } catch (_) {}
      }
      if (global.OcaFinanceReportBuilder && typeof global.OcaFinanceReportBuilder.renderClassroomColumnPicker === 'function') {
        try { global.OcaFinanceReportBuilder.renderClassroomColumnPicker(); } catch (_) {}
      }
      setTimeout(() => { try { ocaRenumberVisibleSidebarSubmenus(); } catch (_) {} }, 150);
    };
    if (typeof global.setSystemLanguage === 'function' && !global.setSystemLanguage.__ocaChartLangWrapped) {
      const _origSetLang = global.setSystemLanguage;
      const _wrapSetLang = function (lang) {
        const res = _origSetLang.apply(this, arguments);
        setTimeout(() => { try { global.ocaSyncAllChartsLanguage(lang); } catch (_) {} }, 120);
        return res;
      };
      _wrapSetLang.__ocaChartLangWrapped = true;
      global.setSystemLanguage = _wrapSetLang;
    }
    if (typeof MutationObserver === 'function' && !document.documentElement.__ocaChartLangObs) {
      document.documentElement.__ocaChartLangObs = true;
      new MutationObserver(() => { try { global.ocaSyncAllChartsLanguage(); } catch (_) {} }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }
    global.ocaRenumberVisibleSidebarSubmenus = ocaRenumberVisibleSidebarSubmenus;
    if (typeof global.navigateToReportSubTab === 'function' && !global.navigateToReportSubTab.__ocaV791NumSyncWrapped) {
      const _origNavRep = global.navigateToReportSubTab;
      const _wrapNavRep = function () {
        const r = _origNavRep.apply(this, arguments);
        setTimeout(() => { ocaRenumberVisibleSidebarSubmenus(); ocaStandardizeActionButtons(); }, 180);
        return r;
      };
      _wrapNavRep.__ocaV791NumSyncWrapped = true;
      global.navigateToReportSubTab = _wrapNavRep;
    }
    let _stdBtnObsTimer = null;
    const _appRootObs = document.getElementById('oca-app-root');
    if (_appRootObs && typeof MutationObserver === 'function' && !_appRootObs.__ocaStdBtnObsAttached) {
      _appRootObs.__ocaStdBtnObsAttached = true;
      const _obs = new MutationObserver(() => {
        if (_stdBtnObsTimer) clearTimeout(_stdBtnObsTimer);
        _stdBtnObsTimer = setTimeout(() => { try { ocaStandardizeActionButtons(); } catch (_) {} }, 220);
      });
      _obs.observe(_appRootObs, { childList: true, subtree: true });
    }
    function ocaBindSilentAutoSaveSettings() {
      const bindDebounced = (containerId, selector, fn) => {
        const box = document.getElementById(containerId);
        if (!box || box.__ocaSilentAutoBound) return;
        box.__ocaSilentAutoBound = true;
        let tmr = null;
        box.addEventListener('change', (ev) => {
          if (!ev.target || !ev.target.matches(selector)) return;
          if (tmr) clearTimeout(tmr);
          tmr = setTimeout(() => { try { fn(); } catch (_) {} }, 450);
        });
      };
      bindDebounced('cardTermOpeningClosingDates', 'input[type="date"]', () => {
        if (typeof global.saveTermOpeningDatesFromUI === 'function') global.saveTermOpeningDatesFromUI();
      });
      bindDebounced('subviewSettingsSlipEmail', '#inpSlipGuardBankName, #inpSlipGuardAccName, #inpSlipGuardAccNo, #inpSlipGuardMaxAgeDays, #selSlipGuardBankApiProvider, #chkSlipGuardStrictCrc16, #chkSlipGuardAutoBlacklist', () => {
        if (global.OcaEmailAdmin && typeof global.OcaEmailAdmin.saveSlipGuardSettingsFromUi === 'function') {
          global.OcaEmailAdmin.saveSlipGuardSettingsFromUi();
        }
      });
      const idleSel = document.getElementById('selSettingsIdleTimeout');
      if (idleSel && !idleSel.__ocaSilentIdleBound) {
        idleSel.__ocaSilentIdleBound = true;
        idleSel.addEventListener('change', () => {
          if (global.OcaEmailAdmin && typeof global.OcaEmailAdmin.handleSaveIdleTimeoutFromUi === 'function') {
            global.OcaEmailAdmin.handleSaveIdleTimeoutFromUi();
          }
        });
      }
    }
    global.ocaBindSilentAutoSaveSettings = ocaBindSilentAutoSaveSettings;
    setTimeout(() => { ocaStandardizeActionButtons(); ocaBindSilentAutoSaveSettings(); }, 900);
    if (typeof global.applyRolePermissions === 'function' && !global.applyRolePermissions.__ocaV772Wrapped) {
      const _origRbac = global.applyRolePermissions;
      const _wrapRbac = function () {
        const r = _origRbac.apply(this, arguments);
        setTimeout(ocaRenumberVisibleSidebarSubmenus, 120);
        return r;
      };
      _wrapRbac.__ocaV772Wrapped = true;
      global.applyRolePermissions = _wrapRbac;
    }
    if (typeof global.switchSystemLanguage === 'function' && !global.switchSystemLanguage.__ocaV772Wrapped) {
      const _origLang = global.switchSystemLanguage;
      const _wrapLang = function () {
        const r = _origLang.apply(this, arguments);
        setTimeout(ocaRenumberVisibleSidebarSubmenus, 120);
        return r;
      };
      _wrapLang.__ocaV772Wrapped = true;
      global.switchSystemLanguage = _wrapLang;
    }
    if (typeof global.addEventListener === 'function' && !global.__ocaV850RenumberLangBound) {
      global.__ocaV850RenumberLangBound = true;
      global.addEventListener('oca-system-language-changed', () => {
        setTimeout(ocaRenumberVisibleSidebarSubmenus, 100);
      });
    }
    async function ocaApply5TermConfigsForActiveTerm(yearBE, termNo) {
      if (typeof _supabase === 'undefined' || !_supabase) return;
      const yr = String(yearBE || '2570').trim();
      const t = Number(termNo || 1);
      if (!/^\d{4}$/.test(yr) || t < 1 || t > 5) return;
      try {
        const { data, error } = await _supabase
          .from('fee_settings')
          .select('key, name, amount, mode, start_date, end_date')
          .or(`key.in.(term_fee_win_${yr}_${t},term_enroll_win_${yr}_${t},online_enroll_schedule,online_enroll_schedule_new),key.like.round_open_date_${yr}_${t}_%,key.like.course_terms_${yr}_%`);
        if (error || !Array.isArray(data)) return;
        const byKey = {};
        const roundRows = [];
        let courseRuleCount = 0;
        data.forEach(r => {
          if (!r || !r.key) return;
          byKey[r.key] = r;
          if (r.key.startsWith(`round_open_date_${yr}_${t}_`)) roundRows.push(r);
          if (r.key.startsWith(`course_terms_${yr}_`)) {
            const code = r.key.replace(`course_terms_${yr}_`, '').trim().toUpperCase();
            if (code) {
              _ocaCourseTermsCache[`${yr}_${code}`] = String(r.name || '').split(',').map(x => Number(x.trim())).filter(n => n >= 1 && n <= 5);
              courseRuleCount += 1;
            }
          }
        });
        const activated = [];
        const nowIso = new Date().toISOString();
        const feeWin = byKey[`term_fee_win_${yr}_${t}`];
        const feeRec = (feeWin && feeWin.name)
          ? (() => { const p = String(feeWin.name).split('|'); return { dStart: p[0] || '', dEnd: p[1] || '', pStart: p[2] || '', pEnd: p[3] || '' }; })()
          : { dStart: '', dEnd: '', pStart: '', pEnd: '' };
        if (feeWin) _ocaTermFeeWinsCache[feeWin.key] = feeRec;
        const { error: fwErr } = await _syncDiscountAndPenaltyLiveRows(feeRec);
        if (!fwErr) activated.push('ช่วงส่วนลด/ค่าปรับ');
        const enrWin = byKey[`term_enroll_win_${yr}_${t}`];
        const enrP = (enrWin && enrWin.name) ? String(enrWin.name).split('|') : ['', '', '', ''];
        const enrRec = { rS: enrP[0] || '', rE: enrP[1] || '', nS: enrP[2] || '', nE: enrP[3] || '' };
        _ocaEnroll5Cache[`term_enroll_win_${yr}_${t}`] = enrRec;
        const curRet = byKey.online_enroll_schedule || {};
        const gRet = String(curRet.mode || 'SCHEDULED').split('|')[0];
        const retMode = (gRet === 'SCHEDULED' && (enrRec.rS || enrRec.rE)) ? 'SCHEDULED|00:00|00:00' : gRet;
        const retNotice = _buildCentralizedEnrollNotice('ret', yr, t, retMode, enrRec.rS, enrRec.rE);
        const curNew = byKey.online_enroll_schedule_new || {};
        const gNew = String(curNew.mode || 'SCHEDULED').split('|')[0];
        const newMode = (gNew === 'SCHEDULED' && (enrRec.nS || enrRec.nE)) ? 'SCHEDULED|00:00|00:00' : gNew;
        const newNotice = _buildCentralizedEnrollNotice('new', yr, t, newMode, enrRec.nS, enrRec.nE);
        const upRows = [
          { key: 'online_enroll_schedule', name: retNotice, mode: retMode, start_date: enrRec.rS || null, end_date: enrRec.rE || null, amount: 0, updated_at: nowIso },
          { key: 'online_enroll_schedule_new', name: newNotice, mode: newMode, start_date: enrRec.nS || null, end_date: enrRec.nE || null, amount: 0, updated_at: nowIso }
        ];
        const retCachedObj = { mode: retMode, startDate: enrRec.rS || '', endDate: enrRec.rE || '', noticeMsg: retNotice };
        const { error: enErr } = await _supabase.from('fee_settings').upsert(upRows, { onConflict: 'key' });
        if (!enErr) {
          global.CACHED_ONLINE_ENROLL_SCHEDULE = retCachedObj;
          try { localStorage.setItem('oca_online_enroll_schedule', JSON.stringify(retCachedObj)); } catch (_) {}
          global.broadcastOcaDataSync?.('fee_settings', 'UPDATE', { key: 'online_enroll_schedule' });
          activated.push('วันเปิด-ปิดรับสมัครออนไลน์');
        }
        global._ocaRoundOpenDatesMap = global._ocaRoundOpenDatesMap || {};
        const configuredSids = new Set();
        const liveRows = [];
        roundRows.forEach(r => {
          const sid = r.key.replace(`round_open_date_${yr}_${t}_`, '');
          configuredSids.add(sid);
          const iso = _ocaThaiOrIsoToIso(r.start_date || r.name || '');
          const thaiText = iso ? _ocaIsoToThaiShort(iso) : '';
          _ocaRoundOpen5Cache[r.key] = iso;
          if (thaiText) {
            global._ocaRoundOpenDatesMap[`${yr}_${t}_${sid}`] = thaiText;
            global._ocaRoundOpenDatesMap[sid] = thaiText;
            global._ocaRoundOpenDatesMap[`t${t}_${sid}`] = thaiText;
          } else {
            delete global._ocaRoundOpenDatesMap[sid];
            delete global._ocaRoundOpenDatesMap[`t${t}_${sid}`];
          }
          liveRows.push({ key: `round_open_date_${sid}`.slice(0, 95), name: thaiText, start_date: iso || null, amount: 0, mode: 'always', updated_at: nowIso });
          liveRows.push({ key: `round_open_date_t${t}_${sid}`.slice(0, 95), name: thaiText, start_date: iso || null, amount: 0, mode: 'always', updated_at: nowIso });
        });
        const allScheds = Array.isArray(global.cachedSchedulesList) ? global.cachedSchedulesList : [];
        allScheds.forEach(s => {
          const sid = String((s && s.id) || '').trim();
          if (!sid || configuredSids.has(sid)) return;
          delete global._ocaRoundOpenDatesMap[sid];
          delete global._ocaRoundOpenDatesMap[`t${t}_${sid}`];
          liveRows.push({ key: `round_open_date_${sid}`.slice(0, 95), name: '', start_date: null, amount: 0, mode: 'always', updated_at: nowIso });
          liveRows.push({ key: `round_open_date_t${t}_${sid}`.slice(0, 95), name: '', start_date: null, amount: 0, mode: 'always', updated_at: nowIso });
        });
        try { localStorage.setItem('oca_round_open_dates_v1', JSON.stringify(global._ocaRoundOpenDatesMap)); } catch (_) {}
        if (liveRows.length > 0) {
          const { error: roErr } = await _supabase.from('fee_settings').upsert(liveRows, { onConflict: 'key' });
          if (!roErr) activated.push('วันเปิดเรียนรายรอบใบเสร็จ');
        }
        if (courseRuleCount > 0) activated.push('ผังคอร์สเปิดสอนประจำเทอม');
        if (typeof global.renderGroupedReceiptCourses === 'function' && Array.isArray(global.receiptCoursesList)) {
          global.renderGroupedReceiptCourses(global.receiptCoursesList, document.getElementById('inpRcptCourseSearch')?.value || '');
        }
        _syncAllCentralYearBadges(yr);
        const roHead = document.getElementById('trRoundOpen5Head');
        if (roHead) {
          const ths = [1, 2, 3, 4, 5].map(tn => `<th style="text-align:center;">เทอม ${tn}${String(tn) === String(t) ? ' <span class="oca-term-live-badge" style="font-size:9.5px; padding:1px 5px;">LIVE</span>' : ''}</th>`).join('');
          roHead.innerHTML = `<th style="text-align:left;">รอบเวลาเรียน (ยุบรอบที่ตรงกัน)</th><th style="text-align:center;">วันเปิดเรียน (เทอม ${t} <span class="oca-term-live-badge" style="font-size:9px; padding:1px 5px;">LIVE</span>)</th>${ths}<th style="text-align:center;">ทุกเทอม</th>`;
        }
        ocaInvalidateFeeSettingsCache(`course_terms_${yr}`);
        ocaInvalidateFeeSettingsCache(`term_fee_win_${yr}`);
        ocaInvalidateFeeSettingsCache(`enroll5_${yr}`);
        ocaInvalidateFeeSettingsCache(`round_open5_${yr}`);
        ocaInvalidateFeeSettingsCache(`sched_terms_${yr}`);
        await Promise.all([
          _loadCourseTermsForYear(yr),
          _loadTermFeeWindowsForYear(yr),
          _loadEnroll5ForYear(yr),
          _loadRoundOpen5ForYear(yr),
          _loadSchedTermsForYear(yr)
        ]);
        ocaUpdateFeesReadOnlyTermBanner();
        _renderCourseTermMatrixRows();
        _renderTermFeeWindowTable();
        _renderEnroll5Table();
        _renderRoundOpen5Table();
        global.broadcastOcaDataSync?.('fee_settings', 'UPDATE', { key: 'active_academic_term' });
        if (activated.length > 0) {
          global.showToast?.(`ซิงก์ตั้งค่าล่วงหน้า เทอม ${t}/${yr} อัตโนมัติ`, activated.join(', '), 'success');
        }
      } catch (err) {
        console.warn('[ocaApply5TermConfigsForActiveTerm]', err && err.message ? err.message : err);
        global.showToast?.('ซิงก์ตั้งค่าล่วงหน้าไม่สมบูรณ์', (err && err.message) ? err.message : String(err), 'warning');
      }
    }
    global.ocaApply5TermConfigsForActiveTerm = ocaApply5TermConfigsForActiveTerm;

    if (typeof global.renderGroupedReceiptCourses === 'function' && !global.renderGroupedReceiptCourses.__ocaCourseTermsWrapped) {
      const _origRenderRcptCourses = global.renderGroupedReceiptCourses;
      const _wrapRenderRcptCourses = function (courses, filterText) {
        if (!Array.isArray(courses)) return _origRenderRcptCourses.apply(this, arguments);
        const act = ocaResolveAuthoritativeActiveTerm();
        const yr = document.getElementById('selRcptYear')?.value || act.yearBE;
        const t = document.getElementById('selRcptTerm')?.value || act.term;
        const curSel = document.getElementById('selRcptCourse')?.value || '';
        const filtered = courses.filter(c => (curSel && String(c.id || c.code) === String(curSel)) || ocaIsCourseOpenInTerm(c, yr, t));
        return _origRenderRcptCourses.call(this, filtered, filterText);
      };
      _wrapRenderRcptCourses.__ocaCourseTermsWrapped = true;
      global.renderGroupedReceiptCourses = _wrapRenderRcptCourses;
    }

    if (typeof global.saveActiveGlobalTermSetting === 'function' && !global.saveActiveGlobalTermSetting.__oca5TermSyncWrapped) {
      const _origSaveActiveTerm = global.saveActiveGlobalTermSetting;
      const _wrapSaveActiveTerm = async function () {
        const res = await _origSaveActiveTerm.apply(this, arguments);
        const yr = document.getElementById('selActiveGlobalYearBE')?.value;
        const t = document.getElementById('selActiveGlobalTerm')?.value;
        if (yr && t) await ocaApply5TermConfigsForActiveTerm(yr, t);
        return res;
      };
      _wrapSaveActiveTerm.__oca5TermSyncWrapped = true;
      global.saveActiveGlobalTermSetting = _wrapSaveActiveTerm;
    }

    const _bootYr = ocaResolveAuthoritativeActiveTerm().yearBE;
    _loadCourseTermsForYear(_bootYr).then(() => {
      if (typeof global.renderGroupedReceiptCourses === 'function' && Array.isArray(global.receiptCoursesList)) {
        global.renderGroupedReceiptCourses(global.receiptCoursesList, document.getElementById('inpRcptCourseSearch')?.value || '');
      }
    });
    _loadSchedTermsForYear(_bootYr).then(() => { _filterReceiptScheduleOptionsByTerm(); });

    setTimeout(() => { ocaMount5TermEnrollSchedule(); ocaMount5TermRoundOpenDates(); ocaMountHskExamLockShortcut(); _hideCheckerPill(); ocaMountTransferHubActionsTab(); ocaNormalizeStudentTerminologyUi(); ocaRenumberVisibleSidebarSubmenus(); }, 1350);
    setTimeout(() => { ocaNormalizeStudentTerminologyUi(); ocaRenumberVisibleSidebarSubmenus(); }, 3200);
    global.ocaMountCourseTermMatrix = ocaMountCourseTermMatrix;
    global.ocaMountRowBasedFeeSettings = ocaMountRowBasedFeeSettings;
    global.ocaMount5TermEnrollSchedule = ocaMount5TermEnrollSchedule;
    global.ocaMount5TermRoundOpenDates = ocaMount5TermRoundOpenDates;
    if (typeof global.switchCourseSubView === 'function' && !global.switchCourseSubView.__ocaV769Wrapped) {
      const _origSub = global.switchCourseSubView;
      const _wrapSub = function () {
        const r = _origSub.apply(this, arguments);
        setTimeout(() => { ocaMountCourseTermMatrix(); ocaMountRowBasedFeeSettings(); ocaMount5TermEnrollSchedule(); ocaMount5TermRoundOpenDates(); }, 220);
        return r;
      };
      _wrapSub.__ocaV769Wrapped = true;
      global.switchCourseSubView = _wrapSub;
    }
    setTimeout(() => { ocaMountCourseTermMatrix(); ocaMountRowBasedFeeSettings(); }, 1200);
  }

  let _ocaStaffRefreshWarnAt = 0;
  let _ocaStaffJwtRefreshInflight = null;
  async function ocaEnsureFreshStaffJwt(forceRefresh = false) {
    try {
      if (typeof _supabase === 'undefined' || !_supabase || !_supabase.auth || typeof _supabase.auth.refreshSession !== 'function') return false;
      const raw = sessionStorage.getItem('oca_staff_sb_auth');
      if (!raw) return false;
      let parsed = null;
      try { parsed = JSON.parse(raw); } catch (_) { parsed = null; }
      const expMs = Number(parsed && parsed.expires_at ? parsed.expires_at : 0) * 1000;
      const needsRefresh = Boolean(forceRefresh) || !expMs || Date.now() >= (expMs - 5 * 60 * 1000);
      if (!needsRefresh) return true;
      if (_ocaStaffJwtRefreshInflight) return await _ocaStaffJwtRefreshInflight;
      _ocaStaffJwtRefreshInflight = (async () => {
        try {
          const refArg = (parsed && parsed.refresh_token) ? { refresh_token: parsed.refresh_token } : undefined;
          const { data: refData, error: refErr } = await _supabase.auth.refreshSession(refArg);
          if (!refErr && refData && refData.session && refData.session.access_token) {
            sessionStorage.setItem('oca_staff_sb_auth', JSON.stringify({
              access_token: refData.session.access_token,
              refresh_token: refData.session.refresh_token || (parsed && parsed.refresh_token) || '',
              expires_at: refData.session.expires_at || 0
            }));
            return true;
          }
          console.warn('[ocaEnsureFreshStaffJwt] refresh failed:', refErr && refErr.message ? refErr.message : refErr);
          if (forceRefresh && Date.now() - _ocaStaffRefreshWarnAt > 30000) {
            _ocaStaffRefreshWarnAt = Date.now();
            global.showToast?.('เซสชันหมดอายุ', 'กรุณาออกจากระบบและเข้าสู่ระบบใหม่อีกครั้ง', 'warning');
          }
          return false;
        } catch (ex) {
          console.warn('[ocaEnsureFreshStaffJwt] exception:', ex && ex.message ? ex.message : ex);
          return false;
        } finally {
          _ocaStaffJwtRefreshInflight = null;
        }
      })();
      return await _ocaStaffJwtRefreshInflight;
    } catch (_) {
      return false;
    }
  }

  async function ocaInvokeEdgeWithStaffJwtRefresh(fnName, bodyObj, timeoutMs = 15000) {
    if (typeof _supabase === 'undefined' || !_supabase || !_supabase.functions) {
      return { data: null, error: new Error('Supabase client ยังไม่พร้อม') };
    }
    await ocaEnsureFreshStaffJwt(false);
    const runOnce = async () => {
      let timer = null;
      try {
        const invokeP = _supabase.functions.invoke(fnName, { body: bodyObj });
        const timeoutP = new Promise((_, rej) => {
          timer = setTimeout(() => rej(new Error(`Edge Function ${fnName} หมดเวลา (${Math.round(timeoutMs / 1000)} วินาที)`)), timeoutMs);
        });
        return await Promise.race([invokeP, timeoutP]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    };
    const first = await runOnce();
    const errText = String((first && first.error && (first.error.message || first.error.status || '')) || '');
    const statusCode = Number((first && first.error && (first.error.status || (first.error.context && first.error.context.status))) || 0);
    if (statusCode === 401 || statusCode === 403 || /\b(401|403)\b|unauthoriz|forbid|jwt/i.test(errText)) {
      const refreshed = await ocaEnsureFreshStaffJwt(true);
      if (refreshed) return await runOnce();
    }
    return first;
  }

  if (typeof document !== 'undefined' && !global._ocaStaffVisRefreshHooked) {
    global._ocaStaffVisRefreshHooked = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && sessionStorage.getItem('oca_staff_sb_auth')) {
        ocaEnsureFreshStaffJwt(false);
      }
    });
  }
  global.ocaEnsureFreshStaffJwt = ocaEnsureFreshStaffJwt;
  global.ocaInvokeEdgeWithStaffJwtRefresh = ocaInvokeEdgeWithStaffJwtRefresh;
  global.ocaSyncDashboardToActiveAcademicYear = ocaSyncDashboardToActiveAcademicYear;
  global.ocaApplyFinSlipsTermFilter = ocaApplyFinSlipsTermFilter;
  global.ocaCentralizeActiveTermAndFeesUi = ocaCentralizeActiveTermAndFeesUi;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        setTimeout(ocaInitV727Hooks, 900);
        setTimeout(() => ocaSyncDashboardToActiveAcademicYear(false), 2400);
      });
    } else {
      setTimeout(ocaInitV727Hooks, 900);
      setTimeout(() => ocaSyncDashboardToActiveAcademicYear(false), 2400);
    }
  }

  let _chRealtimeReloadTimer = null;
  function ocaHandleChainRealtimeFeeSettings(fk, isDeleteEv, activeFeeRow) {
    if (!fk) return false;
    const key = String(fk);
    if (key === 'active_academic_term') {
      if (typeof ocaSyncDashboardToActiveAcademicYear === 'function') ocaSyncDashboardToActiveAcademicYear(false);
      if (typeof global.mountAndRenderRetentionChartCards === 'function') {
        const yr = Number((activeFeeRow && String(activeFeeRow.name || '').split(':')[0]) || 0);
        if (yr >= 2560) global.mountAndRenderRetentionChartCards(yr);
      }
      if (document.getElementById('tabDashboard')?.classList.contains('active') && typeof global.loadDashData === 'function') {
        global.loadDashData();
      }
      if (typeof global.loadCoursesManager === 'function') global.loadCoursesManager(false, true);
      if (global.OcaCentralHub && typeof global.OcaCentralHub.load === 'function') global.OcaCentralHub.load(null, true).catch(() => {});
      return true;
    }
    if (key.startsWith('school_profile_') || key.startsWith('bank_payment_') || key.startsWith('receipt_footer_') || key.startsWith('course_next_')) {
      if (_chRealtimeReloadTimer) clearTimeout(_chRealtimeReloadTimer);
      _chRealtimeReloadTimer = setTimeout(() => {
        if (global.OcaCentralHub && typeof global.OcaCentralHub.load === 'function') global.OcaCentralHub.load(null, true).catch(() => {});
      }, 400);
      return true;
    }
    if (key.startsWith('cl_room_')) {
      if (typeof global.loadClassroomsManager === 'function') global.loadClassroomsManager();
      if (typeof global.populateGlobalLecturerAndRoomDatalists === 'function') global.populateGlobalLecturerAndRoomDatalists();
      return true;
    }
    if (key.startsWith('online_enroll_schedule') || key.startsWith('term_enroll_win_') || key.startsWith('sched_terms_') || key.startsWith('course_terms_') || key.startsWith('course_late_penalty_') || key.startsWith('late_penalty_rule_')) {
      if (typeof global.loadGeneralFeeSettings === 'function') global.loadGeneralFeeSettings(true);
      if (typeof global.loadCoursesManager === 'function') global.loadCoursesManager(false, true);
      if (typeof global.renderFeeCourseDiscountMatrix === 'function') global.renderFeeCourseDiscountMatrix();
      if (typeof global.calcReceiptTotals === 'function') global.calcReceiptTotals();
      return true;
    }
    if (key.startsWith('exam_') || key.startsWith('kiosk_cat_lock:')) {
      if (typeof global.loadExamRoundsConfig === 'function') global.loadExamRoundsConfig();
      if (global.OcaExternalExamStaff && typeof global.OcaExternalExamStaff.refresh === 'function') global.OcaExternalExamStaff.refresh();
      if (typeof global.loadCoursesManager === 'function') global.loadCoursesManager(false, true);
      return true;
    }
    if (key.startsWith('student_notice:') || key.startsWith('student_notice_b:') || key.startsWith('student_notice_m:')) {
      const nbEl = document.getElementById('tabNoticeBoardPage');
      if (nbEl && nbEl.style.display !== 'none' && global.OcaNoticeBoard && typeof global.OcaNoticeBoard.refresh === 'function') {
        global.OcaNoticeBoard.refresh();
      }
      return true;
    }
    if (key.startsWith('staff_leave:')) {
      const lvEl = document.getElementById('tabStaffLeave');
      if (lvEl && lvEl.style.display !== 'none' && global.OcaStaffLeave && typeof global.OcaStaffLeave.refresh === 'function') {
        global.OcaStaffLeave.refresh();
      }
      return true;
    }
    return false;
  }
  function ocaRefreshExtraRealtimeViews(tabId, table) {
    if (tabId === 'tabFinancial' || table === 'receipts') {
      if (typeof global.loadPendingSlipsQueue === 'function') global.loadPendingSlipsQueue();
      if (typeof global.renderFinancialEmbeddedSlipsQueue === 'function') global.renderFinancialEmbeddedSlipsQueue();
      if (tabId === 'tabFinancial' && typeof global.loadFinancialReport === 'function') global.loadFinancialReport();
    }
    if (tabId === 'tabTeacher') {
      if (typeof global.loadTeacherClassroomStudents === 'function') global.loadTeacherClassroomStudents();
      if (typeof global.loadTeacherCourseContacts === 'function') global.loadTeacherCourseContacts(true);
    }
    if (document.getElementById('tabNoticeBoardPage')?.style.display === 'block' && global.OcaNoticeBoard?.refresh) {
      global.OcaNoticeBoard.refresh();
    }
    if (document.getElementById('tabStaffLeave')?.style.display === 'block' && global.OcaStaffLeave?.refresh) {
      global.OcaStaffLeave.refresh();
    }
    if (document.getElementById('ocaCentralHubDockedHost')?.style.display === 'block' && global.OcaCentralHub?.load) {
      global.OcaCentralHub.load(null, true).catch(() => {});
    }
  }
  // [v814] Staff PWA App Badge, hashchange deep-link routing & push subscription auto re-sync
  function ocaSyncStaffAppBadge() {
    try {
      if (typeof navigator === 'undefined') return;
      const badgeIds = ['badgeFinancialPendingCount', 'badgeShippingPendingCount'];
      let total = 0;
      const seen = new Set();
      badgeIds.forEach((id) => {
        const el = document.getElementById(id);
        if (!el || seen.has(id)) return;
        seen.add(id);
        const raw = parseInt(String(el.textContent || '').replace(/[^\d]/g, ''), 10);
        if (!Number.isNaN(raw) && raw > 0) {
          if (id === 'badgeFinancialEmbeddedPendingCount' && document.getElementById('badgeFinancialPendingCount')) return;
          total += raw;
        }
      });
      if (total > 0 && typeof navigator.setAppBadge === 'function') {
        navigator.setAppBadge(total).catch(() => {});
      } else if (typeof navigator.clearAppBadge === 'function') {
        navigator.clearAppBadge().catch(() => {});
      }
    } catch (_) {}
  }

  function initStaffPwaRuntimeHooks() {
    if (typeof window === 'undefined' || window.__ocaStaffPwaHooksBound) return;
    window.__ocaStaffPwaHooksBound = true;
    const _normHashNav = (h) => {
      const clean = String(h || '').replace(/^#/, '').trim().toLowerCase();
      if (!clean) return '';
      const map = { leave: 'staff-leave', finance: 'financial', cashier: 'receipts', reports: 'report', textbook: 'textbooks', course: 'courses', setting: 'settings', student: 'enroll', students: 'enroll' };
      return map[clean] || clean;
    };
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('hashchange', () => {
        try {
          const u = typeof global.getSavedCurrentUser === 'function' ? global.getSavedCurrentUser() : null;
          if (!u) return;
          const nav = _normHashNav(window.location.hash);
          const valid = ['dashboard', 'enroll', 'search', 'courses', 'card', 'receipts', 'financial', 'textbooks', 'shipping', 'report', 'settings', 'teacher', 'staff-leave'];
          if (!valid.includes(nav) || typeof global.switchNav !== 'function') return;
          if (typeof global.hasUserPermission === 'function' && !global.hasUserPermission(nav)) return;
          global.switchNav(nav);
        } catch (_) {}
      });
    }
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof navigator.serviceWorker.addEventListener === 'function') {
      navigator.serviceWorker.addEventListener('message', (ev) => {
        if (!ev || !ev.data || ev.data.type !== 'OCA_PUSH_SUB_CHANGED') return;
        try {
          const u = typeof global.getSavedCurrentUser === 'function' ? global.getSavedCurrentUser() : null;
          if (u && typeof global.isStaffPhoneNotifyEnabled === 'function' && global.isStaffPhoneNotifyEnabled() && typeof global.syncStaffWebPushSubscription === 'function') {
            global.syncStaffWebPushSubscription(u, true);
          }
        } catch (_) {}
      });
    }
    let _lastStaffPushSyncMs = 0;
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        ocaSyncStaffAppBadge();
        const now = Date.now();
        if (now - _lastStaffPushSyncMs < 10 * 60 * 1000) return;
        _lastStaffPushSyncMs = now;
        try {
          const u = typeof global.getSavedCurrentUser === 'function' ? global.getSavedCurrentUser() : null;
          if (u && typeof global.Notification !== 'undefined' && global.Notification.permission === 'granted' && typeof global.isStaffPhoneNotifyEnabled === 'function' && global.isStaffPhoneNotifyEnabled() && typeof global.syncStaffWebPushSubscription === 'function') {
            global.syncStaffWebPushSubscription(u, true);
          }
        } catch (_) {}
      });
    }
    setTimeout(ocaSyncStaffAppBadge, 2500);
  }
  initStaffPwaRuntimeHooks();

  // [v817] Dynamic Box/Modal/Toast/Placeholder i18n bridge (translates dynamically mounted JS UI in ZH/EN)
  function initStaffDynamicI18nBridge() {
    if (typeof window === 'undefined' || window.__ocaDynamicI18nBridgeBound) return;
    window.__ocaDynamicI18nBridgeBound = true;
    const tr = (s) => {
      const lang = window._currentSystemLang || 'th';
      if (lang === 'th' || !s || typeof s !== 'string') return s;
      if (typeof window.translateSingleString === 'function') {
        try { return window.translateSingleString(s, lang); } catch (_) { return s; }
      }
      return s;
    };
    const wrapShowToast = () => {
      if (typeof window.showToast === 'function' && !window.showToast.__ocaI18nWrapped) {
        const orig = window.showToast;
        const wrapped = function (title, msg, icon) {
          return orig.call(this, tr(title), tr(msg), icon);
        };
        wrapped.__ocaI18nWrapped = true;
        window.showToast = wrapped;
      }
    };
    wrapShowToast();
    if (typeof setTimeout === 'function') setTimeout(wrapShowToast, 1200);
    if (typeof MutationObserver === 'function' && typeof document !== 'undefined' && document.body) {
      let _i18nTimer = null;
      const _pendingRoots = new Set();
      const flush = () => {
        _i18nTimer = null;
        const lang = window._currentSystemLang || 'th';
        if (lang === 'th' || typeof window.translateContainerTree !== 'function') {
          _pendingRoots.clear();
          return;
        }
        const roots = Array.from(_pendingRoots);
        _pendingRoots.clear();
        roots.forEach((node) => {
          if (node && node.isConnected && node.nodeType === 1) {
            try { window.translateContainerTree(node, lang); } catch (_) {}
          }
        });
      };
      const obs = new MutationObserver((muts) => {
        const lang = window._currentSystemLang || 'th';
        if (lang === 'th') return;
        for (let i = 0; i < muts.length; i++) {
          const added = muts[i].addedNodes;
          for (let j = 0; j < added.length; j++) {
            const n = added[j];
            if (n && n.nodeType === 1 && !n.hasAttribute('data-i18n-locked')) {
              _pendingRoots.add(n);
            }
          }
        }
        if (_pendingRoots.size > 0 && !_i18nTimer && typeof setTimeout === 'function') {
          _i18nTimer = setTimeout(flush, 120);
        }
      });
      const rootEl = document.getElementById('oca-app-root') || document.body;
      try { obs.observe(rootEl, { childList: true, subtree: true }); } catch (_) {}
    }
  }
  initStaffDynamicI18nBridge();

  global.ocaEnsureFreshStaffJwt = ocaEnsureFreshStaffJwt;
  global.ocaHandleChainRealtimeFeeSettings = ocaHandleChainRealtimeFeeSettings;
  global.ocaRefreshExtraRealtimeViews = ocaRefreshExtraRealtimeViews;
  global.ocaSyncStaffAppBadge = ocaSyncStaffAppBadge;

  // v825: Wrap setOcaTheme once to suppress mid-transition white-on-white flash
  (function installZeroFlashThemeSwitch() {
    if (typeof window === 'undefined' || typeof document === 'undefined' || !document.documentElement) return;
    const applyWrap = () => {
      if (typeof global.setOcaTheme !== 'function' || global.setOcaTheme._ocaZeroFlashThemeWrapped) return;
      const origSetOcaTheme = global.setOcaTheme;
      const wrapped = function (mode) {
        const htmlEl = document.documentElement;
        if (!htmlEl) return origSetOcaTheme.apply(this, arguments);
        htmlEl.classList.add('oca-theme-switching');
        try {
          return origSetOcaTheme.apply(this, arguments);
        } finally {
          try { void htmlEl.offsetHeight; } catch (_) {}
          const clearCls = () => { try { htmlEl.classList.remove('oca-theme-switching'); } catch (_) {} };
          if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => requestAnimationFrame(clearCls));
          } else if (typeof setTimeout === 'function') {
            setTimeout(clearCls, 32);
          } else {
            clearCls();
          }
        }
      };
      wrapped._ocaZeroFlashThemeWrapped = true;
      global.setOcaTheme = wrapped;
    };
    applyWrap();
    if (typeof setTimeout === 'function') setTimeout(applyWrap, 400);
  })();

  global.OcaRoleSuite = {
    openQuickCardQrLookup,
    exportDailyChannelReconciliation,
    openTermRetentionModal,
    openTeacherMonthlySummary,
    openSeatCapManager,
    mountRoleToolbars,
  };
})(window);
