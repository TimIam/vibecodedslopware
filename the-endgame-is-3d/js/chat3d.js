// The Endgame is 3D: the chat at the lower left of a level. Everything the heroes say over their heads turns up here as
// they say it, and in between the raid, the party and their guilds plot against the boss. The secret level has one
// channel, /zone, and one topic. Every line here is 26 characters at most, so it fits the panel beside its channel.

import { drawText } from '/the-endgame-is-me/js/art.js';

// ------------------------------------------------------------------------------------------------ the lines

const LINES = {
  // nobody is hitting the boss yet: the plan
  plot: ['OK HERE IS THE PLAN', 'STEP ONE: STAND IN A RING', 'STEP TWO: HIT HIS ANKLES', 'THERE IS NO STEP THREE', 'HE CANT FIGHT 40 OF US',
    'HE FOUGHT 40 OF US', 'DOES HE KNOW WE ARE HERE', 'ACT NATURAL', 'PRETEND TO BE A ROCK', 'HE LIKES ROCKS. USE THAT', 'WHAT IF WE MOVE THE ROCK',
    'NOBODY MOVES THE ROCK', 'I BROUGHT A ROCK COSTUME', 'WHO HAS THE NET', 'WE SAID NO NETS', 'HE SLEEPS SOMETIMES, RIGHT', 'HE HAS NEVER SLEPT', 'WHEN HE TURNS, WE GO',
    'HE ALWAYS TURNS LEFT', 'HE TURNED RIGHT', 'DRAW IT ON THE MAP', 'THAT IS A MAP OF A BAR', 'EVERYONE READ THE GUIDE?', 'THE GUIDE IS ONE PAGE', 'THE PAGE SAYS "DONT"',
    'WHOEVER PULLS, PAYS', 'SPLIT THE FUR 40 WAYS', 'I CALLED THE TAIL', 'DIBS ON THE HORNS', 'I ALREADY SOLD A HORN', 'GROUP 3 IS THE DISTRACTION', 'WE ARE GROUP 3', 'WHAT IS HIS WEAKNESS',
    'FEET, MAYBE', 'I HEARD IT WAS KINDNESS', 'KINDNESS DID NOT WORK', 'SEND THE HUNTER FIRST', 'WHY ME', 'HE CAN HEAR THIS CHANNEL', 'HE CANT READ', 'HE LEARNED TO READ?',
    'USE A CODE WORD', 'THE CODE WORD IS BOSS', 'BAD CODE WORD', 'LURE HIM WITH A SANDWICH', 'I ATE THE SANDWICH', 'WE DIG A PIT', 'WE FELL IN THE PIT', 'BLAME THE OTHER GUILD', 'OK NEW PLAN', 'SAME PLAN BUT LOUDER'],
  // somebody is
  fight: ['HE IS LOOKING AT ME', 'STOP STANDING IN IT', 'STAND IN IT LESS', 'THIS IS PHASE TWO?', 'THERE ARE PHASES?', 'KEEP HIM BUSY', 'I AM BEING KEPT BUSY', 'GET HIM FROM BEHIND',
    'THE TAIL IS ALSO BAD', 'WHICH END BREATHES', 'BOTH, APPARENTLY', 'HE DID THAT ON PURPOSE', 'DID WE WAKE HIM UP', 'WHO TAUGHT HIM THAT', 'THAT IS NOT IN THE GUIDE', 'UPDATE THE GUIDE', 'PLAN B. PLAN B!', 'WHAT WAS PLAN B',
    'PLAN B WAS PLAN A', 'SOMEBODY CLIMB HIM', 'NOT LIKE THAT', 'AIM FOR THE KNEES', 'WHERE ARE HIS KNEES', 'HE IS MAD NOW', 'HE WAS ALREADY MAD', 'KEEP TALKING, I HEAL', 'I AM HEALING THE WRONG GUY', 'MY SWORD IS IN HIM',
    'GET MY SWORD BACK', 'HE ATE MY SWORD', 'IS HE SMILING', 'HE IS ENJOYING THIS', 'FLANK HIM', 'HE FLANKED US', 'HOW DID HE FLANK 40', 'TELL MY GUILD I TRIED', 'WE ARE THE ADDS, ARENT WE', 'I THINK WE ARE THE ADDS'],
  low: ['HE IS LIMPING', 'ONE MORE BIG HIT', 'DONT GET GREEDY', 'I AM GETTING GREEDY', 'START THE LOOT LIST', 'NOBODY LINK IT YET', 'HE IS ALMOST DOWN', 'HE SAID THAT LAST WEEK', 'IF HE RUNS, LET HIM', 'NOBODY LET HIM EAT'],
  // after a party has been wiped out or run
  wiped: ['OK WHO WAS THAT', 'THAT WAS A PRACTICE PULL', 'CALL IT A SCOUTING TRIP', 'WE LEARNED A LOT', 'WE LEARNED NOTHING', 'AGAIN. SAME THING AGAIN', 'RELEASE AND RUN BACK', 'THE RUN BACK IS LONG', 'REPAIRS COST MORE THAN HIM', 'TELL THE NEXT GROUP HI',
    'DONT WARN THE NEXT GROUP', 'I LEFT MY PET THERE', 'GUILD BANK IS EMPTY', 'HE KEPT MY HAT'],
  // nobody about: the rest of the realm
  guild: ['ANYONE SEEN GROUP 2', 'GROUP 2 IS NOT ANSWERING', 'RAID NIGHT MOVED TO NOW', 'BRING FRIENDS. BRING ALL', 'MEETING ABOUT THE BOSS', 'THE MEETING IS ABOUT HIM', 'WHO VOTED TO ANGER HIM', 'THE VOTE WAS 39 TO 1', 'WHO WAS THE 1', 'HE MISSES HIS ROCK', 'GIVE HIM BACK HIS ROCK', 'WE SOLD THE ROCK', 'BUY BACK THE ROCK'],
  lfg: ['NEED TANK, VERY BRAVE', 'NEED TANK, OLD ONE FLAT', 'LF1M, MUST LIKE RUNNING', 'NEED 40, LOST 40', 'HEALER WANTED, ASK NOTHING', 'BOSS RUN, EASY, PROMISE', 'IT IS NOT EASY', 'PAYING IN BOSS FUR', 'HAVE FUR? NOT YET'],
  trade: ['WTS MAP TO THE BOSS', 'JUST FOLLOW THE SMOKE', 'WTB BIGGER SHIELD', 'WTB SMALLER BOSS', 'WTS SLIGHTLY FLAT HELM', 'WTS BOSS REPELLENT', 'IT DOES NOT WORK', 'WTS HOUSE, NEEDS ROOF', 'WTB HOUSE, ANY, URGENT', 'WTS ONE ROCK, FAMOUS'],
  // and about the place
  clearing: ['LET HIM FINISH HIS LAP', 'HE WALKS THE SAME LINE', 'GET HIM PAST THE HENGE', 'THE HENGE RESETS HIM', 'WAIT BY THE OTHER ROCK', 'HE COUNTS HIS STEPS', 'HIDE ON HIS PATH', 'NOT ON HIS PATH'],
  forest: ['HIDE BEHIND A TREE', 'HE REMOVED THE TREE', 'HIDE BEHIND HIM THEN', 'WHO LIT THE FOREST', 'THE SQUIRRELS HATE US', 'HE IS BEHIND THAT TREE', 'NO HE IS THAT TREE', 'AMBUSH HIM AT THE STREAM'],
  farms: ['DEFEND THE TURNIPS', 'WE LOST THE TURNIPS', 'HIDE IN THE HAY', 'THE HAY IS ON FIRE', 'USE THE COWS AS COVER', 'THE COWS SAID NO', 'DRESS UP AS A SCARECROW', 'HE PUNCHED THE SCARECROW', 'THE FARMER WANTS A WORD'],
  village: ['EVERYONE INTO THE INN', 'THE INN IS GONE', 'BARRICADE THE ROAD', 'HE WALKED ROUND IT', 'TELL THEM IT IS A PARADE', 'NOT A PARADE. RUN', 'HIDE IN THE WELL', 'WELL IS FULL. OF US', 'HE KNOCKED FIRST', 'HE DID NOT KNOCK'],
  wall: ['HE CANT CROSS THE MOAT', 'HE IS FILLING THE MOAT', 'PULL UP THE BRIDGE', 'WHO LEFT US OUTSIDE', 'POUR THE HOT OIL', 'WE COOKED WITH THE OIL', 'LOAD THE CATAPULT', 'DONT SIT IN THE CATAPULT', 'THE WALL WILL HOLD', 'DEFINE HOLD'],
  city: ['LURE HIM DOWN AN ALLEY', 'HE MADE HIS OWN ALLEY', 'GUARDS TO THE MARKET', 'WHAT MARKET', 'KEEP HIM OFF THE CASTLE', 'POINT HIM AT THE BANK', 'I HAD MONEY IN THERE', 'THE KING IS ASKING THINGS', 'TELL THE KING ITS FINE'],
  castle: ['PROTECT THE KING', 'WHERE IS THE KING', 'HE IS UNDER A TABLE', 'MAN THE BALLISTAS', 'AIM AWAY FROM US', 'IS THERE A BACK DOOR', 'THERE IS ONLY FRONT NOW', 'THE TOWER IS WOBBLING', 'GET OUT OF THE TOWER', 'LAST STAND, POSITIONS'],
};
export const CHAT_LINES = Object.values(LINES).flat();

