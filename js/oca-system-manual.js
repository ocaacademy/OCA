/**
 * OCA System Manual & Dual-Portal Step-by-Step SOP Engine (v643)
 * Single source of truth for #modalSystemManual (5 tabs, TH/EN/ZH, zero emojis).
 */
(function (global) {
  'use strict';

  let _hydrated = false;

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const MANUAL_UI = {
    th: {
      modalTitle: 'คู่มือการใช้งานระบบ & ความปลอดภัย (Staff + Teacher + Student)',
      modalSub: 'คู่มือปฏิบัติงานทีละขั้น (Step-by-Step SOP) ครอบคลุมทั้ง 2 ระบบ พร้อมวิธีแก้ปัญหาหน้างาน',
      printBtn: 'พิมพ์คู่มือ',
      tabMenus: '1. คู่มือเจ้าหน้าที่',
      tabTeacher: '2. คู่มืออาจารย์',
      tabStudent: '3. คู่มือนักศึกษา',
      tabSecurity: '4. ความปลอดภัย & แก้ปัญหา',
      tabRealtime: '5. สถานะระบบ Realtime',
      searchPlaceholder: 'ค้นหาคู่มือ (เช่น ใบเสร็จ A5, สลิปซ้ำ, ดรอปเรียน, บัตร CR-80, เช็คชื่อ)...',
      emptyTitle: 'ไม่พบหัวข้อที่ค้นหา',
      emptySub: 'ลองใช้คำค้นอื่น เช่น ใบเสร็จ, สลิป, ห้องเรียน, บัตร, ตำรา, HSK',
      footerStatus: 'คู่มือเชื่อมโยงกับเวอร์ชันระบบจริง (Single Source of Truth)',
      footerUpdatePrefix: 'อัปเดตล่าสุด: '
    },
    en: {
      modalTitle: 'System Manual & Security Guide (Staff + Teacher + Student)',
      modalSub: 'Step-by-step SOP covering both portals and frontline troubleshooting',
      printBtn: 'Print Manual',
      tabMenus: '1. Staff Guide',
      tabTeacher: '2. Teacher Guide',
      tabStudent: '3. Student Guide',
      tabSecurity: '4. Security & FAQ',
      tabRealtime: '5. Realtime Status',
      searchPlaceholder: 'Search guide (e.g. A5 receipt, duplicate slip, drop, CR-80 card)...',
      emptyTitle: 'No matching guide topic found',
      emptySub: 'Try keywords like receipt, slip, classroom, card, textbook, HSK',
      footerStatus: 'Synced with live system version (Single Source of Truth)',
      footerUpdatePrefix: 'Last updated: '
    },
    zh: {
      modalTitle: '系统操作手册与安全指南（教务 / 教师 / 学生）',
      modalSub: '覆盖双端系统的分步 SOP 指南与现场故障排查',
      printBtn: '打印手册',
      tabMenus: '1. 教务手册',
      tabTeacher: '2. 教师手册',
      tabStudent: '3. 学生手册',
      tabSecurity: '4. 安全与排查',
      tabRealtime: '5. 实时状态',
      searchPlaceholder: '搜索手册（如 A5 收据、重复水单、休学、CR-80 学生证）...',
      emptyTitle: '未找到相关指南内容',
      emptySub: '请尝试关键词：收据、水单、教室、制卡、教材、HSK',
      footerStatus: '与当前线上版本同步（单一数据源）',
      footerUpdatePrefix: '最近更新：'
    }
  };

  function buildStaffGuides(lang) {
    if (lang === 'en') {
      return [
        {
          num: 1, icon: 'fa-solid fa-chart-pie', color: '#10b981', badge: 'Start Here',
          title: 'Dashboard & Global Active Term',
          where: 'Menu: Dashboard | All staff roles',
          desc: 'Check active academic term, daily KPIs, and pending slip badges before starting daily operations.',
          steps: [
            'Verify the active year/term banner at the top of the screen.',
            'Use quick action cards to jump directly to Enrollment, Cashier, Textbook Scanner, or Financial Hub.',
            'Monitor the Realtime status indicator (green = live sync connected).'
          ],
          tip: 'Change the active term only from global Settings so Staff and Student Portals stay synchronized.',
          kw: 'dashboard kpi active term realtime'
        },
        {
          num: 2, icon: 'fa-solid fa-user-plus', color: '#0284c7', badge: 'Duplicate Guard',
          title: 'New Student Enrollment & Maroon AI Photo',
          where: 'Menu: New Student Enrollment | Admin, Registrar, Cashier',
          desc: 'Register new students with citizen ID Modulo-11 validation, duplicate blocking, and automatic maroon portrait background.',
          steps: [
            'Choose New or Returning Student at Step 0; enter Citizen ID (13 digits) or Passport No.',
            'Capture photo via Webcam or upload an image — AI Studio converts the background to institutional maroon.',
            'Fill contact & emergency info, then select course and schedule locked to that course.',
            'Save to generate the official 7-digit ID (YY+T+NNNN, e.g. 7010001).'
          ],
          tip: 'The system blocks duplicate Citizen IDs automatically from year 2569 onward.',
          kw: 'enroll register photo ai maroon duplicate citizen id'
        },
        {
          num: 3, icon: 'fa-solid fa-magnifying-glass', color: '#f59e0b', badge: 'Drop & Restore',
          title: 'Student Search, Edit, Drop & Cross-Term Restore',
          where: 'Menu: Student Search | All authorized roles',
          desc: 'Instant search by ID, name, phone, or RFID tap. Manage drops and returning students cleanly.',
          steps: [
            'Search student by name, ID, phone, or tap their MIFARE RFID card on the USB reader. Use the Student Type filter and badges (New / Returning) to distinguish first-time students from returning students keeping their lifelong ID. A line under the count shows how many listed students have a tuition receipt for the selected year (matches the Dashboard) and how many do not yet. Student detail cards show a persistent ID/passport copy preview with hover zoom and quick upload/replace; the HSK/YCT Finance card also splits OCA students vs External applicants (including combo receipts).',
            'Open profile to edit contact details, check receipts, or view student avatar hover preview.',
            'To drop a student, open "Change Course & Advance Term" under Registration (individual transfer, drop, restore, and "Dropped Student Summary" with CSV export are consolidated there); batch transfer displays a full overview summary before confirmation, and all staff delete actions use confirmation popups with activity details instead of PINs.',
            'When a dropped student returns in a new term, use Restore: status always returns to Active ("กำลังเรียน"), while the original enrolled course is locked and staff can pick the new schedule, class group, and classroom.'
          ],
          tip: 'Dropped students are tagged and excluded from teacher attendance rosters until restored.',
          kw: 'search rfid drop restore profile hover'
        },
        {
          num: 4, icon: 'fa-solid fa-graduation-cap', color: '#8b5cf6', badge: 'Occupancy & Split',
          title: 'Courses, Learning Mode & Classroom Management',
          where: 'Menu: Courses & Classroom Management | Admin, Academic, Registrar',
          desc: 'Configure courses, per-course learning mode, real-time room occupancy, and split oversized groups.',
          steps: [
            'In "Available Courses", use the 5-Term Course Availability Matrix (Terms 1–5) to pre-configure which courses open each term with Auto-Save, without affecting the currently open term (both Staff Cashier and Student Portal automatically hide courses unchecked for the active term). In "Academic Term Setup", Returning Students and New Students each have their own completely independent enrollment mode, notice message, and 5-term date table, alongside 5-term per-round open dates for receipts (existing Thai dates convert cleanly). The system automatically distinguishes Returning vs New students by active-term ID prefix and tuition history (applying the matching enrollment window, one-time entry fee, and automatic late-penalty exemption for new students). Switching the Active Term automatically activates all pre-configured 5-term schedules, course visibility, receipt open dates, and discount/penalty date ranges. In "Fees & Discounts", use the row-based layout with two rate columns (no kids/adult wording), ON/OFF Auto-Save switches for New Student Entry Fee and Textbook Shipping Fee, shipping calculation mode, auto-saving course discount & late-penalty matrix, any legacy custom fees, and a 5-term discount/penalty date table (all changes save automatically and all date cutoffs happen at 00:00 midnight Thailand time).',
            'Open Classroom Management to view room assignments (seat counts removed for cleaner view). Over-capacity warnings remain visible only during transfer checks.',
            'To split a large group (e.g. Group A with 50 students into B 25 + C 25), use the Group Transfer / Split tool.',
            'Before deleting any room, review the active-course usage warning prompt.',
            'Whenever staff updates classroom assignments or instructors in Courses, Term Timetable, or Batch Teacher Assignment, the system automatically syncs the active tuition receipts for the matching course, schedule, and group and refreshes Student Portal in real time.',
            'All changes across fees, discounts, classrooms, HSK/YCT slips, notices, Central Data Hub, and student status propagate automatically in real time across every open staff device and Student Portal.'
          ],
          tip: 'Setting learning mode per course prevents students from selecting the wrong mode on Student Portal.',
          kw: 'courses classroom occupancy capacity split group transfer learning mode'
        },
        {
          num: 5, icon: 'fa-solid fa-id-card', color: '#d97706', badge: 'CR-80 Queue & Batch',
          title: 'Pending Card Queue & CR-80 Printing (Single / Batch)',
          where: 'Menu: Student ID Card | Admin, Registrar',
          desc: 'Print official CR-80 PVC cards (85.6 x 54 mm) one-by-one or safely in preloaded batches up to 30 cards.',
          steps: [
            'Review the Pending Student ID Card Queue (hover photo to verify student identity).',
            'Select a single student or tick up to 30 students for batch printing.',
            'Verify X/Y calibration offset and tap a blank RFID card to link the chip UID.',
            'Print directly to the CR-80 card printer (1 card = 1 page; zero photo mix-up). AI automatically applies a maroon background for print output only without changing the student profile photo.'
          ],
          tip: 'PDPA rule: never print Citizen ID / Passport numbers on the student ID card. Staff actions notify Student Portal automatically.',
          kw: 'card issuer cr-80 rfid batch queue pending print'
        },
        {
          num: 6, icon: 'fa-solid fa-receipt', color: '#10b981', badge: '5.5"x8" + A5',
          title: 'Cashier Receipts (Dot-Matrix & A5) + Slip Verification',
          where: 'Menu: Receipts & Financial Hub | Admin, Cashier',
          desc: 'Issue continuous Dot-Matrix receipts or A5 printouts, review Student Portal slips with hover popover, and reject invalid slips.',
          steps: [
            'Select student, receipt type (tuition/book/exam), course, schedule, and group (defaults to group A if omitted).',
            'Verify fees, discounts, and payment method; click Save to issue the receipt.',
            'Print using Dot-Matrix (5.5"x8") or click Print A5 (available on both issue banner and receipt history viewer).',
            'In Financial Hub (Pending Slips), slips render in a responsive card grid (3 per row on wide desktop, 2 on medium, 1 on mobile) with large top slip previews, click-to-zoom, status/slip-count badges, course code/mode/group pills, automatic database price comparison warning banner (alerting whenever submitted totals differ from live course/fee settings), full-width Approve button, "+ Attach Extra Slip", Reject, Delete (Zero-PIN confirmation popup), Phone, and LINE shortcuts.',
          ],
          tip: 'Rejecting a slip sends an instant banner/bell alert to the Student Portal and allows resubmission. Uploaded slips are write-once immutable evidence, both Student Portal and External HSK/YCT require strict original bank QR slips, and daily shift closings are locked after saving (Admin-only edit).',
          kw: 'receipt cashier dot-matrix a5 slip hover popover reject financial'
        },
        {
          num: 7, icon: 'fa-solid fa-book-bookmark', color: '#06b6d4', badge: 'One-Time QR',
          title: 'Textbook Claim QR Scanner',
          where: 'Menu: Textbook Claim | Staff, Registrar, Admin',
          desc: 'Scan receipt QR codes to release textbooks once. All paid statuses may claim their textbooks.',
          steps: [
            'Click Open QR Scanner and scan the QR code printed on the student receipt (paper or Student Portal screen).',
            'Review the entitled textbook items shown on screen.',
            'Hand over the books and click Confirm Claim to lock the receipt (One-Time Claim).'
          ],
          tip: 'If a receipt was already claimed, the system displays a red warning to prevent duplicate pickup.',
          kw: 'textbook claim qr scanner one-time'
        },
        {
          num: 8, icon: 'fa-solid fa-boxes-packing', color: '#6366f1', badge: 'Carry-Over Safe',
          title: 'Shipping Orders & HSK/YCT Exam Windows',
          where: 'Menu: Shipping & Exam Settings | Staff, Admin',
          desc: 'Print shipping labels, filter by academic year (keeping unshipped carry-over orders), and manage bulk HSK/YCT registration windows.',
          steps: [
            'In Shipping, use the year filter (unshipped parcels from prior terms stay visible so nothing is missed).',
            'Tick orders, verify address/phone, print labels (max 50/batch), and mark as Shipped to notify students.',
            'In Exam Settings, configure open/close dates, ticket pickup date, and exam date — use Apply All for bulk levels.'
          ],
          tip: 'HSK/YCT dates configured in Exam Settings appear directly on exam receipts. All 14 standard levels (HSK Paper 1–6: H1–H6, HSK Computer 3–6: I3–I6, YCT Paper 1–4: Y1–Y4) assign monthly exam registration codes resetting to 0001 each month (YYYY-MM), remain visible on both portals with clear upcoming/closed date badges, and lock outside their open window. The HSK/YCT Center pending slip queue displays vertical cards with slip previews on top, hover popover zoom, and applicant details below. HSK/YCT CSV exports force uppercase English names and text-formatted YYYY-MM-DD birth dates with hyphens preserved in Excel. Revenue Summary ticks 18 default columns (including Other Discounts and Card Replacement Fee merged with Exam/Book Shipping into Other Fees), with 21+ flat checkboxes ordered by click sequence (#1, #2, ...) and auto-registered custom fees.',
          kw: 'shipping parcel label hsk yct exam window apply all'
        },
        {
          num: 9, icon: 'fa-solid fa-chart-line', color: '#0ea5e9', badge: '7 Reports + RBAC',
          title: 'Analytics Reports (7 Views), Settings & Staff Leave',
          where: 'Menu: Reports & System Settings | Academic, Admin',
          desc: 'View term-isolated reports, attendance tracking (multi-course safe), staff leave approvals, and RBAC permissions.',
          steps: [
            'Select the desired year/term in Report Center (all reports are scoped cleanly to the selected term; year-specific Ministry Reports include only enrolled/receipted students matching the Dashboard and export cleanly as a single PIN-protected CSV file).',
            'Use Report 4 (Attendance Tracking) to monitor every paid course per student (supports multiple courses per student).',
            'Use Report 10 (New Students Report) to view first-time students in the current active academic year automatically (by term 1–5, course, Online/Counter channel, and payment status), with A4 print, Refresh, and CSV export.',
            'Same-price course transfers never issue a duplicate receipt; the existing active tuition receipt and group student counts update immediately. Teacher lists sort alphabetically (A–Z) and Teacher Portal is now a top-level main menu. Approving any pending slip (course, HSK, or combined) automatically opens the Dot-Matrix receipt viewer, and background auto-sync replaces manual refresh buttons.',
            'Group transfers (batch or individual) sync all active tuition receipts and verify updated database rows, refreshing Teacher Portal, Classroom Notice, Classroom Checker, and Student Schedule automatically. Course Transfer and Cashier transfer mode accept course changes only (selecting the same course redirects to Individual Group Transfer), and Change Room also opens Individual Group Transfer. Classroom Notice supports filtering by instructor alone without picking a course.',
            'In HSK / YCT Center (numbered 1–7 sequentially), external applicants display their official exam code (e.g. H30001) cleanly without internal ref clutter, hovering "View ID Copy" immediately previews the ID copy, and menu "7. Lock / Unlock Exam Levels" opens all 14 HSK/HSKK/YCT level cards with live booked/seat counts, master switch, category filters, and bulk open/lock controls. External applicants can track approval and resubmit rejected slips from the Status tab on the public exam page (dates shown in C.E.). Receipts are delivered via the Student Portal only (Finance & Shipping); dashboard Brevo email quota monitoring is hidden.',
            'In Settings, manage staff accounts, RBAC roles, audit logs (restricted to non-teacher staff, append-only PDPA protected, with server-side Student Activity filter and Thai B.E. timestamps), teacher check-in hours and modes (dedicated Teacher Hours submenu: per-teacher schedule, Biometric / Online Photo for both clock-in and clock-out / Both modes, always-available clock-out with early-leave minutes tracking, unified single-table/single-CSV Report 2 with hover previews, anti-fraud checks, and teacher-account phone alerts), and leave requests (5 leave types with required contact during leave; use the bell Test button to send a real cloud push test to your devices — supports up to 3 devices per account including Chinese usernames, auto-unlinks on logout, and iPhone/iPad requires Add to Home Screen first).',
            'Admin resets forgotten passwords directly; self-service reset is disabled for security.'
          ],
          tip: 'Student IDs sort ascending in every Staff and Teacher menu.',
          kw: 'report attendance rbac settings leave audit'
        },
        {
          num: 10, icon: 'fa-solid fa-bell', color: '#f59e0b', badge: 'Live Badges',
          title: 'Auto-Loaded Sidebar Notification Badges & Quick Manual Search',
          where: 'Left Sidebar Menu & User Guide Search',
          desc: 'See pending work immediately after signing in without opening each menu first.',
          steps: [
            'Finance & Pending Slips shows the live count of transfer slips awaiting verification.',
            'Textbook Shipping shows the count of parcels waiting to be packed or shipped.',
            'Student Card Printing shows how many students already have portraits and are ready for CR-80 printing.',
            'Manage Classrooms displays a red warning badge only when a room exceeds its seat capacity.',
            'Typing a search term from the Live System Status tab automatically jumps to matching guide cards.',
            'Class groups are sorted alphabetically across every dropdown (A–Z first, then numbers), and staff profile photos sync automatically across devices.',
            'When switching to a new term or academic year with zero copied class groups, the system automatically clones the previous term course and group layout for independent editing while keeping student rosters at 0.',
            'Administrators receive deduplicated Console and Network error alerts in the notification bell with a copyable error report window.',
            'Public Notice Board broadcasts now reach both logged-in students and pre-login installed devices that enabled notice alerts, and show the live delivered device count after publishing.'
          ],
          tip: 'Badges automatically refresh after login and clear immediately when signing out.',
          kw: 'badge notification pending slips shipping card printing over capacity classroom search manual avatar sync sort group watchdog error'
        }
      ];
    }
    if (lang === 'zh') {
      return [
        {
          num: 1, icon: 'fa-solid fa-chart-pie', color: '#10b981', badge: '每日起点',
          title: '总览仪表盘与当前学期',
          where: '菜单：总览仪表盘 | 所有教务角色',
          desc: '每日开始工作前先核对当前学年/学期、实时 KPI 与待审水单徽章。',
          steps: [
            '检查顶部横幅显示的当前招生学年与学期。',
            '通过快捷入口进入报名、收银、教材核销或财务中心。',
            '确认右上角实时同步状态灯为绿色。'
          ],
          tip: '如需切换全局学期，请在系统设置中统一修改，确保双端同步。',
          kw: 'dashboard 仪表盘 学期 kpi'
        },
        {
          num: 2, icon: 'fa-solid fa-user-plus', color: '#0284c7', badge: '防重拦截',
          title: '新生报名与酒红色背景 AI 证件照',
          where: '菜单：新生报名 | 管理员、注册处、收银',
          desc: '支持身份证校验（Modulo-11）、数据库级防重及 AI 自动替换酒红色标准证件照背景。',
          steps: [
            '在 Step 0 选择新生或老生，输入 13 位身份证号或护照号。',
            '使用摄像头拍照或上传照片，AI Studio 自动生成酒红色背景标准照。',
            '填写联系方式与紧急联系人，选择课程及对应开放时段。',
            '保存后自动生成 7 位学号（YY+T+NNNN）。'
          ],
          tip: '数据库触发器会拦截 2569 年起的重复身份证号。',
          kw: '报名 新生 证件照 酒红 防重'
        },
        {
          num: 3, icon: 'fa-solid fa-magnifying-glass', color: '#f59e0b', badge: '休学/复学',
          title: '学员搜索、休学与跨学期复学',
          where: '菜单：学员搜索 | 所有授权角色',
          desc: '支持学号、姓名、电话或刷 RFID 卡秒搜，并安全管理休学与复学。',
          steps: [
            '输入关键词或将 MIFARE 卡轻触读卡器即可调出档案，并可使用学员类型筛选与新生/续报标签区分首次入学与老生续报。人数下方会说明有本年学费收据的人数（与首页一致）和尚无收据的人数。',
            '悬停头像可快速放大预览，查看收据与历史记录。学员详情卡持续显示身份证/护照复印件缩略图，支持悬停放大与快捷上传/更换；财务中心 HSK/YCT 考试费卡片亦区分显示“OCA 学员”与“校外考生”金额（含联报收据）。',
            '办理休学、转课与复学统一在注册菜单下的“转课与跨学期调整”内操作（并附“休学人数汇总”报表与 CSV 导出）；批量调班确认前显示完整汇总核对，所有教务删除操作已改为无 PIN 确认弹窗（展示具体活动详情）。复学后状态一律恢复为“在读”。'
          ],
          tip: '休学学员会自动从教师点名表中隐藏，直至办理复学。',
          kw: '搜索 rfid 休学 复学'
        },
        {
          num: 4, icon: 'fa-solid fa-graduation-cap', color: '#8b5cf6', badge: '容量与分班',
          title: '课程、授课模式与教室容量管理',
          where: '菜单：课程与教室管理',
          desc: '按课程配置授课模式、实时查看教室占用率（X/Y 人）并拆分大班。',
          steps: [
            '在“开设课程信息”中通过 1–5 学期课程矩阵勾选各学期开放课程（自动保存，不影响当前开放学期；收银端与学生端均会自动筛选当前学期开放的课程）。在“设置学期”中老生与新生各自拥有完全独立的开放模式、公告提示与全年 5 学期报名日期表，并可设置 5 学期各时段收据自动开学日期（兼容既有泰文日期自动转换）。系统依据当前学期学号前缀与缴费记录自动区分老生与新生（自动套用对应开放报名时间、一次性入学费及新生免收滞纳金规则）；切换当前学期时系统会自动启用该学期预设的课程、报名时间、收据开学日期及折扣/滞纳金日期范围。在“费用与折扣”中使用行式布局（不再区分少儿/成人字样），提供新生入学费与教材运费的启用/停用自动保存开关、运费计费方式、自动保存的课程折扣与滞纳金矩阵、历史自定义费用项及 5 学期折扣/滞纳金日期表（全部改动自动保存，定时规则统一于泰国时间 00:00 零点截止）。',
            '在教室管理中可清晰分配教室（隐藏座位数显示）；教务收据与学员学籍历史统一优先显示课程代码。',
            '使用分班/转组工具将大班（如 A 组 50 人）拆分为 B 25 人 + C 25 人。',
            '删除教室前系统会提示当前是否仍有课程占用。',
            '在课程管理、学期课表或批量分配教师中更新教室或授课教师后，系统会自动同步至对应课程、时段与班组的有效学费收据，并实时刷新学生端。',
            '费用、折扣、教室、HSK/YCT 水单、公告、中心资料库及学生状态的所有变更都会自动实时同步至所有在线教务终端与学生端。'
          ],
          tip: '按课程预设授课模式可防止学生端误选。',
          kw: '课程 教室 容量 分班 授课模式'
        },
        {
          num: 5, icon: 'fa-solid fa-id-card', color: '#d97706', badge: '批量制卡',
          title: '待制卡队列与 CR-80 制卡（单张/批量）',
          where: '菜单：学生证制作 | 管理员、注册处',
          desc: '支持单张打印或最多 30 张安全批量打印 CR-80 实体学生证（1 卡 1 页，杜绝错图）。',
          steps: [
            '在待制卡队列勾选学员，悬停照片核对本人。',
            '调整 X/Y 偏移量，并刷空白 RFID 卡绑定 UID。',
            '直接输出至 CR-80 制卡机打印，系统会通过智能抠图自动替换为栗红背景，仅用于实体证打印，不会覆盖学生端原头像（严禁印制身份证号）。'
          ],
          tip: '制卡完成或绑定 RFID 后会自动通知学生端。',
          kw: '制卡 cr-80 rfid 队列 批量'
        },
        {
          num: 6, icon: 'fa-solid fa-receipt', color: '#10b981', badge: '针式 + A5',
          title: '收银收据（5.5"x8" 针式 & A5）与水单审核',
          where: '菜单：收据与财务中心',
          desc: '支持针式连续纸与 A5 双尺寸打印，悬停放大查看水单并支持一键退回重传。',
          steps: [
            '选择学员、费用类型、课程、时段与班组（未填班组默认归入 A 组）。',
            '保存后可选择“针式打印 5.5"x8"”或“A5 打印”（开票提示栏与历史弹窗均有按钮）。',
            '在财务中心“待审水单”采用响应式卡片网格（宽屏每行 3 张、中屏 2 张、手机 1 张）：上方大图预览点击放大，展示状态与水单张数、课程代码/授课模式/班组标签、自动数据库价格核对提醒横幅（当提交金额与实时课程/费用配置不一致时发出红色警告）、全宽审核通过按钮及补充水单、驳回、删除（无 PIN 确认弹窗）、电话与 LINE 快捷按钮。'
          ],
          tip: '驳回水单会实时通知学生端并允许重新提交。已上传凭证采用只写不可篡改保护，学员端与校外 HSK/YCT 均强制校验真实银行转账二维码，每日交班结账保存后锁定（仅限管理员修改）。',
          kw: '收据 a5 针式 水单 财务'
        },
        {
          num: 7, icon: 'fa-solid fa-book-bookmark', color: '#06b6d4', badge: '一次性核销',
          title: '教材二维码扫码核销',
          where: '菜单：教材领取核销 | 教务、管理员',
          desc: '扫描收据二维码一次性发放教材，所有已缴费状态均可领取。',
          steps: [
            '打开扫码器扫描纸质或学生端屏幕上的收据二维码。',
            '核对系统显示的应发教材明细。',
            '发书后点击“确认发放”，收据立即锁定防重领。'
          ],
          tip: '已领取的收据再次扫码时会弹出红色拦截警告。',
          kw: '教材 二维码 核销'
        },
        {
          num: 8, icon: 'fa-solid fa-boxes-packing', color: '#6366f1', badge: '跨期保留',
          title: '物流寄送与 HSK/YCT 报名窗口设置',
          where: '菜单：物流寄送与考试设置',
          desc: '按年筛选包裹（自动保留未寄出的往期包裹），批量设置 HSK/YCT 考试日程。',
          steps: [
            '在物流页选择年份，批量打印面单（最多 50 单/批）并标记已寄出。',
            '在考试设置中设定报名起止、准考证领取日与考试日，可一键应用到全部等级。'
          ],
          tip: '考试日期会自动印制在考试收据上。全部 14 个标准级别按月生成并重置为 0001 的报名编号（YYYY-MM），在学员端与校外报名页均完整展示并标注开放或截止日期（未到开放日或已截止时自动锁定）。HSK/YCT 中心待审核水单改为卡片布局，上方显示水单缩略图并支持悬停放大预览，下方显示考生信息与操作按钮。HSK/YCT CSV 导出自动将英文姓名转为大写并将出生日期以文本格式锁定为 YYYY-MM-DD（Excel 保留连字符）。财务汇总默认勾选 18 列（含“其他折扣”及补办卡费，并与邮寄费自动合并为“其他”列），提供 21+ 扁平复选框按勾选顺序（#1, #2...）排列 CSV 列。',
          kw: '物流 包裹 hsk yct 考试'
        },
        {
          num: 9, icon: 'fa-solid fa-chart-line', color: '#0ea5e9', badge: '7 类报表',
          title: '统计报表中心、权限 RBAC 与请假审批',
          where: '菜单：统计报表与系统设置',
          desc: '报表按所选学期严格隔离；点名报表支持同一学生多课程完整显示。',
          steps: [
            '在报表中心选择学年与学期，查看专项报表（按学年生成的教育部报表仅统计已缴费或已排课学员，与仪表盘人数一致，并提供单一受 PIN 保护的 CSV 导出按钮）。',
            '报表 4（点名追踪）已支持显示同一学生报读的全部已缴费课程。',
            '报表 14（新生统计报表）默认自动打开当前学年，查看新生总人数、第 1 至 5 学期分布、课程汇总、报名渠道（线上与现场）及缴费状态，支持打印与导出表格。',
            '同价转课不重复开具新收据，系统会直接更新原学费收据并立即刷新班组人数；教师名单按字母顺序排列，教师端已提升为主导航一级菜单。确认任何付款凭证（课程、HSK 或合并订单）后都会自动打开针式收据打印窗口，后台自动同步取代手动刷新按钮。',
            '批量或个人调班会同步更新全部有效学费收据并校验实际写入行数，自动刷新教师端、教室通知单、教室查询与学员课表。转课与收银转课模式仅限更换课程（选择原课程会直接跳转至个人调班），修改教室也统一跳转个人调班。教室通知单支持仅按授课教师筛选名单。',
            '在 HSK / YCT 考试中心（自动顺序编号 1–7），校外考生仅显示正式准考号（如 H30001），悬停“查看证件复印件”即可预览图片；点击“7. 锁定/解锁考试级别”可管理全部 14 个级别（含实时已报名人数、总开关、分类筛选及一键全开/全锁）。',
            '在设置中管理账号、权限、审计日志（仅限非教师员工查看，遵循 PDPA 只追加防删除，支持服务端筛选学员活动并显示佛历时间）、教师考勤时间与方式（独立子菜单设置个人上下班时间、指纹/线上拍照且上下班均需拍照/双模式，随时可签退并记录早退分钟，报表 2 统一单表与单一 CSV 并支持悬停预览图片与定位）与请假审批（共 5 类请假且必须填写请假期间联系方式，可在铃铛菜单点击测试真实云端手机推送，支持每个账号最多 3 台设备及中文账号名，退出登录自动解绑当前设备，iPhone/iPad 需先添加到主屏幕）。'
          ],
          tip: '所有教务与教师列表均按学号升序排列。',
          kw: '报表 点名 权限 请假'
        },
        {
          num: 10, icon: 'fa-solid fa-bell', color: '#f59e0b', badge: '实时角标',
          title: '侧边栏待办角标提醒与手册快速搜索',
          where: '左侧菜单栏与使用手册搜索框',
          desc: '登录后无需逐个点开菜单，即可一眼掌握全部待办工作数量。',
          steps: [
            '财务与待审核凭证显示等待核验的转账凭证数量。',
            '教材邮寄显示待打包或待发货的订单数量。',
            '学生证打印显示已有照片且待打印实体卡的学生人数。',
            '教室管理仅在教室人数超过座位数时显示红色预警角标。',
            '在系统实时状态页输入关键词搜索时，手册会自动跳转至匹配教程卡片。',
            '所有下拉列表中的班级分组均按字母顺序排列（先排字母，再排数字），教务人员头像会跨设备自动同步。',
            '切换到尚未配置分组的新学期或新学年时，系统会自动复制上一学期的课程与分组结构供独立修改，新学期学生名单仍从 0 开始。',
            '管理员会在通知铃铛中收到去重后的控制台与网络错误提醒，并可打开报告窗口一键复制错误信息。',
            '学院公告推送现已同时覆盖已登录学员和未登录但已开启通知的设备，发布后会显示实际送达设备数量。'
          ],
          tip: '角标会在登录后自动加载，退出登录时自动清零。',
          kw: '角标 提醒 待审核 凭证 邮寄 打印 教室 超容 搜索 头像同步 分组排序 监控'
        }
      ];
    }
    return [
      {
        num: 1, icon: 'fa-solid fa-chart-pie', color: '#10b981', badge: 'จุดเริ่มต้น',
        title: 'ภาพรวมสถาบัน & ตรวจสอบเทอมที่เปิดรับสมัคร',
        where: 'เมนู: ภาพรวมสถาบัน | ทุกตำแหน่งตามสิทธิ์',
        desc: 'ก่อนเริ่มงานประจำวัน ให้ตรวจปีการศึกษา/ภาคเรียนที่เปิดรับสมัคร และเช็คตัวเลขสลิปรอตรวจสอบ',
        steps: [
          'ดูแถบปีการศึกษา/เทอมปัจจุบันด้านบนสุดของหน้าจอ (ใช้ร่วมกันทั้งระบบเจ้าหน้าที่และนักศึกษา)',
          'ใช้ปุ่มทางลัดเพื่อกระโดดไปยังหน้ารับสมัคร, ออกใบเสร็จ, สแกนตำรา หรือศูนย์การเงินได้ทันที',
          'ตรวจไฟสถานะ Realtime มุมบน (สีเขียว = เชื่อมต่อซิงค์สดปกติ)'
        ],
        tip: 'หากต้องเปลี่ยนเทอมกลาง ให้เปลี่ยนที่หน้าตั้งค่าเท่านั้น เพื่อให้ข้อมูลทั้ง 2 ระบบตรงกัน',
        kw: 'dashboard ภาพรวม เทอม realtime kpi'
      },
      {
        num: 2, icon: 'fa-solid fa-user-plus', color: '#0284c7', badge: 'บล็อกบัตรซ้ำ',
        title: 'รับสมัครนักศึกษาใหม่ & ถ่ายรูปพื้นหลังแดงเลือดหมู (AI)',
        where: 'Menu: New Student Enrollment | Admin, Registrar, Cashier',
        desc: 'ลงทะเบียน น.ศ. ใหม่พร้อมตรวจสอบเลขบัตร ปชช. Modulo-11, บล็อกเลขซ้ำระดับฐานข้อมูล และตัดพื้นหลังสีแดงเลือดหมูอัตโนมัติ',
        steps: [
          'เลือกสถานะ น.ศ. ใหม่ / เก่า ใน Step 0 แล้วกรอกเลขบัตรประชาชน 13 หลัก หรือพาสปอร์ต',
          'ถ่ายรูปด้วย Webcam หรืออัปโหลดไฟล์ ระบบ AI Studio จะเปลี่ยนพื้นหลังเป็นสีแดงเลือดหมูมาตรฐานสถาบัน',
          'กรอกข้อมูลติดต่อ/ฉุกเฉิน เลือกคอร์สเรียนและรอบเวลาที่เปิดสอนจริงของคอร์สนั้น',
          'กดบันทึกเพื่อสร้างรหัสนักศึกษา 7 หลัก (YY+T+NNNN เช่น 7010001)'
        ],
        tip: 'ระบบป้องกันเลขบัตรประชาชนซ้ำอัตโนมัติตั้งแต่ปี 2569 เป็นต้นไป',
        kw: 'enroll รับสมัคร ถ่ายรูป พื้นหลังแดงเลือดหมู บัตรซ้ำ ai'
      },
      {
        num: 3, icon: 'fa-solid fa-magnifying-glass', color: '#f59e0b', badge: 'ดรอป & กลับเรียน',
        title: 'ค้นหาประวัติ ดรอปเรียน & กลับเข้าเรียนข้ามเทอม',
        where: 'เมนู: ค้นหาและประวัตินักศึกษา | ทุกตำแหน่งตามสิทธิ์',
        desc: 'ค้นหาทันทีด้วยรหัส ชื่อ เบอร์โทร หรือแตะบัตร RFID พร้อมจัดการสถานะดรอปเรียนและกลับเข้าเรียน',
        steps: [
          'พิมพ์คำค้นหรือแตะบัตร MIFARE RFID ที่เครื่องอ่านเพื่อเปิดประวัติ น.ศ. (วางเมาส์บนรูปเพื่อขยายดู) และใช้ตัวกรองประเภท น.ศ. หรือป้าย "น.ศ.ใหม่" / "ต่อคอร์ส" เพื่อแยกนักศึกษาใหม่กับนักศึกษาเก่าที่คงรหัสประจำตัวเดิม ใต้จำนวนคนจะแสดงว่ามีใบเสร็จค่าเล่าเรียนของปีนั้นกี่คน (ตรงกับแดชบอร์ด) และยังไม่มีกี่คน',
          'กดแก้ไขข้อมูลติดต่อ/ที่อยู่ หรือตรวจประวัติใบเสร็จและสถานะบัตรจริงได้ในหน้าเดียว',
          'การดรอปเรียน ย้ายคอร์ส และคืนสภาพ รวมไว้ที่เมนูย่อย "เปลี่ยนคอร์สและเลื่อนภาคการเรียน" ในหมวดงานทะเบียน (พร้อมเมนูย่อย "สรุปจำนวนนักศึกษาดรอปเรียน" และปุ่มส่งออก CSV) การโอนย้ายกลุ่มแบบชุดแสดงสรุปภาพรวมก่อนกดยืนยัน และทุกการลบข้อมูลใช้หน้าต่างยืนยันรายละเอียดกิจกรรมแทน PIN',
          'เมื่อคืนสภาพนักศึกษาดรอปเรียน สถานะจะเปลี่ยนกลับมาเป็น "กำลังเรียน" เสมอ พร้อมล็อกคอร์สเดิมและให้เจ้าหน้าที่เลือกรอบเวลา กลุ่มเรียน และห้องเรียนใหม่ได้ทันที'
        ],
        tip: 'น.ศ. ที่ดรอปเรียนจะถูกซ่อนจากใบเช็คชื่ออาจารย์อัตโนมัติจนกว่าจะกลับเข้าเรียน',
        kw: 'search ค้นหา rfid ดรอป กลับเข้าเรียน ข้ามเทอม hover'
      },
      {
        num: 4, icon: 'fa-solid fa-graduation-cap', color: '#8b5cf6', badge: 'ความจุ & แยกกลุ่ม',
        title: 'คอร์สเรียน รูปแบบการเรียน & จัดการห้องเรียน',
        where: 'เมนู: คอร์สเรียน และ จัดการห้องเรียน | แอดมิน, ฝ่ายวิชาการ, ทะเบียน',
        desc: 'กำหนดรูปแบบการเรียนรายคอร์ส ดูความจุห้องแบบเรียลไทม์ (X/Y คน) และแยกกลุ่มเรียนจากกลุ่มใหญ่',
        steps: [
          'ในเมนู "ข้อมูลรายวิชาที่เปิดสอน" สามารถติ๊กเลือกคอร์สเปิดสอนล่วงหน้าได้ครบ 5 เทอม (Auto-Save) โดยไม่กระทบเทอมที่เปิดอยู่ (ทั้งหน้าออกใบเสร็จและระบบนักศึกษาจะกรองเฉพาะคอร์สที่เปิดในเทอมปัจจุบันอัตโนมัติ) ในเมนู "กำหนดเทอมการศึกษา" นักศึกษาเก่าและนักศึกษาใหม่มีกล่องตั้งค่าแยกอิสระจากกันทั้งหมด (แยกโหมดเปิด-ปิด ข้อความประกาศ และตารางวันที่ 5 เทอม ไม่ใช้ร่วมกัน) พร้อมตารางวันเปิดเรียนรายรอบสำหรับใบเสร็จครบ 5 เทอมในปีเดียว (แปลงวันที่ภาษาไทยเดิมให้อัตโนมัติ) ระบบแยกนักศึกษาเก่าและนักศึกษาใหม่อัตโนมัติจากรหัสประจำเทอมและประวัติการชำระค่าเล่าเรียน (ใช้ช่วงเวลารับสมัครตามกลุ่ม คิดค่าแรกเข้าครั้งเดียว และยกเว้นค่าปรับล่าช้าให้นักศึกษาใหม่) เมื่อเปลี่ยนเทอมปัจจุบัน ระบบจะดึงค่าที่ตั้งล่วงหน้าไว้ทั้ง 4 ส่วนมาใช้งานทันที ในเมนู "ค่าธรรมเนียมและส่วนลด" ปรับเป็นแบบแถว (ไม่มีคำว่าคอร์สเด็ก/ผู้ใหญ่) พร้อมสวิตช์เปิด/ปิดการใช้งานค่าแรกเข้าและค่าจัดส่งตำราเรียนแบบ Auto-Save ตัวเลือกรูปแบบคิดค่าจัดส่ง ตารางจัดหมวดหมู่ส่วนลดและค่าปรับรายคอร์สที่บันทึกอัตโนมัติ (ไม่มีปุ่มบันทึกซ้ำ) รายการค่าธรรมเนียมเพิ่มเติมเดิม และตารางวันส่วนลดและค่าปรับ 5 เทอม (ทุกระบบตัดรอบเวลาเที่ยงคืน 00:00 น. เวลาไทย)',
          'ในเมนู "จัดการห้องเรียน" นำจำนวนที่นั่งออกเพื่อให้ดูง่าย; ใบเสร็จรับเงิน ประวัติการศึกษา และหน้าสรุปต่างๆ แสดงรหัสคอร์สเรียน (เช่น C1001) เป็นหลักเพื่อความกระชับ',
          'หากกลุ่ม A มีคนเกิน (เช่น 50 คน) ใช้เครื่องมือแยก/โอนย้ายกลุ่มเรียนเพื่อแบ่งเป็น B 25 และ C 25 ได้ทันที',
          'ก่อนลบห้องเรียน ระบบจะแจ้งเตือนหากยังมีคอร์สใช้งานห้องนั้นอยู่',
          'เมื่อเจ้าหน้าที่จัดห้องเรียนหรือเปลี่ยนอาจารย์ผู้สอนในหน้าคอร์สเรียน ตารางอาจารย์ หรือมอบหมายครูแบบกลุ่ม ระบบจะซิงก์ลงใบเสร็จค่าเล่าเรียนเดิมที่ตรงคอร์ส รอบเวลา และกลุ่มเรียนให้อัตโนมัติ พร้อมอัปเดตหน้าตรวจสอบประวัตินักศึกษาแบบเรียลไทม์',
          'ทุกการแก้ไขด้านค่าธรรมเนียม ส่วนลด ห้องเรียน สลิป HSK/YCT ประกาศ ศูนย์ข้อมูลกลาง และสถานะนักศึกษาจะซิงก์แบบเรียลไทม์ไปยังเครื่องเจ้าหน้าที่ทุกเครื่องและระบบนักศึกษาโดยอัตโนมัติ'
        ],
        tip: 'การกำหนดรูปแบบเรียนรายคอร์สจะไปล็อกฝั่งระบบนักศึกษาอัตโนมัติ ลดปัญหา น.ศ. เลือกผิด',
        kw: 'courses คอร์ส ห้องเรียน ความจุ แยกกลุ่ม โอนย้าย รูปแบบการเรียน'
      },
      {
        num: 5, icon: 'fa-solid fa-id-card', color: '#d97706', badge: 'คิวบัตร & พิมพ์กลุ่ม',
        title: 'คิวรอออกบัตร & พิมพ์บัตรนักศึกษา CR-80 (เดี่ยว/กลุ่ม)',
        where: 'Menu: Student ID Card | Admin, Registrar',
        desc: 'แสดงรายชื่อ น.ศ. ที่ยังไม่ออกบัตร และสั่งพิมพ์บัตรพลาสติกแข็ง CR-80 แบบปลอดภัยไม่ดึงรูปมั่ว (สูงสุด 30 ใบ/รอบ)',
        steps: [
          'เปิดเมนูออกบัตร ดูตาราง "คิวรอออกบัตร" (วางเมาส์ที่รูปเพื่อขยายตรวจสอบตัวตนก่อนพิมพ์)',
          'เลือกรายคน หรือติ๊กเลือกสูงสุด 30 คนเพื่อพิมพ์กลุ่ม (1 ใบ = 1 หน้า CR-80 ขนาด 85.6×54 มม.)',
          'ปรับ Offset แกน X/Y ให้ตรงเครื่องพิมพ์ และแตะบัตรเปล่าที่หัวอ่านเพื่อผูก RFID UID',
          'สั่งพิมพ์ตรงออกเครื่องพิมพ์บัตร CR-80 ระบบจะใช้ AI ปรับพื้นหลังรูปเป็นสีแดงเลือดหมูอัตโนมัติเฉพาะตอนพิมพ์เท่านั้น โดยไม่เปลี่ยนหรือเขียนทับรูปโปรไฟล์ฝั่งนักศึกษา และแจ้งเตือนไปยังระบบนักศึกษาอัตโนมัติ'
        ],
        tip: 'กฎเหล็ก PDPA: ห้ามพิมพ์เลขบัตรประชาชนหรือพาสปอร์ตลงบนหน้าบัตรนักศึกษาเด็ดขาด',
        kw: 'card ออกบัตร พิมพ์บัตร cr-80 rfid คิวรอออกบัตร พิมพ์กลุ่ม'
      },
      {
        num: 6, icon: 'fa-solid fa-receipt', color: '#10b981', badge: 'หัวเข็ม + A5',
        title: 'แคชเชียร์ใบเสร็จ (หัวเข็ม 5.5"×8" & A5) + ตรวจสลิป',
        where: 'Menu: Receipts & Financial Hub | Admin, Cashier',
        desc: 'ออกใบเสร็จได้ทั้งกระดาษต่อเนื่องหัวเข็ม 5.5"×8" และขนาด A5 พร้อม Slip Hover Popover ในคิวตรวจสลิป',
        steps: [
          'เลือกนักศึกษา ประเภทรายการ (ค่าเล่าเรียน/ตำรา/สอบ) คอร์ส รอบเวลา และกลุ่มเรียน (ถ้าว่างระบบใส่กลุ่ม A ให้อัตโนมัติ)',
          'ตรวจยอดค่าเล่าเรียน ค่าธรรมเนียมอื่นๆ ส่วนลด และวิธีชำระเงิน แล้วกดบันทึกออกใบเสร็จ',
          'เลือกกด "พิมพ์ใบเสร็จ (หัวเข็ม 5.5"×8")" หรือ "พิมพ์ขนาด A5" ได้ทั้งแถบหลังบันทึกและหน้าต่างประวัติใบเสร็จ',
          'ใน Financial Hub เมนูรอตรวจสลิป แสดงแบบการ์ดกริด (3 การ์ด/แถวบนจอกว้าง, 2 บนจอกลาง, 1 บนมือถือ) รูปสลิปใหญ่ด้านบนคลิกขยายได้ พร้อมป้ายสถานะ/จำนวนสลิป รหัสคอร์ส/รูปแบบเรียน/กลุ่ม แบนเนอร์เทียบราคาฐานข้อมูลอัตโนมัติ (เตือนสีแดงทันทีเมื่อยอดที่ส่งมาไม่ตรงราคาจริงในระบบ) ปุ่มอนุมัติเต็มความกว้าง "+ แนบสลิปเพิ่ม" ปฏิเสธ ลบ (ยืนยันรายละเอียดโดยไม่ต้องใช้ PIN) โทร และ LINE ครบในการ์ดเดียว'
        ],
        tip: 'เมื่อปฏิเสธสลิป ระบบจะส่งแจ้งเตือนไปยังหน้าแรกและกระดิ่งของนักศึกษาให้ส่งสลิปใหม่ได้ทันที ไฟล์สลิปที่อัปโหลดแล้วถูกล็อกไม่ให้เขียนทับย้อนหลัง ทั้งระบบนักศึกษาและสมัครสอบ HSK/YCT บุคคลภายนอกบังคับใช้สลิปโอนเงินต้นฉบับที่มี QR ธนาคารจริง และการปิดกะรายวันจะล็อกทันทีหลังบันทึก (แก้ไขได้เฉพาะ Admin เท่านั้น; ค่าจัดส่งตำราคิดตามจำนวนเล่มหรืออัตราเหมาตามที่ตั้งค่าไว้)',
        kw: 'receipt ใบเสร็จ หัวเข็ม a5 ตรวจสลิป ปฏิเสธสลิป hover popover financial'
      },
      {
        num: 7, icon: 'fa-solid fa-book-bookmark', color: '#06b6d4', badge: 'One-Time QR',
        title: 'สแกน QR ตรวจรับตำราเรียน',
        where: 'เมนู: ตรวจรับตำราเรียน | เจ้าหน้าที่, ธุรการ, แอดมิน',
        desc: 'สแกน QR Code จากใบเสร็จเพื่อจ่ายตำราได้ 1 ครั้ง ป้องกันรับซ้ำ 100% (ทุกสถานะที่ชำระเงินแล้วรับได้)',
        steps: [
          'กดเปิดกล้องสแกนเนอร์ แล้วส่อง QR Code บนใบเสร็จกระดาษหรือหน้าจอระบบนักศึกษา',
          'ตรวจสอบรายการตำราที่ระบบแสดงว่าได้รับสิทธิ์',
          'มอบตำราให้นักศึกษาแล้วกด "ยืนยันการจ่ายตำรา" เพื่อล็อกสิทธิ์แบบ One-Time Claim'
        ],
        tip: 'หากใบเสร็จเคยรับไปแล้ว ระบบจะขึ้นเตือนสีแดงทันทีเพื่อป้องกันการรับซ้ำ',
        kw: 'textbook ตำรา สแกน qr one-time claim รับหนังสือ'
      },
      {
        num: 8, icon: 'fa-solid fa-boxes-packing', color: '#6366f1', badge: 'กรองปี & สอบ HSK',
        title: 'จัดส่งพัสดุ & ตั้งค่าวันเปิด-ปิดสอบ HSK/YCT แบบกลุ่ม',
        where: 'เมนู: พัสดุและจัดส่ง และ ตั้งค่าสอบ | เจ้าหน้าที่, แอดมิน',
        desc: 'พิมพ์ใบปะหน้าพัสดุพร้อมกรองตามปี (คงพัสดุค้างส่งข้ามปีไม่หาย) และตั้งวันรับสมัครสอบ HSK/YCT ทุกเลเวลได้ในคลิกเดียว',
        steps: [
          'ในเมนูจัดส่ง เลือกปีการศึกษาที่ต้องการ (พัสดุที่ยังไม่จัดส่งจากปีก่อนจะแสดงค้างไว้เสมอเพื่อไม่ให้ตกหล่น)',
          'ติ๊กเลือกรายการ ตรวจที่อยู่/เบอร์โทร พิมพ์ใบปะหน้า (สูงสุด 50 รายการ/ครั้ง) หรือส่งออกข้อมูลเป็นไฟล์ Excel / CSV แล้วกดยืนยันจัดส่งเพื่อแจ้งเตือน น.ศ.',
          'ในเมนูศูนย์สอบ HSK / YCT สามารถดูรายชื่อรายปี ตรวจสลิปสอบ HSK/YCT แยกเฉพาะ ตั้งค่ารอบสอบและอัตราค่าจัดส่งผลสอบ (เหมาจ่ายต่อใบเสร็จ) พิมพ์ใบปะหน้าจัดส่งผลสอบ (A4 8 ใบ/แผ่น) ในเมนูย่อย "6. จัดส่งผลสอบ HSK/YCT" ซึ่งเปลี่ยนสถานะเป็น "พิมพ์ใบปะหน้าแล้ว" อัตโนมัติหลังสั่งพิมพ์เพื่อป้องกันพิมพ์ซ้ำ เอาเมาส์ชี้ปุ่ม "ดูสำเนาบัตร" เพื่อเปิดตัวอย่างได้ทันที และเมื่ออนุมัติสลิปบุคคลภายนอกระบบจะออกใบเสร็จกระดาษต่อเนื่อง (Dot-Matrix) พร้อมปุ่มพิมพ์ให้อัตโนมัติ (หน้าศูนย์การเงินการ์ดค่าสมัครสอบ HSK/YCT แยกยอด น.ศ. OCA และบุคคลภายนอกให้แล้ว)'
        ],
        tip: 'ระบบสอบมีครบ 14 ระดับมาตรฐาน (HSK1–6 Paper, HSK3–6 Com, YCT1–4 Paper) แสดงครบทุกรอบทั้งหน้านักศึกษาและหน้าบุคคลภายนอกพร้อมป้ายบอกวันเปิดรับสมัครหรือปิดรับสมัคร (ล็อกอัตโนมัติหากนอกช่วงเวลา) รันเลขรายเดือนรีเซ็ต 0001 ทุกเดือน (YYYY-MM) หน้าตรวจสลิปศูนย์สอบ HSK/YCT แสดงเป็นการ์ดแบบเดียวกับสมัครเรียนทั่วไป (รูปสลิปด้านบน ชี้เมาส์ขยาย Popover ทันที ข้อมูลผู้สมัครอยู่ด้านล่างสลิป) ไฟล์ CSV ผู้สอบ HSK/YCT แปลงชื่ออังกฤษเป็นตัวพิมพ์ใหญ่และล็อกวันเกิดแบบ ค.ศ. YYYY-MM-DD มีขีดกลางเสมอใน Excel หน้ารายงานสรุปรายรับติ๊กค่าเริ่มต้น 18 หัวข้ออัตโนมัติ (รวมส่วนลดอื่นๆ และค่าทำบัตรชำรุด/สูญหายเข้ากับค่าส่งผลสอบ+ค่าส่งตำราเป็นคอลัมน์ "ค่าอื่นๆ" ใน CSV ทันที)',
        kw: 'shipping พัสดุ ใบปะหน้า hsk yct สอบ วันเปิดปิด apply all'
      },
      {
        num: 9, icon: 'fa-solid fa-chart-line', color: '#0ea5e9', badge: '7 รายงาน + RBAC',
        title: 'ศูนย์รายงานสถิติ 7 ด้าน, ตั้งค่าสิทธิ์ & วันลาเจ้าหน้าที่',
        where: 'เมนู: ศูนย์รายงานสถิติ และ ตั้งค่าระบบ | ฝ่ายวิชาการ, แอดมิน',
        desc: 'รายงานทุกเมนูแยกตามปี/เทอมชัดเจน (ไม่มีข้อมูลปีเก่าปนปีใหม่) พร้อมรายงานเช็คชื่อที่รองรับ น.ศ. ลงหลายคอร์ส',
        steps: [
          'เลือกปีการศึกษาและเทอมในศูนย์รายงานก่อนพิมพ์หรือส่งออก (เอกสารกระทรวงรายปีจะนับเฉพาะนักศึกษาที่มีใบเสร็จหรือคอร์สเรียนแล้วให้ตรงกับยอดหน้าแดชบอร์ด และส่งออกเป็นไฟล์ CSV ปุ่มเดียวที่ป้องกันด้วย PIN)',
          'รายงานที่ 4 (ติดตามเช็คชื่อ) แสดงครบทุกคอร์สที่ น.ศ. ชำระเงินแล้ว และกรอง น.ศ. ดรอป/รอตรวจสลิปออกอัตโนมัติ',
          'รายงานที่ 10 (รายงานนักศึกษาใหม่) เปิดแสดงข้อมูลปีการศึกษาปัจจุบันโดยอัตโนมัติ แยกตามเทอม 1–5 คอร์สเรียน ช่องทางสมัคร (ออนไลน์/เคาน์เตอร์) และสถานะชำระเงิน พร้อมปุ่มรีเฟรช พิมพ์ A4 และส่งออก CSV',
          'การย้ายคอร์สที่ราคาเท่าเดิมจะไม่ออกใบเสร็จใหม่ โดยระบบจะอัปเดตใบเสร็จค่าเล่าเรียนเดิมและปรับยอดจำนวนนักศึกษาในกลุ่มเดิม/กลุ่มใหม่ทันที รายชื่อครูผู้สอนเรียงตามตัวอักษร เมนูระบบสำหรับครูผู้สอนเป็นเมนูหลักระดับบนสุดแล้ว เมื่ออนุมัติสลิปทุกประเภท (คอร์สเรียน HSK หรือรวมใบเสร็จ) ระบบจะเปิดหน้าพิมพ์ใบเสร็จ Dot-Matrix ทันที และซิงค์ข้อมูลเบื้องหลังอัตโนมัติแทนปุ่มรีเฟรช',
          'การโอนย้ายกลุ่มเรียน (แบบชุดหรือรายบุคคล) จะซิงก์ทุกใบเสร็จค่าเล่าเรียนที่ใช้งานอยู่ ตรวจสอบจำนวนแถวที่บันทึกจริง อัปเดตรายชื่อในหน้าครูผู้สอน ใบแจ้งห้องเรียน (เปลี่ยนกลุ่มหรืออาจารย์เพื่อดึงห้องและรายชื่อทันที) หน้าตรวจสอบห้องเรียน และตารางเรียนนักศึกษาอัตโนมัติ',
          'เมนู "ย้ายคอร์ส" และโหมดย้ายคอร์สหน้าออกใบเสร็จใช้สำหรับเปลี่ยนเป็นคอร์สใหม่เท่านั้น หากเลือกคอร์สเดิมระบบจะบล็อกและมีปุ่มลัดพาไปหน้า "โอนย้ายกลุ่มเรียน (รายบุคคล)" ทันที เช่นเดียวกับปุ่ม "เปลี่ยนห้องเรียน" เพื่อให้กลุ่ม ห้อง และอาจารย์ผู้สอนอัปเดตพร้อมกันทุกจุด (หน้าใบแจ้งห้องเรียนสามารถเลือกกรองเฉพาะชื่ออาจารย์ผู้สอนได้โดยไม่ต้องเลือกคอร์ส เลือกคอลัมน์พิมพ์ A4 หรือส่งออก CSV ด้วย Checkbox รวมถึง Line ID ได้เองตามลำดับที่ติ๊ก และเลือก "-- ทุกคอร์สในเทอมนี้ --" ในช่องเลือกคอร์สแล้วกดปุ่มพิมพ์ A4 หรือปุ่มส่งออก CSV ปุ่มเดียวเพื่อดึงครบทุกกลุ่มในครั้งเดียว; รายงานข้อ 9 ใช้ดูรวมรายชื่อนักศึกษาที่ดรอปเรียน/พักการเรียน และย้ายเทอม/ย้ายกลุ่ม)',
          'ในเมนูศูนย์สอบ HSK / YCT (เรียงเลขอัตโนมัติ 1–7) บุคคลภายนอกแสดงเฉพาะรหัสผู้สมัครสอบจริง (เช่น H30001) ชี้เมาส์ที่ปุ่ม "ดูสำเนาบัตร" ในหน้ารายชื่อเพื่อขยายดูภาพทันที และกดเมนู "7. ล็อก/ปลดล็อกระดับสอบ HSK/YCT" เพื่อคุมครบทั้ง 14 ระดับ (พร้อมสวิตช์หลัก แท็บกรอง และปุ่มเปิด/ล็อกทุกระดับ) ผู้สมัครภายนอกสามารถสลับแท็บ "ตรวจสอบสถานะ / ส่งสลิปใหม่" เพื่อติดตามผลและส่งสลิปใหม่ได้ตลอดเวลา (วันที่สอบแสดงเป็น ค.ศ.) ทั้งนี้ใบเสร็จจัดส่งผ่านระบบนักศึกษาเท่านั้น (การเงิน & พัสดุ) และซ่อนการ์ดโควตาอีเมลหน้าแดชบอร์ดแล้ว',
          'ศูนย์รายงานสถิติเรียงเลขใหม่อัตโนมัติ 1–10 (ซ่อนตรวจสอบห้องเรียนและย้ายสรุปดรอปไปใต้เมนูเปลี่ยนคอร์สและเลื่อนภาคการเรียนแล้ว) และรายงาน "6. สรุปการจำแนกนักศึกษาตามรายวิชา" ซ่อนยอดรายรับและตัวกรองด้านบนออกให้ดูง่าย',
          'ในหน้าตั้งค่า จัดการบัญชีพนักงาน RBAC ตรวจสอบประวัติการใช้งาน (จำกัดเฉพาะเจ้าหน้าที่ที่ไม่ใช่ครูผู้สอน ป้องกันการลบย้อนหลังแบบ Append-Only PDPA กรองกิจกรรมนักศึกษาจากฐานข้อมูลโดยตรง และแสดงเวลาไทย พ.ศ. ในหน้าต่างรายละเอียด) ตั้งค่าเวลาเข้า-ออกครู (เมนูย่อยแยกเฉพาะ กำหนดเวลารายบุคคล โหมดสแกนนิ้ว/แนบภาพ Online ทั้งเข้างานและออกงาน/ทั้ง 2 ระบบ ปุ่มออกงานกดได้ตลอดพร้อมบันทึกออกก่อนเวลา รายงาน 2 รวมตารางเดียวและ CSV เดียวพร้อม Popup Over ดูรูปและพิกัด) และอนุมัติวันลา (มี 5 ประเภทการลา โดยบังคับกรอกช่องทางติดต่อระหว่างลา และกดปุ่ม "ทดสอบ" ที่กระดิ่งเพื่อยิงทดสอบ Cloud Push จริง รองรับสูงสุด 3 อุปกรณ์ต่อบัญชีรวมบัญชีชื่อจีน ตัดการเชื่อมต่ออัตโนมัติเมื่อออกจากระบบ และ iPhone/iPad ต้องเพิ่มแอปลงหน้าจอโฮมก่อน)',
          'การรีเซ็ตรหัสผ่านทำโดย Admin เท่านั้น (ปิดการรีเซ็ตด้วยตนเองเพื่อความปลอดภัย)'
        ],
        tip: 'รายชื่อรหัสนักศึกษาในทุกเมนูทั้งระบบเจ้าหน้าที่และอาจารย์จะเรียงจากน้อยไปมากเสมอ',
        kw: 'report รายงาน เช็คชื่อ หลายคอร์ส rbac วันลา settings audit'
      },
      {
        num: 10, icon: 'fa-solid fa-bell', color: '#f59e0b', badge: 'แจ้งเตือนอัตโนมัติ',
        title: 'ป้ายแจ้งเตือนคิวงานบนเมนูซ้าย & การค้นหาคู่มืออัตโนมัติ',
        where: 'แถบเมนูซ้าย และ ช่องค้นหาในคู่มือการใช้งาน',
        desc: 'เห็นจำนวนงานค้างทันทีหลังเข้าสู่ระบบ โดยไม่ต้องคลิกเปิดเช็คทีละเมนู',
        steps: [
          'การเงินและใบเสร็จ / รอตรวจสลิป: แสดงจำนวนสลิปโอนเงินที่รอเจ้าหน้าที่ตรวจสอบ',
          'พัสดุและตำราเรียน / บริการจัดส่งตำราเรียน: แสดงจำนวนรายการตำราที่รอจัดส่ง',
          'งานทะเบียน / ออกบัตรนักศึกษา: แสดงจำนวนนักศึกษาที่มีรูปถ่ายแล้วและรอพิมพ์บัตรแข็ง',
          'หลักสูตรและวิชาการ / จัดการห้องเรียน: แสดงป้ายสีแดงเฉพาะเมื่อมีห้องเรียนจำนวนคนเกินความจุ',
          'เมื่อพิมพ์คำค้นหาจากแท็บสถานะระบบในคู่มือ ระบบจะสลับไปยังหัวข้อคู่มือที่ตรงกันอัตโนมัติ',
          'กลุ่มเรียนในทุกเมนูเรียงตามตัวอักษรอัตโนมัติ (A–Z ก่อน ตามด้วยตัวเลข) และรูปโปรไฟล์เจ้าหน้าที่ซิงค์ข้ามอุปกรณ์อัตโนมัติเมื่อล็อกอินเครื่องอื่น',
          'เมื่อเข้าสู่ภาคเรียนหรือปีการศึกษาใหม่ที่ยังไม่มีผังกลุ่ม ระบบจะคัดลอกผังคอร์สและกลุ่มเรียนจากเทอมล่าสุดมาให้แก้ไขแยกเป็นรายปีโดยอัตโนมัติ (รายชื่อนักศึกษาเริ่มที่ 0 และไม่ทับข้อมูลปีเก่า)',
          'ผู้ดูแลระบบจะได้รับการแจ้งเตือนปัญหา Console และ Network Error แบบไม่ซ้ำในกระดิ่งแจ้งเตือน พร้อมปุ่มคัดลอกรายงานส่งตรวจสอบ',
          'การประชาสัมพันธ์ถึงทุกคนจะส่งแจ้งเตือนไปยังทั้งนักศึกษาที่ล็อกอินแล้วและเครื่องที่ติดตั้งแอปไว้แต่ยังไม่ได้ล็อกอิน (ที่กดเปิดรับข่าวสาร) พร้อมแสดงจำนวนอุปกรณ์ที่ส่งถึงจริง'
        ],
        tip: 'ป้ายแจ้งเตือนจะโหลดอัตโนมัติหลังเข้าสู่ระบบ และล้างเป็นศูนย์ทันทีเมื่อออกจากระบบ',
        kw: 'badge ป้ายแจ้งเตือน รอตรวจสลิป จัดส่งตำรา ออกบัตร ห้องเรียนเกินความจุ ค้นหาคู่มือ รูปโปรไฟล์ข้ามเครื่อง เรียงกลุ่ม เฝ้าระวัง error'
      }
    ];
  }

  function buildTeacherGuides(lang) {
    if (lang === 'en') {
      return [
        { num: 1, icon: 'fa-solid fa-mobile-screen-button', color: '#10b981', badge: 'Mobile Ready', title: 'Login & Check Daily Teaching Schedule', where: 'Menu: Teacher Portal | Teachers, Admin', desc: 'Open the Staff Portal on mobile or tablet and sign in with your teacher account.', steps: ['Sign in with your assigned username and password.', 'Select the current schedule and course/group dropdown (shows only classes assigned to you).', 'Verify the room number and class time before starting attendance.'], tip: 'If your class group is missing, ask Admin to check course-group instructor mapping.', kw: 'teacher login schedule mobile' },
        { num: 2, icon: 'fa-solid fa-user-check', color: '#0284c7', badge: 'Auto-Save', title: 'Take Student Attendance (Sorted by ID)', where: 'Menu: Teacher Portal | Teachers', desc: 'Mark Present, Late, Leave, or Absent with real-time auto-save to the cloud.', steps: ['Choose the class date, schedule, and course/group using the Multi-Group Switcher pills (active group banner always highlights the current class to prevent cross-group mistakes).', 'Students appear sorted by Student ID ascending and matched strictly by Staff Full Name; newly added students show an amber [New in Group • Pending Contact] badge — tap it to mark acknowledged immediately.', 'Tap Present / Late / Leave / Absent (or Mark All Present) and add notes if needed.', 'Wait for auto-save confirmation — changes sync immediately to Report 4.'], tip: 'If you see an amber [No Group] badge next to a student, ask Academic staff to assign their class group.', kw: 'teacher attendance check-in auto-save' },
        { num: 3, icon: 'fa-solid fa-clock', color: '#f59e0b', badge: 'GPS / Work Log', title: 'Work Time Check-In / Check-Out & Leave', where: 'Menu: Teacher Portal | Teachers', desc: 'Record teaching arrival/departure times accurately for payroll verification.', steps: ['Allow browser GPS permission when prompted (required for on-campus check-in).', 'Tap Check-In on arrival and Check-Out after finishing class.', 'Submit leave requests with supporting attachment if unavailable.'], tip: 'Timestamps are recorded by the cloud server to prevent manual tampering.', kw: 'teacher check-in time log gps leave' }
      ];
    }
    if (lang === 'zh') {
      return [
        { num: 1, icon: 'fa-solid fa-mobile-screen-button', color: '#10b981', badge: '移动端适配', title: '登录并查看当日课表', where: '菜单：教师端 | 教师、管理员', desc: '在手机或平板打开教务系统并使用教师账号登录。', steps: ['输入分配的教师账号和密码登录。', '选择课程时段与班组（仅显示本人负责的班级）。', '上课前核对教室与上课时间。'], tip: '如未看到本人班组，请联系教务管理员核对排课绑定。', kw: '教师 登录 课表 手机' },
        { num: 2, icon: 'fa-solid fa-user-check', color: '#0284c7', badge: '自动保存', title: '课堂点名（按学号升序排列）', where: '菜单：教师端 | 教师', desc: '支持出勤、迟到、请假、缺勤一键点名并实时同步至云端。', steps: ['通过多班组切换标签选择日期、时段与班组（顶部横幅明确显示当前班组，防止误点名或误联系）。', '系统按学号升序显示已缴费学员；新入组学员会显示黄色待联系提醒标签，教师点击后立即切换为“已确认”。', '点击对应状态或“全部出勤”，并可填写备注。', '系统自动保存并实时同步至报表 4。'], tip: '若姓名旁显示黄色 [未指定班组] 标签，请提醒教务人员补全班组。', kw: '教师 点名 自动保存' },
        { num: 3, icon: 'fa-solid fa-clock', color: '#f59e0b', badge: 'GPS 考勤', title: '上下班打卡与请假申请', where: '菜单：教师端 | 教师', desc: '准确记录授课考勤时间供教学与薪资统计使用。', steps: ['按提示允许浏览器定位权限（GPS）。', '到校点击签到，下课点击签退。', '如需请假，填写日期并上传证明附件提交审批。'], tip: '打卡时间由云端服务器记录，防止手动篡改。', kw: '教师 打卡 定位 请假' }
      ];
    }
    return [
      { num: 1, icon: 'fa-solid fa-mobile-screen-button', color: '#10b981', badge: 'ใช้งานบนมือถือ', title: 'เข้าสู่ระบบ & ดูตารางสอนของตนเอง', where: 'เมนู: พอร์ทัลอาจารย์ | อาจารย์ผู้สอน, แอดมิน', desc: 'เปิดระบบผ่านสมาร์ทโฟนหรือแท็บเล็ต เพื่อตรวจสอบรอบเวลา ห้องเรียน และกลุ่มที่รับผิดชอบ', steps: ['ล็อกอินด้วยบัญชีอาจารย์ที่ได้รับจากแอดมิน', 'เลือกรอบเวลาเรียนและคอร์ส/กลุ่มเรียน (ระบบแสดงเฉพาะห้องที่ตนเองสอน)', 'ตรวจสอบห้องเรียนและจำนวนนักศึกษาก่อนเริ่มเช็คชื่อ'], tip: 'หากไม่พบห้องสอนของตน ให้แจ้งฝ่ายวิชาการตรวจสอบการผูกชื่อผู้สอนกับกลุ่มเรียน', kw: 'teacher อาจารย์ ตารางสอน มือถือ' },
      { num: 2, icon: 'fa-solid fa-user-check', color: '#0284c7', badge: 'บันทึกอัตโนมัติ', title: 'เช็คชื่อนักศึกษา (เรียงรหัสน้อยไปมาก)', where: 'เมนู: พอร์ทัลอาจารย์ | อาจารย์ผู้สอน', desc: 'แตะเลือกสถานะ มา / สาย / ลา / ขาด ระบบบันทึกขึ้นคลาวด์ทันทีและซิงค์ตรงเข้าสู่รายงานที่ 4 ของเจ้าหน้าที่', steps: ['เลือกวันที่สอน รอบเวลา และกดปุ่มแท็บแยกกลุ่มเรียนด้านบน (มีแถบย้ำกลุ่มที่กำลังเปิดอยู่เพื่อป้องกันเช็คชื่อหรือติดต่อผิดกลุ่ม)', 'รายชื่อเรียงตามรหัส น.ศ. จากน้อยไปมาก และมีป้ายสีส้ม [น.ศ. ใหม่เข้ากลุ่ม • รอติดต่อ] เมื่อครูคลิกดูจะเปลี่ยนเป็น [รับทราบแล้ว] ทันที', 'แตะเลือกสถานะรายคน หรือกด "มาทั้งหมด" พร้อมพิมพ์หมายเหตุได้ตามต้องการ', 'รอสักครู่ระบบจะบันทึกอัตโนมัติและซิงค์ขึ้นรายงานเจ้าหน้าที่ทันที'], tip: 'หากพบป้ายสีเหลือง [ยังไม่ระบุกลุ่ม] แปลว่าใบเสร็จเดิมยังไม่ได้ระบุกลุ่มเรียน ให้แจ้งเจ้าหน้าที่เข้าไปแก้ไข', kw: 'teacher เช็คชื่อ เรียงรหัส อัตโนมัติ' },
      { num: 3, icon: 'fa-solid fa-clock', color: '#f59e0b', badge: 'GPS & วันลา', title: 'ลงเวลาเข้า-ออกงาน & ส่งใบลา', where: 'เมนู: พอร์ทัลอาจารย์ | อาจารย์ผู้สอน', desc: 'บันทึกเวลาปฏิบัติงานจริงอ้างอิงจากเซิร์ฟเวอร์เพื่อสรุปชั่วโมงสอนและค่าตอบแทน', steps: ['อนุญาตสิทธิ์ตำแหน่ง GPS เมื่อเบราว์เซอร์สอบถาม', 'กดปุ่มเข้างานเมื่อถึงสถาบัน และออกงานเมื่อเสร็จสิ้นการสอน', 'กรณีลาสอน ให้ส่งใบลาพร้อมแนบหลักฐานผ่านเมนูแจ้งลา'], tip: 'เวลาเข้า-ออกงานอ้างอิงจากเซิร์ฟเวอร์คลาวด์เพื่อความโปร่งใสและป้องกันการแก้ไขย้อนหลัง', kw: 'teacher ลงเวลา gps ใบลา' }
    ];
  }

  function buildStudentGuides(lang) {
    if (lang === 'en') {
      return [
        { num: 1, icon: 'fa-solid fa-right-to-bracket', color: '#047857', badge: 'First Login', title: 'Login, Default 123456 & ID Lookup', where: 'Student Portal | Login Screen', desc: 'Help students sign in easily on their first visit.', steps: ['Enter 7-digit Student ID and 8-digit birth date (DDMMYYYY in B.E.).', 'Legacy students without a birth date may enter 123456 once and then set their real birth date in Profile.', 'Use Check Student ID on the login screen if a student forgets their ID.'], tip: 'The portal also has its own User Guide button on both Login and Menu.', kw: 'student login 123456 lookup' },
        { num: 2, icon: 'fa-solid fa-book-open', color: '#0284c7', badge: 'Slip Guard', title: 'Course Selection, Renewals & Slip Resubmission', where: 'Student Portal | Menu: Courses & Slip', desc: 'Students enroll, pay via QR, and attach their bank slip.', steps: ['Select course, schedule, class group (with instructor & classroom, required before slip upload), and delivery method (learning mode follows the course automatically).', 'Scan the QR code, upload a clear transfer slip, and submit.', 'If staff rejects a slip, a red banner appears on Home — the student can resubmit a new slip directly (status returns to Pending Verification).'], tip: 'Duplicate slips are blocked automatically by the system.', kw: 'student course slip resubmit reject group' },
        { num: 3, icon: 'fa-solid fa-id-card', color: '#d97706', badge: 'A5 & PNG', title: 'ID Card Status, Receipts (PNG / A5) & Notifications', where: 'Student Portal | Menu: Student Card / Finance / Bell', desc: 'Self-service tracking reduces counter inquiries.', steps: ['Student Card tab shows digital card (front/back) and physical card status (Preparing / Ready / RFID Linked).', 'Finance & Shipping tab opens any receipt to download PNG or click Print Receipt (A5).', 'Notification bell receives live alerts for card ready, RFID linked, shipping updates, slip rejection, and announcements.'], tip: 'Students can also open this guide inside the Student Portal menu.', kw: 'student card receipt a5 png notification' },
        { num: 4, icon: 'fa-solid fa-bell', color: '#047857', badge: 'Action Badges', title: 'Sidebar Action Badges (What Each Color Means)', where: 'Student Portal | Left Sidebar Menu', desc: 'Quick visual indicators highlight only menus that need student attention.', steps: ['Finance & Shipping: Red ! means a slip was rejected or shortfall needs top-up; Amber number counts pending slips or unclaimed textbooks.', 'Profile & Photo: Amber number shows how many required fields are still missing (disappears automatically once saved).', 'Student ID Card: Green OK means your physical card is printed and ready for pickup; Amber ! means your portrait photo is still missing.'], tip: 'All badges update automatically and clear on sign-out.', kw: 'student badge finance profile card missing ok pending' }
      ];
    }
    if (lang === 'zh') {
      return [
        { num: 1, icon: 'fa-solid fa-right-to-bracket', color: '#047857', badge: '首次登录', title: '登录、初始密码 123456 与查学号', where: '学生端 | 登录页面', desc: '协助学生顺利完成首次登录。', steps: ['输入 7 位学号和 8 位佛历出生日期。', '未登记生日的老学员可输入 123456 登录并在个人资料中补充真实生日。', '忘记学号时使用登录页“查询学号”功能。'], tip: '学生端登录页与侧边栏均内置《使用指南》按钮。', kw: '学生 登录 123456 查询学号' },
        { num: 2, icon: 'fa-solid fa-book-open', color: '#0284c7', badge: '防重凭证', title: '选课续报与驳回水单重传', where: '学生端 | 菜单：选课与上传凭证', desc: '学生自助选课、扫码付款并上传凭证。', steps: ['选择课程、时段、班组（含授课教师与教室，提交凭证前必选）及教材领取方式（授课模式由课程自动锁定）。', '扫码转账并上传清晰水单提交审核。', '若水单被驳回，首页会出现红色提示横幅，学生可直接重传（状态自动恢复为待审核）。'], tip: '重复水单会被系统自动拦截。', kw: '学生 选课 班组 水单 驳回 重传' },
        { num: 3, icon: 'fa-solid fa-id-card', color: '#d97706', badge: 'A5 & PNG', title: '学生证进度、收据（PNG / A5）与通知', where: '学生端 | 菜单：学生证 / 财务 / 通知', desc: '学生可自助查询各项进度。', steps: ['“学生证”页显示电子卡及实体卡状态（制作中 / 待领取 / 已绑定 RFID）。', '“财务与物流”页支持保存 PNG 或点击“打印收据 (A5)”。', '通知铃铛实时接收制卡、物流、水单结果与公告推送。'], tip: '支持手机与电脑端多语言（TH/EN/ZH）显示。', kw: '学生 卡 收据 a5 png 通知' },
        { num: 4, icon: 'fa-solid fa-bell', color: '#047857', badge: '待办角标', title: '侧边栏提醒角标说明', where: '学生端 | 左侧导航菜单', desc: '仅在需要学生本人处理时显示彩色提示角标。', steps: ['财务与物流：红色感叹号表示凭证被驳回或金额不足需补缴；黄色数字表示待审核或待领取教材数量。', '个人资料与照片：黄色数字表示尚未填写的必填项数量（保存齐全后自动消失）。', '学生证：绿色标识表示实体卡已制作完成可到校领取；黄色感叹号表示尚未上传证件照。'], tip: '角标随状态实时更新，退出登录时自动清空。', kw: '学生 角标 财务 资料 学生证 待办' }
      ];
    }
    return [
      { num: 1, icon: 'fa-solid fa-right-to-bracket', color: '#047857', badge: 'เข้าใช้งานครั้งแรก', title: 'วิธีล็อกอิน รหัสเริ่มต้น 123456 & เช็ครหัส น.ศ.', where: 'ระบบนักศึกษา | หน้าเข้าสู่ระบบ', desc: 'ใช้สำหรับแนะนำนักศึกษาเมื่อโทรหรือทัก LINE สอบถามวิธีเข้าใช้งาน', steps: ['กรอกรหัส น.ศ. 7 หลัก และวันเดือนปีเกิด 8 หลัก (เช่น 15052540)', 'น.ศ. เก่าที่ยังไม่มีวันเกิดในระบบ กรอก 123456 เพื่อเข้าแล้วตั้งวันเกิดจริงในหน้าประวัติส่วนตัว', 'หากจำรหัสไม่ได้ กดปุ่ม "ตรวจสอบรหัสนักศึกษา" บนหน้าเข้าสู่ระบบ'], tip: 'ระบบนักศึกษามีปุ่ม "คู่มือการใช้งาน" ให้นักศึกษาเปิดอ่านเองได้ทั้งหน้าล็อกอินและในเมนูหลังล็อกอิน', kw: 'student นักศึกษา ล็อกอิน 123456 ลืมรหัส' },
      { num: 2, icon: 'fa-solid fa-book-open', color: '#0284c7', badge: 'ส่งสลิปใหม่ได้', title: 'เลือกคอร์ส ต่อคอร์ส แนบสลิป & กรณีสลิปถูกปฏิเสธ', where: 'ระบบนักศึกษา | เมนู: เลือกคอร์ส & แนบสลิป', desc: 'ขั้นตอนสมัครเรียนออนไลน์และแก้ปัญหาเมื่อสลิปไม่ผ่าน', steps: ['นักศึกษาใหม่ต้องแนบสำเนาบัตรประชาชน / พาสปอร์ตก่อนยืนยันสมัคร (นักศึกษาเก่าที่ยังไม่มีระบบจะแจ้งเตือนให้แนบเพิ่มในหน้าประวัติส่วนตัว) โดยระบบบันทึกแบบร่างในเครื่องให้อัตโนมัติเมื่อสลับแอปไปถ่ายรูปหรือโอนเงิน', 'บุคคลภายนอกที่ต้องการสมัครสอบ HSK/YCT อย่างเดียว สามารถกดปุ่ม "สมัครสอบ HSK / YCT (บุคคลภายนอก)" บนหน้าเข้าสู่ระบบได้โดยไม่สร้างรหัสนักศึกษา และเจ้าหน้าที่สามารถจัดการแยกในเมนูหลัก "ศูนย์สอบ HSK / YCT" (Admin กำหนดสิทธิ์รายบุคคลในหน้าผู้ใช้และสิทธิ์) ดูประวัติย้อนหลังได้ทุกปีการศึกษา', 'เลือกรอบเวลาเรียน กลุ่มเรียน/อาจารย์ผู้สอน/ห้องเรียน (บังคับเลือกก่อนส่งสลิป) และวิธีรับตำรา (รูปแบบการเรียนจะตรงตามที่เจ้าหน้าที่ตั้งไว้ในคอร์สอัตโนมัติ)', 'สแกน QR ชำระเงินตามยอดสุทธิ แนบสลิปที่ชัดเจน และกดส่งใบสมัคร', 'หากสลิปถูกปฏิเสธ จะมีแถบเตือนสีแดงบนหน้าแรก น.ศ. กดส่งสลิปใหม่ได้ทันที (สถานะจะเปลี่ยนกลับเป็นรอตรวจสลิปอัตโนมัติ)'], tip: 'ระบบป้องกันการใช้สลิปซ้ำอัตโนมัติ และเปิดหน้าเว็บได้ไวขึ้นจากแคชอัตโนมัติ', kw: 'student สมัครคอร์ส HSK YCT บุคคลภายนอก ศูนย์สอบ รายปี เลือกกลุ่ม อาจารย์ ห้องเรียน แนบสลิป สำเนาบัตรประชาชน ปฏิเสธ ส่งใหม่' },
      { num: 3, icon: 'fa-solid fa-id-card', color: '#d97706', badge: 'PNG & A5', title: 'บัตร น.ศ. จริง, พิมพ์ใบเสร็จ A5 & กระดิ่งแจ้งเตือน', where: 'ระบบนักศึกษา | เมนู: บัตรนักศึกษา / การเงิน & พัสดุ', desc: 'ช่วยลดภาระการตอบแชทซ้ำๆ เพราะนักศึกษาเช็คสถานะเองได้ครบ', steps: ['แท็บบัตรนักศึกษา: ดูบัตรดิจิทัลหน้า-หลัง และป้ายสถานะบัตรจริง (รอจัดทำ / พร้อมรับที่สถาบัน / ผูกบัตร RFID แล้ว)', 'แท็บการเงิน & พัสดุ: เปิดดูใบเสร็จเพื่อบันทึกรูป PNG หรือกดปุ่ม "พิมพ์ใบเสร็จ (A5)" ได้ทันที', 'กระดิ่งแจ้งเตือน: รับแจ้งเตือนสดเมื่อบัตรเสร็จ ผูก RFID แล้ว อัปเดตพัสดุ ปฏิเสธสลิป และประกาศใหม่'], tip: 'รองรับทั้ง 3 ภาษา (TH / EN / ZH) และปรับหน้าจอเหมาะกับมือถือ 100%', kw: 'student บัตรจริง ใบเสร็จ a5 png แจ้งเตือน พัสดุ' },
      { num: 4, icon: 'fa-solid fa-bell', color: '#047857', badge: 'ป้ายแจ้งเตือน', title: 'ความหมายป้ายแจ้งเตือนบนเมนูซ้าย (Action Badges)', where: 'ระบบนักศึกษา | แถบเมนูซ้าย', desc: 'ป้ายสีจะแสดงเฉพาะเมนูที่นักศึกษามีรายการต้องตรวจสอบหรือดำเนินการจริง', steps: ['การเงิน & พัสดุ: ป้ายแดง (!) หมายถึงสลิปถูกปฏิเสธหรือยอดไม่ครบต้องส่งใหม่; ป้ายสีส้มแสดงจำนวนรายการรอตรวจหรือรอรับตำรา', 'ประวัติส่วนตัว & รูปโปรไฟล์: ป้ายสีส้มแสดงจำนวนข้อมูลสำคัญที่ยังกรอกไม่ครบ (จะหายอัตโนมัติเมื่อบันทึกครบ)', 'บัตรนักศึกษา: ป้ายสีเขียว (OK) หมายถึงบัตรแข็งพิมพ์เสร็จพร้อมรับที่สถาบัน; ป้ายสีส้ม (!) หมายถึงยังไม่ได้อัปโหลดรูปถ่ายทำบัตร'], tip: 'ป้ายจะอัปเดตอัตโนมัติและล้างค่าทันทีเมื่อออกจากระบบ', kw: 'student ป้ายแจ้งเตือน badge การเงิน ประวัติ บัตรนักศึกษา' }
    ];
  }

  function buildSecurityAndFaq(lang) {
    const pillars = lang === 'en' ? [
      { title: '1. Single Active Session', desc: 'One staff account can be active on one device at a time. New login kicks the old session via Realtime broadcast.' },
      { title: '2. Zero-Persistence Credentials', desc: 'Passwords are never remembered on disk; logout wipes all session storage, caches, and user filters.' },
      { title: '3. Admin-Only Password Reset', desc: 'No self-service password reset. Contact Admin directly to reset staff credentials.' },
      { title: '4. Strict RBAC & Audit Logs', desc: 'Every tab, action, and DB policy checks user role and records actions permanently in the system activity log.' },
      { title: '5. Duplicate Slip & Anti-Fake Citizen ID Guards', desc: 'Automatic slip verification prevents reuse; Thai 13-digit Citizen IDs (including 0-prefix special IDs) are validated on both client and server against Modulo-11 and official province codes, and duplicates are blocked.' },
      { title: '6. Hardware & PDPA Compliance', desc: 'Receipts print on 5.5"x8" Dot-Matrix or A5. CR-80 ID cards never show Citizen ID or Passport numbers.' }
    ] : lang === 'zh' ? [
      { title: '1. 单设备在线互斥', desc: '同一教务账号仅允许一台设备在线，新登录会实时踢下旧设备。' },
      { title: '2. 零凭据落盘', desc: '严禁保存密码，退出登录时立即清空缓存与会话。' },
      { title: '3. 仅管理员重置密码', desc: '关闭自助找回密码，需联系管理员验证身份后重置。' },
      { title: '4. 严格 RBAC 与审计日志', desc: '所有菜单与数据操作均按角色控制并永久写入审计日志。' },
      { title: '5. 水单与虚假身份证防重护栏', desc: '系统自动识别并拦截重复水单，并在前端与服务端双重校验13位身份证号（支持0开头特殊证件），拦截虚假及重复号码。' },
      { title: '6. 硬件与 PDPA 合规', desc: '收据支持 5.5"x8" 针式与 A5 打印；CR-80 学生证绝不印制身份证号。' }
    ] : [
      { title: '1. บังคับ 1 บัญชีต่อ 1 เครื่อง', desc: 'ล็อกอินซ้อนเครื่องใหม่จะตัดเซสชันเครื่องเก่าอัตโนมัติผ่าน Realtime Broadcast เพื่อป้องกันการแชร์รหัส' },
      { title: '2. ไม่บันทึกรหัสผ่านลงเครื่อง', desc: 'ปิดการจดจำรหัสผ่าน และเมื่อกดออกจากระบบจะล้างแคช/ตัวกรอง/เซสชันทั้งหมดทันที' },
      { title: '3. รีเซ็ตรหัสผ่านเฉพาะ Admin', desc: 'ปิดระบบลืมรหัสผ่านหน้าเว็บถาวร หากพนักงานลืมรหัสต้องติดต่อ Admin ยืนยันตัวจริงเท่านั้น' },
      { title: '4. Strict RBAC & Audit Log', desc: 'จำกัดสิทธิ์ตามตำแหน่งจริงทั้งหน้าบ้านและฐานข้อมูล พร้อมบันทึกประวัติทุกการกระทำลงบันทึกประวัติการใช้งานระบบ' },
      { title: '5. กันสลิปซ้ำ & กันเลขบัตร ปชช. ปลอม/ซ้ำ', desc: 'ระบบตรวจสลิปซ้ำอัตโนมัติ ตรวจเลขบัตรประชาชน 13 หลักตามมาตรฐานกรมการปกครอง (รองรับบัตรขึ้นต้นเลข 0) ทั้งหน้าบ้านและเซิร์ฟเวอร์ และบล็อกเลขซ้ำทันที' },
      { title: '6. มาตรฐานฮาร์ดแวร์ & PDPA', desc: 'ใบเสร็จรองรับหัวเข็ม 5.5"x8" และ A5 ส่วนบัตร CR-80 ห้ามแสดงเลขบัตรประชาชน/พาสปอร์ตเด็ดขาด' }
    ];

    const faqs = lang === 'en' ? [
      { q: 'Dot-Matrix prints cut off?', a: 'Choose paper size 5.5"x8" in the printer driver and set browser margins to None (scale 100%). Or use Print A5 on laser/inkjet printers.' },
      { q: 'CR-80 card alignment shifted?', a: 'Adjust X/Y Offset slider in the Student ID Card menu (within +/- 15mm) and disable browser headers/footers.' },
      { q: 'RFID reader does not detect card?', a: 'Place cursor in the search/UID input box, confirm USB HID connection, and tap 1-3 cm from the MIFARE 13.56 MHz reader.' },
      { q: 'Student cannot resubmit rejected slip?', a: 'Refresh the Student Portal to the latest version. Students whose slip was rejected can now re-upload a new slip and return to Pending Verification.' },
      { q: 'Mobile session expired (WeChat/LINE/Safari) or registration photo missing?', a: 'Both portals automatically refresh your session when returning to the app; if a warning still appears, sign out and log back in. Receipts are delivered digitally inside the Student Portal (Finance & Shipping) rather than by email. If a mobile connection interrupted portrait/ID upload right after registration, re-upload it on the Profile page.' },
      { q: 'Where do I set 5-term dates and per-round opening dates across PC, Tablet, and Mobile?', a: 'Open Academic Term Setup. Sections are ordered as: Term Dates -> Online Enrollment 5 Terms (Returning/New) -> Per-Round Opening Date & 5-Term Checkboxes (1 live-term opening date for receipts + checkboxes for Terms 1–5 and All Terms, linked to Class Schedules with SCH-xx badges) -> Class Schedules. In scheduled mode, registration stays closed until dates are configured, and Term 1 new students become returning students in Term 2.' },
      { q: 'Where do I update school contact info, bank QR, receipt footer, and course pathway?', a: 'Update school name/address/contacts, bank account & payment QR, and standard receipt footer notes under Settings -> App Config & Backup. Update next-course progression pathways inside Courses -> All Courses (Course Progression Pathway section at the bottom). All changes save automatically and sync across both Staff and Student portals.' },
      { q: 'Calendar dates, unified Courses menu, Classroom popover & Dashboard 5-term/12-month charts?', a: 'All portal screens display Thai Buddhist Era dates, except HSK/YCT exam schedule information which uses the standard international format. All course categories are unified under Courses -> All Courses, and rooms shared by multiple courses display a +N popover showing the complete list. Dashboard 5-term retention and 12-month HSK/YCT charts automatically follow the selected academic year at the top of the Dashboard.' }
    ] : lang === 'zh' ? [
      { q: '针式收据打印被裁切？', a: '驱动中选择 5.5"x8" 纸张，浏览器边距设为无、缩放 100%。也可使用 A5 打印按钮。' },
      { q: 'CR-80 卡面偏移？', a: '在“学生证制作”菜单调整 X/Y 偏移量（±15mm 内），并关闭浏览器页眉页脚。' },
      { q: 'RFID 读卡器无反应？', a: '确保光标位于输入框、USB 已连接，卡片距读卡器 1-3 厘米。' },
      { q: '学生驳回后无法重传？', a: '请刷新学生端至最新版本，被退回的水单现已支持直接重新上传并恢复为等待审核。' },
      { q: '微信/LINE/Safari 切换后会话失效或注册照片未上传？', a: '返回应用时系统会自动刷新会话；若仍提示失效请重新登录。收据仅通过学生端“财务与物流”发送与查看，不再通过电子邮件发送。若注册时网络中断导致头像或证件照未上传成功，请在个人资料页重新上传。' },
      { q: '如何在电脑、平板和手机上设置5个学期的开课日期？', a: '打开“设置学期”菜单，页面顺序为：学期起止日期 → 老生/新生 5 学期网申时间 → 各时段开课日与启用学期勾选表（1 个当前学期开课日期供收据自动调用 + 学期 1–5 与“全部学期”复选框，自动联动课程时间表并显示 SCH-xx 标签）→ 课程时间表。按时间表模式下未设日期则自动关闭报名；第 1 学期新生升入第 2 学期后自动转为老生身份。' },
      { q: '在哪里统一修改学校信息、收款二维码、收据页脚和进阶课程路径？', a: '校名/地址/联系方式、收款银行与二维码以及收据标准备注请在“系统设置 → 中心配置与备份”中修改；进阶课程路径请在“开设课程信息 → 全部课程”页面底部的课程进阶路径区域修改。所有修改均自动保存并实时同步至教务端与学生端。' },
      { q: '日期格式、全部课程合并、教室 +N 弹窗与仪表盘 5 学期/12 个月图表？', a: '全系统统一使用泰国佛历日期格式（仅 HSK/YCT 考试信息使用国际格式）。原各课程子分类已合并至“开设课程信息 → 全部课程”；教室列表中的 +N 可点击弹窗查看完整课程列表。仪表盘 5 学期续报率与 12 个月 HSK/YCT 图表均自动联动页面顶部的学年选择器。' }
    ] : [
      { q: 'พิมพ์ใบเสร็จหัวเข็มตกขอบ?', a: 'เลือกขนาดกระดาษ 5.5"x8" ในไดรเวอร์เครื่องพิมพ์ ตั้ง Margins = None และ Scale = 100% หรือใช้ปุ่ม "พิมพ์ขนาด A5" กับเครื่องพิมพ์เลเซอร์/อิงค์เจ็ต' },
      { q: 'พิมพ์บัตร CR-80 เบี้ยว?', a: 'ปรับแถบ X/Y Offset ในหน้าออกบัตร (ไม่เกิน +/- 15 มม.) และปิด Headers and footers ในหน้าต่างพิมพ์' },
      { q: 'หัวอ่าน RFID ไม่เด้งข้อมูล?', a: 'ตรวจสอบว่าเสียบ USB แน่น คลิกเคอร์เซอร์ในช่องค้นหา/ผูกบัตร และแตะบัตร MIFARE 13.56 MHz ระยะ 1-3 ซม.' },
      { q: 'น.ศ. โดนปฏิเสธสลิปแล้วส่งใหม่ไม่ได้?', a: 'ให้กดรีเฟรชหน้าระบบนักศึกษาเป็นเวอร์ชันล่าสุด นักศึกษาที่สลิปถูกปฏิเสธสามารถแนบสลิปใหม่เพื่อให้กลับมาเป็นสถานะรอตรวจสลิปได้ทันที' },
      { q: 'สลับแอปมือถือ (WeChat/LINE/Safari) แล้วหลุด หรือรูปสมัครใหม่ไม่ขึ้น?', a: 'ระบบจะต่ออายุเซสชันให้อัตโนมัติเมื่อกลับเข้าหน้าเว็บ หากยังมีแจ้งเตือนให้เข้าสู่ระบบใหม่ ใบเสร็จรับเงินจัดส่งผ่านระบบนักศึกษา (เมนูการเงิน & พัสดุ) เท่านั้น ไม่ส่งผ่านอีเมลแล้ว ส่วนนักศึกษาใหม่ที่เน็ตหลุดระหว่างอัปโหลดรูปโปรไฟล์หรือสำเนาบัตร สามารถอัปโหลดซ้ำได้ในหน้าประวัติส่วนตัว' },
      { q: 'การตั้งค่ากำหนดเทอมการศึกษา 5 เทอมบน PC / แท็บเล็ต / มือถือ', a: 'เปิดเมนูกำหนดเทอมการศึกษา ลำดับส่วนตั้งค่าจะเป็น: วันเปิด-ปิดภาคเรียน → กำหนดวันเปิด-ปิดรับสมัครออนไลน์ 5 เทอม (น.ศ.เก่า/ใหม่) → ตารางวันเปิดเรียนรายรอบเทอมปัจจุบัน (1 ช่องสำหรับดึงเข้าใบเสร็จ) พร้อม Checkbox เลือกเทอม 1–5 และทุกเทอม (เชื่อมโยงอัตโนมัติกับเวลาที่เปิดสอนพร้อมป้าย SCH-xx) → เวลาที่เปิดสอน หากเลือกโหมดตามตาราง 5 เทอมแล้วยังไม่กำหนดวันเปิด-ปิดระบบจะปิดรับสมัครอัตโนมัติ และนักศึกษาใหม่ที่สมัครเทอม 1 พอขึ้นเทอม 2 จะเปลี่ยนเป็นนักศึกษาเก่าทันทีทั้ง 2 ระบบ' },
      { q: 'แก้ไขข้อมูลสถาบัน, บัญชี/QR รับโอน, หมายเหตุท้ายใบเสร็จ และเส้นทางเรียนต่อได้ที่ไหน?', a: 'แก้ไขข้อมูลสถาบัน ช่องทางติดต่อ บัญชี/QR รับโอน และหมายเหตุมาตรฐานท้ายใบเสร็จได้ที่เมนูตั้งค่าระบบ → ตั้งค่ากลาง & สำรอง ส่วนเส้นทางการเรียนต่อ (จับคู่คอร์สถัดไป) อยู่ที่เมนูข้อมูลรายวิชาที่เปิดสอน → คอร์สเรียนทั้งหมด (ด้านล่างตารางคอร์ส) ระบบบันทึกอัตโนมัติและซิงก์ไปใช้ตรงกันทั้ง 2 ระบบ' },
      { q: 'รูปแบบปฏิทินไทย, เมนูคอร์สเรียนทั้งหมด, ป็อปอัปห้องเรียน +N และกราฟแดชบอร์ด 5 เทอม/12 เดือน?', a: 'ทั้งระบบแสดงวันที่รูปแบบปฏิทินไทย พ.ศ. ยกเว้นข้อมูลรอบสอบ HSK/YCT ที่ใช้รูปแบบสากล เมนูย่อยประเภทคอร์สถูกรวมไว้ในเมนู "คอร์สเรียนทั้งหมด" และป้าย +N ในตารางห้องเรียนสามารถเปิดดูรายชื่อคอร์สทั้งหมดได้ ส่วนกราฟอัตราการเรียนต่อ 5 เทอมและกราฟผู้สมัคร HSK/YCT 12 เดือนบนแดชบอร์ดจะยึดปีการศึกษาจากตัวเลือกด้านบนโดยอัตโนมัติ' }
    ];
    return { pillars, faqs };
  }

  function renderGuideCardsHtml(guides) {
    return guides.map((g) => {
      const stepsHtml = g.steps.map((st, idx) => (
        '<div style="background:rgba(255,255,255,0.03); border:1px solid rgba(148,163,184,0.22); border-radius:8px; padding:10px 12px; display:flex; gap:9px; align-items:flex-start;">' +
          '<span style="width:22px; height:22px; border-radius:6px; background:rgba(215,166,0,0.2); color:#b45309; font-size:11.5px; font-weight:800; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">' + (idx + 1) + '</span>' +
          '<div style="font-size:12.5px; color:var(--text-main); line-height:1.5;">' + esc(st) + '</div>' +
        '</div>'
      )).join('');
      return '<div class="card-manual-topic" data-keywords="' + esc(g.kw + ' ' + g.title + ' ' + g.where) + '" style="background:var(--bg-main); border:1px solid rgba(148,163,184,0.25); border-radius:12px; padding:18px; margin-bottom:16px; box-shadow:0 3px 12px rgba(0,0,0,0.08);">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">' +
          '<div style="display:flex; align-items:center; gap:10px;">' +
            '<span style="width:34px; height:34px; border-radius:9px; background:' + g.color + '22; color:' + g.color + '; display:flex; align-items:center; justify-content:center; font-size:15px; font-weight:800;">' + g.num + '</span>' +
            '<div>' +
              '<h4 style="font-size:15.5px; font-weight:800; margin:0; color:var(--text-main);"><i class="' + esc(g.icon) + '" style="color:' + g.color + '; margin-right:6px;"></i>' + esc(g.title) + '</h4>' +
              '<span style="font-size:11.5px; color:var(--text-muted);">' + esc(g.where) + '</span>' +
            '</div>' +
          '</div>' +
          '<span style="background:' + g.color + '1A; color:' + g.color + '; border:1px solid ' + g.color + '44; font-size:11px; padding:3px 10px; border-radius:12px; font-weight:700;">' + esc(g.badge) + '</span>' +
        '</div>' +
        '<div style="font-size:12.5px; color:var(--text-muted); line-height:1.55; margin-bottom:11px;">' + esc(g.desc) + '</div>' +
        '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(230px, 1fr)); gap:9px; margin-bottom:10px;">' + stepsHtml + '</div>' +
        '<div style="background:rgba(215,166,0,0.1); border-left:3px solid var(--color-gold); padding:8px 12px; border-radius:0 8px 8px 0; font-size:12px; color:var(--text-main); line-height:1.5;">' +
          '<i class="fa-solid fa-lightbulb" style="color:var(--color-gold); margin-right:6px;"></i>' + esc(g.tip) +
        '</div>' +
      '</div>';
    }).join('');
  }

  function hydrate() {
    if (_hydrated) return;
    const body = document.getElementById('manualContentBody');
    if (!body) return;
    body.innerHTML =
      '<div id="sectionManualMenus" style="display:block;"><div id="sectionManualV560Updates"></div></div>' +
      '<div id="sectionManualTeacher" style="display:none;"></div>' +
      '<div id="sectionManualStudent" style="display:none;"></div>' +
      '<div id="sectionManualSecurity" style="display:none;"></div>' +
      '<div id="sectionManualRealtime" style="display:none;"></div>' +
      '<div id="manualSearchEmptyState" style="display:none; text-align:center; padding:40px 20px; color:var(--text-muted);">' +
        '<i class="fa-solid fa-magnifying-glass" style="font-size:28px; opacity:0.5; margin-bottom:10px;"></i>' +
        '<h4 style="margin:0 0 6px 0; font-size:15px;"></h4>' +
        '<div style="font-size:12.5px;"></div>' +
      '</div>';
    _hydrated = true;
  }

  function render(lang) {
    hydrate();
    const L = (lang === 'en' || lang === 'zh') ? lang : 'th';
    const ui = MANUAL_UI[L];
    const setText = (id, txt) => {
      const el = document.getElementById(id);
      if (el && txt !== undefined) el.textContent = txt;
    };
    setText('txtManualModalHeaderTitle', ui.modalTitle);
    setText('txtManualModalHeaderSub', ui.modalSub);
    setText('txtManualPrintBtn', ui.printBtn);
    setText('txtManualTabMenusText', ui.tabMenus);
    setText('txtManualTabTeacherText', ui.tabTeacher);
    setText('txtManualTabStudentText', ui.tabStudent);
    setText('txtManualTabSecurityText', ui.tabSecurity);
    setText('txtManualTabRealtimeText', ui.tabRealtime);
    const inpSearch = document.getElementById('inpManualSearch');
    if (inpSearch) inpSearch.placeholder = ui.searchPlaceholder;
    const emptyH4 = document.querySelector('#manualSearchEmptyState h4');
    if (emptyH4) emptyH4.textContent = ui.emptyTitle;
    const emptySub = document.querySelector('#manualSearchEmptyState div');
    if (emptySub) emptySub.textContent = ui.emptySub;

    const footStatus = document.querySelector('#modalSystemManual .oca-custom-modal-box > div:last-child > div:first-child');
    if (footStatus) footStatus.innerHTML = '<i class="fa-solid fa-circle-check" style="color:#10b981; margin-right:4px;"></i> ' + esc(ui.footerStatus);
    const footUpdate = document.querySelector('#modalSystemManual .oca-custom-modal-box > div:last-child > div:last-child');
    if (footUpdate) {
      const verStr = String(global.LATEST_VERSION || 'v644');
      footUpdate.innerHTML = esc(ui.footerUpdatePrefix) + '<span id="manualLastUpdatedTime" style="color:var(--text-main); font-weight:700;">' + esc(verStr) + '</span>';
    }

    const secMenus = document.getElementById('sectionManualMenus');
    if (secMenus) {
      secMenus.innerHTML =
        '<div style="background:rgba(215,166,0,0.1); border-left:4px solid var(--color-gold); padding:10px 16px; border-radius:0 10px 10px 0; margin-bottom:16px; font-size:12.5px; color:var(--text-main); line-height:1.55;">' +
          '<i class="fa-solid fa-list-check" style="color:var(--color-gold); margin-right:6px;"></i><strong>' + esc(ui.tabMenus) + '</strong> — ' + esc(ui.modalSub) +
        '</div>' +
        renderGuideCardsHtml(buildStaffGuides(L));
    }

    const secTeacher = document.getElementById('sectionManualTeacher');
    if (secTeacher) {
      secTeacher.innerHTML = renderGuideCardsHtml(buildTeacherGuides(L));
    }

    const secStudent = document.getElementById('sectionManualStudent');
    if (secStudent) {
      secStudent.innerHTML = renderGuideCardsHtml(buildStudentGuides(L));
    }

    const secSecur = document.getElementById('sectionManualSecurity');
    if (secSecur) {
      const sf = buildSecurityAndFaq(L);
      const pillarHtml = sf.pillars.map((p) => (
        '<div class="card-manual-topic" data-keywords="security rbac pdpa rfid ' + esc(p.title) + '" style="background:var(--bg-main); border:1px solid rgba(148,163,184,0.25); border-radius:12px; padding:14px;">' +
          '<div style="font-weight:800; font-size:14px; color:var(--text-main); margin-bottom:5px;"><i class="fa-solid fa-shield-halved" style="color:#0284c7; margin-right:6px;"></i>' + esc(p.title) + '</div>' +
          '<div style="font-size:12.5px; color:var(--text-muted); line-height:1.55;">' + esc(p.desc) + '</div>' +
        '</div>'
      )).join('');
      const faqTitle = L === 'en' ? 'Quick Troubleshooting (Hardware & Workflows)' : (L === 'zh' ? '常见现场问题排查' : 'ตารางแก้ปัญหาหน้างานด่วน (Hardware & Workflow)');
      const faqHtml = sf.faqs.map((f) => (
        '<div class="card-manual-topic" data-keywords="faq troubleshoot ' + esc(f.q) + '" style="background:var(--bg-main); border-left:3px solid #f59e0b; border-radius:0 10px 10px 0; padding:11px 14px; margin-bottom:10px;">' +
          '<div style="font-weight:700; font-size:13px; color:var(--text-main); margin-bottom:3px;"><i class="fa-solid fa-circle-question" style="color:#d97706; margin-right:6px;"></i>' + esc(f.q) + '</div>' +
          '<div style="font-size:12.5px; color:var(--text-muted); line-height:1.5;">' + esc(f.a) + '</div>' +
        '</div>'
      )).join('');
      secSecur.innerHTML =
        '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(270px, 1fr)); gap:12px; margin-bottom:18px;">' + pillarHtml + '</div>' +
        '<h4 style="font-size:14.5px; font-weight:800; color:var(--text-main); margin:6px 0 12px 0;"><i class="fa-solid fa-screwdriver-wrench" style="color:#d97706; margin-right:6px;"></i>' + esc(faqTitle) + '</h4>' +
        faqHtml;
    }

    const secRtime = document.getElementById('sectionManualRealtime');
    if (secRtime) {
      const ver = String(global.LATEST_VERSION || 'v650');
      const liveTitle = L === 'en' ? 'Live System Status' : (L === 'zh' ? '实时系统状态' : 'สถานะระบบปัจจุบัน (Realtime)');
      const liveStats = global._ocaManualLiveStats || {};
      const coursesArr = (Array.isArray(global.cachedCoursesList) && global.cachedCoursesList.length > 0)
        ? global.cachedCoursesList
        : (Array.isArray(global.receiptCoursesList) ? global.receiptCoursesList : []);
      const schedsArr = Array.isArray(global.cachedSchedulesList) ? global.cachedSchedulesList : [];
      const stuArr = (Array.isArray(global.cachedSearchStudentsData) && global.cachedSearchStudentsData.length > 0)
        ? global.cachedSearchStudentsData
        : (Array.isArray(global.dbMasterData && global.dbMasterData.students) ? global.dbMasterData.students : []);
      const dashStuText = (document.getElementById('kpiTotal')?.textContent || '').trim();
      const courseCnt = Number(liveStats.courses) > 0 ? String(liveStats.courses) : (coursesArr.length > 0 ? String(coursesArr.length) : '0');
      const schedCnt = Number(liveStats.schedules) > 0 ? String(liveStats.schedules) : (schedsArr.length > 0 ? String(schedsArr.length) : '0');
      const stuCnt = Number(liveStats.students) > 0 ? String(liveStats.students) : (stuArr.length > 0 ? String(stuArr.length) : (dashStuText && dashStuText !== '-' ? dashStuText : '0'));
      secRtime.innerHTML =
        '<div class="card-manual-topic" data-keywords="realtime status version" style="background:var(--bg-main); border:1px solid rgba(16,185,129,0.3); border-radius:12px; padding:18px;">' +
          '<h4 style="margin:0 0 12px 0; font-size:15px; font-weight:800; color:var(--text-main);"><i class="fa-solid fa-bolt" style="color:#10b981; margin-right:6px;"></i>' + esc(liveTitle) + '</h4>' +
          '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:12px;">' +
            '<div style="padding:12px; border-radius:10px; background:rgba(16,185,129,0.1); border:1px solid rgba(16,185,129,0.25);"><div style="font-size:11.5px; color:var(--text-muted);">App Version</div><div style="font-size:18px; font-weight:800; color:var(--text-main); margin-top:3px;">' + esc(ver) + '</div></div>' +
            '<div style="padding:12px; border-radius:10px; background:rgba(2,132,199,0.1); border:1px solid rgba(2,132,199,0.25);"><div style="font-size:11.5px; color:var(--text-muted);">Loaded Courses</div><div style="font-size:18px; font-weight:800; color:var(--text-main); margin-top:3px;">' + esc(courseCnt) + '</div></div>' +
            '<div style="padding:12px; border-radius:10px; background:rgba(215,166,0,0.1); border:1px solid rgba(215,166,0,0.25);"><div style="font-size:11.5px; color:var(--text-muted);">Core Schedules</div><div style="font-size:18px; font-weight:800; color:var(--text-main); margin-top:3px;">' + esc(schedCnt) + '</div></div>' +
            '<div style="padding:12px; border-radius:10px; background:rgba(139,92,246,0.1); border:1px solid rgba(139,92,246,0.25);"><div style="font-size:11.5px; color:var(--text-muted);">Cached Students</div><div style="font-size:18px; font-weight:800; color:var(--text-main); margin-top:3px;">' + esc(stuCnt) + '</div></div>' +
          '</div>' +
        '</div>';
    }

    if (inpSearch && inpSearch.value.trim() && typeof global.filterManualTopics === 'function') {
      global.filterManualTopics(inpSearch.value);
    }
  }

  function getStaffExtrasHtml() {
    return '<div id="sectionManualV560Updates" style="display:none;"></div>';
  }

  global.OcaSystemManual = { hydrate, render, getStaffExtrasHtml };
})(window);
