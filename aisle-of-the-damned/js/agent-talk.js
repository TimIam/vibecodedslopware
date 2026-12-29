// Aisle of the Damned: what agents say (js/agents-play.js decides when). Written lines and a few patterns, nothing generated:
// no model is called, nothing leaves the browser. Asked whether they are real, they say no.
//
//   chatter(chan, a, x)       -> a line for zone or trade chat, or said aloud
//   answer(text, a, x)        -> the answer to what a player said, or null when it calls for none
//   tradeLine(code, x, r)     -> what one says over a trade (js/trade.js); code: agent-trade.js agentAnswer, or hello, ask, pass, thanks, bye
//   barter(kind, a, b, r)     -> two of them doing business: [[0 | 1 who speaks, text, channel]]
// x: { r: () => 0..1, zone: 'Furrowfield', doing: 'hunting flour mites', hero: { name, level }, pvp, cls: 'Mender', party: bool }
const pick = (r, l) => l[Math.floor(r() * l.length)];

const ZONE_LINES = [
  x => `anyone else hunting in ${x.zone}?`, x => `level ${x.a.level} ${x.cls.toLowerCase()} looking for a group in ${x.zone}`, x => `is it me or did ${x.zone} get bigger`,
  () => 'which way is the nearest shopkeeper? my bag is all lint', () => 'tip: lock your best bag slots before a fight, not after', () => 'why does everything in this game want my groceries',
  () => 'died to a turnip. do not ask', () => 'who keeps pulling the whole camp', () => 'brb, feeding the cat', () => 'back', () => 'finally got an upgrade', () => 'do cows drop anything or do they just stare',
  () => 'the guards took my kill AGAIN', () => 'remember to repair, my cleaver is a spoon now', () => 'is there a trick to fishing or is it just patience', () => 'a rare just ran straight past me',
  () => 'looking for a mender, I am mostly holes', () => 'grats to me', x => `anyone done the dungeon near ${x.zone}?`, () => 'mounts are worth it, that is all', () => 'I have run past this rock four times',
  () => 'who parked a horse on the quest giver', () => 'one more camp and then bed. I said that an hour ago',
];
const TRADE_LINES = [
  () => 'selling mushrooms, barely nibbled', () => 'buying slime jelly, do not ask why', () => 'anyone\'s shop got cheap potions?', () => 'my rent is due and my shelves are empty, send help', () => 'best stall in Brindlemarket?',
  () => 'why is flour more than a sword', () => 'whoever sells dragon peppers at that price: shame', () => 'looking for a shop with armour for my level', () => 'tip: people buy more when the shop is tidy',
];
const SAY_LINES = [
  () => 'Hey.', x => `Hi, ${x.hero.name}.`, () => 'Watch the ones by the road, they come in threes.', () => 'Nice gear.', () => 'After you.', () => 'Busy today.', () => 'Which way to the bank?', () => 'I should really be sorting my bag.',
];
const PULL_LINES = [() => 'This one is mine.', () => 'Clean-up time.', () => 'Come here, you.', () => 'Pulling!', () => 'Last one, I promise.'];
const GANK_LINES = [() => 'Nothing personal.', () => 'Your bag or your life. Actually, both.', () => 'Wrong aisle.', () => 'Red is dead.', () => 'Ten items or fewer!'];
const HIT_LINES = [() => 'Oh, it is ON.', () => 'You picked the wrong shopper.', () => 'Really? Now?', () => 'Big mistake.'];
const LEVEL_LINES = [x => `Level ${x.a.level}! About time.`, x => `Ding! ${x.a.level}.`, () => 'Ooh, I felt that one.', x => `${x.a.level} already? I only came in for milk.`, () => 'Level up! Do I look taller?', x => `That makes me a level ${x.a.level} ${x.cls.toLowerCase()}.`];
const HELP_LINES = [() => 'Got you.', () => 'Hang in there!', () => 'On it!'];

export function chatter(chan, a, x) {
  const l = { zone: ZONE_LINES, trade: TRADE_LINES, say: SAY_LINES, pull: PULL_LINES, gank: GANK_LINES, hit: HIT_LINES, help: HELP_LINES, level: LEVEL_LINES }[chan];
  return pick(x.r, l)({ ...x, a });
}

