/* OCA Staff Portal Extension: External HSK/YCT Registrations, YYYY-MM-DD DOB Format & Split/Combined Report 11 (v689) */
(function (global) {
  'use strict';

  let _extRowsCache = [];
  let _stMetaCache = new Map();

  function formatHskDobIso(raw) {
    const clean = String(raw || '').trim();
    if (!clean) return '-';
    let y = 0;
    let m = 0;
    let d = 0;
    const mIso = clean.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    const mDmy = clean.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    const m8 = clean.match(/^(\d{2})(\d{2})(\d{4})$/);
    if (mIso) {
      y = Number(mIso[1]); m = Number(mIso[2]); d = Number(mIso[3]);
    } else if (mDmy) {
      d = Number(mDmy[1]); m = Number(mDmy[2]); y = Number(mDmy[3]);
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
    if (!host || document.getElementById('selReportExamRegAudience')) return;
    const anchor = document.getElementById('selReportExamRegTerm') || document.getElementById('selReportExamRegMode');
    if (!anchor || !anchor.parentNode) return;
    const sel = document.createElement('select');
    sel.id = 'selReportExamRegAudience';
    sel.className = anchor.className || 'oca-input';
    sel.style.cssText = 'min-width:190px; font-weight:700;';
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
    li.innerHTML = [
      `<button type="button" class="oca-sidebar-cat-btn" id="btnNavHskCenter" aria-expanded="false" onclick="if(typeof toggleSidebarCategory==='function')toggleSidebarCategory('subcatHskCenter'); window.OcaExternalExamStaff.openHskCenter('history');" title="ศูนย์สอบ HSK / YCT">`,
      `<i class="fa-solid fa-file-signature" aria-hidden="true"></i>`,
      `<span id="lblMenuHskCenter">ศูนย์สอบ HSK / YCT</span>`,
      `<span id="badgeNavHskCenter" class="oca-cat-badge" style="display:none; background:#f59e0b; color:#0f172a; font-weight:800; font-size:11px; padding:1px 7px; border-radius:999px; white-space:nowrap; flex-shrink:0;">0</span>`,
      `<i class="fa-solid fa-chevron-down oca-cat-chevron"></i>`,
      `</button>`,
      `<div class="oca-cat-submenu" id="subcatHskCenter"><div class="oca-tree-rail">`,
      `<button type="button" class="oca-sub-item-btn" id="btnSubHskHistory" onclick="window.OcaExternalExamStaff.openHskCenter('history')">${svgHist}<span>1. รายชื่อ &amp; ประวัติรายปี</span></button>`,
      `<button type="button" class="oca-sub-item-btn" id="btnSubHskSlips" onclick="window.OcaExternalExamStaff.openHskCenter('slips')">${svgSlips}<span>2. ตรวจสลิปสอบ HSK/YCT</span><span id="badgeSubHskSlips" class="oca-cat-badge" style="display:none; margin-left:auto; background:#f59e0b; color:#0f172a; font-weight:800; font-size:11px; padding:1px 6px; border-radius:999px;">0</span></button>`,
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
    const allowed = typeof global.hasUserPermission === 'function' && global.hasUserPermission('hsk-center');
    btn.style.display = allowed ? '' : 'none';
    if (grp) grp.style.display = allowed ? '' : 'none';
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
      '<div><h2 style="margin:0; font-size:20px; font-weight:800; color:var(--text-main);"><i class="fa-solid fa-file-signature" style="color:#1D4ED8;"></i> ศูนย์สอบ HSK / YCT</h2><div style="font-size:12.5px; color:var(--text-muted);">แยกข้อมูลผู้สมัครสอบรายปี (น.ศ. OCA และบุคคลภายนอก) ออกจากเมนูคอร์สเรียน</div></div>',
      '<div style="display:flex; gap:8px; flex-wrap:wrap;">',
      '<button type="button" class="oca-btn-secondary" style="padding:7px 12px; font-size:12.5px;" onclick="window.OcaExternalExamStaff.exportHskCenterCsv()"><i class="fa-solid fa-file-csv"></i> ส่งออก CSV (HSK)</button>',
      '</div></div>',
      '<div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">',
      '<button type="button" id="btnHskTabHistory" class="oca-btn-primary" style="padding:7px 14px; font-size:13px;" onclick="window.OcaExternalExamStaff.switchHskCenterTab(\'history\')">1. รายชื่อ &amp; ประวัติรายปี</button>',
      '<button type="button" id="btnHskTabSlips" class="oca-btn-secondary" style="padding:7px 14px; font-size:13px;" onclick="window.OcaExternalExamStaff.switchHskCenterTab(\'slips\')">2. ตรวจสลิปสอบ HSK / YCT (แยกเฉพาะ)</button>',
      '</div>',
      '<div id="hskPanelHistory" style="background:var(--bg-card,#fff); border:1px solid #CBD5E1; border-radius:14px; padding:14px;">',
      '<div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center; margin-bottom:12px;">',
      '<select id="selHskCenterYear" class="oca-input" style="min-width:160px; font-weight:700;" onchange="window.OcaExternalExamStaff.renderHskCenterHistory()"><option value="ALL">ทุกปีการศึกษา</option><option value="2570">ปีการศึกษา 2570</option><option value="2571">ปีการศึกษา 2571</option><option value="2569">ปีการศึกษา 2569</option></select>',
      '<select id="selHskCenterAudience" class="oca-input" style="min-width:210px; font-weight:700;" onchange="window.OcaExternalExamStaff.renderHskCenterHistory()"><option value="ALL">รวมทั้งหมด (น.ศ. OCA + บุคคลภายนอก)</option><option value="OCA">เฉพาะนักศึกษาสถาบัน OCA</option><option value="EXT">เฉพาะบุคคลภายนอก</option></select>',
      '<input id="inpHskCenterSearch" class="oca-input" type="text" placeholder="ค้นหาชื่อ / รหัส / เลขบัตร / เบอร์โทร..." style="flex:1; min-width:200px;" oninput="window.OcaExternalExamStaff.renderHskCenterHistory()" />',
      '</div>',
      '<div id="boxHskCenterKpis" style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:12px;"></div>',
      '<div class="oca-table-scroll-container oca-custom-scrollbar" style="max-height:540px; overflow:auto;"><table style="width:100%; border-collapse:collapse; font-size:12.5px;"><thead><tr><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;white-space:nowrap;">#</th><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;white-space:nowrap;">ปี/เทอม</th><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;white-space:nowrap;">ประเภท / รหัส</th><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;">ข้อมูลผู้สมัคร (ครบ 7 หัวข้อ &amp; วันเกิด YYYY-MM-DD)</th><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;white-space:nowrap;">ระดับสอบ</th><th style="position:sticky;top:0;background:#F1F5F9;padding:8px;white-space:nowrap;text-align:right;">ยอดเงิน</th></tr></thead><tbody id="tbodyHskCenterHistory"></tbody></table></div>',
      '</div>',
      '<div id="hskPanelSlips" style="display:none; background:var(--bg-card,#fff); border:1px solid #CBD5E1; border-radius:14px; padding:14px;"><div id="boxHskCenterSlips"><div style="padding:18px; text-align:center; color:#64748B;"><i class="fa-solid fa-spinner fa-spin"></i> กำลังโหลดรายการสลิป HSK / YCT...</div></div></div>'
    ].join('');
    parent.appendChild(sec);
    return sec;
  }

  let _hskCenterAllItems = [];

  function switchHskCenterTab(tab) {
    const target = tab === 'slips' ? 'slips' : 'history';
    const map = { history: 'hskPanelHistory', slips: 'hskPanelSlips' };
    const btns = { history: 'btnHskTabHistory', slips: 'btnHskTabSlips' };
    Object.keys(map).forEach((k) => {
      const p = document.getElementById(map[k]);
      const b = document.getElementById(btns[k]);
      if (p) p.style.display = k === target ? 'block' : 'none';
      if (b) b.className = k === target ? 'oca-btn-primary' : 'oca-btn-secondary';
    });
    document.getElementById('btnSubHskHistory')?.classList.toggle('active', target === 'history');
    document.getElementById('btnSubHskSlips')?.classList.toggle('active', target === 'slips');
  }

  function buildSlipContactRowHtml(phone, lineId, email) {
    const cleanPhone = String(phone || '').replace(/[^0-9]/g, '');
    const safePhone = esc(phone || '');
    const safeLine = esc(lineId || '');
    const safeEmail = esc(email || '');
    const parts = [];
    if (cleanPhone) {
      parts.push(`<span><i class="fa-solid fa-phone" style="color:#047857;margin-right:3px;"></i><a href="tel:${cleanPhone}" style="color:#047857;font-weight:700;text-decoration:underline;">${safePhone}</a> <button type="button" style="font-size:10.5px;padding:1px 6px;border-radius:5px;border:1px solid #CBD5E1;background:#FFFFFF;color:#0F172A;cursor:pointer;" onclick="navigator.clipboard&&navigator.clipboard.writeText('${cleanPhone}');window.showToast&&window.showToast('คัดลอกเบอร์แล้ว','${cleanPhone}','✓',1800);">คัดลอก</button></span>`);
    }
    if (lineId && lineId !== '-') {
      parts.push(`<span><i class="fa-brands fa-line" style="color:#16A34A;margin-right:3px;"></i><a href="https://line.me/R/ti/p/~${encodeURIComponent(String(lineId))}" target="_blank" rel="noopener noreferrer" style="color:#15803D;font-weight:700;text-decoration:underline;">${safeLine}</a> <button type="button" style="font-size:10.5px;padding:1px 6px;border-radius:5px;border:1px solid #CBD5E1;background:#FFFFFF;color:#0F172A;cursor:pointer;" onclick="navigator.clipboard&&navigator.clipboard.writeText('${safeLine}');window.showToast&&window.showToast('คัดลอก LINE แล้ว','${safeLine}','✓',1800);">คัดลอก</button></span>`);
    }
    if (email && email !== '-' && String(email).includes('@')) {
      parts.push(`<span><i class="fa-regular fa-envelope" style="color:#0369A1;margin-right:3px;"></i><a href="mailto:${safeEmail}" style="color:#0369A1;font-weight:700;text-decoration:underline;">${safeEmail}</a></span>`);
    }
    return parts.length ? `<div style="display:flex;flex-wrap:wrap;gap:10px;font-size:11.5px;margin-top:4px;color:#334155;">${parts.join('')}</div>` : '';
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
    const isApprove = decision === 'APPROVE';
    const nextStatus = isApprove ? 'APPROVED' : 'REJECTED';
    try {
      let issuedReceiptNo = null;
      if (isApprove) {
        let row = _extRowsCache.find((r) => String(r && r.ref_code || '').trim().toUpperCase() === cleanRef) || null;
        if (!row) {
          const { data: fetched, error: fErr } = await _supabase.from('hsk_external_registrations').select('*').eq('ref_code', cleanRef).maybeSingle();
          if (fErr) throw fErr;
          row = fetched || null;
        }
        if (!row) throw new Error('ไม่พบข้อมูลใบสมัครสอบภายนอก ' + cleanRef);
        issuedReceiptNo = row.receipt_no || null;
        if (!issuedReceiptNo && typeof global.callGasApi === 'function') {
          const eList = Array.isArray(row.exam_items) ? row.exam_items : [];
          const examLabel = eList.length > 0
            ? 'ค่าสมัครสอบ HSK/YCT (' + eList.map((ex) => String(ex && (ex.name || ex.level) || 'HSK/YCT').trim()).join(', ') + ')'
            : 'ค่าสมัครสอบ HSK/YCT (บุคคลภายนอก)';
          const amt = Number(row.total_amount || 0);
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
            yearBE: Number(row.year_be) || 2570,
            term: Number(row.term) || 1,
            itemCode: 'EXAM-HSK',
            itemName: examLabel.slice(0, 180),
            baseAmount: amt,
            grandTotal: amt,
            paymentMethod: 'โอนเงิน',
            materialType: 'ไม่มี',
            deliveryMethod: 'รับเอง',
            learningMode: '-',
            extHsk: true,
            sendEmail: false
          }, 'POST');
          issuedReceiptNo = (rcRes && (rcRes.receiptNo || rcRes.receipt_no || (rcRes.data && rcRes.data.receipt_no))) || null;
          if (!issuedReceiptNo) throw new Error((rcRes && rcRes.message) || 'ไม่สามารถออกเลขใบเสร็จรับเงิน HSK ได้');
        }
        if (issuedReceiptNo && typeof global.ocaTransferPendingSlipsToReceipt === 'function') {
          await global.ocaTransferPendingSlipsToReceipt(cleanRef, issuedReceiptNo, row.slip_url || '', Number(row.total_amount || 0), 'HSK_EXT_VERIFIED');
        }
      }
      const updPayload = { status: nextStatus, updated_at: new Date().toISOString() };
      if (issuedReceiptNo) updPayload.receipt_no = issuedReceiptNo;
      if (!isApprove && rejectReason) updPayload.reject_reason = String(rejectReason).slice(0, 500);
      const { error } = await _supabase
        .from('hsk_external_registrations')
        .update(updPayload)
        .eq('ref_code', cleanRef);
      if (error) throw error;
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
      if (typeof global.showToast === 'function') global.showToast('ดำเนินการไม่สำเร็จ', (err && err.message) || String(err), 'error');
    }
  }

  function getHskCenterFilteredRows() {
    const y = document.getElementById('selHskCenterYear')?.value || 'ALL';
    const aud = document.getElementById('selHskCenterAudience')?.value || 'ALL';
    const q = String(document.getElementById('inpHskCenterSearch')?.value || '').trim().toLowerCase();
    return filterByYearAndAudience(_hskCenterAllItems, y, aud).filter((it) => {
      if (!q) return true;
      return `${it.studentId} ${it.studentName} ${it.idNo} ${it.phone} ${it.email} ${it.level}`.toLowerCase().includes(q);
    });
  }

  function renderHskCenterHistory() {
    const rows = getHskCenterFilteredRows();
    const kpiBox = document.getElementById('boxHskCenterKpis');
    const totalAmt = rows.reduce((s, r) => s + Number(r.price || 0), 0);
    const uniqueCnt = countUniqueExamApplicants(rows);
    const ocaCnt = countUniqueExamApplicants(rows.filter((r) => !r.isExternal));
    const extCnt = countUniqueExamApplicants(rows.filter((r) => r.isExternal));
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
        <td style="padding:8px; white-space:nowrap;"><strong>${esc(it.studentId)}</strong><br><span style="font-size:10.5px; font-weight:800; padding:1px 6px; border-radius:999px; background:${it.isExternal ? '#FEF3C7' : '#DCFCE7'}; color:${it.isExternal ? '#92400E' : '#166534'};">${esc(it.applicantType)}</span></td>
        <td style="padding:8px;"><strong>${esc(it.studentName)}</strong><div style="font-size:11px; color:#64748B;">บัตร/พาสปอร์ต: ${esc(it.idNo)} • วันเกิด: ${esc(it.dobIso)} • สัญชาติ: ${esc(it.nationality)} ${it.studentId ? `<button type="button" style="margin-left:4px; font-size:10.5px; padding:1px 6px; border-radius:4px; border:1px solid #0284C7; background:#E0F2FE; color:#0369A1; cursor:pointer;" onclick="window.ocaViewStudentIdCard && window.ocaViewStudentIdCard('${esc(it.studentId)}')">ดูสำเนาบัตร</button>` : ''}</div><div style="font-size:11px; color:#64748B;">โทร: ${esc(it.phone)} • LINE: ${esc(it.lineId)} • Mail: ${esc(it.email)} • เรียนจีน: ${esc(it.chineseStudyDuration)}</div></td>
        <td style="padding:8px; font-weight:700;">${esc(it.level)}</td>
        <td style="padding:8px; text-align:right; font-weight:800; color:#047857; white-space:nowrap;">฿${Number(it.price || 0).toLocaleString()}${it.receiptNo ? `<br><button type="button" style="margin-top:4px; font-size:11px; padding:2px 8px; border-radius:6px; border:1px solid #047857; background:#ECFDF5; color:#065F46; font-weight:700; cursor:pointer; white-space:nowrap;" onclick="window.openReceiptDetailViewer && window.openReceiptDetailViewer('${esc(it.receiptNo)}','receipt')"><i class="fa-solid fa-print"></i> ใบเสร็จ ${esc(it.receiptNo)}</button>` : ''}</td>
      </tr>`).join('') : '<tr><td colspan="6" style="padding:20px; text-align:center; color:#64748B;">ยังไม่มีข้อมูลผู้สมัครสอบในช่วงที่เลือก</td></tr>';
  }

  function exportHskCenterCsv() {
    const rows = getHskCenterFilteredRows();
    const header = ['No', 'YearBE', 'Term', 'ApplicantType', 'RefOrStudentID', 'NameTH', 'NameEN', 'IDOrPassport', 'DOB_YYYY-MM-DD', 'Nationality', 'Email', 'LINE', 'Phone', 'ChineseStudyDuration', 'ExamLevel', 'Amount'];
    const csvEsc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const lines = [header.join(',')];
    rows.forEach((it, idx) => {
      lines.push([idx + 1, it.yearBE || '', it.term || '', it.applicantType, it.studentId, it.studentName, it.fullNameEn, it.idNo, it.dobIso, it.nationality, it.email, it.lineId, it.phone, it.chineseStudyDuration, it.level, it.price].map(csvEsc).join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `OCA_HSK_Center_${document.getElementById('selHskCenterYear')?.value || 'ALL'}_${document.getElementById('selHskCenterAudience')?.value || 'ALL'}.csv`;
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
        _supabase.from('receipts').select('receipt_no, student_id, buyer_name, item_name, grand_total, receipt_type, year_be, term, edit_notes').eq('receipt_type', 'exam').order('created_at', { ascending: false }).limit(1000),
        _supabase.from('receipts').select('receipt_no, student_id, buyer_name, item_name, grand_total, receipt_type, year_be, term, edit_notes').like('edit_notes', '%EXAM_ITEMS%').order('created_at', { ascending: false }).limit(1000),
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
        const cards = [];
        pendingExt.forEach((r) => {
          const refKey = String(r.ref_code || '').trim().toUpperCase();
          const slipCnt = (r.slip_url ? 1 : 0) + (extraSlipCountMap.get(refKey) || 0);
          const cntBadge = slipCnt > 0 ? `<span style="font-size:10.5px;font-weight:800;padding:1px 6px;border-radius:6px;background:#E0F2FE;color:#0369A1;border:1px solid #38BDF8;margin-left:6px;"><i class="fa-solid fa-paperclip"></i> ${slipCnt} สลิป</span>` : '';
          cards.push(`<div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:10px; padding:12px 14px; border:1px solid #F59E0B; border-radius:10px; background:#FFFBEB; margin-bottom:8px;"><div style="min-width:220px;flex:1;"><div><span style="font-size:10.5px;font-weight:800;padding:1px 6px;border-radius:999px;background:#FEF3C7;color:#92400E;margin-right:6px;">บุคคลภายนอก</span><strong>${esc(r.ref_code)}</strong> • ${esc(r.full_name_th)} (${esc(r.full_name_en)}) • <strong>฿${Number(r.total_amount || 0).toLocaleString()}</strong>${cntBadge}</div>${buildSlipContactRowHtml(r.phone_number, r.line_id, r.email)}</div><div style="display:flex; gap:6px; flex-wrap:wrap;">${r.slip_url ? `<button type="button" class="oca-btn-secondary" style="padding:4px 10px; font-size:12px;" onclick="window.OcaExternalExamStaff.previewExternalHskSlip('${esc(r.ref_code)}','${esc(r.ref_code)}')">ดูรูปสลิป (${slipCnt})</button>` : ''}<button type="button" style="padding:4px 10px; font-size:12px; font-weight:800; border-radius:6px; background:#FBBF24; color:#0F172A; border:1px solid #D97706; cursor:pointer;" onclick="window.ocaOpenAttachExtraSlipModal && window.ocaOpenAttachExtraSlipModal('${esc(r.ref_code)}','hsk_ext')"><i class="fa-solid fa-plus"></i> แนบสลิปเพิ่ม</button><button type="button" class="oca-btn-secondary" style="padding:4px 10px; font-size:12px;" data-oca-hover="idcard" data-idcard-sid="${esc(r.ref_code)}" onclick="window.ocaViewStudentIdCard && window.ocaViewStudentIdCard('${esc(r.ref_code)}')">ดูสำเนาบัตร</button><button type="button" class="oca-btn-primary" style="padding:4px 10px; font-size:12px; background:#047857;" onclick="window.OcaExternalExamStaff.decideExternalHskSlip('${esc(r.ref_code)}','APPROVE')">อนุมัติ</button><button type="button" class="oca-btn-secondary" style="padding:4px 10px; font-size:12px; color:#B91C1C; border-color:#FCA5A5;" onclick="window.OcaExternalExamStaff.openExternalHskRejectModal('${esc(r.ref_code)}')">ปฏิเสธ</button></div></div>`);
        });
        pendingOcaHsk.forEach((p) => {
          const sid = String(p.key || '').replace(/^pending_slip:/, '').trim();
          const meta = ocaContactMap.get(sid) || {};
          const fullName = meta.full_name ? `${meta.prefix || ''}${meta.full_name}` : '';
          const slipCnt = (meta.slipUrl ? 1 : 0) + (extraSlipCountMap.get(sid.toUpperCase()) || 0);
          const cntBadge = slipCnt > 0 ? `<span style="font-size:10.5px;font-weight:800;padding:1px 6px;border-radius:6px;background:#E0F2FE;color:#0369A1;border:1px solid #38BDF8;margin-left:6px;"><i class="fa-solid fa-paperclip"></i> ${slipCnt} สลิป</span>` : '';
          cards.push(`<div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:10px; padding:12px 14px; border:1px solid #3B82F6; border-radius:10px; background:#EFF6FF; margin-bottom:8px;"><div style="min-width:220px;flex:1;"><div><span style="font-size:10.5px;font-weight:800;padding:1px 6px;border-radius:999px;background:#DBEAFE;color:#1E3A8A;margin-right:6px;">น.ศ. OCA</span><strong>${esc(sid)}</strong>${fullName ? ' ' + esc(fullName) : ''} • ${esc(p.name || 'HSK/YCT')} • <strong>฿${Number(p.amount || 0).toLocaleString()}</strong>${cntBadge}</div>${buildSlipContactRowHtml(meta.phone_number, meta.line_id, meta.email)}</div><div style="display:flex; gap:6px; flex-wrap:wrap;">${meta.slipUrl ? `<button type="button" class="oca-btn-secondary" style="padding:4px 10px; font-size:12px;" onclick="window.OcaExternalExamStaff.previewExternalHskSlip('${esc(meta.slipUrl)}','${esc(sid)}')">ดูรูปสลิป (${slipCnt})</button>` : ''}<button type="button" style="padding:4px 10px; font-size:12px; font-weight:800; border-radius:6px; background:#FBBF24; color:#0F172A; border:1px solid #D97706; cursor:pointer;" onclick="window.ocaOpenAttachExtraSlipModal && window.ocaOpenAttachExtraSlipModal('${esc(sid)}','hsk_oca')"><i class="fa-solid fa-plus"></i> แนบสลิปเพิ่ม</button><button type="button" class="oca-btn-secondary" style="padding:4px 10px; font-size:12px;" data-oca-hover="idcard" data-idcard-sid="${esc(sid)}" onclick="window.ocaViewStudentIdCard && window.ocaViewStudentIdCard('${esc(sid)}')">ดูสำเนาบัตร</button><button type="button" class="oca-btn-primary" style="padding:4px 10px; font-size:12px;" onclick="if(typeof approvePendingSlip==='function')approvePendingSlip('${esc(sid)}')">อนุมัติสลิป</button><button type="button" class="oca-btn-secondary" style="padding:4px 10px; font-size:12px; color:#B91C1C; border-color:#FCA5A5;" onclick="if(typeof rejectPendingSlip==='function')rejectPendingSlip('${esc(sid)}')">ปฏิเสธ</button></div></div>`);
        });
        slipsBox.innerHTML = cards.length ? cards.join('') : '<div style="padding:18px; text-align:center; color:#64748B;">ไม่มีสลิปสมัครสอบ HSK/YCT รอตรวจสอบ (แยกออกจากคิวคอร์สเรียนทั่วไปแล้ว)</div>';
      }
      const activeRc = mergedRcRows.filter((r) => !String(r.edit_notes || '').includes('VOID') && !String(r.edit_notes || '').includes('ยกเลิก'));
      const ocaSids = Array.from(new Set(activeRc.map((r) => r.student_id).filter(Boolean)));
      if (ocaSids.length > 0) {
        const { data: stRows } = await _supabase.from('students').select('student_id, citizen_id, passport_no, birth_date, nationality, email, line_id, phone_number, notes').in('student_id', ocaSids.slice(0, 500));
        _stMetaCache = new Map((stRows || []).map((r) => [String(r.student_id), r]));
      }
      const items = [];
      const years = new Set(['2569', '2570', '2571']);
      activeRc.forEach((r) => {
        if (!r.student_id) return;
        const st = _stMetaCache.get(String(r.student_id)) || {};
        const ext = decodeExtNotesMeta(st.notes || '');
        if (r.year_be) years.add(String(r.year_be));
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
          parsedExams.forEach((ex) => {
            const lbl = `${ex.level || ex.name || 'HSK/YCT'}${ex.format ? ' (' + ex.format + ')' : ''}`;
            const qty = Math.max(1, Number(ex.qty || 1));
            const price = Math.max(0, Number(ex.price || 0)) * qty;
            items.push({
              isExternal: false, applicantType: 'น.ศ. OCA (รวมคอร์ส)', studentId: r.student_id,
              studentName: r.buyer_name || '-', fullNameEn: ext.full_name_en || '',
              idNo: st.passport_no || st.citizen_id || '-', dobIso: formatHskDobIso(st.birth_date || ''),
              nationality: st.nationality || '-', email: st.email || '-', lineId: st.line_id || '-',
              phone: st.phone_number || '-', chineseStudyDuration: ext.chinese_study_duration || '-',
              level: lbl, price, yearBE: r.year_be, term: r.term, receiptNo: r.receipt_no
            });
          });
        } else {
          items.push({
            isExternal: false, applicantType: 'น.ศ. OCA', studentId: r.student_id,
            studentName: r.buyer_name || '-', fullNameEn: ext.full_name_en || '',
            idNo: st.passport_no || st.citizen_id || '-', dobIso: formatHskDobIso(st.birth_date || ''),
            nationality: st.nationality || '-', email: st.email || '-', lineId: st.line_id || '-',
            phone: st.phone_number || '-', chineseStudyDuration: ext.chinese_study_duration || '-',
            level: r.item_name || 'HSK/YCT', price: Number(r.grand_total || 0), yearBE: r.year_be, term: r.term, receiptNo: r.receipt_no
          });
        }
      });
      _extRowsCache.forEach((row) => {
        if (row.year_be) years.add(String(row.year_be));
        const eList = Array.isArray(row.exam_items) ? row.exam_items : [];
        eList.forEach((ex) => {
          items.push({
            isExternal: true, applicantType: 'บุคคลภายนอก', refCode: row.ref_code, studentId: row.ref_code,
            studentName: `${row.full_name_th}${row.full_name_en ? ' (' + row.full_name_en + ')' : ''}`,
            fullNameEn: row.full_name_en || '', idNo: row.passport_no || row.citizen_id || '-',
            dobIso: formatHskDobIso(row.birth_date || ''), nationality: row.nationality || '-',
            email: row.email || '-', lineId: row.line_id || '-', phone: row.phone_number || '-',
            chineseStudyDuration: row.chinese_study_duration || '-', level: ex.name || 'HSK/YCT',
            price: Number(ex.price || 0), yearBE: row.year_be, term: row.term, receiptNo: row.receipt_no || ''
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
    switchHskCenterTab(initialTab === 'slips' ? 'slips' : 'history');
    try { global.scrollTo({ top: 0, behavior: 'instant' }); } catch (_) { global.scrollTo(0, 0); }
    loadHskCenterData();
  }

  function installReportAndSlipHooks() {
    registerHskCenterPermission();
    ensureHskCenterSidebarButton();
    applyHskCenterVisibility();
    const origApply = global.applyUserPermissionsToUI;
    if (typeof origApply === 'function' && !origApply.__ocaHskWrapped) {
      const wrappedApply = function () {
        registerHskCenterPermission();
        const r = origApply.apply(this, arguments);
        applyHskCenterVisibility();
        return r;
      };
      wrappedApply.__ocaHskWrapped = true;
      global.applyUserPermissionsToUI = wrappedApply;
    }
    const origSwitch = global.switchNav;
    if (typeof origSwitch === 'function' && !origSwitch.__ocaHskWrapped) {
      const wrappedSwitch = function () {
        const panel = document.getElementById('tabHskCenter');
        if (panel) panel.style.display = 'none';
        document.getElementById('btnNavHskCenter')?.classList.remove('active');
        return origSwitch.apply(this, arguments);
      };
      wrappedSwitch.__ocaHskWrapped = true;
      global.switchNav = wrappedSwitch;
    }
    if (global.OcaStaffLeave && typeof global.OcaStaffLeave.openPageView === 'function' && !global.OcaStaffLeave.openPageView.__ocaHskWrapped) {
      const origOpenLeave = global.OcaStaffLeave.openPageView;
      const wrappedLeave = function () {
        const panel = document.getElementById('tabHskCenter');
        if (panel) panel.style.display = 'none';
        document.getElementById('btnNavHskCenter')?.classList.remove('active');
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
          return {
            ...it,
            isExternal: false,
            applicantType: 'น.ศ. OCA',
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
        const extItems = [];
        _extRowsCache.forEach((row) => {
          if (row.status === 'REJECTED') return;
          if (mode === 'year' && targetYear && Number(row.year_be) !== targetYear) return;
          if (mode === 'term') {
            if (targetYear && Number(row.year_be) !== targetYear) return;
            if (targetTerm && targetTerm !== 'ALL' && Number(row.term) !== Number(targetTerm)) return;
          }
          const eList = Array.isArray(row.exam_items) ? row.exam_items : [];
          eList.forEach((ex) => {
            const hay = `${row.ref_code} ${row.full_name_th} ${row.full_name_en} ${ex.name}`.toLowerCase();
            if (q && !hay.includes(q)) return;
            extItems.push({
              isExternal: true,
              applicantType: 'บุคคลภายนอก',
              refCode: row.ref_code,
              studentId: row.ref_code,
              studentName: `${row.full_name_th}${row.full_name_en ? ' (' + row.full_name_en + ')' : ''}`,
              fullNameEn: row.full_name_en || '',
              idNo: row.passport_no || row.citizen_id || '-',
              dobIso: formatHskDobIso(row.birth_date || ''),
              nationality: row.nationality || '-',
              email: row.email || '-',
              lineId: row.line_id || '-',
              phone: row.phone_number || '-',
              chineseStudyDuration: row.chinese_study_duration || '-',
              level: ex.name || 'HSK/YCT',
              format: 'External',
              price: Number(ex.price || 0),
              yearBE: row.year_be,
              term: row.term,
              receiptNo: row.receipt_no || ''
            });
          });
        });
        return filterByAudience(base.concat(extItems), audience);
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
              <td style="font-weight:700;">${esc(it.level)}</td>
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
        const header = ['No', 'ApplicantType', 'RefOrStudentID', 'NameTH', 'NameEN', 'IDOrPassport', 'DOB_YYYY-MM-DD', 'Nationality', 'Email', 'LINE', 'Phone', 'ChineseStudyDuration', 'ExamLevel', 'Format', 'Amount'];
        const csvEsc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
        const lines = [header.join(',')];
        rows.forEach((it, idx) => {
          lines.push([idx + 1, it.applicantType, it.studentId, it.studentName, it.fullNameEn, it.idNo, it.dobIso, it.nationality, it.email, it.lineId, it.phone, it.chineseStudyDuration, it.level, it.format, it.price].map(csvEsc).join(','));
        });
        const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const aud = document.getElementById('selReportExamRegAudience')?.value || 'ALL';
        a.download = `OCA_HSK_YCT_${aud}_${new Date().toISOString().slice(0, 10)}.csv`;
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
              const { error } = await _supabase.from('hsk_external_registrations').update({
                status: 'APPROVED',
                receipt_no: (rcPayload && rcPayload.receiptNo) || null,
                updated_at: new Date().toISOString()
              }).eq('ref_code', String(studentId || '').trim().toUpperCase());
              if (error) console.warn('[OcaExternalExamStaff] approve update warn:', error.message);
            }
          } catch (_) {}
          return;
        }
        return origUpdSt.apply(this, arguments);
      };
      wrappedUpd.__ocaExtWrapped = true;
      global.updateStudentReadyAfterSlipApprove = wrappedUpd;
    }
  }

  global.OcaExternalExamStaff = {
    formatHskDobIso,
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
    decideExternalHskSlip,
    openExternalHskRejectModal,
    confirmExternalHskReject,
    previewExternalHskSlip,
    ocaIsHskExamPendingSlip,
    installReportAndSlipHooks
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => { setTimeout(installReportAndSlipHooks, 300); });
    } else {
      setTimeout(installReportAndSlipHooks, 300);
    }
  }
})(window);
