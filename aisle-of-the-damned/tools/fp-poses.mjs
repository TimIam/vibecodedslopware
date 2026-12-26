// The hero held in a pose in first person, for tools/fp-shots.mjs (pictures) and tools/fp-check.mjs (where the elbows are).
export const RACES = ['hearthfolk', 'mosskin', 'brassborn', 'tuskling', 'glimmerfae'];
export const CLASSES = ['bouncer', 'butcher', 'shift_lead', 'shoplifter', 'stocker', 'greeter', 'mender', 'wrangler', 'hexer', 'auditor'];
export const STATES = {      // what js/chars.js is told to show (Char.force)
  idle: { speed: 0, guard: 0 }, guard: { speed: 0, guard: 1 }, walk: { speed: 2.4, guard: 0, phase: 1.2 }, walk2: { speed: 2.4, guard: 0, phase: 4.4 }, run: { speed: 6.2, guard: 0, phase: 1.2 }, run2: { speed: 6.2, guard: 0, phase: 4.4 },
  wind: { speed: 0, guard: 1, atk: 0.2 }, strike: { speed: 0, guard: 1, atk: 0.36 }, after: { speed: 0, guard: 1, atk: 0.6 }, cast: { speed: 0, guard: 0, cast: true }, hit: { speed: 0, guard: 1, hit: 0.3 },
};
// (runs in the page) the bones and the arms are moved on by themselves, without a picture each time
export function pose({ state, look = null, pitch = 0.05, fov = 74, js = null }) {
  const A = window.__ad, o = A.heroObj(), c = o.userData.char, h = A.G.hero; A.rig.fov = fov; A.camMode('first', 0.785, pitch); A.closeModals(); if (look) o.userData.ent && (c.force = { look }); A.render();
  const run = (s, n) => { c.force = look ? { ...s, look } : s; const moving = s.speed > 0; for (let i = 0; i < n; i++) { c.update(1 / 30, true); A.fp.update(1 / 30, o, { gone: true, show: true, moving, look: [A.rig.yaw, A.rig.pitch], cast: !!s.cast }); } };
  run({ speed: 0, guard: 0 }, 40); if (state.guard) run({ speed: 0, guard: 1 }, 40); run(state, state.atk != null ? 4 : 40); if (js) (0, eval)(js);
  return { x: h.x, z: h.z };
}
