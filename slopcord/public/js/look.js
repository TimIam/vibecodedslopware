// Themes. A theme is light or dark, a hue, how strong that hue is, and the colour of the cords.
// Everything else in style.css is worked out from those, so a made-up one always hangs together.
import { store } from "./util.js";

export const THEMES = {
  patchbay: { name: "Patchbay", mode: "dark", hue: 120, tint: 0.014, cord: "#ff7a3d" },
  rack: { name: "Rack", mode: "light", hue: 130, tint: 0.012, cord: "#c9430f" },
  deep: { name: "Deep water", mode: "dark", hue: 215, tint: 0.035, cord: "#3fd0c9" },
  cherry: { name: "Cherry", mode: "dark", hue: 15, tint: 0.03, cord: "#ff6b81" },
  violet: { name: "Ultraviolet", mode: "dark", hue: 300, tint: 0.045, cord: "#c79bff" },
  black: { name: "Blackout", mode: "black", hue: 120, tint: 0, cord: "#f2c14e" },
  peach: { name: "Peach", mode: "light", hue: 40, tint: 0.03, cord: "#b8325e" },
};
export const look = () => ({ theme: "patchbay", own: { mode: "dark", hue: 160, tint: 0.03, cord: "#f2c14e" }, size: 16, tight: false, ...store.get("look", {}) });
export const setLook = (p) => { store.set("look", { ...look(), ...p }); applyLook(); };

const bright = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export function applyLook() {
  const l = look(), t = l.theme === "own" ? l.own : THEMES[l.theme] || THEMES.patchbay, root = document.documentElement;
  root.dataset.mode = t.mode;
  root.classList.toggle("tight", l.tight);
  for (const [k, v] of Object.entries({ "--hue": t.hue, "--tint": t.tint, "--cord": t.cord, "--on-cord": bright(t.cord) > 0.22 ? "#17130f" : "#ffffff", "--size": l.size + "px" })) root.style.setProperty(k, v);
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.body || root).backgroundColor;
}
