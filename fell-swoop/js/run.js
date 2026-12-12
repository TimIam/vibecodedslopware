import { icon } from './icons.js';
import {
  gear,
  upgrades,
  layers,
  goal,
  fresh,
  restore,
  power,
  rate,
  cost,
  speed,
  buy,
  earn,
  hit,
  layer,
  fraction,
} from './mill.js';
import { audio, chop, reward, crack } from './impact.js';
import { Sweep } from './sweep.js';
import { buildStand } from './stand.js';

const $ = (id) => document.getElementById(id);
const key = 'fellswoop.giant.v1',
  local = {
    get(k) {
      try {
        return localStorage.getItem(key + k);
      } catch {
        return null;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(key + k, v);
        return true;
      } catch {
        return false;
      }
    },
  };
const loaded = restore(local.get(''), Date.now());
let s = loaded.s,
  muted = local.get('.muted') === '1';
let reduced =
  local.get('.motion') === null
    ? matchMedia('(prefers-reduced-motion: reduce)').matches
    : local.get('.motion') === '1';
const fmt = (n) => {
  if (n < 10000) return Math.floor(n).toLocaleString('en-US');
  const base = n >= 1e9 ? 1e9 : n >= 1e6 ? 1e6 : 1000;
  return (
    Number((Math.floor((n / base) * 100) / 100).toFixed(2)) + (base === 1e9 ? 'B' : base === 1e6 ? 'M' : 'K')
  );
};
const pad = (n) => ('0' + n).slice(-2);
const time = (secs) => Math.floor(secs / 60) + 'm ' + pad(Math.floor(secs % 60)) + 's';
let toastTimer;
function message(str, ms = 2100) {
  $('toast').textContent = str;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms);
}

const m = new Sweep(),
  keys = {},
  drawer = document.querySelector('aside');
const rig = buildStand($('render'));
rig.wood.restore(s.marks);
rig.angle = s.angle;
let tab = 0,
  entries = [],
  lastTier = -1,
  lastLayer = layer(s),
  wide = false,
  first = local.get('.view') === 'first',
  combo = 0,
  lastHit = -2,
  clock = 0,
  previous = performance.now(),
  nextSave = 0,
  nextUI = 0,
  autoFX = 0,
  fallStart = null,
  landed = false,
  finished = false,
  lastFrame = 0;
