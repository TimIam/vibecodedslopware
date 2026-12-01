// Native link keyboard activation must not also trigger a game's global shortcuts.
// Capture before canvas engines that handle keys on window/document.
window.addEventListener('keydown', event => {
  if (event.target.closest?.('.site-topbar a')) event.stopImmediatePropagation();
}, true);

// Visit, download and store-click counting (see /track.js: no cookies, honors GPC and Do Not Track).
if (!window.__slopTrack && !document.querySelector('script[src="/track.js"]')) {
  const s = document.createElement('script');
  s.src = '/track.js';
  s.defer = true;
  document.head.append(s);
}
