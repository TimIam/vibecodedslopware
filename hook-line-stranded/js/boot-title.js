// The title card, up while the game is still being built behind it. It imports nothing but the lettering, so it is on
// screen long before three.js and the island are. A click here is kept and obeyed as soon as the game is ready
// (js/main.js reads window.__hlsBegin). css: style.css.
import { logo } from './ui/logo.js';

const box = document.getElementById('boot'), params = new URLSearchParams(location.search);
if (box && !params.has('autostart')) {
  let has = false; // the same test as state.hasSave
  try { const d = JSON.parse(localStorage.getItem('hook-line-stranded-v1')); has = !params.has('nosave') && d?.v === 1 && (d.stats?.casts > 0 || d.money > 0); } catch { /* blocked or broken: a new game */ }
  const line = box.querySelector('span'), col = document.createElement('div');
  col.className = 'boot-col';
  // its own ids: the real title draws the same logo a moment later
  col.innerHTML = `<div class="boot-logo">${logo().replaceAll('hls-', 'hlsb-')}</div><p>One bent pole. Five islands. A very large ocean.</p>
    <button type="button"><b>${has ? 'Continue' : 'Wash ashore'}</b><small>${has ? 'Pick up where you left off' : 'Start a new game'}</small></button>`;
  col.append(line);
  box.replaceChildren(col);
  box.classList.add('title-card');
  const go = col.querySelector('button');
  go.onclick = () => { window.__hlsBegin = true; go.disabled = true; go.firstChild.textContent = 'Casting off…'; };
}
requestAnimationFrame(() => requestAnimationFrame(() => performance.mark('hls-title-painted')));
