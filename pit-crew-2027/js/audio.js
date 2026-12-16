// Procedural race sounds and a stereo score rendered by tools/pit-crew-score.mjs.
let ac = null, master = null, musicBus = null, sfxBus = null, noiseBuf = null;
let muted = false;
let fuelNode = null, crowdGain = null, rainGain = null;
let song = null;
const records = new Map();

// Levels from the options screen; music dips during stops unless the player turned that off.
const lv = { music: 0.8, sfx: 0.9, duckOn: true, ducked: false };
const musicGain = () => 0.4 * lv.music * (lv.ducked && lv.duckOn ? 0.38 : 1);
export function setLevels({ music, sfx, duckOn }) {
  if (music != null) lv.music = music;
  if (sfx != null) lv.sfx = sfx;
  if (duckOn != null) lv.duckOn = duckOn;
  if (!ac) return;
  musicBus.gain.setTargetAtTime(musicGain(), ac.currentTime, 0.05);
  sfxBus.gain.setTargetAtTime(lv.sfx, ac.currentTime, 0.05);
}
let wanted = null; // the song a scene asked for before sound was allowed to start

export function init() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain(); master.gain.value = muted ? 0 : 0.7; master.connect(ac.destination);
  musicBus = ac.createGain(); musicBus.gain.value = musicGain(); musicBus.connect(master);
  sfxBus = ac.createGain(); sfxBus.gain.value = lv.sfx; sfxBus.connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // ambience loops
  crowdGain = ac.createGain(); crowdGain.gain.value = 0;
  loopNoise('lowpass', 700, crowdGain);
  rainGain = ac.createGain(); rainGain.gain.value = 0;
  loopNoise('highpass', 2500, rainGain);

  if (wanted) { const w = wanted; wanted = null; music(w); }
}

function loopNoise(type, f, out) {
  const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f;
  src.connect(fl); fl.connect(out); out.connect(sfxBus); src.start();
}

export function setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.7, ac.currentTime, 0.02); }
export function isMuted() { return muted; }
export function setCrowd(v) { if (crowdGain) crowdGain.gain.setTargetAtTime(v * 0.12, ac.currentTime, 0.3); }
export function setRain(v) { if (rainGain) rainGain.gain.setTargetAtTime(v * 0.1, ac.currentTime, 0.5); }
export function duck(on) { lv.ducked = !!on; if (musicBus) musicBus.gain.setTargetAtTime(musicGain(), ac.currentTime, 0.15); }
export const ready = () => !!ac && ac.state === 'running';
export const playing = () => (song ? song.name : null);

function env(g, t, a, peak, dec) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}

function noise(t, dur, type, f, q, peak, out = sfxBus, f2) {
  const src = ac.createBufferSource(); src.buffer = noiseBuf;
  const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ac.createGain();
  env(g, t, 0.005, peak, dur);
  src.connect(fl); fl.connect(g); g.connect(out);
  src.start(t, Math.random()); src.stop(t + dur + 0.05);
  return g;
}

function tone(t, dur, type, f, peak, f2, out = sfxBus, a = 0.004) {
  const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ac.createGain();
  env(g, t, a, peak, dur);
  o.connect(g); g.connect(out);
  o.start(t); o.stop(t + dur + 0.05);
}

