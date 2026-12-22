/**
 * OCA Report 14: New Students Report (รายงานนักศึกษาใหม่)
 * - Cohort definition follows OCA ID formula YY + T + NNNN (prefix YY = selected yearBE % 100)
 * - Dynamically resolves active academic year (zero hardcoded year literals)
 * - Paginated Supabase queries with strict { data, error } checks
 * - KPI cards, Term 1-5 breakdown, Course breakdown, Detail table, A4 Print, UTF-8 BOM CSV
 * - 3-language support (TH / EN / ZH) with 60-30-10 high-contrast palette
 */
(function (global) {
  'use strict';

  const PAGE_SIZE = 1000;
  const MAX_PAGES = 20;
  const SUBVIEW_ID = 'subviewReportNewStudents';

  const state = {
    loadedYear: 0,
    loading: false,
    students: [],
    receipts: [],
    pendingMap: {},
    rows: [],
    filteredRows: [],
    filters: {
      yearBE: 0,
      term: 'ALL',
      dateFrom: '',
      dateTo: '',
      course: 'ALL',
      channel: 'ALL',
      payStatus: 'ALL',
      search: ''
    },
    error: ''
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
    if (l === 'zh') return zh || th;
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

  function toast(title, msg, type) {
    if (typeof global.showToast === 'function') global.showToast(title, msg, type || 'info');
  }

  function formatMoney(n) {
    const num = Number(n || 0);
    return Number.isFinite(num) ? num.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) : '0';
  }

  function fmtDateShort(iso) {
    const s = String(iso || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s || '-';
    const [y, m, d] = s.split('-').map(Number);
    const l = getLang();
    if (l === 'en') {
      const ms = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return `${d} ${ms[m - 1] || m} ${y}`;
    }
    if (l === 'zh') return `${y}年${m}月${d}日`;
    const thMs = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    return `${d} ${thMs[m - 1] || m} ${y + 543}`;
  }

  function resolveFallbackYearBE() {
    const selDash = document.getElementById('dashYearSelect');
    const fromDash = selDash ? Number(selDash.value) : 0;
    if (typeof global.resolveOcaActiveAcademicYearBE === 'function') {
      const y = Number(global.resolveOcaActiveAcademicYearBE() || 0);
      if (y >= 2500 && y <= 2700) return y;
    }
    const gYear = Number(global.OCA_ACTIVE_YEAR_BE || 0);
    if (gYear >= 2500 && gYear <= 2700) return gYear;
    if (fromDash >= 2500 && fromDash <= 2700) return fromDash;
    return new Date().getFullYear() + 543;
  }

  async function resolveActiveYearBE() {
    if (typeof global.resolveCurrentAcademicTerm === 'function') {
      try {
        const yt = global.resolveCurrentAcademicTerm();
        const y = Number(yt && yt.yearBE || 0);
        if (y >= 2500 && y <= 2700) return y;
      } catch (_) {}
    }
    const client = sb();
    if (typeof global.resolveOcaActiveAcademicYearBE === 'function') {
      const y = Number(global.resolveOcaActiveAcademicYearBE() || 0);
      if (y >= 2500 && y <= 2700) return y;
    }
    if (client) {
      try {
        const { data, error } = await client
          .from('fee_settings')
          .select('key,amount,name')
          .in('key', ['active_academic_term', 'active_academic_year']);
        if (!error && Array.isArray(data) && data.length > 0) {
          const termRow = data.find(r => r && r.key === 'active_academic_term');
          if (termRow) {
            const rawStr = String(termRow.name || termRow.amount || '').trim();
            const m = rawStr.match(/(25\d{2}|26\d{2})/);
            if (m) return Number(m[1]);
          }
          const yearRow = data.find(r => r && r.key === 'active_academic_year');
          if (yearRow) {
            const val = Number(yearRow.amount || yearRow.name || 0);
            if (val >= 2500 && val <= 2700) return val;
          }
        }
      } catch (_) {}
    }
    return resolveFallbackYearBE();
  }

  async function fetchAllPages(buildQuery) {
    const all = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const from = page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const { data, error } = await buildQuery(from, to);
      if (error) throw error;
      if (!Array.isArray(data) || data.length === 0) break;
      all.push(...data);
      if (data.length < PAGE_SIZE) break;
    }
    return all;
  }

  function ensureReportContainer() {
    const tabReport = document.getElementById('tabReport');
    if (!tabReport) return null;
    let view = document.getElementById(SUBVIEW_ID);
    if (!view) {
      view = document.createElement('div');
      view.id = SUBVIEW_ID;
      view.className = 'oca-report-subview';
      view.style.display = 'none';
      tabReport.appendChild(view);
    }
    return view;
  }

  function isVoidedReceipt(r) {
    if (!r) return true;
    const cs = String(r.claim_status || '').trim().toUpperCase();
    const notes = String(r.edit_notes || '');
    return cs === 'VOIDED' || cs === 'CANCELLED' || notes.includes('[ยกเลิกใบเสร็จ');
  }

  function isExcludedStudentStatus(st) {
    const s = String((st && st.status) || '').trim().toUpperCase();
    return s === 'DELETED' || s === 'CANCELLED' || s === 'ยกเลิก';
  }

  function deriveAdmitTerm(student) {
    const sid = String((student && student.student_id) || '').trim();
    const m = sid.match(/^\d{2}([1-5])\d{4}$/);
    if (m) return Number(m[1]);
    const t = Number((student && student.term) || 1);
    return (t >= 1 && t <= 5) ? t : 1;
  }

  function deriveChannelType(student) {
    const raw = String((student && student.registration_channel) || '').trim().toLowerCase();
    if (raw === 'student_webapp' || raw.includes('online') || raw.includes('ออนไลน์') || raw.includes('เว็บ') || raw.includes('kiosk')) {
      return 'ONLINE';
    }
    return 'COUNTER';
  }

  function buildCohortRows() {
    const rcBySid = new Map();
    state.receipts.forEach((r) => {
      if (isVoidedReceipt(r)) return;
      const sid = String(r.student_id || '').trim();
      if (!sid) return;
      if (!rcBySid.has(sid)) rcBySid.set(sid, []);
      rcBySid.get(sid).push(r);
    });

    const rows = [];
    state.students.forEach((st) => {
      if (isExcludedStudentStatus(st)) return;
      const sid = String(st.student_id || '').trim();
      if (!sid) return;
      const stReceipts = rcBySid.get(sid) || [];
      const tuitionReceipts = stReceipts.filter((r) => {
        const rt = String(r.receipt_type || 'tuition').trim().toLowerCase();
        return rt === 'tuition' || rt === '';
      });
      const primaryRc = tuitionReceipts[0] || stReceipts[0] || null;

      let totalPaid = 0;
      let totalRegFee = 0;
      const receiptNos = [];
      stReceipts.forEach((r) => {
        const gt = Number(r.grand_total);
        totalPaid += Number.isFinite(gt) && gt >= 0 ? gt : 0;
        totalRegFee += Number(r.reg_fee || 0);
        if (r.receipt_no) receiptNos.push(String(r.receipt_no));
      });

      const pendRow = state.pendingMap[sid] || null;
      const stStatusUp = String(st.status || '').trim().toUpperCase();
      const pendModeUp = pendRow ? String(pendRow.mode || '').trim().toUpperCase() : '';
      let payStatus = 'UNPAID';
      if (stReceipts.length > 0) payStatus = 'PAID';
      else if ((pendRow && (pendModeUp === 'PENDING' || pendModeUp === 'APPROVING')) || stStatusUp === 'PENDING_PAYMENT_VERIFICATION') payStatus = 'PENDING';

      const rawCourseStr = primaryRc
        ? String(primaryRc.item_code || primaryRc.item_name || '').trim()
        : String(st.current_course || '').trim();
      const courseCode = (primaryRc && primaryRc.item_code)
        ? String(primaryRc.item_code).trim().toUpperCase()
        : (rawCourseStr.split(/[\s—-]+/)[0] || '').trim().toUpperCase();
      const courseName = primaryRc
        ? String(primaryRc.item_name || primaryRc.item_code || '').trim()
        : String(st.current_course || '-').trim();
      const groupVal = primaryRc && primaryRc.class_group
        ? String(primaryRc.class_group).replace(/^กลุ่ม\s*/i, '').trim()
        : '';
      const roomVal = primaryRc && primaryRc.room ? String(primaryRc.room).trim() : '';
      const prefix = String(st.prefix || '').trim();
      const fname = String(st.full_name || '').trim();
      const displayName = (prefix && fname && !fname.startsWith(prefix)) ? `${prefix}${fname}` : (fname || sid);

      rows.push({
        studentId: sid,
        fullName: displayName,
        phone: String(st.phone_number || '').trim(),
        admitTerm: deriveAdmitTerm(st),
        channelType: deriveChannelType(st),
        rawChannel: String(st.registration_channel || '').trim(),
        payStatus,
        isSlipRejected: stStatusUp === 'SLIP_REJECTED',
        stStatus: String(st.status || '').trim(),
        courseCode: courseCode && /^[A-Z0-9]{2,12}$/.test(courseCode) ? courseCode : '',
        courseName: courseName || '-',
        classGroup: groupVal,
        room: roomVal,
        receiptNos,
        totalPaid,
        totalRegFee,
        createdAt: String(st.created_at || '')
      });
    });

    rows.sort((a, b) => String(a.studentId).localeCompare(String(b.studentId), 'en', { numeric: true }));
    state.rows = rows;
    applyFilters();
  }

  function applyFilters() {
    const f = state.filters;
    const q = String(f.search || '').trim().toLowerCase();
    state.filteredRows = state.rows.filter((r) => {
      if (f.term !== 'ALL' && String(r.admitTerm) !== String(f.term)) return false;
      if (f.channel !== 'ALL' && r.channelType !== f.channel) return false;
      if (f.payStatus !== 'ALL' && r.payStatus !== f.payStatus) return false;
      if (f.course !== 'ALL') {
        const key = r.courseCode || r.courseName;
        if (key !== f.course) return false;
      }
      const d = String(r.createdAt || '').slice(0, 10);
      if (f.dateFrom && d && d < f.dateFrom) return false;
      if (f.dateTo && d && d > f.dateTo) return false;
      if (q) {
        const hay = `${r.studentId} ${r.fullName} ${r.phone} ${r.courseCode} ${r.courseName} ${r.receiptNos.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  async function loadYearData(yearBE, force) {
    const client = sb();
    if (!client) {
      state.error = _lt('ยังไม่เชื่อมต่อฐานข้อมูล', 'Database not connected', '尚未连接数据库');
      render();
      return;
    }
    const targetYear = Number(yearBE || state.filters.yearBE || resolveFallbackYearBE());
    if (!force && state.loadedYear === targetYear && !state.error) {
      applyFilters();
      render();
      return;
    }
    const mySeq = (state.loadSeq = (state.loadSeq || 0) + 1);
    state.loading = true;
    state.error = '';
    state.filters.yearBE = targetYear;
    render();
    try {
      const yy = String(targetYear).slice(-2);
      const nextYy = String((Number(yy) + 1) % 100).padStart(2, '0');
      const minSid = `${yy}00000`;
      const maxSid = `${nextYy}00000`;
      const [students, pendRows] = await Promise.all([
        fetchAllPages((from, to) =>
          client.from('students')
            .select('student_id,prefix,full_name,phone_number,line_id,email,nationality,year_be,term,current_course,current_schedule,registration_channel,status,created_at')
            .gte('student_id', minSid)
            .lt('student_id', maxSid)
            .order('student_id', { ascending: true })
            .range(from, to)
        ),
        fetchAllPages((from, to) =>
          client.from('fee_settings')
            .select('key,name,amount,mode,updated_at')
            .like('key', `pending_slip:${yy}%`)
            .order('key', { ascending: true })
            .range(from, to)
        )
      ]);
      const sidList = Array.from(new Set(students.map((s) => String(s.student_id || '').trim()).filter(Boolean)));
      const receipts = [];
      const chunkSize = 200;
      const rcPromises = [];
      for (let i = 0; i < sidList.length; i += chunkSize) {
        const chunk = sidList.slice(i, i + chunkSize);
        rcPromises.push(
          client.from('receipts')
            .select('receipt_no,student_id,item_code,item_name,receipt_type,year_be,term,base_amount,reg_fee,grand_total,delivery_method,learning_mode,schedule,class_group,teacher_name,room,claim_status,edit_notes,created_at')
            .in('student_id', chunk)
            .eq('year_be', targetYear)
            .limit(1000)
            .then(({ data, error }) => {
              if (error) throw error;
              return Array.isArray(data) ? data : [];
            })
        );
      }
      if (rcPromises.length > 0) {
        const chunks = await Promise.all(rcPromises);
        chunks.forEach((arr) => { receipts.push(...arr); });
        receipts.sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
      }
      if (mySeq !== state.loadSeq) return;
      const pMap = {};
      pendRows.forEach((p) => {
        if (!p || !p.key) return;
        const sid = String(p.key).replace(/^pending_slip:/, '').trim();
        if (sid) pMap[sid] = p;
      });
      state.students = students;
      state.receipts = receipts;
      state.pendingMap = pMap;
      state.loadedYear = targetYear;
      buildCohortRows();
    } catch (err) {
      if (mySeq !== state.loadSeq) return;
      console.error('[OcaNewStudentsReport.loadYearData]', (err && err.message) ? err.message : err);
      state.error = (err && err.message) ? String(err.message) : String(err);
      toast(_lt('โหลดรายงานไม่สำเร็จ', 'Failed to load report', '报表加载失败'), state.error, 'error');
    } finally {
      if (mySeq === state.loadSeq) {
        state.loading = false;
        render();
      }
    }
  }

  function renderCourseBadge(code, name) {
    if (code && typeof global.renderCourseCodeBadgeHtml === 'function') {
      return global.renderCourseCodeBadgeHtml(code, name);
    }
    if (code) {
      return `<span class="oca-course-code-pill" title="${esc(name || code)}" style="display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;background:#E0F2FE;color:#0369A1;font-size:11.5px;font-weight:800;white-space:nowrap;">${esc(code)}</span>`;
    }
    return `<span style="color:#475569;font-size:12px;">${esc(name || '-')}</span>`;
  }

  function renderPayBadge(r) {
    if (r.payStatus === 'PAID') {
      return `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:999px;background:#DCFCE7;color:#166534;border:1px solid #86EFAC;font-size:11.5px;font-weight:800;white-space:nowrap;"><i class="fa-solid fa-circle-check"></i> ${esc(_lt('ชำระแล้ว', 'Paid', '已缴费'))}</span>`;
    }
    if (r.payStatus === 'PENDING') {
      return `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:999px;background:#FEF3C7;color:#92400E;border:1px solid #FCD34D;font-size:11.5px;font-weight:800;white-space:nowrap;"><i class="fa-solid fa-clock"></i> ${esc(_lt('รอตรวจสลิป', 'Pending Slip', '待审凭证'))}</span>`;
    }
    if (r.isSlipRejected) {
      return `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:999px;background:#FEE2E2;color:#991B1B;border:1px solid #FCA5A5;font-size:11.5px;font-weight:800;white-space:nowrap;"><i class="fa-solid fa-circle-xmark"></i> ${esc(_lt('สลิปไม่ผ่าน', 'Slip Rejected', '凭证驳回'))}</span>`;
    }
    return `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:999px;background:#F1F5F9;color:#334155;border:1px solid #CBD5E1;font-size:11.5px;font-weight:800;white-space:nowrap;"><i class="fa-solid fa-hourglass-start"></i> ${esc(_lt('ยังไม่ชำระ', 'Unpaid', '未缴费'))}</span>`;
  }

  function renderChannelBadge(r) {
    if (r.channelType === 'ONLINE') {
      return `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;background:#E0F2FE;color:#0369A1;font-size:11.5px;font-weight:700;white-space:nowrap;"><i class="fa-solid fa-globe"></i> ${esc(_lt('ออนไลน์', 'Online', '线上报名'))}</span>`;
    }
    return `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;background:#F3F4F6;color:#1F2937;font-size:11.5px;font-weight:700;white-space:nowrap;"><i class="fa-solid fa-building-columns"></i> ${esc(_lt('เคาน์เตอร์', 'Counter', '现场报名'))}</span>`;
  }

  function computeSummaries(rows) {
    let onlineCnt = 0;
    let counterCnt = 0;
    let paidCnt = 0;
    let pendingCnt = 0;
    let unpaidCnt = 0;
    let totalRev = 0;
    let totalReg = 0;

    const termMap = {};
    for (let t = 1; t <= 5; t++) {
      termMap[t] = { term: t, total: 0, online: 0, counter: 0, paid: 0, revenue: 0 };
    }
    const courseMap = new Map();

    rows.forEach((r) => {
      if (r.channelType === 'ONLINE') onlineCnt++;
      else counterCnt++;
      if (r.payStatus === 'PAID') paidCnt++;
      else if (r.payStatus === 'PENDING') pendingCnt++;
      else unpaidCnt++;
      totalRev += r.totalPaid;
      totalReg += r.totalRegFee;

      const tb = termMap[r.admitTerm] || termMap[1];
      tb.total++;
      if (r.channelType === 'ONLINE') tb.online++;
      else tb.counter++;
      if (r.payStatus === 'PAID') tb.paid++;
      tb.revenue += r.totalPaid;

      const ck = r.courseCode || r.courseName || '-';
      if (!courseMap.has(ck)) {
        courseMap.set(ck, { key: ck, code: r.courseCode, name: r.courseName, total: 0, paid: 0, revenue: 0 });
      }
      const cb = courseMap.get(ck);
      cb.total++;
      if (r.payStatus === 'PAID') cb.paid++;
      cb.revenue += r.totalPaid;
    });

    const courses = Array.from(courseMap.values()).sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));
    return {
      total: rows.length,
      onlineCnt,
      counterCnt,
      paidCnt,
      pendingCnt,
      unpaidCnt,
      totalRev,
      totalReg,
      paidPct: rows.length > 0 ? Math.round((paidCnt / rows.length) * 100) : 0,
      terms: [1, 2, 3, 4, 5].map((t) => termMap[t]),
      courses
    };
  }

  function getYearOptions(activeYear) {
    const base = Math.max(activeYear, new Date().getFullYear() + 543);
    const arr = [];
    for (let y = base + 1; y >= base - 5; y--) arr.push(y);
    return arr;
  }

  function getCourseOptions() {
    const map = new Map();
    state.rows.forEach((r) => {
      const k = r.courseCode || r.courseName;
      if (k && k !== '-' && !map.has(k)) {
        map.set(k, r.courseCode ? `${r.courseCode} — ${r.courseName}` : r.courseName);
      }
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }

  function render() {
    const view = ensureReportContainer();
    if (!view) return;
    const f = state.filters;
    const activeYear = f.yearBE || resolveFallbackYearBE();
    const yy = String(activeYear).slice(-2);
    const years = getYearOptions(activeYear);
    const courseOpts = getCourseOptions();
    const sum = computeSummaries(state.filteredRows);

    const cardStyle = 'background:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;padding:14px 16px;box-shadow:0 2px 8px rgba(15,23,42,0.04);min-width:0;';
    const thStyle = 'position:sticky;top:0;z-index:2;background:#0F3D2E;color:#FFFFFF;font-size:12px;font-weight:700;padding:10px 10px;text-align:left;white-space:nowrap;border-bottom:2px solid #D4AF37;';
    const tdStyle = 'padding:9px 10px;font-size:12.5px;color:#0F172A;border-bottom:1px solid #E2E8F0;vertical-align:middle;';
    const inputStyle = 'padding:7px 10px;border:1px solid #CBD5E1;border-radius:8px;font-size:12.5px;color:#0F172A;background:#FFFFFF;min-height:36px;box-sizing:border-box;';

    const termRowsHtml = sum.terms.map((tRow) => `
      <tr>
        <td style="${tdStyle}font-weight:700;white-space:nowrap;">${esc(_lt('เทอม', 'Term', '第'))} ${tRow.term}${getLang() === 'zh' ? ' 学期' : ''}</td>
        <td style="${tdStyle}text-align:right;font-family:monospace;font-weight:800;">${tRow.total}</td>
        <td style="${tdStyle}text-align:right;font-family:monospace;color:#0369A1;">${tRow.online}</td>
        <td style="${tdStyle}text-align:right;font-family:monospace;color:#334155;">${tRow.counter}</td>
        <td style="${tdStyle}text-align:right;font-family:monospace;color:#166534;font-weight:700;">${tRow.paid}</td>
        <td style="${tdStyle}text-align:right;font-family:monospace;font-weight:700;white-space:nowrap;">฿${formatMoney(tRow.revenue)}</td>
      </tr>
    `).join('');

    const courseRowsHtml = sum.courses.length ? sum.courses.map((cRow) => `
      <tr>
        <td style="${tdStyle}">${renderCourseBadge(cRow.code, cRow.name)}</td>
        <td style="${tdStyle}text-align:right;font-family:monospace;font-weight:800;">${cRow.total}</td>
        <td style="${tdStyle}text-align:right;font-family:monospace;color:#166534;font-weight:700;">${cRow.paid}</td>
        <td style="${tdStyle}text-align:right;font-family:monospace;font-weight:700;white-space:nowrap !important;word-break:normal !important;min-width:84px;">฿${formatMoney(cRow.revenue)}</td>
      </tr>
    `).join('') : `<tr><td colspan="4" style="${tdStyle}text-align:center;color:#475569;">${esc(_lt('ไม่มีข้อมูลคอร์สในช่วงที่เลือก', 'No courses for selected filter', '当前筛选暂无课程数据'))}</td></tr>`;

    const detailRowsHtml = state.filteredRows.length ? state.filteredRows.map((r, i) => `
      <tr style="background:${i % 2 === 0 ? '#FFFFFF' : '#F8FAFC'};">
        <td style="${tdStyle}text-align:center;color:#475569;font-family:monospace;">${i + 1}</td>
        <td style="${tdStyle}font-family:monospace;font-weight:800;white-space:nowrap;color:#0F3D2E;">${esc(r.studentId)}</td>
        <td style="${tdStyle}font-weight:700;min-width:160px;">${esc(r.fullName)}</td>
        <td style="${tdStyle}text-align:center;white-space:nowrap;"><span style="background:#F1F5F9;color:#0F172A;border-radius:999px;padding:2px 8px;font-size:11.5px;font-weight:700;">T${r.admitTerm}</span></td>
        <td style="${tdStyle}white-space:nowrap;">${renderCourseBadge(r.courseCode, r.courseName)}</td>
        <td style="${tdStyle}white-space:nowrap;color:#334155;">${r.classGroup ? `${esc(_lt('กลุ่ม', 'Group', '班组'))} ${esc(r.classGroup)}` : '-'}${r.room ? ` • ${esc(_lt('ห้อง', 'Rm', '教室'))} ${esc(r.room)}` : ''}</td>
        <td style="${tdStyle}">${renderChannelBadge(r)}</td>
        <td style="${tdStyle}">${renderPayBadge(r)}</td>
        <td style="${tdStyle}font-family:monospace;font-size:12px;white-space:nowrap;">${r.receiptNos.length ? esc(r.receiptNos.join(', ')) : '-'}</td>
        <td style="${tdStyle}text-align:right;font-family:monospace;font-weight:700;white-space:nowrap;">฿${formatMoney(r.totalPaid)}</td>
        <td style="${tdStyle}font-family:monospace;white-space:nowrap;">${esc(r.phone || '-')}</td>
        <td style="${tdStyle}white-space:nowrap;color:#334155;">${esc(fmtDateShort(r.createdAt))}</td>
      </tr>
    `).join('') : `<tr><td colspan="12" style="${tdStyle}text-align:center;padding:26px;color:#475569;">${state.loading ? esc(_lt('กำลังโหลดข้อมูล...', 'Loading...', '正在加载...')) : esc(_lt('ไม่พบรายชื่อนักศึกษาใหม่ตามเงื่อนไขที่เลือก', 'No new students match the selected filters', '未找到符合条件的新生记录'))}</td></tr>`;

    view.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;padding:4px 0 18px;max-width:100%;overflow-x:hidden;">
        <div style="${cardStyle}border-top:4px solid #0F3D2E;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div style="min-width:220px;">
            <h2 style="margin:0;font-size:18px;font-weight:800;color:#0F172A;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <i class="fa-solid fa-user-plus" style="color:#047857;"></i>
              <span>${esc(_lt('14. รายงานนักศึกษาใหม่', '14. New Students Report', '14. 新生统计报表'))}</span>
              <span style="font-size:11.5px;font-weight:800;padding:2px 10px;border-radius:999px;background:#E0F2FE;color:#0369A1;">${esc(_lt('รหัสขึ้นต้น', 'ID Prefix', '学号前缀'))} ${esc(yy)}*</span>
            </h2>
            <p style="margin:4px 0 0;font-size:12.5px;color:#475569;">${esc(_lt(`สรุปรายชื่อนักศึกษาใหม่ปีการศึกษา ${activeYear} แยกตามภาคเรียน ช่องทางสมัคร คอร์สเรียน และสถานะการชำระเงิน`, `New students enrolled in academic year ${activeYear} by term, channel, course, and payment status`, `${activeYear} 学年新生汇总，按学期、报名渠道、课程及缴费状态统计`))}</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <button type="button" id="btnNewStdRepRefresh" style="padding:8px 13px;border-radius:8px;border:1px solid #CBD5E1;background:#FFFFFF;color:#0F172A;font-size:12.5px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px;" onclick="OcaNewStudentsReport.reload()">
              <i class="fa-solid fa-rotate"></i> ${esc(_lt('รีเฟรช', 'Refresh', '刷新'))}
            </button>
            <button type="button" id="btnNewStdRepPrint" style="padding:8px 13px;border-radius:8px;border:1px solid #0F3D2E;background:#0F3D2E;color:#FFFFFF;font-size:12.5px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px;" onclick="OcaNewStudentsReport.printReport()">
              <i class="fa-solid fa-print"></i> ${esc(_lt('พิมพ์ A4', 'Print A4', '打印'))}
            </button>
            <button type="button" id="btnNewStdRepCsv" style="padding:8px 13px;border-radius:8px;border:1px solid #B45309;background:#FEF3C7;color:#92400E;font-size:12.5px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;gap:6px;" onclick="OcaNewStudentsReport.exportCsv()">
              <i class="fa-solid fa-file-csv"></i> ${esc(_lt('ส่งออก CSV', 'Export CSV', '导出表格'))}
            </button>
          </div>
        </div>

        ${state.error ? `<div style="background:#FEE2E2;color:#991B1B;border:1px solid #FCA5A5;border-radius:10px;padding:10px 14px;font-size:12.5px;font-weight:700;"><i class="fa-solid fa-triangle-exclamation"></i> ${esc(state.error)}</div>` : ''}

        <div style="${cardStyle}display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;">
          <div style="display:flex;flex-direction:column;gap:4px;min-width:130px;flex:1 1 130px;">
            <label for="selNewStdRepYear" style="font-size:11.5px;font-weight:700;color:#334155;">${esc(_lt('ปีการศึกษา', 'Academic Year', '学年'))}</label>
            <select id="selNewStdRepYear" style="${inputStyle}" onchange="OcaNewStudentsReport.onYearChange(this.value)">
              ${years.map((y) => `<option value="${y}" ${y === activeYear ? 'selected' : ''}>${y} (${esc(_lt('รหัส', 'ID', '学号'))} ${String(y).slice(-2)}*)</option>`).join('')}
            </select>
          </div>
          <div style="display:flex;flex-direction:column;gap:4px;min-width:120px;flex:1 1 120px;">
            <label for="selNewStdRepTerm" style="font-size:11.5px;font-weight:700;color:#334155;">${esc(_lt('เทอมแรกเข้า', 'Admission Term', '入学学期'))}</label>
            <select id="selNewStdRepTerm" style="${inputStyle}" onchange="OcaNewStudentsReport.onFilterChange('term', this.value)">
              <option value="ALL" ${f.term === 'ALL' ? 'selected' : ''}>${esc(_lt('ทุกเทอม (1–5)', 'All Terms (1-5)', '全部学期'))}</option>
              ${[1, 2, 3, 4, 5].map((t) => `<option value="${t}" ${String(f.term) === String(t) ? 'selected' : ''}>${esc(_lt(`เทอม ${t}`, `Term ${t}`, `第 ${t} 学期`))}</option>`).join('')}
            </select>
          </div>
          <div style="display:flex;flex-direction:column;gap:4px;min-width:150px;flex:1 1 150px;">
            <label for="selNewStdRepCourse" style="font-size:11.5px;font-weight:700;color:#334155;">${esc(_lt('คอร์สเรียน', 'Course', '课程'))}</label>
            <select id="selNewStdRepCourse" style="${inputStyle}" onchange="OcaNewStudentsReport.onFilterChange('course', this.value)">
              <option value="ALL" ${f.course === 'ALL' ? 'selected' : ''}>${esc(_lt('ทุกคอร์ส', 'All Courses', '全部课程'))}</option>
              ${courseOpts.map(([k, lbl]) => `<option value="${esc(k)}" ${f.course === k ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
            </select>
          </div>
          <div style="display:flex;flex-direction:column;gap:4px;min-width:125px;flex:1 1 125px;">
            <label for="selNewStdRepChannel" style="font-size:11.5px;font-weight:700;color:#334155;">${esc(_lt('ช่องทางสมัคร', 'Channel', '报名渠道'))}</label>
            <select id="selNewStdRepChannel" style="${inputStyle}" onchange="OcaNewStudentsReport.onFilterChange('channel', this.value)">
              <option value="ALL" ${f.channel === 'ALL' ? 'selected' : ''}>${esc(_lt('ทุกช่องทาง', 'All Channels', '全部渠道'))}</option>
              <option value="ONLINE" ${f.channel === 'ONLINE' ? 'selected' : ''}>${esc(_lt('ออนไลน์', 'Online', '线上报名'))}</option>
              <option value="COUNTER" ${f.channel === 'COUNTER' ? 'selected' : ''}>${esc(_lt('เคาน์เตอร์', 'Counter', '现场报名'))}</option>
            </select>
          </div>
          <div style="display:flex;flex-direction:column;gap:4px;min-width:130px;flex:1 1 130px;">
            <label for="selNewStdRepPay" style="font-size:11.5px;font-weight:700;color:#334155;">${esc(_lt('สถานะชำระเงิน', 'Payment Status', '缴费状态'))}</label>
            <select id="selNewStdRepPay" style="${inputStyle}" onchange="OcaNewStudentsReport.onFilterChange('payStatus', this.value)">
              <option value="ALL" ${f.payStatus === 'ALL' ? 'selected' : ''}>${esc(_lt('ทุกสถานะ', 'All Statuses', '全部状态'))}</option>
              <option value="PAID" ${f.payStatus === 'PAID' ? 'selected' : ''}>${esc(_lt('ชำระแล้ว', 'Paid', '已缴费'))}</option>
              <option value="PENDING" ${f.payStatus === 'PENDING' ? 'selected' : ''}>${esc(_lt('รอตรวจสลิป', 'Pending Slip', '待审凭证'))}</option>
              <option value="UNPAID" ${f.payStatus === 'UNPAID' ? 'selected' : ''}>${esc(_lt('ยังไม่ชำระ', 'Unpaid', '未缴费'))}</option>
            </select>
          </div>
          <div style="display:flex;flex-direction:column;gap:4px;min-width:130px;flex:1 1 130px;">
            <label for="inpNewStdRepFrom" style="font-size:11.5px;font-weight:700;color:#334155;">${esc(_lt('ตั้งแต่วันที่', 'From Date', '起始日期'))}</label>
            <input type="date" id="inpNewStdRepFrom" value="${esc(f.dateFrom)}" style="${inputStyle}" onchange="OcaNewStudentsReport.onFilterChange('dateFrom', this.value)" />
          </div>
          <div style="display:flex;flex-direction:column;gap:4px;min-width:130px;flex:1 1 130px;">
            <label for="inpNewStdRepTo" style="font-size:11.5px;font-weight:700;color:#334155;">${esc(_lt('ถึงวันที่', 'To Date', '截止日期'))}</label>
            <input type="date" id="inpNewStdRepTo" value="${esc(f.dateTo)}" style="${inputStyle}" onchange="OcaNewStudentsReport.onFilterChange('dateTo', this.value)" />
          </div>
          <div style="display:flex;flex-direction:column;gap:4px;min-width:180px;flex:2 1 190px;">
            <label for="inpNewStdRepSearch" style="font-size:11.5px;font-weight:700;color:#334155;">${esc(_lt('ค้นหา', 'Search', '搜索'))}</label>
            <input type="text" id="inpNewStdRepSearch" value="${esc(f.search)}" placeholder="${esc(_lt('รหัส / ชื่อ / เบอร์โทร / คอร์ส...', 'ID / Name / Phone / Course...', '学号 / 姓名 / 电话 / 课程...'))}" style="${inputStyle}" oninput="OcaNewStudentsReport.onSearchInput(this.value)" />
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(210px, 1fr));gap:12px;">
          <div style="${cardStyle}border-left:4px solid #0F3D2E;">
            <div style="font-size:12px;font-weight:700;color:#475569;">${esc(_lt('นักศึกษาใหม่ทั้งหมด', 'Total New Students', '新生总人数'))}</div>
            <div id="kpiNewStdTotal" style="font-size:26px;font-weight:800;color:#0F172A;font-family:monospace;margin-top:4px;">${sum.total} <span style="font-size:13px;font-weight:700;color:#475569;">${esc(_lt('คน', 'students', '人'))}</span></div>
            <div style="font-size:12px;color:#334155;margin-top:4px;">${esc(_lt('ออนไลน์', 'Online', '线上'))} <strong style="color:#0369A1;">${sum.onlineCnt}</strong> • ${esc(_lt('เคาน์เตอร์', 'Counter', '现场'))} <strong>${sum.counterCnt}</strong></div>
          </div>
          <div style="${cardStyle}border-left:4px solid #166534;">
            <div style="font-size:12px;font-weight:700;color:#475569;">${esc(_lt('ชำระค่าเรียนแล้ว', 'Paid Students', '已缴费人数'))}</div>
            <div id="kpiNewStdPaid" style="font-size:26px;font-weight:800;color:#166534;font-family:monospace;margin-top:4px;">${sum.paidCnt} <span style="font-size:13px;font-weight:700;color:#475569;">(${sum.paidPct}%)</span></div>
            <div style="font-size:12px;color:#334155;margin-top:4px;">${esc(_lt('มีใบเสร็จถูกต้องในระบบ', 'With valid official receipt', '已有有效收据记录'))}</div>
          </div>
          <div style="${cardStyle}border-left:4px solid #B45309;">
            <div style="font-size:12px;font-weight:700;color:#475569;">${esc(_lt('รอตรวจสลิป / ยังไม่ชำระ', 'Pending / Unpaid', '待审凭证 / 未缴费'))}</div>
            <div id="kpiNewStdPending" style="font-size:26px;font-weight:800;color:#92400E;font-family:monospace;margin-top:4px;">${sum.pendingCnt + sum.unpaidCnt} <span style="font-size:13px;font-weight:700;color:#475569;">${esc(_lt('คน', 'students', '人'))}</span></div>
            <div style="font-size:12px;color:#334155;margin-top:4px;">${esc(_lt('รอตรวจสลิป', 'Pending', '待审'))} <strong>${sum.pendingCnt}</strong> • ${esc(_lt('ยังไม่ชำระ', 'Unpaid', '未缴'))} <strong>${sum.unpaidCnt}</strong></div>
          </div>
          <div style="${cardStyle}border-left:4px solid #0369A1;">
            <div style="font-size:12px;font-weight:700;color:#475569;">${esc(_lt('ยอดชำระสุทธิ น.ศ. ใหม่', 'Total New Student Revenue', '新生实收总额'))}</div>
            <div id="kpiNewStdRev" style="font-size:24px;font-weight:800;color:#0369A1;font-family:monospace;margin-top:4px;">฿${formatMoney(sum.totalRev)}</div>
            <div style="font-size:12px;color:#334155;margin-top:4px;">${esc(_lt('ค่าแรกเข้าสะสม', 'Admission fees', '入学注册费合计'))}: <strong>฿${formatMoney(sum.totalReg)}</strong></div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(290px, 1fr));gap:12px;">
          <div style="${cardStyle}">
            <div style="font-size:13.5px;font-weight:800;color:#0F172A;margin-bottom:8px;"><i class="fa-solid fa-calendar-days" style="color:#047857;"></i> ${esc(_lt('สรุปรายภาคเรียน (เทอม 1–5)', 'Summary by Term (1-5)', '按学期汇总'))}</div>
            <div class="oca-table-scroll-container oca-custom-scrollbar" style="max-height:280px;overflow:auto;">
              <table style="width:100%;border-collapse:collapse;">
                <thead>
                  <tr>
                    <th style="${thStyle}">${esc(_lt('ภาคเรียน', 'Term', '学期'))}</th>
                    <th style="${thStyle}text-align:right;">${esc(_lt('รวม', 'Total', '总计'))}</th>
                    <th style="${thStyle}text-align:right;">${esc(_lt('ออนไลน์', 'Online', '线上'))}</th>
                    <th style="${thStyle}text-align:right;">${esc(_lt('เคาน์เตอร์', 'Counter', '现场'))}</th>
                    <th style="${thStyle}text-align:right;">${esc(_lt('ชำระแล้ว', 'Paid', '已缴'))}</th>
                    <th style="${thStyle}text-align:right;">${esc(_lt('ยอดเงิน', 'Revenue', '金额'))}</th>
                  </tr>
                </thead>
                <tbody>${termRowsHtml}</tbody>
              </table>
            </div>
          </div>
          <div style="${cardStyle}">
            <div style="font-size:13.5px;font-weight:800;color:#0F172A;margin-bottom:8px;"><i class="fa-solid fa-book-open" style="color:#0369A1;"></i> ${esc(_lt('สรุปตามคอร์สเรียน', 'Summary by Course', '按课程汇总'))}</div>
            <div class="oca-table-scroll-container oca-custom-scrollbar" style="max-height:280px;overflow:auto;">
              <table style="width:100%;border-collapse:collapse;">
                <thead>
                  <tr>
                    <th style="${thStyle}">${esc(_lt('คอร์สเรียน', 'Course', '课程'))}</th>
                    <th style="${thStyle}text-align:right;">${esc(_lt('จำนวน', 'Total', '人数'))}</th>
                    <th style="${thStyle}text-align:right;">${esc(_lt('ชำระแล้ว', 'Paid', '已缴'))}</th>
                    <th style="${thStyle}text-align:right;">${esc(_lt('ยอดเงิน', 'Revenue', '金额'))}</th>
                  </tr>
                </thead>
                <tbody>${courseRowsHtml}</tbody>
              </table>
            </div>
          </div>
        </div>

        <div style="${cardStyle}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <div style="font-size:13.5px;font-weight:800;color:#0F172A;"><i class="fa-solid fa-list-check" style="color:#0F3D2E;"></i> ${esc(_lt('รายชื่อนักศึกษาใหม่โดยละเอียด', 'Detailed New Student List', '新生明细名单'))}</div>
            <span style="font-size:12px;font-weight:800;padding:3px 10px;border-radius:999px;background:#F1F5F9;color:#0F172A;white-space:nowrap;">${state.filteredRows.length} ${esc(_lt('รายการ', 'records', '条'))}</span>
          </div>
          <div class="oca-table-scroll-container oca-custom-scrollbar" style="max-height:520px;overflow:auto;border:1px solid #E2E8F0;border-radius:10px;">
            <table style="width:100%;border-collapse:collapse;min-width:980px;">
              <thead>
                <tr>
                  <th style="${thStyle}text-align:center;">#</th>
                  <th style="${thStyle}">${esc(_lt('รหัสนักศึกษา', 'Student ID', '学号'))}</th>
                  <th style="${thStyle}">${esc(_lt('ชื่อ-นามสกุล', 'Full Name', '姓名'))}</th>
                  <th style="${thStyle}text-align:center;">${esc(_lt('เทอม', 'Term', '学期'))}</th>
                  <th style="${thStyle}">${esc(_lt('คอร์สเรียน', 'Course', '课程'))}</th>
                  <th style="${thStyle}">${esc(_lt('กลุ่ม/ห้อง', 'Group/Room', '班组/教室'))}</th>
                  <th style="${thStyle}">${esc(_lt('ช่องทางสมัคร', 'Channel', '报名渠道'))}</th>
                  <th style="${thStyle}">${esc(_lt('สถานะชำระเงิน', 'Payment', '缴费状态'))}</th>
                  <th style="${thStyle}">${esc(_lt('เลขใบเสร็จ', 'Receipt No.', '收据编号'))}</th>
                  <th style="${thStyle}text-align:right;">${esc(_lt('ยอดสุทธิ', 'Total', '金额'))}</th>
                  <th style="${thStyle}">${esc(_lt('เบอร์โทร', 'Phone', '电话'))}</th>
                  <th style="${thStyle}">${esc(_lt('วันที่ลงทะเบียน', 'Registered', '登记日期'))}</th>
                </tr>
              </thead>
              <tbody>${detailRowsHtml}</tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  function onYearChange(val) {
    const y = Number(val || 0);
    if (y >= 2500 && y <= 2700) {
      state.filters.course = 'ALL';
      loadYearData(y, true);
    }
  }

  function onFilterChange(key, val) {
    state.filters[key] = val;
    applyFilters();
    render();
  }

  let _searchTimer = null;
  function onSearchInput(val) {
    state.filters.search = val;
    if (_searchTimer) clearTimeout(_searchTimer);
    _searchTimer = setTimeout(() => {
      applyFilters();
      render();
      const inp = document.getElementById('inpNewStdRepSearch');
      if (inp) {
        inp.focus();
        try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (_) {}
      }
    }, 180);
  }

  function csvCell(v) {
    const s = String(v === undefined || v === null ? '' : v);
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  function exportCsv() {
    if (!state.filteredRows.length) {
      toast(_lt('ไม่มีข้อมูลส่งออก', 'Nothing to export', '暂无可导出数据'), '', 'warning');
      return;
    }
    const headers = ['Student ID', 'Full Name', 'Admission Term', 'Course Code', 'Course Name', 'Group', 'Room', 'Channel', 'Payment Status', 'Receipt Nos', 'Total Paid', 'Registration Fee', 'Phone', 'Registered Date'];
    const lines = [headers.map(csvCell).join(',')];
    state.filteredRows.forEach((r) => {
      lines.push([
        r.studentId, r.fullName, r.admitTerm, r.courseCode, r.courseName,
        r.classGroup, r.room, r.channelType, r.payStatus, r.receiptNos.join(' '),
        r.totalPaid, r.totalRegFee, r.phone, String(r.createdAt || '').slice(0, 10)
      ].map(csvCell).join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `OCA_New_Students_${state.filters.yearBE || resolveFallbackYearBE()}_T${state.filters.term}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(_lt('ส่งออก CSV สำเร็จ', 'CSV Exported', '导出成功'), `${state.filteredRows.length} ${_lt('รายการ', 'rows', '条')}`, 'success');
  }

  function printReport() {
    const f = state.filters;
    const sum = computeSummaries(state.filteredRows);
    const yearBE = f.yearBE || resolveFallbackYearBE();
    const bodyRows = state.filteredRows.map((r, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td style="font-family:monospace;font-weight:700;">${esc(r.studentId)}</td>
        <td>${esc(r.fullName)}</td>
        <td style="text-align:center;">T${r.admitTerm}</td>
        <td>${esc(r.courseCode ? `${r.courseCode} ${r.courseName}` : r.courseName)}</td>
        <td style="text-align:center;">${esc(r.channelType === 'ONLINE' ? 'ออนไลน์' : 'เคาน์เตอร์')}</td>
        <td style="text-align:center;">${esc(r.payStatus === 'PAID' ? 'ชำระแล้ว' : (r.payStatus === 'PENDING' ? 'รอตรวจ' : 'ยังไม่ชำระ'))}</td>
        <td style="font-family:monospace;">${esc(r.receiptNos.join(', ') || '-')}</td>
        <td style="text-align:right;font-family:monospace;">${formatMoney(r.totalPaid)}</td>
        <td>${esc(fmtDateShort(r.createdAt))}</td>
      </tr>
    `).join('');

    const html = `<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8"><title>OCA Report 14 - New Students ${yearBE}</title>
      <style>
        @page { size: A4 landscape; margin: 12mm; }
        body { font-family: 'Sarabun', sans-serif; color: #0F172A; background: #FFFFFF; font-size: 11px; margin: 0; }
        h1 { margin: 0 0 4px; font-size: 17px; color: #0F3D2E; }
        .sub { color: #334155; margin-bottom: 10px; font-size: 11.5px; }
        .kpi { display: flex; gap: 10px; margin-bottom: 10px; }
        .kpi div { flex: 1; border: 1px solid #CBD5E1; border-radius: 6px; padding: 6px 10px; }
        table { width: 100%; border-collapse: collapse; margin-top: 8px; }
        th, td { border: 1px solid #CBD5E1; padding: 5px 6px; text-align: left; }
        th { background: #F1F5F9; color: #0F172A; font-weight: 700; }
      </style></head><body>
      <h1>โรงเรียนวิทยสถานแห่งวัฒนธรรมตะวันออก (OCA) — รายงานนักศึกษาใหม่ ปีการศึกษา ${yearBE}</h1>
      <div class="sub">เงื่อนไข: เทอม ${esc(f.term)} • ช่องทาง ${esc(f.channel)} • สถานะ ${esc(f.payStatus)} • พิมพ์เมื่อ ${esc(new Date().toLocaleString('th-TH'))}</div>
      <div class="kpi">
        <div><strong>นักศึกษาใหม่ทั้งหมด:</strong> ${sum.total} คน (ออนไลน์ ${sum.onlineCnt} / เคาน์เตอร์ ${sum.counterCnt})</div>
        <div><strong>ชำระแล้ว:</strong> ${sum.paidCnt} คน (${sum.paidPct}%)</div>
        <div><strong>รอตรวจ / ยังไม่ชำระ:</strong> ${sum.pendingCnt} / ${sum.unpaidCnt} คน</div>
        <div><strong>ยอดชำระสุทธิ:</strong> ฿${formatMoney(sum.totalRev)} (ค่าแรกเข้า ฿${formatMoney(sum.totalReg)})</div>
      </div>
      <table>
        <thead><tr><th>#</th><th>รหัส น.ศ.</th><th>ชื่อ-นามสกุล</th><th>เทอม</th><th>คอร์สเรียน</th><th>ช่องทาง</th><th>สถานะ</th><th>เลขใบเสร็จ</th><th style="text-align:right;">ยอดเงิน (บาท)</th><th>วันที่ลงทะเบียน</th></tr></thead>
        <tbody>${bodyRows}</tbody>
      </table>
    </body></html>`;

    const win = global.open('', '_blank', 'width=1050,height=720');
    if (!win) {
      toast(_lt('เบราว์เซอร์บล็อกหน้าต่างพิมพ์', 'Pop-up blocked', '浏览器拦截了打印窗口'), '', 'warning');
      return;
    }
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 350);
  }

  async function openReportSubTab() {
    const view = ensureReportContainer();
    if (!view) return;
    view.style.display = 'block';
    if (!state.filters.yearBE) {
      state.filters.yearBE = await resolveActiveYearBE();
    }
    await loadYearData(state.filters.yearBE, false);
  }

  function reload() {
    return loadYearData(state.filters.yearBE || resolveFallbackYearBE(), true);
  }

  global.addEventListener('oca-lang-changed', () => {
    const v = document.getElementById(SUBVIEW_ID);
    if (v && v.style.display !== 'none') render();
  });

  global.OcaNewStudentsReport = {
    openReportSubTab,
    reload,
    render,
    onYearChange,
    onFilterChange,
    onSearchInput,
    exportCsv,
    printReport
  };
})(window);
