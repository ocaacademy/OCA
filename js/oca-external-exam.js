/* OCA External HSK / YCT Guest Exam Registration Portal (v831) — 3-Lang TH/EN/ZH, Status Tab, Zero rows in students table */
(function (global) {
  'use strict';

  const DRAFT_KEY = 'oca_ext_hsk_draft_v1';
  let _exams = [];
  let _examCatLocked = false;
  let _examCatLockReason = '';
  let _hskResultShipFee = 0;
  let _hskResultShipEnabled = false;
  let _bankInfo = { bankName: 'ธนาคารกสิกรไทย (KBANK)', accountName: 'โรงเรียนวิทยสถานแห่งวัฒนธรรมตะวันออก (OCA)', accountNo: '' };
  let _idCardFile = null;
  let _photoFile = null;
  let _slipFile = null;
  let _resubSlipFile = null;
  let _draftCtrl = null;
  let _isSubmitting = false;
  let _isResubmitting = false;
  let _activeTab = 'register';
  let _lastStatusData = null;
  let _doneRefCode = '';
  const _objUrls = { idcard: '', photo: '', slip: '' };

  const DICT = {
    th: {
      noExams: 'ยังไม่มีรอบสอบ HSK / YCT เปิดรับสมัครในขณะนี้',
      loadErr: 'โหลดรอบสอบไม่สำเร็จ: ',
      secPaper: 'HSK Paper (กระดาษ) — ระดับ 1–6',
      secCom: 'HSK Computer (คอมพิวเตอร์) — ระดับ 3–6',
      secYct: 'YCT Paper (กระดาษ) — ระดับ 1–4',
      timeLbl: 'เวลา',
      examDate: 'วันสอบ',
      admitDate: 'รับบัตร',
      openOn: 'เปิดรับสมัคร',
      closed: 'ปิดรับสมัครแล้ว',
      tempClosed: 'ปิดรับสมัครชั่วคราว',
      catLockedBanner: 'ระบบปิดรับสมัครสอบ HSK / YCT ชั่วคราว',
      full: 'ที่นั่งเต็มแล้ว',
      delivTitle: 'วิธีรับผลสอบ HSK / YCT *',
      delivPickup: 'รับผลสอบด้วยตนเองที่สถาบัน (ฟรี ฿0)',
      delivShip: 'จัดส่งผลสอบทางไปรษณีย์',
      delivShipSuffix: 'เหมาจ่ายต่อ 1 ใบเสร็จ',
      free: 'ฟรี',
      shipAddrLbl: 'ที่อยู่จัดส่งผลสอบ (กรอกให้ครบถ้วนพร้อมรหัสไปรษณีย์) *',
      shipAddrPh: 'บ้านเลขที่ ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด รหัสไปรษณีย์',
      draftId: 'กู้คืนสำเนาบัตรจากแบบร่างในเครื่องแล้ว',
      draftPhoto: 'กู้คืนรูปถ่ายหน้าตรงจากแบบร่างในเครื่องแล้ว',
      draftSlip: 'กู้คืนสลิปโอนเงินจากแบบร่างในเครื่องแล้ว',
      attached: 'แนบไฟล์แล้ว: ',
      attachedPhoto: 'แนบรูปถ่ายแล้ว: ',
      attachedSlip: 'แนบสลิปแล้ว: ',
      hintId: 'บังคับแนบสำเนาบัตรประชาชน/พาสปอร์ตก่อนส่งใบสมัคร',
      hintPhoto: 'บังคับแนบรูปถ่ายหน้าตรง (พื้นหลังเรียบ / สีขาว / สีฟ้า) ก่อนส่งใบสมัคร',
      hintSlip: 'แนบสลิปโอนเงินต้นฉบับที่มี QR ธนาคารชัดเจน (1 คน : 1 สลิป : 1 ใบเสร็จ)',
      draftCleared: 'ล้างแบบร่างเรียบร้อยแล้ว',
      badImg: 'รองรับเฉพาะไฟล์ภาพ JPG / PNG / WEBP ขนาดไม่เกิน 5 MB',
      errNoExam: 'กรุณาเลือกรอบสอบ HSK / YCT อย่างน้อย 1 รายการ',
      errNames: 'กรุณากรอกชื่อ-นามสกุลทั้งภาษาไทยและภาษาอังกฤษ',
      errCid: 'เลขบัตรประชาชน 13 หลักไม่ถูกต้อง',
      errPassport: 'กรุณากรอกเลขพาสปอร์ตให้ถูกต้อง (6–20 ตัวอักษร)',
      errDob: 'กรุณาระบุวันเดือนปีเกิดรูปแบบ YYYY-MM-DD (เช่น 2000-01-31)',
      errFields: 'กรุณากรอกข้อมูลให้ครบทุกช่องที่บังคับ (เบอร์โทร 8–15 หลัก)',
      errShipAddr: 'กรุณากรอกที่อยู่จัดส่งผลสอบให้ครบถ้วน (อย่างน้อย 8 ตัวอักษร)',
      errNoId: 'กรุณาแนบสำเนาบัตรประชาชน / พาสปอร์ตก่อนยืนยันการสมัคร',
      errNoPhoto: 'กรุณาแนบรูปถ่ายหน้าตรงสำหรับบัตรเข้าห้องสอบ HSK / YCT',
      errNoSlip: 'กรุณาแนบสลิปโอนเงินค่าสมัครสอบ',
      errSlipFail: 'สลิปโอนเงินไม่ผ่านการตรวจสอบ',
      errSubmitFail: 'ส่งใบสมัครไม่สำเร็จ',
      doneTitle: 'ส่งใบสมัครสอบ HSK / YCT เรียบร้อยแล้ว',
      doneHint: 'กรุณาบันทึกรหัสอ้างอิงนี้ไว้ใช้ตรวจสอบสถานะการอนุมัติสลิป',
      doneToast: 'ส่งใบสมัครสำเร็จ รหัสอ้างอิง ',
      doneCheckBtn: 'ตรวจสอบสถานะทันที',
      doneNewBtn: 'สมัครสอบเพิ่มอีกท่าน',
      checking: 'กำลังตรวจสอบ...',
      notFound: 'ไม่พบข้อมูลหรือรหัสยืนยันไม่ตรง',
      refLbl: 'รหัสอ้างอิง:',
      regCodeLbl: 'รหัสสมัครสอบ HSK/YCT:',
      applicantLbl: 'ผู้สมัคร:',
      totalLbl: 'ยอดรวม:',
      statusLbl: 'สถานะ:',
      receiptLbl: 'ใบเสร็จ #',
      rejectLbl: 'เหตุผลตีกลับ:',
      resubBtn: 'ส่งสลิปใหม่',
      resubNeedFile: 'กรุณาแนบสลิปโอนเงินใหม่',
      resubOk: 'ส่งสลิปใหม่เรียบร้อยแล้ว',
      resubFail: 'ส่งสลิปใหม่ไม่สำเร็จ',
      statusPending: 'รอตรวจสอบสลิป',
      statusApproved: 'อนุมัติแล้ว',
      statusRejected: 'สลิปถูกตีกลับ'
    },
    en: {
      noExams: 'No HSK / YCT exam rounds are currently open.',
      loadErr: 'Failed to load exam rounds: ',
      secPaper: 'HSK Paper — Levels 1–6',
      secCom: 'HSK Computer (iBT) — Levels 3–6',
      secYct: 'YCT Paper — Levels 1–4',
      timeLbl: 'Time',
      examDate: 'Exam Date',
      admitDate: 'Admit Card',
      openOn: 'Opens',
      closed: 'Registration Closed',
      tempClosed: 'Temporarily Closed',
      catLockedBanner: 'HSK / YCT registration is temporarily closed',
      full: 'Full',
      delivTitle: 'HSK / YCT Result Delivery Method *',
      delivPickup: 'Pick up at OCA Institute (Free ฿0)',
      delivShip: 'Postal Delivery',
      delivShipSuffix: 'flat fee per receipt',
      free: 'Free',
      shipAddrLbl: 'Mailing Address for Exam Result (include postal code) *',
      shipAddrPh: 'House no., street, sub-district, district, province, postal code',
      draftId: 'ID copy restored from device draft',
      draftPhoto: 'Applicant portrait restored from device draft',
      draftSlip: 'Payment slip restored from device draft',
      attached: 'Attached: ',
      attachedPhoto: 'Photo attached: ',
      attachedSlip: 'Slip attached: ',
      hintId: 'Required: attach Citizen ID or Passport copy before submitting',
      hintPhoto: 'Required: attach front-facing portrait photo (plain white/blue background)',
      hintSlip: 'Attach original transfer slip with clear bank QR (1 person : 1 slip : 1 receipt)',
      draftCleared: 'Draft cleared successfully',
      badImg: 'Only JPG / PNG / WEBP images up to 5 MB are supported',
      errNoExam: 'Please select at least 1 HSK / YCT exam level',
      errNames: 'Please enter full name in both Thai and English',
      errCid: 'Invalid 13-digit Thai Citizen ID',
      errPassport: 'Please enter a valid Passport number (6–20 alphanumeric chars)',
      errDob: 'Please enter Date of Birth as YYYY-MM-DD (e.g. 2000-01-31)',
      errFields: 'Please complete all required fields (phone 8–15 digits)',
      errShipAddr: 'Please enter the complete mailing address (at least 8 characters)',
      errNoId: 'Please attach your Citizen ID / Passport copy',
      errNoPhoto: 'Please attach a portrait photo for the exam admit card',
      errNoSlip: 'Please attach your transfer payment slip',
      errSlipFail: 'Payment slip verification failed',
      errSubmitFail: 'Submission failed',
      doneTitle: 'HSK / YCT Registration Submitted',
      doneHint: 'Please save this reference code to track slip approval status',
      doneToast: 'Submitted! Reference code: ',
      doneCheckBtn: 'Check Status Now',
      doneNewBtn: 'Register Another Applicant',
      checking: 'Checking...',
      notFound: 'Registration not found or verification mismatch',
      refLbl: 'Reference Code:',
      regCodeLbl: 'HSK/YCT Exam Reg Code:',
      applicantLbl: 'Applicant:',
      totalLbl: 'Total Amount:',
      statusLbl: 'Status:',
      receiptLbl: 'Receipt #',
      rejectLbl: 'Rejection Reason:',
      resubBtn: 'Resubmit New Slip',
      resubNeedFile: 'Please attach a new payment slip image',
      resubOk: 'New slip resubmitted successfully',
      resubFail: 'Failed to resubmit slip',
      statusPending: 'Pending Verification',
      statusApproved: 'Approved',
      statusRejected: 'Slip Rejected'
    },
    zh: {
      noExams: '目前暂无开放报名的 HSK / YCT 考试场次',
      loadErr: '加载考试场次失败：',
      secPaper: 'HSK 纸笔考试 — 1–6 级',
      secCom: 'HSK 计算机考试（机考）— 3–6 级',
      secYct: 'YCT 纸笔考试 — 1–4 级',
      timeLbl: '时间',
      examDate: '考试日期',
      admitDate: '准考证领取',
      openOn: '开放报名',
      closed: '报名已截止',
      tempClosed: '暂未开放',
      catLockedBanner: 'HSK / YCT 考试报名暂时关闭',
      full: '名额已满',
      delivTitle: 'HSK / YCT 成绩单领取方式 *',
      delivPickup: '到校自取（免费 ฿0）',
      delivShip: '邮寄成绩单',
      delivShipSuffix: '每张收据一口价',
      free: '免费',
      shipAddrLbl: '成绩单邮寄地址（请填写完整地址与邮编）*',
      shipAddrPh: '门牌号、街道、区/县、府/省、邮政编码',
      draftId: '已从本机草稿恢复证件复印件',
      draftPhoto: '已从本机草稿恢复免冠证件照',
      draftSlip: '已从本机草稿恢复转账凭证',
      attached: '已上传文件：',
      attachedPhoto: '已上传证件照：',
      attachedSlip: '已上传凭证：',
      hintId: '提交前必须上传身份证或护照照片',
      hintPhoto: '提交前必须上传正面免冠证件照（纯色/白/蓝背景）',
      hintSlip: '请上传含清晰银行二维码的原始转账凭证（1 人 : 1 凭证 : 1 收据）',
      draftCleared: '已清除草稿',
      badImg: '仅支持 JPG / PNG / WEBP 格式且不超过 5 MB 的图片',
      errNoExam: '请至少选择 1 个 HSK / YCT 考试级别',
      errNames: '请同时填写泰文与英文姓名',
      errCid: '13 位泰国身份证号无效',
      errPassport: '请输入有效的护照号码（6–20 位字母或数字）',
      errDob: '请按 YYYY-MM-DD 格式填写出生日期（如 2000-01-31）',
      errFields: '请填写所有必填项（联系电话 8–15 位数字）',
      errShipAddr: '请填写完整的邮寄地址（至少 8 个字符）',
      errNoId: '请上传身份证/护照复印件',
      errNoPhoto: '请上传用于准考证的正面免冠证件照',
      errNoSlip: '请上传报名费转账凭证',
      errSlipFail: '转账凭证核验未通过',
      errSubmitFail: '提交报名失败',
      doneTitle: 'HSK / YCT 报名已提交成功',
      doneHint: '请保存此查询编号，以便随时查看凭证审核状态',
      doneToast: '提交成功，查询编号：',
      doneCheckBtn: '立即查询状态',
      doneNewBtn: '继续为他人报名',
      checking: '正在查询...',
      notFound: '未找到记录或核验信息不匹配',
      refLbl: '查询编号：',
      regCodeLbl: 'HSK/YCT 报名编号：',
      applicantLbl: '考生姓名：',
      totalLbl: '实付总额：',
      statusLbl: '审核状态：',
      receiptLbl: '收据号 #',
      rejectLbl: '驳回原因：',
      resubBtn: '重新上传凭证',
      resubNeedFile: '请选择新的转账凭证图片',
      resubOk: '新凭证已重新提交',
      resubFail: '重新提交凭证失败',
      statusPending: '待审核凭证',
      statusApproved: '已通过审核',
      statusRejected: '凭证已驳回'
    }
  };

  function curLang() {
    const l = String(global._currentSystemLang || (global.localStorage && localStorage.getItem('oca_student_lang')) || 'th').toLowerCase();
    return DICT[l] ? l : 'th';
  }
  function tr(key) {
    const l = curLang();
    return (DICT[l] && DICT[l][key]) || DICT.th[key] || key;
  }

  function sb() { return global._supabase || null; }
  let _anonUploadSb = null;
  function anonStorageClient() {
    if (_anonUploadSb) return _anonUploadSb;
    try {
      const url = (global.OcaSharedUtils && global.OcaSharedUtils.CONFIG && global.OcaSharedUtils.CONFIG.SUPABASE_URL) || global.SUPABASE_URL || 'https://bapsvgjgexjhqnykilse.supabase.co';
      const key = (global.OcaSharedUtils && global.OcaSharedUtils.CONFIG && global.OcaSharedUtils.CONFIG.SUPABASE_ANON_KEY) || global.SUPABASE_ANON_KEY || 'sb_publishable_LLxdgD2RTMYpl8ygAK3v9w_vRAbqpWQ';
      if (url && key && global.supabase && typeof global.supabase.createClient === 'function') {
        _anonUploadSb = global.supabase.createClient(url, key, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
        });
        return _anonUploadSb;
      }
    } catch (_) {}
    return sb();
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function toast(msg) {
    const el = document.getElementById('stToast');
    if (el) {
      el.textContent = msg;
      el.classList.remove('st-hidden');
      clearTimeout(el._t);
      el.classList.add('st-toast-show');
      el._t = setTimeout(() => { el.classList.remove('st-toast-show'); el.classList.add('st-hidden'); }, 3800);
    } else if (typeof global.showToast === 'function') {
      global.showToast(msg);
    }
  }
  function showErr(msg) {
    const el = document.getElementById('lblExtHskErr');
    if (!el) return;
    if (!msg) { el.textContent = ''; el.classList.add('st-hidden'); return; }
    el.textContent = msg;
    el.classList.remove('st-hidden');
  }
  function setObjUrl(slot, blob) {
    if (_objUrls[slot]) { try { URL.revokeObjectURL(_objUrls[slot]); } catch (_) {} _objUrls[slot] = ''; }
    if (blob) { _objUrls[slot] = URL.createObjectURL(blob); }
    return _objUrls[slot];
  }
  function isValidImageFile(f) {
    if (!f) return false;
    const t = String(f.type || '').toLowerCase();
    const okType = /^image\/(jpeg|jpg|png|webp)$/.test(t) || /\.(jpe?g|png|webp)$/i.test(String(f.name || ''));
    const okSize = Number(f.size || 0) > 0 && Number(f.size || 0) <= 5 * 1024 * 1024;
    if (global.OcaSharedUtils && typeof global.OcaSharedUtils.validateImageFile === 'function') {
      const r = global.OcaSharedUtils.validateImageFile(f);
      if (r && r.ok === false) return false;
    }
    return okType && okSize;
  }
  function normalizeThaiDigits(s) {
    return String(s || '').replace(/[๐-๙]/g, d => String(d.charCodeAt(0) - 0x0E50));
  }
  function validateThaiCid(raw) {
    const clean = normalizeThaiDigits(raw).replace(/\D/g, '');
    if (clean.length !== 13) return false;
    if (global.OcaSharedUtils && typeof global.OcaSharedUtils.validateThaiCitizenId === 'function') {
      return global.OcaSharedUtils.validateThaiCitizenId(clean);
    }
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += Number(clean[i]) * (13 - i);
    return ((11 - (sum % 11)) % 10) === Number(clean[12]);
  }
  async function callBridge(payload) {
    const url = ((global.OcaSharedUtils && global.OcaSharedUtils.CONFIG && global.OcaSharedUtils.CONFIG.SUPABASE_URL) || global.SUPABASE_URL || 'https://bapsvgjgexjhqnykilse.supabase.co') + '/functions/v1/student-auth-bridge';
    const key = (global.OcaSharedUtils && global.OcaSharedUtils.CONFIG && global.OcaSharedUtils.CONFIG.SUPABASE_ANON_KEY) || global.SUPABASE_ANON_KEY || 'sb_publishable_LLxdgD2RTMYpl8ygAK3v9w_vRAbqpWQ';
    const hdrs = { 'Content-Type': 'application/json' };
    if (key) hdrs.apikey = key;
    const res = await fetch(url, { method: 'POST', headers: hdrs, body: JSON.stringify(payload || {}) });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  }
  function formatExamDisplayLabel(rawName) {
    const s = String(rawName || '').replace(/\+HSKK[0-9A-Za-z]*/gi, '').trim();
    if (!s.includes('|')) return s;
    const parts = s.split('|').map((p) => p.trim()).filter(Boolean);
    const level = String(parts[1] || parts[0] || s).replace(/\+HSKK[0-9A-Za-z]*/gi, '').trim();
    const fmt = parts[2] ? ` (${parts[2]})` : '';
    const time = parts[3] ? ` • ${(typeof tr === 'function' ? tr('timeLbl') : 'เวลา')} ${parts[3]}` : '';
    return `${level}${fmt}${time}`;
  }
  function getExamCodePrefix(rawName) {
    const s = String(rawName || '').trim();
    const u = s.toUpperCase();
    const isYct = u.includes('YCT');
    const isComp = !isYct && (u.includes('COMPUTER') || u.includes('IBT') || s.includes('คอมพิวเตอร์') || s.includes('机考'));
    const m = u.match(/(?:HSK|YCT)\s*[-_]?\s*(\d)/) || u.match(/(\d)/);
    let lvl = m ? Number(m[1]) : 1;
    if (isYct) lvl = Math.max(1, Math.min(4, lvl));
    else if (isComp) lvl = Math.max(3, Math.min(6, lvl));
    else lvl = Math.max(1, Math.min(6, lvl));
    return { prefix: (isYct ? 'Y' : (isComp ? 'I' : 'H')) + lvl, groupKey: isYct ? 'YCT_PAPER' : (isComp ? 'HSK_COM' : 'HSK_PAPER'), level: lvl };
  }
  function todayBkkIso() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch (_) {
      return new Date().toISOString().slice(0, 10);
    }
  }
  // HSK/YCT exam schedule dates strictly use Gregorian C.E. (exception to Thai B.E. rule)
  function fmtExamDateCe(isoStr) {
    const m = String(isoStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    let y = Number(m[1]);
    if (y >= 2400) y -= 543;
    return `${m[3]}/${m[2]}/${y}`;
  }

  function renderExamsList() {
    const box = document.getElementById('listExtHskExams');
    if (!box) return;
    const prevChecked = new Set();
    box.querySelectorAll('.ext-hsk-exam-chk:checked').forEach((c) => prevChecked.add(c.getAttribute('data-key')));
    if (_exams.length === 0) {
      box.innerHTML = `<div style="padding:12px; color:#64748B; font-size:13px;">${esc(tr('noExams'))}</div>`;
      return;
    }
    const sections = [
      { key: 'HSK_PAPER', title: tr('secPaper'), color: '#0369A1', bg: '#E0F2FE' },
      { key: 'HSK_COM', title: tr('secCom'), color: '#6D28D9', bg: '#EDE9FE' },
      { key: 'YCT_PAPER', title: tr('secYct'), color: '#047857', bg: '#DCFCE7' }
    ];
    const submitBtn = document.getElementById('btnExtHskSubmit');
    if (submitBtn && !_isSubmitting) submitBtn.disabled = Boolean(_examCatLocked);
    const lockBannerHtml = _examCatLocked
      ? `<div id="boxExtHskCatLockedBanner" style="margin-bottom:10px; padding:12px 14px; border-radius:10px; background:#FEF2F2; border:1.5px solid #DC2626; color:#991B1B; font-size:13px; font-weight:800; display:flex; align-items:center; gap:8px;"><i class="fa-solid fa-lock"></i><span>${esc(tr('catLockedBanner'))}${(_examCatLockReason && curLang() === 'th') ? ' (' + esc(_examCatLockReason) + ')' : ''}</span></div>`
      : '';
    let idx = 0;
    box.innerHTML = lockBannerHtml + sections.map((sec) => {
      const items = _exams.filter((x) => x.groupKey === sec.key).sort((a, b) => a.level - b.level);
      if (!items.length) return '';
      const rowsHtml = items.map((ex) => {
        const i = idx++;
        const dEx = fmtExamDateCe(ex.examDate);
        const dAd = fmtExamDateCe(ex.admitDate);
        const subTxt = [dEx ? `${tr('examDate')} ${dEx}` : '', dAd ? `${tr('admitDate')} ${dAd}` : ''].filter(Boolean).join(' • ');
        const blocked = !ex.winOpen || ex.locked;
        const checkedAttr = !blocked && prevChecked.has(ex.key) ? 'checked' : '';
        const statusPill = ex.winStatus === 'upcoming'
          ? `<span style="display:inline-block; white-space:nowrap; margin-left:6px; padding:1px 7px; border-radius:999px; font-size:11px; font-weight:800; background:#FEF3C7; color:#92400E; border:1px solid #F59E0B;">${esc(tr('openOn'))} ${esc(fmtExamDateCe(ex.regOpenDate))}</span>`
          : (ex.winStatus === 'closed'
            ? `<span style="display:inline-block; white-space:nowrap; margin-left:6px; padding:1px 7px; border-radius:999px; font-size:11px; font-weight:800; background:#E2E8F0; color:#475569; border:1px solid #CBD5E1;">${esc(tr('closed'))}</span>`
            : (ex.winStatus === 'full'
              ? `<span style="display:inline-block; white-space:nowrap; margin-left:6px; padding:1px 7px; border-radius:999px; font-size:11px; font-weight:800; background:#FEE2E2; color:#991B1B; border:1px solid #FCA5A5;">${esc(tr('full'))}</span>`
              : (ex.winStatus === 'locked'
                ? `<span style="display:inline-block; white-space:nowrap; margin-left:6px; padding:1px 7px; border-radius:999px; font-size:11px; font-weight:800; background:#E2E8F0; color:#475569; border:1px solid #CBD5E1;">${esc(tr('tempClosed'))}</span>`
                : '')));
        return `<label for="chkExtExam_${i}" style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; border:1.5px solid ${blocked ? '#E2E8F0' : '#CBD5E1'}; border-radius:10px; cursor:${blocked ? 'not-allowed' : 'pointer'}; background:${blocked ? '#F8FAFC' : '#FFFFFF'}; opacity:${blocked ? '0.78' : '1'};">
          <span style="display:flex; align-items:center; gap:9px; min-width:0;">
            <input type="checkbox" id="chkExtExam_${i}" data-key="${esc(ex.key)}" data-price="${ex.price}" class="ext-hsk-exam-chk" ${checkedAttr} ${blocked ? 'disabled' : ''} onchange="OcaExternalExam.recalcTotal()" style="width:17px; height:17px; accent-color:#047857; flex-shrink:0;" />
            <span style="background:${sec.bg}; color:${sec.color}; border:1px solid ${sec.color}44; padding:1px 6px; border-radius:6px; font-family:monospace; font-size:11px; font-weight:800; flex-shrink:0;">${esc(ex.prefix)}</span>
            <span style="min-width:0;"><span style="display:block; font-size:13px; font-weight:700; color:#0F172A;">${esc(formatExamDisplayLabel(ex.name))}${statusPill}</span>${subTxt ? `<span style="display:block; font-size:11px; color:#64748B;">${esc(subTxt)}</span>` : ''}</span>
          </span>
          <span style="font-size:13.5px; font-weight:800; color:${blocked ? '#64748B' : '#047857'}; white-space:nowrap;">฿${ex.price.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
        </label>`;
      }).join('');
      return `<div style="margin-bottom:8px;"><div style="font-size:12px; font-weight:800; color:${sec.color}; background:${sec.bg}; padding:4px 10px; border-radius:8px; margin-bottom:6px;">${esc(sec.title)}</div><div style="display:grid; gap:6px;">${rowsHtml}</div></div>`;
    }).join('');
  }

  function renderBankInfo() {
    const bankEl = document.getElementById('lblExtHskBankInfo');
    if (bankEl) bankEl.textContent = `${_bankInfo.bankName} • ${_bankInfo.accountName}${_bankInfo.accountNo ? ' • ' + _bankInfo.accountNo : ''}`;
  }

  function renderDoneBox() {
    if (!_doneRefCode) return;
    const doneBox = document.getElementById('boxExtHskDone');
    if (!doneBox) return;
    doneBox.innerHTML = `<div style="padding:16px; border-radius:12px; background:#DCFCE7; border:1.5px solid #16A34A; color:#14532D; text-align:center;"><div style="font-size:15px; font-weight:800;">${esc(tr('doneTitle'))}</div><div style="margin:6px 0; font-size:20px; font-family:monospace; font-weight:900;">${esc(_doneRefCode)}</div><div style="font-size:12.5px; margin-bottom:10px;">${esc(tr('doneHint'))}</div><div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;"><button type="button" class="st-btn-primary" onclick="OcaExternalExam.jumpToStatus('${esc(_doneRefCode)}')">${esc(tr('doneCheckBtn'))}</button><button type="button" class="st-btn-slate" onclick="OcaExternalExam.startNewRegistration()">${esc(tr('doneNewBtn'))}</button></div></div>`;
    doneBox.classList.remove('st-hidden');
  }

  function renderStatusResult(d) {
    const out = document.getElementById('boxExtStatusResult');
    if (!out || !d) return;
    const stUp = String(d.status || '').toUpperCase();
    const stLabel = stUp === 'APPROVED' ? tr('statusApproved') : (stUp === 'REJECTED' ? tr('statusRejected') : tr('statusPending'));
    const stColor = stUp === 'APPROVED' ? '#166534' : (stUp === 'REJECTED' ? '#991B1B' : '#92400E');
    const stBg = stUp === 'APPROVED' ? '#DCFCE7' : (stUp === 'REJECTED' ? '#FEE2E2' : '#FEF3C7');
    const codes = Array.isArray(d.exam_reg_codes) ? d.exam_reg_codes.filter(Boolean) : [];
    const codesHtml = codes.length
      ? `<div style="margin:6px 0;"><strong>${esc(tr('regCodeLbl'))}</strong> ${codes.map((c) => `<span style="display:inline-block;padding:2px 8px;border-radius:6px;background:#E0F2FE;color:#0369A1;border:1px solid #38BDF8;font-family:monospace;font-weight:900;margin:0 3px;">${esc(c)}</span>`).join('')}</div>`
      : '';
    out.innerHTML = `<div class="oca-ext-status-card" data-status="${esc(stUp)}" style="padding:14px; border-radius:12px; background:${stBg}; border:1px solid ${stColor}; color:${stColor}; font-size:13px; line-height:1.6;">
      <div><strong>${esc(tr('refLbl'))}</strong> <span style="font-family:monospace;">${esc(d.ref_code)}</span></div>
      ${codesHtml}
      <div><strong>${esc(tr('applicantLbl'))}</strong> ${esc(d.full_name_th)}</div>
      <div><strong>${esc(tr('totalLbl'))}</strong> ฿${Number(d.total_amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
      <div><strong>${esc(tr('statusLbl'))}</strong> ${esc(stLabel)}${d.receipt_no ? ` (${esc(tr('receiptLbl'))}${esc(d.receipt_no)})` : ''}</div>
      ${d.reject_reason ? `<div><strong>${esc(tr('rejectLbl'))}</strong> ${esc(d.reject_reason)}</div>` : ''}
      ${stUp === 'REJECTED' ? `<div style="margin-top:10px;"><input type="file" id="inpExtResubSlip" accept="image/jpeg,image/png,image/webp" onchange="OcaExternalExam.onResubSlipSelected(this)" class="st-input" /><button type="button" id="btnExtResubSlip" class="st-btn-primary" style="margin-top:6px; width:100%;" onclick="OcaExternalExam.submitResubSlip('${esc(d.ref_code)}')">${esc(tr('resubBtn'))}</button></div>` : ''}
    </div>`;
  }

  async function loadPublicExams() {
    const box = document.getElementById('listExtHskExams');
    const client = sb();
    if (!client || !box) return;
    try {
      const hubLoadPromise = (global.OcaCentralHub && typeof global.OcaCentralHub.load === 'function')
        ? global.OcaCentralHub.load(client, false).catch(() => null)
        : Promise.resolve(null);
      const [{ data, error }, bankAppRes, seatRes] = await Promise.all([
        client.from('fee_settings').select('key, name, amount, mode, start_date, end_date').or('key.like.exam_cfg:%,key.like.exam_window:%,key.like.exam_seat:%,key.eq.bank_account_info,key.eq.hsk_result_shipping_fee,key.eq.kiosk_cat_lock:exam').order('key', { ascending: true }),
        client.from('app_settings').select('value').eq('key', 'slip_guard_config').maybeSingle(),
        callBridge({ action: 'exam_seat_usage' }).catch(() => null),
        hubLoadPromise
      ]);
      if (error) throw error;
      // Parse slip_guard_config FIRST so it overrides hardcoded KBANK default when bank_payment_* DB rows are unset
      if (bankAppRes && !bankAppRes.error && bankAppRes.data && bankAppRes.data.value) {
        try {
          const sgCfg = typeof bankAppRes.data.value === 'string' ? JSON.parse(bankAppRes.data.value) : bankAppRes.data.value;
          if (sgCfg && sgCfg.bankName) _bankInfo.bankName = String(sgCfg.bankName).trim();
          if (sgCfg && sgCfg.bankAccountName) _bankInfo.accountName = String(sgCfg.bankAccountName).trim();
          if (sgCfg && sgCfg.bankAccountNo) _bankInfo.accountNo = String(sgCfg.bankAccountNo).trim();
        } catch (_) {}
      }
      // Central Data Hub overrides only fields actually persisted in DB (hasDb*) or still empty
      if (global.OcaCentralHub && typeof global.OcaCentralHub.getBankPayment === 'function') {
        const bp = global.OcaCentralHub.getBankPayment();
        if (bp) {
          if (bp.bankName && (bp.hasDbBankName || !_bankInfo.bankName)) _bankInfo.bankName = String(bp.bankName).trim();
          if (bp.accountName && (bp.hasDbAccountName || !_bankInfo.accountName)) _bankInfo.accountName = String(bp.accountName).trim();
          if (bp.accountNo && (bp.hasDbAccountNo || !_bankInfo.accountNo)) _bankInfo.accountNo = String(bp.accountNo).trim();
        }
        if (typeof global.OcaCentralHub.applyLiveDomBindings === 'function') global.OcaCentralHub.applyLiveDomBindings();
      }
      // P0-2 fix: callBridge returns { ok, status, data: { success, usage } }
      const seatUsageMap = (seatRes && seatRes.ok && seatRes.data && seatRes.data.success && seatRes.data.usage && typeof seatRes.data.usage === 'object') ? seatRes.data.usage : {};
      _exams = [];
      _examCatLocked = false;
      _examCatLockReason = '';
      _hskResultShipFee = 0;
      _hskResultShipEnabled = false;
      const winMap = new Map();
      const seatCfgMap = new Map();
      const seatLockSet = new Set();
      (data || []).forEach((r) => {
        const k = String(r.key || '');
        if (k === 'kiosk_cat_lock:exam') {
          const modeLow = String(r.mode || '').toLowerCase();
          _examCatLocked = modeLow === 'locked' || modeLow === 'closed' || modeLow === 'disabled';
          _examCatLockReason = String(r.name || '').trim();
        } else if (k.startsWith('exam_window:')) {
          winMap.set(k.replace(/^exam_window:/, ''), { start: String(r.start_date || ''), end: String(r.end_date || '') });
        } else if (k.startsWith('exam_seat:')) {
          const suf = k.replace(/^exam_seat:/, '').trim();
          const modeLow = String(r.mode || '').toLowerCase();
          seatCfgMap.set(suf, { maxS: Math.max(0, Number(r.amount || 0)), mode: modeLow });
          if (modeLow === 'locked' || modeLow === 'disabled') seatLockSet.add(suf.toLowerCase());
        }
      });
      const todayIso = todayBkkIso();
      (data || []).forEach((r) => {
        if (r.key === 'bank_account_info' && r.name && !_bankInfo.accountNo) {
          const parts = String(r.name).split('|');
          if (parts[0]) _bankInfo.accountNo = parts[0].trim();
          if (parts[1]) _bankInfo.bankName = parts[1].trim();
        } else if (r.key === 'hsk_result_shipping_fee') {
          _hskResultShipEnabled = String(r.mode || 'always').toLowerCase() !== 'disabled';
          _hskResultShipFee = _hskResultShipEnabled ? Math.max(0, Number(r.amount || 0)) : 0;
        } else if (String(r.key || '').startsWith('exam_cfg:')) {
          if (String(r.mode || '').toLowerCase() === 'disabled') return;
          const suffix = String(r.key).replace(/^exam_cfg:/, '');
          const win = winMap.get(suffix) || { start: '', end: '' };
          const sc = seatCfgMap.get(suffix) || { maxS: 0, mode: '' };
          const usedS = Math.max(0, Number(seatUsageMap[suffix.toLowerCase()] || 0));
          const isFull = sc.maxS > 0 && usedS >= sc.maxS;
          const isLocked = _examCatLocked || sc.mode === 'locked' || seatLockSet.has(suffix.toLowerCase()) || isFull;
          const isUpcoming = Boolean(win.start && todayIso < win.start);
          const isClosed = Boolean(win.end && todayIso > win.end);
          const winOpen = !_examCatLocked && !isUpcoming && !isClosed && !isLocked;
          const winStatus = _examCatLocked ? 'locked' : (isFull ? 'full' : (sc.mode === 'locked' ? 'locked' : (isUpcoming ? 'upcoming' : (isClosed ? 'closed' : 'open'))));
          const spec = getExamCodePrefix(r.name || suffix);
          _exams.push({
            key: String(r.key),
            name: String(r.name || r.key),
            price: Number(r.amount || 0),
            mode: String(r.mode || 'Paper'),
            examDate: String(r.start_date || ''),
            admitDate: String(r.end_date || ''),
            regOpenDate: win.start,
            regCloseDate: win.end,
            winOpen,
            winStatus,
            locked: isLocked,
            prefix: spec.prefix,
            groupKey: spec.groupKey,
            level: spec.level
          });
        }
      });
      mountExtResultDeliverySelector();
      renderBankInfo();
      renderExamsList();
      recalcTotal();
    } catch (err) {
      box.innerHTML = `<div style="padding:12px; color:#991B1B; font-size:13px;">${esc(tr('loadErr'))}${esc(err && err.message ? err.message : err)}</div>`;
    }
  }

  function mountExtResultDeliverySelector() {
    const form = document.getElementById('formExtHsk');
    if (!form) return;
    const prevPicked = document.querySelector('input[name="extHskDelivery"]:checked')?.value || 'รับเอง';
    const prevAddr = String(document.getElementById('extHskShipAddr')?.value || '');
    let box = document.getElementById('boxExtHskResultDelivery');
    if (!box) {
      box = document.createElement('div');
      box.id = 'boxExtHskResultDelivery';
      box.style.cssText = 'grid-column:1 / -1; margin:4px 0; padding:12px 14px; border:1.5px solid #0284C7; border-radius:12px; background:#F0F9FF;';
      const totalEl = document.getElementById('lblExtHskTotal');
      const anchor = totalEl ? totalEl.closest('div') : null;
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor);
      else form.insertBefore(box, form.lastElementChild);
    }
    const feeLbl = _hskResultShipFee > 0 ? `+฿${_hskResultShipFee.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : tr('free');
    const shipChecked = (_hskResultShipEnabled && prevPicked === 'จัดส่งผลสอบ') ? 'checked' : '';
    const pickChecked = shipChecked ? '' : 'checked';
    box.innerHTML = [
      `<div style="font-size:13px; font-weight:800; color:#0F172A; margin-bottom:8px;"><i class="fa-solid fa-envelope-open-text" style="color:#0369A1; margin-right:6px;"></i>${esc(tr('delivTitle'))}</div>`,
      '<div style="display:flex; flex-direction:column; gap:8px;">',
      `<label style="display:flex; align-items:center; gap:8px; font-size:13px; font-weight:700; color:#0F172A; cursor:pointer;"><input type="radio" name="extHskDelivery" value="รับเอง" ${pickChecked} onchange="OcaExternalExam.onExtDeliveryChange()" /> ${esc(tr('delivPickup'))}</label>`,
      _hskResultShipEnabled ? `<label style="display:flex; align-items:center; gap:8px; font-size:13px; font-weight:700; color:#0F172A; cursor:pointer;"><input type="radio" name="extHskDelivery" value="จัดส่งผลสอบ" ${shipChecked} onchange="OcaExternalExam.onExtDeliveryChange()" /> ${esc(tr('delivShip'))} (${esc(feeLbl)} ${esc(tr('delivShipSuffix'))})</label>` : '',
      `<div id="boxExtHskShipAddrWrap" class="${shipChecked ? '' : 'st-hidden'}" style="margin-top:4px;"><label for="extHskShipAddr" style="display:block; font-size:12px; font-weight:700; color:#0369A1; margin-bottom:4px;">${esc(tr('shipAddrLbl'))}</label><textarea id="extHskShipAddr" class="st-input" rows="2" placeholder="${esc(tr('shipAddrPh'))}" style="width:100%; box-sizing:border-box; font-size:13px;">${esc(prevAddr)}</textarea></div>`,
      '</div>'
    ].join('');
  }

  function onExtDeliveryChange() {
    const picked = document.querySelector('input[name="extHskDelivery"]:checked')?.value || 'รับเอง';
    const wrap = document.getElementById('boxExtHskShipAddrWrap');
    if (wrap) wrap.classList.toggle('st-hidden', picked !== 'จัดส่งผลสอบ');
    recalcTotal();
  }

  function recalcTotal() {
    let total = 0;
    document.querySelectorAll('.ext-hsk-exam-chk:checked').forEach((chk) => {
      total += Number(chk.getAttribute('data-price') || 0);
    });
    const picked = document.querySelector('input[name="extHskDelivery"]:checked')?.value || 'รับเอง';
    if (total > 0 && picked === 'จัดส่งผลสอบ' && _hskResultShipEnabled) {
      total += _hskResultShipFee;
    }
    const el = document.getElementById('lblExtHskTotal');
    if (el) el.textContent = `฿${total.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    return total;
  }

  function switchExtTab(tab) {
    _activeTab = tab === 'status' ? 'status' : 'register';
    document.getElementById('panelExtHskRegister')?.classList.toggle('st-hidden', _activeTab !== 'register');
    document.getElementById('extHskStatusSection')?.classList.toggle('st-hidden', _activeTab !== 'status');
    document.getElementById('tabBtnExtHskRegister')?.classList.toggle('active', _activeTab === 'register');
    document.getElementById('tabBtnExtHskStatus')?.classList.toggle('active', _activeTab === 'status');
  }

  function jumpToStatus(refCode) {
    switchExtTab('status');
    const inp = document.getElementById('inpExtStatusRef');
    if (inp && refCode) inp.value = String(refCode).toUpperCase();
    document.getElementById('inpExtStatusVerify')?.focus();
  }

  function startNewRegistration() {
    _doneRefCode = '';
    document.getElementById('boxExtHskDone')?.classList.add('st-hidden');
    document.getElementById('formExtHsk')?.classList.remove('st-hidden');
    clearDraft();
    switchExtTab('register');
  }

  async function openExternalHskView() {
    if (document.documentElement) {
      document.documentElement.classList.add('oca-view-switched');
      document.documentElement.classList.remove('oca-boot-auth', 'oca-boot-register', 'oca-boot-app');
    }
    ['viewStudentWelcome', 'viewStudentAuth', 'viewStudentRegister', 'viewStudentApp'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.classList.add('st-hidden');
        el.style.display = 'none';
      }
    });
    const extEl = document.getElementById('viewExternalHsk');
    if (extEl) {
      extEl.classList.remove('st-hidden');
      extEl.style.display = 'block';
    }
    try { global.scrollTo({ top: 0, behavior: 'instant' }); } catch (_) { global.scrollTo(0, 0); }
    switchExtTab('register');
    await loadPublicExams();
    if (global.OcaIdCardDraft) {
      _draftCtrl = global.OcaIdCardDraft.attachDraftPersistence({
        storageKey: DRAFT_KEY,
        formRootSelector: '#panelExtHskRegister',
        mediaPrefix: 'ext_hsk_',
        onRestoreBanner: () => {
          document.getElementById('boxExtHskDraftBanner')?.classList.remove('st-hidden');
        }
      });
      if (_draftCtrl) _draftCtrl.restoreDraft();
      onExtDeliveryChange();
      recalcTotal();
      global.OcaIdCardDraft.loadMediaBlob('ext_hsk_idcard').then((rec) => {
        if (rec && rec.blob) {
          _idCardFile = rec.blob;
          const prev = document.getElementById('imgExtIdCardPreview');
          if (prev) { prev.src = setObjUrl('idcard', rec.blob); prev.classList.remove('st-hidden'); }
          const st = document.getElementById('lblExtIdCardStatus');
          if (st) { st.textContent = tr('draftId'); st.style.color = '#15803D'; }
        }
      });
      global.OcaIdCardDraft.loadMediaBlob('ext_hsk_photo').then((rec) => {
        if (rec && rec.blob) {
          _photoFile = rec.blob;
          const prev = document.getElementById('imgExtPhotoPreview');
          if (prev) { prev.src = setObjUrl('photo', rec.blob); prev.classList.remove('st-hidden'); }
          const st = document.getElementById('lblExtPhotoStatus');
          if (st) { st.textContent = tr('draftPhoto'); st.style.color = '#15803D'; }
        }
      });
      global.OcaIdCardDraft.loadMediaBlob('ext_hsk_slip').then((rec) => {
        if (rec && rec.blob) {
          _slipFile = rec.blob;
          ensureSlipPreview(rec.blob);
          const st = document.getElementById('lblExtSlipStatus');
          if (st) { st.textContent = tr('draftSlip'); st.style.color = '#15803D'; }
        }
      });
    }
  }

  function ensureSlipPreview(blobOrFile) {
    const inp = document.getElementById('inpExtHskSlip');
    let pv = document.getElementById('imgExtSlipPreview');
    if (!pv && inp && inp.parentNode) {
      pv = document.createElement('img');
      pv.id = 'imgExtSlipPreview';
      pv.alt = 'Slip Preview';
      pv.style.cssText = 'margin:8px auto 0; max-width:180px; max-height:220px; border-radius:8px; border:1px solid #86EFAC; display:block; object-fit:contain; background:#FFFFFF;';
      inp.parentNode.appendChild(pv);
    }
    if (pv && blobOrFile) {
      pv.src = setObjUrl('slip', blobOrFile);
      pv.classList.remove('st-hidden');
    }
  }

  function closeExternalHskView() {
    if (document.documentElement) {
      document.documentElement.classList.add('oca-view-switched');
    }
    const extEl = document.getElementById('viewExternalHsk');
    if (extEl) {
      extEl.classList.add('st-hidden');
      extEl.style.display = 'none';
    }
    const authView = document.getElementById('viewStudentAuth');
    if (authView) {
      authView.classList.remove('st-hidden');
      authView.style.display = '';
    }
    try { global.scrollTo({ top: 0, behavior: 'instant' }); } catch (_) { global.scrollTo(0, 0); }
  }

  async function validateImageMagicBytes(file) {
    try {
      if (!file || typeof file.slice !== 'function') return false;
      const buf = new Uint8Array(await file.slice(0, 12).arrayBuffer());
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

  async function reencodePhotoStripExif(file) {
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = imgUrl;
      });
      const maxDim = 1200;
      const w0 = img.naturalWidth || img.width || 600;
      const h0 = img.naturalHeight || img.height || 800;
      const scale = Math.min(1, maxDim / Math.max(w0, h0));
      const w = Math.max(1, Math.round(w0 * scale));
      const h = Math.max(1, Math.round(h0 * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.90));
      return blob || file;
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  }

  async function onIdCardSelected(inp) {
    const f = inp && inp.files && inp.files[0];
    if (!f) return;
    if (!isValidImageFile(f) || !(await validateImageMagicBytes(f))) { showErr(tr('badImg')); inp.value = ''; return; }
    _idCardFile = f;
    const prev = document.getElementById('imgExtIdCardPreview');
    if (prev) { prev.src = setObjUrl('idcard', f); prev.classList.remove('st-hidden'); }
    const st = document.getElementById('lblExtIdCardStatus');
    if (st) { st.textContent = tr('attached') + (f.name || 'id-card.jpg'); st.style.color = '#15803D'; }
    if (global.OcaIdCardDraft) await global.OcaIdCardDraft.saveMediaBlob('ext_hsk_idcard', f, { name: f.name || 'id-card.jpg' });
  }

  async function onPhotoSelected(inp) {
    const f = inp && inp.files && inp.files[0];
    if (!f) return;
    if (!isValidImageFile(f) || !(await validateImageMagicBytes(f))) { showErr(tr('badImg')); inp.value = ''; return; }
    _photoFile = f;
    const prev = document.getElementById('imgExtPhotoPreview');
    if (prev) { prev.src = setObjUrl('photo', f); prev.classList.remove('st-hidden'); }
    const st = document.getElementById('lblExtPhotoStatus');
    if (st) { st.textContent = tr('attachedPhoto') + (f.name || 'photo.jpg'); st.style.color = '#15803D'; }
    if (global.OcaIdCardDraft) await global.OcaIdCardDraft.saveMediaBlob('ext_hsk_photo', f, { name: f.name || 'photo.jpg' });
  }

  async function onSlipSelected(inp) {
    const f = inp && inp.files && inp.files[0];
    if (!f) return;
    if (!isValidImageFile(f) || !(await validateImageMagicBytes(f))) { showErr(tr('badImg')); inp.value = ''; return; }
    _slipFile = f;
    const st = document.getElementById('lblExtSlipStatus');
    if (st) { st.textContent = tr('attachedSlip') + (f.name || 'slip.jpg'); st.style.color = '#15803D'; }
    ensureSlipPreview(f);
    if (global.OcaIdCardDraft) await global.OcaIdCardDraft.saveMediaBlob('ext_hsk_slip', f, { name: f.name || 'slip.jpg' });
  }

  function resetMediaAndInputs() {
    _idCardFile = null;
    _photoFile = null;
    _slipFile = null;
    ['idcard', 'photo', 'slip'].forEach((k) => setObjUrl(k, null));
    ['inpExtIdCardCopy', 'inpExtPhoto', 'inpExtHskSlip'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    ['imgExtIdCardPreview', 'imgExtPhotoPreview', 'imgExtSlipPreview'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) { el.removeAttribute('src'); el.classList.add('st-hidden'); }
    });
    document.querySelectorAll('.ext-hsk-exam-chk').forEach((c) => { c.checked = false; });
    const addr = document.getElementById('extHskShipAddr');
    if (addr) addr.value = '';
    const pickRadio = document.querySelector('input[name="extHskDelivery"][value="รับเอง"]');
    if (pickRadio) pickRadio.checked = true;
    onExtDeliveryChange();
    const st1 = document.getElementById('lblExtIdCardStatus');
    if (st1) { st1.textContent = tr('hintId'); st1.style.color = '#B45309'; }
    const stP = document.getElementById('lblExtPhotoStatus');
    if (stP) { stP.textContent = tr('hintPhoto'); stP.style.color = '#0369A1'; }
    const st2 = document.getElementById('lblExtSlipStatus');
    if (st2) { st2.textContent = tr('hintSlip'); st2.style.color = '#475569'; }
    recalcTotal();
  }

  async function clearDraft() {
    if (_draftCtrl) await _draftCtrl.clearDraft();
    resetMediaAndInputs();
    document.getElementById('boxExtHskDraftBanner')?.classList.add('st-hidden');
    toast(tr('draftCleared'));
  }

  function onLangChange() {
    const view = document.getElementById('viewExternalHsk');
    if (!view || view.classList.contains('st-hidden')) return;
    if (_exams.length > 0) {
      renderExamsList();
      mountExtResultDeliverySelector();
      renderBankInfo();
    }
    if (_doneRefCode) renderDoneBox();
    if (_lastStatusData) renderStatusResult(_lastStatusData);
    const st1 = document.getElementById('lblExtIdCardStatus');
    if (st1 && !_idCardFile) st1.textContent = tr('hintId');
    const stP = document.getElementById('lblExtPhotoStatus');
    if (stP && !_photoFile) stP.textContent = tr('hintPhoto');
    const st2 = document.getElementById('lblExtSlipStatus');
    if (st2 && !_slipFile) st2.textContent = tr('hintSlip');
  }

  async function submitExternalExam(ev) {
    if (ev) ev.preventDefault();
    if (_isSubmitting) return;
    if (_examCatLocked) { showErr(tr('catLockedBanner') + ((_examCatLockReason && curLang() === 'th') ? ' (' + _examCatLockReason + ')' : '')); return; }
    showErr('');
    const client = sb();
    if (!client) return;
    const selectedKeys = [];
    document.querySelectorAll('.ext-hsk-exam-chk:checked').forEach((chk) => {
      selectedKeys.push({ key: chk.getAttribute('data-key') });
    });
    if (selectedKeys.length === 0) { showErr(tr('errNoExam')); return; }
    const fullNameTh = String(document.getElementById('extHskNameTh')?.value || '').trim();
    const fullNameEn = String(document.getElementById('extHskNameEn')?.value || '').trim().toUpperCase();
    const idType = String(document.getElementById('extHskIdType')?.value || 'citizen').trim();
    const idValue = normalizeThaiDigits(document.getElementById('extHskIdNo')?.value || '').trim();
    const birthDate = String(document.getElementById('extHskDob')?.value || '').trim();
    const nationality = String(document.getElementById('extHskNationality')?.value || '').trim();
    const email = String(document.getElementById('extHskEmail')?.value || '').trim();
    const lineId = String(document.getElementById('extHskLine')?.value || '').trim();
    const phone = String(document.getElementById('extHskPhone')?.value || '').trim();
    const duration = String(document.getElementById('extHskDuration')?.value || '').trim();
    const resultDelivery = String(document.querySelector('input[name="extHskDelivery"]:checked')?.value || 'รับเอง');
    const shipAddr = String(document.getElementById('extHskShipAddr')?.value || '').trim();
    if (!fullNameTh || !fullNameEn) { showErr(tr('errNames')); return; }
    if (idType === 'citizen' && !validateThaiCid(idValue)) { showErr(tr('errCid')); return; }
    if (idType === 'passport' && !/^[A-Z0-9]{6,20}$/.test(idValue.replace(/[\s-]/g, '').toUpperCase())) { showErr(tr('errPassport')); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) { showErr(tr('errDob')); return; }
    const phDigits = phone.replace(/\D/g, '');
    if (!nationality || !email || !lineId || phDigits.length < 8 || phDigits.length > 15 || !duration) { showErr(tr('errFields')); return; }
    if (resultDelivery === 'จัดส่งผลสอบ' && shipAddr.length < 8) { showErr(tr('errShipAddr')); return; }
    if (!_idCardFile) { showErr(tr('errNoId')); return; }
    if (!_photoFile) { showErr(tr('errNoPhoto')); return; }
    if (!_slipFile) { showErr(tr('errNoSlip')); return; }

    _isSubmitting = true;
    const btn = document.getElementById('btnExtHskSubmit');
    if (btn) btn.disabled = true;
    try {
      let slipRef = '';
      let slipSha256 = '';
      let slipDhash = '';
      if (global.OcaSlipGuard && typeof global.OcaSlipGuard.verifySlipBeforeUpload === 'function') {
        const vr = await global.OcaSlipGuard.verifySlipBeforeUpload(_slipFile, client, { requireBankQr: true, checkAge: true, reserve: false, amount: recalcTotal() });
        if (vr && vr.blocked) {
          throw new Error(vr.reason || tr('errSlipFail'));
        }
        slipRef = vr && vr.transRef ? vr.transRef : '';
        slipSha256 = vr && vr.sha256 ? vr.sha256 : '';
        slipDhash = vr && vr.dhash ? vr.dhash : '';
      }
      const upClient = anonStorageClient();
      const idRes = await global.OcaIdCardDraft.uploadIdCardCopy(upClient, _idCardFile, { mode: 'anon' });
      const cleanPhotoBlob = await reencodePhotoStripExif(_photoFile);
      const photoPath = `online_ext_hsk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error: pUpErr } = await upClient.storage.from('student-photos').upload(photoPath, cleanPhotoBlob, { contentType: 'image/jpeg', upsert: false });
      if (pUpErr) throw pUpErr;
      const slipPath = `slips/slip_ext_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error: sUpErr } = await upClient.storage.from('payment-slips').upload(slipPath, _slipFile, { contentType: _slipFile.type || 'image/jpeg', upsert: false });
      if (sUpErr) throw sUpErr;

      const resp = await callBridge({
        action: 'hsk_ext_submit',
        payload: {
          full_name_th: fullNameTh,
          full_name_en: fullNameEn,
          id_type: idType,
          citizen_id: idType === 'citizen' ? idValue.replace(/\D/g, '') : '',
          passport_no: idType === 'passport' ? idValue.replace(/[\s-]/g, '').toUpperCase() : '',
          id_card_path: idRes.path,
          photo_url: photoPath,
          birth_date: birthDate,
          nationality,
          email,
          line_id: lineId,
          phone_number: phone,
          chinese_study_duration: duration,
          exam_items: selectedKeys,
          result_delivery_method: resultDelivery,
          shipping_address: resultDelivery === 'จัดส่งผลสอบ' ? shipAddr : '',
          slip_url: slipPath,
          slip_ref: slipRef,
          slip_sha256: slipSha256,
          slip_dhash: slipDhash
        }
      });
      if (!resp.ok || !resp.data || !resp.data.success) {
        throw new Error((resp.data && resp.data.message) || tr('errSubmitFail'));
      }
      _doneRefCode = resp.data.ref_code;
      if (_draftCtrl) await _draftCtrl.clearDraft();
      resetMediaAndInputs();
      renderDoneBox();
      document.getElementById('formExtHsk')?.classList.add('st-hidden');
      toast(tr('doneToast') + _doneRefCode);
    } catch (err) {
      showErr(err && err.message ? err.message : String(err));
    } finally {
      _isSubmitting = false;
      if (btn) btn.disabled = false;
    }
  }

  async function checkExternalStatus(ev) {
    if (ev) ev.preventDefault();
    const refCode = String(document.getElementById('inpExtStatusRef')?.value || '').trim().toUpperCase();
    const verify = String(document.getElementById('inpExtStatusVerify')?.value || '').trim();
    const out = document.getElementById('boxExtStatusResult');
    if (!out) return;
    out.innerHTML = `<div style="padding:10px; color:#64748B;">${esc(tr('checking'))}</div>`;
    const resp = await callBridge({ action: 'hsk_ext_status', ref_code: refCode, verify });
    if (!resp.ok || !resp.data || !resp.data.success) {
      _lastStatusData = null;
      out.innerHTML = `<div class="oca-ext-status-card" data-status="ERROR" style="padding:12px; border-radius:10px; background:#FEE2E2; color:#991B1B; font-size:13px;">${esc((resp.data && resp.data.message) || tr('notFound'))}</div>`;
      return;
    }
    _lastStatusData = resp.data;
    renderStatusResult(_lastStatusData);
  }

  async function onResubSlipSelected(inp) {
    const f = inp && inp.files && inp.files[0] ? inp.files[0] : null;
    if (f && (!isValidImageFile(f) || !(await validateImageMagicBytes(f)))) { toast(tr('badImg')); inp.value = ''; _resubSlipFile = null; return; }
    _resubSlipFile = f;
  }

  async function submitResubSlip(refCode) {
    if (_isResubmitting) return;
    const verify = String(document.getElementById('inpExtStatusVerify')?.value || '').trim();
    const client = sb();
    if (!_resubSlipFile || !client) { toast(tr('resubNeedFile')); return; }
    _isResubmitting = true;
    const btn = document.getElementById('btnExtResubSlip');
    if (btn) btn.disabled = true;
    try {
      let slipRef = '';
      let slipSha256 = '';
      let slipDhash = '';
      const expectedAmt = _lastStatusData ? Number(_lastStatusData.total_amount || 0) : 0;
      if (global.OcaSlipGuard && typeof global.OcaSlipGuard.verifySlipBeforeUpload === 'function') {
        const vr = await global.OcaSlipGuard.verifySlipBeforeUpload(_resubSlipFile, client, { requireBankQr: true, checkAge: true, reserve: false, amount: expectedAmt || undefined });
        if (vr && vr.blocked) {
          throw new Error(vr.reason || tr('errSlipFail'));
        }
        slipRef = vr && vr.transRef ? vr.transRef : '';
        slipSha256 = vr && vr.sha256 ? vr.sha256 : '';
        slipDhash = vr && vr.dhash ? vr.dhash : '';
      }
      const upClient = anonStorageClient();
      const slipPath = `slips/slip_ext_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error: upErr } = await upClient.storage.from('payment-slips').upload(slipPath, _resubSlipFile, { contentType: _resubSlipFile.type || 'image/jpeg', upsert: false });
      if (upErr) throw upErr;
      const resp = await callBridge({ action: 'hsk_ext_resubmit', ref_code: refCode, verify, slip_url: slipPath, slip_ref: slipRef, slip_sha256: slipSha256, slip_dhash: slipDhash });
      if (!resp.ok || !resp.data || !resp.data.success) throw new Error((resp.data && resp.data.message) || tr('resubFail'));
      _resubSlipFile = null;
      toast(tr('resubOk'));
      await checkExternalStatus();
    } catch (err) {
      toast(err && err.message ? err.message : String(err));
    } finally {
      _isResubmitting = false;
      if (btn) btn.disabled = false;
    }
  }

  global.OcaExternalExam = {
    formatExamDisplayLabel,
    openExternalHskView,
    closeExternalHskView,
    switchExtTab,
    jumpToStatus,
    startNewRegistration,
    onLangChange,
    loadPublicExams,
    recalcTotal,
    onExtDeliveryChange,
    onIdCardSelected,
    onPhotoSelected,
    onSlipSelected,
    clearDraft,
    submitExternalExam,
    checkExternalStatus,
    onResubSlipSelected,
    submitResubSlip
  };
})(window);
