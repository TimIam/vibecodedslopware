// The two switches only the 3D game has, next to Screen shake in the Controls panel: Hide controls (the picture of the
// keys or the controller at the lower right) and Hide chat (the raid's chat at the lower left). Kept between visits.

const KEYS = { hideControls: 'bosshours.hideControls', hideChat: 'bosshours.hideChat' };
export const options = {};
for (const k in KEYS) { options[k] = false; try { options[k] = localStorage.getItem(KEYS[k]) === '1'; } catch {} }

export function setOption(k, on) {
  options[k] = !!on;
  try { localStorage.setItem(KEYS[k], on ? '1' : '0'); } catch {}
  const box = document.getElementById(k);
  if (box) box.checked = options[k];
}
export function wireOptions(sound = () => {}) {
  for (const k in KEYS) {
    const box = document.getElementById(k);
    if (!box) continue;
    box.checked = options[k];
    box.addEventListener('change', () => { setOption(k, box.checked); sound(); });
  }
}
