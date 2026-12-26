/* OCA Staff Portal Extension: External HSK/YCT Registrations, YYYY-MM-DD DOB Format & Split/Combined Report 11 (v689) */
(function (global) {
  'use strict';

  let _extRowsCache = [];
  let _stMetaCache = new Map();
  const _busyRefCodes = new Set();
  function _getDefaultActiveYear() {
    const y = Number((global._ocaActiveAcademicTerm && global._ocaActiveAcademicTerm.yearBE) || 0);
    return y >= 2560 ? y : (new Date().getFullYear() + 543);
  }
  function _buildDynamicYearOptionsHtml() {
    const ay = _getDefaultActiveYear();
    const ys = [ay + 1, ay, ay - 1, ay - 2];
    return '<option value="ALL">ทุกปีการศึกษา</option>' + ys.map((y) => `<option value="${y}">ปีการศึกษา ${y}</option>`).join('');
  }

  function formatHskDobIso(raw) {
    const clean = String(raw || '').trim();
    if (!clean) return '-';
    let y = 0;
    let m = 0;
    let d = 0;
    const mIso = clean.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    const mDmy = clean.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    const m8Ymd = clean.match(/^(\d{4})(\d{2})(\d{2})$/);
    const m8 = clean.match(/^(\d{2})(\d{2})(\d{4})$/);
    if (mIso) {
      y = Number(mIso[1]); m = Number(mIso[2]); d = Number(mIso[3]);
    } else if (mDmy) {
      d = Number(mDmy[1]); m = Number(mDmy[2]); y = Number(mDmy[3]);
    } else if (m8Ymd && Number(m8Ymd[1]) >= 1900 && Number(m8Ymd[1]) <= 2600 && Number(m8Ymd[2]) >= 1 && Number(m8Ymd[2]) <= 12 && Number(m8Ymd[3]) >= 1 && Number(m8Ymd[3]) <= 31) {
      y = Number(m8Ymd[1]); m = Number(m8Ymd[2]); d = Number(m8Ymd[3]);
    } else if (m8) {
      d = Number(m8[1]); m = Number(m8[2]); y = Number(m8[3]);
    } else {
      return clean;
    }
    if (y >= 2400) y -= 543;
    if (y < 1900 || m < 1 || m > 12 || d < 1 || d > 31) return clean;
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  function decodeExtNotesMeta(notes) {
    const s = String(notes || '');
    const m = s.match(/\[EXT_PROFILE:(\{.*?\})\]/);
    if (!m) return {};
    try { return JSON.parse(m[1]) || {}; } catch (_) { return {}; }
  }

  // [v719] Monthly HSK/YCT Exam Registration Code helpers (H10001..H60001, I30001..I60001, Y10001..Y40001)
  function parseExamCodeSpec(rawName, rawFormat) {
    const txt = String(rawName || '').trim();
    const upper = txt.toUpperCase();
    const fmtRaw = String(rawFormat || '').trim().toLowerCase();
    const isYct = upper.includes('YCT');
    const isComp = !isYct && (
      fmtRaw.includes('comp') || fmtRaw.includes('ibt') || fmtRaw.includes('คอมพิวเตอร์') || fmtRaw.includes('机考') ||
      upper.includes('COMPUTER') || upper.includes('IBT') || txt.includes('คอมพิวเตอร์') || txt.includes('机考')
    );
    const mLvl = upper.match(/(?:HSK|YCT)\s*[-_]?\s*(\d)/) || upper.match(/(\d)/);
    let level = mLvl ? Number(mLvl[1]) : 1;
    if (isYct) level = Math.max(1, Math.min(4, level));
    else if (isComp) level = Math.max(3, Math.min(6, level));
    else level = Math.max(1, Math.min(6, level));
    const group = isYct ? 'YCT' : 'HSK';
    const format = isComp ? 'Computer' : 'Paper';
    const letter = isYct ? 'Y' : (isComp ? 'I' : 'H');
    return { group, format, level, prefix: `${letter}${level}` };
  }

  function extractHskCodesFromNotes(editNotes) {
    const m = String(editNotes || '').match(/\[HSK_CODE:([^\]]+)\]/i);
    if (!m) return [];
    return m[1].split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  }

  function deriveExamMonthKey(dateLike) {
    const s = String(dateLike || '').trim();
    const mIso = s.match(/^(\d{4})-(\d{2})/);
    if (mIso) {
      let y = Number(mIso[1]);
      if (y >= 2400) y -= 543;
      return `${String(y).padStart(4, '0')}-${mIso[2]}`;
    }
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
    } catch (_) {
      return new Date().toISOString().slice(0, 7);
    }
  }

  function formatHskCodeBadgeHtml(codes) {
    const arr = Array.isArray(codes) ? codes.filter(Boolean) : (codes ? String(codes).split(',').map((s) => s.trim()).filter(Boolean) : []);
    if (!arr.length) return '';
    return arr.map((c) => `<span style="display:inline-block;padding:1px 6px;border-radius:6px;background:#E0F2FE;color:#0369A1;border:1px solid #7DD3FC;font-family:monospace;font-size:11px;font-weight:800;margin:1px 3px 1px 0;white-space:nowrap;">${esc(c)}</span>`).join('');
  }

  async function assignHskExamRegCodes(examListOrName, monthKeyOverride) {
    if (typeof _supabase === 'undefined' || !_supabase) return [];
    const monthKey = deriveExamMonthKey(monthKeyOverride || '');
    const items = [];
    if (Array.isArray(examListOrName)) {
      examListOrName.forEach((ex) => {
        if (!ex) return;
        const qty = Math.max(1, Math.min(20, Number(ex.qty || 1)));
        const nm = String(ex.level || ex.name || 'HSK 1');
        const fmt = String(ex.format || '');
        for (let i = 0; i < qty; i += 1) items.push(parseExamCodeSpec(nm, fmt));
      });
    } else if (examListOrName) {
      const parts = String(examListOrName).replace(/^ค่าสมัครสอบ\s*(?:HSK\/YCT|HSK|YCT)?\s*\(/i, '').replace(/\)\s*$/, '').split(',').map((s) => s.trim()).filter(Boolean);
      (parts.length ? parts : [String(examListOrName)]).forEach((p) => items.push(parseExamCodeSpec(p, p)));
    }
    const assigned = [];
    for (const spec of items) {
      const { data, error } = await _supabase.rpc('next_hsk_exam_reg_code', {
        p_exam_group: spec.group,
        p_format: spec.format,
        p_level: spec.level,
        p_month_key: monthKey
      });
      if (error) {
        console.error('[assignHskExamRegCodes] rpc error:', error.message);
        throw new Error('ไม่สามารถออกรหัสผู้สมัครสอบ HSK/YCT ได้: ' + (error.message || 'RPC error'));
      }
      if (data) assigned.push(String(data).trim().toUpperCase());
    }
    return assigned;
  }

  async function ensureReceiptHskCodes(params) {
    try {
      if (!params || typeof params !== 'object') return [];
      const curNotes = String(params.editNotes || params.edit_notes || '');
      const existing = extractHskCodesFromNotes(curNotes);
      if (existing.length > 0) return existing;
      const rType = String(params.type || params.receipt_type || '').toLowerCase();
      let examItems = [];
      const mItems = curNotes.match(/\[EXAM_ITEMS:(\[[\s\S]*?\])\]/);
      if (mItems) {
        try {
          const parsed = JSON.parse(mItems[1]);
          if (Array.isArray(parsed)) examItems = parsed;
        } catch (_) {}
      }
      const isExam = rType === 'exam' || examItems.length > 0;
      if (!isExam) return [];
      const monthKey = deriveExamMonthKey(params.examDate || params.exam_month || '');
      const target = examItems.length > 0 ? examItems : String(params.itemName || params.item_name || params.courseName || 'HSK 1');
      const codes = await assignHskExamRegCodes(target, monthKey);
      if (codes.length > 0) {
        const tag = `[HSK_CODE:${codes.join(',')}]`;
        params.editNotes = curNotes ? `${curNotes} ${tag}` : tag;
        params.edit_notes = params.editNotes;
      }
      return codes;
    } catch (err) {
      console.warn('[ensureReceiptHskCodes] warn:', err && err.message ? err.message : err);
      return [];
    }
  }

  function filterByAudience(items, audience) {
    const mode = String(audience || 'ALL').toUpperCase();
    const list = Array.isArray(items) ? items : [];
    if (mode === 'OCA') return list.filter((it) => !it.isExternal);
    if (mode === 'EXT') return list.filter((it) => Boolean(it.isExternal));
    return list;
  }

  function countUniqueExamApplicants(items) {
    const seen = new Set();
    (Array.isArray(items) ? items : []).forEach((it) => {
      const k = it.isExternal
        ? ('EXT:' + (it.refCode || it.studentId || it.receiptNo || ''))
        : ('OCA:' + (it.studentId || it.receiptNo || ''));
      if (k !== 'EXT:' && k !== 'OCA:') seen.add(k);
    });
    return seen.size;
  }

  function ensureAudienceFilterControl() {
    const host = document.getElementById('subviewReportExamReg');
    if (!host) return;
    const anchor = document.getElementById('selReportExamRegTerm') || document.getElementById('selReportExamRegMode');
    if (!anchor || !anchor.parentNode) return;
    if (!document.getElementById('selReportExamRegAudience')) {
      const sel = document.createElement('select');
      sel.id = 'selReportExamRegAudience';
      sel.className = anchor.className || 'oca-input';
      sel.style.cssText = 'width:auto; min-width:190px; font-weight:700;';
      sel.setAttribute('aria-label', 'กลุ่มผู้สมัครสอบ HSK/YCT');
      sel.innerHTML = [
        '<option value="ALL">รวมทั้งหมด (น.ศ. OCA + บุคคลภายนอก)</option>',
        '<option value="OCA">เฉพาะนักศึกษาสถาบัน OCA</option>',
        '<option value="EXT">เฉพาะบุคคลภายนอก</option>'
      ].join('');
      sel.addEventListener('change', () => {
        if (typeof global.renderExamRegReport === 'function') global.renderExamRegReport();
      });
      anchor.parentNode.insertBefore(sel, anchor.nextSibling);
    }
    if (!document.getElementById('selReportExamRegMonth')) {
      const audEl = document.getElementById('selReportExamRegAudience') || anchor;
      const mSel = document.createElement('select');
      mSel.id = 'selReportExamRegMonth';
      mSel.className = anchor.className || 'oca-input';
      mSel.style.cssText = 'width:auto; min-width:130px; font-weight:700;';
      mSel.setAttribute('aria-label', 'รอบเดือนสอบ HSK/YCT');
      mSel.innerHTML = '<option value="ALL">ทุกเดือน</option>';
      mSel.addEventListener('change', () => {
        if (typeof global.renderExamRegReport === 'function') global.renderExamRegReport();
      });
      audEl.parentNode.insertBefore(mSel, audEl.nextSibling);
    }
  }

  function esc(s) {
    return typeof global.escapeHtml === 'function'
      ? global.escapeHtml(s)
      : String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function filterByYearAndAudience(items, yearBE, audience) {
    const yStr = String(yearBE || 'ALL').trim().toUpperCase();
    const audFiltered = filterByAudience(items, audience);
    if (!yStr || yStr === 'ALL') return audFiltered;
    return audFiltered.filter((it) => String(it.yearBE || '') === yStr);
  }

  function registerHskCenterPermission() {
    const sysMenus = global.OCA_SYSTEM_MENUS;
    if (Array.isArray(sysMenus) && !sysMenus.some((m) => m && m.key === 'hsk-center')) {
      sysMenus.push({
        key: 'hsk-center',
        no: sysMenus.length + 1,
        name: 'ศูนย์สอบ HSK / YCT (HSK Center)',
        desc: 'จัดการผู้สมัครสอบ HSK/YCT รายปี คิวสลิปสอบ รอบสอบ และใบแจ้งห้องสอบ (Admin กำหนดสิทธิ์รายบุคคลได้)',
        icon: 'fa-file-signature',
        color: '#2563eb'
      });
    }
  }

  function ocaIsHskExamPendingSlip(item) {
    if (!item || typeof item !== 'object') return false;
    const sid = String(item.studentId || item.student_id || '').trim().toUpperCase();
    if (sid.startsWith('EX')) return true;
    const rt = String(item.receiptType || item.receipt_type || '').trim().toLowerCase();
    if (rt === 'exam') return true;
    const courseTxt = String(item.course || item.courseName || item.item_name || '').trim().toUpperCase();
    if (/^(HSK|YCT)\b|ค่าสมัครสอบ\s*(HSK|YCT)|^EXAM[:|]/i.test(courseTxt)) return true;
    if (item.extHsk) return true;
    const exItems = Array.isArray(item.examItems) ? item.examItems : [];
    const hasCourse = Boolean(courseTxt && courseTxt !== '-' && !courseTxt.includes('HSK') && !courseTxt.includes('YCT'));
    return exItems.length > 0 && !hasCourse;
  }
  global.ocaIsHskExamPendingSlip = ocaIsHskExamPendingSlip;

  function reparentHskSubmenus() {
    const rail = document.querySelector('#subcatHskCenter .oca-tree-rail');
    if (!rail) return;
    [
      ['btnSubCoursesExams', '3. ตั้งค่ารอบสอบ & ราคา'],
      ['btnSubReportExamReg', '4. รายงานสมัครสอบ'],
      ['btnSubReportExamRooms', '5. ใบแจ้งห้องสอบ']
    ].forEach(([id, label]) => {
      const btn = document.getElementById(id);
      if (!btn || rail.contains(btn)) return;
      btn.classList.remove('oca-menu-item-btn');
      btn.classList.add('oca-sub-item-btn');
      const sp = btn.querySelector('span');
      if (sp) sp.textContent = label;
      rail.appendChild(btn);
    });
    const shipBtn = document.getElementById('btnSubHskShipping');
    if (shipBtn && rail.contains(shipBtn)) rail.appendChild(shipBtn);
  }

  function ensureHskCenterSidebarButton() {
    const existingGroup = document.getElementById('liNavHskCenterGroup');
    if (existingGroup && document.getElementById('subcatHskCenter')) {
      reparentHskSubmenus();
      return;
    }
    const oldBtn = document.getElementById('btnNavHskCenter');
    if (oldBtn) {
      const oldLi = oldBtn.closest('li');
      if (oldLi) oldLi.remove();
      else oldBtn.remove();
    }
    const leaveBtn = document.getElementById('btnNavStaffLeave');
    const leaveLi = leaveBtn ? leaveBtn.closest('li') : null;
    if (!leaveLi || !leaveLi.parentNode) return;
    const li = document.createElement('li');
    li.id = 'liNavHskCenterGroup';
    li.className = 'oca-sidebar-group';
    li.style.display = 'none';
    const svgHist = '<svg width="14" height="14" viewBox="0 0 24 24" style="margin-right:2px; flex-shrink:0;"><rect width="24" height="24" rx="5" fill="#022c22"/><circle cx="9" cy="9" r="3" fill="#E5D3B3"/><path d="M4 18c0-2.8 2.2-5 5-5s5 2.2 5 5" fill="none" stroke="#E5D3B3" stroke-width="1.8" stroke-linecap="round"/><circle cx="16.5" cy="10" r="2.2" fill="#D4B996"/><path d="M14.5 18c0-2 1.2-3.5 3-3.5s2.5 1.2 2.5 3.5" fill="none" stroke="#D4B996" stroke-width="1.6" stroke-linecap="round"/></svg>';
    const svgSlips = '<svg width="14" height="14" viewBox="0 0 24 24" style="margin-right:2px; flex-shrink:0;"><rect width="24" height="24" rx="5" fill="#022c22"/><rect x="6" y="4" width="12" height="16" rx="2" fill="#D4B996"/><line x1="9" y1="9" x2="15" y2="9" stroke="#022c22" stroke-width="1.6" stroke-linecap="round"/><line x1="9" y1="13" x2="13" y2="13" stroke="#022c22" stroke-width="1.6" stroke-linecap="round"/><polyline points="12.5,16.2 14,17.7 16.5,15" fill="none" stroke="#022c22" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const svgShip = '<svg width="14" height="14" viewBox="0 0 24 24" style="margin-right:2px; flex-shrink:0;"><rect width="24" height="24" rx="5" fill="#022c22"/><rect x="4" y="8" width="11" height="8" rx="1.5" fill="#E5D3B3"/><path d="M15 10h3.5l2 2.5V16H15z" fill="#D4B996"/><circle cx="8" cy="17" r="1.8" fill="#FDE68A"/><circle cx="17.5" cy="17" r="1.8" fill="#FDE68A"/></svg>';
    li.innerHTML = [
      `<button type="button" class="oca-sidebar-cat-btn" id="btnNavHskCenter" aria-expanded="false" onclick="if(typeof toggleSidebarCategory==='function')toggleSidebarCategory('subcatHskCenter'); window.OcaExternalExamStaff.openHskCenter('history');" title="ศูนย์สอบ HSK / YCT">`,
      `<i class="fa-solid fa-file-signature" aria-hidden="true"></i>`,
      `<span id="lblMenuHskCenter">ศูนย์สอบ HSK / YCT</span>`,
      `<span id="badgeNavHskCenter" class="oca-cat-badge" style="display:none; background:#f59e0b; color:#0f172a; font-weight:800; font-size:11px; padding:1px 7px; border-radius:999px; white-space:nowrap; flex-shrink:0;">0</span>`,
      `<i class="fa-solid fa-chevron-down oca-cat-chevron"></i>`,
      `</button>`,
      `<div class="oca-cat-submenu" id="subcatHskCenter"><div class="oca-tree-rail">`,
      `<button type="button" class="oca-sub-item-btn" id="btnSubHskHistory" onclick="window.OcaExternalExamStaff.openHskCenter('history')">${svgHist}<span>1. รายชื่อ &amp; ประวัติรายเดือน/ปี</span></button>`,
      `<button type="button" class="oca-sub-item-btn" id="btnSubHskSlips" onclick="window.OcaExternalExamStaff.openHskCenter('slips')">${svgSlips}<span>2. ตรวจสลิปสอบ HSK/YCT</span><span id="badgeSubHskSlips" class="oca-cat-badge" style="display:none; margin-left:auto; background:#f59e0b; color:#0f172a; font-weight:800; font-size:11px; padding:1px 6px; border-radius:999px;">0</span></button>`,
      `<button type="button" class="oca-sub-item-btn" id="btnSubHskShipping" onclick="window.OcaExternalExamStaff.openHskCenter('shipping')">${svgShip}<span>6. จัดส่งผลสอบ HSK/YCT</span><span id="badgeSubHskShipping" class="oca-cat-badge" style="display:none; margin-left:auto; background:#0284c7; color:#FFFFFF; font-weight:800; font-size:11px; padding:1px 6px; border-radius:999px;">0</span></button>`,
      `</div></div>`
    ].join('');
    leaveLi.parentNode.insertBefore(li, leaveLi.nextSibling);
    reparentHskSubmenus();
  }

  function applyHskCenterVisibility() {
    registerHskCenterPermission();
    ensureHskCenterSidebarButton();
    const grp = document.getElementById('liNavHskCenterGroup');
    const btn = document.getElementById('btnNavHskCenter');
    if (!btn) return;
    const allowed = typeof global.hasUserPermission === 'function'
      ? (global.hasUserPermission('hsk-center') || global.hasUserPermission('courses:exams') || global.hasUserPermission('report:exam-reg'))
      : false;
    btn.style.display = allowed ? '' : 'none';
    if (grp) grp.style.display = allowed ? '' : 'none';
    const subcat = document.getElementById('subcatHskCenter');
    if (allowed && subcat) {
      subcat.style.display = '';
      Array.from(subcat.querySelectorAll('.oca-sub-item-btn')).forEach((b) => { b.style.display = ''; });
    }
    if (!allowed) {
      const panel = document.getElementById('tabHskCenter');
      if (panel) panel.style.display = 'none';
    }
  }

  function ensureHskCenterView() {
    let sec = document.getElementById('tabHskCenter');
    if (sec) return sec;
    const host = document.getElementById('tabReport') || document.getElementById('tabFinancial');
    const parent = host ? host.parentNode : null;
    if (!parent) return null;
    sec = document.createElement('section');
    sec.id = 'tabHskCenter';
    sec.className = 'oca-view-tab';
    sec.style.cssText = 'display:none; padding:16px;';
    sec.innerHTML = [
      '<div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; margin-bottom:14px;">',
      '<div><h2 style="margin:0; font-size:20px; font-weight:800; color:var(--text-main);"><i class="fa-solid fa-file-signature" style="color:#1D4ED8;"></i> ศูนย์สอบ HSK / YCT</h2><div style="font-size:12.5px; color:var(--text-muted);">แยกข้อมูลผู้สมัครสอบรายเดือน/รายปี (รหัส H/I/Y รีเซ็ต 0001 ทุกเดือน)</div></div>',
      '<div style="display:flex; gap:8px; flex-wrap:wrap;">',
      '<button type="button" id="btnHskHeaderCsv" class="oca-btn-primary oca-btn-std-csv" style="padding:7px 14px; font-size:12.5px; background:#047857; color:#FFFFFF !important;" onclick="window.OcaExternalExamStaff.exportHskCenterCsv()"><i class="fa-solid fa-file-csv"></i> ส่งออก CSV (Excel)</button>',
      '</div></div>',
      '<div id="hskPanelHistory" style="background:var(--bg-card,#fff); border:1px solid #CBD5E1; border-radius:14px; padding:14px;">',
      '<div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center; margin-bottom:12px;">',
      '<select id="selHskCenterYear" class="oca-input" style="width:auto; min-width:145px; font-weight:700;" onchange="window.OcaExternalExamStaff.renderHskCenterHistory()">' + _buildDynamicYearOptionsHtml() + '</select>',
      '<select id="selHskCenterMonth" class="oca-input" style="width:auto; min-width:130px; font-weight:700;" onchange="window.OcaExternalExamStaff.renderHskCenterHistory()"><option value="ALL">ทุกเดือน</option></select>',
      '<select id="selHskCenterAudience" class="oca-input" style="width:auto; min-width:210px; font-weight:700;" onchange="window.OcaExternalExamStaff.renderHskCenterHistory()"><option value="ALL">รวมทั้งหมด (น.ศ. OCA + บุคคลภายนอก)</option><option value="OCA">เฉพาะนักศึกษาสถาบัน OCA</option><option value="EXT">เฉพาะบุคคลภายนอก</option></select>',
      '<input id="inpHskCenterSearch" class="oca-input" type="text" placeholder="ค้นหาชื่อ / รหัส / เลขบัตร / เบอร์โทร..." style="flex:1; width:auto; min-width:200px;" oninput="window.OcaExternalExamStaff.renderHskCenterHistory()" />',
      '</div>',
      '<div id="boxHskCenterKpis" style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:12px;"></div>',
      '<div class="oca-table-scroll-container oca-custom-scrollbar" style="max-height:540px; overflow:auto;"><table style="width:100%; border-collapse:collapse; font-size:12.5px;"><thead><tr><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;white-space:nowrap;">#</th><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;white-space:nowrap;">ปี/เทอม</th><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;white-space:nowrap;">ประเภท / รหัส</th><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;">ข้อมูลผู้สมัคร (ครบ 7 หัวข้อ &amp; วันเกิด YYYY-MM-DD)</th><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;white-space:nowrap;">ระดับสอบ</th><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;white-space:nowrap;text-align:right;">ยอดเงิน</th><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;white-space:nowrap;text-align:center;">จัดการ</th></tr></thead><tbody id="tbodyHskCenterHistory"></tbody></table></div>',
      '</div>',
      '<div id="hskPanelSlips" style="display:none; background:var(--bg-card,#fff); border:1px solid #CBD5E1; border-radius:14px; padding:14px;"><div id="boxHskCenterSlips"><div style="padding:18px; text-align:center; color:#64748B;"><i class="fa-solid fa-spinner fa-spin"></i> กำลังโหลดรายการสลิป HSK / YCT...</div></div></div>',
      '<div id="hskPanelShipping" style="display:none; background:var(--bg-card,#fff); border:1px solid #CBD5E1; border-radius:14px; padding:14px;">',
      '<div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center; justify-content:space-between; margin-bottom:12px;">',
      '<div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">',
      '<select id="selHskShipYear" class="oca-input" style="width:auto; min-width:135px; font-weight:700;" onchange="window.OcaExternalExamStaff.renderHskResultShippingTable()">' + _buildDynamicYearOptionsHtml() + '</select>',
      '<select id="selHskShipMonth" class="oca-input" style="width:auto; min-width:125px; font-weight:700;" onchange="window.OcaExternalExamStaff.renderHskResultShippingTable()"><option value="ALL">ทุกเดือน</option></select>',
      '<select id="selHskShipStatus" class="oca-input" style="width:auto; min-width:160px; font-weight:700;" onchange="window.OcaExternalExamStaff.renderHskResultShippingTable()"><option value="PENDING_PRINT">รอพิมพ์ใบปะหน้า</option><option value="PRINTED">พิมพ์ใบปะหน้าแล้ว</option><option value="SHIPPED">จัดส่งแล้ว</option><option value="ALL">แสดงทั้งหมด</option></select>',
      '<input id="inpHskShipSearch" class="oca-input" type="text" placeholder="ค้นหาเลขใบเสร็จ / ชื่อ / รหัส..." style="flex:1; width:auto; min-width:180px;" oninput="window.OcaExternalExamStaff.renderHskResultShippingTable()" />',
      '</div>',
      '<div style="display:flex; gap:8px; flex-wrap:wrap;">',
      '<button type="button" class="oca-btn-std-csv" style="padding:7px 14px; font-size:12.5px; border-radius:8px; cursor:pointer;" onclick="window.OcaExternalExamStaff.exportHskShippingCsv()"><i class="fa-solid fa-file-csv"></i> ส่งออก CSV (Excel)</button>',
      '<button type="button" class="oca-btn-print" style="padding:7px 12px; font-size:12.5px;" onclick="window.OcaExternalExamStaff.printHskShippingLabels()"><i class="fa-solid fa-print"></i> พิมพ์ใบปะหน้า (A4 8 ใบ/แผ่น)</button>',
      '<button type="button" class="oca-btn-primary" style="padding:7px 14px; font-size:12.5px; background:#0369A1; color:#FFFFFF !important;" onclick="window.OcaExternalExamStaff.markHskShippingDispatched()"><i class="fa-solid fa-truck-fast"></i> ยืนยันจัดส่งแล้ว</button>',
      '</div></div>',
      '<div class="oca-table-scroll-container oca-custom-scrollbar" style="max-height:520px; overflow:auto;"><table style="width:100%; border-collapse:collapse; font-size:12.5px;"><thead><tr><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;width:36px;"><input type="checkbox" id="chkHskShipAll" onchange="window.OcaExternalExamStaff.toggleAllHskShipCheckboxes(this.checked)" aria-label="เลือกทั้งหมด" /></th><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;white-space:nowrap;">เลขใบเสร็จ</th><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;white-space:nowrap;">ประเภท / รหัส</th><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;">ผู้รับ &amp; เบอร์โทร</th><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;">รายการสอบ HSK/YCT</th><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;">ที่อยู่จัดส่งผลสอบ</th><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;white-space:nowrap;">สถานะ</th></tr></thead><tbody id="tbodyHskResultShipping"></tbody></table></div>',
      '</div>'
    ].join('');
    parent.appendChild(sec);
    if (typeof window.ocaStandardizeActionButtons === 'function') window.ocaStandardizeActionButtons(sec);
    return sec;
  }

  let _hskCenterAllItems = [];

  function syncHskSidebarActiveState(activeSubBtnId, isHskOwned) {
    if (isHskOwned) {
      document.querySelectorAll('.oca-sub-item-btn').forEach((b) => { b.classList.remove('active'); });
      document.querySelectorAll('.oca-menu-item-btn').forEach((b) => { b.classList.remove('active'); });
      document.getElementById('btnNavReport')?.classList.remove('active');
      document.getElementById('btnNavCourses')?.classList.remove('active');
      document.getElementById('btnNavHskCenter')?.classList.add('active');
      if (activeSubBtnId) document.getElementById(activeSubBtnId)?.classList.add('active');
    } else {
      document.getElementById('btnNavHskCenter')?.classList.remove('active');
      document.querySelectorAll('#subcatHskCenter .oca-sub-item-btn').forEach((b) => { b.classList.remove('active'); });
    }
  }

  function switchHskCenterTab(tab) {
    const target = tab === 'slips' ? 'slips' : (tab === 'shipping' ? 'shipping' : 'history');
    const map = { history: 'hskPanelHistory', slips: 'hskPanelSlips', shipping: 'hskPanelShipping' };
    Object.keys(map).forEach((k) => {
      const p = document.getElementById(map[k]);
      if (p) p.style.display = k === target ? 'block' : 'none';
    });
    const subId = target === 'slips' ? 'btnSubHskSlips' : (target === 'shipping' ? 'btnSubHskShipping' : 'btnSubHskHistory');
    syncHskSidebarActiveState(subId, true);
    const hdrCsv = document.getElementById('btnHskHeaderCsv');
    if (hdrCsv) hdrCsv.style.setProperty('display', target === 'history' ? 'inline-flex' : 'none', 'important');
    if (target === 'shipping') loadHskResultShippingData();
  }

  function buildSlipContactRowHtml(phone, lineId, email) {
    const cleanPhone = String(phone || '').replace(/[^0-9]/g, '');
    const safePhone = esc(phone || '');
    const safeLine = esc(lineId || '');
    const safeEmail = esc(email || '');
    const parts = [];
    if (cleanPhone) {
      parts.push(`<span><i class="fa-solid fa-phone" style="color:#047857;margin-right:3px;"></i><a href="tel:${cleanPhone}" style="color:#047857;font-weight:700;text-decoration:underline;">${safePhone}</a></span>`);
    }
    if (lineId && lineId !== '-') {
      parts.push(`<span><i class="fa-brands fa-line" style="color:#16A34A;margin-right:3px;"></i><a href="https://line.me/R/ti/p/~${encodeURIComponent(String(lineId))}" target="_blank" rel="noopener noreferrer" style="color:#15803D;font-weight:700;text-decoration:underline;">${safeLine}</a></span>`);
    }
    if (email && email !== '-' && String(email).includes('@')) {
      parts.push(`<span><i class="fa-regular fa-envelope" style="color:#0369A1;margin-right:3px;"></i><a href="mailto:${safeEmail}" style="color:#0369A1;font-weight:700;text-decoration:underline;">${safeEmail}</a></span>`);
    }
    return parts.length ? `<div style="display:flex;flex-wrap:wrap;gap:10px;font-size:11.5px;margin-top:4px;color:#334155;">${parts.join('')}</div>` : '';
  }

  function showSlipHoverPopover(anchorEl, imgUrl, title) {
    if (!imgUrl || !anchorEl) return;
    let pop = document.getElementById('ocaHskSlipHoverPopover');
    if (!pop) {
      pop = document.createElement('div');
      pop.id = 'ocaHskSlipHoverPopover';
      pop.style.cssText = 'position:fixed;z-index:99998;pointer-events:none;background:#FFFFFF;color:#0F172A;border:2px solid #047857;border-radius:14px;box-shadow:0 20px 45px rgba(15,23,42,0.32);padding:10px;width:300px;max-width:90vw;transition:opacity 0.12s ease;opacity:0;display:none;';
      document.body.appendChild(pop);
    }
    pop.innerHTML = `<div style="font-size:12px;font-weight:800;color:#065F46;margin-bottom:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"><i class="fa-solid fa-magnifying-glass-plus" style="margin-right:5px;"></i>${esc(title || 'ตัวอย่างสลิป')}</div><img src="${esc(imgUrl)}" alt="Slip Preview" style="width:100%;max-height:380px;object-fit:contain;border-radius:8px;border:1px solid #CBD5E1;background:#F8FAFC;display:block;" />`;
    pop.style.display = 'block';
    const rect = anchorEl.getBoundingClientRect();
    const popW = 300;
    const popH = Math.min(430, Math.max(260, window.innerHeight - 32));
    let left = rect.right + 12;
    if (left + popW > window.innerWidth - 12) left = rect.left - popW - 12;
    if (left < 12) left = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left + (rect.width - popW) / 2));
    let top = rect.top - 10;
    if (top + popH > window.innerHeight - 12) top = Math.max(12, window.innerHeight - popH - 12);
    if (top < 12) top = 12;
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
    pop.style.opacity = '1';
  }

  function hideSlipHoverPopover() {
    const pop = document.getElementById('ocaHskSlipHoverPopover');
    if (pop) {
      pop.style.opacity = '0';
      pop.style.display = 'none';
    }
  }

  async function previewExternalHskSlip(refCodeOrUrl, targetIdOverride) {
    const raw = String(refCodeOrUrl || '').trim();
    if (!raw) return;
    let url = raw;
    let targetId = String(targetIdOverride || '').trim();
    if (!/^https?:\/\//i.test(raw) && !raw.startsWith('data:')) {
      const row = _extRowsCache.find((r) => String(r && r.ref_code || '').trim().toUpperCase() === raw.toUpperCase());
      if (row && !targetId) targetId = String(row.ref_code || '').trim();
      const slipVal = row ? String(row.slip_url || '').trim() : raw;
      if (!slipVal) {
        if (typeof global.showToast === 'function') global.showToast('ไม่พบรูปสลิป', raw, 'warning');
        return;
      }
      if (typeof global.resolvePrivateSlipUrl === 'function') {
        url = await global.resolvePrivateSlipUrl(slipVal).catch(() => slipVal);
      } else {
        url = slipVal;
      }
    }
    const extras = (targetId && typeof global.ocaFetchPendingExtraSlips === 'function')
      ? await global.ocaFetchPendingExtraSlips(targetId).catch(() => [])
      : [];
    const allSlips = [{ idx: 1, url, label: 'สลิปใบที่ 1 (หลัก)' }].concat(extras.map((x, i) => ({ idx: x.idx || (i + 2), url: x.url, label: `สลิปใบที่ ${x.idx || (i + 2)} (โอนเพิ่ม)` })));
    let modal = document.getElementById('modalPreviewHskSlip');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modalPreviewHskSlip';
      modal.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(2,6,23,0.82);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;';
      modal.onclick = (ev) => { if (ev.target === modal) modal.style.display = 'none'; };
      document.body.appendChild(modal);
    }
    modal.innerHTML = `<div style="background:#FFFFFF;border-radius:14px;max-width:${allSlips.length > 1 ? '760px' : '480px'};width:100%;padding:14px;box-shadow:0 20px 50px rgba(0,0,0,0.55);"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><strong style="color:#0F172A;font-size:14.5px;"><i class="fa-solid fa-receipt" style="color:#047857;margin-right:6px;"></i>รูปสลิปโอนเงิน HSK / YCT (${allSlips.length} ใบ)</strong><button type="button" onclick="document.getElementById('modalPreviewHskSlip').style.display='none'" style="background:none;border:none;font-size:18px;cursor:pointer;color:#475569;">✕</button></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;max-height:72vh;overflow:auto;">${allSlips.map((s) => `<div style="text-align:center;border:1px solid #CBD5E1;border-radius:10px;padding:8px;background:#F8FAFC;"><div style="font-size:12px;font-weight:800;color:#0F172A;margin-bottom:6px;">${esc(s.label)}</div><img src="${esc(s.url)}" alt="${esc(s.label)}" style="max-width:100%;max-height:56vh;border-radius:8px;border:1px solid #CBD5E1;object-fit:contain;"></div>`).join('')}</div></div>`;
    modal.style.display = 'flex';
  }

  function openExternalHskRejectModal(refCode) {
    const cleanRef = String(refCode || '').trim().toUpperCase();
    const row = _extRowsCache.find((r) => String(r && r.ref_code || '').trim().toUpperCase() === cleanRef);
    if (!row) return;
    let modal = document.getElementById('modalRejectExtHskSlip');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modalRejectExtHskSlip';
      modal.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(2,6,23,0.78);backdrop-filter:blur(4px);display:none;align-items:center;justify-content:center;padding:16px;';
      document.body.appendChild(modal);
    }
    modal.innerHTML = `<div style="background:#FFFFFF;border:1.5px solid #EF4444;border-radius:16px;max-width:500px;width:100%;padding:20px;color:#0F172A;box-shadow:0 20px 50px rgba(0,0,0,0.6);">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:10px;margin-bottom:12px;">
        <div style="font-size:15.5px;font-weight:800;color:#B91C1C;"><i class="fa-solid fa-circle-xmark"></i> ปฏิเสธสลิป HSK บุคคลภายนอก [${esc(cleanRef)}]</div>
        <button type="button" onclick="document.getElementById('modalRejectExtHskSlip').style.display='none'" style="background:none;border:none;font-size:18px;cursor:pointer;color:#64748B;">✕</button>
      </div>
      <div style="background:#F8FAFC;border:1px solid #CBD5E1;border-radius:10px;padding:10px 12px;margin-bottom:12px;">
        <div style="font-size:12px;font-weight:800;color:#92400E;margin-bottom:4px;">ข้อมูลติดต่อกลับเพื่อแจ้งแก้ไขสลิป</div>
        <div style="font-size:13.5px;font-weight:700;">${esc(row.full_name_th || '')} ${row.full_name_en ? '(' + esc(row.full_name_en) + ')' : ''}</div>
        ${buildSlipContactRowHtml(row.phone_number, row.line_id, row.email)}
      </div>
      <div style="margin-bottom:14px;">
        <label for="selExtRejectReason" style="display:block;font-size:12.5px;font-weight:700;margin-bottom:6px;">เหตุผลการปฏิเสธสลิป *</label>
        <select id="selExtRejectReason" class="oca-input" style="width:100%;margin-bottom:8px;" onchange="if(this.value!=='อื่นๆ'){document.getElementById('txtExtRejectNote').value=this.value;}else{document.getElementById('txtExtRejectNote').value='';document.getElementById('txtExtRejectNote').focus();}">
          <option value="ยอดเงินไม่ถูกต้อง">ยอดเงินไม่ถูกต้อง</option>
          <option value="สลิปไม่ชัดเจน">สลิปไม่ชัดเจน / อ่านข้อมูลไม่ได้</option>
          <option value="สลิปซ้ำ/ปลอม">สลิปซ้ำ / ไม่พบรายการโอนจริง</option>
          <option value="อื่นๆ">อื่นๆ (ระบุเพิ่มเติมด้านล่าง)</option>
        </select>
        <textarea id="txtExtRejectNote" class="oca-input" rows="2" style="width:100%;resize:vertical;">ยอดเงินไม่ถูกต้อง</textarea>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="oca-btn-secondary" onclick="document.getElementById('modalRejectExtHskSlip').style.display='none'">ยกเลิก</button>
        <button type="button" class="oca-btn-primary" style="background:#DC2626;" onclick="window.OcaExternalExamStaff.confirmExternalHskReject('${esc(cleanRef)}')">ยืนยันปฏิเสธสลิป</button>
      </div>
    </div>`;
    modal.style.display = 'flex';
  }

  async function confirmExternalHskReject(refCode) {
    const note = (document.getElementById('txtExtRejectNote')?.value || '').trim();
    const sel = document.getElementById('selExtRejectReason')?.value || '';
    const reason = note || sel || 'สลิปไม่ถูกต้อง กรุณาติดต่อเจ้าหน้าที่';
    const modal = document.getElementById('modalRejectExtHskSlip');
    if (modal) modal.style.display = 'none';
    await decideExternalHskSlip(refCode, 'REJECT', reason);
  }

  async function decideExternalHskSlip(refCode, decision, rejectReason) {
    if (typeof _supabase === 'undefined' || !_supabase || !refCode) return;
    const cleanRef = String(refCode).trim().toUpperCase();
    if (_busyRefCodes.has(cleanRef)) return;
    const isApprove = decision === 'APPROVE';
    const nextStatus = isApprove ? 'APPROVED' : 'REJECTED';
    let lockedToApproving = false;
    _busyRefCodes.add(cleanRef);
    try {
      let issuedReceiptNo = null;
      let assignedCodes = [];
      let assignedMonth = '';
      if (isApprove) {
        let preRow = _extRowsCache.find((r) => String(r && r.ref_code || '').trim().toUpperCase() === cleanRef) || null;
        if (!preRow) {
          const { data: preFetched, error: preErr } = await _supabase.from('hsk_external_registrations').select('*').eq('ref_code', cleanRef).maybeSingle();
          if (preErr) throw preErr;
          preRow = preFetched || null;
        }
        if (!preRow) throw new Error('ไม่พบข้อมูลใบสมัครสอบภายนอก ' + cleanRef);
        const preGuardInfo = {
          studentId: cleanRef,
          slipRef: preRow.slip_ref || '',
          slipSha256: preRow.slip_sha256 || '',
          slipDhash: '',
          course: 'HSK'
        };
        if (global.OcaSlipGuard && typeof global.OcaSlipGuard.assertStaffApproveSlipAllowed === 'function') {
          await global.OcaSlipGuard.assertStaffApproveSlipAllowed(_supabase, preGuardInfo, cleanRef);
        }
        const { data: lockRow, error: lockErr } = await _supabase
          .from('hsk_external_registrations')
          .update({ status: 'APPROVING', updated_at: new Date().toISOString() })
          .eq('ref_code', cleanRef)
          .eq('status', 'PENDING')
          .select('ref_code')
          .maybeSingle();
        if (lockErr) throw lockErr;
        if (!lockRow) throw new Error('รายการนี้กำลังดำเนินการหรืออนุมัติไปแล้วโดยเจ้าหน้าที่ท่านอื่น');
        lockedToApproving = true;
        const row = preRow;
        const slipGuardInfo = preGuardInfo;
        const eList = Array.isArray(row.exam_items) ? row.exam_items : [];
        assignedMonth = row.exam_month || '';
        if (!assignedMonth && eList.length > 0) {
          const exKey = String((eList[0] && (eList[0].key || eList[0].code)) || '').replace(/^exam_cfg:/, '');
          if (exKey) {
            const { data: emRow } = await _supabase.from('fee_settings').select('name, start_date, end_date').eq('key', 'exam_meta:' + exKey).maybeSingle();
            const dMatch = String((emRow && (emRow.name || emRow.start_date)) || '').match(/(\d{4}-\d{2})/);
            if (dMatch) assignedMonth = dMatch[1];
          }
        }
        if (!assignedMonth) assignedMonth = deriveExamMonthKey(row.created_at || '');
        assignedCodes = Array.isArray(row.exam_reg_codes) && row.exam_reg_codes.length > 0
          ? row.exam_reg_codes.map((c) => String(c || '').trim().toUpperCase()).filter(Boolean)
          : await assignHskExamRegCodes(eList.length ? eList : 'HSK 1', assignedMonth);
        issuedReceiptNo = row.receipt_no || null;
        if (!issuedReceiptNo && typeof global.callGasApi === 'function') {
          const examLabel = eList.length > 0
            ? 'ค่าสมัครสอบ HSK/YCT (' + eList.map((ex) => {
                const raw = String(ex && (ex.name || ex.level) || 'HSK/YCT').trim();
                return raw.includes('|') ? raw.split('|').slice(1, 3).map((s) => s.trim()).filter(Boolean).join(' ') : raw;
              }).join(', ') + ')'
            : 'ค่าสมัครสอบ HSK/YCT (บุคคลภายนอก)';
          const amt = Number(row.total_amount || 0);
          const shipFee = Number(row.result_shipping_fee || 0);
          const deliv = String(row.result_delivery_method || 'รับเอง') === 'จัดส่งผลสอบ' ? 'จัดส่งผลสอบ' : 'รับเอง';
          const baseAmt = Math.max(0, amt - shipFee);
          const noteParts = [];
          if (deliv === 'จัดส่งผลสอบ') noteParts.push(`[HSK_SHIPPING:จัดส่งผลสอบ|฿${shipFee}]`);
          if (assignedCodes.length > 0) noteParts.push(`[HSK_CODE:${assignedCodes.join(',')}]`);
          const rcRes = await global.callGasApi('saveReceipt', {
            type: 'exam',
            receipt_type: 'exam',
            studentId: cleanRef,
            buyerId: cleanRef,
            buyerName: row.full_name_th || row.full_name_en || cleanRef,
            fullName: row.full_name_th || row.full_name_en || cleanRef,
            citizenId: row.citizen_id || row.passport_no || '',
            phone: row.phone_number || '',
            email: row.email || '',
            address: row.shipping_address || '',
            yearBE: Number(row.year_be) || _getDefaultActiveYear(),
            term: Number(row.term) || 1,
            itemCode: 'EXAM-HSK',
            itemName: examLabel.slice(0, 180),
            baseAmount: baseAmt,
            shippingFee: shipFee,
            grandTotal: amt,
            paymentMethod: 'โอนเงิน',
            paymentRef: row.slip_ref || '',
            materialType: 'ไม่มี',
            deliveryMethod: deliv,
            learningMode: '-',
            editNotes: noteParts.join(' '),
            extHsk: true,
            sendEmail: false
          }, 'POST');
          issuedReceiptNo = (rcRes && (rcRes.receiptNo || rcRes.receipt_no || (rcRes.data && rcRes.data.receipt_no))) || null;
          if (!issuedReceiptNo) throw new Error((rcRes && rcRes.message) || 'ไม่สามารถออกเลขใบเสร็จรับเงิน HSK ได้');
        }
        if (issuedReceiptNo && typeof global.ocaTransferPendingSlipsToReceipt === 'function') {
          await global.ocaTransferPendingSlipsToReceipt(cleanRef, issuedReceiptNo, row.slip_url || '', Number(row.total_amount || 0), 'HSK_EXT_VERIFIED');
        }
        if (issuedReceiptNo && typeof global.ocaLockApprovedSlipGuard === 'function') {
          await global.ocaLockApprovedSlipGuard(slipGuardInfo, cleanRef, issuedReceiptNo, Number(row.total_amount || 0));
        }
      } else {
        let rejRow = _extRowsCache.find((r) => String(r && r.ref_code || '').trim().toUpperCase() === cleanRef) || null;
        if (!rejRow) {
          const { data: rFetched, error: rfErr } = await _supabase.from('hsk_external_registrations').select('ref_code, slip_ref, slip_sha256, total_amount').eq('ref_code', cleanRef).maybeSingle();
          if (rfErr) console.warn('[decideExternalHskSlip] reject row fetch warn:', rfErr.message);
          rejRow = rFetched || null;
        }
        if (global.OcaSlipGuard && typeof global.OcaSlipGuard.releasePendingSlipReservation === 'function') {
          await global.OcaSlipGuard.releasePendingSlipReservation(_supabase, cleanRef);
        }
        const isFraudReject = /ซ้ำ|ปลอม|duplicate|fake/i.test(String(rejectReason || ''));
        if (isFraudReject && rejRow && (rejRow.slip_ref || rejRow.slip_sha256) && global.OcaSlipGuard && typeof global.OcaSlipGuard.blacklistRejectedSlip === 'function') {
          await global.OcaSlipGuard.blacklistRejectedSlip(_supabase, {
            studentId: cleanRef,
            slipRef: rejRow.slip_ref || '',
            slipSha256: rejRow.slip_sha256 || '',
            course: 'HSK'
          }, cleanRef, rejectReason);
        }
      }
      const updPayload = { status: nextStatus, updated_at: new Date().toISOString() };
      if (issuedReceiptNo) updPayload.receipt_no = issuedReceiptNo;
      if (isApprove && assignedCodes.length > 0) updPayload.exam_reg_codes = assignedCodes;
      if (isApprove && assignedMonth) updPayload.exam_month = assignedMonth;
      if (!isApprove && rejectReason) updPayload.reject_reason = String(rejectReason).slice(0, 500);
      const { error } = await _supabase
        .from('hsk_external_registrations')
        .update(updPayload)
        .eq('ref_code', cleanRef);
      if (error) throw error;
      lockedToApproving = false;
      const { error: cleanPendErr } = await _supabase.from('fee_settings').delete().like('key', 'pending_slip%:' + cleanRef);
      if (cleanPendErr) console.warn('[decideExternalHskSlip] cleanup pending_slip warn:', cleanPendErr.message);
      global.broadcastOcaDataSync?.('fee_settings', 'UPDATE', { key: 'exam_hsk_slip:' + cleanRef });
      if (typeof global.showToast === 'function') {
        global.showToast(
          isApprove ? (issuedReceiptNo ? `อนุมัติ & ออกใบเสร็จ ${issuedReceiptNo} แล้ว` : 'อนุมัติสลิป HSK แล้ว') : 'ปฏิเสธสลิป HSK แล้ว',
          cleanRef,
          isApprove ? '✓' : '!'
        );
      }
      await loadHskCenterData();
      if (isApprove && issuedReceiptNo && typeof global.openReceiptDetailViewer === 'function') {
        global.openReceiptDetailViewer(issuedReceiptNo, 'receipt');
      }
    } catch (err) {
      if (lockedToApproving) {
        try {
          const { error: rbErr } = await _supabase.from('hsk_external_registrations').update({ status: 'PENDING', updated_at: new Date().toISOString() }).eq('ref_code', cleanRef).eq('status', 'APPROVING');
          if (rbErr) console.warn('[decideExternalHskSlip] rollback warn:', rbErr.message);
        } catch (_) {}
      }
      if (typeof global.showToast === 'function') global.showToast('ดำเนินการไม่สำเร็จ', (err && err.message) || String(err), 'error');
    } finally {
      _busyRefCodes.delete(cleanRef);
    }
  }

  function getHskCenterFilteredRows() {
    const y = document.getElementById('selHskCenterYear')?.value || 'ALL';
    const m = document.getElementById('selHskCenterMonth')?.value || 'ALL';
    const aud = document.getElementById('selHskCenterAudience')?.value || 'ALL';
    const q = String(document.getElementById('inpHskCenterSearch')?.value || '').trim().toLowerCase();
    return filterByYearAndAudience(_hskCenterAllItems, y, aud).filter((it) => {
      if (m && m !== 'ALL' && String(it.examMonth || '') !== m) return false;
      if (!q) return true;
      const codeStr = Array.isArray(it.examRegCodes) ? it.examRegCodes.join(' ') : String(it.examRegCode || '');
      return `${it.studentId} ${codeStr} ${it.studentName} ${it.idNo} ${it.phone} ${it.email} ${it.level}`.toLowerCase().includes(q);
    });
  }

  function _formatExamLevelClean(raw) {
    const s = String(raw || '').replace(/\s*\+\s*HSKK[0-9A-Za-z]*/gi, '').trim();
    if (!s) return '-';
    if (s.includes('|')) {
      const p = s.split('|').map((x) => x.trim());
      const lvl = p[1] || p[0] || '';
      const fmt = p[2] || '';
      const tm = p[3] || '';
      const rm = p[4] || '';
      return [lvl + (fmt ? ` (${fmt})` : ''), tm, rm ? `ห้อง ${rm}` : ''].filter(Boolean).join(' • ');
    }
    return s;
  }

  let _hskFilteredCache = [];
  let _hskAppPopTimer = null;

  function hideApplicantHoverPopover() {
    if (_hskAppPopTimer) clearTimeout(_hskAppPopTimer);
    _hskAppPopTimer = setTimeout(() => {
      const pop = document.getElementById('ocaHskApplicantPopover');
      if (pop) pop.style.display = 'none';
    }, 180);
  }

  async function showApplicantHoverPopover(anchorEl, idx) {
    const it = _hskFilteredCache[idx];
    if (!it || !anchorEl) return;
    if (_hskAppPopTimer) { clearTimeout(_hskAppPopTimer); _hskAppPopTimer = null; }
    let pop = document.getElementById('ocaHskApplicantPopover');
    if (!pop) {
      pop = document.createElement('div');
      pop.id = 'ocaHskApplicantPopover';
      pop.style.cssText = 'position:fixed;z-index:99998;display:none;width:360px;max-width:92vw;background:#FFFFFF;color:#0F172A;border:1.5px solid #CBD5E1;border-radius:14px;padding:12px 14px;box-shadow:0 18px 42px rgba(15,23,42,0.24);font-size:12px;line-height:1.45;';
      pop.addEventListener('mouseenter', () => { if (_hskAppPopTimer) { clearTimeout(_hskAppPopTimer); _hskAppPopTimer = null; } });
      pop.addEventListener('mouseleave', () => { pop.style.display = 'none'; });
      document.body.appendChild(pop);
    }
    const avatarUrl = it.isExternal && it.photoPath ? await resolvePublicPhotoUrl(it.photoPath, 'student-photos') : (it.photoUrl || '');
    const imgHtml = avatarUrl
      ? `<img src="${esc(avatarUrl)}" alt="Photo" style="width:62px;height:78px;object-fit:cover;border-radius:8px;border:1px solid #CBD5E1;flex-shrink:0;background:#F8FAFC;">`
      : '<div style="width:62px;height:78px;border-radius:8px;border:1px dashed #CBD5E1;background:#F8FAFC;display:flex;align-items:center;justify-content:center;color:#94A3B8;flex-shrink:0;"><i class="fa-solid fa-user fa-lg"></i></div>';
    pop.innerHTML = `<div style="display:flex;gap:10px;align-items:flex-start;">
      ${imgHtml}
      <div style="min-width:0;flex:1;">
        <div style="font-weight:800;font-size:13px;color:#0F172A;">${esc(it.fullNameTh || it.studentName)}</div>
        ${it.fullNameEn ? `<div style="font-size:11px;color:#475569;font-weight:700;">${esc(String(it.fullNameEn).toUpperCase())}</div>` : ''}
        <div style="margin-top:4px;display:flex;gap:4px;flex-wrap:wrap;align-items:center;">
          ${it.examRegCode ? formatHskCodeBadgeHtml(it.examRegCode) : ''}
          <span style="font-size:10.5px;font-weight:700;padding:1px 6px;border-radius:999px;background:${it.isExternal ? '#FEF3C7' : '#DCFCE7'};color:${it.isExternal ? '#92400E' : '#166534'};">${esc(it.applicantType)}</span>
        </div>
        <div style="font-size:11px;color:#475569;margin-top:3px;">รหัสอ้างอิง: <strong>${esc(it.studentId)}</strong></div>
      </div>
    </div>
    <div style="margin-top:8px;padding-top:8px;border-top:1px dashed #CBD5E1;display:grid;gap:2px;">
      <div><strong>ระดับสอบ:</strong> ${esc(_formatExamLevelClean(it.level))}</div>
      <div><strong>บัตร/พาสปอร์ต:</strong> ${esc(it.idNo)} • <strong>เกิด:</strong> ${esc(it.dobIso)}</div>
      <div><strong>สัญชาติ:</strong> ${esc(it.nationality)} • <strong>เรียนจีน:</strong> ${esc(it.chineseStudyDuration)}</div>
      <div><strong>ติดต่อ:</strong> ${esc(it.phone)} • LINE: ${esc(it.lineId)}</div>
      <div><strong>อีเมล:</strong> ${esc(it.email)}</div>
      ${it.isExternal ? `<div><strong>รับผลสอบ:</strong> ${esc(it.resultDelivery || 'รับเอง')}${it.shippingAddress ? ` (${esc(it.shippingAddress)})` : ''}</div>` : ''}
      ${it.receiptNo ? `<div><strong>ใบเสร็จ:</strong> ${esc(it.receiptNo)}</div>` : ''}
    </div>
    <div style="margin-top:8px;display:flex;gap:6px;justify-content:flex-end;">
      ${it.studentId ? `<button type="button" onclick="window.ocaViewStudentIdCard && window.ocaViewStudentIdCard('${esc(it.studentId)}')" style="padding:4px 9px;font-size:11px;font-weight:700;border-radius:6px;border:1px solid #0284C7;background:#E0F2FE;color:#0369A1;cursor:pointer;">ดูสำเนาบัตร</button>` : ''}
      <button type="button" class="oca-btn-std-edit" onclick="window.OcaExternalExamStaff.openEditHskApplicantModal(${idx})" style="padding:4px 9px;font-size:11px;font-weight:700;border-radius:6px;cursor:pointer;"><i class="fa-solid fa-pen-to-square"></i> แก้ไข</button>
    </div>`;
    pop.style.display = 'block';
    const rect = anchorEl.getBoundingClientRect();
    const popW = Math.min(360, pop.offsetWidth || 340);
    const popH = pop.offsetHeight || 220;
    let left = Math.max(10, Math.min(window.innerWidth - popW - 10, rect.left));
    let top = rect.bottom + 6;
    if (top + popH > window.innerHeight - 10) top = Math.max(10, rect.top - popH - 6);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }

  let _editingHskIdx = -1;
  function openEditHskApplicantModal(idx) {
    const it = _hskFilteredCache[idx];
    if (!it) return;
    _editingHskIdx = idx;
    let modal = document.getElementById('modalEditHskApplicant');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modalEditHskApplicant';
      modal.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.65);display:flex;align-items:center;justify-content:center;padding:16px;';
      modal.innerHTML = `<div style="background:#FFFFFF;color:#0F172A;border-radius:16px;max-width:600px;width:100%;max-height:92vh;overflow:auto;padding:20px;box-shadow:0 24px 60px rgba(0,0,0,0.35);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="margin:0;font-size:17px;font-weight:800;color:#0F3D2E;"><i class="fa-solid fa-user-pen" style="margin-right:6px;"></i>แก้ไขข้อมูลผู้สมัครสอบ HSK / YCT</h3>
          <button type="button" onclick="document.getElementById('modalEditHskApplicant').style.display='none'" style="border:none;background:transparent;font-size:20px;cursor:pointer;color:#64748B;">&times;</button>
        </div>
        <div id="boxEditHskFields" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;"></div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px;">
          <button type="button" onclick="document.getElementById('modalEditHskApplicant').style.display='none'" style="padding:8px 16px;border-radius:8px;border:1px solid #CBD5E1;background:#F8FAFC;color:#334155;font-weight:700;cursor:pointer;">ยกเลิก</button>
          <button type="button" id="btnSaveEditHskApplicant" class="oca-btn-std-save" onclick="window.OcaExternalExamStaff.saveEditHskApplicant()" style="padding:8px 18px;border-radius:8px;font-weight:800;cursor:pointer;"><i class="fa-solid fa-floppy-disk"></i> บันทึกการแก้ไข</button>
        </div>
      </div>`;
      document.body.appendChild(modal);
    }
    const fld = (id, lbl, val, extra = '') => `<label style="display:block;font-size:12px;font-weight:700;color:#334155;">${lbl}<input id="${id}" type="text" value="${esc(val || '')}" ${extra} style="width:100%;margin-top:3px;padding:7px 10px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;color:#0F172A;box-sizing:border-box;"></label>`;
    const box = document.getElementById('boxEditHskFields');
    box.innerHTML = [
      fld('edHskNameTh', 'ชื่อ-นามสกุล (ภาษาไทย)', it.fullNameTh || it.studentName),
      fld('edHskNameEn', 'ชื่อ-นามสกุล (อังกฤษ — พิมพ์ใหญ่)', String(it.fullNameEn || '').toUpperCase(), 'oninput="this.value=this.value.toUpperCase()"'),
      fld('edHskRegCode', 'รหัสผู้สมัครสอบ (เช่น H30001)', it.examRegCode || ''),
      fld('edHskIdNo', 'เลขบัตรประชาชน / พาสปอร์ต', it.idNo === '-' ? '' : it.idNo),
      fld('edHskDob', 'วันเกิด (YYYY-MM-DD)', it.dobIso === '-' ? '' : it.dobIso, 'placeholder="2000-01-31"'),
      fld('edHskNationality', 'สัญชาติ', it.nationality === '-' ? '' : it.nationality),
      fld('edHskPhone', 'เบอร์โทรศัพท์', it.phone === '-' ? '' : it.phone),
      fld('edHskLine', 'LINE ID', it.lineId === '-' ? '' : it.lineId),
      fld('edHskEmail', 'อีเมล', it.email === '-' ? '' : it.email),
      fld('edHskDuration', 'ระยะเวลาเรียนภาษาจีน', it.chineseStudyDuration === '-' ? '' : it.chineseStudyDuration),
      it.isExternal ? `<label style="display:block;font-size:12px;font-weight:700;color:#334155;">วิธีรับผลสอบ<select id="edHskDelivery" style="width:100%;margin-top:3px;padding:7px 10px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;color:#0F172A;"><option value="รับเอง" ${it.resultDelivery !== 'จัดส่งผลสอบ' ? 'selected' : ''}>รับด้วยตนเอง</option><option value="จัดส่งผลสอบ" ${it.resultDelivery === 'จัดส่งผลสอบ' ? 'selected' : ''}>จัดส่งผลสอบทางไปรษณีย์</option></select></label>` : '',
      it.isExternal ? fld('edHskShipAddr', 'ที่อยู่จัดส่งผลสอบ', it.shippingAddress || '') : ''
    ].join('');
    modal.style.display = 'flex';
  }

  async function saveEditHskApplicant() {
    const it = _hskFilteredCache[_editingHskIdx];
    if (!it || typeof _supabase === 'undefined' || !_supabase) return;
    const g = (id) => String(document.getElementById(id)?.value || '').trim();
    const nameTh = g('edHskNameTh');
    const nameEn = g('edHskNameEn').toUpperCase();
    const regCode = g('edHskRegCode').toUpperCase();
    const idNo = g('edHskIdNo');
    const dob = g('edHskDob');
    const nat = g('edHskNationality');
    const phone = g('edHskPhone');
    const lineId = g('edHskLine');
    const email = g('edHskEmail');
    const duration = g('edHskDuration');
    const btn = document.getElementById('btnSaveEditHskApplicant');
    if (btn) btn.disabled = true;
    try {
      if (it.isExternal) {
        const delivery = g('edHskDelivery') || it.resultDelivery || 'รับเอง';
        const shipAddr = g('edHskShipAddr');
        const upd = {
          full_name_th: nameTh || it.fullNameTh,
          full_name_en: nameEn,
          birth_date: dob || null,
          nationality: nat,
          phone_number: phone,
          line_id: lineId,
          email,
          chinese_study_duration: duration,
          result_delivery_method: delivery,
          shipping_address: shipAddr,
          updated_at: new Date().toISOString()
        };
        if (it.idType === 'passport') upd.passport_no = idNo.toUpperCase();
        else upd.citizen_id = idNo.replace(/\D/g, '');
        if (regCode) {
          const parsedCodes = regCode.split(/[\s,;]+/).map((s) => s.trim().toUpperCase()).filter(Boolean);
          if (parsedCodes.length > 0) upd.exam_reg_codes = parsedCodes;
        }
        const { data: extUpdRows, error } = await _supabase.from('hsk_external_registrations').update(upd).eq('ref_code', it.refCode).select('ref_code');
        if (error) throw error;
        if (!extUpdRows || !extUpdRows.length) throw new Error('ไม่สามารถบันทึกผู้สมัครภายนอกได้ (สิทธิ์หมดอายุหรือไม่พบรายการ)');
        if (it.receiptNo) {
          const { data: rcRow, error: rReadErr } = await _supabase.from('receipts').select('edit_notes').eq('receipt_no', it.receiptNo).maybeSingle();
          if (!rReadErr && rcRow) {
            let nextNotes = String(rcRow.edit_notes || '');
            if (regCode) nextNotes = nextNotes.replace(/\[HSK_CODE:[^\]]*\]/gi, '').trim() + ` [HSK_CODE:${regCode}]`;
            const { data: rUpdRows, error: rUpdErr } = await _supabase.from('receipts').update({ buyer_name: nameTh || it.fullNameTh, edit_notes: nextNotes.trim() }).eq('receipt_no', it.receiptNo).select('receipt_no');
            if (rUpdErr) console.warn('[saveEditHskApplicant] receipt sync warn:', rUpdErr.message);
            else if (!rUpdRows || !rUpdRows.length) console.warn('[saveEditHskApplicant] receipt sync matched 0 rows:', it.receiptNo);
          }
        }
      } else {
        const stUpd = { full_name: nameTh || it.fullNameTh, birth_date: dob || null, nationality: nat, phone_number: phone, line_id: lineId, email };
        if (/^[A-Za-z]/.test(idNo)) stUpd.passport_no = idNo.toUpperCase();
        else if (idNo) stUpd.citizen_id = idNo.replace(/\D/g, '');
        const { data: stUpdRows, error: stErr } = await _supabase.from('students').update(stUpd).eq('student_id', it.studentId).select('student_id');
        if (stErr) throw stErr;
        if (!stUpdRows || !stUpdRows.length) throw new Error('ไม่สามารถบันทึกประวัตินักศึกษาได้ (สิทธิ์หมดอายุหรือไม่พบรายการ)');
        if (it.receiptNo && regCode) {
          const { data: rcRow, error: rReadErr } = await _supabase.from('receipts').select('edit_notes').eq('receipt_no', it.receiptNo).maybeSingle();
          if (!rReadErr && rcRow) {
            const nextNotes = String(rcRow.edit_notes || '').replace(/\[HSK_CODE:[^\]]*\]/gi, '').trim() + ` [HSK_CODE:${regCode}]`;
            const { data: rUpdRows, error: rUpdErr } = await _supabase.from('receipts').update({ buyer_name: nameTh || it.fullNameTh, edit_notes: nextNotes.trim() }).eq('receipt_no', it.receiptNo).select('receipt_no');
            if (rUpdErr) console.warn('[saveEditHskApplicant] oca receipt sync warn:', rUpdErr.message);
            else if (!rUpdRows || !rUpdRows.length) console.warn('[saveEditHskApplicant] oca receipt sync matched 0 rows:', it.receiptNo);
          }
        }
      }
      const actor = typeof global.getAuditActor === 'function' ? global.getAuditActor() : { username: 'Staff', fullName: 'Staff', role: 'Staff' };
      const { error: audErr } = await _supabase.from('security_audit_logs').insert([{
        action: 'EDIT_HSK_APPLICANT', username: actor.username, full_name: actor.fullName, role: actor.role || 'Staff',
        details: `แก้ไขผู้สมัครสอบ HSK ${it.studentId} (${nameTh}) รหัสสอบ=${regCode || '-'}`, status: 'SUCCESS'
      }]);
      if (audErr) console.warn('[EDIT_HSK_APPLICANT] audit warn:', audErr.message);
      if (typeof global.broadcastOcaDataSync === 'function') global.broadcastOcaDataSync('hsk_external_registrations');
      document.getElementById('modalEditHskApplicant').style.display = 'none';
      if (typeof global.showToast === 'function') global.showToast('บันทึกข้อมูลผู้สมัครสอบแล้ว', `${nameTh} (${regCode || it.studentId})`, 'success');
      await loadHskCenterData();
    } catch (err) {
      if (typeof global.showToast === 'function') global.showToast('บันทึกไม่สำเร็จ', err.message || String(err), 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  let _deletingHskIdx = -1;
  function confirmDeleteHskApplicant(idx) {
    const it = _hskFilteredCache[idx];
    if (!it) return;
    _deletingHskIdx = idx;
    let modal = document.getElementById('modalConfirmDeleteHskApplicant');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modalConfirmDeleteHskApplicant';
      modal.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.7);display:flex;align-items:center;justify-content:center;padding:16px;';
      modal.innerHTML = `<div style="background:#FFFFFF;color:#0F172A;border:2px solid #DC2626;border-radius:16px;max-width:480px;width:100%;padding:20px;box-shadow:0 24px 60px rgba(0,0,0,0.38);">
        <h3 style="margin:0 0 8px;font-size:17px;font-weight:800;color:#B91C1C;"><i class="fa-solid fa-triangle-exclamation" style="margin-right:6px;"></i>ยืนยันการลบข้อมูลผู้สมัครสอบ HSK / YCT</h3>
        <div id="boxDeleteHskSummary" style="font-size:13px;color:#334155;line-height:1.55;background:#FEF2F2;border:1px solid #FECACA;border-radius:10px;padding:12px;margin-bottom:14px;"></div>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button type="button" onclick="document.getElementById('modalConfirmDeleteHskApplicant').style.display='none'" style="padding:8px 16px;border-radius:8px;border:1px solid #CBD5E1;background:#F8FAFC;color:#334155;font-weight:700;cursor:pointer;">ยกเลิก</button>
          <button type="button" id="btnConfirmDeleteHskExec" class="oca-btn-std-danger" onclick="window.OcaExternalExamStaff.executeDeleteHskApplicant()" style="padding:8px 18px;border-radius:8px;font-weight:800;cursor:pointer;"><i class="fa-solid fa-trash-can"></i> ยืนยันลบข้อมูล HSK ทั้งหมด</button>
        </div>
      </div>`;
      document.body.appendChild(modal);
    }
    const listTxt = it.isExternal
      ? `<li>ใบสมัครบุคคลภายนอก <strong>${esc(it.refCode)}</strong></li>${it.receiptNo ? `<li>ใบเสร็จสอบ HSK เลขที่ <strong>${esc(it.receiptNo)}</strong></li>` : ''}<li>สถานะจัดส่งผลสอบ &amp; ไฟล์รูปถ่าย/สำเนาบัตร/สลิปที่เกี่ยวข้อง</li>`
      : `${it.receiptNo ? `<li>${it.receiptType === 'exam' ? 'ยกเลิก (VOID) ใบเสร็จสอบ HSK เลขที่' : 'ถอดรายการสอบ HSK ออกจากใบเสร็จรวมเลขที่'} <strong>${esc(it.receiptNo)}</strong></li>` : ''}<li>สถานะจัดส่งผลสอบ HSK</li><li style="color:#065F46;font-weight:700;">ไม่ลบประวัตินักศึกษาหรือคอร์สเรียนปกติของสถาบัน OCA</li>`;
    document.getElementById('boxDeleteHskSummary').innerHTML = `<div><strong>ผู้สมัคร:</strong> ${esc(it.fullNameTh || it.studentName)}</div><div><strong>ประเภท:</strong> ${esc(it.applicantType)} • <strong>รหัสสอบ:</strong> ${esc(it.examRegCode || '-')}</div><div style="margin-top:8px;font-weight:700;color:#991B1B;">รายการข้อมูล HSK ที่จะถูกลบทั้งหมด:</div><ul style="margin:4px 0 0 18px;padding:0;">${listTxt}</ul>`;
    modal.style.display = 'flex';
  }

  async function executeDeleteHskApplicant() {
    const it = _hskFilteredCache[_deletingHskIdx];
    if (!it || typeof _supabase === 'undefined' || !_supabase) return;
    const btn = document.getElementById('btnConfirmDeleteHskExec');
    if (btn) btn.disabled = true;
    try {
      if (it.isExternal) {
        const { data: delExtRows, error: delExtErr } = await _supabase.from('hsk_external_registrations').delete().eq('ref_code', it.refCode).select('ref_code');
        if (delExtErr) throw delExtErr;
        if (!delExtRows || !delExtRows.length) throw new Error('ไม่สามารถลบใบสมัครภายนอกได้ (สิทธิ์หมดอายุหรือไม่พบรายการ)');
        if (it.receiptNo) {
          const { data: delRcRows, error: delRcErr } = await _supabase.from('receipts').delete().eq('receipt_no', it.receiptNo).eq('receipt_type', 'exam').select('receipt_no');
          if (delRcErr) console.warn('[deleteHskApplicant] receipt delete warn:', delRcErr.message);
          else if (!delRcRows || !delRcRows.length) console.warn('[deleteHskApplicant] receipt delete matched 0 rows:', it.receiptNo);
        }
        const shipKeys = [`hsk_ship_status:${it.refCode}`];
        if (it.receiptNo) shipKeys.push(`hsk_ship_status:${it.receiptNo}`);
        const { error: shErr } = await _supabase.from('fee_settings').delete().in('key', shipKeys);
        if (shErr) console.warn('[deleteHskApplicant] ship status delete warn:', shErr.message);
        const rmPairs = [
          ['student-photos', it.photoPath],
          ['student-id-cards', it.idCardPath],
          ['payment-slips', it.slipPath]
        ];
        for (const [bkt, pth] of rmPairs) {
          if (pth && !String(pth).startsWith('http')) {
            try { const { error: rmErr } = await _supabase.storage.from(bkt).remove([String(pth)]); if (rmErr) console.warn('[deleteHskApplicant] storage rm warn:', rmErr.message); } catch (_) {}
          }
        }
      } else {
        if (it.receiptNo) {
          if (it.receiptType === 'exam') {
            const nextNotes = `${String(it.editNotes || '')} [ยกเลิกใบเสร็จ HSK]`.trim();
            const { data: vRows, error: vErr } = await _supabase.from('receipts').update({ claim_status: 'VOIDED', edit_notes: nextNotes }).eq('receipt_no', it.receiptNo).select('receipt_no');
            if (vErr) throw vErr;
            if (!vRows || !vRows.length) throw new Error('ไม่สามารถยกเลิกใบเสร็จ HSK ได้ (สิทธิ์หมดอายุหรือไม่พบใบเสร็จ)');
          } else {
            const stripped = String(it.editNotes || '')
              .replace(/\[EXAM_ITEMS:\[[\s\S]*?\]\]/gi, '')
              .replace(/\[HSK_CODE:[^\]]*\]/gi, '')
              .replace(/\[HSK_SHIPPING:[^\]]*\]/gi, '')
              .trim();
            const { data: sRows, error: sErr } = await _supabase.from('receipts').update({ edit_notes: stripped }).eq('receipt_no', it.receiptNo).select('receipt_no');
            if (sErr) throw sErr;
            if (!sRows || !sRows.length) throw new Error('ไม่สามารถถอดรายการสอบ HSK ได้ (สิทธิ์หมดอายุหรือไม่พบใบเสร็จ)');
          }
          const { error: shErr } = await _supabase.from('fee_settings').delete().eq('key', `hsk_ship_status:${it.receiptNo}`);
          if (shErr) console.warn('[deleteHskApplicant] oca ship status delete warn:', shErr.message);
        }
      }
      const actor = typeof global.getAuditActor === 'function' ? global.getAuditActor() : { username: 'Staff', fullName: 'Staff', role: 'Staff' };
      const { error: audErr } = await _supabase.from('security_audit_logs').insert([{
        action: 'DELETE_HSK_APPLICANT', username: actor.username, full_name: actor.fullName, role: actor.role || 'Staff',
        details: `ลบข้อมูลผู้สมัครสอบ HSK ทั้งหมด: ${it.studentId} (${it.fullNameTh || it.studentName}) รหัส=${it.examRegCode || '-'} ใบเสร็จ=${it.receiptNo || '-'}`, status: 'SUCCESS'
      }]);
      if (audErr) console.warn('[DELETE_HSK_APPLICANT] audit warn:', audErr.message);
      document.getElementById('modalConfirmDeleteHskApplicant').style.display = 'none';
      if (typeof global.broadcastOcaDataSync === 'function') {
        global.broadcastOcaDataSync('hsk_external_registrations');
        global.broadcastOcaDataSync('receipts');
      }
      if (typeof global.showToast === 'function') global.showToast('ลบข้อมูลผู้สมัครสอบ HSK แล้ว', `${it.fullNameTh || it.studentName} (${it.examRegCode || it.studentId})`, 'success');
      await loadHskCenterData();
      loadExamSeatConfigAndUsage().then(renderHskSeatQuotaPanels);
    } catch (err) {
      if (typeof global.showToast === 'function') global.showToast('ลบข้อมูลไม่สำเร็จ', err.message || String(err), 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function renderHskCenterHistory() {
    const rows = getHskCenterFilteredRows();
    _hskFilteredCache = rows;
    const kpiBox = document.getElementById('boxHskCenterKpis');
    const paidRows = rows.filter((r) => !r.isExternal || r.status === 'APPROVED' || Boolean(r.receiptNo));
    const totalAmt = paidRows.reduce((s, r) => s + Number(r.price || 0), 0);
    const uniqueCnt = countUniqueExamApplicants(paidRows);
    const ocaCnt = countUniqueExamApplicants(paidRows.filter((r) => !r.isExternal));
    const extCnt = countUniqueExamApplicants(paidRows.filter((r) => r.isExternal));
    if (kpiBox) {
      kpiBox.innerHTML = [
        `<span style="padding:6px 12px; border-radius:10px; background:#EFF6FF; color:#1E3A8A; font-weight:800; font-size:12.5px;">ผู้สมัครรวม: ${uniqueCnt} คน</span>`,
        `<span style="padding:6px 12px; border-radius:10px; background:#DCFCE7; color:#166534; font-weight:800; font-size:12.5px;">น.ศ. OCA: ${ocaCnt} คน</span>`,
        `<span style="padding:6px 12px; border-radius:10px; background:#FEF3C7; color:#92400E; font-weight:800; font-size:12.5px;">บุคคลภายนอก: ${extCnt} คน</span>`,
        `<span style="padding:6px 12px; border-radius:10px; background:#F1F5F9; color:#0F172A; font-weight:800; font-size:12.5px;">ยอดค่าสอบรวม: ฿${totalAmt.toLocaleString()}</span>`
      ].join('');
    }
    const tbody = document.getElementById('tbodyHskCenterHistory');
    if (!tbody) return;
    tbody.innerHTML = rows.length ? rows.map((it, idx) => `
      <tr style="border-bottom:1px solid #E2E8F0;">
        <td style="padding:8px; text-align:center;">${idx + 1}</td>
        <td style="padding:8px; font-family:monospace; white-space:nowrap;">${esc(it.yearBE || '-')}/${esc(it.term || '-')}</td>
        <td style="padding:8px; white-space:nowrap; cursor:pointer;" onmouseenter="window.OcaExternalExamStaff.showApplicantHoverPopover(this,${idx})" onmouseleave="window.OcaExternalExamStaff.hideApplicantHoverPopover()">${it.examRegCode ? `<div style="margin-bottom:3px;">${formatHskCodeBadgeHtml(it.examRegCode)}</div>` : ''}${(!it.isExternal || !it.examRegCode) ? `<strong>${esc(it.studentId)}</strong><br>` : ''}<span style="display:inline-block; white-space:nowrap; font-size:10.5px; font-weight:800; padding:1px 6px; border-radius:999px; background:${it.isExternal ? '#FEF3C7' : '#DCFCE7'}; color:${it.isExternal ? '#92400E' : '#166534'};">${esc(it.applicantType)}</span></td>
        <td style="padding:8px;" onmouseenter="window.OcaExternalExamStaff.showApplicantHoverPopover(this,${idx})" onmouseleave="window.OcaExternalExamStaff.hideApplicantHoverPopover()"><strong style="cursor:pointer; border-bottom:1px dotted #64748B;">${esc(it.studentName)}</strong><div style="font-size:11px; color:#64748B;">บัตร/พาสปอร์ต: ${esc(it.idNo)} • วันเกิด: ${esc(it.dobIso)} • สัญชาติ: ${esc(it.nationality)}</div><div style="font-size:11px; color:#64748B;">โทร: ${esc(it.phone)} • LINE: ${esc(it.lineId)} • Mail: ${esc(it.email)} • เรียนจีน: ${esc(it.chineseStudyDuration)}</div></td>
        <td style="padding:8px; font-weight:700;">${esc(_formatExamLevelClean(it.level))}</td>
        <td style="padding:8px; text-align:right; font-weight:800; color:#047857; white-space:nowrap;">฿${Number(it.price || 0).toLocaleString()}${it.receiptNo ? `<div style="margin-top:2px; font-size:11px; font-weight:600; color:#475569; font-family:monospace;">ใบเสร็จ ${esc(it.receiptNo)}</div>` : ''}</td>
        <td style="padding:8px; text-align:center; white-space:nowrap;"><div style="display:inline-flex; align-items:center; justify-content:center; gap:6px;">${it.studentId ? `<button type="button" data-std-skip="1" data-oca-hover="idcard" data-idcard-sid="${esc(it.studentId)}" class="oca-btn-std-neutral oca-btn-std-icon" title="ดูสำเนาบัตร" aria-label="ดูสำเนาบัตร" onmouseenter="event.stopPropagation(); window.OcaExternalExamStaff.hideApplicantHoverPopover();" onclick="window.ocaViewStudentIdCard && window.ocaViewStudentIdCard('${esc(it.studentId)}')" style="cursor:pointer;"><i class="fa-solid fa-id-card"></i></button>` : ''}${it.receiptNo ? `<button type="button" data-std-skip="1" class="oca-btn-std-print oca-btn-std-icon" title="ใบเสร็จ ${esc(it.receiptNo)}" aria-label="ใบเสร็จ ${esc(it.receiptNo)}" onclick="window.openReceiptDetailViewer && window.openReceiptDetailViewer('${esc(it.receiptNo)}','receipt')" style="cursor:pointer;"><i class="fa-solid fa-print"></i></button>` : ''}<button type="button" data-std-skip="1" class="oca-btn-std-edit oca-btn-std-icon" onclick="window.OcaExternalExamStaff.openEditHskApplicantModal(${idx})" title="แก้ไขข้อมูลผู้สมัครสอบ" aria-label="แก้ไขข้อมูลผู้สมัครสอบ" style="cursor:pointer;"><i class="fa-solid fa-pen-to-square"></i></button><button type="button" data-std-skip="1" class="oca-btn-std-danger oca-btn-std-icon" onclick="window.OcaExternalExamStaff.confirmDeleteHskApplicant(${idx})" title="ลบข้อมูลผู้สมัครสอบ HSK ทั้งหมด" aria-label="ลบข้อมูลผู้สมัครสอบ HSK ทั้งหมด" style="cursor:pointer;"><i class="fa-solid fa-trash-can"></i></button></div></td>
      </tr>`).join('') : '<tr><td colspan="7" style="padding:20px; text-align:center; color:#64748B;">ยังไม่มีข้อมูลผู้สมัครสอบในช่วงที่เลือก</td></tr>';
  }

  function exportHskCenterCsv() {
    const rows = getHskCenterFilteredRows();
    const header = ['No', 'YearBE', 'Term', 'ExamMonth', 'ExamRegCode', 'ApplicantType', 'RefOrStudentID', 'NameTH', 'NameEN', 'IDOrPassport', 'DOB_YYYY-MM-DD', 'Nationality', 'Email', 'LINE', 'Phone', 'ChineseStudyDuration', 'ExamLevel', 'Amount'];
    const dataRows = rows.map((it, idx) => [idx + 1, it.yearBE || '', it.term || '', it.examMonth || '', it.examRegCode || '', it.applicantType, it.studentId, it.studentName, String(it.fullNameEn || '').trim().toUpperCase(), it.idNo, it.dobIso, it.nationality, it.email, it.lineId, it.phone, it.chineseStudyDuration, _formatExamLevelClean(it.level), it.price]);
    const fname = `OCA_HSK_Center_${document.getElementById('selHskCenterYear')?.value || 'ALL'}_${document.getElementById('selHskCenterMonth')?.value || 'ALL'}_${document.getElementById('selHskCenterAudience')?.value || 'ALL'}.csv`;
    if (global.OcaSharedUtils && typeof global.OcaSharedUtils.downloadExcelCsv === 'function') {
      global.OcaSharedUtils.downloadExcelCsv(fname, header, dataRows, { textColumns: [6, 9, 10, 14] });
      return;
    }
    const csvEsc = (v) => { const s = String(v == null ? '' : v); const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s; return `"${safe.replace(/"/g, '""')}"`; };
    const lines = [header.join(','), ...dataRows.map((r) => r.map(csvEsc).join(','))];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function loadHskCenterData() {
    if (typeof _supabase === 'undefined' || !_supabase) return;
    try {
      const [{ data: extRows, error: extErr }, { data: rcRows, error: rcErr }, { data: comboRows, error: cbErr }, { data: pendRows, error: pErr }] = await Promise.all([
        _supabase.from('hsk_external_registrations').select('*').order('created_at', { ascending: false }).limit(1000),
        _supabase.from('receipts').select('receipt_no, student_id, buyer_name, item_name, grand_total, receipt_type, year_be, term, edit_notes, created_at').eq('receipt_type', 'exam').order('created_at', { ascending: false }).limit(1000),
        _supabase.from('receipts').select('receipt_no, student_id, buyer_name, item_name, grand_total, receipt_type, year_be, term, edit_notes, created_at').like('edit_notes', '%EXAM_ITEMS%').order('created_at', { ascending: false }).limit(1000),
        _supabase.from('fee_settings').select('key, name, amount, mode, updated_at').like('key', 'pending_slip:%').order('updated_at', { ascending: false }).limit(500)
      ]);
      if (extErr) console.warn('[OcaExternalExamStaff] ext err:', extErr.message);
      if (rcErr) console.warn('[OcaExternalExamStaff] rc err:', rcErr.message);
      if (cbErr) console.warn('[OcaExternalExamStaff] combo err:', cbErr.message);
      if (pErr) console.warn('[OcaExternalExamStaff] pend err:', pErr.message);
      const rcMap = new Map();
      (Array.isArray(rcRows) ? rcRows : []).forEach((r) => { if (r && r.receipt_no) rcMap.set(r.receipt_no, r); });
      (Array.isArray(comboRows) ? comboRows : []).forEach((r) => { if (r && r.receipt_no && !rcMap.has(r.receipt_no)) rcMap.set(r.receipt_no, r); });
      const mergedRcRows = Array.from(rcMap.values());
      _extRowsCache = Array.isArray(extRows) ? extRows : [];
      const pendingExt = _extRowsCache.filter((r) => r.status === 'PENDING');
      const pendingOcaHsk = (Array.isArray(pendRows) ? pendRows : []).filter((r) => {
        const kUp = String(r.key || '').toUpperCase();
        if (kUp.startsWith('PENDING_SLIP:EX')) return false;
        const txt = `${r.key || ''} ${r.name || ''} ${r.mode || ''}`.toUpperCase();
        return txt.includes('HSK') || txt.includes('YCT') || txt.includes('EXAM');
      });
      const totalPending = pendingExt.length + pendingOcaHsk.length;
      const badge = document.getElementById('badgeNavHskCenter');
      if (badge) { badge.textContent = String(totalPending); badge.style.display = totalPending > 0 ? 'inline-flex' : 'none'; }
      const subBadge = document.getElementById('badgeSubHskSlips');
      if (subBadge) { subBadge.textContent = String(totalPending); subBadge.style.display = totalPending > 0 ? 'inline-flex' : 'none'; }
      const slipsBox = document.getElementById('boxHskCenterSlips');
      if (slipsBox) {
        const ocaPendSids = pendingOcaHsk.map((p) => String(p.key || '').replace(/^pending_slip:/, '').trim()).filter(Boolean);
        let ocaContactMap = new Map();
        const extraSlipCountMap = new Map();
        const [{ data: stC }, { data: urlRows }, { data: extraRows }] = await Promise.all([
          ocaPendSids.length > 0 ? _supabase.from('students').select('student_id, prefix, full_name, phone_number, line_id, email').in('student_id', ocaPendSids.slice(0, 200)) : Promise.resolve({ data: [] }),
          ocaPendSids.length > 0 ? _supabase.from('fee_settings').select('key, name').in('key', ocaPendSids.slice(0, 200).map((s) => 'pending_slip_url:' + s)) : Promise.resolve({ data: [] }),
          _supabase.from('fee_settings').select('key, name').or('key.like.pending_slip_extra:%,key.like.pending_slip_topup:%').limit(500)
        ]);
        const uMap = new Map((urlRows || []).map((u) => [String(u.key || '').replace(/^pending_slip_url:/, ''), String(u.name || '')]));
        (stC || []).forEach((s) => {
          ocaContactMap.set(String(s.student_id), { ...s, slipUrl: uMap.get(String(s.student_id)) || '' });
        });
        (extraRows || []).forEach((er) => {
          if (!er || !er.name) return;
          const k = String(er.key || '');
          let tid = '';
          if (k.startsWith('pending_slip_extra:')) tid = k.split(':')[1] || '';
          else if (k.startsWith('pending_slip_topup:')) tid = k.replace(/^pending_slip_topup:/, '');
          if (tid) extraSlipCountMap.set(tid.toUpperCase(), (extraSlipCountMap.get(tid.toUpperCase()) || 0) + 1);
        });
        const resolveSlipSafe = async (rawSlip) => {
          const s = String(rawSlip || '').trim();
          if (!s) return '';
          if (/^https?:\/\//i.test(s) || s.startsWith('data:')) return s;
          if (typeof global.resolvePrivateSlipUrl === 'function') {
            try { return await global.resolvePrivateSlipUrl(s); } catch (_) { return ''; }
          }
          return '';
        };
        const [extSignedList, ocaSignedList] = await Promise.all([
          Promise.all(pendingExt.map((r) => resolveSlipSafe(r.slip_url))),
          Promise.all(pendingOcaHsk.map((p) => {
            const sid = String(p.key || '').replace(/^pending_slip:/, '').trim();
            return resolveSlipSafe((ocaContactMap.get(sid) || {}).slipUrl || '');
          }))
        ]);
        const buildTopSlipBox = (signedUrl, badgeTxt, badgeBg, badgeColor, slipCnt, openArg, targetId, hoverTitle) => {
          const imgHtml = signedUrl
            ? `<img src="${esc(signedUrl)}" alt="Slip" style="width:100%;height:100%;object-fit:contain;background:#FFFFFF;border-radius:8px;display:block;" />`
            : `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;color:#64748B;font-size:12px;font-weight:700;"><i class="fa-solid fa-receipt" style="font-size:24px;margin-bottom:6px;opacity:0.55;"></i>ไม่พบภาพสลิป</div>`;
          const hoverAttrs = signedUrl
            ? ` onmouseenter="window.OcaExternalExamStaff.showSlipHoverPopover(this,'${esc(signedUrl)}','${esc(hoverTitle)}')" onmouseleave="window.OcaExternalExamStaff.hideSlipHoverPopover()" onclick="window.OcaExternalExamStaff.hideSlipHoverPopover();window.OcaExternalExamStaff.previewExternalHskSlip('${esc(openArg)}','${esc(targetId)}')"`
            : '';
          return `<div class="oca-hsk-slip-thumb" style="position:relative;height:170px;background:#F1F5F9;border-bottom:1px solid #E2E8F0;padding:8px;border-radius:12px 12px 0 0;cursor:${signedUrl ? 'zoom-in' : 'default'};overflow:hidden;"${hoverAttrs}>
            ${imgHtml}
            <span style="position:absolute;top:10px;left:10px;font-size:11px;font-weight:800;padding:2px 8px;border-radius:999px;background:${badgeBg};color:${badgeColor};box-shadow:0 2px 6px rgba(15,23,42,0.18);">${esc(badgeTxt)}</span>
            ${slipCnt > 0 ? `<span style="position:absolute;top:10px;right:10px;font-size:11px;font-weight:800;padding:2px 7px;border-radius:6px;background:#E0F2FE;color:#0369A1;border:1px solid #38BDF8;"><i class="fa-solid fa-paperclip"></i> ${slipCnt} สลิป</span>` : ''}
            ${signedUrl ? `<span style="position:absolute;bottom:8px;right:10px;font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:6px;background:rgba(15,23,42,0.72);color:#FFFFFF;"><i class="fa-solid fa-magnifying-glass-plus"></i> ชี้ขยาย / คลิกเต็ม</span>` : ''}
          </div>`;
        };
        const cards = [];
        pendingExt.forEach((r, idx) => {
          const refKey = String(r.ref_code || '').trim().toUpperCase();
          const slipCnt = (r.slip_url ? 1 : 0) + (extraSlipCountMap.get(refKey) || 0);
          const extPhotoUrl = resolvePublicPhotoUrl(r.photo_url || r.photo_path || '');
          const extPhotoBtn = extPhotoUrl ? `<a href="${esc(extPhotoUrl)}" target="_blank" rel="noopener noreferrer" title="ดูรูปถ่ายหน้าตรง" style="flex-shrink:0;"><img src="${esc(extPhotoUrl)}" alt="Photo" style="width:42px;height:54px;object-fit:cover;border-radius:6px;border:1px solid #CBD5E1;background:#fff;display:block;" /></a>` : '';
          cards.push(`<div class="oca-hsk-slip-card" style="display:flex;flex-direction:column;border:1.5px solid #F59E0B;border-radius:14px;background:#FFFFFF;box-shadow:0 4px 12px rgba(15,23,42,0.06);overflow:visible;">
            ${buildTopSlipBox(extSignedList[idx], 'บุคคลภายนอก', '#FEF3C7', '#92400E', slipCnt, r.ref_code, r.ref_code, `${r.ref_code} • ${r.full_name_th || ''}`)}
            <div style="padding:12px 14px;display:flex;flex-direction:column;gap:8px;flex:1;">
              <div style="display:flex;align-items:flex-start;gap:10px;">
                ${extPhotoBtn}
                <div style="min-width:0;flex:1;">
                  <div style="font-size:13.5px;font-weight:800;color:#0F172A;line-height:1.35;">${esc(r.ref_code)} • ${esc(r.full_name_th || '')}</div>
                  <div style="font-size:12px;font-weight:700;color:#B45309;margin-top:2px;">${esc(String(r.full_name_en || '').toUpperCase())}</div>
                  <div style="margin-top:3px;display:flex;flex-wrap:wrap;gap:4px;">${(Array.isArray(r.exam_reg_codes) && r.exam_reg_codes.length) ? r.exam_reg_codes.map((c) => formatHskCodeBadgeHtml(c)).join('') : `<span style="display:inline-flex;align-items:center;gap:4px;font-size:10.5px;font-weight:800;padding:1px 7px;border-radius:999px;background:#E0F2FE;color:#0369A1;border:1px solid #7DD3FC;">รหัสสอบ: รอออกรหัส</span>`}</div>
                </div>
                <strong style="font-size:15px;font-weight:800;color:#047857;white-space:nowrap;">฿${Number(r.total_amount || 0).toLocaleString()}</strong>
              </div>
              <div style="border-top:1px solid #F1F5F9;padding-top:6px;">${buildSlipContactRowHtml(r.phone_number, r.line_id, r.email)}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:auto;padding-top:6px;border-top:1px solid #F1F5F9;">
                <button type="button" style="padding:5px 9px;font-size:12px;font-weight:800;border-radius:7px;background:#FBBF24;color:#0F172A;border:1px solid #D97706;cursor:pointer;" onclick="window.ocaOpenAttachExtraSlipModal && window.ocaOpenAttachExtraSlipModal('${esc(r.ref_code)}','hsk_ext')"><i class="fa-solid fa-plus"></i> แนบสลิปเพิ่ม</button>
                <button type="button" class="oca-btn-secondary" style="padding:5px 9px;font-size:12px;" data-oca-hover="idcard" data-idcard-sid="${esc(r.ref_code)}" onclick="window.ocaViewStudentIdCard && window.ocaViewStudentIdCard('${esc(r.ref_code)}')">ดูสำเนาบัตร</button>
                <button type="button" class="oca-btn-primary" style="padding:5px 12px;font-size:12px;background:#047857;margin-left:auto;" onclick="window.OcaExternalExamStaff.decideExternalHskSlip('${esc(r.ref_code)}','APPROVE')">อนุมัติ</button>
                <button type="button" class="oca-btn-secondary" style="padding:5px 9px;font-size:12px;color:#B91C1C;border-color:#FCA5A5;" onclick="window.OcaExternalExamStaff.openExternalHskRejectModal('${esc(r.ref_code)}')">ปฏิเสธ</button>
              </div>
            </div>
          </div>`);
        });
        pendingOcaHsk.forEach((p, idx) => {
          const sid = String(p.key || '').replace(/^pending_slip:/, '').trim();
          const meta = ocaContactMap.get(sid) || {};
          const fullName = meta.full_name ? `${meta.prefix || ''}${meta.full_name}` : '';
          const slipCnt = (meta.slipUrl ? 1 : 0) + (extraSlipCountMap.get(sid.toUpperCase()) || 0);
          cards.push(`<div class="oca-hsk-slip-card" style="display:flex;flex-direction:column;border:1.5px solid #3B82F6;border-radius:14px;background:#FFFFFF;box-shadow:0 4px 12px rgba(15,23,42,0.06);overflow:visible;">
            ${buildTopSlipBox(ocaSignedList[idx], 'น.ศ. OCA', '#DBEAFE', '#1E3A8A', slipCnt, meta.slipUrl || '', sid, `${sid} • ${fullName || 'น.ศ. OCA'}`)}
            <div style="padding:12px 14px;display:flex;flex-direction:column;gap:8px;flex:1;">
              <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
                <div style="min-width:0;flex:1;">
                  <div style="font-size:13.5px;font-weight:800;color:#0F172A;line-height:1.35;">${esc(sid)}${fullName ? ' ' + esc(fullName) : ''}</div>
                  <div style="font-size:12px;font-weight:700;color:#1D4ED8;margin-top:2px;">${esc(p.name || 'HSK/YCT')}</div>
                  <div style="margin-top:3px;"><span style="display:inline-flex;align-items:center;gap:4px;font-size:10.5px;font-weight:800;padding:1px 7px;border-radius:999px;background:#E0F2FE;color:#0369A1;border:1px solid #7DD3FC;">รหัสสอบ: รอออกรหัส${(() => { const lv = String(p.name || '').match(/(?:HSK|YCT)\s*(\d)/i); return lv ? ' ' + (String(p.name || '').match(/YCT/i) ? 'Y' : 'H') + lv[1] : ''; })()}</span></div>
                </div>
                <strong style="font-size:15px;font-weight:800;color:#047857;white-space:nowrap;">฿${Number(p.amount || 0).toLocaleString()}</strong>
              </div>
              <div style="border-top:1px solid #F1F5F9;padding-top:6px;">${buildSlipContactRowHtml(meta.phone_number, meta.line_id, meta.email)}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:auto;padding-top:6px;border-top:1px solid #F1F5F9;">
                <button type="button" style="padding:5px 9px;font-size:12px;font-weight:800;border-radius:7px;background:#FBBF24;color:#0F172A;border:1px solid #D97706;cursor:pointer;" onclick="window.ocaOpenAttachExtraSlipModal && window.ocaOpenAttachExtraSlipModal('${esc(sid)}','hsk_oca')"><i class="fa-solid fa-plus"></i> แนบสลิปเพิ่ม</button>
                <button type="button" class="oca-btn-secondary" style="padding:5px 9px;font-size:12px;" data-oca-hover="idcard" data-idcard-sid="${esc(sid)}" onclick="window.ocaViewStudentIdCard && window.ocaViewStudentIdCard('${esc(sid)}')">ดูสำเนาบัตร</button>
                <button type="button" class="oca-btn-primary" style="padding:5px 12px;font-size:12px;margin-left:auto;" onclick="if(typeof approvePendingSlip==='function')Promise.resolve(approvePendingSlip('${esc(sid)}')).finally(()=>window.OcaExternalExamStaff.loadHskCenterData())">อนุมัติสลิป</button>
                <button type="button" class="oca-btn-secondary" style="padding:5px 9px;font-size:12px;color:#B91C1C;border-color:#FCA5A5;" onclick="if(typeof rejectPendingSlip==='function')Promise.resolve(rejectPendingSlip('${esc(sid)}')).finally(()=>window.OcaExternalExamStaff.loadHskCenterData())">ปฏิเสธ</button>
              </div>
            </div>
          </div>`);
        });
        slipsBox.innerHTML = cards.length
          ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:14px;">${cards.join('')}</div>`
          : '<div style="padding:18px; text-align:center; color:#64748B;">ไม่มีสลิปสมัครสอบ HSK/YCT รอตรวจสอบ (แยกออกจากคิวคอร์สเรียนทั่วไปแล้ว)</div>';
      }
      const activeRc = mergedRcRows.filter((r) => !String(r.edit_notes || '').includes('VOID') && !String(r.edit_notes || '').includes('ยกเลิก'));
      const ocaSids = Array.from(new Set(activeRc.map((r) => r.student_id).filter(Boolean)));
      if (ocaSids.length > 0) {
        const { data: stRows } = await _supabase.from('students').select('student_id, full_name, citizen_id, passport_no, birth_date, nationality, email, line_id, phone_number, photo_url, notes').in('student_id', ocaSids.slice(0, 500));
        _stMetaCache = new Map((stRows || []).map((r) => [String(r.student_id), r]));
      }
      const items = [];
      const years = new Set(['2569', '2570', '2571']);
      const months = new Set();
      activeRc.forEach((r) => {
        if (!r.student_id) return;
        const st = _stMetaCache.get(String(r.student_id)) || {};
        const ext = decodeExtNotesMeta(st.notes || '');
        if (r.year_be) years.add(String(r.year_be));
        const rcMonth = deriveExamMonthKey(r.created_at || '');
        if (rcMonth) months.add(rcMonth);
        const rcCodes = extractHskCodesFromNotes(r.edit_notes || '');
        const isPureExam = String(r.receipt_type || '').toLowerCase() === 'exam';
        let parsedExams = [];
        if (!isPureExam && r.edit_notes) {
          const m = String(r.edit_notes).match(/\[EXAM_ITEMS:(\[[\s\S]*?\])\]/);
          if (m) {
            try {
              const arr = JSON.parse(m[1]);
              if (Array.isArray(arr)) parsedExams = arr;
            } catch (_) {}
          }
        }
        if (parsedExams.length > 0) {
          parsedExams.forEach((ex, exIdx) => {
            const lbl = `${ex.level || ex.name || 'HSK/YCT'}${ex.format ? ' (' + ex.format + ')' : ''}`;
            const qty = Math.max(1, Number(ex.qty || 1));
            const price = Math.max(0, Number(ex.price || 0)) * qty;
            items.push({
              isExternal: false, applicantType: 'น.ศ. OCA (รวมคอร์ส)', studentId: r.student_id,
              studentName: r.buyer_name || '-', fullNameTh: st.full_name || r.buyer_name || '', fullNameEn: ext.full_name_en || '', photoUrl: st.photo_url || '',
              receiptType: r.receipt_type || '', editNotes: r.edit_notes || '',
              idNo: st.passport_no || st.citizen_id || '-', dobIso: formatHskDobIso(st.birth_date || ''),
              nationality: st.nationality || '-', email: st.email || '-', lineId: st.line_id || '-',
              phone: st.phone_number || '-', chineseStudyDuration: ext.chinese_study_duration || '-',
              level: lbl, price, yearBE: r.year_be, term: r.term, receiptNo: r.receipt_no,
              examMonth: rcMonth, examRegCode: rcCodes[exIdx] || rcCodes[0] || ''
            });
          });
        } else {
          items.push({
            isExternal: false, applicantType: 'น.ศ. OCA', studentId: r.student_id,
            studentName: r.buyer_name || '-', fullNameTh: st.full_name || r.buyer_name || '', fullNameEn: ext.full_name_en || '', photoUrl: st.photo_url || '',
            receiptType: r.receipt_type || '', editNotes: r.edit_notes || '',
            idNo: st.passport_no || st.citizen_id || '-', dobIso: formatHskDobIso(st.birth_date || ''),
            nationality: st.nationality || '-', email: st.email || '-', lineId: st.line_id || '-',
            phone: st.phone_number || '-', chineseStudyDuration: ext.chinese_study_duration || '-',
            level: r.item_name || 'HSK/YCT', price: Number(r.grand_total || 0), yearBE: r.year_be, term: r.term, receiptNo: r.receipt_no,
            examMonth: rcMonth, examRegCode: rcCodes.join(', ')
          });
        }
      });
      _extRowsCache.forEach((row) => {
        if (row.year_be) years.add(String(row.year_be));
        const extMonth = row.exam_month || deriveExamMonthKey(row.created_at || '');
        if (extMonth) months.add(extMonth);
        const extCodes = Array.isArray(row.exam_reg_codes) ? row.exam_reg_codes : [];
        const eList = Array.isArray(row.exam_items) ? row.exam_items : [];
        eList.forEach((ex, exIdx) => {
          items.push({
            isExternal: true, applicantType: 'บุคคลภายนอก', refCode: row.ref_code, studentId: row.ref_code,
            studentName: `${row.full_name_th}${row.full_name_en ? ' (' + row.full_name_en + ')' : ''}`,
            fullNameTh: row.full_name_th || '', fullNameEn: row.full_name_en || '',
            idType: row.id_type || 'citizen', resultDelivery: row.result_delivery_method || 'รับเอง', shippingAddress: row.shipping_address || '',
            photoPath: row.photo_url || row.photo_path || '', idCardPath: row.id_card_path || '', slipPath: row.slip_url || '',
            status: String(row.status || '').toUpperCase(),
            idNo: row.passport_no || row.citizen_id || '-',
            dobIso: formatHskDobIso(row.birth_date || ''), nationality: row.nationality || '-',
            email: row.email || '-', lineId: row.line_id || '-', phone: row.phone_number || '-',
            chineseStudyDuration: row.chinese_study_duration || '-', level: ex.name || 'HSK/YCT',
            price: Number(ex.price || 0), yearBE: row.year_be, term: row.term, receiptNo: row.receipt_no || '',
            examMonth: extMonth, examRegCode: extCodes[exIdx] || extCodes[0] || ''
          });
        });
      });
      _hskCenterAllItems = items;
      const ySel = document.getElementById('selHskCenterYear');
      if (ySel) {
        const prev = ySel.value || 'ALL';
        const sorted = Array.from(years).sort().reverse();
        ySel.innerHTML = '<option value="ALL">ทุกปีการศึกษา</option>' + sorted.map((y) => `<option value="${y}">ปีการศึกษา ${y}</option>`).join('');
        ySel.value = sorted.includes(prev) || prev === 'ALL' ? prev : 'ALL';
      }
      const mSel = document.getElementById('selHskCenterMonth');
      if (mSel) {
        const prevM = mSel.value || 'ALL';
        const sortedM = Array.from(months).sort().reverse();
        mSel.innerHTML = '<option value="ALL">ทุกเดือน</option>' + sortedM.map((mk) => `<option value="${mk}">รอบเดือน ${mk}</option>`).join('');
        mSel.value = sortedM.includes(prevM) || prevM === 'ALL' ? prevM : 'ALL';
      }
      renderHskCenterHistory();
    } catch (err) {
      console.warn('[OcaExternalExamStaff] center load warn:', err && err.message ? err.message : err);
    }
  }

  function openHskCenter(initialTab) {
    if (typeof global.hasUserPermission === 'function' && !global.hasUserPermission('hsk-center')) return;
    if (typeof global.toggleSidebar === 'function' && global.innerWidth <= 1024) global.toggleSidebar(false);
    document.querySelectorAll('.oca-view-tab, .tab-content, #tabStaffLeave, #viewStaffLeave, #ocaStaffLeavePageView').forEach((el) => {
      el.style.display = 'none';
      el.classList.remove('active');
    });
    document.querySelectorAll('.oca-menu-item-btn').forEach((el) => { el.classList.remove('active'); });
    const view = ensureHskCenterView();
    if (view && view.parentNode) {
      Array.from(view.parentNode.children).forEach((sib) => {
        if (sib === view) return;
        const id = String(sib.id || '');
        if (/^(tab|view)/i.test(id) || /leave/i.test(id)) {
          sib.style.display = 'none';
        }
      });
    }
    if (view) view.style.display = 'block';
    document.getElementById('btnNavHskCenter')?.classList.add('active');
    switchHskCenterTab(initialTab === 'slips' ? 'slips' : (initialTab === 'shipping' ? 'shipping' : 'history'));
    try { global.scrollTo({ top: 0, behavior: 'instant' }); } catch (_) { global.scrollTo(0, 0); }
    loadHskCenterData();
  }

  function installReportAndSlipHooks() {
    registerHskCenterPermission();
    ensureHskCenterSidebarButton();
    applyHskCenterVisibility();
    const origApply = global.applyUserPermissions;
    if (typeof origApply === 'function' && !origApply.__ocaHskWrapped) {
      const wrappedApply = function (u) {
        registerHskCenterPermission();
        const r = origApply.apply(this, arguments);
        if (!u) {
          const grp = document.getElementById('liNavHskCenterGroup');
          const btn = document.getElementById('btnNavHskCenter');
          if (grp) grp.style.display = 'none';
          if (btn) btn.style.display = 'none';
        } else {
          applyHskCenterVisibility();
        }
        return r;
      };
      wrappedApply.__ocaHskWrapped = true;
      global.applyUserPermissions = wrappedApply;
    }
    const origSwitch = global.switchNav;
    if (typeof origSwitch === 'function' && !origSwitch.__ocaHskWrapped) {
      const wrappedSwitch = function () {
        const panel = document.getElementById('tabHskCenter');
        if (panel) panel.style.display = 'none';
        syncHskSidebarActiveState(null, false);
        return origSwitch.apply(this, arguments);
      };
      wrappedSwitch.__ocaHskWrapped = true;
      global.switchNav = wrappedSwitch;
    }
    const origNavReport = global.navigateToReportSubTab;
    if (typeof origNavReport === 'function' && !origNavReport.__ocaHskWrapped) {
      const wrappedNavReport = function (subTab) {
        const res = origNavReport.apply(this, arguments);
        const isHskRep = subTab === 'exam-reg' || subTab === 'exam-rooms';
        const btnId = subTab === 'exam-reg' ? 'btnSubReportExamReg' : (subTab === 'exam-rooms' ? 'btnSubReportExamRooms' : null);
        syncHskSidebarActiveState(btnId, isHskRep);
        setTimeout(() => syncHskSidebarActiveState(btnId, isHskRep), 30);
        return res;
      };
      wrappedNavReport.__ocaHskWrapped = true;
      global.navigateToReportSubTab = wrappedNavReport;
    }
    const origNavCourse = global.navigateToSubCourse;
    if (typeof origNavCourse === 'function' && !origNavCourse.__ocaHskWrapped) {
      const wrappedNavCourse = function (subTab) {
        const res = origNavCourse.apply(this, arguments);
        const isHskCourse = subTab === 'exams';
        syncHskSidebarActiveState(isHskCourse ? 'btnSubCoursesExams' : null, isHskCourse);
        setTimeout(() => syncHskSidebarActiveState(isHskCourse ? 'btnSubCoursesExams' : null, isHskCourse), 30);
        return res;
      };
      wrappedNavCourse.__ocaHskWrapped = true;
      global.navigateToSubCourse = wrappedNavCourse;
    }
    if (global.OcaStaffLeave && typeof global.OcaStaffLeave.openPageView === 'function' && !global.OcaStaffLeave.openPageView.__ocaHskWrapped) {
      const origOpenLeave = global.OcaStaffLeave.openPageView;
      const wrappedLeave = function () {
        const panel = document.getElementById('tabHskCenter');
        if (panel) panel.style.display = 'none';
        syncHskSidebarActiveState(null, false);
        return origOpenLeave.apply(this, arguments);
      };
      wrappedLeave.__ocaHskWrapped = true;
      global.OcaStaffLeave.openPageView = wrappedLeave;
    }
    const origLoad = global.loadExamRegReport;
    if (typeof origLoad === 'function' && !origLoad.__ocaExtWrapped) {
      const wrappedLoad = async function () {
        ensureAudienceFilterControl();
        await origLoad.apply(this, arguments);
        try {
          if (typeof _supabase !== 'undefined' && _supabase) {
            const { data: extRows } = await _supabase.from('hsk_external_registrations').select('*').order('created_at', { ascending: false }).limit(500);
            _extRowsCache = Array.isArray(extRows) ? extRows : [];
            const sids = Array.from(new Set((global.getFilteredExamRegItems ? global.getFilteredExamRegItems() : []).filter((x) => !x.isExternal && x.studentId && x.studentId !== '-').map((x) => x.studentId)));
            if (sids.length > 0) {
              const { data: stRows } = await _supabase.from('students').select('student_id, citizen_id, passport_no, birth_date, nationality, email, line_id, phone_number, notes').in('student_id', sids.slice(0, 500));
              _stMetaCache = new Map((stRows || []).map((r) => [String(r.student_id), r]));
            }
            if (typeof global.renderExamRegReport === 'function') global.renderExamRegReport();
          }
        } catch (err) {
          console.warn('[OcaExternalExamStaff] load warn:', err && err.message ? err.message : err);
        }
      };
      wrappedLoad.__ocaExtWrapped = true;
      global.loadExamRegReport = wrappedLoad;
    }

    const origGet = global.getFilteredExamRegItems;
    if (typeof origGet === 'function' && !origGet.__ocaExtWrapped) {
      const wrappedGet = function (overrideReceipts) {
        const base = (origGet.apply(this, arguments) || []).map((it) => {
          const st = _stMetaCache.get(String(it.studentId || '')) || {};
          const ext = decodeExtNotesMeta(st.notes || '');
          const codes = extractHskCodesFromNotes(it.editNotes || it.edit_notes || '');
          const mKey = deriveExamMonthKey(it.createdAt || it.created_at || it.date || '');
          return {
            ...it,
            isExternal: false,
            applicantType: 'น.ศ. OCA',
            examRegCode: it.examRegCode || codes.join(', '),
            examMonth: it.examMonth || mKey,
            fullNameEn: ext.full_name_en || '',
            idNo: st.passport_no || st.citizen_id || '-',
            dobIso: formatHskDobIso(st.birth_date || ''),
            nationality: st.nationality || '-',
            email: st.email || '-',
            lineId: st.line_id || '-',
            phone: st.phone_number || '-',
            chineseStudyDuration: ext.chinese_study_duration || '-'
          };
        });
        const audience = document.getElementById('selReportExamRegAudience')?.value || 'ALL';
        const mode = document.getElementById('selReportExamRegMode')?.value || 'term';
        const targetYear = Number(document.getElementById('selReportExamRegYear')?.value || 0);
        const targetTerm = (document.getElementById('selReportExamRegTerm')?.value || 'ALL').trim();
        const q = (document.getElementById('inpReportExamRegSearch')?.value || '').trim().toLowerCase();
        const extReceiptNos = new Set();
        const extRegCodes = new Set();
        _extRowsCache.forEach((row) => {
          if (!row || row.status === 'REJECTED') return;
          const rNo = String(row.receipt_no || '').trim();
          if (rNo && rNo !== '-') extReceiptNos.add(rNo);
          const cList = Array.isArray(row.exam_reg_codes) ? row.exam_reg_codes : [];
          cList.forEach((c) => {
            const cc = String(c || '').trim().toUpperCase();
            if (cc) extRegCodes.add(cc);
          });
        });
        const dedupedBase = base.filter((it) => {
          const rNo = String(it.receiptNo || '').trim();
          if (rNo && rNo !== '-' && extReceiptNos.has(rNo)) return false;
          const sid = String(it.studentId || '').trim().toUpperCase();
          if (sid && extRegCodes.has(sid)) return false;
          return true;
        });
        const extItems = [];
        _extRowsCache.forEach((row) => {
          if (row.status === 'REJECTED') return;
          if (mode === 'year' && targetYear && Number(row.year_be) !== targetYear) return;
          if (mode === 'term') {
            if (targetYear && Number(row.year_be) !== targetYear) return;
            if (targetTerm && targetTerm !== 'ALL' && Number(row.term) !== Number(targetTerm)) return;
          }
          const eList = Array.isArray(row.exam_items) ? row.exam_items : [];
          const extCodes = Array.isArray(row.exam_reg_codes) ? row.exam_reg_codes : [];
          eList.forEach((ex, exIdx) => {
            const hay = `${row.ref_code} ${extCodes.join(' ')} ${row.full_name_th} ${row.full_name_en} ${ex.name}`.toLowerCase();
            if (q && !hay.includes(q)) return;
            const rawExName = String(ex.name || 'HSK/YCT').trim();
            let cleanLevel = rawExName;
            let cleanFormat = String(ex.format || '').trim();
            if (rawExName.includes('|')) {
              const p = rawExName.split('|').map((x) => x.trim());
              cleanLevel = p[1] || p[0] || 'HSK/YCT';
              if (!cleanFormat) cleanFormat = p[2] || '';
            }
            if (!cleanFormat) cleanFormat = 'Paper';
            const displayCode = String(extCodes[exIdx] || extCodes[0] || row.ref_code || '').trim();
            extItems.push({
              isExternal: true,
              applicantType: 'บุคคลภายนอก',
              refCode: row.ref_code,
              studentId: displayCode,
              examRegCode: extCodes[exIdx] || extCodes[0] || '',
              examMonth: row.exam_month || deriveExamMonthKey(row.created_at || ''),
              studentName: `${row.full_name_th}${row.full_name_en ? ' (' + row.full_name_en + ')' : ''}`,
              fullNameEn: row.full_name_en || '',
              idNo: row.passport_no || row.citizen_id || '-',
              dobIso: formatHskDobIso(row.birth_date || ''),
              nationality: row.nationality || '-',
              email: row.email || '-',
              lineId: row.line_id || '-',
              phone: row.phone_number || '-',
              chineseStudyDuration: row.chinese_study_duration || '-',
              level: cleanLevel,
              format: cleanFormat,
              price: Number(ex.price || 0),
              yearBE: row.year_be,
              term: row.term,
              receiptNo: row.receipt_no || ''
            });
          });
        });
        const merged = filterByAudience(dedupedBase.concat(extItems), audience);
        const mSel = document.getElementById('selReportExamRegMonth');
        if (mSel) {
          const prevM = mSel.value || 'ALL';
          const months = Array.from(new Set(merged.map((x) => x.examMonth).filter(Boolean))).sort().reverse();
          mSel.innerHTML = '<option value="ALL">ทุกเดือน</option>' + months.map((mk) => `<option value="${mk}">รอบเดือน ${mk}</option>`).join('');
          mSel.value = months.includes(prevM) || prevM === 'ALL' ? prevM : 'ALL';
          if (mSel.value && mSel.value !== 'ALL') return merged.filter((x) => String(x.examMonth || '') === mSel.value);
        }
        return merged;
      };
      wrappedGet.__ocaExtWrapped = true;
      global.getFilteredExamRegItems = wrappedGet;
    }

    const origRender = global.renderExamRegReport;
    if (typeof origRender === 'function' && !origRender.__ocaExtWrapped) {
      const wrappedRender = function (overrideReceipts) {
        ensureAudienceFilterControl();
        const filtered = global.getFilteredExamRegItems(overrideReceipts);
        const uniqueApplicants = countUniqueExamApplicants(filtered);
        const totalAmt = filtered.reduce((s, i) => s + Number(i.price || 0), 0);
        const elSt = document.getElementById('kpiExamRegStudents');
        const elIt = document.getElementById('kpiExamRegItems');
        const elTot = document.getElementById('kpiExamRegTotal');
        if (elSt) elSt.textContent = uniqueApplicants.toLocaleString();
        if (elIt) elIt.textContent = filtered.length.toLocaleString();
        if (elTot) elTot.textContent = `฿${totalAmt.toLocaleString()}`;
        const tbody = document.getElementById('tbodyReportExamReg');
        if (tbody) {
          tbody.innerHTML = filtered.length ? filtered.map((it, idx) => `
            <tr>
              <td style="text-align:center;">${idx + 1}</td>
              <td style="font-family:monospace; white-space:nowrap;">${esc(it.studentId)}<br><span style="font-size:10.5px; font-weight:800; padding:1px 6px; border-radius:999px; background:${it.isExternal ? '#FEF3C7' : '#DCFCE7'}; color:${it.isExternal ? '#92400E' : '#166534'};">${esc(it.applicantType)}</span></td>
              <td><strong>${esc(it.studentName)}</strong><div style="font-size:11px; color:#64748B;">บัตร/พาสปอร์ต: ${esc(it.idNo)} • วันเกิด: ${esc(it.dobIso)} • สัญชาติ: ${esc(it.nationality)}</div><div style="font-size:11px; color:#64748B;">โทร: ${esc(it.phone)} • LINE: ${esc(it.lineId)} • Mail: ${esc(it.email)} • เรียนจีน: ${esc(it.chineseStudyDuration)}</div></td>
              <td style="font-weight:700;">${esc(it.level)}${it.examRegCode ? `<div style="margin-top:2px;">${formatHskCodeBadgeHtml(it.examRegCode)}</div>` : ''}</td>
              <td>${esc(it.format || 'Paper')}</td>
              <td style="text-align:right; font-weight:800; color:#047857;">฿${Number(it.price || 0).toLocaleString()}</td>
            </tr>`).join('') : '<tr><td colspan="6" style="text-align:center; padding:18px; color:var(--text-muted);">ไม่พบรายการสมัครสอบในช่วงเวลาที่เลือก</td></tr>';
        }
        const sumBody = document.getElementById('tbodyReportExamRegSummary');
        const sumFoot = document.getElementById('tfootReportExamRegSummary');
        const levelMap = new Map();
        filtered.forEach((it) => {
          const key = it.level || 'อื่นๆ';
          if (!levelMap.has(key)) levelMap.set(key, { level: key, count: 0, total: 0 });
          const rec = levelMap.get(key);
          rec.count += 1;
          rec.total += Number(it.price || 0);
        });
        const summaryRows = Array.from(levelMap.values());
        if (sumBody) {
          sumBody.innerHTML = summaryRows.length
            ? summaryRows.map((s) => `<tr><td style="font-weight:700;">${esc(s.level)}</td><td style="text-align:right; font-family:monospace;">${s.count.toLocaleString()}</td><td style="text-align:right; font-weight:800; color:#047857;">฿${s.total.toLocaleString()}</td></tr>`).join('')
            : '<tr><td colspan="3" style="text-align:center; padding:12px; color:var(--text-muted);">ไม่มีข้อมูลสรุป</td></tr>';
        }
        if (sumFoot) {
          sumFoot.innerHTML = summaryRows.length
            ? `<tr style="background:rgba(215,166,0,0.12); font-weight:800;"><td>รวมทั้งหมด</td><td style="text-align:right; font-family:monospace;">${filtered.length.toLocaleString()}</td><td style="text-align:right; color:var(--color-gold);">฿${totalAmt.toLocaleString()}</td></tr>`
            : '';
        }
      };
      wrappedRender.__ocaExtWrapped = true;
      global.renderExamRegReport = wrappedRender;
    }

    const origExport = global.exportExamRegCsv;
    if (typeof origExport === 'function' && !origExport.__ocaExtWrapped) {
      const wrappedExport = function () {
        const rows = global.getFilteredExamRegItems();
        const header = ['No', 'ApplicantType', 'ExamMonth', 'ExamRegCode', 'RefOrStudentID', 'NameTH', 'NameEN', 'IDOrPassport', 'DOB_YYYY-MM-DD', 'Nationality', 'Email', 'LINE', 'Phone', 'ChineseStudyDuration', 'ExamLevel', 'Format', 'Amount'];
        const dataRows = rows.map((it, idx) => [idx + 1, it.applicantType, it.examMonth || '', it.examRegCode || '', it.studentId, it.studentName, String(it.fullNameEn || '').trim().toUpperCase(), it.idNo, it.dobIso, it.nationality, it.email, it.lineId, it.phone, it.chineseStudyDuration, it.level, it.format, it.price]);
        const aud = document.getElementById('selReportExamRegAudience')?.value || 'ALL';
        const mVal = document.getElementById('selReportExamRegMonth')?.value || 'ALL';
        const fname = `OCA_HSK_YCT_${aud}_${mVal}_${new Date().toISOString().slice(0, 10)}.csv`;
        if (global.OcaSharedUtils && typeof global.OcaSharedUtils.downloadExcelCsv === 'function') {
          global.OcaSharedUtils.downloadExcelCsv(fname, header, dataRows, { textColumns: [4, 7, 8, 12] });
          return;
        }
        const csvEsc = (v) => { const s = String(v == null ? '' : v); const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s; return `"${safe.replace(/"/g, '""')}"`; };
        const lines = [header.join(','), ...dataRows.map((r) => r.map(csvEsc).join(','))];
        const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fname;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      };
      wrappedExport.__ocaExtWrapped = true;
      global.exportExamRegCsv = wrappedExport;
    }

    const origUpdSt = global.updateStudentReadyAfterSlipApprove;
    if (typeof origUpdSt === 'function' && !origUpdSt.__ocaExtWrapped) {
      const wrappedUpd = async function (rcPayload, info, studentId) {
        if (String(studentId || '').startsWith('EX') || (info && info.extHsk)) {
          try {
            if (typeof _supabase !== 'undefined' && _supabase) {
              const refCode = String(studentId || '').trim().toUpperCase();
              const nextRcNo = (rcPayload && (rcPayload.receiptNo || rcPayload.receipt_no)) || (info && info.receiptNo) || '';
              const extPatch = { status: 'APPROVED', updated_at: new Date().toISOString() };
              if (nextRcNo) extPatch.receipt_no = nextRcNo;
              const { data: extUpdRows, error } = await _supabase.from('hsk_external_registrations').update(extPatch).eq('ref_code', refCode).select('ref_code');
              if (error || !Array.isArray(extUpdRows) || extUpdRows.length === 0) {
                console.error('[OcaExternalExamStaff] approve update failed/0-row:', error || '0 rows updated', refCode);
                if (typeof global.showToast === 'function') {
                  global.showToast('คำเตือน: อัปเดตสถานะผู้สมัครสอบ HSK ภายนอกไม่สำเร็จ', `ออกใบเสร็จแล้วแต่รายการ ${refCode} อาจยังค้างสถานะ PENDING กรุณาตรวจสอบ`, 'warning', 7000);
                }
              }
            }
          } catch (extErr) {
            console.error('[OcaExternalExamStaff] approve update error:', extErr);
            if (typeof global.showToast === 'function') {
              global.showToast('คำเตือน: อัปเดตสถานะผู้สมัครสอบ HSK ภายนอกไม่สำเร็จ', `เกิดข้อผิดพลาดระหว่างอัปเดตสถานะ ${String(studentId || '').trim().toUpperCase()}`, 'warning', 7000);
            }
          }
          return;
        }
        return origUpdSt.apply(this, arguments);
      };
      wrappedUpd.__ocaExtWrapped = true;
      global.updateStudentReadyAfterSlipApprove = wrappedUpd;
    }
  }

  // [v716] HSK / YCT Result Shipping Fee Config + Dedicated Print & Status Menu
  let _hskShipItemsCache = [];
  async function mountHskResultShippingConfigCard() {
    const view = document.getElementById('subviewCourseExams');
    if (!view || document.getElementById('cardHskResultShippingConfig')) return;
    const tblWrap = view.querySelector('.oca-table-scroll-container');
    const card = document.createElement('div');
    card.id = 'cardHskResultShippingConfig';
    card.style.cssText = 'background:rgba(3,105,161,0.07); border:1.5px solid rgba(3,105,161,0.35); border-radius:12px; padding:12px 14px; margin-bottom:14px;';
    card.innerHTML = [
      '<div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">',
      '<div><div style="font-size:13.5px; font-weight:800; color:var(--text-main);"><i class="fa-solid fa-truck-fast" style="color:#0369A1; margin-right:6px;"></i>ตั้งค่าค่าจัดส่งผลสอบ HSK / YCT (เหมาจ่ายต่อใบเสร็จ)</div><div style="font-size:11.5px; color:var(--text-muted);">ซิงก์ไปหน้าสมัครสอบทั้งนักศึกษา OCA และบุคคลภายนอกอัตโนมัติ (คิดครั้งเดียวต่อ 1 ใบเสร็จ)</div></div>',
      '<div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">',
      '<label style="display:inline-flex; align-items:center; gap:5px; font-size:12.5px; font-weight:700; color:var(--text-main); cursor:pointer;"><input type="checkbox" id="chkHskResultShippingEnabled" checked /> เปิดให้เลือกจัดส่งผลสอบ</label>',
      '<input type="number" id="inpHskResultShippingFee" class="oca-input" min="0" step="1" value="50" style="width:110px; height:34px; font-weight:800; font-size:13px;" aria-label="ค่าจัดส่งผลสอบบาท" />',
      '<span style="font-size:12.5px; font-weight:700; color:var(--text-muted);">บาท/ใบเสร็จ</span>',
      '<button type="button" id="btnSaveHskResultShippingFee" class="oca-btn-primary" style="display:none !important; height:34px; padding:0 14px; font-size:12.5px; background:#0369A1;" onclick="window.OcaExternalExamStaff.saveHskResultShippingFee()"><i class="fa-solid fa-floppy-disk"></i> บันทึกค่าจัดส่งผลสอบ</button>',
      '<span style="font-size:11.5px; font-weight:800; color:#065F46; background:#ECFDF5; border:1px solid #10B981; border-radius:999px; padding:3px 10px;"><i class="fa-solid fa-bolt"></i> บันทึกอัตโนมัติ</span>',
      '</div></div>'
    ].join('');
    if (tblWrap && tblWrap.parentNode) tblWrap.parentNode.insertBefore(card, tblWrap);
    else view.appendChild(card);
    let _hskShipTimer = null;
    const scheduleHskShipSave = () => {
      if (_hskShipTimer) clearTimeout(_hskShipTimer);
      _hskShipTimer = setTimeout(async () => {
        if (typeof global.ocaShowAutoSaveSlideToast === 'function') global.ocaShowAutoSaveSlideToast('saving', 'กำลังบันทึกค่าจัดส่งผลสอบ...');
        await saveHskResultShippingFee();
        if (typeof global.ocaShowAutoSaveSlideToast === 'function') global.ocaShowAutoSaveSlideToast('saved');
      }, 800);
    };
    document.getElementById('inpHskResultShippingFee')?.addEventListener('input', scheduleHskShipSave);
    document.getElementById('chkHskResultShippingEnabled')?.addEventListener('change', scheduleHskShipSave);
    if (typeof _supabase !== 'undefined' && _supabase) {
      try {
        const { data } = await _supabase.from('fee_settings').select('amount, mode').eq('key', 'hsk_result_shipping_fee').maybeSingle();
        if (data) {
          const inp = document.getElementById('inpHskResultShippingFee');
          const chk = document.getElementById('chkHskResultShippingEnabled');
          if (inp) inp.value = String(Math.max(0, Number(data.amount || 0)));
          if (chk) chk.checked = String(data.mode || 'always').toLowerCase() !== 'disabled';
        }
      } catch (_) {}
    }
  }

  async function saveHskResultShippingFee() {
    if (typeof _supabase === 'undefined' || !_supabase) return;
    const fee = Math.max(0, Number(document.getElementById('inpHskResultShippingFee')?.value || 0));
    const enabled = Boolean(document.getElementById('chkHskResultShippingEnabled')?.checked);
    try {
      const { error } = await _supabase.from('fee_settings').upsert([{
        key: 'hsk_result_shipping_fee',
        name: 'ค่าจัดส่งผลสอบ HSK / YCT (เหมาจ่ายต่อใบเสร็จ)',
        amount: fee,
        mode: enabled ? 'always' : 'disabled',
        updated_at: new Date().toISOString()
      }], { onConflict: 'key' });
      if (error) throw error;
      if (typeof global.ocaInvalidateFeeSettingsCache === 'function') global.ocaInvalidateFeeSettingsCache();
      global.broadcastOcaDataSync?.('fee_settings', 'UPSERT', { key: 'hsk_result_shipping_fee' });
      const syncInp = document.getElementById('inpCfgHskShippingFee'); if (syncInp) syncInp.value = String(fee);
      const syncChk = document.getElementById('chkCfgHskShippingEnabled'); if (syncChk) syncChk.checked = enabled;
      if (typeof global.logSecurityAuditAction === 'function') global.logSecurityAuditAction('HSK_SHIPPING_FEE_SAVED', `ตั้งค่าจัดส่งผลสอบ HSK/YCT: ฿${fee} (${enabled ? 'เปิด' : 'ปิด'})`, 1);
      if (typeof global.showToast === 'function') global.showToast('บันทึกค่าจัดส่งผลสอบเรียบร้อย', `฿${fee.toLocaleString()} (${enabled ? 'เปิดใช้งาน' : 'ปิดชั่วคราว'})`, 'success');
    } catch (err) {
      if (typeof global.showToast === 'function') global.showToast('บันทึกไม่สำเร็จ', (err && err.message) || String(err), 'error');
    }
  }

  async function loadHskResultShippingData() {
    const tbody = document.getElementById('tbodyHskResultShipping');
    if (tbody) tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:18px;color:#64748B;"><i class="fa-solid fa-spinner fa-spin"></i> กำลังโหลดรายชื่อจัดส่งผลสอบ...</td></tr>';
    if (typeof _supabase === 'undefined' || !_supabase) return;
    try {
      const [{ data: rcRows }, { data: extRows }, { data: stRows }] = await Promise.all([
        _supabase.from('receipts').select('receipt_no, student_id, buyer_name, item_name, address, delivery_method, shipping_fee, year_be, term, edit_notes, claim_status, created_at').gte('receipt_no', '6900000').or('delivery_method.eq.จัดส่งผลสอบ,edit_notes.ilike.%[HSK_SHIPPING:%').order('receipt_no', { ascending: false }).limit(1000),
        _supabase.from('hsk_external_registrations').select('ref_code, full_name_th, phone_number, shipping_address, result_shipping_fee, exam_items, exam_reg_codes, exam_month, receipt_no, year_be, term, created_at').eq('status', 'APPROVED').eq('result_delivery_method', 'จัดส่งผลสอบ').order('created_at', { ascending: false }).limit(500),
        _supabase.from('fee_settings').select('key, name, mode, updated_at').like('key', 'hsk_ship_status:%').limit(1000)
      ]);
      const statusMap = new Map((stRows || []).map((r) => [String(r.key || '').replace(/^hsk_ship_status:/, ''), { mode: String(r.mode || 'PENDING_PRINT'), note: String(r.name || ''), updatedAt: r.updated_at || '' }]));
      const extByRc = new Map((extRows || []).filter((e) => e.receipt_no).map((e) => [String(e.receipt_no), e]));
      const ocaShipSids = Array.from(new Set((rcRows || []).filter((r) => r && r.student_id && !/^EX/i.test(String(r.student_id))).map((r) => String(r.student_id).trim())));
      const stPhoneMap = new Map();
      if (ocaShipSids.length > 0) {
        for (let i = 0; i < ocaShipSids.length; i += 200) {
          const { data: pRows } = await _supabase.from('students').select('student_id, phone_number').in('student_id', ocaShipSids.slice(i, i + 200));
          (pRows || []).forEach((s) => { if (s && s.student_id && s.phone_number) stPhoneMap.set(String(s.student_id).trim(), String(s.phone_number).trim()); });
        }
      }
      const items = [];
      const seen = new Set();
      (rcRows || []).forEach((r) => {
        if (!r || !r.receipt_no) return;
        const notes = String(r.edit_notes || '');
        if (String(r.claim_status || '').toUpperCase() === 'VOIDED' || notes.includes('[ยกเลิกใบเสร็จ')) return;
        seen.add(String(r.receipt_no));
        const ext = extByRc.get(String(r.receipt_no));
        const st = statusMap.get(String(r.receipt_no)) || { mode: 'PENDING_PRINT', note: '' };
        items.push({
          receiptNo: String(r.receipt_no),
          idCode: ext ? String(ext.ref_code) : String(r.student_id || '-'),
          isExt: Boolean(ext || !r.student_id || /^EX/i.test(String(r.student_id || ''))),
          name: ext ? String(ext.full_name_th || r.buyer_name || '-') : String(r.buyer_name || '-'),
          phone: ext ? String(ext.phone_number || '-') : (stPhoneMap.get(String(r.student_id || '').trim()) || '-'),
          examLabel: String(r.item_name || 'HSK/YCT'),
          examRegCode: (ext && Array.isArray(ext.exam_reg_codes) && ext.exam_reg_codes.length) ? ext.exam_reg_codes.join(', ') : extractHskCodesFromNotes(notes).join(', '),
          examMonth: (ext && ext.exam_month) || deriveExamMonthKey(r.created_at || ''),
          address: String((ext && ext.shipping_address) || r.address || '-'),
          yearBE: String(r.year_be || ''),
          status: st.mode,
          statusNote: st.note
        });
      });
      (extRows || []).forEach((e) => {
        const key = String(e.receipt_no || e.ref_code || '');
        if (!key || seen.has(key)) return;
        const st = statusMap.get(key) || { mode: 'PENDING_PRINT', note: '' };
        const eList = Array.isArray(e.exam_items) ? e.exam_items.map((x) => x && x.name || '').filter(Boolean).join(', ') : 'HSK/YCT';
        items.push({
          receiptNo: key,
          idCode: String(e.ref_code || '-'),
          isExt: true,
          name: String(e.full_name_th || '-'),
          phone: String(e.phone_number || '-'),
          examLabel: eList || 'HSK/YCT',
          examRegCode: Array.isArray(e.exam_reg_codes) ? e.exam_reg_codes.join(', ') : '',
          examMonth: e.exam_month || deriveExamMonthKey(e.created_at || ''),
          address: String(e.shipping_address || '-'),
          yearBE: String(e.year_be || ''),
          status: st.mode,
          statusNote: st.note
        });
      });
      _hskShipItemsCache = items;
      const shipMonths = Array.from(new Set(items.map((x) => x.examMonth).filter(Boolean))).sort().reverse();
      const smSel = document.getElementById('selHskShipMonth');
      if (smSel) {
        const prevSm = smSel.value || 'ALL';
        smSel.innerHTML = '<option value="ALL">ทุกเดือน</option>' + shipMonths.map((mk) => `<option value="${mk}">รอบเดือน ${mk}</option>`).join('');
        smSel.value = shipMonths.includes(prevSm) || prevSm === 'ALL' ? prevSm : 'ALL';
      }
      const pendCnt = items.filter((x) => x.status === 'PENDING_PRINT').length;
      const sb = document.getElementById('badgeSubHskShipping');
      if (sb) { sb.textContent = String(pendCnt); sb.style.display = pendCnt > 0 ? 'inline-flex' : 'none'; }
      renderHskResultShippingTable();
    } catch (err) {
      if (tbody) tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:18px;color:#DC2626;">โหลดข้อมูลไม่สำเร็จ: ${esc((err && err.message) || err)}</td></tr>`;
    }
  }

  function renderHskResultShippingTable() {
    const tbody = document.getElementById('tbodyHskResultShipping');
    if (!tbody) return;
    const yVal = document.getElementById('selHskShipYear')?.value || 'ALL';
    const mVal = document.getElementById('selHskShipMonth')?.value || 'ALL';
    const stVal = document.getElementById('selHskShipStatus')?.value || 'PENDING_PRINT';
    const q = String(document.getElementById('inpHskShipSearch')?.value || '').trim().toLowerCase();
    const list = _hskShipItemsCache.filter((it) => {
      if (yVal !== 'ALL' && it.yearBE !== yVal) return false;
      if (mVal !== 'ALL' && String(it.examMonth || '') !== mVal) return false;
      if (stVal !== 'ALL' && it.status !== stVal) return false;
      if (q && !`${it.receiptNo} ${it.idCode} ${it.examRegCode || ''} ${it.name} ${it.examLabel} ${it.address}`.toLowerCase().includes(q)) return false;
      return true;
    });
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;color:#64748B;">ไม่พบรายการจัดส่งผลสอบตามเงื่อนไขที่เลือก</td></tr>';
      return;
    }
    tbody.innerHTML = list.map((it) => {
      const badge = it.status === 'SHIPPED'
        ? '<span style="background:#DCFCE7;color:#166534;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;">จัดส่งแล้ว</span>'
        : (it.status === 'PRINTED'
          ? '<span style="background:#DBEAFE;color:#1E3A8A;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;">พิมพ์ใบปะหน้าแล้ว</span>'
          : '<span style="background:#FEF3C7;color:#92400E;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;">รอพิมพ์ใบปะหน้า</span>');
      const audBadge = it.isExt
        ? '<span style="background:#FEF3C7;color:#92400E;padding:1px 6px;border-radius:999px;font-size:10.5px;font-weight:800;">บุคคลภายนอก</span>'
        : '<span style="background:#DBEAFE;color:#1E3A8A;padding:1px 6px;border-radius:999px;font-size:10.5px;font-weight:800;">น.ศ. OCA</span>';
      return `<tr>
        <td style="padding:8px;text-align:center;"><input type="checkbox" class="chk-hsk-ship-row" value="${esc(it.receiptNo)}" aria-label="เลือก ${esc(it.receiptNo)}" /></td>
        <td style="padding:8px;font-family:monospace;font-weight:800;white-space:nowrap;">${esc(it.receiptNo)}</td>
        <td style="padding:8px;white-space:nowrap;">${audBadge} <span style="font-family:monospace;font-weight:700;">${esc(it.idCode)}</span></td>
        <td style="padding:8px;"><strong>${esc(it.name)}</strong><div style="font-size:11px;color:#475569;">โทร: ${esc(it.phone)}</div></td>
        <td style="padding:8px;">${esc(it.examLabel)}${it.examRegCode ? `<div style="margin-top:2px;">${formatHskCodeBadgeHtml(it.examRegCode)}</div>` : ''}</td>
        <td style="padding:8px;max-width:260px;">${esc(it.address)}</td>
        <td style="padding:8px;white-space:nowrap;">${badge}${it.statusNote ? `<div style="font-size:10px;color:#64748B;margin-top:2px;">${esc(it.statusNote)}</div>` : ''}</td>
      </tr>`;
    }).join('');
  }

  function toggleAllHskShipCheckboxes(checked) {
    document.querySelectorAll('.chk-hsk-ship-row').forEach((c) => { c.checked = Boolean(checked); });
  }

  async function printHskShippingLabels() {
    const selectedNos = Array.from(document.querySelectorAll('.chk-hsk-ship-row:checked')).map((c) => c.value);
    if (!selectedNos.length) {
      if (typeof global.showToast === 'function') global.showToast('กรุณาเลือกรายการก่อนพิมพ์', 'ติ๊กเลือกอย่างน้อย 1 รายการ', 'warning');
      return;
    }
    const items = _hskShipItemsCache.filter((x) => selectedNos.includes(x.receiptNo));
    const win = global.open('', '_blank', 'width=960,height=720');
    if (win) {
      const cards = items.map((it) => `<div class="lbl"><div class="hdr">ผู้ส่ง: สถาบันวิทยสถานแห่งวัฒนธรรมตะวันออก (OCA)</div><div class="rc">ใบเสร็จ: <strong>${esc(it.receiptNo)}</strong> • ${esc(it.idCode)}${it.examRegCode ? ` • <strong>${esc(it.examRegCode)}</strong>` : ''}</div><div class="rcpt"><strong>ผู้รับ: ${esc(it.name)}</strong></div><div class="addr">${esc(it.address)}</div><div class="ph">โทร: ${esc(it.phone)}</div><div class="ex">ผลสอบ: ${esc(it.examLabel)}</div></div>`).join('');
      win.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>ใบปะหน้าจัดส่งผลสอบ HSK/YCT</title><style>@page{size:A4;margin:8mm;}body{font-family:sans-serif;margin:0;}.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;}.lbl{border:1.5px solid #0f172a;border-radius:6px;padding:10px 12px;height:66mm;box-sizing:border-box;page-break-inside:avoid;font-size:12px;line-height:1.45;}.hdr{font-size:10.5px;color:#475569;border-bottom:1px dashed #cbd5e1;padding-bottom:3px;margin-bottom:4px;}.rc{font-size:11px;color:#0369a1;margin-bottom:3px;}.rcpt{font-size:14px;margin-bottom:3px;}.addr{min-height:20mm;}.ph{font-weight:700;}.ex{margin-top:4px;font-size:11px;color:#334155;border-top:1px dashed #cbd5e1;padding-top:3px;}</style></head><body><div class="grid">${cards}</div><script>window.onload=function(){window.print();};</script></body></html>`);
      win.document.close();
    }
    const staff = (typeof global.getSavedCurrentUser === 'function' && global.getSavedCurrentUser()?.username) || 'staff';
    const stamp = `พิมพ์ ${new Date().toLocaleDateString('th-TH')} โดย ${staff}`.slice(0, 90);
    const upRows = items.filter((it) => it.status !== 'SHIPPED').map((it) => ({
      key: 'hsk_ship_status:' + it.receiptNo,
      name: stamp,
      amount: 0,
      mode: 'PRINTED',
      updated_at: new Date().toISOString()
    }));
    if (upRows.length > 0 && typeof _supabase !== 'undefined' && _supabase) {
      const { error } = await _supabase.from('fee_settings').upsert(upRows, { onConflict: 'key' });
      if (error) console.warn('[printHskShippingLabels] status update err:', error.message);
      else global.broadcastOcaDataSync?.('fee_settings', 'UPSERT', { key: 'hsk_ship_status:batch' });
      if (typeof global.logSecurityAuditAction === 'function') global.logSecurityAuditAction('HSK_SHIPPING_LABELS_PRINTED', `พิมพ์ใบปะหน้าจัดส่งผลสอบ HSK/YCT จำนวน ${upRows.length} ใบ`, upRows.length);
    }
    await loadHskResultShippingData();
  }

  async function markHskShippingDispatched() {
    const selectedNos = Array.from(document.querySelectorAll('.chk-hsk-ship-row:checked')).map((c) => c.value);
    if (!selectedNos.length) {
      if (typeof global.showToast === 'function') global.showToast('กรุณาเลือกรายการ', 'ติ๊กเลือกอย่างน้อย 1 รายการ', 'warning');
      return;
    }
    const staff = (typeof global.getSavedCurrentUser === 'function' && global.getSavedCurrentUser()?.username) || 'staff';
    const stamp = `จัดส่งแล้ว ${new Date().toLocaleDateString('th-TH')} โดย ${staff}`.slice(0, 90);
    const upRows = selectedNos.map((no) => ({
      key: 'hsk_ship_status:' + no,
      name: stamp,
      amount: 0,
      mode: 'SHIPPED',
      updated_at: new Date().toISOString()
    }));
    if (typeof _supabase !== 'undefined' && _supabase) {
      const { error } = await _supabase.from('fee_settings').upsert(upRows, { onConflict: 'key' });
      if (error) {
        if (typeof global.showToast === 'function') global.showToast('อัปเดตสถานะไม่สำเร็จ', error.message, 'error');
        return;
      }
      global.broadcastOcaDataSync?.('fee_settings', 'UPSERT', { key: 'hsk_ship_status:dispatched' });
      if (typeof global.logSecurityAuditAction === 'function') global.logSecurityAuditAction('HSK_SHIPPING_DISPATCHED', `ยืนยันจัดส่งผลสอบ HSK/YCT แล้ว ${upRows.length} รายการ`, upRows.length);
      if (typeof global.showToast === 'function') global.showToast('ยืนยันจัดส่งแล้ว', `${upRows.length} รายการ`, 'success');
    }
    await loadHskResultShippingData();
  }

  function resolvePublicPhotoUrl(path) {
    const p = String(path || '').trim();
    if (!p) return '';
    if (/^https?:\/\//i.test(p) || p.startsWith('data:')) return p;
    const base = (global.SUPABASE_URL || 'https://bapsvgjgexjhqnykilse.supabase.co').replace(/\/$/, '');
    return `${base}/storage/v1/object/public/student-photos/${p.replace(/^\/+/, '')}`;
  }

  function exportHskShippingCsv() {
    const yVal = document.getElementById('selHskShipYear')?.value || 'ALL';
    const mVal = document.getElementById('selHskShipMonth')?.value || 'ALL';
    const stVal = document.getElementById('selHskShipStatus')?.value || 'PENDING_PRINT';
    const q = String(document.getElementById('inpHskShipSearch')?.value || '').trim().toLowerCase();
    const list = _hskShipItemsCache.filter((it) => {
      if (yVal !== 'ALL' && it.yearBE !== yVal) return false;
      if (mVal !== 'ALL' && String(it.examMonth || '') !== mVal) return false;
      if (stVal !== 'ALL' && it.status !== stVal) return false;
      if (q && !`${it.receiptNo} ${it.idCode} ${it.examRegCode || ''} ${it.name} ${it.examLabel} ${it.address}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const headers = ['เลขใบเสร็จ', 'ประเภท', 'รหัสผู้สมัคร', 'รหัสสมัครสอบ', 'รอบเดือน', 'ชื่อผู้รับ', 'เบอร์โทร', 'รายการสอบ', 'ที่อยู่จัดส่ง', 'สถานะ', 'หมายเหตุ'];
    const rows = list.map((it) => [it.receiptNo, it.isExt ? 'บุคคลภายนอก' : 'น.ศ. OCA', it.idCode, it.examRegCode || '', it.examMonth || '', it.name, it.phone, it.examLabel, it.address, it.status, it.statusNote || '']);
    const fname = `OCA_HSK_Shipping_${mVal}_${stVal}.csv`;
    if (global.OcaSharedUtils && typeof global.OcaSharedUtils.downloadExcelCsv === 'function') {
      global.OcaSharedUtils.downloadExcelCsv(fname, headers, rows, { textColumns: [0, 2, 6] });
    }
  }

  // [v745/v757] Exam Seat Quota Panel (#subviewCourseExams) + Kiosk Per-Level Lock Panel + Batch Print All Month Exam Rooms
  let _examSeatMap = {};
  let _examSeatUsage = {};
  let _examSeatLoadedOnce = false;

  function _stripHskk(s) {
    return String(s || '').replace(/\+HSKK[0-9A-Za-z]*/gi, '').trim();
  }

  async function loadExamSeatConfigAndUsage() {
    if (!global.currentLoggedInUser && typeof global.getSavedCurrentUser === 'function') global.currentLoggedInUser = global.getSavedCurrentUser();
    if (typeof _supabase === 'undefined' || !_supabase || !global.currentLoggedInUser) return;
    try {
      if (!Array.isArray(global._ocaExamConfigs) || global._ocaExamConfigs.length === 0) {
        if (typeof global.loadExamConfigsFromDb === 'function') {
          await global.loadExamConfigsFromDb(false);
        }
        if (!Array.isArray(global._ocaExamConfigs) || global._ocaExamConfigs.length === 0) {
          const { data: cfgRows, error: cfgErr } = await _supabase.from('fee_settings').select('key, name, amount, mode').like('key', 'exam_cfg:%');
          if (!cfgErr && Array.isArray(cfgRows) && cfgRows.length > 0 && typeof global.parseExamAndLockRowsFromFeeSettings === 'function') {
            global.parseExamAndLockRowsFromFeeSettings(cfgRows);
          }
        }
      }
      const [seatRes, useRes] = await Promise.all([
        _supabase.from('fee_settings').select('key, name, amount, mode').like('key', 'exam_seat:%'),
        _supabase.rpc('get_exam_seat_usage')
      ]);
      const map = {};
      if (!seatRes.error && Array.isArray(seatRes.data)) {
        seatRes.data.forEach((r) => {
          const suffix = String(r.key || '').replace(/^exam_seat:/, '').trim();
          if (suffix) map[suffix] = { maxSeats: Math.max(0, Number(r.amount || 0)), locked: String(r.mode || '').toLowerCase() === 'locked', name: r.name || '' };
        });
      }
      _examSeatMap = map;
      _examSeatUsage = (useRes && !useRes.error && useRes.data && typeof useRes.data === 'object') ? useRes.data : {};
    } catch (seatErr) {
      console.warn('[loadExamSeatConfigAndUsage] warn:', seatErr && seatErr.message ? seatErr.message : seatErr);
    } finally {
      _examSeatLoadedOnce = true;
    }
  }

  async function saveExamSeatSetting(suffix, label, maxSeats, locked) {
    if (typeof _supabase === 'undefined' || !_supabase || !suffix) return;
    const cleanMax = Math.max(0, Math.floor(Number(maxSeats || 0)));
    const mode = locked ? 'locked' : 'open';
    const { error } = await _supabase.from('fee_settings').upsert([{
      key: `exam_seat:${suffix}`,
      name: `ที่นั่งสอบ ${_stripHskk(label)}`.slice(0, 90),
      amount: cleanMax,
      mode,
      updated_at: new Date().toISOString()
    }], { onConflict: 'key' });
    if (error) {
      if (typeof global.showToast === 'function') global.showToast('บันทึกที่นั่งไม่สำเร็จ', error.message, 'error');
      return;
    }
    _examSeatMap[suffix] = { maxSeats: cleanMax, locked, name: `ที่นั่งสอบ ${_stripHskk(label)}` };
    if (typeof global.ocaInvalidateFeeSettingsCache === 'function') global.ocaInvalidateFeeSettingsCache();
    if (typeof global.broadcastOcaDataSync === 'function') global.broadcastOcaDataSync('fee_settings');
    if (typeof global.showToast === 'function') {
      global.showToast(locked ? `ล็อกระดับ ${_stripHskk(label)} แล้ว` : `บันทึกที่นั่ง ${_stripHskk(label)} แล้ว`, cleanMax > 0 ? `สูงสุด ${cleanMax} ที่นั่ง` : 'ไม่จำกัดที่นั่ง', 'success', 2400);
    }
    renderHskSeatQuotaPanels();
  }

  function _getActiveExamItemsForQuota() {
    const raw = Array.isArray(global._ocaExamConfigs) ? global._ocaExamConfigs : [];
    return raw.map((it) => {
      const suffix = String(it.id || '').replace(/^exam_cfg:/, '').trim();
      const grp = String(it.group || 'HSK').trim();
      const lvl = _stripHskk(it.level || suffix);
      const fmt = String(it.format || 'Paper').trim();
      const booked = Number(_examSeatUsage[suffix.toLowerCase()] || _examSeatUsage[`${lvl.toLowerCase()}|${fmt.toLowerCase()}`] || 0);
      const seat = _examSeatMap[suffix] || { maxSeats: 0, locked: false };
      const isFull = seat.maxSeats > 0 && booked >= seat.maxSeats;
      return { suffix, grp, lvl, fmt, label: `${grp} ${lvl} (${fmt})`, booked, maxSeats: seat.maxSeats, locked: seat.locked, isFull };
    }).filter((x) => x.suffix);
  }

  function renderHskSeatQuotaPanels() {
    const items = _getActiveExamItemsForQuota();
    // 1. #cardHskSeatQuotaPanel in #subviewCourseExams
    const p1 = document.getElementById('tbodyHskSeatQuota');
    if (p1) {
      p1.innerHTML = items.length === 0
        ? '<tr><td colspan="5" style="text-align:center;padding:12px;color:#64748B;">ยังไม่มีรายการรอบสอบ — กรุณาเพิ่มรอบสอบด้านล่าง</td></tr>'
        : items.map((it) => {
          const stBadge = it.locked
            ? '<span style="background:#FEF3C7;color:#92400E;border:1px solid #F59E0B;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;">ล็อกปิดรับ</span>'
            : (it.isFull
              ? `<span style="background:#FEE2E2;color:#991B1B;border:1px solid #FCA5A5;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;">เต็ม (${it.booked}/${it.maxSeats})</span>`
              : `<span style="background:#ECFDF5;color:#065F46;border:1px solid #10B981;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;">${it.maxSeats > 0 ? `ว่าง ${it.maxSeats - it.booked}/${it.maxSeats}` : `เปิดรับ (${it.booked} คน)`}</span>`);
          return `<tr style="border-bottom:1px solid #E2E8F0;">
            <td style="padding:7px 8px;font-weight:800;color:#0F172A;">${esc(it.label)}</td>
            <td style="padding:7px 8px;text-align:center;font-family:monospace;font-weight:700;">${it.booked}</td>
            <td style="padding:7px 8px;text-align:center;"><input type="number" min="0" step="1" value="${it.maxSeats}" data-seat-inp="${esc(it.suffix)}" onchange="window.OcaExternalExamStaff.saveExamSeatSetting('${esc(it.suffix)}','${esc(it.label)}',this.value,${it.locked ? 'true' : 'false'})" style="width:74px;height:30px;border:1px solid #94A3B8;border-radius:6px;text-align:center;font-weight:800;" title="0 = ไม่จำกัดที่นั่ง" /></td>
            <td style="padding:7px 8px;text-align:center;">${stBadge}</td>
            <td style="padding:7px 8px;text-align:center;"><button type="button" onclick="window.OcaExternalExamStaff.saveExamSeatSetting('${esc(it.suffix)}','${esc(it.label)}',${it.maxSeats},${it.locked ? 'false' : 'true'})" style="padding:4px 10px;border-radius:7px;border:none;cursor:pointer;font-size:11.5px;font-weight:800;background:${it.locked ? '#047857' : '#B91C1C'};color:#FFFFFF;">${it.locked ? 'ปลดล็อกเปิดรับ' : 'ล็อกปิดรับ'}</button></td>
          </tr>`;
        }).join('');
    }
    // 2. #cardKioskExamLevelLocks in Kiosk Category Locks view
    const p2 = document.getElementById('gridKioskExamLevelLocks');
    if (p2) {
      const emptyMsg = _examSeatLoadedOnce
        ? 'ยังไม่มีรายการรอบสอบที่ตั้งค่าไว้ (เพิ่มได้ที่เมนู ตั้งค่ารอบสอบ)'
        : 'กำลังโหลดรายการระดับสอบ...';
      p2.innerHTML = items.length === 0
        ? `<div style="font-size:12px;color:#64748B;padding:8px;">${emptyMsg}</div>`
        : items.map((it) => {
          const isClosed = it.locked || it.isFull;
          return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:10px;border:1.5px solid ${isClosed ? '#FCA5A5' : '#86EFAC'};background:${isClosed ? '#FEF2F2' : '#F0FDF4'};">
            <div>
              <div style="font-size:12.5px;font-weight:800;color:#0F172A;">${esc(it.label)}</div>
              <div style="font-size:11px;color:${isClosed ? '#991B1B' : '#065F46'};font-weight:700;">${it.locked ? 'ล็อกด้วยมือ' : (it.isFull ? `เต็มแล้ว (${it.booked}/${it.maxSeats})` : (it.maxSeats > 0 ? `ว่าง ${it.maxSeats - it.booked}/${it.maxSeats} ที่นั่ง` : `เปิดรับ (${it.booked} คน)`))}</div>
            </div>
            <button type="button" onclick="window.OcaExternalExamStaff.saveExamSeatSetting('${esc(it.suffix)}','${esc(it.label)}',${it.maxSeats},${it.locked ? 'false' : 'true'})" style="padding:5px 10px;border-radius:8px;border:none;cursor:pointer;font-size:11.5px;font-weight:800;white-space:nowrap;background:${it.locked ? '#047857' : '#DC2626'};color:#FFFFFF;">${it.locked ? 'เปิดรับ' : 'ล็อกระดับ'}</button>
          </div>`;
        }).join('');
    }
  }

  function mountHskSeatQuotaAndKioskLocks() {
    if (typeof document === 'undefined') return;
    const examView = document.getElementById('subviewCourseExams');
    if (examView && !document.getElementById('cardHskSeatQuotaPanel')) {
      const card = document.createElement('div');
      card.id = 'cardHskSeatQuotaPanel';
      card.style.cssText = 'margin:12px 0;padding:12px 14px;border:1.5px solid #0284C7;border-radius:12px;background:#F0F9FF;color:#0F172A;';
      card.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
          <div style="font-size:13.5px;font-weight:800;color:#0369A1;"><i class="fa-solid fa-chair" style="margin-right:6px;"></i>กำหนดจำนวนที่นั่งสอบ &amp; ล็อกรายระดับ (HSK / YCT)</div>
          <span style="font-size:11.5px;color:#475569;">ใส่ 0 = ไม่จำกัด • เชื่อมตรงกับหน้าควบคุมหมวด &amp; ระบบสมัครออนไลน์</span>
        </div>
        <div class="oca-table-scroll-container" style="max-height:320px;overflow:auto;border:1px solid #CBD5E1;border-radius:8px;background:#FFFFFF;">
          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead><tr style="background:#F1F5F9;color:#0F172A;"><th style="padding:7px 8px;text-align:left;position:sticky;top:0;background:#F1F5F9;">ระดับ / รูปแบบ</th><th style="padding:7px 8px;text-align:center;position:sticky;top:0;background:#F1F5F9;">สมัครแล้ว</th><th style="padding:7px 8px;text-align:center;position:sticky;top:0;background:#F1F5F9;">ที่นั่งสูงสุด</th><th style="padding:7px 8px;text-align:center;position:sticky;top:0;background:#F1F5F9;">สถานะ</th><th style="padding:7px 8px;text-align:center;position:sticky;top:0;background:#F1F5F9;">จัดการ</th></tr></thead>
            <tbody id="tbodyHskSeatQuota"></tbody>
          </table>
        </div>`;
      const tblWrap = examView.querySelector('.oca-table-scroll-container');
      if (tblWrap && tblWrap.parentNode) tblWrap.parentNode.insertBefore(card, tblWrap);
      else examView.appendChild(card);
    }
    const kioskView = document.getElementById('subviewCourseKioskLocks') || (document.getElementById('tbodyKioskCategoryLocks') && document.getElementById('tbodyKioskCategoryLocks').closest('.oca-chart-card'));
    if (kioskView && !document.getElementById('cardKioskExamLevelLocks')) {
      const kCard = document.createElement('div');
      kCard.id = 'cardKioskExamLevelLocks';
      kCard.style.cssText = 'display:none;margin:14px 0;padding:12px 14px;border:1.5px solid #D97706;border-radius:12px;background:#FFFBEB;color:#0F172A;';
      kCard.setAttribute('aria-hidden', 'true');
      kCard.innerHTML = `<div style="font-size:13.5px;font-weight:800;color:#92400E;margin-bottom:8px;"><i class="fa-solid fa-lock" style="margin-right:6px;"></i>ควบคุมล็อก/ปลดล็อกรายระดับสอบ (HSK / YCT)</div>
        <div id="gridKioskExamLevelLocks" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;"></div>`;
      kioskView.appendChild(kCard);
    }
    const roomView = document.getElementById('subviewReportExamRooms');
    if (roomView && !document.getElementById('btnPrintAllMonthExamRooms')) {
      const singleBtn = roomView.querySelector('button[onclick*="printExamRoomsByLevelReport"]');
      if (singleBtn && singleBtn.parentNode) {
        const bAll = document.createElement('button');
        bAll.type = 'button';
        bAll.id = 'btnPrintAllMonthExamRooms';
        bAll.className = 'oca-btn-gold-submit';
        bAll.style.cssText = 'height:34px;padding:0 14px;font-size:12.5px;background:#0F3D2E;color:#FFFFFF;border:1.5px solid #D7A600;display:inline-flex;align-items:center;gap:6px;cursor:pointer;';
        bAll.innerHTML = '<i class="fa-solid fa-layer-group"></i> พิมพ์ใบแจ้งห้องสอบทั้งหมดของเดือนนี้ (A4)';
        bAll.onclick = () => { printAllMonthExamRoomsNow(); };
        singleBtn.parentNode.insertBefore(bAll, singleBtn);
      }
    }
    loadExamSeatConfigAndUsage().then(renderHskSeatQuotaPanels);
    ['loadKioskCategoryLocksFromDb', 'loadExamConfigsFromDb'].forEach((fnName) => {
      const orig = global[fnName];
      if (typeof orig === 'function' && !orig.__ocaSeatHooked) {
        const wrapped = async function () {
          const res = await orig.apply(this, arguments);
          loadExamSeatConfigAndUsage().then(renderHskSeatQuotaPanels);
          return res;
        };
        wrapped.__ocaSeatHooked = true;
        global[fnName] = wrapped;
      }
    });
  }

  function printAllMonthExamRoomsNow() {
    const tbody = document.getElementById('tbodyReportExamRooms');
    const trs = tbody ? Array.from(tbody.querySelectorAll('tr')).filter((tr) => tr.querySelectorAll('td').length >= 8) : [];
    if (trs.length === 0) {
      if (typeof global.showToast === 'function') global.showToast('ไม่พบข้อมูล', 'กรุณาดึงรายชื่อผู้เข้าสอบก่อนสั่งพิมพ์', 'warning');
      return;
    }
    const groups = new Map();
    trs.forEach((tr) => {
      const tds = Array.from(tr.querySelectorAll('td')).map((td) => td.textContent.trim());
      const [, sid, name, lvl, fmt, exDate, exTime, room] = tds;
      const cleanLvl = _stripHskk(lvl);
      const key = `${cleanLvl}|${fmt}|${room}|${exDate}`;
      if (!groups.has(key)) groups.set(key, { lvl: cleanLvl, fmt, room, exDate, exTime, rows: [] });
      groups.get(key).rows.push({ sid, name, lvl: cleanLvl, fmt, exDate, exTime, room });
    });
    const list = Array.from(groups.values()).sort((a, b) => a.lvl.localeCompare(b.lvl, undefined, { numeric: true }) || a.fmt.localeCompare(b.fmt) || a.room.localeCompare(b.room));
    const hdr = (typeof global.buildOfficialOcaPrintHeaderHtml === 'function')
      ? global.buildOfficialOcaPrintHeaderHtml('ใบแจ้งห้องสอบ HSK / YCT (พิมพ์ทั้งหมดประจำเดือน)', '')
      : '<h2 style="text-align:center;">ใบแจ้งห้องสอบ HSK / YCT</h2>';
    const pagesHtml = list.map((g, idx) => {
      const brk = idx < list.length - 1 ? 'page-break-after:always;break-after:page;' : '';
      const rowsHtml = g.rows.map((r, ri) => `<tr><td style="text-align:center;">${ri + 1}</td><td style="font-family:monospace;font-weight:700;">${esc(r.sid)}</td><td>${esc(r.name)}</td><td style="text-align:center;">${esc(r.lvl)}</td><td style="text-align:center;">${esc(r.fmt)}</td></tr>`).join('');
      return `<div style="font-family:'Prompt','Sarabun',sans-serif;color:#0F172A;${brk}">
        ${hdr}
        <div style="display:flex;justify-content:space-between;align-items:center;margin:8px 0;font-size:13px;">
          <div><strong>ระดับ:</strong> ${esc(g.lvl)} (${esc(g.fmt)}) &nbsp;|&nbsp; <strong>วันสอบ:</strong> ${esc(g.exDate)} &nbsp;|&nbsp; <strong>เวลา:</strong> ${esc(g.exTime)}</div>
          <div style="font-size:18px;font-weight:800;text-decoration:underline;">ห้องสอบ ${esc(g.room)}</div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr style="background:#F1F5F9;"><th style="width:45px;text-align:center;border:1px solid #334155;padding:5px;">ลำดับ</th><th style="width:130px;border:1px solid #334155;padding:5px;">รหัสผู้สมัคร/น.ศ.</th><th style="border:1px solid #334155;padding:5px;">ชื่อ-นามสกุล</th><th style="width:100px;text-align:center;border:1px solid #334155;padding:5px;">ระดับสอบ</th><th style="width:90px;text-align:center;border:1px solid #334155;padding:5px;">รูปแบบ</th></tr></thead><tbody>${rowsHtml.replace(/<td/g, '<td style="border:1px solid #334155;padding:5px;"')}</tbody></table>
        <div style="display:flex;justify-content:space-between;margin-top:12px;font-size:11.5px;"><span>รวมผู้เข้าสอบในห้องนี้: <strong>${g.rows.length} คน</strong></span><span>หน้าที่ : ${idx + 1} / ${list.length}</span></div>
      </div>`;
    }).join('');
    const win = global.open('', '_blank', 'width=980,height=740');
    if (!win) return;
    win.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>ใบแจ้งห้องสอบทั้งหมด - OCA</title><style>@page{size:A4 portrait;margin:8mm;}body{margin:0;padding:2mm;}</style></head><body>${pagesHtml}<script>window.onload=function(){window.print();};</script></body></html>`);
    win.document.close();
  }

  // [v744] Standard 2-step delete confirmation for HSK/YCT Exam Config (Warning Popup -> Security PIN)
  function installHskDeleteTwoStepGuard() {
    if (typeof global.deleteExamConfigItem !== 'function' || global.deleteExamConfigItem.__ocaTwoStepPinWrapped) return;
    const origDel = global.deleteExamConfigItem;
    const wrappedDel = async function (id) {
      if (!id) return;
      const item = (Array.isArray(global._ocaExamConfigs) ? global._ocaExamConfigs : []).find((x) => x && String(x.id) === String(id));
      const label = item ? `${item.name || item.title || item.code || id}` : `ID: ${id}`;
      if (typeof global.showConfirmModal === 'function') {
        const ok = await global.showConfirmModal(`ยืนยันการลบรอบสอบ "${label}" ใช่หรือไม่? การลบไม่สามารถย้อนกลับได้ (ขั้นตอนถัดไปจะต้องกรอกรหัส PIN ความปลอดภัย)`);
        if (!ok) return;
      }
      return origDel.apply(this, arguments);
    };
    wrappedDel.__ocaTwoStepPinWrapped = true;
    global.deleteExamConfigItem = wrappedDel;
  }

  // [v769] Item 31: Full HSK/YCT Per-Level Lock Modal inside HSK Center (per approved preview)
  let _hskLockFilter = 'ALL';
  function _renderHskCenterLevelLocksModalContent() {
    const items = _getActiveExamItemsForQuota();
    const info = (typeof global.getKioskCategoryLockInfo === 'function') ? global.getKioskCategoryLockInfo('exam') : { locked: false };
    const mBar = document.getElementById('hskLockMasterBar');
    const mBtn = document.getElementById('hskLockMasterBtn');
    const mDesc = document.getElementById('hskLockMasterDesc');
    if (mBar && mBtn && mDesc) {
      mBar.style.borderColor = info.locked ? '#FCA5A5' : '#6EE7B7';
      mBar.style.background = info.locked ? '#FEF2F2' : '#ECFDF5';
      mBtn.style.background = info.locked ? '#047857' : '#DC2626';
      mBtn.textContent = info.locked ? 'ปลดล็อกทั้งหมวดสอบ' : 'ล็อกทั้งหมวดสอบ';
      mDesc.textContent = info.locked
        ? 'ปิดรับสมัครสอบทั้งหมดชั่วคราว (ระบบนักศึกษาและบุคคลภายนอกถูกปิด)'
        : 'เปิดรับสมัครตามปกติ (ควบคุมแยกแต่ละระดับได้ด้านล่าง)';
    }
    const list = items.filter((it) => {
      const g = String(it.grp || '').toUpperCase();
      const l = String(it.lvl || '').toUpperCase();
      if (_hskLockFilter === 'ALL') return true;
      if (_hskLockFilter === 'LOCKED') return Boolean(it.locked);
      if (_hskLockFilter === 'HSKK') return g.includes('HSKK') || l.includes('HSKK');
      if (_hskLockFilter === 'YCT') return g.includes('YCT') || l.includes('YCT');
      if (_hskLockFilter === 'HSK') return (g.includes('HSK') && !g.includes('HSKK') && !l.includes('HSKK')) || (l.startsWith('HSK') && !l.startsWith('HSKK'));
      return true;
    });
    const sumEl = document.getElementById('hskLockSummaryCount');
    if (sumEl) {
      const lockCnt = items.filter((x) => x.locked).length;
      sumEl.textContent = `ทั้งหมด ${items.length} ระดับ • ล็อกด้วยมือ ${lockCnt} ระดับ`;
    }
    const grid = document.getElementById('hskLockModalGrid');
    if (!grid) return;
    if (list.length === 0) {
      grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:24px;color:#475569;font-size:13px;font-weight:700;">${_examSeatLoadedOnce ? 'ไม่พบระดับสอบในหมวดนี้' : 'กำลังโหลดรายการระดับสอบ...'}</div>`;
      return;
    }
    grid.innerHTML = list.map((it) => {
      const bd = it.locked ? '#FCA5A5' : (it.isFull ? '#FCD34D' : '#6EE7B7');
      const bg = it.locked ? '#FEF2F2' : (it.isFull ? '#FFFBEB' : '#ECFDF5');
      const tx = it.locked ? '#991B1B' : (it.isFull ? '#92400E' : '#065F46');
      const meta = it.locked
        ? `ล็อกด้วยมือ (${it.booked}${it.maxSeats > 0 ? '/' + it.maxSeats : ''} คน)`
        : (it.isFull ? `ที่นั่งเต็มแล้ว (${it.booked}/${it.maxSeats})` : (it.maxSeats > 0 ? `ว่าง ${it.maxSeats - it.booked}/${it.maxSeats} ที่นั่ง` : `เปิดรับไม่จำกัด (${it.booked} คน)`));
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 12px;border-radius:10px;border:1.5px solid ${bd};background:${bg};">
        <div>
          <div style="font-size:13.5px;font-weight:800;color:#0F172A;">${esc(it.label)}</div>
          <div style="font-size:11.5px;font-weight:700;margin-top:2px;color:${tx};">${esc(meta)}</div>
        </div>
        <button type="button" data-hsk-lock-suffix="${esc(it.suffix)}" data-hsk-lock-label="${esc(it.label)}" data-hsk-lock-max="${it.maxSeats}" data-hsk-lock-next="${it.locked ? '0' : '1'}" style="border:none;border-radius:8px;padding:7px 12px;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;background:${it.locked ? '#047857' : '#DC2626'};color:#FFFFFF;">${it.locked ? 'เปิดรับ' : 'ล็อกระดับ'}</button>
      </div>`;
    }).join('');
    grid.querySelectorAll('button[data-hsk-lock-suffix]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        await saveExamSeatSetting(btn.dataset.hskLockSuffix, btn.dataset.hskLockLabel, Number(btn.dataset.hskLockMax || 0), btn.dataset.hskLockNext === '1');
        _renderHskCenterLevelLocksModalContent();
      });
    });
  }

  async function _bulkSetAllExamLocks(shouldLock) {
    const items = _getActiveExamItemsForQuota();
    if (!items.length || typeof _supabase === 'undefined' || !_supabase) return;
    const nowIso = new Date().toISOString();
    const rows = items.map((it) => ({
      key: `exam_seat:${it.suffix}`,
      name: `ที่นั่งสอบ ${_stripHskk(it.label)}`.slice(0, 90),
      amount: Math.max(0, Math.floor(Number(it.maxSeats || 0))),
      mode: shouldLock ? 'locked' : 'open',
      updated_at: nowIso
    }));
    const { error } = await _supabase.from('fee_settings').upsert(rows, { onConflict: 'key' });
    if (error) {
      if (typeof global.showToast === 'function') global.showToast('อัปเดตทุกระดับไม่สำเร็จ', error.message, 'error');
      return;
    }
    items.forEach((it) => {
      _examSeatMap[it.suffix] = { maxSeats: it.maxSeats, locked: shouldLock, name: `ที่นั่งสอบ ${_stripHskk(it.label)}` };
    });
    if (typeof global.ocaInvalidateFeeSettingsCache === 'function') global.ocaInvalidateFeeSettingsCache();
    if (typeof global.broadcastOcaDataSync === 'function') global.broadcastOcaDataSync('fee_settings');
    if (typeof global.showToast === 'function') global.showToast(shouldLock ? 'ล็อกทุกระดับสอบแล้ว' : 'เปิดรับทุกระดับสอบแล้ว', `${items.length} ระดับ`, 'success', 2600);
    renderHskSeatQuotaPanels();
    _renderHskCenterLevelLocksModalContent();
  }

  async function openHskLevelLocksModal() {
    if (typeof document === 'undefined') return;
    _hskLockFilter = 'ALL';
    let modal = document.getElementById('modalHskCenterLevelLocks');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modalHskCenterLevelLocks';
      modal.style.cssText = 'position:fixed;inset:0;z-index:9998;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,0.55);padding:16px;';
      modal.innerHTML = `<div style="width:100%;max-width:960px;max-height:90vh;overflow:auto;background:#FFFFFF;color:#0F172A;border:1.5px solid #CBD5E1;border-radius:14px;padding:18px;box-shadow:0 20px 48px rgba(15,23,42,0.28);">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding-bottom:12px;border-bottom:1px solid #E2E8F0;">
          <div>
            <div style="font-size:17px;font-weight:800;color:#0F172A;display:flex;align-items:center;gap:8px;"><i class="fa-solid fa-lock" style="color:#B45309;"></i><span>ควบคุมล็อก / ปลดล็อกระดับสอบ HSK &amp; YCT</span></div>
            <div style="font-size:12px;color:#475569;margin-top:2px;">เชื่อมตรงกับจำนวนที่นั่งสอบและหน้าสมัครออนไลน์ทั้ง 2 ระบบแบบ Real-time</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <button type="button" id="btnHskLockAllOpen" style="background:#FFFFFF;color:#0F172A;border:1px solid #CBD5E1;border-radius:8px;padding:7px 12px;font-size:12px;font-weight:800;cursor:pointer;">เปิดรับทุกระดับ</button>
            <button type="button" id="btnHskLockAllClose" style="background:#FFFFFF;color:#0F172A;border:1px solid #CBD5E1;border-radius:8px;padding:7px 12px;font-size:12px;font-weight:800;cursor:pointer;">ล็อกทุกระดับ</button>
            <button type="button" id="btnCloseHskLevelLocksModal" style="background:#F1F5F9;color:#0F172A;border:1px solid #CBD5E1;border-radius:8px;width:32px;height:32px;font-size:16px;font-weight:800;cursor:pointer;" aria-label="ปิดหน้าต่าง">&times;</button>
          </div>
        </div>
        <div id="hskLockMasterBar" style="margin-top:14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-radius:10px;border:1.5px solid #6EE7B7;background:#ECFDF5;">
          <div>
            <strong style="font-size:14px;color:#0F172A;">สวิตช์หลัก: หมวดสอบวัดความรู้ภาษาจีน (HSK / YCT)</strong>
            <div id="hskLockMasterDesc" style="font-size:12px;color:#475569;margin-top:2px;">กำลังโหลดสถานะ...</div>
          </div>
          <button type="button" id="hskLockMasterBtn" style="border:none;border-radius:8px;padding:8px 14px;font-size:12.5px;font-weight:800;cursor:pointer;background:#DC2626;color:#FFFFFF;">ล็อกทั้งหมวดสอบ</button>
        </div>
        <div style="margin:14px 0 12px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
          <div id="hskLockFilterTabs" style="display:flex;flex-wrap:wrap;gap:6px;">
            <button type="button" data-hsk-f="ALL" style="border:1px solid #0F3D2E;background:#0F3D2E;color:#FFFFFF;padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;">ทั้งหมด</button>
            <button type="button" data-hsk-f="HSK" style="border:1px solid #CBD5E1;background:#FFFFFF;color:#475569;padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;">HSK</button>
            <button type="button" data-hsk-f="HSKK" style="border:1px solid #CBD5E1;background:#FFFFFF;color:#475569;padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;">HSKK</button>
            <button type="button" data-hsk-f="YCT" style="border:1px solid #CBD5E1;background:#FFFFFF;color:#475569;padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;">YCT</button>
            <button type="button" data-hsk-f="LOCKED" style="border:1px solid #CBD5E1;background:#FFFFFF;color:#475569;padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;">เฉพาะที่ล็อกอยู่</button>
          </div>
          <div id="hskLockSummaryCount" style="font-size:12.5px;font-weight:700;color:#475569;"></div>
        </div>
        <div id="hskLockModalGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(265px,1fr));gap:10px;"></div>
        <div style="margin-top:12px;font-size:11.5px;color:#475569;">ฐานข้อมูลจริง: <code>kiosk_cat_lock:exam</code> (ล็อกทั้งหมวด) &amp; <code>exam_seat:${'{suffix}'}</code> (ล็อกรายระดับ + ที่นั่ง)</div>
      </div>`;
      modal.addEventListener('click', (e) => { if (e.target === modal) modal.style.display = 'none'; });
      document.body.appendChild(modal);
      document.getElementById('btnCloseHskLevelLocksModal').addEventListener('click', () => { modal.style.display = 'none'; });
      document.getElementById('btnHskLockAllOpen').addEventListener('click', () => _bulkSetAllExamLocks(false));
      document.getElementById('btnHskLockAllClose').addEventListener('click', () => _bulkSetAllExamLocks(true));
      document.getElementById('hskLockMasterBtn').addEventListener('click', async () => {
        if (typeof global.toggleKioskCategoryLock === 'function') {
          await global.toggleKioskCategoryLock('exam');
          setTimeout(_renderHskCenterLevelLocksModalContent, 150);
        }
      });
      modal.querySelectorAll('#hskLockFilterTabs button[data-hsk-f]').forEach((tb) => {
        tb.addEventListener('click', () => {
          _hskLockFilter = tb.dataset.hskF || 'ALL';
          modal.querySelectorAll('#hskLockFilterTabs button[data-hsk-f]').forEach((b) => {
            const on = b === tb;
            b.style.background = on ? '#0F3D2E' : '#FFFFFF';
            b.style.color = on ? '#FFFFFF' : '#475569';
            b.style.borderColor = on ? '#0F3D2E' : '#CBD5E1';
          });
          _renderHskCenterLevelLocksModalContent();
        });
      });
    }
    modal.style.display = 'flex';
    _renderHskCenterLevelLocksModalContent();
    await loadExamSeatConfigAndUsage();
    renderHskSeatQuotaPanels();
    _renderHskCenterLevelLocksModalContent();
  }

  global.OcaExternalExamStaff = {
    formatHskDobIso,
    parseExamCodeSpec,
    extractHskCodesFromNotes,
    deriveExamMonthKey,
    formatHskCodeBadgeHtml,
    assignHskExamRegCodes,
    ensureReceiptHskCodes,
    resolvePublicPhotoUrl,
    exportHskShippingCsv,
    filterByAudience,
    filterByYearAndAudience,
    countUniqueExamApplicants,
    registerHskCenterPermission,
    applyHskCenterVisibility,
    openHskCenter,
    switchHskCenterTab,
    loadHskCenterData,
    renderHskCenterHistory,
    exportHskCenterCsv,
    showApplicantHoverPopover,
    hideApplicantHoverPopover,
    openEditHskApplicantModal,
    saveEditHskApplicant,
    confirmDeleteHskApplicant,
    executeDeleteHskApplicant,
    decideExternalHskSlip,
    openExternalHskRejectModal,
    confirmExternalHskReject,
    previewExternalHskSlip,
    showSlipHoverPopover,
    hideSlipHoverPopover,
    ocaIsHskExamPendingSlip,
    installReportAndSlipHooks,
    mountHskResultShippingConfigCard,
    saveHskResultShippingFee,
    loadHskResultShippingData,
    renderHskResultShippingTable,
    toggleAllHskShipCheckboxes,
    printHskShippingLabels,
    markHskShippingDispatched,
    installHskDeleteTwoStepGuard,
    mountHskSeatQuotaAndKioskLocks,
    saveExamSeatSetting,
    renderHskSeatQuotaPanels,
    openHskLevelLocksModal,
    printAllMonthExamRoomsNow,
    clearCachesOnLogout: () => { _extRowsCache = []; _hskCenterAllItems = []; _busyRefCodes.clear(); },
    refresh: loadHskCenterData
  };

  if (typeof document !== 'undefined') {
    const _initHsk = () => {
      try { installReportAndSlipHooks(); } catch (_) {}
      try { mountHskResultShippingConfigCard(); } catch (_) {}
      try { installHskDeleteTwoStepGuard(); } catch (_) {}
      try { mountHskSeatQuotaAndKioskLocks(); } catch (_) {}
      setTimeout(() => { try { installHskDeleteTwoStepGuard(); mountHskSeatQuotaAndKioskLocks(); } catch (_) {} }, 1200);
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => { setTimeout(_initHsk, 300); });
    } else {
      setTimeout(_initHsk, 300);
    }
  }
})(window);