export function sfx(name, p = 0) {
  if (!ac || muted) { if (name === 'fuel' && !p) stopFuel(); return; }
  const t = ac.currentTime;
  switch (name) {
    case 'gun':
    case 'gunTight': {
      const tight = name==='gunTight', pitch = (tight?1.3:1+p*.32)*(.96+Math.random()*.08);
      // Air turbine, socket chatter and the final torque click.
      noise(t,.16,'bandpass',2900,1,.19,sfxBus,6800);
      tone(t,.13,'triangle',780*pitch,.074,1720*pitch);
      for(let i=0;i<(tight?5:3);i++){
        const a=t+i*.021/pitch;
        noise(a,.039,'bandpass',1800*pitch,1.8,.32);
        tone(a,.045,'sine',360*pitch,.17,115);
      }
      if(tight)tone(t+.098,.16,'sine',2460,.063,2190);
      break;
    }
    case 'jack':
      noise(t,.22,'bandpass',800,1,.29,sfxBus,3600);
      tone(t,.19,'triangle',210,.16,470);
      noise(t+.126,.08,'lowpass',1550,1,.5);
      tone(t+.13,.17,'sine',138,.44,62);
      break;
    case 'drop':
      noise(t,.16,'highpass',1900,1,.18,sfxBus,4800);
      tone(t,.12,'triangle',386,.12,110);
      break;
    case 'thud':
      tone(t,.26,'sine',132,.57,47);
      noise(t,.13,'lowpass',940,1,.62);
      tone(t+.044,.14,'triangle',162,.14,70);
      break;
    case 'fuel': p ? startFuel() : stopFuel(); break;
    case 'good': tone(t, 0.06, 'square', 880, 0.1); tone(t + 0.06, 0.09, 'square', 1320, 0.1); break;
    case 'perfect': [1046, 1318, 1568, 2093].forEach((f, i) => tone(t + i * 0.045, 0.08, 'square', f, 0.09)); break;
    case 'miss': tone(t, 0.2, 'square', 160, 0.12, 90); break;
    case 'buzz': tone(t, 0.12, 'sawtooth', 90, 0.12); break;
    case 'fire': noise(t, 0.6, 'lowpass', 200, 1, 0.7, sfxBus, 1800); break;
    case 'ext': noise(t, 0.12, 'highpass', 1800, 1, 0.35); break;
    case 'blow': noise(t, 0.1, 'bandpass', 1300, 2, 0.4); break;
    case 'whoosh': noise(t, 0.26, 'bandpass', 400, 2, 0.35, sfxBus, 2400); break;
    case 'release':
      motor(t,1,.85,true);
      noise(t,.4,'bandpass',1500,2,.35,sfxBus,3800);
      break;
    case 'crash': noise(t, 0.35, 'lowpass', 1600, 1, 0.8); tone(t, 0.2, 'square', 110, 0.2, 50); break;
    case 'brake':
      noise(t,.38,'bandpass',3500,1,.25,sfxBus,620);
      tone(t,.31,'sine',1920,.074,1160);
      tone(t+.012,.28,'sine',1957,.049,1150);
      tone(t,.36,'triangle',230,.19,72);
      break;
    case 'clunk': tone(t, 0.07, 'square', 320, 0.12, 160); break;
    case 'mew': { const f = p || 720; tone(t, 0.16, 'triangle', f, 0.12, f * 1.4); tone(t + 0.12, 0.2, 'triangle', f * 1.35, 0.1, f * 0.75); break; }
    case 'purr': noise(t, 0.1, 'lowpass', 190, 1, 1.1); tone(t, 0.09, 'sawtooth', 46, 0.16); tone(t, 0.09, 'triangle', 92, 0.08); break;
    case 'ding': tone(t, 0.3, 'sine', 1318, 0.2); break;
    case 'tick': tone(t, 0.05, 'square', 600 + p * 700, 0.1); break;
    case 'blip': tone(t, 0.035, 'square', p || 220, 0.035); break;
    case 'light': tone(t, 0.18, 'square', 440, 0.12); break;
    case 'go': tone(t, 0.4, 'square', 880, 0.14); break;
    case 'select': tone(t, 0.05, 'square', 660, 0.08); tone(t + 0.05, 0.05, 'square', 990, 0.08); break;
    case 'move': tone(t, 0.03, 'square', 440, 0.06); break;
    case 'radio': noise(t,.18,'bandpass',3200,1.1,.26,sfxBus,1400); tone(t+.035,.08,'sine',1370,.085); tone(t+.09,.07,'sine',1760,.061); break;
    case 'cheer': if (crowdGain) { crowdGain.gain.setTargetAtTime(0.35, t, 0.05); crowdGain.gain.setTargetAtTime(0.1, t + 0.6, 0.6); } break;
  }
}

