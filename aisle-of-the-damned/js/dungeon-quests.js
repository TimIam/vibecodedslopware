// Aisle of the Damned: the jobs inside a dungeon. Two or three of the five written for it, picked by the run's seed,
// placed where feet can reach. Pure: no DOM, no three, no Math.random (docs/DUNGEONS-2.md, Quests).
//
//   questsFor(inst, D) -> quests        called by zone.js once the floor is dressed; also adds spawns (nid) and solids
//   applyQuestEvent(inst, ev) -> what   the ONLY thing that changes a quest's state. Events are small and plain, so a
//                                       group can send them; the same event twice changes nothing the second time.
//   objectives(q) -> the open objects   progress(q) -> [have, n]        line(q) -> the text of the objective now
//
// quest: { id, kind, name, giver, story, objective, done, n, objects: [{ i, role, x, z, room, model, label, verb, ... }], state }
// events, all with q (the quest's id):
//   { t: 'use', o }              object o was opened, taken, lit, turned, knocked on
//   { t: 'lift', by } { t: 'drop', x, z } { t: 'place', late }     the one thing that is carried; late: its boss was already dead
//   { t: 'dead', nid }           a monster of the quest died
//   { t: 'rouse', o }            the wreck o has called for help
//   { t: 'enter' }               somebody stands in the hidden room
import * as Cave from './cave.js';
import { rng } from './rng.js';
import { xpToLevel, MAX_LEVEL } from './world.js';