const modal = () => $('guide').open || $('victory').open;
const progress = () => (layer(s) + fraction(s)) / layers.length;
function save() {
  s.time = Date.now();
  s.marks = rig.wood.save();
  s.angle = rig.angle;
  const ok = local.set('', JSON.stringify(s));
  $('saved').lastElementChild.textContent = ok ? 'Saved' : 'No save';
  $('storage').textContent = ok
    ? 'Progress saves automatically in this browser.'
    : 'Storage unavailable. Progress lasts until you leave this page.';
}
function renderShop() {
  const body = $('list');
  const scroll = body.scrollTop;
  body.replaceChildren();
  $('equipment').setAttribute('aria-pressed', String(!tab));
  $('upgrades').setAttribute('aria-pressed', String(!!tab));
  entries = (tab ? upgrades : gear).map(([name, detail], i) => {
    if (!tab && i === 6) {
      const label = document.createElement('h3');
      label.textContent = 'Heavy machinery';
      body.append(label);
    }
    const btn = document.createElement('button');
    btn.className = 'row';
    const art = tab
      ? '<div class="symbol">' + icon(detail) + '</div>'
      : '<img draggable="false" src="assets/item' + i + '.webp" alt="">';
    const sub = tab ? upgrades[i][5] : fmt(power({ ...s, tier: i })) + ' per hit';
    const note = tab ? ' <span class="level">Lv. ' + s.levels[i] + '</span>' : '';
    btn.innerHTML =
      art + '<div><strong>' + name + note + '</strong><small>' + sub + '</small></div><span></span>';
    btn.onclick = () => {
      if (fallStart !== null) return;
      audio(!muted);
      if (buy(s, tab, i)) {
        reward();
        save();
        if (!tab) message(gear[i][0] + ' equipped', 1250);
        renderShop();
        update();
        const item = entries[tab ? i : Math.min(i + 1, gear.length - 1)];
        item.scrollIntoView({ block: 'nearest', behavior: reduced ? 'instant' : 'smooth' });
        if (!tab) camp(false);
        if (!tab || s.levels[i] >= upgrades[i]?.[4]) return;
        entries[i].focus({ preventScroll: true });
      } else if (!tab && i <= s.tier)
        message(i === s.tier ? 'Already equipped' : 'Replaced by ' + gear[s.tier][0].toLowerCase());
      else if (!tab && i > s.tier + 1) message('Get the ' + gear[s.tier + 1][0].toLowerCase() + ' first');
      else if (tab && i === 4 && !s.levels[0]) message('Hire a logger first');
      else if (tab && s.levels[i] >= upgrades[i][4]) message('Fully upgraded');
      else message(fmt(Math.ceil((tab ? cost(s, i) : gear[i][1]) - s.bank)) + ' more timber needed', 1250);
    };
    body.append(btn);
    return btn;
  });
  body.scrollTop = scroll;
}
function affordable(i) {
  return s.levels[i] < upgrades[i][4] && s.bank >= cost(s, i) && (i !== 4 || s.levels[0]);
}
function shop() {
  const canGear = s.tier < gear.length - 1 && s.bank >= gear[s.tier + 1][1];
  $('equipment').classList.toggle('ready', !!tab && canGear);
  $('upgrades').classList.toggle('ready', !tab && upgrades.some((_, i) => affordable(i)));
  entries.forEach((btn, i) => {
    const value = tab ? cost(s, i) : gear[i][1];
    const mode = tab
      ? s.levels[i] >= upgrades[i][4]
        ? 'max'
        : affordable(i)
          ? 'available'
          : 'waiting'
      : i === s.tier
        ? 'equipped'
        : i < s.tier
          ? 'owned'
          : i > s.tier + 1
            ? 'locked'
            : canGear
              ? 'available'
              : 'waiting';
    if (btn.dataset.mode === mode) return;
    btn.dataset.mode = mode;
    btn.className = 'row ' + mode;
    const badge = btn.lastElementChild;
    const labels = { equipped: 'Equipped', owned: 'Owned', max: 'Max' };
    badge.className = labels[mode] ? 'badge' : 'cost';
    badge.innerHTML = labels[mode] ? icon('check') + labels[mode] : fmt(value);
    btn.setAttribute('aria-disabled', String(mode !== 'available'));
    if (!labels[mode]) badge.title = value.toLocaleString('en-US') + ' timber';
  });
}
function update() {
  const i = layer(s);
  if (i !== lastLayer) {
    if (i > lastLayer) {
      reward();
      message('Layer ' + (i + 1) + '  ·  ' + layers[i][0]);
    }
    lastLayer = i;
  }
  if (s.tier !== lastTier) {
    lastTier = s.tier;
    rig?.select(s.tier);

    m.reset(m.grip);
    $('item').src = 'assets/item' + s.tier + '.webp';
    $('tool').textContent = gear[s.tier][0];
    $('cam').hidden = s.tier >= 6;
    $('tip').textContent =
      s.tier >= 4
        ? 'Hold to cut · Drag to steer'
        : s.tier
          ? 'Drag across the trunk to swing'
          : 'Swipe across the trunk to punch';
    $('strike').setAttribute('aria-label', $('tip').textContent);
  }
  $('wood').textContent = fmt(s.bank);
  $('yield').textContent = fmt(power(s)) + ' / hit   ·   ' + fmt(rate(s)) + ' / sec';
  const next = gear[s.tier + 1];
  $('nextTool').src = next ? 'assets/item' + (s.tier + 1) + '.webp' : 'assets/logs.webp';
  $('nextLabel').textContent = next ? next[0] : 'Camp';
  $('price').textContent = next ? fmt(next[1]) + ' timber' : 'Upgrades';
  $('buy').classList.toggle('ready', !!next && s.bank >= next[1]);
  $('bank').textContent = fmt(s.bank);
  $('power').textContent = fmt(power(s));
  $('auto').textContent = fmt(rate(s));
  $('size').textContent = (1250 + s.trees * 125).toLocaleString('en-US') + ' ft';
  $('stage').textContent = 'Layer ' + (i + 1) + ' of ' + layers.length;
  $('layer').textContent = layers[i][0];
  const start = layers[i - 1]?.[1] || 0;
  $('count').textContent =
    s.cut === goal - 1 ? 'Final hit!' : fmt(s.cut - start) + ' / ' + fmt(layers[i][1] - start);
  $('fill').style.width = 100 * fraction(s) + '%';
  shop();
}
function choose(n) {
  if (n === tab) return;
  tab = n;
  renderShop();
  shop();
  $('list').scrollTop = 0;
  if (!tab && s.tier > 1) entries[s.tier].scrollIntoView({ block: 'center' });
}
$('equipment').onclick = () => choose(0);
$('upgrades').onclick = () => choose(1);

