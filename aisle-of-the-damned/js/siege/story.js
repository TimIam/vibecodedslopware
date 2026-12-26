// The story of the siege zones and the Understock (docs/SIEGE.md; the prose is in docs/STORY.md). Pure data on top of data.js:
// js/quests.js puts SIEGE_QUESTS on the boards next to W.QUESTS (they are not in that list, which is the way from 1 to 25) and
// SIEGE_NPCS into the lookup W.NPC. siege: true marks every row for the seed generators: the older migrations must not change.
import { DEPTHS, SIEGE_LEVEL, CURRENCY } from './data.js';

// Who stands where. The herald's spot is the portal's in the Middling Wood; everybody else is in metres from [0, 0].
const N = (id, name, role, zone, x, z, outfit, text) => ({ id, name, role, zone, x, z, outfit, text, siege: true });
export const SIEGE_NPCS = [
  { ...N('npc_siege_herald', 'Clerk Marrable', 'goods-in clerk, ten thousand years behind', 'middling_wood', null, null, 11, 'Deliveries, is it? No. You are the other thing. You are staff.'), spot: 'portal' },
  N('npc_siege_brisket', 'Sergeant Brisket', 'field cook, commanding', 'siege_broiler', -10, 3, 37, 'Hats on, sleeves down, and touch nothing that is glowing. That is the whole of basic training.'),
  N('npc_siege_perrin', 'Ember Perrin', 'reader of smoke alarms', 'siege_broiler', 10, 2, 41, 'It is not the alarm that worries me. It is the pauses.'),
  N('npc_siege_marrow', 'Captain Marrow', 'commander of the hedge line', 'siege_greens', -10, 3, 20, 'We lost the hedge on Tuesday. I do not mean it fell. I mean it left.'),
  N('npc_siege_pomfrey', 'Old Pomfrey', 'greengrocer, escaped', 'siege_greens', 10, 2, 68, 'Forty years I told people it was fresh. I never thought it was listening.'),
  N('npc_siege_grole', 'Amity Grole', 'date checker', 'siege_bestby', -10, 3, 58, 'Hold still. No, you are fine. You have ages. Well. You have a while.'),
  N('npc_siege_dunmore', 'Private Dunmore', 'sentry, deceased, still on the rota', 'siege_bestby', 10, 2, 3, 'Halt, who goes there? Sorry. Habit. I was relieved in the spring, but nobody came.'),
  N('npc_siege_rime', 'Captain Nettie Rime', 'leader of the fourth expedition', 'siege_freezer', -10, 3, 72, 'Welcome to the fourth expedition. Do not ask about the numbering.'),
  N('npc_siege_oskar', 'Oskar', 'keeper of the kettle', 'siege_freezer', 10, 2, 69, 'It has been on since we got here. It is not going to boil. But you have to have something to say.'),
  N('npc_siege_merchant', 'Odile, Lost Property', 'takes Lost Lanyards', DEPTHS.id, 17, 812, 36, 'Hand in what you find. I do not ask whose it was. It is generally on the back.'),
  N('npc_siege_abel', 'Night Porter Abel', 'porter, went down, came halfway back', DEPTHS.id, -17, 812, 82, 'I came down for a box of till rolls. What year is it? No. Tell me when you come back up.'),
];

// ---------------------------------------------------------------------------------------------
// The quests: rows of the shape of W.QUESTS, plus siege: true, and ruleset where only one kind of server can do it.
//   K kill  V visit a place (js/siege/zones.js SIEGE_POIS, the Understock's rooms as us_<room>)  B one named monster
//   T talk  S a keep: { siege: [event, keep or 'any', n] }, events in js/quests.js onSiege
// Level 25 gets no XP: the pay is gold, goods for the shelf, and lanyards for Odile. In a line each quest opens when the one
// before it is handed in. Nothing asks for guards or a lord by name: while the server holds the keep there are none to kill.
export const SIEGE_PAY = { visit: 200, talk: 150, kill: 400, champion: 600, boss: 900, keep: 1200, repair: 350, founder: 3000 };
const row = (type, pay, giver, slug, title, objective, text, extra = {}) => ({ type, pay, giver, slug, title, objective, text, extra });
const V = (giver, slug, title, place, text, extra) => row('visit', 'visit', giver, slug, title, { visit: place }, text, extra);
const T = (giver, slug, title, npc, text, extra) => row('talk', 'talk', giver, slug, title, { talk: npc }, text, extra);
const K = (giver, slug, title, mon, n, text, extra) => row('kill', 'kill', giver, slug, title, { kill: [mon, n] }, text, extra);
const B = (giver, slug, title, mon, pay, text, extra) => row('bounty', pay, giver, slug, title, { bounty: mon }, text, extra);
const S = (giver, slug, title, event, keep, n, text, extra) => row('siege', event === 'repaired' ? 'repair' : 'keep', giver, slug, title, { siege: [event, keep, n] }, text, extra);
const tags = n => [CURRENCY.id, n], qid = slug => 'q_siege_' + slug;

