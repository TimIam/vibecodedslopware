// The 16-bit soundtrack page. Plays The Endgame is Me's 16-bit score and sound effects with the game's own chip code
// (/the-endgame-is-me/js/sfc*.js): the tracks render in the game's music worker, the effects here on the page.
// No audio files: everything is played from the notes when it is first asked for.
import { SR, createBank, renderEvents, softClip, wav } from '/the-endgame-is-me/js/sfc.js';
import { BANK } from '/the-endgame-is-me/js/sfc-bank.js';
import { SFC_TRACKS, renderStem } from '/the-endgame-is-me/js/sfc-score.js';
import { RATINGS, SLOTS } from '/the-endgame-is-me/js/sfc-slots.js';
import { SFX16, SFX_GROUPS } from '/the-endgame-is-me/js/sfc-sfx.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const RMS_TARGET = 0.12;   // the game's loudness for its music
const XFADE = 0.8;         // seconds two tracks overlap
const THROUGH_MIN = 55;    // seconds a track plays in Play through before the next, rounded up to whole loops
const ORDER = ['title', '1', '2', '3', '4', '5', '6', '7', 'secret', 'ending'];
const RATES = ['intensity', 'epicness', 'creepiness', 'calmness'];
const PLACE = s => s === 'title' ? 'Title screen' : s === 'secret' ? 'Udderly Secret Level' : s === 'ending' ? 'End cutscene' : s ? `Level ${s}` : 'Not placed';
const slotOf = id => ORDER.find(s => SLOTS[s] === id) ?? null;
const rank = t => t.slot == null ? 99 : ORDER.indexOf(t.slot);
const TRACKS = SFC_TRACKS.map(t => ({ ...t, slot: slotOf(t.id) })).sort((a, b) => rank(a) - rank(b));
const TOP = Object.fromEntries(RATES.map(k => [k, TRACKS.reduce((a, b) => (RATINGS[b.id]?.[k] ?? 0) > (RATINGS[a.id]?.[k] ?? 0) ? b : a).id]));
const status = s => { $('status').textContent = s; };

// ---- rendering: the game's worker when it starts, otherwise here on the page (a second or two of stall)
let bank = null, worker = null, workerDead = typeof Worker === 'undefined', seq = 0;
const getBank = () => (bank ||= createBank(BANK, 1));
const jobs = new Map(), raw = new Map(), buffers = new Map();
function inPage(id, stem) {
  return new Promise(r => setTimeout(r, 30)).then(() => renderStem(TRACKS.find(t => t.id === id), stem, getBank()));
}
function stem(id, which) {
  if (!workerDead && !worker) {
    try {
      worker = new Worker('/the-endgame-is-me/js/sfc-worker.js', { type: 'module' });
      worker.onmessage = e => {
        const j = jobs.get(e.data.job);
        if (!j) return;
        jobs.delete(e.data.job);
        if (e.data.error) j.reject(new Error(e.data.error)); else j.resolve(e.data);
      };
      worker.onerror = e => {
        e.preventDefault?.();
        workerDead = true; worker = null;
        for (const j of jobs.values()) j.reject(new Error('worker failed'));
        jobs.clear();
      };
    } catch { workerDead = true; worker = null; }
  }
  if (workerDead || !worker) return inPage(id, which);
  return new Promise((resolve, reject) => {
    const job = ++seq;
    jobs.set(job, { resolve, reject });
    worker.postMessage({ job, id, stem: which });
  }).catch(() => inPage(id, which));
}
// both layers of a track, raw: { b: base, f: fight }, each { L, R } one loop long
function render(id) {
  if (!raw.has(id)) {
    const p = Promise.all([stem(id, 'base'), stem(id, 'fight')]).then(([b, f]) => ({ b, f }));
    p.catch(() => raw.delete(id));
    raw.set(id, p);
  }
  return raw.get(id);
}
const rmsOf = (L, R) => { let s = 0; for (let i = 0; i < L.length; i++) s += L[i] * L[i] + R[i] * R[i]; return Math.sqrt(s / (2 * L.length)) || 1; };
const gains = (t, r) => ({ g: RMS_TARGET * (t.level ?? 1) / rmsOf(r.b.L, r.b.R), gf: RMS_TARGET * (t.fightLevel ?? 0.5) / rmsOf(r.f.L, r.f.R) });
function buffer(L, R, k) {
  const b = ac.createBuffer(2, L.length, SR);
  b.copyToChannel(L.map(x => softClip(x * k)), 0);
  b.copyToChannel(R.map(x => softClip(x * k)), 1);
  return b;
}
async function buffersFor(t) {
  if (!buffers.has(t.id)) {
    const r = await render(t.id), { g, gf } = gains(t, r);
    buffers.set(t.id, { base: buffer(r.b.L, r.b.R, g), fight: buffer(r.f.L, r.f.R, gf) });
  }
  return buffers.get(t.id);
}

