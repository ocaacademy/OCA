const CACHE_NAME = '831';
const IMMUTABLE_MEDIA_CACHE = 'oca-static-media-v1';
function isImmutableMediaUrl(url) {
  const s = String(url || '').toLowerCase();
  if (s.includes('thai_address_compact.json')) return true;
  if (s.includes('cdn.jsdelivr.net') || s.includes('cdnjs.cloudflare.com') || s.includes('fonts.googleapis.com')) return true;
  return /\.(?:jpg|jpeg|png|webp|svg|ico)(?:\?|$)/i.test(s);
}
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './portal.html',
  './student.html',
  './manifest.json',
  './css/oca-design-tokens.css',
  './js/oca-pricing-engine.js',
  './js/oca-central-hub.js',
  './js/oca-shared-utils.js',
  './js/oca-slip-guard.js',
  './js/oca-idcard-draft.js',
  './js/oca-external-exam.js',
  './js/oca-external-exam-staff.js',
  './js/oca-finance-report-builder.js',
  './js/oca-hover-popover.js',
  './js/oca-student-ai-photo.js',
  './js/oca-student-portal.js',
  './js/oca-student-notify.js',
  './js/oca-notice-board.js',
  './js/oca-staff-leave.js',
  './js/oca-new-students-report.js',
  './js/oca-email-admin.js',
  './css/oca-modular-v261.css',
  './css/oca-core-part1.css',
  './css/oca-staff-extracted.css',
  './css/oca-staff-extracted-part2.css',
  './css/oca-core-part2.css',
  './js/oca-watchdog.js',
  './js/oca-offline-queue.js',
  './js/oca-rls-guard.js',
  './js/oca-backup-ops.js',
  './js/oca-i18n-inner.js',
  './js/oca-role-enhancements.js',
  './js/oca-system-manual.js',
  './js/oca-camera-capture.js',
  './js/oca-teacher-checkin-suite.js',
  'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.19.2/dist/ort.min.js',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.8/dist/chart.umd.min.js',
  './icon-192.png',
  './icon-512.png',
  './student-icon-192.png',
  './student-icon-512.png',
  './student-favicon.png',
  './apple-touch-icon.png',
  './favicon.png',
  './favicon.ico',
  './oca_logo.png',
  './assets/images/oca_bamboo_cranes.jpg',
  './assets/images/oca_modal_fuyou.jpg',
  './assets/images/oca_login_showcase.jpg',
  './assets/images/oca_welcome_bg.jpg',
  './assets/images/oca_mob_scene.jpg',
  './assets/images/oca_student_card_front.jpg',
  './assets/images/oca_student_card_back.jpg',
  './assets/images/oca_gold_card_template.jpg',
  './assets/images/oca_gold_card_template.png',
  './assets/images/kiosk_cat_kids.jpg',
  './assets/images/kiosk_cat_adult.jpg',
  './assets/images/kiosk_cat_convo.jpg',
  './assets/images/kiosk_cat_hsk.jpg',
  './assets/images/kiosk_cat_music.jpg',
  './assets/images/kiosk_cat_art.jpg',
  './assets/data/thai_address_compact.json',
  'https://fonts.googleapis.com/css2?family=Prompt:wght@300;400;500;600;700&family=Noto+Sans+Thai:wght@300;400;500;600;700&display=swap',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js',
  'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  'https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation@0.1.1675465747/selfie_segmentation.js'
];

function fetchWithSwTimeout(req, opts = {}, ms = 10000) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, ms) : null;
  const finalOpts = (ctrl && !opts.signal) ? Object.assign({}, opts, { signal: ctrl.signal }) : opts;
  return fetch(req, finalOpts).finally(() => { if (timer) clearTimeout(timer); });
}

// Handle direct skipWaiting message from client
self.addEventListener('message', (event) => {
  if (event.data && (event.data.type === 'SKIP_WAITING' || event.data === 'skipWaiting')) {
    self.skipWaiting();
  }
});