const LINES = [
  // ---- the portal, and what it is for
  ['siege_broiler', [
    T('npc_siege_herald', 'goods_in', 'Goods In', 'npc_siege_brisket', 'That is not a gate to hell. That is Goods In. The first shop took its deliveries through it, and all its departments are still on the other side. Still running. Go and see Brisket. Wear something you can sweat in.'),
  ]],
  // ---- the Broiler Peaks: fire
  ['siege_broiler', [
    V('npc_siege_brisket', 'preheat', 'Is It Ready Yet', 'sb_preheat', 'The light at the Preheat says ready. Somebody has to look at the light. We do this every morning, and every morning it says ready, and nobody can tell me for what.'),
    K('npc_siege_brisket', 'line_cooks', 'Table Four', 'sb_charred_cook', 8, 'They are still plating up for table four. There is no table four. There is no table. End the service, and be kind about it, they have been on their feet for four hundred years.'),
    B('npc_siege_brisket', 'smelter', 'Compulsory Overtime', 'sb_overtime_smelter', 'champion', 'It feeds the furnaces that heat the keep. Nobody ever told it to stop, so it is technically our best worker. Tell it to stop.'),
    B('npc_siege_brisket', 'rotisserie', 'It Turned Around', 'sb_rotisserie', 'boss', 'A hundred years on the spit, and one morning it got off. Now it walks, and it is looking for whoever set the timer. Take friends. Take a very large plate.'),
    S('npc_siege_brisket', 'take_broiler', 'Turn It Off at the Wall', 'taken', 'siege_broiler', 1, 'Broiler keeps the ovens lit for a manager who said "back in a minute". He will not hand over the keys to anyone but them. So we are going to take the wall the keys hang on. Stand by the flag when it is ours.', { goods: [['ember_coals', 6], tags(5)] }),
    S('npc_siege_brisket', 'mend_broiler', 'Mind the Gate', 'repaired', 'siege_broiler', 3, 'We broke that gate getting in. Now it is our gate, and I find I have opinions about people who break gates. Hammer, nails, gold. Go on.', { goods: [['dragon_pepper', 3]] }),
  ], [
    V('npc_siege_perrin', 'smoke_alarm', 'Somebody Was Sent', 'sb_smoke_alarm', 'It has chirped every forty seconds since the founding. They sent a man up with a battery. That was my grandfather\'s grandfather. See if he needs anything.'),
    K('npc_siege_perrin', 'grease_imps', 'Never Water', 'sb_grease_imp', 8, 'They live in the Grease Trap and they long for somebody to throw a bucket over them. Do not. It is all they want. It is all they have ever wanted.'),
    B('npc_siege_perrin', 'flue_mother', 'Swept', 'sb_flue_mother', 'champion', 'I read smoke. It tells me who is cooking and who is cooked. Lately it only tells me about her. Sweep the flue. Start at the end with the legs.', { goods: [['crater_glass', 2]] }),
  ]],
  // ---- the Produce Reaches: green
  ['siege_greens', [
    V('npc_siege_marrow', 'scales', 'Please Place It on the Scales', 'sg_scales', 'Everybody going up to the Hold gets weighed at the Hanging Scales. I want to know what they are weighing us for. Go and be a normal weight.'),
    K('npc_siege_marrow', 'moving_hedge', 'The Hedge Line', 'sg_moving_hedge', 8, 'I command the hedge line. On Tuesday the hedge line advanced, without orders, in the other direction, and took two of my men in with it. Prune it.'),
    B('npc_siege_marrow', 'thornfather', 'Root and Branch', 'sg_thornfather', 'champion', 'The hedges take after him. He has a hedgerow in every parish and has never once paid for a trellis. Bring shears. Bring somebody else with shears.'),
    B('npc_siege_marrow', 'nobody_ordered', 'Unclaimed Delivery', 'sg_nobody_ordered', 'boss', 'It came up on the slip and nobody would admit to it. So it was left in a field, and it was hurt by that, and it grew. We have no idea what it is. It is some sort of marrow. No relation.'),
    S('npc_siege_marrow', 'take_greens', 'Pick Your Own', 'taken', 'siege_greens', 1, 'The Grand Greengrocer has kept this department perfect for an inspection. Ten thousand years, everything at its best, nothing allowed to end. Go in and be the inspection. Stand by the flag when it is ours.', { goods: [['truffles', 5], tags(5)] }),
    S('npc_siege_marrow', 'mend_greens', 'It Will Not Grow Back', 'repaired', 'siege_greens', 3, 'Every other thing here grows back overnight. The gate, no. Naturally. The gate is the one thing in the Reaches that stays dead. Get some planks on it.', { goods: [['woodland_honey', 5]] }),
  ], [
    V('npc_siege_pomfrey', 'heirloom', 'In the Family', 'sg_heirloom', 'I worked at Heirloom Farm. Lovely tomatoes, very old family. I was only ever introduced as "the help" and I did wonder by whom. Look in. Do not take a job.'),
    K('npc_siege_pomfrey', 'prize_marrow', 'First Prize', 'sg_prize_marrow', 8, 'I grew the first of them. For a show. I talked to it every evening, that is what you do. I only wish I had talked about something else.'),
    B('npc_siege_pomfrey', 'best_in_show', 'Rosettes', 'sg_best_in_show', 'champion', 'Forty shows, forty rosettes, no other entrants. There were other entrants at the start. I judged one year. I gave it full marks and I ran.', { goods: [['mushroom_caps', 6]] }),
  ]],
  // ---- the Best-Before Barrens: the dead
  ['siege_bestby', [
    V('npc_siege_grole', 'mould_line', 'Further Back Each Morning', 'sx_mould_line', 'I survey the Mould Line daily. Yesterday I did it from the tent. Go and put your toe on it and tell me which side of the tent you are on.'),
    K('npc_siege_grole', 'dateless', 'No Date Visible', 'bb_dateless_dead', 8, 'No label, no date. I cannot sell them, I cannot bin them, and they will not stop following me about asking which. Settle it for them.'),
    B('npc_siege_grole', 'registrar', 'Next of Kin', 'bb_registrar', 'champion', 'The Registrar writes the dates on. Not reads them. Writes them. I saw my own name in that book this morning, and the ink was wet. Get the pen.'),
    B('npc_siege_grole', 'bulk_bones', 'Sold Loose', 'bb_bulk_bones', 'boss', 'Bones, assorted, by the scoop. Somebody left the lid off the bulk bin and they have settled into a shape. I do not care for the shape. Return it to being a quantity.'),
    S('npc_siege_grole', 'take_bestby', 'Past Its Date', 'taken', 'siege_bestby', 1, 'The Baroness kept back one good dinner for the manager. She has been keeping it warm ever since, and she will not let anyone clear the table. Clear the table. Stand by the flag when it is ours.', { goods: [['bone_meal', 8], tags(5)] }),
    S('npc_siege_grole', 'mend_bestby', 'Gates Do Expire', 'repaired', 'siege_bestby', 3, 'I have looked at the gate. I give it an afternoon. You can change that. It is the only date in this whole country anybody can change, so I should like to see it done.', { goods: [['ecto_soda', 4]] }),
  ], [
    V('npc_siege_dunmore', 'night_shift', 'My Relief', 'sx_night_shift', 'My relief comes from the Last Night Shift. He is a hundred and six years late. I do not like to make a fuss. Could you see if he has set off?'),
    K('npc_siege_dunmore', 'stale_ghouls', 'Halt, Who Goes There', 'bb_stale_ghoul', 8, 'I say halt and they do not. I say friend or foe and they say "yes". There is nothing in the drill for that. I have looked, I have had time.'),
    B('npc_siege_dunmore', 'last_delivery', 'Sorry We Missed You', 'bb_last_delivery', 'champion', 'He is my relief. I found the card on the gate. He came, I was at my post, and he took the wrong one for me. He has been delivering ever since. Let him stop. Then I will see about me.', { goods: [['grey_lint', 6]] }),
  ]],
  // ---- the Endless Freezer: frost
  ['siege_freezer', [
    V('npc_siege_rime', 'aisle_end', 'The Far End', 'sf_aisle_end', 'The first expedition planted a marker at the end of the aisle. The second planted one a mile past it. Go and stand at ours, and please do not look past it. It is bad for morale.'),
    K('npc_siege_rime', 'expedition', 'Expeditions One to Three', 'ef_expedition', 8, 'They are still going. That is the trouble with my people, nobody ever turned round. Stop them. Tell them they got there. I have written it down as if they did.'),
    B('npc_siege_rime', 'compressor', 'The Hum', 'ef_compressor', 'champion', 'That hum. You stopped hearing it an hour ago. It keeps the whole aisle at eighteen below. Break it, and it will be up again by Thursday, but we shall have had Wednesday.'),
    B('npc_siege_rime', 'glacier', 'Moving at Last', 'ef_glacier_grudge', 'boss', 'Glaciers forget. It is what makes them bearable. This one remembers the first expedition by name, and it has been coming after them ever since, at a yard a year. Lately it runs.'),
    S('npc_siege_rime', 'take_freezer', 'Keep This Door Closed', 'taken', 'siege_freezer', 1, 'Count Coldcut froze the lot so that it would all be just as the manager left it. Staff too. He did ask them. They said "for how long", and he said "five minutes". Stand by the flag when it is ours.', { goods: [['ice_cubes', 6], tags(5)] }),
    S('npc_siege_rime', 'mend_freezer', 'You Are Letting It Out', 'repaired', 'siege_freezer', 3, 'All my life I have been told to shut that door. Now I hold a citadel with a hole in the front, and I hear myself saying it. Shut the door. Nail it.', { goods: [['frost_cream', 4]] }),
  ], [
    V('npc_siege_oskar', 'glass_door', 'Palm Prints', 'sf_glass_door', 'There are hands on the inside of the Glass Door. I go up on Sundays and put mine against one. It is a cold thing to do, but it is Sunday. Would you go? My knee.'),
    K('npc_siege_oskar', 'frozen_pickers', 'Order Still Open', 'ef_frozen_picker', 8, 'They froze halfway through an order, with the basket on the arm. Now they reach for anything warm. I am the only thing here with a kettle.'),
    B('npc_siege_oskar', 'hoarfrost', 'Company for Tea', 'ef_lady_hoarfrost', 'champion', 'She has beautiful manners. She sent a card. It said I would keep. I have thought about that all week, and I do not believe she means it kindly.', { goods: [['fae_gossamer', 3]] }),
  ]],
  // ---- all four, and the way down (from the herald; opens when you have had a hand in every keep)
  [DEPTHS.id, [
    S('npc_siege_herald', 'four_signatures', 'Four Signatures', 'repaired', 'any', 4, 'Four departments, four signatures, and the floor opens. That is the rule: the stockroom unlocks when the whole shop answers to one side. So keep the doors on. If one falls, take it back.', { prereqs: ['take_broiler', 'take_greens', 'take_bestby', 'take_freezer'], zone: 'siege_broiler' }),
    T('npc_siege_herald', 'way_down', 'Staff Only', 'npc_siege_abel', 'The first shop had no name, because there was only the one. On its first night the Founder went down to do the closing count. The day cannot end until the count is in. It is not in. Ask Abel. He saw the light on.', { goods: [tags(3)] }),
  ]],
  // ---- down through the wings
  [DEPTHS.id, [
    K('npc_siege_abel', 'night_loaders', 'Where It All Went', 'ud_night_loader', 10, 'Shrinkage. You wrote it off upstairs, a sack here, a lantern there. Nobody asked where to. Here. It is all here. They unload it all night. Thin them out, and mind your back.', { prereqs: ['way_down'] }),
    B('npc_siege_abel', 'goods_inward', 'Received in Good Order', 'ud_boss_inward', 'boss', 'It signs for everything that goes missing. I handed it a box of till rolls and it signed for the box, the rolls and my left boot. It has my mate Colin on a docket. Close the ledger on it.'),
    V('npc_siege_abel', 'skylight', 'Daylight, Four Floors Down', 'us_skylight', 'There is a sun in the ceiling. The Founder had it put in, so that nobody down here would notice how late it was. Go and stand in it for a moment. It is very good. That is what is wrong with it.'),
    B('npc_siege_abel', 'saint', 'Lights Out, Please', 'ud_boss_fluorescent', 'boss', 'The Saint keeps it noon. If it is noon then nobody is late, and if nobody is late then nobody has to go home. I had a home. Put the light out.'),
    B('npc_siege_abel', 'underfloor', 'Under the Lino', 'ud_boss_underfloor', 'boss', 'Everything that was spilled went down, and she was there with her mouth open. She calls everyone "dear". She called Colin "dear". Left at the Skylight, and breathe through a sleeve.'),
    B('npc_siege_abel', 'hungry_gap', 'Mind the Gap', 'ud_boss_gap', 'boss', 'You drop a coin behind a shelf, you reach, there is no coin and there is no wall. That is not a gap. That is this one. It is where the stars go in. Right at the Skylight and keep on until there is no floor.'),
    B('npc_siege_abel', 'keeper_returns', 'Proof of Purchase', 'ud_boss_returns', 'boss', 'Everyone who died in service was sent back here, and the Keeper will not release them without a receipt. Nobody keeps the receipt for a person. That is what I would like you to tell him.'),
    V('npc_siege_abel', 'reception', 'Somebody Will Be With You', 'us_reception', 'Past the stars and past the bones there is a carpet. That is Head Office. I got as far as Reception. They said to take a seat, and I saw who was in the seats. You go. Do not sit.'),
    B('npc_siege_abel', 'board', 'Any Other Business', 'uo_boss_board', 'boss', 'The Board was set up to decide when to disturb the Founder. They have met every day since. They are quite close to a date for the first discussion. Bring the meeting to an end.'),
    B('npc_siege_abel', 'founder', 'The Closing Count', 'uo_end_founder', 'founder', 'It is always one short. I heard it through the door, all night: the whole world counted, every nail, and one short, and start again. Go in. I think I know what was left out. I think you will see it too.', { goods: [tags(15), ['golden_coupon', 2]] }),
    T('npc_siege_abel', 'day_two', 'Day Two', 'npc_siege_herald', '"Founder, one." That was all. It balances. Take the sheet up to Marrable, he has waited ten thousand years to file it. I shall get my box of till rolls. Then I think I will go up and see what the weather is doing.', { goods: [tags(5)] }),
  ], [
    V('npc_siege_merchant', 'loose_items', 'Loose Items', 'us_ossuary', 'I am missing a drawer. It will be in the Bone Stacks, everything loose ends up there. Put your head round the door and tell me how many it has got to. I am not asking you to touch the drawer.', { prereqs: ['goods_inward'] }),
    K('npc_siege_merchant', 'elsewhere', 'Not From Here', 'ud_elsewhere_shopper', 8, 'They come in off the stars and they shop. They pay in light. I cannot give change for light. Three of them have asked me what I cost. Discourage them.'),
    B('npc_siege_merchant', 'librarian', 'Overdue', 'ud_librarian', 'champion', 'She has a card for every lanyard on my wall. She would like them back. I have looked at the fine, and I have looked at you, and you are cheaper.', { goods: [tags(8)] }),
  ]],
];

