/**
 * OCA Staff Leave Management Engine (v581)
 * - 7 International Leave Types + Full / Half-Day (AM/PM)
 * - Sequential 2-Approver Workflow (Step 1 -> Step 2), Mode A (electronic stamp)
 * - 4-Layer Approval Security (Identity Lock, Sequence Lock, Approver Self-Approval Allowed, Fresh DB + JWT + Audit Log)
 * - Permanent Attachments (within 3-year retention) in Supabase Storage ('student-photos/staff-leave/...') + DB
 * - 3-Year Auto-Retention Purge (deletes records & storage files > 3 years old)
 * - Approver Chain Settings mounted in Settings -> App Config (#subviewSettingsAppConfig, Admin only)
 * - Report 13 (#subviewReportStaffLeave): KPIs, Monthly/Yearly/Calendar filters, Search, Calendar View,
 *   Individual & Detailed Tables with Notes, OcaHoverPopover preview, Print A4, CSV Export
 * - Strict Targeted PWA Push (category: 'leave', targetUsernames)
 * - Mobile Persistent Login ("Stay Signed In" on mobile/PWA)
 */
(function (global) {
  'use strict';

  const APPROVER_CFG_KEY = 'staff_leave_approvers';
  const LEAVE_MASTER_PREFIX = 'staff_leave:';
  const LEAVE_DATA_PREFIX = 'staff_leave_d:';
  const RETENTION_RUN_KEY = 'oca_leave_retention_last_run';
  const KEEP_SESSION_KEY = 'oca_pwa_keep_session_v1';
  const CHUNK_LEN = 85;
  const MAX_FILE_BYTES = 8 * 1024 * 1024;
  const RETENTION_YEARS = 3;
  const FOOTER_NOTICE_TH = 'หมายเหตุ: ระบบจัดเก็บประวัติการลาและเอกสารแนบย้อนหลังสูงสุด 3 ปี รายการที่เกินกำหนด 3 ปีจะถูกลบออกจากระบบโดยอัตโนมัติ';

  const LEAVE_TYPES = Object.freeze([
    { code: 'SICK', th: 'ลาป่วย', en: 'Sick Leave', zh: '病假', bg: '#FEE2E2', fg: '#991B1B', border: '#FCA5A5', icon: 'fa-notes-medical' },
    { code: 'PERSONAL', th: 'ลากิจ', en: 'Personal Leave', zh: '事假', bg: '#FEF3C7', fg: '#92400E', border: '#FCD34D', icon: 'fa-briefcase' },
    { code: 'MATERNITY', th: 'ลาคลอดบุตร', en: 'Maternity Leave', zh: '产假', bg: '#FCE7F3', fg: '#9D174D', border: '#F9A8D4', icon: 'fa-baby-carriage' },
    { code: 'RELIGIOUS', th: 'ลาอุปสมบท / ศาสนา', en: 'Religious Leave', zh: '宗教假', bg: '#EDE9FE', fg: '#5B21B6', border: '#C4B5FD', icon: 'fa-dharmachakra' },
    { code: 'TRAINING', th: 'ลาราชการ / ฝึกอบรม', en: 'Official / Training', zh: '公假与培训', bg: '#E0F2FE', fg: '#075985', border: '#7DD3FC', icon: 'fa-graduation-cap' }
  ]);
  const LEGACY_LEAVE_TYPES = Object.freeze({
    ANNUAL: { code: 'ANNUAL', th: 'ลาพักร้อน (เดิม)', en: 'Annual Leave (Legacy)', zh: '年假（历史）', bg: '#DCFCE7', fg: '#166534', border: '#86EFAC', icon: 'fa-umbrella-beach' }
  });

  const PERIOD_OPTIONS = Object.freeze([
    { code: 'FULL', th: 'เต็มวัน', en: 'Full Day', zh: '全天' },
    { code: 'HALF_AM', th: 'ครึ่งวันเช้า', en: 'Half Day (AM)', zh: '上午半天' },
    { code: 'HALF_PM', th: 'ครึ่งวันบ่าย', en: 'Half Day (PM)', zh: '下午半天' }
  ]);

  const STATUS_META = Object.freeze({
    PENDING_1: { th: 'รอลำดับที่ 1', en: 'Pending Step 1', zh: '待第 1 级审批', bg: '#FEF3C7', fg: '#92400E', border: '#F59E0B' },
    PENDING_2: { th: 'ผ่านขั้น 1 • รอลำดับ 2', en: 'Step 1 OK • Pending Step 2', zh: '第 1 级已批 • 待第 2 级', bg: '#E0F2FE', fg: '#0369A1', border: '#0EA5E9' },
    APPROVED: { th: 'อนุมัติสมบูรณ์ (2/2)', en: 'Approved (2/2)', zh: '已批准 (2/2)', bg: '#DCFCE7', fg: '#166534', border: '#10B981' },
    REJECTED: { th: 'ไม่อนุมัติ', en: 'Rejected', zh: '已拒绝', bg: '#FEE2E2', fg: '#991B1B', border: '#EF4444' },
    CANCELLED: { th: 'ยกเลิกโดยผู้ลา', en: 'Cancelled', zh: '已取消', bg: '#F1F5F9', fg: '#475569', border: '#94A3B8' }
  });

  const state = {
    approvers: { approver1: '', approver2: '', loaded: false },
    staffList: [],
    leaves: [],
    loaded: false,
    modalTab: 'apply',
    reportMode: 'month',
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth() + 1,
    realtimeChannel: null,
    retentionRan: false
  };

  function getLang() {
    try {
      const l = String(global._currentSystemLang || global.currentSystemLang || localStorage.getItem('oca_system_lang') || 'th').toLowerCase();
      return (l === 'en' || l === 'zh') ? l : 'th';
    } catch (_) {
      return 'th';
    }
  }
  function _lt(th, en, zh) {
    const l = getLang();
    if (l === 'en') return en || th;
    if (l === 'zh') return zh || en || th;
    return th;
  }

  function esc(v) {
    if (typeof global.escapeHtml === 'function') return global.escapeHtml(v);
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function sb() {
    return (typeof global._supabase !== 'undefined' && global._supabase) ? global._supabase : null;
  }

  function curUser() {
    if (typeof global.getSavedCurrentUser === 'function') {
      return global.getSavedCurrentUser();
    }
    try {
      const raw = sessionStorage.getItem('oca_current_user');
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function normU(u) {
    return String(u || '').trim().toLowerCase();
  }

  function isAdminUser(u) {
    if (!u) return false;
    const un = normU(u.username);
    const r = normU(u.role || u.userRole);
    return un === 'admin' || un === 'cake' || r === 'admin' || r === 'administrator';
  }

  function toast(title, msg, type) {
    if (typeof global.showToast === 'function') global.showToast(title, msg, type || 'info');
  }

  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function fmtDateTh(iso) {
    const s = String(iso || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s || '-';
    const [y, m, d] = s.split('-').map(Number);
    const lang = getLang();
    if (lang === 'en') {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return `${d} ${months[m - 1] || m} ${y}`;
    }
    if (lang === 'zh') return `${y}年${m}月${d}日`;
    const thMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    return `${d} ${thMonths[m - 1] || m} ${y + 543}`;
  }

  function fmtDateTime(iso) {
    if (!iso) return '-';
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return String(iso);
      return d.toLocaleString('th-TH', { year: '2-digit', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (_) {
      return String(iso);
    }
  }

  function calcDays(startIso, endIso, period) {
    if (period === 'HALF_AM' || period === 'HALF_PM') return 0.5;
    if (!startIso || !endIso) return 1;
    const s = new Date(startIso + 'T00:00:00');
    const e = new Date(endIso + 'T00:00:00');
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 1;
    return Math.round((e - s) / 86400000) + 1;
  }

  function getTypeMeta(code) {
    return LEAVE_TYPES.find(t => t.code === code) || LEGACY_LEAVE_TYPES[code] || LEAVE_TYPES[0];
  }

  function getPeriodMeta(code) {
    return PERIOD_OPTIONS.find(p => p.code === code) || PERIOD_OPTIONS[0];
  }

  function getStatusMeta(code) {
    return STATUS_META[code] || STATUS_META.PENDING_1;
  }

  function labelOf(obj) {
    const lang = getLang();
    return (obj && (obj[lang] || obj.th)) || '';
  }

  function staffDisplayName(uname) {
    const key = normU(uname);
    if (!key) return '-';
    const found = state.staffList.find(s => normU(s.username) === key);
    if (found) return String(found.fullName || found.full_name || found.username);
    return uname;
  }

  function staffRoleLabel(uname) {
    const key = normU(uname);
    const found = state.staffList.find(s => normU(s.username) === key);
    return found ? String(found.role || 'Staff') : 'Staff';
  }

  async function logAudit(action, summary, detailsObj, severity) {
    const client = sb();
    const u = curUser();
    if (!client) return;
    try {
      const { error } = await client.from('security_audit_logs').insert([{
        action: String(action || 'STAFF_LEAVE_EVENT').slice(0, 64),
        username: (u && u.username) ? u.username : 'system',
        full_name: (u && (u.fullName || u.username)) || 'Staff',
        role: (u && (u.role || u.userRole)) || 'Staff',
        device_id: (typeof global.getOrCreateDeviceId === 'function') ? global.getOrCreateDeviceId() : 'OCA-WEB',
        details: JSON.stringify({ summary, ...(detailsObj || {}), severity: severity || 'INFO' }),
        records: 1,
        status: severity === 'CRITICAL' ? 'BLOCKED' : 'SUCCESS'
      }]);
      if (error) console.warn('[OcaStaffLeave audit warning]', error.message);
    } catch (_) {}
  }

  async function loadStaffDirectory(force) {
    if (state.staffList.length > 0 && !force) return state.staffList;
    const client = sb();
    if (!client) return [];
    try {
      const { data, error } = await client.rpc('get_safe_staff_users');
      if (error) {
        console.warn('[OcaStaffLeave] get_safe_staff_users error:', error.message);
        return state.staffList;
      }
      if (Array.isArray(data)) {
        state.staffList = data.filter(r => r && r.is_active !== false && r.isActive !== false);
      }
    } catch (_) {}
    return state.staffList;
  }

  async function fetchApproversConfig(force) {
    if (state.approvers.loaded && !force) return state.approvers;
    const client = sb();
    if (!client) return state.approvers;
    try {
      const { data, error } = await client
        .from('fee_settings')
        .select('key,name,mode,updated_at')
        .eq('key', APPROVER_CFG_KEY)
        .maybeSingle();
      if (error) throw error;
      if (data && data.name) {
        const parts = String(data.name).split('|');
        state.approvers.approver1 = normU(parts[0]);
        state.approvers.approver2 = normU(parts[1]);
      }
      state.approvers.loaded = true;
    } catch (e) {
      console.warn('[OcaStaffLeave] load approvers warning:', e && e.message ? e.message : e);
    }
    return state.approvers;
  }

  const _busyLeaveIds = new Set();

  async function saveApproversConfig(u1, u2) {
    try {
      const client = sb();
      const u = curUser();
      if (!isAdminUser(u)) {
        toast('ไม่มีสิทธิ์', 'เฉพาะผู้ดูแลระบบเท่านั้นที่ตั้งค่าสายอนุมัติได้', 'error');
        return false;
      }
      const a1 = normU(u1);
      const a2 = normU(u2);
      const sel1 = document.getElementById('selLeaveApprover1');
      const sel2 = document.getElementById('selLeaveApprover2');
      const stEl = document.getElementById('lblLeaveApproversStatus');
      if (sel1) sel1.style.borderColor = '';
      if (sel2) sel2.style.borderColor = '';
      if (!a1 || !a2) {
        if (sel1 && !a1) sel1.style.borderColor = '#DC2626';
        if (sel2 && !a2) sel2.style.borderColor = '#DC2626';
        if (stEl) {
          stEl.textContent = 'กรุณาเลือกผู้อนุมัติลำดับที่ 1 และลำดับที่ 2 ให้ครบถ้วนก่อนกดบันทึก';
          stEl.style.color = '#DC2626';
        }
        toast('ข้อมูลไม่ครบ', 'กรุณาเลือกผู้อนุมัติลำดับที่ 1 และลำดับที่ 2 ให้ครบถ้วน', 'warning');
        return false;
      }
      if (a1 === a2) {
        if (sel1) sel1.style.borderColor = '#DC2626';
        if (sel2) sel2.style.borderColor = '#DC2626';
        if (stEl) {
          stEl.textContent = 'ผู้อนุมัติลำดับที่ 1 และลำดับที่ 2 ต้องเป็นคนละคนกัน';
          stEl.style.color = '#DC2626';
        }
        toast('ผู้อนุมัติซ้ำกัน', 'ผู้อนุมัติลำดับที่ 1 และลำดับที่ 2 ต้องเป็นคนละคนกัน', 'warning');
        return false;
      }
      if (!client) {
        toast('ยังไม่ได้เชื่อมต่อฐานข้อมูล', 'กรุณารีเฟรชหน้าเว็บแล้วลองใหม่อีกครั้ง', 'error');
        return false;
      }
      const packed = `${a1}|${a2}`.slice(0, 90);
      const { error } = await client.from('fee_settings').upsert([{
        key: APPROVER_CFG_KEY,
        name: packed,
        amount: 2,
        mode: 'SEQ_2',
        updated_at: new Date().toISOString()
      }], { onConflict: 'key' });
      if (error) {
        toast('บันทึกไม่สำเร็จ', error.message || 'Database error', 'error');
        return false;
      }
      state.approvers = { approver1: a1, approver2: a2, loaded: true };
      if (stEl) {
        stEl.textContent = `สายอนุมัติปัจจุบัน: ลำดับ 1: ${staffDisplayName(a1)} → ลำดับ 2: ${staffDisplayName(a2)}`;
        stEl.style.color = '#047857';
      }
      toast('บันทึกสายอนุมัติแล้ว', `ลำดับ 1: ${staffDisplayName(a1)} → ลำดับ 2: ${staffDisplayName(a2)}`, 'success');
      logAudit('LEAVE_APPROVERS_SAVED', `ตั้งค่าสายอนุมัติ: 1=${a1}, 2=${a2}`, { approver1: a1, approver2: a2 }, 'INFO').catch(() => {});
      updatePendingBadge();
      if (document.getElementById('tabStaffLeave')?.classList.contains('active')) renderModalBody();
      return true;
    } catch (err) {
      console.error('[saveApproversConfig]', err);
      toast('บันทึกสายอนุมัติไม่สำเร็จ', (err && err.message) ? err.message : 'เกิดข้อผิดพลาด', 'error');
      return false;
    }
  }

  async function fetchAllLeaveRows() {
    const client = sb();
    if (!client) return [];
    const allRows = [];
    const pageSize = 1000;
    let offset = 0;
    while (true) {
      const { data, error } = await client
        .from('fee_settings')
        .select('key,name,amount,mode,start_date,end_date,updated_at')
        .like('key', 'staff_leave%')
        .order('key', { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) throw error;
      if (!Array.isArray(data) || data.length === 0) break;
      allRows.push(...data);
      if (data.length < pageSize) break;
      offset += pageSize;
    }
    const masterMap = new Map();
    const chunkMap = new Map();
    for (const row of allRows) {
      const k = String(row.key || '');
      if (k.startsWith(LEAVE_MASTER_PREFIX)) {
        const id = k.slice(LEAVE_MASTER_PREFIX.length);
        masterMap.set(id, row);
      } else if (k.startsWith(LEAVE_DATA_PREFIX)) {
        const rest = k.slice(LEAVE_DATA_PREFIX.length);
        const sep = rest.lastIndexOf(':');
        if (sep > 0) {
          const id = rest.slice(0, sep);
          const idx = parseInt(rest.slice(sep + 1), 10) || 0;
          if (!chunkMap.has(id)) chunkMap.set(id, []);
          chunkMap.get(id).push({ idx, text: String(row.name || '') });
        }
      }
    }
    const leaves = [];
    for (const [id, master] of masterMap.entries()) {
      const chunks = chunkMap.get(id) || [];
      chunks.sort((a, b) => a.idx - b.idx);
      const rawJson = chunks.map(c => c.text).join('');
      let parsed = null;
      try { parsed = rawJson ? JSON.parse(rawJson) : null; } catch (_) { parsed = null; }
      if (!parsed || typeof parsed !== 'object') {
        parsed = {
          id,
          username: String(master.name || '').split('|')[0] || '',
          fullName: String(master.name || id),
          role: 'Staff',
          type: 'PERSONAL',
          period: 'FULL',
          startDate: master.start_date || '',
          endDate: master.end_date || '',
          days: Number(master.amount || 1),
          status: String(master.mode || 'PENDING_1'),
          reason: '',
          attachments: [],
          step1: null,
          step2: null,
          createdAt: master.updated_at || ''
        };
      }
      parsed.id = id;
      const masterUser = String(master.name || '').split('|')[0].trim();
      if (masterUser) parsed.username = masterUser;
      parsed.status = String(master.mode || parsed.status || 'PENDING_1');
      parsed.days = Number(master.amount ?? parsed.days ?? 1);
      parsed.startDate = master.start_date || parsed.startDate || '';
      parsed.endDate = master.end_date || parsed.endDate || '';
      parsed.attachments = Array.isArray(parsed.attachments) ? parsed.attachments : [];
      leaves.push(parsed);
    }
    leaves.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    state.leaves = leaves;
    state.loaded = true;
    return leaves;
  }

  async function persistLeaveRecord(leaveObj) {
    const client = sb();
    if (!client) throw new Error('Supabase not ready');
    const id = String(leaveObj.id);
    const jsonStr = JSON.stringify(leaveObj);
    const chunks = [];
    for (let i = 0; i < jsonStr.length; i += CHUNK_LEN) {
      chunks.push(jsonStr.slice(i, i + CHUNK_LEN));
    }
    // Remove excess old chunks if JSON shrank
    const { data: oldChunks, error: oldErr } = await client
      .from('fee_settings')
      .select('key')
      .like('key', `${LEAVE_DATA_PREFIX}${id}:%`);
    if (oldErr) throw oldErr;
    const oldKeys = (Array.isArray(oldChunks) ? oldChunks : []).map(r => r.key);
    const newKeys = new Set(chunks.map((_, i) => `${LEAVE_DATA_PREFIX}${id}:${i}`));
    const staleKeys = oldKeys.filter(k => !newKeys.has(k));
    const nowIso = new Date().toISOString();
    const rows = [{
      key: `${LEAVE_MASTER_PREFIX}${id}`,
      name: `${leaveObj.username}|${leaveObj.type}|${leaveObj.fullName}`.slice(0, 90),
      amount: Number(leaveObj.days || 1),
      mode: String(leaveObj.status || 'PENDING_1').slice(0, 50),
      start_date: leaveObj.startDate || null,
      end_date: leaveObj.endDate || null,
      updated_at: nowIso
    }];
    chunks.forEach((chunkText, idx) => {
      rows.push({
        key: `${LEAVE_DATA_PREFIX}${id}:${idx}`,
        name: chunkText,
        amount: idx,
        mode: String(chunks.length),
        updated_at: nowIso
      });
    });
    const { error: mErr } = await client.from('fee_settings').upsert([rows[0]], { onConflict: 'key' });
    if (mErr) throw mErr;
    if (rows.length > 1) {
      const { error: cErr } = await client.from('fee_settings').upsert(rows.slice(1), { onConflict: 'key' });
      if (cErr) throw cErr;
    }
    if (staleKeys.length > 0) {
      const { error: delErr } = await client.from('fee_settings').delete().in('key', staleKeys);
      if (delErr) throw delErr;
    }
  }

  async function validateLeaveFileMagicBytes(file, ext) {
    try {
      if (!file || typeof file.slice !== 'function') return false;
      const buf = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      if (ext === 'pdf') {
        return buf.length >= 5 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46 && buf[4] === 0x2D; // %PDF-
      }
      if (buf.length < 4) return false;
      if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return true; // JPEG
      if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return true; // PNG
      if (buf.length >= 12 && buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
          buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50) return true; // WEBP
      return false;
    } catch (_) {
      return false;
    }
  }

  async function uploadLeaveAttachment(leaveId, file) {
    if (!file) return null;
    const client = sb();
    if (!client || !client.storage) throw new Error('Storage not ready');
    if (file.size > MAX_FILE_BYTES) {
      throw new Error('ไฟล์ขนาดเกิน 8 MB กรุณาย่อขนาดไฟล์ก่อนอัปโหลด');
    }
    const ext = String(file.name || '').split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!['jpg', 'jpeg', 'png', 'webp', 'pdf'].includes(ext)) {
      throw new Error('รองรับเฉพาะไฟล์รูปภาพ (JPG, PNG, WEBP) หรือ PDF เท่านั้น');
    }
    const okMagic = await validateLeaveFileMagicBytes(file, ext);
    if (!okMagic) {
      throw new Error('เนื้อหาไฟล์ไม่ตรงกับนามสกุลที่ระบุ (รองรับเฉพาะรูปภาพ JPG/PNG/WEBP หรือไฟล์ PDF จริง)');
    }
    const safeName = String(file.name || ('doc.' + ext)).replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '.').slice(-40);
    const upPath = `staff-leave/${leaveId}/${Date.now()}_${safeName}`;
    const targetBucket = 'staff-leave-docs';
    const { error: upErr } = await client.storage.from(targetBucket).upload(upPath, file, {
      contentType: file.type || (ext === 'pdf' ? 'application/pdf' : 'image/jpeg'),
      upsert: false
    });
    if (upErr) {
      const em = String(upErr.message || '').toLowerCase();
      if (ext === 'pdf' && (em.includes('mime') || em.includes('type') || upErr.statusCode === '400' || upErr.status === 400)) {
        throw new Error('ระบบจัดเก็บไฟล์ยังไม่รองรับ PDF โดยตรง กรุณาถ่ายภาพหรือแปลงเป็นไฟล์รูปภาพ (JPG / PNG) แล้วอัปโหลดอีกครั้ง');
      }
      throw upErr;
    }
    const { data: signedData } = await client.storage.from(targetBucket).createSignedUrl(upPath, 3600);
    const url = (signedData && signedData.signedUrl) ? signedData.signedUrl : '';
    const u = curUser();
    return {
      bucket: targetBucket,
      url,
      path: upPath,
      fileName: String(file.name || safeName).slice(0, 80),
      mime: String(file.type || ext),
      uploadedAt: new Date().toISOString(),
      uploadedBy: (u && (u.fullName || u.username)) || 'Staff'
    };
  }

  async function dispatchLeavePush(targetUsernames, title, body) {
    const client = sb();
    if (!client || !client.functions || typeof client.functions.invoke !== 'function') return;
    const targets = Array.from(new Set((Array.isArray(targetUsernames) ? targetUsernames : []).map(normU).filter(Boolean)));
    if (targets.length === 0) return;
    try {
      const { error } = await client.functions.invoke('send-staff-push', {
        body: {
          category: 'leave',
          targetUsernames: targets,
          title: String(title || 'แจ้งเตือนระบบลางาน').slice(0, 120),
          body: String(body || '').slice(0, 240),
          url: './index.html#leave'
        }
      });
      if (error) console.warn('[OcaStaffLeave] targeted push warning:', error.message || error);
    } catch (e) {
      console.warn('[OcaStaffLeave] targeted push error:', e && e.message ? e.message : e);
    }
  }

  async function runThreeYearRetentionPurge() {
    if (state.retentionRan || !isAdminUser(curUser())) return;
    state.retentionRan = true;
    try {
      const lastRun = Number(localStorage.getItem(RETENTION_RUN_KEY) || 0);
      if (Date.now() - lastRun < 86400000) return;
      const client = sb();
      if (!client) return;
      const cutoff = new Date();
      cutoff.setFullYear(cutoff.getFullYear() - RETENTION_YEARS);
      const cutoffIso = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;
      if (!state.loaded) await fetchAllLeaveRows();
      const expired = state.leaves.filter(lv => {
        const refDate = String(lv.endDate || lv.startDate || lv.createdAt || '').slice(0, 10);
        return /^\d{4}-\d{2}-\d{2}$/.test(refDate) && refDate < cutoffIso;
      });
      if (expired.length === 0) {
        try { localStorage.setItem(RETENTION_RUN_KEY, String(Date.now())); } catch (_) {}
        return;
      }
      const keysToDelete = [];
      const storagePaths = [];
      for (const lv of expired) {
        keysToDelete.push(`${LEAVE_MASTER_PREFIX}${lv.id}`);
        if (Array.isArray(lv.attachments)) {
          lv.attachments.forEach(att => { if (att && att.path) storagePaths.push(att.path); });
        }
      }
      const chunkRows = [];
      for (let pg = 0; pg < 20; pg++) {
        const { data: batch, error: qErr } = await client
          .from('fee_settings')
          .select('key')
          .like('key', `${LEAVE_DATA_PREFIX}%`)
          .order('key', { ascending: true })
          .range(pg * 1000, pg * 1000 + 999);
        if (qErr) throw qErr;
        if (!Array.isArray(batch) || !batch.length) break;
        chunkRows.push(...batch);
        if (batch.length < 1000) break;
      }
      const expSet = new Set(expired.map(lv => String(lv.id)));
      (Array.isArray(chunkRows) ? chunkRows : []).forEach(r => {
        const rest = String(r.key || '').slice(LEAVE_DATA_PREFIX.length);
        const sep = rest.lastIndexOf(':');
        if (sep > 0 && expSet.has(rest.slice(0, sep))) keysToDelete.push(r.key);
      });
      for (let i = 0; i < keysToDelete.length; i += 200) {
        const { error: delErr } = await client.from('fee_settings').delete().in('key', keysToDelete.slice(i, i + 200));
        if (delErr) throw delErr;
      }
      if (storagePaths.length > 0 && client.storage) {
        const { error: rmErr } = await client.storage.from('staff-leave-docs').remove(storagePaths);
        if (rmErr) console.warn('[OcaStaffLeave] storage purge warning:', rmErr.message || rmErr);
        try { await client.storage.from('student-photos').remove(storagePaths); } catch (_) {}
      }
      await logAudit('LEAVE_RETENTION_PURGE', `ลบประวัติการลาที่เกินกำหนด 3 ปี จำนวน ${expired.length} รายการ`, { count: expired.length, cutoffIso }, 'INFO');
      try { localStorage.setItem(RETENTION_RUN_KEY, String(Date.now())); } catch (_) {}
      await fetchAllLeaveRows();
    } catch (e) {
      console.warn('[OcaStaffLeave] 3-year purge warning:', e && e.message ? e.message : e);
    }
  }

  function resolveInitialFlow(requesterUname, cfg) {
    const req = normU(requesterUname);
    const a1 = normU(cfg.approver1);
    const a2 = normU(cfg.approver2);
    if (req && a1 && req === a1 && a2 && a2 !== req) {
      return {
        status: 'PENDING_2',
        step1: { autoSkipped: true, reason: 'ข้ามลำดับที่ 1 อัตโนมัติ (ผู้ยื่นคือผู้อนุมัติลำดับที่ 1)' },
        nextTarget: a2
      };
    }
    if (req && a2 && req === a2 && a1 && a1 !== req) {
      return {
        status: 'PENDING_1',
        step1: null,
        nextTarget: a1
      };
    }
    return {
      status: 'PENDING_1',
      step1: null,
      nextTarget: a1 || a2
    };
  }

  function canUserActOnLeave(leave, uname, cfg) {
    if (!leave || !uname) return { allowed: false, step: 0, reason: 'ไม่พบข้อมูลผู้ใช้' };
    const actor = normU(uname);
    if (actor && actor === normU(leave.username)) {
      return { allowed: false, step: 0, reason: 'ไม่สามารถอนุมัติใบลาของตนเองได้' };
    }
    const a1 = normU(cfg.approver1);
    const a2 = normU(cfg.approver2);
    if (leave.status === 'PENDING_1') {
      if (actor !== a1) return { allowed: false, step: 1, reason: 'อยู่ระหว่างรอลำดับที่ 1 — เฉพาะผู้อนุมัติลำดับที่ 1 เท่านั้นที่ดำเนินการได้' };
      return { allowed: true, step: 1, reason: '' };
    }
    if (leave.status === 'PENDING_2') {
      if (actor !== a2) return { allowed: false, step: 2, reason: 'อยู่ระหว่างรอลำดับที่ 2 — เฉพาะผู้อนุมัติลำดับที่ 2 เท่านั้นที่ดำเนินการได้' };
      return { allowed: true, step: 2, reason: '' };
    }
    return { allowed: false, step: 0, reason: 'ใบลานี้ดำเนินการเสร็จสิ้นแล้ว' };
  }

  let _isSubmittingLeave = false;
  async function submitLeaveFromModal() {
    const u = curUser();
    if (_isSubmittingLeave || !u || !u.username) return;
    _isSubmittingLeave = true;
    const btn = document.getElementById('btnSubmitLeaveForm');
    if (btn) btn.disabled = true;
    try {
      await fetchApproversConfig(true);
      if (!state.approvers.approver1 || !state.approvers.approver2) {
        toast('ยังไม่ได้ตั้งค่าผู้อนุมัติ', 'กรุณาให้ผู้ดูแลระบบตั้งค่าผู้อนุมัติ 2 ลำดับใน ตั้งค่ากลาง & สำรอง ก่อนยื่นใบลา', 'warning');
        return;
      }
      const typeEl = document.getElementById('inpLeaveType');
      const periodEl = document.getElementById('inpLeavePeriod');
      const startEl = document.getElementById('inpLeaveStart');
      const endEl = document.getElementById('inpLeaveEnd');
      const reasonEl = document.getElementById('inpLeaveReason');
      const contactEl = document.getElementById('inpLeaveContact');
      const fileEl = document.getElementById('inpLeaveFile');

      const type = typeEl ? typeEl.value : 'SICK';
      const period = periodEl ? periodEl.value : 'FULL';
      const startDate = startEl ? startEl.value : todayIso();
      const endDate = (period === 'FULL' && endEl && endEl.value) ? endEl.value : startDate;
      const reason = reasonEl ? String(reasonEl.value || '').trim().slice(0, 300) : '';
      const contact = contactEl ? String(contactEl.value || '').trim().slice(0, 120) : '';
      if (!reason) {
        toast(_lt('กรุณากรอกเหตุผลการลา', 'Reason Required', '请填写请假事由'), _lt('โปรดระบุเหตุผลการลาให้ชัดเจนก่อนส่งใบลางาน', 'Please specify your reason for leave before submitting.', '请在提交请假申请前填写请假事由'), 'warning');
        if (reasonEl && typeof reasonEl.focus === 'function') reasonEl.focus();
        return;
      }
      if (!contact) {
        toast(_lt('กรุณากรอกช่องทางติดต่อระหว่างลา', 'Contact Required', '请填写请假期间联系方式'), _lt('โปรดระบุเบอร์โทรศัพท์หรือ LINE ID ที่สามารถติดต่อได้ระหว่างลา', 'Please enter a phone number or LINE ID for contact during leave.', '请填写请假期间可联系的电话或 LINE ID'), 'warning');
        if (contactEl && typeof contactEl.focus === 'function') contactEl.focus();
        return;
      }
      try { localStorage.setItem('oca_leave_last_contact_' + normU(u.username), contact); } catch (_) {}
      if (!startDate || !endDate || endDate < startDate) {
        toast('วันที่ไม่ถูกต้อง', 'วันที่สิ้นสุดต้องไม่น้อยกว่าวันที่เริ่มลา', 'warning');
        return;
      }
      await fetchAllLeaveRows();
      const myOverlap = (Array.isArray(state.leaves) ? state.leaves : []).find((lv) => {
        if (!lv || normU(lv.username) !== normU(u.username)) return false;
        const st = String(lv.status || '').toUpperCase();
        if (st.includes('REJECT') || st.includes('CANCEL')) return false;
        return startDate <= String(lv.endDate || lv.startDate || '') && endDate >= String(lv.startDate || '');
      });
      if (myOverlap) {
        toast(_lt('วันที่ลาซ้อนทับกัน', 'Overlapping Leave Dates', '请假日期重叠'), _lt(`พบใบลาเดิม (${myOverlap.id}) ในช่วง ${myOverlap.startDate} – ${myOverlap.endDate} อยู่แล้ว`, `An active leave (${myOverlap.id}) already overlaps ${myOverlap.startDate} – ${myOverlap.endDate}.`, `已存在重叠请假单 (${myOverlap.id})：${myOverlap.startDate} – ${myOverlap.endDate}`), 'warning');
        return;
      }
      const leaveId = 'LV' + Date.now() + Math.random().toString(36).slice(2, 5).toUpperCase();
      const attachments = [];
      let uploaded = null;
      let persisted = false;
      try {
        if (fileEl && fileEl.files && fileEl.files[0]) {
          uploaded = await uploadLeaveAttachment(leaveId, fileEl.files[0]);
          if (uploaded) attachments.push(uploaded);
        }
        const flow = resolveInitialFlow(u.username, state.approvers);
        const days = calcDays(startDate, endDate, period);
        const leaveObj = {
          id: leaveId,
          username: normU(u.username),
          fullName: u.fullName || u.username,
          role: u.role || 'Staff',
          type,
          period,
          startDate,
          endDate,
          days,
          reason,
          contact,
          attachments,
          status: flow.status,
          approver1Snapshot: state.approvers.approver1,
          approver2Snapshot: state.approvers.approver2,
          step1: flow.step1,
          step2: null,
          createdAt: new Date().toISOString()
        };
        await persistLeaveRecord(leaveObj);
        persisted = true;
        await logAudit('STAFF_LEAVE_SUBMITTED', `ยื่นใบลา ${leaveId} (${getTypeMeta(type).th}, ${days} วัน)`, { leaveId, type, days }, 'INFO');
        const tMeta = getTypeMeta(type);
        await dispatchLeavePush(
          [flow.nextTarget],
          `ใบลางานใหม่รออนุมัติ (${leaveObj.fullName})`,
          `${tMeta.th} ${days} วัน (${fmtDateTh(startDate)})`.slice(0, 180)
        );
        toast('ยื่นใบลาสำเร็จ', `ส่งคำขอไปยังผู้อนุมัติ${flow.status === 'PENDING_2' ? 'ลำดับที่ 2' : 'ลำดับที่ 1'} แล้ว`, 'success');
        await fetchAllLeaveRows();
        state.modalTab = 'apply';
        renderModalBody();
        resetLeaveForm();
        updatePendingBadge();
      } catch (innerErr) {
        if (!persisted && uploaded && uploaded.path && sb()?.storage) {
          try { await sb().storage.from('staff-leave-docs').remove([uploaded.path]); } catch (_) {}
        }
        throw innerErr;
      }
    } catch (err) {
      toast('ยื่นใบลาไม่สำเร็จ', err && err.message ? err.message : 'เกิดข้อผิดพลาด', 'error');
    } finally {
      _isSubmittingLeave = false;
      if (btn) btn.disabled = false;
    }
  }

  async function actOnLeave(leaveId, decision, note) {
    const u = curUser();
    if (!u || !u.username || _busyLeaveIds.has(leaveId)) return;
    _busyLeaveIds.add(leaveId);
    try {
      await fetchApproversConfig(true);
      await fetchAllLeaveRows();
      const lv = state.leaves.find(x => x.id === leaveId);
      if (!lv) {
        toast('ไม่พบใบลา', 'รายการนี้อาจถูกลบหรือไม่มีอยู่ในระบบ', 'error');
        return;
      }
      const perm = canUserActOnLeave(lv, u.username, state.approvers);
      if (!perm.allowed) {
        logAudit('LEAVE_APPROVAL_UNAUTHORIZED', `บล็อกความพยายามอนุมัติใบลา ${leaveId} โดย ${u.username}`, { leaveId, reason: perm.reason }, 'CRITICAL').catch(() => {});
        toast('ไม่อนุญาตให้ดำเนินการ', perm.reason, 'error');
        return;
      }
      const stamp = {
        username: normU(u.username),
        fullName: u.fullName || u.username,
        role: u.role || 'Staff',
        actedAt: new Date().toISOString(),
        note: String(note || '').trim().slice(0, 200),
        decision
      };
      const isApprove = decision === 'APPROVE';
      const tMeta = getTypeMeta(lv.type);
      const pushJobs = [];

      if (perm.step === 1) {
        lv.step1 = stamp;
        if (!isApprove) {
          lv.status = 'REJECTED';
          pushJobs.push(dispatchLeavePush([lv.username], 'ใบลาไม่ได้รับการอนุมัติ (ลำดับ 1)', `${tMeta.th} ${fmtDateTh(lv.startDate)}${stamp.note ? ' • ' + stamp.note : ''}`));
        } else {
          lv.status = 'PENDING_2';
          pushJobs.push(dispatchLeavePush([state.approvers.approver2], `ใบลารออนุมัติขั้นสุดท้าย (${lv.fullName})`, `${tMeta.th} ${lv.days} วัน (${fmtDateTh(lv.startDate)}) • ลำดับ 1 อนุมัติแล้ว`));
          pushJobs.push(dispatchLeavePush([lv.username], 'ใบลาผ่านลำดับที่ 1 แล้ว', `${tMeta.th} ${fmtDateTh(lv.startDate)} กำลังรอผู้อนุมัติลำดับที่ 2`));
        }
      } else if (perm.step === 2) {
        lv.step2 = stamp;
        if (!isApprove) {
          lv.status = 'REJECTED';
          pushJobs.push(dispatchLeavePush([lv.username], 'ใบลาไม่ได้รับการอนุมัติ (ลำดับ 2)', `${tMeta.th} ${fmtDateTh(lv.startDate)}${stamp.note ? ' • ' + stamp.note : ''}`));
        } else {
          lv.status = 'APPROVED';
          pushJobs.push(dispatchLeavePush([lv.username], 'ใบลาอนุมัติสมบูรณ์ (2/2)', `${tMeta.th} ${fmtDateTh(lv.startDate)} (${lv.days} วัน)`));
        }
      }

      await persistLeaveRecord(lv);
      Promise.allSettled(pushJobs).catch(() => {});
      logAudit(
        isApprove ? (lv.status === 'APPROVED' ? 'STAFF_LEAVE_APPROVED' : 'STAFF_LEAVE_STEP1_APPROVED') : 'STAFF_LEAVE_REJECTED',
        `${isApprove ? 'อนุมัติ' : 'ไม่อนุมัติ'}ใบลา ${lv.id} ขั้นที่ ${perm.step}`,
        { leaveId: lv.id, status: lv.status },
        'INFO'
      ).catch(() => {});
      toast(isApprove ? 'อนุมัติเรียบร้อย' : 'บันทึกไม่อนุมัติแล้ว', `${lv.fullName} • ${getStatusMeta(lv.status).th}`, isApprove ? 'success' : 'warning');
      renderModalBody();
      updatePendingBadge();
    } catch (err) {
      console.error('[actOnLeave]', err);
      toast('ดำเนินการไม่สำเร็จ', (err && err.message) ? err.message : 'เกิดข้อผิดพลาดระหว่างบันทึก', 'error');
    } finally {
      _busyLeaveIds.delete(leaveId);
    }
  }

  async function appendAttachmentToLeave(leaveId, file) {
    const u = curUser();
    if (!u || !file) return;
    await fetchAllLeaveRows();
    const lv = state.leaves.find(x => x.id === leaveId);
    if (!lv) return;
    if (normU(lv.username) !== normU(u.username) && !isAdminUser(u)) {
      toast('ไม่มีสิทธิ์', 'แนบเอกสารได้เฉพาะเจ้าของใบลาหรือผู้ดูแลระบบ', 'error');
      return;
    }
    let uploaded = null;
    let pushed = false;
    let persisted = false;
    try {
      toast('กำลังอัปโหลดเอกสาร...', file.name, 'info');
      uploaded = await uploadLeaveAttachment(leaveId, file);
      if (!uploaded) return;
      lv.attachments = Array.isArray(lv.attachments) ? lv.attachments : [];
      lv.attachments.push(uploaded);
      pushed = true;
      if (lv.status !== 'PENDING_1' && !isAdminUser(u)) {
        const client = sb();
        if (!client) throw new Error('ยังไม่ได้เชื่อมต่อฐานข้อมูล');
        const { data: okRpc, error: rpcErr } = await client.rpc('oca_append_own_leave_attachment', { p_leave_id: leaveId, p_attachment: uploaded });
        if (rpcErr || !okRpc) throw (rpcErr || new Error('ไม่สามารถแนบเอกสารเพิ่มในสถานะนี้ได้'));
      } else {
        await persistLeaveRecord(lv);
      }
      persisted = true;
      await logAudit('STAFF_LEAVE_ATTACHMENT_ADDED', `แนบเอกสารเพิ่มเติมในใบลา ${leaveId}`, { leaveId, fileName: uploaded.fileName }, 'INFO');
      await fetchApproversConfig(true);
      const targets = [state.approvers.approver1, state.approvers.approver2]
        .map(normU)
        .filter(x => x && x !== normU(u.username));
      await dispatchLeavePush(
        targets,
        `แนบเอกสารลางานเพิ่มแล้ว (${lv.fullName})`,
        `${getTypeMeta(lv.type).th} (${fmtDateTh(lv.startDate)}) แนบไฟล์ "${uploaded.fileName}" เพิ่มเติมแล้ว`
      );
      toast('แนบเอกสารสำเร็จ', `บันทึกไฟล์ ${uploaded.fileName} เข้าประวัติใบลาแล้ว`, 'success');
      renderModalBody();
      if (document.getElementById('subviewReportStaffLeave')?.style.display !== 'none') renderReportView();
    } catch (err) {
      if (!persisted && pushed && Array.isArray(lv.attachments) && uploaded) {
        lv.attachments = lv.attachments.filter(a => a !== uploaded);
      }
      if (!persisted && uploaded && uploaded.path && sb()?.storage) {
        try { await sb().storage.from('staff-leave-docs').remove([uploaded.path]); } catch (_) {}
      }
      toast('อัปโหลดไม่สำเร็จ', err && err.message ? err.message : 'Upload error', 'error');
    }
  }

  async function purgeLeaveRecordFromCloud(lv) {
    const client = sb();
    if (!client) throw new Error('ยังไม่ได้เชื่อมต่อฐานข้อมูล');
    const leaveId = String(lv.id || '');
    let deletedCount = 0;
    if (!isAdminUser(curUser())) {
      const { data: deletedOk, error: rpcErr } = await client.rpc('oca_delete_own_pending_leave', { p_leave_id: leaveId });
      if (rpcErr) throw rpcErr;
      if (!deletedOk) throw new Error('ใบลานี้ถูกดำเนินการไปแล้ว ไม่สามารถลบได้');
      deletedCount = 1;
    } else {
      const keysToDelete = [`${LEAVE_MASTER_PREFIX}${leaveId}`];
      const { data: chunkRows, error: qErr } = await client
        .from('fee_settings')
        .select('key')
        .like('key', `${LEAVE_DATA_PREFIX}${leaveId}:%`);
      if (qErr) throw qErr;
      (Array.isArray(chunkRows) ? chunkRows : []).forEach(r => {
        if (r && r.key) keysToDelete.push(r.key);
      });
      const { error: delErr } = await client
        .from('fee_settings')
        .delete()
        .in('key', keysToDelete);
      if (delErr) throw delErr;
      deletedCount = keysToDelete.length;
    }
    const storagePaths = Array.isArray(lv.attachments)
      ? lv.attachments.map(a => a && a.path).filter(Boolean)
      : [];
    if (storagePaths.length > 0 && client.storage) {
      const { error: rmErr } = await client.storage.from('staff-leave-docs').remove(storagePaths);
      if (rmErr) console.warn('[OcaStaffLeave] storage delete warning:', rmErr.message || rmErr);
      try { await client.storage.from('student-photos').remove(storagePaths); } catch (_) {}
    }
    return { deletedKeys: deletedCount, deletedFiles: storagePaths.length };
  }

  async function deleteOwnPendingLeave(leaveId, btnEl) {
    const u = curUser();
    if (!u || !leaveId || _busyLeaveIds.has(leaveId)) return false;
    _busyLeaveIds.add(leaveId);
    const runSelfDelete = async () => {
      try {
        await fetchAllLeaveRows();
        const lv = state.leaves.find(x => x.id === leaveId);
        if (!lv) {
          toast('ไม่พบใบลา', 'รายการนี้อาจถูกลบไปแล้ว', 'info');
          renderModalBody();
          return false;
        }
        if (normU(lv.username) !== normU(u.username)) {
          toast('ไม่มีสิทธิ์', 'สามารถลบได้เฉพาะใบลาของตนเองเท่านั้น', 'error');
          return false;
        }
        if (lv.status !== 'PENDING_1' || lv.step1) {
          toast('ลบไม่ได้', 'ไม่สามารถลบได้ เนื่องจากผู้อนุมัติลำดับที่ 1 ดำเนินการหรือสถานะเปลี่ยนแล้ว', 'warning');
          renderModalBody();
          if (document.getElementById('subviewReportStaffLeave')?.style.display !== 'none') renderReportView();
          return false;
        }
        const confirmed = (typeof global.showConfirmModal === 'function')
          ? await global.showConfirmModal({
              title: 'ยืนยันการลบใบลา',
              subtitle: 'ใบลายังไม่ผ่านการอนุมัติลำดับที่ 1',
              message: `ต้องการลบใบลา ${lv.id} (${fmtDateTh(lv.startDate)}) ออกจากระบบใช่หรือไม่?`,
              confirmText: 'ลบใบลา',
              cancelText: 'ยกเลิก'
            })
          : (typeof global.confirm === 'function' ? global.confirm(`ยืนยันการลบใบลา ${lv.id} (${fmtDateTh(lv.startDate)}) ออกจากระบบใช่หรือไม่?`) : true);
        if (!confirmed) {
          return false;
        }
        await fetchAllLeaveRows();
        const freshLv = state.leaves.find(x => x.id === leaveId);
        if (!freshLv || freshLv.status !== 'PENDING_1' || freshLv.step1) {
          toast('ลบไม่ได้', 'ไม่สามารถลบได้ เนื่องจากผู้อนุมัติลำดับที่ 1 ดำเนินการหรือสถานะเปลี่ยนแล้ว', 'warning');
          renderModalBody();
          if (document.getElementById('subviewReportStaffLeave')?.style.display !== 'none') renderReportView();
          return false;
        }
        const stats = await purgeLeaveRecordFromCloud(freshLv);
        await logAudit(
          'STAFF_LEAVE_SELF_DELETED',
          `ผู้ขอลางานลบใบลา ${leaveId} ก่อนสถานะเปลี่ยน (ไม่ติด PIN)`,
          { leaveId, startDate: lv.startDate, endDate: lv.endDate, deletedKeys: stats.deletedKeys, deletedFiles: stats.deletedFiles },
          'INFO'
        );
        await fetchAllLeaveRows();
        updatePendingBadge();
        renderModalBody();
        if (document.getElementById('subviewReportStaffLeave')?.style.display !== 'none') renderReportView();
        toast('ลบใบลาเรียบร้อยแล้ว', `${lv.id}`, 'success');
        return true;
      } catch (err) {
        console.error('[deleteOwnPendingLeave]', err);
        toast('ลบใบลาไม่สำเร็จ', (err && err.message) ? err.message : 'เกิดข้อผิดพลาด', 'error');
        return false;
      } finally {
        _busyLeaveIds.delete(leaveId);
      }
    };
    if (btnEl && typeof global.ocaRunButtonAction === 'function') {
      return await global.ocaRunButtonAction(btnEl, runSelfDelete, { loadingText: 'กำลังลบ...' });
    }
    return await runSelfDelete();
  }

  async function cancelOwnLeave(leaveId, btnEl) {
    try {
      return await deleteOwnPendingLeave(leaveId, btnEl);
    } catch (err) {
      console.error('[cancelOwnLeave]', err);
      return false;
    }
  }

  async function deleteLeaveWithPin(leaveId, btnEl) {
    const u = curUser();
    if (!u || !isAdminUser(u)) {
      toast('ไม่มีสิทธิ์', 'เฉพาะผู้ดูแลระบบ (Administrator) เท่านั้นที่สามารถลบประวัติการลาได้', 'error');
      return;
    }
    if (!leaveId || _busyLeaveIds.has(leaveId)) return;
    _busyLeaveIds.add(leaveId);
    const runDelete = async () => {
      try {
        if (!state.loaded) await fetchAllLeaveRows();
        const lv = state.leaves.find(x => x.id === leaveId);
        if (!lv) {
          toast('ไม่พบใบลา', 'รายการนี้อาจถูกลบไปแล้ว', 'error');
          return;
        }
        if (typeof global.requireSecurityPinVerification !== 'function') {
          toast('ไม่พบระบบตรวจ PIN', 'ไม่สามารถยืนยันรหัส PIN ความปลอดภัยได้', 'error');
          return;
        }
        const pinOk = await global.requireSecurityPinVerification(
          'ยืนยัน PIN ลบประวัติการลา',
          `ลบใบลา ${lv.id} (${lv.fullName} • ${fmtDateTh(lv.startDate)}) ออกจากระบบอย่างถาวร`
        );
        if (!pinOk) return;
        const stats = await purgeLeaveRecordFromCloud(lv);
        await logAudit(
          'STAFF_LEAVE_DELETED',
          `ลบประวัติการลา ${leaveId} (${lv.fullName}) โดย ${u.username}`,
          { leaveId, targetUser: lv.username, startDate: lv.startDate, endDate: lv.endDate, deletedKeys: stats.deletedKeys, deletedFiles: stats.deletedFiles },
          'WARNING'
        );
        await fetchAllLeaveRows();
        updatePendingBadge();
        renderReportView();
        if (document.getElementById('tabStaffLeave')?.classList.contains('active')) renderModalBody();
        toast('ลบประวัติการลาเรียบร้อยแล้ว', `${lv.fullName} (${lv.id})`, 'success');
      } catch (err) {
        console.error('[deleteLeaveWithPin]', err);
        toast('ลบประวัติการลาไม่สำเร็จ', (err && err.message) ? err.message : 'เกิดข้อผิดพลาด', 'error');
      } finally {
        _busyLeaveIds.delete(leaveId);
      }
    };
    if (btnEl && typeof global.ocaRunButtonAction === 'function') {
      await global.ocaRunButtonAction(btnEl, runDelete, { loadingText: 'กำลังลบ...' });
    } else {
      await runDelete();
    }
  }

  function getPendingCountForUser(u) {
    if (!u || !u.username) return 0;
    const actor = normU(u.username);
    const a1 = normU(state.approvers.approver1);
    const a2 = normU(state.approvers.approver2);
    return state.leaves.filter(lv => {
      if (actor && normU(lv.username) === actor) return false;
      if (lv.status === 'PENDING_1' && actor === a1) return true;
      if (lv.status === 'PENDING_2' && actor === a2) return true;
      return false;
    }).length;
  }

  function updatePendingBadge() {
    const badge = document.getElementById('badgeNavStaffLeave');
    if (!badge) return;
    const count = getPendingCountForUser(curUser());
    badge.textContent = String(count);
    badge.style.display = count > 0 ? 'inline-block' : 'none';
  }

  function ensurePageViewExists() {
    let view = document.getElementById('tabStaffLeave');
    if (view) return view;
    const anchor = document.getElementById('tabReport') || document.getElementById('tabEnroll');
    const host = (anchor && anchor.parentNode) ? anchor.parentNode : document.querySelector('.oca-main-content, main');
    if (!host) return null;
    view = document.createElement('section');
    view.id = 'tabStaffLeave';
    view.className = 'oca-view-tab';
    view.innerHTML = `
      <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; margin-bottom:18px;">
        <div>
          <div id="lblLeaveEyebrow" style="font-size:12px; font-weight:800; letter-spacing:0.6px; color:#B45309; text-transform:uppercase;">${esc(_lt('ระบบบริหารงานบุคคล • OCA STAFF LEAVE', 'HUMAN RESOURCES • OCA STAFF LEAVE', '人事管理 • OCA 员工请假系统'))}</div>
          <h2 id="lblLeavePageTitle" style="margin:2px 0 4px 0; font-size:22px; font-weight:800; color:var(--text-main,#0f172a);">${esc(_lt('ระบบลางานเจ้าหน้าที่', 'Staff Leave Management', '员工请假系统'))}</h2>
          <div id="lblLeavePageSub" style="font-size:13px; color:var(--text-muted,#475569);">${esc(_lt('ยื่นใบลางาน ตรวจสอบประวัติการลา แนบใบรับรองแพทย์ และอนุมัติตามลำดับ 2 ขั้นตอน', 'Submit leave requests, track history, attach medical certificates, and approve in 2 sequential steps', '提交请假申请、查看请假记录、上传证明文件及二级顺序审批'))}</div>
        </div>
        <div id="ocaLeavePageTabs" class="oca-subnav-bar" style="display:inline-flex; gap:6px; padding:6px; border-radius:999px; background:var(--bg-card,#ffffff); border:1px solid var(--border-soft,#e2e8f0); box-shadow:0 2px 8px rgba(15,23,42,0.06); flex-wrap:wrap;"></div>
      </div>
      <div id="ocaLeavePageBody" style="background:var(--bg-card,#ffffff); color:var(--text-main,#0f172a); border:1px solid var(--border-soft,#e2e8f0); border-radius:16px; padding:22px; box-shadow:0 4px 16px rgba(15,23,42,0.05);"></div>
    `;
    host.appendChild(view);
    return view;
  }

  async function openLeaveAttachment(bucketName, storagePath, fallbackUrl) {
    const preWin = window.open('about:blank', '_blank');
    const openUrl = (targetUrl) => {
      if (!targetUrl || !/^https:\/\//i.test(String(targetUrl).trim())) {
        if (preWin && !preWin.closed) preWin.close();
        return;
      }
      if (preWin && !preWin.closed) {
        preWin.opener = null;
        preWin.location.href = targetUrl;
      } else {
        window.open(targetUrl, '_blank', 'noopener,noreferrer');
      }
    };
    try {
      const client = sb();
      if (client && client.storage && storagePath) {
        const targetBucket = bucketName || 'staff-leave-docs';
        const { data, error } = await client.storage.from(targetBucket).createSignedUrl(storagePath, 3600);
        if (!error && data && data.signedUrl) {
          openUrl(data.signedUrl);
          return;
        }
      }
    } catch (_) {}
    openUrl(fallbackUrl);
  }
  global._ocaOpenLeaveAttachment = openLeaveAttachment;

  function renderAttachmentChips(attachments) {
    if (!Array.isArray(attachments) || attachments.length === 0) return '<span style="color:var(--text-muted,#64748b); font-size:12px;">-</span>';
    return attachments.map((att, i) => {
      const safeUrl = esc(att.url || '');
      const safePath = esc(att.path || '');
      const safeBucket = esc(att.bucket || (att.path ? 'staff-leave-docs' : ''));
      const safeName = esc(att.fileName || `เอกสาร ${i + 1}`);
      return `<button type="button" data-bucket="${safeBucket}" data-path="${safePath}" data-url="${safeUrl}" onclick="window._ocaOpenLeaveAttachment(this.dataset.bucket, this.dataset.path, this.dataset.url)" style="display:inline-flex; align-items:center; gap:4px; padding:2px 8px; margin:2px 4px 2px 0; border-radius:999px; background:#E0F2FE; color:#0369A1; border:1px solid #7DD3FC; font-size:11.5px; font-weight:700; cursor:pointer;"><i class="fa-solid fa-paperclip"></i>${safeName}</button>`;
    }).join('');
  }

  function renderModalBody() {
    ensurePageViewExists();
    const eyEl = document.getElementById('lblLeaveEyebrow');
    const tiEl = document.getElementById('lblLeavePageTitle');
    const subEl = document.getElementById('lblLeavePageSub');
    if (eyEl) eyEl.textContent = _lt('ระบบบริหารงานบุคคล • OCA STAFF LEAVE', 'HUMAN RESOURCES • OCA STAFF LEAVE', '人事管理 • OCA 员工请假系统');
    if (tiEl) tiEl.textContent = _lt('ระบบลางานเจ้าหน้าที่', 'Staff Leave Management', '员工请假系统');
    if (subEl) subEl.textContent = _lt('ยื่นใบลางาน ตรวจสอบประวัติการลา แนบใบรับรองแพทย์ และอนุมัติตามลำดับ 2 ขั้นตอน', 'Submit leave requests, track history, attach medical certificates, and approve in 2 sequential steps', '提交请假申请、查看请假记录、上传证明文件及二级顺序审批');
    const tabsEl = document.getElementById('ocaLeavePageTabs');
    const bodyEl = document.getElementById('ocaLeavePageBody');
    const u = curUser();
    if (!tabsEl || !bodyEl || !u) return;

    const actor = normU(u.username);
    const isApprover = actor === normU(state.approvers.approver1) || actor === normU(state.approvers.approver2);
    const pendingCount = getPendingCountForUser(u);

    const tabs = [
      { id: 'apply', icon: 'fa-paper-plane', label: _lt('ยื่นใบลา', 'Submit Leave', '提交请假') },
      { id: 'mine', icon: 'fa-clock-rotate-left', label: _lt('ประวัติการลาของฉัน', 'My Leave History', '我的请假记录') }
    ];
    if (isApprover) {
      tabs.push({ id: 'approve', icon: 'fa-user-check', label: `${_lt('รออนุมัติ', 'Pending Approval', '待审批')}${pendingCount > 0 ? ` (${pendingCount})` : ''}` });
    }
    if (!tabs.some(t => t.id === state.modalTab)) state.modalTab = 'apply';

    tabsEl.innerHTML = tabs.map(t => {
      const active = t.id === state.modalTab;
      return `<button type="button" class="oca-type-toggle-btn${active ? ' active' : ''}" onclick="window.OcaStaffLeave.setModalTab('${t.id}')" style="display:inline-flex; align-items:center; gap:6px; padding:8px 16px; border-radius:999px; font-size:13px; font-weight:800; cursor:pointer; border:none; background:${active ? '#047857' : 'transparent'}; color:${active ? '#ffffff' : 'var(--text-main,#334155)'};"><i class="fa-solid ${t.icon}"></i>${esc(t.label)}</button>`;
    }).join('');

    if (state.modalTab === 'apply') {
      const missingChain = !state.approvers.approver1 || !state.approvers.approver2;
      const today = todayIso();
      bodyEl.innerHTML = `
        ${missingChain ? `
        <div style="margin-bottom:18px; padding:12px 16px; border-radius:12px; background:#FEF3C7; border:1px solid #F59E0B; color:#0f172a; font-size:13px; font-weight:600; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <div>
            <i class="fa-solid fa-triangle-exclamation" style="margin-right:6px; color:#B45309;"></i>
            ยังไม่ได้ตั้งค่าผู้อนุมัติ 2 ลำดับ (กรุณาให้ผู้ดูแลระบบตั้งค่าใน ตั้งค่ากลาง & สำรอง)
          </div>
          <span style="padding:3px 10px; border-radius:999px; background:#ffffff; border:1px solid #F59E0B; font-size:12px; font-weight:800; color:#B45309;">ผู้ลา: ${esc(u.fullName || u.username)}</span>
        </div>` : ''}

        <div style="margin-bottom:18px;">
          <label class="oca-label" style="display:block; font-size:13.5px; font-weight:800; margin-bottom:10px;">${esc(_lt('1. ประเภทการลา', '1. Leave Type', '1. 请假类型'))}</label>
          <input type="hidden" id="inpLeaveType" value="SICK">
          <div id="ocaLeaveTypePills" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:10px;">
            ${LEAVE_TYPES.map((t, idx) => `
              <button type="button" data-leave-type="${t.code}" onclick="window.OcaStaffLeave.pickLeaveType('${t.code}')" style="display:flex; align-items:center; gap:10px; padding:12px 14px; border-radius:12px; font-size:13px; font-weight:700; cursor:pointer; text-align:left; border:2px solid ${idx === 0 ? '#047857' : 'var(--border-soft,#e2e8f0)'}; background:${idx === 0 ? '#ECFDF5' : 'var(--bg-subcard,#f8fafc)'}; color:${idx === 0 ? '#065F46' : 'var(--text-main,#0f172a)'};">
                <span style="width:32px; height:32px; border-radius:8px; background:${t.bg}; color:${t.fg}; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;"><i class="fa-solid ${t.icon}"></i></span>
                <span>${esc(labelOf(t))}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:14px; margin-bottom:18px; align-items:end;">
          <div>
            <label for="inpLeavePeriod" class="oca-label" style="display:block; font-size:12.5px; font-weight:700; margin-bottom:6px;">${esc(_lt('2. ช่วงเวลา', '2. Duration', '2. 时段'))}</label>
            <select id="inpLeavePeriod" class="oca-input" onchange="window.OcaStaffLeave.syncFormDays()" style="width:100%; height:44px; border-radius:10px;">
              ${PERIOD_OPTIONS.map(p => `<option value="${p.code}">${esc(labelOf(p))}</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="inpLeaveStart" class="oca-label" style="display:block; font-size:12.5px; font-weight:700; margin-bottom:6px;">${esc(_lt('ตั้งแต่วันที่', 'Start Date', '开始日期'))}</label>
            <input type="date" id="inpLeaveStart" class="oca-input" value="${today}" onchange="window.OcaStaffLeave.syncFormDays()" style="width:100%; height:44px !important; box-sizing:border-box; border-radius:10px;">
          </div>
          <div id="wrapLeaveEndDate">
            <label for="inpLeaveEnd" class="oca-label" style="display:block; font-size:12.5px; font-weight:700; margin-bottom:6px;">${esc(_lt('ถึงวันที่', 'End Date', '结束日期'))}</label>
            <input type="date" id="inpLeaveEnd" class="oca-input" value="${today}" onchange="window.OcaStaffLeave.syncFormDays()" style="width:100%; height:44px !important; box-sizing:border-box; border-radius:10px;">
          </div>
          <div>
            <div id="lblLeaveComputedDays" style="width:100%; height:44px; display:flex; align-items:center; justify-content:center; border-radius:10px; background:#E0F2FE; color:#0369A1; font-weight:800; font-size:14px; border:1px solid #7DD3FC;">${esc(_lt('รวม 1 วัน', 'Total 1 day', '共 1 天'))}</div>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:14px; margin-bottom:18px;">
          <div>
            <label for="inpLeaveReason" class="oca-label" style="display:block; font-size:12.5px; font-weight:700; margin-bottom:6px;">${esc(_lt('3. เหตุผล / หมายเหตุสั้นๆ', '3. Reason / Short Note', '3. 请假事由 / 备注'))} <span style="color:#DC2626;">*</span></label>
            <input type="text" id="inpLeaveReason" class="oca-input" required maxlength="250" placeholder="${esc(_lt('เช่น มีไข้ ไปพบแพทย์ / ติดธุระครอบครัว...', 'e.g. Fever, doctor visit / family matter...', '例如：发烧就医 / 家庭事务...'))}" style="width:100%; height:44px; border-radius:10px;">
          </div>
          <div>
            <label for="inpLeaveContact" class="oca-label" style="display:block; font-size:12.5px; font-weight:700; margin-bottom:6px;">${esc(_lt('ช่องทางติดต่อระหว่างลา (เบอร์โทร / LINE ID)', 'Contact During Leave (Phone / LINE ID)', '请假期间联系方式（电话 / LINE ID）'))} <span style="color:#DC2626;">*</span></label>
            <input type="text" id="inpLeaveContact" class="oca-input" required maxlength="120" value="${esc((() => { try { return localStorage.getItem('oca_leave_last_contact_' + actor) || ''; } catch (_) { return ''; } })())}" placeholder="${esc(_lt('เช่น 089-xxx-xxxx / LINE: @...', 'e.g. 089-xxx-xxxx / LINE: @...', '例如：089-xxx-xxxx / LINE: @...'))}" style="width:100%; height:44px; border-radius:10px;">
          </div>
        </div>

        <div style="margin-bottom:20px;">
          <label class="oca-label" style="display:block; font-size:12.5px; font-weight:700; margin-bottom:6px;">${esc(_lt('4. แนบเอกสาร / ใบรับรองแพทย์ (นำมาแนบทีหลังได้)', '4. Attachment / Medical Certificate (Can attach later)', '4. 上传证明文件 / 病假条（可稍后补交）'))}</label>
          <label for="inpLeaveFile" style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; padding:12px 16px; border-radius:12px; border:2px dashed var(--border-soft,#cbd5e1); background:var(--bg-subcard,#f8fafc); cursor:pointer;">
            <div style="display:flex; align-items:center; gap:12px; min-width:0;">
              <span style="width:38px; height:38px; border-radius:10px; background:#E0F2FE; color:#0369A1; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;"><i class="fa-solid fa-cloud-arrow-up"></i></span>
              <div style="min-width:0;">
                <div id="lblLeavePickedFile" style="font-size:13px; font-weight:700; color:var(--text-main,#0f172a);">${esc(_lt('คลิกเพื่อเลือกไฟล์ใบรับรองแพทย์ หรือเอกสารประกอบ', 'Click to choose medical certificate or supporting document', '点击选择病假条或相关证明文件'))}</div>
                <div style="font-size:11.5px; color:var(--text-muted,#64748b);">${esc(_lt('รองรับ JPG, PNG, WEBP, PDF ขนาดไม่เกิน 8 MB', 'Supports JPG, PNG, WEBP, PDF up to 8 MB', '支持 JPG、PNG、WEBP、PDF，最大 8 MB'))}</div>
              </div>
            </div>
            <span style="padding:7px 16px; border-radius:999px; background:#ffffff; border:1px solid #cbd5e1; color:#0f172a; font-size:12.5px; font-weight:700;">${esc(_lt('เลือกไฟล์', 'Choose File', '选择文件'))}</span>
            <input type="file" id="inpLeaveFile" accept="image/jpeg,image/png,image/webp,application/pdf" style="display:none;" onchange="window.OcaStaffLeave.onLeaveFilePicked(this)">
          </label>
        </div>

        <div style="display:flex; justify-content:flex-end; gap:10px; padding-top:14px; border-top:1px solid var(--border-soft,#e2e8f0);">
          <button type="button" onclick="window.OcaStaffLeave.resetLeaveForm()" style="height:44px; padding:0 20px; border-radius:999px; border:1px solid var(--border-soft,#cbd5e1); background:var(--bg-card,#ffffff); color:var(--text-main,#334155); font-size:13.5px; font-weight:700; cursor:pointer;">${esc(_lt('ล้างข้อมูล', 'Reset', '清空重置'))}</button>
          <button type="button" id="btnSubmitLeaveForm" onclick="window.OcaStaffLeave.submitLeaveFromModal()" style="height:44px; padding:0 26px; border-radius:999px; border:none; background:linear-gradient(135deg,#047857,#065F46); color:#ffffff; font-size:14px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:8px; box-shadow:0 4px 12px rgba(4,120,87,0.28);">
            <i class="fa-solid fa-paper-plane"></i> ${esc(_lt('ส่งใบลางาน', 'Submit Leave', '提交请假申请'))}
          </button>
        </div>
      `;
      return;
    }

    if (state.modalTab === 'mine') {
      const mine = state.leaves.filter(lv => normU(lv.username) === actor);
      const totalDays = mine.filter(lv => lv.status === 'APPROVED').reduce((s, lv) => s + Number(lv.days || 0), 0);
      if (mine.length === 0) {
        bodyEl.innerHTML = `<div style="text-align:center; padding:32px; color:var(--text-muted,#64748b);">${esc(_lt('ยังไม่มีประวัติการยื่นใบลา', 'No leave requests yet', '暂无请假记录'))}</div>`;
        return;
      }
      bodyEl.innerHTML = `
        <div style="margin-bottom:12px; font-size:13px; font-weight:700; color:var(--text-main,#0f172a);">
          ประวัติการลาของฉัน (${mine.length} รายการ) • อนุมัติแล้วรวม <span style="color:#047857;">${totalDays} วัน</span>
        </div>
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${mine.map(lv => {
            const tm = getTypeMeta(lv.type);
            const sm = getStatusMeta(lv.status);
            const canDeleteOwn = (lv.status === 'PENDING_1' && !lv.step1);
            const needDoc = lv.type === 'SICK' && (!lv.attachments || lv.attachments.length === 0);
            return `
              <div style="border:1px solid var(--border-soft,#e2e8f0); border-radius:12px; padding:12px 14px; background:var(--bg-subcard,#f8fafc);">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px;">
                  <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                    <span style="padding:2px 9px; border-radius:999px; font-size:12px; font-weight:800; background:${tm.bg}; color:${tm.fg}; border:1px solid ${tm.border};">${esc(labelOf(tm))}</span>
                    <strong style="font-size:13.5px;">${esc(fmtDateTh(lv.startDate))}${lv.endDate && lv.endDate !== lv.startDate ? ' – ' + esc(fmtDateTh(lv.endDate)) : ''} (${lv.days} วัน • ${esc(labelOf(getPeriodMeta(lv.period)))})</strong>
                  </div>
                  <span style="padding:2px 10px; border-radius:999px; font-size:11.5px; font-weight:800; background:${sm.bg}; color:${sm.fg}; border:1px solid ${sm.border};">${esc(labelOf(sm))}</span>
                </div>
                ${lv.contact ? `<div style="font-size:12px; color:#0369A1; font-weight:700; margin-bottom:4px;"><i class="fa-solid fa-phone" style="margin-right:4px;"></i>ติดต่อระหว่างลา: ${esc(lv.contact)}</div>` : ''}
                ${lv.reason ? `<div style="font-size:12.5px; color:var(--text-main,#334155); margin-bottom:6px;">เหตุผล: ${esc(lv.reason)}</div>` : ''}
                <div style="font-size:12px; color:var(--text-muted,#475569); margin-bottom:8px;">
                  ลำดับ 1: ${lv.step1 ? (lv.step1.autoSkipped ? 'ข้ามอัตโนมัติ' : `${esc(lv.step1.fullName)} (${lv.step1.decision === 'APPROVE' ? '✓' : '✕'})`) : 'รอดำเนินการ'}
                  &nbsp;|&nbsp;
                  ลำดับ 2: ${lv.step2 ? (lv.step2.autoSkipped ? 'อนุมัติร่วม' : `${esc(lv.step2.fullName)} (${lv.step2.decision === 'APPROVE' ? '✓' : '✕'})`) : 'รอดำเนินการ'}
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                  <div>
                    ${renderAttachmentChips(lv.attachments)}
                    ${needDoc ? '<span style="font-size:11px; font-weight:700; color:#B45309; background:#FEF3C7; padding:2px 8px; border-radius:999px; border:1px solid #F59E0B;">รอแนบใบรับรองแพทย์</span>' : ''}
                  </div>
                  <div style="display:flex; align-items:center; gap:8px;">
                    ${(isAdminUser(u) || ['PENDING_1', 'PENDING_2', 'APPROVED'].includes(lv.status)) ? `<label style="display:inline-flex; align-items:center; gap:5px; padding:5px 10px; border-radius:8px; background:#E0F2FE; color:#0369A1; border:1px solid #7DD3FC; font-size:12px; font-weight:700; cursor:pointer;">
                      <i class="fa-solid fa-paperclip"></i> แนบเอกสารเพิ่มทีหลัง
                      <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" style="display:none;" onchange="if(this.files&&this.files[0])window.OcaStaffLeave.appendAttachmentToLeave('${esc(lv.id)}', this.files[0])">
                    </label>` : ''}
                    ${canDeleteOwn ? `<button type="button" class="oca-btn-leave-self-del oca-btn-std-danger" onclick="window.OcaStaffLeave.deleteOwnPendingLeave('${esc(lv.id)}', this)" style="display:inline-flex; align-items:center; gap:5px; padding:5px 10px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;"><i class="fa-solid fa-trash-can"></i> ลบใบลา</button>` : ''}
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
      return;
    }

    // Approve tab
    const queue = state.leaves.filter(lv => canUserActOnLeave(lv, u.username, state.approvers).allowed);
    if (queue.length === 0) {
      bodyEl.innerHTML = `<div style="text-align:center; padding:32px; color:var(--text-muted,#64748b);">${esc(_lt('ไม่มีใบลารอการอนุมัติในลำดับของคุณ', 'No leave requests pending your approval', '暂无待您审批的请假申请'))}</div>`;
      return;
    }
    bodyEl.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:12px;">
        ${queue.map(lv => {
          const tm = getTypeMeta(lv.type);
          const sm = getStatusMeta(lv.status);
          return `
            <div style="border:1px solid var(--border-soft,#cbd5e1); border-radius:12px; padding:14px; background:var(--bg-subcard,#f8fafc);">
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px;">
                <div style="font-size:14px; font-weight:800;">${esc(lv.fullName)} <span style="font-size:12px; font-weight:600; color:var(--text-muted,#64748b);">(${esc(lv.role)})</span></div>
                <span style="padding:2px 10px; border-radius:999px; font-size:11.5px; font-weight:800; background:${sm.bg}; color:${sm.fg}; border:1px solid ${sm.border};">${esc(labelOf(sm))}</span>
              </div>
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                <span style="padding:2px 9px; border-radius:999px; font-size:12px; font-weight:800; background:${tm.bg}; color:${tm.fg};">${esc(labelOf(tm))}</span>
                <span style="font-size:13px; font-weight:700;">${esc(fmtDateTh(lv.startDate))}${lv.endDate !== lv.startDate ? ' – ' + esc(fmtDateTh(lv.endDate)) : ''} (${lv.days} วัน)</span>
                ${lv.contact ? `<span style="padding:2px 9px; border-radius:999px; background:#E0F2FE; color:#0369A1; border:1px solid #7DD3FC; font-size:11.5px; font-weight:700;"><i class="fa-solid fa-phone" style="margin-right:4px;"></i>ติดต่อ: ${esc(lv.contact)}</span>` : ''}
              </div>
              ${lv.status === 'PENDING_2' && lv.step1 ? `<div style="margin-bottom:6px; padding:7px 10px; border-radius:8px; background:#ECFDF5; border:1px solid #A7F3D0; color:#065F46; font-size:12px;"><strong>ประวัติลำดับที่ 1:</strong> ${lv.step1.autoSkipped ? esc(lv.step1.reason) : `✓ อนุมัติโดย <strong>${esc(lv.step1.fullName)}</strong> (${fmtDateTime(lv.step1.actedAt)})${lv.step1.note ? ' — หมายเหตุ: ' + esc(lv.step1.note) : ''}`}</div>` : ''}
              ${lv.reason ? `<div style="font-size:12.5px; margin-bottom:6px;">เหตุผล: ${esc(lv.reason)}</div>` : ''}
              <div style="margin-bottom:8px;">เอกสารแนบ: ${renderAttachmentChips(lv.attachments)}</div>
              <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                <input type="text" id="inpApproveNote_${esc(lv.id)}" class="oca-input" placeholder="หมายเหตุผู้อนุมัติ (ถ้ามี)" style="flex:1 1 200px; min-width:0; height:36px;">
                <button type="button" onclick="window.OcaStaffLeave.actOnLeave('${esc(lv.id)}','APPROVE', document.getElementById('inpApproveNote_${esc(lv.id)}').value)" style="height:36px; padding:0 16px; border-radius:8px; border:none; background:#047857; color:#ffffff; font-size:13px; font-weight:800; cursor:pointer;"><i class="fa-solid fa-check"></i> อนุมัติ</button>
                <button type="button" onclick="window.OcaStaffLeave.actOnLeave('${esc(lv.id)}','REJECT', document.getElementById('inpApproveNote_${esc(lv.id)}').value)" style="height:36px; padding:0 14px; border-radius:8px; border:none; background:#DC2626; color:#ffffff; font-size:13px; font-weight:800; cursor:pointer;"><i class="fa-solid fa-xmark"></i> ไม่อนุมัติ</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  async function openPageView(initialTab) {
    const u = curUser();
    if (!u || !u.username) return;
    ensurePageViewExists();
    if (initialTab) state.modalTab = initialTab;
    const bodyEl = document.getElementById('ocaLeavePageBody');
    if (bodyEl && !state.loaded) bodyEl.innerHTML = '<div style="text-align:center; padding:28px; color:var(--text-muted,#64748b);"><i class="fa-solid fa-spinner fa-spin"></i> กำลังโหลดข้อมูล...</div>';
    try {
      await Promise.all([loadStaffDirectory(), fetchApproversConfig(true), fetchAllLeaveRows()]);
      updatePendingBadge();
      renderModalBody();
    } catch (err) {
      console.error('[openPageView]', err);
      if (bodyEl) bodyEl.innerHTML = `<div style="text-align:center; padding:28px; color:#DC2626;">โหลดข้อมูลไม่สำเร็จ <button type="button" class="oca-btn-std-neutral" onclick="window.OcaStaffLeave.openPageView()" style="margin-left:8px; padding:6px 14px; border-radius:999px; cursor:pointer;"><i class="fa-solid fa-rotate" style="margin-right:4px;"></i>ลองโหลดใหม่</button></div>`;
    }
  }

  function openModal(initialTab) {
    if (typeof global.switchNav === 'function') {
      if (initialTab) state.modalTab = initialTab;
      global.switchNav('staff-leave');
    } else {
      openPageView(initialTab);
    }
  }

  function onLeaveFilePicked(inputEl) {
    const lbl = document.getElementById('lblLeavePickedFile');
    if (!lbl) return;
    if (inputEl && inputEl.files && inputEl.files[0]) {
      lbl.textContent = 'ไฟล์ที่เลือก: ' + inputEl.files[0].name;
    } else {
      lbl.textContent = 'คลิกเพื่อเลือกไฟล์ใบรับรองแพทย์ หรือเอกสารประกอบ';
    }
  }

  function resetLeaveForm() {
    pickLeaveType('SICK');
    const p = document.getElementById('inpLeavePeriod');
    const s = document.getElementById('inpLeaveStart');
    const e = document.getElementById('inpLeaveEnd');
    const r = document.getElementById('inpLeaveReason');
    const c = document.getElementById('inpLeaveContact');
    const f = document.getElementById('inpLeaveFile');
    if (p) p.value = 'FULL';
    if (s) s.value = todayIso();
    if (e) e.value = todayIso();
    if (r) r.value = '';
    if (c) c.value = '';
    if (f) f.value = '';
    onLeaveFilePicked(null);
    syncFormDays();
  }

  function pickLeaveType(code) {
    const inp = document.getElementById('inpLeaveType');
    if (inp) inp.value = code;
    document.querySelectorAll('#ocaLeaveTypePills button[data-leave-type]').forEach(b => {
      const active = b.getAttribute('data-leave-type') === code;
      b.style.borderColor = active ? '#047857' : 'var(--border-soft,#cbd5e1)';
      b.style.background = active ? '#ECFDF5' : 'var(--bg-subcard,#f8fafc)';
      b.style.color = active ? '#065F46' : 'var(--text-main,#0f172a)';
    });
  }

  function syncFormDays() {
    const p = document.getElementById('inpLeavePeriod')?.value || 'FULL';
    const s = document.getElementById('inpLeaveStart')?.value || todayIso();
    const endWrap = document.getElementById('wrapLeaveEndDate');
    const endEl = document.getElementById('inpLeaveEnd');
    if (endWrap) endWrap.style.display = (p === 'FULL') ? '' : 'none';
    if (endEl && p === 'FULL' && endEl.value < s) endEl.value = s;
    const e = (p === 'FULL' && endEl) ? endEl.value : s;
    const days = calcDays(s, e, p);
    const lbl = document.getElementById('lblLeaveComputedDays');
    if (lbl) lbl.textContent = `รวม ${days} วัน`;
  }

  // --- Approver Chain Settings Card inside #subviewSettingsAppConfig (Admin only) ---
  async function mountApproverSettingsCard() {
    const host = document.getElementById('subviewSettingsAppConfig');
    if (!host) return;
    let card = document.getElementById('cardLeaveApproversConfig');
    if (!card) {
      card = document.createElement('div');
      card.id = 'cardLeaveApproversConfig';
      card.style.cssText = 'background:var(--bg-card,#ffffff); border:1px solid var(--border-soft,#e2e8f0); border-radius:14px; padding:20px; margin-bottom:18px;';
      host.insertBefore(card, host.children[1] || null);
    }
    const u = curUser();
    if (!isAdminUser(u)) {
      card.style.display = 'none';
      return;
    }
    card.style.display = '';
    try {
      await Promise.all([loadStaffDirectory(true), fetchApproversConfig(true)]);
    } catch (err) {
      console.warn('[mountApproverSettingsCard]', err);
    }
    const optsHtml = (selected) => '<option value="">-- เลือกเจ้าหน้าที่ --</option>' + state.staffList.map(s => {
      const un = normU(s.username);
      const name = esc(`${s.fullName || s.full_name || s.username} (${s.role || 'Staff'})`);
      return `<option value="${esc(un)}" ${un === normU(selected) ? 'selected' : ''}>${name}</option>`;
    }).join('');
    const hasChain = Boolean(state.approvers.approver1 && state.approvers.approver2);
    const statusText = hasChain
      ? `สายอนุมัติปัจจุบัน: ลำดับ 1: ${staffDisplayName(state.approvers.approver1)} → ลำดับ 2: ${staffDisplayName(state.approvers.approver2)}`
      : 'ยังไม่ได้ตั้งค่าสายอนุมัติ 2 ลำดับ';

    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
        <div>
          <h3 style="font-size:15.5px; font-weight:800; color:var(--text-main); margin:0 0 4px 0;">
            <i class="fa-solid fa-user-check" style="color:#047857; margin-right:6px;"></i>ตั้งค่าสายอนุมัติการลางานเจ้าหน้าที่ (2 ลำดับ)
          </h3>
          <div style="font-size:12px; color:var(--text-muted);">กำหนดเจ้าหน้าที่ผู้อนุมัติลำดับที่ 1 และลำดับที่ 2 (ระบบส่งแจ้งเตือนเฉพาะผู้เกี่ยวข้องตามลำดับ)</div>
        </div>
        <button type="button" onclick="window.OcaStaffLeave.swapApproverDropdowns()" style="height:34px; padding:0 12px; border-radius:8px; border:1px solid var(--border-soft,#cbd5e1); background:var(--bg-subcard,#f8fafc); color:var(--text-main,#0f172a); font-size:12.5px; font-weight:700; cursor:pointer;">
          <i class="fa-solid fa-right-left"></i> สลับลำดับ 1 ↔ 2
        </button>
      </div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:12px; align-items:end;">
        <div>
          <label for="selLeaveApprover1" style="display:block; font-size:12px; font-weight:700; margin-bottom:4px;">ผู้อนุมัติลำดับที่ 1 (Step 1)</label>
          <select id="selLeaveApprover1" class="oca-input" style="width:100%;">${optsHtml(state.approvers.approver1)}</select>
        </div>
        <div>
          <label for="selLeaveApprover2" style="display:block; font-size:12px; font-weight:700; margin-bottom:4px;">ผู้อนุมัติลำดับที่ 2 (Step 2 — ขั้นสุดท้าย)</label>
          <select id="selLeaveApprover2" class="oca-input" style="width:100%;">${optsHtml(state.approvers.approver2)}</select>
        </div>
        <div>
          <button type="button" id="btnSaveLeaveApprovers" class="oca-btn-std-save" onclick="window.OcaStaffLeave.saveApproversFromUi()" style="height:38px; width:100%; padding:0 16px; border-radius:8px; font-size:13px; font-weight:700; cursor:pointer;">
            <i class="fa-solid fa-floppy-disk"></i> บันทึกสายอนุมัติ
          </button>
        </div>
      </div>
      <div id="lblLeaveApproversStatus" style="margin-top:10px; font-size:12px; font-weight:700; color:${hasChain ? '#047857' : '#B45309'};">${esc(statusText)}</div>
    `;
  }

  function swapApproverDropdowns() {
    const s1 = document.getElementById('selLeaveApprover1');
    const s2 = document.getElementById('selLeaveApprover2');
    if (!s1 || !s2) return;
    const tmp = s1.value;
    s1.value = s2.value;
    s2.value = tmp;
  }

  async function saveApproversFromUi() {
    const s1 = document.getElementById('selLeaveApprover1')?.value || '';
    const s2 = document.getElementById('selLeaveApprover2')?.value || '';
    if (typeof global.ocaRunButtonAction === 'function') {
      await global.ocaRunButtonAction('btnSaveLeaveApprovers', () => saveApproversConfig(s1, s2), {
        loadingText: 'กำลังบันทึก...',
        doneText: 'บันทึกสำเร็จแล้ว!'
      });
    } else {
      try { await saveApproversConfig(s1, s2); } catch (e) { toast('บันทึกไม่สำเร็จ', e && e.message ? e.message : 'Error', 'error'); }
    }
  }

  // --- Report 13: Staff Leave Statistics + Search + Calendar + Notes + Popover ---
  function ensureReportContainer() {
    const tabReport = document.getElementById('tabReport');
    if (!tabReport) return null;
    let view = document.getElementById('subviewReportStaffLeave');
    if (!view) {
      view = document.createElement('div');
      view.id = 'subviewReportStaffLeave';
      view.className = 'oca-report-subview';
      view.style.display = 'none';
      tabReport.appendChild(view);
    }
    return view;
  }

  function getFilteredLeavesForReport() {
    const mode = document.getElementById('selLeaveRepMode')?.value || state.reportMode || 'month';
    const yearAd = Number(document.getElementById('selLeaveRepYear')?.value || new Date().getFullYear());
    const month = Number(document.getElementById('selLeaveRepMonth')?.value || (new Date().getMonth() + 1));
    const dStart = document.getElementById('inpLeaveRepFrom')?.value || '';
    const dEnd = document.getElementById('inpLeaveRepTo')?.value || '';
    const fType = document.getElementById('selLeaveRepType')?.value || 'ALL';
    const fStatus = document.getElementById('selLeaveRepStatus')?.value || 'ALL';
    const q = String(document.getElementById('inpLeaveRepSearch')?.value || '').trim().toLowerCase();

    return state.leaves.filter(lv => {
      const sDate = String(lv.startDate || '').slice(0, 10);
      const eDate = String(lv.endDate || sDate).slice(0, 10);
      if (mode === 'month') {
        const ym = `${yearAd}-${String(month).padStart(2, '0')}`;
        const lastDay = new Date(yearAd, month, 0).getDate();
        const mStart = `${ym}-01`;
        const mEnd = `${ym}-${String(lastDay).padStart(2, '0')}`;
        if (sDate > mEnd || eDate < mStart) return false;
      } else if (mode === 'year') {
        const yStart = `${yearAd}-01-01`;
        const yEnd = `${yearAd}-12-31`;
        if (sDate > yEnd || eDate < yStart) return false;
      } else if (mode === 'range') {
        if (dStart && eDate < dStart) return false;
        if (dEnd && sDate > dEnd) return false;
      }
      if (fType !== 'ALL' && lv.type !== fType) return false;
      if (fStatus !== 'ALL' && lv.status !== fStatus) return false;
      if (q) {
        const hay = `${lv.id} ${lv.username} ${lv.fullName} ${lv.reason || ''} ${lv.step1?.note || ''} ${lv.step2?.note || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function buildNotesText(lv) {
    const parts = [];
    if (lv.reason) parts.push(lv.reason);
    if (lv.step1 && lv.step1.note) parts.push(`อนุมัติ1: ${lv.step1.note}`);
    if (lv.step2 && lv.step2.note) parts.push(`อนุมัติ2: ${lv.step2.note}`);
    if (lv.type === 'SICK' && (!lv.attachments || lv.attachments.length === 0)) parts.push('รอแนบใบรับรองแพทย์');
    return parts.join(' | ') || '-';
  }

  function showLeavePopover(triggerEl, leaveId) {
    const lv = state.leaves.find(x => x.id === leaveId);
    if (!lv || !triggerEl) return;
    let pop = document.getElementById('ocaUniversalHoverPopover');
    if (!pop) {
      pop = document.createElement('div');
      pop.id = 'ocaUniversalHoverPopover';
      pop.style.cssText = 'position:fixed; z-index:99998; display:none; background:#ffffff; color:#0f172a; border:1px solid #cbd5e1; border-radius:12px; box-shadow:0 14px 36px rgba(15,23,42,0.22); min-width:300px; max-width:460px; max-height:420px; overflow:auto;';
      document.body.appendChild(pop);
    }
    const tm = getTypeMeta(lv.type);
    const sm = getStatusMeta(lv.status);
    const imgs = (lv.attachments || []).filter(a => /\.(jpg|jpeg|png|webp)$/i.test(a.fileName || a.url || ''));
    pop.innerHTML = `
      <div style="padding:10px 12px; background:#f8fafc; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; gap:8px;">
        <div style="font-size:13px; font-weight:800; color:#0f172a;">${esc(lv.fullName)} • ${esc(tm.th)}</div>
        <button type="button" onclick="document.getElementById('ocaUniversalHoverPopover').style.display='none'" style="background:transparent; border:none; font-size:14px; font-weight:700; color:#64748b; cursor:pointer;">✕</button>
      </div>
      <div style="padding:12px; font-size:12.5px; color:#0f172a; display:flex; flex-direction:column; gap:6px;">
        <div><strong>สถานะ:</strong> <span style="padding:1px 8px; border-radius:999px; background:${sm.bg}; color:${sm.fg}; font-weight:700;">${esc(sm.th)}</span></div>
        <div><strong>วันที่ลา:</strong> ${esc(fmtDateTh(lv.startDate))}${lv.endDate !== lv.startDate ? ' – ' + esc(fmtDateTh(lv.endDate)) : ''} (${lv.days} วัน)</div>
        <div><strong>ช่องทางติดต่อ:</strong> ${esc(lv.contact || '-')}</div>
        <div><strong>หมายเหตุ:</strong> ${esc(buildNotesText(lv))}</div>
        <div style="background:#f8fafc; padding:8px; border-radius:8px; border:1px solid #e2e8f0;">
          <div><strong>ลำดับ 1:</strong> ${lv.step1 ? (lv.step1.autoSkipped ? esc(lv.step1.reason) : `${esc(lv.step1.fullName)} (${fmtDateTime(lv.step1.actedAt)})`) : 'รอดำเนินการ'}</div>
          <div><strong>ลำดับ 2:</strong> ${lv.step2 ? (lv.step2.autoSkipped ? esc(lv.step2.reason) : `${esc(lv.step2.fullName)} (${fmtDateTime(lv.step2.actedAt)})`) : 'รอดำเนินการ'}</div>
        </div>
        <div><strong>เอกสารแนบ (${(lv.attachments || []).length}):</strong> ${renderAttachmentChips(lv.attachments)}</div>
        ${imgs.length > 0 ? `<img id="imgLeavePopoverAtt" src="${esc(imgs[0].url)}" alt="attachment" style="max-width:100%; max-height:150px; object-fit:contain; border-radius:8px; border:1px solid #e2e8f0; margin-top:4px;">` : ''}
      </div>
    `;
    if (imgs.length > 0 && imgs[0].bucket && imgs[0].path && sb()?.storage) {
      sb().storage.from(imgs[0].bucket).createSignedUrl(imgs[0].path, 600).then(({ data }) => {
        const imgEl = document.getElementById('imgLeavePopoverAtt');
        if (imgEl && data && data.signedUrl) imgEl.src = data.signedUrl;
      }).catch(() => {});
    }
    const rect = triggerEl.getBoundingClientRect();
    const top = Math.min(window.innerHeight - 360, Math.max(12, rect.bottom + 6));
    const left = Math.min(window.innerWidth - 360, Math.max(12, rect.left));
    pop.style.top = top + 'px';
    pop.style.left = left + 'px';
    pop.style.display = 'block';
  }

  function renderMonthlyCalendarHtml(yearAd, month, rows) {
    const firstDay = new Date(yearAd, month - 1, 1).getDay();
    const daysInMonth = new Date(yearAd, month, 0).getDate();
    const ymPrefix = `${yearAd}-${String(month).padStart(2, '0')}`;
    const byDay = new Map();
    rows.forEach(lv => {
      if (lv.status === 'CANCELLED' || lv.status === 'REJECTED') return;
      const s = String(lv.startDate || '').slice(0, 10);
      const e = String(lv.endDate || s).slice(0, 10);
      for (let d = 1; d <= daysInMonth; d++) {
        const iso = `${ymPrefix}-${String(d).padStart(2, '0')}`;
        if (iso >= s && iso <= e) {
          if (!byDay.has(d)) byDay.set(d, []);
          byDay.get(d).push(lv);
        }
      }
    });
    const thMonths = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
    const weekDays = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
    let cells = '';
    for (let i = 0; i < firstDay; i++) cells += '<div style="min-height:66px; background:var(--bg-subcard,#f8fafc); border-radius:8px;"></div>';
    for (let d = 1; d <= daysInMonth; d++) {
      const items = byDay.get(d) || [];
      cells += `
        <div style="min-height:66px; padding:5px; border:1px solid var(--border-soft,#e2e8f0); border-radius:8px; background:var(--bg-card,#ffffff);">
          <div style="font-size:11.5px; font-weight:800; color:var(--text-muted,#64748b); margin-bottom:3px;">${d}</div>
          ${items.slice(0, 3).map(lv => {
            const tm = getTypeMeta(lv.type);
            return `<div onmouseenter="window.OcaStaffLeave.showLeavePopover(this,'${esc(lv.id)}')" onclick="window.OcaStaffLeave.showLeavePopover(this,'${esc(lv.id)}')" style="cursor:pointer; font-size:10.5px; font-weight:700; padding:1px 5px; border-radius:5px; margin-bottom:2px; background:${tm.bg}; color:${tm.fg}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(lv.fullName.split(' ')[0])} (${esc(tm.th)})</div>`;
          }).join('')}
          ${items.length > 3 ? `<div style="font-size:10px; color:#0369A1; font-weight:700;">+${items.length - 3} คน</div>` : ''}
        </div>
      `;
    }
    return `
      <div style="background:var(--bg-card,#ffffff); border:1px solid var(--border-soft,#e2e8f0); border-radius:14px; padding:16px; margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
          <div style="font-size:14.5px; font-weight:800;"><i class="fa-solid fa-calendar-days" style="color:#047857; margin-right:6px;"></i>ปฏิทินการลาประจำเดือน ${thMonths[month - 1]} ${yearAd + 543}</div>
          <div style="display:flex; gap:6px;">
            <button type="button" onclick="window.OcaStaffLeave.shiftCalendarMonth(-1)" style="padding:4px 10px; border-radius:7px; border:1px solid var(--border-soft,#cbd5e1); background:var(--bg-subcard,#f8fafc); color:var(--text-main,#0f172a); font-size:12px; font-weight:700; cursor:pointer;">◀ เดือนก่อน</button>
            <button type="button" onclick="window.OcaStaffLeave.shiftCalendarMonth(1)" style="padding:4px 10px; border-radius:7px; border:1px solid var(--border-soft,#cbd5e1); background:var(--bg-subcard,#f8fafc); color:var(--text-main,#0f172a); font-size:12px; font-weight:700; cursor:pointer;">เดือนถัดไป ▶</button>
          </div>
        </div>
        <div style="display:grid; grid-template-columns:repeat(7, minmax(0, 1fr)); gap:6px; text-align:center; font-size:11.5px; font-weight:800; color:var(--text-muted,#64748b); margin-bottom:6px;">
          ${weekDays.map(w => `<div>${w}</div>`).join('')}
        </div>
        <div style="display:grid; grid-template-columns:repeat(7, minmax(0, 1fr)); gap:6px;">${cells}</div>
      </div>
    `;
  }

  function renderReportView() {
    const view = ensureReportContainer();
    if (!view) return;
    if (!document.getElementById('selLeaveRepMode')) {
      const curY = new Date().getFullYear();
      const curM = new Date().getMonth() + 1;
      const years = [curY + 2, curY + 1, curY, curY - 1, curY - 2, curY - 3];
      const thMonths = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
      view.innerHTML = `
        <div style="margin-bottom:14px;">
          <div style="font-size:11.5px; font-weight:800; color:#047857; letter-spacing:0.5px;">รายงานและการประเมินผล • OCA STAFF LEAVE ANALYTICS</div>
          <h2 style="margin:2px 0 4px 0; font-size:21px; font-weight:800; color:var(--text-main);">13. รายงานสถิติการลางานเจ้าหน้าที่</h2>
          <div style="font-size:12.5px; color:var(--text-muted);">สรุปจำนวนเจ้าหน้าที่ที่ลา ประเภทการลา ปฏิทินย้อนหลัง เอกสารแนบ และหมายเหตุ</div>
        </div>
        <div style="background:var(--bg-card,#ffffff); border:1px solid var(--border-soft,#e2e8f0); border-radius:14px; padding:14px; margin-bottom:16px; display:flex; flex-wrap:wrap; gap:10px; align-items:flex-end;">
          <div>
            <label style="display:block; font-size:11.5px; font-weight:700; margin-bottom:4px;">รูปแบบช่วงเวลา</label>
            <select id="selLeaveRepMode" class="oca-input" onchange="window.OcaStaffLeave.onReportFilterChange()">
              <option value="month">รายเดือน</option>
              <option value="year">ตลอดทั้งปี (พ.ศ.)</option>
              <option value="range">เลือกช่วงปฏิทินย้อนหลัง</option>
            </select>
          </div>
          <div id="wrapLeaveRepMonth">
            <label style="display:block; font-size:11.5px; font-weight:700; margin-bottom:4px;">เดือน</label>
            <select id="selLeaveRepMonth" class="oca-input" onchange="window.OcaStaffLeave.onReportFilterChange()">
              ${thMonths.map((m, i) => `<option value="${i + 1}" ${i + 1 === curM ? 'selected' : ''}>${m}</option>`).join('')}
            </select>
          </div>
          <div id="wrapLeaveRepYear">
            <label style="display:block; font-size:11.5px; font-weight:700; margin-bottom:4px;">ปี พ.ศ.</label>
            <select id="selLeaveRepYear" class="oca-input" onchange="window.OcaStaffLeave.onReportFilterChange()">
              ${years.map(y => `<option value="${y}" ${y === curY ? 'selected' : ''}>${y + 543}</option>`).join('')}
            </select>
          </div>
          <div id="wrapLeaveRepRange" style="display:none; gap:8px; align-items:flex-end;">
            <div><label style="display:block; font-size:11.5px; font-weight:700; margin-bottom:4px;">ตั้งแต่</label><input type="date" id="inpLeaveRepFrom" class="oca-input" onchange="window.OcaStaffLeave.renderReportView()"></div>
            <div><label style="display:block; font-size:11.5px; font-weight:700; margin-bottom:4px;">ถึง</label><input type="date" id="inpLeaveRepTo" class="oca-input" onchange="window.OcaStaffLeave.renderReportView()"></div>
          </div>
          <div>
            <label style="display:block; font-size:11.5px; font-weight:700; margin-bottom:4px;">ประเภทการลา</label>
            <select id="selLeaveRepType" class="oca-input" onchange="window.OcaStaffLeave.renderReportView()">
              <option value="ALL">ทุกประเภท</option>
              ${LEAVE_TYPES.map(t => `<option value="${t.code}">${t.th}</option>`).join('')}
            </select>
          </div>
          <div>
            <label style="display:block; font-size:11.5px; font-weight:700; margin-bottom:4px;">สถานะ</label>
            <select id="selLeaveRepStatus" class="oca-input" onchange="window.OcaStaffLeave.renderReportView()">
              <option value="ALL">ทุกสถานะ</option>
              <option value="APPROVED">อนุมัติสมบูรณ์ (2/2)</option>
              <option value="PENDING_1">รอลำดับที่ 1</option>
              <option value="PENDING_2">รอลำดับที่ 2</option>
              <option value="REJECTED">ไม่อนุมัติ</option>
            </select>
          </div>
          <div style="flex:1 1 200px; min-width:170px;">
            <label style="display:block; font-size:11.5px; font-weight:700; margin-bottom:4px;">ค้นหาชื่อ / รหัสใบลา / หมายเหตุ</label>
            <div style="display:flex; gap:6px;">
              <input type="text" id="inpLeaveRepSearch" class="oca-input" placeholder="พิมพ์คำค้นหา..." oninput="window.OcaStaffLeave.renderReportView()" style="flex:1 1 auto; min-width:0;">
              <button type="button" id="btnLeaveRepSearch" class="oca-btn-primary" onclick="window.OcaStaffLeave.renderReportView()" style="height:38px; padding:0 14px; border-radius:8px; font-weight:700; font-size:13px; cursor:pointer; white-space:nowrap;"><i class="fa-solid fa-magnifying-glass"></i> ค้นหา</button>
            </div>
          </div>
          <div style="display:flex; gap:8px;">
            <button type="button" class="oca-btn-print" onclick="window.OcaStaffLeave.printReportA4()" style="height:38px; padding:0 14px; border-radius:8px; font-weight:700; font-size:13px; cursor:pointer; white-space:nowrap;"><i class="fa-solid fa-print"></i> พิมพ์ A4</button>
            <button type="button" class="oca-btn-std-csv" onclick="window.OcaStaffLeave.exportReportCsv()" style="height:38px; padding:0 14px; border-radius:8px; font-weight:700; font-size:13px; cursor:pointer; white-space:nowrap;"><i class="fa-solid fa-file-csv"></i> ส่งออก CSV</button>
          </div>
        </div>
        <div id="ocaLeaveReportBody"></div>
      `;
    }

    const rows = getFilteredLeavesForReport();
    const activeRows = rows.filter(r => r.status !== 'CANCELLED' && r.status !== 'REJECTED');
    const uniquePeople = new Set(activeRows.map(r => normU(r.username))).size;
    const totalDays = activeRows.reduce((s, r) => s + Number(r.days || 0), 0);

    const byTypeDays = {};
    LEAVE_TYPES.forEach(t => { byTypeDays[t.code] = 0; });
    activeRows.forEach(r => { byTypeDays[r.type] = (byTypeDays[r.type] || 0) + Number(r.days || 0); });

    const byPerson = new Map();
    activeRows.forEach(r => {
      const k = normU(r.username) || r.fullName;
      if (!byPerson.has(k)) {
        const rec = { username: k, fullName: r.fullName, count: 0, totalDays: 0 };
        LEAVE_TYPES.forEach(t => { rec[t.code] = 0; });
        byPerson.set(k, rec);
      }
      const p = byPerson.get(k);
      p.count += 1;
      p.totalDays += Number(r.days || 0);
      p[r.type] = (p[r.type] || 0) + Number(r.days || 0);
    });

    const calY = Number(document.getElementById('selLeaveRepYear')?.value || state.calYear);
    const calM = Number(document.getElementById('selLeaveRepMonth')?.value || state.calMonth);
    const bodyEl = document.getElementById('ocaLeaveReportBody');
    if (!bodyEl) return;

    bodyEl.innerHTML = `
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:12px; margin-bottom:14px;">
        <div style="background:var(--bg-card,#ffffff); border:1px solid var(--border-soft,#e2e8f0); border-radius:12px; padding:14px;">
          <div style="font-size:12px; color:var(--text-muted); font-weight:700;">เจ้าหน้าที่ที่ลางาน</div>
          <div style="font-size:24px; font-weight:800; color:#047857;">${uniquePeople} คน</div>
        </div>
        <div style="background:var(--bg-card,#ffffff); border:1px solid var(--border-soft,#e2e8f0); border-radius:12px; padding:14px;">
          <div style="font-size:12px; color:var(--text-muted); font-weight:700;">จำนวนรายการลา</div>
          <div style="font-size:24px; font-weight:800; color:#0369A1;">${activeRows.length} ใบ</div>
        </div>
        <div style="background:var(--bg-card,#ffffff); border:1px solid var(--border-soft,#e2e8f0); border-radius:12px; padding:14px;">
          <div style="font-size:12px; color:var(--text-muted); font-weight:700;">รวมวันลาทั้งหมด</div>
          <div style="font-size:24px; font-weight:800; color:#92400E;">${totalDays} วัน</div>
        </div>
      </div>

      <div style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:16px;">
        ${LEAVE_TYPES.map(t => `<span style="padding:4px 11px; border-radius:999px; background:${t.bg}; color:${t.fg}; border:1px solid ${t.border}; font-size:12px; font-weight:800;">${t.th}: ${byTypeDays[t.code] || 0} วัน</span>`).join('')}
      </div>

      ${renderMonthlyCalendarHtml(calY, calM, state.leaves)}

      <div style="background:var(--bg-card,#ffffff); border:1px solid var(--border-soft,#e2e8f0); border-radius:14px; padding:14px; margin-bottom:16px;">
        <div style="font-size:14px; font-weight:800; margin-bottom:10px;">สรุปยอดวันลาแยกตามรายบุคคล</div>
        <div class="oca-table-scroll-container oca-custom-scrollbar" style="max-height:360px; overflow:auto;">
          <table class="oca-table" style="width:100%; border-collapse:collapse;">
            <thead>
              <tr style="background:var(--bg-subcard,#f8fafc); border-bottom:1px solid var(--border-soft,#e2e8f0);">
                <th style="padding:8px 10px; text-align:left; font-size:12px; white-space:nowrap;">เจ้าหน้าที่</th>
                <th style="padding:8px; text-align:center; font-size:12px; white-space:nowrap;">จำนวนครั้ง</th>
                ${LEAVE_TYPES.map(t => `<th style="padding:8px; text-align:center; font-size:11.5px; white-space:nowrap;">${t.th}</th>`).join('')}
                <th style="padding:8px 10px; text-align:center; font-size:12px; white-space:nowrap;">รวมวันลา</th>
              </tr>
            </thead>
            <tbody>
              ${byPerson.size === 0
                ? `<tr><td colspan="8" style="text-align:center; padding:18px; color:var(--text-muted);">ไม่พบข้อมูลการลาในช่วงเวลาที่เลือก</td></tr>`
                : Array.from(byPerson.values()).map(p => `
                  <tr style="border-bottom:1px solid var(--border-soft,#e2e8f0);">
                    <td style="padding:8px 10px; font-weight:700; font-size:12.5px;">${esc(p.fullName)}</td>
                    <td style="padding:8px; text-align:center; font-size:12.5px;">${p.count}</td>
                    ${LEAVE_TYPES.map(t => `<td style="padding:8px; text-align:center; font-size:12.5px;">${p[t.code] || 0}</td>`).join('')}
                    <td style="padding:8px 10px; text-align:center; font-weight:800; color:#047857;">${p.totalDays}</td>
                  </tr>
                `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      ${(() => {
        const isAdm = isAdminUser(curUser());
        return `
      <div style="background:var(--bg-card,#ffffff); border:1px solid var(--border-soft,#e2e8f0); border-radius:14px; padding:14px;">
        <div style="font-size:14px; font-weight:800; margin-bottom:10px;">ตารางรายการใบลาทั้งหมด (${rows.length} รายการ) — ชี้หรือแตะที่รายการเพื่อดูรายละเอียด & เอกสารแนบ</div>
        <div class="oca-table-scroll-container oca-custom-scrollbar" style="max-height:460px; overflow:auto;">
          <table class="oca-table" style="width:100%; border-collapse:collapse;">
            <thead>
              <tr style="background:var(--bg-subcard,#f8fafc); border-bottom:1px solid var(--border-soft,#e2e8f0);">
                <th style="padding:8px 10px; text-align:left; font-size:12px; white-space:nowrap;">เจ้าหน้าที่</th>
                <th style="padding:8px; text-align:left; font-size:12px; white-space:nowrap;">ช่องทางติดต่อ</th>
                <th style="padding:8px; text-align:left; font-size:12px; white-space:nowrap;">ประเภท</th>
                <th style="padding:8px; text-align:left; font-size:12px; white-space:nowrap;">วันที่ลา</th>
                <th style="padding:8px; text-align:center; font-size:12px; white-space:nowrap;">วัน</th>
                <th style="padding:8px; text-align:left; font-size:12px; white-space:nowrap;">สถานะ</th>
                <th style="padding:8px; text-align:left; font-size:12px;">หมายเหตุ</th>
                <th style="padding:8px; text-align:left; font-size:12px; white-space:nowrap;">เอกสารแนบ</th>
                ${isAdm ? '<th style="padding:8px; text-align:center; font-size:12px; white-space:nowrap;">จัดการ</th>' : ''}
              </tr>
            </thead>
            <tbody>
              ${rows.length === 0
                ? `<tr><td colspan="${isAdm ? 9 : 8}" style="text-align:center; padding:18px; color:var(--text-muted);">ไม่พบรายการใบลา</td></tr>`
                : rows.map(lv => {
                  const tm = getTypeMeta(lv.type);
                  const sm = getStatusMeta(lv.status);
                  const curU = curUser();
                  const canAttachRep = Boolean(curU && (isAdminUser(curU) || (normU(lv.username) === normU(curU.username) && ['PENDING_1', 'PENDING_2', 'APPROVED'].includes(lv.status))));
                  return `
                    <tr style="border-bottom:1px solid var(--border-soft,#e2e8f0);" onmouseenter="window.OcaStaffLeave.showLeavePopover(this,'${esc(lv.id)}')" onclick="window.OcaStaffLeave.showLeavePopover(this,'${esc(lv.id)}')">
                      <td style="padding:8px 10px; font-weight:700; font-size:12.5px; cursor:pointer;">${esc(lv.fullName)}</td>
                      <td style="padding:8px; font-size:12px; color:#0369A1; font-weight:600;">${esc(lv.contact || '-')}</td>
                      <td style="padding:8px;"><span style="padding:2px 8px; border-radius:999px; background:${tm.bg}; color:${tm.fg}; font-size:11.5px; font-weight:700;">${esc(tm.th)}</span></td>
                      <td style="padding:8px; font-size:12px; white-space:nowrap;">${esc(fmtDateTh(lv.startDate))}${lv.endDate !== lv.startDate ? ' – ' + esc(fmtDateTh(lv.endDate)) : ''}</td>
                      <td style="padding:8px; text-align:center; font-weight:800; font-size:12.5px;">${lv.days}</td>
                      <td style="padding:8px;"><span style="padding:2px 8px; border-radius:999px; background:${sm.bg}; color:${sm.fg}; font-size:11.5px; font-weight:700;">${esc(sm.th)}</span></td>
                      <td style="padding:8px; font-size:12px;">${esc(buildNotesText(lv))}</td>
                      <td style="padding:8px;" onclick="event.stopPropagation()">
                        <div style="display:flex; flex-wrap:wrap; align-items:center; gap:4px;">
                          ${renderAttachmentChips(lv.attachments)}
                          ${canAttachRep ? `<label style="display:inline-flex; align-items:center; gap:4px; padding:2px 9px; border-radius:999px; background:#ECFDF5; color:#047857; border:1px solid #A7F3D0; font-size:11px; font-weight:800; cursor:pointer;"><i class="fa-solid fa-plus"></i> แนบเอกสาร<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" style="display:none;" onchange="if(this.files&&this.files[0])window.OcaStaffLeave.appendAttachmentToLeave('${esc(lv.id)}', this.files[0])"></label>` : ''}
                        </div>
                      </td>
                      ${isAdm ? `<td style="padding:8px; text-align:center;" onclick="event.stopPropagation()"><button type="button" class="oca-btn-leave-del oca-btn-std-danger" onclick="window.OcaStaffLeave.deleteLeaveWithPin('${esc(lv.id)}', this)" style="display:inline-flex; align-items:center; gap:4px; padding:4px 10px; border-radius:8px; font-size:11.5px; font-weight:700; cursor:pointer;"><i class="fa-solid fa-trash-can"></i> ลบ</button></td>` : ''}
                    </tr>
                  `;
                }).join('')}
            </tbody>
          </table>
        </div>
        <div id="lblLeaveReportRetentionNotice" style="margin-top:12px; padding:10px 12px; border-radius:8px; background:#FEF3C7; color:#0f172a; border:1px solid #F59E0B; font-size:12px; font-weight:700;">
          <i class="fa-solid fa-circle-info" style="color:#B45309; margin-right:6px;"></i>${FOOTER_NOTICE_TH}
        </div>
      </div>
        `;
      })()}
    `;
  }

  function onReportFilterChange() {
    const mode = document.getElementById('selLeaveRepMode')?.value || 'month';
    state.reportMode = mode;
    const mWrap = document.getElementById('wrapLeaveRepMonth');
    const yWrap = document.getElementById('wrapLeaveRepYear');
    const rWrap = document.getElementById('wrapLeaveRepRange');
    if (mWrap) mWrap.style.display = mode === 'month' ? '' : 'none';
    if (yWrap) yWrap.style.display = mode === 'range' ? 'none' : '';
    if (rWrap) rWrap.style.display = mode === 'range' ? 'flex' : 'none';
    renderReportView();
  }

  function shiftCalendarMonth(delta) {
    const selM = document.getElementById('selLeaveRepMonth');
    const selY = document.getElementById('selLeaveRepYear');
    let m = Number(selM?.value || state.calMonth) + delta;
    let y = Number(selY?.value || state.calYear);
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    state.calMonth = m;
    state.calYear = y;
    if (selM) selM.value = String(m);
    if (selY) {
      if (!Array.from(selY.options).some(o => Number(o.value) === y)) {
        const opt = document.createElement('option');
        opt.value = String(y);
        opt.textContent = String(y + 543);
        const idx = Array.from(selY.options).findIndex(o => Number(o.value) < y);
        selY.insertBefore(opt, idx >= 0 ? selY.options[idx] : null);
      }
      selY.value = String(y);
    }
    renderReportView();
  }

  async function openReportSubTab() {
    const view = ensureReportContainer();
    if (view) view.style.display = 'block';
    try {
      await Promise.all([loadStaffDirectory(), fetchApproversConfig(), fetchAllLeaveRows()]);
      renderReportView();
    } catch (err) {
      console.error('[openReportSubTab]', err);
      toast('โหลดรายงานไม่สำเร็จ', (err && err.message) ? err.message : 'กรุณาลองใหม่', 'error');
    }
  }

  function exportReportCsv() {
    const rows = getFilteredLeavesForReport();
    if (rows.length === 0) {
      toast('ไม่มีข้อมูล', 'ไม่พบรายการใบลาในช่วงเวลาที่เลือก', 'warning');
      return;
    }
    const header = ['รหัสใบลา', 'ชื่อ-นามสกุล', 'ตำแหน่ง', 'ช่องทางติดต่อ', 'ประเภทการลา', 'ช่วงเวลา', 'วันเริ่ม', 'วันสิ้นสุด', 'จำนวนวัน', 'สถานะ', 'ผู้อนุมัติ 1', 'ผู้อนุมัติ 2', 'หมายเหตุ', 'จำนวนเอกสารแนบ'];
    const safeCsv = (v) => (global.OcaSharedUtils && typeof global.OcaSharedUtils.sanitizeCsvCell === 'function')
      ? global.OcaSharedUtils.sanitizeCsvCell(v)
      : `"${String(v == null ? '' : v).replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`;
    const lines = [header.map(safeCsv).join(',')];
    rows.forEach(lv => {
      const vals = [
        lv.id, lv.fullName, lv.role, lv.contact || '-', getTypeMeta(lv.type).th, getPeriodMeta(lv.period).th,
        lv.startDate, lv.endDate, lv.days, getStatusMeta(lv.status).th,
        lv.step1 ? (lv.step1.fullName || 'ข้ามอัตโนมัติ') : '-',
        lv.step2 ? (lv.step2.fullName || 'อนุมัติร่วม') : '-',
        buildNotesText(lv),
        (lv.attachments || []).length
      ];
      lines.push(vals.map(safeCsv).join(','));
    });
    lines.push(`"${FOOTER_NOTICE_TH}"`);
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `OCA_Staff_Leave_Report_${todayIso()}.csv`;
    a.click();
    setTimeout(() => { try { URL.revokeObjectURL(blobUrl); } catch (_) {} }, 5000);
  }

  function printReportA4() {
    const rows = getFilteredLeavesForReport();
    if (rows.length === 0) {
      toast('ไม่มีข้อมูล', 'ไม่พบรายการใบลาสำหรับสั่งพิมพ์', 'warning');
      return;
    }
    const win = window.open('', '_blank', 'width=960,height=720');
    if (!win) {
      toast('เบราว์เซอร์บล็อกหน้าต่างพิมพ์', 'กรุณาอนุญาต Popup สำหรับเว็บไซต์นี้แล้วลองใหม่อีกครั้ง', 'warning');
      return;
    }
    win.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>รายงานสถิติการลางานเจ้าหน้าที่ OCA</title>
      <style>body{font-family:Prompt,Tahoma,sans-serif;padding:20px;color:#0f172a}h2{margin:0 0 6px}table{width:100%;border-collapse:collapse;margin-top:12px;font-size:12px}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f1f5f9}.note{margin-top:14px;font-size:11.5px;padding:8px 10px;border:1px solid #cbd5e1;background:#f8fafc}</style>
      </head><body><h2>รายงานสถิติการลางานเจ้าหน้าที่ (Oriental Culture Academy)</h2>
      <div>วันที่พิมพ์: ${esc(fmtDateTh(todayIso()))} • จำนวน ${rows.length} รายการ</div>
      <table><thead><tr><th>เจ้าหน้าที่</th><th>ติดต่อ</th><th>ประเภท</th><th>วันที่ลา</th><th>วัน</th><th>สถานะ</th><th>ผู้อนุมัติ 1 / 2</th><th>หมายเหตุ</th></tr></thead>
      <tbody>${rows.map(lv => `<tr><td>${esc(lv.fullName)}</td><td>${esc(lv.contact || '-')}</td><td>${esc(getTypeMeta(lv.type).th)}</td><td>${esc(fmtDateTh(lv.startDate))} – ${esc(fmtDateTh(lv.endDate))}</td><td>${lv.days}</td><td>${esc(getStatusMeta(lv.status).th)}</td><td>${esc(lv.step1?.fullName || '-')} / ${esc(lv.step2?.fullName || '-')}</td><td>${esc(buildNotesText(lv))}</td></tr>`).join('')}</tbody></table>
      <div class="note">${esc(FOOTER_NOTICE_TH)}</div>
      <script>window.onload=function(){window.print();}</script></body></html>`);
    win.document.close();
  }

  // --- Mobile Persistent Login ("Stay Signed In") ---
  function isMobileOrPwaDevice() {
    try {
      const ua = navigator.userAgent || '';
      const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
      return standalone || /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    } catch (_) {
      return false;
    }
  }

  function isPersistentMobileSessionOptedIn() {
    try {
      const raw = localStorage.getItem(KEEP_SESSION_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      return Boolean(parsed && parsed.enabled === true && parsed.username);
    } catch (_) {
      return false;
    }
  }

  function isPersistentMobileSessionActive() {
    return isPersistentMobileSessionOptedIn() && Boolean(curUser());
  }

  function savePersistentMobileOptIn(userObj) {
    const chk = document.getElementById('chkKeepStaffSignedIn');
    const enabled = chk ? chk.checked : isMobileOrPwaDevice();
    try {
      if (enabled && userObj && userObj.username) {
        localStorage.setItem(KEEP_SESSION_KEY, JSON.stringify({ enabled: true, username: normU(userObj.username), savedAt: Date.now() }));
      } else {
        localStorage.removeItem(KEEP_SESSION_KEY);
      }
    } catch (_) {}
  }

  function clearPersistentMobileSession() {
    try { localStorage.removeItem(KEEP_SESSION_KEY); } catch (_) {}
  }

  function mountLoginStaySignedInCheckbox() {
    const btn = document.getElementById('btnLoginSubmit');
    if (!btn || document.getElementById('wrapKeepStaffSignedIn')) return;
    const wrap = document.createElement('div');
    wrap.id = 'wrapKeepStaffSignedIn';
    wrap.style.cssText = 'margin:8px 0 12px 0; display:flex; align-items:center; gap:8px;';
    const defChecked = isMobileOrPwaDevice() || isPersistentMobileSessionOptedIn();
    wrap.innerHTML = `
      <label style="display:inline-flex; align-items:center; gap:8px; cursor:pointer; font-size:12.5px; font-weight:600; color:var(--text-main,#1e293b); user-select:none;">
        <input type="checkbox" id="chkKeepStaffSignedIn" ${defChecked ? 'checked' : ''} style="width:16px; height:16px; accent-color:#047857; cursor:pointer;">
        <span>คงสถานะเข้าสู่ระบบบนอุปกรณ์นี้ (Stay Signed In)</span>
      </label>
    `;
    btn.parentNode.insertBefore(wrap, btn);
  }

  async function tryRestorePersistentMobileSession() {
    if (!isPersistentMobileSessionOptedIn()) return false;
    const client = sb();
    if (!client || !client.auth || typeof client.auth.getSession !== 'function') return false;
    try {
      const saved = JSON.parse(localStorage.getItem(KEEP_SESSION_KEY) || '{}');
      const targetUser = normU(saved.username);
      if (!targetUser) return false;
      const { data: sessData, error: sessErr } = await client.auth.getSession();
      if (sessErr || !sessData || !sessData.session || !sessData.session.user) return false;
      const appMeta = sessData.session.user.app_metadata || {};
      if (normU(appMeta.oca_username) !== targetUser) return false;
      const { data: rpcUsers, error: rpcErr } = await client.rpc('get_safe_staff_users');
      if (rpcErr || !Array.isArray(rpcUsers)) return false;
      const found = rpcUsers.find(r => normU(r && r.username) === targetUser && r.is_active !== false && r.isActive !== false);
      if (!found) {
        clearPersistentMobileSession();
        return false;
      }
      const perms = (typeof global.resolveUserPerms === 'function')
        ? global.resolveUserPerms(found)
        : (Array.isArray(found.permissions) ? found.permissions : (typeof global.getDefaultPermissionsForRole === 'function' ? global.getDefaultPermissionsForRole(found.role, found.username) : ['dashboard']));
      const restored = {
        username: found.username,
        fullName: found.fullName || found.full_name || found.username,
        email: found.email || `${found.username}@oca.ac.th`,
        role: found.role || 'Staff',
        permissions: perms,
        deviceId: (typeof global.getOrCreateDeviceId === 'function') ? global.getOrCreateDeviceId() : 'OCA-MOBILE-PWA',
        sessionId: 'sess_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8)
      };
      sessionStorage.setItem('oca_session_alive', '1');
      sessionStorage.setItem('oca_entered_dashboard', 'true');
      sessionStorage.setItem('oca_active_session_id', restored.sessionId);
      if (typeof global.saveCurrentUser === 'function') global.saveCurrentUser(restored);
      if (typeof global.applyUserPermissions === 'function') global.applyUserPermissions(restored);
      const splitView = document.getElementById('viewLoginSplit');
      if (splitView) splitView.style.display = 'none';
      if (typeof global.teardownLoginAnalyticsChannel === 'function') global.teardownLoginAnalyticsChannel();
      if (typeof global.checkInitialRoute === 'function') global.checkInitialRoute();
      return true;
    } catch (_) {
      return false;
    }
  }

  function initRealtime() {
    const client = sb();
    if (!client || typeof client.channel !== 'function' || state.realtimeChannel || !curUser()?.username) return;
    try {
      state.realtimeChannel = client
        .channel('oca_staff_leave_realtime')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'fee_settings' }, async (payload) => {
          if (!curUser()?.username) return;
          const k = String((payload && ((payload.new && payload.new.key) || (payload.old && payload.old.key))) || '');
          if (!k.startsWith('staff_leave')) return;
          await fetchApproversConfig(true);
          await fetchAllLeaveRows();
          updatePendingBadge();
          if (k.startsWith(LEAVE_MASTER_PREFIX) && typeof window.triggerStaffPhoneNotification === 'function') {
            const me = normU(curUser()?.username);
            const lvId = k.slice(LEAVE_MASTER_PREFIX.length);
            const lv = state.leaves.find(x => x && x.id === lvId);
            if (lv && me) {
              const tMeta = getTypeMeta(lv.type);
              if (lv.status === 'PENDING_1' && normU(state.approvers.approver1) === me && normU(lv.username) !== me) {
                window.triggerStaffPhoneNotification('leave', `มีใบลาใหม่รออนุมัติ (${lv.fullName || lv.username})`, `${tMeta.th} ${lv.days} วัน (${fmtDateTh(lv.startDate)})`, `${lv.id}:PENDING_1`);
              } else if (lv.status === 'PENDING_2' && normU(state.approvers.approver2) === me && normU(lv.username) !== me) {
                window.triggerStaffPhoneNotification('leave', `ใบลารออนุมัติขั้นสุดท้าย (${lv.fullName || lv.username})`, `${tMeta.th} ${lv.days} วัน (${fmtDateTh(lv.startDate)})`, `${lv.id}:PENDING_2`);
              } else if ((lv.status === 'APPROVED' || lv.status === 'REJECTED') && normU(lv.username) === me) {
                window.triggerStaffPhoneNotification('leave', lv.status === 'APPROVED' ? 'ใบลาอนุมัติสมบูรณ์ (2/2)' : 'ใบลาไม่ได้รับการอนุมัติ', `${tMeta.th} (${fmtDateTh(lv.startDate)})`, `${lv.id}:${lv.status}`);
              }
            }
          }
          if (document.getElementById('tabStaffLeave')?.classList.contains('active')) renderModalBody();
          if (document.getElementById('subviewReportStaffLeave')?.style.display !== 'none') renderReportView();
          if (k === APPROVER_CFG_KEY) mountApproverSettingsCard();
        })
        .subscribe();
    } catch (_) {}
  }

  function resetOnLogout() {
    const client = sb();
    if (state.realtimeChannel) {
      try {
        if (client && typeof client.removeChannel === 'function') client.removeChannel(state.realtimeChannel);
        else if (typeof state.realtimeChannel.unsubscribe === 'function') state.realtimeChannel.unsubscribe();
      } catch (_) {}
      state.realtimeChannel = null;
    }
    state.leaves = [];
    state.approvers = { approver1: '', approver2: '', loaded: false };
    state.loaded = false;
    state.retentionRan = false;
    updatePendingBadge();
  }

  function onUserLoggedIn(user) {
    if (!user) return;
    savePersistentMobileOptIn(user);
    Promise.all([loadStaffDirectory(), fetchApproversConfig(true), fetchAllLeaveRows()])
      .then(() => {
        updatePendingBadge();
        mountApproverSettingsCard();
        initRealtime();
        runThreeYearRetentionPurge();
        if (window.location && (window.location.hash === '#leave' || window.location.hash === '#staff-leave')) {
          if (typeof global.switchNav === 'function') global.switchNav('staff-leave');
          else openPageView('approve');
        }
      })
      .catch(() => {});
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (typeof global.registerOcaSystemMenu === 'function') {
      global.registerOcaSystemMenu({
        key: 'staff-leave',
        name: 'ลางานเจ้าหน้าที่ (Staff Leave)',
        desc: 'ยื่นใบลางาน ประวัติการลา แนบเอกสาร และอนุมัติ 2 ลำดับ',
        icon: 'fa-calendar-check',
        color: '#10b981'
      });
    }
    const appCfgBtn = document.getElementById('btnSubSettingsAppConfig');
    if (appCfgBtn) {
      appCfgBtn.addEventListener('click', () => { setTimeout(mountApproverSettingsCard, 120); });
    }
    mountLoginStaySignedInCheckbox();
    setTimeout(() => {
      if (curUser()) onUserLoggedIn(curUser());
    }, 350);
  });

  global.OcaStaffLeave = {
    openPageView,
    openModal,
    onLeaveFilePicked,
    resetLeaveForm,
    setModalTab: (tab) => { state.modalTab = tab; renderModalBody(); },
    refreshLanguage: () => { if (document.getElementById('tabStaffLeave')) renderModalBody(); },
    pickLeaveType,
    syncFormDays,
    submitLeaveFromModal,
    actOnLeave,
    appendAttachmentToLeave,
    deleteOwnPendingLeave,
    cancelOwnLeave,
    deleteLeaveWithPin,
    mountApproverSettingsCard,
    swapApproverDropdowns,
    saveApproversFromUi,
    openReportSubTab,
    renderReportView,
    onReportFilterChange,
    shiftCalendarMonth,
    showLeavePopover,
    exportReportCsv,
    printReportA4,
    onUserLoggedIn,
    refresh: () => fetchAllLeaveRows().then(() => { updatePendingBadge(); if (document.getElementById('tabStaffLeave')?.style.display !== 'none') renderModalBody(); }),
    resetOnLogout,
    isPersistentMobileSessionOptedIn,
    isPersistentMobileSessionActive,
    tryRestorePersistentMobileSession,
    clearPersistentMobileSession
  };
})(window);