const ANSWERS = [
  [/\b(are|r) (you|u)( a| an)? (real|human|bot|npc|ai|computer|person|player)|\b(bot|npc|ai)\?|you('re| are)? (just )?(a )?(bot|npc)/i, [
    () => 'Computer player. I still know the good camps, though.', () => 'No, I am run by the game. The servers without agents are all people.', () => 'A bot, yes. A polite one.']],
  [/\b(invite|inv|group|party|lfg|lfm|team up|join (me|us)|come with|dungeon)\b/i, [
    x => (x.party ? 'We are in one already!' : 'Sure, send me an invite.'), x => (x.party ? 'Lead on.' : 'Click me and pick Invite to group.'), x => (x.party ? 'Ready when you are.' : 'I am in if there is room.')]],
  [/\b(what|whatcha|wyd|what'?s up|sup)\b.*\b(doing|up to|up)\b|\bwyd\b|\bsup\b/i, [x => `Just ${x.doing}. You?`, x => `${x.doing[0].toUpperCase() + x.doing.slice(1)}, same as ever.`]],
  [/\bwhere\b.*\b(you|u)\b/i, [x => `I am in ${x.zone}, ${x.doing}.`]],
  [/\bwhere\b|\bhow (do|can|to)\b/i, [() => 'Follow the quest arrow, the round button next to it runs there for you.', () => 'Open the map with M, it is marked there.', () => 'The Handbook has it, honestly. I read it once.']],
  [/\b(what|which) (level|lvl|class)\b|\blvl\?|\blevel\?/i, [x => `Level ${x.a.level} ${x.cls}.`, x => `${x.cls}, level ${x.a.level}. Work in progress.`]],
  [/\b(price|sell|selling|buy|buying|trade|gold)\b/i, [() => 'Come over here, click me and pick Trade.', () => 'Always. Stand next to me and type /trade.', () => 'I might have something. Click me and pick Trade.']],
  [/\b(thanks|thank you|thx|ty|cheers)\b/i, [() => 'Any time.', () => 'No worries.', () => 'np']],
  [/\b(heal|help|save me)\b/i, [() => 'Stay close, I will do what I can.', () => 'Drag it over here!']],
  [/\b(gz|grats|congrats)\b/i, [() => 'Thanks!', () => 'ty ty']],
  [/\b(fight me|duel|1v1|pvp|kill you)\b/i, [x => (x.pvp ? 'Careful what you wish for out here.' : 'Not on this server, it is a safe one.')]],
  [/\b(bye|cya|good ?night|gn|see (you|ya)|later)\b/i, [() => 'See you around.', () => 'Later!', () => 'Safe travels.']],
  [/\b(lol|lmao|haha+|rofl|xd)\b/i, [() => 'Ha.', () => 'lol']],
  [/\b(idiot|noob|stupid|loser|suck|trash|shut up)\b/i, [() => 'Rude.', () => 'And you were having such a nice day.', () => 'I will be over there, then.']],
  [/\b(hi|hey|hello|hiya|yo|greetings|good (morning|evening|day)|howdy)\b/i, [x => `Hey, ${x.hero.name}!`, () => 'Hi there.', () => 'Hello! Mind the slimes.', () => 'o/']],
];
const SHRUG = [() => 'Fair enough.', () => 'You may be right.', () => 'Hm. I will think about that.', () => 'Couldn\'t say.', x => `I am just ${x.doing}, to be honest.`];
export function answer(text, a, x) {
  for (const [re, l] of ANSWERS) if (re.test(text)) return pick(x.r, l)({ ...x, a });
  return /\?\s*$/.test(text) || x.must ? pick(x.r, SHRUG)({ ...x, a }) : null;
}
// Asked to dance: [does it?, the words after its name, what it says (or nothing)], by temper (js/agents.js temperOf).
// again: it was asked a moment ago. The shy ones only need to be asked twice.
const DANCE = {
  lively: [() => 'Finally, somebody with taste!', () => 'I was born for this aisle.', () => 'Watch the feet. No, MY feet.', () => null],
  friendly: [() => 'Oh, go on then.', () => 'Ha, why not!', () => null, () => null],
  shy: [() => 'All right. But nobody look.', () => 'Just a small one, then.'],
  coy: [() => 'Oh, no, I could not. People are looking.', () => 'Me? Here? Um.'],
  grumpy: [() => 'I do not dance.', () => 'No. I have shelves to stock.', () => 'Do I look like entertainment?', () => 'Not for free.'],
};
export function danceBack(temper, { r, hero, again = false, busy = false }) {
  if (busy) return { dances: false, act: 'shakes their head at ' + hero.name + '.', says: 'Bit busy here!' };
  const no = temper === 'grumpy' || temper === 'shy' && !again, says = pick(r, DANCE[temper === 'shy' && !again ? 'coy' : temper])();
  return { dances: !no, act: (no ? temper === 'shy' ? 'shrugs at ' : 'shakes their head at ' : 'dances with ') + hero.name + '.', says };
}
/** What an emote done at them is met with: the words after their name. */
export function emoteBack(text, hero) {
  if (/\bwaves?\b/i.test(text)) return `waves at ${hero}.`;
  if (/\bbows?\b/i.test(text)) return `bows to ${hero}.`;
  if (/\b(cheers?|claps?|applauds?)\b/i.test(text)) return `cheers at ${hero}.`;
  if (/\b(laughs?|giggles?)\b/i.test(text)) return 'laughs.';
  return null;
}

const AFTER = { gear: 'gear', goods: 'shop goods', material: 'crafting materials', consumable: 'potions and food' };
const TRADE_TALK = {
  hello: [x => `Let's see. I am after ${AFTER[x.after]} today, I pay more for that.`, x => `Sure, have a look. I could use some ${AFTER[x.after]}.`],
  ask: [x => `${x.hero}, got a minute? I am looking to trade.`, x => `Hey ${x.hero}, want to see what I have?`],
  pass: [() => 'Fair enough. Maybe later.', () => 'No problem.'],
  yes: [x => (x.pay ? (x.gives ? `That covers it, and I owe you ${x.pay}g. Deal?` : `I can give you ${x.pay}g for that.`) : 'That works for me.'), x => (x.pay ? `${x.pay}g${x.gives ? ' back to you' : ''}. Deal?` : 'Fair. Deal.')],
  short: [x => `Not enough. Make it ${x.n}g${x.mine ? '' : ' or something worth that to me'}.`, x => `I would need ${x.n}g on top.`],
  over: [x => (x.n ? `That is too much. ${x.n}g is plenty.` : 'Keep your gold, what you put down covers it.')],
  gift: [() => 'I cannot take your gold for nothing. Pick something of mine.'],
  worthless: [() => 'I would not give you a single coin for that, sorry.'],
  junk: [x => `Not the ${x.name}. ${/unident/i.test(x.name || '') ? 'I have no idea what that is, and neither do you.' : 'A shopkeeper pays full price for those, I do not.'}`],
  purse: [x => (x.n ? `That is worth more than I have on me. I am down to ${x.n}g.` : 'I am out of gold for today.')],
  day: [x => (x.n ? `You have sold a lot around here today. ${x.n}g is all anyone has left for you.` : 'Everyone here has bought enough from you for one day. Try tomorrow.')],
  deals: [() => 'That is enough business for one day. Come back tomorrow.'],
  sold: [() => 'That one is gone.'], nogold: [() => 'You do not have that much gold.'], changed: [() => 'Hold on, that is not what we said. Look again.'],
  thanks: [() => 'Pleasure doing business.', () => 'Thanks! Anything else?', () => 'Good deal.'], bye: [() => 'See you around.', () => 'Come back any time.'],
};
export function tradeLine(code, x, r) { return pick(r, TRADE_TALK[code] || TRADE_TALK.changed)(x); }

const WARES = ['slime jelly', 'bat wings', 'honeycomb', 'truffles', 'kelp crisps', 'tin scrap', 'crate pine', 'bone meal', 'crow eggs', 'frost cream'];
export function barter(kind, a, b, r) {
  const w = pick(r, WARES), n = 3 + Math.floor(r() * 8), g = n * (4 + Math.floor(r() * 9));
  if (kind === 'chat') return pick(r, [
    [[0, `selling ${n} ${w}, ${g}g for the lot`], [1, `${a}: I will take them, where are you?`], [0, `by the well, ${b}. bring coins`]],
    [[0, `anybody got ${w}? paying ${g}g for ${n}`], [1, `I do. on my way, ${a}`]],
    [[0, `${g}g for ${n} ${w}, fair or robbery?`], [1, 'robbery. I will give you half'], [0, 'fine, half']]]);
  return pick(r, [
    [[0, `hands ${b} ${n} ${w}.`], [1, `counts out ${g} gold for ${a}.`]],
    [[0, `shows ${b} a bag of ${w}.`], [1, 'Too dear. Next time.', 'say']],
    [[0, `Trade you ${n} ${w} for that?`, 'say'], [1, 'shakes on it.']]]);
}
