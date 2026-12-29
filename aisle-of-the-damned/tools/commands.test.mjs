// Slash commands: the tables and parsers (js/commands.js), and what js/ui-chat.js does with them in an offline game.
//   node --test tools/commands.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { COMMANDS, EMOTES, HELP, parse, emoteText, gestureOf, closest, complete, rollRange, howLong } from '../js/commands.js';
import { createCrew } from '../js/group.js';

// the few things ui-chat.js asks of the page
const cls = () => { const l = new Set(); return { add: x => l.add(x), remove: x => l.delete(x), contains: x => l.has(x), toggle: () => {} }; };
const node = () => ({ classList: cls(), dataset: { f: 'all' }, style: { removeProperty() {}, setProperty() {} }, h: {}, value: '', textContent: '', children: [], innerHTML: '', addEventListener(e, f) { this.h[e] = f; }, querySelector: () => node(), querySelectorAll: () => [], focus() {}, blur() {}, setSelectionRange() {}, contains: () => false });
const els = {}; globalThis.document = { querySelector: s => (els[s] ||= node()) }; globalThis.addEventListener ||= () => {};
const Chat = await import('../js/ui-chat.js');

function rig({ live = false, members = [], invites = [] } = {}) {
  const sent = [], whispers = [], gestures = [], said = [], log = [];
  const hero = { id: 1, team: 1, x: 0, z: 0, face: 0, alive: true, kind: 'hero' };
  const wolf = { id: 2, team: 2, x: 5, z: 0, alive: true, name: 'Weevil Rat', kind: 'monster' }, pal = { id: 3, team: 1, x: 1, z: 1, alive: true, name: 'Brakk', kind: 'ally', partyId: 'f2', autoTarget: 2 };
  const ents = [hero, wolf, pal];
  const G = { orders: { command: id => id }, plan: { command: () => { } }, mode: 'town', time: 0, char: { name: 'Ann', level: 3, cls: 'mender' }, classes: {}, hero, target: null, looking: null, picked: null, log, party: [], others: [], world: { ents, byId: id => ents.find(e => e.id === id) },
    say(msg, kind) { log.push({ t: log.length, msg, kind }); said.push(msg); }, zoneName: z => z,
    selectTarget(e) { G.target = e; G.picked = null; }, attack(e) { G.hit = e; }, stopAttack: () => !!G.hit && !(G.hit = null) };
  const S = { live, syndicate: null, data: { invites, offers: [] }, members: () => members, known: () => [], find: () => null, ignores: id => id === 'bad', answer: (i, yes) => said.push(yes ? 'ACCEPT' : 'DECLINE'), async send(c, t, to) { whispers.push([c, t, to]); return { text: t, to }; } };
  G.crew = createCrew(G, S);
  let hear; const peers = [{ id: 'b', name: 'Bob', x: 3, z: 0 }, { id: 'a2', name: 'Ann Lee', x: 0, z: 4 }];
  const follow = { on: false, name: null, start(p) { follow.on = true; follow.name = p.name; }, stop() { follow.on = false; } };
  Chat.init({ G, S, Net: { sendChat: (...a) => sent.push(a), onChat: f => { hear = f; }, players: () => [] }, peers: () => peers, folk: () => [wolf, pal], follow, nearestFoe: () => wolf, gesture: (id, g) => gestures.push([id, g]) });
  Chat.run('/say');
  return { G, S, sent, whispers, gestures, said, follow, wolf, pal, hero, peers, hear: m => hear({ zone: 'town', x: 0, z: 0, ...m }), last: () => said.at(-1) };
}