function resize() {
  rig.resize($('world').clientWidth, $('world').clientHeight);
}
function stop() {
  m.release(true);
  for (const k of Object.keys(keys)) keys[k] = false;
}
function camp(open) {
  if (fallStart !== null) return;
  stop();
  drawer.hidden = !open;
  if (open) {
    choose(0);
    entries[s.tier].scrollIntoView({ block: 'center' });
    $('closeCamp').focus({ preventScroll: true });
  } else $('strike').focus({ preventScroll: true });
}
$('camp').onclick = $('balance').onclick = () => camp(drawer.hidden);
$('closeCamp').onclick = () => camp(false);
$('buy').onclick = () => {
  if (!gear[s.tier + 1]) {
    camp(true);
    choose(1);
    return;
  }
  choose(0);
  if (s.bank < gear[s.tier + 1][1]) {
    camp(true);
    return;
  }
  entries[s.tier + 1].click();
};
function camera() {
  $('cam').lastElementChild.textContent = first ? 'Third person' : 'First person';
  local.set('.view', first ? 'first' : 'third');
}
$('cam').onclick = () => {
  first = !first;
  camera();
};
function setView(isWide) {
  stop();
  wide = isWide;
  $('forest').classList.toggle('wide', wide);
  $('view').innerHTML =
    icon(wide ? 'back' : 'view') + '<span>' + (wide ? 'Back to cutting' : 'View full tree') + '</span>';
  $('view').setAttribute('aria-label', wide ? 'Back to cutting' : 'View full tree');
  $('measure').hidden = !wide;
  $('measure').firstElementChild.textContent = $('size').textContent;
}
$('view').onclick = () => {
  if (fallStart === null) setView(!wide);
};

function fall() {
  stop();
  drawer.hidden = true;
  save();
  finished = false;
  landed = false;
  fallStart = clock;
  $('forest').classList.add('falling');
  $('toast').classList.remove('show');
  setView(true);
  crack(false);
}
function results() {
  finished = true;
  $('summary').textContent =
    'You felled a ' +
    $('size').textContent +
    ' sequoia in ' +
    s.hits.toLocaleString('en-US') +
    (s.hits === 1 ? ' hit and ' : ' hits and ') +
    time(s.elapsed) +
    ' of play. The next tree is 125 ft taller. Start again with bare fists and +' +
    (s.trees + 1) * 25 +
    '% power.';
  $('victory').showModal();
  reward();
}
$('victory').oncancel = (e) => e.preventDefault();
$('next').onclick = () => {
  $('victory').close();
  restart(s.trees + 1);
};
$('replay').onclick = () => {
  $('victory').close();
  audio(!muted);
  fall();
};
function restart(n) {
  s = fresh(n);
  rig.reset();
  combo = 0;
  lastHit = -2;
  fallStart = null;
  finished = false;
  lastTier = -1;
  lastLayer = 0;
  $('forest').classList.remove('falling');

  tab = 0;
  renderShop();
  $('list').scrollTop = 0;
  setView(false);
  update();
  save();
}