// ---- the player: one track at a time, crossfaded, the combat layer on its own gain
let ac = null, out = null, now = null, want = null, combat = false, through = false, timer = 0;
function ctx() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    out = ac.createGain();
    out.connect(ac.destination);
    tick();
  }
  if (ac.state === 'suspended') ac.resume().then(draw);
  return ac;
}
async function play(t) {
  ctx();
  want = t.id;
  clearTimeout(timer);
  draw();
  if (!buffers.has(t.id)) status(`Playing ${t.name} from the notes...`);
  let b;
  try { b = await buffersFor(t); } catch (e) { status(`Couldn't render ${t.name}: ${e.message}`); if (want === t.id) want = null; draw(); return; }
  if (want !== t.id) return;   // another track was picked meanwhile
  status('');
  start(t, b, 0);
}
function start(t, b, at) {
  const when = Math.max(ac.currentTime + 0.03, at);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0, when);
  gain.gain.linearRampToValueAtTime(1, when + (now ? XFADE : 0.05));
  gain.connect(out);
  const fg = ac.createGain();
  fg.gain.value = combat ? 1 : 0;
  fg.connect(gain);
  const base = ac.createBufferSource(), fight = ac.createBufferSource();
  base.buffer = b.base; base.loop = true; base.connect(gain);
  fight.buffer = b.fight; fight.loop = true; fight.connect(fg);
  base.start(when); fight.start(when);
  if (now) fadeOut(now, when, XFADE);
  now = { t, gain, fg, base, fight, t0: when };
  want = t.id;
  draw();
  schedule();
}
function fadeOut(p, when, secs) {
  const g = p.gain.gain, from = g.value;
  g.cancelScheduledValues(ac.currentTime);
  g.setValueAtTime(from, ac.currentTime);
  g.setValueAtTime(from, Math.max(ac.currentTime, when));
  g.linearRampToValueAtTime(0, Math.max(ac.currentTime, when) + secs);
  const end = Math.max(ac.currentTime, when) + secs + 0.05;
  try { p.base.stop(end); p.fight.stop(end); } catch {}
}
function stop() {
  clearTimeout(timer);
  if (now) fadeOut(now, ac.currentTime, 0.25);
  now = null; want = null;
  draw();
}
// Play through: after a minute or so of whole loops, the next track in the list takes over on the seam
const nextOf = t => { const l = listed(); return l[(l.indexOf(t) + 1) % l.length]; };
function schedule() {
  clearTimeout(timer);
  if (!through || !now) return;
  const cur = now, L = cur.t.seconds, end = cur.t0 + Math.max(1, Math.ceil(THROUGH_MIN / L)) * L, next = nextOf(cur.t);
  buffersFor(next).catch(() => {});   // ready long before it is needed
  const check = () => {
    if (!through || now !== cur) return;
    if (buffers.has(next.id)) {
      const at = end > ac.currentTime + 0.1 ? end : cur.t0 + Math.ceil((ac.currentTime + 0.1 - cur.t0) / L) * L;
      start(next, buffers.get(next.id), at);
    } else timer = setTimeout(check, 400);
  };
  timer = setTimeout(check, Math.max(0, (end - ac.currentTime - 1.2) * 1000));
}

// ---- the page
const list = $('tracks'), rows = new Map();
let sortBy = 'game';
const listed = () => sortBy === 'game' ? TRACKS : [...TRACKS].sort((a, b) => (RATINGS[b.id]?.[sortBy] ?? 0) - (RATINGS[a.id]?.[sortBy] ?? 0));
for (const t of TRACKS) {
  const r = RATINGS[t.id] || {};
  const li = document.createElement('li');
  li.className = 'trk';
  li.innerHTML = `<button class="play" type="button">▶</button>
    <div><h3>${esc(t.name)}</h3><span class="where">${PLACE(t.slot)}</span><p class="desc">${esc(t.desc)}</p>
      <div class="meta">${esc(t.key)} · ${esc(t.meter)} · ${t.pulse} bpm · loops every ${Math.round(t.seconds)} s · <button type="button" class="dl">Download WAV</button></div></div>
    <div class="rates">${RATES.map(k => `<span>${k[0].toUpperCase() + k.slice(1)}</span><i class="${TOP[k] === t.id ? 'top' : ''}"><b style="width:${(r[k] ?? 0) * 10}%"></b></i><span>${(r[k] ?? 0).toFixed(1)}</span>`).join('')}</div>`;
  li.querySelector('.play').addEventListener('click', () => {
    if (now?.t === t && want === t.id) { if (ac.state === 'running') ac.suspend().then(draw); else ac.resume().then(draw); return; }
    play(t);
  });
  li.querySelector('.dl').addEventListener('click', e => download(t, e.currentTarget));
  rows.set(t.id, li);
}
function order() { for (const t of listed()) list.append(rows.get(t.id)); }
order();
draw();
for (const b of document.querySelectorAll('[data-sort]')) b.addEventListener('click', () => {
  sortBy = b.dataset.sort;
  for (const c of document.querySelectorAll('[data-sort]')) c.setAttribute('aria-pressed', String(c === b));
  order();
  schedule();
});

