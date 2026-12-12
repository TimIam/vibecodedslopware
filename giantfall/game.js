import { simpleRig } from './simple.js';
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
import { audio, chop, reward, crack, whoosh } from './audio.js';
import { begin, pose } from './motion.js';
import { effects } from './effects.js';

const $ = (id) => document.getElementById(id);
const key = 'giantfall.v1',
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

let tab = 0,
  entries = [],
  lastTier = -1,
  lastLayer = layer(s),
  rig,
  w = 0,
  h = 0,
  wide = false;
let pointer = [0.5, 0.49];
let held = false,
  keyDown = false,
  combo = 0,
  right = false,
  lastHit = -2,
  nextHit = 0;
let clock = 0,
  previous = performance.now(),
  nextSave = 0,
  nextUI = 0,
  autoFX = 0,
  weak = null,
  seq = 0;
let fallStart = null,
  landed = false,
  shake = 0,
  swing = null,
  buffered = null,
  finished = false,
  lastFrame = 0;
const fx = effects($('air'), $('notch'));
const touch = matchMedia('(pointer:coarse)').matches;
const modal = () => $('guide').open || $('victory').open;
function save() {
  s.time = Date.now();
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
        if (!tab && i >= 6) setView(false);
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
    swing = buffered = null;
    lastTier = s.tier;
    rig?.select(s.tier);
    const action = gear[s.tier][3];
    $('strike').setAttribute('aria-label', action + ' the tree. Click, hold, or press Space.');
    $('hint').innerHTML =
      icon(touch ? 'target' : 'mouse') +
      '<span>' +
      (touch ? 'Tap' : 'Click') +
      ' or hold to <strong>' +
      action +
      '</strong></span>';
  }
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
  fx.notch((i + fraction(s)) / layers.length);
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
  w = $('world').clientWidth;
  h = $('world').clientHeight;
  if (!w || !h) return;
  fx.resize(w, h);
  rig?.resize(w, h);
  update();
}
function stop() {
  held = false;
  keyDown = false;
  buffered = null;
}
function setView(isWide) {
  stop();
  wide = isWide;
  $('forest').classList.toggle('wide', wide);
  $('view').innerHTML =
    icon(wide ? 'back' : 'view') + '<span>' + (wide ? 'Back to cutting' : 'View full tree') + '</span>';
  $('view').setAttribute('aria-label', wide ? 'Back to cutting' : 'View full tree');
  $('measure').hidden = !wide;
  $('measure').firstElementChild.textContent = $('size').textContent;
  $('notch').hidden = wide;
  $('backup').hidden = wide || !!rig;
}
$('view').onclick = () => {
  if (fallStart === null) setView(!wide);
};

function fall() {
  stop();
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
  weak = null;
  combo = 0;
  lastHit = -2;
  fallStart = null;
  finished = false;
  lastTier = -1;
  lastLayer = 0;
  $('forest').classList.remove('falling');
  $('weak').hidden = true;
  tab = 0;
  renderShop();
  $('list').scrollTop = 0;
  setView(false);
  update();
  save();
}
function strike(x = 0.5, y = 0.49) {
  if (wide || modal() || fallStart !== null) return;
  if (swing && (!swing.landed || clock - swing.start < 0.082)) {
    buffered = [x, y];
    return;
  }
  const focus = !!weak && Math.hypot((x - weak.x) * w, (y - weak.y) * h) < 43;
  right = !right;
  swing = begin(s.tier, speed(s), clock, swing, right, focus ? weak.x : 0.5, focus ? weak.y : 0.49);
  swing.focus = focus;
  nextHit = clock + 1 / speed(s);
  whoosh(s.tier, swing.contact - clock);
}
function land({ x, y, focus }) {
  if (clock - lastHit > 1.25) combo = 0;
  const { amount, critical, chain } = hit(s, combo, focus);
  if (focus) {
    weak = null;
    $('weak').hidden = true;
  }
  combo++;
  lastHit = clock;
  fx.burst(x, y, critical ? 48 : 13 + s.tier * 3);
  fx.point(x, y, '+' + fmt(amount), critical);
  shake = critical ? 7 : 2.7 + s.tier * 0.25;
  chop(s.tier, critical);
  $('factor').textContent = '×' + chain.toFixed(2);
  if (!weak && ++seq % 13 === 0) {
    weak = {
      x: 0.5 + (Math.random() > 0.5 ? 1 : -1) * 0.164,
      y: 0.43 + 0.138 * Math.random(),
      until: clock + 2.65,
    };
    const el = $('weak');
    el.hidden = false;
    el.style.left = weak.x * 100 + '%';
    el.style.top = weak.y * 100 + '%';
  }
  update();
  if (s.cut >= goal) fall();
}
$('strike').onpointerdown = (e) => {
  if (e.button !== 0 || !e.isPrimary) return;
  e.preventDefault();
  audio(!muted);
  $('strike').focus({ preventScroll: true });
  $('strike').setPointerCapture(e.pointerId);
  const rect = $('strike').getBoundingClientRect();
  held = true;
  pointer = [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height];
  strike(...pointer);
};
$('strike').onpointermove = (e) => {
  if (!held || !e.isPrimary) return;
  const rect = $('strike').getBoundingClientRect();
  pointer = [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height];
};
$('strike').oncontextmenu = (e) => e.preventDefault();
$('strike').onclick = (e) => {
  if (!e.detail) {
    audio(!muted);
    strike();
  }
};
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
  $('strike').addEventListener(event, () => (held = false));
