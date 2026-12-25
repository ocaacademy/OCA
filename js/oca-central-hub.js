/**
 * OCA Central Data Hub (v786)
 * Single source of truth for:
 *   1. School Profile & Contact Info (school_profile_*)
 *   2. Bank Account & Payment QR (bank_payment_*)
 *   3. Receipt Standard Footer Notes (receipt_footer_*)
 *   4. Course Progression Pathway (course_next_*)
 * Stored as atomic plain-text rows in fee_settings (VARCHAR(100) safe, .slice(0, 90)).
 */
(function (global) {
  'use strict';

  const DEFAULTS = Object.freeze({
    school: Object.freeze({
      nameZh: '東方文化書院',
      nameTh: 'วิทยสถานแห่งวัฒนธรรมตะวันออก',
      nameEn: 'ORIENTAL CULTURE ACADEMY (OCA)',
      address: '64/28 ถ.รองเมือง ซอย 1 แขวงรองเมือง เขตปทุมวัน กรุงเทพมหานคร 10330',
      phone: '02-216-2826, 02-216-2827, 02-216-2828',
      line: '@OCANIHAO',
      facebook: 'โรงเรียนวิทยสถานแห่งวัฒนธรรมตะวันออก',
      tiktok: 'orientalcultureacademy'
    }),
    bank: Object.freeze({
      bankName: 'ธนาคารกสิกรไทย (KBANK)',
      accountNo: '',
      accountName: 'โรงเรียนวิทยสถานแห่งวัฒนธรรมตะวันออก',
      qrUrl: './oca_bank_payment_qr.png'
    }),
    receiptFooter: Object.freeze({
      roomNote: '(ห้องเรียนสามารถมาดูได้ในวันเปิดเรียน)',
      policyNote: ''
    })
  });

  const SCHOOL_KEY_MAP = {
    school_profile_name_zh: 'nameZh',
    school_profile_name_th: 'nameTh',
    school_profile_name_en: 'nameEn',
    school_profile_address: 'address',
    school_profile_phone: 'phone',
    school_profile_line: 'line',
    school_profile_facebook: 'facebook',
    school_profile_tiktok: 'tiktok'
  };

  const BANK_KEY_MAP = {
    bank_payment_bank_name: 'bankName',
    bank_payment_account_no: 'accountNo',
    bank_payment_account_name: 'accountName',
    bank_payment_qr_url: 'qrUrl'
  };

  const FOOTER_KEY_MAP = {
    receipt_footer_room_note: 'roomNote',
    receipt_footer_policy_note: 'policyNote'
  };

  const state = {
    school: Object.assign({}, DEFAULTS.school),
    bank: Object.assign({}, DEFAULTS.bank),
    receiptFooter: Object.assign({}, DEFAULTS.receiptFooter),
    courseNextMap: {}
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function hydrateFromRows(rows) {
    if (!Array.isArray(rows)) return;
    rows.forEach((r) => {
      if (!r || !r.key) return;
      const k = String(r.key).trim();
      const val = String(r.name == null ? '' : r.name).trim();
      if (Object.prototype.hasOwnProperty.call(SCHOOL_KEY_MAP, k) && val) {
        state.school[SCHOOL_KEY_MAP[k]] = val;
      } else if (Object.prototype.hasOwnProperty.call(BANK_KEY_MAP, k)) {
        if (val || BANK_KEY_MAP[k] === 'accountNo') state.bank[BANK_KEY_MAP[k]] = val;
      } else if (Object.prototype.hasOwnProperty.call(FOOTER_KEY_MAP, k)) {
        if (val || FOOTER_KEY_MAP[k] === 'policyNote') state.receiptFooter[FOOTER_KEY_MAP[k]] = val;
      } else if (k.startsWith('course_next_')) {
        const code = k.slice('course_next_'.length).trim().toUpperCase();
        if (code) {
          if (val) state.courseNextMap[code] = val.toUpperCase();
          else delete state.courseNextMap[code];
        }
      }
    });
    applyLiveDomBindings();
  }

  function applyLiveDomBindings() {
    if (typeof document === 'undefined') return;
    const bank = getBankPayment();
    const qrSrc = bank.qrUrl || DEFAULTS.bank.qrUrl;
    document.querySelectorAll('img[data-central-qr-img], #imgCheckoutBankQr, #imgExtHskQr').forEach((img) => {
      if (img && img.getAttribute('src') !== qrSrc) img.setAttribute('src', qrSrc);
    });
    document.querySelectorAll('[data-central-bank-name]').forEach((el) => {
      el.textContent = bank.bankName || '';
    });
    document.querySelectorAll('[data-central-bank-acct]').forEach((el) => {
      el.textContent = bank.accountNo || '';
    });
  }

  async function load(supabaseClient, force) {
    const sb = supabaseClient || (typeof global._supabase !== 'undefined' ? global._supabase : null);
    if (!sb || typeof sb.from !== 'function') return;
    try {
      const _q = () => sb
        .from('fee_settings')
        .select('key, name, updated_at')
        .or('key.like.school_profile_%,key.like.bank_payment_%,key.like.receipt_footer_%,key.like.course_next_%');
      const { data, error } = (!force && typeof global.ocaCachedFeeSettingsQuery === 'function')
        ? await global.ocaCachedFeeSettingsQuery('oca_central_hub', _q, 45000, Boolean(force))
        : await _q();
      if (error) {
        console.warn('[OcaCentralHub.load] warning:', error.message || error);
        return;
      }
      if (Array.isArray(data)) hydrateFromRows(data);
    } catch (err) {
      console.warn('[OcaCentralHub.load] exception:', err && err.message ? err.message : err);
    }
  }

  function getSchoolProfile() {
    return Object.assign({}, state.school);
  }

  function getBankPayment() {
    return Object.assign({}, state.bank);
  }

  function getReceiptFooter() {
    return Object.assign({}, state.receiptFooter);
  }

  function getNextCourseCode(code) {
    const c = String(code || '').trim().toUpperCase();
    if (!c) return '';
    return state.courseNextMap[c] || '';
  }

  function getAllCourseNextMap() {
    return Object.assign({}, state.courseNextMap);
  }

  async function saveKeyValues(entries, okMsg) {
    const sb = typeof global._supabase !== 'undefined' ? global._supabase : null;
    if (!sb) {
      global.showToast?.('ไม่สามารถเชื่อมต่อฐานข้อมูล', '', 'error');
      return false;
    }
    const nowIso = new Date().toISOString();
    const rows = entries.map((item) => ({
      key: String(item.key).slice(0, 50),
      name: String(item.value == null ? '' : item.value).trim().slice(0, 90),
      amount: 0,
      mode: 'CENTRAL_HUB',
      updated_at: nowIso
    }));
    const { error } = await sb.from('fee_settings').upsert(rows, { onConflict: 'key' });
    if (error) {
      global.showToast?.('บันทึกข้อมูลไม่สำเร็จ', error.message || '', 'error');
      return false;
    }
    if (typeof global.ocaInvalidateFeeSettingsCache === 'function') {
      global.ocaInvalidateFeeSettingsCache('oca_central_hub');
    }
    hydrateFromRows(rows);
    if (typeof global.broadcastOcaDataSync === 'function') {
      global.broadcastOcaDataSync('fee_settings', 'UPDATE', { key: 'oca_central_hub' });
    }
    global.showToast?.(okMsg || 'บันทึกข้อมูลศูนย์กลางเรียบร้อยแล้ว', 'ซิงก์เข้าทั้ง 2 ระบบอัตโนมัติ', 'success');
    return true;
  }

  function renderPathwayRows() {
    const tbody = document.getElementById('tbodyCentralHubPathway');
    if (!tbody) return;
    const q = String(document.getElementById('inpCentralPathwaySearch')?.value || '').trim().toLowerCase();
    const list = (Array.isArray(global.cachedCoursesList) ? global.cachedCoursesList : [])
      .filter((c) => c && c.is_active !== false && c.code)
      .slice()
      .sort((a, b) => String(a.code || '').localeCompare(String(b.code || ''), 'en', { numeric: true, sensitivity: 'base' }));
    const filtered = q
      ? list.filter((c) => `${c.code || ''} ${c.name || ''}`.toLowerCase().includes(q))
      : list;
    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="3" style="text-align:center; padding:16px; color:var(--text-muted);">ไม่พบรายวิชาที่ตรงกับคำค้นหา</td></tr>';
      return;
    }
    const optsBase = list.map((c) => `<option value="${esc(String(c.code).toUpperCase())}">${esc(String(c.code).toUpperCase())} — ${esc(String(c.name || '').slice(0, 38))}</option>`).join('');
    tbody.innerHTML = filtered.map((c) => {
      const codeUp = String(c.code || '').trim().toUpperCase();
      const curNext = state.courseNextMap[codeUp] || '';
      return `<tr data-ch-code="${esc(codeUp)}">
        <td style="font-family:monospace; font-weight:800; white-space:nowrap;">${esc(codeUp)}</td>
        <td>${esc(c.name || '-')}</td>
        <td style="min-width:220px;"><select class="oca-input sel-ch-next" data-code="${esc(codeUp)}" style="height:32px; font-size:12px;"><option value="">— อัตโนมัติตามระบบ —</option>${optsBase}</select></td>
      </tr>`;
    }).join('');
    tbody.querySelectorAll('.sel-ch-next').forEach((sel) => {
      const codeUp = sel.dataset.code || '';
      sel.value = state.courseNextMap[codeUp] || '';
      sel.addEventListener('change', async () => {
        const nextCode = String(sel.value || '').trim().toUpperCase();
        await saveKeyValues(
          [{ key: `course_next_${codeUp}`, value: nextCode }],
          nextCode ? `ตั้งเส้นทาง ${codeUp} → ${nextCode} แล้ว` : `รีเซ็ต ${codeUp} เป็นอัตโนมัติแล้ว`
        );
      });
    });
  }

  function populateFormInputs() {
    const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v == null ? '' : String(v); };
    setV('inpChSchoolZh', state.school.nameZh);
    setV('inpChSchoolTh', state.school.nameTh);
    setV('inpChSchoolEn', state.school.nameEn);
    setV('inpChSchoolAddr', state.school.address);
    setV('inpChSchoolPhone', state.school.phone);
    setV('inpChSchoolLine', state.school.line);
    setV('inpChSchoolFb', state.school.facebook);
    setV('inpChSchoolTiktok', state.school.tiktok);
    setV('inpChBankName', state.bank.bankName);
    setV('inpChBankAcct', state.bank.accountNo);
    setV('inpChBankHolder', state.bank.accountName);
    setV('inpChBankQr', state.bank.qrUrl);
    setV('inpChFooterRoom', state.receiptFooter.roomNote);
    setV('inpChFooterPolicy', state.receiptFooter.policyNote);
    const prev = document.getElementById('imgChBankQrPreview');
    if (prev) prev.setAttribute('src', state.bank.qrUrl || DEFAULTS.bank.qrUrl);
  }

  async function openStaffCentralHubPage() {
    const refTab = document.getElementById('tabSearch') || document.querySelector('.oca-view-tab');
    const canvas = refTab && refTab.parentElement;
    if (!canvas) return;
    let host = document.getElementById('tabCentralHub');
    if (!host) {
      host = document.createElement('div');
      host.id = 'tabCentralHub';
      host.className = 'oca-view-tab oca-docked-fullpage-host';
      host.style.display = 'none';
      host.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:18px; max-width:100%;">
          <div class="oca-chart-card" style="padding:20px 24px; border:1px solid rgba(215,166,0,0.35);">
            <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; margin-bottom:14px; padding-bottom:10px; border-bottom:1px solid var(--border-soft);">
              <div>
                <h2 style="font-size:18px; font-weight:800; color:var(--text-main); margin:0;"><i class="fa-solid fa-building-columns" style="color:var(--color-gold); margin-right:8px;"></i>ศูนย์กลางข้อมูลสถาบัน (Central Data Hub)</h2>
                <div style="font-size:12.5px; color:var(--text-muted); margin-top:3px;">ตั้งค่าครั้งเดียว ซิงก์ข้อมูลตรงกันทั้งระบบเจ้าหน้าที่ ใบเสร็จ และระบบนักศึกษา</div>
              </div>
            </div>
            <div style="font-size:14px; font-weight:800; color:var(--text-main); margin-bottom:10px;">1. ข้อมูลสถาบัน &amp; ช่องทางติดต่อ (หัวใบเสร็จ / รายงานพิมพ์)</div>
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(230px, 1fr)); gap:12px;">
              <div><label class="oca-label">ชื่อภาษาจีน</label><input id="inpChSchoolZh" class="oca-input" maxlength="90"></div>
              <div><label class="oca-label">ชื่อภาษาไทย</label><input id="inpChSchoolTh" class="oca-input" maxlength="90"></div>
              <div><label class="oca-label">ชื่อภาษาอังกฤษ</label><input id="inpChSchoolEn" class="oca-input" maxlength="90"></div>
              <div><label class="oca-label">เบอร์โทรศัพท์</label><input id="inpChSchoolPhone" class="oca-input" maxlength="90"></div>
              <div style="grid-column:1 / -1;"><label class="oca-label">ที่อยู่สถาบัน</label><input id="inpChSchoolAddr" class="oca-input" maxlength="90"></div>
              <div><label class="oca-label">LINE Official</label><input id="inpChSchoolLine" class="oca-input" maxlength="90"></div>
              <div><label class="oca-label">Facebook</label><input id="inpChSchoolFb" class="oca-input" maxlength="90"></div>
              <div><label class="oca-label">TikTok</label><input id="inpChSchoolTiktok" class="oca-input" maxlength="90"></div>
            </div>
          </div>

          <div class="oca-chart-card" style="padding:20px 24px; border:1px solid rgba(5,150,105,0.32);">
            <div style="font-size:14px; font-weight:800; color:var(--text-main); margin-bottom:10px;">2. บัญชีรับโอนเงิน &amp; QR Code ชำระเงิน</div>
            <div style="display:grid; grid-template-columns:1fr auto; gap:16px; align-items:start;">
              <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:12px;">
                <div><label class="oca-label">ชื่อธนาคาร</label><input id="inpChBankName" class="oca-input" maxlength="90"></div>
                <div><label class="oca-label">เลขที่บัญชี</label><input id="inpChBankAcct" class="oca-input" maxlength="90" placeholder="เช่น xxx-x-xxxxx-x"></div>
                <div style="grid-column:1 / -1;"><label class="oca-label">ชื่อบัญชี</label><input id="inpChBankHolder" class="oca-input" maxlength="90"></div>
                <div style="grid-column:1 / -1;"><label class="oca-label">ลิงก์รูป QR Code รับโอน</label><input id="inpChBankQr" class="oca-input" maxlength="90" placeholder="./oca_bank_payment_qr.png"></div>
              </div>
              <div style="text-align:center; padding:8px; border:1px solid var(--border-soft); border-radius:10px; background:#FFFFFF;">
                <img id="imgChBankQrPreview" src="./oca_bank_payment_qr.png" alt="QR Preview" style="width:110px; height:110px; object-fit:contain; display:block;" />
                <span style="font-size:10.5px; color:#475569; font-weight:700;">ตัวอย่าง QR</span>
              </div>
            </div>
          </div>

          <div class="oca-chart-card" style="padding:20px 24px; border:1px solid rgba(56,189,248,0.32);">
            <div style="font-size:14px; font-weight:800; color:var(--text-main); margin-bottom:10px;">3. หมายเหตุมาตรฐานท้ายใบเสร็จ</div>
            <div style="display:grid; grid-template-columns:1fr; gap:12px;">
              <div><label class="oca-label">หมายเหตุแจ้งห้องเรียน/วันเปิดเรียน</label><input id="inpChFooterRoom" class="oca-input" maxlength="90"></div>
              <div><label class="oca-label">ข้อความนโยบายเพิ่มเติมท้ายใบเสร็จ (ไม่บังคับ)</label><input id="inpChFooterPolicy" class="oca-input" maxlength="90" placeholder="เช่น ใบเสร็จนี้ไม่สามารถใช้ลดหย่อนภาษีได้"></div>
            </div>
          </div>

          <div class="oca-chart-card" style="padding:20px 24px; border:1px solid var(--border-soft);">
            <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
              <div style="font-size:14px; font-weight:800; color:var(--text-main);">4. เส้นทางการเรียนต่อ (Course Progression Pathway)</div>
              <input type="search" id="inpCentralPathwaySearch" class="oca-input" placeholder="ค้นหารหัส / ชื่อคอร์ส..." style="height:34px; width:220px; font-size:12.5px;">
            </div>
            <div class="oca-table-scroll-container oca-custom-scrollbar" style="max-height:380px; overflow:auto; border:1px solid var(--border-soft); border-radius:10px;">
              <table class="oca-fee-term-table"><thead><tr><th style="text-align:left;">รหัสคอร์ส</th><th style="text-align:left;">ชื่อรายวิชา</th><th style="text-align:left;">คอร์สถัดไป (Next Course)</th></tr></thead><tbody id="tbodyCentralHubPathway"></tbody></table>
            </div>
          </div>
        </div>`;
      canvas.appendChild(host);

      let _chTimerSchool = null, _chTimerBank = null, _chTimerFooter = null;
      const saveSchoolAuto = () => {
        if (_chTimerSchool) clearTimeout(_chTimerSchool);
        _chTimerSchool = setTimeout(() => saveKeyValues([
          { key: 'school_profile_name_zh', value: document.getElementById('inpChSchoolZh')?.value || '' },
          { key: 'school_profile_name_th', value: document.getElementById('inpChSchoolTh')?.value || '' },
          { key: 'school_profile_name_en', value: document.getElementById('inpChSchoolEn')?.value || '' },
          { key: 'school_profile_address', value: document.getElementById('inpChSchoolAddr')?.value || '' },
          { key: 'school_profile_phone', value: document.getElementById('inpChSchoolPhone')?.value || '' },
          { key: 'school_profile_line', value: document.getElementById('inpChSchoolLine')?.value || '' },
          { key: 'school_profile_facebook', value: document.getElementById('inpChSchoolFb')?.value || '' },
          { key: 'school_profile_tiktok', value: document.getElementById('inpChSchoolTiktok')?.value || '' }
        ], 'บันทึกข้อมูลสถาบันเรียบร้อย'), 450);
      };
      ['inpChSchoolZh', 'inpChSchoolTh', 'inpChSchoolEn', 'inpChSchoolAddr', 'inpChSchoolPhone', 'inpChSchoolLine', 'inpChSchoolFb', 'inpChSchoolTiktok'].forEach(id => {
        document.getElementById(id)?.addEventListener('change', saveSchoolAuto);
      });

      const saveBankAuto = () => {
        if (_chTimerBank) clearTimeout(_chTimerBank);
        _chTimerBank = setTimeout(async () => {
          const qr = document.getElementById('inpChBankQr')?.value || DEFAULTS.bank.qrUrl;
          const ok = await saveKeyValues([
            { key: 'bank_payment_bank_name', value: document.getElementById('inpChBankName')?.value || '' },
            { key: 'bank_payment_account_no', value: document.getElementById('inpChBankAcct')?.value || '' },
            { key: 'bank_payment_account_name', value: document.getElementById('inpChBankHolder')?.value || '' },
            { key: 'bank_payment_qr_url', value: qr }
          ], 'บันทึกบัญชีรับโอนและ QR Code เรียบร้อย');
          if (ok) {
            const prev = document.getElementById('imgChBankQrPreview');
            if (prev) prev.setAttribute('src', qr || DEFAULTS.bank.qrUrl);
          }
        }, 450);
      };
      ['inpChBankName', 'inpChBankAcct', 'inpChBankHolder', 'inpChBankQr'].forEach(id => {
        document.getElementById(id)?.addEventListener('change', saveBankAuto);
      });

      const saveFooterAuto = () => {
        if (_chTimerFooter) clearTimeout(_chTimerFooter);
        _chTimerFooter = setTimeout(() => saveKeyValues([
          { key: 'receipt_footer_room_note', value: document.getElementById('inpChFooterRoom')?.value || '' },
          { key: 'receipt_footer_policy_note', value: document.getElementById('inpChFooterPolicy')?.value || '' }
        ], 'บันทึกหมายเหตุมาตรฐานท้ายใบเสร็จเรียบร้อย'), 450);
      };
      ['inpChFooterRoom', 'inpChFooterPolicy'].forEach(id => {
        document.getElementById(id)?.addEventListener('change', saveFooterAuto);
      });

      document.getElementById('inpCentralPathwaySearch')?.addEventListener('input', renderPathwayRows);
    }

    if (typeof global.switchNav === 'function' && !global.switchNav.__ocaCentralHubWrapped) {
      const _origSwitchNav = global.switchNav;
      const _wrapSwitchNav = function () {
        const h = document.getElementById('tabCentralHub');
        if (h) { h.style.display = 'none'; h.classList.remove('active'); }
        return _origSwitchNav.apply(this, arguments);
      };
      _wrapSwitchNav.__ocaCentralHubWrapped = true;
      global.switchNav = _wrapSwitchNav;
    }

    document.querySelectorAll('.oca-view-tab').forEach((v) => { v.style.display = 'none'; v.classList.remove('active'); });
    host.style.display = 'block';
    host.classList.add('active');
    document.querySelectorAll('.oca-sidebar .oca-menu-item-btn, .oca-sub-item-btn').forEach((el) => el.classList.remove('active'));
    document.getElementById('btnNavCentralHub')?.classList.add('active');
    if (typeof global.toggleSidebar === 'function' && global.innerWidth <= 1024) global.toggleSidebar(false);

    await load(null, true);
    populateFormInputs();
    renderPathwayRows();
  }

  function mountStaffCentralHubMenu() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('btnNavCentralHub')) return;
    const targetRail = document.querySelector('#catCourses .oca-tree-rail')
      || document.querySelector('#btnNavNoticeBoard')?.parentElement;
    if (!targetRail) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnNavCentralHub';
    btn.className = 'oca-sub-item-btn';
    btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" style="margin-right:2px; flex-shrink:0;"><rect width="24" height="24" rx="5" fill="#022c22"/><path d="M4 10l8-5 8 5v2H4v-2zm2 4h2v5H6v-5zm5 0h2v5h-2v-5zm5 0h2v5h-2v-5zM4 20h16v1.5H4V20z" fill="#E5D3B3"/></svg><span style="white-space:normal; line-height:1.25;">ศูนย์กลางข้อมูลสถาบัน</span>';
    btn.addEventListener('click', () => { openStaffCentralHubPage(); });
    targetRail.appendChild(btn);
  }

  if (typeof document !== 'undefined') {
    const boot = () => {
      mountStaffCentralHubMenu();
      setTimeout(() => {
        mountStaffCentralHubMenu();
        load();
      }, 1500);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }

  global.OcaCentralHub = {
    DEFAULTS,
    hydrateFromRows,
    load,
    getSchoolProfile,
    getBankPayment,
    getReceiptFooter,
    getNextCourseCode,
    getAllCourseNextMap,
    applyLiveDomBindings,
    openStaffCentralHubPage,
    mountStaffCentralHubMenu
  };
})(typeof window !== 'undefined' ? window : this);
