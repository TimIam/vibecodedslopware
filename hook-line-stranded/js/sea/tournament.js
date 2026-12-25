// Tournaments in the Open Blue. Walk up to the committee barge (E) or press T. Data in tournamentData.js, rules in
// tournamentEngine.js, looks in tournamentScene.js / Board / Trophies / Ending.
// Emits tournament:start {id,name,final}, :catch {name,you,catch}, :lead {name,you}, :finalminute, :end {id,place,prize},
// ending:start, ending:done.
//   ctx.tournament.debug.start(id) / .skip(seconds) / .playEnding() for tests
import * as THREE from 'three';
import { fmtKg, fmtMoney, pick } from '../core/util.js';
import { TOURNAMENTS, TOURNAMENT_BY_ID, RIVALS } from './tournamentData.js';
import { planDay, crewDay, scoreOf, compare, fmtScore, CREW } from './tournamentEngine.js';
import { createBoard, clock, hullOk, HULL_NAMES, TIER, ORD } from './tournamentBoard.js';
import { createScene } from './tournamentScene.js';
import { playEnding } from './tournamentEnding.js';

const BERTH = { x: 21, z: 19 }, REACH = 34, YOU = 'you';
const the = name => /^The /.test(name) ? name : `the ${name}`;

export function createTournament(ctx) {
  const board = createBoard(ctx), scene = createScene(ctx), d = () => ctx.state.data, flags = () => (d().flags.tournament ||= { losses: {}, held: 0 });
  let run = null, ending = null, atLoc = null, hintT = 0;

  const best = id => d().trophies.find(t => t.id === id) || null;
  const locked = t => { const i = TOURNAMENTS.indexOf(t); return i > 0 && !best(TOURNAMENTS[i - 1].id); };
  const whyNot = t => locked(t) ? `Finish in the top three of ${the(TOURNAMENTS[TOURNAMENTS.indexOf(t) - 1].short)} first.` : !hullOk(d().boat || 'raft', t.hull) ? `The committee wants ${HULL_NAMES[t.hull]} or bigger for this one.` : d().money < t.fee ? `You need ${fmtMoney(t.fee - d().money)} more for the entry.` : '';
  const nextUp = () => TOURNAMENTS.find(t => !best(t.id)) || TOURNAMENTS.find(t => best(t.id).place > 1) || TOURNAMENTS[4];
  const voyage = () => { const v = ctx.sea?.voyage; return !!v && typeof v !== 'function'; };
  const here = () => ctx.world.current?.id === 'open' && !voyage();

  function idleChalk() {
    const t = nextUp(); scene.barge?.setHost(t.host);
    scene.chalk(t.name, `Next up. Entry ${fmtMoney(t.fee)}, first prize ${fmtMoney(t.prizes[0])}`, TOURNAMENTS.map(x => { const b = best(x.id); return [x.short, b ? ORD[b.place - 1] : locked(x) ? 'closed' : 'open', b ? ['#f0c96a', '#d6e0e4', '#d2905f'][b.place - 1] : locked(x) ? '#8ba09a' : '#f3efdd']; }));
  }
  function openEntry() {
    if (run) { board.confirm(run.tour.short, () => stop('You withdrew. No refund.')); return; }
    if (ctx.fishing?.busy?.()) { ctx.events.emit('toast', { text: 'Reel in first', kind: 'bad' }); return; }
    board.entry({ best, locked, open: whyNot, defaultId: nextUp().id, enter(id) { const t = TOURNAMENT_BY_ID[id]; if (whyNot(t) || !ctx.state.spend(t.fee)) return; flags().held = t.fee; ctx.state.save(); ctx.ui.closePanel(); start(t); } });
  }

  function start(tour) {
    ctx.fishing?.cancel?.();
    const mercy = Math.min(0.24, (flags().losses[tour.id] || 0) * 0.06), plan = planDay(tour, { mercy });
    const crew = crewDay(d().modules, tour, { bait: d().equipped.bait });
    run = { tour, phase: 'ready', count: 4.2, left: tour.minutes * 60, over: 0, plan, events: [...plan.events, ...crew].sort((a, b) => a.t - b.t), at: 0, caught: { [YOU]: [] }, out: null, leader: null, junk: 0, lastTick: 99, ended: false };
    for (const id of tour.rivals) run.caught[id] = [];
    board.show(tour); scene.launchFleet(tour.rivals, ctx.player.pos.clone()); scene.barge?.setHost(tour.host); standings();
    board.say(tour.hostName, '#ff6a3d', tour.open, true); board.time(clock(run.left));
    ctx.events.emit('tournament:start', { id: tour.id, name: tour.name, final: !!tour.final });
  }
  function standings() {
    const f = run.tour.format, rows = [YOU, ...run.tour.rivals].map(id => { const s = scoreOf(f, run.caught[id]), v = RIVALS[id]; return { id, name: v ? v.name : 'You', color: v ? v.color : '#2a0c02', you: id === YOU, out: run.out === id, score: s.score, tie: s.tie, kg: +s.tie.toFixed(2), label: fmtScore(f, s.score) }; }).sort(compare);
    run.rows = rows; board.rows(rows, f);
    const me = rows.findIndex(r => r.you), my = rows[me], up = rows[me - 1], down = rows[me + 1];
    const gap = (a, b) => (f === 'count' || f === 'slam') && a.score === b.score ? `Level with ${a.name}, behind on weight` : `${f === 'count' || f === 'slam' ? fmtScore(f, a.score - b.score) : fmtKg(Math.max(0.001, a.score - b.score))} behind ${a.name}`;
    board.foot(up ? (up.score ? gap(up, my) : 'Nobody has scored yet') : my.score ? `You lead${down?.score ? ` ${down.name}` : ''}` : 'Nobody has scored yet',
      f === 'best3' && run.caught[YOU].filter(c => c.kind === 'fish').length >= 3 ? `Beat ${fmtKg([...scoreOf(f, run.caught[YOU]).counting].at(-1).kg)} to improve your three` : f === 'slam' ? 'Each species counts once' : '');
    scene.chalk(run.tour.name, run.phase === 'over' ? 'Final result' : 'On the water now', rows.map((r, i) => [`${i + 1}  ${r.name}`, r.out ? 'OUT' : r.label, r.you ? '#ff9a78' : r.color]));
    const lead = rows[0].score > 0 ? rows[0] : null;
    if (lead && lead.id !== run.leader && !run.ended) {
      const old = run.leader; run.leader = lead.id; board.unsay('lead'); ctx.events.emit('tournament:lead', { name: lead.name, you: lead.you });
      if (lead.you) { board.call('You lead', run.left < 60 ? 'Hold on to it' : '', 1.8); if (old) board.say(RIVALS[old].name, RIVALS[old].color, pick(RIVALS[old].behind)); }
      else { if (old === YOU) board.call(`${lead.name.split(' ').slice(-1)[0]} takes the lead`, `${clock(run.left)} left`, 2.2); board.say(lead.name, lead.color, pick(RIVALS[lead.id].lead), false, 'lead'); }
    }
  }
  function score(id, c, crew) {
    run.caught[id].push(c); const v = RIVALS[id];
    if (v) {
      scene.rivalCatch(id, c.kg); const text = c.kind !== 'fish' ? pick(v.junk) : pick(c.kg > 60 || c.rarity === 'legendary' ? v.big : v.small);
      board.say(`${v.name}: ${c.kind === 'fish' ? `${c.name}, ${fmtKg(c.kg)}` : c.name}`, v.color, text, c.rarity === 'legendary');
    } else if (crew) { board.say(`${CREW[crew].label}: ${c.name}, ${fmtKg(c.kg)}`, '#ff6a3d', 'Your deckhand brings one in.'); ctx.events.emit('sfx', { name: 'land', volume: 0.6 }); }
    if (c.kind === 'fish' && (id === YOU || c.kg > 100)) scene.weigh(c.kg);
    ctx.events.emit('tournament:catch', { name: v ? v.name : 'You', you: !v, catch: c }); standings();
  }
  ctx.events.on('fishing:landed', ({ catch: c }) => {
    if (!run || run.ended || run.phase === 'ready' || !c) return;
    if (c.kind !== 'fish') { run.junk++; board.say(run.tour.hostName, '#ff6a3d', `One ${c.name.toLowerCase()}. It does not score, but I admire it.`); return; }
    score(YOU, c);
  });

  function stop(text) { if (!run) return; run = null; flags().held = 0; ctx.state.save(); board.hide(); scene.clearFleet(); if (scene.barge) idleChalk(); if (text) ctx.events.emit('toast', { text }); ctx.events.emit('tournament:end', { place: 0 }); }

  function finish() {
    run.ended = true; run.phase = 'over'; standings();
    const { tour, rows } = run, place = rows.findIndex(r => r.you) + 1, scored = rows[place - 1].score > 0, medal = place <= 3 && scored, prev = best(tour.id), again = prev?.place === 1;
    // the purse is for taking a title; defending one pays a third
    const prize = medal ? Math.round(tour.prizes[place - 1] * (again ? 0.34 : 1)) : 0, boot = run.junk ? Math.round(tour.fee * 0.15 * run.junk) : 0;
    flags().held = 0; if (prize + boot) ctx.state.earn(prize + boot);
    if (medal && (!prev || place < prev.place)) { const t = { id: tour.id, name: tour.name, place, metal: TIER[place - 1], score: rows[place - 1].label }; d().trophies = [...d().trophies.filter(x => x.id !== tour.id), t]; }
    if (place > 1) flags().losses[tour.id] = (flags().losses[tour.id] || 0) + 1; else delete flags().losses[tour.id];
    const champion = tour.final && place === 1 && scored, first = champion && !d().flags.ending; if (champion) d().flags.ending = true; ctx.state.save();
    ctx.events.emit('tournament:end', { id: tour.id, place, prize }); ctx.events.emit('sfx', { name: medal ? 'land_rare' : 'horn' });
    const rival = rows.find(r => !r.you && !r.out) || rows[0], v = RIVALS[rival.id], nextT = TOURNAMENTS[TOURNAMENTS.indexOf(tour) + 1];
    board.hide();
    board.results({ tour, rows, place: scored ? place : Math.max(4, place), prize, boot, quote: { name: rival.name, text: place === 1 ? v.lose_ : v.win },
      note: again && prize ? 'A defended title pays a third of the purse.' : medal && nextT && !prev ? `You are invited to ${the(nextT.short)}.` : !medal && nextT ? 'A top three finish opens the next tournament.' : '',
      done() { run = null; if (first) { ending = playEnding(ctx, scene, () => { ending = null; scene.clearFleet(); idleChalk(); }); } else { scene.clearFleet(); idleChalk(); } } });
  }

  function tick(dt) {
    const { tour } = run;
    if (run.phase === 'ready') {
      if (!['walk', 'fish', 'sail'].includes(ctx.mode)) return;
      const was = Math.ceil(run.count); run.count -= dt; const n = Math.ceil(run.count);
      if (n !== was && n > 0 && n <= 3) { board.call(String(n), tour.name, 1); ctx.events.emit('sfx', { name: 'ui_click' }); }
      if (run.count <= 0) { run.phase = 'run'; board.call('Lines in', '', 1.6); ctx.events.emit('sfx', { name: 'horn' }); }
      return;
    }
    // the clock waits while a menu is open or a fish is being shown off
    if (!['walk', 'fish', 'sail'].includes(ctx.mode)) return;
    if (run.phase === 'run') {
      run.left = Math.max(0, run.left - dt); const t = tour.minutes * 60 - run.left; board.time(clock(run.left));
      while (run.at < run.events.length && run.events[run.at].t <= t) {
        const e = run.events[run.at++], v = RIVALS[e.id];
        if (e.crew) score(YOU, e.catch, e.crew);
        else if (e.disqualified) { run.out = e.id; run.leader = run.leader === e.id ? null : run.leader; board.call('Disqualified', `${v.name}: lead weights in the fish`, 3.2); board.say(v.name, v.color, 'Those are vitamins.', true); ctx.events.emit('sfx', { name: 'horn' }); standings(); }
        else if (e.lost) board.say(`${v.name} lost one`, v.color, pick(v.lost)); else if (run.out !== e.id) score(e.id, e.catch);
      }
      if (!run.last && run.left <= 60 && run.left > 0) { run.last = true; board.last(true); board.call('Final minute', run.rows[0].you ? 'You lead. Do not blink.' : `${run.rows[0].name} leads with ${run.rows[0].label}`, 3); ctx.events.emit('sfx', { name: 'horn' }); ctx.events.emit('tournament:finalminute', {}); }
      const s = Math.ceil(run.left); if (s <= 10 && s > 0 && s !== run.lastTick) { run.lastTick = s; board.call(String(s), '', 0.9); ctx.events.emit('sfx', { name: 'ui_click' }); }
      if (run.left <= 0) {
        ctx.events.emit('sfx', { name: 'horn' });
        if (ctx.fishing?.hud?.state === 'fight') { run.phase = 'extra'; run.over = 90; board.time('FISH ON'); board.call('Fish on!', 'It was hooked before the horn. Land it and it counts.', 3); } else { run.phase = 'over'; run.over = 1.6; board.call('Lines out', '', 1.6); }
      }
    } else if (run.phase === 'extra') {
      run.over -= dt; if (ctx.fishing?.hud?.state !== 'fight' || run.over <= 0) { run.phase = 'over'; run.over = 1.4; board.call('Lines out', '', 1.4); }
    } else if (!run.ended && (run.over -= dt) <= 0) { ctx.fishing?.cancel?.(); finish(); }
  }

  // closed the page in the middle of one: the fee comes back
  ctx.events.on('game:started', () => { const f = flags(); if (f.held > 0 && !run) { const n = f.held; f.held = 0; ctx.state.earn(n); ctx.events.emit('toast', { text: `The committee refunded your ${fmtMoney(n)} entry fee` }); } });
  ctx.events.on('reset', () => stop());

  return {
    get active() { return run && !run.ended ? { name: run.tour.name, id: run.tour.id, format: run.tour.format, timeLeft: run.left, phase: run.phase, rows: run.rows } : null; },
    get ending() { return !!ending; }, get barge() { return scene.barge && { x: BERTH.x, z: BERTH.z, r: 9 }; }, open: openEntry,
    update(dt, t) {
      const loc = ctx.world.current;
      if (here() && loc !== atLoc) {
        atLoc = loc; const b = loc.tournamentBerth || BERTH, s = loc.spawn || { x: 0, z: 0 };
        if (!scene.barge) { scene.buildBarge(b.x, b.z, b.yaw ?? Math.atan2(s.x - b.x, s.z - b.z), nextUp().host); idleChalk(); }
        loc.interactables.push({ id: 'tournament', pos: new THREE.Vector3(b.x, 1, b.z), radius: REACH, label: () => run ? 'Talk to the committee' : 'Tournament sign-up', enabled: () => !ending, action: openEntry });
        hintT = !d().trophies.length && !flags().hinted ? 24 : 0;
      } else if (atLoc && (!here() || loc !== atLoc)) { atLoc = null; if (run) stop('You left the course. Entry forfeited.'); scene.clearFleet(); scene.removeBarge(); }
      if (atLoc && !ending && ['walk', 'sail'].includes(ctx.mode) && ctx.input.pressed('KeyT')) openEntry();
      // said once, under the compass rather than on top of it, and only when nothing else is on screen
      if (hintT > 0 && atLoc && !run && ['walk', 'sail'].includes(ctx.mode) && (hintT -= dt) <= 0) { flags().hinted = true; ctx.sea?.hud?.note('The committee barge is taking entries', ctx.ui.touch ? 'Tap Cups to sign up for a tournament' : 'Press <kbd>T</kbd> to sign up for a tournament', 7); }
      if (run) tick(dt);
      board.update(dt); ending?.update(dt, t); scene.update(dt, t); // the ending first: fireworks are aimed from its camera, not the player's
    },
    debug: { start(id = 'flotsam_open') { start(TOURNAMENT_BY_ID[id]); if (run) run.count = 0.01; }, skip(s) { if (run) run.left = Math.max(0.01, run.left - s); }, playEnding() { ending = playEnding(ctx, scene, () => { ending = null; }); }, get run() { return run; }, get ending() { return ending; }, scene, board },
  };
}