// Layer the engine orders with an intake rasp, tyre wash and stereo Doppler sweep.
function motor(t,dir,vol,launch) {
  const d=launch?1.65:1.06, pitch=.96+Math.random()*.09;
  const bus=ac.createGain(), pan=ac.createStereoPanner?.();
  if(pan){
    pan.pan.setValueAtTime(launch?0:-.92*dir,t);
    pan.pan.linearRampToValueAtTime(.92*dir,t+d*.8);
    bus.connect(pan);pan.connect(sfxBus);
  }else bus.connect(sfxBus);
  const curve=launch
    ? [[0,114,.04],[.08,183,.95],[.32,299,.75],[.35,228,.52],[.63,342,.31],[.67,251,.15],[1,307,.001]]
    : [[0,282,.001],[.22,301,.17],[.44,309,.82],[.5,277,1],[.59,213,.57],[.82,196,.12],[1,187,.001]];
  for(const [u,,level] of curve)bus.gain.linearRampToValueAtTime(vol*level,t+u*d);
  for(const [order,amp] of [[.5,.068],[1,.109],[2,.076],[3,.037],[4.02,.034],[6,.017]]){
    const o=ac.createOscillator(), gain=ac.createGain();
    o.type=order===1?'triangle':'sine';
    for(const [u,f] of curve)o.frequency.linearRampToValueAtTime(f*order*pitch,t+u*d);
    gain.gain.value=amp;o.connect(gain);gain.connect(bus);o.start(t);o.stop(t+d);
  }
  const src=ac.createBufferSource(),fl=ac.createBiquadFilter(),air=ac.createGain();
  src.buffer=noiseBuf;fl.type='bandpass';fl.Q.value=.76;
  fl.frequency.setValueAtTime(launch?450:2300,t);
  fl.frequency.exponentialRampToValueAtTime(launch?1900:540,t+d);
  air.gain.value=.25;src.connect(fl);fl.connect(air);air.connect(bus);src.start(t,Math.random()*.25);src.stop(t+d);
}
export function pass(dir=1,vol=1) {
  if(ac && !muted)motor(ac.currentTime,dir,vol,false);
}

function startFuel() {
  if (fuelNode) return;
  noise(ac.currentTime,.25,'highpass',1700,1,.15);
  const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 500; fl.Q.value = 6;
  const lfo = ac.createOscillator(); lfo.frequency.value = 9;
  const lg = ac.createGain(); lg.gain.value = 220; lfo.connect(lg); lg.connect(fl.frequency);
  const g = ac.createGain(); g.gain.value = 0.0001; g.gain.exponentialRampToValueAtTime(0.4, ac.currentTime + 0.05);
  src.connect(fl); fl.connect(g); g.connect(sfxBus);
  src.start(); lfo.start();
  fuelNode = { src, lfo, g, fl };
}
function stopFuel() {
  if (!fuelNode) return;
  const { src, lfo, g } = fuelNode;
  g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.03);
  src.stop(ac.currentTime + 0.15); lfo.stop(ac.currentTime + 0.15);
  fuelNode = null;
}
export function fuelPitch(p) { if (fuelNode) fuelNode.fl.frequency.setTargetAtTime(400 + p * 700, ac.currentTime, 0.05); }

// ------------------------------------------------------------ music

function record(name){
  if(!records.has(name)){
    const url=new URL('../music/'+name+'.mp3',import.meta.url);
    records.set(name,fetch(url).then(r=>{
      if(!r.ok)throw new Error(r.statusText);
      return r.arrayBuffer();
    }).then(bytes=>ac.decodeAudioData(bytes)).catch(error=>{
      records.delete(name);
      throw error;
    }));
  }
  return records.get(name);
}
export function music(name){
  if(!ac){wanted=name;return}
  if(song?.name===name)return;
  if(song?.node){
    const t=ac.currentTime;
    song.level.gain.cancelScheduledValues(t);
    song.level.gain.setTargetAtTime(.0001,t,.048);
    song.node.stop(t+.27);
  }
  const cue=song=name?{name}:null;
  if(!cue)return;
  record(name).then(buffer=>{
    if(song!==cue)return;
    const node=cue.node=ac.createBufferSource(),level=cue.level=ac.createGain();
    node.buffer=buffer;node.loop=name!=='results';
    node.connect(level);level.connect(musicBus);
    level.gain.value=.001;
    level.gain.setTargetAtTime(1,ac.currentTime,.016);
    node.onended=()=>{node.disconnect();level.disconnect();if(song===cue)song=null};
    node.start();
  }).catch(error=>{
    if(song===cue)song=null;
    console.warn('Music unavailable',name,error);
  });
}
