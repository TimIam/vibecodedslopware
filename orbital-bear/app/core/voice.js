// Microphone to mouth. Loudness opens it; where the energy sits (low "oo", bright "ee") shapes it.
// Nothing is recorded or sent anywhere.
import { clamp, ramp } from './state.js';

// One analysis frame. `spectrum` is dB per bin, `hz` the width of a bin.
export function shapeOf(spectrum, hz) {
  const band = (a, b) => { let p = 0; for (let i = Math.max(1, Math.round(a / hz)); i <= Math.min(spectrum.length - 1, Math.round(b / hz)); i++) p += 10 ** (spectrum[i] / 10); return p; };
  const low = band(200, 500), mid = band(500, 1100), high = band(1700, 3200), all = low + mid + high + 1e-12;
  return { round: ramp(low / all, 0.62, 0.88) * (1 - ramp(high / all, 0.01, 0.06)), wide: ramp(high / all, 0.06, 0.3) };
}
// Loudness with a floor that learns the room, so a fan does not hold his mouth open.
export function createLevel() {
  let floor = 0.006, level = 0;
  return (rms, gain, dt) => {
    floor += (rms < floor ? (rms - floor) * Math.min(1, dt * 4) : (Math.min(rms, 0.03) - floor) * Math.min(1, dt * 0.06));
    const v = clamp((rms - floor * 1.8 - 0.003) * gain * 11, 0, 1);
    level += (v - level) * (1 - Math.exp(-dt * (v > level ? 45 : 14)));
    return level < 0.02 ? 0 : level;
  };
}
export function createVoice({ onLost } = {}) {
  let stream = null, ctx = null, node = null, wave, spec, run = 0, level = createLevel(), last = 0, round = 0, wide = 0;
  function stop() { run++; node?.disconnect(); node = null; stream?.getTracks().forEach((t) => t.stop()); stream = null; }
  return {
    stop, get running() { return !!node; },
    async start(id) {
      stop(); const mine = run;
      const ask = (d) => navigator.mediaDevices.getUserMedia({ audio: { ...(d ? { deviceId: { exact: d } } : {}), echoCancellation: false, noiseSuppression: true, autoGainControl: false } });
      let got; try { got = await ask(id); } catch (err) { if (id && err.name === 'OverconstrainedError') got = await ask(''); else throw err; }
      if (mine !== run) { got.getTracks().forEach((t) => t.stop()); return false; }
      ctx ||= new AudioContext(); await ctx.resume();
      stream = got; got.getAudioTracks()[0].addEventListener('ended', () => { if (stream === got) { stop(); onLost?.(); } });
      const a = ctx.createAnalyser(); a.fftSize = 1024; a.smoothingTimeConstant = 0.4; ctx.createMediaStreamSource(got).connect(a);
      wave = new Float32Array(a.fftSize); spec = new Float32Array(a.frequencyBinCount); level = createLevel(); node = a; last = performance.now();
      return true;
    },
    read(gain = 1) {
      if (!node) return { mouth: 0, pucker: 0, wide: 0 };
      const now = performance.now(), dt = clamp((now - last) / 1000, 0.001, 0.2); last = now;
      node.getFloatTimeDomainData(wave); let sum = 0; for (const v of wave) sum += v * v;
      const mouth = level(Math.sqrt(sum / wave.length), gain, dt);
      node.getFloatFrequencyData(spec); const s = mouth > 0.05 ? shapeOf(spec, ctx.sampleRate / node.fftSize) : { round: 0, wide: 0 };
      round += (s.round - round) * Math.min(1, dt * 16); wide += (s.wide - wide) * Math.min(1, dt * 16);
      return { mouth: mouth * (1 - 0.45 * round), pucker: round * ramp(mouth, 0.05, 0.25), wide: wide * ramp(mouth, 0.05, 0.25) };
    },
  };
}