// Again tomorrow, and the day after. The warband one is for PvE servers: on the others the warbands are other people.
const DAILIES = [
  ['siege_broiler', B('npc_siege_perrin', 'daily_forge_wyrm', 'Daily: Self-Cleaning', 'sb_forge_wyrm', 'boss', 'Once a day the mountain cleans itself, at nine hundred degrees, with wings. Nobody can find the button. Hit it until something clicks.', { goods: [tags(3), ['ember_coals', 3]] })],
  ['siege_greens', B('npc_siege_pomfrey', 'daily_aphid', 'Daily: Greenfly', 'sg_aphid_prime', 'boss', 'I used to do it with soapy water and a cloth. I tried that. It drank the bucket. It may still be soapy, so mind your grip.', { goods: [tags(3), ['truffles', 2]] })],
  ['siege_bestby', B('npc_siege_dunmore', 'daily_rook', 'Daily: Final Reduction', 'bb_final_rook', 'boss', 'It lands on the wall at dusk and says a number, and the number is always lower. I do not know what of. I would rather not hear it get to nought.', { goods: [tags(3), ['bone_meal', 4]] })],
  ['siege_freezer', B('npc_siege_oskar', 'daily_yeti', 'Daily: Bigger Than That', 'ef_bigger_yeti', 'boss', 'You will meet a yeti, and you will think, that must be the one. It is not. When you meet the one, you will know. It will be standing behind the one you thought it was.', { goods: [tags(3), ['frost_cream', 2]] })],
  ['siege_broiler', S('npc_siege_herald', 'daily_warband', 'Daily: No Cold Callers', 'raidWon', 'any', 1, 'Warbands. They say they represent the previous management. There is a form for that and none of them has it. See one off, any keep you like. The bell will tell you which.', { goods: [tags(5)], ruleset: 'pve', prereqs: ['goods_in'] })],
  [DEPTHS.id, K('npc_siege_merchant', 'daily_middle', 'Daily: Restructuring', 'uo_middle_manager', 12, 'They send a memo every morning to say that my counter does not exist. I like to send something back. You will do nicely.', { goods: [tags(8)], prereqs: ['reception'] })],
];

