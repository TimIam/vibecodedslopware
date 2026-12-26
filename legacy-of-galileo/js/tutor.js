// The guide to a probe drop: one card at a time beside the thing it explains. She hangs where she is while a card is up.
const START = [
  ["#dive .left", "Where she is", "She comes in at 47 km/s. Watch the braking, in g, and what is left of the heat shield. Below the clouds this panel turns to pressure, heat and hull load."],
  ["#game", "Heavy end first", "The blunt cone leads and the air piles up in front of it. That glowing layer is hotter than the Sun's face, and it stays just off the shield. Drag to look round her, and use the wheel or pinch to come closer."],
  ["#act", "One button", "It does the next thing: parachute, then drop the heat shield, then cut the parachute. It stays grey until a canopy would survive."],
  ["#sig", "The signal home", "How well the relay ship hears her. Gas swallows the signal as she sinks. At nothing, the flight is over, whatever shape she is in."],
  ["#dish", "Keep the dot in the ring", "The dot is where her dish points and the middle is the relay. Turbulence knocks it off. Push back with the arrow keys, or drag inside the circle."],
  ["#dview", "Two ways to look", "Camera (C) puts you inside her. Thermal (V) shows heat instead of light: dark is cold, white is hot, and the scale at the side says how hot."],
];
// Shown once each, when they come true: [key, when, where, title, text, still true?]
const LATER = [
  ["fire", (D) => D.marks.fire && !D.over, "#sig", "Blackout", "The hot layer round her blocks radio, so the signal drops to nothing. It comes back by itself in a few seconds. There is nothing to do but wait."],
  ["chute", (D) => D.phase === "entry" && D.v < 3000 && D.mach < 1, "#act", "Parachute, now", "She is slower than sound. Press the button or Space. Above Mach 1.35 the canopy tears, and too late means she falls fast through the part worth hearing.", (D) => D.phase === "entry"],
  ["shield", (D) => D.stage === 1 && D.t > D.tc + 50, "#act", "Drop the heat shield", "It has done its work and it covers the instruments. Press the button to let it fall away.", (D) => D.stage === 1],
  ["cut", (D) => D.stage === 2 && D.bar > 1.5, "#act", "When to cut the parachute", "Under the parachute she sinks slowly, sends plenty, and slowly warms through. Cut loose and she falls faster and deeper, but the ride is rougher. The relay sets after 96 minutes, so you cannot hang here for ever.", (D) => D.stage === 2],
  ["dark", (D) => D.bar > 45 && !D.over, "#dview", "The light is going", "Sunlight does not reach much deeper. Try Thermal (V): down here the gas is hotter than she is."],
  ["hull", (D) => D.strain > 0.6 && !D.over, "#dive .left", "Hull load", "Pressure against what the hull is rated for. She groans at 80%, buckles at 100% and folds soon after that. Everything sent before then counts."],
];
export class Tutor {
  constructor(root) { this.root = root; this.on = false; this.q = []; this.seen = new Set(); this.card = null; root.insertAdjacentHTML("beforeend", `<div id="spot" hidden></div><div id="tutor" class="pane" role="dialog" aria-labelledby="ttl" hidden><b id="ttl"></b><p></p><div><button data-next></button><button data-skip>Turn the guide off</button><span></span></div></div>`); this.box = root.querySelector("#tutor"); this.spot = root.querySelector("#spot"); this.box.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; if ("skip" in b.dataset) { this.on = false; this.q = []; this.onoff?.(); } this.next(); }; }
  begin() { this.on = true; this.q = START.map((c, i) => ({ c, n: i + 1 })); this.next(); }
  get open() { return !!this.card; }
  next() { this.card = this.q.shift() || null; this.show(); }
  show() { const k = this.card; this.box.hidden = this.spot.hidden = !k; if (!k) return; const [at, title, text] = k.c, b = this.box; b.querySelector("b").textContent = title; b.querySelector("p").textContent = text; b.querySelector("[data-next]").textContent = k.n && this.q.length ? "Next" : k.n ? "Let her fall" : "Go on"; b.querySelector("span").textContent = k.n ? `${k.n} of ${START.length}` : ""; this.at = at; this.place(); b.querySelector("[data-next]").focus({ preventScroll: true }); }
  // Beside its subject, whichever side has room
  place() { const R = this.root.getBoundingClientRect(), whole = this.at === "#game", el = document.querySelector(this.at), r = whole ? { left: R.left + R.width / 2 - 130, top: R.top + R.height / 2 - 130, width: 260, height: 260 } : el.getBoundingClientRect(), b = this.box.getBoundingClientRect(), S = this.spot.style, x = r.left - R.left, y = r.top - R.top, m = 14; Object.assign(S, { left: `${x - 6}px`, top: `${y - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` }); this.spot.classList.toggle("round", whole);
    let X = x + r.width + m + 6, Y = y; if (X + b.width > R.width - 8) X = x - b.width - m - 6; if (X < 8) { X = Math.max(8, Math.min(R.width - b.width - 8, x + r.width / 2 - b.width / 2)); Y = y + r.height + m + 6; if (Y + b.height > R.height - 8) Y = y - b.height - m - 6; } this.box.style.left = `${X}px`; this.box.style.top = `${Math.max(8, Math.min(R.height - b.height - 8, Y))}px`; }
  // Each frame. True while she should hang still.
  tick(D) { if (this.card) { const live = this.card.c[3]; if (live && !live(D)) this.next(); else this.place(); return !!this.card; } if (!this.on) return false; for (const [k, when, ...c] of LATER) if (!this.seen.has(k) && when(D)) { this.seen.add(k); this.q.push({ c }); this.next(); return true; } return false; }
}
