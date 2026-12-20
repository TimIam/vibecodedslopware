// Keep the last manual neutral through tracking loss. Store pose measurements,
// never video. This gate does not change the avatar's motion mapping.
const axes = ['yaw', 'pitch', 'roll', 'tx', 'ty', 'tz'];
const valid = (p) => !!p && axes.every((key) => Number.isFinite(p[key]));
const diff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const stable = (a, b, calibration = false) =>
  Math.hypot(...axes.slice(0, 3).map((key) => diff(a[key], b[key]))) < (calibration ? .119 : .54) &&
  Math.hypot(a.tx - b.tx, a.ty - b.ty) < (calibration ? 2 : 7);
const front = (p) => Math.abs(p.yaw) < .20 && Math.abs(p.pitch) < .47 &&
  Math.abs(p.roll) < .47 && Math.max(p.blinkL ?? 0, p.blinkR ?? 0) < .48;
const median = (samples, key) => {
  const v = samples.map((p) => p[key]).sort((a, b) => a - b);
  const i = Math.floor(v.length / 2);
  return v.length % 2 ? v[i] : (v[i - 1] + v[i]) / 2;
};

export function createRecovery(saved) {
  let neutral = valid(saved) ? Object.fromEntries(axes.map((key) => [key, saved[key]])) : null;
  let raw, pending, acceptedAt, pendingAt, requested, firstAt, startedAt, samples = [], warning;
  const begin = (now) => {
    requested = now; samples = []; firstAt = undefined; pending = undefined; warning = undefined;
  };
  function reset() {
    raw = pending = acceptedAt = requested = firstAt = startedAt = warning = undefined;
    samples = [];
  }
  function tick(now, frame, sampled = true) {
    startedAt ??= now;
    let next = sampled && valid(frame) ? frame : null, savedPose;
    if (requested !== undefined) {
      if (now - requested > 4500) {
        requested = undefined; samples = []; warning = neutral ? 'kept' : 'uncalibrated';
      } else if (sampled) {
        if (!next || !front(next)) samples = [];
        else {
          if (!samples.length || !stable(samples[0], next, true) || now - firstAt > 1200) {
            samples = []; firstAt = now;
          }
          samples.push(next);
          if (samples.length >= 5 && now - firstAt >= 450) {
            neutral = Object.fromEntries(axes.map((key) => [key, median(samples, key)]));
            savedPose = neutral; warning = undefined; requested = undefined;
            samples = []; raw = next; acceptedAt = now; pending = undefined;
          }
        }
      }
    }
    if (sampled && !next) pending = undefined;
    if (next && !savedPose) {
      if ((raw && !stable(raw, next)) || (acceptedAt !== undefined && now - acceptedAt > 245)) {
        if (!pending || now - pendingAt > 1200 || !stable(pending, next)) {
          pending = next; pendingAt = now; next = null;
        }
      }
      if (next) {
        raw = next; acceptedAt = now; pending = undefined;
        if (warning === 'lost') warning = undefined;
      }
    }
    if (requested === undefined && now - (acceptedAt ?? startedAt) > 1600 && !warning) warning = 'lost';
    return { raw: acceptedAt !== undefined && now - acceptedAt <= 245 ? raw : null,
      neutral, savedPose, calibrating: requested !== undefined, warning };
  }
  return { begin, reset, tick, get neutral() { return neutral; },
    dismiss() { warning = undefined; } };
}
