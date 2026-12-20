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
      const { data, error } = await sb
        .from('receipts')
        .select('created_at, payment_method, grand_total, claim_status, edit_notes')
        .gte('created_at', startIso)
        .limit(5000);
      if (error) throw error;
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
  async function openTermRetentionModal() {
    const sb = getSb();
    if (!sb) return;
    showRoleModal('วิเคราะห์อัตราการเรียนต่อระหว่างเทอม (Retention)', '<div style="padding:20px;text-align:center;">กำลังคำนวณข้อมูลจริงจากฐานใบเสร็จ...</div>', 680);
    try {
      const maxValidBE = new Date().getFullYear() + 543 + 1;
      const { data: curLatest, error: err1 } = await sb
        .from('receipts')
        .select('year_be, term')
        .eq('receipt_type', 'tuition')
        .or('claim_status.is.null,claim_status.neq.VOIDED')
        .gte('year_be', 2536)
        .lte('year_be', maxValidBE)
        .in('term', [1, 2, 3, 4, 5])
        .order('year_be', { ascending: false })
        .order('term', { ascending: false })
        .limit(1);
      if (err1) throw err1;
      const curRow = Array.isArray(curLatest) && curLatest[0] ? curLatest[0] : null;
      const cur = curRow ? { year: Number(curRow.year_be), term: Number(curRow.term) } : null;
      let prev = null;
      if (cur && cur.year && cur.term) {
        const { data: prevLatest, error: err2 } = await sb
          .from('receipts')
          .select('year_be, term')
          .eq('receipt_type', 'tuition')
          .or('claim_status.is.null,claim_status.neq.VOIDED')
          .gte('year_be', 2536)
          .lte('year_be', maxValidBE)
          .in('term', [1, 2, 3, 4, 5])
          .or(`year_be.lt.${cur.year},and(year_be.eq.${cur.year},term.lt.${cur.term})`)
          .order('year_be', { ascending: false })
          .order('term', { ascending: false })
          .limit(1);
        if (err2) throw err2;
        const prevRow = Array.isArray(prevLatest) && prevLatest[0] ? prevLatest[0] : null;
        if (prevRow && prevRow.year_be && prevRow.term) {
          prev = { year: Number(prevRow.year_be), term: Number(prevRow.term) };
        }
      }
      if (!cur || !prev) {
        const body = document.getElementById('ocaRoleSuiteModalBody');
        if (body) body.innerHTML = '<div style="padding:16px;">ต้องมีข้อมูลอย่างน้อย 2 ภาคเรียนเพื่อเปรียบเทียบอัตราการเรียนต่อ</div>';
        return;
      }
      const [prevRes, curRes] = await Promise.all([
        sb.from('receipts').select('student_id, buyer_name, item_code, claim_status, edit_notes').eq('year_be', prev.year).eq('term', prev.term).eq('receipt_type', 'tuition').limit(5000),
        sb.from('receipts').select('student_id, claim_status, edit_notes').eq('year_be', cur.year).eq('term', cur.term).eq('receipt_type', 'tuition').limit(5000),
      ]);
      if (prevRes.error) throw prevRes.error;
      if (curRes.error) throw curRes.error;
      const curSet = new Set();
      (curRes.data || []).forEach((r) => {
        if (String(r.claim_status || '').toUpperCase() !== 'VOIDED' && !String(r.edit_notes || '').includes('[ยกเลิกใบเสร็จ') && r.student_id) curSet.add(String(r.student_id));
      });
      const prevMap = new Map();
      (prevRes.data || []).forEach((r) => {
        if (String(r.claim_status || '').toUpperCase() !== 'VOIDED' && !String(r.edit_notes || '').includes('[ยกเลิกใบเสร็จ') && r.student_id) {
          prevMap.set(String(r.student_id), { name: r.buyer_name || '-', code: r.item_code || '-' });
        }
      });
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
          <button type="button" id="btnExportNonReturningCsv" style="background:#047857;color:#FFFFFF;border:none;border-radius:10px;padding:9px 14px;font-weight:700;cursor:pointer;">
            <i class="fa-solid fa-file-csv"></i> ดาวน์โหลดรายชื่อ น.ศ. ที่ยังไม่ลงเทอมใหม่ (${droppedList.length} คน)
          </button>
        </div>
      `;
      const expBtn = document.getElementById('btnExportNonReturningCsv');
      if (expBtn) {
        expBtn.addEventListener('click', () => {
          downloadUtf8Csv(`oca_non_returning_${prev.year}_${prev.term}.csv`, [['Student ID', 'Full Name', 'Previous Course'], ...droppedList]);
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
          <button type="button" id="btnSaveSeatCaps" style="background:#047857;color:#FFFFFF;border:none;border-radius:10px;padding:10px 18px;font-weight:700;cursor:pointer;">บันทึก Seat Cap ทั้งหมด</button>
        </div>
      `;
      const saveBtn = document.getElementById('btnSaveSeatCaps');
      if (saveBtn) {
        saveBtn.addEventListener('click', async () => {
          saveBtn.disabled = true;
          try {
            const inputs = Array.from(body.querySelectorAll('input[data-seat-code]'));
            const payload = inputs.map((inp) => ({
              key: ('seat_cap:' + inp.getAttribute('data-seat-code')).slice(0, 90),
              name: String(inp.getAttribute('data-seat-name') || '').slice(0, 90),
              amount: Math.max(0, Number(inp.value || 0)),
              mode: 'SEAT_CAP',
              updated_at: new Date().toISOString(),
            }));
            const { error: upErr } = await sb.from('fee_settings').upsert(payload, { onConflict: 'key' });
            if (upErr) throw upErr;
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
      const rcptBar = document.querySelector('#tabReceipts .oca-receipt-ctrl-panel > div') || document.querySelector('#tabReceipts .oca-action-toolbar');
      injectBtn(rcptBar, 'btnRoleScanQrRcpt', '<i class="fa-solid fa-qrcode"></i> สแกนบัตรออกใบเสร็จ', '#0369A1', '#FFFFFF', () => openQuickCardQrLookup('receipts'));

      const finBar = document.querySelector('#tabFinancial > div:first-child');
      injectBtn(finBar, 'btnRoleChannelCsv', '<i class="fa-solid fa-cash-register"></i> สรุปเงินสด vs โอน (CSV)', '#047857', '#FFFFFF', exportDailyChannelReconciliation);
      injectBtn(finBar, 'btnRoleRetentionReport', '<i class="fa-solid fa-chart-line"></i> วิเคราะห์อัตราเรียนต่อ', '#0F172A', '#FDE68A', openTermRetentionModal);

      const teacherBar = document.querySelector('#tabTeacher .oca-tp-control-ribbon') || document.querySelector('#tabTeacher > div:first-child');
      injectBtn(teacherBar, 'btnRoleTeacherHours', '<i class="fa-solid fa-clock"></i> สรุปชั่วโมงสอนเดือนนี้', '#047857', '#FFFFFF', openTeacherMonthlySummary);
    } catch (_) {}
  }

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
        <option value="Onsite">Onsite (ฟิกเรียนที่สถาบัน)</option>
        <option value="Online">Online (ฟิกเรียนออนไลน์)</option>
        <option value="Hybrid">Hybrid (ฟิกเรียนผสมผสาน)</option>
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
    const key = ('course_mode_' + String(courseId).trim().toUpperCase()).slice(0, 90);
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
    if (pol && pol.mode && /^(Onsite|Online|Hybrid)$/.test(pol.mode)) sel.value = pol.mode;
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
        if (s.year_be) q = q.eq('year_be', s.year_be);
        if (s.term) q = q.eq('term', s.term);
        const { error } = await q;
        if (error) throw error;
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
      _ensureUndoGroupTransferBtn();
      if (typeof global.broadcastOcaDataSync === 'function') global.broadcastOcaDataSync('receipts', 'UPDATE', {});
      if (typeof global.loadBatchTransferStudents === 'function') global.loadBatchTransferStudents();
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
    const warnings = [];
    if (!targetTeacher || /^อาจารย์ประจำกลุ่ม\s*/.test(targetTeacher)) warnings.push('[คำเตือน] กลุ่มปลายทางยังไม่ได้ระบุครูผู้สอนจริงในตารางสอน');
    const cap = _getGroupTransferRoomCapacity(targetRoom);
    if (cap > 0 && filteredBoxes.length > cap) warnings.push(`[คำเตือน] จำนวนคนที่จะย้าย (${filteredBoxes.length} คน) เกินความจุห้อง ${targetRoom} (${cap} ที่นั่ง)`);
    const skipped = checkedBoxes.length - filteredBoxes.length;
    if (skipped > 0) warnings.push(`(กรองออกอัตโนมัติ ${skipped} คนที่อยู่กลุ่มเดิมหรือถูกยกเลิก)`);
    const msg = `ยืนยันการย้ายกลุ่มแบบชุด?\n• จำนวน: ${filteredBoxes.length} คน (${rangeTxt})\n• ปลายทาง: กลุ่ม ${targetSec} | ห้อง ${targetRoom || '-'} | อ.${targetTeacher || '-'}${warnings.length ? '\n\n' + warnings.join('\n') : ''}`;
    if (!(await global.showConfirmModal(msg))) return { proceed: false };
    if (filteredBoxes.length >= 10 && typeof _supabase !== 'undefined' && _supabase && typeof global.showPromptModal === 'function') {
      const pin = await global.showPromptModal(`ย้ายจำนวนมาก (${filteredBoxes.length} คน) กรุณากรอกรหัส PIN ความปลอดภัย:`, '', 'ยืนยัน PIN ก่อนย้ายกลุ่ม');
      if (!pin) return { proceed: false };
      const { data: okPin, error: pinErr } = await _supabase.rpc('verify_security_pin', { p_pin: String(pin).trim() });
      if (pinErr || okPin !== true) {
        if (typeof global.showModal === 'function') global.showModal('รหัส PIN ไม่ถูกต้อง', 'ยกเลิกการย้ายกลุ่มเพื่อความปลอดภัย', 'error');
        return { proceed: false };
      }
    }
    const snapshot = filteredBoxes.map(b => {
      const row = cache.find(r => String(r.id) === String(b.dataset.id)) || {};
      return { id: b.dataset.id, student_id: b.dataset.sid, class_group: row.class_group || '', room: row.room || '', teacher_name: row.teacher_name || '', year_be: y, term: t };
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
    const warn = (!targetTeacher || /^อาจารย์ประจำกลุ่ม\s*/.test(targetTeacher)) ? '\n\n[คำเตือน] กลุ่มปลายทางยังไม่ได้ระบุครูผู้สอนจริงในตารางสอน' : '';
    const msg = `ยืนยันการย้ายกลุ่มรายบุคคล?\n• นักศึกษา: ${rc.student_id} (${rc.buyer_name})\n• จาก: กลุ่ม ${curSec || '-'} | ห้อง ${rc.room || '-'} | อ.${rc.teacher_name || '-'}\n• ไปยัง: กลุ่ม ${targetSec} | ห้อง ${targetRoom || '-'} | อ.${targetTeacher || '-'}${warn}`;
    if (!(await global.showConfirmModal(msg))) return { proceed: false };
    return { proceed: true, snapshot: [{ id: rc.id, student_id: rc.student_id, class_group: rc.class_group || '', room: rc.room || '', teacher_name: rc.teacher_name || '', year_be: rc.year_be, term: rc.term }] };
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
    const courses = Array.isArray(global.cachedCoursesList) ? global.cachedCoursesList : [];
    const scheds = Array.isArray(global.cachedSchedulesList) ? global.cachedSchedulesList : [];
    const defCourse = (lastRc && lastRc.item_code) || stRow.current_course || '';
    const defSched = (lastRc && lastRc.schedule) || stRow.current_schedule || '';
    let modal = document.getElementById('modalRestoreDropAssign');
    if (modal) modal.remove();
    modal = document.createElement('div');
    modal.id = 'modalRestoreDropAssign';
    modal.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,0.65);display:flex;align-items:center;justify-content:center;padding:16px;';
    const courseOpts = courses.map(c => `<option value="${esc(c.code || c.id)}" ${String(c.code || c.id) === String(defCourse) ? 'selected' : ''}>${esc(c.code || c.id)} — ${esc(c.name || '')}</option>`).join('');
    const schedOpts = scheds.map(s => `<option value="${esc(s.id)}" data-name="${esc(s.name || s.id)}" ${(String(s.id) === String(defSched) || String(s.name || '') === String(defSched)) ? 'selected' : ''}>${esc(s.name || s.id)}</option>`).join('');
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
        <label>คอร์สเรียน<select id="selRdCourse" class="oca-input" style="width:100%;height:34px;color:#0F172A;background:#fff;">${courseOpts}</select></label>
        <label>รอบเวลาเรียน<select id="selRdSched" class="oca-input" style="width:100%;height:34px;color:#0F172A;background:#fff;">${schedOpts}</select></label>
        <label>กลุ่มเรียน / ห้อง / อาจารย์<select id="selRdGroup" class="oca-input" style="width:100%;height:34px;color:#0F172A;background:#fff;"></select></label>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
          <button type="button" id="btnCancelRestoreDrop" class="oca-btn-cancel-custom" style="padding:7px 14px;">ยกเลิก</button>
          <button type="button" id="btnConfirmRestoreDrop" class="oca-btn-gold-submit" style="padding:7px 16px;">ยืนยันคืนสภาพ & จัดเข้ากลุ่ม</button>
        </div>
      </div>
    </div>`;
    document.body.appendChild(modal);
    const refreshGroups = () => {
      const c = document.getElementById('selRdCourse')?.value || '';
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
    };
    ['selRdCourse', 'selRdSched', 'inpRdYear', 'inpRdTerm'].forEach(id => document.getElementById(id)?.addEventListener('change', refreshGroups));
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
        const gRoom = gOpt?.dataset?.room || '';
        const gTeacher = gOpt?.dataset?.teacher || '';
        const now = new Date();
        const pad = n => String(n).padStart(2, '0');
        const dateStr = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear() + 543}`;
        const officer = (typeof global.getAuditActor === 'function') ? global.getAuditActor() : { username: 'Staff', fullName: 'Staff' };
        const restoreNote = `[กลับมาจากดรอป ${dateStr}: เทอม ${y}/${t} | ${cCode} | กลุ่ม ${gSec}${gRoom ? ' (' + gRoom + ')' : ''}] โดย ${officer.username || officer.fullName}`;
        const nextNotes = [stRow.notes || '', restoreNote].filter(Boolean).join(' | ');
        const { error: uErr } = await _supabase.from('students').update({ status: 'พร้อมเรียน', current_course: cCode, current_schedule: sName, notes: nextNotes }).eq('student_id', realSid);
        if (uErr) throw uErr;
        if (lastRc && lastRc.id) {
          const { error: rErr } = await _supabase.from('receipts').update({ year_be: y, term: t, schedule: sName, class_group: gSec, room: gRoom, teacher_name: gTeacher || null }).eq('id', lastRc.id);
          if (rErr) console.warn('[RestoreDrop] receipt update warn:', rErr.message);
        }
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
          if (hit) { hit.status = 'พร้อมเรียน'; hit.notes = nextNotes; hit.course = cCode; hit.schedule = sName; hit.classGroup = gSec; hit.room = gRoom; }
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

  global.ocaSyncCourseLearningModeForModal = ocaSyncCourseLearningModeForModal;
  global.ocaSaveCourseLearningMode = ocaSaveCourseLearningMode;
  global.ocaApplyReceiptCourseLearningMode = ocaApplyReceiptCourseLearningMode;
  global.ocaGuardBatchGroupTransfer = ocaGuardBatchGroupTransfer;
  global.ocaGuardIndividualGroupTransfer = ocaGuardIndividualGroupTransfer;
  global.ocaRecordGroupTransferUndo = ocaRecordGroupTransferUndo;
  global.ocaUndoLastGroupTransfer = ocaUndoLastGroupTransfer;
  global.ocaOpenRestoreDroppedStudentModal = ocaOpenRestoreDroppedStudentModal;

  global.OcaRoleSuite = {
    openQuickCardQrLookup,
    exportDailyChannelReconciliation,
    openTermRetentionModal,
    openTeacherMonthlySummary,
    openSeatCapManager,
    mountRoleToolbars,
  };
})(window);
