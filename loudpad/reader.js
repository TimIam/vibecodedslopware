// Reads text aloud with the voices the browser offers (in Edge: Microsoft's natural voices and the ones in Windows).
import { pieces } from "./text.js";

const synth = window.speechSynthesis;

export class Reader {
  /** on: { place(sentence, word), state(name), trouble(message) } */
  constructor(on) {
    this.on = on; this.state = "idle"; this.voice = null; this.rate = 1; this.volume = 1;
    this.run = 0; this.list = []; this.i = 0; this.pos = 0;
  }
  start(text, from, to) {
    this.text = text; this.to = to;
    this.list = pieces(text, from, to); this.i = 0; this.pos = from;
    if (!this.list.length) return false;
    this.speak(0);
    return true;
  }
  set(state) { if (state !== this.state) { this.state = state; this.on.state(state); } }
  // Pausing cancels and remembers the word: the browser's own pause() gets stuck with online voices.
  speak(offset) {
    const run = ++this.run, p = this.list[this.i];
    synth.cancel();
    if (!p) { this.stop(); return; }
    this.pos = p.start + offset;
    const say = p.say.slice(offset);
    if (!/[\p{L}\p{N}]/u.test(say)) { this.i++; return this.speak(0); }
    const u = this.u = new SpeechSynthesisUtterance(say); // kept on `this`, or it can be collected before it ends
    if (this.voice) { u.voice = this.voice; u.lang = this.voice.lang; }
    u.rate = this.rate; u.volume = this.volume;
    let started = false;
    u.onstart = () => { if (run === this.run) { started = true; clearTimeout(this.timer); } };
    u.onboundary = (e) => {
      if (run !== this.run || (e.name && e.name !== "word")) return;
      const at = offset + e.charIndex, len = e.charLength || /^\S*/.exec(p.say.slice(at))[0].length;
      this.pos = p.start + at;
      this.on.place([p.start, p.end], [this.pos, this.pos + len]);
    };
    u.onend = () => { if (run === this.run) { clearTimeout(this.timer); this.i++; this.speak(0); } };
    u.onerror = (e) => { if (run === this.run) this.fail(e.error); };
    this.on.place([p.start, p.end], null);
    this.set("reading");
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { if (run === this.run && !started) this.fail("timeout"); }, 9000);
    synth.speak(u);
  }
  fail(why) {
    this.pause();
    this.on.trouble(why === "not-allowed" ? "The browser blocked the sound. Press Read again."
      : this.voice && !this.voice.localService ? "That online voice didn't answer. Check your internet connection, or pick a voice under “On this device”."
      : "That voice stopped working. Pick another one.");
  }
  pause() {
    if (this.state !== "reading") return;
    this.run++; clearTimeout(this.timer); synth.cancel(); this.set("paused");
  }
  resume() { if (this.state === "paused") this.speak(Math.max(0, this.pos - this.list[this.i].start)); }
  /** Voice or speed changed: carry on from the same word. */
  refresh() { if (this.state === "reading") this.speak(Math.max(0, this.pos - this.list[this.i].start)); }
  skip(by) {
    if (this.state === "idle") return;
    // Back goes to the start of this sentence first, like a music player.
    if (by < 0 && this.pos - this.list[this.i].start > 12) by = 0;
    this.i = Math.max(0, Math.min(this.list.length - 1, this.i + by));
    this.speak(0);
  }
  stop() { this.run++; clearTimeout(this.timer); synth.cancel(); this.set("idle"); }
}

export const canSpeak = !!synth && "SpeechSynthesisUtterance" in window;
export const allVoices = () => (canSpeak ? synth.getVoices() : []);
export const onVoices = (fn) => { if (canSpeak) synth.addEventListener("voiceschanged", fn); };

/** "Microsoft Aria Online (Natural) - English (United States)" becomes "Aria, English (United States)". */
export function voiceLabel(v) {
  const m = /^(Microsoft|Google)?\s*(.*?)(?:\s+Online)?(?:\s*\(Natural\))?(?:\s+-\s+(.*))?$/.exec(v.name);
  return m && m[2] ? `${m[1] === "Google" ? "Google " : ""}${m[2]}${m[3] ? `, ${m[3]}` : ` (${v.lang})`}` : v.name;
}

export function groupVoices(voices, lang = navigator.language || "en") {
  const base = lang.slice(0, 2).toLowerCase(), mine = (v) => v.lang.toLowerCase().startsWith(base);
  const rank = (v) => (v.lang.toLowerCase().replace("_", "-") === lang.toLowerCase() ? 0 : 1);
  const sort = (a, b) => rank(a) - rank(b) || a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name);
  return [
    ["Natural voices (online)", voices.filter((v) => !v.localService && mine(v)).sort(sort)],
    ["On this device", voices.filter((v) => v.localService && mine(v)).sort(sort)],
    ["Other languages (online)", voices.filter((v) => !v.localService && !mine(v)).sort((a, b) => a.lang.localeCompare(b.lang))],
    ["Other languages (on this device)", voices.filter((v) => v.localService && !mine(v)).sort((a, b) => a.lang.localeCompare(b.lang))],
  ].filter(([, list]) => list.length);
}
