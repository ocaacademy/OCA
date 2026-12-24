/**
 * OCA Silent Real-Time Speed & Responsiveness Monitor (v766)
 * Shared by Staff Portal & Student Portal — Zero visible UI clutter, Zero DB writes.
 * Tracks real Supabase API latency (Avg/P95/Slow > 1500ms), UI INP (> 300ms), and Web Vitals.
 */
(function (global) {
  'use strict';
  if (global.OcaPerfMonitor) return;

  const SLOW_API_MS = 1500;
  const STALL_WARN_MS = 3500;
  const SLOW_UI_MS = 300;
  const MAX_SAMPLES = 120;
  const MAX_SLOW_LOGS = 20;
  const WARN_COOLDOWN_MS = 60000;

  const state = {
    startedAt: Date.now(),
    apiSamples: [],
    slowApis: [],
    slowUiEvents: [],
    errorCount: 0,
    lastApiMs: null,
    fcpMs: null,
    lcpMs: null,
    maxInpMs: 0,
    lastSlowWarnAt: 0,
  };

  function calcPercentile(sorted, p) {
    if (!sorted.length) return 0;
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
    return sorted[idx];
  }

  function recordApi(urlStr, ms, status) {
    const dur = Math.max(0, Math.round(ms));
    state.lastApiMs = dur;
    state.apiSamples.push(dur);
    if (state.apiSamples.length > MAX_SAMPLES) state.apiSamples.shift();
    if (status >= 400) state.errorCount += 1;
    if (dur >= SLOW_API_MS) {
      const shortPath = String(urlStr || '').replace(/^https?:\/\/[^/]+/, '').slice(0, 96);
      state.slowApis.unshift({ at: new Date().toISOString(), path: shortPath, ms: dur, status: status || 0 });
      if (state.slowApis.length > MAX_SLOW_LOGS) state.slowApis.pop();
    }
    if (dur >= STALL_WARN_MS && (Date.now() - state.lastSlowWarnAt) > WARN_COOLDOWN_MS) {
      state.lastSlowWarnAt = Date.now();
      if (typeof global.showToast === 'function') {
        global.showToast('การเชื่อมต่อช้ากว่าปกติ', `การตอบสนองฐานข้อมูลใช้เวลา ${(dur / 1000).toFixed(1)} วินาที`, 'warning');
      }
    }
    const latEl = document.getElementById('sysStatLatency');
    if (latEl) latEl.textContent = `${dur} ms`;
  }

  // 1. Passive Fetch Timing Wrapper (Supabase REST / Auth / Edge / Storage)
  if (typeof global.fetch === 'function' && !global.fetch.__ocaPerfWrapped) {
    const origFetch = global.fetch.bind(global);
    const wrappedFetch = function (input, init) {
      const urlStr = typeof input === 'string' ? input : String((input && input.url) || '');
      const isTracked = /supabase\.co\/(rest|auth|functions|storage)\//i.test(urlStr);
      if (!isTracked) return origFetch(input, init);
      const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      return origFetch(input, init).then(
        (res) => {
          const t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
          recordApi(urlStr, t1 - t0, res ? res.status : 0);
          return res;
        },
        (err) => {
          const t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
          if (!err || err.name !== 'AbortError') recordApi(urlStr, t1 - t0, 0);
          throw err;
        }
      );
    };
    wrappedFetch.__ocaPerfWrapped = true;
    global.fetch = wrappedFetch;
  }

  // 2. Web Vitals & UI Responsiveness Observer (FCP, LCP, INP)
  const PerfObs = global.PerformanceObserver;
  if (typeof PerfObs === 'function') {
    try {
      new PerfObs((list) => {
        list.getEntries().forEach((e) => {
          if (e.name === 'first-contentful-paint') state.fcpMs = Math.round(e.startTime);
        });
      }).observe({ type: 'paint', buffered: true });
    } catch (_) {}
    try {
      new PerfObs((list) => {
        const entries = list.getEntries();
        if (entries.length) state.lcpMs = Math.round(entries[entries.length - 1].startTime);
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    } catch (_) {}
    try {
      new PerfObs((list) => {
        list.getEntries().forEach((e) => {
          const d = Math.round(e.duration || 0);
          if (d > state.maxInpMs) state.maxInpMs = d;
          if (d >= SLOW_UI_MS) {
            state.slowUiEvents.unshift({ at: new Date().toISOString(), name: e.name || 'interaction', ms: d });
            if (state.slowUiEvents.length > MAX_SLOW_LOGS) state.slowUiEvents.pop();
          }
        });
      }).observe({ type: 'event', buffered: true, durationThreshold: SLOW_UI_MS });
    } catch (_) {}
  }

  function getReport() {
    const sorted = state.apiSamples.slice().sort((a, b) => a - b);
    const avgMs = sorted.length ? Math.round(sorted.reduce((a, b) => a + b, 0) / sorted.length) : 0;
    const p95Ms = calcPercentile(sorted, 95);
    const health = !sorted.length ? 'IDLE' : (p95Ms < 600 ? 'FAST' : (p95Ms < SLOW_API_MS ? 'MODERATE' : 'SLOW'));
    return {
      portal: /\/student\b/i.test(String(location.pathname || '')) ? 'STUDENT' : 'STAFF',
      health,
      apiCount: sorted.length,
      lastApiMs: state.lastApiMs,
      avgApiMs: avgMs,
      p95ApiMs: p95Ms,
      slowApiCount: state.slowApis.length,
      errorCount: state.errorCount,
      fcpMs: state.fcpMs,
      lcpMs: state.lcpMs,
      maxInpMs: state.maxInpMs,
      slowApis: state.slowApis.slice(0, 5),
      slowUiEvents: state.slowUiEvents.slice(0, 5),
    };
  }

  async function pingNow() {
    if (typeof global._supabase === 'undefined' || !global._supabase) return { ok: false, ms: null };
    const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    try {
      const { error } = await global._supabase.from('fee_settings').select('key').limit(1);
      const ms = Math.round(((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - t0);
      if (error) return { ok: false, ms, error: error.message };
      return { ok: true, ms };
    } catch (err) {
      return { ok: false, ms: null, error: (err && err.message) || String(err) };
    }
  }

  function reset() {
    state.apiSamples = [];
    state.slowApis = [];
    state.slowUiEvents = [];
    state.errorCount = 0;
    state.maxInpMs = 0;
  }

  global.OcaPerfMonitor = { getReport, pingNow, reset };
})(window);
