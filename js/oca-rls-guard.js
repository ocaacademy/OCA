/**
 * OCA RLS Security Posture & Append-Only Audit Guard (v276)
 * Read-only posture check for Settings -> Security (#subviewSettingsDevice).
 */
(function (global) {
  'use strict';

  function _t(th, en, zh) {
    const lang = String(global._currentSystemLang || 'th').toLowerCase();
    if (lang === 'en') return en || th;
    if (lang === 'zh') return zh || en || th;
    return th;
  }

  function formatCheckedTime(isoStr) {
    try {
      const dt = isoStr ? new Date(isoStr) : new Date();
      const lang = String(global._currentSystemLang || 'th').toLowerCase();
      const loc = lang === 'en' ? 'en-GB' : (lang === 'zh' ? 'zh-CN' : 'th-TH');
      const timeStr = dt.toLocaleTimeString(loc, {
        timeZone: 'Asia/Bangkok',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      });
      return lang === 'th' ? (timeStr + ' น.') : timeStr;
    } catch (_) {
      return '-';
    }
  }

  function renderCard(mountEl, posture) {
    if (!mountEl) return;
    const netErr = String((posture && posture.networkError) || '').trim();
    const isProtected = Boolean(posture && posture.rlsStaffProtected);
    const isAppendOnly = Boolean(posture && posture.auditAppendOnly);
    const allOk = !netErr && isProtected && isAppendOnly;
    const badgeClass = allOk ? 'oca-mod-badge-ok' : 'oca-mod-badge-warn';
    const badgeText = netErr
      ? `<span class="oca-rls-dot" aria-hidden="true"></span><i class="fa-solid fa-wifi"></i><span>${_t('ไม่สามารถเชื่อมต่อเพื่อตรวจสอบ RLS ได้ (Network Error)', 'Unable to verify RLS (Network Error)', '无法连接以验证 RLS（网络错误）')}</span>`
      : (allOk
        ? '<span class="oca-rls-dot" aria-hidden="true"></span><i class="fa-solid fa-circle-check"></i><span>RLS &amp; Append-Only Active</span>'
        : `<span class="oca-rls-dot" aria-hidden="true"></span><i class="fa-solid fa-triangle-exclamation"></i><span>${_t('รอรัน SQL Hardening ใน Supabase', 'Pending SQL Hardening in Supabase', '待在 Supabase 执行 SQL 加固')}</span>`);
    const checkedLabel = formatCheckedTime(posture && posture.checkedAt);

    mountEl.innerHTML = `
      <div class="oca-mod-card ${allOk ? 'is-protected' : 'is-warning'}" id="cardOcaRlsPosture">
        <div class="oca-mod-card-header">
          <div class="oca-rls-header-left">
            <div class="oca-rls-icon-box" aria-hidden="true">
              <i class="fa-solid fa-shield-halved"></i>
            </div>
            <div>
              <h3 class="oca-mod-card-title">
                <span>${_t('สถานะความปลอดภัยฐานข้อมูล (RLS &amp; Append-Only Audit Logs)', 'Database Security Posture (RLS &amp; Append-Only Audit Logs)', '数据库安全状态（RLS 与只增审计日志）')}</span>
              </h3>
              <div class="oca-mod-card-sub">
                ${_t('ตรวจสอบสิทธิ์การเข้าถึงตาราง <code class="oca-rls-code">staff_users</code> ผ่าน RPC และล็อก <code class="oca-rls-code">security_audit_logs</code> แบบเพิ่มได้อย่างเดียว (ห้ามแก้ไข/ลบ)', 'Checks RPC-only access on <code class="oca-rls-code">staff_users</code> and append-only protection on <code class="oca-rls-code">security_audit_logs</code>.', '检查通过 RPC 访问 <code class="oca-rls-code">staff_users</code> 的权限及 <code class="oca-rls-code">security_audit_logs</code> 只增锁定（禁止修改/删除）。')}
              </div>
            </div>
          </div>
          <span class="${badgeClass}" id="badgeOcaRlsStatus" aria-live="polite">${badgeText}</span>
        </div>

        <div class="oca-mod-pill-grid">
          <div class="oca-mod-status-box oca-rls-tile ${isProtected ? 'is-ok' : 'is-warn'}">
            <div class="oca-rls-tile-icon" aria-hidden="true">
              <i class="fa-solid fa-user-lock"></i>
            </div>
            <div>
              <div class="oca-mod-status-label">${_t('ตาราง staff_users (RPC-Only)', 'staff_users Table (RPC-Only)', 'staff_users 表（仅限 RPC）')}</div>
              <div class="oca-mod-status-val">
                <i class="fa-solid ${netErr ? 'fa-wifi' : (isProtected ? 'fa-circle-check' : 'fa-triangle-exclamation')}"></i>
                <span>${netErr ? _t('ไม่สามารถตรวจสอบได้ชั่วคราว (Network Error)', 'Temporarily unreachable (Network Error)', '暂时无法检查（网络错误）') : (isProtected ? _t('ปิดการเข้าถึงตรงจาก anon แล้ว', 'Direct anon access blocked', '已关闭 anon 直接访问') : _t('ยังอ่านตรงได้ (แนะนำรัน SQL)', 'Direct read open (run SQL)', '仍可直接读取（建议执行 SQL）'))}</span>
              </div>
              <div class="oca-rls-tile-hint">${_t('อนุญาตเฉพาะฟังก์ชัน RPC ที่ผ่านการยืนยันตัวตน', 'Allows authenticated RPC functions only', '仅允许经过身份验证的 RPC 函数')}</div>
            </div>
          </div>

          <div class="oca-mod-status-box oca-rls-tile ${isAppendOnly ? 'is-ok' : 'is-warn'}">
            <div class="oca-rls-tile-icon" aria-hidden="true">
              <i class="fa-solid fa-file-shield"></i>
            </div>
            <div>
              <div class="oca-mod-status-label">${_t('ตาราง security_audit_logs', 'security_audit_logs Table', 'security_audit_logs 表')}</div>
              <div class="oca-mod-status-val">
                <i class="fa-solid ${netErr ? 'fa-wifi' : (isAppendOnly ? 'fa-circle-check' : 'fa-triangle-exclamation')}"></i>
                <span>${netErr ? _t('ไม่สามารถตรวจสอบได้ชั่วคราว (Network Error)', 'Temporarily unreachable (Network Error)', '暂时无法检查（网络错误）') : (isAppendOnly ? _t('Append-Only Trigger ทำงานอยู่', 'Append-Only Trigger Active', '只增触发器运行中') : _t('ยังไม่มี Trigger ห้ามลบ/แก้ไข', 'Missing append-only trigger', '尚无禁止删改触发器'))}</span>
              </div>
              <div class="oca-rls-tile-hint">${_t('ป้องกันการแก้ไขหรือลบบันทึกกิจกรรมย้อนหลัง (PDPA)', 'Prevents retroactive log modification/deletion (PDPA)', '防止事后修改或删除活动日志（PDPA）')}</div>
            </div>
          </div>
        </div>

        <div class="oca-rls-footer">
          <div class="oca-rls-actions">
            <button type="button" id="btnCheckOcaRlsPosture" class="oca-mod-btn-primary">
              <i class="fa-solid fa-magnifying-glass-chart"></i>
              <span>${_t('ตรวจสอบสถานะ RLS ล่าสุด', 'Check Latest RLS Status', '检查最新 RLS 状态')}</span>
            </button>
            <button type="button" id="btnCopyOcaRlsSqlPath" class="oca-mod-btn-outline" title="${_t('คัดลอกพาธไฟล์ SQL Hardening', 'Copy SQL Hardening Path', '复制 SQL 加固文件路径')}">
              <i class="fa-solid fa-file-code"></i>
              <span>${_t('ดูไฟล์ SQL:', 'View SQL File:', '查看 SQL 文件：')}</span>
              <code class="oca-rls-sql-chip">sql/oca_rls_security_hardening_v261.sql</code>
            </button>
          </div>
          <div class="oca-rls-checked-at">
            <i class="fa-regular fa-clock" aria-hidden="true"></i>
            <span>${_t('ตรวจสอบล่าสุดเมื่อ', 'Last checked', '上次检查时间')} ${checkedLabel}</span>
          </div>
        </div>
      </div>
    `;

    const btnCheck = document.getElementById('btnCheckOcaRlsPosture');
    if (btnCheck) {
      btnCheck.onclick = async () => {
        btnCheck.disabled = true;
        btnCheck.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i><span>${_t('กำลังตรวจสอบสถานะ...', 'Checking status...', '正在检查状态...')}</span>`;
        await checkPosture(global._supabase, true);
      };
    }
    const btnCopy = document.getElementById('btnCopyOcaRlsSqlPath');
    if (btnCopy) {
      btnCopy.onclick = () => {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText('sql/oca_rls_security_hardening_v261.sql').catch(() => {});
        }
        if (typeof global.showToast === 'function') {
          global.showToast(_t('ไฟล์ SQL Hardening', 'SQL Hardening File', 'SQL 安全加固文件'), _t('นำไฟล์ sql/oca_rls_security_hardening_v261.sql ไปรันใน Supabase SQL Editor', 'Run sql/oca_rls_security_hardening_v261.sql in Supabase SQL Editor', '请在 Supabase SQL Editor 中运行 sql/oca_rls_security_hardening_v261.sql'), 'shield');
        }
      };
    }
  }

  async function checkPosture(supabaseClient, notifyUser = false) {
    const mountEl = document.getElementById('ocaRlsPostureMount');
    const posture = { rlsStaffProtected: false, auditAppendOnly: false, networkError: '', checkedAt: new Date().toISOString() };

    if (supabaseClient && typeof supabaseClient.rpc === 'function') {
      try {
        const { data, error } = await supabaseClient.rpc('check_oca_rls_posture');
        if (error) {
          console.warn('[OcaRlsGuard] checkPosture RPC error:', error.message || error);
          const msg = String(error.message || '');
          if (!/function.*check_oca_rls_posture|does not exist|42883/i.test(msg)) {
            posture.networkError = msg || 'RPC connection error';
          }
        } else if (data && typeof data === 'object') {
          posture.rlsStaffProtected = Boolean(data.rls_staff_users);
          posture.auditAppendOnly = Boolean(data.append_only_trigger && data.rls_audit_logs);
        }
      } catch (err) {
        console.warn('[OcaRlsGuard] checkPosture RPC warning:', err);
        posture.networkError = String((err && err.message) || err || 'Network error');
      }
    } else {
      posture.networkError = 'Supabase client unavailable';
    }

    renderCard(mountEl, posture);
    if (notifyUser && typeof global.showToast === 'function') {
      const toastMsg = posture.networkError
        ? (_t('ไม่สามารถเชื่อมต่อฐานข้อมูลได้ชั่วคราว: ', 'Database temporarily unreachable: ', '暂时无法连接数据库：') + posture.networkError)
        : ((posture.rlsStaffProtected && posture.auditAppendOnly)
          ? _t('ฐานข้อมูลเปิดใช้งาน RLS & Append-Only Audit ครบถ้วน', 'RLS & Append-Only Audit fully active', '数据库 RLS 与只增审计已全面启用')
          : _t('กรุณารัน sql/oca_rls_security_hardening_v261.sql ใน Supabase SQL Editor', 'Please run sql/oca_rls_security_hardening_v261.sql in Supabase SQL Editor', '请在 Supabase SQL Editor 中运行 sql/oca_rls_security_hardening_v261.sql'));
      global.showToast(_t('ตรวจสอบ RLS เสร็จสิ้น', 'RLS Check Complete', 'RLS 检查完成'), toastMsg, posture.networkError ? 'warning' : 'shield');
    }
    return posture;
  }

  global.OcaRlsGuard = {
    checkPosture,
    renderCard
  };
})(window);
