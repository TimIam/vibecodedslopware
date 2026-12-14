// A short transient carries contact timing. The resonances distinguish a
// ringing harness or blade from a muffled cloth strike at low volume.
const timbres = {
  clash: [[714, 1410, 2330], 0.23, 'triangle'],
  plate: [[330, 860, 1387], 0.16, 'triangle'],
  cloth: [[127, 211], 0.08, 'sine'],
  puncture: [[96, 245, 469], 0.105, 'sine'],
  cut: [[193, 341, 731], 0.075, 'triangle'],
  fracture: [[362, 677, 1301], 0.05, 'triangle'],
  fall: [[79, 113], 0.21, 'sine'],
  equip: [[455, 692], 0.09, 'triangle'],
  grapple: [[115, 164], 0.055, 'sine']
};

// One filtered noise source per audio context, modulated by the solved motion.
// A stopped or intercepted swing goes quiet even while the mouse keeps moving.
const wind = new WeakMap();
export function swingAudio(audio, p) {
  let effect = wind.get(audio);
  if (!p && !effect) return;
  if (!effect) {
    const source = audio.createBufferSource(),
      band = audio.createBiquadFilter(),
      gain = audio.createGain();
    const length = Math.round(audio.sampleRate * 0.8);
    source.buffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = source.buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    source.loop = true;
    band.type = 'bandpass';
    band.Q.value = 0.73;
    gain.gain.value = 0;
    source.connect(band).connect(gain).connect(audio.destination);
    source.start();
    effect = { gain, band };
    wind.set(audio, effect);
  }
  const speed = p ? Math.hypot(p.wy + p.torsoSpeed, p.wp) : 0;
  const otherSpeed = p && p.left >= 0 && p.right >= 0 ? Math.hypot(p.offWY + p.offTorsoSpeed, p.offWP) : 0;
  const volume = Math.min(1, Math.max(0, (Math.max(speed, otherSpeed) - 3.5) / 12));
  const now = audio.currentTime;
  if (effect.volume === volume) return;
  effect.volume = volume;
  effect.band.frequency.setTargetAtTime(260 + volume * 790, now, 0.025);
  effect.gain.gain.setTargetAtTime(volume * volume * 0.15, now, 0.024);
}

export function playContact(audio, type, surface, strength = 1) {
  const timbre = timbres[type === 'hit' ? surface : type];
  if (!timbre) return;
  const [partials, decay, wave] = timbre;
  const start = audio.currentTime;
  for (const [i, hz] of partials.entries()) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(hz, start);
    oscillator.frequency.exponentialRampToValueAtTime(hz * (wave === 'sine' ? 0.48 : 0.94), start + decay);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime((0.042 + 0.078 * strength) / (1 + i), start + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(start);
    oscillator.stop(start + decay + 0.01);
  }
}
