// The album, in order: songs are stages, and the story between them is told in Tecmo-style
// cinema scenes. All dialogue here is written for the game. It retells the record's rock-opera
// story (a kid from the suburbs runs away to the city, falls in with a reckless alter ego called
// St. Jimmy, falls for a rebel girl, loses both and comes home) without quoting its lyrics.

export const CINES = {
  open: {
    card: 'ACT ONE', title: 'Jingletown, USA', song: 'title',
    shots: [
      { bg: 'suburb', speaker: '', lines: ['Jingletown, USA. Population: nobody is counting.'] },
      { bg: 'suburb', speaker: '', lines: ['Every house on the block has the same lawn, the same car, and the same television, tuned to the same channel.'] },
      { bg: 'tv', o: { show: 'news' }, speaker: 'TV', col: '#bdeefa', lines: ['GOOD EVENING. HERE IS WHAT TO BE AFRAID OF TONIGHT.', 'STAY INSIDE. STAY TUNED. EVERYTHING IS FINE. BE VERY AFRAID.'] },
      { bg: 'living', who: 'dad', side: 'R', lines: ['Turn that racket down! Some of us are trying to watch the news.'] },
      { bg: 'bedroom', who: 'jesus', lines: ['It is always the news. It is never new.', 'Somebody has to unplug this whole town.'] },
      { bg: 'tv', o: { show: 'ad' }, fx: 'flash', speaker: '', lines: ['Down the street, the electronics store has a whole wall of TVs in the window. All of them yelling.'] },
    ],
  },
  meet: {
    song: 'jos1',
    shots: [
      { bg: 'minimart', speaker: '', lines: ['Meet the Jesus of Suburbia. Raised on cartoons, soda pop and the six o\'clock news.'] },
      { bg: 'minimart', who: 'clerk', side: 'R', lines: ['You again. It is three in the morning, kid. Buy something or go home.'] },
      { bg: 'minimart', who: 'jesus', lines: ['Home is the problem.'] },
      { bg: 'speed', who: 'jesus', o: { cols: ['#0a090e', '#1b5a6a', '#4cc6e0', '#bdeefa'], line: '#f3ead6', cx: 60 }, lines: ['Tonight I find out what I am. Even if it takes all five tries.'] },
    ],
  },
  leave: {
    song: 'holiday',
    shots: [
      { bg: 'bus', speaker: '', lines: ['He left a note on the fridge, under a magnet shaped like a flag.', 'One-way ticket. Next stop: the city.'] },
      { bg: 'city', o: { parade: true }, fx: 'flash', speaker: '', lines: ['He got off the bus into the middle of a parade.'] },
      { bg: 'city', o: { parade: true }, speaker: 'LOUDSPEAKER', col: '#e1222b', lines: ['CELEBRATE! THE WAR IS GOING GREAT! PLEASE ENJOY YOUR HOLIDAY!', 'REMEMBER: ASKING QUESTIONS IS UNPATRIOTIC.'] },
      { bg: 'city', o: { parade: true }, who: 'jesus', lines: ['A holiday for what, exactly?', 'Good thing I brought a skateboard and a spray can.'] },
    ],
  },
  alone: {
    song: 'boulevard',
    shots: [
      { bg: 'city', o: { empty: true }, speaker: '', lines: ['The parade went home. The city did not notice him at all.'] },
      { bg: 'boulevard', speaker: '', lines: ['Two in the morning on the main drag. Not another soul for miles.'] },
      { eyes: true, who: 'jesus', lines: ['Nobody out here but me and the streetlights. They are not much for conversation.'] },
      { bg: 'boulevard', o: { still: true }, speaker: '', lines: ['Keep to the line down the middle of the road, and keep walking.'] },
    ],
  },
  roof: {
    song: 'waiting',
    shots: [
      { bg: 'rooftop', o: { jesus: true }, speaker: '', lines: ['Up on a roof downtown: a whole city of lit windows.', 'Somebody behind every one of them, waiting for something.'] },
      { bg: 'rooftop', who: 'jesus', lines: ['Waiting for what, though?'] },
      { bg: 'rooftop', who: 'jesus', lines: ['Maybe if I send out a message, somebody out there waits back.', 'He folds the bus ticket into a paper airplane.'] },
    ],
  },
  jimmy: {
    song: 'jimmy',
    shots: [
      { bg: 'rooftop', o: { plane: true, jesus: true }, speaker: '???', col: '#f2803a', lines: ['Nice throw, kid. Nobody is going to read it.'] },
      { bg: 'speed', who: 'jimmy', side: 'R', fx: 'flash', o: { cols: ['#0a090e', '#760c14', '#e1222b', '#f2803a'], cx: 180 }, lines: ['Name is Jimmy. Saint Jimmy.', 'I am what happens to this city after midnight.'] },
      { bg: 'rooftop', o: { jimmy: true, jesus: true }, who: 'jimmy', side: 'R', lines: ['You want to feel something? There is a show in a basement on Fourth Street. Keep up.'] },
      { bg: 'club', o: { jimmy: true }, fx: 'shake', speaker: '', lines: ['The basement shakes. Nobody down here has a name, and nobody needs one.', 'Last one standing in the pit gets to stay.'] },
    ],
  },
  numb: {
    song: 'novacaine',
    shots: [
      { bg: 'bedroom', o: { city: true }, speaker: '', lines: ['Weeks go by. Same jacket. A different floor to sleep on every night.'] },
      { bg: 'bedroom', o: { city: true }, who: 'jimmy', side: 'R', lines: ['Hurts, doesn\'t it? Everything. All the time.'] },
      { bg: 'bedroom', o: { city: true }, who: 'jesus', lines: ['I just want it to stop. I want to feel nothing for a while.'] },
      { eyes: true, who: 'jimmy', lines: ['Then keep your heart out of the way of everything. Don\'t let a single thing touch it.'] },
    ],
  },
  rebel: {
    song: 'rebel',
    shots: [
      { bg: 'alley', speaker: '', lines: ['And then, on a wall off Avenue B: a girl with a spray can.'] },
      { bg: 'alley', o: { whats: true }, who: 'whats', side: 'R', lines: ['Are you a cop? You look too sad to be a cop.'] },
      { bg: 'alley', o: { whats: true }, who: 'jesus', lines: ['I am... nobody, really. Who are you?'] },
      { bg: 'alley', o: { whats: true, tag: true }, who: 'whats', side: 'R', lines: ['Doesn\'t matter. Watch the corners. If anybody comes, you tell me.'] },
    ],
  },
  date: {
    song: 'girl',
    shots: [
      { bg: 'arcade', speaker: '', lines: ['The boardwalk arcade, two in the morning. Half the lights are broken. Neither of them minds.'] },
      { bg: 'arcade', who: 'whats', side: 'R', lines: ['Bet you can\'t win me the ugly one. The bear with the crooked eye.'] },
      { bg: 'arcade', who: 'jesus', lines: ['That is the only one worth winning.'] },
    ],
  },
  letter: {
    song: 'letterbomb',
    shots: [
      { bg: 'bedroom', o: { city: true, empty: true }, speaker: '', lines: ['One morning, her side of the mattress was cold.'] },
      { bg: 'letter', o: { fuse: true }, speaker: '', lines: ['She left a letter on the pillow. It went off like a bomb.'] },
      { bg: 'bedroom', o: { city: true, empty: true }, who: 'jimmy', side: 'R', lines: ['Don\'t read it. Burn it. It\'s only paper.'] },
      { eyes: true, who: 'jesus', fx: 'flash', lines: ['It is in pieces all over the floor. I have to put it back together.'] },
    ],
  },
  september: {
    song: 'september',
    shots: [
      { bg: 'letter', o: { open: true }, speaker: 'WHATSERNAME', col: '#ff8fae', lines: ['Jimmy was never real. He was you, the whole time. I can\'t stay and watch you disappear into him.'] },
      { bg: 'tree', speaker: '', lines: ['Summer burned out. Jimmy went quiet. The leaves started coming down.'] },
      { bg: 'tree', who: 'jesus', lines: ['When I was a kid I used to catch them before they hit the ground. One for every good day.'] },
      { bg: 'tree', who: 'jesus', lines: ['Let me catch a few more before it rains.'] },
    ],
  },
  homeward: {
    card: 'ACT TWO', title: 'Homecoming', song: 'home1',
    shots: [
      { bg: 'city', o: { empty: true }, speaker: '', lines: ['Autumn. The city got cold, and the rent got colder.'] },
      { bg: 'speed', who: 'jimmy', side: 'R', fx: 'shake', o: { cols: ['#0a090e', '#760c14', '#e1222b', '#f2803a'], cx: 180 }, lines: ['You are not going anywhere. You are nothing without me.'] },
      { bg: 'grad', who: 'jesus', o: { cols: ['#0a090e', '#16141d', '#1b5a6a'] }, lines: ['I was somebody before you showed up. I am going home.'] },
    ],
  },
  home: {
    song: 'whatsername',
    shots: [
      { bg: 'suburb', o: { dawn: true }, speaker: '', lines: ['The long road ran out at the edge of town. Jingletown looked smaller than he remembered.'] },
      { bg: 'suburb', o: { dawn: true }, who: 'mom', side: 'R', lines: ['You\'re home! Look how thin you are. Sit down, sit down, I\'ll make you something.'] },
      { bg: 'photo', speaker: '', lines: ['In his old room, a photo fell out of his jacket. Her, grinning, paint all over her hands.'] },
      { bg: 'photo', o: { fade: true }, who: 'jesus', lines: ['What was her name? I swear I used to know it.', 'Some nights I look for her face in every crowd.'] },
    ],
  },
  end: {
    song: 'ending',
    shots: [
      { bg: 'suburb', o: { dawn: true }, speaker: '', lines: ['He never did remember her name.'] },
      { bg: 'suburb', o: { dawn: true }, speaker: '', lines: ['He remembered everything else.'] },
      { bg: 'rooftop', o: { dawn: true, plane: true }, who: 'jesus', lines: ['Wherever you are, I hope you are still making a mess of somebody\'s walls.'] },
    ],
  },
};

// The running order. Each entry is a cinema or a stage (stage ids are in stages/index.js).
export const SEQ = [
  { cine: 'open' }, { stage: 'idiot' },
  { cine: 'meet' }, { stage: 'jos' },
  { cine: 'leave' }, { stage: 'holiday' },
  { cine: 'alone' }, { stage: 'boulevard' },
  { cine: 'roof' }, { stage: 'waiting' },
  { cine: 'jimmy' }, { stage: 'jimmy' },
  { cine: 'numb' }, { stage: 'novacaine' },
  { cine: 'rebel' }, { stage: 'rebel' },
  { cine: 'date' }, { stage: 'girl' },
  { cine: 'letter' }, { stage: 'letterbomb' },
  { cine: 'september' }, { stage: 'september' },
  { cine: 'homeward' }, { stage: 'homecoming' },
  { cine: 'home' }, { stage: 'whatsername' },
  { cine: 'end' }, { credits: true },
];
