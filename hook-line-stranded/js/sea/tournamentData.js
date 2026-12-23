// The five tournaments and the people you have to beat. Balance lives here; tools/tournament-sim.mjs measures it.
//
// format   best3   three heaviest fish, added up        count  number of fish (weight breaks ties)
//          biggest one single heaviest fish             slam   points per species, each species once
//          total   everything you land, added up
// band     what the winning rival ends on. Rival days are rolled with core/catch.js and re-rolled until the leader
//          lands inside the band, so luck decides who and how, and your tackle and ship decide whether it is enough.
// hull     smallest hull (state.data.boat) the committee lets in.
export const HULLS = ['raft', 'deck', 'sloop', 'trawler_own', 'flagship'];
export const HULL_NAMES = { raft: 'any raft', deck: 'a decked boat', sloop: 'a sloop', trawler_own: 'a trawler', flagship: 'a flagship' };

export const TOURNAMENTS = [
  { id: 'flotsam_open', name: 'The Flotsam Open', short: 'Flotsam Open', host: 'castaway', hostName: 'Barnacle Bev', hull: 'raft',
    minutes: 3, fee: 800, prizes: [4500, 1800, 800], format: 'best3', band: [210, 330], pace: 46,
    rivals: ['pip', 'gus', 'marguerite', 'dusty'],
    pitch: 'For anything that floats, by the most generous definition. Three heaviest fish on the scale.',
    open: 'Lines in, you beautiful wrecks! Three heaviest fish. If your boat sinks, you are disqualified and also wet.',
    trophy: 'A tin cup on a plank. It once held somebody\'s teeth.' },
  { id: 'skipjack_scramble', name: 'The Skipjack Scramble', short: 'Skipjack Scramble', host: 'mangrove', hostName: 'Old Thibodeaux', hull: 'raft',
    minutes: 3, fee: 2500, prizes: [12000, 5000, 2500], format: 'count', band: [5, 6], pace: 40,
    rivals: ['pip', 'tomo', 'odile', 'dusty', 'gus'],
    pitch: 'Every fish counts the same. Quick hands beat big dreams. Weight only settles a tie.',
    open: 'Count \'em, don\'t weigh \'em, cher. A sardine and a shark is one apiece. Go!',
    trophy: 'Three silver skipjack that never stop swimming.' },
  { id: 'big_one', name: 'The One That Didn\'t Get Away', short: 'The Big One', host: 'frostfang', hostName: 'Sigrun Halvard', hull: 'deck',
    minutes: 4, fee: 6000, prizes: [32000, 13000, 6000], format: 'biggest', band: [270, 430], pace: 50,
    rivals: ['ingrid', 'marguerite', 'dusty', 'bram', 'gus'],
    pitch: 'One fish. The heaviest one. Bring a photograph or bring the fish; we prefer the fish.',
    open: 'One fish decides it. The scale does not listen to stories. Begin.',
    trophy: 'The hook that landed the biggest fish anyone here will admit to.' },
  { id: 'blue_slam', name: 'The Blue Slam', short: 'Blue Slam', host: 'lantern', hostName: 'Mei Tanabe', hull: 'sloop',
    minutes: 4, fee: 15000, prizes: [80000, 32000, 15000], format: 'slam', band: [10, 13], pace: 40,
    rivals: ['odile', 'tomo', 'ingrid', 'bram', 'marguerite'],
    pitch: 'Points for variety: common 1, uncommon 2, rare 4, legendary 10. Each species scores once.',
    open: 'The same fish twice is worth nothing. Show me the whole ocean tonight.',
    trophy: 'The sea in a glass ball. It is always slightly rough.' },
  { id: 'leviathan_cup', name: 'The Leviathan Cup', short: 'Leviathan Cup', host: 'ember', hostName: 'Captain Rua', hull: 'trawler_own', final: true,
    minutes: 5, fee: 40000, prizes: [400000, 120000, 40000], format: 'total', band: [1050, 1500], pace: 42,
    rivals: ['commodore', 'ingrid', 'odile', 'bram', 'tomo', 'pip'],
    pitch: 'Five minutes. Every kilo counts. The Commodore has won it eleven years running.',
    open: 'This is the big one. Every kilo counts. Fish like you were stranded out here. Lines in!',
    trophy: 'Solid gold. Two handles, because one person should not have to lift it alone.' },
];
export const TOURNAMENT_BY_ID = Object.fromEntries(TOURNAMENTS.map(t => [t.id, t]));

