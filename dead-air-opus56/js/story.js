// Dead Air: who is where, what they say, and which way it all goes. An original story: the staff of
// a failing public-access station, the shows that turned out to be places, and the Sponsor.
//
// Flags: gil/ruth (joined), airK/airW/airM ('aired' | 'shelved', one per channel boss), signed.
// Endings (endings.js): bus, word, rerun, signoff, lowpressure. Each contradicts the others.
import { P } from './gfx.js';
import * as PT from './party.js';
import { FOES } from './foes.js';

const S = () => PT.S();
const look = (at, ...act) => ({ kind: 'look', at, act: typeof act[0] === 'function' ? act[0] : act });
const chest = (id, at, item, line, n) => ({ kind: 'chest', id, at, ...(typeof item === 'number' ? { cash: item } : { item }), line, n });
const exit = (pts, act) => pts.map(at => ({ kind: 'exit', at, act }));
const foe = (at, group) => ({ kind: 'foe', at, group });
// A battle sprite standing on the field at reduced size, via its own little canvas.
const mini = (id, k = 0.55) => (g, x, y, t) => { g.save(); g.translate(Math.round(x), Math.round(y)); g.scale(k, k); FOES[id].draw(g, 0, 0, t); g.restore(); };
const home = async w => w.travel('station', [5, 3], 'down');

// After a boss: the master tape, and the only question the game really asks.
async function master(w, key, tape, name) {
  await w.give(tape);
  await w.say('THE SPONSOR', `What a gorgeous little tape! ${name} deserves an AUDIENCE. Air it, and I will send ratings. Ratings make you STRONG.`);
  await w.say('gil', 'And if we do not?');
  await w.say('THE SPONSOR', 'Then it sits on a shelf being good, where nobody can clap. Your call, sweetheart!');
  const i = await w.ask(`Air the master of ${name}? (Airing it makes the crew stronger. It also makes HIM bigger.)`, ['AIR IT', 'SHELVE IT']);
  w.set(key, i === 0 ? 'aired' : 'shelved');
  if (i === 0) { w.sfx('levelup'); await w.toast('Ratings up! Crew attack +12%', P.amber); await w.say('THE SPONSOR', 'Four hundred thousand viewers! There are only nine hundred people in this town. Do not think about it.'); }
  else { w.sfx('leave'); await w.say('dot', 'It goes on the shelf. It is a good shelf.'); await w.say('THE SPONSOR', '...Integrity. How vintage.'); }
  if (PT.tapes() === 3) await w.say('dot', 'That is all three masters. The dial has a new notch on it. It says zero.');
  PT.healAll();
}

