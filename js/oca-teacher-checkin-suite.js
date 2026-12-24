/* ============================================================================
 * OCA Teacher Check-In Suite (v754)
 * - Dedicated Settings Submenu: เวลาเข้า-ออกครู (#subviewSettingsTeacherHours)
 * - Global Defaults + Per-Teacher Hours & 3 Modes (BIOMETRIC / PHOTO / BOTH)
 * - Batch Apply + Auto-Save + Right Slide-In Toast + Realtime Sync
 * - Teacher Terminal Online Photo Check-In (Resize <= 960px, SHA-256, Watermark)
 * - Teacher-Account-ONLY Phone Push (targetUsernames: [teacherUsername])
 * - Report 2 (#subviewReportTeacher) Upgrade: Method Badges, Inline Thumbnails,
 *   Print A4 Photos, GPS + Google Maps Links, Fraud Flags, Filter & CSV Export
 * ============================================================================ */
(function (global) {
  'use strict';

  const GLOBAL_CFG_KEY = 'cfg_teacher_checkin_hours';
  const TEACHER_CFG_PREFIX = 'tch_chk_cfg:';
  const PHOTO_BUCKET = 'staff-leave-docs';
  const DEFAULT_GLOBAL = { stdIn: '08:30', stdOut: '17:30', graceMin: 15, enforceMode: 'WARN', pushTeacher: true };

  let _globalCfg = { ...DEFAULT_GLOBAL };
  let _teacherCfgMap = new Map();
  let _teachersList = [];
  let _selectedUsernames = new Set();
  let _searchTerm = '';
  let _loaded = false;
  let _selectedPhotoBlob = null;
  let _selectedPhotoHash = '';
  let _selectedPhotoPreviewUrl = '';
  let _lastReportRawRows = [];
  let _lastSignedUrlCache = new Map();
  let _reportHooksInstalled = false;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function safeAsciiKey(username) {
    const raw = String(username || '').trim();
    if (!raw) return 'unknown';
    if (/^[a-zA-Z0-9._-]{1,40}$/.test(raw)) return raw.toLowerCase();
    const bytes = new TextEncoder().encode(raw.toLowerCase());
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return 'u_' + hex.slice(0, 48);
  }

  function parseGlobalRow(row) {
    const cfg = { ...DEFAULT_GLOBAL };
    if (!row) return cfg;
    const parts = String(row.name || '').split('|');
    if (/^\d{2}:\d{2}$/.test((parts[0] || '').trim())) cfg.stdIn = parts[0].trim();
    if (/^\d{2}:\d{2}$/.test((parts[1] || '').trim())) cfg.stdOut = parts[1].trim();
    const g = Number(parts[2]);
    if (Number.isFinite(g) && g >= 0 && g <= 180) cfg.graceMin = Math.floor(g);
    const enf = String(parts[3] || row.mode || 'WARN').toUpperCase().trim();
    cfg.enforceMode = enf === 'BLOCK' ? 'BLOCK' : 'WARN';
    cfg.pushTeacher = String(parts[4] ?? '1').trim() !== '0';
    return cfg;
  }

  function parseTeacherCfgRow(row) {
    if (!row) return null;
    const parts = String(row.name || '').split('|');
    const inTime = /^\d{2}:\d{2}$/.test((parts[0] || '').trim()) ? parts[0].trim() : '';
    const outTime = /^\d{2}:\d{2}$/.test((parts[1] || '').trim()) ? parts[1].trim() : '';
    const graceRaw = (parts[2] || '').trim();
    const graceMin = graceRaw !== '' && Number.isFinite(Number(graceRaw)) ? Math.max(0, Math.min(180, Math.floor(Number(graceRaw)))) : null;
    const mRaw = String(parts[3] || row.mode || 'BIOMETRIC').toUpperCase().trim();
    const method = ['BIOMETRIC', 'PHOTO', 'BOTH'].includes(mRaw) ? mRaw : 'BIOMETRIC';
    const enfRaw = String(parts[4] || '').toUpperCase().trim();
    const enforceMode = ['WARN', 'BLOCK'].includes(enfRaw) ? enfRaw : '';
    return { inTime, outTime, graceMin, method, enforceMode };
  }

  function getEffectiveTeacherCfg(username) {
    const key = safeAsciiKey(username);
    const ov = _teacherCfgMap.get(key) || null;
    return {
      inTime: (ov && ov.inTime) || _globalCfg.stdIn,
      outTime: (ov && ov.outTime) || _globalCfg.stdOut,
      graceMin: (ov && ov.graceMin !== null) ? ov.graceMin : _globalCfg.graceMin,
      method: (ov && ov.method) || 'BIOMETRIC',
      enforceMode: (ov && ov.enforceMode) || _globalCfg.enforceMode,
      pushTeacher: _globalCfg.pushTeacher,
      isCustomHours: Boolean(ov && (ov.inTime || ov.outTime)),
      rawOverride: ov
    };
  }

  function methodLabel(m) {
    if (m === 'PHOTO') return 'แนบภาพ (Online)';
    if (m === 'BOTH') return 'ทั้ง 2 ระบบ';
    return 'สแกนนิ้ว + GPS';
  }

  async function loadConfigs(force = false) {
    if (_loaded && !force) return { globalCfg: _globalCfg, count: _teacherCfgMap.size };
    if (typeof _supabase === 'undefined' || !_supabase) return { globalCfg: _globalCfg, count: 0 };
    try {
      const { data, error } = await _supabase
        .from('fee_settings')
        .select('key, name, mode, amount')
        .or(`key.eq.${GLOBAL_CFG_KEY},key.like.${TEACHER_CFG_PREFIX}%`);
      if (error) {
        console.warn('[OcaTeacherCheckinSuite] loadConfigs error:', error.message);
        return { globalCfg: _globalCfg, count: _teacherCfgMap.size };
      }
      const nextMap = new Map();
      let nextGlobal = { ...DEFAULT_GLOBAL };
      (Array.isArray(data) ? data : []).forEach((row) => {
        if (row.key === GLOBAL_CFG_KEY) {
          nextGlobal = parseGlobalRow(row);
        } else if (String(row.key || '').startsWith(TEACHER_CFG_PREFIX)) {
          const suffix = String(row.key).slice(TEACHER_CFG_PREFIX.length);
          const parsed = parseTeacherCfgRow(row);
          if (suffix && parsed) nextMap.set(suffix, parsed);
        }
      });
      _globalCfg = nextGlobal;
      _teacherCfgMap = nextMap;
      _loaded = true;
    } catch (e) {
      console.warn('[OcaTeacherCheckinSuite] loadConfigs exception:', e);
    }
    return { globalCfg: _globalCfg, count: _teacherCfgMap.size };
  }

  async function loadTeachersDirectory() {
    if (typeof _supabase === 'undefined' || !_supabase) return [];
    try {
      const { data, error } = await _supabase
        .from('staff_users')
        .select('username, full_name, role, is_active')
        .eq('is_active', true)
        .order('full_name', { ascending: true });
      if (error) {
        console.warn('[OcaTeacherCheckinSuite] loadTeachersDirectory error:', error.message);
        return [];
      }
      _teachersList = (Array.isArray(data) ? data : []).filter((u) => {
        const r = String(u.role || '').toLowerCase();
        return /(teacher|ครู|ผู้สอน|อาจารย์)/.test(r);
      });
    } catch (e) {
      console.warn('[OcaTeacherCheckinSuite] loadTeachersDirectory exception:', e);
    }
    return _teachersList;
  }

  function showRightToast(title, msg, type = 'success') {
    if (typeof global.showToast === 'function') {
      global.showToast(title, msg, type, 2600);
    }
  }

  async function saveGlobalConfig(next) {
    if (typeof _supabase === 'undefined' || !_supabase) return;
    _globalCfg = { ..._globalCfg, ...next };
    const nameStr = `${_globalCfg.stdIn}|${_globalCfg.stdOut}|${_globalCfg.graceMin}|${_globalCfg.enforceMode}|${_globalCfg.pushTeacher ? '1' : '0'}`.slice(0, 90);
    const { error } = await _supabase.from('fee_settings').upsert([{
      key: GLOBAL_CFG_KEY,
      name: nameStr,
      amount: 1,
      mode: _globalCfg.enforceMode,
      updated_at: new Date().toISOString()
    }], { onConflict: 'key' });
    if (error) {
      showRightToast('บันทึกไม่สำเร็จ', error.message, 'error');
      return;
    }
    if (typeof global.broadcastOcaDataSync === 'function') global.broadcastOcaDataSync('fee_settings');
    showRightToast('บันทึกอัตโนมัติแล้ว', `เวลาเริ่มต้น ${_globalCfg.stdIn}–${_globalCfg.stdOut} (ผ่อนผัน ${_globalCfg.graceMin} นาที)`, 'success');
    renderSettingsTable();
  }

  async function saveTeacherConfigsBatch(items) {
    if (typeof _supabase === 'undefined' || !_supabase || !Array.isArray(items) || items.length === 0) return;
    const nowIso = new Date().toISOString();
    const payload = items.map((it) => {
      const key = safeAsciiKey(it.username);
      const nameStr = `${it.inTime || ''}|${it.outTime || ''}|${it.graceMin !== null && it.graceMin !== undefined ? it.graceMin : ''}|${it.method}|${it.enforceMode || ''}`.slice(0, 90);
      return {
        key: TEACHER_CFG_PREFIX + key,
        name: nameStr,
        amount: 1,
        mode: it.method,
        updated_at: nowIso
      };
    });
    const { error } = await _supabase.from('fee_settings').upsert(payload, { onConflict: 'key' });
    if (error) {
      showRightToast('บันทึกไม่สำเร็จ', error.message, 'error');
      return;
    }
    items.forEach((it) => {
      _teacherCfgMap.set(safeAsciiKey(it.username), {
        inTime: it.inTime || '',
        outTime: it.outTime || '',
        graceMin: it.graceMin !== null && it.graceMin !== undefined ? it.graceMin : null,
        method: it.method,
        enforceMode: it.enforceMode || ''
      });
    });
    if (typeof global.broadcastOcaDataSync === 'function') global.broadcastOcaDataSync('fee_settings');
    showRightToast('บันทึกอัตโนมัติแล้ว', `อัปเดตการตั้งค่าครู ${items.length} คนเรียบร้อย`, 'success');
    renderSettingsTable();
  }

  function ensureSettingsSubviewMounted() {
    let view = document.getElementById('subviewSettingsTeacherHours');
    if (view) return view;
    const anchor = document.getElementById('subviewSettingsAppConfig') || document.getElementById('subviewSettingsDevice');
    if (!anchor || !anchor.parentNode) return null;
    view = document.createElement('div');
    view.id = 'subviewSettingsTeacherHours';
    view.className = 'oca-settings-subview';
    view.style.display = 'none';
    anchor.parentNode.appendChild(view);
    return view;
  }

  function renderSettingsShell() {
    const view = ensureSettingsSubviewMounted();
    if (!view) return;
    view.innerHTML = `
      <div style="background:var(--bg-card); border:1px solid var(--border-soft); border-radius:14px; padding:18px 20px; margin-bottom:16px; box-shadow:var(--shadow-card);">
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
          <div>
            <h3 style="margin:0; font-size:17px; font-weight:800; color:var(--text-main);">
              <i class="fa-solid fa-user-clock" style="color:var(--color-gold); margin-right:8px;"></i>ตั้งค่าเวลาเข้า-ออก &amp; วิธีลงเวลาครูผู้สอน (Auto-Save)
            </h3>
            <div style="font-size:12.5px; color:var(--text-muted); margin-top:2px;">
              กำหนดค่ามาตรฐานกลาง และเลือกเฉพาะรายบุคคลได้ว่าจะให้สแกนนิ้ว (ที่สถาบัน), แนบภาพ (สอน Online ที่บ้าน) หรือใช้ได้ทั้ง 2 ระบบ
            </div>
          </div>
          <span style="font-size:11.5px; font-weight:700; padding:4px 10px; border-radius:999px; background:rgba(16,185,129,0.14); color:#047857; border:1px solid rgba(16,185,129,0.35);">
            <i class="fa-solid fa-bolt"></i> บันทึกอัตโนมัติ
          </span>
        </div>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:12px; align-items:end;">
          <div>
            <label style="display:block; font-size:12px; font-weight:700; color:var(--text-main); margin-bottom:4px;">เวลาเข้ามาตรฐาน</label>
            <input type="time" id="cfgTchStdIn" class="oca-input" value="${esc(_globalCfg.stdIn)}" style="width:100%; height:36px;">
          </div>
          <div>
            <label style="display:block; font-size:12px; font-weight:700; color:var(--text-main); margin-bottom:4px;">เวลาออกมาตรฐาน</label>
            <input type="time" id="cfgTchStdOut" class="oca-input" value="${esc(_globalCfg.stdOut)}" style="width:100%; height:36px;">
          </div>
          <div>
            <label style="display:block; font-size:12px; font-weight:700; color:var(--text-main); margin-bottom:4px;">ผ่อนผันสาย (นาที)</label>
            <input type="number" id="cfgTchGrace" class="oca-input" min="0" max="180" value="${esc(_globalCfg.graceMin)}" style="width:100%; height:36px;">
          </div>
          <div>
            <label style="display:block; font-size:12px; font-weight:700; color:var(--text-main); margin-bottom:4px;">เมื่อลงเวลานอกช่วง</label>
            <select id="cfgTchEnforce" class="oca-input" style="width:100%; height:36px;">
              <option value="WARN" ${_globalCfg.enforceMode === 'WARN' ? 'selected' : ''}>แจ้งเตือนแต่บันทึกได้ (แนะนำ)</option>
              <option value="BLOCK" ${_globalCfg.enforceMode === 'BLOCK' ? 'selected' : ''}>บล็อกนอกเวลา (Strict)</option>
            </select>
          </div>
          <label style="display:flex; align-items:center; gap:8px; font-size:12.5px; font-weight:600; color:var(--text-main); cursor:pointer; padding:8px 10px; border-radius:10px; border:1px solid var(--border-soft); background:var(--bg-app); min-height:36px;">
            <input type="checkbox" id="cfgTchPushSelf" ${_globalCfg.pushTeacher ? 'checked' : ''} style="width:16px; height:16px; accent-color:#047857;">
            <span>แจ้งเตือนมือถือครูเจ้าของบัญชี</span>
          </label>
        </div>
      </div>

      <div style="background:var(--bg-card); border:1px solid var(--border-soft); border-radius:14px; padding:18px 20px; box-shadow:var(--shadow-card);">
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
          <input type="text" id="inpTchCfgSearch" class="oca-input" placeholder="ค้นหาชื่อหรือ username ครู..." value="${esc(_searchTerm)}" style="min-width:240px; flex:1; max-width:340px; height:36px;">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span id="lblTchSelectedCount" style="font-size:12px; font-weight:700; color:var(--text-muted);">เลือก ${_selectedUsernames.size} คน</span>
            <select id="selTchBatchMethod" class="oca-input" style="height:34px; font-size:12px;">
              <option value="">-- ตั้งโหมดแบบกลุ่ม --</option>
              <option value="BIOMETRIC">สแกนนิ้ว + GPS</option>
              <option value="PHOTO">แนบภาพ (Online ที่บ้าน)</option>
              <option value="BOTH">ใช้ได้ทั้ง 2 ระบบ</option>
            </select>
            <input type="time" id="inpTchBatchIn" class="oca-input" title="เวลาเข้าแบบกลุ่ม" style="height:34px; font-size:12px;">
            <input type="time" id="inpTchBatchOut" class="oca-input" title="เวลาออกแบบกลุ่ม" style="height:34px; font-size:12px;">
            <button type="button" id="btnTchBatchApply" class="oca-btn-primary" style="height:34px; padding:0 12px; font-size:12px; font-weight:700; border-radius:8px; border:none; cursor:pointer; background:#047857; color:#FFFFFF;">
              <i class="fa-solid fa-layer-group"></i> ใช้กับที่เลือก
            </button>
          </div>
        </div>
        <div class="oca-table-scroll-container oca-custom-scrollbar" style="max-height:520px; overflow:auto !important; border:1px solid var(--border-soft); border-radius:10px;">
          <table style="width:100%; border-collapse:collapse; font-size:12.5px;">
            <thead>
              <tr style="background:var(--bg-app);">
                <th style="position:sticky; top:0; background:var(--bg-app); z-index:2; padding:10px 8px; text-align:center; white-space:nowrap; width:40px;"><input type="checkbox" id="chkTchCfgAll"></th>
                <th style="position:sticky; top:0; background:var(--bg-app); z-index:2; padding:10px 12px; text-align:left; white-space:nowrap;">ครูผู้สอน</th>
                <th style="position:sticky; top:0; background:var(--bg-app); z-index:2; padding:10px 10px; text-align:center; white-space:nowrap;">เวลาเข้า</th>
                <th style="position:sticky; top:0; background:var(--bg-app); z-index:2; padding:10px 10px; text-align:center; white-space:nowrap;">เวลาออก</th>
                <th style="position:sticky; top:0; background:var(--bg-app); z-index:2; padding:10px 10px; text-align:center; white-space:nowrap;">วิธีลงเวลาที่อนุญาต</th>
                <th style="position:sticky; top:0; background:var(--bg-app); z-index:2; padding:10px 10px; text-align:center; white-space:nowrap;">สถานะ</th>
              </tr>
            </thead>
            <tbody id="tbodyTchCfgList"></tbody>
          </table>
        </div>
      </div>`;

    const bindGlobal = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', fn);
    };
    bindGlobal('cfgTchStdIn', (e) => saveGlobalConfig({ stdIn: e.target.value || '08:30' }));
    bindGlobal('cfgTchStdOut', (e) => saveGlobalConfig({ stdOut: e.target.value || '17:30' }));
    bindGlobal('cfgTchGrace', (e) => saveGlobalConfig({ graceMin: Math.max(0, Math.min(180, parseInt(e.target.value, 10) || 0)) }));
    bindGlobal('cfgTchEnforce', (e) => saveGlobalConfig({ enforceMode: e.target.value === 'BLOCK' ? 'BLOCK' : 'WARN' }));
    bindGlobal('cfgTchPushSelf', (e) => saveGlobalConfig({ pushTeacher: Boolean(e.target.checked) }));

    const sEl = document.getElementById('inpTchCfgSearch');
    if (sEl) sEl.addEventListener('input', (e) => { _searchTerm = e.target.value || ''; renderSettingsTable(); });
    const allEl = document.getElementById('chkTchCfgAll');
    if (allEl) allEl.addEventListener('change', (e) => {
      const visible = getFilteredTeachers();
      if (e.target.checked) visible.forEach((t) => _selectedUsernames.add(t.username));
      else visible.forEach((t) => _selectedUsernames.delete(t.username));
      renderSettingsTable();
    });
    const batchBtn = document.getElementById('btnTchBatchApply');
    if (batchBtn) batchBtn.addEventListener('click', async () => {
      if (_selectedUsernames.size === 0) {
        showRightToast('กรุณาเลือกครูก่อน', 'ติ๊กเลือกครูอย่างน้อย 1 คนเพื่อตั้งค่าแบบกลุ่ม', 'warning');
        return;
      }
      const bm = document.getElementById('selTchBatchMethod')?.value || '';
      const bi = document.getElementById('inpTchBatchIn')?.value || '';
      const bo = document.getElementById('inpTchBatchOut')?.value || '';
      if (!bm && !bi && !bo) {
        showRightToast('ยังไม่ได้เลือกค่าที่จะใช้', 'กรุณาเลือกโหมดลงเวลา หรือเวลาเข้า/ออกแบบกลุ่ม', 'warning');
        return;
      }
      const items = Array.from(_selectedUsernames).map((uname) => {
        const cur = _teacherCfgMap.get(safeAsciiKey(uname)) || { inTime: '', outTime: '', graceMin: null, method: 'BIOMETRIC', enforceMode: '' };
        return {
          username: uname,
          inTime: bi || cur.inTime,
          outTime: bo || cur.outTime,
          graceMin: cur.graceMin,
          method: bm || cur.method,
          enforceMode: cur.enforceMode
        };
      });
      await saveTeacherConfigsBatch(items);
      _selectedUsernames.clear();
      renderSettingsTable();
    });
    renderSettingsTable();
  }

  function getFilteredTeachers() {
    const q = _searchTerm.trim().toLowerCase();
    if (!q) return _teachersList;
    return _teachersList.filter((t) =>
      String(t.full_name || '').toLowerCase().includes(q) ||
      String(t.username || '').toLowerCase().includes(q)
    );
  }

  function renderSettingsTable() {
    const tbody = document.getElementById('tbodyTchCfgList');
    const lblCnt = document.getElementById('lblTchSelectedCount');
    if (lblCnt) lblCnt.textContent = `เลือก ${_selectedUsernames.size} คน`;
    if (!tbody) return;
    const rows = getFilteredTeachers();
    if (rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="padding:26px; text-align:center; color:var(--text-muted);">ไม่พบรายชื่อครูผู้สอน</td></tr>';
      return;
    }
    tbody.innerHTML = rows.map((t) => {
      const ov = _teacherCfgMap.get(safeAsciiKey(t.username)) || { inTime: '', outTime: '', graceMin: null, method: 'BIOMETRIC', enforceMode: '' };
      const checked = _selectedUsernames.has(t.username) ? 'checked' : '';
      const modeBadge = ov.method === 'PHOTO'
        ? '<span style="padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; background:rgba(14,165,233,0.16); color:#0369A1;">แนบภาพ</span>'
        : ov.method === 'BOTH'
          ? '<span style="padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; background:rgba(215,166,0,0.2); color:#92400E;">ทั้ง 2 ระบบ</span>'
          : '<span style="padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; background:rgba(16,185,129,0.16); color:#047857;">สแกนนิ้ว</span>';
      return `<tr style="border-top:1px solid var(--border-soft);" data-tch-user="${esc(t.username)}">
        <td style="padding:8px; text-align:center;"><input type="checkbox" class="chk-tch-row" data-u="${esc(t.username)}" ${checked}></td>
        <td style="padding:8px 12px;">
          <div style="font-weight:700; color:var(--text-main);">${esc(t.full_name || t.username)}</div>
          <div style="font-size:11px; color:var(--text-muted); font-family:monospace;">@${esc(t.username)}</div>
        </td>
        <td style="padding:8px 10px; text-align:center;"><input type="time" class="oca-input inp-tch-in" data-u="${esc(t.username)}" value="${esc(ov.inTime)}" title="เว้นว่าง = ${_globalCfg.stdIn}" style="height:32px; font-size:12px;"></td>
        <td style="padding:8px 10px; text-align:center;"><input type="time" class="oca-input inp-tch-out" data-u="${esc(t.username)}" value="${esc(ov.outTime)}" title="เว้นว่าง = ${_globalCfg.stdOut}" style="height:32px; font-size:12px;"></td>
        <td style="padding:8px 10px; text-align:center;">
          <select class="oca-input sel-tch-method" data-u="${esc(t.username)}" style="height:32px; font-size:12px;">
            <option value="BIOMETRIC" ${ov.method === 'BIOMETRIC' ? 'selected' : ''}>สแกนนิ้ว + GPS</option>
            <option value="PHOTO" ${ov.method === 'PHOTO' ? 'selected' : ''}>แนบภาพ (Online ที่บ้าน)</option>
            <option value="BOTH" ${ov.method === 'BOTH' ? 'selected' : ''}>ใช้ได้ทั้ง 2 ระบบ</option>
          </select>
        </td>
        <td style="padding:8px 10px; text-align:center; white-space:nowrap;">${modeBadge} <button type="button" class="btn-tch-reset-row" data-u="${esc(t.username)}" title="รีเซ็ตกลับค่าเริ่มต้น" style="margin-left:4px; padding:2px 7px; border-radius:6px; border:1px solid var(--border-soft); background:transparent; color:var(--text-muted); font-size:11px; font-weight:700; cursor:pointer;"><i class="fa-solid fa-rotate-left"></i> รีเซ็ต</button></td>
      </tr>`;
    }).join('');

    tbody.querySelectorAll('.chk-tch-row').forEach((cb) => {
      cb.addEventListener('change', (e) => {
        const u = e.target.dataset.u;
        if (e.target.checked) _selectedUsernames.add(u); else _selectedUsernames.delete(u);
        const lc = document.getElementById('lblTchSelectedCount');
        if (lc) lc.textContent = `เลือก ${_selectedUsernames.size} คน`;
      });
    });
    const saveRow = (u) => {
      const tr = Array.from(tbody.querySelectorAll('tr[data-tch-user]')).find((r) => r.dataset.tchUser === u);
      if (!tr) return;
      const inTime = tr.querySelector('.inp-tch-in')?.value || '';
      const outTime = tr.querySelector('.inp-tch-out')?.value || '';
      const method = tr.querySelector('.sel-tch-method')?.value || 'BIOMETRIC';
      const cur = _teacherCfgMap.get(safeAsciiKey(u)) || { graceMin: null, enforceMode: '' };
      saveTeacherConfigsBatch([{ username: u, inTime, outTime, graceMin: cur.graceMin, method, enforceMode: cur.enforceMode }]);
    };
    tbody.querySelectorAll('.inp-tch-in, .inp-tch-out, .sel-tch-method').forEach((el) => {
      el.addEventListener('change', (e) => saveRow(e.target.dataset.u));
    });
    tbody.querySelectorAll('.btn-tch-reset-row').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const u = e.currentTarget.dataset.u;
        if (!u) return;
        if (typeof global.requireSecurityPinVerification === 'function') {
          const ok = await global.requireSecurityPinVerification('ยืนยันการรีเซ็ตเวลาเข้า-ออกครู', `รีเซ็ตการตั้งค่าของครู @${u} กลับเป็นค่ามาตรฐานกลาง (${_globalCfg.stdIn}–${_globalCfg.stdOut}, สแกนนิ้ว)`);
          if (!ok) return;
        }
        await saveTeacherConfigsBatch([{ username: u, inTime: '', outTime: '', graceMin: null, method: 'BIOMETRIC', enforceMode: '' }]);
      });
    });
  }

  async function openSettingsView() {
    const view = ensureSettingsSubviewMounted();
    if (!view) return;
    view.style.display = 'block';
    view.innerHTML = '<div style="padding:40px; text-align:center; color:var(--text-muted);"><i class="fa-solid fa-spinner fa-spin" style="font-size:22px; color:var(--color-gold);"></i><div style="margin-top:8px;">กำลังโหลดรายชื่อครูและการตั้งค่า...</div></div>';
    await Promise.all([loadConfigs(true), loadTeachersDirectory()]);
    renderSettingsShell();
  }

  async function refreshTeacherJwtBeforeCheckin() {
    if (typeof _supabase === 'undefined' || !_supabase || !_supabase.auth) return true;
    try {
      const { data: sData } = await _supabase.auth.getSession();
      const sess = sData && sData.session;
      const exp = sess && sess.expires_at ? sess.expires_at * 1000 : 0;
      if (!sess || (exp && exp - Date.now() < 120 * 1000)) {
        const { data: rData, error: rErr } = await _supabase.auth.refreshSession();
        if (rErr || !rData || !rData.session) {
          console.warn('[OcaTeacherCheckinSuite] JWT refresh failed:', rErr?.message);
          return false;
        }
      }
      return true;
    } catch (e) {
      console.warn('[OcaTeacherCheckinSuite] JWT refresh exception:', e);
      return false;
    }
  }

  function formatWebauthnError(errCode, distMeters, detailMsg) {
    const c = String(errCode || '').toUpperCase();
    if (c === 'OUTSIDE_GEOFENCE') {
      return `คุณอยู่นอกพื้นที่สถาบัน OCA (ระยะห่างจริงจากเซิร์ฟเวอร์ ${distMeters != null ? distMeters + ' ม.' : 'เกินกำหนด'})`;
    }
    if (c === 'OUTSIDE_WINDOW') {
      return detailMsg || 'อยู่นอกช่วงเวลาลงเวลาที่เจ้าหน้าที่กำหนด';
    }
    if (c === 'DUPLICATE_PHOTO_HASH') {
      return 'ภาพหลักฐานนี้เคยถูกส่งซ้ำแล้ว กรุณาถ่ายภาพใหม่หรือแนบภาพหน้าจอคาบสอนปัจจุบัน';
    }
    if (c === 'METHOD_NOT_ALLOWED') {
      return 'บัญชีของคุณไม่ได้รับอนุญาตให้ลงเวลาด้วยวิธีนี้ กรุณาติดต่อเจ้าหน้าที่';
    }
    if (c.includes('SIGN COUNT') || c.includes('SIGN_COUNT')) {
      return 'ตรวจพบความผิดปกติของอุปกรณ์ยืนยันตัวตน กรุณาติดต่อผู้ดูแลระบบ';
    }
    if (c.includes('MISMATCH') || c.includes('NOT BOUND')) {
      return 'เครื่องนี้ไม่ตรงกับอุปกรณ์ที่ลงทะเบียนลายนิ้วมือไว้ กรุณาใช้เครื่องที่ลงทะเบียน';
    }
    if (c.includes('EXPIRED') || c.includes('CHALLENGE')) {
      return 'คำขอยืนยันตัวตนหมดอายุ กรุณากดลงเวลาใหม่อีกครั้ง';
    }
    if (c.includes('NOTALLOWED')) {
      return 'ยกเลิกการสแกนลายนิ้วมือ หรือหมดเวลารอการสแกน';
    }
    return detailMsg || 'ไม่สามารถยืนยันตัวตนเพื่อลงเวลาได้ กรุณาลองใหม่อีกครั้ง';
  }

  async function notifyTeacherSelfPush(username, title, body) {
    try {
      if (!_globalCfg.pushTeacher || !username || typeof _supabase === 'undefined' || !_supabase) return;
      const { error } = await _supabase.functions.invoke('send-staff-push', {
        body: {
          category: 'teacher',
          targetUsernames: [String(username).trim().toLowerCase()],
          title: String(title || 'แจ้งเตือนลงเวลาครู OCA').slice(0, 90),
          body: String(body || '').slice(0, 180),
          url: './index.html#teacher'
        }
      });
      if (error) console.warn('[OcaTeacherCheckinSuite] self push warn:', error.message);
    } catch (e) {
      console.warn('[OcaTeacherCheckinSuite] self push exception:', e);
    }
  }

  async function sha256HexFromBuffer(buf) {
    const hashBuf = await crypto.subtle.digest('SHA-256', buf);
    const bytes = new Uint8Array(hashBuf);
    let out = '';
    for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
    return out;
  }

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('ไม่สามารถอ่านไฟล์ภาพได้')); };
      img.src = url;
    });
  }

  async function processPhotoWithWatermark(file, teacherName) {
    const rawBuf = await file.arrayBuffer();
    const sha256 = await sha256HexFromBuffer(rawBuf);
    const bitmap = await loadImageFromFile(file);
    const maxW = 960;
    const scale = bitmap.width > maxW ? (maxW / bitmap.width) : 1;
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, w, h);

    // Stamp Thai date/time + teacher name + GPS coordinates watermark
    const nowStr = new Date().toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' });
    const pos = global._teacherCurrentPosition;
    const gpsTxt = (pos && typeof pos.lat === 'number') ? `GPS ${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}` : 'Online / ไม่พบพิกัด';
    const wmText = `OCA • ${teacherName} • ${nowStr} • ${gpsTxt}`;
    const barH = Math.max(28, Math.round(h * 0.065));
    ctx.fillStyle = 'rgba(2, 44, 34, 0.78)';
    ctx.fillRect(0, h - barH, w, barH);
    ctx.fillStyle = '#FEF3C7';
    ctx.font = `700 ${Math.max(12, Math.round(barH * 0.44))}px sans-serif`;
    ctx.fillText(wmText, 10, h - Math.round(barH * 0.3));

    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    const b64 = dataUrl.split(',')[1] || '';
    return { dataUrl, base64Jpeg: b64, sha256 };
  }

  async function submitPhotoCheckin(checkType) {
    const user = typeof global.getSavedCurrentUser === 'function' ? global.getSavedCurrentUser() : null;
    if (!user || !user.username) {
      showRightToast('กรุณาเข้าสู่ระบบ', 'ไม่พบข้อมูลบัญชีครูผู้สอน', 'warning');
      return;
    }
    if (!_selectedPhotoBlob) {
      showRightToast('กรุณาแนบภาพหลักฐาน', 'ถ่ายภาพสดหรือแนบภาพหน้าจอห้องสอนก่อนกดลงเวลา', 'warning');
      return;
    }
    const jwtOk = await refreshTeacherJwtBeforeCheckin();
    if (!jwtOk) {
      showRightToast('เซสชันหมดอายุ', 'กรุณาออกจากระบบแล้วเข้าสู่ระบบใหม่อีกครั้ง', 'error');
      return;
    }
    const btnIn = document.getElementById('btnPhotoClockIn');
    const btnOut = document.getElementById('btnPhotoClockOut');
    if (btnIn) btnIn.disabled = true;
    if (btnOut) btnOut.disabled = true;
    try {
      const pos = global._teacherCurrentPosition || {};
      const devId = (typeof global.getDeviceFingerprint === 'function' ? global.getDeviceFingerprint() : localStorage.getItem('oca_device_id')) || '';
      const { data, error } = await _supabase.functions.invoke('webauthn-checkin', {
        body: {
          action: 'photo-checkin',
          username: user.username,
          checkType,
          photoBase64: _selectedPhotoBlob,
          photoSha256: _selectedPhotoHash,
          latitude: typeof pos.lat === 'number' ? pos.lat : null,
          longitude: typeof pos.lng === 'number' ? pos.lng : null,
          accuracy: typeof pos.accuracy === 'number' ? pos.accuracy : null,
          device_id: String(devId || '').slice(0, 80),
          client_ts: new Date().toISOString()
        }
      });
      if (error || !data || !data.verified) {
        let errCode = String(data?.error || '');
        if (!errCode && error?.context?.clone) {
          try { const eb = await error.context.clone().json(); errCode = String(eb?.error || ''); } catch (_) {}
        }
        const msg = formatWebauthnError(errCode, data?.distanceMeters, data?.message || error?.message);
        showRightToast('ลงเวลาแนบภาพไม่สำเร็จ', msg, 'error');
        return;
      }
      const statusTxt = data.timeStatus === 'LATE'
        ? `มาสาย ${data.lateMinutes || 0} นาที`
        : data.timeStatus === 'EARLY_LEAVE'
          ? `ออกก่อนเวลา ${data.earlyLeaveMinutes || 0} นาที`
          : 'ตรงเวลา';
      const actionWord = checkType === 'OUT' ? 'ออกงาน' : 'เข้างาน';
      showRightToast(`ลงเวลา${actionWord} (แนบภาพ) สำเร็จ`, `สถานะ: ${statusTxt}`, data.timeStatus === 'EARLY_LEAVE' || data.timeStatus === 'LATE' ? 'warning' : 'success');
      notifyTeacherSelfPush(user.username, `ลงเวลา${actionWord}สำเร็จ (${statusTxt})`, `บันทึกหลักฐานแบบแนบภาพเรียบร้อยแล้ว`);
      _selectedPhotoBlob = null;
      _selectedPhotoHash = '';
      _selectedPhotoPreviewUrl = '';
      const pv = document.getElementById('imgPhotoCheckinPreview');
      if (pv) { pv.src = ''; pv.style.display = 'none'; }
      const inp = document.getElementById('inpTeacherPhotoEvidence');
      if (inp) inp.value = '';
      refreshTodayPhotoStatus(user.username);
      if (typeof global.renderTeacherCheckInHistory === 'function') global.renderTeacherCheckInHistory();
    } catch (e) {
      showRightToast('ลงเวลาแนบภาพไม่สำเร็จ', e.message || String(e), 'error');
    } finally {
      if (btnIn) btnIn.disabled = false;
      if (btnOut) btnOut.disabled = false;
    }
  }

  async function refreshTodayPhotoStatus(username) {
    const strip = document.getElementById('boxTeacherTodayPhotoStatus');
    if (!strip || !username || typeof _supabase === 'undefined' || !_supabase) return;
    try {
      const bkkToday = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
      const { data, error } = await _supabase
        .from('security_audit_logs')
        .select('action, created_at, details')
        .eq('username', username)
        .in('action', ['TEACHER_CLOCK_IN', 'TEACHER_CLOCK_OUT'])
        .gte('created_at', bkkToday + 'T00:00:00+07:00')
        .lte('created_at', bkkToday + 'T23:59:59+07:00')
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) return;
      let inRow = null, outRow = null;
      (Array.isArray(data) ? data : []).forEach((r) => {
        let d = {};
        try { d = typeof r.details === 'string' && r.details.trim().startsWith('{') ? JSON.parse(r.details) : {}; } catch (_) {}
        if (!inRow && r.action === 'TEACHER_CLOCK_IN') inRow = { r, d };
        if (!outRow && r.action === 'TEACHER_CLOCK_OUT') outRow = { r, d };
      });
      const inUrl = (inRow && inRow.d.photo_path) ? await resolvePhotoSignedUrl(inRow.d.photo_path) : '';
      const outUrl = (outRow && outRow.d.photo_path) ? await resolvePhotoSignedUrl(outRow.d.photo_path) : '';
      const fmtCard = (label, row, url, color) => {
        if (!row) {
          return `<div style="flex:1; min-width:170px; padding:8px 10px; border-radius:9px; border:1px dashed var(--border-soft); background:var(--bg-card); font-size:11.5px; color:var(--text-muted);"><strong style="color:${color};">${label}:</strong> ยังไม่ลงเวลา</div>`;
        }
        const tm = new Date(row.r.created_at).toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' });
        const st = row.d.time_status === 'LATE' ? ` (สาย ${row.d.late_minutes || 0} น.)` : (row.d.time_status === 'EARLY_LEAVE' ? ` (ออกก่อน ${row.d.early_leave_minutes || 0} น.)` : ' (ตรงเวลา)');
        const img = url ? `<img src="${esc(url)}" alt="${esc(label)}" style="width:32px; height:32px; object-fit:cover; border-radius:6px; border:1px solid var(--border-soft); flex-shrink:0;">` : '';
        return `<div style="flex:1; min-width:170px; display:flex; align-items:center; gap:8px; padding:8px 10px; border-radius:9px; border:1px solid ${color}; background:var(--bg-card); font-size:11.5px;">${img}<div><div style="font-weight:800; color:${color};"><i class="fa-solid fa-circle-check"></i> ${label} ${esc(tm)} น.</div><div style="color:var(--text-muted); font-size:11px;">${esc(st.trim())}</div></div></div>`;
      };
      strip.innerHTML = fmtCard('เข้างาน', inRow, inUrl, '#047857') + fmtCard('ออกงาน', outRow, outUrl, '#B45309');
    } catch (_) {}
  }

  async function enhanceTeacherTerminal() {
    const user = typeof global.getSavedCurrentUser === 'function' ? global.getSavedCurrentUser() : null;
    const btnIn = document.getElementById('btnClockInAction');
    if (!user || !btnIn) return;
    await loadConfigs(false);
    const eff = getEffectiveTeacherCfg(user.username);
    const host = btnIn.closest('.oca-tp-terminal-card') || btnIn.parentNode?.parentNode;
    if (!host) return;

    let banner = document.getElementById('boxTeacherScheduleModeBanner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'boxTeacherScheduleModeBanner';
      banner.style.cssText = 'margin:10px 0 12px; padding:10px 12px; border-radius:10px; border:1px solid rgba(215,166,0,0.4); background:rgba(215,166,0,0.10); font-size:12.5px; color:var(--text-main); display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; align-items:center;';
      host.insertBefore(banner, host.firstChild);
    }
    banner.innerHTML = `
      <div><i class="fa-solid fa-user-clock" style="color:var(--color-gold); margin-right:6px;"></i><strong>ตารางเวลาของคุณ:</strong> ${esc(eff.inTime)} – ${esc(eff.outTime)} น. (ผ่อนผัน ${eff.graceMin} นาที)</div>
      <span style="font-size:11.5px; font-weight:800; padding:3px 10px; border-radius:999px; background:#064E3B; color:#FDE68A;">โหมด: ${esc(methodLabel(eff.method))}</span>`;

    // Toggle biometric terminal buttons when teacher is PHOTO-only
    const bioRow = btnIn.parentNode;
    if (bioRow && bioRow.style) {
      bioRow.style.display = eff.method === 'PHOTO' ? 'none' : '';
    }

    let photoBox = document.getElementById('boxTeacherPhotoCheckin');
    if (eff.method === 'PHOTO' || eff.method === 'BOTH') {
      if (!photoBox) {
        photoBox = document.createElement('div');
        photoBox.id = 'boxTeacherPhotoCheckin';
        photoBox.style.cssText = 'margin-top:12px; padding:14px; border-radius:12px; border:1.5px dashed rgba(3,105,161,0.45); background:rgba(14,165,233,0.08);';
        host.appendChild(photoBox);
      }
      photoBox.style.display = 'block';
      photoBox.innerHTML = `
        <div style="font-size:13px; font-weight:800; color:var(--text-main); margin-bottom:6px;">
          <i class="fa-solid fa-camera" style="color:#0369A1; margin-right:6px;"></i>ลงเวลาแบบแนบภาพ (สอน Online — บังคับแนบทั้งเข้างานและออกงาน)
        </div>
        <div style="font-size:11.5px; color:var(--text-muted); margin-bottom:10px;">
          ถ่ายภาพสดหรือแนบภาพหน้าจอคาบสอนใหม่ทั้งตอนเข้างานและออกงาน ระบบประทับลายน้ำเวลาไทยและกันรูปซ้ำ (ออกก่อนเวลาได้ ระบบจะบันทึกเวลาออกและระบุออกก่อนเวลา)
        </div>
        <div id="boxTeacherTodayPhotoStatus" style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;"></div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <input type="file" id="inpTeacherPhotoEvidence" accept="image/*" capture="user" class="oca-input" style="flex:1; min-width:190px; font-size:12px;">
          <button type="button" id="btnPhotoClockIn" style="padding:8px 14px; border-radius:8px; border:none; background:#047857; color:#FFFFFF; font-weight:700; font-size:12.5px; cursor:pointer;">
            <i class="fa-solid fa-right-to-bracket"></i> แนบภาพเข้างาน
          </button>
          <button type="button" id="btnPhotoClockOut" style="padding:8px 14px; border-radius:8px; border:none; background:#B45309; color:#FFFFFF; font-weight:700; font-size:12.5px; cursor:pointer;">
            <i class="fa-solid fa-right-from-bracket"></i> แนบภาพออกงาน
          </button>
        </div>
        <img id="imgPhotoCheckinPreview" alt="Preview" style="display:none; margin-top:10px; max-height:160px; border-radius:8px; border:1px solid var(--border-soft);">`;
      const fInp = document.getElementById('inpTeacherPhotoEvidence');
      if (fInp) fInp.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const out = await processPhotoWithWatermark(file, user.fullName || user.username);
          _selectedPhotoBlob = out.base64Jpeg;
          _selectedPhotoHash = out.sha256;
          _selectedPhotoPreviewUrl = out.dataUrl;
          const pv = document.getElementById('imgPhotoCheckinPreview');
          if (pv) { pv.src = _selectedPhotoPreviewUrl; pv.style.display = 'block'; }
        } catch (err) {
          showRightToast('อ่านภาพไม่สำเร็จ', err.message || 'กรุณาเลือกไฟล์ภาพใหม่', 'error');
        }
      });
      document.getElementById('btnPhotoClockIn')?.addEventListener('click', () => submitPhotoCheckin('IN'));
      document.getElementById('btnPhotoClockOut')?.addEventListener('click', () => submitPhotoCheckin('OUT'));
      refreshTodayPhotoStatus(user.username);
    } else if (photoBox) {
      photoBox.style.display = 'none';
    }
  }

  async function resolvePhotoSignedUrl(photoPath) {
    if (!photoPath || typeof _supabase === 'undefined' || !_supabase) return '';
    if (_lastSignedUrlCache.has(photoPath)) return _lastSignedUrlCache.get(photoPath);
    try {
      const { data, error } = await _supabase.storage.from(PHOTO_BUCKET).createSignedUrl(photoPath, 600);
      if (!error && data && data.signedUrl) {
        _lastSignedUrlCache.set(photoPath, data.signedUrl);
        return data.signedUrl;
      }
    } catch (_) {}
    return '';
  }

  function openPhotoLightbox(url, caption) {
    let modal = document.getElementById('modalTeacherPhotoPreview');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modalTeacherPhotoPreview';
      modal.style.cssText = 'position:fixed; inset:0; z-index:99999; background:rgba(0,0,0,0.78); display:flex; align-items:center; justify-content:center; padding:20px;';
      modal.innerHTML = '<div style="background:#0F172A; color:#F8FAFC; border:1px solid rgba(215,166,0,0.5); border-radius:14px; padding:16px; max-width:92vw; max-height:92vh; text-align:center;"><img id="imgTchLightbox" style="max-width:85vw; max-height:72vh; border-radius:8px; display:block; margin:0 auto;"><div id="lblTchLightboxCap" style="font-size:12.5px; margin-top:10px; color:#FDE68A;"></div><button type="button" id="btnCloseTchLightbox" style="margin-top:12px; padding:6px 18px; border-radius:8px; border:none; background:#D4AF37; color:#0F172A; font-weight:800; cursor:pointer;">ปิด</button></div>';
      document.body.appendChild(modal);
      modal.addEventListener('click', (e) => { if (e.target === modal) modal.style.display = 'none'; });
      document.getElementById('btnCloseTchLightbox')?.addEventListener('click', () => { modal.style.display = 'none'; });
    }
    const img = document.getElementById('imgTchLightbox');
    const cap = document.getElementById('lblTchLightboxCap');
    if (img) img.src = url;
    if (cap) cap.textContent = caption || '';
    modal.style.display = 'flex';
  }

  let _popHideTimer = null;
  function getOrCreateHoverPopover() {
    let pop = document.getElementById('ocaTeacherHoverPopover');
    if (!pop) {
      pop = document.createElement('div');
      pop.id = 'ocaTeacherHoverPopover';
      pop.style.cssText = 'position:fixed; z-index:99998; display:none; max-width:340px; min-width:220px; background:#FFFFFF; color:#0F172A; border:1.5px solid #CBD5E1; border-radius:12px; padding:12px; box-shadow:0 16px 38px rgba(15,23,42,0.24); font-size:12px; line-height:1.45;';
      pop.addEventListener('mouseenter', () => { if (_popHideTimer) { clearTimeout(_popHideTimer); _popHideTimer = null; } });
      pop.addEventListener('mouseleave', () => { pop.style.display = 'none'; });
      document.body.appendChild(pop);
    }
    return pop;
  }

  function showHoverPopover(anchorEl, htmlContent) {
    if (_popHideTimer) { clearTimeout(_popHideTimer); _popHideTimer = null; }
    const pop = getOrCreateHoverPopover();
    pop.innerHTML = htmlContent;
    pop.style.display = 'block';
    const rect = anchorEl.getBoundingClientRect();
    const popW = Math.min(340, pop.offsetWidth || 280);
    const popH = pop.offsetHeight || 180;
    let left = rect.left + (rect.width / 2) - (popW / 2);
    left = Math.max(10, Math.min(window.innerWidth - popW - 10, left));
    let top = rect.bottom + 8;
    if (top + popH > window.innerHeight - 10) top = Math.max(10, rect.top - popH - 8);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }

  function hideHoverPopoverDelayed() {
    if (_popHideTimer) clearTimeout(_popHideTimer);
    _popHideTimer = setTimeout(() => {
      const pop = document.getElementById('ocaTeacherHoverPopover');
      if (pop) pop.style.display = 'none';
    }, 180);
  }

  function ensureReport2FilterControl() {
    const typeSel = document.getElementById('selReportTeacherTypeFilter');
    if (!typeSel || document.getElementById('selReportTeacherMethodFilter')) return;
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <label style="display:block; font-size:11.5px; font-weight:700; color:var(--text-main); margin-bottom:4px;">วิธีลงเวลา / ทุจริต:</label>
      <select id="selReportTeacherMethodFilter" class="oca-input" style="padding:7px 12px; font-size:12px; font-weight:600; border-radius:8px;">
        <option value="ALL">ทุกวิธี (ทั้งหมด)</option>
        <option value="BIOMETRIC">สแกนนิ้วเท่านั้น</option>
        <option value="PHOTO">แนบภาพเท่านั้น</option>
        <option value="FRAUD">เฉพาะต้องสงสัยทุจริต</option>
      </select>`;
    typeSel.parentNode.parentNode.appendChild(wrap);
    document.getElementById('selReportTeacherMethodFilter')?.addEventListener('change', () => {
      renderUnifiedReport2Table();
    });
  }

  function toBkkIsoDate(ts) {
    return new Date(new Date(ts).getTime() + 7 * 3600000).toISOString().slice(0, 10);
  }

  function formatThaiDateShort(iso) {
    const [y, m, d] = String(iso || '').split('-');
    if (!y || !m || !d) return iso || '-';
    return `${d}/${m}/${Number(y) + 543}`;
  }

  function formatBkkTime(ts) {
    if (!ts) return '-';
    return new Date(ts).toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function methodBadgeHtml(m) {
    if (!m) return '';
    return m === 'PHOTO'
      ? '<span style="padding:1px 7px; border-radius:999px; font-size:10.5px; font-weight:700; background:rgba(14,165,233,0.16); color:#0369A1;">แนบภาพ</span>'
      : '<span style="padding:1px 7px; border-radius:999px; font-size:10.5px; font-weight:700; background:rgba(16,185,129,0.16); color:#047857;">สแกนนิ้ว</span>';
  }

  async function renderUnifiedReport2Table() {
    const subview = document.getElementById('subviewReportTeacher');
    const tbody = document.getElementById('tbReportTeacherTimesheet');
    if (!subview || !tbody) return;
    ensureReport2FilterControl();
    // Remove legacy duplicate bottom evidence table if it ever existed in DOM
    const legacyBox = document.getElementById('boxReportTeacherEvidenceEnhanced');
    if (legacyBox && legacyBox.parentNode) legacyBox.parentNode.removeChild(legacyBox);

    const fromVal = document.getElementById('inpReportTeacherFromDate')?.value || '';
    const toVal = document.getElementById('inpReportTeacherToDate')?.value || '';
    const tchVal = document.getElementById('selReportTeacherFilter')?.value || 'ALL';
    const typeVal = String(document.getElementById('selReportTeacherTypeFilter')?.value || 'ALL').toUpperCase();
    const methodVal = String(document.getElementById('selReportTeacherMethodFilter')?.value || 'ALL').toUpperCase();
    if (typeof _supabase === 'undefined' || !_supabase) return;

    try {
      let q = _supabase.from('security_audit_logs')
        .select('id, created_at, username, action, details, status')
        .in('action', ['TEACHER_CLOCK_IN', 'TEACHER_CLOCK_OUT', 'TEACHER_CHECKIN_FRAUD_ALERT'])
        .order('created_at', { ascending: false })
        .limit(500);
      if (fromVal) q = q.gte('created_at', fromVal + 'T00:00:00+07:00');
      if (toVal) q = q.lte('created_at', toVal + 'T23:59:59+07:00');
      if (tchVal && tchVal !== 'ALL') q = q.eq('username', tchVal);
      const { data, error } = await q;
      if (error) {
        tbody.innerHTML = `<tr><td colspan="7" style="padding:20px; text-align:center; color:#DC2626;">โหลดรายงานไม่สำเร็จ: ${esc(error.message)}</td></tr>`;
        return;
      }

      const grouped = new Map();
      const rowsDesc = Array.isArray(data) ? data : [];
      for (const r of rowsDesc) {
        let d = {};
        try { d = typeof r.details === 'string' && r.details.trim().startsWith('{') ? JSON.parse(r.details) : {}; } catch (_) {}
        const isoDate = toBkkIsoDate(r.created_at);
        const key = `${r.username}__${isoDate}`;
        if (!grouped.has(key)) {
          grouped.set(key, {
            isoDate,
            dateStr: formatThaiDateShort(isoDate),
            username: r.username,
            teacherName: d.teacher_name || r.username,
            expectedIn: d.expected_in || '',
            expectedOut: d.expected_out || '',
            inTs: null, inMethod: '', inStatus: '', lateMinutes: 0, inPhotoPath: '', inPhotoUrl: '', inLat: null, inLng: null, inDist: null,
            outTs: null, outMethod: '', outStatus: '', earlyLeaveMinutes: 0, outPhotoPath: '', outPhotoUrl: '', outLat: null, outLng: null, outDist: null,
            fraudFlags: [],
            notes: []
          });
        }
        const g = grouped.get(key);
        if (d.teacher_name && g.teacherName === g.username) g.teacherName = d.teacher_name;
        if (!g.expectedIn && d.expected_in) g.expectedIn = d.expected_in;
        if (!g.expectedOut && d.expected_out) g.expectedOut = d.expected_out;
        const m = String(d.checkin_method || (d.photo_path ? 'PHOTO' : 'BIOMETRIC')).toUpperCase();
        const flags = Array.isArray(d.fraud_flags) ? d.fraud_flags : (r.action === 'TEACHER_CHECKIN_FRAUD_ALERT' ? [d.reason || 'FRAUD_ALERT'] : []);
        flags.forEach((f) => { if (f && !g.fraudFlags.includes(f)) g.fraudFlags.push(f); });
        if (d.auth_note && !g.notes.includes(d.auth_note)) g.notes.push(d.auth_note);

        if (r.action === 'TEACHER_CLOCK_IN') {
          if (!g.inTs || new Date(r.created_at) < new Date(g.inTs)) {
            g.inTs = r.created_at;
            g.inMethod = m;
            g.inStatus = String(d.time_status || 'ON_TIME').toUpperCase();
            g.lateMinutes = Number(d.late_minutes || 0);
            g.inPhotoPath = d.photo_path || '';
            g.inLat = typeof d.latitude === 'number' ? d.latitude : null;
            g.inLng = typeof d.longitude === 'number' ? d.longitude : null;
            g.inDist = d.distance_meters ?? null;
          }
        } else if (r.action === 'TEACHER_CLOCK_OUT') {
          if (!g.outTs || new Date(r.created_at) > new Date(g.outTs)) {
            g.outTs = r.created_at;
            g.outMethod = m;
            g.outStatus = String(d.time_status || 'ON_TIME').toUpperCase();
            g.earlyLeaveMinutes = Number(d.early_leave_minutes || 0);
            g.outPhotoPath = d.photo_path || '';
            g.outLat = typeof d.latitude === 'number' ? d.latitude : null;
            g.outLng = typeof d.longitude === 'number' ? d.longitude : null;
            g.outDist = d.distance_meters ?? null;
          }
        }
      }

      let unified = Array.from(grouped.values()).sort((a, b) => (b.isoDate + (b.inTs || b.outTs || '')).localeCompare(a.isoDate + (a.inTs || a.outTs || '')));
      unified = unified.filter((g) => {
        if (methodVal === 'BIOMETRIC' && g.inMethod !== 'BIOMETRIC' && g.outMethod !== 'BIOMETRIC') return false;
        if (methodVal === 'PHOTO' && g.inMethod !== 'PHOTO' && g.outMethod !== 'PHOTO') return false;
        if (methodVal === 'FRAUD' && g.fraudFlags.length === 0) return false;
        if (typeVal === 'ON_TIME' && g.inStatus !== 'ON_TIME') return false;
        if (typeVal === 'LATE' && g.inStatus !== 'LATE') return false;
        if (typeVal === 'EARLY_LEAVE' && g.outStatus !== 'EARLY_LEAVE') return false;
        if (typeVal === 'ABSENT' || typeVal === 'LEAVE') return false;
        return true;
      });

      await Promise.all(unified.map(async (g) => {
        if (g.inPhotoPath) g.inPhotoUrl = await resolvePhotoSignedUrl(g.inPhotoPath);
        if (g.outPhotoPath) g.outPhotoUrl = await resolvePhotoSignedUrl(g.outPhotoPath);
      }));

      _lastReportRawRows = unified;

      const onTimeCnt = unified.filter((g) => g.inTs && g.inStatus === 'ON_TIME').length;
      const lateCnt = unified.filter((g) => g.inStatus === 'LATE').length;
      const earlyLeaveCnt = unified.filter((g) => g.outStatus === 'EARLY_LEAVE').length;
      const kTot = document.getElementById('kpiReportTeacherTotal');
      const kOn = document.getElementById('kpiReportTeacherOnTime');
      const kLa = document.getElementById('kpiReportTeacherLate');
      const kAb = document.getElementById('kpiReportTeacherAbsentLeave');
      let kEl = document.getElementById('kpiReportTeacherEarlyLeave');
      if (!kEl && kAb && kAb.parentElement && kAb.parentElement.parentElement) {
        const grid = kAb.parentElement.parentElement;
        const card = document.createElement('div');
        card.style.cssText = 'background:rgba(124,58,237,0.12); border:1px solid rgba(109,40,217,0.35); border-left:4px solid #7C3AED; border-radius:12px; padding:14px 18px; box-shadow:0 4px 16px rgba(109,40,217,0.08);';
        card.innerHTML = '<div style="font-size:12px; color:#7C3AED; font-weight:700; display:flex; justify-content:space-between; align-items:center;"><span>ออกก่อนเวลา (Early Leave)</span><i class="fa-solid fa-person-walking-arrow-right" style="color:#7C3AED;"></i></div><div id="kpiReportTeacherEarlyLeave" style="font-size:26px; font-weight:800; color:#7C3AED; margin-top:6px;">0</div>';
        grid.appendChild(card);
        kEl = document.getElementById('kpiReportTeacherEarlyLeave');
      }
      const cLbl = document.getElementById('lblReportTeacherRecordCount');
      if (kTot) kTot.textContent = String(unified.length);
      if (kOn) kOn.textContent = String(onTimeCnt);
      if (kLa) kLa.textContent = String(lateCnt);
      if (kAb) kAb.textContent = '0';
      if (kEl) kEl.textContent = String(earlyLeaveCnt);
      if (cLbl) cLbl.textContent = `แสดง ${unified.length} รายการ`;

      if (unified.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="padding:26px; text-align:center; color:var(--text-muted);">ไม่พบรายการลงเวลาในช่วงวันที่และตัวกรองที่เลือก</td></tr>';
        return;
      }

      tbody.innerHTML = unified.map((g, idx) => {
        const inBadge = !g.inTs ? '' : (g.inStatus === 'LATE'
          ? `<div style="margin-top:3px;"><span style="padding:2px 7px; border-radius:999px; font-size:10.5px; font-weight:800; background:rgba(217,119,6,0.16); color:#B45309;">สาย ${g.lateMinutes} นาที</span></div>`
          : '<div style="margin-top:3px;"><span style="padding:2px 7px; border-radius:999px; font-size:10.5px; font-weight:800; background:rgba(16,185,129,0.16); color:#047857;">ตรงเวลา</span></div>');
        const outBadge = !g.outTs ? '' : (g.outStatus === 'EARLY_LEAVE'
          ? `<div style="margin-top:3px;"><span style="padding:2px 7px; border-radius:999px; font-size:10.5px; font-weight:800; background:rgba(220,38,38,0.14); color:#B91C1C;">ออกก่อน ${g.earlyLeaveMinutes} นาที</span></div>`
          : '<div style="margin-top:3px;"><span style="padding:2px 7px; border-radius:999px; font-size:10.5px; font-weight:800; background:rgba(16,185,129,0.16); color:#047857;">ตรงเวลา</span></div>');

        const makeThumb = (lbl, url, method) => {
          if (url) {
            return `<div style="text-align:center;"><div style="font-size:10px; color:var(--text-muted); margin-bottom:2px;">${lbl}</div><img src="${esc(url)}" alt="${lbl}" class="img-tch-uni-thumb" data-cap="${esc(g.teacherName + ' • ' + g.dateStr + ' (' + lbl + ')')}" style="width:42px; height:42px; object-fit:cover; border-radius:6px; border:1px solid var(--border-soft); cursor:pointer;"></div>`;
          }
          return `<div style="text-align:center;"><div style="font-size:10px; color:var(--text-muted); margin-bottom:2px;">${lbl}</div><span style="display:inline-flex; align-items:center; justify-content:center; width:42px; height:42px; border-radius:6px; background:var(--bg-app); color:var(--text-muted); font-size:10px;">${method === 'PHOTO' ? 'ไม่มีรูป' : '-'}</span></div>`;
        };
        const fraudPill = g.fraudFlags.length > 0
          ? `<div style="margin-top:4px;"><span style="padding:2px 6px; border-radius:6px; font-size:10.5px; font-weight:800; background:rgba(239,68,68,0.16); color:#B91C1C;"><i class="fa-solid fa-triangle-exclamation"></i> ${g.fraudFlags.length} เตือน</span></div>`
          : '';
        const distTxt = g.inDist !== null ? `OCA (${g.inDist} ม.)` : (g.outDist !== null ? `OCA (${g.outDist} ม.)` : ((g.inMethod === 'PHOTO' || g.outMethod === 'PHOTO') ? 'Online' : '-'));

        return `<tr style="border-top:1px solid var(--border-soft);" data-uni-idx="${idx}">
          <td style="padding:10px 8px; text-align:center; color:var(--text-muted);">${idx + 1}</td>
          <td style="padding:10px 8px; white-space:nowrap; font-weight:700;">${esc(g.dateStr)}</td>
          <td style="padding:10px 8px;"><div style="font-weight:700; color:var(--text-main);">${esc(g.teacherName)}</div><div style="font-size:11px; color:var(--text-muted);">@${esc(g.username)}${g.expectedIn ? ` • ${esc(g.expectedIn)}–${esc(g.expectedOut || '')}` : ''}</div></td>
          <td style="padding:10px 8px; text-align:center; white-space:nowrap;"><div style="font-weight:700; color:#047857;">${g.inTs ? esc(formatBkkTime(g.inTs)) : '-'}</div>${inBadge}${g.inMethod ? `<div style="margin-top:2px;">${methodBadgeHtml(g.inMethod)}</div>` : ''}</td>
          <td style="padding:10px 8px; text-align:center; white-space:nowrap;"><div style="font-weight:700; color:#B45309;">${g.outTs ? esc(formatBkkTime(g.outTs)) : '-'}</div>${outBadge}${g.outMethod ? `<div style="margin-top:2px;">${methodBadgeHtml(g.outMethod)}</div>` : ''}</td>
          <td style="padding:8px 8px;"><div style="display:flex; justify-content:center; gap:8px;">${makeThumb('เข้า', g.inPhotoUrl, g.inMethod)}${makeThumb('ออก', g.outPhotoUrl, g.outMethod)}</div></td>
          <td style="padding:10px 8px; text-align:center;"><button type="button" class="btn-tch-detail-pop" data-uni-idx="${idx}" style="padding:4px 10px; border-radius:999px; border:1px solid var(--border-soft); background:var(--bg-app); color:var(--text-main); font-size:11px; font-weight:700; cursor:pointer;"><i class="fa-solid fa-location-dot" style="color:#0369A1;"></i> ${esc(distTxt)}</button>${fraudPill}</td>
        </tr>`;
      }).join('');

      tbody.querySelectorAll('.img-tch-uni-thumb').forEach((img) => {
        img.addEventListener('mouseenter', () => {
          showHoverPopover(img, `<img src="${esc(img.src)}" style="width:100%; max-width:300px; max-height:240px; object-fit:contain; border-radius:8px; display:block;"><div style="margin-top:6px; font-weight:700; font-size:11.5px; text-align:center;">${esc(img.dataset.cap || '')}</div>`);
        });
        img.addEventListener('mouseleave', hideHoverPopoverDelayed);
        img.addEventListener('click', () => openPhotoLightbox(img.src, img.dataset.cap));
      });

      tbody.querySelectorAll('.btn-tch-detail-pop').forEach((btn) => {
        const openDetail = () => {
          const g = _lastReportRawRows[Number(btn.dataset.uniIdx)];
          if (!g) return;
          const gpsLine = (lbl, lat, lng, dist) => (lat !== null && lng !== null)
            ? `<div><strong>GPS ${lbl}:</strong> ${lat.toFixed(5)}, ${lng.toFixed(5)} (${dist ?? '-'} ม.) <a href="https://www.google.com/maps?q=${lat},${lng}" target="_blank" rel="noopener" style="color:#0369A1; font-weight:700; text-decoration:underline;">เปิดแผนที่</a></div>`
            : `<div><strong>GPS ${lbl}:</strong> -</div>`;
          const fHtml = g.fraudFlags.length > 0 ? `<div style="margin-top:6px; padding:4px 8px; border-radius:6px; background:rgba(239,68,68,0.14); color:#B91C1C; font-weight:700;">ทุจริต/เตือน: ${esc(g.fraudFlags.join(', '))}</div>` : '';
          showHoverPopover(btn, `<div style="font-weight:800; margin-bottom:4px;">${esc(g.teacherName)} (${esc(g.dateStr)})</div><div><strong>เวลาประจำตัว:</strong> ${esc(g.expectedIn || '-')} – ${esc(g.expectedOut || '-')}</div>${gpsLine('เข้า', g.inLat, g.inLng, g.inDist)}${gpsLine('ออก', g.outLat, g.outLng, g.outDist)}<div style="margin-top:4px;"><strong>หมายเหตุ:</strong> ${esc(g.notes.join(' / ') || '-')}</div>${fHtml}`);
        };
        btn.addEventListener('mouseenter', openDetail);
        btn.addEventListener('click', openDetail);
        btn.addEventListener('mouseleave', hideHoverPopoverDelayed);
      });
    } catch (e) {
      tbody.innerHTML = `<tr><td colspan="7" style="padding:20px; text-align:center; color:#DC2626;">เกิดข้อผิดพลาด: ${esc(e.message || e)}</td></tr>`;
    }
  }

  function exportUnifiedTimesheetCsv() {
    if (!_lastReportRawRows.length) {
      showRightToast('ไม่มีข้อมูล', 'ไม่พบรายการที่จะส่งออก CSV', 'warning');
      return;
    }
    const headers = [
      'ลำดับ', 'วันที่', 'Username', 'ชื่อครู', 'เวลาประจำตัว',
      'วิธีลงเวลา(เข้า)', 'เวลาเข้างาน', 'สถานะเข้างาน', 'สาย(นาที)',
      'วิธีลงเวลา(ออก)', 'เวลาออกงาน', 'สถานะออกงาน', 'ออกก่อนเวลา(นาที)',
      'รูปภาพตอนเข้างาน', 'รูปภาพตอนออกงาน',
      'พิกัด GPS (เข้า)', 'พิกัด GPS (ออก)', 'ระยะห่าง(ม.)', 'ธงทุจริต', 'หมายเหตุ'
    ];
    const rows = _lastReportRawRows.map((g, i) => [
      i + 1,
      g.dateStr,
      g.username,
      g.teacherName,
      g.expectedIn ? `${g.expectedIn}-${g.expectedOut || ''}` : '-',
      g.inMethod ? (g.inMethod === 'PHOTO' ? 'แนบภาพ' : 'สแกนนิ้ว') : '-',
      g.inTs ? formatBkkTime(g.inTs) : '-',
      g.inTs ? (g.inStatus === 'LATE' ? 'สาย' : 'ตรงเวลา') : '-',
      g.inStatus === 'LATE' ? g.lateMinutes : 0,
      g.outMethod ? (g.outMethod === 'PHOTO' ? 'แนบภาพ' : 'สแกนนิ้ว') : '-',
      g.outTs ? formatBkkTime(g.outTs) : '-',
      g.outTs ? (g.outStatus === 'EARLY_LEAVE' ? 'ออกก่อนเวลา' : 'ตรงเวลา') : '-',
      g.outStatus === 'EARLY_LEAVE' ? g.earlyLeaveMinutes : 0,
      g.inPhotoUrl || g.inPhotoPath || '-',
      g.outPhotoUrl || g.outPhotoPath || '-',
      (g.inLat !== null && g.inLng !== null) ? `${g.inLat.toFixed(6)}, ${g.inLng.toFixed(6)}` : '-',
      (g.outLat !== null && g.outLng !== null) ? `${g.outLat.toFixed(6)}, ${g.outLng.toFixed(6)}` : '-',
      g.inDist ?? g.outDist ?? '-',
      g.fraudFlags.join(' | ') || '-',
      g.notes.join(' / ') || '-'
    ]);
    if (global.OcaSharedUtils && typeof global.OcaSharedUtils.downloadExcelCsv === 'function') {
      global.OcaSharedUtils.downloadExcelCsv('OCA_Teacher_Timesheet_Unified.csv', headers, rows, { textColumns: [1, 2, 6, 10] });
    }
  }

  function installReport2Hooks() {
    if (_reportHooksInstalled) return;
    if (typeof global.loadTeacherTimesheetReport === 'function' && !global.loadTeacherTimesheetReport.__ocaSuiteWrapped) {
      const orig = global.loadTeacherTimesheetReport;
      const wrapped = async function () {
        const res = await orig.apply(this, arguments);
        await renderUnifiedReport2Table();
        return res;
      };
      wrapped.__ocaSuiteWrapped = true;
      global.loadTeacherTimesheetReport = wrapped;
    }
    _reportHooksInstalled = true;
  }

  global.OcaTeacherCheckinSuite = {
    GLOBAL_CFG_KEY,
    TEACHER_CFG_PREFIX,
    safeAsciiKey,
    loadConfigs,
    getEffectiveTeacherCfg,
    openSettingsView,
    enhanceTeacherTerminal,
    refreshTeacherJwtBeforeCheckin,
    formatWebauthnError,
    notifyTeacherSelfPush,
    renderUnifiedReport2Table,
    renderEnhancedReport2Rows: renderUnifiedReport2Table,
    exportUnifiedTimesheetCsv,
    installReport2Hooks
  };

  if (typeof document !== 'undefined') {
    const _boot = () => {
      try { installReport2Hooks(); } catch (_) {}
      setTimeout(() => {
        try { installReport2Hooks(); enhanceTeacherTerminal(); } catch (_) {}
      }, 1500);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _boot);
    else _boot();
  }
})(window);