const { CELL } = Cave;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ------------------------------------------------------------------ the jobs
// Jokes are on the shop, never on the people in it. name <= 30 letters, story <= 200, objective <= 44, done <= 150.
export const JOBS = {
  dun_root_cellar: [
    { id: 'starter', kind: 'gather', name: 'The Missing Starters', giver: 'Baker Crumley', objective: 'Find the sourdough starters', label: 'Sourdough starter', model: 'jar', verb: 'Take',
      story: 'Five jars of sourdough starter went down for the cool and did not come back up. They all have names. Side rooms, probably. They like a quiet corner.',
      each: ['Doreen, fed daily since the old king.', 'Little Colin. Not little any more.', 'The Colonel. He has risen twice.', 'Agnes. Do not shake Agnes.', 'The label only says "sorry".'],
      done: 'All five are bubbling. Crumley will cry on the bread, and the bread will be better for it.' },
    { id: 'reginald', kind: 'hunt', name: 'The Regional Rat', giver: 'Ratcatcher Oddny', objective: 'Bring down Regional Manager Reginald', monster: 'cellar_rat', rare: 'Regional Manager Reginald', scale: 2.1,
      story: 'Every cellar has one rat the others report to. This one has a side room, a tie, and a chart of the other rats. Close his office, would you.',
      done: 'The cellar rats are without management. Nothing has changed, but they look happier.' },
    { id: 'lamps', kind: 'light', name: 'Leave a Light On', giver: 'Lampwright Doyle', objective: 'Light the cellar lamps', label: 'Cold lamp', model: 'lamp', verb: 'Light', on: 'Lit lamp', source: 'Brazier', sourceModel: 'brazier', sourceVerb: 'Take a flame from', carry: 'torch',
      story: 'Four lamps of mine are out down there, and people keep mistaking the potatoes for staff. Carry a flame from a brazier. Be quick: a torch has about a minute in it.',
      done: 'Four lamps, all burning. The dark goes back to being just the bits in between.' },
    { id: 'pickers', kind: 'free', name: 'Put By for Winter', giver: 'Farmer Wendt', objective: 'Free the stored farmhands', label: 'Caged farmhand', cage: 0x8a6a3c, verb: 'Free',
      story: 'The Root King took three of my pickers and put them up for winter with the turnips. It is an easy mistake in that light. Let them out before he starts peeling.',
      each: ['"I have been next to a turnip for nine days. We ran out of things to say."', '"He called me a heritage variety."', '"Is it still autumn? He kept telling us it was winter."'],
      done: 'All three are on their way up the stairs. Wendt has put soup on. Not turnip.' },
    { id: 'valves', kind: 'switch', name: 'Three Valves, One Drain', giver: 'Salter Bram', objective: 'Drain the brine in the right order', model: 'valve', verb: 'Turn', note: "Plumber's note",
      story: 'The brine is up to the second shelf and it has started saying hello. Three valves drain it, in one order only. The plumber left a note. The plumber left quite fast.',
      marks: ['the cucumber valve', 'the onion valve', 'the beetroot valve'], colors: [0x4fae4a, 0xe8dfc4, 0xb0305a],
      hint: '"{0} first, or it all comes back up. Then {1}. {2} last, and stand well clear. I have gone to my sister\'s."',
      done: 'It gurgles, says goodbye, and goes. Bram can have his barrels back, and most of the floor.' },
  ],
  dun_fungal_deeps: [
    { id: 'samples', kind: 'gather', name: 'Do Not Inhale', giver: 'Nurse Chanterelle', objective: 'Collect the spore samples', label: 'Ripe spore cap', model: 'spore', verb: 'Take a sample from',
      story: 'I need five ripe caps from the quiet corners down there to brew something for the coughing in town. Pick them gently. If one hums at you, hum back and keep picking.',
      each: ['It puffs politely.', 'It smells of old receipts.', 'It hums. You hum. It seems satisfied.', 'This one was already labelled. In your handwriting.', 'It lets go of the wall with a small sigh.'],
      done: 'Five samples, all still humming in the jar. By evening the whole ward is breathing in tune.' },
    { id: 'choir', kind: 'wave', name: 'Choir Practice', giver: 'Brother Inkcap', objective: 'Ring for practice and outlast it', label: 'Practice bell shrine', model: 'shrine', verb: 'Ring', noun: 'verse',
      story: 'The Puffball Choir has been rehearsing one hymn for forty years and will not stop until somebody hears it through. Three verses. They sing with their elbows.',
      done: 'The last note hangs, and stops. Forty years of practice, and somebody finally stayed to the end.' },
    { id: 'bell', kind: 'return', name: 'Please Ring for Service', giver: 'Grocer Lichen', objective: 'Bring the desk bell to Mother Mycel', label: 'Old Returns bell', model: 'bell', verb: 'Pick up', carry: 'bell', place: 'Returns desk', placeModel: 'desk', placeVerb: 'Set the bell on',
      story: 'She has stood at the returns desk all this time waiting for someone to ring. The bell rolled off years ago, into a side room. Put it back on her desk and see what she does.',
      done: 'It rings once. For a breath the whole hall stands up straight and asks how it can help.',
      late: 'It rings once, over an empty desk. Somewhere under the floor, something very old says: "Next, please."' },
    { id: 'clerks', kind: 'free', name: 'Growing Pains', giver: 'Warden Puffbottom', objective: 'Cut the clerks out of the roots', label: 'Rooted clerk', cage: 0x5f8f52, verb: 'Cut loose',
      story: 'Three of the new clerks sat down for five minutes. The roots took that as a yes. They are quite comfortable, which is the worrying part. Cut them out.',
      each: ['"Five more minutes. No? No. You are right."', '"I could feel what the whole floor was thinking. It was thinking about damp."', '"Tell them I am still on my break."'],
      done: 'All three are up and stretching. Two of them have asked if they can keep the moss.' },
    { id: 'refund', kind: 'hidden', name: 'The Refund Room', giver: 'Auntie Brindle', objective: 'Find the walled-up refund room', label: 'Hollow-looking wall', verb: 'Knock on', room: 'refund',
      story: 'There used to be a room where they gave people their money back. They walled it up the day somebody asked. Look for cracks, and knock. It was a thin wall. It was a cheap wall.',
      done: 'One counter, one chair, one drawer of money that belonged to other people. It has been waiting to be asked nicely.' },
  ],
  dun_bone_pantry: [
    { id: 'badge', kind: 'return', name: 'Osric, Happy to Help', giver: 'Maud of Last Color', objective: "Bring Osric's name badge to his desk", label: 'Tarnished name badge', model: 'badge', verb: 'Pick up', carry: 'name badge', place: "Osric's desk", placeModel: 'desk', placeVerb: 'Pin the badge to',
      story: 'He was the first clerk this shop ever had. He lost his badge in his first week, and nobody has called him by his name since. It is in one of the side rooms. Take it to him.',
      done: 'OSRIC, it says. HAPPY TO HELP. He reads it twice. He had forgotten both parts.',
      late: 'OSRIC, it says. HAPPY TO HELP. He is not here to read it. You say the name out loud, so that somebody has.' },
    { id: 'candles', kind: 'light', name: 'A Candle for Each Shift', giver: 'Chandler Pipkin', objective: 'Light the shift candles', label: 'Unlit shift candles', model: 'candles', verb: 'Light', on: 'Shift candles', source: 'Brazier', sourceModel: 'brazier', sourceVerb: 'Take a flame from', carry: 'taper',
      story: 'We used to light a candle when a shift ended, so people knew they could stop. Nobody has lit one here in a very long time. Four stands. A taper lasts about a minute.',
      done: 'Four candles. Somewhere behind the shelves a great many people put down what they were holding.' },
    { id: 'employee', kind: 'hunt', name: 'Employee of Every Month', giver: 'Bounty Clerk Morrow', objective: 'Give Perpetual Percival the day off', monster: 'pantry_ghoul', rare: 'Perpetual Percival', scale: 1.45,
      story: 'His portrait fills the whole wall, one for each month, two hundred years of them. He has never taken a day off. The paperwork is done. He only needs to be told firmly.',
      done: 'He lies down at last. The next frame on the wall is empty, and nobody is in a hurry to fill it.' },
    { id: 'clocks', kind: 'wreck', name: 'Time and a Half', giver: 'Union Rep Hobb', objective: 'Smash the overtime clocks', label: 'Overtime Clock', model: 'timeclock', monster: 'overtime_clock',
      story: 'Three clocks down there only ever count overtime, and nobody can go home until they stop. So stop them. Mind yourself: they call for a supervisor when they are hit.',
      done: 'Three clocks, all stopped at the same second. Hobb says that second is now a public holiday.' },
    { id: 'tills', kind: 'switch', name: 'Cashing Up', giver: 'Quartermaster Gant', objective: 'Close the tills in the right order', model: 'till', verb: 'Close', note: 'Closing checklist',
      story: 'Three tills have been open since the fire, and the night clerks will not rest until the takings add up. There is a right order to close them in. There is always a checklist.',
      marks: ['the brass till', 'the green till', 'the black till'], colors: [0xc89a3c, 0x3f7f5a, 0x34323a],
      hint: '"Closing: 1. {0}. 2. {1}. 3. {2}. 4. Go home. 5. (someone has crossed out 4)."',
      done: 'It adds up. It adds up to the penny. A very old sigh goes round the pantry.' },
  ],
  dun_ember_warehouse: [
    { id: 'fires', kind: 'light', name: 'Keep Away From Fire', giver: 'Depot Chief Ylva', objective: "Put out Skorch's fires", label: "Skorch's fire", model: 'fire', verb: 'Douse', on: 'Wet ashes', douse: true, source: 'Water butt', sourceModel: 'barrel', sourceVerb: 'Fill a bucket at', carry: 'bucket',
      story: 'The foreman lit four fires to keep the stock from getting cold. The stock is matches. Take a bucket from a water butt and see to them. The buckets leak, so do not stroll.',
      done: 'Four piles of wet ash. The matches are safe, and so, for the first time this quarter, is everybody else.' },
    { id: 'parcel', kind: 'carry', name: 'This Way Up', giver: 'Railwarden Kess', objective: 'Carry the parcel to the loading bay', label: 'Humming parcel', model: 'parcel', verb: 'Lift', carry: 'parcel', place: 'Loading bay', placeModel: 'pallet', placeVerb: 'Set it down on',
      story: 'One parcel never made the train. It is heavy, it hums, and it is marked THIS WAY UP on all six sides. Walk it to the loading bay. You will drop it if you are hit. Try not to be hit.',
      done: 'Set down gently, on one of its right ways up. The humming changes key. That might be thank you.' },
    { id: 'nightcrew', kind: 'free', name: 'The Night Crew', giver: 'Union Rep Hobb', objective: 'Let the night crew out', label: 'Caged loader', cage: 0x6a6f78, verb: 'Free',
      story: 'Three of the night crew asked for a chair. One chair, between them. They were put in the returns cage to think about it. They have thought about it. Now they want four chairs.',
      each: ['"We have had time to write a list."', '"He said the cage was the chair."', '"Is it hot out there as well? It is? Right. On the list."'],
      done: 'All three are out, and the list has two pages. Hobb is having it framed.' },
    { id: 'furnaces', kind: 'wreck', name: 'Turn Down the Heat', giver: 'Glassblower Sefa', objective: 'Break the runaway furnaces', label: 'Runaway Furnace', model: 'furnace', monster: 'runaway_furnace',
      story: 'I know furnaces, and three of theirs are not making anything. They are just angry. Break them open and let them cool. The stokers will come running when you start. They mean it.',
      done: 'Three furnaces, ticking as they cool. Sefa says it is the nicest sound a furnace makes.' },
    { id: 'sheets', kind: 'gather', name: 'In Case of Fire', giver: 'Concierge Halloway', objective: 'Find the missing safety sheets', label: 'Safety sheet', model: 'sheet', verb: 'Pick up',
      story: 'Five safety sheets were on the wall here once. My employers had them filed, by which they meant dropped in rooms nobody visits. I would like them put back up. Quietly.',
      each: ['Sheet 1: "In case of fire, tell someone."', 'Sheet 2: "If you are the fire, stop."', 'Sheet 3: "Exits are exits. They are not shelving."', 'Sheet 4: a drawing of a door, with a heart on it.', 'Sheet 5: "Nobody is paid enough to go back for it."'],
      done: 'All five are back on the wall. Halloway has put them up with very long nails.' },
  ],
  dun_freezer_aisle: [
    { id: 'thaw', kind: 'light', name: 'Thaw Before Serving', giver: 'Aunt Snorra', objective: 'Thaw the frozen shoppers', label: 'Frozen shopper', model: 'iced', verb: 'Thaw', on: 'Thawed out', source: 'Brazier', sourceModel: 'brazier', sourceVerb: 'Take a flame from', carry: 'torch',
      story: 'Four shoppers opened the wrong freezer and are standing there still, with their hands out. Bring them a flame from a brazier. Slowly over the ice, quickly over everything else.',
      each: ['"-- the peas. Oh. Have I been long?"', '"I saw every winter at once. They were on offer."', '"My list has frozen to my hand. It only says milk."', '"Thank you. I think the yeti was only trying to help."'],
      done: 'Four people, all dripping, all complaining. It is the warmest sound the aisle has heard in years.' },
    { id: 'thermostat', kind: 'carry', name: 'The Good Thermostat', giver: 'Iceman Ruddle', objective: 'Carry the thermostat to its bracket', label: 'The good thermostat', model: 'thermostat', verb: 'Lift', carry: 'thermostat', place: 'Empty bracket', placeModel: 'bracket', placeVerb: 'Hang it on',
      story: 'Somebody took the good thermostat off the wall and hid it, so the aisle has only had the bad one. It weighs as much as a calf. Bring it to the bracket, and do not let them knock it.',
      done: 'It clicks on and thinks for a moment. One degree. Everything in the aisle turns round to look.' },
    { id: 'bestbefore', kind: 'hunt', name: 'Best Before', giver: 'Peak Guide Orr', objective: 'Bring down Old Best Before', monster: 'freezer_yeti', rare: 'Old Best Before', scale: 1.3,
      story: 'There is a yeti at the back who has been in there longer than the freezer. The date on him has rubbed off. My climbers say the smell has not. He keeps to a side room.',
      done: 'He goes down like a snowed-in roof. Somebody will have to check the date now, and it is not going to be me.' },
    { id: 'defrost', kind: 'wave', name: 'The Defrost Cycle', giver: 'Keeper Wisplight', objective: 'Start the defrost and hold the aisle', label: 'Defrost switch', model: 'freezer', verb: 'Press', noun: 'cycle',
      story: 'There is a defrost switch, and there is a sign saying never to press it. Press it. Everything that likes the cold will come and object, three times, and then it will drip.',
      done: 'Drip. Drip. Under the frost there is a floor, and somebody once polished it.' },
    { id: 'walkin', kind: 'hidden', name: 'Behind the Walk-In', giver: 'Cidermaker Hesk', objective: 'Find the walk-in behind the walk-in', label: 'Cracked ice wall', verb: 'Knock on', room: 'walkin',
      story: 'My grandfather put forty bottles in the walk-in, behind the walk-in, so nobody would find them. Nobody has. He was very pleased about it. Knock on the cracked walls.',
      done: 'Thirty-nine bottles, one glass, and a note: "Knew you would. Leave some for the next one."' },
  ],
  dun_lost_and_found: [
    { id: 'socks', kind: 'gather', name: 'The Left Ones', giver: 'Claimkeeper Ebb', objective: 'Collect the left socks', label: 'Left sock', model: 'sock', verb: 'Pick up',
      story: 'We hold two thousand right socks. The left ones ran off to the side rooms and are living there. I need five for the count. Approach from the ankle.',
      each: ['Striped. It was hiding behind a boot.', 'Wool, hand-knitted, and clearly missed.', 'Somebody has darned this one eleven times.', 'It has a name sewn in. The name is "Other One".', 'Still warm. You decide not to think about it.'],
      done: 'Five left socks. Ebb pairs the first one, sits down, and has to be given a minute.' },
    { id: 'tag', kind: 'return', name: 'Item One', giver: 'Concierge Halloway', objective: "Hang Claimtag's own tag on her hook", label: 'Claim tag No. 1', model: 'tag', verb: 'Pick up', carry: 'claim tag', place: 'The empty hook', placeModel: 'hook', placeVerb: 'Hang the tag on',
      story: 'Madam Claimtag has tagged everything that was ever handed in, except herself. Her own tag, number one, is in a side room. Somebody ought to claim her. Hang it where she can see.',
      done: 'She reads the tag. "One," she says. "Collected." And for a second she forgets to be terrible.',
      late: 'The tag swings on the hook, over nobody. Number one. You write "collected" on the back, because she would have.' },
    { id: 'persons', kind: 'free', name: 'Filed Under G', giver: 'Auntie Brindle', objective: 'Claim the lost people', label: 'Shelved shopper', cage: 0x7a5c8c, verb: 'Claim',
      story: 'Three shoppers came in to ask about a glove and were shelved under G. They have been very patient. You do not need a ticket. Just open the door and say they are yours.',
      each: ['"You came back for me! We have never met. You came back for me!"', '"They gave me a number. It was not even a big one."', '"I never did get the glove."'],
      done: 'All claimed. Brindle has told the front desk they are family, and dared them to check.' },
    { id: 'drawers', kind: 'switch', name: 'Pigeonholes', giver: 'Squatter Maddox', objective: 'Open the drawers in the right order', model: 'drawers', verb: 'Open', note: 'Filing note',
      story: 'Three drawers, and they only open in the order they were lost in. Do it wrong and they all slam. I have lived here nine years and still have all my fingers, because I read the note.',
      marks: ['the glove drawer', 'the key drawer', 'the letter drawer'], colors: [0x9c4a3a, 0xc8a24a, 0x4a6a9c],
      hint: '"They lost {0}, so they could not open the door. No: first {0}, then {1}, and {2} came after. Everything is lost in order."',
      done: 'The last drawer slides open. It is full of small things people stopped looking for. They can go home now.' },
    { id: 'frontdoor', kind: 'carry', name: 'One Front Door', giver: 'Tinker Bolla', objective: 'Carry the front door to its frame', label: "Somebody's front door", model: 'door', verb: 'Lift', carry: 'front door', place: 'Empty door frame', placeModel: 'frame', placeVerb: 'Hang it in',
      story: 'Somebody has lost a whole front door. I built the frame further in, and I need the door carried there. It is as heavy as a front door. You cannot fight with it. I have tried.',
      done: 'It swings, and it shuts, and behind it somebody has already put the kettle on.' },
  ],
  raid_grand_closing: [
    { id: 'signs', kind: 'wreck', name: 'Everything Must Stay', giver: 'Maud of Last Color', objective: 'Tear down the closing signs', label: 'Closing-Down Sign', model: 'closesign', monster: 'closing_sign',
      story: 'Those closing signs have been up so long that the town believes them. There are three big ones. Pull them down. The staff will come running, because it is in their contract.',
      done: 'Three pale squares on the wall where the signs were. Maud has already mixed a colour for them.' },
    { id: 'announce', kind: 'wave', name: 'The Last Announcement', giver: 'Concierge Halloway', objective: 'Take the microphone and hold it', label: 'Tannoy post', model: 'tannoy', verb: 'Switch on', noun: 'announcement',
      story: 'The tannoy only ever says "the store is closing". It can say something else, if a person stands beside it long enough. They will send people to stop you, three lots. I am so sorry.',
      done: '"Attention, shoppers," it says, in your voice. "Take your time."' },
    { id: 'reduction', kind: 'hunt', name: 'The Final Reduction', giver: 'Bounty Clerk Morrow', objective: 'Bring down the Final Reduction', monster: 'shadow_shopper', rare: 'The Final Reduction', scale: 1.6,
      story: 'It started as a red sticker. Then it was a sticker on a sticker. It has marked down everyone who stood near it. There is a bounty, and I am told it only goes up.',
      done: 'Reduced to clear. Everyone it marked down is worth what they were before, which was plenty.' },
    { id: 'open', kind: 'light', name: 'We Are Open', giver: 'Lampwright Doyle', objective: 'Light the OPEN signs', label: 'Dead OPEN sign', model: 'opensign', verb: 'Light', on: 'OPEN', source: 'Spark box', sourceModel: 'sparkbox', sourceVerb: 'Take a spark from', carry: 'spark jar',
      story: 'They cut the power to four OPEN signs. You cannot close a shop that says OPEN; that is the law, or it should be. Carry a spark in a jar. You have about a minute before it gets bored.',
      done: 'Four signs, all humming OPEN. You can hear somebody very important being very annoyed.' },
    { id: 'staffroom', kind: 'hidden', name: 'Staff Only', giver: 'Union Rep Hobb', objective: 'Find the hidden staff room', label: 'Papered-over wall', verb: 'Knock on', room: 'staff',
      story: 'On the plans there is a staff room. On the wall there is only wall. They papered over it when the staff started sitting down. Look for the cracks, and knock like you work here.',
      done: 'Four chairs, a kettle, and a sign: BACK IN 5 MINUTES. You put the kettle on. It is only right.' },
  ],
};
// What is wrecked: things, not creatures. They stand still, hit nobody, and are worth nothing but the job.
export const THINGS = {
  overtime_clock: { id: 'overtime_clock', name: 'Overtime Clock', model: 'thing', scale: 1, rank: 'normal', family: 'construct', levels: [15, 15], hpMult: 2.2, dmgMult: 0, speed: 0, abilities: [], loot: [], thing: true },
  runaway_furnace: { id: 'runaway_furnace', name: 'Runaway Furnace', model: 'thing', scale: 1, rank: 'normal', family: 'construct', levels: [20, 20], hpMult: 2.2, dmgMult: 0, speed: 0, abilities: [], loot: [], thing: true },
  closing_sign: { id: 'closing_sign', name: 'Closing-Down Sign', model: 'thing', scale: 1, rank: 'normal', family: 'construct', levels: [25, 25], hpMult: 2.2, dmgMult: 0, speed: 0, abilities: [], loot: [], thing: true },
};
export const WAVES = 3, PER_WAVE = [3, 3, 4], CARRY_SECS = 60;
const cap = s => s[0].toUpperCase() + s.slice(1);
export const jobOf = (dungeon, id) => (JOBS[dungeon] || []).find(j => j.id === id);

