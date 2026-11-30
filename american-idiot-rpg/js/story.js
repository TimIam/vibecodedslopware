// The story, in order. Chapters are field scenes (world.js); stages are the album's tracks.
// All dialogue here is written for the game. It retells the record's story (a bored suburban
// kid runs off to the city, falls in with a reckless saint and a rebel girl, loses both, and
// comes home) without quoting any of its lyrics.
import * as PARTY from './party.js';

const say = (who, s) => ['say', who, s];
const nar = s => ['say', '', s];

export const CHAPTERS = {
  // --------------------------------------------------------------- home, early evening
  c1: {
    map: 'home', at: [16, 8], face: 'up', tint: 'dusk', music: 'suburb', place: 'HOME, JINGLETOWN',
    objective: 'Turn off the TV.',
    intro: [
      ['title', 'JINGLETOWN, USA', 'Somewhere off the interstate', 3.2],
      nar('Nothing has happened in Jingletown since they opened the STOP-N-GULP.'),
      nar('At the end of the last cul-de-sac lives a kid the neighbors call the Jesus of Suburbia.'),
      nar('Mostly behind his back.'),
      say('jesus', 'The TV has been on since breakfast. Nobody is watching it. It is watching me.'),
    ],
    npcs: [
      { id: 'mom', ch: 'mom', at: [3, 9], dir: 'right', wander: 1, talk: ['Dinner is in the microwave, hon. Press the button that says POPCORN, it works for everything.', 'Did you do your homework? Did you do ANY work?', 'Turn that TV down. Or up. Whatever makes it stop.'] },
    ],
    events: [
      { id: 'liner', kind: 'chest', at: [6, 2], item: 'liner', after: ['Black, smudged and slightly expired. Perfect.'] },
      { id: 'soda1', kind: 'chest', at: [5, 8], item: 'soda', after: ['Warm. Flat. Yours.'] },
      { kind: 'sign', at: [3, 1], lines: ['A poster for a band that broke up before you were born. Still the best band.'] },
      { kind: 'sign', at: [1, 5], lines: ['Your four-track recorder. Three of the tracks still work.'] },
      { kind: 'sign', at: [5, 5], lines: ['Comics, a dictionary, a self-help book called WHO MOVED MY SODA.'] },
      { kind: 'sign', at: [5, 7], lines: ['The fridge: ketchup, soda, and a casserole older than you.'] },
      { kind: 'sign', at: [11, 1], lines: ['The streetlights flick on, all at once, same as every night.'] },
      { kind: 'sign', at: [14, 1], lines: ['Across the street the neighbors are watching the same channel. You can see it flicker through their blinds.'] },
      { kind: 'touch', at: [13, 11], once: false, lines: ['Not yet. Something in the living room is still yelling at you.'] },
    ],
    goal: {
      at: [13, 2], label: 'THE TV',
      pre: [
        nar('Click. Nothing. You press the power button again. The TV turns itself back on.'),
        nar('BREAKING NEWS: EVERYTHING IS FINE. EVERYTHING IS FINE. EVERYTHING IS'),
        say('jesus', 'Okay. That is it.'),
      ],
    },
  },

  // --------------------------------------------------------------- home, that night
  c2: {
    map: 'home', at: [13, 4], face: 'down', tint: 'night', music: 'night', place: 'HOME, 2:14 AM',
    objective: 'Decide.',
    intro: [
      nar('The TV is finally dark. Its plug is in your back pocket.'),
      say('jesus', 'Mom fell asleep on the couch again.'),
      say('jesus', 'I could leave. Tonight. Nobody would notice until Tuesday.'),
    ],
    npcs: [
      { id: 'mom', ch: 'mom', at: [13, 6], dir: 'down', pose: 'lie', still: true, talk: ['Zzz... five more minutes...', 'Zzz... did you eat...', 'Zzz.'] },
    ],
    events: [
      { kind: 'sign', at: [11, 1], lines: ['Every window on the street is dark except yours.'] },
      { kind: 'touch', at: [13, 11], once: false, lines: ['Not empty-handed. Your stuff is in your room.'] },
    ],
    goal: {
      at: [1, 3], label: 'YOUR BED',
      pre: [
        say('jesus', 'Guitar. Jacket. The money in the coffee can. Then out the door.'),
        nar('On the couch, Mom stirs. You freeze. She snores.'),
        say('jesus', 'Quietly, then. Very, very quietly.'),
      ],
    },
  },

  // --------------------------------------------------------------- Jingletown, midnight
  c3: {
    map: 'jingletown', at: [6, 9], face: 'down', tint: 'night', music: 'night', place: 'JINGLETOWN, MIDNIGHT',
    objective: 'Catch the last bus out.',
    intro: [
      ['title', 'I. JINGLETOWN', 'Midnight', 2.6],
      nar('You made it out. The street is asleep. Only the STOP-N-GULP is still awake.'),
      say('jesus', 'Last bus to the city leaves from the corner. I have twenty-three dollars and a guitar.'),
      ['music', 'suburb'],
    ],
    npcs: [
      { id: 'clerk', ch: 'clerk', at: [37, 6], dir: 'down', talk: () => PARTY.has('ticket') ? [say('clerk', 'You already bought one. No refunds. No exchanges. No eye contact.')] : [say('clerk', 'Bus tickets? Yeah, we sell those. Do not ask me why a gas station sells bus tickets.'), say('clerk', 'Twenty bucks. One way.'), ['give', 'ticket'], say('jesus', 'That is twenty of my twenty-three dollars.'), say('clerk', 'Big spender. Have fun in the city. Do not come back.')] },
      { id: 'punk1', ch: 'punk1', at: [33, 7], dir: 'right', wander: 1, talk: ['Dude. Are you actually leaving? Nobody actually leaves.', 'Bring me back something from the city. Like a personality.'] },
      { id: 'punk2', ch: 'punk2', at: [40, 7], dir: 'left', talk: ['We have been sitting in this parking lot since ninth grade.', 'It is not a lifestyle. It is a commitment.'] },
      { id: 'kid', ch: 'kid', at: [18, 9], dir: 'left', wander: 2, talk: ['My mom says you are a bad influence.', 'Can I have your guitar when you die?'] },
      { id: 'old', ch: 'oldman', at: [25, 13], dir: 'down', talk: ['Can not sleep either, huh?', 'I left this town once. Came back in a week. Do not be like me. Or be exactly like me, what do I know.'] },
      { id: 'lady', ch: 'lady', at: [16, 7], dir: 'down', talk: ['Is that the Jesus boy? At this hour?', 'I am calling your mother. ...In the morning. It is very late.'] },
    ],
    events: [
      { id: 'soda2', kind: 'chest', at: [42, 7], item: 'soda', after: ['Someone left a soda by the dumpster. Probably fine.'] },
      { id: 'cash', kind: 'chest', at: [12, 7], item: 'pick', after: ['Your old guitar pick, lost in the neighbor\'s hedge since the eighth grade.'] },
      { kind: 'sign', at: [4, 8], lines: ['Your mailbox. Full of coupons addressed to CURRENT RESIDENT.'] },
    ],
    goal: {
      at: [38, 13], label: 'BUS STOP', require: 'ticket', via: 'clerk',
      missing: ['The sign says NO TICKET, NO RIDE. The STOP-N-GULP sells them, for some reason.'],
      pre: [
        nar('Headlights. The night bus hisses to a stop, and the doors fold open.'),
        say('jesus', 'Bye, Jingletown. Nobody here will miss me. Probably.'),
        ['music', 'bus'],
        nar('The bus pulls away. The STOP-N-GULP sign gets smaller, and smaller, and gone.'),
      ],
    },
  },

  // --------------------------------------------------------------- the city, a holiday
  c4: {
    map: 'city', at: [7, 10], face: 'down', tint: 'dusk', music: 'city', place: 'THE CITY',
    objective: 'See what the parade is about.',
    intro: [
      ['title', 'II. THE CITY', 'The next evening', 2.6],
      nar('The city smells like exhaust and fried onions and freedom.'),
      nar('It is some kind of holiday. Flags on every lamppost. A parade is coming down the avenue.'),
      say('jesus', 'Okay. Okay! This is where things happen.'),
    ],
    npcs: [
      { id: 's1', ch: 'soldier', at: [3, 12], dir: 'right', patrol: 'rrrrrrrrrrrrrrrrllllllllllllllll', talk: ['Left, right, left, right! Support the... thing! The current thing!'] },
      { id: 's2', ch: 'soldier', at: [5, 12], dir: 'right', patrol: 'rrrrrrrrrrrrrrrrllllllllllllllll', talk: ['Can not talk. Marching.'] },
      { id: 's3', ch: 'soldier', at: [7, 12], dir: 'right', patrol: 'rrrrrrrrrrrrrrrrllllllllllllllll', talk: ['We are marching to celebrate how much we like marching.'] },
      { id: 'p1', ch: 'hippie', at: [26, 14], dir: 'up', talk: ['Today is a holiday! The war is going great, apparently. I am here to disagree.', 'My sign says MAKE ART NOT WAR. It used to say something ruder.'] },
      { id: 'p2', ch: 'hippie', at: [30, 10], dir: 'down', wander: 2, talk: ['Have you noticed nobody watching this parade looks happy?'] },
      { id: 'cop', ch: 'cop', at: [18, 10], dir: 'left', talk: ['Move along, son. Celebrate from over there.', 'No, you can not ask what we are celebrating. That is how it starts.'] },
      { id: 't1', ch: 5, at: [12, 10], dir: 'down', wander: 1, talk: ['First time in the city? Rule one: never make eye contact with a pigeon.'] },
      { id: 't2', ch: 9, at: [35, 14], dir: 'up', wander: 1, talk: ['I just come for the free flags.'] },
      { id: 't3', ch: 13, at: [44, 10], dir: 'left', wander: 1, talk: ['The diner does a parade special. It is the regular special with a flag in it.'] },
    ],
    events: [
      { id: 'soda3', kind: 'chest', at: [1, 10], item: 'soda' },
      { kind: 'sign', at: [10, 10], lines: ['Bus schedule: LEAVING SOON. ARRIVING EVENTUALLY.'] },
    ],
    goal: {
      at: [23, 14], label: 'THE PARADE', step: true,
      pre: [
        nar('Over the rooftops: engines. Low ones. A lot of them.'),
        say('p1', 'Those are not parade planes!'),
        say('jesus', 'Somebody grab some flowers. All the flowers.'),
      ],
    },
  },

  // --------------------------------------------------------------- the city, after
  c5: {
    map: 'city', at: [23, 14], face: 'down', tint: 'night', music: 'citynight', place: 'THE CITY, LATE',
    objective: 'Walk.',
    intro: [
      nar('The parade is over. The confetti has gone grey in the gutters. Everyone went home to somebody.'),
      say('jesus', 'Everybody except me.'),
    ],
    npcs: [
      { id: 'sweep', ch: 'oldman', at: [16, 14], dir: 'left', wander: 2, talk: ['I sweep up after every parade. You would not believe what people drop. Hope, mostly.'] },
      { id: 'cop', ch: 'cop', at: [30, 24], dir: 'up', talk: ['It is late, kid. You got somewhere to be?', '...Thought not. Stay off the grass. There is no grass. Stay off it anyway.'] },
      { id: 'lone', ch: 21, at: [36, 14], dir: 'down', talk: ['I come out here to feel alone in a big crowd. Tonight there is no crowd. It is worse.'] },
      { id: 'diner', ch: 'clerk', at: [35, 10], dir: 'down', talk: ['We close at four. Nobody leaves before four. That is how you know it is a good diner.'] },
    ],
    events: [
      { kind: 'sign', at: [33, 23], lines: ['EAST 12TH ST. offices. Every window dark. A sign says NOW HIRING SOULS. No, wait. SOLES. It is a shoe company.'] },
    ],
    goal: {
      at: [45, 24], label: 'THE BOULEVARD', step: true,
      pre: [nar('Past the last streetlight the boulevard just keeps going. You start walking, and your shadow comes along.')],
    },
  },

  // --------------------------------------------------------------- the city, raining
  c6: {
    map: 'city', at: [12, 14], face: 'right', tint: 'rain', music: 'citynight', place: 'THE CITY, WEEKS LATER',
    objective: 'Find somewhere to see the whole city.',
    intro: [
      nar('Days go by. Then weeks. It rains a lot here.'),
      say('jesus', 'Everybody in this city is waiting for something. A bus. A call. A sign.'),
      say('jesus', 'I don\'t even know what I\'m waiting for.'),
    ],
    npcs: [
      { id: 'w1', ch: 7, at: [9, 10], dir: 'down', talk: ['Waiting for the bus. It is three hours late. I have grown attached to this bench.'] },
      { id: 'w2', ch: 'lady', at: [12, 10], dir: 'down', talk: ['Waiting for my sister. She said she would be here in five minutes. That was a Thursday.'] },
      { id: 'w3', ch: 'suit', at: [33, 14], dir: 'up', talk: ['Waiting for a call back about a job. I have been holding my phone so long it has a dent.'] },
      { id: 'w4', ch: 'punk3', at: [27, 10], dir: 'down', talk: ['Waiting for the rain to stop. You know what? I think it heard me. It is raining harder.'] },
      { id: 'w5', ch: 15, at: [44, 14], dir: 'left', wander: 1, talk: ['Waiting for the night to end so I can wait for the day to end.'] },
    ],
    events: [
      { id: 'cola1', kind: 'chest', at: [42, 10], item: 'cola', after: ['A BIG GULP, unopened, sheltering under the fire escape. A miracle.'] },
    ],
    goal: {
      at: [41, 9], label: 'FIRE ESCAPE',
      pre: [nar('You climb the fire escape, rung by wet rung, all the way to the roof.'), nar('The whole city is down there, waiting in the dark. You flick the lighter.')],
    },
  },

  // --------------------------------------------------------------- the alley, somebody laughing
  c7: {
    map: 'city', at: [10, 23], face: 'up', tint: 'night', music: 'citynight', place: 'THE ALLEY',
    objective: 'Chase St. Jimmy.',
    intro: [
      nar('Walking home through the alley, you hear somebody laugh behind you. Then in front of you.'),
      ['spawn', { id: 'jimmy', ch: 'jimmy', at: [12, 20], dir: 'left', still: true }],
      ['emote', 'jesus', '!'],
      say('jimmy', 'Well, well, well. A lost little lamb from the suburbs. I can smell the cul-de-sac on you.'),
      say('jimmy', 'Name\'s St. Jimmy. Patron saint of... let\'s say, of whatever you need me to be.'),
      say('jesus', 'I don\'t need anything.'),
      say('jimmy', 'Ha! Everybody needs me eventually. Catch me if you want to find out.'),
      ['walk', 'jimmy', 'ddd', true],
      ['remove', 'jimmy'],
    ],
    npcs: [
      { id: 'cat', ch: 'punk2', at: [13, 21], dir: 'up', talk: ['Did you see him? Bleach blond guy? He owes everybody money. He owes ME money. I have never met him.'] },
    ],
    events: [
      { kind: 'sign', at: [10, 18], lines: ['A steel door covered in stickers. KNOCK = NO. A smaller sticker under it: SERIOUSLY.'] },
    ],
    goal: {
      at: [10, 24], label: 'AFTER HIM', step: true,
      pre: [nar('A flash of bleached hair at the end of the alley, then gone over a fence.')],
    },
  },

  // --------------------------------------------------------------- the squat
  c8: {
    map: 'city', at: [11, 23], face: 'up', tint: 'night', music: 'citynight', place: 'THE SQUAT',
    objective: 'Crash at Jimmy\'s place.',
    noFollow: ['jimmy'],
    intro: [
      ['spawn', { id: 'jimmyNpc', ch: 'jimmy', at: [10, 22], dir: 'right', still: true }],
      say('jimmyNpc', 'Not bad, kid. Not bad at all. You can crash at my place.'),
      ['remove', 'jimmyNpc'],
      ['join', 'jimmy'],
      say('jimmy', 'The squat is behind the steel door. Mind the mattress. Mind everything, actually.'),
    ],
    partyTalk: { jimmy: ['Rules of the squat: there are no rules. Rule two: do not touch my records.', 'You worry too much. Worrying is for people with somewhere to be.'] },
    npcs: [
      { id: 'pk1', ch: 'punk1', at: [8, 20], dir: 'right', talk: ['Jimmy\'s friend? Then you are our friend. Do not touch my stuff.', 'Nobody actually lives here. We are all just visiting, permanently.'] },
      { id: 'pk2', ch: 'punk3', at: [13, 21], dir: 'left', wander: 1, talk: ['Jimmy found you, huh? He finds everybody. Usually right when they are at their lowest. Funny, that.'] },
      { id: 'pk3', ch: 'punk2', at: [7, 22], dir: 'up', talk: ['I am writing a song. It is about this alley. It is very long.'] },
    ],
    events: [{ id: 'soda4', kind: 'chest', at: [14, 22], item: 'soda' }],
    goal: {
      at: [10, 18], label: 'THE SQUAT',
      pre: [nar('Inside: one mattress, one ceiling fan, and a lot of quiet.'), say('jimmy', 'Make yourself at home. Try not to feel anything. It helps.')],
    },
  },

  // --------------------------------------------------------------- the rebel
  c9: {
    map: 'city', at: [10, 19], face: 'down', tint: 'night', music: 'city', place: 'THE CITY, 3 AM',
    objective: 'Find the sound of the spray can.',
    intro: [
      nar('You wake up to a sound you know from every movie about cool people: a spray can, rattling.'),
      say('jimmy', 'Somebody is tagging my neighborhood. I respect it. I also hate it.'),
    ],
    partyTalk: { jimmy: ['Whoever it is, they are better at this than me. I want to meet them so I can hate them in person.'] },
    npcs: [
      { id: 'whatsername', ch: 'whatsername', at: [44, 10], dir: 'up', still: true, talk: ['Shh.'] },
      { id: 'cop', ch: 'cop', at: [38, 14], dir: 'left', wander: 2, talk: ['If you see a girl with a spray can, call it in. Or do not. I am on break in five minutes.'] },
    ],
    events: [],
    goal: {
      at: [44, 10], label: 'THE GIRL',
      pre: [
        ['face', 'whatsername', 'player'],
        say('whatsername', 'You going to stand there, or are you going to hold the ladder?'),
        say('jesus', 'Who are you?'),
        say('whatsername', 'Nobody you\'d know. Come on, the cops do a lap every ten minutes, and I have got four billboards left.'),
        say('jimmy', 'I like her. I do not trust her. I like her.'),
      ],
    },
  },

  // --------------------------------------------------------------- her
  c10: {
    map: 'city', at: [44, 11], face: 'down', tint: 'dusk', music: 'suburb', place: 'THE CITY, SUNSET',
    objective: 'Up to the roof, with her.',
    intro: [
      ['spawn', { id: 'wn', ch: 'whatsername', at: [45, 10], dir: 'left', still: true }],
      nar('She never tells you her name. After a week, you stop asking.'),
      say('wn', 'Rule one: I don\'t do names. Rule two: there is no rule two.'),
      ['remove', 'wn'],
      ['join', 'whatsername'],
      say('jimmy', 'Three is a crowd. I am the crowd. Remember that.'),
    ],
    partyTalk: {
      whatsername: ['You keep looking at me like I\'m going to explain myself. I\'m not.', 'Jimmy? I don\'t like the way he looks at you. Like he\'s already decided how this ends.'],
      jimmy: ['She is going to break your heart, kid. I would know. I am in your heart. It is cramped in there.'],
    },
    npcs: [
      { id: 'pk', ch: 'punk1', at: [36, 24], dir: 'up', talk: ['You two look disgusting. In a good way.'] },
      { id: 'diner', ch: 'clerk', at: [35, 10], dir: 'down', talk: ['Two coffees? On the house. Do not tell anyone the house is me.'] },
    ],
    events: [{ id: 'cola2', kind: 'chest', at: [37, 24], item: 'cola' }],
    goal: {
      at: [41, 23], label: 'THE ROOF',
      pre: [say('whatsername', 'Roof. The sunset is better from up there. Bring something to hit.'), nar('Somebody left a floor tom on the roof. Somebody always leaves a floor tom on a roof.')],
    },
  },

  // --------------------------------------------------------------- goodbye
  c11: {
    map: 'city', at: [33, 14], face: 'left', tint: 'dusk', music: 'citynight', place: 'THE CITY, OVERCAST',
    objective: 'Follow her to the station.',
    intro: [
      nar('Something is off. She has been quiet all day. She keeps checking the time.'),
      say('whatsername', 'Walk me to the bus station?'),
      say('jesus', 'Where are you going?'),
      say('whatsername', '...Just walk with me.'),
    ],
    partyTalk: {
      whatsername: ['Not now. Please.'],
      jimmy: ['Let her go, kid. Who needs her. You have got me. You will always have me.'],
    },
    npcs: [
      { id: 'cop', ch: 'cop', at: [18, 10], dir: 'down', talk: ['Bus station is right there, folks.'] },
      { id: 'tw', ch: 31, at: [13, 14], dir: 'up', wander: 1, talk: ['Bad day for goodbyes. Any day is a bad day for goodbyes.'] },
    ],
    events: [],
    goal: {
      at: [7, 10], label: 'THE STATION', step: true,
      pre: [
        ['face', 'jesus', 'right'],
        say('whatsername', 'I wrote you something. Don\'t read it until the bus is gone.'),
        ['give', 'letter'],
        say('whatsername', 'And Jimmy? He\'s not who you think he is. Ask yourself who has ever seen him but you.'),
        ['leave', 'whatsername'],
        say('jimmy', 'Good riddance. ...Kid? Hey. Kid. Don\'t open that.'),
        nar('You open it. The words come out swinging.'),
      ],
    },
  },

  // --------------------------------------------------------------- September
  c12: {
    map: 'city', at: [10, 22], face: 'up', tint: 'rain', music: 'night', place: 'SEPTEMBER',
    objective: 'Get some sleep.',
    intro: [
      nar('September. It rains every day. You read the letter until the creases tear.'),
      say('jimmy', 'Forget her. We have got big plans, you and me. Bigger than her.'),
      nar('You do not answer him. You notice, for the first time, that nobody else ever answers him either.'),
    ],
    partyTalk: { jimmy: ['Why are you looking at me like that?', 'I am real. Look, I am standing right here. Nobody else is looking? So what. Nobody looks at anybody in this city.'] },
    npcs: [{ id: 'pk1', ch: 'punk1', at: [8, 20], dir: 'right', talk: ['Talking to yourself again, man? It is cool. I talk to my guitar.'] }],
    events: [],
    goal: { at: [10, 18], label: 'SLEEP', pre: [nar('You lie down. Maybe if you sleep long enough, the month will end without you.')] },
  },

  // --------------------------------------------------------------- the roof
  c13: {
    map: 'city', at: [10, 23], face: 'right', tint: 'night', music: 'citynight', place: 'OCTOBER',
    objective: 'Meet him on the roof.',
    intro: [
      nar('October. The rain stops at last. The streets steam.'),
      say('jimmy', 'Big night tonight, kid. The biggest. Meet me on the roof.'),
      say('jesus', 'What are we doing?'),
      say('jimmy', 'Everything. All at once. You will love it.'),
      ['leave', 'jimmy'],
      nar('He walks off ahead of you and does not cast a shadow under the streetlight. Funny you never noticed.'),
    ],
    npcs: [],
    events: [],
    goal: { at: [41, 9], label: 'THE ROOF', pre: [nar('He is waiting at the edge of the roof, grinning like a lit match.')] },
  },

  // --------------------------------------------------------------- East 12th St.
  c13b: {
    map: 'city', at: [33, 24], face: 'up', tint: 'day', music: 'city', place: 'EAST 12TH ST.',
    objective: 'Go home.',
    intro: [
      ['title', 'III. EAST 12TH ST.', 'A few months later', 2.8],
      nar('You got a job. An actual job, in an actual office, on East 12th St.'),
      nar('You file things. You staple things. You have a mug that says MONDAYS, AM I RIGHT.'),
      say('jesus', 'I think... I want to go home.'),
    ],
    npcs: [
      { id: 'boss', ch: 'boss', at: [31, 24], dir: 'right', talk: ['You are late. You are always late. Good work on the Henderson file, though.', 'Going home? To the suburbs? Ha! Nobody goes back. ...Send me a postcard.'] },
      { id: 'cw1', ch: 'suit', at: [35, 24], dir: 'left', talk: ['Is it Friday? It feels like it has been Wednesday for a year.'] },
      { id: 'cw2', ch: 26, at: [38, 24], dir: 'up', wander: 1, talk: ['Nobody likes you here. Do not take it personally. Nobody likes anybody here. It is a great place to work.'] },
      { id: 'pk', ch: 'punk3', at: [27, 14], dir: 'down', talk: ['Is that you in a tie? A REAL tie? The squat is not going to believe this.'] },
    ],
    events: [{ kind: 'sign', at: [10, 18], lines: ['The squat door has a new padlock. Somebody wrote JIMMY WAS HERE on it, in your handwriting.'] }],
    goal: {
      at: [7, 9], label: 'THE BUS',
      pre: [nar('You buy a ticket. Same bus, same seat, the other direction.'), ['give', 'ticket'], ['music', 'bus'], nar('The city gets smaller in the back window, and smaller, and gone.')],
    },
  },

  // --------------------------------------------------------------- home again
  c14: {
    map: 'jingletown', at: [37, 13], face: 'left', tint: 'day', music: 'suburb', place: 'JINGLETOWN, A YEAR LATER',
    objective: 'Walk around town.',
    intro: [
      ['title', 'IV. HOMECOMING', 'A year after you left', 2.8],
      nar('Jingletown. The STOP-N-GULP got a new sign. Nothing else changed. Somehow that is nice.'),
    ],
    npcs: [
      { id: 'mom', ch: 'mom', at: [6, 7], dir: 'down', talk: () => [say('mom', '...You\'re home.'), ['emote', 'mom', '♥'], ['emote', 'jesus', '♥'], say('mom', 'You look thin. You look older. Your room is exactly how you left it. I did not have the heart.'), say('mom', 'Go say hi to your friends. Then come home for dinner. It is in the microwave.')] },
      { id: 'punk1', ch: 'punk1', at: [33, 7], dir: 'right', talk: ['DUDE. You came back! We figured you were dead, or famous.', 'I have a kid now. And a minivan. And a mortgage. The mohawk stays.'] },
      { id: 'punk2', ch: 'punk2', at: [40, 7], dir: 'left', talk: ['I have a rock and roll girlfriend now. She is on tour in Europe.', 'I am watching her cat. It hates me. It is the best relationship I have ever had.'] },
      { id: 'clerk', ch: 'clerk', at: [37, 6], dir: 'down', talk: ['Oh, it is you. Want a bus ticket? Kidding. Kidding. Welcome back.'] },
      { id: 'kid', ch: 'kid', at: [18, 9], dir: 'left', wander: 2, talk: ['You came back? Everybody says nobody ever comes back.', 'Did you see a real riot? Did you see a real band? Can I have your guitar now?'] },
      { id: 'old', ch: 'oldman', at: [25, 13], dir: 'down', talk: ['Told you. A week, a year. The town waits. Towns are patient.'] },
      { id: 'cr1', ch: 33, at: [17, 18], dir: 'right', wander: 2, talk: ['Big crowd at the plaza today. Farmers market. Or a protest. Hard to tell in Jingletown.'] },
      { id: 'cr2', ch: 41, at: [26, 17], dir: 'left', wander: 2, talk: ['You look like somebody I used to know. Everyone does, today.'] },
    ],
    events: [{ kind: 'sign', at: [4, 8], lines: ['Your mailbox. Still full of coupons for CURRENT RESIDENT. That is you again.'] }],
    goal: {
      at: [21, 18], label: 'THE PLAZA', step: true,
      pre: [nar('Across the plaza: a black bob with a red streak. Just for a second.'), say('jesus', 'Wait. WAIT. Hey!')],
    },
  },
};

// The running order. Chapters walk into stages; the ending shows the name-entry screen, then the credits.
export const SEQ = [
  { chapter: 'c1' }, { stage: 'idiot' },
  { chapter: 'c2' }, { stage: 'suburbia' },
  { chapter: 'c3' },
  { chapter: 'c4' }, { stage: 'holiday' },
  { chapter: 'c5' }, { stage: 'boulevard' },
  { chapter: 'c6' }, { stage: 'waiting' },
  { chapter: 'c7' }, { stage: 'jimmy' },
  { chapter: 'c8' }, { stage: 'novacaine' },
  { chapter: 'c9' }, { stage: 'rebel' },
  { chapter: 'c10' }, { stage: 'extraordinary' },
  { chapter: 'c11' }, { stage: 'letterbomb' },
  { chapter: 'c12' }, { stage: 'september' },
  { chapter: 'c13' }, { stage: 'homecoming' },
  { chapter: 'c13b' },
  { chapter: 'c14' }, { stage: 'whatsername' },
  { ending: true }, { credits: true },
];