function draw() {
  const running = ac?.state === 'running';
  for (const [id, li] of rows) {
    const t = TRACKS.find(x => x.id === id), mine = want === id, playing = mine && now?.t.id === id && running;
    li.classList.toggle('on', mine);
    const b = li.querySelector('.play');
    b.textContent = mine && now?.t.id !== id ? '…' : playing ? '❚❚' : '▶';
    b.setAttribute('aria-label', `${playing ? 'Pause' : 'Play'} ${t.name}`);
  }
  const t = TRACKS.find(x => x.id === want);
  $('dock').hidden = !t;
  if (!t) return;
  $('npName').textContent = t.name;
  $('npWhere').textContent = now?.t.id === t.id ? `${PLACE(t.slot)} · ${t.key}` : 'Playing it from the notes...';
  $('dockPlay').textContent = running ? '❚❚' : '▶';
  $('dockPlay').setAttribute('aria-label', running ? 'Pause' : 'Play');
}
function tick() {
  if (now && ac) {
    const L = now.t.seconds, e = ac.currentTime - now.t0;
    $('npProg').style.width = `${e <= 0 ? 0 : (e % L) / L * 100}%`;
  }
  requestAnimationFrame(tick);
}

$('dockPlay').addEventListener('click', () => { if (!ac) return; (ac.state === 'running' ? ac.suspend() : ac.resume()).then(draw); });
$('stop').addEventListener('click', stop);
$('combat').addEventListener('click', () => {
  combat = !combat;
  $('combat').setAttribute('aria-pressed', String(combat));
  if (now) now.fg.gain.setTargetAtTime(combat ? 1 : 0, ac.currentTime, 0.15);
});
const setThrough = on => { through = on; $('through').setAttribute('aria-pressed', String(on)); schedule(); };
$('through').addEventListener('click', () => setThrough(!through));
$('playAll').addEventListener('click', () => {
  document.querySelector('[data-sort="game"]').click();
  setThrough(true);
  play(TRACKS[0]);
});

// one seamless loop as a 16-bit WAV, with the combat layer in if it is switched on
async function download(t, btn) {
  const was = btn.textContent;
  btn.textContent = 'Rendering...';
  btn.disabled = true;
  try {
    const r = await render(t.id), { g, gf } = gains(t, r), n = r.b.L.length;
    const L = new Float32Array(n), R = new Float32Array(n);
    let peak = 1e-9;
    for (let i = 0; i < n; i++) {
      L[i] = r.b.L[i] * g + (combat ? r.f.L[i] * gf : 0);
      R[i] = r.b.R[i] * g + (combat ? r.f.R[i] * gf : 0);
      peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    }
    const k = Math.min(4, 0.89 / peak);
    for (let i = 0; i < n; i++) { L[i] *= k; R[i] *= k; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([wav([L, R])], { type: 'audio/wav' }));
    a.download = `${t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}${combat ? '-combat' : ''}.wav`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  } catch (e) { status(`Couldn't render ${t.name}: ${e.message}`); }
  btn.textContent = was;
  btn.disabled = false;
}

// ---- the sound effects, rendered here on the first click
const fxBufs = new Map();
for (const group of SFX_GROUPS) {
  const h = document.createElement('h4');
  h.textContent = group;
  const box = document.createElement('div');
  box.className = 'fx';
  for (const [name, fx] of Object.entries(SFX16).filter(([, f]) => f.group === group)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `${esc(name.replace(/_/g, ' '))}<small>${esc(fx.desc)}</small>`;
    b.addEventListener('click', () => {
      ctx();
      if (!fxBufs.has(name)) {
        const { L, R } = renderEvents(getBank(), fx.ev, { seconds: fx.secs + 0.6, echo: fx.echo, seed: 5 });
        let peak = 1e-9;
        for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
        fxBufs.set(name, buffer(L, R, 0.6 / peak));
      }
      const s = ac.createBufferSource();
      s.buffer = fxBufs.get(name);
      s.connect(ac.destination);
      s.start();
      b.classList.add('hit');
      setTimeout(() => b.classList.remove('hit'), 250);
    });
    box.append(b);
  }
  $('fx').append(h, box);
}