export const PLACES = {
  // ------------------------------------------------------------------ the station
  station: {
    music: 'station',
    async enter(w) {
      if (w.flag('intro')) return;
      await w.card('DEAD AIR', 'Channel 64, public access. Lower Mulch. 3:07 AM.', 3.4);
      await w.say('', 'You are Dot. You run the tapes from midnight to eight, for an audience of one insomniac and a dog.');
      await w.say('dot', 'Slow Cooker rerun, weather rerun, shopping hour. Then the anthem. Then breakfast.');
      w.sfx('glitch'); w.flash(); await w.wait(0.5);
      await w.say('', 'Every monitor on the wall goes to colour bars. Then the colour bars smile.');
      await w.say('THE SPONSOR', 'HI THERE! Love the station. Love the carpet. I am buying it! All of it! Every channel, forever, starting now!');
      await w.say('dot', 'We do not sell ads. We are public access. We have a bake sale.');
      await w.say('THE SPONSOR', 'Had! You HAD a bake sale! Do check the clock!');
      await w.say('', 'The clock says 3:07. It goes on saying it.');
      w.shake(); await w.say('gil', 'AAAAAAGH.');
      await w.say('dot', 'That was the weather set. Gil fell off the ladder again.');
      w.set('intro');
    },
    people: () => [
      ...(!PT.flag('gil') ? [{ id: 'gil', ch: 'gil', at: [8, 6], dir: 'up', mark: true, async talk(w) {
        await w.say('gil', 'Do not get up. I have landed on worse. Tuesday, for instance.');
        await w.say('dot', 'Gil, the monitors are talking.');
        await w.say('gil', 'Then they have noticed too. I went to point at Thursday and my arm went IN. Up to the elbow. It was drizzling.');
        await w.say('gil', 'Dot, I think the shows are places. I think they always were. And something is buying them.');
        await w.say('dot', 'The dial on the console still turns. If the master tapes are in there, we can get them out before he does.');
        await w.say('gil', 'I will bring the ladder.');
        w.set('gil'); await w.join('gil');
        await w.say('', 'Use the big gold DIAL on the console. Patches of interference will pick fights: press A as the ring closes, to hit harder or to block.');
      } }] : []),
      { id: 'mel', ch: 'mel', at: [16, 4], dir: 'left', wander: 1, async talk(w) {
        const n = PT.tapes();
        if (n === 0) await w.say('mel', 'I have managed this station thirty-one years and I have never once known what was on it.', 'There is a vending machine. The coffee is mine. I am sorry about the coffee.');
        else if (PT.aired() === n) await w.say('mel', 'The ratings are incredible! I have been smiling for an hour. Dot, I can not make it stop.');
        else if (PT.aired() === 0) await w.say('mel', 'Ratings are at zero. Actual zero. I feel... fine? I ate a sandwich. I tasted it.');
        else await w.say('mel', 'Some tapes out, some tapes in. A mixed schedule. That is just television, kid.');
      } },
      { id: 'arlo', ch: 'arlo', at: [5, 10], dir: 'right', wander: 1, talk: ['Security. Nobody gets in without a badge. Nobody has ever had a badge.', 'Gil makes these reels, you know. Just rain. He leaves them all over and pretends he lost them. I count five.', 'I heard one once. Rain on a bus shelter. I had to go and sit in my car.'] },
    ],
    things: () => [
      { kind: 'look', at: [5, 2], async act(w) {
        if (!w.flag('gil')) return w.say('dot', 'The dial. I should check that Gil is alive first. It is in the union agreement.');
        const r = w.flag('ruth'), opts = [['CH. 12  THE SLOW COOKER', 'kitchen', [10, 14]]];
        if (r) opts.push(['CH. 7   TOMORROW, PROBABLY', 'weather', [12, 15]], ['CH. 33  THE BUYING HOUR', 'mall', [10, 15]]);
        if (PT.tapes() === 3) opts.push(['CH. 0   ?', 'zero', [7, 11]]);
        opts.push(['LEAVE IT']);
        const i = await w.ask(PT.tapes() === 3 ? 'The dial hums. The zero is warm.' : 'Which channel?', opts.map(o => o[0]));
        if (opts[i][1]) { w.flash(); w.sfx('radio'); await w.wait(0.3); return w.travel(opts[i][1], opts[i][2], 'up'); }
      } },
      { kind: 'look', at: [15, 2], async act(w) { await w.shop(); } },
      { kind: 'look', at: [13, 4], async act(w) { PT.healAll(); w.sfx('heal'); await w.say('', 'You sit on the break room couch. It is 3:07 for a very long time. Everyone feels better.'); } },
      { kind: 'look', at: [14, 4], async act(w) { PT.healAll(); w.sfx('heal'); await w.say('', 'The couch exhales. So do you. Everyone feels better.'); } },
      look([5, 4], 'Camera One. There was a Camera Two, but it met someone.'),
      look([2, 6], 'Forty years of town council meetings. Tape 611 is labeled THE GOOSE INCIDENT.'),
      look([4, 6], 'Forty years of people being allowed to be bad at something on television.'),
      look([14, 6], 'A sign-up sheet for the bake sale. Every name on it is now THE SPONSOR.'),
      look([18, 1], 'A poster: YOUR FACE HERE! PUBLIC ACCESS IS FOR THE PUBLIC.'),
      chest('s1', [18, 3], 'coffee', 'Someone hid the good mug in here, too. You leave it. You are not a monster.'),
      chest('rain1', [1, 7], 'rain', 'Labeled: RAIN, STATION ROOF, APRIL. Four minutes. Nothing happens on it. You feel better.'),
      ...exit([[9, 12], [10, 12]], async w => w.travel('town', [13, 8], 'down')),
      ...(PT.flag('gil') ? [foe([14, 10], 'hall1')] : []),
    ],
  },
  // ------------------------------------------------------------------ the town
  town: {
    music: 'night',
    people: () => [
      { id: 'nell', ch: 'nell', at: [5, 11], dir: 'down', wander: 1, talk: ['I am your audience, hon. Me and Biscuit. Biscuit prefers the weather.', 'It has been seven after three for a while now. I have watched the same moth nine times.', PT.aired() ? 'I turned the set on and could not turn it off. It asked for my card number. It was so POLITE.' : 'You folks keep it strange. That man in the smile wants it smooth. You can not hold on to smooth.'] },
      { id: 'caller', ch: 'caller', at: [17, 11], dir: 'left', talk: ['I am caller nine. I have been caller nine since Friday. What did I win?', 'They keep telling me to stay on the line. I am not even holding a phone.'] },
    ],
    things: () => [
      { kind: 'look', at: [22, 14], async act(w) {
        await w.say('', 'The 3:10 to anywhere is idling at the stop. It should not be able to be 3:10. The driver looks at you as if to say: well?');
        await w.say('dot', 'I could just go home.');
        const i = await w.ask('Take the bus? (This is a real ending. Nobody would blame you.)', ['STAY ON SHIFT', 'TAKE THE BUS']);
        if (i === 1) return w.ending('bus');
        await w.say('dot', 'Not on a work night.');
      } },
      look([1, 10], 'A flyer: SELL YOUR SILENCE! TOP DOLLAR PAID FOR UNUSED QUIET.'), look([25, 10], 'Junk mail, addressed to THE PUBLIC, C/O ACCESS.'),
      look([4, 6], 'Locked. Behind it, a television is laughing with nobody.'), look([23, 6], 'Locked. A dog, presumably Biscuit, says no.'),
      chest('t1', [26, 15], 15), chest('t2', [2, 15], 'battery'),
      chest('rain2', [25, 8], 'rain', 'Labeled: RAIN, BUS SHELTER, 6 AM. Under the rain, very faintly, someone is humming.'),
      ...exit([[13, 7], [14, 7]], async w => w.travel('station', [9, 11], 'up')).map(e => ({ ...e, show: false })),
    ],
  },
  // ------------------------------------------------------------------ channel 12
  kitchen: {
    music: 'kitchen',
    async enter(w) {
      if (w.flag('kIntro')) return;
      await w.say('gil', 'We are in the show. The floor is warm. Dot, everything smells of onions and applause.');
      await w.say('dot', 'The Slow Cooker with Ruth Abernathy-Stone. Forty years. One recipe a week. She never repeated one.');
      w.set('kIntro');
    },
    people: () => [
      ...(!PT.flag('ruth') ? [{ id: 'ruth', ch: 'ruth', at: [10, 8], dir: 'down', mark: true, async talk(w) {
        await w.say('ruth', 'You are standing in my shot.');
        await w.say('dot', 'Ruth? You have been in here the whole time?');
        await w.say('ruth', 'Where did you think I went between Thursdays?');
        await w.say('ruth', 'A gentleman with stripes came by. Wanted me to say a brand of stock cube. I said I MAKE stock. He did something to my casserole.');
        await w.say('', 'Behind her, at the far stove, something very large turns over in its dish.');
        await w.say('ruth', 'It has been at a rolling boil for nine hours and it knows my name. You two. Aprons.');
        w.set('ruth'); await w.join('ruth');
      } }] : []),
      { id: 'judge', ch: 'judge', at: [3, 7], dir: 'down', talk: ['I was brought on to judge ONE pie. That was the second season.', 'Notes of clove. Notes of fear. Seven out of ten.'] },
      ...(!PT.flag('airK') ? [{ id: 'boss', at: [10, 3], draw: mini('casserole'), async talk(w) {
        if (!w.flag('ruth')) return w.say('', 'It bubbles at you. You need someone who speaks casserole.');
        await w.say('ruth', 'There you are, you ungrateful bake.');
        await w.say('THE CASSEROLE', 'YOU SAID THREE HUNDRED AND FIFTY DEGREES. YOU SAID AN HOUR. YOU NEVER CAME BACK.');
        await w.say('ruth', '...That is fair. Come here, then.');
        await w.battle('casserole');
        await w.say('ruth', 'Golden on top. Set in the middle. There. That is all it wanted.');
        await master(w, 'airK', 'tapeK', 'THE SLOW COOKER');
        await w.say('ruth', 'I am coming with you. I have been meaning to see what is past the oven mitts.');
      } }] : []),
    ],
    things: () => [
      ...exit([[10, 15], [11, 15]], home),
      look([2, 9], 'Soup of the day. The day is not specified.'), look([5, 8], 'A pat of butter the size of an ottoman.'), look([4, 2], 'All the burners are on. All the burners have always been on.'),
      chest('k1', [1, 14], 'pie'), chest('k2', [20, 14], 'coffee', null, 2), chest('k3', [20, 7], 20),
      chest('rain3', [1, 3], 'rain', 'Labeled: RAIN ON A KITCHEN WINDOW. Ruth listens to the end. She does not say anything about it.'),
      foe([5, 12], 'k1'), foe([16, 12], 'k2'), ...(PT.flag('ruth') ? [foe([5, 4], 'k3'), foe([16, 4], 'k2')] : []),
    ],
  },
  // ------------------------------------------------------------------ channel 7
  weather: {
    music: 'weather',
    async enter(w) {
      if (w.flag('wIntro')) return;
      await w.say('gil', 'My map. It is so much bigger from the inside.');
      await w.say('ruth', 'You do this every night? Stand in front of this?');
      await w.say('gil', 'I fall off it, mostly. I did the forecast straight for a year. Nobody wrote in. Then the ladder slipped, and they sent flowers.');
      await w.say('gil', 'So now I slip.');
      w.set('wIntro');
    },
    people: () => [
      { id: 'sailor', ch: 'sailor', at: [6, 7], dir: 'right', wander: 1, talk: ['Buoy Six. Wind out of the northwest, feelings out of the south.', 'He used to sign off with "take a coat, or do not, I trust you." They cut it for time.'] },
      ...(!PT.flag('airW') ? [{ id: 'boss', at: [12, 3], draw: mini('front'), async talk(w) {
        await w.say('THE COLD FRONT', 'I WAS SCHEDULED FOR WEDNESDAY. THE STRIPED ONE SAYS I CAN HAVE EVERY DAY.');
        await w.say('gil', 'You do not want every day. You would be climate. You love being news.');
        await w.say('THE COLD FRONT', '...DO THE LADDER THING.');
        await w.say('gil', 'No. Not tonight, I think.');
        await w.battle('front');
        await w.say('gil', 'Moving offshore by morning. Good. That was a good one, actually. I would have liked to just describe it.');
        await master(w, 'airW', 'tapeW', 'TOMORROW, PROBABLY');
      } }] : []),
    ],
    things: () => [
      ...exit([[12, 16], [13, 16]], home),
      look([3, 8], 'A pin marked HOME. Someone has drawn a very small house on it.'), look([10, 3], 'A pin marked HERE.'), look([15, 3], 'A pin marked NOT YET.'), look([4, 5], 'The sun. It is made of felt.'),
      chest('w1', [22, 9], 'battery'), chest('w2', [23, 5], 'pie'), chest('w3', [2, 9 - 5], 25),
      chest('rain4', [22, 4], 'rain', 'Labeled: RAIN, NO WIND. Gil goes red. "That one is a bit slow," he says. It is perfect.'),
      foe([7, 10], 'w1'), foe([19, 10], 'w2'), foe([4, 7], 'w1'), foe([20, 7], 'w3'),
    ],
  },
  // ------------------------------------------------------------------ channel 33
  mall: {
    music: 'mall',
    async enter(w) {
      if (w.flag('mIntro')) return;
      await w.say('ruth', 'Everything in here is nine ninety-nine and none of it is anything.');
      await w.say('dot', 'The Buying Hour has been on for nine hours. I just load the tape. I thought it was one long tape.');
      w.set('mIntro');
    },
    people: () => [
      { id: 'c2', ch: 'judge', at: [4, 15], dir: 'right', wander: 1, talk: ['I came in for batteries. I have a boat now.', 'If you buy two, the second one is also full price, but they say it with such warmth.'] },
      ...(!PT.flag('airM') ? [
        { id: 'boss', at: [10, 3], draw: mini('butwait', 0.5), talk: hosts }, { id: 'boss2', at: [11, 3], draw: mini('theresmore', 0.5), talk: hosts }] : []),
    ],
    things: () => [
      ...exit([[10, 16], [11, 16]], home),
      look([8, 3], 'A knife that can cut a shoe. Next to it, a shoe that can not be cut.'), look([13, 3], 'A commemorative plate commemorating this plate.'), look([10, 8], 'THE ITEM. As seen here.'),
      chest('m1', [1, 7], 'smelling'), chest('m2', [20, 7], 'battery'), chest('m3', [20, 13], 40),
      chest('rain5', [1, 5], 'rain', 'Labeled: RAIN ON THE CAR PARK. It has a price sticker on it. You peel the sticker off.'),
      foe([5, 10], 'm1'), foe([16, 10], 'm2'), foe([5, 8], 'm1'), foe([16, 5], 'm3'),
    ],
  },
  // ------------------------------------------------------------------ channel 0
  zero: {
    music: 'zero',
    async enter(w) { if (!w.flag('zIntro')) { await w.say('gil', 'There is no show here. This is what is on when nothing is.'); await w.say('ruth', 'Then why is it smiling?'); w.set('zIntro'); } },
    people: () => [{ id: 'boss', at: [7, 3], draw: mini('sponsor', 0.6), talk: finale }],
    things: () => [...exit([[7, 12], [8, 12]], home), look([2, 2], 'A corner of nothing. It has been dusted recently.')],
  },
};

