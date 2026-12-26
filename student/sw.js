const CACHE_NAME = 'oca-student-859';
const IMMUTABLE_MEDIA_CACHE = 'oca-student-media-v1';
function isImmutableMediaUrl(url) {
  const s = String(url || '').toLowerCase();
  if (s.includes('bank_payment_qr')) return false;
  if (s.includes('thai_address_compact.json')) return true;
  return /\.(?:jpg|jpeg|png|webp|svg|ico)(?:\?|$)/i.test(s);
}
const ASSETS_TO_CACHE = [
  './',
  './manifest.json',
  '../student-icon-192.png',
  '../student-icon-512.png',
  '../student-favicon.png',
  '../oca_logo.png',
  '../css/oca-design-tokens.css',
  '../js/oca-pricing-engine.js',
  '../js/oca-central-hub.js',
  '../js/oca-shared-utils.js',
  '../js/oca-watchdog.js',
  '../js/oca-slip-guard.js',
  '../js/oca-idcard-draft.js',
  '../js/oca-external-exam.js',
  '../js/oca-student-ai-photo.js',
  '../js/oca-notice-board.js',
  '../js/oca-hover-popover.js',
  '../js/oca-student-portal.js',
  '../assets/data/thai_address_compact.json',
  '../assets/images/oca_welcome_bg.jpg',
  '../assets/images/oca_mob_scene.jpg',
  '../assets/images/oca_student_card_front.jpg',
  '../assets/images/oca_student_card_back.jpg',
  '../assets/images/oca_bank_payment_qr.png',
  '../oca_bank_payment_qr.png',
  '../assets/images/oca_modal_fuyou.jpg'
];

self.addEventListener('message', (event) => {
  if (event.data && (event.data.type === 'SKIP_WAITING' || event.data === 'skipWaiting')) {
    self.skipWaiting();
  }
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([caches.open(CACHE_NAME), caches.open(IMMUTABLE_MEDIA_CACHE)]).then(([cache, mediaCache]) => {
      return Promise.allSettled(
        ASSETS_TO_CACHE.map((url) => {
          if (isImmutableMediaUrl(url)) {
            return mediaCache.match(url, { ignoreSearch: true }).then((existing) => {
              if (existing) return existing;
              return fetch(url)
                .then((res) => {
                  if (res && (res.ok || res.type === 'opaque')) return mediaCache.put(url, res);
                })
                .catch(() => {});
            });
          }
          return fetch(url, { cache: 'reload' })
            .then((res) => {
              if (res.ok || res.type === 'opaque') return cache.put(url, res);
            })
            .catch(() => {});
        })
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key.startsWith('oca-student-') && key !== CACHE_NAME && key !== IMMUTABLE_MEDIA_CACHE) {
            return caches.delete(key);
          }
        })
      )
    ).then(() => self.clients.claim())
  );
});