test('parsing', () => {
  assert.equal(parse('hello /follow'), null);
  assert.deepEqual(parse('  /Follow   Ann Lee '), { cmd: 'follow', id: 'follow', rest: 'Ann Lee' });
  assert.equal(parse('/f Bob').id, 'follow'); assert.equal(parse('/a').id, 'assist'); assert.equal(parse('/tar rat').id, 'target');
  assert.equal(parse('/?').id, 'help'); assert.equal(parse('/').id, 'help'); assert.equal(parse('/me grins').id, 'emote');
  assert.equal(parse('/ty').id, 'emote:thank'); assert.equal(parse('/constructor').id, null); assert.equal(parse('/__proto__').id, null);
});
test('the old short names still mean what they did', () => {
  for (const [n, id] of Object.entries({ s: 'say', p: 'party', g: 'party', sy: 'syndicate', z: 'zone', 1: 'zone', t: 'tradechat', 2: 'tradechat', w: 'whisper', r: 'reply', inv: 'invite', e: 'emote', random: 'roll', where: 'loc', h: 'help', mute: 'ignore' })) assert.equal(COMMANDS.get(n), id, n);
});
test('no command has the name of an emote', () => { for (const e of Object.keys(EMOTES)) assert.equal(COMMANDS.has(e), false, e); });
test('the closest match', () => {
  assert.equal(closest('folow'), 'follow'); assert.equal(closest('fololw'), 'follow'); assert.equal(closest('wvae'), 'wave'); assert.equal(closest('targt'), 'target');
  assert.equal(closest('invte'), 'invite'); assert.equal(closest('xyzzyq'), null); assert.equal(closest('a'.repeat(200)), null);
});
test('Tab finishes a command', () => { assert.deepEqual(complete('fol'), ['follow']); assert.deepEqual(complete('un'), ['unfollow', 'unfriend']); assert.deepEqual(complete('qq'), []); });
test('rolls', () => {
  assert.deepEqual(rollRange(''), [1, 100]); assert.deepEqual(rollRange('20'), [1, 20]); assert.deepEqual(rollRange('5-10'), [5, 10]); assert.deepEqual(rollRange('5 10'), [5, 10]);
  for (const bad of ['0', '10-5', 'x', '-4', '9999999', '1.5', '5-']) assert.equal(rollRange(bad), null, bad);
  assert.equal(howLong(20), 'less than a minute'); assert.equal(howLong(3700), '1 hour 1 minute');
});
test('emotes: the words, and the gesture back from them', () => {
  assert.equal(emoteText('wave', 'Bob'), 'waves at Bob.'); assert.equal(emoteText('cry', "$& O'Bo"), "cries on $& O'Bo's shoulder.");
  for (const [id, [, , g]] of Object.entries(EMOTES)) { assert.equal(gestureOf(emoteText(id)), g, id); assert.equal(gestureOf(emoteText(id, 'Ann Lee')), g, id + ' at'); }
  for (const own of ['waves a flag.', 'waves at .', 'bows out of this.', 'is dancing', 'waves at ' + 'x'.repeat(80) + '.']) assert.equal(gestureOf(own), null, own);
});
test('every command runs, and /help names it', () => {
  const all = HELP.join(' ');
  for (const id of new Set(COMMANDS.values())) { const R = rig(); assert.notEqual(Chat.run('/' + id), 'unknown', id); assert.equal(R.sent.length <= 1, true); if (id !== 'emotes') assert.ok(all.includes('/' + id) || ['reply', 'whisper', 'emote', 'targetnearest'].includes(id), id + ' is in /help'); }
});
test('a mistyped command is never said out loud', () => {
  const R = rig({ live: true });
  for (const t of ['/folow Bob secret', '  /wispher Bob secret', '//say secret', '/xyzzy secret', '/say/ secret']) assert.equal(Chat.run(t), 'unknown', t);
  assert.deepEqual(R.sent, []); assert.deepEqual(R.whispers, []); assert.ok(R.said.every(m => !m.includes('secret'))); assert.match(R.said[0], /Did you mean \/follow\?/);
});
test('emotes go out on the say channel to people near by, with the gesture', () => {
  const R = rig();
  Chat.run('/wave bob'); assert.equal(R.last(), 'Ann waves at Bob.'); assert.deepEqual(R.sent.at(-1).slice(0, 3), ['waves at Bob.', 'emote', 'town']); assert.deepEqual(R.gestures.at(-1), [null, 'wave']); assert.ok(R.hero.face > 1.5, 'turned to him');
  Chat.run('/dance'); assert.equal(R.last(), 'Ann starts to dance.');
  Chat.run('/wave Zed'); assert.match(R.last(), /Nobody called Zed/); assert.equal(R.sent.length, 2);
  Chat.run('/target bob'); Chat.run('/bow'); assert.equal(R.last(), 'Ann bows to Bob.');
  Chat.run('/me <b>grins</b>'); Chat.render(R.G.log); assert.ok(!els['#log'].innerHTML.includes('<b>grins'), 'escaped');
  R.hear({ id: 'b', from: 'Bob', chan: 'emote', text: 'waves at Ann.' }); assert.equal(R.last(), 'Bob waves at Ann.'); assert.deepEqual(R.gestures.at(-1), ['b', 'wave']);
  const n = R.said.length; R.hear({ id: 'bad', from: 'Bad', chan: 'emote', text: 'waves at Ann.' }); R.hear({ id: 'b', from: 'Bob', chan: 'emote', text: 'waves.', x: 300 }); assert.equal(R.said.length, n, 'ignored, and too far');
});
test('/yes and /no answer an invite first', () => {
  let R = rig({ live: true, invites: [{ group_id: 1 }] }); Chat.run('/yes'); assert.equal(R.last(), 'ACCEPT'); Chat.run('/no'); assert.equal(R.last(), 'DECLINE');
  R = rig(); Chat.run('/no'); assert.equal(R.last(), 'Ann shakes their head.');
});
test('/follow finds the player', () => {
  const R = rig();
  Chat.run('/follow'); assert.match(R.last(), /Follow whom/); Chat.run('/f ann l'); assert.equal(R.follow.name, 'Ann Lee'); Chat.run('/unfollow'); assert.equal(R.follow.on, false);
  Chat.run('/target Bob'); Chat.run('/follow'); assert.equal(R.follow.name, 'Bob'); R.follow.stop();
  Chat.run('/follow Brakk'); assert.match(R.last(), /following you already/); Chat.run('/follow weevil rat'); assert.match(R.last(), /only follow players/); Chat.run('/follow Ghost'); assert.match(R.last(), /close enough/); assert.equal(R.follow.on, false);
});
test('targets and assisting', () => {
  const R = rig();
  Chat.run('/tar weevil'); assert.equal(R.G.target, R.wolf); Chat.run('/cleartarget'); assert.equal(R.G.target, null);
  Chat.run('/assist brakk'); assert.equal(R.G.target, R.wolf); Chat.run('/a bob'); assert.match(R.last(), /not told what Bob is fighting/);
  R.pal.autoTarget = null; Chat.run('/a brakk'); assert.match(R.last(), /not fighting/);
  Chat.run('/startattack'); assert.equal(R.G.hit, R.wolf); Chat.run('/stopattack'); assert.equal(R.last(), 'You stop attacking.');
});
test('/roll goes to the group, else to whoever is near', async () => {
  let R = rig({ live: true, members: [{ id: 'b' }] }); Chat.run('/roll 5-10'); await 0; assert.match(R.whispers[0][1], /^rolls ([5-9]|10) \(5-10\)\.$/); assert.equal(R.whispers[0][0], 'party'); assert.equal(R.sent.length, 0);
  R = rig(); Chat.run('/roll'); assert.match(R.last(), /^Ann rolls \d+ \(1-100\)\.$/); assert.equal(R.sent[0][1], 'emote');
});
test('/afk answers a whisper once, and never another answer', () => {
  const R = rig({ live: true }), hears = text => Chat.receive({ from: 'Bob', text, chan: 'whisper' });
  Chat.run('/afk tea'); hears('[Away] me too'); assert.equal(R.whispers.length, 0); hears('hi'); hears('hello?'); assert.deepEqual(R.whispers, [['whisper', '[Away] tea', 'Bob']]);
  R.hero.moving = true; Chat.render(R.G.log); assert.equal(R.last(), 'You are back.');
  Chat.run('/dnd'); Chat.render(R.G.log); assert.match(R.last(), /You are busy/); Chat.run('/dnd'); assert.equal(R.last(), 'You are back.');
});