export const SIEGE_QUESTS = [];
const push = (zone, q, prereqs, daily) => SIEGE_QUESTS.push({
  id: qid(q.slug), title: q.title, zone: q.extra.zone || zone, giver: q.giver, type: q.type, level: SIEGE_LEVEL, objective: q.objective, text: q.text,
  repeatable: !!daily, daily: !!daily, minLevel: SIEGE_LEVEL, prereqs, siege: true, ...(q.extra.ruleset ? { ruleset: q.extra.ruleset } : {}),
  rewards: { gold: SIEGE_PAY[q.pay], goods: q.extra.goods || [], xpPct: 0 },
});
for (const [zone, ...chains] of LINES) for (const chain of chains) chain.forEach((q, i) => push(zone, q, [...(i ? [qid(chain[i - 1].slug)] : []), ...(q.extra.prereqs || []).map(qid)]));
for (const [zone, q] of DAILIES) push(zone, q, (q.extra.prereqs || []).map(qid), true);

// The names of the Understock's rooms that quests send you to (js/siege/depths.js; js/quests.js needs them before anybody has
// built the place, and the test keeps the two alike).
export const DEPTHS_PLACES = { us_skylight: 'The Skylight', us_ossuary: 'Loose Items', us_reception: 'Reception' };

// ---------------------------------------------------------------------------------------------
// Pages, in the shape of G.popup. Shown once for each character: a zone's id or 'wing_' + a wing's id on first entering it, and
// portal (first time through), first_capture, first_loss, depths_open, founder_falls.
const page = (title, text) => ({ title, text, kind: 'story' });
export const SIEGE_LORE = {
  portal: page('The Mouth of Receiving', 'Every shop in the world is a branch. You did not know that, and neither did the shops.\n\nThere was one before them. It took its deliveries through this door. On the first night the Founder hung up an apron, said "back in five minutes", and went downstairs to do the closing count. The departments were told to stay open until then.\n\nNobody has told them anything since.'),
  siege_broiler: page('The Broiler Peaks', 'Hot Food. The ovens were lit for the first customers, and nobody had the authority to turn them off, so the kitchen boiled over and became a country.\n\nLord Broiler keeps the Flashpoint at serving temperature. There is a plate on the pass with a lid on it. The ticket says MANAGER.'),
  siege_greens: page('The Produce Reaches', 'Fruit and Vegetables. "Keep it fresh," the Founder said, on the way to the stairs, and the Grand Greengrocer did.\n\nNothing here has been allowed to wilt for ten thousand years. You would think that was kind. Look at how the trees are standing.'),
  siege_bestby: page('The Best-Before Barrens', 'Where stock went when its day was over, to wait for somebody to sign it off. Only a manager can sign.\n\nSo nothing has been let go. It lies in rows, with its little yellow stickers, and the Baroness walks up and down telling it that it will not be long now.'),
  siege_freezer: page('The Endless Freezer', 'Count Coldcut had the simplest idea of the four. If nothing moves, then nothing has changed, and if nothing has changed, then it is still the first night and nobody is late.\n\nHe began with the peas. He finished with the staff. The aisle is as long as the wait has been. It gets longer.'),
  first_capture: page('Under New Management', 'The flag goes up. Somewhere underneath you a bell rings, once, the way it does when a till is opened.\n\nThe lord did not curse you. The lord looked at your apron, and then at the stairs, and said, "Did they send you?" You did not know what to say to that.\n\nThree more departments, or however many it is by tonight. And then the floor.'),
  first_loss: page('Previous Management', 'The flag is down and the old one is back. The ovens, or the hedges, or whatever it was, have gone back to how they were. They have had a great deal of practice.\n\nIt is not personal. A department left to itself goes on waiting. That is all it knows how to do.\n\nYou know where the gate is. You know what it is made of. You have paid for most of it.'),
  depths_open: page('The Floor Opens', 'Four keeps, four flags, one side. For the first time since the first night the whole shop answers to somebody, and the stockroom door does what it was built to do.\n\nIt unlocks.\n\nThe air that comes up smells of cardboard and lamp oil. Every sack that emptied overnight, every lantern that went out, everything you ever wrote off as shrinkage: it had to go somewhere. There are stairs, and a light on at the bottom.'),
  wing_dock: page('The Loading Dock', 'Shrinkage was never theft. It was a transfer. Down here somebody has been receiving it, box by box, for ten thousand years, so that it could be counted.\n\nThere is a crate with your shop\'s name on it. It is quite a large crate.'),
  wing_sun: page('The Skylight', 'A noon that somebody ordered from a catalogue. It has a hum in it, and a hymn, and under the hymn a voice asking for a supervisor to come to till one.\n\nNo one has gone home from here. It has never been time.'),
  wing_fungal: page('The Damp Section', 'Reported, noted, and left for the morning. The morning did not come, and the damp did.\n\nIt is the only department that has been happy. That should tell you something, but it is best not to stand still while you work out what.'),
  wing_astral: page('The Astral Aisle', 'When the count came out one short, the Founder thought that perhaps the shop was not all of it. So the sky was brought in, to be counted too.\n\nIt is all here, on hooks. Somebody has gone along the constellations with a pencil. BACK IN 5 MINUTES has a small tick next to it, and a question mark.'),
  wing_bone: page('The Bone Stacks', 'The staff came down in ones and twos to see what was keeping the Founder. They were kept too. When they were finished they were filed.\n\nEvery one has a lanyard. The names have worn off most of them. Odile says a name is not the kind of thing that is lost, only put down somewhere.'),
  wing_office: page('Head Office', 'There is a carpet. It is worse than the bones.\n\nThe Night Manager upstairs has waited ten thousand years for somebody to come and say that he may lock up. The word would have to come from here. You can hear it now, through a great many doors: a pencil, and a tired voice, saying numbers.'),
  founder_falls: page('The Closing Count', 'The pencil rolls off the desk. The Founder does not get up. "One short," the Founder says. "It is always one short. I have counted everything."\n\nYou look at the sheet. Every nail. Every star. The beast, one. You take the pencil and write a line at the bottom: Founder, one.\n\nIt balances.\n\nA long breath. "What time is it?" Late, you say. Ten thousand years late. "And the shop?" Still open. The Founder thinks about that, and laughs, and it is not a bad laugh. "Then who has been on the till?"\n\nEverybody. You tell the Founder it was everybody.\n\nThe count begins again tomorrow, because there will have been a tomorrow, and people will have bought things. It is a habit. But it comes out now. And the light is off by ten.'),
};
