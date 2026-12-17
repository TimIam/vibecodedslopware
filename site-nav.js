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

// Crowd Slop tab: the idea board (/crowd/). Added here so every page's top bar gets it.
for (const bar of document.querySelectorAll('.site-topbar')) {
  if (bar.querySelector('.site-crowd') || document.body.classList.contains('embed')) continue;
  const a = document.createElement('a');
  a.className = 'site-crowd';
  a.href = '/crowd/';
  a.title = 'Crowd Slop: suggest what gets built next, and vote';
  a.innerHTML = '<span aria-hidden="true">💡</span> Crowd<span class="site-long">&nbsp;Slop</span>';
  a.setAttribute('aria-label', 'Crowd Slop: suggest and vote on ideas');
  if (location.pathname.startsWith('/crowd/')) a.setAttribute('aria-current', 'page');
  const coffee = bar.querySelector('.site-coffee');
  if (coffee) coffee.before(a); else bar.append(a);
}
