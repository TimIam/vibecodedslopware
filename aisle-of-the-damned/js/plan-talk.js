// Aisle of the Damned: what the computer-run members of your group say about the plan (js/group-plan.js decides when).
// Written lines, like js/agent-talk.js: nothing is generated and nothing leaves the browser.
//
//   talk(code, x) -> a line, or null.  x: { r, temper, hero, me, level, not: [said lately], name, quest, to, what, work, healer }
//   temper(id)    -> 'lively' | 'friendly' | 'shy' | 'grumpy' (js/agents.js), for hired companions too
// A line belongs to everybody, or to one temper: { all: [...], grumpy: [...] }.
import { temperOf } from './agents.js';

const tempers = new Map();
export const temper = id => { if (!tempers.has(id)) { if (tempers.size > 200) tempers.clear(); tempers.set(id, temperOf({ id })); } return tempers.get(id); };
const the = n => (n ? 'the ' + n.replace(/^the /i, '') : 'them'), some = n => n || 'something our size';

const LINES = {
  // showing the way
  kill: { all: [x => `${x.hero}, over here. ${some(x.name)}, for ${x.quest}.`, x => `This way for ${x.quest}. ${x.name} ahead.`, x => `Come on, ${x.quest} is not going to finish itself.`],
    lively: [x => `Hey, ${x.hero}! ${x.quest}, this way. Last one there carries the bags!`, x => `Over here! ${x.name}, fresh, for ${x.quest}!`], friendly: [x => `Shall we get on with ${x.quest}? It is just up here.`, x => `Come with me, ${x.hero}. ${x.name}, this way.`],
    shy: [x => `Um. ${x.quest} is this way, I think.`, x => `If you like, we could do ${x.quest}. It is over here.`], grumpy: [x => `${x.quest}. This way. Today, if possible.`, x => `We are burning daylight. ${x.quest}, over here.`] },
  hunt: { all: [x => `Something our size over here. Come on.`, x => `${x.name ? `${x.name}, this way.` : 'There is a camp this way.'} Coming?`, () => 'Good hunting over here.'], lively: [() => 'More of them this way! Come on, come on!'], shy: [() => 'I think there are some over here.'], grumpy: [() => 'They will not walk to us. This way.'] },
  turnin: { all: [x => `${x.quest} is done. ${x.name} is this way.`, x => `Let us hand in ${x.quest}. ${x.name} is over here.`], lively: [x => `Payday! ${x.name} owes you for ${x.quest}, this way!`], friendly: [x => `${x.name} will be glad about ${x.quest}. Come, it is this way.`], shy: [x => `Should we tell ${x.name} about ${x.quest}? It is this way.`], grumpy: [x => `${x.name} still owes you for ${x.quest}. Over here.`] },
  person: { all: [x => `${x.name} wants a word about ${x.quest}. This way.`, x => `For ${x.quest} we need ${x.name}. Over here.`], lively: [x => `Come and meet ${x.name}! It is about ${x.quest}.`], shy: [x => `${x.name} is over here, for ${x.quest}. You do the talking?`], grumpy: [x => `${x.quest}. Talk to ${x.name}. This way.`] },
  offer: { all: [x => `${x.name} has work for us. This way.`, x => `I heard ${x.name} is looking for help: ${x.quest}. Over here.`], lively: [x => `${x.name} has a job going! Come on!`], grumpy: [x => `${x.name} has work. It will not be nice work. This way.`] },
  road: { all: [x => `The road to ${x.to} is this way${x.quest ? `, for ${x.quest}` : ''}.`, x => `We need to get to ${x.to}${x.quest ? ` for ${x.quest}` : ''}. Over here.`], lively: [x => `Road trip! ${x.to}, this way!`], grumpy: [x => `${x.to}. On foot, naturally. This way.`] },
  place: { all: [x => `${x.name} is this way, for ${x.quest}.`, x => `Come and see ${x.name}. It is for ${x.quest}.`], shy: [x => `I think ${x.name} is over here. For ${x.quest}.`] },
  node: { all: [x => `${x.name}, this way.`, x => `Found one: ${x.name}. Over here.`, x => `The next one is here. ${x.name}.`] },
  room: { all: [x => `This way. ${x.name}, for ${x.quest}.`, x => `${x.quest}: ${x.name}. Stay close.`, () => 'I have not seen what is down here yet. Stay close.'], shy: [() => 'It goes on this way. After you? No? All right.'], grumpy: [() => 'Down here. Watch your feet.'] },
  here_person: { all: [x => `Here we are: ${x.name}.`, x => `There. ${x.name}. All yours.`] },
  here_node: { all: [() => 'This one. I will keep watch.', () => 'There you go. I have your back.'] },
  here_road: { all: [x => `There is the road to ${x.to}. After you.`, x => `${x.to} is right down there. Lead on.`] },
  respawn: { all: [x => `This is the place for ${the(x.name)}. Give it a moment.`, () => 'Somebody was here before us. They will be back.'] },
  inway: { all: [x => `That pack is in the way: ${x.name} and friends. Shall we clear it?`, () => 'No way round these that I like. Shall we clear them?', x => `${x.name}, right across the way. Take them on?`], shy: [() => 'Um. They are standing in the way. Do we fight them?'], grumpy: [() => 'Of course they stand right in the way. Clear them?'] },
  inway1: { all: [x => `${x.name}, right in the way. Shall we clear it?`, x => `That ${x.name} will not let us past. Take it on?`] },
  toobig: { all: [x => `Not through there. ${x.name} is more than we can chew.`, () => 'I do not like those odds. Not that way.'] },
  clearing: { all: [() => 'Right. One at a time.', () => 'Clearing the way, then.'] },
  round: { all: [() => 'The long way round it is.', () => 'All right, there is another way. Longer, though.'] },
  back: { all: [() => 'No hurry. I will be right here.', () => 'Take your time.', () => 'All right, whenever you are ready.'], lively: [() => 'Fine, fine. But I am bouncing on my toes here.'], shy: [() => 'Sorry. No rush.'], grumpy: [() => 'Or we stand here. Also fine.'] },
  no: { all: [() => 'All right. Say the word when you are.', () => 'Got it. I will wait.'], shy: [() => 'Oh, sure. Sorry.'], grumpy: [() => 'Suit yourself.'] },
  // starting the fight
  charge: { all: [() => 'I go first. On me!', x => `${x.name}! Look at me when I hit you!`, () => 'Shield up, here I go.'], shy: [() => 'Oh dear. Going in.'], grumpy: [() => 'Let us get this over with.'] },
  pull: { all: [() => 'Starting on this one.', () => 'This one next.', x => `${x.name}, next in line!`], lively: [() => 'Dibs!'], grumpy: [() => 'You. Yes, you.'] },
  yours: { all: [() => 'You are the wall here. Go in, I am right behind you.', () => 'After you, it should look at you first.'] },
  healme: { all: [x => `I will get ${the(x.name)}, you keep me standing.`, () => 'Going in. Heal me, please and thank you.'] },
  healer: { all: [x => `You take ${the(x.name)}, I will heal you.`, () => 'You engage and I will keep you on your feet.', () => 'I do not hit things first, I patch people up. You go.'], shy: [() => 'Could you start? I will heal you, promise.'], grumpy: [() => 'I am the healer. Hit something and I will do my job.'] },
  rest: { all: [() => 'Hold on, let us catch our breath first.', () => 'A moment. Somebody here is mostly holes.', () => 'Not yet. Rest first.'] },
  // very rarely, and only from a tank
  cry: { all: [() => 'EVERYTHING! MUST! GOOOOOO!', () => 'CLEAN-UP ON AISLE MEEEEEE!', () => 'NO RECEIPT! NO REFUND! NO FEEEAAAAR!', () => 'I HAVE A COUPON FOR VIOLENCEEEEE!'] },
  // the question and the answers
  what: { all: [() => 'So, what are we doing?', x => `What is the plan, ${x.hero}?`, () => 'Nothing on the list. What do you feel like?'], lively: [() => 'I am ready for anything. What are we doing?'], shy: [() => 'Um, what are we doing next?'], grumpy: [() => 'Are we doing something, or is this it?'] },
  ok_grind: { all: [x => (x.to ? `Hunting until level ${x.to}. I like it.` : 'Hunting it is.'), x => (x.to ? `Level ${x.to}, here we come.` : 'Right, let us find something to hit.')], grumpy: [x => (x.to ? `Until level ${x.to}. Not one rat more.` : 'Fine. Monsters.')] },
  ok_gather: { all: [x => `You ${x.work}, we keep everything off you. Say "next one" and I will find you another.`, x => `Go ahead and ${x.work}. Nothing gets past us. "Next one" when you want another.`] },
  ok_find: { all: [() => 'I will ask around. This way.', () => 'Somebody always needs something. Come on.'] },
  ok_follow: { all: [() => 'Right behind you.', () => 'You lead, we follow.'], grumpy: [() => 'Lead on, then.'] },
  ok_quest: { all: [() => 'Quests it is.', () => 'Good, let us work through that list.'] },
  unskilled: { all: [() => 'You would have to learn that first. The craft window teaches it.'] },
  nonode: { all: [x => `I do not see another ${x.what} you could work around here.`] },
  noquest: { all: [() => 'Nobody around here has work for us.', () => 'I asked around. No new quests for you here.'] },
  noprey: { all: [() => 'There is nothing our size around here.'] },
  done_grind: { all: [x => `Level ${x.level}! That is what we came for.`, x => `There it is, level ${x.level}. Well done, ${x.hero}.`], grumpy: [x => `Level ${x.level}. Took us long enough.`] },
  done_gather: { all: [() => 'Looks like we have all we came for.', () => 'Done here? My feet say yes.'] },
};
export const CODES = Object.keys(LINES);
export function talk(code, x) {
  const l = LINES[code]; if (!l) return null;
  const mine = l[x.temper] || [], all = [...mine, ...mine, ...l.all].map(f => f(x)), fresh = all.filter(s => !x.not?.includes(s)), from = fresh.length ? fresh : all;
  return from[Math.floor(x.r() * from.length)];
}
