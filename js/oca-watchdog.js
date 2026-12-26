/**
 * OCA Accounting Anomaly Watchdog (v261)
 * Read-only anomaly scanner for Admin / Manager / Finance / Cashier roles.
 * Detects: (1) Daily Shift Closing cash variance != 0
 *          (2) Daily VOID_RECEIPT spike (>= 3 voids/day)
 *          (3) Stale pending transfer slips (> 24 hours)
 */
(function (global) {
  'use strict';

  // [v745] One-time 60s Update Handoff: keep Staff logged in across PWA Service Worker reloads
  // (Consumed & deleted from localStorage immediately on boot — zero persistent credentials left behind)
  const STAFF_HANDOFF_KEY = 'oca_sw_update_handoff_staff';
  try {
    const rawHandoff = localStorage.getItem(STAFF_HANDOFF_KEY);
    if (rawHandoff) {
      localStorage.removeItem(STAFF_HANDOFF_KEY);
      const h = JSON.parse(rawHandoff);
      if (h && h.ts && (Date.now() - Number(h.ts)) <= 60000) {
        if (h.user && !sessionStorage.getItem('oca_current_user')) sessionStorage.setItem('oca_current_user', h.user);
        if (h.sessSig && !sessionStorage.getItem('oca_sess_sig')) sessionStorage.setItem('oca_sess_sig', h.sessSig);
        if (h.entered && !sessionStorage.getItem('oca_entered_dashboard')) sessionStorage.setItem('oca_entered_dashboard', h.entered);
        if (h.sbAuth && !sessionStorage.getItem('oca_staff_sb_auth')) sessionStorage.setItem('oca_staff_sb_auth', h.sbAuth);
        if (h.alive && !sessionStorage.getItem('oca_session_alive')) sessionStorage.setItem('oca_session_alive', h.alive);
      }
    }
  } catch (_) {}

  function saveStaffUpdateHandoff() {
    try {
      const user = sessionStorage.getItem('oca_current_user');
      if (!user) return false;
      localStorage.setItem(STAFF_HANDOFF_KEY, JSON.stringify({
        ts: Date.now(),
        user,
        sessSig: sessionStorage.getItem('oca_sess_sig') || '',
        entered: sessionStorage.getItem('oca_entered_dashboard') || '',
        sbAuth: sessionStorage.getItem('oca_staff_sb_auth') || '',
        alive: sessionStorage.getItem('oca_session_alive') || '1'
      }));
      return true;
    } catch (_) {
      return false;
    }
  }
  try {
    global.addEventListener('beforeunload', () => {
      try {
        if (sessionStorage.getItem('oca_staff_just_updated') || sessionStorage.getItem('oca_sw_last_reload_ts')) {
          const ts = Number(sessionStorage.getItem('oca_sw_last_reload_ts') || 0);
          if (sessionStorage.getItem('oca_staff_just_updated') || (ts && (Date.now() - ts) < 15000)) {
            saveStaffUpdateHandoff();
          }
        }
      } catch (_) {}
    });
  } catch (_) {}

  function _t(th, en, zh) {
    const lang = String(global._currentSystemLang || 'th').toLowerCase();
    if (lang === 'en') return en || th;
    if (lang === 'zh') return zh || en || th;
    return th;
  }

  const THROTTLE_MS = 5 * 60 * 1000;
  let _lastRunAt = 0;

  function isPrivilegedFinanceRole(role) {
    const r = String(role || '').toLowerCase().trim();
    return ['admin', 'administrator', 'manager', 'finance', 'cashier', 'registrar', 'staff'].some(k => r.includes(k));
  }

  function getTodayBkkYmd() {
    const now = new Date();
    const bkk = new Date(now.getTime() + (7 * 60 + now.getTimezoneOffset()) * 60000);
    const yyyy = bkk.getFullYear();
    const mm = String(bkk.getMonth() + 1).padStart(2, '0');
    const dd = String(bkk.getDate()).padStart(2, '0');
    return { yyyymmdd: `${yyyy}${mm}${dd}`, isoDate: `${yyyy}-${mm}-${dd}` };
  }

  function pushUniqueWatchdogNotifs(alerts) {
    if (!Array.isArray(alerts) || alerts.length === 0) return 0;
    let current = [];
    try {
      current = JSON.parse(localStorage.getItem('oca_notifications') || '[]');
      if (!Array.isArray(current)) current = [];
    } catch (_) {
      current = [];
    }
    const existingIds = new Set(current.map(item => String(item && item.id ? item.id : '')));
    let added = 0;
    for (const alertItem of alerts) {
      if (!existingIds.has(alertItem.id)) {
        current.unshift(alertItem);
        existingIds.add(alertItem.id);
        added++;
      }
    }
    if (added > 0) {
      try {
        localStorage.setItem('oca_notifications', JSON.stringify(current.slice(0, 100)));
      } catch (_) {}
      if (typeof global.renderNotificationBell === 'function') {
        try {
          global.renderNotificationBell(true);
        } catch (_) {}
      }
    }
    return added;
  }

  async function runCheck(supabaseClient, userRole, force = false) {
    if (!supabaseClient || typeof supabaseClient.from !== 'function') {
      return { skipped: true, reason: 'no_client' };
    }
    if (!isPrivilegedFinanceRole(userRole)) {
      return { skipped: true, reason: 'role_excluded' };
    }
    const nowMs = Date.now();
    if (!force && (nowMs - _lastRunAt) < THROTTLE_MS) {
      return { skipped: true, reason: 'throttled' };
    }
    _lastRunAt = nowMs;

    const { yyyymmdd, isoDate } = getTodayBkkYmd();
    const alerts = [];

    try {
      // 1. Shift Closing Cash Variance Check
      const shiftKey = `shift_close_${yyyymmdd}`;
      const { data: shiftRow, error: shiftErr } = await supabaseClient
        .from('fee_settings')
        .select('key, name, updated_at')
        .eq('key', shiftKey)
        .maybeSingle();
      if (shiftErr) {
        console.warn('[OcaWatchdog] shift variance query warning:', shiftErr.message);
      } else if (shiftRow && shiftRow.name) {
        const mVar = String(shiftRow.name).match(/Var:(-?\d+(?:\.\d+)?)/);
        const variance = mVar ? Number(mVar[1]) : 0;
        if (Math.abs(variance) >= 1) {
          alerts.push({
            id: `watchdog_shift_${yyyymmdd}`,
            action: 'ACCOUNTING_WATCHDOG_SHIFT',
            teacher_name: _t('Watchdog บัญชี', 'Accounting Watchdog', '账务监控'),
            details: _t(
              `พบผลต่างเงินสดปิดยอดกะวันที่ ${isoDate}: ${variance > 0 ? '+' : ''}${variance.toLocaleString('en-US')} บาท`,
              `Shift closing cash variance on ${isoDate}: ${variance > 0 ? '+' : ''}${variance.toLocaleString('en-US')} THB`,
              `日结现金差异 (${isoDate}): ${variance > 0 ? '+' : ''}${variance.toLocaleString('en-US')} 泰铢`
            ),
            created_at: shiftRow.updated_at || new Date().toISOString(),
            read: false
          });
        }
      }

      // 2. Daily VOID_RECEIPT Spike Check (>= 3 voids today)
      const dayStartIso = `${isoDate}T00:00:00+07:00`;
      const { data: voidRows, error: voidErr } = await supabaseClient
        .from('security_audit_logs')
        .select('id, created_at')
        .eq('action', 'VOID_RECEIPT')
        .gte('created_at', dayStartIso)
        .limit(20);
      if (voidErr) {
        console.warn('[OcaWatchdog] void spike query warning:', voidErr.message);
      } else if (Array.isArray(voidRows) && voidRows.length >= 3) {
        alerts.push({
          id: `watchdog_void_${yyyymmdd}_${voidRows.length}`,
          action: 'ACCOUNTING_WATCHDOG_VOID',
          teacher_name: _t('Watchdog บัญชี', 'Accounting Watchdog', '财务监管系统'),
          details: _t(`มีการยกเลิกใบเสร็จ (VOID) วันนี้แล้ว ${voidRows.length} ฉบับ โปรดตรวจสอบรายการ`, `${voidRows.length} receipt(s) voided today — please review`, `今日已有 ${voidRows.length} 张收据被作废 (VOID)，请核查`),
          created_at: new Date().toISOString(),
          read: false
        });
      }

      // 3. Stale Pending Slips (> 24 hours)
      const cutoffIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const { data: staleSlips, error: slipErr } = await supabaseClient
        .from('fee_settings')
        .select('key, updated_at')
        .like('key', 'pending_slip:%')
        .lt('updated_at', cutoffIso)
        .limit(50);
      if (slipErr) {
        console.warn('[OcaWatchdog] stale slip query warning:', slipErr.message);
      } else if (Array.isArray(staleSlips) && staleSlips.length > 0) {
        alerts.push({
          id: `watchdog_slip_${yyyymmdd}`,
          action: 'ACCOUNTING_WATCHDOG_SLIP',
          teacher_name: _t('Watchdog บัญชี', 'Accounting Watchdog', '财务监管系统'),
          details: _t(`พบสลิปรอตรวจสอบค้างเกิน 24 ชั่วโมง จำนวน ${staleSlips.length} รายการ`, `${staleSlips.length} pending slip(s) waiting over 24 hours`, `发现 ${staleSlips.length} 条待审核凭证超时 24 小时未处理`),
          created_at: new Date().toISOString(),
          read: false
        });
      }

      const added = pushUniqueWatchdogNotifs(alerts);
      return { success: true, alertsFound: alerts.length, newlyAdded: added };
    } catch (err) {
      console.warn('[OcaWatchdog] runCheck exception:', err);
      return { success: false, message: err && err.message ? err.message : 'Watchdog error' };
    }
  }

  let _telemetryInstalled = false;
  let _telemetryCount = 0;
  const _errorDedupMap = new Map();
  const MAX_ERROR_BUFFER = 50;
  const DEDUP_WINDOW_MS = 5 * 60 * 1000;
  const MAX_DB_TELEMETRY_PER_SESSION = 5;

  function _isAdminRole() {
    try {
      const u = (typeof global.getSavedCurrentUser === 'function') ? global.getSavedCurrentUser() : null;
      const r = String((u && u.role) || '').toLowerCase();
      return r.includes('admin');
    } catch (_) {
      return false;
    }
  }

  function _escapeHtmlLite(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function _isIgnoredNoise(msg) {
    const m = String(msg || '').trim();
    if (!m) return true;
    const lower = m.toLowerCase();
    return m === 'Script error.'
      || lower.includes('resizeobserver')
      || lower.includes('[ocawatchdog]')
      || lower.includes('extension://')
      || lower.includes('non-error promise rejection');
  }

  function getRuntimeErrors() {
    return Array.isArray(global._ocaRuntimeErrorLog) ? global._ocaRuntimeErrorLog.slice() : [];
  }

  function clearRuntimeErrors() {
    global._ocaRuntimeErrorLog = [];
    _errorDedupMap.clear();
    return true;
  }

  function openRuntimeErrorModal() {
    const existing = document.getElementById('ocaRuntimeErrorModal');
    if (existing) existing.remove();
    const logs = getRuntimeErrors();
    const modal = document.createElement('div');
    modal.id = 'ocaRuntimeErrorModal';
    modal.style.cssText = 'position:fixed; inset:0; z-index:99999; background:rgba(2,6,23,0.68); display:flex; align-items:center; justify-content:center; padding:16px;';
    const rowsHtml = logs.length === 0
      ? `<div style="padding:28px; text-align:center; color:#475569; font-size:13.5px;">${_t('ไม่พบข้อผิดพลาด (Console / Network Error) ในเซสชันนี้', 'No Console or Network errors captured in this session.', '当前会话未检测到控制台或网络错误。')}</div>`
      : logs.map(item => `
        <div style="border:1px solid #CBD5E1; border-left:4px solid #DC2626; border-radius:8px; padding:10px 12px; margin-bottom:8px; background:#FFFFFF;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:11.5px; color:#334155; margin-bottom:4px;">
            <strong style="color:#991B1B;">${_escapeHtmlLite(item.kind)}${item.count > 1 ? ` (×${item.count})` : ''}</strong>
            <span>${_escapeHtmlLite(item.ts)}</span>
          </div>
          <div style="font-size:12.5px; color:#0F172A; word-break:break-word; font-family:monospace;">${_escapeHtmlLite(item.msg)}</div>
          ${item.src ? `<div style="font-size:11px; color:#475569; margin-top:3px; word-break:break-all;">${_escapeHtmlLite(item.src)}</div>` : ''}
        </div>
      `).join('');

    modal.innerHTML = `
      <div style="width:100%; max-width:680px; max-height:85vh; display:flex; flex-direction:column; background:#F8FAFC; color:#0F172A; border-radius:14px; overflow:hidden; box-shadow:0 20px 50px rgba(0,0,0,0.35);">
        <div style="padding:14px 18px; background:#0F172A; color:#FFFFFF; display:flex; align-items:center; justify-content:space-between; gap:10px;">
          <div style="font-weight:700; font-size:14.5px;"><i class="fa-solid fa-shield-halved" style="color:#F59E0B; margin-right:8px;"></i>${_t('ระบบเฝ้าระวัง Console & Network Error (Admin)', 'Console & Network Error Watchdog (Admin)', '控制台与网络错误监控 (管理员)')}</div>
          <button type="button" id="btnCloseRuntimeErrModal" style="background:none; border:none; color:#FFFFFF; font-size:18px; cursor:pointer;" aria-label="Close">&times;</button>
        </div>
        <div style="padding:14px 18px; overflow-y:auto; flex:1;">${rowsHtml}</div>
        <div style="padding:12px 18px; border-top:1px solid #CBD5E1; background:#FFFFFF; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <button type="button" id="btnClearRuntimeErrLog" style="padding:7px 14px; border-radius:8px; border:1px solid #94A3B8; background:#FFFFFF; color:#0F172A; font-size:12.5px; font-weight:600; cursor:pointer;">${_t('ล้างรายการ', 'Clear Log', '清空记录')}</button>
          <button type="button" id="btnCopyRuntimeErrLog" style="padding:7px 14px; border-radius:8px; border:none; background:#0F3D2E; color:#FFFFFF; font-size:12.5px; font-weight:700; cursor:pointer;">${_t('คัดลอกรายงาน Error', 'Copy Error Report', '复制错误报告')}</button>
        </div>
      </div>
    `;
    modal.addEventListener('click', (ev) => { if (ev.target === modal) modal.remove(); });
    document.body.appendChild(modal);
    const btnClose = document.getElementById('btnCloseRuntimeErrModal');
    if (btnClose) btnClose.onclick = () => modal.remove();
    const btnClear = document.getElementById('btnClearRuntimeErrLog');
    if (btnClear) btnClear.onclick = () => { clearRuntimeErrors(); modal.remove(); };
    const btnCopy = document.getElementById('btnCopyRuntimeErrLog');
    if (btnCopy) {
      btnCopy.onclick = async () => {
        const text = logs.map(x => `[${x.ts}] ${x.kind} (x${x.count}): ${x.msg}${x.src ? ' @ ' + x.src : ''}`).join('\n') || 'No errors';
        try {
          await navigator.clipboard.writeText(text);
          if (typeof global.showToast === 'function') global.showToast(_t('คัดลอกแล้ว', 'Copied', '已复制'), _t('คัดลอกรายงาน Error เรียบร้อย', 'Error report copied', '已复制错误报告'), 'success');
        } catch (_) {}
      };
    }
  }

  function _showWatchdogAlertBanner(entry) {
    if (typeof document === 'undefined' || !document.body || !_isAdminRole()) return;
    let bar = document.getElementById('ocaWatchdogAlertBanner');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'ocaWatchdogAlertBanner';
      bar.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:99995;max-width:360px;background:#0F172A;color:#FFFFFF;border:1.5px solid #F59E0B;border-radius:12px;padding:10px 14px;box-shadow:0 12px 32px rgba(0,0,0,0.38);display:flex;align-items:center;gap:10px;font-size:12.5px;line-height:1.4;';
      document.body.appendChild(bar);
    }
    const errCount = (Array.isArray(global._ocaRuntimeErrorLog) ? global._ocaRuntimeErrorLog.length : 1);
    const kindTxt = _escapeHtmlLite(entry && entry.kind ? entry.kind : 'ERROR');
    bar.innerHTML = `<i class="fa-solid fa-triangle-exclamation" style="color:#F59E0B;font-size:16px;flex-shrink:0;"></i>
      <div style="flex:1;min-width:0;">
        <div style="font-weight:800;color:#FDE68A;">${_t('ตรวจพบปัญหาการเชื่อมต่อ/ระบบ', 'System / Network Alert', '检测到系统/网络异常')} (${errCount})</div>
        <div style="font-size:11.5px;color:#E2E8F0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${kindTxt}</div>
      </div>
      <button type="button" id="btnWatchdogOpenLog" style="background:#F59E0B;color:#0F172A;border:none;border-radius:8px;padding:5px 10px;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;">${_t('ดูรายละเอียด', 'View', '查看')}</button>
      <button type="button" id="btnWatchdogDismiss" style="background:none;border:none;color:#CBD5E1;font-size:16px;cursor:pointer;padding:0 2px;" aria-label="Close">&times;</button>`;
    bar.style.display = 'flex';
    const bOpen = document.getElementById('btnWatchdogOpenLog');
    if (bOpen) bOpen.onclick = () => { bar.style.display = 'none'; openRuntimeErrorModal(); };
    const bClose = document.getElementById('btnWatchdogDismiss');
    if (bClose) bClose.onclick = () => { bar.style.display = 'none'; };
  }

  function installRuntimeErrorTelemetry(getSupabaseClientFn, portalName) {
    if (_telemetryInstalled || typeof global.addEventListener !== 'function') return;
    _telemetryInstalled = true;
    global._ocaRuntimeErrorLog = Array.isArray(global._ocaRuntimeErrorLog) ? global._ocaRuntimeErrorLog : [];

    const reportErr = async (kind, msg, src) => {
      const cleanMsg = String(msg || '').trim();
      if (_isIgnoredNoise(cleanMsg)) return;
      const fp = `${kind}::${cleanMsg.slice(0, 120)}`;
      const now = Date.now();
      const prev = _errorDedupMap.get(fp);
      const tsStr = new Date(now).toLocaleTimeString('th-TH', { hour12: false });

      if (prev && (now - prev.lastAt) < DEDUP_WINDOW_MS) {
        prev.entry.count = (prev.entry.count || 1) + 1;
        prev.entry.ts = tsStr;
        prev.lastAt = now;
        return;
      }

      const entry = {
        id: `err_${now}_${Math.random().toString(36).slice(2, 6)}`,
        ts: tsStr,
        kind: String(kind || 'ERROR'),
        msg: cleanMsg.slice(0, 420),
        src: String(src || '').slice(0, 200),
        count: 1
      };
      _errorDedupMap.set(fp, { lastAt: now, entry });
      global._ocaRuntimeErrorLog.unshift(entry);
      if (global._ocaRuntimeErrorLog.length > MAX_ERROR_BUFFER) {
        global._ocaRuntimeErrorLog.length = MAX_ERROR_BUFFER;
      }

      if (_isAdminRole()) {
        pushUniqueWatchdogNotifs([{
          id: `watchdog_err_${fp.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)}_${Math.floor(now / DEDUP_WINDOW_MS)}`,
          action: 'CONSOLE_WATCHDOG_ERROR',
          teacher_name: _t('Watchdog ระบบ', 'System Watchdog', '系统监控'),
          details: `[${entry.kind}] ${entry.msg.slice(0, 140)}`,
          created_at: new Date(now).toISOString(),
          read: false
        }]);
        if (entry.kind === 'SUPABASE_HTTP_400' || entry.kind.startsWith('SUPABASE_HTTP_5') || entry.kind === 'SUPABASE_NETWORK_ERROR') {
          _showWatchdogAlertBanner(entry);
        }
      }

      if (_telemetryCount >= MAX_DB_TELEMETRY_PER_SESSION) return;
      _telemetryCount += 1;
      try {
        const sb = typeof getSupabaseClientFn === 'function' ? getSupabaseClientFn() : null;
        if (!sb || !sb.auth || typeof sb.auth.getSession !== 'function') return;
        const sess = await sb.auth.getSession();
        if (!sess || !sess.data || !sess.data.session || !sess.data.session.access_token) return;
        const appMeta = (sess.data.session.user && sess.data.session.user.app_metadata) || {};
        const jwtRole = String(appMeta.oca_role || '').toUpperCase();
        const isStuJwt = jwtRole === 'STUDENT' || Boolean(appMeta.oca_student_id);
        const isTchJwt = /TEACHER|ครู|ผู้สอน|อาจารย์/i.test(jwtRole);
        const tUser = isStuJwt ? String(appMeta.oca_student_id || 'STUDENT') : (isTchJwt ? String(appMeta.oca_username || portalName || 'Teacher') : String(portalName || 'StaffPortal'));
        const tRole = isStuJwt ? 'STUDENT' : (isTchJwt ? 'Teacher' : 'System');
        const details = `[${entry.kind}] ${entry.msg}${entry.src ? ' @ ' + entry.src : ''}`.slice(0, 450);
        const { error } = await sb.from('security_audit_logs').insert({
          action: 'CLIENT_RUNTIME_ERROR',
          status: 'FAILED',
          username: tUser.slice(0, 80),
          full_name: tUser.slice(0, 80),
          role: tRole,
          device_id: 'OCA-WATCHDOG',
          details
        });
        if (error) console.warn('[OcaWatchdog] telemetry insert warning:', error.message);
      } catch (_) {}
    };

    global.addEventListener('error', (ev) => {
      reportErr('JS_ERROR', ev && ev.message, ev && ev.filename ? `${ev.filename}:${ev.lineno || 0}` : '');
    });
    global.addEventListener('unhandledrejection', (ev) => {
      const r = ev && ev.reason;
      const msg = (r && r.message) ? r.message : String(r || '');
      reportErr('PROMISE_REJECTION', msg, '');
    });

    if (typeof console !== 'undefined' && typeof console.error === 'function' && !console.error._ocaWrapped) {
      const origConsoleError = console.error.bind(console);
      const safeStr = (a) => {
        if (a && a.message) return String(a.message);
        if (typeof a === 'string') return a;
        if (typeof a === 'bigint') return a.toString();
        try { return JSON.stringify(a); } catch (_) { return String(a); }
      };
      const wrappedConsoleError = function (...args) {
        origConsoleError(...args);
        try {
          const text = args.map(safeStr).join(' ');
          reportErr('CONSOLE_ERROR', text, '');
        } catch (_) {}
      };
      wrappedConsoleError._ocaWrapped = true;
      console.error = wrappedConsoleError;
    }

    if (typeof global.fetch === 'function' && !global.fetch._ocaWrapped) {
      const origFetch = global.fetch.bind(global);
      const wrappedFetch = async function (...args) {
        const arg0 = args[0];
        const arg1 = args[1] || {};
        const rawUrl = typeof arg0 === 'string'
          ? arg0
          : ((typeof URL !== 'undefined' && arg0 instanceof URL) ? arg0.href : (arg0 && arg0.url ? arg0.url : ''));
        const reqMethod = String((arg1 && arg1.method) || (arg0 && arg0.method) || 'GET').toUpperCase();
        const isSafeRetryable = rawUrl && rawUrl.includes('supabase.co') && !rawUrl.includes('security_audit_logs') && (reqMethod === 'GET' || reqMethod === 'HEAD');
        const backoffMs = [600, 1400];
        let res;
        for (let attempt = 0; attempt <= (isSafeRetryable ? backoffMs.length : 0); attempt++) {
          try {
            res = await origFetch(...args);
          } catch (netErr) {
            if (isSafeRetryable && attempt < backoffMs.length) {
              await new Promise(r => setTimeout(r, backoffMs[attempt]));
              continue;
            }
            if (rawUrl && rawUrl.includes('supabase.co') && !rawUrl.includes('security_audit_logs')) {
              reportErr('SUPABASE_NETWORK_ERROR', (netErr && netErr.message) ? netErr.message : String(netErr), rawUrl.split('?')[0].slice(-120));
            }
            throw netErr;
          }
          if (isSafeRetryable && res && (res.status === 500 || res.status === 502 || res.status === 503 || res.status === 504) && attempt < backoffMs.length) {
            await new Promise(r => setTimeout(r, backoffMs[attempt]));
            continue;
          }
          break;
        }
        try {
          if (rawUrl && rawUrl.includes('supabase.co') && res && res.status >= 400) {
            const isAudit = rawUrl.includes('security_audit_logs');
            const isPublicStorage404 = res.status === 404 && rawUrl.includes('/storage/v1/object/public/');
            const isSignStorage400 = res.status === 400 && rawUrl.includes('/storage/v1/object/sign/');
            if (!isAudit && !isPublicStorage404 && !isSignStorage400) {
              reportErr(`SUPABASE_HTTP_${res.status}`, `${res.status} ${res.statusText || 'HTTP Error'}`, rawUrl.split('?')[0].slice(-120));
            }
          }
        } catch (_) {}
        return res;
      };
      wrappedFetch._ocaWrapped = true;
      global.fetch = wrappedFetch;
    }
  }

  // v741/v742: In-flight + TTL cache for rpc('get_safe_staff_users') (60s) & rpc('get_oca_cloud_storage_metrics') (30m)
  let _staffRpcCacheVal = null;
  let _staffRpcCacheAt = 0;
  let _staffRpcInflight = null;
  let _cloudRpcCacheVal = null;
  let _cloudRpcCacheAt = 0;
  let _cloudRpcInflight = null;
  const CLOUD_CACHE_KEY = 'oca_cloud_metrics_cache_v1';
  const CLOUD_CACHE_TTL_MS = 30 * 60 * 1000;
  function clearCloudMetricsCache() {
    _cloudRpcCacheVal = null;
    _cloudRpcCacheAt = 0;
    try { sessionStorage.removeItem(CLOUD_CACHE_KEY); } catch (_) {}
  }
  function clearStaffRpcCache() {
    _staffRpcCacheVal = null;
    _staffRpcCacheAt = 0;
    _staffRpcInflight = null;
    clearCloudMetricsCache();
  }
  function installStaffRpcCache(sb) {
    if (!sb || typeof sb.rpc !== 'function' || sb.__ocaStaffRpcCached) return false;
    sb.__ocaStaffRpcCached = true;
    const origRpc = sb.rpc.bind(sb);
    sb.rpc = function (fnName, params, opts) {
      if (fnName === 'get_safe_staff_users' && (!params || Object.keys(params).length === 0)) {
        const now = Date.now();
        if (_staffRpcCacheVal && (now - _staffRpcCacheAt) < 60000) {
          return Promise.resolve(_staffRpcCacheVal);
        }
        if (_staffRpcInflight) return _staffRpcInflight;
        _staffRpcInflight = Promise.resolve(origRpc(fnName, params, opts)).then((res) => {
          if (res && !res.error) {
            _staffRpcCacheVal = res;
            _staffRpcCacheAt = Date.now();
          }
          _staffRpcInflight = null;
          return res;
        }, (err) => {
          _staffRpcInflight = null;
          throw err;
        });
        return _staffRpcInflight;
      }
      if (fnName === 'get_oca_cloud_storage_metrics' && (!params || Object.keys(params).length === 0)) {
        const now = Date.now();
        if (_cloudRpcCacheVal && (now - _cloudRpcCacheAt) < CLOUD_CACHE_TTL_MS) {
          return Promise.resolve(_cloudRpcCacheVal);
        }
        try {
          const saved = JSON.parse(sessionStorage.getItem(CLOUD_CACHE_KEY) || 'null');
          if (saved && saved.ts && saved.res && (now - saved.ts) < CLOUD_CACHE_TTL_MS) {
            _cloudRpcCacheVal = saved.res;
            _cloudRpcCacheAt = saved.ts;
            return Promise.resolve(saved.res);
          }
        } catch (_) {}
        if (_cloudRpcInflight) return _cloudRpcInflight;
        _cloudRpcInflight = Promise.resolve(origRpc(fnName, params, opts)).then((res) => {
          if (res && !res.error) {
            _cloudRpcCacheVal = res;
            _cloudRpcCacheAt = Date.now();
            try { sessionStorage.setItem(CLOUD_CACHE_KEY, JSON.stringify({ ts: _cloudRpcCacheAt, res })); } catch (_) {}
          }
          _cloudRpcInflight = null;
          return res;
        }, (err) => {
          _cloudRpcInflight = null;
          throw err;
        });
        return _cloudRpcInflight;
      }
      return origRpc(fnName, params, opts);
    };
    return true;
  }

  global.OcaWatchdog = {
    runCheck,
    isPrivilegedFinanceRole,
    installRuntimeErrorTelemetry,
    installStaffRpcCache,
    clearStaffRpcCache,
    clearCloudMetricsCache,
    saveStaffUpdateHandoff,
    getRuntimeErrors,
    clearRuntimeErrors,
    openRuntimeErrorModal
  };
  // v740: Early boot hook so first-wave boot fetch calls are never missed by Watchdog
  try {
    installRuntimeErrorTelemetry(() => {
      const sb = typeof global._supabase !== 'undefined' ? global._supabase : null;
      if (sb) installStaffRpcCache(sb);
      return sb;
    }, (typeof location !== 'undefined' && /\/student(?:\/|\.html|$)/i.test(location.pathname)) ? 'StudentPortal' : 'StaffPortal');
    const _rpcCacheTimer = setInterval(() => {
      if (typeof global._supabase !== 'undefined' && global._supabase) {
        if (installStaffRpcCache(global._supabase)) clearInterval(_rpcCacheTimer);
      }
    }, 300);
    setTimeout(() => clearInterval(_rpcCacheTimer), 15000);
  } catch (_) {}
})(window);