const HERD = ['MOO', 'MOO!', 'MOO?', 'MOO.', 'MOOOOOOOOO', 'MOOOOO!!', 'MOO MOO', 'MOO MOO MOO', '...MOO', 'MOOOO?', 'MOO!!!', 'MMMMOO', 'MOO, MOO', 'MOO... MOO', 'MOOOOOOOOOOOOOOOOOO', 'MU', 'MOO MOO. MOO?', '*MOO*', 'MOOOO MOO', 'MOO (MOO)'];
// now and then a fresh one, as long as that cow felt like
const moo = () => Math.random() < 0.6 ? HERD[Math.floor(Math.random() * HERD.length)]
  : 'M' + 'O'.repeat(2 + Math.floor(Math.random() ** 2 * 20)) + ['', '', '!', '?', '!!', '...'][Math.floor(Math.random() * 6)];

const CHANNELS = { raid: ['RAID', '#ff9a4a'], party: ['PARTY', '#8fb4ff'], guild: ['GUILD', '#7fe08a'], lfg: ['LFG', '#8edecf'], trade: ['TRADE', '#ffc0a8'], yell: ['YELL', '#ff6a5a'], zone: ['/ZONE', '#ffd0a0'] };

// ------------------------------------------------------------------------------------------------ the panel

const ROWS = 5, ROW = 8, X = 5, TYPE = 45, FADE = 14;

