/**
 * OCA Student Web App Controller (v360)
 * - Isolated PWA scope (/OCA/student/)
 * - Password-masked 8-digit DOB (DDMMYYYY) + Eye Toggle + Brute-force Lockout (5 fails -> 60s)
 * - 30-Min Idle Auto-Logout + Live Account Status Guard + 5MB Image/Slip Guard
 * - Staff-Parity Course Catalog (13 Icon Categories + Smart Next-Course Recommendation + Dynamic Shipping)
 * - Current-Course-Only Schedule (Term Timetable + Lecturer Lookup)
 * - Thai Address Autocomplete + Hover-Preview Popover (Notices, Courses, Receipts)
 * - 3D Flippable Official Gold ID Card + Real-Time 3-Language i18n (th / en / zh)
 */
(function (global) {
  'use strict';

  const SUPABASE_URL = (global.OcaSharedUtils && global.OcaSharedUtils.CONFIG && global.OcaSharedUtils.CONFIG.SUPABASE_URL) || 'https://bapsvgjgexjhqnykilse.supabase.co';
  const SUPABASE_ANON_KEY = (global.OcaSharedUtils && global.OcaSharedUtils.CONFIG && global.OcaSharedUtils.CONFIG.SUPABASE_ANON_KEY) || 'sb_publishable_LLxdgD2RTMYpl8ygAK3v9w_vRAbqpWQ';
  if (!global.SUPABASE_URL) global.SUPABASE_URL = SUPABASE_URL;
  if (!global.SUPABASE_ANON_KEY) global.SUPABASE_ANON_KEY = SUPABASE_ANON_KEY;
  const SESSION_KEY = 'oca_student_session';
  const STUDENT_AUTH_KEY = 'oca_student_sb_auth';
  const STUDENT_HANDOFF_KEY = 'oca_sw_update_handoff_student';
  // [v745] One-time 60s Update Handoff: keep Student logged in across PWA updates
  try {
    const rawStH = localStorage.getItem(STUDENT_HANDOFF_KEY);
    if (rawStH) {
      localStorage.removeItem(STUDENT_HANDOFF_KEY);
      const h = JSON.parse(rawStH);
      if (h && h.ts && (Date.now() - Number(h.ts)) <= 60000) {
        if (h.sess && !sessionStorage.getItem(SESSION_KEY)) sessionStorage.setItem(SESSION_KEY, h.sess);
        if (h.auth && !sessionStorage.getItem(STUDENT_AUTH_KEY)) sessionStorage.setItem(STUDENT_AUTH_KEY, h.auth);
      }
    }
  } catch (_) {}
  function saveStudentUpdateHandoff() {
    try {
      const sess = sessionStorage.getItem(SESSION_KEY);
      if (!sess) return;
      localStorage.setItem(STUDENT_HANDOFF_KEY, JSON.stringify({
        ts: Date.now(),
        sess,
        auth: sessionStorage.getItem(STUDENT_AUTH_KEY) || ''
      }));
    } catch (_) {}
  }
  const LS_SWR_TTL_MS = 60 * 1000;

  function broadcastToStaffSync(table, action, payload) {
    if (!_sb || typeof _sb.channel !== 'function') return;
    try {
      const evType = String(action || 'UPDATE').toUpperCase();
      const rec = (payload && typeof payload === 'object') ? payload : null;
      const ch = _sb.channel('oca-global-realtime-sync');
      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        clearTimeout(safetyTimer);
        try { if (typeof _sb.removeChannel === 'function') _sb.removeChannel(ch); } catch (_) {}
      };
      const safetyTimer = setTimeout(cleanup, 6000);
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          ch.send({
            type: 'broadcast',
            event: 'oca_data_sync',
            payload: {
              table: String(table || ''),
              eventType: evType,
              action: evType,
              record: rec,
              payload: rec || {},
              senderId: 'student_' + ((_student && _student.student_id) ? String(_student.student_id) : 'anon'),
              ts: Date.now()
            }
          }).then(cleanup, cleanup);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          cleanup();
        } else if (status === 'CLOSED') {
          cleaned = true;
          clearTimeout(safetyTimer);
        }
      });
    } catch (_) {}
  }

  function readLsSwr(key, ttlMs = LS_SWR_TTL_MS) {
    try {
      const raw = localStorage.getItem('oca_st_swr_' + key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.ts || (Date.now() - Number(parsed.ts)) > ttlMs) return null;
      return parsed.data;
    } catch (_) {
      return null;
    }
  }

  function writeLsSwr(key, data) {
    try {
      localStorage.setItem('oca_st_swr_' + key, JSON.stringify({ ts: Date.now(), data }));
    } catch (_) {}
  }

  let _studentJwtHydrateInflight = null;
  async function hydrateStudentJwtSession(force = false) {
    if (!_sb || !_sb.auth || typeof _sb.auth.setSession !== 'function') return false;
    if (_studentJwtHydrateInflight && !force) return await _studentJwtHydrateInflight;
    if (force && _studentJwtHydrateInflight) {
      try { await _studentJwtHydrateInflight; } catch (_) {}
    }
    _studentJwtHydrateInflight = (async () => {
      try {
        const initialSid = String((_student && _student.student_id) || '').trim();
        if (!initialSid) return false;
        const raw = sessionStorage.getItem(STUDENT_AUTH_KEY);
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        if (parsed && parsed.access_token && parsed.refresh_token) {
          const expMs = Number(parsed.expires_at || 0) * 1000;
          if (expMs > 0 && Date.now() >= (expMs - 5 * 60 * 1000) && typeof _sb.auth.refreshSession === 'function') {
            const { data: refData, error: refErr } = await _sb.auth.refreshSession({ refresh_token: parsed.refresh_token });
            if (!_student || String(_student.student_id || '').trim() !== initialSid || sessionStorage.getItem(STUDENT_AUTH_KEY) !== raw) {
              if (!_student && typeof _sb.auth.signOut === 'function') _sb.auth.signOut().catch(() => {});
              return false;
            }
            if (!refErr && refData && refData.session && refData.session.access_token) {
              sessionStorage.setItem(STUDENT_AUTH_KEY, JSON.stringify({
                access_token: refData.session.access_token,
                refresh_token: refData.session.refresh_token || parsed.refresh_token,
                expires_at: refData.session.expires_at || 0
              }));
              return true;
            }
            if (refErr && /invalid|expired|not found|400/i.test(String(refErr.message || refErr.status || ''))) {
              try { sessionStorage.removeItem(STUDENT_AUTH_KEY); } catch (_) {}
              return false;
            }
          }
          if (!_student || String(_student.student_id || '').trim() !== initialSid || sessionStorage.getItem(STUDENT_AUTH_KEY) !== raw) return false;
          const { error } = await _sb.auth.setSession({
            access_token: parsed.access_token,
            refresh_token: parsed.refresh_token
          });
          if (!_student || String(_student.student_id || '').trim() !== initialSid || sessionStorage.getItem(STUDENT_AUTH_KEY) !== raw) {
            if (!_student && typeof _sb.auth.signOut === 'function') _sb.auth.signOut().catch(() => {});
            return false;
          }
          return !error;
        }
      } catch (_) {}
      return false;
    })();
    try {
      return await _studentJwtHydrateInflight;
    } finally {
      _studentJwtHydrateInflight = null;
    }
  }

  async function callStudentAuthBridge(payload, timeoutMs = 8000) {
    const hdrs = { 'apikey': SUPABASE_ANON_KEY, 'Content-Type': 'application/json' };
    try {
      const rawSess = sessionStorage.getItem(STUDENT_AUTH_KEY);
      if (rawSess) {
        const parsedSess = JSON.parse(rawSess);
        if (parsedSess && parsedSess.access_token) {
          hdrs['Authorization'] = 'Bearer ' + parsedSess.access_token;
        }
      }
    } catch (_) {}
    const res = await fetchWithTimeout(SUPABASE_URL + '/functions/v1/student-auth-bridge', {
      method: 'POST',
      headers: hdrs,
      body: JSON.stringify(payload || {})
    }, timeoutMs);
    const json = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data: json };
  }
  const PREAUTH_VIEW_KEY = 'oca_student_preauth_view';
  const ACTIVE_TAB_KEY = 'oca_student_active_tab';
  const CART_KEY = 'oca_student_cart_ids';
  const LANG_KEY = 'oca_student_lang';
  const LOGIN_GUARD_KEY = 'oca_st_login_guard';
  const MAX_LOGIN_FAILS = 5;
  const LOCKOUT_MS = 60 * 1000;
  let _idleTimeoutMs = 30 * 60 * 1000;
  const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
  const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
  const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

  const _sb = (global.supabase && typeof global.supabase.createClient === 'function')
    ? global.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
    : null;
  if (_sb && _sb.auth && typeof _sb.auth.onAuthStateChange === 'function') {
    _sb.auth.onAuthStateChange((_event, session) => {
      try {
        if (session && session.access_token) {
          sessionStorage.setItem(STUDENT_AUTH_KEY, JSON.stringify({
            access_token: session.access_token,
            refresh_token: session.refresh_token || '',
            expires_at: session.expires_at || 0
          }));
        }
      } catch (_) {}
    });
  }
  global._supabase = _sb;

  let _currentLang = localStorage.getItem(LANG_KEY) || 'th';
  let _student = null;
  let _needsDobSetup = false;
  let _courses = [];
  let _schedules = [];
  let _receipts = [];
  let _receiptsTotalCount = 0;
  let _receiptsLoaded = false;
  let _pendingSlips = [];
  let _pendingSlipMeta = null;
  let _pendingShortfall = null;
  let _pendingTopupSlip = null;
  let _shippingFee = (global.OcaPricingEngine && global.OcaPricingEngine.DEFAULTS) ? global.OcaPricingEngine.DEFAULTS.shippingFee : 100;
  let _shippingCalcMode = (global.OcaPricingEngine && global.OcaPricingEngine.DEFAULTS) ? global.OcaPricingEngine.DEFAULTS.shippingCalcMode : 'per_item';
  let _feeRules = {};
  let _customFees = [];
  let _courseDiscounts = {};
  let _courseLatePenalties = {};
  let _customLatePenaltyRules = [];
  let _courseAudiences = {};
  let _courseModes = {};
  let _courseTermsByYearCode = {};
  let _schedTermsMap = {};
  let _enrollWindow = null;
  let _lockedCategories = new Set();
  let _bankAccountInfo = 'โรงเรียนวิทยสถานแห่งวัฒนธรรมตะวันออก (OCA)';
  let _bankAccountNo = '';
  let _activeCat = 'ALL';
  let _activeTermCache = null;
  let _cart = [];
  let _checkoutItems = [];
  let _checkoutCourse = null;
  let _pendingAiPhoto = null;
  let _pendingRegPhoto = null;
  let _pendingRegIdCard = null;
  let _hasIdCardCopy = false;
  let _stRegDraftCtrl = null;
  let _camStream = null;
  let _camMode = '';
  let _camFacing = 'user';
  let _lookupTimestamps = [];
  let _deferredPwaPrompt = global.__ocaStudentDeferredPrompt || null;
  let _notifs = [];
  let _notices = [];
  let _isCardFlipped = false;
  let _isApplyingI18n = false;
  let _isSubmittingEnrollment = false;
  let _isRegisteringStudent = false;
  let _latestRejectReason = '';
  let _activeYearTerm = { yearBE: 0, term: 0 };
  let _thaiAddrIndex = null;
  let _lecturerMap = null;
  let _termInfo = null;
  let _dbTermMeta = { yearBE: 0, term: 0, dateFrom: '', dateTo: '', courseGroupMap: null, termKey: '' };
  let _hoverHideTimer = null;
  let _idleTimer = null;
  let _realtimeSyncTimer = null;
  let _photoFallbackTriedSid = '';

  const I18N = {
    th: {
      hdrSub: 'ระบบนักศึกษาออนไลน์ (สมัครเรียน • ตารางเรียน • บัตรนักศึกษา)',
      installPwa: 'ติดตั้งแอป',
      installPwaFull: 'ติดตั้งแอป OCA Student',
      logout: 'ออกจากระบบ',
      notifBellTitle: 'การแจ้งเตือนและประกาศสถาบัน',
      noticeBoardTitle: 'บอร์ดประชาสัมพันธ์สถาบัน',
      noticePersonalBadge: 'แจ้งเตือนเฉพาะคุณ',
      noticeNewestFirst: 'เรียงข่าวใหม่ไปเก่า',
      backWelcome: 'กลับหน้าต้อนรับ',
      loginTitle: 'เข้าสู่ระบบนักศึกษา',
      loginSub: 'สำหรับนักศึกษาปัจจุบัน: ต่อคอร์ส, ดูตารางเรียน, บัตรนักศึกษา',
      loginSid: 'รหัสนักศึกษา (7 หลัก)',
      loginSecret: 'รหัสผ่าน (วันเดือนปีเกิด 8 หลัก เช่น 15052540 หรือ 123456)',
      phSid: 'เช่น 6950001',
      phSecret: '15052540 หรือ 123456',
      togglePassTitle: 'แสดง/ซ่อนรหัสผ่าน',
      legacyHint: 'นักศึกษาเก่าที่ยังไม่มีวันเกิดในระบบ: กรอก 123456 เพื่อเข้าสู่ระบบแล้วตั้งวันเกิดจริง',
      btnLogin: 'เข้าสู่ระบบนักศึกษา',
      rememberLoginLbl: 'จดจำรหัสนักศึกษาและรหัสผ่าน',
      newOrDivider: 'สำหรับผู้ที่ยังไม่มีรหัสนักศึกษา',
      btnNewReg: 'ลงทะเบียนใหม่ (นักศึกษาใหม่)',
    btnExternalHsk: 'สมัครสอบ HSK / YCT (บุคคลภายนอก)',
      pwaInstallGuideTitle: 'วิธีติดตั้งแอปลงมือถือ (Android / iOS)',
      pwaInstallGuideAndroid: 'Android (Chrome): กดเมนู ⋮ มุมขวาบน → "ติดตั้งแอป" หากเครื่องถามให้สแกนความปลอดภัย ให้เลือก "ไม่สแกน" หรือ "ติดตั้งต่อไป"',
      pwaInstallGuideIos: 'iOS (Safari): เปิดผ่าน Safari (หากเปิดจาก LINE ให้กด "เปิดใน Safari" ก่อน) → กดปุ่ม แชร์ → "เพิ่มไปยังหน้าจอโฮม"',
      regTitle: 'ลงทะเบียนนักศึกษาใหม่',
      regSub: 'สมัครเสร็จแล้วระบบจะพาท่านเข้าสู่หน้าเลือกคอร์สเรียนอัตโนมัติ',
      backLogin: 'กลับหน้าเข้าสู่ระบบ',
      fldPrefix: 'คำนำหน้า',
      fldFullName: 'ชื่อ-นามสกุล *',
      phFullName: 'ชื่อ นามสกุล',
      fldDob: 'วันเดือนปีเกิด (วัน/เดือน/ปี พ.ศ.) *',
      fldCitizen: 'เลขบัตรประชาชน / พาสปอร์ต *',
      phCitizen: '13 หลัก หรือเลขพาสปอร์ต',
      fldPhone: 'เบอร์โทรศัพท์ *',
      fldLine: 'LINE ID',
      fldEmail: 'อีเมล',
      fldNationality: 'สัญชาติ',
      fldAddrSearch: 'ค้นหาที่อยู่ไทยอัตโนมัติ (รหัสไปรษณีย์ / ตำบล / อำเภอ)',
      phAddrSearch: 'พิมพ์รหัสไปรษณีย์ เช่น 10330 หรือชื่อตำบล...',
      fldAddress: 'ที่อยู่จัดส่งตำราเรียน',
      fldEmergName: 'ผู้ติดต่อฉุกเฉิน',
      fldEmergPhone: 'เบอร์ผู้ติดต่อฉุกเฉิน',
      btnRegSubmit: 'ยืนยันลงทะเบียนและไปเลือกคอร์สเรียน',
      menuBtn: 'เมนู',
      tabHome: 'หน้าหลัก',
      tabEnroll: 'ลงทะเบียนและแนบสลิป',
      tabCard: 'บัตรนักศึกษา',
      tabSchedule: 'ตรวจสอบประวัตินักศึกษา',
      tabFinance: 'การเงิน & พัสดุ',
      tabProfile: 'ประวัติส่วนตัว & รูปโปรไฟล์',
      legacyBanner: 'คุณเข้าสู่ระบบด้วยรหัสเริ่มต้น 123456 กรุณาตั้งวันเดือนปีเกิดจริงของคุณในหน้าประวัติส่วนตัวเพื่อความปลอดภัย',
      setupDobNow: 'ตั้งวันเดือนปีเกิดเลย',
      homeCourseLbl: 'คอร์สปัจจุบัน',
      homeTotalCoursesLbl: 'คอร์สที่ลงทะเบียนแล้ว',
      homeTotalCoursesSub: 'ดึงข้อมูลจริงจากประวัติใบเสร็จสถาบัน',
      homeSlipLbl: 'สถานะสลิปล่าสุด',
      phCourseSearch: 'ค้นหารหัสคอร์ส หรือชื่อคอร์ส...',
      cardSidLbl: 'รหัสนักศึกษา',
      flipCardBack: 'พลิกดูด้านหลังบัตร',
      flipCardFront: 'พลิกดูด้านหน้าบัตร',
      cardQrTitle: 'QR ยืนยันตัวตนรับตำราเรียน',
      cardQrSub: 'สแกนเพื่อตรวจสอบสิทธิ์เข้าเรียนและรับหนังสือ (PDPA Safe)',
      schedTitle: 'ตรวจสอบประวัตินักศึกษา',
      termAcademicLbl: 'เทอมการศึกษา',
      regDateLbl: 'วันที่ลงทะเบียนเรียน',
      schedRoomPending: 'รอเจ้าหน้าที่จัดห้องเรียน',
      chkShipAddrSave: 'บันทึกที่อยู่นี้',
      chkShipAddrSaved: 'บันทึกที่อยู่ใหม่เรียบร้อยแล้ว',
      finTitle: 'ประวัติใบเสร็จรับเงิน & สถานะรับ/จัดส่งตำรา',
      aiTitle: 'รูปโปรไฟล์ & บัตรนักศึกษา (AI Studio)',
      aiDesc: 'ระบบจะใช้ AI (RMBG-1.4 / MODNet) ตัดพื้นหลังเป็นสีแดงเลือดหมู (#800000) มาตรฐานสถาบันให้อัตโนมัติ',
      aiReady: 'พร้อมอัปโหลดรูปหน้าตรง',
      aiDone: 'ตัดพื้นหลัง AI สำเร็จ',
      btnPickPhoto: 'เลือกรูปภาพใหม่',
      btnSavePhoto: 'บันทึกรูปโปรไฟล์',
      profEditTitle: 'แก้ไขประวัติส่วนตัว & ตั้งวันเดือนปีเกิด',
      btnSaveProf: 'บันทึกข้อมูลส่วนตัว',
      chkSched: 'เลือกรอบเวลาเรียน',
      chkGroup: 'เลือกกลุ่มเรียน / อาจารย์ผู้สอน',
      chkGroupPlaceholder: '-- กรุณาเลือกกลุ่มเรียน / อาจารย์ผู้สอน --',
      chkGroupWaitAssign: 'กลุ่มอื่นๆ',
      chkGroupRequiredErr: 'กรุณาเลือกกลุ่มเรียนและอาจารย์ผู้สอนก่อนส่งสลิป',
      chkGroupPrevHint: 'กลุ่มเดิมที่เคยเรียน',
      chkGroupPrefix: 'กลุ่ม',
      chkGroupTeacherPrefix: 'อ.',
      chkGroupRoomPrefix: 'ห้อง',
      chkGroupNoMapHint: 'รอบเวลานี้ยังไม่ได้กำหนดผังกลุ่ม ระบบจะส่งให้เจ้าหน้าที่จัดกลุ่มและแจ้งห้องเรียนให้หลังอนุมัติ',
      chkShipAddrTitle: 'ที่อยู่จัดส่งพัสดุ',
      chkShipAddrMissing: 'ยังไม่ได้ระบุที่อยู่จัดส่ง กรุณากรอกให้ครบถ้วนอย่างน้อย 10 ตัวอักษร',
      chkShipAddrEdit: 'แก้ไข',
      chkShipAddrGoProfile: 'ไปหน้าประวัติ',
      errNeedShippingAddress: 'กรุณากรอกที่อยู่จัดส่งพัสดุให้ครบถ้วน (อย่างน้อย 10 ตัวอักษร) ก่อนส่งสลิป',
      errCartOneTuitionOnly: 'สามารถลงทะเบียนคอร์สเรียนได้ครั้งละ 1 คอร์ส เพื่อให้เลือกรอบเวลาและกลุ่มเรียนได้ถูกต้อง (เพิ่มตำราเรียนหรือสมัครสอบร่วมตะกร้าได้)',
      statusDroppedBadge: 'ดรอปเรียน (พักการเรียน)',
      droppedBannerTitle: 'สถานะปัจจุบัน: ดรอปเรียน (พักการเรียน)',
      droppedBannerDesc: 'คอร์สเรียนเดิมถูกพักไว้ชั่วคราว หากต้องการกลับมาเรียนในเทอมใหม่ กรุณาติดต่อเจ้าหน้าที่เพื่อคืนสภาพ',
      schedGroupWait: 'รอเจ้าหน้าที่จัดกลุ่ม',
      seatLeftPrefix: 'ว่าง',
      seatLowPrefix: 'ใกล้เต็ม เหลือ',
      seatFullTxt: 'เต็มแล้ว',
      seatUnit: 'ที่',
      chkMode: 'รูปแบบเรียน',
      chkDelivery: 'วิธีรับตำราเรียน',
      delivPickup: 'รับเองที่สถาบัน (ฟรี)',
      delivShip: 'จัดส่งพัสดุตามที่อยู่',
      chkTotal: 'ยอดชำระสุทธิ',
      chkSlipHint: 'สแกนโอนเงินแล้วแนบสลิปด้านล่าง (เฉพาะ JPG/PNG/WEBP ไม่เกิน 5MB)',
      btnSubmitCheckout: 'ยืนยันส่งใบสมัคร & สลิปโอนเงิน',
      notifModalTitle: 'การแจ้งเตือนและประกาศสถาบัน',
      iosGuideTitle: 'สำหรับ iPhone / iPad (iOS 16.4+):',
      iosGuideBody: '1. แตะปุ่ม แชร์ (Share) ด้านล่างของ Safari แล้วเลือก "เพิ่มไปยังหน้าจอโฮม" 2. เปิดแอป OCA Student จากหน้าจอหลัก แล้วกดเปิดรับแจ้งเตือน',
      enableNotifBtn: 'เปิดรับแจ้งเตือนบนมือถือ',
      markAllRead: 'ทำเครื่องหมายอ่านแล้วทั้งหมด',
      rcQrHint: 'QR ยืนยันตัวตนรับตำราเรียนที่สถาบัน',
      pwaModalTitle: 'ติดตั้งแอป OCA Student (PWA)',
      pwaPcTitle: 'คอมพิวเตอร์ (Chrome / Edge):',
      pwaPcBody: 'คลิกไอคอนติดตั้งรูปคอมพิวเตอร์/ลูกศรลง ที่มุมขวาของแถบที่อยู่ (Address Bar) แล้วกด "ติดตั้ง (Install)"',
      pwaIosTitle: 'iPhone / iPad (Safari):',
      pwaIosBody: 'แตะปุ่ม แชร์ (Share) ด้านล่าง แล้วเลือก "เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)" จากนั้นกด เพิ่ม',
      pwaAndroidTitle: 'Android (Chrome):',
      pwaAndroidBody: 'แตะเมนูจุด 3 จุดมุมขวาบน แล้วเลือก "ติดตั้งแอป" (Install app)',
      termPrefix: 'ภาคเรียน',
      coursesUnit: 'คอร์ส',
      enrollBtn: '+ เลือกคอร์ส',
      buyBookBtn: 'ซื้อตำราเรียน',
      recommendedBadge: 'แนะนำสำหรับคุณ',
      learnedBadge: 'เรียนแล้ว',
      cartDrawerTitle: 'ตะกร้าคอร์สเรียน',
      cartGrandTotal: 'ยอดรวมทั้งหมด',
      pathwayTitle: 'เส้นทางการเรียนต่อของคุณ',
      pathwayStarterTitle: 'คอร์สเริ่มต้นแนะนำสำหรับคุณ',
      pathwayCompletedLbl: 'คอร์สล่าสุด',
      pathwayNextLbl: 'ก้าวถัดไปแนะนำ',
      pathwayEnrollNow: 'ลงทะเบียนต่อทันที',
      homeNextStepLbl: 'ก้าวถัดไปแนะนำ',
      pushStatusConnected: 'เชื่อมต่อแจ้งเตือนมือถือแล้ว (อุปกรณ์นี้)',
      pushStatusDisconnected: 'ยังไม่เชื่อมต่อแจ้งเตือนนอกแอป — กดปุ่มด้านล่างเพื่อเปิด',
      pushStatusUnsupported: 'เบราว์เซอร์นี้ไม่รองรับ Push นอกแอป (กรุณาเปิดใน Chrome / Safari)',
      pushApkConnected: 'เชื่อมต่อแจ้งเตือนแอป Android (APK) แล้ว',
      pushApkDisconnected: 'ยังไม่เปิดสิทธิ์แจ้งเตือนแอป — กดปุ่มด้านล่างเพื่ออนุญาต',
      installPwaBtn: 'ติดตั้งแอป (PWA)',
      currentCourseBadge: 'กำลังเรียนในภาคเรียนนี้',
    pastTermBadge: 'ภาคเรียนล่าสุดที่ผ่านมา',
      lecturerLbl: 'อาจารย์ผู้สอน',
      termPeriodLbl: 'ช่วงเวลาภาคเรียน',
      noSlipPending: 'ไม่มีสลิปรอตรวจสอบ',
      slipPendingCount: 'มีสลิปรอตรวจสอบ',
      itemsUnit: 'รายการ',
      noScheduleMsg: 'ยังไม่มีข้อมูลคอร์สปัจจุบัน กรุณาเลือกคอร์สในแท็บ "ลงทะเบียนและแนบสลิป"',
      noReceiptsMsg: 'ยังไม่มีประวัติใบเสร็จรับเงิน',
      noNotifsMsg: 'ยังไม่มีการแจ้งเตือนหรือประกาศใหม่',
      btnDownloadCard: 'บันทึกรูปบัตร (PNG)',
      btnDownloadReceipt: 'บันทึกรูปใบเสร็จ (PNG)',
      btnPrintReceiptA5: 'พิมพ์ใบเสร็จ (A5)',
      errSaveFailed: 'ไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่อีกครั้ง',
      profDupId: 'เลขบัตรประชาชนหรือพาสปอร์ตนี้มีอยู่ในระบบแล้ว',
      extTabRegister: 'สมัครสอบใหม่',
      extTabStatus: 'ตรวจสอบสถานะ / ส่งสลิปใหม่',
      extStatusRefLbl: 'เลขอ้างอิงใบสมัคร (เช่น HSKEXT-700001)',
      extStatusVerifyLbl: 'เบอร์โทรศัพท์ หรือ เลขบัตร/พาสปอร์ตที่สมัคร',
      extStatusCheckBtn: 'ตรวจสอบสถานะ',
      regIdCardHint: 'กรุณาแนบภาพสำเนาบัตรประชาชนเพื่อยืนยันตัวตนก่อนกดยืนยันการสมัคร',
      btnCardReplace: 'ขอทำบัตรใหม่ (ชำรุด / สูญหาย)',
      profIdCardTitle: 'สำเนาบัตรประชาชน / พาสปอร์ต',
      profIdCardMissing: 'ยังไม่ได้แนบ',
      btnViewIdCard: 'ดูสำเนาบัตร',
      profIdCardHint: 'รองรับ JPG/PNG/WEBP ไม่เกิน 5 MB (เก็บในพื้นที่ส่วนตัวปลอดภัยตามมาตรฐาน PDPA)',
      extHskDuration: 'ระยะเวลาที่เรียนภาษาจีน *',
      extHskDurPlaceholder: '-- เลือกระยะเวลาที่เรียน --',
      extHskDurLt6m: 'น้อยกว่า 6 เดือน',
      extHskDur6m1y: '6 เดือน - 1 ปี',
      extHskDur12y: '1 - 2 ปี',
      extHskDur23y: '2 - 3 ปี',
      extHskDurGt3y: 'มากกว่า 3 ปี',
      extHskDurSelf: 'ศึกษาด้วยตนเอง',
      rcPayeeLbl: 'ผู้รับเงิน:',
      rcFinanceDept: 'ฝ่ายการเงิน OCA',
      rcPayeeSign: '(ลงชื่อเจ้าหน้าที่ฝ่ายการเงิน)',
      rcManagerLbl: 'ผู้จัดการ / Manager: ....................................',
      rcManagerSign: '(ลายมือชื่อผู้มีอำนาจ)',
      btnStudentManual: 'คู่มือการใช้งาน',
      btnGuestEnablePush: 'เปิดรับข่าวประชาสัมพันธ์บนเครื่องนี้',
      manualModalTitle: 'คู่มือการใช้งานระบบนักศึกษา OCA',
      manualModalSub: 'ขั้นตอนการใช้งานทีละขั้น ตั้งแต่เข้าสู่ระบบจนถึงรับใบเสร็จและบัตรนักศึกษา',
      toggleThemeTitle: 'สลับโหมดมืด/สว่าง',
      feeTuition: 'ค่าเรียน',
      feeBooks: 'ค่าตำราเรียน',
      feeExam: 'ค่าสมัครสอบ',
      feeReg: 'ค่าแรกเข้า (นักศึกษาใหม่)',
      feeOther: 'ค่าธรรมเนียมอื่นๆ',
      feeLatePenalty: 'ค่าปรับลงทะเบียนล่าช้า',
      feeShipping: 'ค่าจัดส่งตำราเรียน',
      feeDiscount: 'ส่วนลดตามสิทธิ์',
      errNoImage: 'กรุณาเลือกไฟล์รูปภาพ',
      errImageType: 'รองรับเฉพาะไฟล์ภาพ JPG, PNG หรือ WEBP เท่านั้น',
      errImageSize: 'ขนาดไฟล์ต้องไม่เกิน 5 MB',
      idleLogoutToast: 'ออกจากระบบอัตโนมัติเนื่องจากไม่มีการใช้งานเกิน 30 นาที',
      lockoutWaitPrefix: 'กรอกผิดเกินกำหนด กรุณารอ',
      lockoutWaitSuffix: 'วินาทีแล้วลองใหม่',
      errSidNotFound: 'ไม่พบรหัสนักศึกษาในระบบ',
      errRegServiceUnavailable: 'ไม่สามารถเชื่อมต่อระบบลงทะเบียนได้ชั่วคราว กรุณาลองใหม่อีกครั้ง',
      errRateLimited: 'ทำรายการบ่อยเกินไป กรุณารอ 1 นาทีแล้วลองใหม่อีกครั้ง',
      errAccountSuspended: 'บัญชีนักศึกษานี้ถูกระงับหรือปิดใช้งาน กรุณาติดต่อสถาบัน',
      errDobMismatch: 'วันเดือนปีเกิดไม่ถูกต้อง (กรอก 8 หลัก เช่น 15052540)',
      errLegacyDefault: 'นักศึกษาที่ยังไม่มีวันเกิดในระบบ กรุณากรอกรหัสเริ่มต้น 123456',
      lockoutReached: 'กรอกรหัสผิดครบ 5 ครั้ง ระบบล็อกชั่วคราว 60 วินาที',
      errBadDob: 'กรุณากรอกวันเดือนปีเกิดให้ถูกต้อง (เช่น 15052540 หรือ 15/05/2540)',
      errDupCid1: 'เลขบัตรประชาชน/พาสปอร์ตนี้มีอยู่ในระบบแล้ว (รหัสนักศึกษา:',
      errDupCid2: ') กรุณาเข้าสู่ระบบด้วยรหัสนักศึกษาเดิม',
      regSuccessSid: 'ลงทะเบียนสำเร็จ! รหัสนักศึกษาของคุณคือ',
      errAccountMissing: 'ไม่พบข้อมูลบัญชีนักศึกษาในระบบ',
      errDupSlip: 'ตรวจพบสลิปซ้ำหรือไม่ถูกต้อง',
      errAlreadyEnrolledTerm: 'ท่านได้ลงทะเบียนและชำระเงินคอร์สนี้ในเทอมปัจจุบันแล้ว',
      slipRejectedTitle: 'สลิปการโอนเงินไม่ได้รับการอนุมัติ',
      slipRejectedResubmitBtn: 'เลือกคอร์สและส่งสลิปใหม่',
      slipSubmitSuccess: 'ส่งใบสมัครและสลิปเรียบร้อยแล้ว',
      slipSubmitFail: 'ส่งสลิปไม่สำเร็จ:',
      photoSaveSuccess: 'บันทึกรูปโปรไฟล์เรียบร้อยแล้ว',
      photoSaveFail: 'บันทึกรูปไม่สำเร็จ:',
      profSaveSuccess: 'บันทึกประวัติส่วนตัวเรียบร้อยแล้ว',
      profSaveFail: 'บันทึกไม่สำเร็จ:',
      rcIssuedToast: 'ออกใบเสร็จรับเงินแล้ว #',
      notifUnsupported: 'เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือน',
      notifDenied: 'ไม่ได้รับอนุญาตให้ส่งการแจ้งเตือน',
      notifActiveBody: 'เปิดรับแจ้งเตือนสำเร็จแล้ว',
      notifEnabledToast: 'เปิดรับแจ้งเตือนบนมือถือเรียบร้อยแล้ว',
      pwaInstalling: 'กำลังติดตั้งแอป OCA Student...',
      pwaPreparing: 'กำลังเตรียมหน้าต่างติดตั้งแอปอัตโนมัติ...',
      pwaInstalled: 'ติดตั้งแอป OCA Student สำเร็จแล้ว',
      imgGenNotReady: 'ระบบสร้างภาพยังไม่พร้อม กรุณาลองใหม่',
      imgSaveSuccess: 'บันทึกรูปภาพเรียบร้อยแล้ว',
      imgSaveFail: 'บันทึกรูปไม่สำเร็จ:',
      delivPickupShort: 'รับเอง',
      fldPassport: 'เลขพาสปอร์ต (Passport No.)',
      fldIdCardCopy: 'แนบสำเนาบัตรประชาชน / พาสปอร์ต (บังคับ)',
      fldEthnicity: 'เชื้อชาติ',
      fldAge: 'อายุ (คำนวณอัตโนมัติ)',
      fldEmergRelation: 'ความสัมพันธ์ (ผู้ติดต่อฉุกเฉิน)',
      fldLangLevel: 'ระดับพื้นฐานภาษาจีนเดิม',
      fldNotes: 'หมายเหตุประวัตินักศึกษา (ไม่บังคับ)',
      phNotes: 'ระบุหมายเหตุเพิ่มเติมเกี่ยวกับตัวผู้เรียน (ถ้ามี)...',
      langLvlSelect: '-- เลือกระดับความรู้เดิม --',
      langLvlNone: 'ไม่มีพื้นฐานเลย (เริ่มต้นใหม่จากศูนย์)',
      langLvlPinyin: 'มีพื้นฐานพินอินและคำศัพท์ง่ายๆ',
      langLvlHsk12: 'ระดับเทียบเท่า HSK 1 - 2',
      langLvlHsk34: 'ระดับเทียบเท่า HSK 3 - 4',
      langLvlHsk5: 'ระดับเทียบเท่า HSK 5 ขึ้นไป',
      ageYearsUnit: 'ปี',
      mobTabHome: 'หน้าหลัก',
      mobTabEnroll: 'ลงทะเบียน',
      mobTabCard: 'บัตร',
      mobTabSchedule: 'ประวัติเรียน',
      mobTabFinance: 'ใบเสร็จ',
      mobTabProfile: 'โปรไฟล์',
      btnReceiptQr: 'ใบเสร็จ & QR รับตำรา',
      btnTrackParcel: 'ติดตามพัสดุ',
      btnSwitchAccount: 'สลับบัญชี',
      familySwitcherTitle: 'สลับบัญชีนักศึกษาในครอบครัว',
      familySwitcherEmpty: 'ยังไม่มีบัญชีที่บันทึกไว้บนเครื่องนี้',
      familyAddAnother: 'เข้าสู่ระบบด้วยรหัสอื่น',
      pdpaConsentLabel: 'ข้าพเจ้ายินยอมให้สถาบันวัฒนธรรมตะวันออก (OCA) เก็บ ใช้ และประมวลผลข้อมูลส่วนบุคคลและภาพถ่ายเพื่อการลงทะเบียนเรียน ออกบัตรนักศึกษา และออกใบเสร็จตามกฎหมาย PDPA *',
      errPdpaRequired: 'กรุณาติ๊กยินยอมนโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA) ก่อนยืนยันลงทะเบียน',
      btnLookupSid: 'ตรวจสอบรหัสนักศึกษา',
      lookupModalTitle: 'ตรวจสอบรหัสนักศึกษา',
      lookupSub: 'ค้นหารหัสนักศึกษาด้วยช่องค้นหาเดียว (ชื่อ-นามสกุล, บัตรประชาชน, พาสปอร์ต หรือเบอร์โทร)',
      lookupSingleLbl: 'ชื่อ-นามสกุล / เลขบัตรประชาชน / พาสปอร์ต / เบอร์โทรศัพท์',
      lookupSinglePh: 'ชื่อ-นามสกุล / เลขบัตร / พาสปอร์ต / เบอร์โทร',
      btnSearchSid: 'ค้นหารหัสนักศึกษา',
      lookupNeedInput: 'กรุณากรอกข้อมูลอย่างน้อย 3 ตัวอักษร (หรือ 6 หลักสำหรับเลขบัตร/เบอร์โทร)',
      btnAddCart: 'ใส่ตะกร้า',
      btnInCart: 'อยู่ในตะกร้า',
      btnClearCart: 'ล้างตะกร้า',
      btnCheckoutCart: 'ชำระเงินในตะกร้า',
      btnCopyBank: 'คัดลอกข้อมูลโอนเงิน',
      bankCopiedToast: 'คัดลอกข้อมูลบัญชีธนาคารแล้ว',
      errCategoryLocked: 'หมวดคอร์สนี้ถูกเจ้าหน้าที่ปิดรับสมัครชั่วคราว',
      errMagicBytes: 'ไฟล์ภาพไม่ถูกต้องหรือเสียหาย (กรุณาใช้ JPG, PNG หรือ WEBP แท้)',
      cartEmptyToast: 'กรุณาเลือกคอร์สลงตะกร้าอย่างน้อย 1 รายการ',
      secRegDoc: '1. เอกสารยืนยันตัวตน',
      secRegPersonal: '2. ข้อมูลส่วนตัวผู้เรียน',
      secRegAddress: '3. ที่อยู่ปัจจุบัน (สำหรับออกใบเสร็จและจัดส่งตำรา)',
      secRegContact: '4. ข้อมูลติดต่อ & ผู้ติดต่อฉุกเฉิน',
      secRegCorporate: '5. ข้อมูลบริษัท / นิติบุคคล (กรอกเฉพาะกรณีบริษัทสนับสนุนค่าเล่าเรียน)',
      fldIdType: 'ประเภทเอกสารยืนยันตัวตน',
      idTypeCitizen: 'บัตรประชาชนไทย (13 หลัก)',
      idTypePassport: 'พาสปอร์ตชาวต่างชาติ (Passport)',
      fldFullNameEn: 'ชื่อ-นามสกุล (ภาษาอังกฤษ)',
      fldGender: 'เพศ (Gender)',
      genderUnspecified: 'ไม่ระบุ',
      genderMale: 'ชาย (Male)',
      genderFemale: 'หญิง (Female)',
      genderOther: 'อื่นๆ',
      fldHouseNo: 'บ้านเลขที่',
      fldMoo: 'หมู่ที่',
      fldVillage: 'หมู่บ้าน / อาคาร / คอนโด',
      fldSoi: 'ซอย',
      fldRoad: 'ถนน',
      fldProvince: 'จังหวัด (ฐานข้อมูลไทย)',
      fldDistrict: 'อำเภอ / เขต',
      fldSubdistrict: 'ตำบล / แขวง',
      fldZipcode: 'รหัสไปรษณีย์ (อัตโนมัติ)',
      fldCompanyName: 'ชื่อเต็มบริษัท / นิติบุคคล (Company Name)',
      fldCompanyBranch: 'สาขา (สำนักงานใหญ่ / สาขาที่...)',
      fldCompanyTaxId: 'เลขประจำตัวผู้เสียภาษีอากร 13 หลัก',
      fldCompanyAddress: 'ที่อยู่สำนักงานสำหรับออกใบเสร็จ',
      errBadTaxId: 'เลขประจำตัวผู้เสียภาษีอากรของบริษัทต้องครบ 13 หลัก',
      rcClaimHeader: 'สิทธิ์รับตำราและอุปกรณ์การเรียน (One-Time Claim)',
      rcClaimRule1: 'ต้องสแกน QR Code ณ สถาบันก่อน จึงจะทราบและแสดงรายการอุปกรณ์ที่ได้รับ',
      rcClaimRule2: '(ระบบจะแสดงรายการตำราและอุปกรณ์ที่ได้รับบนหน้าจอเจ้าหน้าที่เมื่อสแกน QR Code นี้เท่านั้น)',
      rcClaimRule3: 'สแกนรับสิทธิ์ได้ 1 ครั้งเท่านั้น ผ่านระบบกล้อง OCA ภายในสถาบัน (ไม่สามารถใช้แอปภายนอกสแกนได้)',
      loginSecNotice: 'ระบบความปลอดภัย: ออกจากระบบอัตโนมัติเมื่อไม่มีการใช้งาน และล้างข้อมูลการเข้าสู่ระบบทุกแท็บเมื่อออกจากระบบ',
      errPendingSlipExists: 'คุณมีสลิปที่รอเจ้าหน้าที่ตรวจสอบอยู่แล้ว กรุณารอการอนุมัติก่อนส่งรายการใหม่',
      errEnrollClosed: 'ขณะนี้อยู่นอกช่วงเวลาที่สถาบันเปิดรับสมัครออนไลน์',
      errDupPassport: 'เลขพาสปอร์ตนี้มีอยู่ในระบบแล้ว (รหัสนักศึกษา:',
      lookupRateLimit: 'ค้นหาบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่',
      lookupNotFound: 'ไม่พบข้อมูลนักศึกษาที่ตรงกับเงื่อนไข',
      lookupUseSidBtn: 'ใช้รหัสนี้เข้าสู่ระบบ',
      campusAddress: '64/28 ถ.รองเมือง ซ. 1 แขวงรองเมือง เขตปทุมวัน กทม. 10330',
      prefixMr: 'นาย',
      prefixMiss: 'นางสาว',
      prefixMrs: 'นาง',
      prefixMaster: 'ด.ช.',
      prefixMissChild: 'ด.ญ.',
      prefixOther: 'อื่นๆ',
      optSelectProvince: '-- เลือกจังหวัด --',
      optSelectDistrict: '-- เลือกอำเภอ / เขต --',
      offlineErr: 'ไม่สามารถเชื่อมต่อระบบยืนยันตัวตนได้ กรุณาลองใหม่อีกครั้ง',
      errNeedSlip: 'กรุณาแนบรูปสลิปโอนส่วนต่าง',
      errImgType: 'รองรับเฉพาะไฟล์ภาพ JPG / PNG / WebP เท่านั้น',
      errDuplicateSlip: 'สลิปนี้ถูกใช้ไปแล้ว กรุณาใช้สลิปโอนส่วนต่างใบใหม่',
      errTopupSubmitFailed: 'ไม่สามารถส่งสลิปโอนเพิ่มได้',
      btnCloseModal: 'ปิดหน้าต่าง',
      btnDialogCancel: 'ยกเลิก',
      btnDialogConfirm: 'ตกลง',
      pwaInstallTitle: 'ติดตั้งแอป OCA Student',
      pwaInstallSub: 'เลือกดาวน์โหลดไฟล์แอป (.apk) หรือติดตั้งผ่าน Google Chrome',
      pwaInstallChromeBtn: 'เปิดใน Google Chrome เพื่อติดตั้ง',
      pwaInstallGotIt: 'เข้าใจแล้ว',
      topupTitle: 'โอนส่วนต่าง & แนบสลิปเพิ่ม',
      topupSub: 'กรุณาโอนยอดส่วนต่างที่ค้างชำระเข้าบัญชีสถาบัน แล้วแนบสลิปใบที่ 2 เพื่อออกใบเสร็จรับเงิน',
      topupAmountLbl: 'ยอดที่ต้องโอนเพิ่ม:',
      topupFileLbl: 'แนบสลิปโอนส่วนต่าง (JPG/PNG) *',
      topupSubmitBtn: 'ส่งสลิปโอนเพิ่ม',
      shipStatusShipped: 'จัดส่งแล้ว',
      shipStatusPending: 'รอจัดส่งพัสดุ',
      btnCopyTracking: 'คัดลอก',
      toastCopiedTracking: 'คัดลอกเลขพัสดุแล้ว: ',
      lblTrackingPrefix: 'เลขพัสดุ: ',
      optSelectSubdistrict: '-- เลือกตำบล / แขวง --',
      badgeOptional: 'ไม่บังคับ',
      phFullNameEn: 'ชื่อ นามสกุล (ภาษาอังกฤษ)',
      phDob: '15/05/2540',
      profIdLockedNotice: 'ข้อมูลยืนยันตัวตนถูกล็อกเพื่อความปลอดภัย — หากต้องการแก้ไขกรุณาติดต่อเจ้าหน้าที่',
      secProfCorporate: 'ข้อมูลบริษัท / นิติบุคคล (กรอกเฉพาะกรณีบริษัทสนับสนุนค่าเล่าเรียน)',
      lblStatus: 'สถานะ',
      btnOpenCam: 'เปิดกล้องสด',
      btnSnapPhoto: 'กดถ่ายภาพ',
      btnFlipCam: 'สลับกล้อง',
      btnCloseCam: 'ปิดกล้อง',
      camNotSupported: 'อุปกรณ์หรือเบราว์เซอร์นี้ไม่รองรับกล้องสด',
      camDenied: 'ไม่สามารถเปิดกล้องได้ กรุณาอนุญาตการใช้กล้องหรือเลือกรูปภาพจากเครื่อง',
      regPhotoReady: 'พร้อมถ่ายรูปหรือเลือกรูปหน้าตรง',
      regSuccessTitle: 'ลงทะเบียนนักศึกษาใหม่สำเร็จ!',
      regSuccessSidLbl: 'รหัสนักศึกษาของคุณคือ',
      btnCopySid: 'คัดลอกรหัส',
      sidCopiedToast: 'คัดลอกรหัสนักศึกษาแล้ว',
      regSuccessHint: 'กรุณาจดหรือบันทึกรหัสนักศึกษานี้ไว้ใช้เข้าสู่ระบบคู่กับวันเดือนปีเกิด 8 หลัก',
      btnAckRegSuccess: 'รับทราบและเข้าสู่หน้าเลือกคอร์สเรียน',
      dlgConfirm: 'ยืนยัน',
      dlgCancel: 'ยกเลิก',
      dlgAck: 'รับทราบ',
      logoutConfirmTitle: 'ยืนยันการออกจากระบบ',
      logoutConfirmMsg: 'คุณต้องการออกจากระบบนักศึกษาใช่หรือไม่?',
      logoutConfirmBtn: 'ออกจากระบบ',
      slipSubmitModalTitle: 'ส่งสลิปโอนเงินสำเร็จ',
      slipSubmitModalMsg: 'กรุณารอเจ้าหน้าที่ตรวจสอบและอนุมัติใบเสร็จ (ตรวจสอบสถานะได้ที่แถบการเงิน)',
      slipRejectModalTitle: 'สลิปการโอนเงินไม่ผ่านการตรวจสอบ',
      slipRejectModalResubmit: 'ไปส่งสลิปใหม่',
      profIncompleteTitle: 'กรุณากรอกข้อมูลประวัติส่วนตัวที่ยังขาดให้ครบถ้วน:',
      profIncompleteBtn: 'ไปกรอกข้อมูลให้ครบ',
      profLockedHint: 'ข้อมูลสำคัญที่บันทึกแล้วจะถูกล็อกอัตโนมัติ — หากต้องการแก้ไขภายหลังกรุณาติดต่อเจ้าหน้าที่',
      profCompanyLockHint: 'ชื่อบริษัทและเลขผู้เสียภาษี 13 หลักจะถูกล็อกหลังบันทึก ส่วนสาขาและที่อยู่สำนักงานสามารถแก้ไขเองได้',
      errSinglePhoneOnly: 'กรุณากรอกเบอร์โทรศัพท์หลักเพียง 1 เบอร์เท่านั้น (แยกเบอร์ฉุกเฉินไปช่องผู้ติดต่อฉุกเฉิน)',
      errBadCitizenId: 'กรุณากรอกเลขบัตรประชาชน 13 หลัก หรือเลขพาสปอร์ตให้ถูกต้อง',
      cidValidLive: 'เลขบัตรประชาชนถูกต้องตามมาตรฐานกรมการปกครอง',
      cidInvalidLive: 'เลขบัตรประชาชนไม่ถูกต้อง (กรุณาตรวจสอบเลข 13 หลักจริง รวมถึงบัตรขึ้นต้นเลข 0)',
      passValidLive: 'รูปแบบเลขพาสปอร์ตถูกต้อง',
      passInvalidLive: 'กรุณากรอกเลขพาสปอร์ต 6–20 หลัก (ตัวอักษรภาษาอังกฤษหรือตัวเลข)',
      profReviewTitle: 'ตรวจทานข้อมูลสำคัญก่อนบันทึกและล็อก',
      profReviewWarn: 'ข้อมูลข้างต้นจะถูกล็อกทันทีหลังบันทึก หากต้องการแก้ไขภายหลังต้องติดต่อเจ้าหน้าที่เท่านั้น',
      profReviewConfirmBtn: 'ยืนยันข้อมูลถูกต้อง & บันทึก',
      profReviewBackBtn: 'กลับไปตรวจทาน',
      noticeValidRange: 'ระยะเวลาประชาสัมพันธ์',
      noticeOpenLink: 'เปิดลิงก์แนบ',
      noticeDownloadDoc: 'ดาวน์โหลดเอกสารแนบ',
      rcPaperTitle: 'โรงเรียนวิทยสถานแห่งวัฒนธรรมตะวันออก',
      rcPaperSub: 'สำเนาใบเสร็จอิเล็กทรอนิกส์ (ใช้อ้างอิงเท่านั้น)',
      rcColItem: 'รายการ',
      rcColAmount: 'จำนวนเงิน (บาท)',
      rcPaymentMethod: 'วิธีชำระเงิน',
      rcDeliveryStatus: 'รับ/จัดส่งตำรา',
      rcTotalLabel: 'ยอดชำระสุทธิ',
      qrOneTimeNote: 'One-Time QR • ใช้สแกนรับตำราเรียนที่สถาบันได้เพียง 1 ครั้ง',
      qrClaimedStamp: 'รับตำราเรียนเรียบร้อยแล้ว (CLAIMED)',
      qrVoidedStamp: 'ใบเสร็จถูกยกเลิก (VOIDED)',
      qrShippingNoCounter: 'จัดส่งพัสดุตามที่อยู่ (งดใช้ QR รับหน้าร้านเพื่อป้องกันการรับซ้ำ)',
      qrNoBookRequired: 'รายการนี้ไม่มีการเบิกตำราเรียนที่เคาน์เตอร์',
      qrNoTokenBlocked: 'ไม่พบรหัส Token ยืนยันตัวตน (กรุณาติดต่อเจ้าหน้าที่)',
      profUploadPhotoHint: 'คลิกเพื่ออัปโหลดรูปโปรไฟล์',
      extHskTitle: 'สมัครสอบ HSK / YCT (บุคคลภายนอก)',
      extHskSub: 'สำหรับบุคคลภายนอกที่ต้องการสมัครสอบเท่านั้น',
      draftRestored: 'กู้คืนข้อมูลที่กรอกค้างไว้ในเครื่องนี้แล้ว',
      btnClearDraft: 'ล้างแบบร่าง',
      extHskStep1: '1. เลือกรอบสอบ HSK / YCT (ราคาเดียวกับนักศึกษา OCA) *',
      extHskNameTh: 'ชื่อ-นามสกุล (ภาษาไทย) *',
      extHskNameEn: 'ชื่อ-นามสกุล (ภาษาอังกฤษ) *',
      extHskIdNo: 'เลขบัตรประชาชน / พาสปอร์ต *',
      extHskDob: 'วันเดือนปีเกิด (ค.ศ. YYYY-MM-DD) *',
      extHskNationality: 'สัญชาติ *',
      extHskEmail: 'อีเมล (Email) *',
      extHskPhone: 'เบอร์โทรศัพท์ *',
      extHskDuration: 'ระยะเวลาที่เรียนภาษาจีน *',
      extHskDurPlaceholder: '-- เลือกระยะเวลาที่เรียน --',
      extHskDurLt6m: 'น้อยกว่า 6 เดือน',
      extHskDur6m1y: '6 เดือน - 1 ปี',
      extHskDur12y: '1 - 2 ปี',
      extHskDur23y: '2 - 3 ปี',
      extHskDurGt3y: 'มากกว่า 3 ปี',
      extHskDurSelf: 'ศึกษาด้วยตนเอง',
      extHskIdCardLbl: 'แนบสำเนาบัตรประชาชน / พาสปอร์ต (บังคับ) *',
      extHskIdCardHint: 'บังคับแนบสำเนาบัตรประชาชน/พาสปอร์ตก่อนส่งใบสมัคร',
      extHskPhotoLbl: 'แนบรูปถ่ายหน้าตรงสำหรับบัตรเข้าห้องสอบ HSK / YCT (บังคับ) *',
      extHskPhotoHint: 'บังคับแนบรูปถ่ายหน้าตรง (พื้นหลังเรียบ / สีขาว / สีฟ้า) ก่อนส่งใบสมัคร',
      extHskNetTotal: 'ยอดชำระสุทธิ:',
      extHskSlipLbl: 'แนบสลิปโอนเงินต้นฉบับ (มี QR ธนาคารชัดเจน) *',
      extHskSlipHint: 'ระบบตรวจสอบสลิปซ้ำอัตโนมัติ (1 คน : 1 สลิป : 1 ใบเสร็จ)',
      extHskBtnSubmit: 'ยืนยันส่งใบสมัครสอบ HSK / YCT',
      addrDetailPh: 'บ้านเลขที่ หมู่ ซอย ถนน ตำบล อำเภอ จังหวัด รหัสไปรษณีย์...',
      toastRegPartialUpload: 'ลงทะเบียนสำเร็จ ({sid}) แต่อัปโหลด {files} ไม่สำเร็จ — กรุณาอัปโหลดซ้ำในหน้าประวัติส่วนตัว',
      toastOfflineCached: 'ไม่สามารถซิงก์ข้อมูลล่าสุดได้ชั่วคราว กำลังแสดงข้อมูลที่บันทึกไว้',
      toastAttachCardSlip: 'กรุณาแนบสลิปโอนเงินค่าทำบัตรใหม่',
      toastLoginBeforeReq: 'กรุณาเข้าสู่ระบบก่อนส่งคำขอ',
      toastCardReqSent: 'ส่งคำขอทำบัตรใหม่เรียบร้อยแล้ว รอเจ้าหน้าที่ตรวจสอบสลิป'
    },
    en: {
      hdrSub: 'Student Self-Service Portal (Enroll • Schedule • Digital ID)',
      installPwa: 'Install App',
      installPwaFull: 'Install OCA Student App',
      logout: 'Sign Out',
      notifBellTitle: 'Notifications & Academy Announcements',
      noticeBoardTitle: 'OCA Notice Board',
      noticePersonalBadge: 'Personal Notice',
      noticeNewestFirst: 'Newest to Oldest',
      backWelcome: 'Back to Welcome',
      loginTitle: 'Student Sign In',
      loginSub: 'For current students: renew courses, view schedule & digital ID',
      loginSid: 'Student ID (7 digits)',
      loginSecret: 'Password (8-digit DOB e.g. 15052540 or 123456)',
      phSid: 'e.g. 6950001',
      phSecret: '15052540 or 123456',
      togglePassTitle: 'Show/Hide Password',
      legacyHint: 'Legacy students without DOB on file: enter 123456 to sign in and set your birth date.',
      btnLogin: 'Sign In',
      rememberLoginLbl: 'Remember Student ID & Password',
      newOrDivider: 'New to OCA?',
      btnNewReg: 'Register as New Student',
    btnExternalHsk: 'HSK / YCT Exam (External Guests)',
      pwaInstallGuideTitle: 'How to Install App (Android / iOS)',
      pwaInstallGuideAndroid: 'Android (Chrome): Tap ⋮ menu → "Install app". If your phone prompts to scan, choose "Install without scanning" or "Install anyway".',
      pwaInstallGuideIos: 'iOS (Safari): Open in Safari (if opened from LINE, tap "Open in Safari" first) → Share → "Add to Home Screen".',
      regTitle: 'New Student Registration',
      regSub: 'After registration, you will be signed in to choose courses right away.',
      backLogin: 'Back to Sign In',
      fldPrefix: 'Title',
      fldFullName: 'Full Name *',
      phFullName: 'First & Last Name',
      fldDob: 'Date of Birth (DD/MM/YYYY) *',
      fldCitizen: 'National ID / Passport No. *',
      phCitizen: '13-digit ID or Passport',
      fldPhone: 'Phone Number *',
      fldLine: 'LINE ID',
      fldEmail: 'Email',
      fldNationality: 'Nationality',
      fldAddrSearch: 'Thai Address Autocomplete (Zipcode / Subdistrict / District)',
      phAddrSearch: 'Type zipcode e.g. 10330 or subdistrict...',
      fldAddress: 'Shipping Address (for textbooks)',
      fldEmergName: 'Emergency Contact',
      fldEmergPhone: 'Emergency Phone',
      btnRegSubmit: 'Confirm Registration & Choose Courses',
      menuBtn: 'Menu',
      tabHome: 'Home',
      tabEnroll: 'Register & Upload Slip',
      tabCard: 'Student ID Card',
      tabSchedule: 'Academic History',
      tabFinance: 'Receipts & Shipping',
      tabProfile: 'Profile & AI Photo',
      legacyBanner: 'You signed in with default code 123456. Please update your actual Date of Birth in Profile.',
      setupDobNow: 'Set Date of Birth',
      homeCourseLbl: 'Current Course',
      homeTotalCoursesLbl: 'Enrolled Courses',
      homeTotalCoursesSub: 'Live count from official academy receipts',
      homeSlipLbl: 'Latest Slip Status',
      phCourseSearch: 'Search course code or title...',
      cardSidLbl: 'Student ID',
      flipCardBack: 'Flip to Back of Card',
      flipCardFront: 'Flip to Front of Card',
      cardQrTitle: 'Textbook Claim Verification QR',
      cardQrSub: 'Scan at academy counter to verify enrollment & claim books (PDPA Safe)',
      schedTitle: 'Academic History & Class Schedule',
      termAcademicLbl: 'Academic Term',
      regDateLbl: 'Registration Date',
      schedRoomPending: 'Room pending staff assignment',
      chkShipAddrSave: 'Save Address',
      chkShipAddrSaved: 'New shipping address saved',
      finTitle: 'Official Receipts & Textbook Delivery',
      aiTitle: 'Profile Photo & ID Card (AI Studio)',
      aiDesc: 'AI (RMBG-1.4 / MODNet) automatically replaces background with OCA Crimson (#800000).',
      aiReady: 'Ready for portrait upload',
      aiDone: 'AI Background Ready',
      btnPickPhoto: 'Choose New Photo',
      btnSavePhoto: 'Save Profile Photo',
      profEditTitle: 'Edit Profile & Date of Birth',
      btnSaveProf: 'Save Profile',
      chkSched: 'Select Class Schedule',
      chkGroup: 'Select Class Group / Instructor',
      chkGroupPlaceholder: '-- Please select a class group / instructor --',
      chkGroupWaitAssign: 'Other Group',
      chkGroupRequiredErr: 'Please select a class group and instructor before submitting your slip.',
      chkGroupPrevHint: 'Previous group',
      chkGroupPrefix: 'Group',
      chkGroupTeacherPrefix: 'Instructor ',
      chkGroupRoomPrefix: 'Room',
      chkGroupNoMapHint: 'No preset class groups for this schedule yet; staff will assign your group and classroom upon approval.',
      chkShipAddrTitle: 'Shipping Address',
      chkShipAddrMissing: 'No shipping address on file yet. Please enter a full address (at least 10 characters).',
      chkShipAddrEdit: 'Edit',
      chkShipAddrGoProfile: 'Open Profile',
      errNeedShippingAddress: 'Please enter a complete shipping address (at least 10 characters) before submitting your slip.',
      errCartOneTuitionOnly: 'Only 1 tuition course can be checked out at a time so schedule and class group stay accurate (books and exams can still be added together).',
      statusDroppedBadge: 'Dropped (On Leave)',
      droppedBannerTitle: 'Current Status: Dropped (On Leave)',
      droppedBannerDesc: 'Your previous enrollment is paused. To return in a new term, please contact academy staff to restore your status.',
      schedGroupWait: 'Pending group assignment',
      seatLeftPrefix: 'Available',
      seatLowPrefix: 'Low seats',
      seatFullTxt: 'Full',
      seatUnit: 'seats',
      chkMode: 'Learning Mode',
      chkDelivery: 'Textbook Delivery',
      delivPickup: 'Pick up at Academy (Free)',
      delivShip: 'Parcel Delivery',
      chkTotal: 'Net Payable',
      chkSlipHint: 'Scan QR to transfer, then attach slip below (JPG/PNG/WEBP, max 5MB).',
      btnSubmitCheckout: 'Submit Enrollment & Payment Slip',
      notifModalTitle: 'Notifications & Academy Notices',
      iosGuideTitle: 'For iPhone / iPad (iOS 16.4+):',
      iosGuideBody: '1. Tap Share in Safari and choose "Add to Home Screen". 2. Open OCA Student from Home Screen and tap Enable Notifications.',
      enableNotifBtn: 'Enable Mobile Push Alerts',
      markAllRead: 'Mark All as Read',
      rcQrHint: 'QR for textbook pickup verification',
      pwaModalTitle: 'Install OCA Student App (PWA)',
      pwaPcTitle: 'Desktop (Chrome / Edge):',
      pwaPcBody: 'Click the Install App icon on the right side of the browser Address Bar, then click "Install".',
      pwaIosTitle: 'iPhone / iPad (Safari):',
      pwaIosBody: 'Tap Share at the bottom, choose "Add to Home Screen", then tap Add.',
      pwaAndroidTitle: 'Android (Chrome):',
      pwaAndroidBody: 'Tap the 3-dot menu at top-right and choose "Install app".',
      termPrefix: 'Term',
      coursesUnit: 'courses',
      enrollBtn: '+ Select Course',
      buyBookBtn: 'Buy Textbook',
      recommendedBadge: 'Recommended',
      learnedBadge: 'Completed',
      cartDrawerTitle: 'Course Cart',
      cartGrandTotal: 'Total Amount',
      pathwayTitle: 'Your Learning Pathway',
      pathwayStarterTitle: 'Recommended Starter Courses',
      pathwayCompletedLbl: 'Latest Course',
      pathwayNextLbl: 'Recommended Next Step',
      pathwayEnrollNow: 'Enroll Next Course',
      homeNextStepLbl: 'Recommended Next Step',
      pushStatusConnected: 'Mobile Push Connected (This Device)',
      pushStatusDisconnected: 'Push Not Connected Yet — Tap below to enable',
      pushStatusUnsupported: 'In-app browser blocks Push (Open in Chrome / Safari)',
      pushApkConnected: 'Android App (APK) Notifications Enabled',
      pushApkDisconnected: 'App Notification Permission Off — Tap below to allow',
      installPwaBtn: 'Install App (PWA)',
      currentCourseBadge: 'Current Active Course',
    pastTermBadge: 'Recent Past Term',
      lecturerLbl: 'Lecturer',
      termPeriodLbl: 'Term Period',
      noSlipPending: 'No pending slips',
      slipPendingCount: 'Pending slips:',
      itemsUnit: 'items',
      noScheduleMsg: 'No current course found. Please select a course in Courses & Payment.',
      noReceiptsMsg: 'No receipt records yet.',
      noNotifsMsg: 'No notifications or announcements yet.',
      btnDownloadCard: 'Save Card (PNG)',
      btnDownloadReceipt: 'Save Receipt (PNG)',
      btnPrintReceiptA5: 'Print Receipt (A5)',
      errSaveFailed: 'Could not save changes. Please try again.',
      profDupId: 'This Citizen ID / Passport number already exists in the system.',
      extTabRegister: 'New Registration',
      extTabStatus: 'Check Status / Resubmit Slip',
      extStatusRefLbl: 'Application Reference (e.g. HSKEXT-700001)',
      extStatusVerifyLbl: 'Registered Phone or ID / Passport No.',
      extStatusCheckBtn: 'Check Status',
      regIdCardHint: 'Please attach a copy of your ID card or passport to verify identity before submitting.',
      btnCardReplace: 'Replace Card (Damaged / Lost)',
      profIdCardTitle: 'ID Card / Passport Copy',
      profIdCardMissing: 'Not attached',
      btnViewIdCard: 'View ID Copy',
      profIdCardHint: 'Supports JPG/PNG/WEBP up to 5 MB (stored privately under PDPA security).',
      extHskDuration: 'Chinese Study Duration *',
      extHskDurPlaceholder: '-- Select duration --',
      extHskDurLt6m: 'Less than 6 months',
      extHskDur6m1y: '6 months - 1 year',
      extHskDur12y: '1 - 2 years',
      extHskDur23y: '2 - 3 years',
      extHskDurGt3y: 'More than 3 years',
      extHskDurSelf: 'Self-study',
      rcPayeeLbl: 'Received by:',
      rcFinanceDept: 'OCA Finance Dept.',
      rcPayeeSign: '(Finance Officer Signature)',
      rcManagerLbl: 'Manager: ....................................',
      rcManagerSign: '(Authorized Signature)',
      btnStudentManual: 'User Guide',
      btnGuestEnablePush: 'Enable Notice Alerts on This Device',
      manualModalTitle: 'OCA Student Portal Guide',
      manualModalSub: 'Step-by-step instructions from login to receipts and student ID card',
      toggleThemeTitle: 'Toggle Dark/Light Mode',
      feeTuition: 'Tuition Fee',
      feeBooks: 'Textbook Fee',
      feeExam: 'Exam Registration Fee',
      feeReg: 'Registration Fee (New Student)',
      feeOther: 'Other Fees',
      feeLatePenalty: 'Late Registration Penalty',
      feeShipping: 'Textbook Shipping Fee',
      feeDiscount: 'Eligible Discount',
      errNoImage: 'Please select an image file.',
      errImageType: 'Only JPG, PNG, or WEBP images are supported.',
      errImageSize: 'File size must not exceed 5 MB.',
      idleLogoutToast: 'Signed out automatically due to 30 minutes of inactivity.',
      lockoutWaitPrefix: 'Too many failed attempts. Please wait',
      lockoutWaitSuffix: 'seconds before trying again.',
      errSidNotFound: 'Student ID not found.',
      errRegServiceUnavailable: 'Registration service is temporarily unavailable. Please try again.',
      errRateLimited: 'Too many attempts. Please wait 1 minute and try again.',
      errAccountSuspended: 'This student account is suspended or inactive. Please contact the Academy.',
      errDobMismatch: 'Incorrect date of birth (enter 8 digits, e.g. 15052540).',
      errLegacyDefault: 'For accounts without a registered birth date, enter default code 123456.',
      lockoutReached: '5 failed attempts reached. Locked temporarily for 60 seconds.',
      errBadDob: 'Please enter a valid date of birth (e.g. 15052540 or 15/05/2540).',
      errDupCid1: 'This Citizen ID / Passport is already registered (Student ID:',
      errDupCid2: '). Please sign in with your existing Student ID.',
      regSuccessSid: 'Registration successful! Your Student ID is',
      errAccountMissing: 'Student account not found.',
      errDupSlip: 'Duplicate or invalid payment slip detected.',
      errAlreadyEnrolledTerm: 'You are already enrolled in this course for the current term.',
      slipRejectedTitle: 'Payment Slip Rejected',
      slipRejectedResubmitBtn: 'Select Course & Re-submit Slip',
      slipSubmitSuccess: 'Enrollment & payment slip submitted successfully.',
      slipSubmitFail: 'Submission failed:',
      photoSaveSuccess: 'Profile photo saved successfully.',
      photoSaveFail: 'Failed to save photo:',
      profSaveSuccess: 'Profile updated successfully.',
      profSaveFail: 'Failed to save profile:',
      rcIssuedToast: 'Receipt issued #',
      notifUnsupported: 'Notifications are not supported in this browser.',
      notifDenied: 'Notification permission was denied.',
      notifActiveBody: 'Notifications enabled successfully.',
      notifEnabledToast: 'Mobile push alerts enabled.',
      pwaInstalling: 'Installing OCA Student App...',
      pwaPreparing: 'Preparing automatic app install prompt...',
      pwaInstalled: 'OCA Student App installed successfully.',
      imgGenNotReady: 'Image export engine is not ready. Please try again.',
      imgSaveSuccess: 'Image saved successfully.',
      imgSaveFail: 'Failed to save image:',
      delivPickupShort: 'Self-pickup',
      fldPassport: 'Passport No.',
      fldIdCardCopy: 'National ID / Passport Copy (Required)',
      fldEthnicity: 'Ethnicity',
      fldAge: 'Age (Auto)',
      fldEmergRelation: 'Emergency Relation',
      fldLangLevel: 'Chinese Proficiency Level',
      fldNotes: 'Student Profile Notes (Optional)',
      phNotes: 'Additional notes about the student (if any)...',
      langLvlSelect: '-- Select Current Level --',
      langLvlNone: 'Complete Beginner (From Zero)',
      langLvlPinyin: 'Basic Pinyin & Simple Vocabulary',
      langLvlHsk12: 'Equivalent to HSK 1 - 2',
      langLvlHsk34: 'Equivalent to HSK 3 - 4',
      langLvlHsk5: 'Equivalent to HSK 5 or Above',
      ageYearsUnit: 'yrs',
      mobTabHome: 'Home',
      mobTabEnroll: 'Register',
      mobTabCard: 'ID Card',
      mobTabSchedule: 'History',
      mobTabFinance: 'Receipts',
      mobTabProfile: 'Profile',
      btnReceiptQr: 'Receipt & Book QR',
      btnTrackParcel: 'Track Parcel',
      btnSwitchAccount: 'Switch Account',
      familySwitcherTitle: 'Switch Family Student Account',
      familySwitcherEmpty: 'No saved accounts on this device yet.',
      familyAddAnother: 'Sign in with another ID',
      pdpaConsentLabel: 'I consent to Oriental Culture Academy (OCA) collecting and processing my personal data and photo for enrollment, student ID issuance, and receipts under PDPA. *',
      errPdpaRequired: 'Please check the PDPA consent box before submitting registration.',
      btnLookupSid: 'Find Student ID',
      lookupModalTitle: 'Check Student ID',
      lookupSub: 'Search in one box by Full Name, Citizen ID, Passport No., or Phone Number.',
      lookupSingleLbl: 'Full Name / Citizen ID / Passport No. / Phone Number',
      lookupSinglePh: 'Enter Full Name, Citizen ID, Passport No., or Phone Number',
      btnSearchSid: 'Search Student ID',
      lookupNeedInput: 'Please enter at least 3 characters (or 6 digits for ID/Phone).',
      btnAddCart: 'Add to Cart',
      btnInCart: 'In Cart',
      btnClearCart: 'Clear Cart',
      btnCheckoutCart: 'Checkout Cart',
      btnCopyBank: 'Copy Bank Details',
      bankCopiedToast: 'Bank details copied to clipboard',
      errCategoryLocked: 'This course category is temporarily locked by staff.',
      errMagicBytes: 'Invalid or corrupted image file signature (use valid JPG, PNG, or WEBP).',
      cartEmptyToast: 'Please add at least 1 course to the cart.',
      secRegDoc: '1. Identity Document',
      secRegPersonal: '2. Personal Information',
      secRegAddress: '3. Current Address (Receipt & Textbook Delivery)',
      secRegContact: '4. Contact & Emergency Contact',
      secRegCorporate: '5. Corporate Billing Info (Optional — Company Sponsored)',
      fldIdType: 'Document Type',
      idTypeCitizen: 'Thai National ID (13 Digits)',
      idTypePassport: 'Foreign Passport',
      fldFullNameEn: 'Full Name (English)',
      fldGender: 'Gender',
      genderUnspecified: 'Unspecified',
      genderMale: 'Male',
      genderFemale: 'Female',
      genderOther: 'Other',
      fldHouseNo: 'House No.',
      fldMoo: 'Moo',
      fldVillage: 'Village / Building',
      fldSoi: 'Soi / Lane',
      fldRoad: 'Road',
      fldProvince: 'Province',
      fldDistrict: 'District / Amphoe',
      fldSubdistrict: 'Subdistrict / Tambon',
      fldZipcode: 'Postal Code (Auto)',
      fldCompanyName: 'Company / Legal Entity Name',
      fldCompanyBranch: 'Branch (Head Office / Branch No.)',
      fldCompanyTaxId: '13-Digit Corporate Tax ID',
      fldCompanyAddress: 'Registered Office Address',
      errBadTaxId: 'Corporate Tax ID must be exactly 13 digits.',
      rcClaimHeader: 'Textbook & Materials Claim (One-Time Claim)',
      rcClaimRule1: 'Present this QR Code at OCA counter to reveal & claim eligible textbooks/materials.',
      rcClaimRule2: '(Exact eligible textbook items appear on Staff terminal upon official QR verification only.)',
      rcClaimRule3: 'Valid for 1-time scan via OCA internal camera only (external QR apps are not supported).',
      loginSecNotice: 'Security Policy: Sessions auto-sign out on inactivity and clear credentials across all tabs upon logout.',
      errPendingSlipExists: 'You already have a payment slip awaiting staff approval. Please wait before submitting another.',
      errEnrollClosed: 'Online enrollment is currently closed outside the scheduled window.',
      errDupPassport: 'This Passport No. is already registered (Student ID:',
      lookupRateLimit: 'Too many lookup attempts. Please wait a moment.',
      lookupNotFound: 'No matching student record found.',
      lookupUseSidBtn: 'Use This ID to Sign In',
      campusAddress: '64/28 Rong Muang Rd., Soi 1, Pathum Wan, Bangkok 10330',
      prefixMr: 'Mr.',
      prefixMiss: 'Ms.',
      prefixMrs: 'Mrs.',
      prefixMaster: 'Master',
      prefixMissChild: 'Miss',
      prefixOther: 'Other',
      optSelectProvince: '-- Select Province --',
      optSelectDistrict: '-- Select District --',
      offlineErr: 'Unable to connect to authentication service. Please try again.',
      errNeedSlip: 'Please attach the balance transfer slip image.',
      errImgType: 'Only JPG / PNG / WebP image files are supported.',
      errDuplicateSlip: 'This payment slip has already been used. Please upload a new slip.',
      errTopupSubmitFailed: 'Unable to submit top-up slip.',
      btnCloseModal: 'Close',
      btnDialogCancel: 'Cancel',
      btnDialogConfirm: 'Confirm',
      pwaInstallTitle: 'Install OCA Student App',
      pwaInstallSub: 'Download the app package (.apk) or install via Google Chrome',
      pwaInstallChromeBtn: 'Open in Google Chrome to Install',
      pwaInstallGotIt: 'Got It',
      topupTitle: 'Transfer Balance & Attach Slip',
      topupSub: 'Please transfer the remaining balance to the academy account and attach the 2nd slip for receipt issuance.',
      topupAmountLbl: 'Remaining Balance Due:',
      topupFileLbl: 'Attach Balance Transfer Slip (JPG/PNG) *',
      topupSubmitBtn: 'Submit Balance Slip',
      shipStatusShipped: 'Shipped',
      shipStatusPending: 'Pending Dispatch',
      btnCopyTracking: 'Copy',
      toastCopiedTracking: 'Tracking number copied: ',
      lblTrackingPrefix: 'Tracking: ',
      optSelectSubdistrict: '-- Select Sub-district --',
      badgeOptional: 'Optional',
      phFullNameEn: 'First Last (English)',
      phDob: 'DD/MM/YYYY (e.g. 15/05/1997)',
      profIdLockedNotice: 'Identity fields are locked for security — please contact OCA staff to update.',
      secProfCorporate: 'Corporate Billing Info (Company Sponsored)',
      lblStatus: 'Status',
      btnOpenCam: 'Open Camera',
      btnSnapPhoto: 'Take Photo',
      btnFlipCam: 'Flip Camera',
      btnCloseCam: 'Close Camera',
      camNotSupported: 'Live camera is not supported in this browser.',
      camDenied: 'Camera access denied. Please allow camera permission or upload an image file.',
      regPhotoReady: 'Ready to take or upload a portrait photo',
      regSuccessTitle: 'Registration Successful!',
      regSuccessSidLbl: 'Your Student ID is',
      btnCopySid: 'Copy ID',
      sidCopiedToast: 'Student ID copied to clipboard',
      regSuccessHint: 'Please save this 7-digit Student ID to sign in together with your 8-digit birth date.',
      btnAckRegSuccess: 'Acknowledge & Continue to Courses',
      dlgConfirm: 'Confirm',
      dlgCancel: 'Cancel',
      dlgAck: 'Acknowledge',
      logoutConfirmTitle: 'Confirm Sign Out',
      logoutConfirmMsg: 'Are you sure you want to sign out of the Student Portal?',
      logoutConfirmBtn: 'Sign Out',
      slipSubmitModalTitle: 'Payment Slip Submitted',
      slipSubmitModalMsg: 'Please wait for staff verification. You can track the status in the Finance tab.',
      slipRejectModalTitle: 'Payment Slip Rejected',
      slipRejectModalResubmit: 'Resubmit Slip',
      profIncompleteTitle: 'Please complete the missing profile fields:',
      profIncompleteBtn: 'Complete Profile Now',
      profLockedHint: 'Saved critical fields are locked automatically — please contact staff to update them later.',
      profCompanyLockHint: 'Company name and 13-digit Tax ID lock after saving; branch and office address remain editable.',
      errSinglePhoneOnly: 'Please enter only 1 primary phone number (put emergency phone in the Emergency Phone field).',
      errBadCitizenId: 'Please enter a valid 13-digit Citizen ID or Passport number.',
      cidValidLive: 'Valid Thai Citizen ID format',
      cidInvalidLive: 'Invalid Citizen ID (please enter a real 13-digit Thai ID or 0-prefix special ID)',
      passValidLive: 'Valid Passport number format',
      passInvalidLive: 'Passport number must be 6–20 letters/digits',
      profReviewTitle: 'Review Critical Fields Before Locking',
      profReviewWarn: 'These fields will lock immediately after saving. Future changes require staff assistance.',
      profReviewConfirmBtn: 'Confirm & Save',
      profReviewBackBtn: 'Review Again',
      noticeValidRange: 'Display Period',
      noticeOpenLink: 'Open Link',
      noticeDownloadDoc: 'Download Attachment',
      rcPaperTitle: 'Oriental Culture Academy',
      rcPaperSub: 'DIGITAL RECEIPT COPY (Reference Only)',
      rcColItem: 'Description',
      rcColAmount: 'Amount (THB)',
      rcPaymentMethod: 'Payment Method',
      rcDeliveryStatus: 'Textbook Delivery',
      rcTotalLabel: 'Grand Total',
      qrOneTimeNote: 'One-Time QR • Valid for 1-time textbook pickup only',
      qrClaimedStamp: 'TEXTBOOK ALREADY CLAIMED',
      qrVoidedStamp: 'RECEIPT VOIDED',
      qrShippingNoCounter: 'Parcel Delivery Order (Counter QR disabled to prevent duplicate claim)',
      qrNoBookRequired: 'No counter textbook pickup required for this receipt',
      qrNoTokenBlocked: 'Verification token unavailable (Please contact Academy staff)',
      profUploadPhotoHint: 'Click to upload profile photo',
      extHskTitle: 'HSK / YCT Exam Registration (External)',
      extHskSub: 'For external (non-OCA) exam applicants only',
      draftRestored: 'Draft data restored from this device',
      btnClearDraft: 'Clear Draft',
      extHskStep1: '1. Select HSK / YCT Exam Round (Same fee as OCA students) *',
      extHskNameTh: 'Full Name (Thai) *',
      extHskNameEn: 'Full Name (English) *',
      extHskIdNo: 'Citizen ID / Passport No. *',
      extHskDob: 'Date of Birth (YYYY-MM-DD) *',
      extHskNationality: 'Nationality *',
      extHskEmail: 'Email *',
      extHskPhone: 'Phone Number *',
      extHskDuration: 'Chinese Study Duration *',
      extHskDurPlaceholder: '-- Select duration --',
      extHskDurLt6m: 'Less than 6 months',
      extHskDur6m1y: '6 months - 1 year',
      extHskDur12y: '1 - 2 years',
      extHskDur23y: '2 - 3 years',
      extHskDurGt3y: 'More than 3 years',
      extHskDurSelf: 'Self-study',
      extHskIdCardLbl: 'Attach Citizen ID / Passport Copy (Required) *',
      extHskIdCardHint: 'Required before submitting your application',
      extHskPhotoLbl: 'Attach Applicant Portrait Photo (Required) *',
      extHskPhotoHint: 'Plain / white / blue background required before submission',
      extHskNetTotal: 'Net Total:',
      extHskSlipLbl: 'Attach Original Transfer Slip (Clear Bank QR) *',
      extHskSlipHint: 'Automatic duplicate slip check (1 person : 1 slip : 1 receipt)',
      extHskBtnSubmit: 'Submit HSK / YCT Application',
      addrDetailPh: 'House No., Moo, Soi, Road, Sub-district, District, Province, Postal Code...',
      toastRegPartialUpload: 'Registered ({sid}), but failed to upload {files} — please re-upload in Profile',
      toastOfflineCached: 'Unable to sync latest data temporarily. Showing saved data.',
      toastAttachCardSlip: 'Please attach the replacement ID card transfer slip',
      toastLoginBeforeReq: 'Please sign in before submitting a request',
      toastCardReqSent: 'Replacement card request submitted. Waiting for staff verification.'
    },
    zh: {
      hdrSub: '東方文化書院学员在线门户（在线报名 • 课表 • 电子学生证）',
      installPwa: '安装应用',
      installPwaFull: '安装 OCA Student 应用',
      logout: '退出登录',
      notifBellTitle: '通知与书院公告',
      noticeBoardTitle: '书院公告栏',
      noticePersonalBadge: '专属通知',
      noticeNewestFirst: '按最新时间排序',
      backWelcome: '返回欢迎页',
      loginTitle: '学员登录',
      loginSub: '老学员专用：续费选课、查看课表、电子学生证',
      loginSid: '学号（7位数字）',
      loginSecret: '密码（8位出生日期 如 15052540 或 123456）',
      phSid: '例如 6950001',
      phSecret: '15052540 或 123456',
      togglePassTitle: '显示/隐藏密码',
      legacyHint: '尚未登记出生日期的老学员：请输入 123456 登录后完善出生日期。',
      btnLogin: '登录学员系统',
      rememberLoginLbl: '记住学号和密码',
      newOrDivider: '尚未拥有OCA学号？',
      btnNewReg: '新学员注册',
    btnExternalHsk: 'HSK / YCT 考试报名（校外人员）',
      pwaInstallGuideTitle: '手机安装应用指南 (Android / iOS)',
      pwaInstallGuideAndroid: 'Android (Chrome)：点击右上角 ⋮ →“安装应用”。若系统提示安全扫描，请选择“不扫描”或“继续安装”。',
      pwaInstallGuideIos: 'iOS (Safari)：请使用 Safari 打开（若从 LINE 打开，请先点击“在 Safari 中打开”）→ 分享 →“添加到主屏幕”。',
      regTitle: '新学员在线注册',
      regSub: '注册成功后系统将自动带您进入选课页面',
      backLogin: '返回登录页',
      fldPrefix: '称谓',
      fldFullName: '姓名 *',
      phFullName: '请输入真实姓名',
      fldDob: '出生日期（日/月/年）*',
      fldCitizen: '身份证号 / 护照号 *',
      phCitizen: '13位身份证或护照号',
      fldPhone: '联系电话 *',
      fldLine: 'LINE ID',
      fldEmail: '电子邮箱',
      fldNationality: '国籍',
      fldAddrSearch: '泰国地址自动补全（邮编 / 街道 / 区县）',
      phAddrSearch: '输入邮编如 10330 或区县名称...',
      fldAddress: '教材邮寄地址',
      fldEmergName: '紧急联系人',
      fldEmergPhone: '紧急联系电话',
      btnRegSubmit: '确认注册并前往选课',
      menuBtn: '菜单',
      tabHome: '首页',
      tabEnroll: '报名与上传水单',
      tabCard: '电子学生证',
      tabSchedule: '学籍与课表查询',
      tabFinance: '收据与物流',
      tabProfile: '个人资料与AI证件照',
      legacyBanner: '您正在使用初始密码 123456 登录，请前往个人资料设置真实出生日期以确保安全。',
      setupDobNow: '立即设置出生日期',
      homeCourseLbl: '当前课程',
      homeTotalCoursesLbl: '已报名课程数',
      homeTotalCoursesSub: '实时同步自书院正式收据记录',
      homeSlipLbl: '最新凭证状态',
      phCourseSearch: '搜索课程代码或名称...',
      cardSidLbl: '学号',
      flipCardBack: '翻转查看背面',
      flipCardFront: '翻转查看正面',
      cardQrTitle: '教材领取核验二维码',
      cardQrSub: '现场扫码核验上课资格与领取教材（已隐去隐私证件号）',
      schedTitle: '学籍与课表查询',
      termAcademicLbl: '学期',
      regDateLbl: '报名日期',
      schedRoomPending: '待教务安排教室',
      chkShipAddrSave: '保存地址',
      chkShipAddrSaved: '新寄送地址已保存',
      finTitle: '电子收据记录与教材物流状态',
      aiTitle: '个人头像与学生证照片 (AI Studio)',
      aiDesc: '系统使用 AI (RMBG-1.4 / MODNet) 自动抠图并替换为书院标准暗红底色 (#800000)。',
      aiReady: '可上传正面免冠照片',
      aiDone: 'AI 抠图完成',
      btnPickPhoto: '选择新照片',
      btnSavePhoto: '保存头像',
      profEditTitle: '修改个人资料与出生日期',
      btnSaveProf: '保存个人资料',
      chkSched: '选择上课时间',
      chkGroup: '选择班组 / 授课教师',
      chkGroupPlaceholder: '-- 请选择班组与授课教师 --',
      chkGroupWaitAssign: '其他班组',
      chkGroupRequiredErr: '提交转账凭证前请先选择班组与授课教师',
      chkGroupPrevHint: '曾就读班组',
      chkGroupPrefix: '班组',
      chkGroupTeacherPrefix: '教师：',
      chkGroupRoomPrefix: '教室',
      chkGroupNoMapHint: '该时段尚未配置班组，审核通过后将由教务老师为您安排班组与教室。',
      chkShipAddrTitle: '教材寄送地址',
      chkShipAddrMissing: '尚未填写寄送地址，请填写完整地址（至少 10 个字符）。',
      chkShipAddrEdit: '修改',
      chkShipAddrGoProfile: '前往资料页',
      errNeedShippingAddress: '提交凭证前，请先填写完整的教材寄送地址（至少 10 个字符）。',
      errCartOneTuitionOnly: '每次结算仅限报名 1 门课程，以确保上课时间与班组准确无误（可同时加入教材或考试项目）。',
      statusDroppedBadge: '已休学',
      droppedBannerTitle: '当前状态：已休学（暂停就读）',
      droppedBannerDesc: '您此前的课程已暂停。如需在新学期复学，请联系教务老师办理恢复学籍。',
      schedGroupWait: '待教务分配班组',
      seatLeftPrefix: '剩余',
      seatLowPrefix: '名额紧张，剩',
      seatFullTxt: '已满额',
      seatUnit: '席',
      chkMode: '上课方式',
      chkDelivery: '教材领取方式',
      delivPickup: '书院自取（免费）',
      delivShip: '快递邮寄',
      chkTotal: '应付总额',
      chkSlipHint: '请扫码转账并在下方上传转账凭证（仅限 JPG/PNG/WEBP，最大 5MB）',
      btnSubmitCheckout: '确认提交报名与转账凭证',
      notifModalTitle: '消息通知与书院公告',
      iosGuideTitle: 'iPhone / iPad (iOS 16.4+) 指引：',
      iosGuideBody: '1. 点击 Safari 底部“分享”按钮并选择“添加到主屏幕”。2. 从桌面打开 OCA Student 后点击开启通知。',
      enableNotifBtn: '开启手机消息提醒',
      markAllRead: '全部标为已读',
      rcQrHint: '现场领取教材核验二维码',
      pwaModalTitle: '安装 OCA Student 应用 (PWA)',
      pwaPcTitle: '电脑端 (Chrome / Edge)：',
      pwaPcBody: '点击浏览器地址栏右侧的“安装应用”图标，然后点击“安装”。',
      pwaIosTitle: 'iPhone / iPad (Safari)：',
      pwaIosBody: '点击底部“分享”按钮，选择“添加到主屏幕”，然后点击“添加”。',
      pwaAndroidTitle: 'Android (Chrome)：',
      pwaAndroidBody: '点击右上角“⋮”菜单，选择“安装应用”。',
      termPrefix: '学期',
      coursesUnit: '门课程',
      enrollBtn: '+ 选择课程',
      buyBookBtn: '购买教材',
      recommendedBadge: '为您推荐',
      learnedBadge: '已修课程',
      cartDrawerTitle: '选课购物车',
      cartGrandTotal: '总计金额',
      pathwayTitle: '您的后续进阶学习路径',
      pathwayStarterTitle: '为您推荐的入门课程',
      pathwayCompletedLbl: '最近课程',
      pathwayNextLbl: '推荐下一步',
      pathwayEnrollNow: '立即报名下一级',
      homeNextStepLbl: '推荐下一步课程',
      pushStatusConnected: '已连接手机推送通知（当前设备）',
      pushStatusDisconnected: '尚未开启手机通知 — 点击下方按钮开启',
      pushStatusUnsupported: '当前内置浏览器不支持推送（请用 Chrome / Safari 打开）',
      pushApkConnected: '已连接 Android 应用 (APK) 通知',
      pushApkDisconnected: '尚未开启应用通知权限 — 点击下方按钮允许',
      installPwaBtn: '安装应用 (PWA)',
      currentCourseBadge: '本学期在读课程',
    pastTermBadge: '最近已完成学期',
      lecturerLbl: '授课教师',
      termPeriodLbl: '学期时间',
      noSlipPending: '暂无待审核凭证',
      slipPendingCount: '待审核凭证：',
      itemsUnit: '条',
      noScheduleMsg: '暂无当前课程信息，请前往“选课与缴费”报名课程。',
      noReceiptsMsg: '暂无收据记录',
      noNotifsMsg: '暂无通知或公告',
      btnDownloadCard: '保存学生证 (PNG)',
      btnDownloadReceipt: '保存收据 (PNG)',
      btnPrintReceiptA5: '打印收据 (A5)',
      errSaveFailed: '保存失败，请稍后重试。',
      profDupId: '该身份证号或护照号已存在于系统中。',
      extTabRegister: '新报名',
      extTabStatus: '查询状态 / 重传凭证',
      extStatusRefLbl: '报名参考号（如 HSKEXT-700001）',
      extStatusVerifyLbl: '报名手机号或身份证/护照号',
      extStatusCheckBtn: '查询状态',
      regIdCardHint: '提交报名之前请先上传身份证或护照复印件以核实身份。',
      btnCardReplace: '补办学生证（损坏 / 遗失）',
      profIdCardTitle: '身份证 / 护照复印件',
      profIdCardMissing: '尚未上传',
      btnViewIdCard: '查看证件照',
      profIdCardHint: '支持 JPG/PNG/WEBP，不超过 5 MB（按 PDPA 标准加密私密存储）。',
      extHskDuration: '学习中文时长 *',
      extHskDurPlaceholder: '-- 请选择学习时长 --',
      extHskDurLt6m: '少于 6 个月',
      extHskDur6m1y: '6 个月 - 1 年',
      extHskDur12y: '1 - 2 年',
      extHskDur23y: '2 - 3 年',
      extHskDurGt3y: '3 年以上',
      extHskDurSelf: '自学',
      rcPayeeLbl: '收款人：',
      rcFinanceDept: 'OCA 财务部',
      rcPayeeSign: '（财务人员签字）',
      rcManagerLbl: '主管 / Manager：....................................',
      rcManagerSign: '（授权签字）',
      btnStudentManual: '使用指南',
      btnGuestEnablePush: '在此设备上开启公告通知',
      manualModalTitle: 'OCA 学生端使用指南',
      manualModalSub: '从登录到查看收据与学生证的分步操作说明',
      toggleThemeTitle: '切换深色/浅色模式',
      feeTuition: '课程学费',
      feeBooks: '教材费',
      feeExam: '考试报名费',
      feeReg: '新生注册费',
      feeOther: '其他费用',
      feeLatePenalty: '逾期注册滞纳金',
      feeShipping: '教材邮寄费',
      feeDiscount: '优惠减免',
      errNoImage: '请选择图片文件',
      errImageType: '仅支持 JPG、PNG 或 WEBP 格式图片',
      errImageSize: '文件大小不能超过 5 MB',
      idleLogoutToast: '由于超过30分钟未操作，系统已自动退出登录',
      lockoutWaitPrefix: '密码错误次数过多，请等待',
      lockoutWaitSuffix: '秒后再试',
      errSidNotFound: '未在系统中找到该学号',
      errRegServiceUnavailable: '注册服务暂时不可用，请稍后再试',
      errRateLimited: '尝试次数过多，请等待 1 分钟后再试',
      errAccountSuspended: '该学员账户已被停用或冻结，请联系书院',
      errDobMismatch: '出生日期不正确（请输入8位数字 如 15052540）',
      errLegacyDefault: '尚未登记出生日期的学员，请输入初始密码 123456',
      lockoutReached: '连续输错5次，系统已暂时锁定60秒',
      errBadDob: '请输入正确的出生日期（如 15052540 或 15/05/2540）',
      errDupCid1: '该身份证号/护照号已注册（学号：',
      errDupCid2: '），请使用原学号登录',
      regSuccessSid: '注册成功！您的学号为',
      errAccountMissing: '未在系统中找到学员账户信息',
      errDupSlip: '检测到重复或无效的转账凭证',
      errAlreadyEnrolledTerm: '您本学期已报名并缴费该课程',
      slipRejectedTitle: '转账凭证未通过审核',
      slipRejectedResubmitBtn: '重新选课并上传凭证',
      slipSubmitSuccess: '报名与转账凭证提交成功',
      slipSubmitFail: '凭证提交失败：',
      photoSaveSuccess: '头像保存成功',
      photoSaveFail: '头像保存失败：',
      profSaveSuccess: '个人资料保存成功',
      profSaveFail: '保存失败：',
      rcIssuedToast: '已开具电子收据 #',
      notifUnsupported: '当前浏览器不支持消息通知',
      notifDenied: '未授予消息通知权限',
      notifActiveBody: '已成功开启消息提醒',
      notifEnabledToast: '已开启手机消息通知',
      pwaInstalling: '正在安装 OCA Student 应用...',
      pwaPreparing: '正在准备自动安装窗口...',
      pwaInstalled: 'OCA Student 应用安装成功',
      imgGenNotReady: '图片生成组件尚未就绪，请重试',
      imgSaveSuccess: '图片保存成功',
      imgSaveFail: '图片保存失败：',
      delivPickupShort: '书院自取',
      fldPassport: '护照号 (Passport No.)',
      fldIdCardCopy: '上传身份证 / 护照复印件（必填）',
      fldEthnicity: '民族 / 族裔',
      fldAge: '年龄（自动计算）',
      fldEmergRelation: '紧急联系人关系',
      fldLangLevel: '汉语基础水平',
      fldNotes: '学员档案备注（选填）',
      phNotes: '如有其他补充信息请填写...',
      langLvlSelect: '-- 请选择汉语基础水平 --',
      langLvlNone: '零基础（从头开始学习）',
      langLvlPinyin: '掌握基本拼音与常用词汇',
      langLvlHsk12: '相当于 HSK 1 - 2 级',
      langLvlHsk34: '相当于 HSK 3 - 4 级',
      langLvlHsk5: '相当于 HSK 5 级及以上',
      ageYearsUnit: '岁',
      mobTabHome: '首页',
      mobTabEnroll: '报名',
      mobTabCard: '学生证',
      mobTabSchedule: '学籍',
      mobTabFinance: '收据',
      mobTabProfile: '资料',
      btnReceiptQr: '收据与领书二维码',
      btnTrackParcel: '追踪包裹',
      btnSwitchAccount: '切换账号',
      familySwitcherTitle: '切换家庭学生账号',
      familySwitcherEmpty: '此设备暂无已保存账号',
      familyAddAnother: '使用其他学号登录',
      pdpaConsentLabel: '本人同意東方文化書院 (OCA) 依據 PDPA 隱私法規收集並處理個人資料及照片，用於課程報名、學生證與收據開立。*',
      errPdpaRequired: '请先勾选 PDPA 个人资料保护同意书后再提交注册。',
      btnLookupSid: '查询学号',
      lookupModalTitle: '查询学号',
      lookupSub: '单一搜索框查询学号（支持姓名、身份证号、护照号或手机号）',
      lookupSingleLbl: '姓名 / 身份证号 / 护照号 / 手机号',
      lookupSinglePh: '输入姓名、身份证号、护照号或手机号',
      btnSearchSid: '查询学号',
      lookupNeedInput: '请输入至少 3 个字符（证件号/手机号至少 6 位）',
      btnAddCart: '加入购物车',
      btnInCart: '已在购物车',
      btnClearCart: '清空购物车',
      btnCheckoutCart: '结算购物车',
      btnCopyBank: '复制收款账户',
      bankCopiedToast: '已复制收款账户信息',
      errCategoryLocked: '该课程分类已被教务暂时锁定报名',
      errMagicBytes: '图片文件签名无效，请上传真实的 JPG/PNG/WEBP 图片',
      cartEmptyToast: '请至少选择 1 门课程加入购物车',
      secRegDoc: '1. 身份证明文件',
      secRegPersonal: '2. 学员个人信息',
      secRegAddress: '3. 现居地址（收据与教材邮寄）',
      secRegContact: '4. 联系方式与紧急联系人',
      secRegCorporate: '5. 公司/法人开票信息（选填 — 仅限公司赞助学费）',
      fldIdType: '证件类型',
      idTypeCitizen: '泰国身份证（13位）',
      idTypePassport: '外籍护照 (Passport)',
      fldFullNameEn: '英文全名',
      fldGender: '性别',
      genderUnspecified: '未指定',
      genderMale: '男 (Male)',
      genderFemale: '女 (Female)',
      genderOther: '其他',
      fldHouseNo: '门牌号',
      fldMoo: '村组 (Moo)',
      fldVillage: '小区/大厦',
      fldSoi: '巷 (Soi)',
      fldRoad: '路 (Road)',
      fldProvince: '府/省 (Province)',
      fldDistrict: '县/区 (District)',
      fldSubdistrict: '镇/区 (Subdistrict)',
      fldZipcode: '邮政编码（自动）',
      fldCompanyName: '公司全称 / 法人名称',
      fldCompanyBranch: '分支机构（总部 / 分部）',
      fldCompanyTaxId: '13位公司税号',
      fldCompanyAddress: '公司开票注册地址',
      errBadTaxId: '公司税号必须为13位数字',
      rcClaimHeader: '教材与教具领取凭证（单次核销）',
      rcClaimRule1: '请于书院现场出示此二维码，经系统核验后显示并领取教材与教具。',
      rcClaimRule2: '（具体教材清单仅在书院工作人员扫码核销时于终端显示）',
      rcClaimRule3: '仅限书院内部相机单次核销有效（不支持第三方外部扫码应用）',
      loginSecNotice: '安全策略：长时间无操作将自动退出登录，退出时自动清除所有标签页登录凭证。',
      errPendingSlipExists: '您已有一笔待审核的转账凭证，请等待财务审核后再提交新订单。',
      errEnrollClosed: '当前不在书院开放网上报名时间范围内。',
      errDupPassport: '该护照号已注册（学号：',
      lookupRateLimit: '查询次数过多，请稍后再试',
      lookupNotFound: '未找到匹配的学员记录',
      lookupUseSidBtn: '使用此学号登录',
      campusAddress: '曼谷巴吞旺区荣芒路1巷 64/28 邮编 10330',
      prefixMr: '先生',
      prefixMiss: '小姐',
      prefixMrs: '女士',
      prefixMaster: '男童',
      prefixMissChild: '女童',
      prefixOther: '其他',
      optSelectProvince: '-- 请选择府/省 --',
      optSelectDistrict: '-- 请选择区/县 --',
      offlineErr: '无法连接身份验证服务器，请稍后再试',
      errNeedSlip: '请上传补款转账水单图片',
      errImgType: '仅支持 JPG / PNG / WebP 格式图片',
      errDuplicateSlip: '该转账水单已被使用，请上传新的补款水单',
      errTopupSubmitFailed: '无法提交补款水单，请稍后再试',
      btnCloseModal: '关闭窗口',
      btnDialogCancel: '取消',
      btnDialogConfirm: '确定',
      pwaInstallTitle: '安装 OCA Student 应用',
      pwaInstallSub: '请选择下载安装包 (.apk) 或通过 Google Chrome 安装',
      pwaInstallChromeBtn: '在 Google Chrome 中打开并安装',
      pwaInstallGotIt: '我知道了',
      topupTitle: '补转差额并上传水单',
      topupSub: '请将差额款项转入书院账户并上传第 2 张水单以便开具收据',
      topupAmountLbl: '需补款金额：',
      topupFileLbl: '上传补款转账水单 (JPG/PNG) *',
      topupSubmitBtn: '提交补款水单',
      shipStatusShipped: '已寄出',
      shipStatusPending: '待寄出',
      btnCopyTracking: '复制',
      toastCopiedTracking: '已复制快递单号：',
      lblTrackingPrefix: '快递单号：',
      optSelectSubdistrict: '-- 请选择分区/镇 --',
      badgeOptional: '选填',
      phFullNameEn: '英文姓名 (First Last)',
      phDob: '日/月/年 (如 15/05/1997)',
      profIdLockedNotice: '身份验证信息已安全锁定 — 如需修改请联系书院工作人员。',
      secProfCorporate: '公司/法人开票信息（仅限公司赞助学费）',
      lblStatus: '状态',
      btnOpenCam: '开启摄像头',
      btnSnapPhoto: '拍照',
      btnFlipCam: '切换镜头',
      btnCloseCam: '关闭摄像头',
      camNotSupported: '当前浏览器不支持实时摄像头',
      camDenied: '无法访问摄像头，请授予权限或直接上传照片',
      regPhotoReady: '可现场拍照或上传正面免冠照片',
      regSuccessTitle: '新学员注册成功！',
      regSuccessSidLbl: '您的学号为',
      btnCopySid: '复制学号',
      sidCopiedToast: '已复制学号',
      regSuccessHint: '请妥善保存此7位学号，用于搭配8位出生日期登录系统。',
      btnAckRegSuccess: '已知晓并前往选课页面',
      dlgConfirm: '确认',
      dlgCancel: '取消',
      dlgAck: '已知晓',
      logoutConfirmTitle: '确认退出登录',
      logoutConfirmMsg: '您确定要退出学员系统吗？',
      logoutConfirmBtn: '退出登录',
      slipSubmitModalTitle: '转账凭证已提交',
      slipSubmitModalMsg: '请等待工作人员审核并开具收据（可在财务页查看进度）。',
      slipRejectModalTitle: '转账凭证未通过审核',
      slipRejectModalResubmit: '重新提交凭证',
      profIncompleteTitle: '请补充完善以下缺失的个人资料：',
      profIncompleteBtn: '立即补充资料',
      profLockedHint: '重要资料保存后将自动锁定 — 如需修改请联系工作人员。',
      profCompanyLockHint: '公司名称和13位税号保存后将锁定，分公司及办公地址可自行修改。',
      errSinglePhoneOnly: '主联系电话栏仅限填写1个号码（紧急联系电话请填在紧急联系人栏）。',
      errBadCitizenId: '请填写有效的13位身份证号或护照号码。',
      cidValidLive: '身份证号格式校验通过',
      cidInvalidLive: '身份证号无效（请核对真实的13位号码，含0开头特殊证件）',
      passValidLive: '护照号码格式正确',
      passInvalidLive: '请输入6至20位字母或数字组成的护照号码',
      profReviewTitle: '保存并锁定前请核对重要信息',
      profReviewWarn: '以上信息保存后将立即锁定，后续修改需联系工作人员处理。',
      profReviewConfirmBtn: '确认无误并保存',
      profReviewBackBtn: '返回核对',
      noticeValidRange: '公告有效期',
      noticeOpenLink: '打开附件链接',
      noticeDownloadDoc: '下载附件文档',
      rcPaperTitle: '東方文化書院 (Oriental Culture Academy)',
      rcPaperSub: '电子收据副本（仅供参考）',
      rcColItem: '收费项目',
      rcColAmount: '金额 (泰铢)',
      rcPaymentMethod: '支付方式',
      rcDeliveryStatus: '教材领取/物流',
      rcTotalLabel: '实付总额',
      qrOneTimeNote: '一次性核销二维码 • 仅限现场领取教材使用1次',
      qrClaimedStamp: '教材已领取 (CLAIMED)',
      qrVoidedStamp: '收据已作废 (VOIDED)',
      qrShippingNoCounter: '快递邮寄订单（已关闭现场核销码以防重复领取）',
      qrNoBookRequired: '此收据无需现场领取教材',
      qrNoTokenBlocked: '未检测到有效核销令牌（请联系教务人员）',
      profUploadPhotoHint: '点击上传个人证件照',
      extHskTitle: 'HSK / YCT 考试报名（校外考生）',
      extHskSub: '仅限非本校学员的校外考生报名使用',
      draftRestored: '已恢复本机保存的未提交草稿',
      btnClearDraft: '清除草稿',
      extHskStep1: '1. 选择 HSK / YCT 考试场次（与本校学员同价）*',
      extHskNameTh: '姓名（泰文）*',
      extHskNameEn: '姓名（英文）*',
      extHskIdNo: '身份证号 / 护照号 *',
      extHskDob: '出生日期（YYYY-MM-DD）*',
      extHskNationality: '国籍 *',
      extHskEmail: '电子邮箱 *',
      extHskPhone: '联系电话 *',
      extHskDuration: '学习中文时长 *',
      extHskDurPlaceholder: '-- 请选择学习时长 --',
      extHskDurLt6m: '少于 6 个月',
      extHskDur6m1y: '6 个月 - 1 年',
      extHskDur12y: '1 - 2 年',
      extHskDur23y: '2 - 3 年',
      extHskDurGt3y: '3 年以上',
      extHskDurSelf: '自学',
      extHskIdCardLbl: '上传身份证 / 护照复印件（必填）*',
      extHskIdCardHint: '提交报名前必须上传身份证或护照复印件',
      extHskPhotoLbl: '上传准考证正面免冠证件照（必填）*',
      extHskPhotoHint: '提交报名前必须上传纯色/白底/蓝底正面照',
      extHskNetTotal: '应付总额：',
      extHskSlipLbl: '上传原始转账水单（需含清晰银行二维码）*',
      extHskSlipHint: '系统自动防重校验（1 人 : 1 水单 : 1 收据）',
      extHskBtnSubmit: '确认提交 HSK / YCT 报名表',
      addrDetailPh: '门牌号、巷、街道、分区、区、府、邮编...',
      toastRegPartialUpload: '注册成功（{sid}），但 {files} 上传失败，请前往个人资料页重新上传',
      toastOfflineCached: '暂时无法同步最新数据，当前显示已保存内容',
      toastAttachCardSlip: '请上传补办学生证的转账水单',
      toastLoginBeforeReq: '请先登录后再提交申请',
      toastCardReqSent: '补办学生证申请已提交，等待教务核验水单'
    }
  };

  function t(key) {
    const dict = I18N[_currentLang] || I18N.th;
    return dict[key] || I18N.th[key] || key;
  }

  function esc(v) {
    if (global.OcaSharedUtils && typeof global.OcaSharedUtils.escapeHtml === 'function') {
      return global.OcaSharedUtils.escapeHtml(v);
    }
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeStudentPrefix(raw) {
    const p = String(raw || '').trim();
    if (!p) return '';
    if (p === 'น.ส.' || p === 'น.ส') return 'นางสาว';
    if (p === 'ด.ช' || p === 'เด็กชาย') return 'ด.ช.';
    if (p === 'ด.ญ' || p === 'เด็กหญิง') return 'ด.ญ.';
    const low = p.toLowerCase();
    if (low === 'mr.' || low === 'mr') return 'Mr.';
    if (low === 'mrs.' || low === 'mrs') return 'Mrs.';
    if (low === 'ms.' || low === 'ms') return 'Ms.';
    if (low === 'miss' || low === 'miss.') return 'Miss';
    return p;
  }

  function splitStudentPrefixAndName(rawPrefix, rawFullName) {
    let prefix = normalizeStudentPrefix(rawPrefix);
    let full = String(rawFullName || '').trim();
    if (!full) return { prefix, fullName: '' };
    const rules = [
      { re: /^นางสาว\s*/i, val: 'นางสาว' },
      { re: /^(?:เด็กชาย|ด\.ช\.|ด\.ช)\s*/i, val: 'ด.ช.' },
      { re: /^(?:เด็กหญิง|ด\.ญ\.|ด\.ญ)\s*/i, val: 'ด.ญ.' },
      { re: /^(?:น\.ส\.|น\.ส)\s*/i, val: 'นางสาว' },
      { re: /^(?:Mrs\.|Mrs(?=\s))\s*/i, val: 'Mrs.' },
      { re: /^Miss\s+/i, val: 'Miss' },
      { re: /^(?:Mr\.|Mr(?=\s))\s*/i, val: 'Mr.' },
      { re: /^(?:Ms\.|Ms(?=\s))\s*/i, val: 'Ms.' },
      { re: /^นาย\s+/i, val: 'นาย' },
      { re: /^นาง\s+/i, val: 'นาง' },
      { re: /^ดร\.\s*/i, val: 'ดร.' },
      { re: /^พระ\s+/i, val: 'พระ' }
    ];
    for (const r of rules) {
      if (r.re.test(full)) {
        const stripped = full.replace(r.re, '').trim();
        if (stripped) {
          if (!prefix) prefix = r.val;
          full = stripped;
        }
        break;
      }
    }
    return { prefix, fullName: full };
  }

  function splitDualPhoneNumbers(rawPhone, rawEmerg) {
    const p = String(rawPhone || '').trim();
    const e = String(rawEmerg || '').trim();
    if (!p) return { primary: '', emergency: e };
    const matches = p.match(/\+?\d[\d\-]{6,14}/g) || [];
    const cleanNums = matches.map(m => m.replace(/[^\d+]/g, '')).filter(m => m.replace(/\D/g, '').length >= 8);
    if (cleanNums.length >= 2) {
      return { primary: cleanNums[0], emergency: e || cleanNums[1] };
    }
    return { primary: p, emergency: e };
  }

  function formatStudentDisplayName(st) {
    if (!st) return '-';
    const prefix = String(st.prefix || '').trim();
    const full = String(st.full_name || '').trim();
    if (!full) return prefix || String(st.student_id || '-');
    if (!prefix) return full;
    if (full.startsWith(prefix)) return full;
    const known = ['นาย', 'นางสาว', 'นาง', 'น.ส.', 'ด.ช.', 'ด.ญ.', 'เด็กชาย', 'เด็กหญิง', 'Mr.', 'Mrs.', 'Ms.', 'Miss'];
    if (known.some((p) => full.toLowerCase().startsWith(p.toLowerCase()))) return full;
    return prefix + ' ' + full;
  }

  const DEFAULT_STUDENT_AVATAR = 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20160%20200%22%3E%3Crect%20width%3D%22160%22%20height%3D%22200%22%20fill%3D%22%23F1F5F9%22%2F%3E%3Ccircle%20cx%3D%2280%22%20cy%3D%2274%22%20r%3D%2232%22%20fill%3D%22%23CBD5E1%22%2F%3E%3Cpath%20d%3D%22M24%20188c0-34%2025-56%2056-56s56%2022%2056%2056%22%20fill%3D%22%23CBD5E1%22%2F%3E%3C%2Fsvg%3E';

  function resolveStudentPhotoUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return DEFAULT_STUDENT_AVATAR;
    if (s.startsWith('data:image/') || s.startsWith('./') || s.startsWith('/')) return s;
    const g1 = s.match(/drive\.google\.com\/file\/d\/([^/]+)/i);
    if (g1 && g1[1]) return 'https://lh3.googleusercontent.com/d/' + g1[1];
    const g2 = s.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([^&]+)/i);
    if (g2 && g2[1]) return 'https://lh3.googleusercontent.com/d/' + g2[1];
    if (s.startsWith('http://') || s.startsWith('https://')) return s;
    const cleanPath = s.replace(/^\/+/, '').replace(/^student-photos\//i, '');
    if (_sb && _sb.storage) {
      const pub = _sb.storage.from('student-photos').getPublicUrl(cleanPath);
      if (pub && pub.data && pub.data.publicUrl) return pub.data.publicUrl;
    }
    return s;
  }

  async function resolveStudentPhotoBySidAsync(sid) {
    const cleanSid = String(sid || '').trim();
    if (!cleanSid || !_sb || !_sb.storage) return '';
    try {
      for (const prefix of ['photos', '']) {
        try {
          const { data, error } = await _sb.storage.from('student-photos').list(prefix, { search: cleanSid, limit: 15 });
          if (error || !Array.isArray(data) || !data.length) continue;
          const imgFiles = data
            .filter(f => f && f.name && f.name.includes(cleanSid) && /\.(jpe?g|png|webp)$/i.test(f.name))
            .sort((a, b) => String(b.updated_at || b.created_at || b.name).localeCompare(String(a.updated_at || a.created_at || a.name)));
          if (imgFiles.length) {
            const fullPath = prefix ? `${prefix}/${imgFiles[0].name}` : imgFiles[0].name;
            const pub = _sb.storage.from('student-photos').getPublicUrl(fullPath);
            if (pub && pub.data && pub.data.publicUrl) return pub.data.publicUrl;
          }
        } catch (_) {}
      }
      return '';
    } catch (_) {
      return '';
    }
  }

  async function verifyImageMagicBytes(file) {
    if (!file || typeof file.slice !== 'function') return false;
    try {
      const buf = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      if (buf.length < 4) return false;
      const isJpeg = buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF;
      const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47;
      const isWebp = buf.length >= 12 &&
        buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
        buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50;
      return isJpeg || isPng || isWebp;
    } catch (_) {
      return false;
    }
  }

  function validateImageFile(file) {
    if (!file) return t('errNoImage');
    const fName = String(file.name || '').toLowerCase();
    const fType = String(file.type || '').toLowerCase();
    if (/\.hei[cf]$/.test(fName) || fType.includes('heic') || fType.includes('heif')) {
      const lang = String(_currentLang || 'th').toLowerCase();
      if (lang === 'en') return 'iPhone .HEIC format is not supported. Please take a screenshot or convert to JPG/PNG.';
      if (lang === 'zh') return '暂不支持 iPhone .HEIC 格式，请截图或转换为 JPG/PNG 后再上传。';
      return 'ไฟล์ .HEIC จาก iPhone ยังไม่รองรับ กรุณาแคปหน้าจอหรือบันทึกเป็น JPG/PNG แล้วลองใหม่';
    }
    if (file.type && !ALLOWED_MIME.includes(fType)) {
      return t('errImageType');
    }
    if (Number(file.size || 0) > MAX_UPLOAD_BYTES) {
      return t('errImageSize');
    }
    return '';
  }

  function showToast(msg) {
    const el = document.getElementById('stToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('st-hidden');
    clearTimeout(el._t);
    clearTimeout(el._ht);
    requestAnimationFrame(() => el.classList.add('st-toast-show'));
    el._t = setTimeout(() => {
      el.classList.remove('st-toast-show');
      el._ht = setTimeout(() => el.classList.add('st-hidden'), 260);
    }, 3800);
  }

  let _activeStudentDialogConfirm = null;

  function closeStudentDialog(fromBackdrop) {
    const modal = document.getElementById('modalStudentHybridDialog');
    if (!modal || modal.classList.contains('st-hidden')) return;
    if (fromBackdrop && modal.getAttribute('data-mode') === 'confirm') return;
    modal.classList.add('st-hidden');
    _activeStudentDialogConfirm = null;
  }

  function showStudentDialog(opts) {
    const o = opts || {};
    const modal = document.getElementById('modalStudentHybridDialog');
    const titleEl = document.getElementById('lblStudentDialogTitle');
    const msgEl = document.getElementById('lblStudentDialogMsg');
    const cancelBtn = document.getElementById('btnStudentDialogCancel');
    const confirmBtn = document.getElementById('btnStudentDialogConfirm');
    if (!modal || !titleEl || !msgEl || !confirmBtn) {
      if (o.message) showToast(o.message);
      return;
    }
    const mode = o.mode === 'confirm' ? 'confirm' : 'alert';
    const tone = o.tone || 'info';
    modal.setAttribute('data-mode', mode);
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    titleEl.style.color = tone === 'danger' ? '#DC2626' : (tone === 'success' ? '#10B981' : (isDark ? '#FAF8F5' : '#0F3D2E'));
    titleEl.textContent = String(o.title || '');
    msgEl.textContent = String(o.message || '');
    if (cancelBtn) {
      if (mode === 'confirm') {
        cancelBtn.textContent = String(o.cancelText || t('dlgCancel'));
        cancelBtn.classList.remove('st-hidden');
      } else {
        cancelBtn.classList.add('st-hidden');
      }
    }
    confirmBtn.textContent = String(o.confirmText || (mode === 'confirm' ? t('dlgConfirm') : t('dlgAck')));
    confirmBtn.className = 'st-oca-btn-primary';
    if (tone === 'danger') {
      confirmBtn.style.background = '#DC2626';
      confirmBtn.style.borderColor = '#DC2626';
      confirmBtn.style.color = '#FFFFFF';
    } else if (tone === 'success') {
      confirmBtn.style.background = '#10B981';
      confirmBtn.style.borderColor = '#10B981';
      confirmBtn.style.color = '#022C22';
    } else {
      confirmBtn.style.background = '';
      confirmBtn.style.borderColor = '';
      confirmBtn.style.color = '';
    }
    _activeStudentDialogConfirm = typeof o.onConfirm === 'function' ? o.onConfirm : null;
    confirmBtn.onclick = () => {
      const fn = _activeStudentDialogConfirm;
      closeStudentDialog(false);
      if (fn) fn();
    };
    modal.classList.remove('st-hidden');
  }

  function requestLogout() {
    showStudentDialog({
      mode: 'confirm',
      tone: 'danger',
      title: t('logoutConfirmTitle'),
      message: t('logoutConfirmMsg'),
      confirmText: t('logoutConfirmBtn'),
      cancelText: t('dlgCancel'),
      onConfirm: () => logout(false)
    });
  }

  async function logStudentAudit(action, details, status, overrideSid, overrideName) {
    if (!_sb || !_sb.auth || typeof _sb.auth.getSession !== 'function') return;
    try {
      const { data: sessData } = await _sb.auth.getSession();
      if (!sessData || !sessData.session || !sessData.session.access_token) return;
      const sid = String(overrideSid || (_student && _student.student_id) || 'GUEST').slice(0, 60);
      const name = String(overrideName || (_student && formatStudentDisplayName(_student)) || sid).slice(0, 80);
      const { error } = await _sb.from('security_audit_logs').insert([{
        action: String(action || 'STUDENT_ACTION').slice(0, 60),
        username: sid,
        full_name: name,
        role: 'STUDENT',
        device_id: 'STUDENT_WEBAPP',
        device_info: String(navigator.userAgent || '').slice(0, 140),
        details: String(details || '').slice(0, 240),
        status: String(status || 'SUCCESS').slice(0, 24),
        created_at: new Date().toISOString()
      }]);
      if (error) console.warn('[StudentAudit]', error.message || error);
    } catch (_) {}
  }

  async function notifyStaffBackgroundPush(category, title, body) {
    try {
      if (!_sb || !_sb.functions || typeof _sb.functions.invoke !== 'function') return;
      const { error } = await _sb.functions.invoke('send-staff-push', {
        body: {
          category: String(category || 'slip'),
          title: String(title || 'แจ้งเตือน OCA Staff').slice(0, 100),
          body: String(body || '').slice(0, 180)
        }
      });
      if (error) console.warn('[StaffPush] invoke warning:', error.message || error);
    } catch (pushEx) {
      console.warn('[StaffPush] exception:', pushEx && pushEx.message ? pushEx.message : pushEx);
    }
  }

  function normalizeDobIso(raw) {
    if (global.OcaSharedUtils && typeof global.OcaSharedUtils.normalizeDobToIso === 'function') {
      return global.OcaSharedUtils.normalizeDobToIso(raw);
    }
    const clean = String(raw || '').trim();
    if (!clean) return '';
    let y = 0, m = 0, d = 0;
    const m8 = clean.match(/^(\d{2})(\d{2})(\d{4})$/);
    const m1 = clean.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    const m2 = clean.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (m8) {
      d = Number(m8[1]); m = Number(m8[2]); y = Number(m8[3]);
    } else if (m1) {
      y = Number(m1[1]); m = Number(m1[2]); d = Number(m1[3]);
    } else if (m2) {
      d = Number(m2[1]); m = Number(m2[2]); y = Number(m2[3]);
    } else {
      return '';
    }
    if (y >= 2400) y -= 543;
    if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900) return '';
    return String(y).padStart(4, '0') + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }

  function formatIsoToThaiDob(iso) {
    const norm = normalizeDobIso(iso);
    if (!norm) return '';
    const [y, m, d] = norm.split('-').map(Number);
    return String(d).padStart(2, '0') + '/' + String(m).padStart(2, '0') + '/' + String(y + 543);
  }

  function calcAgeFromDobInput(val) {
    const iso = normalizeDobIso(val);
    if (!iso) return '';
    const parts = iso.split('-').map(Number);
    if (parts.length !== 3) return '';
    const today = new Date();
    let age = today.getFullYear() - parts[0];
    const mDiff = (today.getMonth() + 1) - parts[1];
    if (mDiff < 0 || (mDiff === 0 && today.getDate() < parts[2])) age--;
    if (age < 0 || age > 120) return '';
    return `${age} ${t('ageYearsUnit')}`;
  }

  function updateAgeDisplay(mode) {
    const dobId = mode === 'reg' ? 'regDob' : 'profDob';
    const ageId = mode === 'reg' ? 'regAge' : 'profAge';
    const dobEl = document.getElementById(dobId);
    const ageEl = document.getElementById(ageId);
    if (dobEl && ageEl) ageEl.value = calcAgeFromDobInput(dobEl.value);
  }

  function toggleLoginSecret() {
    const inp = document.getElementById('inpLoginSecret');
    const icon = document.getElementById('iconLoginSecretEye');
    if (!inp) return;
    const toText = inp.type === 'password';
    inp.type = toText ? 'text' : 'password';
    if (icon) icon.className = toText ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
  }

  function applyI18nToNode(root) {
    if (!root || _isApplyingI18n) return;
    _isApplyingI18n = true;
    try {
      const scope = root.querySelectorAll ? root : document;
      scope.querySelectorAll('[data-i18n]').forEach((el) => {
        if (el.closest('[data-i18n-locked="true"]')) return;
        const k = el.getAttribute('data-i18n');
        const val = t(k);
        if (val && el.textContent !== val) el.textContent = val;
      });
      scope.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
        const k = el.getAttribute('data-i18n-placeholder');
        const val = t(k);
        if (val && el.getAttribute('placeholder') !== val) el.setAttribute('placeholder', val);
      });
      scope.querySelectorAll('[data-i18n-title]').forEach((el) => {
        const k = el.getAttribute('data-i18n-title');
        const val = t(k);
        if (val) {
          if (el.getAttribute('title') !== val) el.setAttribute('title', val);
          if (el.hasAttribute('aria-label') && el.getAttribute('aria-label') !== val) el.setAttribute('aria-label', val);
        }
      });
    } finally {
      _isApplyingI18n = false;
    }
  }

  function syncActiveTermBadge() {
    const termEl = document.getElementById('lblLoginActiveTerm');
    if (termEl && _activeTermCache) {
      termEl.textContent = `${t('termPrefix')} ${_activeTermCache.term}/${_activeTermCache.yearBE}`;
      termEl.style.visibility = 'visible';
    }
  }

  function updateStudentNavBadges() {
    const setNavBadge = (id, text, tone) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.remove('st-nav-badge--danger', 'st-nav-badge--warn', 'st-nav-badge--ok');
      if (!text) {
        el.textContent = '';
        el.classList.add('st-hidden');
        return;
      }
      el.textContent = text;
      el.classList.add(`st-nav-badge--${tone || 'warn'}`);
      el.classList.remove('st-hidden');
    };
    if (!_student) {
      setNavBadge('badgeStNavFinance', '', 'warn');
      setNavBadge('badgeStNavProfile', '', 'warn');
      setNavBadge('badgeStNavCard', '', 'warn');
      try { if (typeof navigator !== 'undefined' && typeof navigator.clearAppBadge === 'function') navigator.clearAppBadge().catch(() => {}); } catch (_) {}
      return;
    }
    const hasShortfall = Boolean(_pendingShortfall && Number(_pendingShortfall.amount || 0) > 0);
    if (hasActiveSlipRejection() || hasShortfall) {
      setNavBadge('badgeStNavFinance', '!', 'danger');
    } else {
      const pendCnt = Array.isArray(_pendingSlips) ? _pendingSlips.length : 0;
      const claimCnt = Array.isArray(_receipts)
        ? _receipts.filter(r => {
            if (!r) return false;
            const cs = String(r.claim_status || '').trim().toUpperCase();
            if (cs !== 'PENDING') return false;
            const rt = String(r.receipt_type || '').trim().toLowerCase();
            if (rt === 'exam' || rt === 'hsk' || rt === 'yct') return false;
            const iName = String(r.item_name || '').trim();
            const iCode = String(r.item_code || '').trim().toUpperCase();
            if ((iCode === 'CARD' || iName.includes('บัตรนักศึกษา')) && !iName.includes('คอร์ส') && !iName.includes('หลักสูตร') && rt !== 'tuition' && rt !== 'book' && rt !== 'textbook') return false;
            return true;
          }).length
        : 0;
      const finTotal = pendCnt + claimCnt;
      setNavBadge('badgeStNavFinance', finTotal > 0 ? String(finTotal) : '', 'warn');
    }
    let missingCnt = 0;
    if (_needsDobSetup || !String(_student.birth_date || _student.dob || '').trim()) missingCnt++;
    if (!String(_student.citizen_id || _student.passport_no || '').trim()) missingCnt++;
    if (!_hasIdCardCopy) missingCnt++;
    if (!String(_student.ethnicity || '').trim()) missingCnt++;
    if (!String(_student.nationality || '').trim()) missingCnt++;
    if (!String(_student.email || '').trim()) missingCnt++;
    if (!String(_student.emergency_name || '').trim()) missingCnt++;
    if (!splitDualPhoneNumbers(_student.phone_number, _student.emergency_phone).emergency) missingCnt++;
    setNavBadge('badgeStNavProfile', missingCnt > 0 ? String(missingCnt) : '', 'warn');
    const hasUid = Boolean(String(_student.smart_card_uid || '').trim());
    const isPrinted = String(_student.notes || '').includes('[CARD_PRINTED');
    if (!hasUid && isPrinted) setNavBadge('badgeStNavCard', 'OK', 'ok');
    else if (!String(_student.photo_url || '').trim()) setNavBadge('badgeStNavCard', '!', 'warn');
    else setNavBadge('badgeStNavCard', '', 'warn');
    try {
      if (typeof navigator !== 'undefined') {
        const finAlert = (hasActiveSlipRejection() || hasShortfall) ? 1 : ((Array.isArray(_pendingSlips) ? _pendingSlips.length : 0));
        const badgeTotal = finAlert + (missingCnt > 0 ? 1 : 0);
        if (badgeTotal > 0 && typeof navigator.setAppBadge === 'function') navigator.setAppBadge(badgeTotal).catch(() => {});
        else if (typeof navigator.clearAppBadge === 'function') navigator.clearAppBadge().catch(() => {});
      }
    } catch (_) {}
  }

  function syncHomePendingBadge() {
    const pendEl = document.getElementById('lblHomePending');
    if (pendEl) {
      pendEl.textContent = _pendingSlips.length > 0
        ? `${t('slipPendingCount')} ${_pendingSlips.length} ${t('itemsUnit')}`
        : t('noSlipPending');
    }
    updateStudentNavBadges();
  }

  function setLang(lang) {
    _currentLang = I18N[lang] ? lang : 'th';
    global._currentSystemLang = _currentLang;
    localStorage.setItem(LANG_KEY, _currentLang);
    document.documentElement.lang = _currentLang;
    document.querySelectorAll('.st-lang-btn').forEach(b => b.classList.toggle('active', b.dataset.lang === _currentLang));
    applyI18nToNode(document);
    syncActiveTermBadge();
    const flipLbl = document.getElementById('lblFlipCardBtn');
    if (flipLbl) flipLbl.textContent = t(_isCardFlipped ? 'flipCardFront' : 'flipCardBack');
    renderNoticeCards();
    if (global.OcaExternalExam && typeof global.OcaExternalExam.onLangChange === 'function') {
      try { global.OcaExternalExam.onLangChange(_currentLang); } catch (_) {}
    }
    const cardRepModal = document.getElementById('modalStudentCardReplace');
    if (cardRepModal && cardRepModal.style.display === 'flex' && global.OcaStudentPortal && typeof global.OcaStudentPortal.openCardReplaceModal === 'function') {
      try { global.OcaStudentPortal.openCardReplaceModal(); } catch (_) {}
    }
    const manualModal = document.getElementById('modalStudentManual');
    if (manualModal && !manualModal.classList.contains('st-hidden') && typeof renderStudentManualContent === 'function') {
      renderStudentManualContent(_currentLang);
    }
    if (_student) {
      renderHeaderAndProfile();
      renderStudentCoursePathway();
      syncHomePendingBadge();
      renderEnrollCategories();
      renderCoursesGrid();
      renderCartBar();
      renderScheduleTab();
      renderFinanceTab();
      renderNotifModalList();
      refreshPushStatusUi();
    }
    const pwaGuideEl = document.getElementById('modalStudentPwaGuide');
    if (pwaGuideEl && !pwaGuideEl.classList.contains('st-hidden') && typeof renderPwaGuideModal === 'function') {
      renderPwaGuideModal();
    }
    const chkModalEl = document.getElementById('modalStudentCheckout');
    if (chkModalEl && !chkModalEl.classList.contains('st-hidden') && typeof recalcCheckout === 'function') {
      recalcCheckout();
    }
  }

  function initRealtimeI18nObserver() {
    if (typeof MutationObserver !== 'function' || !document.body) return;
    let rafId = 0;
    const obs = new MutationObserver((mutations) => {
      if (_isApplyingI18n) return;
      if ((_currentLang || 'th') === 'th') return;
      const addedRoots = [];
      for (const m of mutations) {
        if (m.type === 'childList' && m.addedNodes && m.addedNodes.length > 0) {
          for (const n of m.addedNodes) {
            if (n && n.nodeType === 1) addedRoots.push(n);
          }
        }
      }
      if (addedRoots.length === 0) return;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const roots = addedRoots.slice(0, 40);
        for (const r of roots) {
          if (r && r.isConnected) applyI18nToNode(r);
        }
      });
    });
    obs.observe(document.body, { childList: true, subtree: true });
    if (_studentAuthSyncChannel) {
      _studentAuthSyncChannel.onmessage = (ev) => {
        if (ev && ev.data && ev.data.type === 'LOGOUT' && _student) {
          logout(true);
        }
      };
    }
    global.addEventListener('storage', (ev) => {
      if (ev.key === LANG_KEY && ev.newValue && ev.newValue !== _currentLang) {
        setLang(ev.newValue);
      }
      if (ev.key === 'oca_student_theme' && ev.newValue) {
        document.documentElement.setAttribute('data-theme', ev.newValue === 'dark' ? 'dark' : 'light');
        syncThemeIcons();
      }
      if (ev.key === 'oca_st_logout_signal' && _student) {
        logout(true);
      }
    });
  }

  /* HOVER-PREVIEW POPOVER ENGINE */
  function getPopoverEl() {
    const pop = document.getElementById('ocaStudentHoverPopover');
    if (pop && !pop._bound) {
      pop._bound = true;
      pop.addEventListener('mouseenter', () => {
        if (_hoverHideTimer) { clearTimeout(_hoverHideTimer); _hoverHideTimer = null; }
      });
      pop.addEventListener('mouseleave', (ev) => {
        if (ev && ev.buttons > 0) return;
        scheduleHideHoverPopover();
      });
      global.addEventListener('resize', hideHoverPopoverNow, { passive: true });
      global.addEventListener('scroll', hideHoverPopoverNow, { passive: true });
    }
    return pop;
  }

  function hideHoverPopoverNow() {
    if (_hoverHideTimer) { clearTimeout(_hoverHideTimer); _hoverHideTimer = null; }
    const pop = document.getElementById('ocaStudentHoverPopover');
    if (pop) pop.classList.add('st-hidden');
  }

  function showHoverPopover(triggerEl, html) {
    if (!triggerEl || !html) return;
    if (global.innerWidth < 900 || (global.matchMedia && global.matchMedia('(hover: none)').matches)) {
      hideHoverPopoverNow();
      return;
    }
    if (_hoverHideTimer) { clearTimeout(_hoverHideTimer); _hoverHideTimer = null; }
    const pop = getPopoverEl();
    if (!pop) return;
    pop.innerHTML = html;
    pop.classList.remove('st-hidden');
    const r = triggerEl.getBoundingClientRect();
    const pw = Math.min(420, global.innerWidth - 24);
    let left = r.right + 10;
    if (left + pw > global.innerWidth - 12) left = Math.max(12, r.left - pw - 10);
    if (global.innerWidth < 760) left = Math.max(12, (global.innerWidth - pw) / 2);
    let top = Math.max(12, Math.min(r.top, global.innerHeight - 300));
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }

  function scheduleHideHoverPopover() {
    if (_hoverHideTimer) clearTimeout(_hoverHideTimer);
    _hoverHideTimer = setTimeout(hideHoverPopoverNow, 180);
  }

  function hoverNotice(id, el) {
    const n = _notices.find(x => String(x.id) === String(id));
    if (!n) return;
    const tgts = Array.isArray(n.targetSids) ? n.targetSids : [];
    const currentSid = String((_student && _student.student_id) || '').trim();
    if (tgts.length > 0 && (!currentSid || !tgts.includes(currentSid))) return;
    const dtStr = n.createdMs ? new Date(n.createdMs).toLocaleDateString('th-TH', { day: '2-digit', month: 'long', year: 'numeric' }) : '';
    showHoverPopover(el,
      `<div class="st-accent-text" style="font-size:11px;font-weight:800;margin-bottom:4px;"><i class="fa-solid fa-bullhorn"></i> ${esc(t('noticeBoardTitle'))} • ${esc(dtStr)}</div>` +
      `<div style="font-size:14.5px;font-weight:800;margin-bottom:6px;">${esc(n.title)}</div>` +
      `<div class="st-muted-text" style="font-size:13px;line-height:1.6;white-space:pre-line;">${esc(n.body || '-')}</div>`
    );
  }

  function hoverCourse(courseId, el) {
    const c = _courses.find(x => String(x.id || x.code) === String(courseId));
    if (!c) return;
    showHoverPopover(el,
      `<div class="st-link-accent" style="font-size:12px;font-weight:800;font-family:monospace;">${esc(c.code)} • ${esc(c.level || 'OCA')}</div>` +
      `<div style="font-size:14px;font-weight:800;margin:4px 0 6px 0;">${esc(c.name)}</div>` +
      (c.linked_book ? `<div class="st-muted-text" style="font-size:12.5px;"><i class="fa-solid fa-book"></i> ${esc(c.linked_book)}</div>` : '') +
      `<div class="st-accent-text" style="font-size:15px;font-weight:800;margin-top:6px;">฿${Number(c.price || 0).toLocaleString('en-US')}</div>`
    );
  }

  function formatDeliveryMethodLabel(raw) {
    const s = String(raw || '').trim();
    if (!s || s === 'รับเอง') return t('delivPickupShort');
    if (isStudentShippingDelivery(s)) return t('delivShip');
    return s;
  }

  function hoverReceipt(rcNo, el) {
    const r = _receipts.find(x => String(x.receipt_no) === String(rcNo));
    if (!r) return;
    showHoverPopover(el,
      `<div class="st-accent-text" style="font-size:12px;font-weight:800;">#${esc(r.receipt_no)}</div>` +
      `<div style="font-size:14px;font-weight:800;margin:3px 0;">${esc(r.item_name || r.item_code || '-')}</div>` +
      `<div class="st-muted-text" style="font-size:12.5px;">${esc(r.schedule || r.schedule_info || '-')} • ${esc(r.learning_mode || 'Onsite')}</div>` +
      `<div class="st-muted-text" style="font-size:12.5px;margin-top:4px;">฿${Number(r.grand_total || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} • ${esc(formatDeliveryMethodLabel(r.delivery_method))} (${esc(r.claim_status || 'PENDING')})</div>` +
      (r.tracking_number ? `<div class="st-link-accent" style="font-size:12px;font-weight:700;margin-top:3px;">Tracking: ${esc(r.tracking_number)}</div>` : '')
    );
  }

  /* THAI ADDRESS CASCADING DROPDOWNS + AUTOCOMPLETE (77 PROVINCES DB) */
  let _thaiAddrData = null;

  async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
    if (global.OcaSharedUtils && typeof global.OcaSharedUtils.fetchWithTimeout === 'function') {
      return global.OcaSharedUtils.fetchWithTimeout(url, options, timeoutMs);
    }
    const ctrl = (typeof AbortController === 'function') ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, Math.max(500, Number(timeoutMs) || 8000)) : null;
    try {
      const opts = (ctrl && !options.signal) ? Object.assign({}, options, { signal: ctrl.signal }) : options;
      return await fetch(url, opts);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function loadThaiAddressDb() {
    if (_thaiAddrData) return _thaiAddrData;
    try {
      const res = await fetchWithTimeout('./assets/data/thai_address_compact.json', {}, 8000);
      if (!res.ok) return null;
      _thaiAddrData = await res.json();
      return _thaiAddrData;
    } catch (_) {
      return null;
    }
  }

  function addrIds(mode) {
    const p = mode === 'reg' ? 'reg' : 'prof';
    return {
      house: p + 'AddrHouseNo',
      moo: p + 'AddrMoo',
      village: p + 'AddrVillage',
      soi: p + 'AddrSoi',
      road: p + 'AddrRoad',
      prov: p + 'AddrProvince',
      dist: p + 'AddrDistrict',
      sub: p + 'AddrSubdistrict',
      zip: p + 'AddrZipcode',
      full: p + 'Address'
    };
  }

  async function initThaiAddressDropdowns(mode) {
    const db = await loadThaiAddressDb();
    const ids = addrIds(mode);
    const provSel = document.getElementById(ids.prov);
    if (!db || !provSel) return;
    const prev = provSel.value;
    const provs = Array.isArray(db.provinces) ? db.provinces : [];
    provSel.innerHTML = `<option value="" data-i18n="optSelectProvince">${esc(t('optSelectProvince'))}</option>` +
      provs.map(pr => `<option value="${esc(pr.name)}">${esc(pr.name)}</option>`).join('');
    if (prev) provSel.value = prev;
  }

  async function onAddrProvinceChange(mode) {
    const db = await loadThaiAddressDb();
    const ids = addrIds(mode);
    const provName = document.getElementById(ids.prov)?.value || '';
    const distSel = document.getElementById(ids.dist);
    const subSel = document.getElementById(ids.sub);
    const zipInp = document.getElementById(ids.zip);
    if (distSel) {
      const dists = (db && db.districtsByProv && db.districtsByProv[provName]) || [];
      distSel.innerHTML = `<option value="" data-i18n="optSelectDistrict">${esc(t('optSelectDistrict'))}</option>` +
        dists.map(d => `<option value="${esc(d.name)}" data-id="${esc(d.id)}">${esc(d.name)}</option>`).join('');
    }
    if (subSel) subSel.innerHTML = `<option value="" data-i18n="optSelectSubdistrict">${esc(t('optSelectSubdistrict'))}</option>`;
    if (zipInp) zipInp.value = '';
    composeThaiAddress(mode);
  }

  async function onAddrDistrictChange(mode) {
    const db = await loadThaiAddressDb();
    const ids = addrIds(mode);
    const distSel = document.getElementById(ids.dist);
    const subSel = document.getElementById(ids.sub);
    const zipInp = document.getElementById(ids.zip);
    const distOpt = distSel && distSel.options[distSel.selectedIndex];
    const distId = distOpt ? distOpt.getAttribute('data-id') : '';
    if (subSel) {
      const subs = (db && db.subdistrictsByDist && distId && db.subdistrictsByDist[String(distId)]) || [];
      subSel.innerHTML = `<option value="" data-i18n="optSelectSubdistrict">${esc(t('optSelectSubdistrict'))}</option>` +
        subs.map(s => `<option value="${esc(s.name)}" data-zip="${esc(s.zipCode || '')}">${esc(s.name)}</option>`).join('');
    }
    if (zipInp) zipInp.value = '';
    composeThaiAddress(mode);
  }

  function onAddrSubdistrictChange(mode) {
    const ids = addrIds(mode);
    const subSel = document.getElementById(ids.sub);
    const zipInp = document.getElementById(ids.zip);
    const opt = subSel && subSel.options[subSel.selectedIndex];
    const zip = opt ? (opt.getAttribute('data-zip') || '') : '';
    if (zipInp && zip) zipInp.value = zip;
    composeThaiAddress(mode);
  }

  function composeThaiAddress(mode) {
    const ids = addrIds(mode);
    const house = (document.getElementById(ids.house)?.value || '').trim();
    const moo = (document.getElementById(ids.moo)?.value || '').trim();
    const village = (document.getElementById(ids.village)?.value || '').trim();
    const soi = (document.getElementById(ids.soi)?.value || '').trim();
    const road = (document.getElementById(ids.road)?.value || '').trim();
    const prov = (document.getElementById(ids.prov)?.value || '').trim();
    const dist = (document.getElementById(ids.dist)?.value || '').trim();
    const sub = (document.getElementById(ids.sub)?.value || '').trim();
    const zip = (document.getElementById(ids.zip)?.value || '').trim();
    const isBkk = prov.includes('กรุงเทพ');
    const parts = [
      house,
      moo ? `หมู่ ${moo}` : '',
      village,
      soi ? `ซ.${soi}` : '',
      road ? `ถ.${road}` : '',
      sub ? `${isBkk ? 'แขวง' : 'ต.'}${sub}` : '',
      dist ? `${isBkk ? 'เขต' : 'อ.'}${dist}` : '',
      prov ? (isBkk ? prov : `จ.${prov}`) : '',
      zip
    ].filter(Boolean);
    const fullEl = document.getElementById(ids.full);
    if (fullEl && parts.length) fullEl.value = parts.join(' ');
  }

  function validateStudentIdInput(idType, rawVal) {
    if (String(idType || 'citizen') === 'passport') {
      if (global.OcaSharedUtils && typeof global.OcaSharedUtils.validatePassportNo === 'function') {
        return global.OcaSharedUtils.validatePassportNo(rawVal);
      }
      const c = String(rawVal || '').replace(/\s+/g, '').toUpperCase();
      return /^[A-Z0-9]{6,20}$/.test(c) && !/^([A-Z0-9])\1{5,}$/.test(c);
    }
    const normRaw = String(rawVal || '')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/[๐-๙]/g, (ch) => String(ch.charCodeAt(0) - 0x0E50))
      .replace(/[０-９]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10));
    if (global.OcaSharedUtils && typeof global.OcaSharedUtils.validateThaiCitizenId === 'function') {
      return global.OcaSharedUtils.validateThaiCitizenId(normRaw);
    }
    const d = normRaw.replace(/\D/g, '');
    if (!/^\d{13}$/.test(d) || d.charAt(0) === '9' || /^(\d)\1{11}$/.test(d.slice(0, 12))) return false;
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += parseInt(d.charAt(i), 10) * (13 - i);
    return ((11 - (sum % 11)) % 10) === parseInt(d.charAt(12), 10);
  }

  function onCitizenIdInput(mode) {
    const isReg = mode === 'reg';
    const sel = document.getElementById(isReg ? 'regIdType' : 'profIdType');
    const inp = document.getElementById(isReg ? 'regCitizenId' : 'profCitizenId');
    const fb = document.getElementById(isReg ? 'lblRegCidFeedback' : 'lblProfCidFeedback');
    if (!inp || !fb) return;
    const idType = (sel && sel.value) || 'citizen';
    const raw = String(inp.value || '').trim();
    if (!raw || inp.disabled || inp.readOnly) {
      inp.style.borderColor = '';
      fb.textContent = '';
      fb.classList.add('st-hidden');
      return;
    }
    if (idType === 'passport') {
      const ok = validateStudentIdInput('passport', raw);
      fb.innerHTML = ok ? `<i class="fa-solid fa-circle-check"></i> ${esc(t('passValidLive'))}` : `<i class="fa-solid fa-circle-xmark"></i> ${esc(t('passInvalidLive'))}`;
      fb.style.color = ok ? '#15803D' : '#B91C1C';
      inp.style.borderColor = ok ? '#16A34A' : '#DC2626';
      fb.classList.remove('st-hidden');
      return;
    }
    const normInput = raw
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/[๐-๙]/g, (ch) => String(ch.charCodeAt(0) - 0x0E50))
      .replace(/[０-９]/g, (ch) => String(ch.charCodeAt(0) - 0xFF10));
    const digits = normInput.replace(/\D/g, '');
    if (digits.length < 13) {
      inp.style.borderColor = '';
      fb.textContent = '';
      fb.classList.add('st-hidden');
      return;
    }
    const ok = validateStudentIdInput('citizen', digits);
    fb.innerHTML = ok ? `<i class="fa-solid fa-circle-check"></i> ${esc(t('cidValidLive'))}` : `<i class="fa-solid fa-circle-xmark"></i> ${esc(t('cidInvalidLive'))}`;
    fb.style.color = ok ? '#15803D' : '#B91C1C';
    inp.style.borderColor = ok ? '#16A34A' : '#DC2626';
    fb.classList.remove('st-hidden');
  }

  function onIdTypeChange(mode) {
    const isReg = mode === 'reg';
    const sel = document.getElementById(isReg ? 'regIdType' : 'profIdType');
    const cidInp = document.getElementById(isReg ? 'regCitizenId' : 'profCitizenId');
    if (!sel || !cidInp) return;
    if (sel.value === 'passport') {
      cidInp.maxLength = 20;
      cidInp.placeholder = 'Passport No. (6-20 chars)';
    } else {
      cidInp.maxLength = 17;
      cidInp.placeholder = t('phCitizen');
    }
    onCitizenIdInput(mode);
  }

  function encodeStudentExtNotes(rawNotes, extObj) {
    const cleanText = String(rawNotes || '')
      .replace(/\s*\[EXT:\{[\s\S]*?\}\]\s*/g, '')
      .replace(/\s*\|?\s*EN:\s*[^|\[\n]+/gi, '')
      .replace(/^[\s|]+|[\s|]+$/g, '')
      .replace(/\|\s*\|+/g, '|')
      .trim();
    const cleanExt = {};
    Object.keys(extObj || {}).forEach((k) => {
      const v = String(extObj[k] || '').trim();
      if (v) cleanExt[k] = v;
    });
    const parts = [];
    if (cleanText) parts.push(cleanText);
    if (cleanExt.full_name_en) parts.push('EN: ' + cleanExt.full_name_en);
    if (Object.keys(cleanExt).length) parts.push('[EXT:' + JSON.stringify(cleanExt) + ']');
    return parts.join(' | ');
  }

  function decodeStudentExtNotes(notesStr) {
    const raw = String(notesStr || '');
    let ext = {};
    const mStaff = raw.match(/\[EXT_PROFILE:(\{[\s\S]*?\})\]/);
    if (mStaff && mStaff[1]) {
      try { ext = Object.assign(ext, JSON.parse(mStaff[1]) || {}); } catch (_) {}
    }
    const m = raw.match(/\[EXT:(\{[\s\S]*?\})\]/);
    if (m && m[1]) {
      try { ext = Object.assign(ext, JSON.parse(m[1]) || {}); } catch (_) {}
    }
    if (!ext.full_name_en) {
      const mEn = raw.match(/(?:^|\|\s*)EN:\s*([^|\[\n]+)/i);
      if (mEn && mEn[1]) ext.full_name_en = mEn[1].trim();
    }
    const cleanText = raw
      .replace(/\s*\|?\s*\[EXT:\{[\s\S]*?\}\]\s*/g, '')
      .replace(/\s*\|?\s*\[EXT_PROFILE:\{[\s\S]*?\}\]\s*/g, '')
      .replace(/\s*\|?\s*EN:\s*[^|\[\n]+/gi, '')
      .replace(/^[\s|]+|[\s|]+$/g, '')
      .replace(/\|\s*\|+/g, '|')
      .trim();
    return { cleanText, ext };
  }

  async function ensureThaiAddressIndex() {
    if (_thaiAddrIndex) return _thaiAddrIndex;
    const data = await loadThaiAddressDb();
    if (!data) return [];
    const idx = [];
    const distByProv = data.districtsByProv || {};
    const subByDist = data.subdistrictsByDist || {};
    Object.entries(distByProv).forEach(([provName, dists]) => {
      (dists || []).forEach((dist) => {
        const subs = subByDist[String(dist.id)] || [];
        subs.forEach((sub) => {
          idx.push({
            sub: sub.name,
            dist: dist.name,
            prov: provName,
            zip: String(sub.zipCode || ''),
            label: `ต.${sub.name} อ.${dist.name} จ.${provName} ${sub.zipCode || ''}`
          });
        });
      });
    });
    _thaiAddrIndex = idx;
    return idx;
  }

  async function onAddrSearch(target, query) {
    const boxId = target === 'reg' ? 'boxRegAddrSuggest' : 'boxProfAddrSuggest';
    const box = document.getElementById(boxId);
    if (!box) return;
    const q = String(query || '').trim().toLowerCase();
    if (q.length < 2) {
      box.classList.add('st-hidden');
      box.innerHTML = '';
      return;
    }
    const idx = await ensureThaiAddressIndex();
    const matches = idx.filter((x) => x.zip.startsWith(q) || x.label.toLowerCase().includes(q)).slice(0, 8);
    if (!matches.length) {
      box.classList.add('st-hidden');
      box.innerHTML = '';
      return;
    }
    box.innerHTML = matches.map((m) =>
      `<button type="button" class="oca-addr-opt" onclick="OcaStudentPortal.pickThaiAddress('${target}','${esc(m.label)}')">${esc(m.label)}</button>`
    ).join('');
    box.classList.remove('st-hidden');
  }

  function pickThaiAddress(target, label) {
    const area = document.getElementById(target === 'reg' ? 'regAddress' : 'profAddress');
    const inp = document.getElementById(target === 'reg' ? 'inpRegAddrSearch' : 'inpProfAddrSearch');
    const box = document.getElementById(target === 'reg' ? 'boxRegAddrSuggest' : 'boxProfAddrSuggest');
    if (area) {
      const cur = String(area.value || '').trim();
      area.value = cur ? (cur + ' ' + label) : label;
    }
    if (inp) inp.value = label;
    if (box) box.classList.add('st-hidden');
  }

  /* SECURITY: BRUTE-FORCE LOCKOUT + 30-MIN IDLE TIMEOUT */
  function getLoginGuard() {
    try { return JSON.parse(localStorage.getItem(LOGIN_GUARD_KEY) || '{"fails":0,"lockedUntil":0}'); } catch (_) { return { fails: 0, lockedUntil: 0 }; }
  }

  function setLoginGuard(g) {
    try { localStorage.setItem(LOGIN_GUARD_KEY, JSON.stringify(g)); } catch (_) {}
  }

  function resetIdleTimer() {
    if (_idleTimer) clearTimeout(_idleTimer);
    if (global.OCA_DISABLE_IDLE_AUTO_LOGOUT !== false) return;
    if (!_student) return;
    _idleTimer = setTimeout(() => {
      if (_student) {
        logout();
        showToast(t('idleLogoutToast'));
      }
    }, _idleTimeoutMs || IDLE_TIMEOUT_MS);
  }

  function initIdleMonitor() {
    ['click', 'keydown', 'touchstart', 'mousemove'].forEach((evt) => {
      global.addEventListener(evt, resetIdleTimer, { passive: true });
    });
  }

  function showOnlyView(viewId) {
    if (document.documentElement) {
      document.documentElement.classList.remove('oca-boot-auth', 'oca-boot-register', 'oca-boot-app');
      document.documentElement.classList.add('oca-view-switched');
    }
    ['viewStudentWelcome', 'viewStudentAuth', 'viewStudentRegister', 'viewStudentApp', 'viewExternalHsk'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.classList.toggle('st-hidden', id !== viewId);
        el.style.display = (id === viewId) ? '' : 'none';
      }
    });
    const hdr = document.getElementById('stMainHeader');
    if (hdr) hdr.classList.toggle('st-hidden', viewId === 'viewStudentWelcome' || viewId === 'viewStudentAuth');
    const logoutBtn = document.getElementById('btnStudentLogout');
    if (logoutBtn) logoutBtn.classList.toggle('st-hidden', viewId !== 'viewStudentApp');
    const famBtn = document.getElementById('btnStudentFamilySwitch');
    if (famBtn) famBtn.classList.add('st-hidden');
    const bellBtn = document.getElementById('btnStudentNotifBell');
    if (bellBtn) bellBtn.classList.toggle('st-hidden', viewId !== 'viewStudentApp');
    const mobNav = document.getElementById('stMobileBottomNav');
    if (mobNav) mobNav.classList.toggle('st-hidden', viewId !== 'viewStudentApp');
    if (document.body) document.body.classList.toggle('oca-app-logged-in', viewId === 'viewStudentApp');
    try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (_) { try { window.scrollTo(0, 0); } catch (__) {} }
  }

  function enterLoginFromWelcome() {
    try { sessionStorage.setItem(PREAUTH_VIEW_KEY, 'auth'); } catch (_) {}
    hydrateRememberedLoginFields();
    showOnlyView('viewStudentAuth');
    maybeAutoPromptStudentNotif(true);
  }
  function backToWelcome() {
    document.documentElement.classList.remove('oca-skip-welcome', 'oca-boot-auth', 'oca-boot-register', 'oca-boot-app');
    try { sessionStorage.removeItem(PREAUTH_VIEW_KEY); } catch (_) {}
    showOnlyView('viewStudentWelcome');
  }
  function _idCardLabel() {
    const lang = String(_currentLang || 'th').toLowerCase();
    if (lang === 'en') return 'National ID / Passport Copy';
    if (lang === 'zh') return '身份证/护照复印件';
    return 'สำเนาบัตรประชาชน / พาสปอร์ต';
  }
  function _renderRegIdCardPreview(blob, msg) {
    const prevEl = document.getElementById('imgRegIdCardPreview');
    const stEl = document.getElementById('lblRegIdCardStatus');
    if (prevEl && blob) {
      prevEl.src = URL.createObjectURL(blob);
      prevEl.classList.remove('st-hidden');
    }
    if (stEl) {
      stEl.textContent = msg || (_currentLang === 'en' ? 'ID card copy attached.' : (_currentLang === 'zh' ? '已附加身份证/护照复印件' : 'แนบสำเนาบัตรประชาชนเรียบร้อยแล้ว'));
      stEl.style.color = '#15803D';
    }
  }
  async function onRegIdCardSelected(inp) {
    const f = inp && inp.files && inp.files[0];
    if (!f) return;
    const typeErr = validateImageFile(f);
    if (typeErr) { showToast(typeErr); inp.value = ''; return; }
    _pendingRegIdCard = f;
    _renderRegIdCardPreview(f);
    if (global.OcaIdCardDraft) await global.OcaIdCardDraft.saveMediaBlob('st_reg_idcard', f, { name: f.name || 'idcard.jpg' });
  }
  async function clearRegDraft() {
    _pendingRegIdCard = null;
    if (_stRegDraftCtrl) await _stRegDraftCtrl.clearDraft();
    document.getElementById('boxRegDraftBanner')?.classList.add('st-hidden');
    const prevEl = document.getElementById('imgRegIdCardPreview');
    if (prevEl) { prevEl.src = ''; prevEl.classList.add('st-hidden'); }
    const inp = document.getElementById('inpRegIdCardCopy');
    if (inp) inp.value = '';
    const stEl = document.getElementById('lblRegIdCardStatus');
    if (stEl) {
      stEl.textContent = _currentLang === 'en' ? 'Please attach your ID card copy before submitting.' : (_currentLang === 'zh' ? '请在提交前上传身份证或护照照片' : 'กรุณาแนบภาพสำเนาบัตรประชาชนเพื่อยืนยันตัวตนก่อนกดยืนยันการสมัคร');
      stEl.style.color = '#B45309';
    }
    showToast(_currentLang === 'en' ? 'Draft cleared.' : (_currentLang === 'zh' ? '已清除草稿' : 'ล้างแบบร่างในเครื่องแล้ว'));
  }
  async function refreshIdCardCopyStatus() {
    if (!_sb || !_student || !global.OcaIdCardDraft) return;
    const sid = String(_student.student_id || '').trim();
    if (!sid) return;
    _hasIdCardCopy = await global.OcaIdCardDraft.hasIdCardCopy(_sb, sid);
    const badge = document.getElementById('badgeProfIdCardStatus');
    const viewBtn = document.getElementById('btnViewProfIdCard');
    if (badge) {
      badge.textContent = _hasIdCardCopy
        ? (_currentLang === 'en' ? 'Uploaded' : (_currentLang === 'zh' ? '已上传' : 'แนบแล้ว'))
        : (_currentLang === 'en' ? 'Missing' : (_currentLang === 'zh' ? '未上传' : 'ยังไม่ได้แนบ'));
      badge.style.background = _hasIdCardCopy ? '#DCFCE7' : '#FEE2E2';
      badge.style.color = _hasIdCardCopy ? '#166534' : '#991B1B';
    }
    if (viewBtn) viewBtn.classList.toggle('st-hidden', !_hasIdCardCopy);
    const previewHost = document.getElementById('boxProfIdCardInlinePreview');
    if (previewHost && global.OcaIdCardDraft && typeof global.OcaIdCardDraft.renderInlineIdCardPreview === 'function') {
      global.OcaIdCardDraft.renderInlineIdCardPreview(previewHost, _sb, sid, { canUpload: false, compact: false }).catch(() => {});
    }
    if (typeof renderHeaderAndProfile === 'function') renderHeaderAndProfile({ preserveProfileForm: true });
    if (typeof updateStudentNavBadges === 'function') updateStudentNavBadges();
  }
  async function onProfIdCardSelected(inp) {
    const f = inp && inp.files && inp.files[0];
    if (!f || !_sb || !_student || !global.OcaIdCardDraft) return;
    const typeErr = validateImageFile(f);
    if (typeErr) { showToast(typeErr); inp.value = ''; return; }
    const sid = String(_student.student_id || '').trim();
    try {
      showToast(_currentLang === 'en' ? 'Uploading ID card copy...' : (_currentLang === 'zh' ? '正在上传身份证复印件...' : 'กำลังอัปโหลดสำเนาบัตรประชาชน...'));
      const res = await global.OcaIdCardDraft.uploadIdCardCopy(_sb, f, { studentId: sid, mode: 'auth' });
      await global.OcaIdCardDraft.saveIdCardMetaKey(_sb, sid, res.path);
      _hasIdCardCopy = true;
      await refreshIdCardCopyStatus();
      if (typeof renderHeaderAndProfile === 'function') renderHeaderAndProfile({ preserveProfileForm: true });
      updateStudentNavBadges();
      broadcastToStaffSync('fee_settings', 'UPSERT', { key: 'student_idcard:' + sid, student_id: sid });
      showToast(_currentLang === 'en' ? 'ID card copy saved.' : (_currentLang === 'zh' ? '身份证复印件已保存' : 'บันทึกสำเนาบัตรประชาชนเรียบร้อยแล้ว'));
    } catch (err) {
      showToast(err && err.message ? err.message : String(err));
    } finally {
      inp.value = '';
    }
  }
  async function viewOwnIdCardCopy() {
    if (!_sb || !_student || !global.OcaIdCardDraft) return;
    await global.OcaIdCardDraft.openIdCardSignedPreview(_sb, String(_student.student_id || '').trim());
  }
  let _enrollWindowNew = null;
  async function loadNewStudentEnrollWindowPreLogin() {
    try {
      if (!_sb) return;
      const { data, error } = await _sb.from('fee_settings')
        .select('key,name,mode,start_date,end_date')
        .or('key.in.(online_enroll_schedule,online_enroll_schedule_new,active_academic_term),key.like.term_enroll_win_%');
      if (!error && Array.isArray(data)) {
        const byKey = {};
        data.forEach(r => { if (r && r.key) byKey[r.key] = r; });
        if (byKey.online_enroll_schedule) _enrollWindow = byKey.online_enroll_schedule;
        if (byKey.online_enroll_schedule_new) _enrollWindowNew = byKey.online_enroll_schedule_new;
        const actRow = byKey.active_academic_term;
        if (actRow && actRow.name) {
          const m = String(actRow.name).match(/(\d{4})[:\/\-]([1-5])/);
          if (m && byKey[`term_enroll_win_${m[1]}_${m[2]}`]) {
            const p = String(byKey[`term_enroll_win_${m[1]}_${m[2]}`].name || '').split('|');
            const gRetMode = String((byKey.online_enroll_schedule && byKey.online_enroll_schedule.mode) || 'SCHEDULED').split('|')[0];
            if (gRetMode === 'SCHEDULED' && (p[0] || p[1])) {
              _enrollWindow = { ...(byKey.online_enroll_schedule || {}), mode: 'SCHEDULED|00:00|00:00', start_date: p[0] || null, end_date: p[1] || null };
            }
            const gNewMode = String((byKey.online_enroll_schedule_new && byKey.online_enroll_schedule_new.mode) || 'SCHEDULED').split('|')[0];
            if (gNewMode === 'SCHEDULED' && (p[2] || p[3])) {
              _enrollWindowNew = { ...(byKey.online_enroll_schedule_new || {}), mode: 'SCHEDULED|00:00|00:00', start_date: p[2] || null, end_date: p[3] || null };
            }
          }
        }
      }
      const btn = document.getElementById('btnOpenNewReg');
      if (btn && !isNewStudentWindowOpen()) {
        btn.style.opacity = '0.68';
        btn.title = (_enrollWindowNew && _enrollWindowNew.name) || 'ยังไม่เปิดรับสมัครนักศึกษาใหม่ในขณะนี้';
      }
    } catch (_) {}
  }
  function isNewStudentWindowOpen() {
    if (!_enrollWindowNew) return true;
    const rawMode = String(_enrollWindowNew.mode || '').trim().toUpperCase();
    const mode = rawMode.split('|')[0] || '';
    if (mode === 'OFF' || mode === 'CLOSED' || mode === 'DISABLED' || mode === 'FORCE_CLOSED') return false;
    if (mode === 'RANGE' || mode === 'DATE_RANGE' || mode === 'DATERANGE' || mode === 'PERIOD' || mode === 'SCHEDULED') {
      const nowMs = serverNowMs();
      const todayBkk = getBangkokTodayIso();
      const sRaw = _enrollWindowNew.start_date ? String(_enrollWindowNew.start_date).trim().split(/[T ]/)[0] : '';
      const eRaw = _enrollWindowNew.end_date ? String(_enrollWindowNew.end_date).trim().split(/[T ]/)[0] : '';
      if (!sRaw && !eRaw) return false;
      if (sRaw) {
        const sMs = Date.parse(`${sRaw}T00:00:00+07:00`);
        if (!isNaN(sMs) ? (nowMs < sMs) : (todayBkk < sRaw)) return false;
      }
      if (eRaw) {
        const eStartMs = Date.parse(`${eRaw}T00:00:00+07:00`);
        if (!isNaN(eStartMs) ? (nowMs >= (eStartMs + 86400000)) : (todayBkk > eRaw)) return false;
      }
    }
    return true;
  }
  function formatClosedEnrollNotice(winObj, isNew) {
    const label = isNew ? 'นักศึกษาใหม่' : 'นักศึกษาเก่า';
    const actY = (_activeYearTerm && _activeYearTerm.yearBE) || (_dbTermMeta && _dbTermMeta.yearBE) || '';
    const actT = (_activeYearTerm && _activeYearTerm.term) || (_dbTermMeta && _dbTermMeta.term) || '';
    const termTag = (actT && actY) ? ` เทอม ${actT}/${actY}` : '';
    const m0 = String((winObj && winObj.mode) || '').trim().toUpperCase().split('|')[0];
    if (_currentLang === 'en') {
      if (m0 === 'FORCE_CLOSED') return `Online registration is temporarily closed${termTag ? ` (Term ${actT}/${actY})` : ''}. Please contact the office.`;
      return t('errEnrollClosed');
    }
    if (_currentLang === 'zh') {
      if (m0 === 'FORCE_CLOSED') return `在线报名暂时关闭${termTag ? `（第${actT}学期/${actY}）` : ''}，请联系教务处。`;
      return t('errEnrollClosed');
    }
    if (m0 === 'FORCE_CLOSED') {
      return `ขณะนี้ปิดรับสมัคร${label}ชั่วคราว${termTag} กรุณาติดต่อสำนักงานสถาบัน`;
    }
    const fmtDate = (isoRaw) => {
      const s = String(isoRaw || '').trim().split(/[T ]/)[0];
      const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) return '';
      const thMonths = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
      const enMonths = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const mo = Number(m[2]);
      if (_currentLang === 'en') return `${Number(m[3])} ${enMonths[mo] || m[2]} ${m[1]}`;
      if (_currentLang === 'zh') return `${Number(m[1])}年${mo}月${Number(m[3])}日`;
      return `${Number(m[3])} ${thMonths[mo] || m[2]} ${Number(m[1]) + 543}`;
    };
    const sTh = winObj && winObj.start_date ? fmtDate(winObj.start_date) : '';
    const eTh = winObj && winObj.end_date ? fmtDate(winObj.end_date) : '';
    if (sTh || eTh) {
      if (_currentLang === 'en') return `Enrollment window is currently closed (${sTh || '...'} – ${eTh || '...'})`;
      if (_currentLang === 'zh') return `当前不在报名开放时间内（${sTh || '...'} – ${eTh || '...'}）`;
      return `ขณะนี้อยู่นอกช่วงเวลารับสมัคร${label}${termTag} (${sTh || '...'} – ${eTh || '...'})`;
    }
    if (_currentLang === 'en') return 'Enrollment is currently closed. Please contact the academy office.';
    if (_currentLang === 'zh') return '当前尚未开放报名，请联系书院教务处。';
    return `ขณะนี้ยังไม่เปิดรับสมัคร${label}${termTag} กรุณาติดต่อสำนักงานสถาบัน`;
  }
  function openRegisterView() {
    if (!isNewStudentWindowOpen()) {
      showToast(formatClosedEnrollNotice(_enrollWindowNew, true), 'error');
      return;
    }
    pushStudentHistoryGuard('register');
    try { sessionStorage.setItem(PREAUTH_VIEW_KEY, 'register'); } catch (_) {}
    showOnlyView('viewStudentRegister');
    initThaiAddressDropdowns('reg');
    if (global.OcaIdCardDraft) {
      _stRegDraftCtrl = global.OcaIdCardDraft.attachDraftPersistence({
        storageKey: 'oca_student_reg_draft_v1',
        formRootSelector: '#viewStudentRegister',
        mediaPrefix: 'st_reg_',
        onRestoreBanner: () => {
          document.getElementById('boxRegDraftBanner')?.classList.remove('st-hidden');
        }
      });
      if (_stRegDraftCtrl) _stRegDraftCtrl.restoreDraft();
      global.OcaIdCardDraft.loadMediaBlob('st_reg_idcard').then((rec) => {
        if (rec && rec.blob) {
          _pendingRegIdCard = rec.blob;
          _renderRegIdCardPreview(rec.blob);
          document.getElementById('boxRegDraftBanner')?.classList.remove('st-hidden');
        }
      });
    }
  }
  function backToLogin() {
    try { sessionStorage.setItem(PREAUTH_VIEW_KEY, 'auth'); } catch (_) {}
    hydrateRememberedLoginFields();
    showOnlyView('viewStudentAuth');
  }

  function toggleSidebar(forceOpen) {
    const sbEl = document.getElementById('stAppSidebar');
    if (!sbEl) return;
    if (typeof forceOpen === 'boolean') sbEl.classList.toggle('open', forceOpen);
    else sbEl.classList.toggle('open');
  }

  function flipIdCard() {
    _isCardFlipped = !_isCardFlipped;
    const inner = document.getElementById('ocaStudentCardInner');
    if (inner) inner.classList.toggle('flipped', _isCardFlipped);
    const lbl = document.getElementById('lblFlipCardBtn');
    if (lbl) lbl.textContent = t(_isCardFlipped ? 'flipCardFront' : 'flipCardBack');
  }

  async function resolveActiveYearTerm() {
    const nowYearBE = new Date().getFullYear() + 543;
    let yearBE = nowYearBE;
    let term = 1;
    if (!_sb) return { yearBE, term };
    try {
      const { data, error } = await _sb.from('fee_settings').select('name').eq('key', 'active_academic_term').maybeSingle();
      if (!error && data && data.name) {
        const parts = String(data.name).split(':');
        if (parts.length === 2 && Number(parts[0]) >= 2560 && Number(parts[1]) >= 1) {
          yearBE = Number(parts[0]);
          term = Number(parts[1]);
        }
      }
    } catch (_) {}
    return { yearBE, term };
  }

  const REM_KEY = 'oca_st_rem_v';
  const REM_KKEY = 'oca_st_rem_k';

  function b64FromBytes(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function bytesFromB64(str) {
    const bin = atob(str);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function clearRememberedStudentCreds() {
    try {
      localStorage.removeItem(REM_KEY);
      localStorage.removeItem(REM_KKEY);
    } catch (_) {}
  }

  async function saveRememberedStudentCreds(sid, secret) {
    const cleanSid = String(sid || '').trim();
    const cleanSec = String(secret || '').trim();
    if (!cleanSid || !cleanSec) return;
    try {
      if (global.PasswordCredential && navigator.credentials && typeof navigator.credentials.store === 'function') {
        navigator.credentials.store(new global.PasswordCredential({ id: cleanSid, password: cleanSec })).catch(() => {});
      }
    } catch (_) {}
    try {
      const payload = JSON.stringify({ sid: cleanSid, secret: cleanSec });
      if (global.crypto && global.crypto.subtle && typeof TextEncoder === 'function') {
        let rawKey;
        const storedKey = localStorage.getItem(REM_KKEY);
        if (storedKey) {
          rawKey = bytesFromB64(storedKey);
        } else {
          rawKey = global.crypto.getRandomValues(new Uint8Array(32));
          localStorage.setItem(REM_KKEY, b64FromBytes(rawKey));
        }
        const key = await global.crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, false, ['encrypt']);
        const iv = global.crypto.getRandomValues(new Uint8Array(12));
        const enc = new TextEncoder().encode(payload);
        const cipher = new Uint8Array(await global.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc));
        localStorage.setItem(REM_KEY, JSON.stringify({ v: 2, iv: b64FromBytes(iv), ct: b64FromBytes(cipher) }));
        return;
      }
      const bytes = new TextEncoder().encode(payload);
      const mask = 0x5A;
      const masked = bytes.map(b => b ^ mask);
      localStorage.setItem(REM_KEY, JSON.stringify({ v: 1, ct: b64FromBytes(masked) }));
    } catch (_) {}
  }

  async function loadRememberedStudentCreds() {
    try {
      const raw = localStorage.getItem(REM_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.ct) return null;
      if (parsed.v === 2 && parsed.iv && global.crypto && global.crypto.subtle) {
        const storedKey = localStorage.getItem(REM_KKEY);
        if (!storedKey) return null;
        const key = await global.crypto.subtle.importKey('raw', bytesFromB64(storedKey), { name: 'AES-GCM' }, false, ['decrypt']);
        const plain = await global.crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytesFromB64(parsed.iv) }, key, bytesFromB64(parsed.ct));
        const obj = JSON.parse(new TextDecoder().decode(plain));
        return (obj && obj.sid && obj.secret) ? obj : null;
      }
      if (parsed.v === 1) {
        const masked = bytesFromB64(parsed.ct);
        const unmasked = masked.map(b => b ^ 0x5A);
        const obj = JSON.parse(new TextDecoder().decode(unmasked));
        return (obj && obj.sid && obj.secret) ? obj : null;
      }
    } catch (_) {}
    return null;
  }

  async function hydrateRememberedLoginFields() {
    const creds = await loadRememberedStudentCreds();
    const sidInp = document.getElementById('inpLoginSid');
    const secInp = document.getElementById('inpLoginSecret');
    const chk = document.getElementById('chkRememberStudentLogin');
    if (!creds) {
      if (chk) chk.checked = false;
      return;
    }
    if (sidInp && !sidInp.value) sidInp.value = String(creds.sid || '');
    if (secInp && !secInp.value) secInp.value = String(creds.secret || '');
    if (chk) chk.checked = true;
  }

  function onRememberLoginToggle(checked) {
    if (!checked) clearRememberedStudentCreds();
  }

  async function handleLogin(ev) {
    ev.preventDefault();
    if (!ensureOnlineOrToast()) return;
    const sid = (document.getElementById('inpLoginSid')?.value || '').trim();
    const secret = (document.getElementById('inpLoginSecret')?.value || '').trim();
    const errEl = document.getElementById('lblLoginErr');
    const btn = document.getElementById('btnStudentLoginSubmit');
    if (errEl) errEl.classList.add('st-hidden');

    const guard = getLoginGuard();
    if (guard.lockedUntil && Date.now() < guard.lockedUntil) {
      const secLeft = Math.ceil((guard.lockedUntil - Date.now()) / 1000);
      if (errEl) {
        errEl.textContent = `${t('lockoutWaitPrefix')} ${secLeft} ${t('lockoutWaitSuffix')}`;
        errEl.classList.remove('st-hidden');
      }
      return;
    }
    if (!sid || !secret || !_sb) return;
    if (btn) btn.disabled = true;

    try {
      let studentRow = null;
      let needsSetup = false;

      // Phase 4 Student JWT Bridge (with 1 retry on transient network/timeout; never enter broken anon state)
      for (let attempt = 0; attempt < 2 && !studentRow; attempt++) {
        try {
          const bridgeRes = await fetchWithTimeout(SUPABASE_URL + '/functions/v1/student-auth-bridge', {
            method: 'POST',
            headers: { 'apikey': SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
            body: JSON.stringify({ student_id: sid, secret })
          }, 8000);
          if (bridgeRes) {
            const bridgeJson = await bridgeRes.json().catch(() => null);
            if (bridgeRes.ok && bridgeJson && bridgeJson.success && bridgeJson.access_token && bridgeJson.student) {
              try {
                sessionStorage.setItem(STUDENT_AUTH_KEY, JSON.stringify({
                  access_token: bridgeJson.access_token,
                  refresh_token: bridgeJson.refresh_token || '',
                  expires_at: bridgeJson.expires_at || 0
                }));
              } catch (_) {}
              if (_sb && _sb.auth && typeof _sb.auth.setSession === 'function') {
                await _sb.auth.setSession({
                  access_token: bridgeJson.access_token,
                  refresh_token: bridgeJson.refresh_token || ''
                }).catch(() => {});
              }
              studentRow = bridgeJson.student;
              needsSetup = Boolean(bridgeJson.needs_dob_setup);
            } else if (!bridgeRes.ok) {
              const errCode = String((bridgeJson && bridgeJson.code) || '').toUpperCase();
              const msg = String((bridgeJson && (bridgeJson.message || bridgeJson.error)) || '').toLowerCase();
              if (bridgeRes.status === 429 || errCode === 'RATE_LIMITED' || /too many/.test(msg)) {
                throw new Error(t('errRateLimited'));
              }
              if (bridgeRes.status === 403 || errCode === 'ACCOUNT_SUSPENDED' || /suspend|inactive|deleted|ระงับ/.test(msg)) {
                throw new Error(t('errAccountSuspended'));
              }
              if (errCode === 'LEGACY_DEFAULT_PIN' || /123456|legacy default|default pin|ยังไม่ได้ตั้งวันเกิด/.test(msg)) {
                throw new Error(t('errLegacyDefault'));
              }
              if (errCode === 'DOB_MISMATCH' || /วันเดือนปีเกิดไม่ถูกต้อง|birth|dob|invalid credentials|password/.test(msg)) {
                throw new Error(t('errDobMismatch'));
              }
              if (errCode === 'SID_NOT_FOUND' || /ไม่พบรหัสนักศึกษา|not found/.test(msg)) {
                throw new Error(t('errSidNotFound'));
              }
              if (bridgeRes.status === 401) {
                throw new Error(t('errDobMismatch'));
              }
            }
          }
        } catch (bridgeErr) {
          if (bridgeErr && (bridgeErr.message === t('errRateLimited') || bridgeErr.message === t('errAccountSuspended') || bridgeErr.message === t('errLegacyDefault') || bridgeErr.message === t('errDobMismatch') || bridgeErr.message === t('errSidNotFound'))) {
            throw bridgeErr;
          }
          if (attempt === 1) {
            throw new Error(t('offlineErr') || 'ไม่สามารถเชื่อมต่อระบบยืนยันตัวตนได้ กรุณาลองใหม่อีกครั้ง');
          }
        }
      }

      if (!studentRow) {
        throw new Error(t('errSidNotFound'));
      }

      setLoginGuard({ fails: 0, lockedUntil: 0 });
      _student = studentRow;
      _needsDobSetup = needsSetup;
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ student: _student, needsDobSetup: _needsDobSetup }));
      if (document.getElementById('chkRememberStudentLogin')?.checked) {
        await saveRememberedStudentCreds(sid, secret);
      } else {
        clearRememberedStudentCreds();
      }
      saveFamilyProfile(sid, formatStudentDisplayName(studentRow));
      logStudentAudit('STUDENT_LOGIN_SUCCESS', `Student ${sid} signed in via Student WebApp`, 'SUCCESS', sid, formatStudentDisplayName(studentRow));
      await enterApp('home', true);
    } catch (err) {
      const nextFails = (guard.fails || 0) + 1;
      const nextLock = nextFails >= MAX_LOGIN_FAILS ? (Date.now() + LOCKOUT_MS) : 0;
      setLoginGuard({ fails: nextLock ? 0 : nextFails, lockedUntil: nextLock });
      if (nextLock) {
        await logStudentAudit('STUDENT_LOGIN_LOCKOUT', `Student ${sid} exceeded 5 failed login attempts`, 'BLOCKED', sid, sid);
      } else {
        await logStudentAudit('STUDENT_LOGIN_FAILED', `Failed login for ${sid}: ${err.message || err}`, 'FAILED', sid, sid);
      }
      if (errEl) {
        errEl.textContent = nextLock
          ? t('lockoutReached')
          : (err.message || String(err));
        errEl.classList.remove('st-hidden');
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function handleRegister(ev) {
    ev.preventDefault();
    if (!ensureOnlineOrToast()) return;
    if (_isRegisteringStudent) return;
    const errEl = document.getElementById('lblRegErr');
    const btn = document.getElementById('btnRegSubmit');
    if (errEl) errEl.classList.add('st-hidden');
    if (!_sb) return;

    if (!_pendingRegIdCard) {
      if (errEl) {
        errEl.textContent = _currentLang === 'en'
          ? 'Please attach a copy of your National ID / Passport before submitting.'
          : (_currentLang === 'zh' ? '提交申请前请先上传身份证或护照照片。' : 'กรุณาแนบสำเนาบัตรประชาชน / พาสปอร์ตก่อนยืนยันการลงทะเบียน');
        errEl.classList.remove('st-hidden');
      }
      document.getElementById('inpRegIdCardCopy')?.focus();
      return;
    }
    const pdpaEl = document.getElementById('chkRegPdpaConsent');
    if (pdpaEl && !pdpaEl.checked) {
      if (errEl) { errEl.textContent = t('errPdpaRequired'); errEl.classList.remove('st-hidden'); }
      pdpaEl.focus();
      return;
    }
    const dobIso = normalizeDobIso(document.getElementById('regDob')?.value || '');
    if (!dobIso) {
      if (errEl) { errEl.textContent = t('errBadDob'); errEl.classList.remove('st-hidden'); }
      return;
    }
    const companyTaxId = (document.getElementById('regCompanyTaxId')?.value || '').trim().replace(/\D/g, '');
    if (companyTaxId && companyTaxId.length !== 13) {
      if (errEl) { errEl.textContent = t('errBadTaxId'); errEl.classList.remove('st-hidden'); }
      return;
    }
    const regIdTypePre = (document.getElementById('regIdType')?.value || 'citizen').trim();
    const regCidPre = (document.getElementById('regCitizenId')?.value || '').trim();
    const regPassPre = (document.getElementById('regPassportNo')?.value || '').trim();
    if (regIdTypePre === 'passport') {
      if (!validateStudentIdInput('passport', regPassPre || regCidPre)) {
        if (errEl) { errEl.textContent = t('passInvalidLive'); errEl.classList.remove('st-hidden'); }
        onCitizenIdInput('reg');
        document.getElementById('regCitizenId')?.focus();
        return;
      }
    } else if (!validateStudentIdInput('citizen', regCidPre.replace(/\D/g, ''))) {
      if (errEl) { errEl.textContent = t('cidInvalidLive'); errEl.classList.remove('st-hidden'); }
      onCitizenIdInput('reg');
      document.getElementById('regCitizenId')?.focus();
      return;
    }
    const regPhoneRaw = (document.getElementById('regPhone')?.value || '').trim();
    const regEmergPhoneRaw = (document.getElementById('regEmergPhone')?.value || '').trim();
    const _valPhoneFn = (global.OcaSharedUtils && typeof global.OcaSharedUtils.validatePhone === 'function') ? global.OcaSharedUtils.validatePhone : null;
    if (regPhoneRaw && _valPhoneFn && !_valPhoneFn(regPhoneRaw)) {
      if (errEl) {
        errEl.textContent = _currentLang === 'en' ? 'Phone number must be 8–15 digits.' : (_currentLang === 'zh' ? '电话号码需为 8–15 位数字。' : 'กรุณากรอกเบอร์โทรศัพท์ 8–15 หลัก');
        errEl.classList.remove('st-hidden');
      }
      return;
    }
    if (regEmergPhoneRaw && _valPhoneFn && !_valPhoneFn(regEmergPhoneRaw)) {
      if (errEl) {
        errEl.textContent = _currentLang === 'en' ? 'Emergency phone number must be 8–15 digits.' : (_currentLang === 'zh' ? '紧急联系电话需为 8–15 位数字。' : 'กรุณากรอกเบอร์โทรฉุกเฉิน 8–15 หลัก');
        errEl.classList.remove('st-hidden');
      }
      return;
    }

    _isRegisteringStudent = true;
    if (btn) btn.disabled = true;
    try {
      const { yearBE, term } = await resolveActiveYearTerm();
      const yy = String(yearBE).slice(-2);
      const prefixCode = yy + String(term);
      const rawFullName = (document.getElementById('regFullName')?.value || '').trim();
      const rawPrefix = (document.getElementById('regPrefix')?.value || '').trim();
      const spReg = splitStudentPrefixAndName(rawPrefix, rawFullName);
      const fullName = spReg.fullName || rawFullName;
      const prefix = spReg.prefix || rawPrefix;
      const fullNameEn = (document.getElementById('regFullNameEn')?.value || '').trim().toUpperCase();
      const gender = (document.getElementById('regGender')?.value || '').trim();
      const idType = (document.getElementById('regIdType')?.value || 'citizen').trim();
      const citizenId = (document.getElementById('regCitizenId')?.value || '').trim();
      const passportNo = (document.getElementById('regPassportNo')?.value || '').trim();
      const ethnicity = (document.getElementById('regEthnicity')?.value || 'ไทย').trim();
      const phone = (document.getElementById('regPhone')?.value || '').trim();
      const lineId = (document.getElementById('regLine')?.value || '').trim();
      const email = (document.getElementById('regEmail')?.value || '').trim();
      const nationality = (document.getElementById('regNationality')?.value || 'ไทย').trim();
      const languageLevel = (document.getElementById('regLanguageLevel')?.value || '').trim();
      composeThaiAddress('reg');
      const address = (document.getElementById('regAddress')?.value || '').trim();
      const emergName = (document.getElementById('regEmergName')?.value || '').trim();
      const emergRel = (document.getElementById('regEmergRelation')?.value || '').trim();
      const emergPhone = (document.getElementById('regEmergPhone')?.value || '').trim();
      const companyName = (document.getElementById('regCompanyName')?.value || '').trim();
      const companyBranch = (document.getElementById('regCompanyBranch')?.value || '').trim();
      const companyAddress = (document.getElementById('regCompanyAddress')?.value || '').trim();
      const rawNotes = (document.getElementById('regNotes')?.value || '').trim().slice(0, 300);
      const notes = encodeStudentExtNotes(rawNotes, {
        id_type: idType,
        full_name_en: fullNameEn,
        gender,
        company_name: companyName,
        company_branch: companyBranch,
        company_tax_id: companyTaxId,
        company_address: companyAddress,
        pdpaConsentAt: new Date().toISOString()
      });

      const cleanCid = idType === 'passport' ? citizenId.replace(/[\s-]/g, '').toUpperCase() : citizenId.replace(/\D/g, '');
      const passCandidate = passportNo || (idType === 'passport' ? cleanCid : '');
      const regPayload = {
        prefix,
        full_name: fullName,
        birth_date: dobIso,
        citizen_id: idType === 'passport' ? cleanCid.slice(0, 13) : cleanCid,
        passport_no: idType === 'passport' ? (passCandidate).slice(0, 20) : passportNo,
        ethnicity,
        phone_number: phone,
        line_id: lineId,
        email,
        nationality,
        language_level: languageLevel,
        address,
        emergency_name: emergName,
        emergency_relation: emergRel,
        emergency_phone: emergPhone,
        notes,
        year_be: yearBE,
        term,
        registration_channel: 'STUDENT_WEBAPP',
        status: 'พร้อมเรียน',
        created_at: new Date().toISOString()
      };

      let newSid = '';
      let insRows = null;
      let insertPayload = null;
      let registeredViaBridge = false;
      try {
        const bReg = await callStudentAuthBridge({ action: 'register', payload: regPayload, prefixCode }, 10000);
        const bj = bReg && bReg.data;
        if (bReg && bReg.status === 409 && bj) {
          if (bj.code === 'DUP_PASSPORT_NO') {
            throw new Error(`${t('errDupPassport')} ${bj.existing_student_id || ''}${t('errDupCid2')}`);
          }
          throw new Error(`${t('errDupCid1')} ${bj.existing_student_id || ''}${t('errDupCid2')}`);
        }
        if (bReg && bReg.ok && bj && bj.success && bj.student && bj.student.student_id) {
          registeredViaBridge = true;
          newSid = String(bj.student.student_id).trim();
          _student = bj.student;
          if (bj.access_token) {
            try {
              sessionStorage.setItem(STUDENT_AUTH_KEY, JSON.stringify({
                access_token: bj.access_token,
                refresh_token: bj.refresh_token || '',
                expires_at: bj.expires_at || 0
              }));
            } catch (_) {}
            if (_sb && _sb.auth && typeof _sb.auth.setSession === 'function') {
              try {
                const { error: sessErr } = await _sb.auth.setSession({ access_token: bj.access_token, refresh_token: bj.refresh_token || '' });
                if (sessErr) console.warn('[reg setSession]', sessErr.message || sessErr);
              } catch (sessEx) {
                console.warn('[reg setSession] exception:', sessEx && sessEx.message ? sessEx.message : sessEx);
              }
            }
          }
        }
      } catch (bridgeRegErr) {
        if (bridgeRegErr && (String(bridgeRegErr.message || '').includes(t('errDupCid1')) || String(bridgeRegErr.message || '').includes(t('errDupPassport')))) {
          throw bridgeRegErr;
        }
      }

      if (!registeredViaBridge) {
        // v493: Registration, duplicate check (eq('citizen_id', citizenId)), atomic sequence allocation (next_oca_sequence_id),
        // B-Tree range scan (.gte('student_id', minSid)), RPC sequence jump guarded, and 23505 retry (insErr.code === '23505')
        // are enforced strictly server-side inside student-auth-bridge (service_role). Zero anon DB fallback is allowed.
        throw new Error(t('errRegServiceUnavailable') || 'ไม่สามารถเชื่อมต่อระบบลงทะเบียนได้ชั่วคราว กรุณาลองใหม่อีกครั้ง');
      }
      const regUploadWarnings = [];
      if (_pendingRegPhoto && _pendingRegPhoto.blob) {
        try {
          const pPath = `student_ai_${newSid}_${Date.now()}.jpg`;
          const { error: upErr } = await _sb.storage.from('student-photos').upload(pPath, _pendingRegPhoto.blob, { contentType: 'image/jpeg', cacheControl: '604800', upsert: true });
          if (upErr) {
            console.warn('[reg photo upload]', upErr.message || upErr);
            regUploadWarnings.push('รูปถ่ายโปรไฟล์');
          } else {
            const pubUrl = _sb.storage.from('student-photos').getPublicUrl(pPath)?.data?.publicUrl;
            if (pubUrl) {
              const { data: rpcPhData, error: rpcPhErr } = await _sb.rpc('student_portal_update_profile', { p_student_id: newSid, p_photo_url: pubUrl });
              if (!rpcPhErr && (!rpcPhData || rpcPhData.success !== false)) {
                _student.photo_url = pubUrl;
              } else {
                const { data: phRows, error: phErr } = await _sb.from('students').update({ photo_url: pubUrl }).eq('student_id', newSid).select('student_id');
                if (!phErr && Array.isArray(phRows) && phRows.length) {
                  _student.photo_url = pubUrl;
                } else {
                  console.warn('[reg photo db]', (rpcPhErr && rpcPhErr.message) || (rpcPhData && rpcPhData.message) || (phErr && phErr.message) || '0 rows updated');
                  regUploadWarnings.push('รูปถ่ายโปรไฟล์');
                }
              }
            }
          }
        } catch (phEx) {
          console.warn('[reg photo]', phEx && phEx.message ? phEx.message : phEx);
          regUploadWarnings.push('รูปถ่ายโปรไฟล์');
        }
        _pendingRegPhoto = null;
      }
      if (_pendingRegIdCard && global.OcaIdCardDraft) {
        try {
          const idRes = await global.OcaIdCardDraft.uploadIdCardCopy(_sb, _pendingRegIdCard, { studentId: newSid, mode: 'auth' });
          await global.OcaIdCardDraft.saveIdCardMetaKey(_sb, newSid, idRes.path);
          _hasIdCardCopy = true;
        } catch (idEx) {
          console.warn('[reg idcard]', idEx && idEx.message ? idEx.message : idEx);
          regUploadWarnings.push('สำเนาบัตรประชาชน/พาสปอร์ต');
        }
        _pendingRegIdCard = null;
      }
      if (_stRegDraftCtrl) await _stRegDraftCtrl.clearDraft();
      stopCamera();
      _needsDobSetup = false;
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ student: _student, needsDobSetup: false }));
      logStudentAudit('STUDENT_REGISTER', `New student registered: ${newSid} (${fullName})`, 'SUCCESS', newSid, fullName);
      notifyStaffBackgroundPush('student', 'นักศึกษาใหม่ลงทะเบียน', `${fullName} (${newSid})`);
      broadcastToStaffSync('students', 'INSERT', { student_id: newSid, full_name: fullName });
      const sidLbl = document.getElementById('lblRegSuccessSid');
      if (sidLbl) sidLbl.textContent = newSid;
      document.getElementById('modalRegSuccessSid')?.classList.remove('st-hidden');
      if (regUploadWarnings.length > 0) {
        showToast(t('toastRegPartialUpload').replace('{sid}', newSid).replace('{files}', regUploadWarnings.join(' & ')));
      }
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || String(err);
        errEl.classList.remove('st-hidden');
      }
    } finally {
      _isRegisteringStudent = false;
      if (btn) btn.disabled = false;
    }
  }

  async function enterApp(defaultTab, forceRefresh = false) {
    if (!_student) return;
    const sid = String(_student.student_id || '').trim();
    showOnlyView('viewStudentApp');
    resetIdleTimer();
    renderHeaderAndProfile();
    switchTab(defaultTab || 'home');
    await loadStudentAppData(Boolean(forceRefresh));
    if (!_student || String(_student.student_id || '').trim() !== sid) return;
    subscribeStudentNotifications();
    if (_sb && global.OcaNoticeBoard && typeof global.OcaNoticeBoard.subscribeStudentNotices === 'function') {
      global.OcaNoticeBoard.subscribeStudentNotices(_sb, async () => {
        await loadNoticeBoard();
        if (_student) showToast(t('noticeBoardTitle'));
      });
    }
    loadNoticeBoard().catch(() => {});
    refreshIdCardCopyStatus().catch(() => {});
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && !sessionStorage.getItem('oca_st_push_synced_' + sid)) {
      sessionStorage.setItem('oca_st_push_synced_' + sid, '1');
      enableNotifications(true).catch(() => {});
    }
  }

  function switchTab(tabName) {
    hideHoverPopoverNow();
    const normTab = tabName === 'courses' ? 'enroll' : tabName;
    const targetTab = (normTab && document.getElementById('tabPanel_' + normTab)) ? String(normTab) : 'home';
    if (targetTab !== 'home') pushStudentHistoryGuard('tab:' + targetTab);
    try { sessionStorage.setItem(ACTIVE_TAB_KEY, targetTab); } catch (_) {}
    document.querySelectorAll('.st-tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === targetTab));
    document.querySelectorAll('.st-bottom-nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === targetTab));
    document.querySelectorAll('.st-tab-panel').forEach(p => p.classList.toggle('st-hidden', p.id !== 'tabPanel_' + targetTab));
    document.getElementById('bannerLegacyDob')?.classList.toggle('st-hidden', targetTab === 'profile' || !_needsDobSetup);
    toggleSidebar(false);
    renderCartBar();
    if (global.innerWidth < 900) {
      try { global.scrollTo({ top: 0, behavior: 'smooth' }); } catch (_) {}
    }
  }

  function renderHeaderAndProfile(opts = {}) {
    if (!_student) return;
    const preserveProfileForm = Boolean(opts && opts.preserveProfileForm);
    const fullName = formatStudentDisplayName(_student);
    const sid = String(_student.student_id || '').trim();
    const photo = resolveStudentPhotoUrl(_student.photo_url);

    const trySidFallback = async () => {
      if (!sid || _photoFallbackTriedSid === sid) return;
      _photoFallbackTriedSid = sid;
      const foundUrl = await resolveStudentPhotoBySidAsync(sid);
      if (foundUrl && _student && String(_student.student_id || '').trim() === sid) {
        _student.photo_url = foundUrl;
        try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ student: _student, needsDobSetup: _needsDobSetup })); } catch (_) {}
        try {
          const { data: healData, error: healErr } = await _sb.rpc('student_portal_update_profile', { p_student_id: sid, p_photo_url: foundUrl });
          if (healErr || (healData && healData.success === false)) {
            console.warn('[photo self-heal]', (healErr && healErr.message) || (healData && healData.message) || 'failed');
          }
        } catch (healEx) {
          console.warn('[photo self-heal] ex:', (healEx && healEx.message) || healEx);
        }
        ['imgAppAvatar', 'imgAppAvatarMob', 'imgCardPhoto', 'imgProfileAiPreview'].forEach((id) => {
          const im = document.getElementById(id);
          if (im) {
            im.referrerPolicy = 'no-referrer';
            im.src = foundUrl;
          }
        });
      }
    };

    const setImg = (id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.referrerPolicy = 'no-referrer';
      if (photo === DEFAULT_STUDENT_AVATAR && (id === 'imgAppAvatar' || id === 'imgAppAvatarMob')) {
        el.title = t('profUploadPhotoHint');
        el.style.cursor = 'pointer';
        el.onclick = () => switchTab('profile');
      } else if (id === 'imgAppAvatar' || id === 'imgAppAvatarMob') {
        el.removeAttribute('title');
        el.style.cursor = '';
        el.onclick = null;
      }
      el.onerror = () => {
        el.onerror = null;
        el.src = DEFAULT_STUDENT_AVATAR;
        trySidFallback();
      };
      el.src = photo;
    };
    setImg('imgAppAvatar');
    setImg('imgAppAvatarMob');
    setImg('imgCardPhoto');
    setImg('imgProfileAiPreview');
    if (photo === DEFAULT_STUDENT_AVATAR) {
      trySidFallback();
    }

    document.getElementById('lblAppStudentName').textContent = fullName;
    document.getElementById('lblAppStudentId').textContent = _student.student_id;
    const mobName = document.getElementById('lblAppStudentNameMob');
    const mobSid = document.getElementById('lblAppStudentIdMob');
    if (mobName) mobName.textContent = fullName;
    if (mobSid) mobSid.textContent = _student.student_id;
    document.getElementById('lblAppStatus').textContent = _student.status || 'ACTIVE';
    const mobStatus = document.getElementById('lblAppStatusMob');
    if (mobStatus) mobStatus.textContent = _student.status || 'ACTIVE';
    if (isStudentDroppedStatus(_student)) {
      const dropLbl = t('statusDroppedBadge');
      const s1 = document.getElementById('lblAppStatus');
      if (s1) { s1.textContent = dropLbl; s1.style.color = '#FCA5A5'; }
      if (mobStatus) { mobStatus.textContent = dropLbl; mobStatus.classList.add('is-dropped'); }
    } else {
      const s1 = document.getElementById('lblAppStatus');
      if (s1) s1.style.color = '#6EE7B7';
      if (mobStatus) { mobStatus.classList.remove('is-dropped'); }
    }
    document.getElementById('bannerLegacyDob')?.classList.toggle('st-hidden', !_needsDobSetup);

    const _validTuitionAll = _receipts.filter(r => {
      if (!r) return false;
      const rt = String(r.receipt_type || 'tuition').trim().toLowerCase();
      if (['book', 'textbook', 'exam', 'hsk', 'yct', 'card', 'other', 'fee', 'transfer'].includes(rt)) return false;
      const nm = String(r.item_name || '');
      if (/ค่าทำบัตร|บัตรนักศึกษา|ค่าธรรมเนียมย้ายคอร์ส|CARD/i.test(nm)) return false;
      const st = String(r.status || '').toUpperCase();
      const cs = String(r.claim_status || '').toUpperCase();
      if (cs === 'VOIDED' || st === 'VOIDED' || st === 'CANCELLED' || st === 'SLIP_REJECTED' || st === 'PENDING_PAYMENT_VERIFICATION') return false;
      return true;
    });
    const validTuitionForHome = _validTuitionAll.filter(r => !String(r.item_name || '').includes('ค่าธรรมเนียมย้ายคอร์ส'));
    const _homeActY = Number((_activeYearTerm && _activeYearTerm.yearBE) || (_dbTermMeta && _dbTermMeta.yearBE) || 0);
    const _homeActT = Number((_activeYearTerm && _activeYearTerm.term) || (_dbTermMeta && _dbTermMeta.term) || 0);
    const _latestHomeRc = (_homeActY && _homeActT && validTuitionForHome.find(r => Number(r.year_be || 0) === _homeActY && Number(r.term || 0) === _homeActT)) || validTuitionForHome[0] || null;
    const _homeCourseRaw = (_latestHomeRc && (_latestHomeRc.item_name || _latestHomeRc.item_code)) || _student.current_course || '-';
    const _homeSchedRaw = (_latestHomeRc && (_latestHomeRc.schedule || _latestHomeRc.schedule_info)) || _student.current_schedule || '-';
    document.getElementById('lblHomeCourse').textContent = translateStudentCourseName(_homeCourseRaw, _currentLang) || '-';
    document.getElementById('lblHomeSched').textContent = translateStudentScheduleLabel(_homeSchedRaw, _currentLang) || '-';
    const tuitionCount = validTuitionForHome.length;
    const countSuffix = (typeof _receiptsTotalCount === 'number' && _receiptsTotalCount > _receipts.length) ? '+' : '';
    const _legacyCourseDisp = _receiptsLoaded ? String(_receipts.length || 0) : '...';
    document.getElementById('lblHomeCoursesCount').textContent = _receiptsLoaded ? `${tuitionCount}${countSuffix}` : _legacyCourseDisp;

    const decodedNotes = decodeStudentExtNotes(_student.notes || '');
    const ext = decodedNotes.ext || {};

    document.getElementById('lblCardSid').textContent = _student.student_id;
    document.getElementById('lblCardName').textContent = fullName;
    const cardNameEn = document.getElementById('lblCardNameEn');
    if (cardNameEn) cardNameEn.textContent = ext.full_name_en || _student.full_name_en || _student.nickname || '';
    const issueEl = document.getElementById('lblCardIssueDate');
    if (issueEl) {
      const dt = _student.created_at ? new Date(_student.created_at) : new Date();
      const loc = _currentLang === 'en' ? 'en-GB' : (_currentLang === 'zh' ? 'zh-CN' : 'th-TH');
      issueEl.textContent = dt.toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: 'numeric' });
    }
    const physCardEl = document.getElementById('boxStudentPhysicalCardStatus');
    if (physCardEl) {
      const hasUid = Boolean(String(_student.smart_card_uid || '').trim());
      const mPrint = String(_student.notes || '').match(/\[CARD_PRINTED:([0-9\-/]+)\]/);
      const isPrinted = Boolean(mPrint || String(_student.notes || '').includes('[CARD_PRINTED'));
      const langC = String(_currentLang || 'th').toLowerCase();
      if (hasUid) {
        physCardEl.setAttribute('data-card-state', 'linked');
        physCardEl.style.cssText = 'width:100%; max-width:460px; text-align:center; padding:10px 14px; border-radius:12px; font-size:12.5px; font-weight:700; display:block; background:#D1FAE5; color:#065F46; border:1.5px solid #10B981;';
        physCardEl.innerHTML = `<i class="fa-solid fa-circle-check" style="margin-right:6px;"></i>` + (langC === 'en' ? 'Physical card issued & MIFARE linked' : (langC === 'zh' ? '实体学生证已发放并绑定芯片' : 'รับบัตรแข็งและผูกบัตร MIFARE เรียบร้อยแล้ว'));
      } else if (isPrinted) {
        physCardEl.setAttribute('data-card-state', 'printed');
        const dtTxt = mPrint ? ` (${esc(mPrint[1])})` : '';
        physCardEl.style.cssText = 'width:100%; max-width:460px; text-align:center; padding:10px 14px; border-radius:12px; font-size:12.5px; font-weight:700; display:block; background:#E0F2FE; color:#0369A1; border:1.5px solid #38BDF8;';
        physCardEl.innerHTML = `<i class="fa-solid fa-id-card" style="margin-right:6px;"></i>` + (langC === 'en' ? `Physical card printed${dtTxt} — ready for pickup at academy` : (langC === 'zh' ? `实体学生证已打印${dtTxt}，请至学院领取` : `พิมพ์บัตรแข็งแล้ว${dtTxt} — สามารถติดต่อรับบัตรได้ที่สถาบัน`));
      } else {
        physCardEl.setAttribute('data-card-state', 'pending');
        physCardEl.style.cssText = 'width:100%; max-width:460px; text-align:center; padding:10px 14px; border-radius:12px; font-size:12.5px; font-weight:700; display:block; background:#FEF3C7; color:#92400E; border:1.5px solid #F59E0B;';
        physCardEl.innerHTML = `<i class="fa-solid fa-clock" style="margin-right:6px;"></i>` + (langC === 'en' ? 'Physical card: pending issuance (digital card can be used)' : (langC === 'zh' ? '实体学生证：等待发卡（可先使用电子学生证）' : 'สถานะบัตรแข็ง: รอเจ้าหน้าที่ออกบัตร (สามารถใช้บัตรดิจิทัลนี้แทนได้)'));
      }
    }

    if (!preserveProfileForm) {
      initThaiAddressDropdowns('prof');
      const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
      const spProf = splitStudentPrefixAndName(_student.prefix, _student.full_name);
      const profPrefixEl = document.getElementById('profPrefix');
      if (profPrefixEl && spProf.prefix && !Array.from(profPrefixEl.options).some(o => o.value === spProf.prefix)) {
        const optP = document.createElement('option');
        optP.value = spProf.prefix;
        optP.textContent = spProf.prefix;
        profPrefixEl.appendChild(optP);
      }
      setVal('profPrefix', spProf.prefix || '');
      setVal('profFullName', spProf.fullName || '');
      setVal('profFullNameEn', ext.full_name_en || '');
      setVal('profGender', ext.gender || '');
      const resolvedIdType = ext.id_type || ((_student.passport_no && !_student.citizen_id) ? 'passport' : 'citizen');
      setVal('profIdType', resolvedIdType);
      setVal('profCitizenId', resolvedIdType === 'passport' ? (_student.passport_no || _student.citizen_id || '') : (_student.citizen_id || ''));
      setVal('profPassportNo', _student.passport_no || '');
      setVal('profEthnicity', _student.ethnicity || '');
      setVal('profNationality', _student.nationality || '');
      setVal('profDob', formatIsoToThaiDob(_student.birth_date || ''));
      setVal('profAge', calcAgeFromDobInput(_student.birth_date || ''));
      const spPhoneProf = splitDualPhoneNumbers(_student.phone_number, _student.emergency_phone);
      setVal('profPhone', spPhoneProf.primary || '');
      setVal('profLine', _student.line_id || '');
      setVal('profCompanyName', ext.company_name || '');
      setVal('profCompanyBranch', ext.company_branch || '');
      setVal('profCompanyTaxId', ext.company_tax_id || '');
      setVal('profCompanyAddress', ext.company_address || '');
      setVal('profEmail', _student.email || '');
      setVal('profLanguageLevel', _student.language_level || '');
      setVal('profAddress', _student.address || '');
      setVal('profEmergName', _student.emergency_name || '');
      setVal('profEmergRelation', _student.emergency_relation || '');
      setVal('profEmergPhone', spPhoneProf.emergency || '');
      setVal('profNotes', decodeStudentExtNotes(_student.notes || '').cleanText);
      setVal('profChineseDuration', (decodeStudentExtNotes(_student.notes || '').ext || {}).chinese_study_duration || '');
    }
    applyProfileFieldLocks(ext);

    const sumBox = document.getElementById('boxProfileDbSummary');
    if (sumBox) {
      const _legacySumCount = _receiptsLoaded ? _receipts.length : '...';
      const _tuitionSumDisp = _receiptsLoaded ? `${tuitionCount}${countSuffix}` : _legacySumCount;
      sumBox.innerHTML =
        `<div><strong>ID:</strong> <span data-i18n-locked="true">${esc(_student.student_id)}</span> • <strong>${esc(t('lblStatus'))}:</strong> ${esc(_student.status || 'ACTIVE')}</div>` +
        `<div><strong>${esc(t('fldNationality'))}:</strong> ${esc(_student.nationality || '-')} ${(_student.ethnicity ? '(' + esc(_student.ethnicity) + ')' : '')}</div>` +
        `<div><strong>${esc(t('fldLangLevel'))}:</strong> ${esc(_student.language_level || '-')} • <strong>${esc(t('homeTotalCoursesLbl'))}:</strong> ${_tuitionSumDisp}</div>` +
        `<div><strong>${esc(t('homeCourseLbl'))}:</strong> <span data-i18n-locked="true">${esc(translateStudentCourseName(_student.current_course || '-', _currentLang) || '-')}</span></div>`;
    }
  }

  function applyProfileFieldLocks(extObj) {
    if (!_student) return;
    const ext = extObj || decodeStudentExtNotes(_student.notes || '').ext || {};
    const spProf = splitStudentPrefixAndName(_student.prefix, _student.full_name);
    const hasIdVal = Boolean(String(_student.citizen_id || '').trim() || String(_student.passport_no || '').trim());
    const resolvedIdTypeLock = ext.id_type || ((_student.passport_no && !_student.citizen_id) ? 'passport' : 'citizen');
    const lockSpecs = [
      { id: 'profPrefix', locked: Boolean(spProf.prefix), isSelect: true },
      { id: 'profFullName', locked: Boolean(spProf.fullName) },
      { id: 'profFullNameEn', locked: Boolean(String(ext.full_name_en || '').trim()) },
      { id: 'profGender', locked: Boolean(String(ext.gender || '').trim()), isSelect: true },
      { id: 'profIdType', locked: hasIdVal, isSelect: true },
      { id: 'profCitizenId', locked: hasIdVal },
      { id: 'profPassportNo', locked: Boolean(String(_student.passport_no || '').trim()) || (hasIdVal && resolvedIdTypeLock === 'citizen') },
      { id: 'profDob', locked: Boolean(String(_student.birth_date || '').trim()) },
      { id: 'profEthnicity', locked: Boolean(String(_student.ethnicity || '').trim()) },
      { id: 'profNationality', locked: Boolean(String(_student.nationality || '').trim()) },
      { id: 'profCompanyName', locked: Boolean(String(ext.company_name || '').trim()) },
      { id: 'profCompanyTaxId', locked: Boolean(String(ext.company_tax_id || '').trim()) }
    ];
    for (const f of lockSpecs) {
      const el = document.getElementById(f.id);
      if (!el) continue;
      if (f.isSelect) {
        el.disabled = Boolean(f.locked);
      } else {
        el.readOnly = Boolean(f.locked);
      }
      el.classList.toggle('st-field-locked', Boolean(f.locked));
    }

    const missing = [];
    if (!String(_student.birth_date || '').trim()) missing.push(t('fldDob').replace(' *', ''));
    if (!hasIdVal) missing.push(t('fldCitizen'));
    if (!_hasIdCardCopy) missing.push(_idCardLabel());
    if (!String(_student.ethnicity || '').trim()) missing.push(t('fldEthnicity'));
    if (!String(_student.nationality || '').trim()) missing.push(t('fldNationality'));
    if (!String(_student.email || '').trim()) missing.push(t('fldEmail'));
    if (!String(_student.emergency_name || '').trim()) missing.push(t('fldEmergName'));
    const spPhoneChk = splitDualPhoneNumbers(_student.phone_number, _student.emergency_phone);
    if (!spPhoneChk.emergency) missing.push(t('fldEmergPhone'));

    const profBox = document.getElementById('boxProfileCompletenessBanner');
    const homeBox = document.getElementById('boxHomeCompletenessBanner');
    if (missing.length === 0) {
      if (profBox) { profBox.innerHTML = ''; profBox.classList.add('st-hidden'); }
      if (homeBox) { homeBox.innerHTML = ''; homeBox.classList.add('st-hidden'); }
      return;
    }
    const listHtml = missing.map(x => `<span style="display:inline-block;background:rgba(245,158,11,0.18);border:1px solid rgba(217,119,6,0.4);border-radius:999px;padding:2px 9px;font-size:11.5px;font-weight:700;margin:2px 4px 2px 0;">${esc(x)}</span>`).join('');
    if (profBox) {
      profBox.innerHTML = `<div class="st-warn-card" style="padding:11px 14px;border-radius:12px;border:1.5px solid #F59E0B;"><div style="font-size:12.5px;font-weight:800;margin-bottom:6px;"><i class="fa-solid fa-clipboard-list"></i> ${esc(t('profIncompleteTitle'))}</div><div>${listHtml}</div></div>`;
      profBox.classList.remove('st-hidden');
    }
    if (homeBox) {
      homeBox.innerHTML = `<div class="st-warn-card" style="padding:12px 16px;border-radius:14px;border:1.5px solid #F59E0B;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;"><div style="flex:1;min-width:200px;"><div style="font-size:13px;font-weight:800;margin-bottom:4px;"><i class="fa-solid fa-clipboard-list"></i> ${esc(t('profIncompleteTitle'))}</div><div>${listHtml}</div></div><button type="button" class="st-btn-primary" style="padding:7px 14px;font-size:12.5px;white-space:nowrap;" onclick="OcaStudentPortal.switchTab('profile')"><i class="fa-solid fa-pen-to-square"></i> ${esc(t('profIncompleteBtn'))}</button></div>`;
      homeBox.classList.remove('st-hidden');
    }
  }

  async function loadLecturerAndTermMeta(yearBE, term) {
    const yStr = String(yearBE || '').trim();
    const tStr = String(term || '').trim();
    const openYearKey = `term_open_date_${yStr}_${tStr}`;
    const closeYearKey = `term_close_date_${yStr}_${tStr}`;
    const openTermKey = `term_open_date_${tStr}`;
    const closeTermKey = `term_close_date_${tStr}`;
    const chunkPrefix = `cg_chunk_${yStr}_${tStr}_`;
    const schedChunkPrefix = `sched_chunk_${yStr}_${tStr}_`;
    const roundOpenPrefix = `round_open_date_${yStr}_${tStr}_`;
    const roundCustomPrefix = `round_open_custom_${yStr}_${tStr}_`;

    const cgMetaKey = `cg_chunk_meta_${yStr}_${tStr}`;
    const schedMetaKey = `sched_chunk_meta_${yStr}_${tStr}`;

    // 1. Authoritative Live DB Load (Staff Settings in fee_settings, paginated & meta-aware)
    if (_sb) {
      try {
        const resDates = await _sb.from('fee_settings').select('key,name').in('key', [openYearKey, closeYearKey, openTermKey, closeTermKey]);
        const chunkData = [];
        for (let page = 0; page < 5; page++) {
          const from = page * 1000;
          const resPage = await _sb.from('fee_settings')
            .select('key,name,amount')
            .or(`key.eq.${cgMetaKey},key.eq.${schedMetaKey},key.like.${chunkPrefix}%,key.like.${schedChunkPrefix}%,key.like.${roundOpenPrefix}%,key.like.${roundCustomPrefix}%`)
            .order('key', { ascending: true })
            .range(from, from + 999);
          if (resPage.error || !Array.isArray(resPage.data) || resPage.data.length === 0) break;
          chunkData.push(...resPage.data);
          if (resPage.data.length < 1000) break;
        }
        const resChunks = { error: null, data: chunkData };
        const dateMap = {};
        if (!resDates.error && Array.isArray(resDates.data)) {
          resDates.data.forEach(r => { if (r && r.key && r.name) dateMap[r.key] = String(r.name).trim(); });
        }
        const roundOpenDates = {};
        if (!resChunks.error && Array.isArray(resChunks.data)) {
          resChunks.data.forEach((r) => {
            const k = String((r && r.key) || '');
            const val = String((r && r.name) || '').trim();
            if (!val) return;
            if (k.startsWith(roundOpenPrefix)) {
              const schCode = k.slice(roundOpenPrefix.length).trim().toUpperCase();
              if (schCode) roundOpenDates[schCode] = val;
            } else if (k.startsWith(roundCustomPrefix)) {
              const parts = val.split('|');
              const codePart = String(parts[0] || '').replace(/:$/, '').trim().toUpperCase();
              const dtPart = String(parts[1] || '').trim();
              if (codePart && dtPart) roundOpenDates[codePart] = dtPart;
            }
          });
        }
        const reassembleChunks = (prefix, metaKey) => {
          if (resChunks.error || !Array.isArray(resChunks.data)) return null;
          const metaRow = resChunks.data.find(r => r && r.key === metaKey);
          const expected = metaRow ? Number(metaRow.amount || metaRow.name || 0) : 0;
          const rows = resChunks.data.filter(r => r && String(r.key || '').startsWith(prefix));
          if (!rows.length) return null;
          const partsMap = {};
          rows.forEach(r => { partsMap[parseInt(String(r.key).split('_').pop(), 10) || 0] = r.name || ''; });
          const indices = Object.keys(partsMap).map(Number).sort((a, b) => a - b);
          const maxIdx = indices.length > 0 ? Math.max(...indices) : 0;
          const count = (expected > 0 && expected <= maxIdx + 1) ? expected : (maxIdx + 1);
          let joined = '';
          for (let i = 0; i < count; i++) {
            if (partsMap[i] === undefined) return null;
            joined += partsMap[i];
          }
          try { return JSON.parse(joined); } catch (_) { return null; }
        };
        const cgMap = reassembleChunks(chunkPrefix, cgMetaKey);
        const schedMap = reassembleChunks(schedChunkPrefix, schedMetaKey);
        const roomCaps = {};
        let groupSeatCounts = [];
        try {
          const [resRooms, resSeats] = await Promise.all([
            _sb.from('fee_settings').select('key,amount').like('key', 'cl_room_%'),
            _sb.rpc('get_public_group_seat_counts', { p_year_be: Number(yearBE) || 0, p_term: Number(term) || 0 })
          ]);
          if (resRooms && !resRooms.error && Array.isArray(resRooms.data)) {
            resRooms.data.forEach((rmRow) => {
              const rmNo = String((rmRow && rmRow.key) || '').replace(/^cl_room_/i, '').trim().toUpperCase();
              const cap = Number((rmRow && rmRow.amount) || 0);
              if (rmNo && cap > 0) roomCaps[rmNo] = cap;
            });
          }
          if (resSeats && !resSeats.error && Array.isArray(resSeats.data)) {
            groupSeatCounts = resSeats.data;
          } else if (resSeats && resSeats.error) {
            console.warn('[loadLecturerAndTermMeta] seat counts rpc warning:', resSeats.error.message || resSeats.error);
          }
        } catch (seatErr) {
          console.warn('[loadLecturerAndTermMeta] seat meta warning:', (seatErr && seatErr.message) || seatErr);
        }
        _dbTermMeta = {
          yearBE: Number(yearBE) || 0,
          term: Number(term) || 0,
          dateFrom: dateMap[openYearKey] || dateMap[openTermKey] || '',
          dateTo: dateMap[closeYearKey] || dateMap[closeTermKey] || '',
          roundOpenDates,
          courseGroupMap: cgMap,
          scheduleCoursesMap: schedMap,
          roomCaps,
          groupSeatCounts,
          termKey: `${yStr}_${tStr}`
        };
      } catch (_) {}
    }

    // 2. Secondary static JSON fallback only if DB lacks term dates or lecturer map
    try {
      if (!_lecturerMap && !_dbTermMeta.courseGroupMap) {
        const resL = await fetchWithTimeout('./assets/data/oca_class_lecturer_registry.json', {}, 8000);
        if (resL.ok) _lecturerMap = await resL.json();
      }
      if (!_termInfo && (!_dbTermMeta.dateFrom || !_dbTermMeta.courseGroupMap)) {
        const knownTerms = ['700', '699', '698', '697', '696', '695'];
        const cand = yStr.slice(-2) + tStr;
        if (knownTerms.includes(cand)) {
          const resT = await fetchWithTimeout(`./assets/data/term_timetables/term_${cand}.json`, {}, 8000);
          if (resT.ok) _termInfo = await resT.json();
        }
      }
    } catch (_) {}
  }

  let _serverBkkEpochOffsetMs = 0;
  let _serverBkkSynced = false;
  async function syncServerBkkClock() {
    if (_serverBkkSynced || !_sb || typeof _sb.rpc !== 'function') return;
    try {
      const { data, error } = await _sb.rpc('get_server_bkk_today');
      if (!error && data && Number.isFinite(Number(data.epoch_ms))) {
        _serverBkkEpochOffsetMs = Number(data.epoch_ms) - Date.now();
        _serverBkkSynced = true;
      }
    } catch (_) {}
  }

  function serverNowMs() {
    return Date.now() + _serverBkkEpochOffsetMs;
  }

  function getBangkokTodayIso() {
    const nowRef = new Date(serverNowMs());
    try {
      const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(nowRef);
      if (/^\d{4}-\d{2}-\d{2}$/.test(fmt)) return fmt;
    } catch (_) {}
    return new Date(serverNowMs() + 7 * 3600000).toISOString().slice(0, 10);
  }

  async function stripJpegExifLossless(file) {
    try {
      if (!file || !(file instanceof Blob)) return file;
      const mime = String(file.type || '').toLowerCase();
      if (mime && mime !== 'image/jpeg' && mime !== 'image/jpg') return file;
      const buf = new Uint8Array(await file.arrayBuffer());
      if (buf.length < 4 || buf[0] !== 0xFF || buf[1] !== 0xD8) return file;
      const parts = [buf.slice(0, 2)];
      let pos = 2;
      let stripped = false;
      while (pos + 4 <= buf.length && buf[pos] === 0xFF) {
        const marker = buf[pos + 1];
        if (marker === 0xDA || marker === 0xD9) {
          parts.push(buf.slice(pos));
          pos = buf.length;
          break;
        }
        const segLen = (buf[pos + 2] << 8) | buf[pos + 3];
        if (segLen < 2 || pos + 2 + segLen > buf.length) {
          return file;
        }
        if (marker === 0xE1) {
          stripped = true;
        } else {
          parts.push(buf.slice(pos, pos + 2 + segLen));
        }
        pos += 2 + segLen;
      }
      if (!stripped) return file;
      if (pos < buf.length) parts.push(buf.slice(pos));
      return new Blob(parts, { type: 'image/jpeg' });
    } catch (_) {
      return file;
    }
  }

  function isStudentShippingDelivery(deliveryMethod) {
    if (global.OcaPricingEngine && typeof global.OcaPricingEngine.isShippingDelivery === 'function') {
      return global.OcaPricingEngine.isShippingDelivery(deliveryMethod);
    }
    const dm = String(deliveryMethod || '').trim();
    return ['ส่งตำรา', 'ส่งไปรษณีย์', 'ส่งไปตามที่อยู่', 'จัดส่งตามที่อยู่', 'จัดส่งพัสดุ', 'ส่งพัสดุ', 'จัดส่ง'].includes(dm);
  }

  function isFeeRuleActive(row) {
    if (!row || Number(row.amount || 0) <= 0) return false;
    if (global.OcaPricingEngine && typeof global.OcaPricingEngine.isFeeRuleActive === 'function') {
      return global.OcaPricingEngine.isFeeRuleActive(row);
    }
    const mode = String(row.mode || 'ALWAYS').toUpperCase();
    if (mode === 'OFF' || mode === 'DISABLED') return false;
    if (mode === 'PERIOD' || mode === 'DATERANGE' || mode === 'DATE_RANGE' || mode === 'RANGE') {
      const today = getBangkokTodayIso();
      const sDate = row.start_date ? String(row.start_date).split('T')[0] : '';
      const eDate = row.end_date ? String(row.end_date).split('T')[0] : '';
      if (!sDate && !eDate) return false;
      if (sDate && today < sDate) return false;
      if (eDate && today > eDate) return false;
    }
    return true;
  }

  function hasPaidTuitionHistory() {
    if (!Array.isArray(_receipts) || !_receipts.length) return false;
    return _receipts.some((r) => {
      if (!r) return false;
      const st = String(r.status || '').toUpperCase();
      const claimSt = String(r.claim_status || '').toUpperCase();
      const editNotes = String(r.edit_notes || '');
      if (
        claimSt === 'VOIDED' || claimSt === 'CANCELLED' || claimSt === 'DELETED' ||
        claimSt === 'SLIP_REJECTED' || claimSt === 'PENDING_PAYMENT_VERIFICATION' ||
        st === 'VOIDED' || st.includes('VOID') || st === 'CANCELLED' || st === 'DELETED' ||
        st === 'SLIP_REJECTED' || st === 'PENDING_PAYMENT_VERIFICATION' ||
        editNotes.includes('[ยกเลิกใบเสร็จ')
      ) return false;
      const rType = String(r.receipt_type || 'tuition').toLowerCase().trim();
      if (['book', 'textbook', 'exam', 'hsk', 'yct', 'card', 'other', 'fee', 'transfer'].includes(rType)) return false;
      if (/ค่าทำบัตร|บัตรนักศึกษา|ค่าธรรมเนียมย้ายคอร์ส|CARD/i.test(String(r.item_name || ''))) return false;
      return rType === 'tuition' || Boolean(r.course_name || r.item_name);
    });
  }

  function getActiveTermPrefix3() {
    let actY = Number((_activeYearTerm && _activeYearTerm.yearBE) || (_dbTermMeta && _dbTermMeta.yearBE) || 0);
    let actT = Number((_activeYearTerm && _activeYearTerm.term) || (_dbTermMeta && _dbTermMeta.term) || 0);
    if ((!actY || !actT) && _feeRules && _feeRules.active_academic_term && _feeRules.active_academic_term.name) {
      const m = String(_feeRules.active_academic_term.name).match(/(\d{4})[:\/\-]([1-5])/);
      if (m) { actY = Number(m[1]); actT = Number(m[2]); }
    }
    return (actY >= 2500 && actT >= 1) ? `${String(actY).slice(-2)}${actT}` : '';
  }

  function isActiveTermNewCohort() {
    const sidStr = String((_student && _student.student_id) || '').trim();
    const actPrefix = getActiveTermPrefix3();
    if (/^\d{7}$/.test(sidStr) && actPrefix) {
      return sidStr.slice(0, 3) >= actPrefix;
    }
    return !hasPaidTuitionHistory();
  }

  function isCurrentStudentNew() {
    const sidStr = String((_student && _student.student_id) || '').trim();
    const actPrefix = getActiveTermPrefix3();
    const isOlderStudentId = /^\d{7}$/.test(sidStr) && Boolean(actPrefix) && (sidStr.slice(0, 3) < actPrefix);
    const isNewStudent = !hasPaidTuitionHistory() && !isOlderStudentId;
    return isNewStudent;
  }

  function computeCheckoutBreakdown(itemsOrCourse, deliveryMethod, scheduleVal = '') {
    const items = Array.isArray(itemsOrCourse) ? itemsOrCourse : (itemsOrCourse ? [itemsOrCourse] : []);
    let tuitionBase = 0;
    let extraBooksExamsBase = 0;
    items.forEach((c) => {
      if (!c) return;
      const qty = Math.max(1, Number(c.qty) || 1);
      const lineAmt = Math.max(0, Number(c.price) || 0) * qty;
      const cat = detectCategory(c);
      if (cat === 'BOOKS' || cat === 'EXAM') {
        extraBooksExamsBase += lineAmt;
      } else {
        tuitionBase += lineAmt;
      }
    });
    const base = tuitionBase + extraBooksExamsBase;
    const isExamOnly = items.length > 0 && items.every((c) => detectCategory(c) === 'EXAM');
    const isBookOnly = items.length > 0 && items.every((c) => detectCategory(c) === 'BOOKS');
    const isNonTuitionOnly = isExamOnly || isBookOnly;
    const isEffNonTuition = isNonTuitionOnly || (items.length > 0 && items.every((c) => {
      const cat = detectCategory(c);
      return cat === 'EXAM' || cat === 'BOOKS';
    }));
    const isNewStudent = isCurrentStudentNew();
    const isExemptLateByNew = isNewStudent || isActiveTermNewCohort();
    const regFeeDefaultAmt = (_feeRules.regFee && Number(_feeRules.regFee.amount) > 0) ? Number(_feeRules.regFee.amount) : 300;
    let regFee = (!isEffNonTuition && isNewStudent && (!_feeRules.regFee || isFeeRuleActive(_feeRules.regFee))) ? regFeeDefaultAmt : 0;
    let otherFee = (!isEffNonTuition && isFeeRuleActive(_feeRules.otherRegFee)) ? Number(_feeRules.otherRegFee.amount) : 0;
    if (!isEffNonTuition && Array.isArray(_customFees) && _customFees.length > 0) {
      _customFees.forEach((cf) => {
        if (!cf || !isFeeRuleActive(cf)) return;
        const amt = Number(cf.amount || 0);
        if (amt <= 0) return;
        if (/นักเรียนใหม่|นักศึกษาใหม่|แรกเข้า|new\s*student/i.test(String(cf.name || ''))) {
          if (isNewStudent && regFee <= 0) regFee = amt;
        } else {
          otherFee += amt;
        }
      });
    }
    const isCourseKids = (c) => {
      if (!c) return false;
      const audRaw = String(_courseAudiences['course_audience_' + c.id] || _courseAudiences['course_audience_' + c.code] || '').trim().toLowerCase();
      if (audRaw === 'kids') return true;
      if (audRaw === 'adult') return false;
      return detectCategory(c) === 'KIDS';
    };
    const hasKids = items.some(isCourseKids);
    const lateRuleKids = Object.prototype.hasOwnProperty.call(_feeRules, 'lateRegPenaltyKids')
      ? _feeRules.lateRegPenaltyKids
      : _feeRules.lateRegPenalty;
    const lateRuleAdult = _feeRules.lateRegPenalty;
    let baseKidsLate = isFeeRuleActive(lateRuleKids) ? Number(lateRuleKids.amount) : 0;
    let baseAdultLate = isFeeRuleActive(lateRuleAdult) ? Number(lateRuleAdult.amount) : 0;
    if (Array.isArray(_customLatePenaltyRules) && _customLatePenaltyRules.length > 0) {
      for (const cr of _customLatePenaltyRules) {
        if (!cr || String(cr.mode || 'always').toLowerCase() === 'disabled') continue;
        const parts = String(cr.name || '').split('|');
        const kAmt = Math.max(0, Number(parts[1] || 0));
        const aAmt = Math.max(0, Number(parts[2] ?? cr.amount ?? 0));
        const activeKids = kAmt > 0 && isFeeRuleActive({ mode: cr.mode, start_date: cr.start_date, end_date: cr.end_date, amount: kAmt });
        const activeAdult = aAmt > 0 && isFeeRuleActive({ mode: cr.mode, start_date: cr.start_date, end_date: cr.end_date, amount: aAmt });
        if (activeKids || activeAdult) {
          if (activeKids) baseKidsLate = kAmt;
          if (activeAdult) baseAdultLate = aAmt;
          break;
        }
      }
    }
    const tuitionItems = items.filter(c => {
      const cat = detectCategory(c);
      return cat !== 'BOOKS' && cat !== 'EXAM';
    });
    const latePenalty = isExemptLateByNew
      ? 0
      : ((global.OcaPricingEngine && typeof global.OcaPricingEngine.resolveLatePenalty === 'function')
        ? global.OcaPricingEngine.resolveLatePenalty({
            isNonTuitionOnly: isEffNonTuition,
            isNewStudent: isExemptLateByNew,
            tuitionItems,
            feeRules: _feeRules,
            courseLatePenalties: _courseLatePenalties,
            customLatePenaltyRules: _customLatePenaltyRules,
            isCourseKidsFn: isCourseKids
          })
        : (!isEffNonTuition ? tuitionItems.reduce((acc, c) => {
            if (detectCategory(c) === 'MUSIC') return acc;
            const lp = _courseLatePenalties['course_late_penalty_' + c.id] || _courseLatePenalties['course_late_penalty_' + c.code];
            const lpMode = String((lp && lp.name) || '').trim().toLowerCase();
            if (lpMode === 'none') return acc;
            if (lp && Number(lp.amount || 0) > 0 && isFeeRuleActive(lp)) return acc + Number(lp.amount);
            if (lpMode === 'kids') return acc + baseKidsLate;
            if (lpMode === 'adult') return acc + baseAdultLate;
            return acc + (isCourseKids(c) ? baseKidsLate : baseAdultLate);
          }, 0) : 0));
    const hasExamItem = items.some((c) => detectCategory(c) === 'EXAM');
    const hskShipRule = _feeRules.hsk_result_shipping_fee || null;
    const hskShipEnabled = Boolean(hskShipRule && String(hskShipRule.mode || 'always').toLowerCase() !== 'disabled');
    const hskShipRate = hskShipEnabled ? Math.max(0, Number(hskShipRule.amount || 0)) : 0;
    const wantsHskShip = hasExamItem && hskShipEnabled && (document.getElementById('selCheckoutExamDelivery')?.value === 'จัดส่งผลสอบ' || deliveryMethod === 'จัดส่งผลสอบ');
    const hskResultShipping = wantsHskShip ? hskShipRate : 0;
    const shipUnitRate = (!isExamOnly && isStudentShippingDelivery(deliveryMethod))
      ? (_feeRules.shippingFee ? (isFeeRuleActive(_feeRules.shippingFee) ? Number(_feeRules.shippingFee.amount) : 0) : _shippingFee)
      : 0;
    const shipUnits = Math.max(1, items.filter(c => detectCategory(c) !== 'EXAM').reduce((s, c) => s + Math.max(1, Number(c && c.qty) || 1), 0) || 1);
    const shipping = ((global.OcaPricingEngine && typeof global.OcaPricingEngine.calculateShippingFee === 'function')
      ? global.OcaPricingEngine.calculateShippingFee({
          isShipping: isStudentShippingDelivery(deliveryMethod),
          isExamOnly,
          unitRate: shipUnitRate,
          units: shipUnits,
          calcMode: _shippingCalcMode
        })
      : (shipUnitRate > 0 ? (_shippingCalcMode === 'per_order' ? shipUnitRate : (shipUnitRate * shipUnits)) : 0)) + hskResultShipping;
    const kidsRow = _feeRules.disc_rule_kids || _feeRules.discountKids || _feeRules.discount_kids;
    const artRow = _feeRules.disc_rule_art;
    const musicRow = _feeRules.disc_rule_music;
    const adult3Row = _feeRules.disc_rule_adult3;
    const adultRuleRow = _feeRules.disc_rule_adult5 || _feeRules.discountNormal;
    const hasArt = items.some((c) => detectCategory(c) === 'ART');
    const hasMusic = items.some((c) => detectCategory(c) === 'MUSIC');
    const schedStr = String(scheduleVal || (document.getElementById('selCheckoutSched')?.value || '')).trim();
    let baseDisc = 0;
    if (latePenalty > 0) {
      baseDisc = 0;
    } else if (!isEffNonTuition && tuitionItems.length > 0) {
      tuitionItems.forEach((c) => {
        if (!c) return;
        const cQty = Math.max(1, Number(c.qty) || 1);
        const cCat = detectCategory(c);
        const cHasKids = isCourseKids(c);
        const cHasArt = cCat === 'ART';
        const cHasMusic = cCat === 'MUSIC';
        const cIs3HrAdult = !cHasKids && !cHasArt && !cHasMusic && /SCH-08|3\s*(?:ชม|ชั่วโมง|hrs?)/i.test(schedStr + ' ' + (c.code || '') + ' ' + (c.name || ''));
        const cd = _courseDiscounts['course_disc_' + c.id] || _courseDiscounts['course_disc_' + c.code];
        const cCustomDisc = (cd && isFeeRuleActive(cd)) ? Number(cd.amount) : 0;
        let unitDisc = 0;
        if (global.OcaPricingEngine && typeof global.OcaPricingEngine.resolveCategoryDiscount === 'function') {
          unitDisc = global.OcaPricingEngine.resolveCategoryDiscount({
            isNonTuitionOnly: false,
            latePenalty: 0,
            customCourseDisc: cCustomDisc,
            hasKids: cHasKids,
            hasArt: cHasArt,
            hasMusic: cHasMusic,
            is3HrAdult: cIs3HrAdult,
            feeRules: _feeRules
          });
        } else if (cCustomDisc > 0) {
          unitDisc = cCustomDisc;
        } else {
          if (cHasKids && isFeeRuleActive(kidsRow)) unitDisc = Number(kidsRow.amount);
          else if (cHasArt && isFeeRuleActive(artRow)) unitDisc = Number(artRow.amount);
          else if (cHasMusic && isFeeRuleActive(musicRow)) unitDisc = Number(musicRow.amount);
          else if (cIs3HrAdult && isFeeRuleActive(adult3Row)) unitDisc = Number(adult3Row.amount);
          else if (isFeeRuleActive(adultRuleRow)) unitDisc = Number(adultRuleRow.amount);
        }
        baseDisc += Math.max(0, Number(unitDisc) || 0) * cQty;
      });
    }
    const otherDisc = (!isEffNonTuition && isFeeRuleActive(_feeRules.discountOther)) ? Number(_feeRules.discountOther.amount) : 0;
    const discount = baseDisc + otherDisc;
    const total = (global.OcaPricingEngine && typeof global.OcaPricingEngine.calculateOrderGrandTotal === 'function')
      ? global.OcaPricingEngine.calculateOrderGrandTotal({
          baseAmount: tuitionBase,
          normalDiscount: baseDisc,
          otherDiscount: otherDisc,
          regFee,
          otherRegFee: otherFee,
          latePenalty,
          extraBooksTotal: extraBooksExamsBase,
          shippingFee: shipping
        })
      : Math.max(0, Math.max(0, tuitionBase - discount) + extraBooksExamsBase + regFee + otherFee + latePenalty + shipping);
    return { base, tuitionBase, extraBooksExamsBase, regFee, otherFee, latePenalty, shipping, normalDiscount: baseDisc, otherDiscount: otherDisc, discount, total };
  }

  // [v420] Multi-Tab Auth Sync Channel
  const _studentAuthSyncChannel = (typeof BroadcastChannel === 'function') ? new BroadcastChannel('oca_student_auth_sync') : null;
  // [v419] 60-second SWR Cache for static/config fee_settings batch
  const _feeConfigSwr = { ts: 0, rows: null };
  async function fetchBatchedConfigFeeSettings(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && _feeConfigSwr.rows && (now - _feeConfigSwr.ts) < 60000) {
      return { data: _feeConfigSwr.rows, error: null };
    }
    if (!forceRefresh) {
      const lsCached = readLsSwr('fee_cfg_v1', LS_SWR_TTL_MS);
      if (Array.isArray(lsCached)) {
        _feeConfigSwr.ts = now;
        _feeConfigSwr.rows = lsCached;
        return { data: lsCached, error: null };
      }
    }
    const staticKeys = [
      'active_academic_term', 'regFee', 'cardFee', 'hsk_result_shipping_fee', 'otherRegFee', 'shippingFee', 'shippingFeeCalcMode', 'discountNormal', 'discountKids', 'discount_kids',
      'discountOther', 'lateRegPenalty', 'lateRegPenaltyKids', 'shipping_fee', 'textbook_shipping',
      'idle_timeout_minutes', 'cfg_cashier_payee', 'online_enroll_schedule', 'online_enroll_schedule_new'
    ];
    const orExpr = [
      `key.in.(${staticKeys.join(',')})`,
      'key.like.kiosk_cat_lock:%',
      'key.like.course_disc_%',
      'key.like.disc_rule_%',
      'key.like.course_audience_%',
      'key.like.course_mode_%',
      'key.like.course_terms_%',
      'key.like.sched_terms_%',
      'key.like.school_profile_%',
      'key.like.bank_payment_%',
      'key.like.receipt_footer_%',
      'key.like.course_next_%',
      'key.like.term_enroll_win_%',
      'key.like.exam_%',
      'key.like.tb:%',
      'key.like.custom_fee_%',
      'key.like.course_late_penalty_%',
      'key.like.late_penalty_rule_%'
    ].join(',');
    const res = await _sb.from('fee_settings').select('key,name,amount,mode,start_date,end_date').or(orExpr);
    if (!res.error && Array.isArray(res.data)) {
      _feeConfigSwr.ts = now;
      _feeConfigSwr.rows = res.data;
      writeLsSwr('fee_cfg_v1', res.data);
    }
    return res;
  }

  const _appConfigSwr = { ts: 0, rows: null };
  async function fetchStudentAppSettings(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && _appConfigSwr.rows && (now - _appConfigSwr.ts) < 60000) {
      return { data: _appConfigSwr.rows, error: null };
    }
    if (!forceRefresh) {
      const lsCached = readLsSwr('app_cfg_v1', LS_SWR_TTL_MS);
      if (Array.isArray(lsCached)) {
        _appConfigSwr.ts = now;
        _appConfigSwr.rows = lsCached;
        return { data: lsCached, error: null };
      }
    }
    try {
      const res = await _sb.from('app_settings').select('key,value').in('key', ['idle_timeout_minutes', 'slip_guard_config', 'pwa_force_reload_ts']);
      if (!res.error && Array.isArray(res.data)) {
        _appConfigSwr.ts = now;
        _appConfigSwr.rows = res.data;
        writeLsSwr('app_cfg_v1', res.data);
      }
      return res;
    } catch (err) {
      return { data: null, error: err };
    }
  }

  function handlePwaForceReloadTs(tsVal) {
    const ts = Number(tsVal || 0);
    if (!ts || !Number.isFinite(ts)) return;
    try {
      const seenKey = 'oca_student_force_reload_seen';
      const rawSeen = localStorage.getItem(seenKey);
      if (rawSeen === null) {
        localStorage.setItem(seenKey, String(ts));
        return;
      }
      const seenTs = Number(rawSeen || 0);
      if (ts > seenTs && ts > (Date.now() - 86400000)) {
        localStorage.setItem(seenKey, String(ts));
        const regVisible = !document.getElementById('viewStudentRegister')?.classList.contains('st-hidden');
        if (regVisible || _camStream) return;
        try { sessionStorage.setItem('oca_student_just_updated', '1'); saveStudentUpdateHandoff(); } catch (_) {}
        global.location.reload();
      }
    } catch (_) {}
  }

  function resolveRoundOpenDate(schedStr) {
    const map = _dbTermMeta && _dbTermMeta.roundOpenDates;
    const fallback = (_dbTermMeta && _dbTermMeta.dateFrom) || (_termInfo && _termInfo.dateFrom) || '';
    if (!map || !Object.keys(map).length) return fallback;
    const raw = String(schedStr || '').trim();
    const m = raw.match(/SCH-\d+/i);
    if (m && map[m[0].toUpperCase()]) return map[m[0].toUpperCase()];
    const rawUpper = raw.toUpperCase();
    if (rawUpper && map[rawUpper]) return map[rawUpper];
    if (rawUpper) {
      for (const [k, v] of Object.entries(map)) {
        const kUp = String(k || '').trim().toUpperCase();
        if (kUp && (rawUpper === kUp || rawUpper.includes(kUp))) return v;
      }
    }
    if (Array.isArray(_schedules) && _schedules.length > 0 && raw) {
      const idx = _schedules.findIndex((s) => {
        const nm = String((s && s.name) || '').trim();
        const dt = String((s && s.day_time) || '').trim();
        return (nm && raw.includes(nm)) || (dt && raw.includes(dt));
      });
      if (idx >= 0) {
        const keyGuess = 'SCH-' + String(idx + 1).padStart(2, '0');
        if (map[keyGuess]) return map[keyGuess];
      }
    }
    return fallback;
  }

  async function loadStudentAppData(forceRefresh = false) {
    if (!_sb || !_student) return;
    const sid = String(_student.student_id || '').trim();
    await hydrateStudentJwtSession().catch(() => {});
    if (!_student || String(_student.student_id || '').trim() !== sid) return;
    const cachedCourses = !forceRefresh ? readLsSwr('courses_v1', LS_SWR_TTL_MS) : null;
    const cachedScheds = !forceRefresh ? readLsSwr('schedules_v1', LS_SWR_TTL_MS) : null;
    const _safeQ = (p) => Promise.resolve(p).catch(err => ({ data: null, error: err || new Error('network_error') }));
    const [resSt, resC, resSc, _resRc0, resPend, resNotif, resBatchCfg, resAppCfg] = await Promise.all([
      _safeQ(_sb.from('students').select('*').eq('student_id', sid).maybeSingle()),
      _safeQ(Array.isArray(cachedCourses)
        ? Promise.resolve({ data: cachedCourses, error: null })
        : _sb.from('courses').select('id,code,name,price,linked_book,is_active').eq('is_active', true).order('code', { ascending: true }).then((r) => { if (!r.error && Array.isArray(r.data)) writeLsSwr('courses_v1', r.data); return r; })),
      _safeQ(Array.isArray(cachedScheds)
        ? Promise.resolve({ data: cachedScheds, error: null })
        : _sb.from('schedules').select('id,name,day_time,is_active').eq('is_active', true).order('id', { ascending: true }).then((r) => { if (!r.error && Array.isArray(r.data)) writeLsSwr('schedules_v1', r.data); return r; })),
      _safeQ(_sb.from('receipts').select('id,receipt_no,student_id,buyer_name,item_code,item_name,receipt_type,year_be,term,base_amount,reg_fee,card_fee,other_reg_fee,transfer_fee,shipping_fee,discount_normal,discount_other,grand_total,payment_method,payment_ref,delivery_method,tracking_number,schedule,learning_mode,teacher_name,room,class_group,claim_status,edit_notes,created_at', { count: 'exact' }).eq('student_id', sid).order('created_at', { ascending: false }).limit(100)),
      _safeQ(_sb.from('fee_settings').select('key,name,amount,mode,updated_at').like('key', 'pending_slip%:' + sid)),
      _safeQ(_sb.from('fee_settings').select('key,name,amount,mode,updated_at').eq('key', 'student_notif:' + sid).maybeSingle()),
      _safeQ(fetchBatchedConfigFeeSettings(forceRefresh)),
      fetchStudentAppSettings(forceRefresh)
    ]);
    if (!_student || String(_student.student_id || '').trim() !== sid) return;
    let resRc = _resRc0;
    if (resRc && resRc.error) {
      await hydrateStudentJwtSession(true).catch(() => {});
      if (!_student || String(_student.student_id || '').trim() !== sid) return;
      resRc = await _safeQ(_sb.from('receipts').select('id,receipt_no,student_id,buyer_name,item_code,item_name,receipt_type,year_be,term,base_amount,reg_fee,card_fee,other_reg_fee,transfer_fee,shipping_fee,discount_normal,discount_other,grand_total,payment_method,payment_ref,delivery_method,tracking_number,schedule,learning_mode,teacher_name,room,class_group,claim_status,edit_notes,created_at', { count: 'exact' }).eq('student_id', sid).order('created_at', { ascending: false }).limit(100));
      if (!_student || String(_student.student_id || '').trim() !== sid) return;
    }
    const allCfgRows = (resBatchCfg && Array.isArray(resBatchCfg.data)) ? resBatchCfg.data : [];
    const resLocks = { data: allCfgRows.filter(r => String(r.key || '').startsWith('kiosk_cat_lock:')), error: resBatchCfg.error };
    const resCourseDisc = { data: allCfgRows.filter(r => String(r.key || '').startsWith('course_disc_')), error: resBatchCfg.error };
    const resAud = { data: allCfgRows.filter(r => String(r.key || '').startsWith('course_audience_')), error: resBatchCfg.error };
    const resModes = { data: allCfgRows.filter(r => String(r.key || '').startsWith('course_mode_')), error: resBatchCfg.error };
    const resExams = { data: allCfgRows.filter(r => String(r.key || '').startsWith('exam_')), error: resBatchCfg.error };
    const resTextbooks = { data: allCfgRows.filter(r => String(r.key || '').startsWith('tb:')), error: resBatchCfg.error };
    const resCustomFees = { data: allCfgRows.filter(r => String(r.key || '').startsWith('custom_fee_')), error: resBatchCfg.error };
    const resLatePen = { data: allCfgRows.filter(r => String(r.key || '').startsWith('course_late_penalty_')), error: resBatchCfg.error };
    const resCustomLateRules = { data: allCfgRows.filter(r => String(r.key || '').startsWith('late_penalty_rule_')), error: resBatchCfg.error };
    const resCourseTerms = { data: allCfgRows.filter(r => String(r.key || '').startsWith('course_terms_')), error: resBatchCfg.error };
    const resFees = { data: allCfgRows.filter(r => !String(r.key || '').startsWith('kiosk_cat_lock:') && !String(r.key || '').startsWith('course_disc_') && !String(r.key || '').startsWith('course_audience_') && !String(r.key || '').startsWith('course_mode_') && !String(r.key || '').startsWith('course_terms_') && !String(r.key || '').startsWith('exam_') && !String(r.key || '').startsWith('tb:') && !String(r.key || '').startsWith('custom_fee_') && !String(r.key || '').startsWith('course_late_penalty_') && !String(r.key || '').startsWith('late_penalty_rule_')), error: resBatchCfg.error };

    if (!resSt.error && !resSt.data) {
      logout();
      showToast(t('errAccountMissing'));
      return;
    }
    if (!resSt.error && resSt.data) {
      const stStatus = String(resSt.data.status || 'ACTIVE').toUpperCase();
      if (stStatus === 'SUSPENDED' || stStatus === 'DELETED' || stStatus === 'INACTIVE' || stStatus.includes('ระงับ')) {
        logout();
        showToast(t('errAccountSuspended'));
        return;
      }
      _student = resSt.data;
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ student: _student, needsDobSetup: _needsDobSetup }));
    }

    _courses = Array.isArray(resC.data) ? resC.data : [];
    _schedules = Array.isArray(resSc.data) ? resSc.data : [];
    if (!resRc.error) {
      _receiptsTotalCount = (resRc && typeof resRc.count === 'number') ? resRc.count : 0;
      _receipts = Array.isArray(resRc.data) ? resRc.data.filter(r => String(r.claim_status || '').toUpperCase() !== 'VOIDED' && !String(r.edit_notes || '').includes('[ยกเลิกใบเสร็จ')) : [];
      _receiptsLoaded = true;
    } else {
      console.warn('[loadStudentAppData] receipts query failed:', resRc.error.message || resRc.error);
      _receiptsLoaded = false;
    }
    const pendAll = Array.isArray(resPend.data) ? resPend.data : [];
    _pendingSlips = pendAll.filter(r => r.key && r.key.startsWith('pending_slip:'));
    _pendingSlipMeta = null;
    try {
      const chunkRows = pendAll
        .filter(r => r && r.key && /^pending_slip_c\d+:/i.test(String(r.key)))
        .sort((a, b) => {
          const ia = parseInt((String(a.key).match(/^pending_slip_c(\d+):/i) || [0, '0'])[1], 10) || 0;
          const ib = parseInt((String(b.key).match(/^pending_slip_c(\d+):/i) || [0, '0'])[1], 10) || 0;
          return ia - ib;
        });
      if (chunkRows.length > 0) {
        const joined = chunkRows.map(r => String(r.name || '')).join('');
        const parsedMeta = JSON.parse(joined);
        if (parsedMeta && typeof parsedMeta === 'object') _pendingSlipMeta = parsedMeta;
      }
    } catch (_) {
      _pendingSlipMeta = null;
    }
    _pendingShortfall = pendAll.find(r => r.key === 'pending_slip_var:' + sid && Number(r.amount) > 0) || null;
    _pendingTopupSlip = pendAll.find(r => r.key === 'pending_slip_topup:' + sid) || null;
    _feeRules = {};
    if (Array.isArray(resFees.data)) {
      resFees.data.forEach((r) => { if (r && r.key) _feeRules[r.key] = r; });
    }
    _customFees = Array.isArray(resCustomFees.data) ? resCustomFees.data : [];
    _enrollWindow = _feeRules.online_enroll_schedule || null;
    if (_feeRules.online_enroll_schedule_new) _enrollWindowNew = _feeRules.online_enroll_schedule_new;
    {
      const actTermRaw = (_feeRules.active_academic_term && _feeRules.active_academic_term.name) || '';
      const actM = String(actTermRaw).match(/(\d{4})[:\/\-]([1-5])/);
      const winKey = actM ? `term_enroll_win_${actM[1]}_${actM[2]}` : '';
      const winRow = winKey ? _feeRules[winKey] : null;
      if (winRow && winRow.name) {
        const p = String(winRow.name).split('|');
        const gRetMode = String((_feeRules.online_enroll_schedule && _feeRules.online_enroll_schedule.mode) || 'SCHEDULED').split('|')[0];
        if (gRetMode === 'SCHEDULED' && (p[0] || p[1])) {
          _enrollWindow = { ...(_feeRules.online_enroll_schedule || {}), mode: 'SCHEDULED|00:00|00:00', start_date: p[0] || null, end_date: p[1] || null };
        }
        const gNewMode = String((_feeRules.online_enroll_schedule_new && _feeRules.online_enroll_schedule_new.mode) || 'SCHEDULED').split('|')[0];
        if (gNewMode === 'SCHEDULED' && (p[2] || p[3])) {
          _enrollWindowNew = { ...(_feeRules.online_enroll_schedule_new || {}), mode: 'SCHEDULED|00:00|00:00', start_date: p[2] || null, end_date: p[3] || null };
        }
      }
    }
    if (global.OcaCentralHub && typeof global.OcaCentralHub.hydrateFromRows === 'function') {
      global.OcaCentralHub.hydrateFromRows(allCfgRows);
    }
    _courseTermsByYearCode = {};
    _schedTermsMap = {};
    if (Array.isArray(resCourseTerms.data)) {
      resCourseTerms.data.forEach((r) => {
        const m = String((r && r.key) || '').match(/^course_terms_(\d{4})_(.+)$/i);
        if (!m) return;
        const k = `${m[1]}_${String(m[2]).trim().toUpperCase()}`;
        const arr = String(r.name || '').split(',').map(x => Number(x.trim())).filter(n => n >= 1 && n <= 5);
        _courseTermsByYearCode[k] = arr;
      });
    }
    if (Array.isArray(allCfgRows)) {
      allCfgRows.forEach((r) => {
        const m = String((r && r.key) || '').match(/^sched_terms_(\d{4})_(.+)$/i);
        if (!m) return;
        const k = `${m[1]}_${String(m[2]).trim()}`;
        _schedTermsMap[k] = String(r.name || '').split(',').map(x => Number(x.trim())).filter(n => n >= 1 && n <= 5);
      });
    }
    _courseDiscounts = {};
    _courseLatePenalties = {};
    _customLatePenaltyRules = Array.isArray(resCustomLateRules.data) ? resCustomLateRules.data : [];
    if (Array.isArray(resCourseDisc.data)) {
      resCourseDisc.data.forEach((r) => { if (r && r.key) _courseDiscounts[r.key] = r; });
    }
    if (Array.isArray(resLatePen.data)) {
      resLatePen.data.forEach((r) => { if (r && r.key) _courseLatePenalties[r.key] = r; });
    }
    _courseAudiences = {};
    if (Array.isArray(resAud.data)) {
      resAud.data.forEach((r) => { if (r && r.key) _courseAudiences[r.key] = r.name || ''; });
    }
    _courseModes = {};
    if (Array.isArray(resModes.data)) {
      resModes.data.forEach((r) => { if (r && r.key) { _courseModes[r.key] = r.name || ''; _courseModes[r.key.replace('course_mode_', '').toUpperCase()] = r.name || ''; } });
    }
    const mapLockKeyToStudentCat = (rawKey) => {
      const k = String(rawKey || '').trim().toLowerCase();
      if (!k) return '';
      if (k === 'textbooks' || k.includes('ตำรา') || k.includes('book')) return 'BOOKS';
      if (k === 'exam' || k.includes('สอบวัดความรู้') || k === 'สอบ') return 'EXAM';
      if (k.includes('เด็ก') || k === 'kids') return 'KIDS';
      if (k.includes('ขั้นต้น') || k === 'beg' || k === 'beginner') return 'BEG';
      if (k.includes('ขั้นกลาง') || k === 'int' || k === 'intermediate') return 'INT';
      if (k.includes('ขั้นสูง') || k === 'adv' || k === 'advanced') return 'ADV';
      if (k.includes('สนทนา') || k === 'convo' || k === 'conversation') return 'CONVO';
      if (k.includes('hsk')) return 'HSK';
      if (k.includes('ศิลป') || k === 'art') return 'ART';
      if (k.includes('ดนตรี') || k === 'music') return 'MUSIC';
      return k.toUpperCase();
    };
    _lockedCategories = new Set();
    if (Array.isArray(resLocks.data)) {
      resLocks.data.forEach((r) => {
        if (r && r.key && (Number(r.amount) === 1 || String(r.mode || '').toLowerCase() === 'locked')) {
          const mappedCat = mapLockKeyToStudentCat(r.key.replace('kiosk_cat_lock:', ''));
          if (mappedCat) _lockedCategories.add(mappedCat);
        }
      });
    }
    if (resExams && Array.isArray(resExams.data) && resExams.data.length > 0) {
      const examMetaMap = {}; const examWinMap = {}; const examSeatMap = {};
      resExams.data.forEach((r) => {
        if (r && r.key && r.key.startsWith('exam_meta:')) examMetaMap[r.key.replace('exam_meta:', '')] = String(r.name || '').trim();
        else if (r && r.key && r.key.startsWith('exam_window:')) examWinMap[r.key.replace('exam_window:', '')] = { regOpenDate: r.start_date || '', regCloseDate: r.end_date || '' };
        else if (r && r.key && r.key.startsWith('exam_seat:')) examSeatMap[r.key.replace('exam_seat:', '').trim()] = { maxSeats: Math.max(0, Number(r.amount || 0)), locked: String(r.mode || '').toLowerCase() === 'locked' };
      });
      let seatUsageMap = {};
      try {
        let hasJwt = false;
        if (_sb && _sb.auth && typeof _sb.auth.getSession === 'function') {
          const { data: sessData } = await _sb.auth.getSession();
          hasJwt = Boolean(sessData && sessData.session && sessData.session.access_token);
        }
        let rpcFailed = !hasJwt;
        if (hasJwt) {
          const useRes = await _sb.rpc('get_exam_seat_usage');
          if (useRes && useRes.error) {
            console.warn('[ExamSeatUsage] RPC warning:', useRes.error.message || useRes.error);
            rpcFailed = true;
          } else if (useRes && useRes.data && typeof useRes.data === 'object') {
            seatUsageMap = useRes.data;
          }
        }
        if (rpcFailed) {
          const brRes = await callStudentAuthBridge({ action: 'exam_seat_usage' }, 6000);
          if (brRes && brRes.ok && brRes.data && brRes.data.success && brRes.data.usage && typeof brRes.data.usage === 'object') {
            seatUsageMap = brRes.data.usage;
          } else if (brRes && !brRes.ok) {
            console.warn('[ExamSeatUsage] bridge fallback warning:', brRes.status, brRes.data && brRes.data.message);
          }
        }
      } catch (seatEx) {
        console.warn('[ExamSeatUsage] exception:', seatEx && seatEx.message ? seatEx.message : seatEx);
      }
      const existingCodes = new Set(_courses.map(c => String(c.code || '').toUpperCase()));
      resExams.data.forEach((r) => {
        if (!r || !r.key || !r.key.startsWith('exam_cfg:')) return;
        if (String(r.mode || '').toLowerCase() === 'disabled') return;
        const suffix = r.key.replace('exam_cfg:', '').trim();
        const parts = String(r.name || '').split('|').map(x => x.trim());
        const grp = parts[0] || 'สอบวัดระดับภาษาจีน';
        const lvl = (parts[1] || suffix).replace(/\+HSKK[0-9A-Za-z]*/gi, '').trim();
        const fmt = parts[2] || '';
        const examTime = parts[3] || '';
        const examRoom = parts[4] || '';
        const examCode = ('EXAM-' + suffix).toUpperCase();
        if (existingCodes.has(examCode)) return;
        const seatCfg = examSeatMap[suffix] || { maxSeats: 0, locked: false };
        const booked = Number(seatUsageMap[suffix.toLowerCase()] || seatUsageMap[`${lvl.toLowerCase()}|${fmt.toLowerCase()}`] || 0);
        const isFull = seatCfg.maxSeats > 0 && booked >= seatCfg.maxSeats;
        const title = [grp, lvl, fmt].filter(Boolean).join(' • ') + (r.start_date ? ` (${r.start_date})` : '');
        _courses.push({
          id: 'EXAM_' + suffix,
          code: examCode,
          name: title,
          price: Number(r.amount || 0),
          level: 'EXAM',
          _isExamItem: true,
          _examMeta: {
            group: grp,
            level: lvl,
            format: fmt,
            examDate: r.start_date || '',
            admitCardDate: r.end_date || '',
            regOpenDate: (examWinMap[suffix] && examWinMap[suffix].regOpenDate) || '',
            regCloseDate: (examWinMap[suffix] && examWinMap[suffix].regCloseDate) || '',
            time: examTime,
            room: examRoom,
            note: examMetaMap[suffix] || '',
            maxSeats: seatCfg.maxSeats,
            booked,
            locked: seatCfg.locked,
            isFull
          }
        });
      });
    }
    if (resTextbooks && Array.isArray(resTextbooks.data) && resTextbooks.data.length > 0) {
      const existingBookCodes = new Set(_courses.map(c => String(c.code || '').toUpperCase()));
      resTextbooks.data.forEach((r) => {
        if (!r || !r.key || !r.key.startsWith('tb:')) return;
        const tbMode = String(r.mode || '').trim();
        if (tbMode.toLowerCase() === 'disabled' || tbMode.toLowerCase() === 'inactive') return;
        const stockPart = tbMode.split('|')[0].trim();
        const stockNum = /^\d+$/.test(stockPart) ? Number(stockPart) : 99;
        const tbCode = r.key.replace(/^tb:/, '').trim().toUpperCase();
        const tbPrice = Number(r.amount || 0);
        if (!tbCode || tbPrice <= 0 || existingBookCodes.has(tbCode)) return;
        existingBookCodes.add(tbCode);
        _courses.push({
          id: 'TB_' + tbCode,
          code: tbCode,
          name: String(r.name || tbCode).trim(),
          price: tbPrice,
          level: 'BOOKS',
          _isBookItem: true,
          _stock: stockNum
        });
      });
    }
    const appCfgMap = {};
    if (resAppCfg && Array.isArray(resAppCfg.data)) {
      resAppCfg.data.forEach((r) => { if (r && r.key) appCfgMap[r.key] = r.value; });
    }
    const idleVal = appCfgMap.idle_timeout_minutes !== undefined
      ? Number(appCfgMap.idle_timeout_minutes)
      : (_feeRules.idle_timeout_minutes ? Number(_feeRules.idle_timeout_minutes.amount) : 0);
    if (idleVal >= 5) {
      const mins = Math.min(240, Math.max(5, idleVal));
      _idleTimeoutMs = mins * 60 * 1000;
    }
    const slipGuardVal = appCfgMap.slip_guard_config;
    let resolvedBankName = '';
    let resolvedBankHolder = '';
    let resolvedBankNo = '';
    if (slipGuardVal && typeof slipGuardVal === 'object') {
      resolvedBankName = String(slipGuardVal.bankName || '').trim();
      resolvedBankHolder = String(slipGuardVal.bankAccountName || '').trim();
      resolvedBankNo = String(slipGuardVal.bankAccountNo || '').trim();
    }
    const chBank = (global.OcaCentralHub && typeof global.OcaCentralHub.getBankPayment === 'function')
      ? global.OcaCentralHub.getBankPayment()
      : null;
    if (chBank) {
      const cbName = String(chBank.bankName || '').trim();
      const cbHolder = String(chBank.accountName || chBank.accountHolder || '').trim();
      const cbNo = String(chBank.accountNo || '').trim();
      if (cbName && (chBank.hasDbBankName || !resolvedBankName)) resolvedBankName = cbName;
      if (cbHolder && (chBank.hasDbAccountName || !resolvedBankHolder)) resolvedBankHolder = cbHolder;
      if (cbNo && (chBank.hasDbAccountNo || !resolvedBankNo)) resolvedBankNo = cbNo;
    }
    if (resolvedBankName || resolvedBankHolder) {
      _bankAccountInfo = [resolvedBankName, resolvedBankHolder].filter(Boolean).join(' • ');
    }
    _bankAccountNo = resolvedBankNo;
    if (appCfgMap.pwa_force_reload_ts !== undefined) {
      handlePwaForceReloadTs(appCfgMap.pwa_force_reload_ts);
    }
    if (_feeRules.cfg_cashier_payee && _feeRules.cfg_cashier_payee.name) {
      const payeeName = String(_feeRules.cfg_cashier_payee.name).trim();
      const payeeMode = String(_feeRules.cfg_cashier_payee.mode || '').toLowerCase();
      if (payeeName && payeeMode !== 'dynamic' && !payeeName.includes('ตามผู้ใช้ที่ล็อกอิน')) {
        _bankAccountInfo = payeeName;
      }
    }
    const bankEl = document.getElementById('lblCheckoutBankAccount');
    if (bankEl) bankEl.textContent = _bankAccountInfo;
    const topupBankEl = document.getElementById('lblTopupBankInfo');
    if (topupBankEl) topupBankEl.textContent = _bankAccountInfo;
    const topupNoEl = document.getElementById('lblTopupBankNo');
    if (topupNoEl && _bankAccountNo) { topupNoEl.textContent = _bankAccountNo; topupNoEl.classList.remove('st-hidden'); }
    if (global.OcaCentralHub && typeof global.OcaCentralHub.applyLiveDomBindings === 'function') {
      try { global.OcaCentralHub.applyLiveDomBindings(); } catch (_) {}
    }
    syncBankAccountNoDisplays();
    const shipRow = _feeRules.shippingFee || _feeRules.shipping_fee || _feeRules.textbook_shipping;
    _shippingFee = (shipRow && isFeeRuleActive(shipRow)) ? Number(shipRow.amount) : 0;
    const shipCalcRow = _feeRules.shippingFeeCalcMode;
    _shippingCalcMode = (global.OcaPricingEngine && typeof global.OcaPricingEngine.resolveShippingCalcMode === 'function')
      ? global.OcaPricingEngine.resolveShippingCalcMode(_feeRules)
      : ((shipCalcRow && shipCalcRow.mode === 'per_order') ? 'per_order' : 'per_item');

    const activeTerm = await resolveActiveYearTerm();
    if (!_student || String(_student.student_id || '').trim() !== sid) return;
    _activeYearTerm = { yearBE: Number(activeTerm && activeTerm.yearBE) || 0, term: Number(activeTerm && activeTerm.term) || 0 };
    await loadLecturerAndTermMeta(activeTerm.yearBE, activeTerm.term);
    if (!_student || String(_student.student_id || '').trim() !== sid) return;

    _notifs = [];
    _latestRejectReason = '';
    if (resNotif && resNotif.data) {
      _notifs.push(resNotif.data);
      const nMode = String(resNotif.data.mode || '').toUpperCase();
      const nName = String(resNotif.data.name || '').trim();
      if (nMode === 'SLIP_REJECTED' || nName.includes('ปฏิเสธ') || nName.toLowerCase().includes('reject')) {
        _latestRejectReason = nName;
      }
    }
    _receipts.slice(0, 5).forEach(r => {
      _notifs.push({
        key: 'rc_' + r.receipt_no,
        name: '#' + r.receipt_no + ' • ' + (r.item_name || r.item_code || ''),
        amount: r.grand_total,
        mode: r.claim_status || 'PENDING',
        updated_at: r.created_at
      });
    });

    await loadNoticeBoard();
    if (!_student || String(_student.student_id || '').trim() !== sid) return;
    updateNotifBadge();
    renderHeaderAndProfile();

    syncHomePendingBadge();

    restoreCartFromSession();
    renderEnrollCategories();
    renderCoursesGrid();
    renderScheduleTab();
    renderFinanceTab();
    renderHomeSlipRejectedBanner();
    if (hasActiveSlipRejection()) {
      const ackKey = 'oca_st_ack_reject_' + String(_student.student_id || '');
      const rejSig = String(_latestRejectReason || 'SLIP_REJECTED');
      try {
        if (sessionStorage.getItem(ackKey) !== rejSig) {
          sessionStorage.setItem(ackKey, rejSig);
          setTimeout(() => {
            if (!_student || String(_student.student_id || '').trim() !== sid) return;
            showStudentDialog({
              mode: 'confirm',
              tone: 'danger',
              title: t('slipRejectModalTitle'),
              message: _latestRejectReason || t('slipRejectedTitle'),
              confirmText: t('slipRejectModalResubmit'),
              cancelText: t('dlgAck'),
              onConfirm: () => switchTab('enroll')
            });
          }, 350);
        }
      } catch (_) {}
    }
  }

  function detectCategory(c) {
    if (global.OcaSharedUtils && typeof global.OcaSharedUtils.detectCourseCategory === 'function') {
      return global.OcaSharedUtils.detectCourseCategory(c);
    }
    if (c && c._isBookItem) return 'BOOKS';
    const codeUp = String((c && c.code) || '').toUpperCase().trim();
    if (c && (c._isExamItem || /^EXAM[-_]/i.test(codeUp))) return 'EXAM';
    const txt = ((c && c.code || '') + ' ' + (c && c.name || '') + ' ' + (c && c.level || '')).toLowerCase();
    if (txt.includes('ตำรา') || txt.includes('หนังสือ') || txt.includes('book') || /^TB/.test(codeUp)) return 'BOOKS';
    if (txt.includes('hsk')) return 'HSK';
    if (txt.includes('สอบ') || txt.includes('exam') || txt.includes('test')) return 'EXAM';
    if (txt.includes('เด็ก') || txt.includes('kid') || txt.includes('เยาวชน') || /^K\d/.test(codeUp)) return 'KIDS';
    if (txt.includes('สนทนา') || txt.includes('convo') || txt.includes('สื่อสาร')) return 'CONVO';
    if (txt.includes('ศิลป') || txt.includes('วาด') || txt.includes('พู่กัน') || txt.includes('เขียนอักษร')) return 'ART';
    if (txt.includes('ดนตรี') || txt.includes('กู่เจิง') || txt.includes('ขลุ่ย') || txt.includes('ผีผา')) return 'MUSIC';
    if (txt.includes('ขั้นสูง') || txt.includes('ระดับสูง') || txt.includes('advanced') || /^OC3|^C3/.test(codeUp)) return 'ADV';
    if (txt.includes('ขั้นกลาง') || txt.includes('ระดับกลาง') || txt.includes('intermediate') || /^OC2|^C2/.test(codeUp)) return 'INT';
    if (txt.includes('ขั้นต้น') || txt.includes('ระดับต้น') || txt.includes('beginner') || txt.includes('พื้นฐาน') || txt.includes('พินอิน') || /^OC1|^C1/.test(codeUp)) return 'BEG';
    return 'OTHER';
  }

  function isCourseOpenInActiveTerm(c) {
    if (!c) return false;
    const cat = detectCategory(c);
    if (cat === 'EXAM' || cat === 'BOOKS') return true;
    let actY = Number((_activeYearTerm && _activeYearTerm.yearBE) || (_dbTermMeta && _dbTermMeta.yearBE) || 0);
    let actT = Number((_activeYearTerm && _activeYearTerm.term) || (_dbTermMeta && _dbTermMeta.term) || 0);
    if ((!actY || !actT) && _feeRules && _feeRules.active_academic_term && _feeRules.active_academic_term.name) {
      const m = String(_feeRules.active_academic_term.name).match(/(\d{4})[:\/\-]([1-5])/);
      if (m) { actY = Number(m[1]); actT = Number(m[2]); }
    }
    if (!actY || !actT) return true;
    const codeUp = String(c.code || c.id || '').trim().toUpperCase();
    const key = `${actY}_${codeUp}`;
    if (!Object.prototype.hasOwnProperty.call(_courseTermsByYearCode, key)) return true;
    return _courseTermsByYearCode[key].includes(Number(actT));
  }

  function renderEnrollCategories() {
    const box = document.getElementById('boxEnrollCategories');
    if (!box) return;
    const learnedCodes = new Set(_receipts.map(r => String(r.item_code || '').toUpperCase()).filter(Boolean));
    const openCourses = _courses.filter(isCourseOpenInActiveTerm);
    const counts = { ALL: openCourses.length, LEARNED: learnedCodes.size };
    openCourses.forEach((c) => {
      const cat = detectCategory(c);
      counts[cat] = (counts[cat] || 0) + 1;
    });
    const labels = {
      th: { ALL: 'ทั้งหมด', LEARNED: 'คอร์สที่เรียนแล้ว', BOOKS: 'ซื้อตำราเรียน', EXAM: 'สอบวัดความรู้ภาษาจีน', KIDS: 'คอร์สเด็ก', BEG: 'คอร์สขั้นต้น', INT: 'คอร์สขั้นกลาง', ADV: 'คอร์สขั้นสูง', CONVO: 'คอร์สสนทนา', HSK: 'ติวสอบวัดระดับ HSK', ART: 'ศิลป์ (วาดภาพ/เขียนอักษร)', MUSIC: 'ดนตรีจีน', OTHER: 'คอร์สทั่วไป/อื่นๆ' },
      en: { ALL: 'All Courses', LEARNED: 'Completed', BOOKS: 'Textbooks', EXAM: 'Proficiency Exam', KIDS: 'Kids', BEG: 'Beginner', INT: 'Intermediate', ADV: 'Advanced', CONVO: 'Conversation', HSK: 'HSK Prep', ART: 'Chinese Art', MUSIC: 'Chinese Music', OTHER: 'Other Courses' },
      zh: { ALL: '全部课程', LEARNED: '已学课程', BOOKS: '购买教材', EXAM: '汉语水平测试', KIDS: '少儿汉语', BEG: '初级课程', INT: '中级课程', ADV: '高级课程', CONVO: '口语会话', HSK: 'HSK 辅导', ART: '书画艺术', MUSIC: '中国民乐', OTHER: '综合课程' }
    };
    const shortLabels = {
      th: { ALL: 'ทั้งหมด', LEARNED: 'เรียนแล้ว', BOOKS: 'ตำรา', EXAM: 'สอบวัดผล', KIDS: 'เด็ก', BEG: 'ขั้นต้น', INT: 'ขั้นกลาง', ADV: 'ขั้นสูง', CONVO: 'สนทนา', HSK: 'ติว HSK', ART: 'ศิลป์', MUSIC: 'ดนตรี', OTHER: 'อื่นๆ' },
      en: { ALL: 'All', LEARNED: 'Done', BOOKS: 'Books', EXAM: 'Exam', KIDS: 'Kids', BEG: 'Beginner', INT: 'Interm.', ADV: 'Adv.', CONVO: 'Convo', HSK: 'HSK', ART: 'Art', MUSIC: 'Music', OTHER: 'Other' },
      zh: { ALL: '全部', LEARNED: '已学', BOOKS: '教材', EXAM: '考试', KIDS: '少儿', BEG: '初级', INT: '中级', ADV: '高级', CONVO: '会话', HSK: 'HSK', ART: '书画', MUSIC: '民乐', OTHER: '其他' }
    };
    const icons = {
      ALL: 'fa-layer-group', LEARNED: 'fa-circle-check', BOOKS: 'fa-book', EXAM: 'fa-file-signature',
      KIDS: 'fa-child-reaching', BEG: 'fa-seedling', INT: 'fa-user-graduate', ADV: 'fa-graduation-cap',
      CONVO: 'fa-comments', HSK: 'fa-award', ART: 'fa-paintbrush', MUSIC: 'fa-music', OTHER: 'fa-shapes'
    };
    const dotColors = {
      ALL: '#047857', LEARNED: '#0F766E', BOOKS: '#15803D', EXAM: '#A16207',
      KIDS: '#D97706', BEG: '#059669', INT: '#2563EB', ADV: '#4F46E5',
      CONVO: '#0891B2', HSK: '#DC2626', ART: '#DB2777', MUSIC: '#7C3AED', OTHER: '#475569'
    };
    const l = labels[_currentLang] || labels.th;
    const sl = shortLabels[_currentLang] || shortLabels.th;
    const ids = ['ALL', 'LEARNED', 'BOOKS', 'EXAM', 'KIDS', 'BEG', 'INT', 'ADV', 'CONVO', 'HSK', 'ART', 'MUSIC', 'OTHER'].filter(id => id !== 'HSK' || (counts.HSK || 0) > 0);
    box.innerHTML = ids.map(id => {
      const isLocked = _lockedCategories.has(id);
      return `<button type="button" class="st-cat-btn ${_activeCat === id ? 'active' : ''}" onclick="OcaStudentPortal.selectCategory('${id}')">` +
      `<span style="display:inline-flex;align-items:center;gap:7px;"><span class="oca-cat-dot" style="background:${_activeCat === id ? '#FDE68A' : (dotColors[id] || '#047857')};"></span><i class="fa-solid ${isLocked ? 'fa-lock' : icons[id]}"></i><span class="oca-cat-lbl-full">${esc(l[id])}</span><span class="oca-cat-lbl-short">${esc(sl[id] || l[id])}</span></span>` +
      `<span style="font-size:11px;font-weight:800;padding:1px 7px;border-radius:999px;background:${_activeCat === id ? 'rgba(255,255,255,0.2)' : '#F1F5F9'};color:${_activeCat === id ? '#FFFFFF' : '#475569'};">${counts[id] || 0}</span>` +
      `</button>`;
    }).join('');
  }

  function selectCategory(catId) {
    if (_lockedCategories.has(catId)) {
      showToast(t('errCategoryLocked'));
      return;
    }
    _activeCat = catId;
    renderEnrollCategories();
    renderCoursesGrid();
  }

  function renderCartBar() {
    const bar = document.getElementById('boxStudentCartBar');
    if (!bar) return;
    const enrollPanel = document.getElementById('tabPanel_enroll');
    const isEnrollActive = Boolean(enrollPanel && !enrollPanel.classList.contains('st-hidden'));
    if (!_cart.length) {
      bar.classList.add('st-hidden');
      closeCartDrawer();
      return;
    }
    const sum = _cart.reduce((acc, c) => acc + Number((c && c.price) || 0), 0);
    const totalStr = '฿' + sum.toLocaleString('en-US');
    const cntEl = document.getElementById('lblCartCount');
    const totEl = document.getElementById('lblCartTotal');
    if (cntEl) cntEl.textContent = String(_cart.length);
    if (totEl) totEl.textContent = totalStr;
    bar.classList.toggle('st-hidden', !isEnrollActive);

    const drawerCnt = document.getElementById('lblCartDrawerCount');
    const drawerTot = document.getElementById('lblCartDrawerTotal');
    const drawerList = document.getElementById('boxCartDrawerList');
    if (drawerCnt) drawerCnt.textContent = `${_cart.length} ${t('itemsUnit')}`;
    if (drawerTot) drawerTot.textContent = totalStr;
    if (drawerList) {
      drawerList.innerHTML = _cart.map((c) => {
        const cKey = String(c.id || c.code || '');
        const cCode = String(c.code || cKey).toUpperCase();
        const cName = translateStudentCourseName(c.name || cCode, _currentLang);
        const cPrice = '฿' + Number(c.price || 0).toLocaleString('en-US');
        return `
          <div class="oca-cart-sheet-item">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
              <span class="oca-cart-sheet-code">${esc(cCode)}</span>
              <div style="min-width:0;flex:1;">
                <div style="font-size:13px;font-weight:700;line-height:1.3;word-break:break-word;">${esc(cName)}</div>
                <div class="st-accent-text" style="font-size:12.5px;font-weight:800;font-family:monospace;margin-top:2px;">${esc(cPrice)}</div>
              </div>
            </div>
            <button type="button" class="oca-cart-sheet-rm" aria-label="Remove" onclick="OcaStudentPortal.toggleCartItem('${esc(cKey)}')">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>`;
      }).join('');
    }
  }

  function openCartDrawer() {
    if (!_cart.length) {
      showToast(t('cartEmptyToast'));
      return;
    }
    pushStudentHistoryGuard('modal:cart');
    renderCartBar();
    document.getElementById('modalStudentCartDrawer')?.classList.remove('st-hidden');
  }

  function closeCartDrawer() {
    document.getElementById('modalStudentCartDrawer')?.classList.add('st-hidden');
  }

  function persistCartToSession() {
    try {
      const sid = String((_student && _student.student_id) || '').trim();
      if (!sid) { sessionStorage.removeItem(CART_KEY); return; }
      const ids = _cart.map(x => String(x.id || x.code || '')).filter(Boolean);
      if (ids.length) sessionStorage.setItem(CART_KEY, JSON.stringify({ sid, ids }));
      else sessionStorage.removeItem(CART_KEY);
    } catch (_) {}
  }

  function restoreCartFromSession() {
    try {
      const raw = sessionStorage.getItem(CART_KEY);
      if (!raw || !_student || !_student.student_id) return;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.sid !== String(_student.student_id).trim() || !Array.isArray(parsed.ids)) return;
      const paidCodes = getCurrentTermPaidCourseCodes();
      _cart = parsed.ids
        .map(id => _courses.find(x => String(x.id || x.code) === String(id)))
        .filter(c => {
          if (!c) return false;
          const cat = detectCategory(c);
          if (_lockedCategories.has(cat)) return false;
          const codeUp = String(c.code || '').trim().toUpperCase();
          return !codeUp || !paidCodes.has(codeUp);
        });
    } catch (_) {}
  }

  function getMissingHskProfileFields() {
    if (!_student) return [];
    const ext = (decodeStudentExtNotes(_student.notes || '').ext || {});
    const lang = _currentLang === 'en' ? 'en' : (_currentLang === 'zh' ? 'zh' : 'th');
    const L = {
      th: {
        nameTh: 'ชื่อ-นามสกุล (ภาษาไทย)',
        nameEn: 'ชื่อ-นามสกุล (ภาษาอังกฤษ พิมพ์ใหญ่)',
        idNo: 'เลขบัตรประชาชน / พาสปอร์ต',
        dob: 'วันเดือนปีเกิด',
        nationality: 'สัญชาติ',
        email: 'อีเมล (Email)',
        lineId: 'LINE ID',
        phone: 'เบอร์โทรศัพท์',
        duration: 'ระยะเวลาที่เรียนภาษาจีน',
        idCopy: 'สำเนาบัตรประชาชน / พาสปอร์ต',
        photo: 'รูปถ่ายหน้าตรง (สำหรับบัตรสอบ HSK/YCT)'
      },
      en: {
        nameTh: 'Full Name (Thai)',
        nameEn: 'Full Name (English, UPPERCASE)',
        idNo: 'Citizen ID / Passport No.',
        dob: 'Date of Birth',
        nationality: 'Nationality',
        email: 'Email',
        lineId: 'LINE ID',
        phone: 'Phone Number',
        duration: 'Chinese Study Duration',
        idCopy: 'National ID / Passport Copy',
        photo: 'Portrait Photo (for HSK/YCT Exam Ticket)'
      },
      zh: {
        nameTh: '泰文姓名',
        nameEn: '英文姓名（大写）',
        idNo: '身份证号 / 护照号',
        dob: '出生日期',
        nationality: '国籍',
        email: '电子邮箱',
        lineId: 'LINE ID',
        phone: '联系电话',
        duration: '中文学习时长',
        idCopy: '身份证 / 护照复印件',
        photo: '正面证件照（准考证用）'
      }
    }[lang];
    const missing = [];
    if (!String(_student.full_name || '').trim()) missing.push({ key: 'full_name', label: L.nameTh, targetId: 'profFullName' });
    if (!String(ext.full_name_en || '').trim()) missing.push({ key: 'full_name_en', label: L.nameEn, targetId: 'profFullNameEn' });
    if (!String(_student.citizen_id || _student.passport_no || '').trim()) missing.push({ key: 'id_no', label: L.idNo, targetId: 'profCitizenId' });
    if (!String(_student.birth_date || '').trim()) missing.push({ key: 'birth_date', label: L.dob, targetId: 'profDob' });
    if (!String(_student.nationality || '').trim()) missing.push({ key: 'nationality', label: L.nationality, targetId: 'profNationality' });
    if (!String(_student.email || '').trim()) missing.push({ key: 'email', label: L.email, targetId: 'profEmail' });
    if (!String(_student.line_id || '').trim()) missing.push({ key: 'line_id', label: L.lineId, targetId: 'profLine' });
    if (String(_student.phone_number || '').replace(/\D/g, '').length < 8) missing.push({ key: 'phone_number', label: L.phone, targetId: 'profPhone' });
    if (!String(ext.chinese_study_duration || '').trim()) missing.push({ key: 'chinese_study_duration', label: L.duration, targetId: 'profChineseDuration' });
    if (!_hasIdCardCopy) missing.push({ key: 'id_card_copy', label: L.idCopy, targetId: 'boxProfIdCardSection' });
    if (!String(_student.photo_url || '').trim()) missing.push({ key: 'photo_url', label: L.photo, targetId: 'imgProfileAiPreview' });
    return missing;
  }

  function guardHskProfileOrRedirect() {
    const missing = getMissingHskProfileFields();
    if (!missing.length) return true;
    const lang = _currentLang === 'en' ? 'en' : (_currentLang === 'zh' ? 'zh' : 'th');
    const txt = {
      th: {
        title: 'กรุณากรอกประวัติส่วนตัวให้ครบก่อนสมัครสอบ HSK / YCT',
        desc: 'ข้อมูลต่อไปนี้จำเป็นสำหรับออกบัตรเข้าห้องสอบและส่งรายงานศูนย์สอบ HSK/YCT:',
        go: 'ไปกรอกประวัติส่วนตัว →',
        close: 'ปิด'
      },
      en: {
        title: 'Complete Your Profile Before Applying for HSK / YCT',
        desc: 'The following details are required for exam tickets and HSK/YCT registration:',
        go: 'Go to Profile →',
        close: 'Close'
      },
      zh: {
        title: '报考 HSK / YCT 前请先完善个人资料',
        desc: '以下资料为生成准考证及考试报名所必需：',
        go: '前往个人资料 →',
        close: '关闭'
      }
    }[lang];
    let modal = document.getElementById('modalHskProfileGuard');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modalHskProfileGuard';
      modal.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.58);display:flex;align-items:center;justify-content:center;padding:16px;';
      modal.addEventListener('click', (ev) => { if (ev.target === modal) modal.remove(); });
      document.body.appendChild(modal);
    }
    const itemsHtml = missing.map((m) => `<li style="margin:4px 0;">${esc(m.label)}</li>`).join('');
    modal.innerHTML = `<div role="dialog" aria-modal="true" style="width:100%;max-width:460px;background:#FFFFFF;color:#0F172A;border-radius:16px;border:1.5px solid #F59E0B;box-shadow:0 20px 50px rgba(15,23,42,0.3);padding:20px 22px;">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
        <span style="width:36px;height:36px;border-radius:10px;background:#FEF3C7;color:#B45309;display:inline-flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0;"><i class="fa-solid fa-triangle-exclamation"></i></span>
        <h3 style="margin:0;font-size:16px;font-weight:800;color:#0F172A;line-height:1.35;">${esc(txt.title)}</h3>
      </div>
      <p style="margin:0 0 10px 0;font-size:13px;color:#334155;">${esc(txt.desc)}</p>
      <ul style="margin:0 0 16px 0;padding-left:20px;font-size:13px;font-weight:700;color:#991B1B;max-height:220px;overflow-y:auto;">${itemsHtml}</ul>
      <div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;">
        <button type="button" id="btnCloseHskGuard" class="st-btn-slate" style="padding:9px 14px;font-size:13px;">${esc(txt.close)}</button>
        <button type="button" id="btnGoHskGuardProfile" class="st-btn-primary" style="padding:9px 16px;font-size:13px;font-weight:800;">${esc(txt.go)}</button>
      </div>
    </div>`;
    const closeBtn = modal.querySelector('#btnCloseHskGuard');
    if (closeBtn) closeBtn.onclick = () => modal.remove();
    const goBtn = modal.querySelector('#btnGoHskGuardProfile');
    if (goBtn) {
      goBtn.onclick = () => {
        const firstId = missing[0] && missing[0].targetId;
        modal.remove();
        switchTab('profile');
        if (firstId) {
          setTimeout(() => {
            const el = document.getElementById(firstId);
            if (!el) return;
            try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) { el.scrollIntoView(); }
            if (typeof el.focus === 'function' && /INPUT|SELECT|TEXTAREA/.test(el.tagName)) {
              try { el.focus({ preventScroll: true }); } catch (_) { el.focus(); }
            }
            const prevOutline = el.style.outline;
            const prevBorder = el.style.borderColor;
            el.style.outline = '3px solid #EF4444';
            el.style.borderColor = '#EF4444';
            setTimeout(() => {
              el.style.outline = prevOutline;
              el.style.borderColor = prevBorder;
            }, 3500);
          }, 180);
        }
      };
    }
    return false;
  }

  function toggleCartItem(courseId) {
    const c = _courses.find(x => String(x.id || x.code) === String(courseId));
    if (!c) return;
    const cat = detectCategory(c);
    if (_lockedCategories.has(cat)) {
      showToast(t('errCategoryLocked'));
      return;
    }
    const key = String(c.id || c.code);
    const idx = _cart.findIndex(x => String(x.id || x.code) === key);
    if (idx >= 0) {
      _cart.splice(idx, 1);
    } else {
      if (cat === 'EXAM') {
        const emCheck = c._examMeta || {};
        const todayChk = getBangkokTodayIso();
        const isUpChk = Boolean(emCheck.regOpenDate && todayChk < emCheck.regOpenDate);
        const isClChk = Boolean(emCheck.regCloseDate && todayChk > emCheck.regCloseDate);
        if (emCheck.locked || emCheck.isFull || isUpChk || isClChk) {
          const msg = isUpChk
            ? (_currentLang === 'en' ? `Opens on ${emCheck.regOpenDate}` : (_currentLang === 'zh' ? `${emCheck.regOpenDate} 开放报名` : `เปิดรับสมัครวันที่ ${emCheck.regOpenDate}`))
            : (isClChk
              ? (_currentLang === 'en' ? 'Registration closed' : (_currentLang === 'zh' ? '报名已截止' : 'ปิดรับสมัครแล้ว'))
              : (_currentLang === 'en' ? 'Exam round unavailable' : (_currentLang === 'zh' ? '当前不可报名' : 'รอบสอบนี้ปิดรับสมัครชั่วคราวหรือเต็มแล้ว')));
          showToast(msg);
          return;
        }
        if (!guardHskProfileOrRedirect()) return;
      }
      const isTuition = cat !== 'BOOKS' && cat !== 'EXAM';
      if (isTuition && _cart.some((x) => { const xc = detectCategory(x); return xc !== 'BOOKS' && xc !== 'EXAM'; })) {
        showToast(t('errCartOneTuitionOnly'));
        return;
      }
      _cart.push(c);
    }
    persistCartToSession();
    renderCartBar();
    renderCoursesGrid();
  }

  function clearCart() {
    _cart = [];
    persistCartToSession();
    renderCartBar();
    renderCoursesGrid();
  }

  function openCartCheckout() {
    if (!_cart.length) {
      showToast(t('cartEmptyToast'));
      return;
    }
    closeCartDrawer();
    openCheckoutList(_cart.slice());
  }

  function syncBankAccountNoDisplays() {
    ['lblCheckoutBankNo', 'lblTopupBankNo'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (_bankAccountNo) {
        el.textContent = _bankAccountNo;
        el.classList.remove('st-hidden');
      } else {
        el.textContent = '';
        el.classList.add('st-hidden');
      }
    });
  }

  function isStudentDroppedStatus(stObj) {
    const raw = String((stObj && stObj.status) || '').trim().toUpperCase();
    return raw === 'DROPPED' || raw.includes('ดรอป') || raw.includes('พักการเรียน');
  }

  function copyBankAccount() {
    const copyVal = _bankAccountNo || _bankAccountInfo;
    const msg = _bankAccountNo ? `${t('bankCopiedToast')} (${_bankAccountNo})` : t('bankCopiedToast');
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(copyVal).then(() => showToast(msg)).catch(() => {
        fallbackCopyText(copyVal, msg);
      });
    } else {
      fallbackCopyText(copyVal, msg);
    }
  }

  function fallbackCopyText(text, successMsg) {
    try {
      const ta = document.createElement('textarea');
      ta.value = String(text || '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(successMsg);
    } catch (_) {}
  }

  function toggleEditCheckoutAddress() {
    const inp = document.getElementById('inpCheckoutShippingAddr');
    const rowSave = document.getElementById('rowSaveCheckoutShippingAddr');
    if (!inp) return;
    inp.classList.remove('st-hidden');
    if (rowSave) rowSave.classList.remove('st-hidden');
    if (!inp.value && _student && _student.address) inp.value = String(_student.address).trim();
    inp.focus();
  }

  async function persistStudentAddressAuthoritative(sid, newAddr) {
    if (!_sb || !sid) throw new Error('ไม่สามารถบันทึกที่อยู่ได้ (เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่)');
    try {
      const { data: rpcRes, error: rpcErr } = await _sb.rpc('student_portal_update_profile', { p_student_id: sid, p_address: newAddr });
      if (!rpcErr && rpcRes && rpcRes.success !== false) return true;
      if (rpcErr) console.warn('[persistStudentAddress] RPC warn:', rpcErr.message || rpcErr);
    } catch (rpcEx) {
      console.warn('[persistStudentAddress] RPC ex:', rpcEx && rpcEx.message ? rpcEx.message : rpcEx);
    }
    const { data: uRows, error: uErr } = await _sb.from('students').update({ address: newAddr }).eq('student_id', sid).select('student_id');
    if (uErr) throw uErr;
    if (!uRows || !uRows.length) throw new Error('ไม่สามารถบันทึกที่อยู่ได้ (เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่)');
    return true;
  }

  async function saveCheckoutAddressNow() {
    const inp = document.getElementById('inpCheckoutShippingAddr');
    const prevEl = document.getElementById('lblCheckoutShippingAddrPreview');
    const rowSave = document.getElementById('rowSaveCheckoutShippingAddr');
    const btn = document.getElementById('btnSaveCheckoutShippingAddr');
    const newAddr = String((inp && inp.value) || '').trim();
    if (newAddr.length < 10) {
      showToast(t('chkShipAddrMissing'));
      if (inp) inp.focus();
      return;
    }
    const sid = String((_student && _student.student_id) || '').trim();
    if (!_sb || !sid) return;
    if (btn) btn.disabled = true;
    try {
      await persistStudentAddressAuthoritative(sid, newAddr);
      _student.address = newAddr;
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ student: _student, needsDobSetup: _needsDobSetup }));
      const profAddrEl = document.getElementById('profAddress');
      if (profAddrEl) profAddrEl.value = newAddr;
      if (prevEl) { prevEl.style.color = '#334155'; prevEl.textContent = newAddr; }
      if (inp) inp.classList.add('st-hidden');
      if (rowSave) rowSave.classList.add('st-hidden');
      showToast(t('chkShipAddrSaved'));
    } catch (err) {
      showToast((err && err.message) ? err.message : t('errSaveFailed'));
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function goProfileForShippingAddress() {
    closeCheckout();
    switchTab('profile');
    setTimeout(() => {
      const el = document.getElementById('profAddress');
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.focus(); }
    }, 180);
  }

  const OCA_BOOK_CURRICULUM_MAP = (() => {
    const m = {};
    const add = (code, bookKey, part, nextCodes, halfCodes, family) => {
      m[code] = { code, bookKey, part, nextCodes: nextCodes || [], halfCodes: halfCodes || [], family };
    };
    add('P0001', 'P0001', 'full', ['P0002'], [], 'PINYIN');
    add('P0002', 'P0002', 'full', ['C1001', 'CE101', 'OC101', 'OE101'], [], 'PINYIN');
    for (let i = 1; i <= 5; i++) {
      const cCode = `C100${i}`;
      const ocCode = `OC10${i}`;
      const ce1 = `CE10${i}`;
      const ce2 = `CE20${i}`;
      const oe1 = `OE10${i}`;
      const oe2 = `OE20${i}`;
      const nextC = i < 5 ? [`C100${i + 1}`] : ['C2001'];
      const nextOC = i < 5 ? [`OC10${i + 1}`] : ['OC201'];
      const halfList = [ce1, ce2, oe1, oe2];
      add(cCode, cCode, 'full', nextC, halfList, 'C1000');
      add(ocCode, cCode, 'full', nextOC, halfList, 'OC100');
      add(ce1, cCode, 'half1', [ce2, nextC[0]], [], 'CE100');
      add(ce2, cCode, 'half2', i < 5 ? [`CE10${i + 1}`, `C100${i + 1}`] : ['CE121', 'C2001'], [], 'CE200');
      add(oe1, cCode, 'half1', [oe2, nextOC[0]], [], 'OE100');
      add(oe2, cCode, 'half2', i < 5 ? [`OE10${i + 1}`, `OC10${i + 1}`] : ['OC201'], [], 'OE200');
    }
    for (let i = 1; i <= 10; i++) {
      const suffix = String(i).padStart(2, '0');
      const cCode = `C20${suffix}`;
      const ocCode = `OC2${suffix}`;
      const hSuffix = i === 10 ? '0' : String(i);
      const ce1 = `CE12${hSuffix}`;
      const ce2 = `CE22${hSuffix}`;
      const nextC = i < 10 ? [`C20${String(i + 1).padStart(2, '0')}`] : ['C3001'];
      const nextOC = i < 10 ? [`OC2${String(i + 1).padStart(2, '0')}`] : [];
      const nextCe1 = i < 10 ? `CE12${i + 1 === 10 ? '0' : String(i + 1)}` : '';
      add(cCode, cCode, 'full', nextC, [ce1, ce2], 'C2000');
      add(ocCode, cCode, 'full', nextOC, [ce1, ce2], 'OC200');
      add(ce1, cCode, 'half1', nextC[0] ? [ce2, nextC[0]] : [ce2], [], 'CE120');
      add(ce2, cCode, 'half2', nextCe1 ? [nextCe1, nextC[0]] : ['C3001'], [], 'CE220');
    }
    for (let i = 1; i <= 10; i++) {
      const cCode = `C30${String(i).padStart(2, '0')}`;
      const nextC = i < 10 ? [`C30${String(i + 1).padStart(2, '0')}`] : [];
      add(cCode, cCode, 'full', nextC, [], 'C3000');
    }
    for (let n = 1; n <= 7; n++) {
      const bKey = `EBOOK${n}`;
      add(`E100${n}`, bKey, 'q1', [`E200${n}`], [], 'E_KIDS');
      add(`E200${n}`, bKey, 'q2', [`E300${n}`], [], 'E_KIDS');
      add(`E300${n}`, bKey, 'q3', [`E400${n}`], [], 'E_KIDS');
      add(`E400${n}`, bKey, 'q4', n < 7 ? [`E100${n + 1}`] : [], [], 'E_KIDS');
    }
    for (let i = 1; i <= 5; i++) {
      add(`S100${i}`, `S100${i}`, 'full', i < 5 ? [`S100${i + 1}`] : [], [`SS10${i}`], 'S1000');
      add(`SS10${i}`, `S100${i}`, 'full', i < 5 ? [`SS10${i + 1}`] : [], [], 'SS100');
      add(`S310${i}`, `S310${i}`, 'full', i < 5 ? [`S310${i + 1}`] : [], [], 'S3100');
      add(`S410${i}`, `S410${i}`, 'full', i < 5 ? [`S410${i + 1}`] : [], [], 'S4100');
    }
    return m;
  })();

  function computeStudentCoursePathway() {
    if (!_courses.length) return null;
    const findCourseByCode = (code) => {
      const up = String(code || '').trim().toUpperCase();
      if (!up) return null;
      return _courses.find(c => {
        const cc = String(c.code || c.id || '').trim().toUpperCase();
        return cc === up && c.is_active !== false;
      }) || null;
    };

    const extractCodeFromRec = (r) => {
      const direct = String((r && r.item_code) || '').trim().toUpperCase();
      if (direct && !/^(B\d|BOOK|FEE|CARD|SHIP|HSK|YCT)/i.test(direct)) return direct;
      const mName = String((r && r.item_name) || '').toUpperCase().match(/\b([A-Z]{1,3}\d{3,4}[A-Z]?)\b/);
      return (mName && !/^(B\d|HSK|YCT)/i.test(mName[1])) ? mName[1] : '';
    };

    const tuitionReceipts = _receipts.filter(r => {
      const rType = String(r.receipt_type || '').trim().toLowerCase();
      if (rType && rType !== 'tuition') return false;
      return Boolean(extractCodeFromRec(r));
    });

    let lastCode = '';
    let lastReceiptObj = null;
    if (tuitionReceipts.length > 0) {
      lastReceiptObj = tuitionReceipts[0];
      lastCode = extractCodeFromRec(lastReceiptObj);
    } else if (_student && _student.current_course) {
      const mCur = String(_student.current_course || '').toUpperCase().match(/\b([A-Z]{1,3}\d{3,4}[A-Z]?)\b/);
      if (mCur) lastCode = mCur[1];
    }
    const normalizeTermDigit = (raw) => {
      const s = String(raw || '').replace(/[^0-9]/g, '');
      if (!s) return '';
      if (s.length === 1) return s;
      const last = s.slice(-1);
      return /^[1-5]$/.test(last) ? last : s;
    };
    let lastTermLabel = '';
    if (lastReceiptObj && (lastReceiptObj.term || lastReceiptObj.year_be)) {
      const lt = normalizeTermDigit(lastReceiptObj.term);
      const ly = String(lastReceiptObj.year_be || '').replace(/[^0-9]/g, '');
      if (lt && ly) {
        lastTermLabel = _currentLang === 'en' ? `Term ${lt}/${ly}` : (_currentLang === 'zh' ? `第 ${lt} 学期 / ${ly}` : `เทอม ${lt}/${ly}`);
      } else if (ly) {
        lastTermLabel = _currentLang === 'en' ? `Year ${ly}` : (_currentLang === 'zh' ? `${ly} 学年` : `ปี ${ly}`);
      }
    }

    if (lastCode) {
      const lastCourse = _courses.find(c => String(c.code || '').trim().toUpperCase() === lastCode) || null;
      const meta = OCA_BOOK_CURRICULUM_MAP[lastCode] || null;
      let nextCourse = null;
      let altCourse = null;
      const customHubNext = (global.OcaCentralHub && typeof global.OcaCentralHub.getNextCourseCode === 'function')
        ? global.OcaCentralHub.getNextCourseCode(lastCode)
        : '';
      if (customHubNext) {
        nextCourse = findCourseByCode(customHubNext);
      }
      if (!nextCourse && meta && Array.isArray(meta.nextCodes)) {
        for (const nc of meta.nextCodes) {
          const found = findCourseByCode(nc);
          if (found) {
            if (!nextCourse) nextCourse = found;
            else if (!altCourse && String(found.code || '').toUpperCase() !== String(nextCourse.code || '').toUpperCase()) altCourse = found;
          }
        }
      }
      if (!nextCourse) {
        const m = lastCode.match(/^([A-Z]+)(\d+)$/);
        if (m) {
          const fallbackNext = m[1] + String(Number(m[2]) + 1).padStart(m[2].length, '0');
          nextCourse = findCourseByCode(fallbackNext);
        }
      }
      if (nextCourse) {
        return { mode: 'returning', lastCode, lastCourse, lastTermLabel, nextCourse, altCourse };
      }
    }

    const starterOrder = ['P0001', 'C1001', 'OC101', 'E1001', 'S1001'];
    const starterCourses = starterOrder.map(findCourseByCode).filter(Boolean).slice(0, 4);
    if (!starterCourses.length) return null;
    return { mode: 'starter', starterCourses };
  }

  function getRecommendedCode() {
    const pw = computeStudentCoursePathway();
    if (pw && pw.mode === 'returning' && pw.nextCourse) {
      return String(pw.nextCourse.code || '').trim().toUpperCase();
    }
    return '';
  }

  function renderStudentCoursePathway() {
    const enrollBox = document.getElementById('boxStudentCoursePathway');
    const homeBox = document.getElementById('boxHomeNextCourseCard');
    const pw = computeStudentCoursePathway();
    if (!pw) {
      if (enrollBox) { enrollBox.classList.add('st-hidden'); enrollBox.innerHTML = ''; }
      if (homeBox) { homeBox.classList.add('st-hidden'); homeBox.innerHTML = ''; }
      return;
    }

    if (pw.mode === 'returning' && pw.nextCourse) {
      const nc = pw.nextCourse;
      const nKey = String(nc.id || nc.code);
      const nCode = String(nc.code || '').toUpperCase();
      const nName = translateStudentCourseName(nc.name || nCode, _currentLang);
      const nPrice = '฿' + Number(nc.price || 0).toLocaleString('en-US');
      const lName = pw.lastCourse ? translateStudentCourseName(pw.lastCourse.name || pw.lastCode, _currentLang) : pw.lastCode;
      const inCart = _cart.some(x => String(x.id || x.code) === nKey);
      const altBtn = pw.altCourse
        ? (() => {
            const ac = pw.altCourse;
            const aKey = String(ac.id || ac.code);
            const aCode = String(ac.code || '').toUpperCase();
            const aPrice = '฿' + Number(ac.price || 0).toLocaleString('en-US');
            return `<button type="button" class="st-btn-slate" style="padding:7px 11px;font-size:12px;" onclick="OcaStudentPortal.openCheckout('${esc(aKey)}')">${esc(aCode)} (${esc(aPrice)})</button>`;
          })()
        : '';

      if (enrollBox) {
        enrollBox.classList.remove('st-hidden');
        enrollBox.innerHTML = `
          <div class="oca-pathway-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <span style="font-size:13.5px;font-weight:800;display:inline-flex;align-items:center;gap:6px;">
                <i class="fa-solid fa-route" style="color:#D97706;"></i> ${esc(t('pathwayTitle'))}
              </span>
              <span style="font-size:11px;font-weight:800;background:#064726;color:#FDE68A;padding:2px 9px;border-radius:999px;">
                ${esc(nCode)} &bull; ${esc(nPrice)}
              </span>
            </div>
            <div class="oca-pathway-flow">
              <div class="oca-pathway-node">
                <div style="font-size:10.5px;font-weight:700;color:#64748B;display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                  <span><i class="fa-solid fa-circle-check" style="color:#059669;"></i> ${esc(t('pathwayCompletedLbl'))}</span>
                  ${pw.lastTermLabel ? `<span style="background:#ECFDF5;color:#065F46;border:1px solid #6EE7B7;font-size:10px;font-weight:800;padding:1px 7px;border-radius:999px;white-space:nowrap;">${esc(pw.lastTermLabel)}</span>` : ''}
                </div>
                <div style="font-size:14px;font-weight:900;font-family:monospace;">${esc(pw.lastCode)}</div>
                <div style="font-size:11.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${esc(lName)}">${esc(lName)}</div>
              </div>
              <div style="font-size:12px;font-weight:900;color:#B45309;display:flex;align-items:center;gap:4px;">
                <span>NEXT</span> <i class="fa-solid fa-arrow-right"></i>
              </div>
              <div class="oca-pathway-node next">
                <div class="st-accent-text" style="font-size:10.5px;font-weight:800;"><i class="fa-solid fa-star" style="color:#F59E0B;"></i> ${esc(t('pathwayNextLbl'))}</div>
                <div style="font-size:14px;font-weight:900;font-family:monospace;">${esc(nCode)}</div>
                <div style="font-size:11.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${esc(nName)}">${esc(nName)}</div>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <button type="button" class="${inCart ? 'st-btn-gold' : 'st-btn-info'}" style="padding:7px 12px;font-size:12px;border-radius:10px;" onclick="OcaStudentPortal.toggleCartItem('${esc(nKey)}')">
                <i class="fa-solid ${inCart ? 'fa-check' : 'fa-cart-plus'}"></i> ${esc(inCart ? t('btnInCart') : t('btnAddCart'))}
              </button>
              <button type="button" class="st-btn-primary" style="padding:7px 14px;font-size:12.5px;" onclick="OcaStudentPortal.openCheckout('${esc(nKey)}')">
                <i class="fa-solid fa-bolt"></i> ${esc(t('pathwayEnrollNow'))} (${esc(nCode)})
              </button>
              ${altBtn}
            </div>
          </div>`;
      }

      if (homeBox) {
        homeBox.classList.remove('st-hidden');
        homeBox.innerHTML = `
          <div class="oca-pathway-card" style="margin-bottom:0;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div style="min-width:180px;flex:1;">
              <div class="st-warn-label" style="font-size:11.5px;font-weight:800;display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap;">
                <i class="fa-solid fa-route"></i> ${esc(t('homeNextStepLbl'))} (${esc(pw.lastCode)} &rarr; ${esc(nCode)})
                ${pw.lastTermLabel ? `<span style="background:#ECFDF5;color:#065F46;border:1px solid #6EE7B7;font-size:10px;font-weight:800;padding:1px 7px;border-radius:999px;white-space:nowrap;">${esc(pw.lastTermLabel)}</span>` : ''}
              </div>
              <div style="font-size:14.5px;font-weight:800;margin-top:2px;">${esc(nCode)} — ${esc(nName)} <span class="st-accent-text" style="font-family:monospace;">(${esc(nPrice)})</span></div>
            </div>
            <button type="button" class="st-btn-primary" style="padding:8px 14px;font-size:12.5px;" onclick="OcaStudentPortal.openCheckout('${esc(nKey)}')">
              <i class="fa-solid fa-bolt"></i> ${esc(t('pathwayEnrollNow'))}
            </button>
          </div>`;
      }
      return;
    }

    if (pw.mode === 'starter' && Array.isArray(pw.starterCourses) && pw.starterCourses.length) {
      if (enrollBox) {
        enrollBox.classList.remove('st-hidden');
        enrollBox.innerHTML = `
          <div class="oca-pathway-card">
            <div style="font-size:13.5px;font-weight:800;margin-bottom:8px;display:flex;align-items:center;gap:6px;">
              <i class="fa-solid fa-compass" style="color:#D97706;"></i> ${esc(t('pathwayStarterTitle'))}
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              ${pw.starterCourses.map((sc) => {
                const sKey = String(sc.id || sc.code);
                const sCode = String(sc.code || '').toUpperCase();
                const sName = translateStudentCourseName(sc.name || sCode, _currentLang);
                const sPrice = '฿' + Number(sc.price || 0).toLocaleString('en-US');
                return `<button type="button" onclick="OcaStudentPortal.openCheckout('${esc(sKey)}')" style="display:inline-flex;align-items:center;gap:7px;background:#FFFFFF;color:#0F172A;border:1.5px solid #F59E0B;border-radius:10px;padding:6px 10px;cursor:pointer;font-size:12px;font-weight:700;">
                  <span style="background:#064726;color:#FFFFFF;font-family:monospace;padding:2px 6px;border-radius:6px;font-size:11px;">${esc(sCode)}</span>
                  <span>${esc(sName)}</span>
                  <span style="color:#047857;font-weight:800;">${esc(sPrice)}</span>
                </button>`;
              }).join('')}
            </div>
          </div>`;
      }
      if (homeBox) { homeBox.classList.add('st-hidden'); homeBox.innerHTML = ''; }
    }
  }

  function translateStudentCourseName(rawName, lang) {
    const src = String(rawName || '').trim();
    const l = String(lang || _currentLang || 'th').toLowerCase();
    if (!src || l === 'th') return src;
    let s = src.replace(/（/g, '(').replace(/）/g, ')');
    const isZh = (l === 'zh');
    const rules = [
      [/หลักสูตร\s*(?:ฟัง\s*พูด|พูด\s*ฟัง)\s*อ่าน\s*(?:เขียน|เขีนน|เขีนร)/g, isZh ? '听说读写 ' : 'Listening, Speaking, Reading & Writing '],
      [/หลักสูตรสนทนา\s*(?:ฟังและพูด|พูดและฟัง)?/g, isZh ? '汉语会话 ' : 'Chinese Conversation '],
      [/หลักสูตรการค้าระหว่างประเทศ/g, isZh ? '国际贸易汉语 ' : 'International Trade Chinese '],
      [/หลักสูตรเด็กเล็ก\s*3-5\s*ขวบ/g, isZh ? '幼儿汉语 (3-5岁)' : 'Early Kids Chinese (3-5 yrs)'],
      [/หลักสูตรเด็ก\s*พิณ(?:อิน|อืน)/g, isZh ? '少儿拼音 ' : 'Kids Pinyin '],
      [/หลักสูตรเด็ก/g, isZh ? '少儿汉语 ' : 'Kids Chinese '],
      [/หลักสูตรวาดภาพจีน/g, isZh ? '中国画' : 'Chinese Painting'],
      [/หลักสูตรเขียนอักษรพู่กันจีน/g, isZh ? '中国书法' : 'Chinese Calligraphy'],
      [/ดนตรีจีนกู่เจิง/g, isZh ? '古筝' : 'Guzheng'],
      [/ดนตรีจีนเออร์หู/g, isZh ? '二胡' : 'Erhu'],
      [/ดนตรีจีนหยางฉิน/g, isZh ? '扬琴' : 'Yangqin'],
      [/ดนตรีจีนขลุ่ยจีน/g, isZh ? '中国笛子' : 'Chinese Flute'],
      [/ภาษาจีน/g, isZh ? '汉语' : 'Chinese '],
      [/สมุดช่องใหญ่/g, isZh ? '大格练字本' : 'Large-Grid Notebook'],
      [/สมุดช่องเล็ก/g, isZh ? '小格练字本' : 'Small-Grid Notebook'],
      [/สมุดคัดจีน|สมุด/g, isZh ? '练习本 ' : 'Notebook '],
      [/ตำราเรียน|หนังสือเรียน|ตำรา|หนังสือ/g, isZh ? '教材 ' : 'Textbook '],
      [/แบบฝึกหัด/g, isZh ? '练习册 ' : 'Workbook '],
      [/ระดับสูงพิเศษ/g, isZh ? '高级特训' : 'Special Advanced'],
      [/ระดับสูงต้น/g, isZh ? '中高级' : 'Upper-Intermediate'],
      [/ระดับสูง/g, isZh ? '高级' : 'Advanced'],
      [/ระดับกลาง/g, isZh ? '中级' : 'Intermediate'],
      [/ระดับต้น/g, isZh ? '初级' : 'Beginner'],
      [/เล่ม\s*(\d+)/g, isZh ? ' 第$1册' : ' Book $1'],
      [/เทอม\s*(\d+)/g, isZh ? ' 第$1学期' : ' Term $1'],
      [/เรียน\s*(\d+)\s*ชม\.\/สัปดาห์/g, isZh ? ' (每周$1小时)' : ' ($1 hrs/wk)'],
      [/\(\s*(?:online\+onsite|onsite\+online)\s*\)/gi, isZh ? ' (线上+线下)' : ' (Hybrid)'],
      [/\(\s*(?:online\+online|online)\s*\)/gi, isZh ? ' (线上)' : ' (Online)'],
      [/\(\s*onsite\s*\)/gi, isZh ? ' (线下)' : ' (Onsite)'],
    ];
    for (const [re, rep] of rules) {
      s = s.replace(re, rep);
    }
    if (isZh) {
      s = s.replace(/(初级|中级|高级)(\d+)/g, '$1 第$2册');
    } else {
      s = s.replace(/(Beginner|Intermediate|Advanced)(\d+)/g, '$1 Book $2');
    }
    return s.replace(/\s+/g, ' ').trim();
  }

  function translateStudentScheduleLabel(rawSched, lang) {
    const src = String(rawSched || '').trim();
    const l = String(lang || _currentLang || 'th').toLowerCase();
    if (!src || src === '-' || l === 'th') return src;
    const isZh = (l === 'zh');
    let s = src;
    const rules = [
      [/กลุ่ม\s*([A-Za-z0-9]+)/g, isZh ? '$1组' : 'Group $1'],
      [/เสาร์\s*-\s*อาทิตย์/g, isZh ? '周六日' : 'Sat-Sun'],
      [/อังคาร\s*-\s*พฤหัส(?:บดี)?/g, isZh ? '周二、周四' : 'Tue-Thu'],
      [/พุธ\s*-\s*ศุกร์/g, isZh ? '周三、周五' : 'Wed-Fri'],
      [/จันทร์\s*-\s*ศุกร์/g, isZh ? '周一至周五' : 'Mon-Fri'],
      [/วันจันทร์|จันทร์/g, isZh ? '周一' : 'Mon'],
      [/วันอังคาร|อังคาร/g, isZh ? '周二' : 'Tue'],
      [/วันพุธ|พุธ/g, isZh ? '周三' : 'Wed'],
      [/วันพฤหัสบดี|พฤหัส(?:บดี)?/g, isZh ? '周四' : 'Thu'],
      [/วันศุกร์|ศุกร์/g, isZh ? '周五' : 'Fri'],
      [/วันเสาร์|เสาร์/g, isZh ? '周六' : 'Sat'],
      [/วันอาทิตย์|อาทิตย์/g, isZh ? '周日' : 'Sun'],
      [/รอบเช้า|เช้า/g, isZh ? '上午班' : 'Morning'],
      [/รอบบ่าย|บ่าย/g, isZh ? '下午班' : 'Afternoon'],
      [/รอบค่ำ|ค่ำ/g, isZh ? '晚班' : 'Evening']
    ];
    for (const [re, rep] of rules) s = s.replace(re, rep);
    return s.replace(/\s+/g, ' ').trim();
  }

  function renderCoursesGrid() {
    const grid = document.getElementById('boxEnrollCoursesGrid');
    const lblCount = document.getElementById('lblCourseCount');
    if (!grid) return;
    const q = (document.getElementById('inpCourseSearch')?.value || '').trim().toLowerCase();
    const learnedCodes = new Set(_receipts.map(r => String(r.item_code || '').toUpperCase()).filter(Boolean));
    const recCode = getRecommendedCode();

    const filtered = _courses.filter(c => {
      const cat = detectCategory(c);
      if (_lockedCategories.has(cat)) return false;
      if (!isCourseOpenInActiveTerm(c)) return false;
      if (_activeCat === 'LEARNED' && !learnedCodes.has(String(c.code || '').toUpperCase())) return false;
      if (_activeCat !== 'ALL' && _activeCat !== 'LEARNED' && cat !== _activeCat) return false;
      if (q && !((c.code || '') + ' ' + (c.name || '') + ' ' + translateStudentCourseName(c.name, _currentLang)).toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => {
      const aCode = String(a.code || '').toUpperCase();
      const bCode = String(b.code || '').toUpperCase();
      const nbRank = (code) => (code === 'NB-BIG' ? 0 : (code === 'NB-SMALL' ? 1 : 2));
      const aCat = detectCategory(a);
      const bCat = detectCategory(b);
      if (aCat === 'BOOKS' && bCat === 'BOOKS') {
        const diff = nbRank(aCode) - nbRank(bCode);
        if (diff !== 0) return diff;
      }
      return 0;
    });

    if (lblCount) lblCount.textContent = `${filtered.length} ${t('coursesUnit')}`;
    grid.innerHTML = filtered.map(c => {
      const cat = detectCategory(c);
      const codeUp = String(c.code || '').toUpperCase();
      const cKey = String(c.id || c.code);
      const inCart = _cart.some(x => String(x.id || x.code) === cKey);
      const isLearned = learnedCodes.has(codeUp);
      const isRec = recCode && codeUp === recCode;
      const rightBadge = isRec
        ? `<span style="background:#FEF3C7;color:#92400E;border:1px solid #F59E0B;font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:999px;"><i class="fa-solid fa-star"></i> ${esc(t('recommendedBadge'))}</span>`
        : (isLearned
          ? `<span style="background:#022C22;color:#FFFFFF;font-size:10.5px;font-weight:700;padding:2px 8px;border-radius:999px;"><i class="fa-solid fa-check"></i> ${esc(t('learnedBadge'))}</span>`
          : '');
      if (c._isExamItem && c._examMeta) {
        const em = c._examMeta;
        const thMonths = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
        const enMonths = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        const fmtThD = (iso) => {
          const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
          if (!m) return '';
          const mo = Number(m[2]);
          if (_currentLang === 'en') return `${Number(m[3])} ${enMonths[mo - 1] || m[2]} ${m[1]}`;
          if (_currentLang === 'zh') return `${Number(m[1])}年${mo}月${Number(m[3])}日`;
          return `${Number(m[3])} ${thMonths[mo - 1] || ''} ${Number(m[1]) + 543}`;
        };
        const todayBkkExam = getBangkokTodayIso();
        const isUpcomingWin = Boolean(em.regOpenDate && todayBkkExam < em.regOpenDate);
        const isClosedWin = Boolean(em.regCloseDate && todayBkkExam > em.regCloseDate);
        const isClosed = Boolean(em.locked || em.isFull || isUpcomingWin || isClosedWin);
        const openDateLbl = fmtThD(em.regOpenDate) || em.regOpenDate;
        const seatPill = em.locked
          ? `<span style="background:#FEF3C7;color:#92400E;border:1px solid #F59E0B;font-size:11px;font-weight:800;padding:2px 8px;border-radius:999px;">${esc(_currentLang === 'en' ? 'Temporarily Closed' : (_currentLang === 'zh' ? '暂停报名' : 'ปิดรับสมัครชั่วคราว'))}</span>`
          : (isUpcomingWin
            ? `<span style="background:#FEF3C7;color:#92400E;border:1px solid #F59E0B;font-size:11px;font-weight:800;padding:2px 8px;border-radius:999px;">${esc(_currentLang === 'en' ? `Opens ${openDateLbl}` : (_currentLang === 'zh' ? `${openDateLbl} 开放报名` : `เปิดรับสมัคร ${openDateLbl}`))}</span>`
            : (isClosedWin
              ? `<span style="background:#E2E8F0;color:#475569;border:1px solid #CBD5E1;font-size:11px;font-weight:800;padding:2px 8px;border-radius:999px;">${esc(_currentLang === 'en' ? 'Closed' : (_currentLang === 'zh' ? '报名已截止' : 'ปิดรับสมัครแล้ว'))}</span>`
              : (em.isFull
                ? `<span style="background:#FEE2E2;color:#991B1B;border:1px solid #FCA5A5;font-size:11px;font-weight:800;padding:2px 8px;border-radius:999px;">${esc(_currentLang === 'en' ? `Full (${em.booked}/${em.maxSeats})` : (_currentLang === 'zh' ? `已满 (${em.booked}/${em.maxSeats})` : `ที่นั่งเต็มแล้ว (${em.booked}/${em.maxSeats})`))}</span>`
                : (em.maxSeats > 0
                  ? `<span style="background:#ECFDF5;color:#065F46;border:1px solid #10B981;font-size:11px;font-weight:800;padding:2px 8px;border-radius:999px;">${esc(_currentLang === 'en' ? `${Math.max(0, em.maxSeats - em.booked)}/${em.maxSeats} seats` : (_currentLang === 'zh' ? `剩 ${Math.max(0, em.maxSeats - em.booked)}/${em.maxSeats} 位` : `เหลือ ${Math.max(0, em.maxSeats - em.booked)}/${em.maxSeats} ที่นั่ง`))}</span>`
                  : ''))));
        const closedBtnLbl = em.locked
          ? (_currentLang === 'en' ? 'Closed' : (_currentLang === 'zh' ? '暂停报名' : 'ปิดรับสมัคร'))
          : (isUpcomingWin
            ? (_currentLang === 'en' ? 'Not Open Yet' : (_currentLang === 'zh' ? '尚未开放' : 'ยังไม่เปิดรับสมัคร'))
            : (isClosedWin
              ? (_currentLang === 'en' ? 'Closed' : (_currentLang === 'zh' ? '已截止' : 'ปิดรับสมัครแล้ว'))
              : (_currentLang === 'en' ? 'Full' : (_currentLang === 'zh' ? '已满' : 'ที่นั่งเต็มแล้ว'))));
        const fmtExamCe = (raw) => {
          const s = String(raw || '').trim();
          const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
          if (!m) return s;
          let y = Number(m[1]);
          if (y > 2400) y -= 543;
          return `${m[3]}/${m[2]}/${y}`;
        };
        const dLine = fmtExamCe(em.examDate);
        const aLine = fmtExamCe(em.admitCardDate);
        const lblExamDt = _currentLang === 'en' ? 'Exam Date' : (_currentLang === 'zh' ? '考试日期' : 'วันสอบ');
        const lblExamTm = _currentLang === 'en' ? 'Time' : (_currentLang === 'zh' ? '时间' : 'เวลา');
        const lblAdmitDt = _currentLang === 'en' ? 'Admit Card' : (_currentLang === 'zh' ? '准考证领取' : 'รับบัตรประจำตัวสอบ');
        return `
        <div class="oca-course-card oca-cat-theme-EXAM" style="${isClosed ? 'opacity:0.72;' : ''}">
          <div class="oca-course-hero">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;min-height:22px;flex-wrap:wrap;">
              <span class="oca-cat-pill">${esc(em.group || 'HSK')} • ${esc(em.format || 'Paper')}</span>
              ${seatPill}
            </div>
            <div class="oca-course-code-box">
              <div data-i18n-locked="true" class="oca-course-code-txt">${esc(em.level || c.code)}</div>
            </div>
          </div>
          <div style="padding:12px 14px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;flex:1;">
            <div class="oca-course-mob-meta" style="font-size:11px;font-weight:700;gap:4px;flex-wrap:wrap;align-items:center;">
              <span>${esc(em.group || 'HSK')} • ${esc(em.format || 'Paper')}</span>
              ${seatPill}
            </div>
            <div class="oca-course-title" style="font-size:13px;font-weight:800;">${esc(em.level || c.code)}</div>
            <div style="font-size:12px;line-height:1.5;opacity:0.9;">
              ${dLine ? `<div>${esc(lblExamDt)}: <strong>${esc(dLine)}</strong>${em.time ? ` • ${esc(lblExamTm)}: <strong>${esc(em.time)}</strong>` : ''}</div>` : (em.time ? `<div>${esc(lblExamTm)}: <strong>${esc(em.time)}</strong></div>` : '')}
              ${aLine ? `<div>${esc(lblAdmitDt)}: <strong>${esc(aLine)}</strong></div>` : ''}
            </div>
            <div class="oca-course-foot" style="gap:6px;flex-wrap:wrap;">
              ${isClosed
                ? `<button type="button" disabled style="padding:6px 12px;font-size:11.5px;border-radius:10px;border:none;background:#CBD5E1;color:#1E293B;font-weight:800;cursor:not-allowed;">${esc(closedBtnLbl)}</button>`
                : `<div style="display:flex;gap:6px;align-items:center;">
                    <button type="button" class="${inCart ? 'st-btn-gold' : 'st-btn-info'} oca-course-cart-btn" style="padding:6px 10px;font-size:11.5px;border-radius:10px;" onclick="OcaStudentPortal.toggleCartItem('${esc(cKey)}')" title="${esc(inCart ? t('btnInCart') : t('btnAddCart'))}">
                      <i class="fa-solid ${inCart ? 'fa-check' : 'fa-cart-plus'}"></i><span class="oca-cart-btn-txt"> ${esc(inCart ? t('btnInCart') : t('btnAddCart'))}</span>
                    </button>
                    <button type="button" class="oca-course-enroll-btn" onclick="OcaStudentPortal.openCheckout('${esc(cKey)}')">${esc(cat === 'BOOKS' ? t('buyBookBtn') : t('enrollBtn'))}</button>
                  </div>`}
              <strong class="oca-course-price">฿${Number(c.price || 0).toLocaleString('en-US')}</strong>
            </div>
          </div>
        </div>`;
      }
      return `
        <div class="oca-course-card oca-cat-theme-${esc(cat)}" onmouseenter="OcaStudentPortal.hoverCourse('${esc(cKey)}', this)" onmouseleave="OcaStudentPortal.scheduleHideHoverPopover()">
          <div class="oca-course-hero">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;min-height:22px;">
              <span class="oca-cat-pill"><i class="fa-solid fa-book-open"></i> ${esc(c.level || 'OCA')}</span>
              ${rightBadge}
            </div>
            <div class="oca-course-code-box">
              <div data-i18n-locked="true" class="oca-course-code-txt">${esc(c.code)}</div>
            </div>
          </div>
          <div style="padding:12px 14px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;flex:1;">
            <div class="oca-course-mob-meta">
              <span data-i18n-locked="true" class="oca-course-mob-code">${esc(c.code)}</span>
              <span class="oca-cat-pill">${esc(c.level || 'OCA')}</span>
              ${rightBadge}
            </div>
            <div class="oca-course-title">${esc(translateStudentCourseName(c.name, _currentLang))}</div>
            <div class="oca-course-foot" style="gap:6px;flex-wrap:wrap;">
              <div style="display:flex;gap:6px;align-items:center;">
                <button type="button" class="${inCart ? 'st-btn-gold' : 'st-btn-info'} oca-course-cart-btn" style="padding:6px 10px;font-size:11.5px;border-radius:10px;" onclick="OcaStudentPortal.toggleCartItem('${esc(cKey)}')" title="${esc(inCart ? t('btnInCart') : t('btnAddCart'))}">
                  <i class="fa-solid ${inCart ? 'fa-check' : 'fa-cart-plus'}"></i><span class="oca-cart-btn-txt"> ${esc(inCart ? t('btnInCart') : t('btnAddCart'))}</span>
                </button>
                <button type="button" class="oca-course-enroll-btn" onclick="OcaStudentPortal.openCheckout('${esc(cKey)}')">${esc(cat === 'BOOKS' ? t('buyBookBtn') : t('enrollBtn'))}</button>
              </div>
              <strong class="oca-course-price">฿${Number(c.price || 0).toLocaleString('en-US')}</strong>
            </div>
          </div>
        </div>`;
    }).join('');
    renderCartBar();
    renderStudentCoursePathway();
  }

  function isEnrollmentWindowOpen() {
    const activeWin = isActiveTermNewCohort() ? _enrollWindowNew : _enrollWindow;
    if (!activeWin) return true;
    const rawMode = String(activeWin.mode || '').trim().toUpperCase();
    const modeParts = rawMode.split('|');
    const mode = modeParts[0] || '';
    if (mode === 'OFF' || mode === 'CLOSED' || mode === 'DISABLED' || mode === 'FORCE_CLOSED') return false;
    if (mode === 'RANGE' || mode === 'DATE_RANGE' || mode === 'DATERANGE' || mode === 'PERIOD' || mode === 'SCHEDULED') {
      const nowMs = serverNowMs();
      const todayBkk = getBangkokTodayIso();
      const sRaw = activeWin.start_date ? String(activeWin.start_date).trim().split(/[T ]/)[0] : '';
      const eRaw = activeWin.end_date ? String(activeWin.end_date).trim().split(/[T ]/)[0] : '';
      if (!sRaw && !eRaw) return false;
      const sTime = '00:00';
      if (sRaw) {
        const sMs = Date.parse(`${sRaw}T${sTime}:00+07:00`);
        if (!isNaN(sMs)) {
          if (nowMs < sMs) return false;
        } else if (todayBkk < sRaw) {
          return false;
        }
      }
      if (eRaw) {
        const eStartMs = Date.parse(`${eRaw}T00:00:00+07:00`);
        if (!isNaN(eStartMs)) {
          if (nowMs >= (eStartMs + 86400000)) return false;
        } else if (todayBkk > eRaw) {
          return false;
        }
      }
    }
    return true;
  }

  function getCurrentTermPaidCourseCodes() {
    const activeY = Number((_activeYearTerm && _activeYearTerm.yearBE) || (_dbTermMeta && _dbTermMeta.yearBE) || 0);
    const activeT = Number((_activeYearTerm && _activeYearTerm.term) || (_dbTermMeta && _dbTermMeta.term) || 0);
    const paidCodes = new Set();
    if (!Array.isArray(_receipts) || !_receipts.length) return paidCodes;
    _receipts.forEach((r) => {
      if (!r) return;
      const st = String(r.status || '').toUpperCase();
      const claimSt = String(r.claim_status || '').toUpperCase();
      if (claimSt === 'VOIDED' || st === 'VOIDED' || st === 'CANCELLED' || st === 'SLIP_REJECTED' || st === 'PENDING_PAYMENT_VERIFICATION') return;
      const rType = String(r.receipt_type || 'tuition').toLowerCase().trim();
      if (rType === 'book' || rType === 'textbook' || rType === 'exam' || rType === 'hsk' || rType === 'yct') return;
      const ry = Number(r.year_be || 0);
      const rt = Number(r.term || 0);
      if (activeY && activeT && (ry !== activeY || rt !== activeT)) return;
      const code = String(r.item_code || '').trim().toUpperCase();
      if (code) paidCodes.add(code);
    });
    return paidCodes;
  }

  function openCheckoutList(items) {
    if (!items || !items.length) return;
    if (items.some((c) => detectCategory(c) === 'EXAM')) {
      const todayOpenChk = getBangkokTodayIso();
      const blockedEx = items.find((c) => {
        if (detectCategory(c) !== 'EXAM') return false;
        const em = c._examMeta || {};
        return Boolean(em.locked || em.isFull || (em.regOpenDate && todayOpenChk < em.regOpenDate) || (em.regCloseDate && todayOpenChk > em.regCloseDate));
      });
      if (blockedEx) {
        showToast(_currentLang === 'en' ? 'One or more exam rounds are not open for registration.' : (_currentLang === 'zh' ? '所选考试场次暂未开放报名或已满。' : 'มีรอบสอบที่ยังไม่เปิดรับสมัคร ปิดรับสมัครแล้ว หรือที่นั่งเต็ม'));
        return;
      }
      if (!guardHskProfileOrRedirect()) return;
    }
    if (!isEnrollmentWindowOpen()) {
      const isNew = isActiveTermNewCohort();
      showToast(formatClosedEnrollNotice(isNew ? _enrollWindowNew : _enrollWindow, isNew));
      return;
    }
    if (_pendingSlips.length > 0) {
      showToast(t('errPendingSlipExists'));
      return;
    }
    const paidThisTerm = getCurrentTermPaidCourseCodes();
    const tuitionItemsCount = items.filter((c) => {
      const cat = detectCategory(c);
      return cat !== 'BOOKS' && cat !== 'EXAM';
    }).length;
    if (tuitionItemsCount > 1) {
      showToast(t('errCartOneTuitionOnly'));
      return;
    }
    const dupCourse = items.find((c) => {
      const cat = detectCategory(c);
      if (cat === 'BOOKS' || cat === 'EXAM') return false;
      const codeUp = String((c && c.code) || '').trim().toUpperCase();
      return Boolean(codeUp && paidThisTerm.has(codeUp));
    });
    if (dupCourse) {
      showToast(`${t('errAlreadyEnrolledTerm')} (${dupCourse.code})`);
      return;
    }
    const exSelReset = document.getElementById('selCheckoutExamDelivery');
    if (exSelReset) exSelReset.value = 'รับเอง';
    pushStudentHistoryGuard('modal:checkout');
    _checkoutItems = items;
    _checkoutCourse = items[0];
    document.getElementById('lblCheckoutCourseTitle').textContent = items.length === 1
      ? `${items[0].code} — ${items[0].name}`
      : `${items.length} ${t('coursesUnit')} (${items.map(x => x.code).join(', ')})`;
    const itemsBox = document.getElementById('boxCheckoutItemsList');
    if (itemsBox) {
      itemsBox.innerHTML = items.map(c =>
        `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;"><span><strong>${esc(c.code)}</strong> — ${esc(c.name)}</span><span style="font-family:monospace;font-weight:700;">฿${Number(c.price || 0).toLocaleString('en-US')}</span></div>`
      ).join('');
    }
    const isBookOnly = items.every((c) => detectCategory(c) === 'BOOKS');
    const isExamOnly = items.every((c) => detectCategory(c) === 'EXAM');
    const isEffNonTuition = items.every((c) => {
      const cat = detectCategory(c);
      return cat === 'BOOKS' || cat === 'EXAM';
    });
    const selSched = document.getElementById('selCheckoutSched');
    if (selSched) {
      if (selSched.parentElement) selSched.parentElement.style.display = isEffNonTuition ? 'none' : '';
      const isScheduleOpenInActiveTerm = (sid) => {
        const actY = (_activeYearTerm && _activeYearTerm.yearBE) || (_dbTermMeta && _dbTermMeta.yearBE) || '';
        const actT = Number((_activeYearTerm && _activeYearTerm.term) || (_dbTermMeta && _dbTermMeta.term) || 0);
        if (!actY || !actT || !sid) return true;
        const k = `${actY}_${String(sid).trim()}`;
        return !Object.prototype.hasOwnProperty.call(_schedTermsMap, k) || _schedTermsMap[k].includes(actT);
      };
      let schedList = _schedules.filter(s => isScheduleOpenInActiveTerm(s && s.id));
      const schedMap = _dbTermMeta && _dbTermMeta.scheduleCoursesMap;
      if (schedMap && Object.keys(schedMap).length > 0) {
        const itemCodes = items.map(x => String(x.code || '').toUpperCase().trim()).filter(Boolean);
        const matched = schedList.filter(s => {
          const list = schedMap[s.name] || schedMap[String(s.id)] || [];
          if (!Array.isArray(list) || !list.length) return false;
          const upSet = new Set(list.map(c => String(c || '').toUpperCase().trim()));
          return itemCodes.some(code => upSet.has(code));
        });
        if (matched.length > 0) schedList = matched;
      }
      selSched.innerHTML = schedList.map(s => {
        const nm = String(s.name || '').trim();
        const dt = String(s.day_time || '').trim();
        const label = (!dt || dt === nm || nm.includes(dt)) ? nm : `${nm} (${dt})`;
        const val = (!dt || dt === nm || nm.includes(dt)) ? nm : `${nm} ${dt}`;
        return `<option value="${esc(val)}" data-sched-id="${esc(s.id || '')}">${esc(label)}</option>`;
      }).join('');
    }
    const selMode = document.getElementById('selCheckoutMode');
    if (selMode) {
      if (selMode.parentElement) selMode.parentElement.style.display = isEffNonTuition ? 'none' : '';
      if (!isEffNonTuition) {
        const policy = (typeof global.resolveCourseLearningModePolicy === 'function') ? global.resolveCourseLearningModePolicy(items, _courseModes) : { mode: (typeof global.resolveFixedLearningModeByCourse === 'function' ? global.resolveFixedLearningModeByCourse(items) : 'Onsite'), locked: true };
        selMode.value = policy.mode;
        selMode.disabled = Boolean(policy.locked);
        selMode.style.opacity = policy.locked ? '0.88' : '1';
        selMode.style.cursor = policy.locked ? 'not-allowed' : 'pointer';
        const modeLbl = selMode.parentElement ? selMode.parentElement.querySelector('label') : null;
        if (modeLbl) {
          const baseLbl = _currentLang === 'en' ? 'Learning Mode' : (_currentLang === 'zh' ? '上课方式' : 'รูปแบบเรียน');
          const lockTxt = _currentLang === 'en' ? 'Fixed by course' : (_currentLang === 'zh' ? '按课程固定' : 'กำหนดตามคอร์ส');
          modeLbl.innerHTML = policy.locked ? `${esc(baseLbl)} <span style="font-size:10.5px; color:#0369A1; font-weight:700;"><i class="fa-solid fa-lock"></i> ${esc(lockTxt)}</span>` : esc(baseLbl);
        }
      }
    }
    const selDeliv = document.getElementById('selCheckoutDelivery');
    if (selDeliv) {
      if (selDeliv.parentElement) selDeliv.parentElement.style.display = isExamOnly ? 'none' : '';
      if (isExamOnly) selDeliv.value = 'รับเอง';
      if (selDeliv.options[1]) {
        selDeliv.options[1].textContent = `${t('delivShip')} (+฿${_shippingFee})`;
      }
    }
    _lastCheckoutSchedId = getCheckoutSelectedScheduleId();
    populateCheckoutGroupOptions(false);
    recalcCheckout();
    document.getElementById('modalStudentCheckout')?.classList.remove('st-hidden');
  }

  let _checkoutGroupMetaFetching = false;
  let _lastCheckoutSchedId = '';
  function sortCheckoutGroupList(list) {
    if (!Array.isArray(list) || list.length <= 1) return list;
    return list.slice().sort((a, b) => {
      const sa = String((a && a.section) || '').trim();
      const sb = String((b && b.section) || '').trim();
      if (!sa && !sb) return 0;
      if (!sa) return 1;
      if (!sb) return -1;
      const aAlpha = /^[A-Za-z]/.test(sa);
      const bAlpha = /^[A-Za-z]/.test(sb);
      if (aAlpha !== bAlpha) return aAlpha ? -1 : 1;
      return sa.localeCompare(sb, 'en', { numeric: true, sensitivity: 'base' });
    });
  }

  function getCheckoutSelectedScheduleId() {
    const selSched = document.getElementById('selCheckoutSched');
    if (!selSched) return '';
    const opt = selSched.selectedOptions && selSched.selectedOptions[0];
    const dataId = opt && opt.dataset ? String(opt.dataset.schedId || '').trim() : '';
    if (dataId) return dataId.toUpperCase();
    const rawVal = String(selSched.value || '').trim();
    if (!rawVal) return '';
    const hit = _schedules.find((s) => {
      const sid = String(s.id || '').trim();
      const nm = String(s.name || '').trim();
      const dt = String(s.day_time || '').trim();
      return sid.toUpperCase() === rawVal.toUpperCase() || nm === rawVal || `${nm} ${dt}`.trim() === rawVal;
    });
    return hit && hit.id ? String(hit.id).trim().toUpperCase() : '';
  }

  function getCheckoutGroupsForSelection(items, schedId) {
    const tuitionItems = (Array.isArray(items) ? items : []).filter((c) => {
      const cat = detectCategory(c);
      return cat !== 'BOOKS' && cat !== 'EXAM';
    });
    if (!tuitionItems.length) return [];
    const courseCode = String(tuitionItems[0].code || tuitionItems[0].id || '').trim().toUpperCase();
    const cgMap = _dbTermMeta && _dbTermMeta.courseGroupMap;
    if (!courseCode || !cgMap || typeof cgMap !== 'object') return [];
    const mapKeys = Object.keys(cgMap);
    const exactKey = schedId ? `${courseCode}::${String(schedId).toUpperCase()}` : '';
    let rawArr = [];
    if (exactKey) {
      const kHit = mapKeys.find((k) => k.toUpperCase() === exactKey);
      if (kHit && Array.isArray(cgMap[kHit])) rawArr = cgMap[kHit];
    }
    if (!rawArr.length) {
      const allHit = mapKeys.find((k) => k.toUpperCase() === `${courseCode}::ALL`);
      if (allHit && Array.isArray(cgMap[allHit])) rawArr = cgMap[allHit];
    }
    const seen = new Set();
    const dedup = [];
    rawArr.forEach((g) => {
      if (!g) return;
      const section = String(g.section || 'A').replace(/^กลุ่ม\s*/i, '').trim();
      const lecturerName = String(g.lecturerName || '').trim();
      const room = String(g.room || '').trim();
      const sig = `${section.toUpperCase()}|${lecturerName}|${room}`;
      if (seen.has(sig)) return;
      seen.add(sig);
      dedup.push({ section, lecturerName, room });
    });
    return sortCheckoutGroupList(dedup);
  }

  function getStudentPreviousGroupSection() {
    if (!Array.isArray(_receipts) || !_receipts.length) return '';
    for (const r of _receipts) {
      const rType = String((r && r.receipt_type) || 'tuition').trim().toLowerCase();
      const cs = String((r && r.claim_status) || '').trim().toUpperCase();
      if (rType !== 'tuition' || cs === 'VOIDED' || cs === 'CANCELLED') continue;
      const grp = String((r && r.class_group) || '').replace(/^กลุ่ม\s*/i, '').trim().toUpperCase();
      if (grp && grp !== 'WAIT_ASSIGN') return grp;
    }
    return '';
  }

  function getCheckoutGroupSeatInfo(courseCode, schedVal, groupObj) {
    const roomNo = String((groupObj && groupObj.room) || '').trim().toUpperCase();
    const secUp = String((groupObj && groupObj.section) || '').replace(/^กลุ่ม\s*/i, '').trim().toUpperCase();
    if (!groupObj || secUp === 'WAIT_ASSIGN') return null;
    const caps = (_dbTermMeta && _dbTermMeta.roomCaps) || {};
    const capacity = roomNo && caps[roomNo] ? Number(caps[roomNo]) : 0;
    const seatRows = (_dbTermMeta && Array.isArray(_dbTermMeta.groupSeatCounts)) ? _dbTermMeta.groupSeatCounts : [];
    const codeUp = String(courseCode || '').trim().toUpperCase();
    const schedNorm = String(schedVal || '').replace(/\s+/g, ' ').trim();
    let enrolled = 0;
    let matchedAny = false;
    seatRows.forEach((sr) => {
      if (!sr) return;
      const srCode = String(sr.item_code || '').trim().toUpperCase();
      const srGrp = String(sr.class_group || '').replace(/^กลุ่ม\s*/i, '').trim().toUpperCase();
      const srRoom = String(sr.room || '').trim().toUpperCase();
      const srSched = String(sr.schedule || '').replace(/\s+/g, ' ').trim();
      if (srCode !== codeUp || srGrp !== secUp) return;
      if (roomNo && srRoom && srRoom !== roomNo) return;
      if (schedNorm && srSched && srSched !== schedNorm && !schedNorm.includes(srSched) && !srSched.includes(schedNorm)) return;
      enrolled += Number(sr.enrolled_count || 0);
      matchedAny = true;
    });
    if (capacity <= 0 && !matchedAny) return null;
    if (capacity <= 0) return { enrolled, capacity: 0, remaining: -1, status: 'ok' };
    const remaining = Math.max(0, capacity - enrolled);
    const status = remaining === 0 ? 'full' : (remaining <= 5 ? 'low' : 'ok');
    return { enrolled, capacity, remaining, status };
  }

  function formatCheckoutGroupOptionLabel(g, seatInfo) {
    const sec = String((g && g.section) || 'A').trim();
    const lec = String((g && g.lecturerName) || '').trim();
    const gPart = `${t('chkGroupPrefix')} ${sec}`;
    const lecPart = lec ? ` — ${t('chkGroupTeacherPrefix')}${lec}` : '';
    let seatPart = '';
    if (seatInfo && seatInfo.capacity > 0) {
      if (seatInfo.status === 'full') seatPart = ` • ${t('seatFullTxt')} (${seatInfo.enrolled}/${seatInfo.capacity})`;
      else if (seatInfo.status === 'low') seatPart = ` • ${t('seatLowPrefix')} ${seatInfo.remaining} ${t('seatUnit')} (${seatInfo.enrolled}/${seatInfo.capacity})`;
      else seatPart = ` • ${t('seatLeftPrefix')} ${seatInfo.remaining}/${seatInfo.capacity} ${t('seatUnit')}`;
    } else if (seatInfo && seatInfo.enrolled > 0) {
      seatPart = ` • ${seatInfo.enrolled} ${t('seatUnit')}`;
    }
    return `${gPart}${lecPart}${seatPart}`;
  }

  function parseCheckoutSelectedGroup() {
    const sel = document.getElementById('selCheckoutGroup');
    const raw = sel ? String(sel.value || '').trim() : '';
    if (!raw || !raw.startsWith('{')) return null;
    try {
      const obj = JSON.parse(raw);
      return obj && obj.section ? { section: String(obj.section).trim(), lecturerName: String(obj.lecturerName || '').trim(), room: String(obj.room || '').trim() } : null;
    } catch (_) {
      return null;
    }
  }

  function onCheckoutGroupChange() {
    const sel = document.getElementById('selCheckoutGroup');
    const hint = document.getElementById('lblCheckoutGroupHint');
    if (sel) sel.style.borderColor = '';
    if (!hint) return;
    const parsed = parseCheckoutSelectedGroup();
    if (!parsed) {
      const schedId = getCheckoutSelectedScheduleId();
      const groups = getCheckoutGroupsForSelection(_checkoutItems.length ? _checkoutItems : (_checkoutCourse ? [_checkoutCourse] : []), schedId);
      if (groups.length === 0 && _dbTermMeta && _dbTermMeta.courseGroupMap) {
        hint.innerHTML = `<i class="fa-solid fa-circle-info"></i> <span>${esc(t('chkGroupNoMapHint'))}</span>`;
        hint.classList.remove('st-hidden');
      } else {
        hint.innerHTML = '';
        hint.classList.add('st-hidden');
      }
      return;
    }
    if (String(parsed.section).toUpperCase() === 'WAIT_ASSIGN') {
      hint.setAttribute('data-state', 'warn');
      hint.style.background = '#FEF3C7'; hint.style.borderColor = '#F59E0B'; hint.style.color = '#92400E';
      hint.innerHTML = `<i class="fa-solid fa-hourglass-half"></i> <span>${esc(t('chkGroupNoMapHint'))}</span>`;
      hint.classList.remove('st-hidden');
      return;
    }
    hint.removeAttribute('data-state');
    const items = _checkoutItems.length ? _checkoutItems : (_checkoutCourse ? [_checkoutCourse] : []);
    const primaryTuition = items.find((c) => { const cat = detectCategory(c); return cat !== 'BOOKS' && cat !== 'EXAM'; });
    const schedVal = (document.getElementById('selCheckoutSched')?.value || '').trim();
    const seatInfo = primaryTuition ? getCheckoutGroupSeatInfo(primaryTuition.code || primaryTuition.id, schedVal, parsed) : null;
    if (seatInfo && seatInfo.status === 'full') {
      hint.style.background = '#FEE2E2'; hint.style.borderColor = '#FCA5A5'; hint.style.color = '#991B1B';
    } else if (seatInfo && seatInfo.status === 'low') {
      hint.style.background = '#FEF3C7'; hint.style.borderColor = '#FCD34D'; hint.style.color = '#92400E';
    } else {
      hint.style.background = '#F0FDF4'; hint.style.borderColor = '#86EFAC'; hint.style.color = '#166534';
    }
    const prevSec = getStudentPreviousGroupSection();
    const prevTag = (prevSec && prevSec === String(parsed.section).toUpperCase()) ? ` <span style="opacity:0.85;">(${esc(t('chkGroupPrevHint'))})</span>` : '';
    hint.innerHTML = `<i class="fa-solid fa-users-rectangle"></i> <span>${esc(formatCheckoutGroupOptionLabel(parsed, seatInfo))}${prevTag}</span>`;
    hint.classList.remove('st-hidden');
  }

  function populateCheckoutGroupOptions(preserveCurrent = false) {
    const wrap = document.getElementById('wrapCheckoutGroup');
    const sel = document.getElementById('selCheckoutGroup');
    if (!wrap || !sel) return;
    const items = _checkoutItems.length ? _checkoutItems : (_checkoutCourse ? [_checkoutCourse] : []);
    const isEffNonTuition = items.length > 0 && items.every((c) => {
      const cat = detectCategory(c);
      return cat === 'BOOKS' || cat === 'EXAM';
    });
    if (isEffNonTuition || !items.length) {
      wrap.style.display = 'none';
      sel.innerHTML = '';
      onCheckoutGroupChange();
      return;
    }
    wrap.style.display = '';
    if ((!_dbTermMeta || !_dbTermMeta.courseGroupMap) && !_checkoutGroupMetaFetching && _sb) {
      _checkoutGroupMetaFetching = true;
      resolveActiveYearTerm()
        .then((at) => loadLecturerAndTermMeta(at.yearBE, at.term))
        .then(() => { _checkoutGroupMetaFetching = false; populateCheckoutGroupOptions(true); })
        .catch(() => { _checkoutGroupMetaFetching = false; });
    }
    const prevSelected = preserveCurrent ? String(sel.value || '') : '';
    const schedId = getCheckoutSelectedScheduleId();
    const groups = getCheckoutGroupsForSelection(items, schedId);
    const waitObj = { section: 'WAIT_ASSIGN', lecturerName: 'กลุ่มอื่นๆ', room: '' };
    const otherOptHtml = `<option value="${esc(JSON.stringify(waitObj))}">${esc(t('chkGroupWaitAssign'))}</option>`;
    const primaryTuitionForSeats = items.find((c) => { const cat = detectCategory(c); return cat !== 'BOOKS' && cat !== 'EXAM'; });
    const seatCourseCode = primaryTuitionForSeats ? String(primaryTuitionForSeats.code || primaryTuitionForSeats.id || '').trim() : '';
    const seatSchedVal = (document.getElementById('selCheckoutSched')?.value || '').trim();
    const realOptsHtml = groups.map((g) => `<option value="${esc(JSON.stringify(g))}">${esc(formatCheckoutGroupOptionLabel(g, seatCourseCode ? getCheckoutGroupSeatInfo(seatCourseCode, seatSchedVal, g) : null))}</option>`).join('');
    if (groups.length === 1) {
      sel.innerHTML = realOptsHtml;
      sel.selectedIndex = 0;
    } else if (groups.length > 1) {
      sel.innerHTML = `<option value="">${esc(t('chkGroupPlaceholder'))}</option>` + realOptsHtml + otherOptHtml;
      const prevSec = getStudentPreviousGroupSection();
      const matchedPrev = prevSec ? groups.find((g) => String(g.section || '').toUpperCase() === prevSec) : null;
      if (matchedPrev) sel.value = JSON.stringify(matchedPrev);
      else sel.value = '';
    } else {
      sel.innerHTML = otherOptHtml;
      sel.selectedIndex = 0;
    }
    if (prevSelected && Array.from(sel.options).some((o) => o.value === prevSelected)) {
      sel.value = prevSelected;
    }
    onCheckoutGroupChange();
  }

  function onCheckoutSchedChange() {
    _lastCheckoutSchedId = getCheckoutSelectedScheduleId();
    populateCheckoutGroupOptions(false);
    recalcCheckout();
  }

  function openCheckout(courseId) {
    const c = _courses.find(x => String(x.id || x.code) === String(courseId));
    if (!c) return;
    if (_lockedCategories.has(detectCategory(c))) {
      showToast(t('errCategoryLocked'));
      return;
    }
    openCheckoutList([c]);
  }

  function closeCheckout() { document.getElementById('modalStudentCheckout')?.classList.add('st-hidden'); }

  function recalcCheckout() {
    if (!_checkoutItems.length && !_checkoutCourse) return;
    const items = _checkoutItems.length ? _checkoutItems : [_checkoutCourse];
    const deliv = document.getElementById('selCheckoutDelivery')?.value || 'รับเอง';
    const schedVal = (document.getElementById('selCheckoutSched')?.value || '').trim();
    const _curSchedId = getCheckoutSelectedScheduleId();
    if (_curSchedId !== _lastCheckoutSchedId) {
      _lastCheckoutSchedId = _curSchedId;
      populateCheckoutGroupOptions(false);
    }
    const b = computeCheckoutBreakdown(items, deliv, schedVal);
    const selDelivEl = document.getElementById('selCheckoutDelivery');
    if (selDelivEl && selDelivEl.options && selDelivEl.options[1]) {
      const sFeeNum = Math.max(0, Number(_shippingFee || 0));
      selDelivEl.options[1].textContent = sFeeNum > 0
        ? `${t('delivShip').replace(/\s*\(\+฿[\d,.]+\)/, '')} (+฿${sFeeNum.toLocaleString('en-US')})`
        : t('delivShip').replace(/\s*\(\+฿[\d,.]+\)/, '');
    }
    const hasExamInCart = items.some((c) => detectCategory(c) === 'EXAM');
    const examDelivAnchor = document.getElementById('selCheckoutDelivery')?.parentElement;
    let examDelivWrap = document.getElementById('boxCheckoutExamResultDelivery');
    if (hasExamInCart && examDelivAnchor && examDelivAnchor.parentNode) {
      if (!examDelivWrap) {
        examDelivWrap = document.createElement('div');
        examDelivWrap.id = 'boxCheckoutExamResultDelivery';
        examDelivWrap.style.cssText = 'margin:8px 0; padding:10px 12px; border:1.5px solid #0284C7; border-radius:10px; background:#F0F9FF;';
        examDelivAnchor.parentNode.insertBefore(examDelivWrap, examDelivAnchor.nextSibling);
      }
      const exRule = _feeRules.hsk_result_shipping_fee || null;
      const exShipOn = Boolean(exRule && String(exRule.mode || 'always').toLowerCase() !== 'disabled');
      const exShipFee = exShipOn ? Math.max(0, Number(exRule.amount || 0)) : 0;
      const exPrevSel = document.getElementById('selCheckoutExamDelivery');
      const exPrevVal = exPrevSel ? exPrevSel.value : 'รับเอง';
      const exLbl = _currentLang === 'en' ? 'HSK / YCT Result Delivery' : (_currentLang === 'zh' ? 'HSK / YCT 成绩单领取方式' : 'วิธีรับผลสอบ HSK / YCT');
      const exPickLbl = _currentLang === 'en' ? 'Pick up in person at academy (Free ฿0)' : (_currentLang === 'zh' ? '到校自取成绩单（免费 ฿0）' : 'รับผลสอบด้วยตนเองที่สถาบัน (ฟรี ฿0)');
      const exShipLbl = _currentLang === 'en'
        ? `Postal delivery (+฿${exShipFee.toLocaleString('en-US')} per receipt)`
        : (_currentLang === 'zh'
          ? `邮寄成绩单（+฿${exShipFee.toLocaleString('en-US')} / 每张收据）`
          : `จัดส่งผลสอบทางไปรษณีย์ (+฿${exShipFee.toLocaleString('en-US')} เหมาจ่ายต่อใบเสร็จ)`);
      examDelivWrap.innerHTML = `<label for="selCheckoutExamDelivery" style="display:block;font-size:12px;font-weight:800;color:#0369A1;margin-bottom:4px;"><i class="fa-solid fa-envelope-open-text"></i> ${esc(exLbl)}</label><select id="selCheckoutExamDelivery" class="st-input" onchange="OcaStudentPortal.recalcCheckout()"><option value="รับเอง">${esc(exPickLbl)}</option>${exShipOn ? `<option value="จัดส่งผลสอบ">${esc(exShipLbl)}</option>` : ''}</select>`;
      const exNewSel = document.getElementById('selCheckoutExamDelivery');
      if (exNewSel) exNewSel.value = (exShipOn && exPrevVal === 'จัดส่งผลสอบ') ? 'จัดส่งผลสอบ' : 'รับเอง';
      examDelivWrap.classList.remove('st-hidden');
    } else if (examDelivWrap) {
      examDelivWrap.classList.add('st-hidden');
    }
    const wantsExamShipUI = hasExamInCart && document.getElementById('selCheckoutExamDelivery')?.value === 'จัดส่งผลสอบ';
    const shipBox = document.getElementById('boxCheckoutShippingAddr');
    if (shipBox) {
      const isExamOnlyShip = items.every((c) => detectCategory(c) === 'EXAM');
      const needShip = (!isExamOnlyShip && isStudentShippingDelivery(deliv)) || wantsExamShipUI;
      if (needShip) {
        shipBox.classList.remove('st-hidden');
        const stAddr = String((_student && _student.address) || '').trim();
        const prevEl = document.getElementById('lblCheckoutShippingAddrPreview');
        const inpEl = document.getElementById('inpCheckoutShippingAddr');
        const editBtn = document.getElementById('btnEditCheckoutShippingAddr');
        if (stAddr.length >= 10) {
          shipBox.style.background = '#F8FAFC';
          shipBox.style.borderColor = '#CBD5E1';
          if (prevEl) { prevEl.style.color = '#334155'; prevEl.textContent = stAddr; }
          if (editBtn) editBtn.classList.remove('st-hidden');
        } else {
          shipBox.style.background = '#FEF3C7';
          shipBox.style.borderColor = '#F59E0B';
          if (prevEl) { prevEl.style.color = '#92400E'; prevEl.textContent = t('chkShipAddrMissing'); }
          if (inpEl) inpEl.classList.remove('st-hidden');
          if (editBtn) editBtn.classList.add('st-hidden');
        }
      } else {
        shipBox.classList.add('st-hidden');
      }
    }
    const box = document.getElementById('boxCheckoutFeeBreakdown');
    const roundBox = document.getElementById('boxCheckoutRoundOpenDate');
    if (roundBox) {
      const isEffNonTuition = items.every((c) => {
        const cat = detectCategory(c);
        return cat === 'BOOKS' || cat === 'EXAM';
      });
      const openDt = (!isEffNonTuition && schedVal) ? resolveRoundOpenDate(schedVal) : '';
      if (openDt) {
        const lbl = _currentLang === 'en' ? 'Class Start Date' : (_currentLang === 'zh' ? '开课日期' : 'วันเปิดเรียนรอบนี้');
        roundBox.innerHTML = `<i class="fa-regular fa-calendar-check"></i> <span>${esc(lbl)}: <strong>${esc(openDt)}</strong></span>`;
        roundBox.classList.remove('st-hidden');
      } else {
        roundBox.innerHTML = '';
        roundBox.classList.add('st-hidden');
      }
    }
    if (box) {
      const codeLabel = items.map(c => c.code).join(', ');
      const isBookOnly = items.every((c) => detectCategory(c) === 'BOOKS');
      const isExamOnly = items.every((c) => detectCategory(c) === 'EXAM');
      const isEffNonTuition = items.every((c) => {
        const cat = detectCategory(c);
        return cat === 'BOOKS' || cat === 'EXAM';
      });
      const baseFeeLabel = isBookOnly ? t('feeBooks') : (isExamOnly ? t('feeExam') : (isEffNonTuition ? `${t('feeBooks')} + ${t('feeExam')}` : t('feeTuition')));
      const rows = [`<div style="display:flex;justify-content:space-between;"><span>${esc(baseFeeLabel)} (${esc(codeLabel)})</span><span>฿${b.base.toLocaleString('en-US')}</span></div>`];
      if (b.regFee > 0) rows.push(`<div style="display:flex;justify-content:space-between;"><span>${esc(t('feeReg'))}</span><span>+฿${b.regFee.toLocaleString('en-US')}</span></div>`);
      if (b.otherFee > 0) rows.push(`<div style="display:flex;justify-content:space-between;"><span>${esc(t('feeOther'))}</span><span>+฿${b.otherFee.toLocaleString('en-US')}</span></div>`);
      if (b.latePenalty > 0) rows.push(`<div style="display:flex;justify-content:space-between;color:#D97706;"><span>${esc(t('feeLatePenalty'))}</span><span>+฿${b.latePenalty.toLocaleString('en-US')}</span></div>`);
      if (b.shipping > 0) rows.push(`<div style="display:flex;justify-content:space-between;"><span>${esc(t('feeShipping'))}</span><span>+฿${b.shipping.toLocaleString('en-US')}</span></div>`);
      if (b.discount > 0) rows.push(`<div class="st-accent-text" style="display:flex;justify-content:space-between;"><span>${esc(t('feeDiscount'))}</span><span>-฿${b.discount.toLocaleString('en-US')}</span></div>`);
      box.innerHTML = rows.join('');
    }
    document.getElementById('lblCheckoutTotal').textContent = '฿' + b.total.toLocaleString('en-US', { minimumFractionDigits: 2 });
  }

  async function submitEnrollment() {
    if (!ensureOnlineOrToast()) return;
    if (_isSubmittingEnrollment) return;
    const items = _checkoutItems.length ? _checkoutItems : (_checkoutCourse ? [_checkoutCourse] : []);
    if (!_sb || !_student || !items.length) return;
    const sid = String(_student.student_id || '').trim();
    if (!sid) return;
    if (items.some((c) => detectCategory(c) === 'EXAM') && !guardHskProfileOrRedirect()) return;
    await syncServerBkkClock();
    if (!isEnrollmentWindowOpen()) {
      const isNew = isActiveTermNewCohort();
      showToast(formatClosedEnrollNotice(isNew ? _enrollWindowNew : _enrollWindow, isNew));
      return;
    }
    const lockedHit = items.find((c) => {
      const cat = detectCategory(c);
      const lk = cat === 'EXAM' ? 'exam' : (cat === 'BOOKS' ? 'books' : 'tuition');
      return _lockedCategories && (_lockedCategories.has(lk) || _lockedCategories.has(cat.toLowerCase()));
    });
    if (lockedHit) {
      showToast(t('catLockedMsg') || 'หมวดหมู่นี้ปิดรับสมัครชั่วคราว');
      return;
    }
    const closedCourseHit = items.find((c) => {
      const cat = detectCategory(c);
      return cat !== 'EXAM' && cat !== 'BOOKS' && typeof isCourseOpenInActiveTerm === 'function' && !isCourseOpenInActiveTerm(c);
    });
    if (closedCourseHit) {
      showToast('คอร์สนี้ยังไม่เปิดรับสมัครในภาคเรียนปัจจุบัน');
      return;
    }
    if (_pendingSlips.length > 0) { showToast(t('errPendingSlipExists')); return; }
    const tuitionItemsPreCheck = items.filter((c) => {
      const cat = detectCategory(c);
      return cat !== 'EXAM' && cat !== 'BOOKS';
    });
    const selectedCheckoutGroup = tuitionItemsPreCheck.length > 0 ? parseCheckoutSelectedGroup() : null;
    if (tuitionItemsPreCheck.length > 0 && !selectedCheckoutGroup) {
      const grpEl = document.getElementById('selCheckoutGroup');
      if (grpEl) { grpEl.style.borderColor = '#DC2626'; grpEl.focus(); }
      showToast(t('chkGroupRequiredErr'));
      return;
    }
    if (tuitionItemsPreCheck.length > 0 && selectedCheckoutGroup && String(selectedCheckoutGroup.section || '').toUpperCase() !== 'WAIT_ASSIGN' && typeof getCheckoutGroupSeatInfo === 'function') {
      const schedPreGrp = (document.getElementById('selCheckoutSched')?.value || '').trim();
      const seatPre = getCheckoutGroupSeatInfo(tuitionItemsPreCheck[0].code || tuitionItemsPreCheck[0].id, schedPreGrp, selectedCheckoutGroup);
      if (seatPre && seatPre.status === 'full') {
        showToast('กลุ่มเรียนที่เลือกเต็มแล้ว กรุณาเลือกกลุ่มเรียนอื่น');
        return;
      }
    }
    const isExamOnlyPre = items.every((c) => detectCategory(c) === 'EXAM');
    const delivPre = document.getElementById('selCheckoutDelivery')?.value || 'รับเอง';
    const examResDelivPre = (items.some((c) => detectCategory(c) === 'EXAM') && document.getElementById('selCheckoutExamDelivery')?.value === 'จัดส่งผลสอบ') ? 'จัดส่งผลสอบ' : '';
    const needsShippingAddress = (!isExamOnlyPre && isStudentShippingDelivery(delivPre)) || examResDelivPre === 'จัดส่งผลสอบ';
    let finalShipAddr = String((_student && _student.address) || '').trim();
    if (needsShippingAddress) {
      const shipInp = document.getElementById('inpCheckoutShippingAddr');
      if (shipInp && !shipInp.classList.contains('st-hidden') && shipInp.value.trim()) {
        finalShipAddr = shipInp.value.trim();
      }
      if (finalShipAddr.length < 10) {
        if (shipInp) {
          shipInp.classList.remove('st-hidden');
          shipInp.style.borderColor = '#DC2626';
          shipInp.focus();
        }
        showToast(t('errNeedShippingAddress'));
        return;
      }
    }
    const fileInput = document.getElementById('inpCheckoutSlipFile');
    const file = fileInput && fileInput.files && fileInput.files[0];
    const fileErr = validateImageFile(file);
    if (fileErr) { showToast(fileErr); return; }

    _isSubmittingEnrollment = true;
    const btn = document.getElementById('btnSubmitCheckout');
    if (btn) btn.disabled = true;
    let slipReserved = false;
    let slipQueuedOk = false;

    try {
      const { data: livePendingRow, error: livePendingErr } = await _sb
        .from('fee_settings')
        .select('key, mode')
        .eq('key', 'pending_slip:' + sid)
        .maybeSingle();
      if (livePendingErr) {
        console.warn('[submitEnrollment] live pending check error:', livePendingErr.message || livePendingErr);
        showToast(`${t('slipSubmitFail')} ${livePendingErr.message || livePendingErr}`);
        return;
      }
      if (livePendingRow) {
        const liveMode = String(livePendingRow.mode || '').toUpperCase();
        if (/PENDING|APPROVING|CARD_REPLACE/.test(liveMode)) {
          showToast(t('errPendingSlipExists'));
          return;
        }
      }
      if (!(await verifyImageMagicBytes(file))) { showToast(t('errMagicBytes')); return; }
      if (!_student || String(_student.student_id || '').trim() !== sid) return;
      const delivPreCalc = document.getElementById('selCheckoutDelivery')?.value || 'รับเอง';
      const schedPreCalc = (document.getElementById('selCheckoutSched')?.value || '').trim();
      const totalPreCalc = computeCheckoutBreakdown(items, delivPreCalc, schedPreCalc).total;
      let slipGuardMeta = null;
      if (global.OcaSlipGuard && typeof global.OcaSlipGuard.verifySlipBeforeUpload === 'function') {
        const gRes = await global.OcaSlipGuard.verifySlipBeforeUpload(file, _sb, { studentId: sid, amount: totalPreCalc, requireBankQr: true, checkAge: true, reserve: true });
        if (!_student || String(_student.student_id || '').trim() !== sid) {
          if (gRes && gRes.reserved && typeof global.OcaSlipGuard.releasePendingSlipReservation === 'function') await global.OcaSlipGuard.releasePendingSlipReservation(_sb, sid);
          return;
        }
        if (gRes && gRes.blocked) throw new Error(gRes.reason || t('errDupSlip'));
        slipGuardMeta = gRes || null;
        slipReserved = Boolean(gRes && gRes.reserved);
      }
      const deliv = document.getElementById('selCheckoutDelivery')?.value || 'รับเอง';
      const typedCheckoutAddr = String(document.getElementById('inpCheckoutShippingAddr')?.value || '').trim();
      const effectiveNewAddr = typedCheckoutAddr.length >= 10 ? typedCheckoutAddr : finalShipAddr;
      if (effectiveNewAddr && effectiveNewAddr.length >= 10 && effectiveNewAddr !== String((_student && _student.address) || '').trim()) {
        await persistStudentAddressAuthoritative(sid, effectiveNewAddr);
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        _student.address = effectiveNewAddr;
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({ student: _student, needsDobSetup: _needsDobSetup }));
        const profAddrEl = document.getElementById('profAddress');
        if (profAddrEl) profAddrEl.value = effectiveNewAddr;
      }
      const selSchedVal = (document.getElementById('selCheckoutSched')?.value || '').trim();
      const b = computeCheckoutBreakdown(items, deliv, selSchedVal);
      const total = b.total;
      const { yearBE, term } = await resolveActiveYearTerm();
      if (!_student || String(_student.student_id || '').trim() !== sid) return;
      const rawExt = (String(file.name || '').split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      const ext = /^(jpg|jpeg|png|webp)$/.test(rawExt) ? rawExt : 'jpg';
      const privName = `student_slip_${sid}_${Date.now()}.${ext}`;
      const path = 'payment-slips/' + privName;
      const upOpts = { contentType: file.type || 'image/jpeg', cacheControl: '31536000', upsert: false };
      let storedPath = path;
      const cleanSlipUpload = await stripJpegExifLossless(file);
      const { error: privErr } = await _sb.storage.from('payment-slips').upload(privName, cleanSlipUpload, upOpts);
      if (privErr) throw privErr;
      if (!_student || String(_student.student_id || '').trim() !== sid) return;

      const tuitionItemsList = items.filter(c => {
        const cat = detectCategory(c);
        return cat !== 'EXAM' && cat !== 'BOOKS';
      });
      const isNonTuitionOrder = tuitionItemsList.length === 0;
      const firstTuition = tuitionItemsList[0] || null;
      const primaryCourse = firstTuition
        ? String(firstTuition.name || firstTuition.code || '').trim()
        : '';
      const codesStr = items.map(c => c.code || c.name).filter(Boolean).join('+');
      const summaryName = (primaryCourse || items.map(c => c.name || c.code).filter(Boolean).join('+')).slice(0, 90);
      const decodedExt = decodeStudentExtNotes(_student.notes || '');
      const extObj = (decodedExt && decodedExt.ext) ? decodedExt.ext : {};
      const extraCoursesList = tuitionItemsList.map(c => ({
        i: c.id || c.code || '',
        c: c.code || c.id || '',
        n: c.name || c.code || '',
        q: Math.max(1, Number(c.qty) || 1),
        p: Math.max(0, Number(c.price) || 0)
      }));
      const bookItemsList = items.filter(c => detectCategory(c) === 'BOOKS').map(bk => ({
        i: bk.code || bk.id || '',
        n: bk.name || bk.code || '',
        q: Math.max(1, Number(bk.qty) || 1),
        p: Math.max(0, Number(bk.price) || 0)
      }));
      const examItemsList = items.filter(c => detectCategory(c) === 'EXAM').map(ex => {
        const em = (ex && ex._examMeta && typeof ex._examMeta === 'object') ? ex._examMeta : {};
        return {
          i: ex.id || ex.code || '',
          lv: ex.name || ex.code || '',
          fm: ex.format || em.format || 'Paper',
          q: Math.max(1, Number(ex.qty) || 1),
          p: Math.max(0, Number(ex.price) || 0),
          ed: em.examDate || ex.examDate || '',
          tm: em.time || ex.time || '',
          rm: em.room || ex.room || '',
          ac: em.admitCardDate || ex.admitCardDate || ''
        };
      });
      const examResDeliv = (examItemsList.length > 0 && document.getElementById('selCheckoutExamDelivery')?.value === 'จัดส่งผลสอบ') ? 'จัดส่งผลสอบ' : '';
      const extraMeta = {
        fn: formatStudentDisplayName(_student),
        ph: String(_student.phone_number || '').trim(),
        em: String(_student.email || '').trim(),
        li: String(_student.line_id || '').trim(),
        c: primaryCourse,
        s: isNonTuitionOrder ? '-' : selSchedVal,
        y: yearBE,
        t: term,
        dm: deliv,
        lm: isNonTuitionOrder ? '-' : (document.getElementById('selCheckoutMode')?.value || 'Onsite').trim(),
        md: isCurrentStudentNew() ? 'new' : 'returning',
        bf: b.tuitionBase,
        rf: b.regFee,
        ob: b.otherFee,
        da: b.discount,
        dn: b.normalDiscount,
        do: b.otherDiscount,
        lp: b.latePenalty,
        sf: b.shipping
      };
      if (examResDeliv === 'จัดส่งผลสอบ') {
        extraMeta.hsd = 'จัดส่งผลสอบ';
        if (isNonTuitionOrder) extraMeta.dm = 'จัดส่งผลสอบ';
      }
      if (!isNonTuitionOrder && selectedCheckoutGroup) {
        extraMeta.gr = String(selectedCheckoutGroup.section || '').trim().slice(0, 20);
        if (selectedCheckoutGroup.lecturerName) extraMeta.ir = String(selectedCheckoutGroup.lecturerName).trim().slice(0, 60);
        if (selectedCheckoutGroup.room) extraMeta.rm = String(selectedCheckoutGroup.room).trim().slice(0, 30);
      }
      if (needsShippingAddress && finalShipAddr) {
        extraMeta.ad = finalShipAddr.slice(0, 200);
      }
      if (slipGuardMeta) {
        if (slipGuardMeta.sha256) extraMeta.sh = String(slipGuardMeta.sha256).trim();
        if (slipGuardMeta.dhash) extraMeta.dh = String(slipGuardMeta.dhash).trim();
        if (slipGuardMeta.transRef) extraMeta.ref = String(slipGuardMeta.transRef).trim();
      }
      if (extraCoursesList.length > 0) extraMeta.ec = extraCoursesList;
      if (bookItemsList.length > 0) {
        extraMeta.eb = bookItemsList;
        if (isNonTuitionOrder && examItemsList.length === 0) extraMeta.bo = 1;
      }
      if (examItemsList.length > 0) {
        extraMeta.ee = examItemsList;
        if (isNonTuitionOrder && bookItemsList.length === 0) extraMeta.eo = 1;
      }
      if (extObj.company_name) {
        extraMeta.cn = String(extObj.company_name).trim();
        if (extObj.company_branch) extraMeta.cb = String(extObj.company_branch).trim();
        if (extObj.company_tax_id) extraMeta.ct = String(extObj.company_tax_id).trim();
        if (extObj.company_address) extraMeta.ca = String(extObj.company_address).trim();
      }
      const { error: delChunkErr } = await _sb.from('fee_settings').delete().like('key', 'pending_slip_c%:' + sid);
      if (delChunkErr) console.warn('[submitEnrollment] stale chunk cleanup warning:', delChunkErr.message || delChunkErr);
      if (!_student || String(_student.student_id || '').trim() !== sid) return;
      const nowIso = new Date().toISOString();
      const slipUpsertRows = [
        { key: 'pending_slip:' + sid, name: summaryName, amount: total, mode: 'PENDING', updated_at: nowIso },
        { key: 'pending_slip_url:' + sid, name: String(storedPath).slice(0, 90), amount: 1, mode: 'SLIP_URL', updated_at: nowIso },
        {
          key: 'student_notif:' + sid,
          name: ('ส่งสลิปแล้ว • รอเจ้าหน้าที่การเงินตรวจสลิป (' + summaryName + ')').slice(0, 90),
          amount: total,
          mode: 'SLIP_PENDING_REVIEW',
          updated_at: nowIso
        }
      ];
      const metaJson = JSON.stringify(extraMeta);
      for (let idx = 0, pos = 0; pos < metaJson.length; idx++, pos += 85) {
        slipUpsertRows.push({
          key: `pending_slip_c${idx}:${sid}`,
          name: metaJson.slice(pos, pos + 85),
          amount: idx,
          mode: 'SLIP_CHUNK',
          updated_at: nowIso
        });
      }
      const { error: pErr } = await _sb.from('fee_settings').upsert(slipUpsertRows, { onConflict: 'key' });
      if (pErr) throw pErr;
      slipQueuedOk = true;
      notifyStaffBackgroundPush('slip', 'มีสลิปใหม่รอตรวจสอบ', `${sid} • ${summaryName} (฿${Number(total || 0).toLocaleString('en-US')})`);
      broadcastToStaffSync('fee_settings', 'INSERT', { key: 'pending_slip:' + sid, name: summaryName, amount: Number(total || 0), mode: 'PENDING', updated_at: nowIso });
      if (!_student || String(_student.student_id || '').trim() !== sid) return;
      if (String(_student.status || '').trim().toUpperCase() === 'SLIP_REJECTED') {
        const { error: rstErr } = await _sb.from('students').update({ status: 'PENDING_PAYMENT_VERIFICATION' }).eq('student_id', sid);
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        if (rstErr) {
          console.warn('[submitEnrollment] reset SLIP_REJECTED status warning:', rstErr.message || rstErr);
        } else {
          const { data: rstChk } = await _sb.from('students').select('status').eq('student_id', sid).maybeSingle();
          if (!_student || String(_student.student_id || '').trim() !== sid) return;
          if (!rstChk || String(rstChk.status || '').trim().toUpperCase() !== 'PENDING_PAYMENT_VERIFICATION') {
            console.warn('[submitEnrollment] reset SLIP_REJECTED matched 0 rows (check session/RLS):', sid);
          } else {
            _student.status = 'PENDING_PAYMENT_VERIFICATION';
            sessionStorage.setItem(SESSION_KEY, JSON.stringify({ student: _student, needsDobSetup: _needsDobSetup }));
          }
        }
      }

      if (items.length > 1 || _cart.some(x => String(x.id || x.code) === String(items[0].id || items[0].code))) {
        _cart = [];
        persistCartToSession();
        renderCartBar();
      }
      closeCheckout();
      await loadStudentAppData(true);
      if (!_student || String(_student.student_id || '').trim() !== sid) return;
      subscribeStudentNotifications(true);
      switchTab('finance');
      logStudentAudit('STUDENT_ENROLL_SLIP', `Submitted slip for ${codesStr} (${deliv}) ฿${total}`, 'SUCCESS');
      showStudentDialog({
        mode: 'alert',
        tone: 'success',
        title: t('slipSubmitModalTitle'),
        message: `${codesStr} (฿${Number(total || 0).toLocaleString('en-US')})\n${t('slipSubmitModalMsg')}`,
        confirmText: t('dlgAck')
      });
    } catch (err) {
      if (slipReserved && !slipQueuedOk && global.OcaSlipGuard && typeof global.OcaSlipGuard.releasePendingSlipReservation === 'function') {
        await global.OcaSlipGuard.releasePendingSlipReservation(_sb, sid);
      }
      if (_student && String(_student.student_id || '').trim() === sid) {
        showToast(`${t('slipSubmitFail')} ${err.message || err}`);
      }
    } finally {
      _isSubmittingEnrollment = false;
      if (btn) btn.disabled = false;
    }
  }

  function hasActiveSlipRejection() {
    if (!_student || _pendingSlips.length > 0) return false;
    if (String(_student.status || '').trim().toUpperCase() === 'SLIP_REJECTED') return true;
    return Array.isArray(_notifs) && _notifs.some(n => String((n && n.mode) || '').trim().toUpperCase() === 'SLIP_REJECTED');
  }

  function renderSlipRejectedBannerHtml() {
    if (!hasActiveSlipRejection()) return '';
    const reasonLine = _latestRejectReason ? `<div style="font-size:12.5px;margin-top:4px;opacity:0.92;">${esc(_latestRejectReason)}</div>` : '';
    const isDarkTheme = typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark';
    const rejectColor = isDarkTheme ? '#FCA5A5' : '#DC2626';
    return `
      <div class="st-card st-warn-card" style="padding:14px 16px;border-left:4px solid #DC2626;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div style="flex:1;min-width:200px;">
          <div style="font-size:13.5px;font-weight:800;color:${rejectColor};"><i class="fa-solid fa-circle-exclamation"></i> ${esc(t('slipRejectedTitle'))}</div>
          ${reasonLine}
        </div>
        <button type="button" class="st-btn-primary" style="font-size:12.5px;padding:8px 14px;white-space:nowrap;" onclick="OcaStudentPortal.switchTab('enroll')">
          <i class="fa-solid fa-rotate-right"></i> ${esc(t('slipRejectedResubmitBtn'))}
        </button>
      </div>
    `;
  }

  function renderShortfallBannerHtml() {
    if (!_pendingShortfall || Number(_pendingShortfall.amount || 0) <= 0) return '';
    const sf = Number(_pendingShortfall.amount || 0);
    const paid = Number(_pendingShortfall.mode || 0);
    const sfFmt = sf.toLocaleString('th-TH', { minimumFractionDigits: 2 });
    const paidFmt = paid > 0 ? paid.toLocaleString('th-TH', { minimumFractionDigits: 2 }) : '';
    const lblTitle = _currentLang === 'en' ? 'Payment Shortfall — Action Required' : (_currentLang === 'zh' ? '转账金额不足 — 请补足差额' : 'ยอดโอนยังไม่ครบ — กรุณาโอนส่วนต่างเพิ่ม');
    const lblDesc = _currentLang === 'en'
      ? `${paidFmt ? `Paid ฿${paidFmt} • ` : ''}Remaining shortfall: ฿${sfFmt}. Receipts will be issued after full payment.`
      : (_currentLang === 'zh'
        ? `${paidFmt ? `已转账 ฿${paidFmt} • ` : ''}还需补足差额 ฿${sfFmt}，补齐后将立即开具收据。`
        : `${paidFmt ? `โอนแล้ว ฿${paidFmt} • ` : ''}ค้างโอนเพิ่มอีก ฿${sfFmt} (ใบเสร็จจะออกเมื่อชำระส่วนต่างครบแล้ว)`);
    const btnHtml = _pendingTopupSlip
      ? `<span style="background:#DCFCE7;color:#14532D;border:1px solid #16A34A;border-radius:8px;padding:7px 12px;font-size:12px;font-weight:800;white-space:nowrap;"><i class="fa-solid fa-circle-check"></i> ${_currentLang === 'en' ? 'Top-up Slip Sent' : (_currentLang === 'zh' ? '已提交补款水单' : 'ส่งสลิปโอนเพิ่มแล้ว (รอตรวจ)')}</span>`
      : `<button type="button" onclick="OcaStudentPortal.openTopupSlipModal()" style="background:#B45309;color:#FFFFFF;border:none;border-radius:8px;padding:8px 14px;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap;"><i class="fa-solid fa-qrcode"></i> ${_currentLang === 'en' ? `Pay Shortfall ฿${sfFmt}` : (_currentLang === 'zh' ? `补缴差额 ฿${sfFmt}` : `โอนส่วนต่าง ฿${sfFmt} & แนบสลิป`)}</button>`;
    return `
      <div class="st-card st-warn-card" style="padding:14px 16px;border:1.5px solid #F59E0B;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px;">
        <div style="flex:1;min-width:200px;">
          <div class="st-warn-label" style="font-size:13.5px;font-weight:800;"><i class="fa-solid fa-triangle-exclamation"></i> ${esc(lblTitle)}</div>
          <div style="font-size:12.5px;margin-top:3px;opacity:0.92;">${esc(lblDesc)}</div>
        </div>
        ${btnHtml}
      </div>`;
  }

  function openTopupSlipModal() {
    if (!_pendingShortfall) return;
    const amtEl = document.getElementById('lblStudentTopupAmount');
    if (amtEl) amtEl.textContent = '฿' + Number(_pendingShortfall.amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 });
    const bankEl = document.getElementById('lblTopupBankInfo');
    if (bankEl && _bankAccountInfo) bankEl.textContent = _bankAccountInfo;
    syncBankAccountNoDisplays();
    const inp = document.getElementById('inpStudentTopupSlipFile');
    if (inp) inp.value = '';
    document.getElementById('modalStudentTopupSlip')?.classList.remove('st-hidden');
  }

  function closeTopupSlipModal() {
    document.getElementById('modalStudentTopupSlip')?.classList.add('st-hidden');
  }

  let _isSubmittingTopup = false;
  async function submitTopupSlip() {
    if (_isSubmittingTopup || !_student || !_student.student_id || !_pendingShortfall || !_sb) return;
    if (typeof ensureOnlineOrToast === 'function' && !ensureOnlineOrToast()) return;
    const sid = String(_student.student_id || '').trim();
    if (!sid) return;
    const sfAmt = Math.max(0, Number(_pendingShortfall.amount || 0));
    const stFullName = String(_student.full_name || sid);
    const inp = document.getElementById('inpStudentTopupSlipFile');
    const file = inp && inp.files && inp.files[0];
    if (!file) { showToast(t('errNeedSlip') || 'กรุณาแนบรูปสลิปโอนส่วนต่าง'); return; }
    _isSubmittingTopup = true;
    const btn = document.getElementById('btnSubmitStudentTopup');
    if (btn) btn.disabled = true;
    let topupReserved = false;
    let topupQueuedOk = false;
    try {
      if (typeof validateImageFile === 'function') {
        const fileErr = validateImageFile(file);
        if (fileErr) { showToast(fileErr); return; }
      }
      if (typeof verifyImageMagicBytes === 'function') {
        const validMagic = await verifyImageMagicBytes(file);
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        if (!validMagic) { showToast(t('errImgType')); return; }
      }
      let topupGuardMeta = null;
      const slipGuard = global.OcaSlipGuard;
      if (slipGuard && typeof slipGuard.verifySlipBeforeUpload === 'function') {
        const guardRes = await slipGuard.verifySlipBeforeUpload(file, _sb, { studentId: sid, amount: sfAmt, requireBankQr: true, checkAge: true, reserve: true });
        if (!_student || String(_student.student_id || '').trim() !== sid) {
          if (guardRes && guardRes.reserved && typeof slipGuard.releasePendingSlipReservation === 'function') await slipGuard.releasePendingSlipReservation(_sb, sid);
          return;
        }
        if (guardRes && guardRes.blocked) {
          showToast(guardRes.reason || t('errDuplicateSlip') || 'สลิปนี้ถูกใช้งานในระบบแล้ว กรุณาใช้สลิปใหม่');
          return;
        }
        topupGuardMeta = guardRes || null;
        topupReserved = Boolean(guardRes && guardRes.reserved);
      }
      const ext = (file.name && file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const safeExt = /^(jpg|jpeg|png|webp)$/.test(ext) ? ext : 'jpg';
      const topupPrivName = `student_slip_${sid}_topup_${Date.now()}.${safeExt}`;
      const upOpts = { upsert: false, contentType: file.type || 'image/jpeg' };
      const path = 'payment-slips/' + topupPrivName;
      const cleanTopupUpload = await stripJpegExifLossless(file);
      const { error: privErr } = await _sb.storage.from('payment-slips').upload(topupPrivName, cleanTopupUpload, upOpts);
      if (privErr) throw privErr;
      if (!_student || String(_student.student_id || '').trim() !== sid) return;
      const topupNowIso = new Date().toISOString();
      const topupRows = [{
        key: 'pending_slip_topup:' + sid,
        name: String(path).slice(0, 90),
        amount: sfAmt,
        mode: 'TOPUP_PENDING',
        updated_at: topupNowIso
      }];
      if (topupGuardMeta && (topupGuardMeta.sha256 || topupGuardMeta.dhash || topupGuardMeta.transRef)) {
        topupRows.push({
          key: 'pending_slip_topup_g:' + sid,
          name: [
            String(topupGuardMeta.sha256 || '').trim().slice(0, 40),
            String(topupGuardMeta.dhash || '').trim().slice(0, 16)
          ].join('|').slice(0, 90),
          amount: sfAmt,
          mode: String(topupGuardMeta.transRef || '').trim().slice(0, 35) || 'TOPUP_GUARD',
          updated_at: topupNowIso
        });
      }
      const { error: fsErr } = await _sb.from('fee_settings').upsert(topupRows, { onConflict: 'key' });
      if (fsErr) throw fsErr;
      topupQueuedOk = true;
      const { error: audErr } = await _sb.from('security_audit_logs').insert([{
        action: 'STUDENT_TOPUP_SLIP',
        username: sid,
        full_name: stFullName,
        role: 'STUDENT',
        device_id: 'STUDENT_WEBAPP',
        device_info: navigator ? navigator.userAgent : 'Browser',
        details: `น.ศ. ${sid} แนบสลิปโอนส่วนต่างเพิ่ม +฿${sfAmt.toLocaleString('en-US')}`,
        records: 1,
        status: 'SUCCESS'
      }]);
      if (audErr) console.warn('[submitTopupSlip] audit log warning:', audErr.message);
      notifyStaffBackgroundPush('slip', 'มีสลิปโอนส่วนต่างรอตรวจ', `${sid} • +฿${sfAmt.toLocaleString('en-US')}`);
      broadcastToStaffSync('fee_settings', 'UPDATE', { key: 'pending_slip_topup:' + sid, name: sid, amount: sfAmt, mode: 'TOPUP_PENDING', updated_at: topupNowIso });
      if (!_student || String(_student.student_id || '').trim() !== sid) return;
      closeTopupSlipModal();
      showToast(_currentLang === 'en' ? 'Top-up slip submitted successfully' : (_currentLang === 'zh' ? '补款水单已提交' : 'ส่งสลิปโอนส่วนต่างเรียบร้อยแล้ว รอเจ้าหน้าที่ตรวจสอบ'));
      await loadStudentAppData(true);
    } catch (err) {
      console.error('[submitTopupSlip] error:', err);
      if (topupReserved && !topupQueuedOk && global.OcaSlipGuard && typeof global.OcaSlipGuard.releasePendingSlipReservation === 'function') {
        await global.OcaSlipGuard.releasePendingSlipReservation(_sb, sid);
      }
      if (_student && String(_student.student_id || '').trim() === sid) {
        showToast((err && err.message) || t('errTopupSubmitFailed'));
      }
    } finally {
      _isSubmittingTopup = false;
      if (btn) btn.disabled = false;
    }
  }

  function renderDroppedStatusBannerHtml() {
    if (!isStudentDroppedStatus(_student)) return '';
    return `
      <div class="st-card" style="padding:14px 16px;background:#FEE2E2;color:#991B1B;border:1.5px solid #FCA5A5;border-left:5px solid #B91C1C;display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px;">
        <span style="font-size:18px;color:#B91C1C;"><i class="fa-solid fa-circle-pause"></i></span>
        <div style="flex:1;min-width:200px;">
          <div style="font-size:13.5px;font-weight:800;">${esc(t('droppedBannerTitle'))}</div>
          <div style="font-size:12.5px;margin-top:2px;">${esc(t('droppedBannerDesc'))}</div>
        </div>
      </div>
    `;
  }

  function renderHomeSlipRejectedBanner() {
    const box = document.getElementById('boxHomeSlipRejectedBanner');
    if (!box) return;
    const html = renderDroppedStatusBannerHtml() + renderShortfallBannerHtml() + renderSlipRejectedBannerHtml();
    if (!html) {
      box.innerHTML = '';
      box.classList.add('st-hidden');
    } else {
      box.innerHTML = html;
      box.classList.remove('st-hidden');
    }
  }

  function translateThaiShortDate(rawDateStr, lang) {
    const src = String(rawDateStr || '').trim();
    const l = String(lang || _currentLang || 'th').toLowerCase();
    if (!src || l === 'th') return src;
    const months = {
      'ม.ค.': ['Jan', 1], 'ก.พ.': ['Feb', 2], 'มี.ค.': ['Mar', 3], 'เม.ย.': ['Apr', 4],
      'พ.ค.': ['May', 5], 'มิ.ย.': ['Jun', 6], 'ก.ค.': ['Jul', 7], 'ส.ค.': ['Aug', 8],
      'ก.ย.': ['Sep', 9], 'ต.ค.': ['Oct', 10], 'พ.ย.': ['Nov', 11], 'ธ.ค.': ['Dec', 12]
    };
    return src.replace(/(\d{1,2})\s+(ม\.ค\.|ก\.พ\.|มี\.ค\.|เม\.ย\.|พ\.ค\.|มิ\.ย\.|ก\.ค\.|ส\.ค\.|ก\.ย\.|ต\.ค\.|พ\.ย\.|ธ\.ค\.)\s+(\d{4})/g, (_, d, m, y) => {
      const info = months[m];
      if (!info) return _;
      const yrNum = Number(y);
      const adYear = yrNum > 2400 ? yrNum - 543 : yrNum;
      if (l === 'zh') return `${adYear}年${info[1]}月${Number(d)}日`;
      return `${Number(d)} ${info[0]} ${adYear}`;
    });
  }

  function renderScheduleTab() {
    const box = document.getElementById('boxStudentScheduleList');
    if (!box) return;
    const curCourse = String(_student?.current_course || '').trim();
    const curSched = String(_student?.current_schedule || '').trim();
    const activeY = Number((_activeYearTerm && _activeYearTerm.yearBE) || (_dbTermMeta && _dbTermMeta.yearBE) || 0);
    const activeT = Number((_activeYearTerm && _activeYearTerm.term) || (_dbTermMeta && _dbTermMeta.term) || 0);
    const _allValidTuition = (Array.isArray(_receipts) ? _receipts : []).filter((r) => {
      if (!r) return false;
      const st = String(r.status || '').toUpperCase();
      const claimSt = String(r.claim_status || '').toUpperCase();
      if (claimSt === 'VOIDED' || st === 'VOIDED' || st === 'CANCELLED' || st === 'SLIP_REJECTED' || st === 'PENDING_PAYMENT_VERIFICATION') return false;
      const rType = String(r.receipt_type || 'tuition').toLowerCase().trim();
      if (['book', 'textbook', 'exam', 'hsk', 'yct', 'card', 'other', 'fee', 'transfer'].includes(rType)) return false;
      return !/ค่าทำบัตร|บัตรนักศึกษา|ค่าธรรมเนียมย้ายคอร์ส|CARD/i.test(String(r.item_name || ''));
    });
    const _nonTransferTuition = _allValidTuition.filter((r) => !String(r.item_name || '').includes('ค่าธรรมเนียมย้ายคอร์ส'));
    const validTuition = _nonTransferTuition.length > 0 ? _nonTransferTuition : _allValidTuition;
    let activeReceipts = activeY && activeT
      ? validTuition.filter(r => Number(r.year_be || 0) === activeY && Number(r.term || 0) === activeT)
      : validTuition;
    if (!activeReceipts.length && validTuition.length) activeReceipts = [validTuition[0]];

    if (!curCourse && !activeReceipts.length) {
      box.innerHTML = `<div class="st-muted-text" style="font-size:13px;">${esc(t('noScheduleMsg'))}</div>`;
      return;
    }

    const dFrom = (_dbTermMeta && _dbTermMeta.dateFrom) || (_termInfo && _termInfo.dateFrom) || '';
    const dTo = (_dbTermMeta && _dbTermMeta.dateTo) || (_termInfo && _termInfo.dateTo) || '';
    const termDates = (dFrom && dTo) ? `${dFrom} - ${dTo}` : (dFrom || '');
    const entriesList = activeReceipts.length
      ? activeReceipts
      : [{ item_name: curCourse, schedule: curSched, learning_mode: 'Onsite', receipt_no: '' }];
    const seenKeys = new Set();
    const cardsHtml = [];
    entriesList.forEach((latestRc) => {
      const displayCourse = (latestRc.item_name || latestRc.item_code || curCourse || '-').trim();
      const uniqKey = (latestRc.receipt_no ? latestRc.receipt_no + ':' : '') + String(latestRc.item_code || displayCourse).toUpperCase();
      if (seenKeys.has(uniqKey)) return;
      seenKeys.add(uniqKey);
      const displaySched = latestRc.schedule || latestRc.schedule_info || curSched || '-';
      const rcYearNum = Number(latestRc.year_be || 0);
      const rcTermNumVal = Number(String(latestRc.term || '').replace(/[^0-9]/g, '').slice(-1) || 0);
      const isCardActiveTerm = (!activeY || !activeT) || (rcYearNum === activeY && rcTermNumVal === activeT);
      const roundOpen = isCardActiveTerm ? resolveRoundOpenDate(displaySched) : '';
      const cardDates = isCardActiveTerm ? ((roundOpen && dTo) ? `${roundOpen} - ${dTo}` : (roundOpen || termDates)) : '';
      const displayMode = latestRc.learning_mode || 'Onsite';
      const isPlaceholderRoom = (v) => {
        const s = String(v || '').trim().toLowerCase();
        return !s || s === '1111' || s === '-' || s === 'รอจัดสรร' || s === 'ไม่ระบุ' || s === 'tba' || s === 'pending';
      };
      const isPlaceholderLecturer = (v) => {
        const s = String(v || '').trim().toLowerCase();
        return !s || s === '-' || s === 'อื่นๆ' || s === 'ไม่ระบุผู้สอน' || s === 'อาจารย์ประจำกลุ่มเรียน' || s === 'tba' || s === 'pending';
      };
      let lecturerName = latestRc.teacher_name ? String(latestRc.teacher_name).trim() : '';
      let roomName = latestRc.room ? String(latestRc.room).trim() : '';
      const codeToken = displayCourse.split(/[\s-]/)[0].toUpperCase();
      if (isCardActiveTerm && (isPlaceholderLecturer(lecturerName) || isPlaceholderRoom(roomName)) && _dbTermMeta && _dbTermMeta.courseGroupMap && codeToken) {
        const entries = [];
        const schedNorm = String(displaySched || '').trim().toUpperCase();
        const schedEntries = [];
        Object.keys(_dbTermMeta.courseGroupMap).forEach((k) => {
          const kUp = k.toUpperCase();
          if (kUp.startsWith(codeToken + '::')) {
            const arr = _dbTermMeta.courseGroupMap[k];
            if (Array.isArray(arr)) {
              const sPart = kUp.split('::')[1] || '';
              if (sPart && sPart !== 'ALL' && schedNorm && (schedNorm.includes(sPart) || sPart.includes(schedNorm))) {
                schedEntries.push(...arr);
              }
              entries.push(...arr);
            }
          }
        });
        const pool = schedEntries.length > 0 ? schedEntries : entries;
        if (pool.length > 0) {
          const grpHint = latestRc.class_group ? String(latestRc.class_group).replace(/^กลุ่ม\s*/i, '').trim().toUpperCase() : '';
          const matched = (grpHint && pool.find(e => String(e.section || '').replace(/^กลุ่ม\s*/i, '').trim().toUpperCase() === grpHint)) || pool[0];
          if (isPlaceholderLecturer(lecturerName) && matched && !isPlaceholderLecturer(matched.lecturerName)) lecturerName = String(matched.lecturerName).trim();
          if (isPlaceholderRoom(roomName) && matched && !isPlaceholderRoom(matched.room)) roomName = String(matched.room).trim();
        }
      }
      if (isCardActiveTerm && isPlaceholderLecturer(lecturerName) && _termInfo && Array.isArray(_termInfo.slots)) {
        for (const slot of _termInfo.slots) {
          const hit = (slot.classes || []).find(cl => String(cl.courseCode || '').toUpperCase() === codeToken);
          if (hit) {
            const lecObj = _lecturerMap && _lecturerMap.lecturers && hit.lecturerId ? _lecturerMap.lecturers[String(hit.lecturerId)] : null;
            const cand = hit.lecturerName || (lecObj && lecObj.name) || '';
            if (!isPlaceholderLecturer(cand)) lecturerName = cand;
            break;
          }
        }
      }
      const normGrp = String(latestRc.class_group || '').replace(/^กลุ่ม\s*/i, '').trim();
      const grpBadgeHtml = normGrp
        ? (normGrp.toUpperCase() === 'WAIT_ASSIGN'
          ? `<span style="background:#FEF3C7;color:#92400E;border:1px solid #FCD34D;font-size:11.5px;font-weight:800;padding:3px 10px;border-radius:999px;"><i class="fa-solid fa-hourglass-half"></i> ${esc(t('schedGroupWait'))}</span>`
          : `<span style="background:#E0F2FE;color:#0369A1;border:1px solid #BAE6FD;font-size:11.5px;font-weight:800;padding:3px 10px;border-radius:999px;"><i class="fa-solid fa-users"></i> ${esc(t('chkGroupPrefix'))} ${esc(normGrp)}</span>`)
        : '';
      const isDropSt = isStudentDroppedStatus(_student);
      const topBadgeHtml = isDropSt
        ? `<span style="background:#FEE2E2;color:#991B1B;border:1px solid #FCA5A5;font-size:11.5px;font-weight:800;padding:3px 10px;border-radius:999px;"><i class="fa-solid fa-circle-pause"></i> ${esc(t('statusDroppedBadge'))}</span>`
        : (isCardActiveTerm
          ? `<span style="background:#022C22;color:#FDE68A;font-size:11.5px;font-weight:800;padding:3px 10px;border-radius:999px;"><i class="fa-solid fa-star"></i> ${esc(t('currentCourseBadge'))}</span>`
          : `<span style="background:#F1F5F9;color:#334155;border:1px solid #CBD5E1;font-size:11.5px;font-weight:800;padding:3px 10px;border-radius:999px;"><i class="fa-solid fa-clock-rotate-left"></i> ${esc(t('pastTermBadge'))}</span>`);
      const _rcTermDigits = String(latestRc.term || activeT || '').replace(/[^0-9]/g, '');
      const rcTermNum = (_rcTermDigits.length > 1 && /^[1-5]$/.test(_rcTermDigits.slice(-1))) ? _rcTermDigits.slice(-1) : _rcTermDigits;
      const rcYearBE = String(latestRc.year_be || activeY || '').replace(/[^0-9]/g, '');
      const termLabelText = (rcTermNum && rcYearBE)
        ? (_currentLang === 'en' ? `Term ${rcTermNum}/${rcYearBE}` : (_currentLang === 'zh' ? `第 ${rcTermNum} 学期 / ${rcYearBE}` : `เทอม ${rcTermNum}/${rcYearBE}`))
        : '';
      const rawRegIso = latestRc.created_at || latestRc.receipt_date || (_student && _student.created_at) || '';
      let regDateText = '';
      if (rawRegIso) {
        const dObj = new Date(rawRegIso);
        if (!isNaN(dObj.getTime())) {
          const dd = String(dObj.getDate()).padStart(2, '0');
          const mm = String(dObj.getMonth() + 1).padStart(2, '0');
          const yyBE = dObj.getFullYear() + 543;
          regDateText = `${dd}/${mm}/${yyBE}`;
        }
      }
      const roomBadgeHtml = roomName
        ? (String(roomName).trim() === '1111'
          ? `<span style="background:#FEF3C7;color:#92400E;border:1px solid #FCD34D;font-size:11.5px;font-weight:800;padding:2px 9px;border-radius:999px;white-space:nowrap;"><i class="fa-regular fa-clock"></i> ${esc(_currentLang === 'en' ? 'Room 1111 (Pending)' : (_currentLang === 'zh' ? '教室 1111 (待分配)' : 'ห้อง 1111 (รอจัดสรร)'))}</span>`
          : `<span style="background:#E0F2FE;color:#0369A1;border:1px solid #7DD3FC;font-size:11.5px;font-weight:800;padding:2px 9px;border-radius:999px;white-space:nowrap;"><i class="fa-solid fa-door-open"></i> ${esc(_currentLang === 'en' ? 'Room' : (_currentLang === 'zh' ? '教室' : 'ห้อง'))} ${esc(roomName)}</span>`)
        : `<span style="background:#F1F5F9;color:#475569;border:1px solid #CBD5E1;font-size:11px;font-weight:700;padding:2px 9px;border-radius:999px;white-space:nowrap;"><i class="fa-regular fa-clock"></i> ${esc(t('schedRoomPending'))}</span>`;
      cardsHtml.push(`
        <div class="st-schedule-active-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">${topBadgeHtml}${grpBadgeHtml}${roomBadgeHtml}</div>
            ${latestRc.receipt_no ? `<span style="background:#DCFCE7;color:#166534;font-size:11.5px;font-weight:700;padding:3px 10px;border-radius:999px;">#${esc(latestRc.receipt_no)}</span>` : ''}
          </div>
          <div data-i18n-locked="true" style="font-size:16.5px;font-weight:800;margin-top:4px;">${esc(translateStudentCourseName(displayCourse, _currentLang))}</div>
          <div data-i18n-locked="true" class="st-accent-text" style="font-size:13.5px;font-weight:700;"><i class="fa-regular fa-clock"></i> ${esc(translateStudentScheduleLabel(displaySched, _currentLang))} • ${esc(displayMode)}</div>
          ${lecturerName ? `<div class="st-muted-text" style="font-size:13px;"><i class="fa-solid fa-chalkboard-user"></i> <strong>${esc(t('lecturerLbl'))}:</strong> ${esc(lecturerName)}</div>` : ''}
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:6px 14px;margin-top:6px;padding-top:8px;border-top:1px dashed rgba(148,163,184,0.35);">
            ${termLabelText ? `<div class="st-muted-text" style="font-size:12.5px;"><i class="fa-solid fa-graduation-cap" style="color:#0369A1;"></i> <strong>${esc(t('termAcademicLbl'))}:</strong> ${esc(termLabelText)}</div>` : ''}
            ${regDateText ? `<div class="st-muted-text" style="font-size:12.5px;"><i class="fa-regular fa-calendar-plus" style="color:#047857;"></i> <strong>${esc(t('regDateLbl'))}:</strong> ${esc(regDateText)}</div>` : ''}
            ${cardDates ? `<div class="st-muted-text" style="font-size:12.5px;"><i class="fa-solid fa-calendar-check" style="color:#D97706;"></i> <strong>${esc(t('termPeriodLbl'))}:</strong> ${esc(translateThaiShortDate(cardDates, _currentLang))}</div>` : ''}
          </div>
        </div>
      `);
    });
    box.innerHTML = `<div style="display:flex;flex-direction:column;gap:12px;">${cardsHtml.join('')}</div>`;
  }

  function renderFinanceTab() {
    const pendBox = document.getElementById('boxStudentPendingSlips');
    if (pendBox) {
      const sfHtml = renderShortfallBannerHtml();
      const rejHtml = renderSlipRejectedBannerHtml();
      const pendHtml = _pendingSlips.map(p => {
        const metaParts = [];
        if (_pendingSlipMeta && typeof _pendingSlipMeta === 'object') {
          const mS = String(_pendingSlipMeta.s || '').trim();
          const mGr = String(_pendingSlipMeta.gr || '').replace(/^กลุ่ม\s*/i, '').trim();
          const mIr = String(_pendingSlipMeta.ir || '').trim();
          const mRm = String(_pendingSlipMeta.rm || '').trim();
          const mDm = String(_pendingSlipMeta.dm || '').trim();
          if (mS && mS !== '-') metaParts.push(translateStudentScheduleLabel(mS, _currentLang));
          if (mGr) metaParts.push(mGr.toUpperCase() === 'WAIT_ASSIGN' ? t('schedGroupWait') : `${t('chkGroupPrefix')} ${mGr}`);
          if (mIr) metaParts.push(mIr);
          if (mRm) metaParts.push(`${t('chkGroupRoomPrefix')} ${mRm}`);
          if (mDm) metaParts.push(formatDeliveryMethodLabel(mDm));
        }
        const metaLine = metaParts.length ? `<div class="st-muted-text" style="font-size:12px;margin-top:3px;word-break:break-word;">${esc(metaParts.join(' • '))}</div>` : '';
        return `
        <div class="st-card st-warn-card" style="padding:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div style="min-width:0;flex:1;">
            <div class="st-warn-label" style="font-size:13px;font-weight:800;">${esc(t('slipPendingCount'))}</div>
            <div style="font-size:14px;font-weight:700;">${esc(p.name)} • ฿${Number(p.amount || 0).toLocaleString('en-US')}</div>
            ${metaLine}
          </div>
          <span style="background:#F59E0B;color:#0F172A;font-size:11.5px;font-weight:800;padding:4px 10px;border-radius:999px;">PENDING</span>
        </div>`;
      }).join('');
      pendBox.innerHTML = sfHtml + rejHtml + pendHtml;
    }
    updateStudentNavBadges();
    const rcBox = document.getElementById('boxStudentReceiptsList');
    if (!rcBox) return;
    if (!_receipts.length) {
      rcBox.innerHTML = `<div class="st-muted-text" style="font-size:13px;">${esc(t('noReceiptsMsg'))}</div>`;
      return;
    }
    rcBox.innerHTML = _receipts.map(r => {
      const trk = String(r.tracking_number || '').trim();
      const trkUrl = trk ? buildTrackingUrl(trk) : '';
      const isShipDeliv = isStudentShippingDelivery(r.delivery_method);
      const claimUp = String(r.claim_status || '').trim().toUpperCase();
      let shipPillHtml = '';
      if (isShipDeliv) {
        if (claimUp === 'CLAIMED' || trk) {
          shipPillHtml = `<span class="oca-ship-pill-sent" style="margin-left:6px;"><i class="fa-solid fa-circle-check"></i> ${esc(t('shipStatusShipped'))}</span>`;
        } else {
          shipPillHtml = `<span class="oca-ship-pill-wait" style="margin-left:6px;"><i class="fa-solid fa-clock"></i> ${esc(t('shipStatusPending'))}</span>`;
        }
      }
      const mHskCode = String(r.edit_notes || '').match(/\[HSK_CODE:([^\]]+)\]/i);
      const hskCodeBadge = mHskCode
        ? `<div style="margin-top:4px;">${mHskCode[1].split(',').map(c => c.trim()).filter(Boolean).map(c => `<span style="display:inline-block;padding:1px 7px;border-radius:6px;background:#E0F2FE;color:#0369A1;border:1px solid #38BDF8;font-family:monospace;font-size:11px;font-weight:800;margin-right:4px;">HSK/YCT: ${esc(c)}</span>`).join('')}</div>`
        : '';
      return `
      <div class="st-receipt-item" onmouseenter="OcaStudentPortal.hoverReceipt('${esc(r.receipt_no)}', this)" onmouseleave="OcaStudentPortal.scheduleHideHoverPopover()">
        <div>
          <div data-i18n-locked="true" style="font-size:14px;font-weight:800;">#${esc(r.receipt_no)} • ${esc(r.item_name || r.item_code || '-')}</div>${hskCodeBadge}
          <div class="st-muted-text" style="font-size:12px;margin-top:2px;">
            ฿${Number(r.grand_total || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} • ${esc(formatDeliveryMethodLabel(r.delivery_method))}${shipPillHtml}
            ${trk ? ` • <strong class="st-link-accent">${esc(t('lblTrackingPrefix'))}${esc(trk)}</strong> <button type="button" onclick="OcaStudentPortal.copyTrackingNumber('${esc(trk)}')" style="display:inline-flex;align-items:center;gap:4px;margin-left:4px;padding:2px 8px;border-radius:999px;background:#F1F5F9;color:#0F172A;font-weight:700;font-size:11px;border:1px solid #CBD5E1;cursor:pointer;"><i class="fa-regular fa-copy"></i> ${esc(t('btnCopyTracking'))}</button> <a href="${esc(trkUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:4px;margin-left:4px;padding:2px 8px;border-radius:999px;background:#E0F2FE;color:#0369A1;font-weight:700;font-size:11px;text-decoration:none;border:1px solid #BAE6FD;"><i class="fa-solid fa-truck-fast"></i> ${esc(t('btnTrackParcel'))}</a>` : ''}
          </div>
        </div>
        <button type="button" class="st-btn-gold" style="font-size:12px;padding:6px 12px;" onclick="OcaStudentPortal.openReceiptDetail('${esc(r.receipt_no)}')">
          <i class="fa-solid fa-qrcode"></i> ${esc(t('btnReceiptQr'))}
        </button>
      </div>
    `; }).join('');
  }

  function copyTrackingNumber(code) {
    const val = String(code || '').trim();
    if (!val) return;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(val).then(() => {
        showToast(t('toastCopiedTracking') + val);
      }).catch(() => {
        showToast(t('lblTrackingPrefix') + val);
      });
    } else {
      try {
        const ta = document.createElement('textarea');
        ta.value = val;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast(t('toastCopiedTracking') + val);
      } catch (_) {
        showToast(t('lblTrackingPrefix') + val);
      }
    }
  }

  async function onProfilePhotoSelected(input) {
    const file = input && input.files && input.files[0];
    const fileErr = validateImageFile(file);
    if (fileErr) { showToast(fileErr); return; }
    if (!(await verifyImageMagicBytes(file))) { showToast(t('errMagicBytes')); return; }
    const statusEl = document.getElementById('lblAiPhotoStatus');
    const previewEl = document.getElementById('imgProfileAiPreview');
    const saveBtn = document.getElementById('btnSaveAiPhoto');
    if (saveBtn) saveBtn.classList.add('st-hidden');
    if (statusEl) statusEl.textContent = 'AI Processing...';
    try {
      const res = await global.OcaStudentAiPhoto.processPortraitToCrimson(file, (msg) => {
        if (statusEl) statusEl.textContent = msg;
      });
      _pendingAiPhoto = res;
      if (previewEl) previewEl.src = res.dataUrl;
      if (statusEl) {
        statusEl.removeAttribute('data-i18n');
        statusEl.textContent = (t('aiDone') || 'ตัดพื้นหลัง AI สำเร็จ') + ' (' + res.engine.toUpperCase() + ')';
      }
      if (saveBtn) saveBtn.classList.remove('st-hidden');
    } catch (err) {
      if (statusEl) statusEl.textContent = 'Error: ' + (err.message || err);
    } finally {
      if (input) input.value = '';
    }
  }

  async function saveAiPhoto() {
    if (!ensureOnlineOrToast()) return;
    if (!_sb || !_student || !_pendingAiPhoto || !_pendingAiPhoto.blob) return;
    const sid = String(_student.student_id || '').trim();
    if (!sid) return;
    const btn = document.getElementById('btnSaveAiPhoto');
    if (btn) btn.disabled = true;
    try {
      const path = `student_ai_${sid}_${Date.now()}.jpg`;
      const { error: upErr } = await _sb.storage.from('student-photos').upload(path, _pendingAiPhoto.blob, { contentType: 'image/jpeg', cacheControl: '604800', upsert: true });
      if (upErr) throw upErr;
      if (!_student || String(_student.student_id || '').trim() !== sid) return;
      const pubUrl = _sb.storage.from('student-photos').getPublicUrl(path)?.data?.publicUrl;
      if (!pubUrl) throw new Error('Public URL failed');
      const { error: rpcErr } = await _sb.rpc('student_portal_update_profile', { p_student_id: sid, p_photo_url: pubUrl });
      if (rpcErr) {
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        const { data: updRows, error: updErr } = await _sb.from('students').update({ photo_url: pubUrl }).eq('student_id', sid).select('student_id');
        if (updErr) throw updErr;
        if (!updRows || !updRows.length) throw new Error('ไม่สามารถบันทึกรูปโปรไฟล์ได้ (เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่)');
      }
      if (!_student || String(_student.student_id || '').trim() !== sid) return;
      _student.photo_url = pubUrl;
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ student: _student, needsDobSetup: _needsDobSetup }));
      renderHeaderAndProfile({ preserveProfileForm: true });
      updateStudentNavBadges();
      if (btn) btn.classList.add('st-hidden');
      logStudentAudit('STUDENT_PHOTO_UPDATE', `Student ${sid} updated profile portrait`, 'SUCCESS');
      broadcastToStaffSync('students', 'UPDATE', { student_id: sid });
      showToast(t('photoSaveSuccess'));
    } catch (err) {
      if (_student && String(_student.student_id || '').trim() === sid) {
        showToast(`${t('photoSaveFail')} ${err.message || err}`);
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function saveProfile(ev) {
    if (ev) ev.preventDefault();
    if (!ensureOnlineOrToast()) return;
    if (!_sb || !_student) return;
    const initialSid = String(_student.student_id || '').trim();
    if (!initialSid) return;
    const dobIso = normalizeDobIso(document.getElementById('profDob')?.value || '');
    if (!dobIso) { showToast(t('errBadDob')); return; }
    const rawPhoneInp = (document.getElementById('profPhone')?.value || '').trim();
    const rawEmergPhoneInp = (document.getElementById('profEmergPhone')?.value || '').trim();
    const phoneMatches = (rawPhoneInp.match(/\+?\d[\d\-]{6,14}/g) || []).filter(m => m.replace(/\D/g, '').length >= 8);
    if (phoneMatches.length >= 2) { showToast(t('errSinglePhoneOnly')); return; }
    const _valProfPhone = (global.OcaSharedUtils && typeof global.OcaSharedUtils.validatePhone === 'function') ? global.OcaSharedUtils.validatePhone : null;
    if (rawPhoneInp && _valProfPhone && !_valProfPhone(rawPhoneInp)) {
      showToast(_currentLang === 'en' ? 'Phone number must be 8–15 digits.' : (_currentLang === 'zh' ? '电话号码需为 8–15 位数字。' : 'กรุณากรอกเบอร์โทรศัพท์ 8–15 หลัก'));
      return;
    }
    if (rawEmergPhoneInp && _valProfPhone && !_valProfPhone(rawEmergPhoneInp)) {
      showToast(_currentLang === 'en' ? 'Emergency phone number must be 8–15 digits.' : (_currentLang === 'zh' ? '紧急联系电话需为 8–15 位数字。' : 'กรุณากรอกเบอร์โทรฉุกเฉิน 8–15 หลัก'));
      return;
    }
    const companyTaxIdInp = (document.getElementById('profCompanyTaxId')?.value || '').trim().replace(/\D/g, '');
    if (companyTaxIdInp && companyTaxIdInp.length !== 13) { showToast(t('errBadTaxId')); return; }

    const decodedPrev = decodeStudentExtNotes(_student.notes || '');
    const prevExt = decodedPrev.ext || {};
    const prevSp = splitStudentPrefixAndName(_student.prefix, _student.full_name);

    const rawPrefix = (document.getElementById('profPrefix')?.value || '').trim();
    const rawFullName = (document.getElementById('profFullName')?.value || '').trim();
    const spSave = splitStudentPrefixAndName(rawPrefix, rawFullName || _student.full_name);
    const prefix = prevSp.prefix || spSave.prefix || rawPrefix;
    const fullName = prevSp.fullName || spSave.fullName || rawFullName;
    const fullNameEn = (String(prevExt.full_name_en || '').trim() || (document.getElementById('profFullNameEn')?.value || '').trim()).toUpperCase();
    const gender = String(prevExt.gender || '').trim() || (document.getElementById('profGender')?.value || '').trim();
    const hadId = Boolean(String(_student.citizen_id || '').trim() || String(_student.passport_no || '').trim());
    const idType = hadId ? (prevExt.id_type || ((_student.passport_no && !_student.citizen_id) ? 'passport' : 'citizen')) : (document.getElementById('profIdType')?.value || 'citizen').trim();
    const rawCidInp = (document.getElementById('profCitizenId')?.value || '').trim();
    const rawPassInp = (document.getElementById('profPassportNo')?.value || '').trim();
    let citizenId = String(_student.citizen_id || '').trim();
    let passportNo = String(_student.passport_no || '').trim();
    if (!hadId && (rawCidInp || rawPassInp)) {
      if (idType === 'passport') {
        const cleanPass = (rawPassInp || rawCidInp).replace(/\s+/g, '').toUpperCase();
        if (!validateStudentIdInput('passport', cleanPass)) { showToast(t('passInvalidLive')); onCitizenIdInput('prof'); return; }
        passportNo = cleanPass;
        citizenId = cleanPass;
      } else {
        const cleanCid = rawCidInp.replace(/\D/g, '');
        if (!validateStudentIdInput('citizen', cleanCid)) { showToast(t('cidInvalidLive')); onCitizenIdInput('prof'); return; }
        citizenId = cleanCid;
        if (rawPassInp) passportNo = rawPassInp.replace(/\s+/g, '').toUpperCase();
      }
    }
    const ethnicity = String(_student.ethnicity || '').trim() || (document.getElementById('profEthnicity')?.value || '').trim();
    const nationality = String(_student.nationality || '').trim() || (document.getElementById('profNationality')?.value || '').trim();
    const companyName = String(prevExt.company_name || '').trim() || (document.getElementById('profCompanyName')?.value || '').trim();
    const companyTaxId = String(prevExt.company_tax_id || '').trim() || companyTaxIdInp;

    const newlyLocked = [];
    if (!prevSp.prefix && prefix) newlyLocked.push(`${t('fldPrefix')}: ${prefix}`);
    if (!prevSp.fullName && fullName) newlyLocked.push(`${t('fldFullName').replace(' *', '')}: ${fullName}`);
    if (!String(prevExt.full_name_en || '').trim() && fullNameEn) newlyLocked.push(`${t('fldFullNameEn')}: ${fullNameEn}`);
    if (!String(prevExt.gender || '').trim() && gender) newlyLocked.push(`${t('fldGender')}: ${gender}`);
    if (!hadId && (citizenId || passportNo)) newlyLocked.push(`${t('fldCitizen')}: ${idType === 'passport' ? passportNo : citizenId}`);
    if (!String(_student.birth_date || '').trim() && dobIso) newlyLocked.push(`${t('fldDob').replace(' *', '')}: ${formatIsoToThaiDob(dobIso)}`);
    if (!String(_student.ethnicity || '').trim() && ethnicity) newlyLocked.push(`${t('fldEthnicity')}: ${ethnicity}`);
    if (!String(_student.nationality || '').trim() && nationality) newlyLocked.push(`${t('fldNationality')}: ${nationality}`);
    if (!String(prevExt.company_name || '').trim() && companyName) newlyLocked.push(`${t('fldCompanyName')}: ${companyName}`);
    if (!String(prevExt.company_tax_id || '').trim() && companyTaxId) newlyLocked.push(`${t('fldCompanyTaxId')}: ${companyTaxId}`);

    const executeSaveProfile = async () => {
      if (!_student || String(_student.student_id || '').trim() !== initialSid) return;
      const sid = initialSid;
      const btn = document.getElementById('btnSaveProfile');
      if (btn) btn.disabled = true;
      try {
        const checkCid = (!hadId && citizenId) ? citizenId : '';
        const checkPass = (passportNo && passportNo !== _student.passport_no) ? passportNo : '';
        if (checkCid || checkPass) {
          let checkedViaBridge = false;
          try {
            const bDup = await callStudentAuthBridge({ action: 'check_dup_id', student_id: sid, citizen_id: checkCid, passport_no: checkPass }, 6000);
            if (bDup && bDup.ok && bDup.data && bDup.data.success) {
              checkedViaBridge = true;
              if (bDup.data.duplicate) {
                const msgPrefix = bDup.data.field === 'passport_no' ? t('errDupPassport') : t('errDupCid1');
                throw new Error(`${msgPrefix} ${bDup.data.existing_student_id || ''}${t('errDupCid2')}`);
              }
            }
          } catch (dupBridgeErr) {
            if (dupBridgeErr && (String(dupBridgeErr.message || '').includes(t('errDupCid1')) || String(dupBridgeErr.message || '').includes(t('errDupPassport')))) {
              throw dupBridgeErr;
            }
          }
          if (!checkedViaBridge) {
            if (!hadId && citizenId) {
              const cleanCid = citizenId.replace(/[\s-]/g, '');
              const cidCandidates = Array.from(new Set([citizenId, cleanCid].filter(x => x && x.length >= 6)));
              if (cidCandidates.length > 0) {
                const { data: dupRows, error: dupErr } = await _sb
                  .from('students')
                  .select('student_id, status')
                  .in('citizen_id', cidCandidates)
                  .or('status.is.null,status.neq.DELETED')
                  .neq('student_id', sid)
                  .limit(1);
                if (!dupErr && Array.isArray(dupRows) && dupRows[0] && String(dupRows[0].status || '').toUpperCase() !== 'DELETED') {
                  throw new Error(`${t('errDupCid1')} ${dupRows[0].student_id}${t('errDupCid2')}`);
                }
              }
            }
            if (checkPass) {
              const { data: dupPassRows, error: dupPassErr } = await _sb
                .from('students')
                .select('student_id, status')
                .eq('passport_no', checkPass)
                .or('status.is.null,status.neq.DELETED')
                .neq('student_id', sid)
                .limit(1);
              if (!dupPassErr && Array.isArray(dupPassRows) && dupPassRows[0] && String(dupPassRows[0].status || '').toUpperCase() !== 'DELETED') {
                throw new Error(`${t('errDupPassport')} ${dupPassRows[0].student_id}${t('errDupCid2')}`);
              }
            }
          }
        }
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        const phone = rawPhoneInp;
        const lineId = (document.getElementById('profLine')?.value || '').trim();
        const email = (document.getElementById('profEmail')?.value || '').trim();
        const languageLevel = (document.getElementById('profLanguageLevel')?.value || '').trim();
        composeThaiAddress('prof');
        const address = (document.getElementById('profAddress')?.value || '').trim();
        const emergName = (document.getElementById('profEmergName')?.value || '').trim();
        const emergRel = (document.getElementById('profEmergRelation')?.value || '').trim();
        const emergPhone = (document.getElementById('profEmergPhone')?.value || '').trim();
        const companyBranch = (document.getElementById('profCompanyBranch')?.value || '').trim();
        const companyAddress = (document.getElementById('profCompanyAddress')?.value || '').trim();
        const rawNotes = (document.getElementById('profNotes')?.value || '').trim().slice(0, 300);
      const chineseStudyDuration = (document.getElementById('profChineseDuration')?.value || '').trim();
        const notes = encodeStudentExtNotes(rawNotes, {
          ...prevExt,
          id_type: idType,
          full_name_en: fullNameEn,
          gender,
          chinese_study_duration: chineseStudyDuration || prevExt.chinese_study_duration || '',
          company_name: companyName,
          company_branch: companyBranch,
          company_tax_id: companyTaxId,
          company_address: companyAddress
        });

        const extendedFields = {
          prefix,
          ...(fullName && fullName !== _student.full_name ? { full_name: fullName } : {}),
          ...(!hadId && citizenId ? { citizen_id: citizenId } : {}),
          ...(passportNo && passportNo !== _student.passport_no ? { passport_no: passportNo } : {}),
          ethnicity,
          nationality,
          birth_date: dobIso,
          phone_number: phone,
          line_id: lineId,
          email,
          language_level: languageLevel,
          address,
          emergency_name: emergName,
          emergency_relation: emergRel,
          emergency_phone: emergPhone,
          notes,
          updated_at: new Date().toISOString()
        };
        const { data: updRows, error: updErr } = await _sb.from('students').update(extendedFields).eq('student_id', sid).select('*');
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        if (!updErr && Array.isArray(updRows) && updRows.length > 0) {
          _student = updRows[0];
        } else {
          const { data: rpcRes, error: rpcErr } = await _sb.rpc('student_portal_update_profile', {
            p_student_id: sid, p_birth_date: dobIso, p_phone: phone, p_line_id: lineId, p_email: email, p_address: address,
            p_emergency_name: emergName, p_emergency_phone: emergPhone, p_emergency_relation: emergRel,
            p_prefix: prefix, p_full_name: fullName, p_citizen_id: (!hadId && citizenId ? citizenId : null),
            p_passport_no: (passportNo && passportNo !== _student.passport_no ? passportNo : null),
            p_ethnicity: ethnicity, p_nationality: nationality, p_language_level: languageLevel, p_notes: notes
          });
          if (!_student || String(_student.student_id || '').trim() !== sid) return;
          if (rpcErr || (rpcRes && rpcRes.success === false)) {
            throw (rpcErr || new Error((rpcRes && rpcRes.message) || (updErr && updErr.message) || t('errSaveFailed')));
          }
          const { data: refRow } = await _sb.from('students').select('*').eq('student_id', sid).maybeSingle();
          if (refRow) _student = refRow;
          else Object.assign(_student, { prefix, full_name: fullName, ethnicity, nationality, language_level: languageLevel, birth_date: dobIso, phone_number: phone, line_id: lineId, email, address, emergency_name: emergName, emergency_phone: emergPhone, emergency_relation: emergRel, notes });
        }
        _needsDobSetup = false;
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({ student: _student, needsDobSetup: false }));
        const dob8 = dobIso ? formatIsoToThaiDob(dobIso).replace(/\D/g, '') : '';
        if (localStorage.getItem(REM_KEY) && /^\d{8}$/.test(dob8)) {
          saveRememberedStudentCreds(sid, dob8);
        }
        renderHeaderAndProfile();
        updateStudentNavBadges();
        if (newlyLocked.length > 0) {
          logStudentAudit('STUDENT_PROFILE_LOCKED_FIELDS', `Student ${sid} locked critical fields: ${newlyLocked.join(', ').slice(0, 180)}`, 'SUCCESS');
        } else {
          logStudentAudit('STUDENT_PROFILE_UPDATE', `Student ${sid} updated personal profile`, 'SUCCESS');
        }
        showToast(t('profSaveSuccess'));
        broadcastToStaffSync('students', 'UPDATE', { student_id: sid });
      } catch (err) {
        if (_student && String(_student.student_id || '').trim() === sid) {
          const isDupCid = err && (err.code === '23505' || String(err.message || '').includes('DUPLICATE_CITIZEN_ID'));
          showToast(isDupCid ? t('profDupId') : `${t('profSaveFail')} ${err.message || err}`);
        }
      } finally {
        if (btn) btn.disabled = false;
      }
    };

    if (newlyLocked.length > 0) {
      showStudentDialog({
        mode: 'confirm',
        tone: 'info',
        title: t('profReviewTitle'),
        message: newlyLocked.join('\n') + '\n\n' + t('profReviewWarn'),
        confirmText: t('profReviewConfirmBtn'),
        cancelText: t('profReviewBackBtn'),
        onConfirm: () => { executeSaveProfile(); }
      });
      return;
    }
    await executeSaveProfile();
  }

  function updateNotifBadge() {
    if (!_student) return;
    const badge = document.getElementById('badgeStudentNotifCount');
    if (!badge) return;
    const seenAt = Number(localStorage.getItem('oca_st_notif_seen_' + _student.student_id) || 0);
    const unreadReceipts = _notifs.filter(n => n.updated_at && Date.parse(n.updated_at) > seenAt).length;
    const unreadNotices = getActiveNotices().filter(n => n.createdMs && n.createdMs > seenAt).length;
    const totalUnread = unreadReceipts + unreadNotices;
    badge.textContent = totalUnread > 9 ? '9+' : String(totalUnread);
    badge.classList.toggle('st-hidden', totalUnread === 0);
  }

  let _activeStudentNotifSid = '';

  function scheduleRealtimeRefresh(refreshOpenRc) {
    if (_realtimeSyncTimer) clearTimeout(_realtimeSyncTimer);
    _realtimeSyncTimer = setTimeout(async () => {
      if (!_student) return;
      const scheduledSid = String(_student.student_id || '').trim();
      await loadStudentAppData(true);
      if (!_student || String(_student.student_id || '').trim() !== scheduledSid) return;
      if (!document.getElementById('modalStudentCheckout')?.classList.contains('st-hidden')) {
        populateCheckoutGroupOptions(true);
        recalcCheckout();
      }
      if (refreshOpenRc) {
        const rcModal = document.getElementById('modalStudentReceiptDetail');
        if (rcModal && !rcModal.classList.contains('st-hidden')) {
          const rcNo = (document.getElementById('lblRcDetailTitle')?.textContent || '').replace(/^#/, '').trim();
          if (rcNo) openReceiptDetail(rcNo);
        }
      }
    }, 600);
  }

  function getAndroidBridge() {
    return (global.OcaAndroidBridge && typeof global.OcaAndroidBridge.showNotification === 'function')
      ? global.OcaAndroidBridge
      : null;
  }

  function syncAndroidBridgeContext() {
    const bridge = getAndroidBridge();
    if (!bridge || !_student) return;
    try {
      const sid = String(_student.student_id || '').trim();
      if (sid && typeof bridge.setStudentContext === 'function') {
        bridge.setStudentContext(sid, SUPABASE_URL, SUPABASE_ANON_KEY);
      }
    } catch (_) {}
  }

  function sendAndroidBridgeNotification(title, body) {
    const bridge = getAndroidBridge();
    if (!bridge) return false;
    try {
      if (typeof bridge.hasNotificationPermission === 'function' && !bridge.hasNotificationPermission()) {
        return false;
      }
      bridge.showNotification(String(title || 'OCA Student'), String(body || ''));
      return true;
    } catch (_) {
      return false;
    }
  }

  function onAndroidPushPermissionResult(granted) {
    const bridge = getAndroidBridge();
    if (granted && bridge) {
      syncAndroidBridgeContext();
      sendAndroidBridgeNotification('OCA Student', t('notifActiveBody'));
      showToast(t('notifEnabledToast'));
    } else {
      showToast(t('notifDenied'));
    }
    refreshPushStatusUi();
  }

  let _lastBroadcastNoticeTs = 0;

  function subscribeBroadcastNoticeChannel() {
    if (!_sb || typeof _sb.channel !== 'function') return;
    const existingAll = global._activeStudentBroadcastChannel;
    if (existingAll && (existingAll.state === 'joined' || existingAll.state === 'joining')) {
      return;
    }
    if (existingAll && typeof _sb.removeChannel === 'function') {
      try { _sb.removeChannel(existingAll); } catch (_) {}
    }
    global._activeStudentBroadcastChannel = _sb
      .channel('oca_student_notif_ALL')
      .on('broadcast', { event: 'student_broadcast_notice' }, async (msg) => {
        if (!_student) return;
        const p = (msg && msg.payload) ? msg.payload : msg;
        if (!p) return;
        const evTs = Number(p.ts || 0);
        if (evTs && evTs === _lastBroadcastNoticeTs) return;
        if (evTs) _lastBroadcastNoticeTs = evTs;
        const bTitle = String(p.title || 'ประกาศใหม่จากสถาบัน OCA');
        const bBody = String(p.body || 'กรุณาเปิดแอปนักศึกษาเพื่อดูรายละเอียด');
        try { localStorage.setItem('oca_apk_last_notice_ms', String(evTs || Date.now())); } catch (_) {}
        showToast(bTitle);
        if (document.visibilityState !== 'visible' && !sendAndroidBridgeNotification(bTitle, bBody) && 'Notification' in global && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
          try {
            const reg = await navigator.serviceWorker.ready;
            if (!_student) return;
            if (reg && typeof reg.showNotification === 'function') {
              await reg.showNotification(bTitle, {
                body: bBody,
                icon: '../student-icon-192.png',
                badge: '../student-favicon.png',
                tag: 'oca-notice-' + (evTs || 'latest'),
                renotify: true,
                data: { url: './' },
                vibrate: [150, 80, 150]
              });
            }
          } catch (_) {}
        }
        if (!_student) return;
        loadNoticeBoard().catch(() => {});
      })
      .subscribe();
  }

  function subscribeStudentNotifications(forceOpen = false) {
    if (!_sb || !_student || typeof _sb.channel !== 'function') return;
    syncAndroidBridgeContext();
    subscribeBroadcastNoticeChannel();
    const hasPending = Array.isArray(_pendingSlips) && _pendingSlips.length > 0;
    const hasApkBridge = Boolean(getAndroidBridge());
    const keepPersonalChannel = Boolean(_student && _student.student_id);
    const existing = global._activeStudentNotifChannel;
    if (!forceOpen && !hasPending) {
      if (!hasApkBridge && !keepPersonalChannel) {
        if (existing && typeof _sb.removeChannel === 'function') {
          try { _sb.removeChannel(existing); } catch (_) {}
        }
        global._activeStudentNotifChannel = null;
        _activeStudentNotifSid = '';
        return;
      }
    }
    const sid = String(_student.student_id || '').trim();
    if (existing && _activeStudentNotifSid === sid && (existing.state === 'joined' || existing.state === 'joining')) {
      return;
    }
    if (existing && typeof _sb.removeChannel === 'function') {
      try { _sb.removeChannel(existing); } catch (_) {}
    }
    global._activeStudentNotifChannel = null;
    _activeStudentNotifSid = sid;
    global._activeStudentNotifChannel = _sb
      .channel('oca_student_notif_' + sid)
      .on('broadcast', { event: 'student_force_logout' }, (msg) => {
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        const p = (msg && msg.payload) ? msg.payload : msg;
        if (p && p.studentId && String(p.studentId) !== sid) return;
        logout();
        showToast(t('errAccountSuspended'));
      })
      .on('broadcast', { event: 'student_receipt_issued' }, async (msg) => {
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        const p = (msg && msg.payload) ? msg.payload : msg;
        if (!p || String(p.studentId || '') !== sid) return;
        showToast(t('rcIssuedToast') + (p.receiptNo || ''));
        await loadStudentAppData();
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        if (p.receiptNo) openReceiptDetail(p.receiptNo);
        const rcTitle = t('rcIssuedToast') + (p.receiptNo || '');
        const rcBody = (p.itemName || 'OCA') + ' • ฿' + Number(p.grandTotal || 0).toLocaleString('en-US');
        if (document.visibilityState !== 'visible' && !sendAndroidBridgeNotification(rcTitle, rcBody) && 'Notification' in global && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
          try {
            const reg = await navigator.serviceWorker.ready;
            if (!_student || String(_student.student_id || '').trim() !== sid) return;
            if (reg && typeof reg.showNotification === 'function') {
              await reg.showNotification(rcTitle, {
                body: rcBody,
                icon: '../student-icon-192.png',
                badge: '../student-favicon.png',
                tag: 'oca-rc-' + (p.receiptNo || 'latest'),
                renotify: true,
                data: { url: './?tab=finance' }
              });
            }
          } catch (_) {}
        }
      })
      .on('broadcast', { event: 'student_notif' }, async (msg) => {
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        const p = (msg && msg.payload) ? msg.payload : msg;
        if (!p || String(p.student_id || '') !== sid) return;
        if (String(p.mode || '').toUpperCase() === 'SLIP_REJECTED') {
          showToast(`${t('slipRejectedTitle')}: ${p.reason || ''}`);
          sendAndroidBridgeNotification(t('slipRejectedTitle'), p.reason || '');
        }
        await loadStudentAppData(true);
      })
      .on('broadcast', { event: 'student_activity_notif' }, async (msg) => {
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        const p = (msg && msg.payload) ? msg.payload : msg;
        if (!p || String(p.studentId || '') !== sid) return;
        showToast(`${p.title || 'แจ้งเตือน'}${p.body ? ': ' + p.body : ''}`);
        sendAndroidBridgeNotification(p.title || 'OCA Student', p.body || '');
        await loadStudentAppData(true);
      })
      .on('broadcast', { event: 'student_broadcast_notice' }, async (msg) => {
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        const p = (msg && msg.payload) ? msg.payload : msg;
        if (!p || (p.studentId && String(p.studentId) !== sid)) return;
        const bTitle = p.title || 'แจ้งเตือนเฉพาะคุณจากสถาบัน OCA';
        const bBody = p.body || 'กรุณาเปิดแอปเพื่อดูรายละเอียด';
        showToast(`${bTitle}${bBody ? ': ' + bBody : ''}`);
        const sentByBridge = sendAndroidBridgeNotification(bTitle, bBody);
        if (document.visibilityState !== 'visible' && !sentByBridge && 'Notification' in global && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
          try {
            const reg = await navigator.serviceWorker.ready;
            if (!_student || String(_student.student_id || '').trim() !== sid) return;
            if (reg && typeof reg.showNotification === 'function') {
              await reg.showNotification(bTitle, {
                body: bBody,
                icon: '../student-icon-192.png',
                badge: '../student-favicon.png',
                tag: 'oca-notice-direct-' + (p.ts || 'latest'),
                renotify: true,
                image: p.image || undefined,
                data: { url: './?tab=home' }
              });
            }
          } catch (_) {}
        }
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        loadNoticeBoard().catch(() => {});
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'fee_settings', filter: 'key=eq.student_notif:' + sid }, async () => {
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        _feeConfigSwr.ts = 0;
        scheduleRealtimeRefresh(false);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'fee_settings' }, async (payload) => {
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        const newKey = String((payload && payload.new && payload.new.key) || '');
        const oldKey = String((payload && payload.old && payload.old.key) || '');
        const k = newKey || oldKey;
        if (k.startsWith('student_notice:') || k.startsWith('student_notice_b:') || k.startsWith('student_notice_m:')) {
          loadNoticeBoard().catch(() => {});
          const ev = String((payload && payload.eventType) || '').toUpperCase();
          if (ev === 'INSERT' && k.startsWith('student_notice:') && payload && payload.new) {
            const noticeBody = payload.new.name || 'มีประกาศใหม่จากสถาบัน';
            if (document.visibilityState !== 'visible' && !sendAndroidBridgeNotification('ประกาศใหม่จากสถาบัน OCA', noticeBody) && 'Notification' in global && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
              try {
                const reg = await navigator.serviceWorker.ready;
                if (!_student || String(_student.student_id || '').trim() !== sid) return;
                if (reg && typeof reg.showNotification === 'function') {
                  await reg.showNotification('ประกาศใหม่จากสถาบัน OCA', {
                    body: noticeBody,
                    icon: '../student-icon-192.png',
                    badge: '../student-favicon.png',
                    tag: 'oca-notice-' + k.replace('student_notice:', ''),
                    renotify: true,
                    data: { url: './?tab=home' },
                    vibrate: [150, 80, 150]
                  });
                }
              } catch (_) {}
            }
          }
        } else {
          const exactSyncKeys = new Set([
            'active_academic_term', 'online_enroll_schedule', 'online_enroll_schedule_new',
            'regFee', 'cardFee', 'hsk_result_shipping_fee', 'otherRegFee', 'shippingFee',
            'shippingFeeCalcMode', 'shipping_fee', 'textbook_shipping', 'discountNormal',
            'discountKids', 'discount_kids', 'discountOther', 'lateRegPenalty',
            'lateRegPenaltyKids', 'idle_timeout_minutes', 'cfg_cashier_payee'
          ]);
          const syncPrefixes = [
            'cg_chunk_', 'sched_chunk_', 'cl_room_', 'ra:',
            'term_open_date_', 'term_close_date_', 'round_open_date_', 'round_open_custom_',
            'term_enroll_win_', 'kiosk_cat_lock:', 'exam_', 'tb:',
            'course_disc_', 'disc_rule_', 'course_audience_', 'course_mode_',
            'course_terms_', 'sched_terms_', 'school_profile_', 'bank_payment_',
            'receipt_footer_', 'course_next_', 'custom_fee_', 'course_late_penalty_',
            'late_penalty_rule_'
          ];
          const isOwnPendingKey = (
            k === ('pending_slip:' + sid) ||
            k === ('pending_slip_var:' + sid) ||
            k === ('pending_slip_topup:' + sid) ||
            k === ('student_id_card:' + sid) ||
            (k.startsWith('pending_slip_c') && k.includes(':' + sid))
          );
          if (exactSyncKeys.has(k) || syncPrefixes.some(p => k.startsWith(p)) || isOwnPendingKey) {
            _feeConfigSwr.ts = 0;
            try { localStorage.removeItem('oca_st_swr_fee_cfg_v1'); } catch (_) {}
            scheduleRealtimeRefresh(false);
          }
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'courses' }, () => {
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        scheduleRealtimeRefresh(false);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schedules' }, () => {
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        scheduleRealtimeRefresh(false);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'students', filter: 'student_id=eq.' + sid }, (payload) => {
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        const ev = String(payload && payload.eventType || '').toUpperCase();
        const row = payload && payload.new;
        const stStatus = row ? String(row.status || 'ACTIVE').toUpperCase() : 'DELETED';
        if (ev === 'DELETE' || stStatus === 'SUSPENDED' || stStatus === 'DELETED' || stStatus === 'INACTIVE' || stStatus.includes('ระงับ')) {
          logout();
          showToast(t('errAccountSuspended'));
          return;
        }
        scheduleRealtimeRefresh(false);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'receipts', filter: 'student_id=eq.' + sid }, () => {
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        scheduleRealtimeRefresh(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, () => {
        if (!_student || String(_student.student_id || '').trim() !== sid) return;
        _appConfigSwr.ts = 0;
        scheduleRealtimeRefresh(false);
      })
      .subscribe();
  }

  function isIosNonStandalone() {
    const isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    const isStandalone = (global.matchMedia && global.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    return isIos && !isStandalone;
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
    return outputArray;
  }

  async function enableNotifications(silentAutoSync = false) {
    const apkBridge = getAndroidBridge();
    if (apkBridge) {
      if (typeof apkBridge.hasNotificationPermission === 'function' && apkBridge.hasNotificationPermission()) {
        syncAndroidBridgeContext();
        sendAndroidBridgeNotification('OCA Student', t('notifActiveBody'));
        showToast(t('notifEnabledToast'));
        refreshPushStatusUi();
      } else if (typeof apkBridge.requestNotificationPermission === 'function') {
        apkBridge.requestNotificationPermission();
      }
      return;
    }
    if (isIosNonStandalone()) { openNotifModal(); return; }
    if (!('Notification' in global)) {
      const isAndroid = /Android/i.test(navigator.userAgent || '');
      const titleTxt = _currentLang === 'en'
        ? 'Notifications Not Supported in This Browser'
        : (_currentLang === 'zh' ? '当前浏览器不支持推送通知' : 'ไม่สามารถเปิดแจ้งเตือนในเบราว์เซอร์นี้');
      const msgTxt = _currentLang === 'en'
        ? 'In-app browsers (LINE, Facebook, Messenger, WebView) block push notifications. Please open OCA Student in Google Chrome (Android) or Safari -> Add to Home Screen (iOS).'
        : (_currentLang === 'zh'
          ? '内置浏览器（如 LINE、微信、Facebook）会拦截推送通知。请改用 Google Chrome（Android）或 Safari 添加到主屏幕（iOS）打开。'
          : 'เบราว์เซอร์ในแอป (เช่น LINE, Facebook, Messenger หรือ WebView) ไม่รองรับการแจ้งเตือน Push กรุณาเปิดหน้านี้ผ่านแอป Google Chrome (Android) หรือ Safari แล้วเพิ่มไปยังหน้าจอโฮม (iOS)');
      showStudentDialog({
        mode: isAndroid ? 'confirm' : 'alert',
        tone: 'warn',
        title: titleTxt,
        message: msgTxt,
        confirmText: isAndroid ? (_currentLang === 'en' ? 'Open in Chrome' : (_currentLang === 'zh' ? '在 Chrome 中打开' : 'เปิดใน Google Chrome')) : t('dlgAck'),
        cancelText: _currentLang === 'en' ? 'Close' : (_currentLang === 'zh' ? '关闭' : 'ปิด'),
        onConfirm: isAndroid ? () => openAndroidChromeIntent() : undefined
      });
      return;
    }
    const showBlockedGuide = () => {
      const titleTxt = _currentLang === 'en'
        ? 'Notification Permission Blocked'
        : (_currentLang === 'zh' ? '通知权限已被拦截' : 'สิทธิ์การแจ้งเตือนถูกปิดกั้นอยู่');
      const msgTxt = _currentLang === 'en'
        ? 'Notifications are currently blocked for this site. Tap the lock/tune icon next to the address bar -> Permissions -> Notifications -> Allow, then tap Enable again.'
        : (_currentLang === 'zh'
          ? '当前网站通知权限已被关闭。请点击地址栏左侧的设置/锁图标 -> 权限 -> 通知 -> 允许，然后再次点击开启通知。'
          : 'เบราว์เซอร์ปิดกั้นการแจ้งเตือนของเว็บนี้ไว้ กรุณาแตะไอคอนตั้งค่า/รูปแม่กุญแจข้างแถบที่อยู่ (URL) -> สิทธิ์ (Permissions) -> การแจ้งเตือน (Notifications) -> เลือก "อนุญาต (Allow)" แล้วกดปุ่มเปิดรับแจ้งเตือนอีกครั้ง');
      showStudentDialog({ mode: 'alert', tone: 'warn', title: titleTxt, message: msgTxt });
    };
    if (Notification.permission === 'denied') {
      if (!silentAutoSync) showBlockedGuide();
      refreshPushStatusUi();
      return;
    }
    const perm = Notification.permission === 'granted' ? 'granted' : (silentAutoSync ? Notification.permission : await Notification.requestPermission());
    if (perm !== 'granted') {
      if (!silentAutoSync) {
        if (perm === 'denied') showBlockedGuide();
        else showToast(t('notifDenied'));
      }
      refreshPushStatusUi();
      return;
    }
    let pushPersisted = false;
    let pushErrReason = '';
    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.ready;
        if (!silentAutoSync && reg && typeof reg.showNotification === 'function') {
          await reg.showNotification('OCA Student', {
            body: t('notifActiveBody'),
            icon: '../student-icon-192.png',
            badge: '../student-favicon.png'
          });
        }
        if (reg && reg.pushManager && _sb && _student) {
          const sid = String(_student.student_id || '').trim();
          const { data: vapidRow, error: vErr } = sid ? await _sb.from('fee_settings').select('name').eq('key', 'student_vapid_public_key').maybeSingle() : { data: null, error: null };
          if (!_student || String(_student.student_id || '').trim() !== sid) return;
          if (!vErr && vapidRow && vapidRow.name) {
            const existingSub = await reg.pushManager.getSubscription();
            if (!_student || String(_student.student_id || '').trim() !== sid) return;
            let sub = existingSub;
            if (existingSub && !existingSub.endpoint) {
              try { await existingSub.unsubscribe(); } catch (_) {}
              sub = null;
            }
            if (!sub) {
              sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidRow.name.trim()) });
            }
            if (!_student || String(_student.student_id || '').trim() !== sid) return;
            const epStr = String(sub.endpoint || '').trim();
            const epDigest = (global.crypto && global.crypto.subtle) ? await global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(epStr)) : null;
            const devHash = epDigest ? Array.from(new Uint8Array(epDigest)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 8) : '';
            const jsonStr = JSON.stringify(sub);
            const chunks = [];
            for (let i = 0; i < jsonStr.length; i += 85) chunks.push(jsonStr.slice(i, i + 85));
            const nowIso = new Date().toISOString();
            const upsertRows = chunks.map((chunk, idx) => ({
              key: devHash ? `student_push_sub:${sid}:${devHash}:${idx}` : `student_push_sub:${sid}:${idx}`,
              name: chunk,
              amount: chunks.length,
              mode: 'PUSH_ACTIVE',
              updated_at: nowIso
            }));
            const { error: subErr } = await _sb.from('fee_settings').upsert(upsertRows, { onConflict: 'key' });
            if (subErr) {
              pushErrReason = String(subErr.message || subErr).slice(0, 60);
              console.warn('[push_sub]', subErr.message || subErr);
            } else {
              pushPersisted = true;
              fetchWithTimeout(`${SUPABASE_URL}/functions/v1/send-student-push`, {
                method: 'POST',
                headers: { 'apikey': SUPABASE_ANON_KEY, 'Authorization': 'Bearer ' + SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'upgrade_guest_push', subscription: { endpoint: epStr } })
              }, 8000).catch(() => {});
            }
            if (!_student || String(_student.student_id || '').trim() !== sid) return;
            const { data: oldRows, error: oldErr } = await _sb.from('fee_settings').select('key, updated_at').like('key', `student_push_sub:${sid}:%`);
            if (!oldErr && Array.isArray(oldRows)) {
              const keep = new Set(upsertRows.map(r => r.key));
              const stale = [];
              const devMap = new Map();
              for (const r of oldRows) {
                const k = String(r && r.key || '');
                const parts = k.split(':');
                if (parts.length === 3) { stale.push(k); continue; }
                if (parts.length >= 4) {
                  const dh = parts[2];
                  if (dh === devHash) { if (!keep.has(k)) stale.push(k); continue; }
                  const ts = Date.parse(r.updated_at || '') || 0;
                  const prev = devMap.get(dh) || { ts: 0, keys: [] };
                  prev.ts = Math.max(prev.ts, ts);
                  prev.keys.push(k);
                  devMap.set(dh, prev);
                }
              }
              const sortedDevs = Array.from(devMap.entries()).sort((a, b) => b[1].ts - a[1].ts);
              if (sortedDevs.length > 2) sortedDevs.slice(2).forEach(([, info]) => stale.push(...info.keys));
              if (stale.length) {
                const { error: delErr } = await _sb.from('fee_settings').delete().in('key', stale);
                if (delErr) console.warn('[push_sub cleanup]', delErr.message || delErr);
              }
            }
          }
        }
      } catch (pushEx) {
        pushErrReason = (pushEx && (pushEx.name || pushEx.message)) ? String(pushEx.name || pushEx.message).slice(0, 60) : '';
        console.warn('[enableNotifications]', pushEx && pushEx.message ? pushEx.message : pushEx);
      }
    }
    if (!_student) return;
    if (pushPersisted) {
      if (!silentAutoSync) showToast(t('notifEnabledToast'));
    } else if (!silentAutoSync) {
      const warnMsg = _currentLang === 'en' ? 'Browser notifications enabled, but push server sync failed.' : (_currentLang === 'zh' ? '已开启浏览器通知，但推送同步失败' : 'เปิดแจ้งเตือนบนเบราว์เซอร์แล้ว แต่ซิงก์เซิร์ฟเวอร์ไม่สำเร็จ');
      showToast(pushErrReason ? `${warnMsg} (${pushErrReason})` : warnMsg);
    }
    refreshPushStatusUi();
  }

  // [v666/v667/v668] Pre-Login Guest Device Push Registration (public broadcast notices only)
  async function registerGuestPushSubscription(interactive = false) {
    const guestBtns = [document.getElementById('btnGuestEnablePush'), document.getElementById('btnWelcomeGuestPush')].filter(Boolean);
    const apkBridge = getAndroidBridge();
    if (apkBridge) {
      if (typeof apkBridge.hasNotificationPermission === 'function' && apkBridge.hasNotificationPermission()) {
        guestBtns.forEach(b => b.classList.add('st-hidden'));
        if (interactive) {
          sendAndroidBridgeNotification('OCA Student', t('notifActiveBody'));
          showToast(t('notifEnabledToast'));
        }
        return true;
      }
      if (interactive && typeof apkBridge.requestNotificationPermission === 'function') {
        apkBridge.requestNotificationPermission();
        return true;
      }
      guestBtns.forEach(b => b.classList.remove('st-hidden'));
      return false;
    }
    if (typeof Notification === 'undefined' || !('serviceWorker' in navigator)) {
      guestBtns.forEach(b => b.classList.add('st-hidden'));
      if (interactive) showToast(_currentLang === 'en' ? 'Push notifications are not supported on this browser.' : (_currentLang === 'zh' ? '当前浏览器不支持推送通知' : 'เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือน (หากใช้ iPhone ให้เพิ่มแอปลงหน้าจอโฮมก่อน)'));
      return false;
    }
    if (Notification.permission === 'denied') {
      if (interactive) showToast(_currentLang === 'en' ? 'Please allow Notifications in browser site settings.' : (_currentLang === 'zh' ? '请在浏览器设置中允许通知权限' : 'กรุณาเปิดสิทธิ์การแจ้งเตือนในตั้งค่าเบราว์เซอร์'));
      return false;
    }
    const perm = Notification.permission === 'granted' ? 'granted' : (interactive ? await Notification.requestPermission() : Notification.permission);
    if (perm !== 'granted') {
      guestBtns.forEach(b => b.classList.remove('st-hidden'));
      return false;
    }
    try {
      const reg = await navigator.serviceWorker.ready;
      if (!reg || !reg.pushManager || !_sb) {
        if (interactive) showToast(_currentLang === 'en' ? 'On iPhone/iPad, please Add to Home Screen first to enable alerts.' : (_currentLang === 'zh' ? 'iPhone/iPad 请先将应用添加到主屏幕后再开启通知' : 'หากใช้ iPhone/iPad กรุณากดเพิ่มแอปลงหน้าจอโฮมก่อน จึงจะเปิดรับแจ้งเตือนได้'));
        return false;
      }
      const { data: vapidRow, error: vErr } = await _sb.from('fee_settings').select('name').eq('key', 'student_vapid_public_key').maybeSingle();
      if (vErr || !vapidRow || !vapidRow.name) return false;
      let sub = await reg.pushManager.getSubscription();
      if (sub && !sub.endpoint) { try { await sub.unsubscribe(); } catch (_) {} sub = null; }
      if (!sub) {
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidRow.name.trim()) });
      }
      const subJson = typeof sub.toJSON === 'function' ? sub.toJSON() : JSON.parse(JSON.stringify(sub));
      const resp = await fetchWithTimeout(`${SUPABASE_URL}/functions/v1/send-student-push`, {
        method: 'POST',
        headers: { 'apikey': SUPABASE_ANON_KEY, 'Authorization': 'Bearer ' + SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'register_guest_push', subscription: subJson })
      }, 12000);
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data && data.success) {
        try { localStorage.setItem('oca_guest_push_synced', '1'); } catch (_) {}
        guestBtns.forEach(b => b.classList.add('st-hidden'));
        if (interactive) {
          try { await reg.showNotification('OCA Student', { body: t('notifActiveBody'), icon: '../student-icon-192.png', badge: '../student-favicon.png' }); } catch (_) {}
          showToast(t('notifEnabledToast'));
        }
        return true;
      }
      const errDetail = (data && data.message) ? String(data.message) : String(resp.status || 'ERR');
      if (interactive) showToast((_currentLang === 'en' ? 'Could not register device alerts right now.' : (_currentLang === 'zh' ? '暂时无法开启设备公告通知' : 'ยังไม่สามารถลงทะเบียนรับแจ้งเตือนได้ในขณะนี้')) + ` (${errDetail})`);
      return false;
    } catch (err) {
      console.warn('[registerGuestPushSubscription]', err && err.message ? err.message : err);
      if (interactive) showToast(_currentLang === 'en' ? 'Push registration failed.' : (_currentLang === 'zh' ? '开启通知失败' : 'เปิดรับแจ้งเตือนไม่สำเร็จ'));
      return false;
    }
  }

  // [v670] Auto-prompt notification permission once on first APK launch or first user tap (Web/PWA)
  function maybeAutoPromptStudentNotif(fromUserGesture = false) {
    if (!maybeAutoPromptStudentNotif._swMsgBound && 'serviceWorker' in navigator && typeof navigator.serviceWorker.addEventListener === 'function') {
      maybeAutoPromptStudentNotif._swMsgBound = true;
      navigator.serviceWorker.addEventListener('message', (ev) => {
        if (!ev || !ev.data || ev.data.type !== 'OCA_PUSH_SUB_CHANGED') return;
        if (_student) enableNotifications(true).catch(() => {});
        else registerGuestPushSubscription(false).catch(() => {});
      });
      let _lastStPushResyncMs = 0;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        const now = Date.now();
        if (now - _lastStPushResyncMs < 10 * 60 * 1000) return;
        _lastStPushResyncMs = now;
        if (_student && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          enableNotifications(true).catch(() => {});
        }
      });
    }
    try { if (localStorage.getItem('oca_student_auto_notif_prompted') === '1') return; } catch (_) {}
    const apkBridge = getAndroidBridge();
    if (apkBridge) {
      if (typeof apkBridge.hasNotificationPermission === 'function' && !apkBridge.hasNotificationPermission() && typeof apkBridge.requestNotificationPermission === 'function') {
        try { localStorage.setItem('oca_student_auto_notif_prompted', '1'); } catch (_) {}
        apkBridge.requestNotificationPermission();
      }
      return;
    }
    if (fromUserGesture && typeof Notification !== 'undefined' && Notification.permission === 'default' && 'serviceWorker' in navigator) {
      try { localStorage.setItem('oca_student_auto_notif_prompted', '1'); } catch (_) {}
      if (_student) enableNotifications(false).catch(() => {});
      else registerGuestPushSubscription(true).catch(() => {});
    }
  }

  async function refreshPushStatusUi() {
    const box = document.getElementById('boxStudentPushStatus');
    if (!box) return;
    box.classList.remove('st-hidden');
    const apkBridge = getAndroidBridge();
    if (apkBridge) {
      const apkPerm = typeof apkBridge.hasNotificationPermission === 'function' && apkBridge.hasNotificationPermission();
      const apkBadge = '<span style="margin-left:auto;font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:999px;background:rgba(15,23,42,0.12);color:inherit;flex-shrink:0;">Android APK</span>';
      if (apkPerm) {
        box.style.background = '#ECFDF5';
        box.style.border = '1px solid #10B981';
        box.style.color = '#065F46';
        box.innerHTML = `<i class="fa-solid fa-circle-check"></i><span style="flex:1;">${esc(t('pushApkConnected'))}</span>${apkBadge}`;
      } else {
        box.style.background = '#FFFBEB';
        box.style.border = '1px solid #F59E0B';
        box.style.color = '#92400E';
        box.innerHTML = `<i class="fa-solid fa-bell-slash"></i><span style="flex:1;">${esc(t('pushApkDisconnected'))}</span>${apkBadge}`;
      }
      return;
    }
    const ua = (navigator && navigator.userAgent) || '';
    const isStandalone = Boolean((global.matchMedia && global.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true);
    const isWebView = /Android/i.test(ua) && (/\bwv\b|line\/|fban|fbav|instagram|micromessenger/i.test(ua) || !('Notification' in global));
    const envLabel = isWebView ? 'WebView / APK' : (isStandalone ? 'PWA' : 'Browser');
    const envBadge = `<span style="margin-left:auto;font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:999px;background:rgba(15,23,42,0.12);color:inherit;flex-shrink:0;">${esc(envLabel)}</span>`;
    const isSupported = ('Notification' in global) && ('serviceWorker' in navigator);
    if (!isSupported) {
      box.style.background = '#FEF3C7';
      box.style.border = '1px solid #F59E0B';
      box.style.color = '#92400E';
      box.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i><span style="flex:1;">${esc(t('pushStatusUnsupported'))}</span>${envBadge}`;
      return;
    }
    let hasSub = false;
    if (Notification.permission === 'granted') {
      try {
        const reg = await navigator.serviceWorker.ready;
        if (reg && reg.pushManager) {
          const sub = await reg.pushManager.getSubscription();
          hasSub = Boolean(sub);
        }
      } catch (_) {}
    }
    if (hasSub) {
      box.style.background = '#ECFDF5';
      box.style.border = '1px solid #10B981';
      box.style.color = '#065F46';
      box.innerHTML = `<i class="fa-solid fa-circle-check"></i><span style="flex:1;">${esc(t('pushStatusConnected'))}</span>${envBadge}`;
    } else {
      box.style.background = '#FFFBEB';
      box.style.border = '1px solid #F59E0B';
      box.style.color = '#92400E';
      box.innerHTML = `<i class="fa-solid fa-bell-slash"></i><span style="flex:1;">${esc(t('pushStatusDisconnected'))}</span>${envBadge}`;
    }
  }

  function renderNotifModalList() {
    const list = document.getElementById('boxStudentNotifList');
    if (!list) return;
    const noticeHtml = getActiveNotices().map((n) => {
      const dtStr = n.createdMs ? new Date(n.createdMs).toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
      const hasImg = Boolean(n.imageUrl && /^https?:\/\//i.test(n.imageUrl));
      const isTargeted = Array.isArray(n.targetSids) && n.targetSids.length > 0;
      const personalBadge = isTargeted
        ? ` <span style="background:#EDE9FE;color:#5B21B6;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;"><i class="fa-solid fa-user-lock"></i> ${esc(t('noticePersonalBadge'))}</span>`
        : '';
      return `
        <div class="st-notif-notice" onclick="OcaStudentPortal.openNoticeDetail('${esc(n.id)}')">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <span class="st-warn-label" style="font-size:11px;font-weight:800;display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap;"><i class="fa-solid fa-bullhorn"></i> ${esc(t('noticeBoardTitle'))}${personalBadge} ${n.isNew ? '<span class="oca-notice-new-badge" style="background:#DC2626;color:#FFFFFF;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;">NEW</span>' : ''}</span>
            <span class="st-muted-text" style="font-size:11px;">${esc(dtStr)}</span>
          </div>
          <div style="font-size:13.5px;font-weight:800;margin-top:3px;">${esc(n.title)}</div>
          ${n.body ? `<div class="st-muted-text" style="font-size:12px;margin-top:2px;">${esc(n.body)}</div>` : ''}
          ${hasImg ? `<img src="${esc(n.imageUrl)}" alt="Notice Preview" loading="lazy" style="width:100%;max-height:130px;object-fit:cover;border-radius:8px;margin-top:8px;border:1px solid #E2E8F0;display:block;" />` : ''}
        </div>`;
    });

    const receiptHtml = _notifs.map((n, idx) => {
      const dt = n.updated_at ? new Date(n.updated_at).toLocaleString('th-TH') : '';
      const modeUpper = String(n.mode || '').toUpperCase();
      let iconHtml = '<i class="fa-solid fa-receipt st-accent-text"></i>';
      if (modeUpper === 'SLIP_PENDING_REVIEW') iconHtml = '<i class="fa-solid fa-hourglass-half" style="color:#D97706;"></i>';
      else if (modeUpper === 'SLIP_REJECTED') iconHtml = '<i class="fa-solid fa-circle-xmark" style="color:#DC2626;"></i>';
      else if (modeUpper === 'SHORTFALL') iconHtml = '<i class="fa-solid fa-triangle-exclamation" style="color:#D97706;"></i>';
      else if (modeUpper.startsWith('CARD_')) iconHtml = '<i class="fa-solid fa-id-card" style="color:#0284C7;"></i>';
      else if (modeUpper.startsWith('SHIPPING')) iconHtml = '<i class="fa-solid fa-truck-fast" style="color:#059669;"></i>';
      else if (modeUpper.startsWith('GROUP_') || modeUpper.startsWith('COURSE_')) iconHtml = '<i class="fa-solid fa-people-arrows" style="color:#7C3AED;"></i>';
      else if (modeUpper === 'PROFILE_UPDATED') iconHtml = '<i class="fa-solid fa-user-check" style="color:#0D9488;"></i>';
      const amtNum = Number(n.amount || 0);
      const amtPrefix = amtNum > 0 ? `฿${amtNum.toLocaleString('en-US', { minimumFractionDigits: 2 })} • ` : '';
      return `
        <div class="st-notif-receipt" onclick="OcaStudentPortal.onNotifItemClick(${idx})" style="cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <div style="min-width:0;flex:1;">
            <div style="font-size:13.5px;font-weight:700;">${iconHtml} ${esc(n.name || '-')}</div>
            <div class="st-muted-text" style="font-size:12px;margin-top:2px;">${amtPrefix}${esc(n.mode || '')} • ${esc(dt)}</div>
          </div>
          <i class="fa-solid fa-chevron-right st-muted-text" style="font-size:11px;flex-shrink:0;"></i>
        </div>`;
    });

    const combined = noticeHtml.concat(receiptHtml);
    list.innerHTML = combined.length ? combined.join('') : `<div class="st-muted-text" style="font-size:13px;">${esc(t('noNotifsMsg'))}</div>`;
  }

  function navigateFromNotifTarget(tabName) {
    if (tabName) switchTab(tabName);
  }

  function onNotifItemClick(idx) {
    const n = _notifs[Number(idx)];
    if (!n) return;
    const modeStr = String(n.mode || '');
    const modeUpper = modeStr.toUpperCase();
    const nameStr = String(n.name || '');
    let rcNo = String(n.receipt_no || '').trim();
    if (!rcNo) {
      const mMode = modeStr.match(/RECEIPT:([A-Za-z0-9-]+)/i);
      if (mMode) rcNo = mMode[1];
    }
    if (!rcNo) {
      const mName = nameStr.match(/#([A-Za-z0-9-]+)/);
      if (mName) rcNo = mName[1];
    }
    closeNotifModal();
    if (rcNo && _receipts.some(r => String(r.receipt_no) === String(rcNo))) {
      openReceiptDetail(rcNo);
      return;
    }
    if (modeUpper === 'SHORTFALL' && _pendingShortfall) {
      openTopupSlipModal();
      return;
    }
    let targetTab = '';
    let targetLabel = '';
    if (modeUpper.startsWith('CARD_')) {
      targetTab = 'card';
      targetLabel = _currentLang === 'en' ? 'Open ID Card' : (_currentLang === 'zh' ? '查看学生证' : 'ไปที่บัตรนักศึกษา');
    } else if (modeUpper.startsWith('GROUP_') || modeUpper.startsWith('COURSE_')) {
      targetTab = 'schedule';
      targetLabel = _currentLang === 'en' ? 'Open Schedule' : (_currentLang === 'zh' ? '查看课表' : 'ไปที่ตารางเรียน');
    } else if (modeUpper.startsWith('SHIPPING')) {
      targetTab = 'finance';
      targetLabel = _currentLang === 'en' ? 'Open Finance' : (_currentLang === 'zh' ? '查看财务' : 'ไปที่การเงิน/พัสดุ');
    }
    const dt = n.updated_at ? new Date(n.updated_at).toLocaleString('th-TH') : '-';
    const amtNum = Number(n.amount || 0);
    const amtLine = amtNum > 0
      ? `${_currentLang === 'en' ? 'Amount' : (_currentLang === 'zh' ? '金额' : 'ยอดเงิน')}: ฿${amtNum.toLocaleString('en-US', { minimumFractionDigits: 2 })}\n`
      : '';
    showStudentDialog({
      mode: targetTab ? 'confirm' : 'alert',
      tone: modeUpper === 'SLIP_REJECTED' ? 'error' : (modeUpper === 'SHORTFALL' || modeUpper === 'SLIP_PENDING_REVIEW' ? 'warn' : 'info'),
      title: nameStr || t('notifModalTitle'),
      message: `${amtLine}${_currentLang === 'en' ? 'Status' : (_currentLang === 'zh' ? '状态' : 'สถานะ')}: ${modeStr || '-'}\n${_currentLang === 'en' ? 'Time' : (_currentLang === 'zh' ? '时间' : 'เวลา')}: ${dt}`,
      confirmText: targetTab ? targetLabel : t('dlgAck'),
      cancelText: targetTab ? t('dlgAck') : undefined,
      onConfirm: targetTab ? () => navigateFromNotifTarget(targetTab) : undefined
    });
  }

  function openNotifModal() {
    pushStudentHistoryGuard('modal:notif');
    document.getElementById('boxIosNotifGuide')?.classList.toggle('st-hidden', !isIosNonStandalone());
    refreshPushStatusUi();
    renderNotifModalList();
    const modal = document.getElementById('modalStudentNotif');
    if (!modal) return;
    clearTimeout(modal._closeTimer);
    modal.classList.remove('st-hidden');
    requestAnimationFrame(() => modal.classList.add('st-drawer-open'));
  }

  function closeNotifModal() {
    const modal = document.getElementById('modalStudentNotif');
    if (!modal) return;
    modal.classList.remove('st-drawer-open');
    clearTimeout(modal._closeTimer);
    modal._closeTimer = setTimeout(() => modal.classList.add('st-hidden'), 260);
  }

  function markAllNotifsRead() {
    if (_student) localStorage.setItem('oca_st_notif_seen_' + _student.student_id, String(Date.now()));
    updateNotifBadge();
    closeNotifModal();
  }

  function numberToThaiBahtText(amount) {
    const num = Number(amount || 0);
    if (!Number.isFinite(num) || num === 0) return 'ศูนย์บาทถ้วน';
    const digits = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
    const units = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน'];
    const readInt = (s) => {
      let out = '';
      const len = s.length;
      for (let i = 0; i < len; i++) {
        const d = Number(s[i]);
        const pos = len - i - 1;
        if (d === 0) continue;
        if (pos % 6 === 1 && d === 1) out += 'สิบ';
        else if (pos % 6 === 1 && d === 2) out += 'ยี่สิบ';
        else if (pos % 6 === 0 && d === 1 && len > 1 && Number(s[i - 1]) > 0) out += 'เอ็ด';
        else out += digits[d] + units[pos % 6];
        if (pos >= 6 && pos % 6 === 0) out += 'ล้าน';
      }
      return out;
    };
    const [bahtStr, satangStr] = num.toFixed(2).split('.');
    let res = bahtStr === '0' ? '' : (readInt(bahtStr) + 'บาท');
    if (satangStr === '00') res += 'ถ้วน';
    else res += readInt(satangStr) + 'สตางค์';
    return res || 'ศูนย์บาทถ้วน';
  }

  async function openReceiptDetail(rcNo) {
    const sid = _student ? String(_student.student_id || '').trim() : '';
    let r = _receipts.find(x => String(x.receipt_no) === String(rcNo));
    if (!r) return;
    if (_sb) {
      try {
        const { data: liveRow, error: liveErr } = await _sb
          .from('receipts')
          .select('*')
          .eq('receipt_no', rcNo)
          .maybeSingle();
        if (!liveErr && liveRow) r = liveRow;
      } catch (_) {}
    }
    if (sid && (!_student || String(_student.student_id || '').trim() !== sid)) return;

    const fmtAmt = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2 });
    const dtStr = r.created_at ? new Date(r.created_at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
    const stName = r.buyer_name || (_student ? formatStudentDisplayName(_student) : '-');
    const stSid = r.student_id || (_student ? _student.student_id : '-');
    const stAddr = r.address || r.buyer_address || (_student && _student.address) || '-';
    const schedModeSub = `รอบ ${esc(r.schedule || r.schedule_info || '-')} (${esc(r.learning_mode || 'Onsite')})`;
    const regFeeVal = Number(r.reg_fee || 0);
    const cardFeeVal = Number(r.card_fee || 0);
    const rawOtherFee = Number(r.other_reg_fee || 0);
    const xferFee = Number(r.transfer_fee || 0);
    const shipFee = Number(r.shipping_fee || 0);
    const discSum = Number(r.discount_normal || 0) + Number(r.discount_other || 0);
    const grand = Number(r.grand_total || 0);
    const rawBase = Number(r.base_amount || 0);
    const bundledSum = shipFee + xferFee;
    const pureOtherFee = (bundledSum > 0 && rawOtherFee >= bundledSum && (rawBase <= 0 || Math.abs((rawBase + regFeeVal + cardFeeVal + rawOtherFee - discSum) - grand) <= 0.01))
      ? Math.max(0, rawOtherFee - bundledSum)
      : rawOtherFee;
    const extraFees = regFeeVal + cardFeeVal + pureOtherFee + xferFee + shipFee;
    const rcNoStr = String(r.receipt_no || '').trim();
    const rcYearBE = Number(r.year_be || 0) || (/^\d{2}/.test(rcNoStr) ? (2500 + Number(rcNoStr.slice(0, 2))) : 0);
    const isYear70Plus = rcYearBE >= 2570;
    const needsGrossAdjust = isYear70Plus && (rawBase <= 0 || (discSum > 0 && Math.abs((rawBase + extraFees - discSum) - grand) > 0.01 && Math.abs((rawBase + extraFees) - grand) <= 0.01));
    const displayBase = needsGrossAdjust ? Math.max(0, grand + discSum - extraFees) : (rawBase > 0 ? rawBase : grand);
    const feeRows = [
      `<tr><td><div>${esc(r.item_name || r.item_code || '-')}</div><div style="font-size:10.5px;color:#64748b;margin-top:1px;">${schedModeSub}</div></td><td style="text-align:right;font-family:monospace;font-weight:700;color:#0369A1;">${fmtAmt(displayBase)}</td></tr>`
    ];
    if (regFeeVal > 0) feeRows.push(`<tr><td>${esc(t('feeReg'))}</td><td style="text-align:right;font-family:monospace;color:#0369A1;">${fmtAmt(regFeeVal)}</td></tr>`);
    if (cardFeeVal > 0) feeRows.push(`<tr><td>Smart Card Fee</td><td style="text-align:right;font-family:monospace;color:#0369A1;">${fmtAmt(cardFeeVal)}</td></tr>`);
    if (pureOtherFee > 0) feeRows.push(`<tr><td>${esc(t('feeOther'))}</td><td style="text-align:right;font-family:monospace;color:#0369A1;">${fmtAmt(pureOtherFee)}</td></tr>`);
    if (xferFee > 0) feeRows.push(`<tr><td>ค่าธรรมเนียมโอนย้าย / Transfer Fee</td><td style="text-align:right;font-family:monospace;color:#0369A1;">${fmtAmt(xferFee)}</td></tr>`);
    if (shipFee > 0) feeRows.push(`<tr><td>${esc(t('feeShipping'))}</td><td style="text-align:right;font-family:monospace;color:#0369A1;">${fmtAmt(shipFee)}</td></tr>`);

    const subTotal = displayBase + extraFees;
    const isCredit = /credit|บัตร/i.test(String(r.payment_method || ''));
    const rcTermDigitsForDate = String(r.term || '').replace(/[^0-9]/g, '');
    const rcTermNumForDate = Number((rcTermDigitsForDate.length > 1 && /^[1-5]$/.test(rcTermDigitsForDate.slice(-1))) ? rcTermDigitsForDate.slice(-1) : rcTermDigitsForDate);
    const metaYearForDate = Number((_dbTermMeta && _dbTermMeta.yearBE) || (_activeYearTerm && _activeYearTerm.yearBE) || 0);
    const metaTermForDate = Number((_dbTermMeta && _dbTermMeta.term) || (_activeYearTerm && _activeYearTerm.term) || 0);
    const isRcMatchingMetaTerm = (metaYearForDate > 0 && metaTermForDate > 0 && rcYearBE === metaYearForDate && rcTermNumForDate === metaTermForDate);
    const termDateText = isRcMatchingMetaTerm
      ? (resolveRoundOpenDate(r.schedule || r.schedule_info || '') || 'ตามประกาศสถาบัน')
      : 'ตามประกาศสถาบัน';

    document.getElementById('lblRcDetailTitle').textContent = '#' + (r.receipt_no || '');
    const cashierEl = document.getElementById('lblRcCashierName');
    if (cashierEl) cashierEl.textContent = r.cashier_name || r.issued_by || 'ฝ่ายการเงิน OCA';

    document.getElementById('boxRcDetailBody').innerHTML = `
      <div style="text-align:center;margin-bottom:10px;">
        <img src="./oca_logo.png" alt="OCA" style="width:42px;height:42px;object-fit:contain;display:block;margin:0 auto 4px auto;" />
        ${(() => { const _sp = (global.OcaCentralHub && typeof global.OcaCentralHub.getSchoolProfile === 'function') ? global.OcaCentralHub.getSchoolProfile() : { nameZh: '東方文化書院', nameTh: 'วิทยสถานแห่งวัฒนธรรมตะวันออก', nameEn: 'ORIENTAL CULTURE ACADEMY (OCA)', address: '64/28 ถ.รองเมือง ซอย 1 แขวงรองเมือง เขตปทุมวัน กรุงเทพมหานคร 10330', phone: '02-216-2826, 02-216-2827, 02-216-2828', line: '@OCANIHAO', facebook: 'โรงเรียนวิทยสถานแห่งวัฒนธรรมตะวันออก', tiktok: 'orientalcultureacademy' }; return `<div class="oca-weibei-brand" style="font-size:21px;font-weight:800;color:#8A5A00;line-height:1.15;">${esc(_sp.nameZh)}</div>
        <div style="font-size:13px;font-weight:800;color:#0F172A;margin-top:2px;">${esc(_sp.nameTh)}</div>
        <div style="font-size:10.5px;font-weight:700;color:#334155;letter-spacing:0.6px;">${esc(_sp.nameEn)}</div>
        <div style="font-size:10px;color:#475569;margin-top:2px;">${esc(_sp.address)}</div>
        <div style="font-size:10px;color:#334155;margin-top:2px;"><strong>เบอร์โทรศัพท์ :</strong> ${esc(_sp.phone)} &nbsp; <i class="fa-brands fa-line" style="color:#16A34A;"></i> <strong>Line Official :</strong> ${esc(_sp.line)}</div>
        <div style="font-size:10px;color:#475569;margin-top:1px;"><i class="fa-brands fa-facebook" style="color:#1D4ED8;"></i> <strong>Facebook :</strong> ${esc(_sp.facebook)} &nbsp; <i class="fa-brands fa-tiktok"></i> <strong>TikTok :</strong> ${esc(_sp.tiktok)}</div>`; })()}
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:10px 0 8px 0;">
        <div style="border-left:4px solid #0284C7;padding-left:9px;font-size:15px;font-weight:800;color:#0F172A;">${esc(t('rcPaperSub'))}</div>
        <div style="background:#F8FAFC;border:1px solid #CBD5E1;border-radius:6px;padding:6px 10px;font-size:11px;min-width:165px;line-height:1.5;">
          <div style="display:flex;justify-content:space-between;gap:8px;"><span style="color:#475569;">เลขที่ / No.</span><strong class="oca-dm-blue" style="font-family:monospace;">${esc(r.receipt_no)}</strong></div>
          <div style="display:flex;justify-content:space-between;gap:8px;"><span style="color:#475569;">ภาค/ปี / Term:</span><strong class="oca-dm-blue">${esc((() => { const _rcTermRawDigits = String(r.term || '').replace(/[^0-9]/g, ''); const _rcTermClean = (_rcTermRawDigits.length > 1 && /^[1-5]$/.test(_rcTermRawDigits.slice(-1))) ? _rcTermRawDigits.slice(-1) : (r.term || '-'); return _rcTermClean; })())}/${esc(r.year_be || '-')}</strong></div>
          <div style="display:flex;justify-content:space-between;gap:8px;"><span style="color:#475569;">วันที่ / Date:</span><strong class="oca-dm-blue">${esc(dtStr)}</strong></div>
        </div>
      </div>

      <div style="border-top:1px solid #E2E8F0;padding-top:8px;margin-bottom:6px;font-size:11.5px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;">
        <div>ได้รับเงินจาก / Received From: <strong class="oca-dm-blue" data-i18n-locked="true">${esc(stName)}</strong></div>
        <div>รหัสประจำตัว / ID: <strong class="oca-dm-blue" style="font-family:monospace;">${esc(stSid)}</strong></div>
        <div style="width:100%;color:#334155;">ที่อยู่ / Address: <span>${esc(stAddr)}</span></div>
      </div>

      <table class="oca-dm-table">
        <thead><tr><th style="text-align:left;">${esc(t('rcColItem'))}</th><th style="text-align:right;width:125px;">${esc(t('rcColAmount'))}</th></tr></thead>
        <tbody>
          ${feeRows.join('')}
          <tr><td style="text-align:right;font-weight:700;">รวมเงิน / Total:</td><td style="text-align:right;font-family:monospace;" class="oca-dm-blue">${fmtAmt(subTotal)}</td></tr>
          ${discSum > 0 ? `<tr><td style="text-align:right;color:#DC2626;">${esc(t('feeDiscount'))}:</td><td style="text-align:right;font-family:monospace;color:#DC2626;">-${fmtAmt(discSum)}</td></tr>` : ''}
          <tr style="background:#F8FAFC;font-weight:800;font-size:13px;">
            <td style="text-align:right;">จำนวนเงินรวมทั้งสิ้น / Net Total:</td>
            <td style="text-align:right;font-family:monospace;" class="oca-dm-blue">${fmtAmt(r.grand_total)}</td>
          </tr>
        </tbody>
      </table>

      <div style="background:#F8FAFC;border:1px solid #CBD5E1;border-radius:4px;padding:6px 10px;margin:7px 0;font-size:11.5px;">
        จำนวนเงินตัวอักษร / (Baht in words): <strong>( <span class="oca-dm-blue">${esc(numberToThaiBahtText(r.grand_total))}</span> )</strong>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;font-size:11.5px;margin:7px 0;color:#334155;">
        ${(() => {
          const pmRaw = String(r.payment_method || '');
          const isCash = /เงินสด|cash/i.test(pmRaw);
          const isTrf = !isCredit && !isCash;
          return `<div>ชำระโดย: <strong class="${isCash ? 'oca-dm-blue' : ''}">[${isCash ? '<i class="fa-solid fa-check"></i>' : '&nbsp;'}] เงินสด</strong> &nbsp; <strong class="${isTrf ? 'oca-dm-blue' : ''}">[${isTrf ? '<i class="fa-solid fa-check"></i>' : '&nbsp;'}] โอนเงิน</strong> &nbsp; <strong class="${isCredit ? 'oca-dm-blue' : ''}">[${isCredit ? '<i class="fa-solid fa-check"></i>' : '&nbsp;'}] เครดิต</strong></div>`;
        })()}
        <div>รูปแบบ: <strong class="oca-dm-blue">${esc(r.learning_mode || 'Onsite')}</strong></div>
      </div>

      <div style="background:#F8FAFC;border:1px solid #BAE6FD;border-radius:4px;padding:6px 10px;font-size:11.5px;color:#1E293B;margin-bottom:8px;">
        ${(() => {
          const m = String(r.edit_notes || '').match(/\[EXAM_ITEMS:(\[[^\]]*\])\]/);
          let exArr = [];
          if (m) { try { exArr = JSON.parse(m[1]); } catch (_) {} }
          const exRm = (exArr.length > 0 && typeof global.formatExamReceiptRemarks === 'function') ? global.formatExamReceiptRemarks(exArr) : '';
          const rcTypeLow = String(r.receipt_type || '').toLowerCase();
          if (rcTypeLow === 'exam' && exRm) {
            return `<div><strong>หมายเหตุสอบ:</strong> <strong class="oca-dm-blue">${esc(exRm)}</strong></div>`;
          }
          if (['book', 'textbook', 'card', 'other', 'fee', 'transfer'].includes(rcTypeLow) || /ค่าทำบัตร|บัตรนักศึกษา|ค่าธรรมเนียมย้ายคอร์ส/i.test(String(r.item_name || ''))) {
            return `<div><strong>หมายเหตุ:</strong> ${esc(rcTypeLow === 'book' || rcTypeLow === 'textbook' ? 'รายการจำหน่ายตำราเรียน (แสดง QR เพื่อรับตำราที่สถาบัน)' : 'รายการชำระค่าธรรมเนียม / บริการอื่นๆ')}</div>`;
          }
          const _rf = (global.OcaCentralHub && typeof global.OcaCentralHub.getReceiptFooter === 'function') ? global.OcaCentralHub.getReceiptFooter() : { roomNote: '(ห้องเรียนสามารถมาดูได้ในวันเปิดเรียน)', policyNote: '' };
          return `<div><strong>หมายเหตุ:</strong> กำหนดวันเปิดเรียน วันที่ <strong class="oca-dm-blue">${esc(termDateText)}</strong> <span style="color:#0369A1;">${esc(_rf.roomNote)}</span></div>${_rf.policyNote ? `<div style="font-size:10.5px;margin-top:2px;color:#475569;">${esc(_rf.policyNote)}</div>` : ''}${exRm ? `<div style="font-size:11px;margin-top:2px;color:#0369A1;"><strong>ข้อมูลสอบ:</strong> ${esc(exRm)}</div>` : ''}`;
        })()}
        ${(r.class_group || r.teacher_name) ? `<div style="font-size:11px;margin-top:2px;color:#334155;">${r.class_group ? `กลุ่ม: <strong class="oca-dm-blue">${esc(r.class_group)}</strong> ` : ''}${r.teacher_name ? `| อาจารย์ผู้สอน: <strong class="oca-dm-blue">${esc(r.teacher_name)}</strong>` : ''}</div>` : ''}
        ${r.tracking_number ? `<div style="font-size:11.5px;font-weight:800;color:#0369A1;margin-top:3px;">Tracking: <span style="font-family:monospace;">${esc(r.tracking_number)}</span></div>` : ''}
        ${(() => {
          const cleanNote = String(r.edit_notes || '')
            .replace(/\[(EXAM_ITEMS|HSK_CODE|DELIVERY_ADDR|SHIP_ADDR|CARD_PRINTED|SLIP_URL|TX_REF|OCA_META):[^\]]*\]/gi, '')
            .trim();
          return (cleanNote && !cleanNote.includes('[ยกเลิกใบเสร็จ'))
            ? `<div style="font-size:11px;color:#92400E;background:#FFFBEB;border:1px solid #FDE68A;border-radius:4px;padding:4px 8px;margin-top:4px;">${esc(cleanNote)}</div>`
            : '';
        })()}
      </div>
    `;

    const qrBox = document.getElementById('boxRcDetailQr');
    const qrMsg = document.getElementById('lblRcQrStatusMsg');
    const stUpper = String(r.claim_status || 'PENDING').toUpperCase();
    const matStr = String(r.material_type || '');
    const isShip = /ส่ง|ship|parcel|ems|flash|kerry|จัดส่ง/i.test(String(r.delivery_method || '') + ' ' + stUpper);
    const noBook = stUpper === 'NO_BOOK_CLAIM' || stUpper === 'NOT_REQUIRED' || matStr.includes('ไม่มี') || matStr === 'NONE' || matStr === 'บัตรนักศึกษา';
    const token = String(r.claim_token || '').trim();

    if (qrBox) { qrBox.innerHTML = ''; qrBox.style.display = 'none'; }
    if (stUpper === 'VOIDED' || stUpper === 'CANCELLED') {
      if (qrMsg) qrMsg.innerHTML = `<span class="oca-dm-stamp-void"><i class="fa-solid fa-ban"></i> ${esc(t('qrVoidedStamp'))}</span>`;
    } else if (stUpper === 'CLAIMED') {
      const claimMeta = [r.claimed_at ? new Date(r.claimed_at).toLocaleString('th-TH') : '', r.claimed_by || ''].filter(Boolean).join(' • ');
      if (qrMsg) qrMsg.innerHTML = `<span class="oca-dm-stamp-claimed"><i class="fa-solid fa-circle-check"></i> ${esc(t('qrClaimedStamp'))}</span>${claimMeta ? `<div style="margin-top:4px;font-size:11px;color:#475569;">${esc(claimMeta)}</div>` : ''}`;
    } else if (isShip) {
      if (qrMsg) qrMsg.innerHTML = `<span class="oca-dm-stamp-warn"><i class="fa-solid fa-truck-fast"></i> ${esc(t('qrShippingNoCounter'))}</span>`;
    } else if (noBook) {
      if (qrMsg) qrMsg.innerHTML = `<span class="oca-dm-stamp-warn"><i class="fa-solid fa-circle-info"></i> ${esc(t('qrNoBookRequired'))}</span>`;
    } else if (!token) {
      if (qrMsg) qrMsg.innerHTML = `<span class="oca-dm-stamp-warn"><i class="fa-solid fa-shield-halved"></i> ${esc(t('qrNoTokenBlocked'))}</span>`;
    } else {
      if (qrBox && global.QRCode) {
        qrBox.style.display = 'inline-block';
        new global.QRCode(qrBox, { text: token, width: 120, height: 120 });
      }
      if (qrMsg) qrMsg.textContent = `${t('qrOneTimeNote')} • #${r.receipt_no}`;
    }

    document.getElementById('modalStudentReceiptDetail')?.classList.remove('st-hidden');
  }

  function closeReceiptDetail() { document.getElementById('modalStudentReceiptDetail')?.classList.add('st-hidden'); }

  function todayLocalIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getActiveNotices(opts) {
    const today = todayLocalIso();
    const publicOnly = Boolean(opts && opts.publicOnly);
    const currentSid = String((_student && _student.student_id) || '').trim();
    return _notices.filter((n) => {
      if (n.end_date && n.end_date < today) return false;
      if (n.start_date && n.start_date > today) return false;
      const tgts = Array.isArray(n.targetSids) ? n.targetSids : [];
      if (tgts.length > 0) {
        if (publicOnly || !currentSid || !tgts.includes(currentSid)) return false;
      }
      return true;
    });
  }

  function renderNoticeCards() {
    const loginBox = document.getElementById('listStudentNotices');
    if (!loginBox) return;
    const cats = (global.OcaNoticeBoard && global.OcaNoticeBoard.CATEGORIES) || {};
    const activeList = getActiveNotices({ publicOnly: true });
    if (activeList.length === 0) {
      const emptyMsg = _currentLang === 'en'
        ? 'No official announcements at this time'
        : (_currentLang === 'zh' ? '目前暂无学院公告' : 'ยังไม่มีประกาศจากสถาบันในขณะนี้');
      loginBox.innerHTML = `<div style="padding:14px 12px;text-align:center;font-size:12.5px;color:#A7F3D0;opacity:0.85;border:1px dashed rgba(215,166,0,0.32);border-radius:12px;">${esc(emptyMsg)}</div>`;
      return;
    }
    const items = activeList;

    loginBox.innerHTML = items.map((n) => {
      const cat = cats[n.category] || { th: 'ประกาศ', en: 'Notice', zh: '公告', bg: '#E0F2FE', fg: '#0369A1' };
      const catLabel = cat[_currentLang] || cat.th;
      const dtStr = n.createdMs ? new Date(n.createdMs).toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: '2-digit' }) : '';
      const mediaIcons = [
        n.imageUrl ? '<i class="fa-regular fa-image" style="color:#6EE7B7;font-size:11px;"></i>' : '',
        n.linkUrl ? '<i class="fa-solid fa-link" style="color:#93C5FD;font-size:11px;"></i>' : '',
        n.docUrl ? '<i class="fa-regular fa-file-pdf" style="color:#FCD34D;font-size:11px;"></i>' : ''
      ].filter(Boolean).join('');
      return `
        <div class="oca-notice-item" style="padding:8px 11px;display:flex;align-items:center;gap:7px;min-width:0;max-width:100%;overflow:hidden;box-sizing:border-box;" onmouseenter="OcaStudentPortal.hoverNotice('${esc(n.id)}', this)" onmouseleave="OcaStudentPortal.scheduleHideHoverPopover()" onclick="OcaStudentPortal.openNoticeDetail('${esc(n.id)}')">
          ${n.pinned ? '<span style="background:#FEF3C7;color:#92400E;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;flex-shrink:0;"><i class="fa-solid fa-thumbtack"></i></span>' : ''}
          ${n.isNew ? '<span class="oca-notice-new-badge" style="background:#DC2626;color:#FFFFFF;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:999px;flex-shrink:0;">NEW</span>' : ''}
          <span style="background:${cat.bg};color:${cat.fg};font-size:10px;font-weight:800;padding:1px 7px;border-radius:999px;flex-shrink:0;">${esc(catLabel)}</span>
          <span style="font-size:13px;font-weight:700;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0;">${esc(n.title)}</span>
          ${mediaIcons}
          <span style="font-size:11px;color:#A7F3D0;flex-shrink:0;">${esc(dtStr)}</span>
        </div>`;
    }).join('');
  }

  async function loadNoticeBoard() {
    try {
      const term = await resolveActiveYearTerm();
      _activeTermCache = term;
      syncActiveTermBadge();
      if (_sb && global.OcaNoticeBoard && typeof global.OcaNoticeBoard.fetchNotices === 'function') {
        _notices = await global.OcaNoticeBoard.fetchNotices(_sb, { includeExpired: false });
      }
    } catch (err) {
      console.warn('[loadNoticeBoard]', err);
    }
    renderNoticeCards();
    updateNotifBadge();
    renderNotifModalList();
    try {
      const active = getActiveNotices();
      if (active.length > 0) {
        const newest = active.reduce((best, cur) => (Number(cur.createdMs || 0) > Number(best.createdMs || 0) ? cur : best), active[0]);
        const newestMs = Number(newest.createdMs || 0);
        const prevRaw = localStorage.getItem('oca_apk_last_notice_ms');
        if (newestMs > 0) {
          if (prevRaw === null) {
            localStorage.setItem('oca_apk_last_notice_ms', String(newestMs));
          } else if (newestMs > Number(prevRaw || 0)) {
            localStorage.setItem('oca_apk_last_notice_ms', String(newestMs));
            const titleTxt = 'ประกาศใหม่จากสถาบัน OCA';
            const bodyTxt = String(newest.title || '').trim();
            showToast((t('noticeBoardTitle') || 'ประกาศใหม่') + (bodyTxt ? ': ' + bodyTxt.slice(0, 60) : ''));
            if (_student && getAndroidBridge()) {
              sendAndroidBridgeNotification(titleTxt, bodyTxt);
            } else if (getAndroidBridge() && (!Array.isArray(newest.targetSids) || newest.targetSids.length === 0)) {
              sendAndroidBridgeNotification(titleTxt, bodyTxt);
            } else if ('Notification' in global && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
              navigator.serviceWorker.ready.then((reg) => {
                if (reg && typeof reg.showNotification === 'function') {
                  return reg.showNotification(titleTxt, {
                    body: bodyTxt,
                    icon: '../student-icon-192.png',
                    badge: '../student-favicon.png',
                    tag: 'oca-notice-' + newest.id,
                    renotify: true,
                    data: { url: './?tab=home' },
                    vibrate: [150, 80, 150]
                  });
                }
              }).catch(() => {});
            }
          }
        }
      }
    } catch (_) {}
  }

  function openNoticeDetail(id) {
    const n = _notices.find(x => String(x.id) === String(id));
    if (!n) return;
    const tgts = Array.isArray(n.targetSids) ? n.targetSids : [];
    const currentSid = String((_student && _student.student_id) || '').trim();
    if (tgts.length > 0 && (!currentSid || !tgts.includes(currentSid))) return;
    document.getElementById('lblNoticeModalTitle').textContent = n.title || t('noticeBoardTitle');
    const dtStr = n.createdMs ? new Date(n.createdMs).toLocaleDateString('th-TH', { day: '2-digit', month: 'long', year: 'numeric' }) : '';
    const validStr = (n.start_date || n.end_date)
      ? ` • ${t('noticeValidRange')}: ${n.start_date || '-'} – ${n.end_date || '-'}`
      : '';
    document.getElementById('boxNoticeModalMeta').textContent = dtStr + validStr;
    document.getElementById('boxNoticeModalBody').textContent = n.body || '-';
    const mediaBox = document.getElementById('boxNoticeModalMedia');
    if (mediaBox) {
      const parts = [];
      if (n.imageUrl && /^https?:\/\//i.test(n.imageUrl)) {
        parts.push(`<a href="${esc(n.imageUrl)}" target="_blank" rel="noopener noreferrer"><img src="${esc(n.imageUrl)}" alt="Notice Attachment" style="width:100%;max-height:260px;object-fit:contain;border-radius:10px;border:1px solid #E2E8F0;" /></a>`);
      }
      if (n.linkUrl && /^https?:\/\//i.test(n.linkUrl)) {
        parts.push(`<a href="${esc(n.linkUrl)}" target="_blank" rel="noopener noreferrer" class="st-btn-info" style="text-decoration:none;justify-content:center;"><i class="fa-solid fa-arrow-up-right-from-square"></i> ${esc(t('noticeOpenLink'))}</a>`);
      }
      if (n.docUrl && /^https?:\/\//i.test(n.docUrl)) {
        parts.push(`<a href="${esc(n.docUrl)}" target="_blank" rel="noopener noreferrer" class="st-btn-primary" style="text-decoration:none;justify-content:center;"><i class="fa-solid fa-file-arrow-down"></i> ${esc(t('noticeDownloadDoc'))}: ${esc(n.docName || 'Document')}</a>`);
      }
      mediaBox.innerHTML = parts.join('');
    }
    document.getElementById('modalStudentNoticeDetail')?.classList.remove('st-hidden');
  }

  function closeNoticeDetail() { document.getElementById('modalStudentNoticeDetail')?.classList.add('st-hidden'); }

  function copyRegSuccessSid() {
    const sid = (document.getElementById('lblRegSuccessSid')?.textContent || '').trim();
    if (!sid || sid === '-') return;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(sid).then(() => showToast(t('sidCopiedToast'))).catch(() => {});
    }
  }

  async function acknowledgeRegSuccess() {
    document.getElementById('modalRegSuccessSid')?.classList.add('st-hidden');
    await enterApp('enroll');
  }

  function camDomIds(mode) {
    const isReg = mode === 'reg';
    return {
      vid: isReg ? 'vidRegCam' : 'vidProfCam',
      img: isReg ? 'imgRegPhotoPreview' : 'imgProfileAiPreview',
      status: isReg ? 'lblRegPhotoStatus' : 'lblAiPhotoStatus',
      btnStart: isReg ? 'btnRegCamStart' : 'btnProfCamStart',
      btnSnap: isReg ? 'btnRegCamSnap' : 'btnProfCamSnap',
      btnFlip: isReg ? 'btnRegCamFlip' : 'btnProfCamFlip',
      btnStop: isReg ? 'btnRegCamStop' : 'btnProfCamStop'
    };
  }

  let _camReqSeq = 0;
  function stopCamera() {
    _camReqSeq += 1;
    if (_camStream) {
      try { _camStream.getTracks().forEach(tr => tr.stop()); } catch (_) {}
      _camStream = null;
    }
    ['reg', 'prof'].forEach((m) => {
      const ids = camDomIds(m);
      const v = document.getElementById(ids.vid);
      if (v) { v.srcObject = null; v.classList.add('st-hidden'); }
      document.getElementById(ids.img)?.classList.remove('st-hidden');
      document.getElementById(ids.btnStart)?.classList.remove('st-hidden');
      document.getElementById(ids.btnSnap)?.classList.add('st-hidden');
      document.getElementById(ids.btnFlip)?.classList.add('st-hidden');
      document.getElementById(ids.btnStop)?.classList.add('st-hidden');
    });
    _camMode = '';
  }

  async function startCamera(mode) {
    stopCamera();
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      showToast(t('camNotSupported'));
      return;
    }
    const reqSeq = ++_camReqSeq;
    _camMode = mode === 'reg' ? 'reg' : 'prof';
    const ids = camDomIds(_camMode);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: _camFacing, width: { ideal: 640 }, height: { ideal: 800 } },
        audio: false
      });
      if (reqSeq !== _camReqSeq || !_camMode) {
        try { stream.getTracks().forEach(tr => tr.stop()); } catch (_) {}
        return;
      }
      if (_camStream) {
        try { _camStream.getTracks().forEach(tr => tr.stop()); } catch (_) {}
      }
      _camStream = stream;
      const vid = document.getElementById(ids.vid);
      if (vid) {
        vid.srcObject = stream;
        vid.style.transform = _camFacing === 'user' ? 'scaleX(-1)' : 'none';
        vid.classList.remove('st-hidden');
      }
      document.getElementById(ids.img)?.classList.add('st-hidden');
      document.getElementById(ids.btnStart)?.classList.add('st-hidden');
      document.getElementById(ids.btnSnap)?.classList.remove('st-hidden');
      document.getElementById(ids.btnFlip)?.classList.remove('st-hidden');
      document.getElementById(ids.btnStop)?.classList.remove('st-hidden');
    } catch (_) {
      if (reqSeq !== _camReqSeq) return;
      stopCamera();
      showToast(t('camDenied'));
    }
  }

  async function flipCamera(mode) {
    _camFacing = _camFacing === 'user' ? 'environment' : 'user';
    await startCamera(mode);
  }

  function revokePendingBlobUrl(obj) {
    try {
      if (obj && typeof obj.dataUrl === 'string' && obj.dataUrl.startsWith('blob:')) {
        URL.revokeObjectURL(obj.dataUrl);
      }
    } catch (_) {}
  }

  async function processPortraitInput(sourceBlobOrFile, mode) {
    const isReg = mode === 'reg';
    const ids = camDomIds(isReg ? 'reg' : 'prof');
    const statusEl = document.getElementById(ids.status);
    const previewEl = document.getElementById(ids.img);
    if (!isReg) document.getElementById('btnSaveAiPhoto')?.classList.add('st-hidden');
    if (statusEl) statusEl.textContent = 'AI Processing...';
    try {
      let res = null;
      if (global.OcaStudentAiPhoto && typeof global.OcaStudentAiPhoto.processPortraitToCrimson === 'function') {
        res = await global.OcaStudentAiPhoto.processPortraitToCrimson(sourceBlobOrFile, (msg) => {
          if (statusEl) statusEl.textContent = msg;
        });
      } else {
        res = { blob: sourceBlobOrFile, dataUrl: URL.createObjectURL(sourceBlobOrFile) };
      }
      if (isReg) {
        revokePendingBlobUrl(_pendingRegPhoto);
        _pendingRegPhoto = res;
      } else {
        revokePendingBlobUrl(_pendingAiPhoto);
        _pendingAiPhoto = res;
        document.getElementById('btnSaveAiPhoto')?.classList.remove('st-hidden');
      }
      if (previewEl && res && res.dataUrl) previewEl.src = res.dataUrl;
      if (statusEl) {
        statusEl.removeAttribute('data-i18n');
        statusEl.textContent = t('aiDone') || 'ตัดพื้นหลัง AI สำเร็จ';
      }
    } catch (err) {
      if (statusEl) statusEl.textContent = 'Error: ' + (err.message || err);
    }
  }

  async function snapCamera(mode) {
    const m = mode === 'reg' ? 'reg' : 'prof';
    const ids = camDomIds(m);
    const vid = document.getElementById(ids.vid);
    if (!vid || !vid.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext('2d');
    if (_camFacing === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
    stopCamera();
    try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (blob) await processPortraitInput(blob, m);
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  async function onRegPhotoSelected(input) {
    const file = input && input.files && input.files[0];
    try {
      const fileErr = validateImageFile(file);
      if (fileErr) { showToast(fileErr); return; }
      if (!(await verifyImageMagicBytes(file))) { showToast(t('errMagicBytes')); return; }
      await processPortraitInput(file, 'reg');
    } finally {
      if (input) input.value = '';
    }
  }

  function maskPhone(p) {
    const s = String(p || '').replace(/\s+/g, '');
    if (s.length < 6) return '***';
    return s.slice(0, 2) + 'x-xxx-' + s.slice(-4);
  }

  function maskDisplayName(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '***';
    return parts.map(p => (p.length <= 2 ? p[0] + '*' : p.slice(0, 2) + '***')).join(' ');
  }

  function openSidLookupModal() {
    pushStudentHistoryGuard('modal:lookup');
    document.getElementById('lblLookupErr')?.classList.add('st-hidden');
    const qEl = document.getElementById('inpLookupQuery');
    if (qEl) qEl.value = '';
    const resBox = document.getElementById('boxLookupResults');
    if (resBox) resBox.innerHTML = '';
    document.getElementById('modalStudentIdLookup')?.classList.remove('st-hidden');
    setTimeout(() => qEl?.focus(), 60);
  }

  function closeSidLookupModal() {
    document.getElementById('modalStudentIdLookup')?.classList.add('st-hidden');
  }

  function useLookupSid(sid) {
    const inp = document.getElementById('inpLoginSid');
    if (inp) inp.value = sid;
    closeSidLookupModal();
    document.getElementById('inpLoginSecret')?.focus();
  }

  async function runSidLookup(ev) {
    ev.preventDefault();
    const errEl = document.getElementById('lblLookupErr');
    const resBox = document.getElementById('boxLookupResults');
    const btn = document.getElementById('btnRunSidLookup');
    if (errEl) errEl.classList.add('st-hidden');
    if (resBox) resBox.innerHTML = '';
    if (!_sb) return;

    const now = Date.now();
    _lookupTimestamps = _lookupTimestamps.filter(ts => (now - ts) < 60000);
    if (_lookupTimestamps.length >= 5) {
      if (errEl) { errEl.textContent = t('lookupRateLimit'); errEl.classList.remove('st-hidden'); }
      return;
    }

    const raw = (document.getElementById('inpLookupQuery')?.value || '').trim();
    const safeRaw = raw.replace(/[,()%*\\]/g, '').trim();
    const norm = safeRaw.replace(/[\s-]/g, '');

    if (safeRaw.length < 3) {
      if (errEl) { errEl.textContent = t('lookupNeedInput'); errEl.classList.remove('st-hidden'); }
      return;
    }

    const isDigits = /^\d{6,15}$/.test(norm);
    const isAlnumPassport = !isDigits && /^[A-Za-z0-9]{6,15}$/.test(norm) && /\d/.test(norm);
    const nameQuery = (!isDigits && !isAlnumPassport) ? (splitStudentPrefixAndName('', safeRaw).fullName || safeRaw) : safeRaw;

    _lookupTimestamps.push(now);
    if (btn) btn.disabled = true;
    try {
      let rows = [];
      let usedMaskedRpc = false;
      const bRes = await callStudentAuthBridge({ action: 'lookup_sid', query: safeRaw }, 6000);
      if (bRes && bRes.status === 429) {
        showToast(t('errRateLimited') || 'คุณทำรายการถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง', 'warning');
        return;
      }
      if (bRes && bRes.ok && bRes.data && bRes.data.success && Array.isArray(bRes.data.matches)) {
        usedMaskedRpc = true;
        rows = bRes.data.matches;
      } else if (!window._ocaAllowLegacyLookupFallback) {
        throw new Error((bRes && bRes.data && bRes.data.message) || 'Lookup service unavailable');
      }

      if (!usedMaskedRpc && window._ocaAllowLegacyLookupFallback) {
        const rpcRes = await _sb.rpc('student_lookup_masked', { p_query: nameQuery });
        const rpcCode = String((rpcRes && rpcRes.error && rpcRes.error.code) || '');
        const rpcMsg = String((rpcRes && rpcRes.error && rpcRes.error.message) || '');
        if (!rpcRes.error && Array.isArray(rpcRes.data)) {
          usedMaskedRpc = true;
          rows = rpcRes.data;
        } else if (rpcCode !== '42883' && rpcCode !== 'PGRST202' && !rpcMsg.includes('student_lookup_masked')) {
          throw rpcRes.error;
        }
      }

      if (!usedMaskedRpc && window._ocaAllowLegacyLookupFallback) {
        let query = _sb
          .from('students')
          .select('student_id, prefix, full_name, phone_number, emergency_phone, status')
          .or('status.is.null,status.neq.DELETED')
          .limit(20);
        if (isDigits) {
          query = query.or(`student_id.eq.${norm},phone_number.ilike.%${norm.slice(-4)}%,emergency_phone.ilike.%${norm.slice(-4)}%`);
        } else {
          query = query.ilike('full_name', `%${nameQuery}%`);
        }
        const { data, error } = await query;
        if (error) throw error;
        rows = Array.isArray(data) ? data : [];
      }

      if (!rows.length) {
        logStudentAudit('STUDENT_ID_LOOKUP', `Lookup returned 0 matches`, 'FAILED', 'GUEST', safeRaw || 'GUEST');
        if (errEl) { errEl.textContent = t('lookupNotFound'); errEl.classList.remove('st-hidden'); }
        return;
      }
      const firstLabel = usedMaskedRpc ? String(rows[0].masked_name || rows[0].student_id) : maskDisplayName(formatStudentDisplayName(rows[0]));
      logStudentAudit('STUDENT_ID_LOOKUP', `Lookup matched ${rows.length} record(s)`, 'SUCCESS', rows[0].student_id, firstLabel);
      if (resBox) {
        resBox.innerHTML = rows.slice(0, 5).map(r => {
          const dispName = usedMaskedRpc ? String(r.masked_name || '***') : maskDisplayName(formatStudentDisplayName(r));
          const yLabel = _currentLang === 'en' ? 'Year' : (_currentLang === 'zh' ? '学年' : 'ปี');
          const tLabel = _currentLang === 'en' ? 'Term' : (_currentLang === 'zh' ? '学期' : 'เทอม');
          const subLine = usedMaskedRpc ? ((r.year_be || r.term) ? `${yLabel} ${r.year_be || '-'} · ${tLabel} ${r.term || '-'}` : `${tLabel} -`) : maskPhone(r.phone_number);
          return `
          <div class="st-receipt-item" style="padding:10px 12px;">
            <div>
              <div class="st-accent-text" style="font-size:16px;font-weight:800;font-family:monospace;">${esc(r.student_id)}</div>
              <div style="font-size:13px;font-weight:700;">${esc(dispName)}</div>
              <div class="st-muted-text" style="font-size:11.5px;">${esc(subLine)}</div>
            </div>
            <button type="button" class="st-btn-gold" style="padding:7px 12px;font-size:12px;" onclick="OcaStudentPortal.useLookupSid('${esc(r.student_id)}')">
              ${esc(t('lookupUseSidBtn'))}
            </button>
          </div>
        `;
        }).join('');
      }
    } catch (err) {
      if (errEl) { errEl.textContent = err.message || String(err); errEl.classList.remove('st-hidden'); }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function logout(fromStorageSync) {
    const auditPromise = _student ? logStudentAudit('STUDENT_LOGOUT', `Student ${_student.student_id} signed out`, 'SUCCESS', _student.student_id, formatStudentDisplayName(_student)) : null;
    stopCamera();
    if (_idleTimer) { clearTimeout(_idleTimer); _idleTimer = null; }
    if (_realtimeSyncTimer) { clearTimeout(_realtimeSyncTimer); _realtimeSyncTimer = null; }
    const ch = global._activeStudentNotifChannel;
    if (ch) {
      try {
        if (_sb && typeof _sb.removeChannel === 'function') {
          _sb.removeChannel(ch);
        } else if (typeof ch.unsubscribe === 'function') {
          ch.unsubscribe();
        }
      } catch (_) {}
      global._activeStudentNotifChannel = null;
    }
    const chAll = global._activeStudentBroadcastChannel;
    if (chAll) {
      try {
        if (_sb && typeof _sb.removeChannel === 'function') _sb.removeChannel(chAll);
        else if (typeof chAll.unsubscribe === 'function') chAll.unsubscribe();
      } catch (_) {}
      global._activeStudentBroadcastChannel = null;
    }
    _activeStudentNotifSid = '';
    _photoFallbackTriedSid = '';
    revokePendingBlobUrl(_pendingRegPhoto);
    revokePendingBlobUrl(_pendingAiPhoto);
    _pendingRegPhoto = null;
    _pendingAiPhoto = null;
    const logoutSid = _student ? String(_student.student_id || '').trim() : '';
    _student = null; updateStudentNavBadges();
    _needsDobSetup = false; _courses = []; _schedules = []; _receipts = []; _receiptsLoaded = false;
    _pendingSlips = []; _notifs = []; _latestRejectReason = ''; _activeYearTerm = { yearBE: 0, term: 0 };
    _isSubmittingEnrollment = false; _isRegisteringStudent = false;
    const rejBanner = document.getElementById('boxHomeSlipRejectedBanner');
    if (rejBanner) { rejBanner.innerHTML = ''; rejBanner.classList.add('st-hidden'); }
    _cart = []; _checkoutItems = []; _checkoutCourse = null; _feeRules = {};
    _courseDiscounts = {}; _courseLatePenalties = {}; _customLatePenaltyRules = [];
    _pendingRegIdCard = null;
    _hasIdCardCopy = false;
    _activeCat = 'ALL';
    const cSearchEl = document.getElementById('inpCourseSearch');
    if (cSearchEl) cSearchEl.value = '';
    const cardInnerEl = document.getElementById('ocaStudentCardInner');
    if (cardInnerEl) cardInnerEl.classList.remove('flipped');
    ['modalStudentCheckout', 'modalStudentTopupSlip', 'modalStudentReceiptDetail', 'modalStudentNotif', 'modalStudentCartDrawer', 'modalHskProfileGuard', 'modalStudentManual', 'modalFamilySwitcher', 'modalStudentNoticeDetail'].forEach((mid) => {
      document.getElementById(mid)?.classList.add('st-hidden');
    });
    const crModal = document.getElementById('modalStudentCardReplace');
    if (crModal) crModal.style.display = 'none';
    ['boxProfIdCardInlinePreview', 'boxStudentReceiptsList', 'boxStudentPendingSlipsList', 'boxStudentScheduleList', 'boxStudentNotifList', 'boxRcDetailBody', 'lblRcQrStatusMsg', 'boxCheckoutExamResultDelivery'].forEach((cid) => {
      const el = document.getElementById(cid);
      if (el) el.innerHTML = '';
    });
    try {
      if (logoutSid) {
        sessionStorage.removeItem('oca_st_push_synced_' + logoutSid);
        sessionStorage.removeItem('oca_st_ack_reject_' + logoutSid);
      }
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const lk = localStorage.key(i) || '';
        if (lk.startsWith('oca_st_swr_') || lk.startsWith('oca_st_draft_')) localStorage.removeItem(lk);
      }
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const sk = sessionStorage.key(i) || '';
        if (sk.startsWith('oca_st_push_synced_') || sk.startsWith('oca_st_ack_reject_') || sk.startsWith('oca_st_swr_')) sessionStorage.removeItem(sk);
      }
    } catch (_) {}
    _isSubmittingTopup = false; _pendingShortfall = null; _pendingTopupSlip = null; _pendingSlipMeta = null; _receiptsTotalCount = 0; _isCardFlipped = false;
    _customFees = [];
    if (global._activeOcaNoticeChannel) { try { if (_sb && typeof _sb.removeChannel === 'function') _sb.removeChannel(global._activeOcaNoticeChannel); } catch (_) {} global._activeOcaNoticeChannel = null; }
    _courseAudiences = {};
    _courseModes = {};
    _courseTermsByYearCode = {};
    _schedTermsMap = {};
    _enrollWindow = null;
    _lockedCategories.clear();
    renderCartBar();
    renderNoticeCards();
    updateNotifBadge();
    try {
      const bridge = getAndroidBridge();
      if (bridge && typeof bridge.setStudentContext === 'function') {
        bridge.setStudentContext('', SUPABASE_URL, SUPABASE_ANON_KEY);
      }
    } catch (_) {}
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(STUDENT_AUTH_KEY);
    const doSignOut = () => {
      if (_student) return;
      if (_sb && _sb.auth && typeof _sb.auth.signOut === 'function') {
        _sb.auth.signOut().catch(() => {});
      }
    };
    const pushCleanupPromise = (!fromStorageSync && logoutSid && _sb && 'serviceWorker' in navigator)
      ? (async () => {
        try {
          const reg = await navigator.serviceWorker.ready;
          const sub = (reg && reg.pushManager) ? await reg.pushManager.getSubscription() : null;
          if (sub && sub.endpoint && global.crypto && global.crypto.subtle) {
            const dig = await global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(sub.endpoint).trim()));
            const dh = Array.from(new Uint8Array(dig)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 8);
            const { error: d1 } = await _sb.from('fee_settings').delete().like('key', `student_push_sub:${logoutSid}:${dh}:%`);
            if (d1) console.warn('[push logout cleanup]', d1.message || d1);
            try { await sub.unsubscribe(); } catch (_) {}
          }
        } catch (ex) { console.warn('[push logout warn]', ex && ex.message ? ex.message : ex); }
      })()
      : null;
    if (auditPromise) {
      Promise.race([auditPromise, new Promise((r) => setTimeout(r, 450))]).then(() => (pushCleanupPromise ? pushCleanupPromise.finally(doSignOut) : doSignOut()), () => (pushCleanupPromise ? pushCleanupPromise.finally(doSignOut) : doSignOut()));
    } else if (pushCleanupPromise) {
      Promise.race([pushCleanupPromise, new Promise((r) => setTimeout(r, 500))]).then(doSignOut, doSignOut);
    } else {
      doSignOut();
    }
    try {
      sessionStorage.removeItem(ACTIVE_TAB_KEY);
      sessionStorage.removeItem(CART_KEY);
    } catch (_) {}
    if (global.OcaWatchdog && typeof global.OcaWatchdog.clearRuntimeErrors === 'function') {
      try { global.OcaWatchdog.clearRuntimeErrors(); } catch (_) {}
    }
    const sidInp = document.getElementById('inpLoginSid');
    const secInp = document.getElementById('inpLoginSecret');
    const eyeIc = document.getElementById('iconLoginSecretEye');
    if (sidInp) sidInp.value = '';
    if (secInp) { secInp.value = ''; secInp.type = 'password'; }
    if (eyeIc) eyeIc.className = 'fa-solid fa-eye';
    if (!fromStorageSync) {
      try { localStorage.setItem('oca_st_logout_signal', String(Date.now())); } catch (_) {}
      try { if (_studentAuthSyncChannel) _studentAuthSyncChannel.postMessage({ type: 'LOGOUT', ts: Date.now() }); } catch (_) {}
    }
    try { sessionStorage.setItem(PREAUTH_VIEW_KEY, 'auth'); } catch (_) {}
    hydrateRememberedLoginFields();
    showOnlyView('viewStudentAuth');
  }

  function markPwaInstalled(installed) {
    document.documentElement.classList.toggle('oca-pwa-installed', Boolean(installed));
    try {
      if (installed) localStorage.setItem('oca_student_pwa_installed', '1');
      else localStorage.removeItem('oca_student_pwa_installed');
    } catch (_) {}
  }

  async function syncPwaInstalledState() {
    if (getAndroidBridge()) {
      document.documentElement.classList.add('oca-apk-app');
      return;
    }
    const isStandalone = (global.matchMedia && global.matchMedia('(display-mode: standalone)').matches) || global.navigator.standalone === true;
    if (isStandalone) {
      document.documentElement.classList.add('oca-standalone');
      markPwaInstalled(true);
      return;
    }
    if (navigator && typeof navigator.getInstalledRelatedApps === 'function') {
      try {
        const apps = await navigator.getInstalledRelatedApps();
        markPwaInstalled(Array.isArray(apps) && apps.length > 0);
        return;
      } catch (_) {}
    }
    markPwaInstalled(false);
  }

  function isRealAndroidDevice() {
    const ua = (navigator && navigator.userAgent) || '';
    const plat = (navigator && navigator.platform) || '';
    return /android/i.test(ua) && !/win|mac|iphone|ipad|ipod/i.test(plat) && (navigator.maxTouchPoints || 0) > 0;
  }

  function openAndroidChromeIntent(ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    const url = 'https://ocaacademy.github.io/OCA/student/';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    if (isRealAndroidDevice()) {
      try {
        global.location.href = 'intent://ocaacademy.github.io/OCA/student/#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Focaacademy.github.io%2FOCA%2Fstudent%2F;end';
      } catch (_) {}
      return;
    }
    const btn = document.getElementById('btnOpenAndroidChromePwa');
    if (btn) {
      const copiedLbl = _currentLang === 'zh'
        ? '已复制链接 — 请在 Chrome 中打开安装'
        : (_currentLang === 'en' ? 'Link copied — open in Chrome to install' : 'คัดลอกลิงก์แล้ว — เปิดใน Chrome เพื่อติดตั้ง');
      btn.innerHTML = `<i class="fa-solid fa-check"></i><span>${copiedLbl}</span>`;
    }
  }

  function renderPwaGuideModal() {
    const box = document.getElementById('boxStudentPwaGuideContent');
    if (!box) return;
    const ua = (navigator && navigator.userAgent) || '';
    const isIos = isIosNonStandalone();
    const isInApp = /line\/|fban|fbav|instagram|micromessenger/i.test(ua);
    const kind = isIos ? 'ios' : (isInApp ? 'inapp' : (/android/i.test(ua) ? 'android' : 'pc'));
    const lang = (_currentLang === 'en' || _currentLang === 'zh') ? _currentLang : 'th';
    const guideByLang = {
      th: {
        ios: {
          title: 'ติดตั้งแอป OCA Student บน iPhone / iPad',
          sub: 'แนะนำติดตั้งผ่าน Safari เพื่อรับแจ้งเตือนมือถือได้เต็มรูปแบบ (iOS 16.4+)',
          steps: [
            '<b>วิธีที่ 1 (Safari — แนะนำ, รองรับแจ้งเตือน):</b> เปิดหน้านี้ผ่าน <b>Safari</b> (หากเปิดจาก LINE ให้กด <b>เปิดใน Safari</b> ก่อน) &rarr; แตะปุ่ม <b>แชร์</b> (สี่เหลี่ยมมีลูกศรชี้ขึ้น) ด้านล่าง',
            'เลื่อนลงเลือก <b>เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</b> แล้วแตะ <b>เพิ่ม</b> จากนั้นเปิดแอปจากหน้าจอโฮมเพื่อกดรับแจ้งเตือน',
            '<b>วิธีที่ 2 (โปรไฟล์สำรอง — ไม่รองรับแจ้งเตือน Push):</b> กดปุ่ม <b>ติดตั้งโปรไฟล์แอป iOS</b> ด้านล่าง &rarr; แตะ <b>อนุญาต (Allow)</b> &rarr; เปิด <b>การตั้งค่า (Settings)</b> &rarr; <b>โปรไฟล์ที่ดาวน์โหลดแล้ว</b> &rarr; กด <b>ติดตั้ง</b>'
          ],
          note: 'สำคัญ: บน iPhone/iPad การแจ้งเตือน Push นอกแอปจะทำงานเฉพาะเมื่อเพิ่มลงหน้าจอโฮมผ่าน Safari เท่านั้น'
        },
        android: {
          title: 'ติดตั้งแอป OCA Student บน Android',
          sub: 'แนะนำติดตั้งผ่าน Google Chrome (PWA) เพื่อรับแจ้งเตือนมือถือได้ทันที 100%',
          steps: [
            '<b>วิธีที่ 1 (Google Chrome — แนะนำ, รองรับแจ้งเตือน):</b> เปิดหน้านี้ใน <b>Google Chrome</b> &rarr; แตะเมนู <b>⋮</b> มุมขวาบน &rarr; เลือก <b>ติดตั้งแอป (Install app)</b> หรือ <b>เพิ่มลงหน้าจอหลัก</b>',
            'เมื่อติดตั้งเสร็จ เปิดแอปจากหน้าจอหลัก แล้วแตะรูปกระดิ่ง &rarr; <b>เปิดรับแจ้งเตือนบนมือถือ</b> &rarr; กด <b>อนุญาต</b>',
            '<b>วิธีที่ 2 (ไฟล์ .apk สำรอง — ไม่รองรับแจ้งเตือน Push):</b> กดปุ่มดาวน์โหลด <code>.apk</code> ด้านล่างได้ แต่จะใช้ดูข้อมูลในแอปได้อย่างเดียว'
          ],
          note: 'สำคัญ: แอปที่ติดตั้งจากไฟล์ .apk (WebView) ไม่สามารถรับแจ้งเตือนนอกแอปได้ แนะนำให้ติดตั้งผ่าน Google Chrome (⋮ → ติดตั้งแอป) แทนครับ'
        },
        inapp: {
          title: 'กรุณาเปิดด้วยเบราว์เซอร์',
          sub: 'การติดตั้งแอปอัตโนมัติทำไม่ได้ในเบราว์เซอร์ของ LINE / Facebook',
          steps: [
            'แตะเมนู <b>⋮</b> หรือ <b>แชร์</b> ของแอปนี้แล้วเลือก <b>เปิดในเบราว์เซอร์</b>',
            'หรือกดปุ่มดาวน์โหลด/ติดตั้งโปรไฟล์ด้านล่างได้ทันที'
          ],
          note: 'หรือกดคัดลอกลิงก์ด้านล่างแล้วไปวางใน Chrome / Safari'
        },
        pc: {
          title: 'ติดตั้งแอป OCA Student บนคอมพิวเตอร์',
          sub: 'ติดตั้งผ่านเบราว์เซอร์ Google Chrome หรือ Microsoft Edge',
          steps: [
            'คลิกไอคอนติดตั้ง (รูปคอมพิวเตอร์/ลูกศรลง) ที่มุมขวาของแถบที่อยู่ (Address Bar)',
            'คลิกปุ่ม <b>ติดตั้ง (Install)</b> เพื่อสร้างไอคอนแอปบนหน้าจอ'
          ],
          note: ''
        },
        btnApk: 'ดาวน์โหลดแอป Android (.apk v5.1.4 รองรับแจ้งเตือน)',
        btnChrome: 'เปิดใน Google Chrome เพื่อติดตั้ง (แนะนำ)',
        btnIos: 'ติดตั้งโปรไฟล์ iOS สำรอง (.mobileconfig)',
        btnCopy: 'คัดลอกลิงก์',
        btnCopied: 'คัดลอกแล้ว',
        btnOk: 'เข้าใจแล้ว'
      },
      en: {
        ios: {
          title: 'Install OCA Student on iPhone / iPad',
          sub: 'Choose 1 of 2 free installation methods (no App Store required)',
          steps: [
            '<b>Method 1 (Safari — Recommended):</b> Open this page in <b>Safari</b> (from LINE, tap <b>Open in Safari</b> first) &rarr; tap the <b>Share</b> button.',
            'Scroll down and choose <b>Add to Home Screen</b>, then tap <b>Add</b>.',
            '<b>Method 2 (iOS App Profile):</b> Tap <b>Install iOS App Profile</b> below &rarr; tap <b>Allow</b> &rarr; open <b>Settings</b> &rarr; tap <b>Profile Downloaded</b> &rarr; tap <b>Install</b>.'
          ],
          note: 'Seeing "Unsigned" in iOS Settings is normal for free Web App profiles and 100% safe, or use Method 1 directly via Safari.'
        },
        android: {
          title: 'Install OCA Student on Android',
          sub: 'Install via Google Chrome or download the Android app (.apk)',
          steps: [
            'Open in Google Chrome, tap menu <b>⋮</b> at top-right &rarr; choose <b>Install app</b> (or tap <b>Download Android App (.apk)</b> below).',
            'If prompted for a security scan, choose <b>Install anyway</b>.',
            'If asked on first install, allow <b>Install unknown apps</b>.'
          ],
          note: 'Important: If opened from LINE, tap "Open in Google Chrome" first.'
        },
        inapp: {
          title: 'Please Open in External Browser',
          sub: 'Automatic app installation is blocked inside LINE / Facebook browsers',
          steps: [
            'Tap the <b>⋮</b> or <b>Share</b> menu and choose <b>Open in Browser</b>.',
            'Or use the direct download/profile buttons below.'
          ],
          note: 'You can also copy the link below and paste it into Chrome or Safari.'
        },
        pc: {
          title: 'Install OCA Student on Desktop',
          sub: 'Install via Google Chrome or Microsoft Edge',
          steps: [
            'Click the Install icon at the right side of the browser Address Bar.',
            'Click <b>Install</b> to add the app shortcut to your desktop.'
          ],
          note: ''
        },
        btnApk: 'Download Android App (.apk v5.1.4 + Notifications)',
        btnChrome: 'Open in Google Chrome to Install (Recommended)',
        btnIos: 'Fallback iOS Profile (.mobileconfig)',
        btnCopy: 'Copy Link',
        btnCopied: 'Copied',
        btnOk: 'Got it'
      },
      zh: {
        ios: {
          title: '在 iPhone / iPad 安装 OCA Student 应用',
          sub: '支持 2 种免费安装方式（无需通过 App Store）',
          steps: [
            '<b>方式 1（Safari — 推荐）：</b>请使用 <b>Safari</b> 打开本页（若在微信/LINE 中请先选择<b>在 Safari 中打开</b>）&rarr; 点击底部的<b>分享</b>按钮。',
            '向下滑动选择<b>添加到主屏幕</b>，然后点击<b>添加</b>。',
            '<b>方式 2（iOS 描述文件）：</b>点击下方<b>安装 iOS 描述文件</b> &rarr; 点击<b>允许</b> &rarr; 打开手机<b>设置</b> &rarr; 点击<b>已下载描述文件</b> &rarr; 点击<b>安装</b>。'
          ],
          note: '若系统提示“未签名”，属免费 Web App 描述文件正常现象，可放心使用，或直接使用方式 1。'
        },
        android: {
          title: '在 Android 安装 OCA Student 应用',
          sub: '通过 Google Chrome 安装或下载安装包 (.apk)',
          steps: [
            '在 Google Chrome 中点击右上角菜单 <b>⋮</b> &rarr; 选择<b>安装应用</b>（或点击下方<b>下载 Android 应用 (.apk)</b>）。',
            '若系统提示安全扫描，请选择<b>继续安装</b>。',
            '首次安装时如弹出权限提示，请允许<b>安装未知应用</b>。'
          ],
          note: '提示：若从微信或 LINE 打开，请先选择“在 Google Chrome 中打开”。'
        },
        inapp: {
          title: '请使用外部浏览器打开',
          sub: 'LINE / Facebook 内置浏览器不支持直接安装应用',
          steps: [
            '点击右上角菜单 <b>⋮</b> 或<b>分享</b>，选择<b>在浏览器中打开</b>。',
            '或直接点击下方下载/安装描述文件按钮。'
          ],
          note: '也可复制下方链接后粘贴至 Chrome 或 Safari 打开。'
        },
        pc: {
          title: '在电脑安装 OCA Student 桌面应用',
          sub: '支持 Google Chrome 或 Microsoft Edge 浏览器',
          steps: [
            '点击浏览器地址栏右侧的安装图标。',
            '点击<b>安装 (Install)</b> 即可创建桌面快捷方式。'
          ],
          note: ''
        },
        btnApk: '下载 Android 应用 (.apk v5.1.4 支持通知)',
        btnChrome: '在 Google Chrome 中打开安装（推荐）',
        btnIos: '备用 iOS 描述文件 (.mobileconfig)',
        btnCopy: '复制链接',
        btnCopied: '已复制',
        btnOk: '知道了'
      }
    }[lang];
    const content = guideByLang[kind];
    const isAndroidGuide = kind === 'android' || (kind === 'inapp' && !isIos);
    const isIosGuide = kind === 'ios' || (kind === 'inapp' && isIos);
    box.innerHTML =
      '<h3>' + content.title + '</h3>' +
      '<p class="sub">' + content.sub + '</p>' +
      '<ol>' + content.steps.map((s) => '<li>' + s + '</li>').join('') + '</ol>' +
      (content.note ? '<div class="note">' + content.note + '</div>' : '') +
      '<div class="row">' +
        (isAndroidGuide ? '<a id="btnOpenAndroidChromePwa" href="https://ocaacademy.github.io/OCA/student/" onclick="OcaStudentPortal.openAndroidChromeIntent(event)" class="oca-pwa-action-btn primary" style="flex: 1 1 100%;"><i class="fa-brands fa-chrome"></i><span>' + guideByLang.btnChrome + '</span></a>' : '') +
        (isAndroidGuide ? '<a id="btnDownloadAndroidApkStudent" href="https://github.com/ocaacademy/OCA/releases/latest/download/OCA-Student.apk" class="oca-pwa-action-btn ghost" style="flex: 1 1 100%;"><i class="fa-brands fa-android"></i><span>' + guideByLang.btnApk + '</span></a>' : '') +
        (isIosGuide ? '<a id="btnInstallIosProfileStudent" href="./downloads/OCA-Student.mobileconfig" download="OCA-Student.mobileconfig" class="oca-pwa-action-btn ghost" style="flex: 1 1 100%;"><i class="fa-brands fa-apple"></i><span>' + guideByLang.btnIos + '</span></a>' : '') +
        (kind === 'inapp' ? '<button type="button" class="ghost" onclick="navigator.clipboard&&navigator.clipboard.writeText(location.href).catch(()=>{});this.textContent=\'' + guideByLang.btnCopied + '\'">' + guideByLang.btnCopy + '</button>' : '') +
        '<button type="button" class="' + ((isAndroidGuide || isIosGuide) ? 'ghost' : 'primary') + '" onclick="OcaStudentPortal.closePwaGuide()">' + guideByLang.btnOk + '</button>' +
      '</div>';
  }

  async function installPwa() {
    const ua = (navigator && navigator.userAgent) || '';
    const isAndroid = /android/i.test(ua);
    const isInAppWebView = isAndroid && /line\/|fban|fbav|instagram|micromessenger|\bwv\b/i.test(ua);
    const isIos = isIosNonStandalone();
    const promptEvt = global.__ocaStudentDeferredPrompt || _deferredPwaPrompt;
    if (promptEvt && typeof promptEvt.prompt === 'function' && !isIos) {
      try {
        promptEvt.prompt();
        const choice = await promptEvt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          markPwaInstalled(true);
        }
      } catch (_) {}
      global.__ocaStudentDeferredPrompt = null;
      _deferredPwaPrompt = null;
      global.__ocaStudentWaitingInstall = false;
      return;
    }
    if (isInAppWebView && isRealAndroidDevice()) {
      try { global.location.href = 'intent://ocaacademy.github.io/OCA/student/#Intent;scheme=https;package=com.android.chrome;end'; } catch (_) {}
      setTimeout(() => {
        renderPwaGuideModal();
        document.getElementById('modalStudentPwaGuide')?.classList.remove('st-hidden');
      }, 1200);
      return;
    }
    renderPwaGuideModal();
    document.getElementById('modalStudentPwaGuide')?.classList.remove('st-hidden');
  }

  function closePwaGuide() { document.getElementById('modalStudentPwaGuide')?.classList.add('st-hidden'); }

  global.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    _deferredPwaPrompt = e;
    global.__ocaStudentDeferredPrompt = e;
    markPwaInstalled(false);
  });

  global.addEventListener('appinstalled', () => {
    _deferredPwaPrompt = null;
    global.__ocaStudentDeferredPrompt = null;
    global.__ocaStudentWaitingInstall = false;
    document.documentElement.classList.add('oca-standalone');
    markPwaInstalled(true);
    showToast(t('pwaInstalled'));
  });

  function pushStudentHistoryGuard(tag) {
    try {
      if (global.history && typeof global.history.pushState === 'function') {
        const cur = global.history.state;
        if (!cur || cur.ocaStudentGuard !== tag) {
          global.history.pushState({ ocaStudentGuard: tag, ts: Date.now() }, '', global.location.href);
        }
      }
    } catch (_) {}
  }

  global.addEventListener('popstate', () => {
    const crEl = document.getElementById('modalStudentCardReplace');
    if (crEl && crEl.style.display === 'flex') { crEl.style.display = 'none'; return; }
    const modalClosers = [
      ['modalStudentPwaGuide', closePwaGuide],
      ['modalStudentManual', closeStudentManual],
      ['modalStudentNoticeDetail', closeNoticeDetail],
      ['modalStudentReceiptDetail', closeReceiptDetail],
      ['modalStudentIdLookup', closeSidLookupModal],
      ['modalStudentNotif', closeNotifModal],
      ['modalStudentCartDrawer', closeCartDrawer],
      ['modalStudentTopupSlip', closeTopupSlipModal],
      ['modalHskProfileGuard', () => document.getElementById('modalHskProfileGuard')?.classList.add('st-hidden')],
      ['modalStudentCheckout', closeCheckout]
    ];
    for (const [id, fn] of modalClosers) {
      const el = document.getElementById(id);
      if (el && !el.classList.contains('st-hidden')) {
        fn();
        return;
      }
    }
    const sbEl = document.getElementById('stAppSidebar');
    if (sbEl && sbEl.classList.contains('open')) {
      toggleSidebar(false);
      return;
    }
    const extView = document.getElementById('viewExternalHsk');
    if (extView && !extView.classList.contains('st-hidden') && global.OcaExternalExam && typeof global.OcaExternalExam.closeExternalHskView === 'function') {
      global.OcaExternalExam.closeExternalHskView();
      return;
    }
    const regView = document.getElementById('viewStudentRegister');
    if (regView && !regView.classList.contains('st-hidden')) {
      backToLogin();
      return;
    }
    const appView = document.getElementById('viewStudentApp');
    if (appView && !appView.classList.contains('st-hidden')) {
      const activeBtn = document.querySelector('.st-tab-btn.active');
      const curTab = activeBtn ? activeBtn.dataset.tab : 'home';
      if (curTab && curTab !== 'home') {
        switchTab('home');
      }
    }
  });

  global.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const crEl = document.getElementById('modalStudentCardReplace');
    if (crEl && crEl.style.display === 'flex') { crEl.style.display = 'none'; return; }
    const modalClosers = [
      ['modalStudentPwaGuide', closePwaGuide],
      ['modalStudentManual', closeStudentManual],
      ['modalStudentNoticeDetail', closeNoticeDetail],
      ['modalStudentReceiptDetail', closeReceiptDetail],
      ['modalStudentNotif', closeNotifModal],
      ['modalStudentCartDrawer', closeCartDrawer],
      ['modalStudentTopupSlip', closeTopupSlipModal],
      ['modalHskProfileGuard', () => document.getElementById('modalHskProfileGuard')?.classList.add('st-hidden')]
    ];
    for (const [id, fn] of modalClosers) {
      const el = document.getElementById(id);
      if (el && !el.classList.contains('st-hidden')) {
        fn();
        break;
      }
    }
  });

  if (typeof global.addEventListener === 'function') {
    global.addEventListener('load', () => { syncPwaInstalledState(); });
  }

  function isStudentBusyInForm() {
    const sidEl = document.getElementById('inpLoginSid');
    const dobEl = document.getElementById('inpLoginSecret');
    const loginBtn = document.getElementById('btnStudentLoginSubmit');
    if ((sidEl && String(sidEl.value || '').trim()) || (dobEl && String(dobEl.value || '').trim()) || (loginBtn && loginBtn.disabled)) return true;
    const ae = document.activeElement;
    if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || '')) return true;
    if (_camStream) return true;
    const regView = document.getElementById('viewStudentRegister');
    if (regView && !regView.classList.contains('st-hidden')) return true;
    const extView = document.getElementById('viewExternalHsk');
    if (extView && !extView.classList.contains('st-hidden')) return true;
    const crOpen = document.getElementById('modalStudentCardReplace');
    if (crOpen && crOpen.style.display === 'flex') return true;
    const busyModals = ['modalStudentCheckout', 'modalStudentIdLookup', 'modalRegSuccessSid', 'modalStudentTopupSlip', 'modalHskProfileGuard', 'modalStudentReceiptDetail'];
    return busyModals.some(id => {
      const el = document.getElementById(id);
      return el && !el.classList.contains('st-hidden');
    });
  }

  function showStudentPwaUpdateBanner(waitingWorker) {
    if (!waitingWorker) return;
    const activateNow = () => {
      global._ocaStudentDeferredAutoReload = false;
      const lang = String(_currentLang || 'th').toLowerCase();
      const msg = lang === 'en' ? 'Auto-updating to latest version...' : (lang === 'zh' ? '正在自动更新到最新版本...' : 'กำลังอัปเดตเวอร์ชันใหม่อัตโนมัติ...');
      let bar = document.getElementById('ocaStudentPwaUpdateBanner');
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'ocaStudentPwaUpdateBanner';
        bar.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:99999;pointer-events:none;background:#022C22;color:#FFFFFF;border:1px solid #D4AF37;border-radius:12px;padding:10px 14px;display:flex;align-items:center;gap:12px;box-shadow:0 10px 28px rgba(0,0,0,0.35);font-size:13px;font-weight:600;max-width:calc(100vw - 32px);';
        document.body.appendChild(bar);
      }
      bar.innerHTML = `<span>${msg}</span>`;
      setTimeout(() => {
        try { waitingWorker.postMessage({ type: 'SKIP_WAITING' }); } catch (_) {}
      }, 600);
      setTimeout(() => {
        try {
          if (isStudentBusyInForm()) return;
          const lastTs = Number(sessionStorage.getItem('oca_student_sw_last_reload_ts') || 0);
          if (!global._ocaStudentSwReloaded && (Date.now() - lastTs) >= 300000) {
            global._ocaStudentSwReloaded = true;
            saveStudentUpdateHandoff();
            sessionStorage.setItem('oca_student_sw_last_reload_ts', String(Date.now()));
            sessionStorage.setItem('oca_student_just_updated', '1');
            global.location.reload();
            return;
          }
        } catch (_) {}
        document.getElementById('ocaStudentPwaUpdateBanner')?.remove();
      }, 3000);
    };
    if (!isStudentBusyInForm()) {
      activateNow();
      return;
    }
    global._ocaStudentDeferredAutoReload = true;
    if (!document.getElementById('ocaStudentPwaUpdateBanner')) {
      const lang = String(_currentLang || 'th').toLowerCase();
      const msg = lang === 'en' ? 'Update ready — will auto-refresh when idle' : (lang === 'zh' ? '新版本已就绪 — 空闲时将自动更新' : 'มีเวอร์ชันใหม่ — จะอัปเดตอัตโนมัติเมื่อทำรายการเสร็จ');
      const bar = document.createElement('div');
      bar.id = 'ocaStudentPwaUpdateBanner';
      bar.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:99999;pointer-events:none;background:#022C22;color:#FFFFFF;border:1px solid #D4AF37;border-radius:12px;padding:10px 14px;display:flex;align-items:center;gap:12px;box-shadow:0 10px 28px rgba(0,0,0,0.35);font-size:13px;font-weight:600;max-width:calc(100vw - 32px);';
      bar.innerHTML = `<span>${msg}</span>`;
      document.body.appendChild(bar);
      setTimeout(() => { if (bar && bar.parentNode) bar.remove(); }, 3000);
    }
    if (global._ocaStudentPwaDeferTimer) clearInterval(global._ocaStudentPwaDeferTimer);
    global._ocaStudentPwaDeferTimer = setInterval(() => {
      if (!global._ocaStudentDeferredAutoReload) { clearInterval(global._ocaStudentPwaDeferTimer); global._ocaStudentPwaDeferTimer = null; return; }
      if (!isStudentBusyInForm()) {
        clearInterval(global._ocaStudentPwaDeferTimer);
        global._ocaStudentPwaDeferTimer = null;
        activateNow();
      }
    }, 3000);
  }

  let _lastOnlineSyncTs = 0;
  let _lastVisibilitySyncTs = 0;

  function ensureOnlineOrToast() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const lang = String(_currentLang || 'th').toLowerCase();
      const msg = lang === 'en' ? 'You are offline — please check your internet connection' : (lang === 'zh' ? '当前处于离线状态 — 请检查网络连接' : 'ขณะนี้ไม่มีการเชื่อมต่ออินเทอร์เน็ต กรุณาตรวจสอบสัญญาณแล้วลองใหม่');
      showToast(msg);
      syncStudentOfflineBar();
      return false;
    }
    return true;
  }

  function syncStudentOfflineBar() {
    const isOff = (typeof navigator !== 'undefined' && navigator.onLine === false);
    let bar = document.getElementById('ocaStudentOfflineBar');
    if (!isOff) { if (bar) bar.remove(); return; }
    if (bar) return;
    const lang = String(_currentLang || 'th').toLowerCase();
    const msg = lang === 'en' ? 'You are offline — please check your internet connection' : (lang === 'zh' ? '当前处于离线状态 — 请检查网络连接' : 'ขาดการเชื่อมต่ออินเทอร์เน็ต — กรุณาตรวจสอบเน็ต');
    const retryTxt = lang === 'en' ? 'Retry' : (lang === 'zh' ? '重试' : 'ลองใหม่');
    const mobBottom = (global.innerWidth < 900 && document.body && document.body.classList.contains('oca-app-logged-in')) ? 'calc(82px + env(safe-area-inset-bottom, 0px))' : '16px';
    bar = document.createElement('div');
    bar.id = 'ocaStudentOfflineBar';
    bar.style.cssText = `position:fixed;bottom:${mobBottom};left:16px;z-index:99998;background:#7F1D1D;color:#FFFFFF;border:1px solid #FCA5A5;border-radius:12px;padding:10px 14px;display:flex;align-items:center;gap:10px;box-shadow:0 10px 28px rgba(0,0,0,0.35);font-size:13px;font-weight:600;max-width:calc(100vw - 32px);`;
    bar.innerHTML = `<span>${msg}</span><button type="button" id="btnStudentOfflineRetry" style="background:#FFFFFF;color:#7F1D1D;border:none;border-radius:8px;padding:5px 10px;font-weight:700;cursor:pointer;white-space:nowrap;">${retryTxt}</button>`;
    document.body.appendChild(bar);
    document.getElementById('btnStudentOfflineRetry')?.addEventListener('click', () => { syncStudentOfflineBar(); });
  }

  global.addEventListener('offline', syncStudentOfflineBar);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!_sb || !_student) return;
      if (document.hidden) {
        const ch = global._activeStudentNotifChannel;
        if (ch && typeof _sb.removeChannel === 'function') {
          try { _sb.removeChannel(ch); } catch (_) {}
        }
        global._activeStudentNotifChannel = null;
        _activeStudentNotifSid = '';
      } else if (_student) {
        subscribeStudentNotifications(true);
        const nowVis = Date.now();
        if ((nowVis - _lastVisibilitySyncTs) > 5000) {
          _lastVisibilitySyncTs = nowVis;
          _feeConfigSwr.ts = 0;
          _appConfigSwr.ts = 0;
          scheduleRealtimeRefresh(true);
          loadNoticeBoard().catch(() => {});
        }
      }
    });
  }
  global.addEventListener('online', () => {
    syncStudentOfflineBar();
    const now = Date.now();
    if (_student && (now - _lastOnlineSyncTs) > 5000) {
      _lastOnlineSyncTs = now;
      const lang = String(_currentLang || 'th').toLowerCase();
      const msg = lang === 'en' ? 'Back online — refreshing data...' : (lang === 'zh' ? '网络已恢复，正在刷新数据...' : 'กลับมาออนไลน์แล้ว กำลังอัปเดตข้อมูล...');
      showToast(msg);
      loadStudentAppData(true).catch(() => {});
    }
  });

  if ('serviceWorker' in navigator) {
    global.addEventListener('load', () => {
      syncStudentOfflineBar();
      const inStudentDir = /\/student(\/|$)/i.test(global.location.pathname || '');
      const swPath = inStudentDir ? new URL('./sw.js', global.location.href).href : './sw.js';
      const swOpts = inStudentDir
        ? { scope: new URL('./', global.location.href).href, updateViaCache: 'none' }
        : { updateViaCache: 'none' };
      const hadStudentSwController = Boolean(navigator.serviceWorker.controller);
      let _studentSwRefreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadStudentSwController || _studentSwRefreshing) return;
        try {
          const lastTs = Number(sessionStorage.getItem('oca_student_sw_last_reload_ts') || 0);
          if ((Date.now() - lastTs) < 300000) {
            document.getElementById('ocaStudentPwaUpdateBanner')?.remove();
            return;
          }
        } catch (_) {}
        const triggerStudentSafeReload = () => {
          if (_studentSwRefreshing) return;
          _studentSwRefreshing = true;
          try {
            saveStudentUpdateHandoff();
            sessionStorage.setItem('oca_student_sw_last_reload_ts', String(Date.now()));
            sessionStorage.setItem('oca_student_just_updated', '1');
          } catch (_) {}
          setTimeout(() => { global.location.reload(); }, 600);
        };
        if (!isStudentBusyInForm()) {
          triggerStudentSafeReload();
        } else if (!global._ocaStudentPendingSwReload) {
          global._ocaStudentPendingSwReload = true;
          const waitTimer = setInterval(() => {
            if (!isStudentBusyInForm()) {
              clearInterval(waitTimer);
              triggerStudentSafeReload();
            }
          }, 2500);
        }
      });
      navigator.serviceWorker.register(swPath, swOpts).then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          showStudentPwaUpdateBanner(reg.waiting);
        }
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              showStudentPwaUpdateBanner(nw);
            }
          });
        });
        let lastStuSwUpdateCheckTs = Date.now();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && (Date.now() - lastStuSwUpdateCheckTs) >= 120000) {
            lastStuSwUpdateCheckTs = Date.now();
            reg.update().catch(() => {});
          }
        });
        setInterval(() => { reg.update().catch(() => {}); }, 15 * 60 * 1000);
      }).catch(() => {});
    });
  }

  function syncThemeIcons() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    document.querySelectorAll('.st-theme-icon').forEach((ic) => {
      ic.className = (isDark ? 'fa-solid fa-sun' : 'fa-solid fa-moon') + ' st-theme-icon';
    });
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('oca_student_theme', next); } catch (_) {}
    syncThemeIcons();
  }

  async function downloadElAsPng(el, filename) {
    if (!el || typeof global.html2canvas !== 'function') {
      showToast(t('imgGenNotReady'));
      return;
    }
    try {
      const canvas = await global.html2canvas(el, { useCORS: true, scale: 2, backgroundColor: null });
      const link = document.createElement('a');
      link.download = filename;
      link.href = canvas.toDataURL('image/png');
      link.click();
      showToast(t('imgSaveSuccess'));
    } catch (err) {
      showToast(`${t('imgSaveFail')} ${err.message || err}`);
    }
  }

  function downloadCardPng() {
    const face = document.querySelector(_isCardFlipped ? '.oca-id-face-back' : '.oca-id-face-front');
    const sid = (_student && _student.student_id) ? _student.student_id : 'student';
    if (!face) return;
    if (_isCardFlipped) {
      const prevT = face.style.transform;
      const prevBf = face.style.backfaceVisibility;
      face.style.transform = 'none';
      face.style.backfaceVisibility = 'visible';
      Promise.resolve(downloadElAsPng(face, `oca-student-card-${sid}-back.png`)).finally(() => {
        face.style.transform = prevT;
        face.style.backfaceVisibility = prevBf;
      });
      return;
    }
    downloadElAsPng(face, `oca-student-card-${sid}.png`);
  }

  function downloadReceiptPng() {
    const area = document.getElementById('boxReceiptCaptureArea');
    const title = (document.getElementById('lblRcDetailTitle')?.textContent || 'receipt').replace(/[^0-9A-Za-z_-]/g, '');
    downloadElAsPng(area, `oca-receipt-${title}.png`);
  }

  function printReceiptA5() {
    let stEl = document.getElementById('dynamicStudentReceiptA5Style');
    if (stEl) stEl.remove();
    stEl = document.createElement('style');
    stEl.id = 'dynamicStudentReceiptA5Style';
    stEl.textContent = '@page { size: A5 portrait !important; margin: 5mm !important; }';
    document.head.appendChild(stEl);
    document.body.classList.add('printing-student-receipt-a5');
    let fallbackTimer = null;
    const cleanup = () => {
      if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
      document.body.classList.remove('printing-student-receipt-a5');
      const cur = document.getElementById('dynamicStudentReceiptA5Style');
      if (cur) cur.remove();
      global.removeEventListener('afterprint', cleanup);
    };
    global.addEventListener('afterprint', cleanup, { once: true });
    fallbackTimer = setTimeout(cleanup, 15000);
    global.print();
  }

  const STUDENT_MANUAL_STEPS = {
    th: [
      { n: 1, title: 'เข้าสู่ระบบครั้งแรก / ลืมรหัส น.ศ. / นักศึกษาใหม่', items: ['นักศึกษาเก่ากรอกรหัสนักศึกษา 7 หลัก และวันเดือนปีเกิด 8 หลัก (เช่น 15052540)', 'นักศึกษาเก่าที่ยังไม่มีวันเกิดในระบบ ให้กรอก 123456 เพื่อเข้าแล้วไปตั้งวันเกิดจริงในหน้าประวัติส่วนตัว', 'นักศึกษาใหม่กดปุ่ม "ลงทะเบียนใหม่ (นักศึกษาใหม่)" หน้าเข้าสู่ระบบ (เปิด-ปิดแยกตามช่วงเวลา 5 เทอม ตัดรอบเที่ยงคืน 00:00 น.)', 'ผู้สมัครสอบ HSK/YCT บุคคลภายนอกและนักศึกษาใหม่เลือกเปลี่ยนภาษา 3 ภาษา (ไทย / จีน / อังกฤษ) จากแถบปุ่มรูปธงชาติที่ลอยค้างด้านบนตลอดเวลาขณะเลื่อนกรอกฟอร์ม สลับไปแท็บ "ตรวจสอบสถานะ / ส่งสลิปใหม่" เพื่อติดตามผลหรือแนบสลิปใหม่ได้ตลอดเวลา และวันที่สอบแสดงเป็นปี ค.ศ.', 'หากจำรหัสนักศึกษาไม่ได้ ให้กดปุ่ม "ตรวจสอบรหัสนักศึกษา" บนหน้าเข้าสู่ระบบ'], tip: 'ระบบจะคงสถานะเข้าสู่ระบบไว้จนกว่าจะกดออกจากระบบด้วยตนเอง สามารถสลับโหมดสว่าง/โหมดมืด และติดตั้งเป็นแอปบนหน้าจอโฮม (PWA) ได้ทันที' },
      { n: 2, title: 'กรอกประวัติส่วนตัว & อัปโหลดสำเนาบัตรและรูปโปรไฟล์', items: ['ไปที่เมนู "ประวัติส่วนตัว & รูปโปรไฟล์"', 'ตรวจสอบชื่อ-สกุล (ภาษาอังกฤษแปลงเป็นตัวพิมพ์ใหญ่อัตโนมัติ) เลขบัตรประชาชน 13 หลักจริง (รองรับเลขไทยและบัตรขึ้นต้น 0) หรือพาสปอร์ต วันเกิด สัญชาติ อีเมล LINE ID เบอร์โทรศัพท์ ระยะเวลาที่เรียนภาษาจีน ที่อยู่จัดส่ง และข้อมูลติดต่อฉุกเฉินให้ครบทั้ง 11 รายการก่อนสมัครสอบ HSK/YCT', 'แนบสำเนาบัตรประชาชน / พาสปอร์ต (มีระบบตรวจสอบความคมชัดและสัดส่วนภาพเพื่อป้องกันรูปไม่ถูกต้อง; บันทึกแล้วดูภาพตัวอย่างขยายได้ตลอด) และอัปโหลดรูปหน้าตรงพื้นหลังเรียบ / สีขาว / สีฟ้า เพื่อออกบัตรแข็ง CR-80 และบัตรเข้าห้องสอบ'], tip: 'ระบบบันทึกแบบร่างในเครื่องให้อัตโนมัติเมื่อสลับแอปไปถ่ายรูปหรือสแกนโอนเงิน และจะล้างออกทันทีหลังยืนยันสมัครสำเร็จ' },
      { n: 3, title: 'ลงทะเบียนและแนบสลิป ต่อคอร์ส & ซื้อตำราเรียน', items: ['ไปที่เมนู "ลงทะเบียนและแนบสลิป" หรือกดการ์ด "ก้าวถัดไปแนะนำ" บนหน้าหลัก (ทั้ง 2 จุดแสดงป้ายเทอมล่าสุดของคอร์สเดิม; รอบสอบ HSK/YCT อยู่ใต้หมวด "สอบวัดความรู้ภาษาจีน"; หากเป็นหมวดตำรา ปุ่มจะแสดงว่า "ซื้อตำราเรียน"; ระบบเปิด-ปิดรับสมัครแยกนักศึกษาเก่าและนักศึกษาใหม่ครบ 5 เทอม ตัดรอบเที่ยงคืน 00:00 น.)', 'เลือกรอบเวลาเรียนและกลุ่มเรียน (หากคอร์สมีมากกว่า 1 กลุ่มจะมีตัวเลือก "กลุ่มอื่นๆ" ให้เลือก และจะยังไม่แสดงเลขห้องเรียนตอนสมัครจนกว่าเจ้าหน้าที่จะจัดห้องหลังปิดรับสมัคร)', 'หากเลือกจัดส่งพัสดุ สามารถแก้ไขและกดปุ่ม "บันทึกที่อยู่นี้" ได้ทันทีในหน้าชำระเงินก่อนส่งสลิป', 'สแกน QR ชำระเงินหรือคัดลอกเลขบัญชีตามยอดสุทธิ (นักศึกษาใหม่มีค่าแรกเข้าและยกเว้นค่าปรับล่าช้า ส่วนคอร์สดนตรีจีนยกเว้นค่าปรับล่าช้า) แนบภาพสลิปโอนเงินต้นฉบับที่มี QR Code ชัดเจนแล้วกดยืนยันส่งใบสมัคร'], tip: 'ทั้งระบบนักศึกษาและสมัครสอบ HSK/YCT บุคคลภายนอกใช้เกณฑ์เข้มงวดเดียวกัน: ปฏิเสธอัตโนมัติหากใช้รูปอื่นที่ไม่มี QR สลิปธนาคาร, QR จ่ายเงินแทนสลิป, สลิปหมดอายุ หรือใช้สลิปซ้ำข้ามระบบ' },
      { n: 4, title: 'กรณีสลิปถูกปฏิเสธหรือโอนขาด', items: ['สังเกตแถบแจ้งเตือนสีแดงบนหน้าหลักหรือกระดิ่งแจ้งเตือน อ่านเหตุผลจากเจ้าหน้าที่', 'กดปุ่มส่งสลิปใหม่ แนบสลิปที่ถูกต้องแล้วยืนยันส่งอีกครั้ง (กรณีโอนขาด สามารถส่งสลิปโอนเพิ่มได้)', 'สถานะจะเปลี่ยนกลับเป็น "รอตรวจสลิป" เพื่อรอเจ้าหน้าที่อนุมัติ'], tip: 'หากพบปัญหาการโอนเงิน ติดต่อ LINE @ocaacademy หรือโทร 02-216-2826' },
      { n: 5, title: 'บัตรนักศึกษาดิจิทัล & สถานะบัตรจริง', items: ['ไปที่เมนู "บัตรนักศึกษา" เพื่อดูหน้า-หลังบัตรและกดบันทึกรูป PNG', 'ตรวจสอบป้ายสถานะบัตรจริง (รอจัดทำ / พร้อมรับที่สถาบัน / ผูกบัตร RFID แล้ว)'], tip: 'บัตรนักศึกษาจะไม่แสดงเลขบัตรประชาชน 13 หลักตามมาตรฐาน PDPA' },
      { n: 6, title: 'ตรวจสอบประวัตินักศึกษา ใบเสร็จ (PNG / พิมพ์ A5) และพัสดุ', items: ['เมนู "ตรวจสอบประวัตินักศึกษา" แสดงเทอมการศึกษา (เช่น เทอม 5/2569) วันที่ลงทะเบียนเรียน รอบเวลา ป้ายกลุ่มเรียน อาจารย์ผู้สอน และเลขห้องเรียนที่เจ้าหน้าที่กำหนดหลังปิดรับสมัคร โดยอัปเดตอัตโนมัติแบบเรียลไทม์เมื่อเจ้าหน้าที่จัดห้องหรือเปลี่ยนอาจารย์ผู้สอน (หากยังไม่ได้จัดห้องจะแสดง "รอเจ้าหน้าที่จัดห้องเรียน" และหากเป็นเทอมก่อนหน้าจะแสดงป้าย "ภาคเรียนล่าสุดที่ผ่านมา")', 'หากอยู่ในสถานะดรอปเรียน ระบบจะแสดงแถบแจ้งเตือนสีแดงชัดเจนทั้งหน้าหลักและหน้าประวัตินักศึกษา', 'เมนู "การเงิน & พัสดุ" แสดงรายละเอียดรอบเวลา กลุ่ม อาจารย์ และวิธีรับตำราบนการ์ดสลิปที่รอตรวจ พร้อมเปิดดูใบเสร็จเพื่อบันทึกรูป PNG หรือกด "พิมพ์ใบเสร็จ (A5)" ได้ทันที และสแกน QR บนใบเสร็จที่สถาบันเพื่อรับตำราเรียนได้ 1 ครั้ง (One-Time Claim)'], tip: 'เมื่อเจ้าหน้าที่อัปเดตสถานะจัดส่งพัสดุ ห้องเรียน อาจารย์ผู้สอน หรือการตั้งค่ารับสมัคร ระบบจะอัปเดตหน้าจอให้อัตโนมัติทันที' },
      { n: 7, title: 'ความหมายป้ายแจ้งเตือนบนเมนูซ้าย & การแจ้งเตือนมือถือ', items: ['การเงิน & พัสดุ: ป้ายแดง (!) หมายถึงสลิปถูกปฏิเสธหรือยอดไม่ครบต้องส่งใหม่; ป้ายสีส้มแสดงจำนวนรายการรอตรวจหรือรอรับตำรา', 'ประวัติส่วนตัว & รูปโปรไฟล์: ป้ายสีส้มแสดงจำนวนข้อมูลสำคัญที่ยังกรอกไม่ครบ (หายอัตโนมัติเมื่อบันทึกครบ)', 'บัตรนักศึกษา: ป้ายสีเขียว (OK) หมายถึงบัตรแข็งพิมพ์เสร็จพร้อมรับที่สถาบัน; ป้ายสีส้ม (!) หมายถึงยังไม่ได้อัปโหลดรูปถ่ายทำบัตร', 'แจ้งเตือนมือถือ (Push): รองรับเปิดรับแจ้งเตือนพร้อมกันได้สูงสุด 3 อุปกรณ์ต่อบัญชี (มือถือ/แท็บเล็ต/คอมพิวเตอร์) ตัดการเชื่อมต่ออัตโนมัติเฉพาะเครื่องเมื่อออกจากระบบ (iPhone/iPad ต้องเพิ่มแอปลงหน้าจอโฮมก่อน)'], tip: 'ป้ายจะอัปเดตอัตโนมัติและล้างค่าทันทีเมื่อออกจากระบบ' }
    ],
    en: [
      { n: 1, title: 'First Login, New Student Registration & ID Lookup', items: ['Returning students enter their 7-digit Student ID and 8-digit B.E. birth date (e.g. 15052540).', 'Legacy students without a birth date may enter 123456 once, then set their real birth date in Profile.', 'New students click "New Registration" on the login screen (controlled separately across 5 terms with 00:00 midnight cutoffs).', 'External HSK/YCT and New Student applicants can switch languages (Thai / Chinese / English) anytime from the sticky 3-flag header while scrolling down the form, switch to the "Check Status / Resubmit Slip" tab to track approval or re-upload a rejected slip, and view all exam dates in C.E.', 'Use "Check Student ID" on the login screen if you forgot your ID.'], tip: 'Your session stays signed in until you manually sign out. You can toggle Light/Dark mode and install the portal as a Home Screen app (PWA).' },
      { n: 2, title: 'Complete 11-Field Profile, ID Copy & Photo', items: ['Open "Profile & Photo" in the menu.', 'Verify your name (English converts to UPPERCASE automatically), real 13-digit Thai Citizen ID (Thai digits & 0-prefix IDs supported) or Passport No., birth date, nationality, email, LINE ID, phone, Chinese study duration, shipping address, and emergency contact (all 11 items are required before HSK/YCT exam registration).', 'Attach your National ID / Passport copy (verified for resolution, aspect ratio, and image quality; saved previews support hover/click zoom) and a clear portrait photo for your physical CR-80 ID card and exam ticket.'], tip: 'Drafts and attached photos stay saved locally when switching apps and clear automatically after submission.' },
      { n: 3, title: 'Register & Slip, Pathway Renewal & Buy Textbooks', items: ['Go to "Register & Slip" or tap your recommended pathway card on Home (both display the latest term badge of your previous course; HSK/YCT exam rounds are under "Proficiency Exam"; textbook buttons read "Buy Textbook"; returning and new student windows follow 5-term schedules with 00:00 midnight cutoffs).', 'Choose your schedule and class group ("Other Group" appears only when a course has more than 1 group; classroom numbers stay hidden until staff assigns rooms after registration closes).', 'When selecting parcel delivery, edit and click "Save Address" directly on the checkout screen before uploading your slip.', 'Scan the QR code or copy the bank account number (new students pay the registration fee with no late penalty; Chinese Music courses are exempt from late penalties) and upload a clear original bank transfer slip.'], tip: 'Both Student Portal and External HSK/YCT enforce strict slip verification: non-slip images, PromptPay receive QRs, expired slips, and cross-portal duplicate slips are blocked automatically.' },
      { n: 4, title: 'Resubmitting a Rejected or Shortfall Slip', items: ['Read the rejection notice banner on Home or in the notification bell.', 'Re-upload a valid slip (or top-up slip if underpaid) and submit again.', 'Your status automatically returns to "Pending Verification" for staff review.'], tip: 'For payment assistance, contact LINE @ocaacademy or call 02-216-2826.' },
      { n: 5, title: 'Digital ID Card & Physical Card Status', items: ['Open "Student Card" to view front/back or save as PNG.', 'Check your physical card badge (Preparing / Ready for Pickup / RFID Linked).'], tip: 'For PDPA privacy, citizen ID numbers are never printed on student cards.' },
      { n: 6, title: 'Academic History, Receipts (PNG / Print A5) & Shipping', items: ['View normalized academic term (e.g. Term 5/2569), registration date, schedules, class group badges, instructor, and staff-assigned classroom numbers — updated automatically in real time when staff assigns rooms or changes instructors (previous terms are labeled "Recent Past Term").', 'If dropped/paused, a clear red banner appears on Home and Academic History.', 'In "Finance & Shipping", pending slip cards display schedule, group, instructor, and delivery method; open any digital receipt copy (reference only — official receipts are issued on Dot-Matrix paper at OCA) to save as PNG or print A5, and show the QR code at OCA for one-time textbook pickup.'], tip: 'Your screen refreshes automatically whenever staff updates rooms, instructors, shipping status, or central enrollment settings.' },
      { n: 7, title: 'Sidebar Action Badges & Mobile Push Alerts', items: ['Finance & Shipping: Red ! means a slip was rejected or shortfall needs top-up; Amber number counts pending slips or unclaimed textbooks.', 'Profile & Photo: Amber number shows how many required fields are still missing (disappears once saved).', 'Student ID Card: Green OK means your physical card is ready for pickup; Amber ! means your portrait photo is still missing.', 'Mobile Push Alerts: Up to 3 devices per account stay connected simultaneously (phone, tablet, computer), auto-unlinking only the current device on logout (on iPhone/iPad, add the app to Home Screen first).'], tip: 'All badges update automatically and clear on sign-out.' }
    ],
    zh: [
      { n: 1, title: '首次登录、新生注册与查询学号', items: ['老生输入 7 位学号及 8 位佛历出生日期（如 15052540）。', '尚未登记生日的老学员可先输入 123456 登录，随后在个人资料中补全真实生日。', '新生点击登录页“新生注册”按钮（按 5 学期独立开放，统一于 00:00 零点截止）。', '校外 HSK/YCT 报考者与新生均可随时点击置顶栏的三面国旗切换泰语 / 中文 / 英语（下拉填写表单时保持可见），切至“查询状态 / 重传凭证”标签页查看进度或重传凭证，所有考试日期统一以公历显示。', '忘记学号时，请点击登录页的“查询学号”按钮。'], tip: '系统将保持登录状态直至您手动退出登录。支持随时切换浅色/深色模式，并可添加到手机主屏幕作为 PWA 应用使用。' },
      { n: 2, title: '完善 11 项个人资料、身份证复印件与证件照', items: ['进入“个人资料与头像”菜单。', '核对姓名（英文自动转大写）、真实13位身份证号（支持泰文数字与0开头证件）或护照号、出生日期、国籍、邮箱、LINE ID、电话、中文学习时长、收件地址及紧急联系人（报考 HSK/YCT 前须补齐全部 11 项）。', '上传身份证或护照复印件（自动校验分辨率、比例与清晰度，保存后支持悬停或点击放大预览）以及清晰的正面证件照用于制作实体学生证及准考证。'], tip: '切换应用扫码支付或拍照时，本机自动保存填写草稿与已选图片，确认提交后自动清除。' },
      { n: 3, title: '选课报名与上传凭证、续报路径与购买教材', items: ['进入“选课报名与上传凭证”或点击首页“推荐下一步课程”卡片（两处均显示上一课程最近学期标签；考试场次归类在“汉语水平测试”下；教材分类按钮显示“购买教材”；新老生窗口按 5 学期独立管理并统一于 00:00 零点截止）。', '选择上课时间与班组（仅当课程超过 1 个班组时才显示“其他班组”；报名阶段不显示教室号，待截止后由教务统一分配显示）。', '选择邮寄教材时，可在结算页面直接修改并点击“保存地址”。', '扫码转账或复制收款账号（新生收取入学费并免除逾期滞纳金；中国乐器课程免除滞纳金），上传清晰的银行转账水单原图提交审核。'], tip: '学员端与校外 HSK/YCT 统一执行严格校验：自动拦截非水单图片、收款二维码、过期水单及跨端重复使用的转账水单。' },
      { n: 4, title: '凭证被退回或少转补款', items: ['查看首页红色提示横幅或通知铃铛中的退回原因。', '重新上传正确的转账凭证（如少转可补传水单）并再次提交。', '状态会自动恢复为“等待审核”，由财务人员重新核验。'], tip: '如有疑问请联系 LINE @ocaacademy 或致电 02-216-2826。' },
      { n: 5, title: '电子学生证与实体卡进度', items: ['进入“学生证”可正反面翻转查看并保存 PNG 图片。', '实时查看实体卡状态（制作中 / 待领取 / 已绑定 RFID）。'], tip: '依据 PDPA 法规，学生证绝不印制身份证号码。' },
      { n: 6, title: '查看学籍与课表记录、收据（PNG / A5 打印）与物流', items: ['在“查看学籍与课表记录”查看规范化的学期（如 第 5 学期 / 2569）、报名日期、上课时间、班组、教师及教室号，教务调整教室或教师后系统会实时自动更新（往期学期会标注“最近已完成学期”）。', '若处于休学状态，首页与学籍页会显示红色提示横幅。', '在“财务与物流”中，待审核凭证卡片会显示所选时间、班组、教师与领取方式；打开收据可保存图片或点击打印收据，凭二维码可一次性领取教材。'], tip: '教务人员更新教室、教师、寄送状态或中心设置后，页面会自动实时同步。' },
      { n: 7, title: '侧边栏提醒角标说明', items: ['财务与物流：红色感叹号表示凭证被驳回或金额不足需补缴；黄色数字表示待审核或待领取教材数量。', '个人资料与照片：黄色数字表示尚未填写的必填项数量（保存齐全后自动消失）。', '学生证：绿色标识表示实体卡已制作完成可到校领取；黄色感叹号表示尚未上传证件照。', '手机推送提醒：每个账号最多支持 3 台设备同时接收通知（手机、平板、电脑互不覆盖），退出登录时自动解除当前设备推送绑定（苹果手机请先添加到主屏幕）。'], tip: '角标随状态实时更新，退出登录时自动清空。' }
    ]
  };

  function renderStudentManualContent(lang) {
    const body = document.getElementById('boxStudentManualBody');
    if (!body) return;
    const steps = STUDENT_MANUAL_STEPS[lang] || STUDENT_MANUAL_STEPS.th;
    body.innerHTML = steps.map((st) => (
      `<div class="st-manual-step-card">
        <div class="st-manual-step-head"><span class="st-manual-step-num">${st.n}</span><span>${esc(st.title)}</span></div>
        <ol class="st-manual-step-list">${st.items.map((it) => `<li>${esc(it)}</li>`).join('')}</ol>
        ${st.tip ? `<div class="st-manual-tip"><i class="fa-solid fa-lightbulb" style="color:#B45309;margin-right:5px;"></i>${esc(st.tip)}</div>` : ''}
      </div>`
    )).join('');
  }

  function openStudentManual() {
    renderStudentManualContent(_currentLang || 'th');
    document.getElementById('modalStudentManual')?.classList.remove('st-hidden');
  }

  function closeStudentManual() {
    document.getElementById('modalStudentManual')?.classList.add('st-hidden');
  }

  function bootStudentPortal() {
    const isRedirectingHtml = /^https?:$/i.test(global.location.protocol) && /\/student\.html$/i.test(global.location.pathname || '');
    if (isRedirectingHtml) {
      global.__ocaStudentBooted = true;
      try { global.location.replace('./student/' + (global.location.search || '') + (global.location.hash || '')); } catch (_) {}
      return;
    }
    try {
      if (global.OcaWatchdog && typeof global.OcaWatchdog.installRuntimeErrorTelemetry === 'function') {
        global.OcaWatchdog.installRuntimeErrorTelemetry(() => _sb, 'StudentPortal');
      }
      syncThemeIcons();
      initRealtimeI18nObserver();
      initIdleMonitor();
      setLang(_currentLang);
      loadNoticeBoard();
      if (_sb && global.OcaNoticeBoard && typeof global.OcaNoticeBoard.subscribeStudentNotices === 'function') {
        global.OcaNoticeBoard.subscribeStudentNotices(_sb, async () => {
          await loadNoticeBoard();
        });
      }
      const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      if (saved && saved.student && saved.student.student_id) {
        _student = saved.student;
        _needsDobSetup = Boolean(saved.needsDobSetup);
        const urlTab = new URLSearchParams(global.location.search || '').get('tab');
        const savedTab = sessionStorage.getItem(ACTIVE_TAB_KEY) || '';
        const tabParam = urlTab || savedTab || 'home';
        const bootSid = String(_student.student_id || '').trim();
        showOnlyView('viewStudentApp');
        renderHeaderAndProfile();
        switchTab(tabParam);
        hydrateStudentJwtSession().catch(() => {}).finally(() => {
          if (!_student || String(_student.student_id || '').trim() !== bootSid) return;
          enterApp(tabParam).catch((err) => {
            console.error('[boot enterApp]', err);
            const _isAuthErr = Boolean(err && /401|403|invalid|unauth/i.test(String(err.message || err)));
            if (!_isAuthErr) { try { showToast(t('toastOfflineCached')); } catch (_) {} return; }
            if (!_student || String(_student.student_id || '').trim() !== bootSid) return;
            try { sessionStorage.removeItem(SESSION_KEY); } catch (_) {}
            showOnlyView('viewStudentAuth');
          });
        });
      } else {
        const preView = sessionStorage.getItem(PREAUTH_VIEW_KEY);
        if (preView === 'register') openRegisterView();
        else if (preView === 'auth') showOnlyView('viewStudentAuth');
        else document.documentElement.classList.remove('oca-skip-welcome');
        hydrateRememberedLoginFields();
        const guestBtns = [document.getElementById('btnGuestEnablePush'), document.getElementById('btnWelcomeGuestPush')].filter(Boolean);
        const apkBridge = getAndroidBridge();
        if (apkBridge) {
          const apkHasPerm = typeof apkBridge.hasNotificationPermission === 'function' && apkBridge.hasNotificationPermission();
          guestBtns.forEach(b => b.classList.toggle('st-hidden', Boolean(apkHasPerm)));
        } else if (typeof Notification !== 'undefined' && 'serviceWorker' in navigator) {
          if (Notification.permission === 'granted') {
            guestBtns.forEach(b => b.classList.add('st-hidden'));
            registerGuestPushSubscription(false).catch(() => {});
          } else {
            guestBtns.forEach(b => b.classList.remove('st-hidden'));
          }
        }
      }
      maybeAutoPromptStudentNotif(false);
      global.__ocaStudentBooted = true;
    } catch (bootErr) {
      console.error('[bootStudentPortal]', bootErr);
      document.documentElement.classList.remove('oca-skip-welcome', 'oca-boot-auth', 'oca-boot-register', 'oca-boot-app');
      try { showOnlyView('viewStudentAuth'); } catch (_) {}
    } finally {
      document.documentElement.classList.remove('oca-boot-auth', 'oca-boot-register', 'oca-boot-app');
    }
    try {
      if (sessionStorage.getItem('oca_student_just_updated') === '1') {
        sessionStorage.removeItem('oca_student_just_updated');
        const lang = String(_currentLang || 'th').toLowerCase();
        const updMsg = lang === 'en' ? 'Updated to the latest version' : (lang === 'zh' ? '已自动更新至最新版本' : 'อัปเดตเป็นเวอร์ชันล่าสุดเรียบร้อยแล้ว');
        setTimeout(() => { showToast(updMsg); }, 350);
      }
    } catch (_) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootStudentPortal);
  } else {
    bootStudentPortal();
  }

  const FAMILY_PROFILES_KEY = 'oca_st_family_profiles';
  function buildTrackingUrl(trackingNo) {
    if (global.OcaSharedUtils && typeof global.OcaSharedUtils.buildTrackingUrl === 'function') {
      return global.OcaSharedUtils.buildTrackingUrl(trackingNo);
    }
    const code = String(trackingNo || '').trim().toUpperCase();
    if (!code) return '';
    if (/^[A-Z]{2}\d+TH$/.test(code)) return 'https://track.thailandpost.co.th/?trackNumber=' + encodeURIComponent(code);
    if (/^TH[0-9A-Z]+$/.test(code)) return 'https://www.flashexpress.co.th/fle/tracking?se=' + encodeURIComponent(code);
    return 'https://t.17track.net/th#nums=' + encodeURIComponent(code);
  }
  function loadFamilyProfiles() {
    try {
      const raw = JSON.parse(localStorage.getItem(FAMILY_PROFILES_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(p => p && p.sid) : [];
    } catch (_) { return []; }
  }
  function saveFamilyProfile(sid, name) {
    return;
  }
  function openFamilySwitcher() {
    closeFamilySwitcher();
    return;
    // Disabled per user request (v570): keep DOM template intact for Contract 468 parity
    // eslint-disable-next-line no-unreachable
    const modal = document.getElementById('modalFamilySwitcher');
    const box = document.getElementById('boxFamilySwitcherList');
    if (!modal || !box) return;
    const curSid = _student ? String(_student.student_id || '') : '';
    const list = loadFamilyProfiles();
    if (!list.length) {
      box.innerHTML = `<div class="st-muted-text" style="font-size:13px;padding:12px;text-align:center;">${esc(t('familySwitcherEmpty'))}</div>`;
    } else {
      box.innerHTML = list.map(p => {
        const isCur = p.sid === curSid;
        return `<div class="oca-family-profile-row${isCur ? ' is-current' : ''}">
          <div style="min-width:0;flex:1;cursor:pointer;" onclick="OcaStudentPortal.switchToFamilyProfile('${esc(p.sid)}')">
            <div class="oca-family-profile-name">${esc(p.name)}</div>
            <div class="oca-family-profile-id">ID: ${esc(p.sid)} ${isCur ? '<i class="fa-solid fa-check" style="color:#10B981;"></i>' : ''}</div>
          </div>
          ${!isCur ? `<button type="button" onclick="OcaStudentPortal.removeFamilyProfile('${esc(p.sid)}')" aria-label="Remove" style="background:transparent;border:none;color:#94A3B8;cursor:pointer;padding:4px 6px;"><i class="fa-solid fa-trash-can"></i></button>` : ''}
        </div>`;
      }).join('');
    }
    modal.classList.remove('st-hidden');
  }
  function closeFamilySwitcher() {
    const modal = document.getElementById('modalFamilySwitcher');
    if (modal) modal.classList.add('st-hidden');
  }
  function removeFamilyProfile(sid) {
    const list = loadFamilyProfiles().filter(p => p.sid !== String(sid || ''));
    try { localStorage.setItem(FAMILY_PROFILES_KEY, JSON.stringify(list)); } catch (_) {}
    openFamilySwitcher();
  }
  function switchToFamilyProfile(sid) {
    closeFamilySwitcher();
    logout(false);
    setTimeout(() => {
      const inp = document.getElementById('inpLoginSid');
      if (inp) {
        inp.value = String(sid || '');
        const dobInp = document.getElementById('inpLoginSecret');
        if (sid && dobInp) dobInp.focus();
        else inp.focus();
      }
    }, 80);
  }

  global.OcaStudentPortal = {
    setLang,
    onNotifItemClick,
    toggleTheme,
    downloadCardPng,
    downloadReceiptPng,
    printReceiptA5,
    openStudentManual,
    closeStudentManual,
    toggleLoginSecret,
    enterLoginFromWelcome,
    backToWelcome,
    openRegisterView,
    backToLogin,
    toggleSidebar,
    flipIdCard,
    onAddrSearch,
    pickThaiAddress,
    onAddrProvinceChange,
    onAddrDistrictChange,
    onAddrSubdistrictChange,
    composeThaiAddress,
    onIdTypeChange,
    onCitizenIdInput,
    hoverNotice,
    hoverCourse,
    hoverReceipt,
    scheduleHideHoverPopover,
    handleLogin,
    onRememberLoginToggle,
    handleRegister,
    switchTab,
    selectCategory,
    renderCoursesGrid,
    toggleCartItem,
    openCartDrawer,
    closeCartDrawer,
    clearCart,
    openCartCheckout,
    copyBankAccount,
    openCheckout,
    closeCheckout,
    onCheckoutSchedChange,
    onCheckoutGroupChange,
    recalcCheckout,
    submitEnrollment,
    onProfilePhotoSelected,
    onRegPhotoSelected,
    onRegIdCardSelected,
    clearRegDraft,
    onProfIdCardSelected,
    viewOwnIdCardCopy,
    startCamera,
    snapCamera,
    flipCamera,
    stopCamera,
    copyRegSuccessSid,
    acknowledgeRegSuccess,
    openSidLookupModal,
    closeSidLookupModal,
    runSidLookup,
    useLookupSid,
    saveAiPhoto,
    saveProfile,
    getMissingHskProfileFields,
    updateAgeDisplay,
    enableNotifications,
    registerGuestPushSubscription,
    onAndroidPushPermissionResult,
    openNotifModal,
    closeNotifModal,
    markAllNotifsRead,
    openReceiptDetail,
    closeReceiptDetail,
    openTopupSlipModal,
    closeTopupSlipModal,
    submitTopupSlip,
    openNoticeDetail,
    closeNoticeDetail,
    logout,
    requestLogout,
    showStudentDialog,
    closeStudentDialog,
    installPwa,
    openAndroidChromeIntent,
    closePwaGuide,
    openFamilySwitcher,
    closeFamilySwitcher,
    switchToFamilyProfile,
    removeFamilyProfile,
    buildTrackingUrl,
    copyTrackingNumber,
    toggleEditCheckoutAddress,
    saveCheckoutAddressNow,
    goProfileForShippingAddress,
    openCardReplaceModal: function () {
      const feeRule = _feeRules && _feeRules.cardFee;
      const feeAmt = feeRule && Number(feeRule.amount) > 0 ? Number(feeRule.amount) : 100;
      let modal = document.getElementById('modalStudentCardReplace');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modalStudentCardReplace';
        modal.style.cssText = 'position:fixed;inset:0;z-index:100020;background:rgba(2,6,23,0.75);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;';
        modal.addEventListener('click', (ev) => { if (ev.target === modal) modal.style.display = 'none'; });
        document.body.appendChild(modal);
      }
      const crLang = String(_currentLang || 'th').toLowerCase();
      const crTitle = crLang === 'en' ? 'Request Replacement Card (Damaged / Lost)' : (crLang === 'zh' ? '申请补办学生证（损坏 / 遗失）' : 'ขอทำบัตรนักศึกษาใหม่ (ชำรุด / สูญหาย)');
      const crFeeLbl = crLang === 'en' ? 'Replacement Fee:' : (crLang === 'zh' ? '补办工本费：' : 'ค่าธรรมเนียมทำบัตรใหม่:');
      const crReasonLbl = crLang === 'en' ? 'Reason' : (crLang === 'zh' ? '补办原因' : 'เหตุผลในการขอทำบัตรใหม่');
      const crDamaged = crLang === 'en' ? 'Card Damaged' : (crLang === 'zh' ? '学生证损坏' : 'บัตรชำรุด');
      const crLost = crLang === 'en' ? 'Card Lost' : (crLang === 'zh' ? '学生证遗失' : 'บัตรสูญหาย');
      const crSlipLbl = crLang === 'en' ? `Attach Transfer Slip (฿${feeAmt.toLocaleString('en-US')}) *` : (crLang === 'zh' ? `上传转账水单（฿${feeAmt.toLocaleString('en-US')}）*` : `แนบสลิปโอนเงิน (฿${feeAmt.toLocaleString('en-US')}) *`);
      const crSubmitLbl = crLang === 'en' ? 'Submit Card Replacement Request' : (crLang === 'zh' ? '提交补办申请' : 'ส่งคำขอทำบัตรใหม่');
      modal.innerHTML = `<div style="background:#FFFFFF;color:#0F172A;border-radius:14px;max-width:440px;width:100%;padding:18px;box-shadow:0 20px 50px rgba(0,0,0,0.45);">` +
        `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><strong style="font-size:15px;"><i class="fa-solid fa-id-card" style="color:#D97706;margin-right:6px;"></i>${esc(crTitle)}</strong><button type="button" onclick="document.getElementById('modalStudentCardReplace').style.display='none'" style="background:none;border:none;font-size:18px;cursor:pointer;color:#475569;" aria-label="Close"><i class="fa-solid fa-xmark"></i></button></div>` +
        `<div style="font-size:12.5px;color:#475569;margin-bottom:10px;">${esc(crFeeLbl)} <strong style="color:#047857;font-size:16px;">฿${feeAmt.toLocaleString('en-US')}</strong></div>` +
        `<label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">${esc(crReasonLbl)}</label>` +
        `<select id="selCardReplaceReason" class="st-input" style="margin-bottom:10px;"><option value="บัตรชำรุด">${esc(crDamaged)}</option><option value="บัตรสูญหาย">${esc(crLost)}</option></select>` +
        `<div style="text-align:center;padding:10px;border:1px solid #CBD5E1;border-radius:10px;background:#F8FAFC;margin-bottom:10px;"><img data-central-qr-img="1" src="./oca_bank_payment_qr.png" alt="Bank QR" style="width:130px;height:130px;object-fit:contain;margin:0 auto 6px;display:block;border-radius:6px;" /><div style="font-size:11.5px;font-weight:700;color:#0F172A;">${esc(_bankAccountInfo || 'ธนาคารกรุงไทย')}</div></div>` +
        `<label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;">${esc(crSlipLbl)}</label>` +
        `<input type="file" id="inpCardReplaceSlip" accept="image/jpeg,image/png,image/webp" class="st-input" style="margin-bottom:12px;" />` +
        `<button type="button" id="btnSubmitCardReplace" class="st-btn-primary" style="width:100%;" onclick="OcaStudentPortal.submitCardReplaceSlip()"><i class="fa-solid fa-paper-plane"></i> ${esc(crSubmitLbl)}</button>` +
        `</div>`;
      if (global.OcaCentralHub && typeof global.OcaCentralHub.applyLiveDomBindings === 'function') {
        try { global.OcaCentralHub.applyLiveDomBindings(); } catch (_) {}
      }
      modal.style.display = 'flex';
    },
    submitCardReplaceSlip: async function () {
      if (!ensureOnlineOrToast()) return;
      if (global._isSubmittingCardReplace) return;
      const btn = document.getElementById('btnSubmitCardReplace');
      const fileInp = document.getElementById('inpCardReplaceSlip');
      const f = fileInp && fileInp.files && fileInp.files[0];
      if (!f) { showToast(t('toastAttachCardSlip')); return; }
      const fileErr = validateImageFile(f);
      if (fileErr) { showToast(fileErr); return; }
      if (!_student || !_student.student_id || !_sb) { showToast(t('toastLoginBeforeReq')); return; }
      if (_pendingSlips.length > 0) { showToast(t('errPendingSlipExists')); return; }
      const feeRule = _feeRules && _feeRules.cardFee;
      const feeAmt = feeRule && Number(feeRule.amount) > 0 ? Number(feeRule.amount) : 100;
      const reason = String(document.getElementById('selCardReplaceReason')?.value || 'บัตรชำรุด');
      const sid = String(_student.student_id).trim();
      global._isSubmittingCardReplace = true;
      let slipReserved = false;
      if (btn) btn.disabled = true;
      try {
        if (!(await verifyImageMagicBytes(f))) { showToast(t('errMagicBytes')); return; }
        const { data: liveP, error: livePErr } = await _sb.from('fee_settings').select('key, mode').eq('key', `pending_slip:${sid}`).maybeSingle();
        if (livePErr) throw livePErr;
        if (liveP && /PENDING|APPROVING|CARD_REPLACE/i.test(String(liveP.mode || ''))) {
          showToast(t('errPendingSlipExists'));
          return;
        }
        let slipRef = '';
        let slipSha256 = '';
        let slipDhash = '';
        if (global.OcaSlipGuard && typeof global.OcaSlipGuard.verifySlipBeforeUpload === 'function') {
          const vr = await global.OcaSlipGuard.verifySlipBeforeUpload(f, _sb, { requireBankQr: true, checkAge: true, reserve: true, studentId: sid, amount: feeAmt });
          if (vr && vr.blocked) throw new Error(vr.reason || 'สลิปไม่ผ่านการตรวจสอบ');
          slipRef = vr && vr.transRef ? vr.transRef : '';
          slipSha256 = vr && vr.sha256 ? vr.sha256 : '';
          slipDhash = vr && vr.dhash ? vr.dhash : '';
          slipReserved = Boolean(vr && vr.reserved);
        }
        const path = `student_slip_${sid}_card_${Date.now()}.jpg`;
        const cleanCardSlip = await stripJpegExifLossless(f);
        const { error: upErr } = await _sb.storage.from('payment-slips').upload(path, cleanCardSlip, { contentType: f.type || 'image/jpeg', upsert: false });
        if (upErr) throw upErr;
        const { error: clrErr } = await _sb.from('fee_settings').delete().like('key', `pending_slip_c%:${sid}`);
        if (clrErr) console.warn('[submitCardReplaceSlip] stale chunk cleanup warn:', clrErr.message);
        const nowIso = new Date().toISOString();
        const yrNow = (_activeYearTerm && _activeYearTerm.yearBE) || (new Date().getFullYear() + 543);
        const tNow = (_activeYearTerm && _activeYearTerm.term) || 1;
        const meta = JSON.stringify({ fn: _student.full_name || sid, fullName: _student.full_name || sid, c: `ค่าทำบัตรประจำตัวนักศึกษา (${reason})`, course: `ค่าทำบัตรประจำตัวนักศึกษา (${reason})`, cf: feeAmt, cardFee: feeAmt, bf: feeAmt, expectedFee: feeAmt, slipAmount: feeAmt, ref: slipRef, slipRef, sh: slipSha256, slipSha256, dh: slipDhash, slipDhash, reason, y: yrNow, yearBE: yrNow, t: tNow, term: tNow });
        const rows = [
          { key: `pending_slip:${sid}`, name: `${_student.full_name || sid} | ทำบัตรใหม่ (${reason})`.slice(0, 95), amount: feeAmt, mode: 'CARD_REPLACE_PENDING', updated_at: nowIso },
          { key: `pending_slip_url:${sid}`, name: ('payment-slips/' + path).slice(0, 95), amount: feeAmt, mode: 'SLIP_URL', updated_at: nowIso }
        ];
        for (let i = 0; i < meta.length; i += 85) {
          rows.push({ key: `pending_slip_c${Math.floor(i / 85)}:${sid}`, name: meta.slice(i, i + 85), amount: Math.floor(i / 85), mode: 'META', updated_at: nowIso });
        }
        const { error: insErr } = await _sb.from('fee_settings').upsert(rows, { onConflict: 'key' });
        if (insErr) throw insErr;
        slipReserved = false;
        document.getElementById('modalStudentCardReplace').style.display = 'none';
        if (fileInp) fileInp.value = '';
        await loadStudentAppData(true);
        subscribeStudentNotifications(true);
        notifyStaffBackgroundPush('SLIP', `ขอทำบัตรใหม่: ${sid}`, `${_student.full_name || sid} (${reason}) • ฿${feeAmt}`);
        broadcastToStaffSync('fee_settings', 'UPSERT', { key: `pending_slip:${sid}`, student_id: sid });
        logStudentAudit('CARD_REPLACE_SLIP_SUBMIT', `Student ${sid} submitted replacement card slip (${reason})`, 'SUCCESS');
        showToast(t('toastCardReqSent'));
      } catch (err) {
        if (slipReserved && global.OcaSlipGuard && typeof global.OcaSlipGuard.releasePendingSlipReservation === 'function') {
          try { await global.OcaSlipGuard.releasePendingSlipReservation(_sb, sid); } catch (_) {}
        }
        showToast((err && err.message) || String(err));
      } finally {
        global._isSubmittingCardReplace = false;
        if (btn) btn.disabled = false;
      }
    }
  };
  if (global.__ocaPendingEnterLogin) {
    global.__ocaPendingEnterLogin = false;
    enterLoginFromWelcome();
  }
  function standardizeStudentActionButtons() {
    document.querySelectorAll('button').forEach((btn) => {
      if (btn.dataset && btn.dataset.stdDone === '1') return;
      if (btn.hasAttribute('data-std-skip') || btn.getAttribute('role') === 'tab' || btn.classList.contains('oca-ext-tab-btn')) return;
      const txt = String(btn.textContent || '').replace(/\s+/g, ' ').trim();
      if (!txt || txt.length > 28) return;
      if (/^(พิมพ์|Print|打印)/i.test(txt)) btn.classList.add('oca-btn-std-print');
      else if (/^(บันทึก|ยืนยัน|ส่งคำขอ|Save|Confirm|保存|确认|提交)/i.test(txt)) btn.classList.add('oca-btn-std-save');
      else if (/^(ลบ|ปฏิเสธ|ยกเลิกคำขอ|Delete|Reject|删除|驳回|拒绝)/i.test(txt)) btn.classList.add('oca-btn-std-danger');
      else if (/^(ปิด|ยกเลิก|Close|Cancel|关闭|取消)/i.test(txt)) btn.classList.add('oca-btn-std-neutral');
      else return;
      if (btn.dataset) btn.dataset.stdDone = '1';
    });
  }
  if (typeof MutationObserver === 'function' && document.body) {
    let _stBtnTmr = null;
    new MutationObserver(() => {
      if (_stBtnTmr) clearTimeout(_stBtnTmr);
      _stBtnTmr = setTimeout(() => { try { standardizeStudentActionButtons(); } catch (_) {} }, 250);
    }).observe(document.body, { childList: true, subtree: true });
    setTimeout(() => { try { standardizeStudentActionButtons(); } catch (_) {} }, 400);
  }
  loadNewStudentEnrollWindowPreLogin();
})(window);
