// The flight display. Builds its own markup and keeps it in step with a Flight.
import { fmtDur, PAD, DOCK } from "./flight.js"; import { MOONS, hyp, clamp, wrap, DAY } from "./phys.js"; import { drawMap, drawDial, drawPad } from "./map.js"; import { destMoon } from "./nav.js";
const $ = (s) => document.querySelector(s), num = (v, d = 0) => v.toLocaleString("en", { maximumFractionDigits: d, minimumFractionDigits: d }), km = (m) => (Math.abs(m) >= 1e6 ? `${num(m / 1000)} km` : Math.abs(m) >= 2000 ? `${num(m / 1000, 1)} km` : `${num(m)} m`);
export const NAMES = { HOLD: "Holding", ASCENT: "Ascent", TRIM: "Rounding the orbit", ORBIT: "In orbit", WAIT: "Waiting for the window", BURN: "Burn", TRANSIT: "Coasting", CAPTURE: "Capture", DESCENT: "Descent", FINAL: "Landing", RDV: "Chasing the transport", PROX: "Docking", BACKOFF: "Backing out" };
export const place = (d) => (d === "ship" ? "the Sidereus Nuncius" : d == null ? "nowhere" : MOONS[d].name);
export function build(root, on) {
  root.innerHTML = `<div class="pane" id="now"><b></b><span class="big"></span><p></p></div><div class="pane" id="mapBox"><canvas aria-label="Orbit map. Select to enlarge"></canvas></div>
  <div class="pane" id="bars">${[["prop", "Fuel"], ["hull", "Hull"], ["dose", "Dose"], ["herd", "Herd"]].map(([k, n]) => `<div data-k="${k}"><span>${n}</span><i><u></u></i><span></span></div>`).join("")}</div>
  <ul id="log" aria-live="polite"></ul><canvas id="pad" aria-hidden="true"></canvas>
  <div class="pane" id="stick"><div id="thr" aria-hidden="true"><i></i><u></u></div><canvas id="dial" aria-label="Attitude dial"></canvas><dl></dl></div>
  <div class="pane" id="keys"><div class="warp"><button data-a="slow" aria-label="Slower time">−</button><output id="warp">×1</output><button data-a="fast" aria-label="Faster time">+</button><button data-a="skip" aria-pressed="false">Skip ahead<kbd>Space</kbd></button></div>
  <button data-a="auto" aria-pressed="true">Autopilot<kbd>T</kbd></button><button data-a="hold" aria-pressed="false">Stay in orbit<kbd>G</kbd></button><button data-a="cellar" aria-pressed="false">Cellar<kbd>X</kbd></button><button data-a="cam">Camera<kbd>C</kbd></button><button data-a="menu">Menu<kbd>Esc</kbd></button></div>
  <div id="touch"><span><button data-h="left" aria-label="Turn left">◀</button><button data-h="right" aria-label="Turn right">▶</button></span><span><button data-h="down" aria-label="Less thrust">▼</button><button data-h="up" aria-label="More thrust">▲</button></span></div>`;
  root.onclick = (e) => { const a = e.target.closest("[data-a]"); if (a) return on(a.dataset.a); if (e.target.closest("#mapBox")) on("map"); };
  for (const b of root.querySelectorAll("[data-h]")) { const set = (v) => (e) => { e.preventDefault(); on("hold:" + b.dataset.h, v); }; b.onpointerdown = (e) => { b.setPointerCapture(e.pointerId); set(true)(e); }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = set(false); }
}
// What the pilot should be thinking about right now.
// Keyboard hints become button names on a touch screen.
const touch = matchMedia("(hover:none)").matches; export const hint = (s) => !touch ? s : s.replace(/A\/D turn, W\/S throttle/, "◀ ▶ turn, ▲ ▼ throttle").replace(/\bPress T\b/, "Tap Autopilot").replace(/\bPress G\b/, "Tap Stay in orbit").replace(/\bA and D\b/, "◀ and ▶").replace(/\bW\b/, "▲").replace(/\bS\b/, "▼");
export function advice(f) {
  const L = f.local(), go = f.node ? f.node.t0 - f.s.t : null, dv = Math.max(0, f.dvGo || 0), hand = !f.auto || f.glitch > 0; if (f.glitch > 0) return ["Computer rebooting", `${Math.ceil(f.glitch)} s`, "A/D turn, W/S throttle. Keep the white needle on the orange mark."]; if (f.dry) return ["Tanks dry", "", "Nothing left to steer with."];
  switch (f.prog) {
    case "ASCENT": return ["Ascent", `${num(Math.max(0, Math.sqrt(MOONS[f.s.f].mu / L.r) - L.ve))} m/s to orbit`, hand ? "Hold W for thrust. Turn with A and D so the needle follows the orange mark." : "The computer is pitching us over toward orbit."];
    case "TRIM": return ["Rounding the orbit", `${num(dv, 1)} m/s`, hand ? "The nose holds itself. Give short pushes of W." : "A small burn to make the orbit circular."];
    case "ORBIT": return ["In orbit", "", "Working out the next burn."];
    case "WAIT": return ["Waiting for the window", fmtDur(f.pd.wake - f.s.t), "Speed up time. If a storm comes, get into the cellar."];
    case "BURN": return [f.node?.kind || "Burn", go > 0 ? `in ${fmtDur(go)}` : `${num(dv)} m/s to go`, hand ? (go > 0 ? "The nose holds itself. Full throttle (W) when the count reaches zero." : "Throttle down (S) as the number nears zero, then cut.") : "Lighting on the mark."];
    case "TRANSIT": return ["Coasting", f.tArr ? `${place(destMoon(f.dest))} in ${fmtDur(f.tArr - f.s.t)}` : "", "Speed up time. Corrections are coming."];
    case "CAPTURE": return ["Capture burn", go > 0 ? `in ${fmtDur(go)}` : `${num(dv)} m/s to go`, hand ? "Engine on at zero, or we sail straight past." : "The one burn that cannot be late."];
    case "DESCENT": return f.pd.lit ? ["Braking", `${km(Math.abs(L.d))} to the pad`, hand ? "Needle on the orange mark, throttle on the orange tick." : "Engine on until we are over the pad."] : f.hold ? ["Staying in orbit", "", "Press G when you want to go down."] : ["Descent", `engine on in ${fmtDur(f.pd.eta || 0)}`, "Press G to stay up if there is a plume or a closed pad ahead."];
    case "FINAL": return ["Landing", `${num(-L.vr, 1)} m/s down${hand ? `, set ${num(f.sink, 1)}` : ""}`, hand ? "W slows the fall, S speeds it up. A and D tilt. Touch down under 2.5 m/s." : "Press T to land by hand: 15% extra on the cargo."];
    case "RDV": return ["Chasing the transport", go > 0 ? `burn in ${fmtDur(go)}` : f.pd.plan ? `meet in ${fmtDur(f.pd.plan.tArr - f.s.t)}` : "", "Lower orbits run faster. We catch up from below."];
    case "PROX": { const R = f.rel(), gap = -R.p[1] - DOCK; f.gap = gap; return ["Docking", `${km(gap)} below, ${num(R.v[1], 2)} m/s closing`, hand ? "W and S move us up and down, A and D sideways. Contact under 0.6 m/s." : "Press T to dock by hand: 15% extra on the cargo."]; }
    case "BACKOFF": return ["Backing out", km(-f.rel().p[1] - DOCK), "Clearing the transport before we light the engine."];
  } return ["", "", ""];
}
let slow = 0, logged = 0, last = null;
export function reset() { logged = -1; $("#log").innerHTML = ""; }
export function update(f, ui) {
  const L = f.local(), m = MOONS[f.s.f], [a, b, c] = advice(f); $("#now b").textContent = a; $("#now .big").textContent = b; $("#now p").textContent = hint(c); $("#warp").textContent = `×${num(Math.max(1, Math.round(f.eff || 1)))}`; const set = (k, v) => $(`#keys [data-a=${k}]`).setAttribute("aria-pressed", !!v); set("auto", f.auto); set("skip", ui.skip); set("hold", f.hold); set("cellar", f.shelter); $("#keys [data-a=hold]").hidden = !["DESCENT", "ORBIT", "WAIT", "TRIM", "CAPTURE", "TRANSIT"].includes(f.prog) || f.pd?.lit && f.prog === "DESCENT";
  $("#thr i").style.height = `${f.thr * 100}%`; const u = $("#thr u"); u.style.bottom = `${clamp(f.cue?.thr || 0, 0, 1) * 100}%`; u.hidden = f.auto && !f.glitch; drawDial($("#dial"), f); $("#hud").classList.toggle("seat", !!ui.seat); const prox = ["FINAL", "PROX"].includes(f.prog) || (f.prog === "DESCENT" && f.pd.lit && L.h < 6000), pc = $("#pad"); pc.hidden = !prox; if (prox) drawPad(pc, f);
  if (slow++ % 6 === 0 || last !== f) { last = f; const speed = hyp(f.s.u, f.s.v); $("#stick dl").innerHTML = (m ? [["Height", km(L.h)], ["Climb", `${num(L.vr, Math.abs(L.vr) < 100 ? 1 : 0)} m/s`], [f.alt < 30e3 ? "Over ground" : "Speed", `${num(f.alt < 30e3 ? L.vg : speed, Math.abs(L.vg) < 100 && f.alt < 30e3 ? 1 : 0)} m/s`], ["To pad", km(Math.abs(L.d))], ["Δv left", `${num(f.dvLeft)} m/s`]] : [["Jupiter", `${num(f.r / 1e6)} Mm`], ["Speed", `${num(speed / 1000, 1)} km/s`], ["Δv left", `${num(f.dvLeft)} m/s`]]).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
    const bar = (k, v, t, hot, show = true) => { const d = $(`#bars [data-k=${k}]`); d.hidden = !show; d.className = hot ? "hot" : ""; d.querySelector("u").style.width = `${clamp(v, 0, 1) * 100}%`; d.lastElementChild.textContent = t; }; bar("prop", f.prop / f.spec.propMax, `${num(f.prop / 1000, 1)} t`, f.prop < f.spec.propMax * 0.08); bar("hull", f.hull / 100, `${Math.round(f.hull)}%`, f.hull < 50); const D = f.dose * 1000; bar("dose", D / 150, `${num(D, D < 10 ? 1 : 0)}`, D > 100 || f.doseRate > 0.5); bar("herd", 1 - f.stress / 100, f.stress < 15 ? "calm" : f.stress < 50 ? "upset" : "panic", f.stress > 40, !!f.spec.live); drawMap($("#mapBox canvas"), f, f.dest == null ? null : destMoon(f.dest), ui.big && { system: ui.system }); }
  if (logged !== f.log.length) { logged = f.log.length; $("#log").innerHTML = f.log.slice(-4).map((l) => `<li class="l${l.level}">${l.text}</li>`).join(""); }
}
