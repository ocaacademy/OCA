/**
 * OCA Universal Hover-Preview Popover Engine (v354)
 * Zero-DB-cost hover previews with v353 internal scroll & drag guard.
 */
(function (global) {
  'use strict';

  const POPOVER_ID = 'ocaUniversalHoverPopover';
  let _openTimer = null;
  let _hideTimer = null;
  let _activeTrigger = null;

  function esc(v) {
    if (global.OcaSharedUtils && typeof global.OcaSharedUtils.escapeHtml === 'function') {
      return global.OcaSharedUtils.escapeHtml(v);
    }
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtMoney(n) {
    const num = Number(n || 0);
    return '฿' + num.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }

  function getData() {
    if (typeof global._ocaGetHoverData === 'function') {
      try { return global._ocaGetHoverData() || {}; } catch (_) {}
    }
    return {};
  }

  function getOrCreatePopover() {
    let pop = document.getElementById(POPOVER_ID);
    if (!pop) {
      pop = document.createElement('div');
      pop.id = POPOVER_ID;
      pop.style.cssText = 'position:fixed; z-index:99998; display:none; background:#ffffff; color:#0f172a; border:1px solid #cbd5e1; border-radius:12px; box-shadow:0 14px 36px rgba(15,23,42,0.22); min-width:300px; max-width:480px; max-height:380px; overflow:hidden; font-family:inherit; text-align:left;';
      pop.addEventListener('mouseenter', () => {
        if (_hideTimer) { clearTimeout(_hideTimer); _hideTimer = null; }
      });
      pop.addEventListener('mouseleave', (ev) => {
        if (ev && ev.buttons > 0) return;
        scheduleHide();
      });
      document.body.appendChild(pop);
      document.addEventListener('click', (ev) => {
        const p = document.getElementById(POPOVER_ID);
        if (!p || p.style.display === 'none') return;
        if (p.contains(ev.target)) return;
        if (_activeTrigger && _activeTrigger.contains && _activeTrigger.contains(ev.target)) return;
        hide();
      });
      window.addEventListener('scroll', (ev) => {
        const p = document.getElementById(POPOVER_ID);
        if (!p || p.style.display === 'none') return;
        if (ev && ev.target && (ev.target === p || (ev.target instanceof Node && p.contains(ev.target)))) return;
        hide();
      }, true);
    }
    return pop;
  }

  function hide() {
    if (_openTimer) { clearTimeout(_openTimer); _openTimer = null; }
    if (_hideTimer) { clearTimeout(_hideTimer); _hideTimer = null; }
    const pop = document.getElementById(POPOVER_ID);
    if (pop) pop.style.display = 'none';
    _activeTrigger = null;
  }

  function scheduleHide() {
    if (_openTimer) { clearTimeout(_openTimer); _openTimer = null; }
    if (_hideTimer) clearTimeout(_hideTimer);
    _hideTimer = setTimeout(hide, 320);
  }

  function buildShell(titleHtml, badgeText, bodyHtml) {
    return (
      '<div class="oca-hp-hdr">' +
      '  <div class="oca-hp-title">' + titleHtml + '</div>' +
      '  <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">' +
      (badgeText ? '    <span class="oca-hp-badge">' + esc(badgeText) + '</span>' : '') +
      '    <button type="button" class="oca-hp-close" onclick="window.OcaHoverPopover && window.OcaHoverPopover.hide()" aria-label="ปิด">✕</button>' +
      '  </div>' +
      '</div>' +
      '<div class="oca-hp-body" style="overscroll-behavior:contain;">' +
      bodyHtml +
      '</div>'
    );
  }

  function rowKV(label, val) {
    return '<div class="oca-hp-kv"><span class="oca-hp-k">' + esc(label) + '</span><span class="oca-hp-v">' + esc(val || '-') + '</span></div>';
  }

  function buildCoursePreview(codeRaw, data) {
    const code = String(codeRaw || '').trim();
    const courses = Array.isArray(data.courses) ? data.courses : [];
    const c = courses.find(x => String(x.code || '').toUpperCase() === code.toUpperCase() || String(x.id || '') === code);
    if (!c) return null;
    const schedules = Array.isArray(data.schedules) ? data.schedules : [];
    const termObj = typeof global.resolveCurrentAcademicTerm === 'function' ? global.resolveCurrentAcademicTerm() : null;
    const tVal = String((termObj && termObj.term) || '1');
    const yVal = String((termObj && termObj.yearBE) || (new Date().getFullYear() + 543));
    const matchedScheds = [];
    if (typeof global.getOfferedCourseCodesForSchedule === 'function') {
      schedules.forEach(sc => {
        if (!sc || sc.is_active === false) return;
        const offered = global.getOfferedCourseCodesForSchedule(sc.id, tVal, yVal) || [];
        if (offered.some(oc => String(oc).toUpperCase() === String(c.code || code).toUpperCase())) {
          matchedScheds.push(sc);
        }
      });
    }
    const schedListHtml = matchedScheds.length > 0
      ? '<div style="margin-top:8px;"><div style="font-weight:700; color:#0369a1; margin-bottom:4px;">รอบเวลาที่เปิดสอน (' + matchedScheds.length + ' รอบ)</div>' +
        matchedScheds.map(sc => '<div style="padding:3px 7px; margin-bottom:3px; border-radius:6px; background:#f8fafc; border:1px solid #e2e8f0; color:#0f172a;">• ' + esc(sc.name || sc.id) + (sc.day_time ? ' (' + esc(sc.day_time) + ')' : '') + '</div>').join('') +
        '</div>'
      : '<div style="margin-top:8px; color:#64748b;">ยังไม่ระบุรอบเปิดสอนในเทอม ' + esc(tVal) + '/' + esc(yVal) + '</div>';
    const body =
      rowKV('ชื่อคอร์ส', c.name || '-') +
      rowKV('ระดับ', c.level || '-') +
      rowKV('ค่าเล่าเรียน', fmtMoney(c.price)) +
      rowKV('ตำราเรียน', c.linked_book || '-') +
      schedListHtml;
    return buildShell('<i class="fa-solid fa-book"></i> ' + esc(c.code || code), 'หลักสูตร', body);
  }

  function buildStudentPreview(sid, data) {
    const students = Array.isArray(data.students) ? data.students : [];
    const s = students.find(x => String(x.studentId || x.student_id || (Array.isArray(x) ? x[0] : '')).trim() === String(sid).trim());
    if (!s) return null;
    const name = s.fullName || s.rawName || (Array.isArray(s) ? s[1] : '-') || '-';
    const phone = s.phone || s.phoneNumber || (Array.isArray(s) ? s[3] : '-') || '-';
    const course = s.course || (Array.isArray(s) ? s[4] : '-') || '-';
    const sched = s.schedule || (Array.isArray(s) ? s[5] : '-') || '-';
    const status = s.status || (Array.isArray(s) ? s[7] : 'พร้อมเรียน') || 'พร้อมเรียน';
    const body =
      rowKV('ชื่อ-นามสกุล', name) +
      rowKV('เบอร์โทร', phone) +
      rowKV('LINE ID', s.lineId || '-') +
      rowKV('คอร์สเรียน', course) +
      rowKV('รอบเวลา', sched) +
      rowKV('วิธีรับตำรา', s.deliveryMethod || '-') +
      rowKV('สถานะ', status);
    return buildShell('<i class="fa-solid fa-graduation-cap"></i> นักศึกษา ' + esc(sid), 'Quick View', body);
  }

  function buildReceiptPreview(rcNo, data) {
    const receipts = Array.isArray(data.receipts) ? data.receipts : [];
    const r = receipts.find(x => String(x.receiptNo || x.receipt_no || '').trim() === String(rcNo).trim());
    if (!r) return null;
    const slip = data.slipsMap && typeof data.slipsMap.get === 'function' ? data.slipsMap.get(String(rcNo)) : null;
    const body =
      rowKV('ประเภท', r.receiptType || r.receipt_type || '-') +
      rowKV('ผู้ชำระเงิน', (r.buyerName || r.buyer_name || '-') + (r.buyerId ? ' (' + r.buyerId + ')' : '')) +
      rowKV('รายการ', r.itemName || r.item_name || '-') +
      rowKV('ยอดสุทธิ', fmtMoney(r.grandTotal ?? r.grand_total ?? 0)) +
      rowKV('วิธีชำระ', r.paymentMethod || r.payment_method || '-') +
      rowKV('สถานะรับตำรา', r.claimStatus || r.claim_status || '-') +
      rowKV('อีเมล', r.email || '-') +
      (r.editNotes ? rowKV('หมายเหตุ', r.editNotes) : '') +
      (slip && slip.mode ? rowKV('อ้างอิงสลิป', slip.mode) : '');
    return buildShell('<i class="fa-solid fa-receipt"></i> ใบเสร็จ ' + esc(rcNo), fmtMoney(r.grandTotal ?? r.grand_total ?? 0), body);
  }

  function buildCourseScheduleMatrixPreview(codeRaw, data) {
    const code = String(codeRaw || '').trim();
    const courses = Array.isArray(data.courses) ? data.courses : [];
    const c = courses.find(x => String(x.code || '').toUpperCase() === code.toUpperCase() || String(x.id || '') === code);
    if (!c) return null;
    const schedules = Array.isArray(data.schedules) ? data.schedules : [];
    const termObj = typeof global.resolveCurrentAcademicTerm === 'function' ? global.resolveCurrentAcademicTerm() : null;
    const tVal = String((termObj && termObj.term) || '1');
    const yVal = String((termObj && termObj.yearBE) || (new Date().getFullYear() + 543));
    let rowsHtml = '';
    schedules.forEach(sc => {
      if (!sc || sc.is_active === false) return;
      const offered = typeof global.getOfferedCourseCodesForSchedule === 'function'
        ? (global.getOfferedCourseCodesForSchedule(sc.id, tVal, yVal) || [])
        : [];
      if (!offered.some(oc => String(oc).toUpperCase() === String(c.code || code).toUpperCase())) return;
      const groups = typeof global.getCourseGroupInstructorList === 'function'
        ? (global.getCourseGroupInstructorList(c.code || code, sc.id, tVal, yVal) || [])
        : [];
      const grpText = groups.length > 0
        ? groups.map(g => [g.section ? 'กลุ่ม ' + esc(g.section) : '', g.lecturerName ? esc(g.lecturerName) : '', g.room ? 'ห้อง ' + esc(g.room) : ''].filter(Boolean).join(' • ')).join('<br>')
        : '-';
      rowsHtml += '<tr style="border-bottom:1px solid #e2e8f0;"><td style="padding:5px 7px; font-weight:700; white-space:nowrap;">' + esc(sc.name || sc.id) + '</td><td style="padding:5px 7px; font-size:11.5px; color:#334155;">' + grpText + '</td></tr>';
    });
    const tableHtml = rowsHtml
      ? '<table style="width:100%; border-collapse:collapse; margin-top:6px;"><thead><tr style="background:#f1f5f9; border-bottom:1px solid #cbd5e1;"><th style="padding:5px 7px; text-align:left;">รอบเวลา</th><th style="padding:5px 7px; text-align:left;">กลุ่ม / ผู้สอน / ห้อง</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>'
      : '<div style="margin-top:8px; color:#64748b;">ยังไม่มีรอบเวลาที่เปิดรับในเทอม ' + esc(tVal) + '/' + esc(yVal) + '</div>';
    return buildShell('<i class="fa-solid fa-book-open"></i> ' + esc(c.code || code) + ' • ' + esc(c.name || ''), 'ตารางรอบสอน', rowKV('ค่าเรียน', fmtMoney(c.price)) + rowKV('ตำรา', c.linked_book || '-') + tableHtml);
  }

  function buildShippingPreview(orderId, data) {
    const orders = Array.isArray(data.shipping) ? data.shipping : [];
    const o = orders.find(x => String(x.orderId || '') === String(orderId));
    if (!o) return null;
    const body =
      rowKV('ผู้รับ', (o.fullName || '-') + (o.studentId ? ' (' + o.studentId + ')' : '')) +
      rowKV('เลขใบเสร็จ', o.receiptNo || o.orderId || '-') +
      rowKV('เบอร์โทร', o.phoneNumber || '-') +
      rowKV('ที่อยู่จัดส่ง', o.address || '-') +
      rowKV('รายการตำรา', o.books || o.itemName || '-') +
      rowKV('Tracking', o.trackingNumber || '-') +
      rowKV('สถานะ', o.status || '-');
    return buildShell('<i class="fa-solid fa-box"></i> พัสดุ ' + esc(o.receiptNo || orderId), o.status || 'จัดส่ง', body);
  }

  function resolveTarget(targetEl) {
    if (!targetEl || !targetEl.closest) return null;
    const data = getData();

    // 1. Course code pill across system
    const pill = targetEl.closest('.oca-course-code-pill');
    if (pill) {
      const code = (pill.textContent || '').trim();
      const html = buildCoursePreview(code, data);
      if (html) return { trigger: pill, html };
    }

    // 2. Search students table (#tbodySearchStudents)
    const stCell = targetEl.closest('#tbodySearchStudents td:nth-child(1), #tbodySearchStudents td:nth-child(2), #tbodySearchStudents .oca-action-btn--view');
    if (stCell) {
      const tr = stCell.closest('tr');
      const viewBtn = tr && tr.querySelector('.oca-action-btn--view');
      const oc = viewBtn ? String(viewBtn.getAttribute('onclick') || '') : '';
      const m = oc.match(/viewStudentDetailFromSearch\(['"]([^'"]+)['"]\)/);
      const sid = m ? m[1] : (tr && tr.cells[0] ? tr.cells[0].textContent.trim().split(/\s+/)[0] : '');
      const html = sid ? buildStudentPreview(sid, data) : null;
      if (html) return { trigger: stCell, html };
    }

    // 3. Receipts history table (#tbodyReceiptsHistory)
    const rcCell = targetEl.closest('#tbodyReceiptsHistory td:first-child, #tbodyReceiptsHistory .oca-rcpt-act-view');
    if (rcCell) {
      const tr = rcCell.closest('tr');
      const viewBtn = tr && tr.querySelector('.oca-rcpt-act-view');
      const oc = viewBtn ? String(viewBtn.getAttribute('onclick') || '') : '';
      const m = oc.match(/openReceiptDetailViewer\(['"]([^'"]+)['"]/);
      const rcNo = m ? m[1] : (tr && tr.cells[0] ? tr.cells[0].textContent.trim().split(/\s+/)[0] : '');
      const html = rcNo ? buildReceiptPreview(rcNo, data) : null;
      if (html) return { trigger: rcCell, html };
    }

    // 4. Courses management table (#tbodyCourses)
    const cCell = targetEl.closest('#tbodyCourses td:nth-child(1), #tbodyCourses td:nth-child(2)');
    if (cCell) {
      const tr = cCell.closest('tr');
      const badge = tr && tr.querySelector('.oca-mono-code-badge');
      const code = badge ? badge.textContent.trim() : '';
      const html = code ? buildCourseScheduleMatrixPreview(code, data) : null;
      if (html) return { trigger: cCell, html };
    }

    // 5. Shipping orders table (#tbodyShippingOrders)
    const shCell = targetEl.closest('#tbodyShippingOrders td:nth-child(3), #tbodyShippingOrders td:nth-child(4), #tbodyShippingOrders td:nth-child(5), #tbodyShippingOrders .oca-shipping-status-badge');
    if (shCell) {
      const tr = shCell.closest('tr');
      const chk = tr && tr.querySelector('.chk-ship-item');
      const orderId = chk ? chk.value : '';
      const html = orderId ? buildShippingPreview(orderId, data) : null;
      if (html) return { trigger: shCell, html };
    }

    // 6. Audit Logs Stream (#tbodyAuditLogs user / details / detail button)
    const audBtn = targetEl.closest('#tbodyAuditLogs .oca-audit-detail-btn');
    const audCell = audBtn || targetEl.closest('#tbodyAuditLogs td:nth-child(3), #tbodyAuditLogs td:nth-child(7), #tbodyAuditLogs td:nth-child(8)');
    if (audCell) {
      const tr = audCell.closest('tr');
      const btn = audBtn || (tr && tr.querySelector('.oca-audit-detail-btn'));
      const idxAttr = btn ? btn.getAttribute('data-audit-idx') : null;
      const idx = idxAttr !== null ? parseInt(idxAttr, 10) : -1;
      const html = (!isNaN(idx) && idx >= 0) ? buildAuditLogPreview(idx) : null;
      if (html) return { trigger: audBtn || audCell, html };
    }

    // 7. Payment slip thumbnail hover preview (complements click-to-zoom #modalZoomSlip)
    const slipEl = targetEl.closest('img[onclick*="zoomSlipModal"], img#imgEnrollSlipPreview, img#imgViewerSlip, [data-url][onclick*="zoomSlipModal"]');
    if (slipEl && !slipEl.closest('#modalZoomSlip')) {
      const slipUrl = String(slipEl.dataset?.url || slipEl.getAttribute('src') || '').trim();
      const html = buildSlipPreview(slipUrl);
      if (html) return { trigger: slipEl, html };
    }

    // 8. Pending Card Queue photo thumbnail hover preview (#tbodyPendingCardQueue img)
    const cardQueueImg = targetEl.closest('#tbodyPendingCardQueue img');
    if (cardQueueImg) {
      const html = buildPortraitPreview(cardQueueImg.getAttribute('src'), 'รูปถ่ายนักศึกษา: ' + (cardQueueImg.getAttribute('alt') || '-'), 'ตรวจรูปก่อนพิมพ์บัตร CR-80');
      if (html) return { trigger: cardQueueImg, html };
    }

    // 9. Staff Leave attachment image preview (#tabStaffLeave / #subviewReportStaffLeave)
    const leaveLink = targetEl.closest('#tabStaffLeave a[href], #subviewReportStaffLeave a[href]');
    if (leaveLink) {
      const href = String(leaveLink.getAttribute('href') || '').trim();
      if (/^https?:\/\//i.test(href) && (/\.(png|jpe?g|webp|gif)(\?|#|$)/i.test(href) || (href.includes('staff-leave-docs') && !/\.pdf(\?|#|$)/i.test(href)))) {
        const html = buildPortraitPreview(href, 'เอกสารแนบใบลางาน', 'คลิกเพื่อเปิดไฟล์เต็ม');
        if (html) return { trigger: leaveLink, html };
      }
    }

    // 10. Classroom usage chip preview (#tbodyClassrooms)
    const roomChip = targetEl.closest('#tbodyClassrooms span[data-room-usage], #tbodyClassrooms td:nth-child(4) span[title]');
    if (roomChip) {
      const chipText = String(roomChip.textContent || '').trim();
      const teacherTxt = String(roomChip.getAttribute('title') || '').trim();
      if (chipText) {
        const body = rowKV('คอร์ส / กลุ่ม / รอบ', chipText) + rowKV('อาจารย์ผู้สอน', teacherTxt || 'ยังไม่ระบุ');
        return { trigger: roomChip, html: buildShell('รายละเอียดการใช้ห้องเรียน', 'Real-time', body) };
      }
    }

    // 11. Student profile / search avatar hover preview
    const avatarImg = targetEl.closest('#tbodySearchStudents img, #cardStudentAvatarPreview, #detailStudentAvatar');
    if (avatarImg) {
      const src = String(avatarImg.getAttribute('src') || '').trim();
      if (src && !src.startsWith('data:image/svg+xml')) {
        const html = buildPortraitPreview(src, 'รูปถ่ายนักศึกษา', 'ตัวอย่างขนาดขยาย');
        if (html) return { trigger: avatarImg, html };
      }
    }

    // 12. ID card / Passport copy hover preview (inline thumbnail or "ดูสำเนาบัตร" button)
    const idCardEl = targetEl.closest('[data-oca-hover="idcard"], button[onclick*="ocaViewStudentIdCard"]');
    if (idCardEl) {
      const directUrl = String(idCardEl.dataset?.idcardUrl || (idCardEl.tagName === 'IMG' ? idCardEl.getAttribute('src') : '') || '').trim();
      if (directUrl && /^(https?:\/\/|data:image\/)/i.test(directUrl)) {
        const body = '<div style="text-align:center;"><img src="' + esc(directUrl) + '" alt="ID Card Copy" style="max-width:440px; max-height:300px; width:100%; object-fit:contain; border-radius:8px; border:1px solid #cbd5e1; background:#f8fafc;"></div>';
        return { trigger: idCardEl, html: buildShell('สำเนาบัตรประชาชน / พาสปอร์ต', 'คลิกเพื่อขยายเต็มจอ', body) };
      }
      const sidAttr = String(idCardEl.dataset?.idcardSid || '').trim();
      if (sidAttr && global.OcaIdCardDraft && typeof global.OcaIdCardDraft.getIdCardSignedUrl === 'function') {
        const sb = global._supabase || null;
        if (sb) {
          global.OcaIdCardDraft.getIdCardSignedUrl(sb, sidAttr, false).then((u) => {
            if (!u || !idCardEl.matches(':hover')) return;
            idCardEl.dataset.idcardUrl = u;
            const body = '<div style="text-align:center;"><img src="' + esc(u) + '" alt="ID Card Copy" style="max-width:440px; max-height:300px; width:100%; object-fit:contain; border-radius:8px; border:1px solid #cbd5e1; background:#f8fafc;"></div>';
            show(idCardEl, buildShell('สำเนาบัตรประชาชน / พาสปอร์ต', sidAttr, body));
          }).catch(() => {});
        }
      }
    }

    // 13. Pending Card Queue row details (#tbodyPendingCardQueue — CR-80 pre-print check)
    const cqCell = targetEl.closest('#tbodyPendingCardQueue td:nth-child(1), #tbodyPendingCardQueue td:nth-child(2), #tbodyPendingCardQueue td:nth-child(3)');
    if (cqCell && !targetEl.closest('img')) {
      const tr = cqCell.closest('tr');
      const sid = extractStudentId(tr);
      const html = sid ? buildCardQueueStudentPreview(sid, data) : null;
      if (html) return { trigger: cqCell, html };
    }

    // 14. Analytics Reports (Report 1 Room Notice, Report 4 Attendance, Report 9 Deferral, Report 14 New Students)
    const repCell = targetEl.closest('#tbodyRosterPreview td:nth-child(2), #tbodyRosterPreview td:nth-child(3), #subviewReportAttTrack tbody td:nth-child(2), #subviewReportAttTrack tbody td:nth-child(3), #tbodyReportDeferral td:nth-child(2), #tbodyReportDeferral td:nth-child(3), #subviewReportNewStudents tbody td:nth-child(2), #subviewReportNewStudents tbody td:nth-child(3)');
    if (repCell) {
      const tr = repCell.closest('tr');
      const sid = extractStudentId(tr);
      const html = sid ? buildRichStudentContactPreview(sid, data, 'ข้อมูลติดต่อด่วน') : null;
      if (html) return { trigger: repCell, html };
    }

    // 15. Teacher Portal class roster (#tabTeacher tbody)
    const tchCell = targetEl.closest('#tabTeacher tbody td:nth-child(1), #tabTeacher tbody td:nth-child(2), #tabTeacher tbody td:nth-child(3)');
    if (tchCell) {
      const tr = tchCell.closest('tr');
      const sid = extractStudentId(tr);
      const html = sid ? buildRichStudentContactPreview(sid, data, 'นักศึกษาในชั้นเรียน') : null;
      if (html) return { trigger: tchCell, html };
    }

    // 16. Textbook Scanner Claim Logs (#tbodyClaimHistoryLogs) & Catalog (#tbodyTextbooksCatalog)
    const claimCell = targetEl.closest('#tbodyClaimHistoryLogs td:nth-child(2), #tbodyClaimHistoryLogs td:nth-child(3), #tbodyClaimHistoryLogs td:nth-child(4)');
    if (claimCell) {
      const tr = claimCell.closest('tr');
      const rcNo = extractReceiptNo(tr);
      const sid = extractStudentId(tr);
      const html = sid ? buildTextbookEntitlementPreview(sid, data) : (rcNo ? buildReceiptPreview(rcNo, data) : null);
      if (html) return { trigger: claimCell, html };
    }
    const tbCell = targetEl.closest('#tbodyTextbooksCatalog td:nth-child(1), #tbodyTextbooksCatalog td:nth-child(2)');
    if (tbCell) {
      const tr = tbCell.closest('tr');
      const html = buildTextbookCatalogPreview(tr, data);
      if (html) return { trigger: tbCell, html };
    }

    // 17. HSK Exam Room Notice (#tbodyReportExamRooms) & HSK Result Shipping (#tbodyHskResultShipping)
    const hskShipCell = targetEl.closest('#tbodyHskResultShipping td:nth-child(2), #tbodyHskResultShipping td:nth-child(3), #tbodyHskResultShipping td:nth-child(4), #tbodyHskResultShipping td:nth-child(6)');
    if (hskShipCell) {
      const tr = hskShipCell.closest('tr');
      const html = buildHskRowSummaryPreview(tr, 'จัดส่งผลสอบ HSK / YCT');
      if (html) return { trigger: hskShipCell, html };
    }
    const hskRoomCell = targetEl.closest('#tbodyReportExamRooms td:nth-child(2), #tbodyReportExamRooms td:nth-child(3), #tbodyReportExamRooms td:nth-child(4)');
    if (hskRoomCell) {
      const tr = hskRoomCell.closest('tr');
      const sid = extractStudentId(tr);
      const html = (sid && buildRichStudentContactPreview(sid, data, 'ผู้เข้าสอบ HSK / YCT')) || buildHskRowSummaryPreview(tr, 'ใบแจ้งห้องสอบ HSK / YCT');
      if (html) return { trigger: hskRoomCell, html };
    }

    // 18. Financial Hub (Embedded Slip Queue, HSK Slip Queue & Daily Finance Summary)
    const finSlipCard = targetEl.closest('#boxFinancialEmbeddedSlipsQueue [data-slip-id], #boxFinancialEmbeddedSlipsQueue .oca-slip-card-header, #boxHskCenterSlips [data-slip-id], #tbodyFinanceDaily td:nth-child(1), #tbodyFinanceDaily td:nth-child(2), #tbodyFinanceDaily td:nth-child(3)');
    if (finSlipCard && !targetEl.closest('img') && !targetEl.closest('button')) {
      const scope = finSlipCard.closest('tr') || finSlipCard;
      const rcNo = extractReceiptNo(scope);
      const sid = extractStudentId(scope);
      const html = sid ? buildFinancialStudentCheckPreview(sid, data) : (rcNo ? buildReceiptPreview(rcNo, data) : null);
      if (html) return { trigger: finSlipCard, html };
    }

    return null;
  }

  function extractStudentId(el) {
    if (!el) return '';
    const txt = String(el.textContent || '');
    const m = txt.match(/\b(\d{7})\b/);
    return m ? m[1] : '';
  }

  function extractReceiptNo(el) {
    if (!el) return '';
    const txt = String(el.textContent || '');
    const m = txt.match(/\b((?:RC|BK|EX|OR|INV|R)\d{2,}[-\w]*)\b/i);
    return m ? m[1] : '';
  }

  function findStudentById(sid, data) {
    const students = Array.isArray(data.students) ? data.students : [];
    const target = String(sid || '').trim();
    return students.find(x => String(x.studentId || x.student_id || (Array.isArray(x) ? x[0] : '')).trim() === target) || null;
  }

  function buildCardQueueStudentPreview(sid, data) {
    const s = findStudentById(sid, data);
    if (!s) return null;
    const nameTh = s.fullName || s.rawName || (Array.isArray(s) ? s[1] : '-') || '-';
    const nameEn = s.fullNameEn || s.englishName || s.name_en || '-';
    const dob = s.birthDate || s.dob || '-';
    const course = s.course || (Array.isArray(s) ? s[4] : '-') || '-';
    const sched = s.schedule || (Array.isArray(s) ? s[5] : '-') || '-';
    const phone = s.phone || s.phoneNumber || (Array.isArray(s) ? s[3] : '-') || '-';
    const photo = s.photoUrl || s.photo_url || s.avatarUrl || '';
    const photoHtml = (photo && /^https?:\/\//i.test(photo))
      ? '<div style="text-align:center; margin-bottom:8px;"><img src="' + esc(photo) + '" alt="Photo" style="width:76px; height:96px; object-fit:cover; border-radius:8px; border:1px solid #CBD5E1;"></div>'
      : '';
    const body = photoHtml +
      rowKV('ชื่อ-สกุล (TH)', nameTh) +
      rowKV('ชื่อ-สกุล (EN)', nameEn) +
      rowKV('วันเกิด', dob) +
      rowKV('คอร์สเรียน', course) +
      rowKV('รอบเวลา', sched) +
      rowKV('เบอร์โทร', phone) +
      rowKV('สถานะ', s.status || 'พร้อมเรียน');
    return buildShell('<i class="fa-solid fa-id-card"></i> ตรวจข้อมูลบัตร CR-80: ' + esc(sid), 'ก่อนพิมพ์บัตร', body);
  }

  function buildRichStudentContactPreview(sid, data, badgeTxt) {
    const s = findStudentById(sid, data);
    if (!s) return null;
    const receipts = Array.isArray(data.receipts) ? data.receipts : [];
    const myRcpts = receipts.filter(r => String(r.buyerId || r.buyer_id || '').trim() === String(sid).trim());
    const latestRc = myRcpts[0] || null;
    const photo = s.photoUrl || s.photo_url || s.avatarUrl || '';
    const name = s.fullName || s.rawName || (Array.isArray(s) ? s[1] : '-') || '-';
    const phone = s.phone || s.phoneNumber || (Array.isArray(s) ? s[3] : '-') || '-';
    const headHtml = (photo && /^https?:\/\//i.test(photo))
      ? '<div style="display:flex; align-items:center; gap:10px; margin-bottom:8px;"><img src="' + esc(photo) + '" alt="Avatar" style="width:52px; height:64px; object-fit:cover; border-radius:8px; border:1px solid #CBD5E1; flex-shrink:0;"><div><div style="font-weight:800;">' + esc(name) + '</div><div style="font-size:11px; opacity:0.8;">' + esc(s.fullNameEn || s.englishName || sid) + '</div></div></div>'
      : '';
    const body = headHtml +
      (!headHtml ? rowKV('ชื่อ-นามสกุล', name) : '') +
      rowKV('เบอร์โทร', phone) +
      rowKV('LINE ID', s.lineId || '-') +
      rowKV('คอร์ส / รอบ', (s.course || '-') + (s.schedule ? ' • ' + s.schedule : '')) +
      rowKV('สถานะ', s.status || 'พร้อมเรียน') +
      (latestRc ? rowKV('ใบเสร็จล่าสุด', (latestRc.receiptNo || latestRc.receipt_no || '-') + ' (' + fmtMoney(latestRc.grandTotal ?? latestRc.grand_total ?? 0) + ')') : '');
    return buildShell('<i class="fa-solid fa-user-graduate"></i> นักศึกษา ' + esc(sid), badgeTxt || 'Quick View', body);
  }

  function buildTextbookEntitlementPreview(sid, data) {
    const s = findStudentById(sid, data);
    const receipts = Array.isArray(data.receipts) ? data.receipts : [];
    const myRcpts = receipts.filter(r => String(r.buyerId || r.buyer_id || '').trim() === String(sid).trim()).slice(0, 6);
    if (!s && myRcpts.length === 0) return null;
    const listHtml = myRcpts.length > 0
      ? '<div class="oca-hp-box">' + myRcpts.map(r => '<div style="padding:3px 0; border-bottom:1px dashed rgba(148,163,184,0.35);"><strong>' + esc(r.receiptNo || r.receipt_no || '-') + '</strong>: ' + esc(r.itemName || r.item_name || '-') + ' <span style="opacity:0.85;">[' + esc(r.claimStatus || r.claim_status || 'รอรับ') + ']</span></div>').join('') + '</div>'
      : '<div class="oca-hp-box">ยังไม่มีรายการใบเสร็จตำราในระบบ</div>';
    const body =
      rowKV('นักศึกษา', s ? (s.fullName || s.rawName || sid) : sid) +
      rowKV('วิธีรับตำรา', (s && s.deliveryMethod) || '-') +
      listHtml;
    return buildShell('<i class="fa-solid fa-book-bookmark"></i> สิทธิ์รับตำรา: ' + esc(sid), myRcpts.length + ' รายการ', body);
  }

  function buildTextbookCatalogPreview(tr, data) {
    if (!tr || !tr.cells || tr.cells.length < 2) return null;
    const bookName = String(tr.cells[0].textContent || tr.cells[1].textContent || '').trim();
    if (!bookName) return null;
    const courses = Array.isArray(data.courses) ? data.courses : [];
    const linked = courses.filter(c => String(c.linked_book || '').toLowerCase().includes(bookName.slice(0, 12).toLowerCase())).slice(0, 6);
    const cellSummary = Array.from(tr.cells).slice(0, 4).map(td => td.textContent.trim()).filter(Boolean).join(' • ');
    const body =
      rowKV('รายการตำรา', cellSummary) +
      rowKV('คอร์สที่ใช้ตำรานี้', linked.length > 0 ? linked.map(c => c.code || c.name).join(', ') : 'ตรวจสอบในเมนูรายวิชาที่เปิดสอน');
    return buildShell('<i class="fa-solid fa-boxes-stacked"></i> คลังตำราเรียน', linked.length ? (linked.length + ' คอร์ส') : 'คลัง', body);
  }

  function buildHskRowSummaryPreview(tr, titleTxt) {
    if (!tr || !tr.cells || tr.cells.length < 3) return null;
    const cells = Array.from(tr.cells).map(td => String(td.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (cells.length === 0) return null;
    const body = cells.slice(0, 6).map((txt, i) => rowKV('ข้อมูล #' + (i + 1), txt)).join('');
    return buildShell('<i class="fa-solid fa-certificate"></i> ' + esc(titleTxt), 'HSK / YCT', body);
  }

  function buildFinancialStudentCheckPreview(sid, data) {
    const s = findStudentById(sid, data);
    const receipts = Array.isArray(data.receipts) ? data.receipts : [];
    const myRcpts = receipts.filter(r => String(r.buyerId || r.buyer_id || '').trim() === String(sid).trim());
    const totalPaid = myRcpts.reduce((acc, r) => acc + Number(r.grandTotal ?? r.grand_total ?? 0), 0);
    const stuType = myRcpts.length <= 1 ? 'นักศึกษาใหม่ / ยังไม่มีประวัติเดิม' : ('นักศึกษาเก่า (' + myRcpts.length + ' ใบเสร็จ)');
    const body =
      rowKV('ชื่อ-นามสกุล', s ? (s.fullName || s.rawName || sid) : sid) +
      rowKV('ประเภทผู้เรียน', stuType) +
      rowKV('ยอดชำระสะสม', fmtMoney(totalPaid)) +
      rowKV('คอร์ส / รอบ', s ? ((s.course || '-') + (s.schedule ? ' • ' + s.schedule : '')) : '-') +
      rowKV('เบอร์โทร', s ? (s.phone || s.phoneNumber || '-') : '-');
    return buildShell('<i class="fa-solid fa-coins"></i> ตรวจประวัติการเงิน: ' + esc(sid), myRcpts.length + ' บิล', body);
  }

  function buildPortraitPreview(urlRaw, titleTxt, badgeTxt) {
    const u = String(urlRaw || '').trim();
    if (!u || !/^(https?:\/\/|data:image\/)/i.test(u) || u.startsWith('data:image/svg+xml')) return null;
    const body = '<div style="text-align:center;"><img src="' + esc(u) + '" alt="Preview" style="max-width:240px; max-height:290px; object-fit:contain; border-radius:8px; border:1px solid #cbd5e1; background:#f8fafc;"></div>';
    return buildShell(esc(titleTxt || 'ตัวอย่างรูปภาพ'), badgeTxt || '', body);
  }

  function buildSlipPreview(urlRaw) {
    const u = String(urlRaw || '').trim();
    if (!u || !/^(https?:\/\/|data:image\/)/i.test(u)) return null;
    const body = '<div style="text-align:center;"><img src="' + esc(u) + '" alt="Slip Preview" style="max-width:100%; max-height:290px; object-fit:contain; border-radius:8px; border:1px solid #cbd5e1; background:#f8fafc;"></div>';
    return buildShell('ตัวอย่างสลิปโอนเงิน', 'คลิกเพื่อขยายเต็มจอ', body);
  }

  function buildAuditLogPreview(idx) {
    const list = Array.isArray(global._lastRenderedAuditLogs) ? global._lastRenderedAuditLogs : [];
    const item = list[idx];
    if (!item) return null;
    const fullName = item.fullName || item.full_name || item.username || '-';
    const uname = item.username || '-';
    const role = item.role || 'Staff';
    const ts = item.timestamp || item.created_at || '-';
    const tsText = (typeof global.formatThaiDateTime === 'function') ? global.formatThaiDateTime(ts) : String(ts).substring(0, 19).replace('T', ' ');
    const devId = item.deviceId || item.device_id || '-';
    const ip = item.ip_address || item.ipAddress || '-';
    const devInfo = item.deviceInfo || item.device_info || '-';
    const meta = (typeof global.parseDetailedAuditMeta === 'function') ? global.parseDetailedAuditMeta(item.details) : { summary: item.details || '-', diffs: [] };
    const statusTxt = item.status === 'SUCCESS' ? '✓ สำเร็จ (SUCCESS)' : '✕ ล้มเหลว (FAILED)';
    const body =
      rowKV('ผู้ใช้งาน', fullName) +
      rowKV('Username / สิทธิ์', `@${uname} • ${role}`) +
      rowKV('วัน-เวลา', tsText) +
      rowKV('รหัสเครื่อง', devId) +
      rowKV('IP Address', ip) +
      rowKV('อุปกรณ์', devInfo) +
      rowKV('สถานะ', statusTxt) +
      '<div style="margin-top:8px; padding:7px 9px; border-radius:8px; background:#f8fafc; border:1px solid #e2e8f0; color:#0f172a; white-space:pre-wrap; word-break:break-word;">' +
      esc(meta.summary || item.details || '-') +
      '</div>';
    return buildShell('บันทึกกิจกรรม: ' + esc(item.action || '-'), (meta.diffs && meta.diffs.length ? (meta.diffs.length + ' diffs') : role), body);
  }

  function show(triggerEl, html) {
    if (!triggerEl || !html) return;
    if (_hideTimer) { clearTimeout(_hideTimer); _hideTimer = null; }
    const pop = getOrCreatePopover();
    pop.innerHTML = html;
    pop.style.visibility = 'hidden';
    pop.style.display = 'block';
    const rect = triggerEl.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const popW = Math.min(Math.max(popRect.width || 340, 300), Math.min(480, window.innerWidth - 24));
    const popH = Math.min(popRect.height || 220, 380);
    pop.style.width = popW + 'px';
    let left = rect.left;
    if (left + popW > window.innerWidth - 12) left = Math.max(12, window.innerWidth - popW - 12);
    if (left < 12) left = 12;
    let top = rect.bottom + 8;
    if (top + popH > window.innerHeight - 12) {
      const aboveTop = rect.top - popH - 8;
      top = aboveTop >= 12 ? aboveTop : Math.max(12, window.innerHeight - popH - 12);
    }
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
    pop.style.visibility = 'visible';
    _activeTrigger = triggerEl;
  }

  document.addEventListener('mouseover', (ev) => {
    const p = document.getElementById(POPOVER_ID);
    if (p && p.contains(ev.target)) return;
    const res = resolveTarget(ev.target);
    if (!res) return;
    if (_hideTimer) { clearTimeout(_hideTimer); _hideTimer = null; }
    if (_activeTrigger === res.trigger && p && p.style.display !== 'none') return;
    if (_openTimer) clearTimeout(_openTimer);
    _openTimer = setTimeout(() => {
      show(res.trigger, res.html);
    }, 180);
  });

  document.addEventListener('mouseout', (ev) => {
    const p = document.getElementById(POPOVER_ID);
    if (!p || p.style.display === 'none') {
      if (_openTimer) { clearTimeout(_openTimer); _openTimer = null; }
      return;
    }
    if (ev && ev.buttons > 0) return;
    const rel = ev.relatedTarget;
    if (rel && (p.contains(rel) || (_activeTrigger && _activeTrigger.contains && _activeTrigger.contains(rel)))) return;
    scheduleHide();
  });

  global.OcaHoverPopover = { show, hide, resolveTarget };
})(window);