async function hosts(w) {
  await w.say('BUT WAIT', 'You have the look of a crew who could use a MASTER TAPE! Normally priceless!');
  await w.say("THERE'S MORE", 'Tonight only: also priceless! We never let anything go!');
  await w.say('dot', 'You are not even reading that. There is no prompter.');
  await w.say('BUT WAIT', '...There has not been a prompter for YEARS.');
  await w.battle('hosts');
  await w.say("THERE'S MORE", 'Is it... over? Is this what after the show is like? It is so quiet. I love it. How much is it?');
  await w.say('dot', 'It is free.');
  await w.say('BUT WAIT', 'Oh, that is the WORST pitch I ever heard. Take the tape. Go on.');
  await master(w, 'airM', 'tapeM', 'THE BUYING HOUR');
}

async function finale(w) {
  const a = PT.aired();
  await w.say('THE SPONSOR', a === 3 ? 'My STARS! Three for three! You built me this lovely body out of ratings.' : a === 0 ? 'You shelved everything. I am practically see-through. Do you know how RUDE that is?' : 'There they are! My favorite undecided demographic!');
  await w.say('THE SPONSOR', 'Here is the deal. One contract. No more dead air, ever. No gaps, no quiet, no 3 AM. Every channel, one message, and the message is ME.');
  await w.say('dot', 'What happens to the shows?');
  await w.say('THE SPONSOR', 'They get to be the bit just before me!');
  const i = await w.ask('Sign the contract?', ['REFUSE', 'SIGN IT']);
  if (i === 1) { await w.say('ruth', 'Dot. Put the pen down. Dot.'); return w.ending('word'); }
  await w.say('dot', 'We are public access. You could have just signed up for a slot, like everybody else.');
  const r = await w.battle('sponsor');
  if (r === 'sign') return w.ending('word');
  await w.say('THE SPONSOR', 'But... if nobody is selling anything... how will they know when it is over?');
  await w.say('dot', 'We play the anthem. Then we turn it off.');
  if (PT.reels() >= 5) {
    await w.say('', 'Behind him, where the colour bars were, there is a plain door. Rain on the other side.');
    await w.say('gil', 'Dot, I have all five reels in this bag. I do not think I lost them. I think I was leaving myself directions.');
    await w.say('gil', 'I would like to go and make something where I do not fall down.');
    const k = await w.ask('Gil is looking at the door.', ['LET HIM GO', 'THE SHOW NEEDS YOU']);
    if (k === 0) return w.ending('lowpressure');
    await w.say('gil', '...No, quite right. I will get the ladder.');
  }
  return w.ending(PT.aired() === 3 ? 'rerun' : 'signoff');
}
