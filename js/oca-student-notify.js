/**
 * OCA Student Receipt & Push Notification Bridge (v357)
 * Called by Staff Portal after saveReceipt succeeds (runs in parallel with email).
 * Persists atomic notification in fee_settings, broadcasts Realtime, and invokes
 * optional Edge Function 'send-student-push' when enabled.
 */
(function (global) {
  'use strict';

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  async function resolveStudentCode(sb, rawSid) {
    const s = String(rawSid || '').trim();
    if (!s || !sb || !UUID_RE.test(s)) return s;
    try {
      const { data, error } = await sb.from('students').select('student_id').eq('id', s).maybeSingle();
      if (!error && data && data.student_id) return String(data.student_id).trim();
    } catch (_) {}
    return s;
  }

  function broadcastToStudentChannel(sb, sid, eventName, payload) {
    if (!sb || !sid || typeof sb.channel !== 'function') return;
    try {
      const ch = sb.channel('oca_student_notif_' + sid);
      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        clearTimeout(safetyTimer);
        try { if (typeof sb.removeChannel === 'function') sb.removeChannel(ch); } catch (_) {}
      };
      const safetyTimer = setTimeout(cleanup, 8000);
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          ch.send({
            type: 'broadcast',
            event: eventName,
            payload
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

  async function notifyReceiptIssued(studentId, receiptNo, itemName, grandTotal, extra) {
    const rcNo = String(receiptNo || '').trim();
    const sb = global._supabase;
    const sid = await resolveStudentCode(sb, studentId);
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
        mode: ('RECEIPT:' + rcNo).slice(0, 50),
        updated_at: new Date().toISOString()
      }], { onConflict: 'key' });
      if (upErr) console.warn('[OcaStudentNotify] fee_settings upsert warning:', upErr.message || upErr);

      broadcastToStudentChannel(sb, sid, 'student_receipt_issued', {
        studentId: sid,
        receiptNo: rcNo,
        itemName: String(itemName || '') + tbNote + varNote,
        grandTotal: Number(grandTotal || 0),
        ts: Date.now()
      });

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

  async function notifyNoticePublished(sb, title, body, imageUrl) {
    try {
      if (!sb) return false;
      const targetSids = arguments.length > 4 ? arguments[4] : null;
      const safeImg = (imageUrl && /^https?:\/\//i.test(String(imageUrl).trim())) ? String(imageUrl).trim() : '';
      const safeTitle = String(title || 'ประกาศใหม่จากสถาบัน OCA').slice(0, 100);
      const safeBody = String(body || 'กรุณาเปิดแอปนักศึกษาเพื่อดูรายละเอียด').slice(0, 180);
      const targets = Array.isArray(targetSids)
        ? targetSids.map(s => String(s || '').trim()).filter(Boolean)
        : [];
      const channels = targets.length > 0 ? targets : ['ALL'];
      if (targets.length === 0) {
        broadcastToStudentChannel(sb, 'ALL', 'student_broadcast_notice', {
          title: safeTitle,
          body: safeBody,
          image: safeImg,
          ts: Date.now()
        });
      } else {
        const bcastBatchSize = 10;
        for (let i = 0; i < targets.length; i += bcastBatchSize) {
          targets.slice(i, i + bcastBatchSize).forEach((chSid) => {
            broadcastToStudentChannel(sb, chSid, 'student_broadcast_notice', {
              studentId: chSid,
              targeted: true,
              title: safeTitle,
              body: safeBody,
              image: safeImg,
              ts: Date.now()
            });
          });
          if (i + bcastBatchSize < targets.length) await new Promise((r) => setTimeout(r, 150));
        }
      }

      const { data: pushFlag, error: flagErr } = await sb
        .from('fee_settings')
        .select('amount')
        .eq('key', 'student_push_enabled')
        .maybeSingle();
      let totalSent = 0;
      let totalFailed = 0;
      if (!flagErr && pushFlag && Number(pushFlag.amount) === 1 && sb.functions && typeof sb.functions.invoke === 'function') {
        const isAll = channels.length === 1 && channels[0] === 'ALL';
        const batchSize = 500;
        if (isAll || channels.length === 1) {
          const pushPayload = {
            studentId: channels[0],
            title: safeTitle,
            body: safeBody,
            url: './student/?tab=home'
          };
          if (safeImg) pushPayload.image = safeImg;
          const { data: fnData, error: fnErr } = await sb.functions.invoke('send-student-push', { body: pushPayload });
          if (fnErr) console.warn('[OcaStudentNotify] Notice push warning:', channels[0], fnErr.message || fnErr);
          else if (fnData) { totalSent += Number(fnData.sent || 0); totalFailed += Number(fnData.failed || 0); }
        } else {
          for (let i = 0; i < channels.length; i += batchSize) {
            const chunk = channels.slice(i, i + batchSize);
            const pushPayload = {
              studentIds: chunk,
              title: safeTitle,
              body: safeBody,
              url: './student/?tab=home'
            };
            if (safeImg) pushPayload.image = safeImg;
            const { data: fnData, error: fnErr } = await sb.functions.invoke('send-student-push', { body: pushPayload });
            if (fnErr) console.warn('[OcaStudentNotify] Notice batch push warning:', chunk.length, fnErr.message || fnErr);
            else if (fnData) { totalSent += Number(fnData.sent || 0); totalFailed += Number(fnData.failed || 0); }
          }
        }
      }
      return { success: totalSent > 0, sent: totalSent, failed: totalFailed };
    } catch (err) {
      console.warn('[OcaStudentNotify.notifyNoticePublished] warning:', err);
      return { success: false, sent: 0, failed: 0 };
    }
  }

  async function notifySlipRejected(studentId, reason, course) {
    try {
      const sb = global._supabase;
      const sid = await resolveStudentCode(sb, studentId);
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
      broadcastToStudentChannel(sb, sid, 'student_notif', {
        student_id: sid,
        mode: 'SLIP_REJECTED',
        reason: shortReason,
        course: shortCourse,
        ts: nowIso
      });
      try {
        const { data: pushFlag, error: flagErr } = await sb.from('fee_settings').select('amount').eq('key', 'student_push_enabled').maybeSingle();
        if (!flagErr && pushFlag && Number(pushFlag.amount) === 1 && sb.functions && typeof sb.functions.invoke === 'function') {
          const { error: fnErr } = await sb.functions.invoke('send-student-push', {
            body: {
              studentId: sid,
              title: 'แจ้งเตือนการตรวจสลิป (OCA)',
              body: `สลิปไม่ผ่าน: ${shortReason}`.slice(0, 180),
              url: './student/?tab=finance'
            }
          });
          if (fnErr) console.warn('[OcaStudentNotify] Reject push warning:', fnErr.message || fnErr);
        }
      } catch (pushErr) {
        console.warn('[OcaStudentNotify] Reject push exception:', pushErr && pushErr.message ? pushErr.message : pushErr);
      }
      return true;
    } catch (err) {
      console.warn('[OcaStudentNotify.notifySlipRejected] warning:', err);
      return false;
    }
  }

  async function notifyStudentEvent(studentId, eventType, title, body, opts) {
    const sb = global._supabase;
    const sid = await resolveStudentCode(sb, studentId);
    if (!sid || !sb) return false;
    const ev = String(eventType || 'ACTIVITY').trim().toUpperCase();
    const o = (opts && typeof opts === 'object') ? opts : {};
    const ref = String(o.ref || '').trim();
    const nowIso = new Date().toISOString();
    const msgName = (String(title || '') + (body ? ' - ' + String(body) : '')).slice(0, 90);
    const modeVal = (ref ? (ev + ':' + ref) : ev).slice(0, 50);
    try {
      const { error: upErr } = await sb.from('fee_settings').upsert([{
        key: 'student_notif:' + sid,
        name: msgName,
        amount: Number(o.amount || 0),
        mode: modeVal,
        updated_at: nowIso
      }], { onConflict: 'key' });
      if (upErr) console.warn('[OcaStudentNotify.notifyStudentEvent] upsert warning:', upErr.message || upErr);

      broadcastToStudentChannel(sb, sid, 'student_activity_notif', {
        studentId: sid,
        eventType: ev,
        ref,
        title: String(title || ''),
        body: String(body || ''),
        amount: Number(o.amount || 0),
        url: o.url || './student/?tab=home',
        ts: Date.now()
      });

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
