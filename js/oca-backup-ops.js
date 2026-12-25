/**
 * OCA Scheduled Cloud Backup & Restore Dry-Run Validator (v261)
 * Client-side backup file integrity & schema validator (Zero production writes).
 */
(function (global) {
  'use strict';

  function _t(th, en, zh) {
    const lang = String(global._currentSystemLang || 'th').toLowerCase();
    if (lang === 'en') return en || th;
    if (lang === 'zh') return zh || en || th;
    return th;
  }

  const REQUIRED_TABLES = ['courses', 'fee_settings', 'receipts', 'schedules', 'security_audit_logs', 'staff_users', 'students'];
  const OPTIONAL_TABLES = ['app_settings', 'oca_id_sequences', 'oca_financial_term_cache'];

  function renderBackupOpsCard() {
    const mountEl = document.getElementById('ocaScheduledBackupMount');
    if (!mountEl) return;

    mountEl.innerHTML = `
      <div class="oca-mod-card" id="cardOcaScheduledBackupOps" hidden style="display:none;">
        <div class="oca-mod-card-header">
          <div>
            <h3 class="oca-mod-card-title">
              <i class="fa-solid fa-file-shield" style="color:#0284C7;"></i>
              <span>${_t('ตัวตรวจสอบไฟล์สำรอง (Backup Dry-Run Validator)', 'Backup Dry-Run Validator', '备份文件预检器 (Dry-Run)')}</span>
            </h3>
            <div class="oca-mod-card-sub">
              ${_t('เลือกไฟล์สำรองข้อมูล (.json) ที่เก็บไว้ภายนอก เพื่อตรวจสอบความครบถ้วนของ 7 ตารางหลักและข้อมูลสำคัญก่อนใช้งานกู้คืนจริง (อ่านอย่างเดียว ไม่แก้ไขฐานข้อมูล)', 'Select an external backup file (.json) to validate all 7 core tables before restore (read-only, no database changes).', '选择外部备份文件 (.json)，在恢复前校验7张核心表和关键数据的完整性（只读，不修改数据库）。')}
            </div>
          </div>
          <span class="oca-mod-badge-ok" id="badgeOcaBackupSchedule">
            <i class="fa-solid fa-circle-check"></i> Read-Only Dry-Run
          </span>
        </div>

        <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
          <label for="inpOcaBackupDryRunFile" role="button" tabindex="0" class="oca-mod-btn-primary" style="margin:0;" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();document.getElementById('inpOcaBackupDryRunFile').click();}">
            <i class="fa-solid fa-file-shield"></i> ${_t('เลือกไฟล์ Backup (.json) เพื่อทดสอบ Dry-Run', 'Select Backup File (.json) for Dry-Run', '选择备份文件 (.json) 进行预检')}
          </label>
          <input type="file" id="inpOcaBackupDryRunFile" accept=".json,application/json" style="display:none;" />
          <span style="font-size:12px; color:var(--text-muted);">
            ${_t('ตรวจสอบโครงสร้าง 7 ตาราง, 8 ตารางเรียนหลัก และ 4 บัญชีเจ้าหน้าที่หลัก (ไม่แก้ไขข้อมูลจริง)', 'Validates 7 core tables, 8 core schedules & 4 core staff accounts (no live changes).', '检查7张核心表结构、8个核心课程时间及4个核心员工账号（不修改真实数据）。')}
          </span>
        </div>
        <div id="boxOcaBackupDryRunResult" class="oca-mod-validator-result" aria-live="polite" style="display:none;"></div>
      </div>
    `;

    const fileInp = document.getElementById('inpOcaBackupDryRunFile');
    if (fileInp) {
      fileInp.onchange = async (evt) => {
        const file = evt.target && evt.target.files ? evt.target.files[0] : null;
        if (!file) return;
        const box = document.getElementById('boxOcaBackupDryRunResult');
        try {
          const text = await file.text();
          const report = validateBackupJsonText(text, file.name);
          if (box) {
            box.style.display = 'block';
            box.innerHTML = report.html;
          }
        } catch (err) {
          if (box) {
            box.style.display = 'block';
            box.innerHTML = `<div style="color:#EF4444; font-weight:700;"><i class="fa-solid fa-circle-xmark" style="margin-right:4px;"></i> ${_t('อ่านไฟล์ไม่สำเร็จ:', 'Failed to read file:', '读取文件失败：')} ${String(err?.message || err).replace(/[<>&"]/g, '')}</div>`;
          }
        } finally {
          fileInp.value = '';
        }
      };
    }
  }

  function validateBackupJsonText(rawText, fileName = 'backup.json') {
    try {
      const parsed = JSON.parse(rawText);
      const tablesObj = (parsed && parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data))
        ? parsed.data
        : ((parsed && parsed.tables && typeof parsed.tables === 'object' && !Array.isArray(parsed.tables)) ? parsed.tables : parsed);
      const missing = [];
      const invalidShape = [];
      const counts = {};
      const hasValidRows = (arr) => arr.every(r => r !== null && typeof r === 'object' && !Array.isArray(r));
      for (const tbl of REQUIRED_TABLES) {
        if (!tablesObj || !Array.isArray(tablesObj[tbl])) {
          missing.push(tbl);
        } else if (!hasValidRows(tablesObj[tbl])) {
          invalidShape.push(tbl);
          counts[tbl] = tablesObj[tbl].length;
        } else {
          counts[tbl] = tablesObj[tbl].length;
        }
      }
      for (const optTbl of OPTIONAL_TABLES) {
        if (tablesObj && tablesObj[optTbl] !== undefined) {
          if (!Array.isArray(tablesObj[optTbl]) || !hasValidRows(tablesObj[optTbl])) {
            invalidShape.push(optTbl);
          } else {
            counts[optTbl] = tablesObj[optTbl].length;
          }
        }
      }
      const schedCount = counts.schedules || 0;
      const staffCount = counts.staff_users || 0;
      const coreOk = schedCount >= 8 && staffCount >= 4;
      const passed = missing.length === 0 && invalidShape.length === 0 && coreOk;
      const summaryRows = REQUIRED_TABLES.concat(OPTIONAL_TABLES.filter(t => counts[t] !== undefined || invalidShape.includes(t))).map(t => {
        if (invalidShape.includes(t)) {
          return `<li><code>${t}</code>: <span style="color:#EF4444;">${_t('โครงสร้างแถวไม่ถูกต้อง (พบข้อมูลที่ไม่ใช่ Object)', 'Invalid row structure (non-object entry)', '行结构无效（存在非对象条目）')}</span></li>`;
        }
        return `<li><code>${t}</code>: ${counts[t] !== undefined ? counts[t].toLocaleString('en-US') + ' ' + _t('แถว', 'rows', '行') : `<span style="color:#EF4444;">${_t('ไม่พบตาราง', 'Missing table', '缺少表')}</span>`}</li>`;
      }).join('');
      return {
        passed,
        missing,
        invalidShape,
        counts,
        html: `
          <div style="font-weight:800; margin-bottom:6px; color:${passed ? '#059669' : '#D97706'};">
            ${passed ? '<i class="fa-solid fa-circle-check" style="margin-right:4px;"></i> ' + _t('ผลการตรวจ Dry-Run ผ่าน 100% — ไฟล์พร้อมใช้งานกู้คืน', 'Dry-Run Passed 100% — Backup file is ready for restore', '预检 100% 通过 — 备份文件可用于恢复') : '<i class="fa-solid fa-triangle-exclamation" style="margin-right:4px;"></i> ' + _t('พบข้อสังเกตในไฟล์สำรองข้อมูล', 'Backup file warnings detected', '检测到备份文件异常')} (${String(fileName).replace(/[<>&"]/g, '')})
          </div>
          <ul style="margin:0 0 6px 18px; padding:0;">${summaryRows}</ul>
          <div style="font-size:11.5px; color:var(--text-muted);">
            Core Guard: Schedules ${schedCount}/8+ | Staff ${staffCount}/4+
          </div>
        `
      };
    } catch (err) {
      return {
        passed: false,
        missing: REQUIRED_TABLES,
        counts: {},
        html: `<div style="color:#EF4444; font-weight:700;">✗ ${_t('ไฟล์ JSON ไม่ถูกต้อง', 'Invalid JSON file', 'JSON 文件无效')}: ${String(err.message || err).replace(/[<>&"]/g, '')}</div>`
      };
    }
  }

  global.OcaBackupOps = {
    renderBackupOpsCard,
    validateBackupJsonText
  };
})(window);