function land({ height, side, force }) {
  if (clock - lastHit > 1.65) combo = 0;
  const { amount, critical, chain } = hit(s, combo++, false, force);
  lastHit = clock;
  rig.impact(height, side, s.tier, force, progress());
  chop(s.tier, critical || force > 2);
  const pop = $('feedback');
  pop.textContent = (critical ? 'Critical  ' : force > 2 ? 'Deep hit  ' : '') + '+' + fmt(amount);
  pop.style.color = critical || force > 2 ? '#ffd072' : '#fff7df';
  pop.animate(
    [
      { opacity: 1, transform: 'translate(-50%,0)' },
      { opacity: 0, transform: 'translate(-50%,-65px)' },
    ],
    { duration: 620, fill: 'forwards' }
  );
  $('tip').textContent = force.toFixed(1) + '× power   ·   ' + chain.toFixed(2) + '× combo';
  update();
  if (s.cut >= goal) fall();
}
$('sens').value = local.get('.sens') || 100;
$('sens').onchange = () => local.set('.sens', $('sens').value);
const area = $('strike');
function pointer(e) {
  const r = area.getBoundingClientRect(),
    unit = Math.min(r.width * 0.24, r.height * 0.43);
  return [
    (((e.clientX - r.left - r.width * 0.5) / unit) * $('sens').value) / 100,
    (r.top + r.height * 0.5 - e.clientY) / unit,
  ];
}
area.onpointerdown = (e) => {
  if (e.button !== 0 || !e.isPrimary || wide) return;
  if (!drawer.hidden) {
    camp(false);
    return;
  }
  e.preventDefault();
  audio(!muted);
  area.focus({ preventScroll: true });
  area.setPointerCapture(e.pointerId);
  m.press(...pointer(e));
};
area.onpointermove = (e) => {
  if (m.held && e.isPrimary) m.move(...pointer(e));
};
area.onpointerup = (e) => {
  if (m.held && e.isPrimary) m.release();
};
area.onpointercancel = stop;
area.oncontextmenu = (e) => e.preventDefault();
area.onclick = (e) => {
  if (!e.detail && !wide && drawer.hidden) m.queued = true;
};
window.addEventListener('keydown', (e) => {
  if (modal() || fallStart !== null || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape') {
    if (!drawer.hidden) camp(false);
    else if (wide) setView(false);
    else $('help').click();
    return;
  }
  if (e.code === 'KeyE') {
    camp(drawer.hidden);
    return;
  }
  if (!drawer.hidden || wide) return;
  if (e.code === 'KeyT' && s.tier < 6) $('cam').click();
  if (e.code === 'KeyX') m.reset(-m.grip);
  if (e.code === 'KeyM') $('sound').click();
  if (e.code === 'Space') {
    if (e.target.closest('a,input')) return;
    e.preventDefault();
    audio(!muted);
    m.queued = true;
  }
  keys[e.code] = true;
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});
window.addEventListener('blur', stop);
function soundUI() {
  $('sound').innerHTML = icon(muted ? 'quiet' : 'sound');
  $('sound').title = muted ? 'Enable sound' : 'Mute sound';
  $('sound').setAttribute('aria-label', $('sound').title);
}
$('sound').onclick = () => {
  muted = !muted;
  local.set('.muted', muted ? '1' : '0');
  audio(!muted);
  soundUI();
};
if (!document.fullscreenEnabled) $('full').hidden = true;
$('full').onclick = () =>
  (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(
    () => message('Full screen unavailable')
  );
document.addEventListener('fullscreenchange', () => {
  $('full').innerHTML = icon(document.fullscreenElement ? 'shrink' : 'expand');
  $('full').title = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  $('full').setAttribute('aria-label', $('full').title);
});
$('motion').checked = reduced;
$('motion').onchange = () => {
  reduced = $('motion').checked;
  local.set('.motion', reduced ? '1' : '0');
};
$('help').onclick = () => {
  if (fallStart !== null) return;
  stop();
  save();
  $('reset').textContent = 'Restart this tree';
  $('record').textContent =
    'Trees felled · ' +
    s.trees +
    '     /     Hits · ' +
    s.hits.toLocaleString('en-US') +
    '     /     Time · ' +
    time(s.elapsed);
  $('guide').showModal();
};
for (const btn of [$('resume'), $('guide').querySelector('.close')]) btn.onclick = () => $('guide').close();
$('reset').onclick = () => {
  if ($('reset').textContent === 'Restart this tree')
    $('reset').textContent = 'Confirm losing tools and progress';
  else {
    $('guide').close();
    restart(s.trees);
  }
};

let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stop();
    hiddenAt = Date.now();
    save();
    audio(false);
  } else {
    if (hiddenAt) {
      const amount = earn(s, Math.min(14400, Math.max(0, Date.now() - hiddenAt) / 1000) * rate(s));
      if (amount > 0) message('Loggers gathered ' + fmt(amount) + ' timber');
      hiddenAt = 0;
      update();
      save();
    }
    previous = performance.now();
    audio(!muted);
  }
});
window.addEventListener('pagehide', save);

