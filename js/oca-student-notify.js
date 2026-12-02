/**
 * OCA Student Receipt & Push Notification Bridge (v357)
 * Called by Staff Portal after saveReceipt succeeds (runs in parallel with email).
 * Persists atomic notification in fee_settings, broadcasts Realtime, and invokes
 * optional Edge Function 'send-student-push' when enabled.
 */
(function (global) {
  'use strict';

  async function notifyReceiptIssued(studentId, receiptNo, itemName, grandTotal, extra) {
    const sid = String(studentId || '').trim();
    const rcNo = String(receiptNo || '').trim();
    const sb = global._supabase;
    if (!sid || !rcNo || !sb) return false;
    const opts = (extra && typeof extra === 'object') ? extra : {};
    const deliv = String(opts.deliveryMethod || '');
    const isMail = /ไปรษณีย์|พัสดุ|EMS|KERRY|MAIL|SHIP/i.test(deliv);
    const tbNote = opts.hasTextbook
      ? (isMail ? ' • รอจัดส่งตำราทางไปรษณีย์' : ' • พร้อมรับตำราที่สถาบัน')
      : '';
    const varNote = opts.varianceNote ? (' • ' + String(opts.varianceNote).trim()) : '';
    try {
      const safeName = ('ใบเสร็จ #' + rcNo + ' ' + String(itemName || '') + tbNote).slice(0, 90);
      const { error: upErr } = await sb.from('fee_settings').upsert([{
        key: 'student_notif:' + sid,
        name: safeName,
        amount: Number(grandTotal || 0),
        mode: ('RECEIPT:' + rcNo).slice(0, 90),
        updated_at: new Date().toISOString()
      }], { onConflict: 'key' });
      if (upErr) console.warn('[OcaStudentNotify] fee_settings upsert warning:', upErr.message || upErr);

      if (typeof sb.channel === 'function') {
        const ch = sb.channel('oca_student_notif_' + sid);
        const safetyTimer = setTimeout(() => {
          try { if (typeof sb.removeChannel === 'function') sb.removeChannel(ch); } catch (_) {}
        }, 8000);
        ch.subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            ch.send({
              type: 'broadcast',
              event: 'student_receipt_issued',
              payload: {
                studentId: sid,
                receiptNo: rcNo,
                itemName: String(itemName || '') + tbNote + varNote,
                grandTotal: Number(grandTotal || 0),
                ts: Date.now()
              }
            }).finally(() => {
              clearTimeout(safetyTimer);
              if (typeof sb.removeChannel === 'function') sb.removeChannel(ch);
            });
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            clearTimeout(safetyTimer);
            if (typeof sb.removeChannel === 'function') sb.removeChannel(ch);
          }
        });
      }

      const { data: pushFlag, error: flagErr } = await sb
        .from('fee_settings')
        .select('amount')
        .eq('key', 'student_push_enabled')
        .maybeSingle();
      if (!flagErr && pushFlag && Number(pushFlag.amount) === 1 && sb.functions && typeof sb.functions.invoke === 'function') {
        const pushBody = (String(itemName || 'คอร์สเรียน OCA') + ' • ฿' + Number(grandTotal || 0).toLocaleString('en-US') + tbNote + varNote).slice(0, 180);
        const { error: fnErr } = await sb.functions.invoke('send-student-push', {
          body: {
            studentId: sid,
            receiptNo: rcNo,
            title: 'ออกใบเสร็จรับเงินแล้ว #' + rcNo,
            body: pushBody,
            url: './student/?tab=finance'
          }
        });
        if (fnErr) console.warn('[OcaStudentNotify] Edge push warning:', fnErr.message || fnErr);
      }
      return true;
    } catch (err) {
      console.warn('[OcaStudentNotify.notifyReceiptIssued] warning:', err);
      return false;
    }
  }

  async function notifyNoticePublished(sb, title, body) {
    try {
      if (!sb) return false;
      const { data: pushFlag, error: flagErr } = await sb
        .from('fee_settings')
        .select('amount')
        .eq('key', 'student_push_enabled')
        .maybeSingle();
      if (!flagErr && pushFlag && Number(pushFlag.amount) === 1 && sb.functions && typeof sb.functions.invoke === 'function') {
        const { error: fnErr } = await sb.functions.invoke('send-student-push', {
          body: {
            studentId: 'ALL',
            title: String(title || 'ประกาศใหม่จากสถาบัน OCA').slice(0, 100),
            body: String(body || 'กรุณาเปิดแอปนักศึกษาเพื่อดูรายละเอียด').slice(0, 180),
            url: './index.html?tab=home'
          }
        });
        if (fnErr) console.warn('[OcaStudentNotify] Notice push warning:', fnErr.message || fnErr);
      }
      return true;
    } catch (err) {
      console.warn('[OcaStudentNotify.notifyNoticePublished] warning:', err);
      return false;
    }
  }

  async function notifySlipRejected(studentId, reason, course) {
    try {
      const sb = global._supabase;
      const sid = String(studentId || '').trim();
      if (!sb || !sid) return false;
      const nowIso = new Date().toISOString();
      const shortReason = String(reason || 'สลิปไม่ผ่านการตรวจสอบ').trim();
      const shortCourse = String(course || '').trim();
      const msgName = (`สลิปไม่ผ่าน (${shortCourse ? shortCourse + ': ' : ''}${shortReason})`).slice(0, 90);
      const { error: upErr } = await sb.from('fee_settings').upsert([{
        key: 'student_notif:' + sid,
        name: msgName,
        amount: 0,
        mode: 'SLIP_REJECTED',
        updated_at: nowIso
      }], { onConflict: 'key' });
      if (upErr) console.warn('[OcaStudentNotify.notifySlipRejected] upsert warning:', upErr.message || upErr);
      try {
        const ch = sb.channel('oca_student_notif_' + sid);
        const safetyTimer = setTimeout(() => {
          try { sb.removeChannel(ch); } catch (_) {}
        }, 8000);
        ch.subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            ch.send({
              type: 'broadcast',
              event: 'student_notif',
              payload: { student_id: sid, mode: 'SLIP_REJECTED', reason: shortReason, course: shortCourse, ts: nowIso }
            }).then(
              () => { clearTimeout(safetyTimer); try { sb.removeChannel(ch); } catch (_) {} },
              () => { clearTimeout(safetyTimer); try { sb.removeChannel(ch); } catch (_) {} }
            );
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            clearTimeout(safetyTimer);
            try { sb.removeChannel(ch); } catch (_) {}
          }
        });
      } catch (_) {}
      try {
        const { data: pushFlag, error: flagErr } = await sb.from('fee_settings').select('amount').eq('key', 'student_push_enabled').maybeSingle();
        if (!flagErr && pushFlag && Number(pushFlag.amount) === 1 && sb.functions && typeof sb.functions.invoke === 'function') {
          const { error: fnErr } = await sb.functions.invoke('send-student-push', {
            body: {
              studentId: sid,
              title: 'แจ้งเตือนการตรวจสลิป (OCA)',
              body: `สลิปไม่ผ่าน: ${shortReason}`.slice(0, 180),
              url: './index.html?tab=finance'
            }
          });
          if (fnErr) console.warn('[OcaStudentNotify] Reject push warning:', fnErr.message || fnErr);
        }
      } catch (_) {}
      return true;
    } catch (err) {
      console.warn('[OcaStudentNotify.notifySlipRejected] warning:', err);
      return false;
    }
  }

  async function notifyStudentEvent(studentId, eventType, title, body, opts) {
    const sid = String(studentId || '').trim();
    const sb = global._supabase;
    if (!sid || !sb) return false;
    const ev = String(eventType || 'ACTIVITY').trim().toUpperCase();
    const o = (opts && typeof opts === 'object') ? opts : {};
    const ref = String(o.ref || '').trim();
    const nowIso = new Date().toISOString();
    const msgName = (String(title || '') + (body ? ' - ' + String(body) : '')).slice(0, 90);
    const modeVal = (ref ? (ev + ':' + ref) : ev).slice(0, 90);
    try {
      const { error: upErr } = await sb.from('fee_settings').upsert([{
        key: 'student_notif:' + sid,
        name: msgName,
        amount: Number(o.amount || 0),
        mode: modeVal,
        updated_at: nowIso
      }], { onConflict: 'key' });
      if (upErr) console.warn('[OcaStudentNotify.notifyStudentEvent] upsert warning:', upErr.message || upErr);

      if (typeof sb.channel === 'function') {
        try {
          const ch = sb.channel('oca_student_notif_' + sid);
          const safetyTimer = setTimeout(() => {
            try { if (typeof sb.removeChannel === 'function') sb.removeChannel(ch); } catch (_) {}
          }, 8000);
          ch.subscribe((status) => {
            if (status === 'SUBSCRIBED') {
              ch.send({
                type: 'broadcast',
                event: 'student_activity_notif',
                payload: {
                  studentId: sid,
                  eventType: ev,
                  ref,
                  title: String(title || ''),
                  body: String(body || ''),
                  amount: Number(o.amount || 0),
                  url: o.url || './student/?tab=home',
                  ts: Date.now()
                }
              }).finally(() => {
                clearTimeout(safetyTimer);
                if (typeof sb.removeChannel === 'function') sb.removeChannel(ch);
              });
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
              clearTimeout(safetyTimer);
              if (typeof sb.removeChannel === 'function') sb.removeChannel(ch);
            }
          });
        } catch (_) {}
      }

      const { data: pushFlag, error: flagErr } = await sb
        .from('fee_settings')
        .select('amount')
        .eq('key', 'student_push_enabled')
        .maybeSingle();
      if (!flagErr && pushFlag && Number(pushFlag.amount) === 1 && sb.functions && typeof sb.functions.invoke === 'function') {
        const { error: fnErr } = await sb.functions.invoke('send-student-push', {
          body: {
            studentId: sid,
            receiptNo: ref,
            title: String(title || 'แจ้งเตือนจากสถาบัน OCA').slice(0, 100),
            body: String(body || msgName).slice(0, 180),
            url: o.url || './student/?tab=finance'
          }
        });
        if (fnErr) console.warn('[OcaStudentNotify.notifyStudentEvent] push warning:', fnErr.message || fnErr);
      }
      return true;
    } catch (err) {
      console.warn('[OcaStudentNotify.notifyStudentEvent] warning:', err);
      return false;
    }
  }

  async function notifySlipShortfall(studentId, shortfall, actualTransfer) {
    const sf = Math.max(0, Number(shortfall || 0));
    const act = Math.max(0, Number(actualTransfer || 0));
    return notifyStudentEvent(
      studentId,
      'SHORTFALL',
      'ยอดโอนยังไม่ครบตามกำหนด',
      `โอนแล้ว ฿${act.toLocaleString('en-US')} • กรุณาโอนส่วนต่างเพิ่มอีก ฿${sf.toLocaleString('en-US')}`,
      { amount: sf, url: './student/?tab=finance' }
    );
  }

  global.OcaStudentNotify = {
    notifyReceiptIssued,
    notifyNoticePublished,
    notifySlipRejected,
    notifyStudentEvent,
    notifySlipShortfall
  };
})(window);
