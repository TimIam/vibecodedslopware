// Pure text helpers: file encodings, and cutting text into pieces the voice can speak. Tested by tools/check.mjs.

const HI = "€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ"; // Windows-1252, 0x80 to 0x9f

export const ENCODINGS = { utf8: "UTF-8", utf8bom: "UTF-8 with BOM", utf16le: "UTF-16 LE", utf16be: "UTF-16 BE", ansi: "ANSI" };
export const EOLS = { crlf: "Windows (CRLF)", lf: "Unix (LF)", cr: "Macintosh (CR)" };
const EOL_CHARS = { crlf: "\r\n", lf: "\n", cr: "\r" };

export function decode(bytes) {
  let enc = "utf8", raw;
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) enc = "utf8bom";
  else if (bytes[0] === 0xff && bytes[1] === 0xfe) enc = "utf16le";
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) enc = "utf16be";
  if (enc === "utf16le" || enc === "utf16be") raw = new TextDecoder(enc === "utf16le" ? "utf-16le" : "utf-16be").decode(bytes);
  else {
    try { raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
    catch { enc = "ansi"; raw = Array.from(bytes, (b) => (b >= 0x80 && b < 0xa0 ? HI[b - 0x80] : String.fromCharCode(b))).join(""); }
  }
  const first = /\r\n|\n|\r/.exec(raw)?.[0];
  return { text: raw.replace(/\r\n|\r/g, "\n"), enc, eol: first === "\n" ? "lf" : first === "\r" ? "cr" : "crlf" };
}

/** Returns bytes, or null when the text has characters ANSI cannot hold. */
export function encode(text, enc, eol) {
  const s = text.replace(/\n/g, EOL_CHARS[eol]);
  if (enc === "utf8") return new TextEncoder().encode(s);
  if (enc === "utf8bom") return new TextEncoder().encode("\ufeff" + s);
  if (enc === "ansi") {
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i), h = HI.indexOf(s[i]);
      if (h >= 0) out[i] = 0x80 + h;
      else if (c < 0x80 || (c >= 0xa0 && c < 0x100)) out[i] = c;
      else return null;
    }
    return out;
  }
  const out = new Uint8Array(2 + s.length * 2), view = new DataView(out.buffer), little = enc === "utf16le";
  view.setUint16(0, 0xfeff, little);
  for (let i = 0; i < s.length; i++) view.setUint16(2 + i * 2, s.charCodeAt(i), little);
  return out;
}

export const MAX_PIECE = 280; // long pieces make some voices stop partway
const SPOKEN = /[\p{L}\p{N}]/u;

/** Cuts text[from, to) into sentences: [{ start, end, say }]. `say` is the same length as the slice, so positions line up. */
export function pieces(text, from = 0, to = text.length) {
  const out = [];
  // A line that carries on in lower case is a hard-wrapped paragraph, not a new sentence.
  const joined = text.slice(from, to).replace(/([^\s])\n(?=\p{Ll})/gu, "$1 ");
  const cutter = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: "sentence" }) : null;
  const add = (start, s) => {
    while (s.length > MAX_PIECE) {
      const head = s.slice(0, MAX_PIECE);
      let cut = Math.max(head.lastIndexOf(", "), head.lastIndexOf("; "), head.lastIndexOf(": ")) + 1;
      if (cut < 80) cut = head.lastIndexOf(" ");
      if (cut < 1) cut = /[\ud800-\udbff]$/.test(head) ? MAX_PIECE - 1 : MAX_PIECE;
      push(start, s.slice(0, cut)); start += cut; s = s.slice(cut);
    }
    push(start, s);
  };
  const push = (start, s) => {
    const lead = s.length - s.trimStart().length, body = s.trim();
    if (SPOKEN.test(body)) out.push({ start: start + lead, end: start + lead + body.length, say: body });
  };
  let at = from;
  for (const line of joined.split("\n")) {
    if (cutter) for (const g of cutter.segment(line)) add(at + g.index, g.segment);
    else for (const m of line.matchAll(/[^.!?]+[.!?]*\s*|[.!?]+/g)) add(at + m.index, m[0]);
    at += line.length + 1;
  }
  return out;
}

export function lineCol(text, pos) {
  let line = 1, last = -1, i = -1;
  while ((i = text.indexOf("\n", i + 1)) !== -1 && i < pos) { line++; last = i; }
  return { line, col: pos - last };
}