// ------------------------------------------------------------------ placing them
export function questsFor(inst, D) {
  const { floor } = inst, jobs = JOBS[inst.id]; if (!jobs) return [];
  const r = rng((floor.seed * 613 + 97) | 0), order = shuffle([...jobs], r), want = r() < 0.78 ? 3 : 2, out = [];
  floor._reach = null;
  for (const job of order) {
    if (out.length >= want) break;
    const q = { id: job.id, kind: job.kind, name: job.name, giver: job.giver, story: job.story, objective: job.objective, done: job.done, ...(job.late ? { late: job.late } : {}), carry: job.carry || null, n: 1, objects: [], state: { have: 0, done: false, on: {} } };
    const mark = { busy: floor.busy.length, solids: floor.solids.length, walk: floor.walk.slice(), spawns: inst.spawns.length };
    const ok = PLACE[job.kind](q, job, inst, D, r);
    q.objects.forEach((o, i) => { o.i = i; });
    if (ok) { for (const s of inst.spawns.slice(mark.spawns)) floor.busy.push([s.x, s.z, 0.4]); out.push(q); continue; }
    // no room for it in this cave: another job takes its place, and nothing of this one stays behind
    floor.busy.length = mark.busy; inst.spawns.length = mark.spawns;
    if (floor.solids.length > mark.solids) { floor.solids.length = mark.solids; floor.walk.set(mark.walk); floor._open = floor._reach = null; }
  }
  return out;
}
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rooms = (floor, type, act) => n => n.type === type && (act == null || n.act === act);

