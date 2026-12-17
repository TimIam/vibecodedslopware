// Gull FM. All three arrangements are original. One row is a bar of 4/4:
// bass + four upper voices, then a lead phrase [beat, MIDI pitch, length].
export const tracks = [
  {
    name: 'Thermal Drift', bpm: 74, lead: 'keys', swing: .085,
    chords: [
      [43,54,57,59,62], [42,52,57,61,64], [40,50,54,55,59], [45,55,59,61,66],
      [38,52,54,57,61], [35,50,54,57,61], [40,50,54,55,59], [45,55,59,61,64]
    ],
    melody: [
      [[.5,74,.7],[1.5,71,.45],[2,69,1.4]], [[.5,66,.5],[1,69,1],[2.5,73,.45],[3,76,.75]],
      [[0,74,1.9],[2.5,71,.45],[3,67,.7]], [[.5,66,.6],[1.5,64,1.5]],
      [[0,66,.75],[1,69,.4],[1.5,73,.4],[2,76,1.6]], [[1,74,.65],[2,71,1.7]],
      [[.5,69,.5],[1,67,.75],[2.5,66,.45],[3,64,1]], [[0,61,1.3],[2.5,64,.5],[3,69,.65]]
    ],
    comp: [[0,2.1,1],[2.5,1.1,.57]],
    kick: [[0,2.5],[0,1.75,2.5]], snare:[1,3], bass:[[0,1.6,0],[1.75,.6,7],[2.5,1,12]]
  },
  {
    name: 'Coral Coast', bpm: 86, lead: 'pluck', swing: .04,
    chords: [
      [41,52,55,57,60], [41,51,55,57,62], [40,50,55,59,64], [45,55,59,60,64],
      [38,53,57,60,64], [43,53,57,59,64], [36,52,55,57,62], [36,52,55,58,62]
    ],
    melody: [
      [[0,72,.6],[.75,76,.5],[1.5,79,.7],[3,81,.4],[3.5,79,.35]], [[0,75,1.2],[2,72,.4],[2.5,69,.9]],
      [[.5,71,.5],[1.5,74,.45],[2,76,1.4]], [[.5,72,.5],[1,71,.6],[2.5,69,1.2]],
      [[0,65,.5],[.75,69,.4],[1.5,72,1],[3,76,.75]], [[0,74,.6],[1,71,.5],[1.75,69,.45],[2.5,67,1]],
      [[.5,64,.4],[1,67,.4],[1.5,72,1.7]], [[1,70,.6],[2,67,.6],[3.5,64,.35]]
    ],
    comp: [[0,.72,.9],[1.5,.7,.8],[2.75,.4,.52],[3.5,.38,.67]],
    kick: [[0,1.5,2.75],[0,1.5,2.5,3.75]], snare:[1,3], bass:[[0,1.2,0],[1.5,.4,12],[2,1.1,7],[3.5,.4,7]]
  },
  {
    name: 'Blue Hour', bpm: 66, lead: 'glass', swing: .11,
    chords: [
      [41,51,55,56,60], [37,53,56,60,63], [39,51,55,58,65], [36,51,55,58,62],
      [34,49,53,56,60], [37,53,56,60,63], [32,48,55,58,63], [39,53,55,58,60]
    ],
    melody: [
      [[0,72,1.6],[2.5,67,.45],[3,68,.95]], [[0,63,2.6]],
      [[1,65,.8],[2,67,.5],[2.5,70,1.4]], [[.5,67,1.7],[3,63,.7]],
      [[0,65,1.1],[1.5,68,.6],[2.5,72,1.4]], [[1,75,1.7],[3,72,.7]],
      [[0,70,.6],[1,67,.7],[2,63,1.7]], [[.5,60,1.4],[2.5,63,.7],[3.5,67,.45]]
    ],
    comp: [[0,3.6,.85]],
    kick: [[0,2.75],[0,1.5]], snare:[2], bass:[[0,2.4,0],[2.75,.9,12]]
  }
];

const tau = 2*Math.PI;
const sin = Math.sin, exp = Math.exp;