function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden || modal()) {
    previous = now;
    return;
  }
  if (
    !m.held &&
    !m.queued &&
    !keys.Space &&
    clock - lastHit > 1.2 &&
    fallStart === null &&
    now - lastFrame < 30
  )
    return;
  lastFrame = now;
  const delta = Math.max(0, (now - previous) / 1000),
    dt = Math.min(delta, 0.08);
  previous = now;
  clock += dt;
  if (fallStart === null) {
    s.elapsed += delta;
    if (!wide && drawer.hidden) m.step(dt, s.tier, speed(s), keys.Space, land);
    if (rate(s) && s.cut < goal - 1) {
      earn(s, rate(s) * delta);
      if (clock > autoFX && clock - lastHit > 0.36 && !wide) {
        autoFX = clock + 0.57;
        rig.impact(0, -1, s.tier, 1, progress(), true);
      }
    }
  }
  if (clock >= nextSave) {
    save();
    nextSave = clock + 3;
  }
  if (clock >= nextUI) {
    if (rate(s)) update();
    nextUI = clock + 0.12;
  }
  const fallTime = fallStart === null ? 0 : clock - fallStart;
  const motion = Object.create(m);
  if (s.tier >= 6 && rate(s) && clock - lastHit > 0.42) motion.pulse = Math.sin(clock * 4) ** 2;
  const pos = rig.draw(dt, clock, { tier: s.tier, m: motion, keys, first, wide, fall: fallTime, reduced });
  if (fallStart !== null && !finished) {
    if ((pos.down || fallTime > 4.7 || reduced) && !landed) {
      landed = true;
      crack(true);
    }
    if (fallTime > (reduced ? 0.85 : 5.6)) results();
  }
  if (wide) return;
  for (const id of ['aim', 'feedback']) {
    $(id).style.left = pos.x * 100 + '%';
    $(id).style.top = pos.y * 100 + '%';
  }
  $('aim').classList.toggle('hit', m.pulse > 0.5);
  $('track').lastElementChild.style.left = 50 + m.x * 38 + '%';
  $('track').firstElementChild.style.width = Math.min(100, Math.abs(m.v) * 7) + '%';
  if (clock - lastHit > 1.65)
    $('tip').textContent =
      s.tier >= 4
        ? 'Hold to cut · Drag to steer'
        : s.tier
          ? 'Drag across the trunk to swing'
          : 'Swipe across the trunk to punch';
}
camera();
soundUI();
renderShop();
resize();
update();
save();
setView(false);
if (loaded.earned >= 1) message('Loggers gathered ' + fmt(loaded.earned) + ' timber', 3700);
if (s.cut >= goal) fall();
new ResizeObserver(resize).observe($('world'));
requestAnimationFrame(loop);