// Install Event - Resilient Individual Caching with Single-Fetch HTML & Immutable Media Cache Split (v568)
self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([caches.open(CACHE_NAME), caches.open(IMMUTABLE_MEDIA_CACHE)]).then(([cache, mediaCache]) => {
      return Promise.allSettled(
        ASSETS_TO_CACHE.map((url) => {
          if (url === './' || url === './portal.html') {
            return Promise.resolve();
          }
          if (url === './index.html') {
            return fetch('./index.html', { cache: 'reload' })
              .then((res) => {
                if (res && (res.ok || res.type === 'opaque')) {
                  return Promise.all([
                    cache.put('./index.html', res.clone()),
                    cache.put('./', res.clone()),
                    cache.put('./portal.html', res),
                  ]);
                }
              })
              .catch((err) => {
                console.warn('[SW Precache Skip]', url, err);
              });
          }
          if (isImmutableMediaUrl(url)) {
            return mediaCache.match(url, { ignoreSearch: true }).then((existing) => {
              if (existing) return existing;
              return fetch(url)
                .then((res) => {
                  if (res && (res.ok || res.type === 'opaque')) return mediaCache.put(url, res);
                })
                .catch((err) => { console.warn('[SW Media Precache Skip]', url, err); });
            });
          }
          return fetch(url, { cache: 'reload' })
            .then((res) => {
              if (res.ok || res.type === 'opaque') {
                return cache.put(url, res);
              }
            })
            .catch((err) => {
              console.warn('[SW Precache Skip]', url, err);
            });
        })
      );
    }).then(() => self.skipWaiting())
  );
});

// Activate Event
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME && key !== 'oca-ai-models-v1' && key !== IMMUTABLE_MEDIA_CACHE && !key.startsWith('oca-student-')) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch Event (Network First with Cache Fallback; navigate requests force cache: 'no-cache')
self.addEventListener('fetch', (event) => {
  // Only intercept GET requests
  if (event.request.method !== 'GET') {
    return;
  }
  if (event.request.url.includes('/student/')) {
    return;
  }

  // Bypass third-party, API, and cloud services (Supabase, Google Scripts, WorldTimeAPI, etc.)
  const isSameOrigin = event.request.url.startsWith(self.location.origin);
  if (!isSameOrigin && !ASSETS_TO_CACHE.includes(event.request.url)) {
    return;
  }
  if (
    event.request.url.includes('supabase.co') ||
    event.request.url.includes('script.google.com') ||
    event.request.url.includes('worldtimeapi.org')
  ) {
    return;
  }

  if (event.request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const isStudentNav = event.request.url.toLowerCase().includes('student.html');
        const cached = await caches.match(event.request) || await caches.match(event.request, { ignoreSearch: true }) || (isStudentNav ? await caches.match('./student.html', { ignoreSearch: true }) : (await caches.match('./index.html') || await caches.match('./')));
        const netPromise = fetchWithSwTimeout(event.request, { cache: 'no-cache' }, 8000)
          .then((response) => {
            if (!response || response.status >= 500) {
              throw new Error('HTTP ' + (response ? response.status : 'NET'));
            }
            if (response.status === 200) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
            }
            return response;
          })
          .catch(() => null);
        const fastNet = await Promise.race([
          netPromise,
          new Promise((resolve) => setTimeout(() => resolve(null), 3500))
        ]);
        if (fastNet && fastNet.status < 500) return fastNet;
        if (cached) {
          event.waitUntil(netPromise);
          return cached;
        }
        const netRes = await netPromise;
        if (netRes && netRes.status < 500) return netRes;
const OFFLINE_FALLBACK_HTML = '<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OCA Offline</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#01231C;color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;padding:24px;text-align:center}.card{max-width:380px;background:#022C22;border:1.5px solid #D4AF37;border-radius:18px;padding:28px 22px;box-shadow:0 20px 50px rgba(0,0,0,.45)}h1{margin:0 0 10px;font-size:20px;color:#FDE68A}p{margin:0 0 20px;font-size:14px;line-height:1.6;color:#CBD5E1}button{background:linear-gradient(135deg,#FDE68A,#F59E0B);color:#0F172A;border:none;border-radius:10px;padding:11px 22px;font-size:14px;font-weight:700;cursor:pointer}</style></head><body><div class="card"><h1>東方文化書院 · OCA</h1><p>ไม่มีการเชื่อมต่ออินเทอร์เน็ต กรุณาตรวจสอบสัญญาณแล้วลองใหม่อีกครั้ง<br>You are offline. Please check your connection.<br>当前离线，请检查网络连接后重试。</p><button type="button" onclick="location.reload()">ลองเชื่อมต่อใหม่ / Retry / 重试</button></div></body></html>';
        return new Response(OFFLINE_FALLBACK_HTML, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      })()
    );
    return;
  }

  const reqPath = event.request.url.split('?')[0].toLowerCase();
  if (isSameOrigin && reqPath.endsWith('.onnx')) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request)
          .then((res) => {
            if (res && res.status === 200) {
              const clone = res.clone();
              caches.open('oca-ai-models-v1').then((cache) => cache.put(event.request, clone));
            }
            return res;
          })
          .catch(() => new Response('Offline', { status: 503, statusText: 'Offline' }));
      })
    );
    return;
  }
  const isStaticImg = isSameOrigin && /\.(?:jpg|jpeg|png|webp|svg|ico)$/i.test(reqPath);
  if (isStaticImg) {
    event.respondWith(
      caches.match(event.request, { ignoreSearch: true }).then((cached) => {
        const networkFetch = fetch(event.request)
          .then((res) => {
            if (res && res.status === 200) {
              const clone = res.clone();
              caches.open(IMMUTABLE_MEDIA_CACHE).then((cache) => cache.put(event.request, clone));
            }
            return res;
          })
          .catch(() => cached || new Response('', { status: 408 }));
        return cached || networkFetch;
      })
    );
    return;
  }
  const isPinnedLegacyScript = isSameOrigin && /\/js\/oca-(?:notice-board|slip-guard|email-admin)\.js$/i.test(reqPath);
  const isVersionedAsset = isSameOrigin && !isPinnedLegacyScript && /[?&]v=[^&]+/.test(event.request.url) && (reqPath.endsWith('.js') || reqPath.endsWith('.css'));
  if (isVersionedAsset) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetchWithSwTimeout(event.request, {}, 6000).then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return res;
        }).catch(async () => {
          const fallback = await caches.match(event.request, { ignoreSearch: true });
          return fallback || new Response('Offline', { status: 503, statusText: 'Offline' });
        });
      })
    );
    return;
  }
  const isFreshAsset = isSameOrigin && (reqPath.endsWith('.html') || reqPath.endsWith('.js') || reqPath.endsWith('.css') || reqPath.endsWith('.json') || reqPath.endsWith('/'));
  const fetchTarget = isFreshAsset ? new Request(event.request, { cache: 'no-cache' }) : event.request;

  event.respondWith(
    fetchWithSwTimeout(fetchTarget, {}, 6000)
      .then(async (res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          return res;
        }
        if (!res || res.status >= 500) {
          const cached = await caches.match(event.request) || await caches.match(event.request, { ignoreSearch: true });
          if (cached) return cached;
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(event.request) || await caches.match(event.request, { ignoreSearch: true });
        if (cached) return cached;
        return new Response('', { status: 408, headers: { 'Content-Type': 'text/plain' } });
      })
  );
});

