/* MediStock Pro PWA glue: registration, install button, safe updates.
   Does not read or write IndexedDB. */
(function () {
  'use strict';
  window.__msInflight = window.__msInflight || 0;   // count of financial writes in progress (set in index.html)
  const native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const ok = ('serviceWorker' in navigator) && /^https?:$/.test(location.protocol) && !native;

  function bar(html) {
    let b = document.getElementById('msPwaBar');
    if (!b) {
      b = document.createElement('div'); b.id = 'msPwaBar';
      b.setAttribute('role', 'status');
      b.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;background:#0a4f44;color:#fff;padding:10px 12px;border-radius:10px;font:14px/1.4 system-ui,sans-serif;display:flex;gap:10px;align-items:center;justify-content:space-between;box-shadow:0 4px 16px rgba(0,0,0,.35)';
      document.body.appendChild(b);
    }
    b.innerHTML = html; b.style.display = 'flex'; return b;
  }
  function hide() { const b = document.getElementById('msPwaBar'); if (b) b.style.display = 'none'; }
  const btn = 'style="background:#fff;color:#0a4f44;border:0;border-radius:8px;padding:8px 12px;font-weight:600"';

  // ---- install prompt (Android Chrome / desktop Chrome & Edge) ----
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); deferred = e; window.msInstallAvailable = true;
    window.dispatchEvent(new Event('ms-install-available'));
  });
  window.msInstall = async function () {
    if (!deferred) return 'unavailable';
    deferred.prompt(); const r = await deferred.userChoice; deferred = null; return r.outcome;
  };
  window.addEventListener('appinstalled', () => { window.msInstalled = true; });

  if (!ok) return;

  // ---- safe update flow ----
  let reg = null, applying = false;
  function offerUpdate() {
    const b = bar('<span>A new version of MediStock Pro is ready. Your data is not changed by updating.</span>' +
      '<span><button id="msUpNow" ' + btn + '>Update now</button> <button id="msUpLater" ' + btn + '>Later</button></span>');
    b.querySelector('#msUpLater').onclick = hide;
    b.querySelector('#msUpNow').onclick = applyUpdate;
  }
  function applyUpdate() {
    if (!reg || !reg.waiting) return hide();
    if (window.__msInflight > 0) {   // never interrupt a sale / purchase / return being saved
      bar('<span>A sale or purchase is being saved. Wait a moment, then tap Update now again.</span><span><button id="msUpOk" ' + btn + '>OK</button></span>')
        .querySelector('#msUpOk').onclick = offerUpdate;
      return;
    }
    applying = true; reg.waiting.postMessage({ type: 'SKIP_WAITING' });
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (applying) location.reload(); });

  window.addEventListener('load', async () => {
    try {
      reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate();
      reg.addEventListener('updatefound', () => {
        const w = reg.installing; if (!w) return;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate();
          if (w.state === 'installed' && !navigator.serviceWorker.controller) window.msOfflineReady = true;
        });
      });
      setInterval(() => { try { reg.update(); } catch (_) {} }, 6 * 60 * 60 * 1000);
    } catch (err) { console.warn('Service worker not registered:', err && err.message); }
  });
})();