// One spot in the first of these room choices that has space. solid: its radius, if feet must go round it.
function spot(floor, choices, seed, { solid = 0, clear = solid ? solid + 1.15 : 1.1, off = 0, apart = 5 } = {}) {
  for (const c of [clear, clear * 0.8]) for (const f of choices) {
    const [p] = Cave.pickSpots(floor, 1, { rooms: f, clear: c, seed, off, apart });
    if (p) { if (solid) { Cave.addSolid(floor, { x: p.x, z: p.z, r: solid, job: true }); floor._reach = null; } return p; }
  }
  return null;
}
const seedOf = (q, k) => 300 + k * 17 + [...q.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
const put = (q, p, o) => { q.objects.push({ role: 'goal', ...o, x: p.x, z: p.z, room: p.room }); return true; };
const mobsOf = (D, act) => [...new Set(D.rooms[act].encounters.flatMap(e => e.monsters.map(([id]) => id)))];
function spawnAt(inst, q, def, x, z, extra) {
  const nid = inst.spawns.length;
  inst.spawns.push({ def, level: inst.level, x, z, pack: `q:${q.id}`, quest: q.id, nid, ...extra });
  return nid;
}
// monsters that wait off stage until the quest calls them: spots in the room, a little apart
function hold(inst, q, D, act, room, group, count, k) {
  const pool = mobsOf(D, act), spots = Cave.pickSpots(inst.floor, count, { rooms: n => n.i === room, clear: 0.8, apart: 2.4, seed: seedOf(q, 40 + k), off: 0.4, busy: false });
  for (let j = 0; j < count; j++) { const p = spots[j] || spots[0]; if (!p) return false; spawnAt(inst, q, pool[(j + k) % pool.length], p.x, p.z, { hold: `${q.id}:${group}` }); }
  return true;
}

const PLACE = {
  free(q, job, inst) {
    const { floor } = inst; q.n = 3;
    return [0, 1, 2].every(a => { const p = spot(floor, [rooms(floor, 'side', a), rooms(floor, 'den', a), rooms(floor, 'gulf', a)], seedOf(q, a), { solid: 0.85, off: 0.2 });
      return p && put(q, p, { model: 'cage', color: job.cage, label: job.label, verb: job.verb, say: job.each[a], who: a, channel: 1.5 }); });
  },
  gather(q, job, inst) {
    const { floor } = inst; q.n = 5;
    const where = [['side', 0], ['side', 1], ['side', 2], ['gulf', 1, 'den'], ['den', 0]];
    return where.every(([type, act, alt], k) => { const p = spot(floor, [rooms(floor, type, act), rooms(floor, alt || 'den', act)], seedOf(q, k), { off: 0.55 });
      return p && put(q, p, { model: job.model, label: job.label, verb: job.verb, say: job.each[k], who: k, small: true }); });
  },
  light(q, job, inst) {
    const { floor } = inst; q.n = 4;
    for (const a of [0, 1, 2]) { const p = spot(floor, [rooms(floor, 'den', a), rooms(floor, 'lair', a)], seedOf(q, a), { solid: 0.55, off: 0.3 });
      if (!p) return false; put(q, p, { role: 'source', model: job.sourceModel, label: job.source, verb: job.sourceVerb, solid: true }); }
    return [['side', 0], ['side', 1], ['gulf', 1, 'den'], ['side', 2]].every(([type, act, alt], k) => { const p = spot(floor, [rooms(floor, type, act), rooms(floor, alt || 'den', act)], seedOf(q, 10 + k), { solid: job.model === 'iced' ? 0.75 : 0.5, off: 0.3 });
      return p && put(q, p, { model: job.model, label: job.label, on: job.on, verb: job.verb, say: job.each?.[k], who: k, douse: !!job.douse, needs: job.carry }); });
  },
  hunt(q, job, inst, D, r) {
    const { floor } = inst, act = r() < 0.5 ? 1 : 2, p = spot(floor, [rooms(floor, 'side', act), rooms(floor, 'side', 3 - act)], seedOf(q, 1), { clear: 1.4 });
    if (!p) return false;
    const nid = spawnAt(inst, q, job.monster, p.x, p.z, { rare: job.rare, scale: job.scale });
    return put(q, p, { model: null, label: job.rare, nid, y: 2.4 });
  },
  wreck(q, job, inst, D) {
    const { floor } = inst; q.n = 3;
    return [0, 1, 2].every(a => { const p = spot(floor, [rooms(floor, 'side', a), rooms(floor, 'den', a)], seedOf(q, a), { clear: 1.6, off: 0.2 }); if (!p) return false;
      const nid = spawnAt(inst, q, job.monster, p.x, p.z, { thing: true, pack: `q:${q.id}:${a}` });
      put(q, p, { model: job.model, label: job.label, nid, y: 2.3 });
      return hold(inst, q, D, a, p.room, a, 2, a * 2); });
  },
  carry(q, job, inst) {
    const { floor } = inst, a = spot(floor, [rooms(floor, 'side', 1), rooms(floor, 'den', 1)], seedOf(q, 0), { clear: 1.4, off: 0.3 }), b = a && spot(floor, [rooms(floor, 'den', 2)], seedOf(q, 1), { clear: 1.6, off: 0.3 });
    return !!b && put(q, a, { role: 'item', model: job.model, label: job.label, verb: job.verb, heavy: true }) && put(q, b, { role: 'place', model: job.placeModel, label: job.place, verb: job.placeVerb });
  },
  return(q, job, inst, D, r) {
    const { floor } = inst, act = r() < 0.5 ? 0 : 1, a = spot(floor, [rooms(floor, 'side', act), rooms(floor, 'side', 1 - act)], seedOf(q, 0), { off: 0.4 });
    const b = a && spot(floor, [rooms(floor, 'boss')], seedOf(q, 1), { solid: 0.8, off: 0.55 });
    return !!b && put(q, a, { role: 'item', model: job.model, label: job.label, verb: job.verb, small: true }) && put(q, b, { role: 'place', model: job.placeModel, label: job.place, verb: job.placeVerb });
  },
  switch(q, job, inst, D, r) {
    const { floor } = inst, act = r.pick([0, 1, 2]), den = [rooms(floor, 'den', act)]; q.n = 3;
    const note = spot(floor, den, seedOf(q, 0), { off: 0.2 }); if (!note) return false;
    const order = shuffle([0, 1, 2], r); q.order = order; q.hint = order.reduce((s, m, k) => s.replaceAll(`{${k}}`, job.marks[m]), job.hint); q.hint = q.hint.replace(/^"\w|\. \w/g, t => t.toUpperCase());
    put(q, note, { role: 'note', model: 'note', label: job.note, verb: 'Read', small: true });
    return [0, 1, 2].every(m => { const p = spot(floor, den, seedOf(q, 1 + m), { solid: 0.5, off: 0.45, apart: 4 }); return p && put(q, p, { model: job.model, color: job.colors[m], label: cap(job.marks[m]), verb: job.verb, mark: m }); });
  },
  wave(q, job, inst, D, r) {
    const { floor } = inst, act = r() < 0.5 ? 1 : 2; q.n = WAVES;
    const p = spot(floor, [rooms(floor, 'side', act), rooms(floor, 'side', 3 - act)], seedOf(q, 0), { solid: 0.7 }); if (!p) return false;
    q.noun = job.noun; put(q, p, { model: job.model, label: job.label, verb: job.verb });
    const at = floor.rooms[p.room].act;
    q.nids = PER_WAVE.map((n, w) => { const from = inst.spawns.length; return hold(inst, q, D, at, p.room, w + 1, n, w) ? inst.spawns.slice(from).map(s => s.nid) : null; });
    return q.nids.every(Boolean);
  },
  hidden(q, job, inst, D, r) {
    const { floor } = inst, found = [], tries = shuffle(floor.rooms.filter(n => n.act > 0 && ['side', 'den', 'lair'].includes(n.type)), r);
    for (const n of tries) { const w = wallSpot(floor, n, r, true); if (w) { found.push(w); floor.busy.push([w.x, w.z, 1.4]); break; } }
    if (!found.length) return false;
    for (const n of shuffle(floor.rooms.filter(m => m.type !== 'boss' && m.i !== found[0].room), r)) { if (found.length > 2) break; const w = wallSpot(floor, n, r, false); if (w && found.every(b => Math.hypot(b.x - w.x, b.z - w.z) > 6)) { found.push(w); floor.busy.push([w.x, w.z, 1.4]); } }      // (kept free, or the next job puts something down on it)
    if (found.length < 3) return false;
    for (const w of shuffle(found, r)) put(q, w, { model: 'crack', label: job.label, verb: job.verb, nx: w.nx, nz: w.nz, wx: w.wx, wz: w.wz, ...(w.pocket ? { pocket: w.pocket } : {}) });
    q.secret = job.room; return true;
  },
};

// ------------------------------------------------------------------ the hidden room: a pocket in the rock
const POCKET = 3.3, DOOR = 1.25, WALL = 0.9;
// A piece of wall in room n with free floor before it; deep: with rock enough behind it for the pocket.
function wallSpot(floor, n, r, deep) {
  for (let t = 0; t < 40; t++) {
    const a = r() * Math.PI * 2; let x = n.cx, z = n.cz, d = Cave.rockAt(floor, x, z);
    for (let k = 0; k < 60 && d > 0.05; k++) { const s = Math.max(0.1, d * 0.7); x += Math.cos(a) * s; z += Math.sin(a) * s; d = Cave.rockAt(floor, x, z); }
    if (d > 0.2 || d < -50) continue;
    const [gx, gz] = Cave.gradient(floor, floor.rock, x, z, 0.8); if (!gx && !gz) continue;            // gradient points back into the room
    const sx = x + gx * 1.1, sz = z + gz * 1.1; if (!(Cave.walkAt(floor, sx, sz) > 0.75) || !(Cave.walkAt(floor, x + gx * 2.2, z + gz * 2.2) > 0.9)) continue;
    if (!Cave.reached(floor, floor._reach ||= Cave.reach(floor), sx, sz) || floor.busy.some(b => Math.hypot(b[0] - sx, b[1] - sz) < b[2] + 0.9)) continue;
    if (floor.lights.some(l => Math.hypot(l.x - x, l.z - z) < 1.8)) continue;
    const w = { x: sx, z: sz, wx: x, wz: z, nx: gx, nz: gz, room: n.i };
    if (deep) {
      let at = 0; for (let k = 4.2; k < 7.6 && !at; k += 0.4) if (Cave.rockAt(floor, x - gx * k, z - gz * k) < -(POCKET + WALL)) at = k;
      if (!at) continue;
      const px = x - gx * at, pz = z - gz * at, u = (px - floor.ox) / CELL, v = (pz - floor.oz) / CELL, m = (POCKET + 1.5) / CELL;
      if (u < m || v < m || u > floor.w - m || v > floor.h - m || Cave.pitAt(floor, px, pz) < POCKET + 1) continue;
      let thin = false; for (let k = 1.5; k < at; k += 0.5) if (Cave.rockAt(floor, x - gx * k, z - gz * k) > -Math.min(k * 0.8, DOOR + 0.5)) thin = true;     // the passage must not graze another room
      if (thin) continue;
      w.pocket = { x: px, z: pz, r: POCKET };
    }
    return w;
  }
  return null;
}
const addTable = (floor, [x, z]) => Cave.addSolid(floor, { x, z, r: 0.75, job: true });                              // somebody's table, a kettle on it
/** Take the wall away: the pocket and its doorway become floor. Everybody in the group does this for themselves. */
export function openPocket(inst, o) {
  const { floor } = inst, p = o.pocket; if (!p || p.open) return false; p.open = true;
  const a = [o.wx + o.nx * 0.6, o.wz + o.nz * 0.6], b = [p.x, p.z];
  const i0 = Math.max(1, Math.floor((Math.min(a[0], b[0]) - 6 - floor.ox) / CELL)), i1 = Math.min(floor.w - 2, Math.ceil((Math.max(a[0], b[0]) + 6 - floor.ox) / CELL));
  const j0 = Math.max(1, Math.floor((Math.min(a[1], b[1]) - 6 - floor.oz) / CELL)), j1 = Math.min(floor.h - 2, Math.ceil((Math.max(a[1], b[1]) + 6 - floor.oz) / CELL));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * floor.w + i, x = floor.ox + i * CELL, z = floor.oz + j * CELL, ang = Math.atan2(z - p.z, x - p.x);
    const d = Math.max(p.r - Math.hypot(x - p.x, z - p.z) + Math.sin(ang * 3 + p.x) * 0.22 + Math.sin(ang * 7 + p.z) * 0.1, DOOR - Cave.segDist(x, z, a, b));
    if (d > floor.rock[k]) { if (floor.walk[k] >= floor.rock[k] - 0.01 || d > 0.3) floor.walk[k] = Math.max(floor.walk[k], d); floor.rock[k] = d; }
  }
  { const dx = p.x - o.wx, dz = p.z - o.wz, l = Math.hypot(dx, dz); p.table = [p.x + dx / l * 1.35, p.z + dz / l * 1.35]; addTable(floor, p.table); }
  const lamp = floor.lights[0], [gx, gz] = [-o.nz, o.nx];                                                  // one lamp, on the side wall
  if (lamp) floor.lights.push({ ...lamp, x: p.x + gx * (p.r - 0.35), z: p.z + gz * (p.r - 0.35), nx: -gx, nz: -gz, rot: Math.atan2(-gx, -gz), seed: 7 });
  floor._open = floor._reach = null; floor.rev = (floor.rev || 0) + 1;                                     // rev: the view builds the cave again (main.js)
  return true;
}

// ------------------------------------------------------------------ the state, and the one function that changes it
export const questOf = (inst, id) => inst?.quests?.find(q => q.id === id) || null;
export const goalsOf = q => q.objects.filter(o => o.role === 'goal');
/** Says what an event did ({ q, did, o, done, ... }) or null when it changed nothing (late, doubled, or not allowed). */
export function applyQuestEvent(inst, ev) {
  const q = questOf(inst, ev?.q), s = q?.state; if (!q || s.done) return null;
  const o = q.objects[ev.o], out = did => { s.done = s.have >= q.n; return { q, did, o: o || null, by: ev.by ?? null, done: s.done }; };
  if (ev.t === 'use' && o?.role === 'goal') {
    if (q.kind === 'free' || q.kind === 'gather' || q.kind === 'light') { if (s.on[ev.o]) return null; s.on[ev.o] = 1; s.have++; return out('use'); }
    if (q.kind === 'switch') {
      if (s.on[ev.o]) return null;
      if (o.mark !== q.order[s.have]) { s.on = {}; s.have = 0; s.wrong = (s.wrong || 0) + 1; return out('wrong'); }
      s.on[ev.o] = 1; s.have++; return out('use');
    }
    if (q.kind === 'wave') { if (s.wave) return null; s.wave = 1; s.dead = {}; return out('wave'); }
    if (q.kind === 'hidden') { if (s.on[ev.o]) return null; s.on[ev.o] = 1; if (!o.pocket) return out('hollow'); s.open = true; openPocket(inst, o); return out('open'); }
  }
  if (ev.t === 'dead') {
    if (q.kind === 'hunt' || q.kind === 'wreck') { const i = q.objects.findIndex(b => b.nid === ev.nid); if (i < 0 || s.on[i]) return null; s.on[i] = 1; s.have++; return { ...out('dead'), o: q.objects[i] }; }
    if (q.kind === 'wave' && s.wave && !s.dead[ev.nid] && q.nids.some(l => l.includes(ev.nid))) {
      s.dead[ev.nid] = 1; let cleared = false;
      while (s.have < WAVES && q.nids[s.have].every(n => s.dead[n])) { s.have++; s.wave = Math.min(WAVES, s.have + 1); cleared = true; }
      return out(cleared ? 'wave' : 'dead');
    }
  }
  if (ev.t === 'rouse' && q.kind === 'wreck' && o && !s.on[ev.o] && !s.roused?.[ev.o]) { (s.roused ||= {})[ev.o] = 1; return out('rouse'); }
  if (q.kind === 'carry' || q.kind === 'return') {
    if (ev.t === 'lift' && !s.held) { s.held = ev.by || 'someone'; s.found = true; return out('lift'); }
    if (ev.t === 'drop' && s.held && Number.isFinite(ev.x) && Number.isFinite(ev.z)) { s.held = null; s.x = ev.x; s.z = ev.z; return out('drop'); }
    if (ev.t === 'place' && s.held) { s.held = null; s.have = 1; if (ev.late) s.late = 1; return out('place'); }
  }
  if (ev.t === 'enter' && q.kind === 'hidden' && s.open) { s.have = 1; return out('enter'); }
  return null;
}
/** Where the carried thing lies now. */
export const itemAt = q => { const o = q.objects.find(b => b.role === 'item'); return q.state.x != null ? { ...o, x: q.state.x, z: q.state.z } : o; };
/** The things of a quest that still want doing, in the order they make sense. hands: what this player holds (light, carry). */
export function objectives(q, hands = null) {
  const s = q.state; if (s.done) return [];
  if (q.kind === 'light' && hands !== q.id) return q.objects.filter(o => o.role === 'source');
  if (q.kind === 'carry' || q.kind === 'return') return [s.held ? q.objects.find(o => o.role === 'place') : itemAt(q)];
  if (q.kind === 'switch' && !s.read && !s.have) return q.objects.filter(o => o.role === 'note');
  if (q.kind === 'hidden' && s.open) return [{ ...q.objects.find(o => o.pocket), x: q.objects.find(o => o.pocket).pocket.x, z: q.objects.find(o => o.pocket).pocket.z, label: 'The hidden room' }];
  return goalsOf(q).filter(o => !s.on[o.i]);
}
/** What is said when it is done. */
export const endOf = q => q.state.late && q.late || q.done;
export const progress = q => [Math.min(q.state.have, q.n), q.n];
/** What the objectives panel says for it now. */
export function line(q, hands = null) {
  const s = q.state, item = q.objects.find(o => o.role === 'item'), place = q.objects.find(o => o.role === 'place');
  if (q.kind === 'wave' && s.wave && !s.done) return `${cap(q.noun)} ${s.wave} of ${q.n}: hold on`;
  if (item && s.held) return promptOf(place);
  if (item && s.found) return `Pick the ${q.carry} up again`;
  if (q.kind === 'hidden' && s.open) return 'Go in';
  if (q.kind === 'light' && hands === q.id) return `Hurry: the ${q.carry} will not last`;
  return q.objective;
}
/** A label inside a sentence: "the cold lamp", "Skorch's fire". */
export const the = s => /^(Skorch|Osric)/.test(s) ? s : (/^(The|Somebody's) /.test(s) ? '' : 'the ') + s[0].toLowerCase() + s.slice(1);
export const promptOf = o => `${o.verb} ${the(o.label)}`;
export const count = q => q.n > 1 ? ` ${progress(q).join('/')}` : '';
export const allDone = inst => !!inst?.quests?.length && inst.quests.every(q => q.state.done);
/** What one job pays one player: about a fourteenth of a level, some gold, and a piece of gear of this level. */
export function rewardOf(inst, charLevel) {
  const level = Math.max(1, Math.min(inst.level, charLevel));
  return { xp: charLevel < MAX_LEVEL ? Math.round(xpToLevel(Math.min(level, MAX_LEVEL - 1)) * 0.07) : 0, gold: 10 + level * 4, level };
}