// Print the instruments to short reusable samples once, off the flight loop.
// A little oscillator drift, tine attack and uneven harmonics soften the keys.
function instruments(ctx) {
  const bank = {};
  function sample(name, duration, root, wave) {
    const rate = 24000;
    const buffer = ctx.createBuffer(1, Math.ceil(rate*duration), rate);
    const out = buffer.getChannelData(0);
    const freq = 440 * 2**((root-69)/12);
    for (let i=0; i<out.length; i++) {
      const t = i/rate;
      const phase = tau*freq*t + .38*sin(t*5.2) + .082*sin(t*27);
      out[i] = wave(t, phase) * Math.min(1,(duration-t)*10);
    }
    bank[name] = {buffer, root};
  }
  sample('keys', 6, 60, (t,p) => (1-exp(-t*160))*exp(-t*1.02)*
    (.78*sin(p+.56*exp(-t*5)*sin(p*2.003))+.17*sin(2.006*p)+.08*sin(3.98*p)*exp(-t*11)));
  sample('pad', 12, 55, (t,p) => (1-exp(-t*2.8))*
    (.41*sin(.996*p)+.39*sin(1.005*p)+.13*sin(p*2.002)+.05*sin(3*p)));
  sample('pluck', 4, 72, (t,p) => (1-exp(-t*460))*exp(-t*2.7)*
    (.7*sin(p)+.22*sin(2.002*p)+.16*sin(3*p)*exp(-t*6)+.06*sin(5.01*p)*exp(-t*23)));
  sample('glass', 7, 68, (t,p) => (1-exp(-t*44))*exp(-t*.88)*
    (.77*sin(p)+.18*sin(2.002*p)+.1*sin(3.52*p)*exp(-t*4)));
  sample('bass', 7, 40, (t,p) => (1-exp(-t*110))*exp(-.42*t)*
    (.73*sin(p)+.25*sin(2*p)+.095*sin(3*p)*exp(-2*t)));
  sample('kick', .62, 0, t => sin(tau*(48*t+2.3*(1-exp(-t*49))))*(1-exp(-t*900))*exp(-t*10));
  let low = 0, last = 0;
  sample('snare', .48, 0, t => {
    low += .51*(Math.random()*2-1-low);
    return .56*sin(tau*(185*t+.16*(1-exp(-t*80))))*exp(-t*29)+low*exp(-t*16);
  });
  sample('hat', .24, 0, t => {
    const noise = Math.random()-.5;
    const high = noise-last; last = noise;
    return high*exp(-t*38);
  });
  // A soft brushed texture behind the beat, with a few flecks of surface noise.
  let slow=0, grain=0;
  sample('dust', 5, 0, t => {
    slow = .89*slow + .11*(Math.random()*2-1);
    grain = .82*grain + (Math.random()<.0007 ? Math.random()-.5 : 0);
    return Math.min(1,t*8)*(slow+grain);
  });
  return bank;
}

function room(ctx) {
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate*2.6), ctx.sampleRate);
  for (let c=0; c<2; c++) {
    const data = impulse.getChannelData(c);
    let v=0;
    for (let i=0; i<data.length; i++) {
      v += .31*(Math.random()*2-1-v);
      data[i] = v*exp(-7*i/data.length)*Math.min(1,i/1250);
    }
  }
  return impulse;
}