function fetchWithSwTimeout(req, opts = {}, ms = 6000) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, ms) : null;
  const finalOpts = (ctrl && !opts.signal) ? Object.assign({}, opts, { signal: ctrl.signal }) : opts;
  return fetch(req, finalOpts).finally(() => { if (timer) clearTimeout(timer); });
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = event.request.url || '';
  if (!url.startsWith(self.location.origin)) return;
  if (url.includes('supabase.co') || url.includes('script.google.com')) return;

  if (event.request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cached = await caches.match(event.request) || await caches.match('./', { ignoreSearch: true });
        const netPromise = fetchWithSwTimeout(event.request, { cache: 'no-cache' }, 6000)
          .then((res) => {
            if (!res || res.status >= 500) {
              throw new Error('HTTP ' + (res ? res.status : 'NET'));
            }
            if (res.status === 200) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
            }
            return res;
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
const OFFLINE_FALLBACK_HTML = '<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OCA Student Offline</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#022C22;color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;padding:24px;text-align:center}.card{max-width:380px;background:#064E3B;border:1.5px solid #D4AF37;border-radius:18px;padding:28px 22px;box-shadow:0 20px 50px rgba(0,0,0,.45)}h1{margin:0 0 10px;font-size:20px;color:#FDE68A}p{margin:0 0 20px;font-size:14px;line-height:1.6;color:#E2E8F0}button{background:linear-gradient(135deg,#FDE68A,#F59E0B);color:#0F172A;border:none;border-radius:10px;padding:11px 22px;font-size:14px;font-weight:700;cursor:pointer}</style></head><body><div class="card"><h1>東方文化書院 · OCA Student</h1><p>ไม่มีการเชื่อมต่ออินเทอร์เน็ต กรุณาตรวจสอบสัญญาณแล้วลองใหม่อีกครั้ง<br>You are offline. Please check your connection.<br>当前离线，请检查网络连接后重试。</p><button type="button" onclick="location.reload()">ลองเชื่อมต่อใหม่ / Retry / 重试</button></div></body></html>';
        return new Response(OFFLINE_FALLBACK_HTML, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      })()
    );
    return;
  }

  const reqPath = url.split('?')[0].toLowerCase();
  const isStaticImg = !reqPath.includes('bank_payment_qr') && /\.(?:jpg|jpeg|png|webp|svg|ico)$/i.test(reqPath);
  if (isStaticImg) {
    event.respondWith(
      caches.match(event.request, { ignoreSearch: true }).then((cached) => {
        const networkFetch = fetch(event.request)
          .then((res) => {
            if (res && res.status === 200) {
              const clone = res.clone();
              caches.open(IMMUTABLE_MEDIA_CACHE).then((c) => c.put(event.request, clone));
            }
            return res;
          })
          .catch(() => cached || new Response('', { status: 408 }));
        return cached || networkFetch;
      })
    );
    return;
  }
  const isPinnedLegacyScript = /\/js\/oca-(?:notice-board|slip-guard|email-admin)\.js$/i.test(reqPath);
  const isVersionedAsset = !isPinnedLegacyScript && /[?&]v=[^&]+/.test(url) && (reqPath.endsWith('.js') || reqPath.endsWith('.css'));
  if (isVersionedAsset) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetchWithSwTimeout(event.request, {}, 6000).then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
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
  const isFreshAsset = reqPath.endsWith('.html') || reqPath.endsWith('.js') || reqPath.endsWith('.css') || reqPath.endsWith('.json') || reqPath.endsWith('/');
  const fetchTarget = isFreshAsset ? new Request(event.request, { cache: 'no-cache' }) : event.request;

  event.respondWith(
    fetchWithSwTimeout(fetchTarget, {}, 6000)
      .then(async (res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
        } else if (res && res.status >= 500) {
          const cached = await caches.match(event.request) || await caches.match(event.request, { ignoreSearch: true });
          if (cached) return cached;
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(event.request) || await caches.match(event.request, { ignoreSearch: true });
        return cached || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
      })
  );
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'OCA Student',
    body: 'New update from Oriental Culture Academy',
    url: './?tab=finance'
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') payload = Object.assign(payload, parsed);
    }
  } catch (_) {
    try { if (event.data) payload.body = event.data.text(); } catch (__) {}
  }
  const stableTag = payload.tag
    ? String(payload.tag)
    : (payload.receiptNo ? 'oca-rc-' + String(payload.receiptNo) : 'oca-student-' + (payload.ts || Date.now()));
  const notifOpts = {
    body: payload.body,
    icon: '../student-icon-192.png',
    badge: '../student-favicon.png',
    tag: stableTag,
    renotify: true,
    silent: false,
    timestamp: Number(payload.ts || Date.now()),
    data: { url: payload.url || './?tab=finance' },
    vibrate: [150, 80, 150]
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
  try {
    if (self.navigator && typeof self.navigator.clearAppBadge === 'function') {
      self.navigator.clearAppBadge().catch(() => {});
    }
  } catch (_) {}
  let rawUrl = String((event.notification.data && event.notification.data.url) || './?tab=finance').trim();
  let targetUrl = './?tab=finance';
  try {
    const parsed = new URL(rawUrl, self.location.href);
    if (parsed.origin === self.location.origin && parsed.pathname.includes('/student')) {
      targetUrl = '.' + parsed.pathname.replace(/^.*?\/student/, '') + parsed.search + parsed.hash;
      if (!targetUrl.startsWith('./')) targetUrl = './' + targetUrl.replace(/^\.+/, '');
    } else {
      rawUrl = rawUrl.replace(/^(?:\.\/|\/)?(?:OCA\/)?student\/?/i, './');
      if (rawUrl.startsWith('./')) targetUrl = rawUrl;
    }
  } catch (_) {
    rawUrl = rawUrl.replace(/^(?:\.\/|\/)?(?:OCA\/)?student\/?/i, './');
    if (rawUrl.startsWith('./')) targetUrl = rawUrl;
  }
  event.waitUntil(
    self.clients.matchAll({ includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if (client.url && client.url.includes('/student') && 'focus' in client) {
          if ('navigate' in client && typeof client.navigate === 'function' && !String(client.url || '').endsWith(targetUrl.replace(/^\./, ''))) {
            return client.navigate(targetUrl).then((c) => (c && c.focus ? c.focus() : client.focus())).catch(() => client.focus());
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