export function createChat() {
  let run = null, lines = [], heard = new WeakSet(), wait = 1.5, used = [], fell = 0, was = 0;
  function say(channel, text) {
    lines.push({ channel, text, age: 0 });
    if (lines.length > ROWS) lines.shift();
  }
  // a line that has not been said for as long as its pool allows
  function fresh(pool) {
    const left = pool.filter(s => !used.includes(s)), s = (left.length ? left : pool)[Math.floor(Math.random() * (left.length || pool.length))];
    used.push(s);
    if (used.length > 120) used.shift();
    return s;
  }
  function plot(g) {
    const here = g.parties.filter(p => p.units.some(u => !u.dead && !u.gone && u.state !== 'flee' && u.state !== 'leave'));
    const where = LINES[g.map.level?.id], roll = Math.random();
    if (!here.length) {
      if (g.t - fell < 20 && fell && roll < 0.6) return say('guild', fresh(LINES.wiped));
      if (where && roll < 0.3) return say('guild', fresh(where));
      const k = ['guild', 'lfg', 'trade'][Math.floor(Math.random() * 3)];
      return say(k, fresh(LINES[k]));
    }
    const p = here[Math.floor(Math.random() * here.length)], channel = p.type === 'raid' ? 'raid' : 'party', b = g.boss;
    const pool = where && roll < 0.3 ? where : !p.engaged ? LINES.plot : b.hp < b.maxHp * 0.25 && roll < 0.65 ? LINES.low : roll < 0.8 ? LINES.fight : LINES.plot;
    say(channel, fresh(pool));
  }
  return {
    get lines() { return lines; },
    clear() { run = null; lines = []; },
    update(g, dt) {
      if (run !== g.map) { run = g.map; lines = []; wait = 1.5; fell = 0; was = 0; heard = new WeakSet(); }
      for (const l of lines) l.age += dt;
      lines = lines.filter(l => l.age < FADE);
      wait -= dt;
      if (g.map.level?.secret) {
        if (wait <= 0) { say('zone', moo()); wait = 0.9 + Math.random() * 2.2; }
        return;
      }
      for (const k of g.barks) {
        if (heard.has(k)) continue;
        heard.add(k);
        if (lines.some(l => l.text === k.s && l.age < 4)) continue;
        say(k.u?.role === 'king' ? 'yell' : (k.u?.party?.type ?? (g.parties.some(p => p.type === 'raid') ? 'raid' : 'party')) === 'raid' ? 'raid' : 'party', k.s);
        wait = Math.max(wait, 1.1);   // (let what was said aloud be read)
      }
      if (g.parties.length < was) fell = g.t;
      was = g.parties.length;
      if (wait <= 0) { plot(g); wait = 2 + Math.random() * 2.2; }
    },
    // pixel: the storybook's 3 × 5 lettering; bottom: the y the last row stands on
    draw(c, { pixel, bottom }) {
      c.save();
      lines.forEach(({ channel, text, age }, i) => {
        const [name, col] = CHANNELS[channel], y = bottom - (lines.length - i) * ROW, a = Math.min(1, (FADE - age) / 2);
        const typed = text.slice(0, Math.floor(age * TYPE));
        if (pixel) {
          const at = X + 3 + name.length * 4 + 3;
          c.globalAlpha = 0.55 * a; c.fillStyle = '#0a0806'; c.fillRect(X, y, at - X + text.length * 4 + 2, ROW);
          drawText(c, name, X + 3, y + 1, col, { shadow: false, alpha: a });
          drawText(c, typed, at, y + 1, '#fff0ca', { shadow: false, alpha: a });
          return;
        }
        c.font = 'bold 4.8px "Segoe UI", sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'left';
        const w = c.measureText(name).width, full = c.measureText(text).width;
        c.globalAlpha = 0.62 * a; c.fillStyle = '#0c0a10'; c.fillRect(X, y, w + full + 9, ROW - 0.4);
        c.globalAlpha = a; c.fillStyle = col; c.fillText(name, X + 3, y + ROW / 2);
        c.fillStyle = '#fff0ca'; c.fillText(typed, X + 6 + w, y + ROW / 2);
      });
      c.restore();
    },
  };
}