export function createRadio(ctx, output) {
  const bank = instruments(ctx);
  const reverb = ctx.createConvolver();
  reverb.buffer = room(ctx);
  const wet = ctx.createGain();
  wet.gain.value = .48;
  reverb.connect(wet).connect(output);

  // Each station has a dry rhythm section and an ambient stereo send.
  // Fading the whole group also silences already-scheduled notes on a skip.
  let current = null;
  function tune(index) {
    if (current?.index === index) return;
    const now = ctx.currentTime;
    if (current) {
      const old = current;
      for (const bus of [old.fader, old.send]) {
        bus.gain.setTargetAtTime(0, now, .095);
        setTimeout(() => bus.disconnect(), 900);
      }
      current = null;
    }
    if (index == null) return;
    const track = tracks[index];
    const fader = ctx.createGain(), keys = ctx.createGain();
    fader.gain.value = 0;
    fader.gain.setTargetAtTime(1, now, .13);
    fader.connect(output);
    keys.connect(fader);
    const send = ctx.createGain();
    send.gain.value = index === 2 ? 1.2 : .85;
    keys.connect(send).connect(reverb);
    current = { index, track, fader, keys, send, beat:60/track.bpm, bar:0, next:now+.025 };
    schedule();
  }

  function play(out, voice, note, time, hold, volume, pan=0) {
    const {buffer, root} = bank[voice];
    const src = ctx.createBufferSource(), env = ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = 2**((note-root)/12);
    const release = voice === 'pad' ? .42 : voice === 'bass' ? .035 : .095;
    env.gain.value = volume;
    env.gain.setTargetAtTime(0, time+hold, release);
    src.connect(env);
    if (pan) {
      const balance = ctx.createStereoPanner();
      balance.pan.value = pan;
      env.connect(balance).connect(out);
    } else env.connect(out);
    src.start(time);
    src.stop(time+hold+release*6);
  }

  function arrange({track, bar, next, beat, keys, fader}) {
    const i = bar%8, section = Math.floor(bar/8)%4;
    const [root, ...chord] = track.chords[i];
    const at = b => next + beat*(b + (b%1 === .5 ? track.swing : 0));
    const breakdown = section === 2 && i < 4;
    const light = breakdown || (section === 0 && i < 2);
    play(keys,'dust',0,next,beat*4,.028);
    const bass = light ? [[0,3,0]] : track.bass;
    for (const [b,len,n] of bass) play(fader,'bass',root+n,at(b),len*beat,.285);
    for (const [b,len,v] of track.comp) {
      if (breakdown && b) continue;
      chord.forEach((n,j) => play(keys,'keys',n,at(b)+j*.015,len*beat,.17*v,(j-1.5)*.23));
    }
    if (section !== 1 || i >= 4) {
      chord.forEach((n,j) => play(keys,'pad',n,at(0),beat*3.6,.062,(1.5-j)*.45));
    }
    if (!breakdown || i%2 === 0) {
      for (const [b,n,len] of track.melody[i]) {
        const voice = section === 2 ? 'glass' : track.lead;
        play(keys,voice,n,at(b),len*beat,.225,-.08);
        play(keys,voice,n,at(b)+.75*beat,len*beat,.062,.53);
        play(keys,voice,n,at(b)+1.5*beat,len*beat,.028,-.62);
      }
    }
    if (section === 3 && i%2 === 0) {
      [0,2,1,3].forEach((j,k) => play(keys,'glass',chord[j]+12,at(k+.5),beat*.68,.085,-.43));
    }
    if ((section === 1 || section === 3) && i%2) {
      // A high answer in the second and last eight bars.
      [1,3,2,0].forEach((j,k) => play(keys,'pluck',chord[j]+12,at(2+k*.5),beat*.42,.093,.39));
    }
    if (breakdown || (section === 3 && i === 7)) return;
    const level = light ? .56 : 1;
    for (const b of track.kick[i%2]) play(fader,'kick',0,at(b),.55,.46*level);
    for (const b of track.snare) play(fader,'snare',track.lead === 'glass' ? -5 : 0,at(b)+.023,.32,.19*level,.08);
    if (i%4 === 3) play(fader,'snare',-2,at(3.75),.14,.08,.18);
    for (let k=0; k<8; k++) {
      if (light && !(k%2)) continue;
      play(fader,'hat',k===7 ? -5 : 0,at(k/2)+.006,.15,(k%2 ? .097 : .06)*level,-.22);
    }
  }

  function schedule() {
    if (!current) return;
    // A backgrounded tab can miss several bars. Never replay a backlog.
    if (current.next < ctx.currentTime) current.next = ctx.currentTime+.02;
    while (current.next < ctx.currentTime+.55) {
      arrange(current);
      current.next += 4*current.beat;
      current.bar++;
    }
  }
  return { tune, schedule };
}