window.addEventListener('keydown', (e) => {
  if (modal()) return;
  if (e.key === 'Escape' && wide && fallStart === null) setView(false);
  if (e.code !== 'Space' || wide || e.target.closest('button:not(#strike),a,input')) return;
  e.preventDefault();
  if (!e.repeat) {
    keyDown = true;
    audio(!muted);
    strike();
  }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') keyDown = false;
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
  // Conserve battery during idle work. Keep full animation while swinging and falling.
  if (
    (finished && fallStart !== null) ||
    (!held && !keyDown && !buffered && (!swing || swing.landed) && clock - lastHit > 1.25 && fallStart === null)
  ) {
    if (now - lastFrame < (reduced || finished ? 100 : 33)) {
      requestAnimationFrame(loop);
      return;
    }
  }
  lastFrame = now;
  const delta = Math.max(0, (now - previous) / 1000),
    dt = Math.min(delta, 0.1);
  previous = now;
  if (document.hidden) {
    requestAnimationFrame(loop);
    return;
  }
  clock += dt;
  let contactFrame = false;
  if (fallStart === null && !modal()) {
    s.elapsed += delta;
    if (swing && !swing.landed && clock >= swing.contact) {
      swing.landed = contactFrame = true;
      land(swing);
    } else if (buffered && swing?.landed && clock - swing.start >= 0.082) {
      const target = buffered;
      buffered = null;
      strike(...target);
    } else if ((held || keyDown) && clock >= nextHit) strike(...(held ? pointer : []));
    if (rate(s) && s.cut < goal - 1) {
      earn(s, rate(s) * delta);
      if (clock > autoFX && !wide && clock - lastHit > 0.38) {
        autoFX = clock + 0.62;
        fx.burst(0.5 + (Math.random() - 0.5) * 0.1, 0.49, 9);
      }
    }
  }
  if (clock >= nextSave) {
    save();
    nextSave = clock + 3;
  }
  if (clock >= nextUI) {
    if (rate(s)) update();
    nextUI = clock + 0.125;
  }
  const age = clock - lastHit,
    active = age < 1.25 && combo > 0;
  $('hint').hidden = active || !!weak || (!!swing && !swing.landed) || (s.tier >= 6 && age < 3);
  $('combo').hidden = !active;
  if (active) $('combo').querySelector('b').style.width = Math.max(0, (1 - age / 1.25) * 100) + '%';
  if (weak && weak.until < clock) {
    weak = null;
    $('weak').hidden = true;
  }
  $('aim').classList.toggle('hit', age < 0.09);
  const motion = pose(swing, contactFrame ? swing.contact : clock);
  const fallTime = fallStart === null ? 0 : clock - fallStart;
  const work =
    s.tier >= 6 && rate(s) > 0 && age > 0.35 && !modal() && !wide
      ? Math.pow(Math.sin(clock * 4.7), 4) * 0.8
      : 0;
  const ground = rig?.render(clock, {
    wide,
    tier: s.tier,
    ...motion,
    stroke: motion.stroke || work,
    right,
    hands: [motion.left, motion.right],
    reduced,
    fall: fallTime,
  });
  if (fallStart !== null && !finished) {
    if ((ground || fallTime > 4.7 || reduced) && !landed) {
      landed = true;
      shake = 13;
      crack(true);
      for (let i = 0; i < 7; i++) fx.burst(0.5 + i * 0.047, 0.86, 29, true);
    }
    if (fallTime > (reduced ? 0.85 : 5.6)) results();
  }
  if (!contactFrame) shake *= Math.exp(-dt * 21);
  if (!reduced && shake > 0.1)
    $('world').style.transform =
      'translate(' +
      (right || s.tier ? -1 : 1) * Math.cos(age * 78) * shake +
      'px,' +
      Math.cos(age * 65) * shake * 0.7 +
      'px)';
  else $('world').style.transform = '';
  fx.draw(dt, clock, wide, reduced);
  requestAnimationFrame(loop);
}
soundUI();
renderShop();
resize();
save();
setView(false);
if (s.tier > 1) entries[s.tier].scrollIntoView({ block: 'center' });
if (loaded.earned >= 1) message('Loggers gathered ' + fmt(loaded.earned) + ' timber', 3900);
new ResizeObserver(resize).observe($('world'));
requestAnimationFrame(loop);
function simple() {
  const el = document.createElement('canvas');
  document.getElementById('render').replaceWith(el);
  el.id = 'render';
  rig = simpleRig(el);
  rig.resize(w, h);
}
import('./rig.js')
  .then(({ buildRig }) => {
    if (
      !$('render').getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' })
    )
      return simple();
    rig = buildRig($('render'));
    rig.resize(w, h);
    rig.select(s.tier);
    $('render').addEventListener('webglcontextlost', simple, { once: true });
  })
  .catch(simple)
  .finally(() => {
    $('backup').hidden = true;
    if (s.cut >= goal) fall();
  });
