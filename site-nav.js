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

// Training & consulting tab: emails Tim. Sits left of Crowd Slop on every page's top bar.
for (const bar of document.querySelectorAll('.site-topbar')) {
  if (bar.querySelector('.site-hire') || document.body.classList.contains('embed')) continue;
  const a = document.createElement('a');
  a.className = 'site-hire';
  a.href = 'mailto:twilliamjansen@gmail.com?subject=' + encodeURIComponent('Vibe coding training / consultation');
  a.title = 'Email me about vibe coding training and consultation';
  a.innerHTML = '<span aria-hidden="true">✉️</span><span class="site-hire-text">&nbsp;Training<span class="site-long">&nbsp;&amp;&nbsp;consulting</span></span>';
  a.setAttribute('aria-label', 'Email me about training and consulting');
  const next = bar.querySelector('.site-crowd') || bar.querySelector('.site-coffee');
  if (next) next.before(a); else bar.append(a);
  // Never push a page's own controls off a narrow bar: drop the label first, then the tab.
  const fit = () => {
    const over = () => bar.scrollWidth > bar.clientWidth + 1;
    a.hidden = false;
    a.classList.remove('compact');
    if (over()) a.classList.add('compact');
    if (over() && innerWidth <= 600) a.hidden = true;
  };
  fit();
  addEventListener('resize', fit);
  addEventListener('load', fit);
  new MutationObserver(fit).observe(bar, { childList: true });
}
