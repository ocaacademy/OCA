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

  function installReportAndSlipHooks() {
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
    countUniqueExamApplicants,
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
