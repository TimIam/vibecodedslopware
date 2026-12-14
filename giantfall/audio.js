let ac, bus, buf;
export function audio(on) {
  if (!ac && on && window.AudioContext) {
    ac = new AudioContext();
    bus = ac.createGain();
    bus.connect(ac.destination);
    buf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    // Soft wind, continuously filtered.
    const wind = ac.createBufferSource(),
      f = ac.createBiquadFilter(),
      level = ac.createGain();
    wind.buffer = buf;
    wind.loop = true;
    f.type = 'lowpass';
    f.frequency.value = 480;
    level.gain.value = 0.072;
    wind.connect(f).connect(level).connect(bus);
    wind.start();
    const lfo = ac.createOscillator(),
      depth = ac.createGain();
    lfo.frequency.value = 0.15;
    depth.gain.value = 200;
    lfo.connect(depth).connect(f.frequency);
    lfo.start();
  }
  if (ac) {
    if (on && ac.state === 'suspended') ac.resume().catch(() => {});
    bus.gain.setTargetAtTime(on ? 0.55 : 0, ac.currentTime, 0.016);
  }
}
function voice(wave, pitch, end, vol, dur, delay = 0) {
  if (!ac || ac.state !== 'running') return;
  const t = ac.currentTime + delay,
    g = ac.createGain(),
    n = wave === 'noise';
  const source = n ? ac.createBufferSource() : ac.createOscillator(),
    f = ac.createBiquadFilter();
  if (n) {
    source.buffer = buf;
    f.type = 'bandpass';
    f.Q.value = 0.78;
  } else {
    source.type = wave;
    f.frequency.value = 1400;
  }
  const hz = n ? f.frequency : source.frequency;
  hz.setValueAtTime(pitch, t);
  hz.exponentialRampToValueAtTime(end, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  source.connect(f).connect(g).connect(bus);
  source.start(t);
  source.stop(t + dur + 0.01);
}
export function whoosh(tier, delay) {
  if (!ac || tier > 2) return;
  voice('noise', tier ? 1250 : 700, 215, tier ? 0.12 : 0.065, delay * 1.2, delay * 0.33);
}
export function chop(tier, crit) {
  if (!ac) return;
  const v = 0.9 + Math.random() * 0.19;
  if (tier >= 4) voice('sawtooth', tier >= 6 ? 54 : 96, tier >= 6 ? 35 : 180, 0.09, 0.37);
  if (tier >= 3) voice('noise', 3100, 620, 0.25, 0.41);
  voice('triangle', (tier ? 176 : 127) * v, 48, 0.64, 0.23);
  voice('noise', tier ? 1460 : 610, 130, 0.48, 0.21);
  if (tier) voice('noise', 5200, 2300, 0.25, 0.1, 0.028);
  if (crit) voice('sine', 840, 1400, 0.12, 0.25, 0.035);
}
export function reward() {
  [392, 523, 784].forEach((p, i) => voice('sine', p, p * 0.996, 0.2, 0.48, i * 0.078));
}
export function crack(landed) {
  for (let i = 0; i < 14; i++)
    voice(
      'noise',
      landed ? 170 : 2400 * Math.random() + 200,
      46,
      0.35,
      0.7 + Math.random() * 1.6,
      i * (landed ? 0.049 : 0.2)
    );
  voice('triangle', landed ? 72 : 104, 23, 0.6, 2.6);
}