// Background Web Push Notification (Staff PWA + Student Fallback)
self.addEventListener('push', (event) => {
  let payload = { title: 'OCA Staff', body: 'มีอัปเดตใหม่จากระบบ OCA', url: './index.html#dashboard', portal: 'staff', tag: 'oca-staff' };
  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') payload = { ...payload, ...parsed };
    }
  } catch (_) {
    try { if (event.data) payload.body = event.data.text(); } catch (__) {}
  }
  const targetUrl = String(payload.url || './index.html#dashboard');
  const isStaff = payload.portal ? payload.portal === 'staff' : !targetUrl.includes('/student');
  const stableTag = payload.tag
    ? String(payload.tag)
    : (payload.receiptNo ? `oca-rc-${payload.receiptNo}` : `${isStaff ? 'oca-staff' : 'oca-student'}-${payload.ts || Date.now()}`);
  const notifOpts = {
    body: payload.body,
    icon: isStaff ? './icon-192.png' : './student-icon-192.png',
    badge: isStaff ? './favicon.png' : './student-favicon.png',
    tag: stableTag,
    renotify: true,
    silent: false,
    timestamp: Number(payload.ts || Date.now()),
    vibrate: [150, 80, 150],
    data: { url: targetUrl, portal: isStaff ? 'staff' : 'student' }
  };
  if (payload.image && /^https?:\/\//i.test(String(payload.image))) {
    notifOpts.image = String(payload.image).trim();
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, notifOpts)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification && event.notification.data) || {};
  const targetUrl = String(data.url || (data.portal === 'staff' ? './index.html#dashboard' : './student/?tab=finance'));
  const isStaff = data.portal ? data.portal === 'staff' : !targetUrl.includes('/student');
  event.waitUntil(
    self.clients.matchAll({ includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        const u = String(client.url || '');
        const match = isStaff ? !u.includes('/student') : u.includes('/student');
        if (match && 'focus' in client) {
          if (typeof client.navigate === 'function' && !u.endsWith(targetUrl.replace(/^\./, ''))) {
            return client.navigate(targetUrl).then((c) => (c && 'focus' in c ? c.focus() : client.focus())).catch(() => client.focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    try {
      const opts = (event.oldSubscription && event.oldSubscription.options)
        ? event.oldSubscription.options
        : { userVisibleOnly: true };
      await self.registration.pushManager.subscribe(opts).catch(() => null);
    } catch (_) {}
    try {
      const list = await self.clients.matchAll({ includeUncontrolled: true });
      for (const c of list) {
        try { c.postMessage({ type: 'OCA_PUSH_SUB_CHANGED', ts: Date.now() }); } catch (_) {}
      }
    } catch (_) {}
  })());
});