// pace: gap between fish (1 = the tournament's own). hot: how often they find a swirl. lose: how often one gets away.
// style: when their fish come. early, steady, closer (saves it for the end), streaky, gambler (few casts, big bait).
export const RIVALS = {
  pip: { name: 'Pip Okafor', title: 'Eleven years old. Has a permission slip.', color: '#ffd166', boat: 'dinghy', bait: 'sabiki', pace: 0.9, hot: 0.15, lose: 0.12, style: 'streaky', shirt: 0xe0a02c, hat: 0xd8483a,
    big: ['It is bigger than ME!', 'Can I keep it? Mum. MUM.'], small: ['Got one! Got another one!', 'This one is my favourite.'], junk: ['I found a boot! Who lost a boot?'], lost: ['It was THIS big.'],
    lead: ['I am WINNING. Everybody look.'], behind: ['No fair, your boat has a chair.'], win: 'I am telling my whole school.', lose_: 'Good fishing! Can I hold the trophy?' },
  gus: { name: 'Gus Halloran', title: 'Has narrated every cast since 1974', color: '#8ecae6', boat: 'skiff', bait: 'slow_jig', pace: 1.1, hot: 0.2, lose: 0.15, style: 'steady', shirt: 0x3f6d8a, hat: 0xcab68a,
    big: ['Now THAT reminds me of a story.', 'My knees said there was one down there.'], small: ['They all count, son.', 'Seen bigger. Seen smaller. Seen that exact one.'], junk: ['Good boot, that. Resoleable.'], lost: ['Let him go. He looked busy.'],
    lead: ['Well now. Would you look at the board.'], behind: ['Nicely done. Did I tell you about \'81?'], win: 'Slow and steady, and forty years of it.', lose_: 'You fish like I used to say I did.' },
  marguerite: { name: 'Marguerite Vance', title: 'Brings a thermos. Never shares it.', color: '#c8a2ff', boat: 'cruiser', bait: 'rigged_ballyhoo', pace: 1.05, hot: 0.3, lose: 0.1, style: 'early', shirt: 0xe9e4da, hat: 0x5b3f7a,
    big: ['Adequate.', 'One does not shout about it.'], small: ['We shall say nothing of that one.'], junk: ['That is not mine.'], lost: ['The line was at fault.'],
    lead: ['As expected.'], behind: ['Enjoy it. Briefly.'], win: 'The tea was excellent. The rest was routine.', lose_: 'Hm. You may sit at my table.' },
  dusty: { name: 'Dusty Pemberton', title: 'Under investigation in four harbours', color: '#ff8f5a', boat: 'skiff', bait: 'teaser', pace: 1.15, hot: 0.35, lose: 0.2, style: 'closer', shirt: 0xa8442a, hat: 0x2f2a26, cheat: 0.35,
    big: ['Totally natural weight, that. Do not squeeze it.', 'Ate a big lunch, that one.'], small: ['He is all muscle.'], junk: ['Weigh the boot. Weigh it!'], lost: ['Sabotage! I want that written down.'],
    lead: ['No further questions.'], behind: ['Somebody check that scale.'], win: 'No refunds, no inspections.', lose_: 'I demand a recount. Quietly.' },
  tomo: { name: 'Tomo & Jun', title: 'Twins. One rod. Constant argument.', color: '#7ae582', boat: 'dinghy', bait: 'sabiki', pace: 0.82, hot: 0.2, lose: 0.22, style: 'streaky', shirt: 0x2f8a5b, hat: 0xf0efe6,
    big: ['MINE! No, mine! It is OURS!', 'Jun, hold the net. JUN.'], small: ['That is one for me.', 'That is one for ME.'], junk: ['That one is his.'], lost: ['You had ONE job.'],
    lead: ['We are first! I am more first.'], behind: ['This is your fault.'], win: 'We each get a handle.', lose_: 'You only won because there is one of you.' },
  odile: { name: 'Dr. Odile Brandt', title: 'Marine biologist, off the clock', color: '#4dd6c9', boat: 'cruiser', bait: 'glow_squid', pace: 0.95, hot: 0.4, lose: 0.1, style: 'steady', shirt: 0x1f6f78, hat: 0xe8dcc0,
    big: ['Magnificent specimen. Measured, tagged, thanked.', 'That is a fish with a publication record.'], small: ['Juvenile. Lovely colour.'], junk: ['Polyvinyl chloride. Common everywhere, sadly.'], lost: ['A successful escape response!'],
    lead: ['The data are in my favour.'], behind: ['Interesting. What bait is that?'], win: 'I did publish a paper saying I would.', lose_: 'Remarkable. May I take a sample of your luck?' },
  ingrid: { name: 'Ingrid Stormdottir', title: 'Has not spoken since the last thaw', color: '#a9d6ff', boat: 'trawler', bait: 'deep_rig', pace: 1.05, hot: 0.4, lose: 0.05, style: 'gambler', shirt: 0x3b4a5a, hat: 0x20262d,
    big: ['...', 'Good.'], small: ['No.'], junk: ['...boot.'], lost: ['Hm.'],
    lead: ['Yes.'], behind: ['Hm.'], win: 'Cold beer.', lose_: '*nods, once*' },
  bram: { name: 'Bram "Double" Okonkwo', title: 'Bets on every cast. Usually loses the boat.', color: '#ff6b8b', boat: 'skiff', bait: 'teaser', pace: 1.0, hot: 0.45, lose: 0.28, style: 'gambler', shirt: 0xb3274a, hat: 0xf4c84a,
    big: ['JACKPOT! Pay the man!', 'Double or nothing, ocean!'], small: ['Small change. Keep it moving.'], junk: ['House wins that one.'], lost: ['There goes the rent.'],
    lead: ['Never doubted it. Sweating, but never doubted.'], behind: ['I like those odds. I like them a lot.'], win: 'Drinks are on somebody!', lose_: 'I had money on you, actually.' },
  commodore: { name: 'The Commodore', title: 'Eleven Leviathan Cups. No first name.', color: '#ffb43d', boat: 'trawler', bait: 'teaser', pace: 0.78, hot: 0.65, lose: 0.04, style: 'closer', shirt: 0x14213d, hat: 0xf5f3ec,
    big: ['Another. Log it, please.', 'I have thrown back better. Not today, though.'], small: ['Ballast.'], junk: ['Somebody will be demoted for that.'], lost: ['It will remember me.'],
    lead: ['The order of things.'], behind: ['Well. Somebody has been practising.'], win: 'Twelve. Do polish it before next year.', lose_: 'Eleven years I waited for someone to do that. It is your sea now, Captain.' },
};
