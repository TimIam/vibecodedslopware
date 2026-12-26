// Rebuilds the icon and the sign-in picture: public/icon.svg, public/cords.svg.   node tools/art.mjs
import fs from "node:fs";
const pub = new URL("../public/", import.meta.url);
const out = (f, s) => fs.writeFileSync(new URL(f, pub), s);

// A cord making an S between two sockets.
out("icon.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="#1b1d17"/><g fill="#0d0e0a" stroke="#4a4e3f" stroke-width="3"><circle cx="46" cy="17" r="7"/><circle cx="18" cy="47" r="7"/></g><path d="M46 17C30 8 14 16 21 27s28 6 25 18-20 10-28 2" fill="none" stroke="#ff7a3d" stroke-width="7" stroke-linecap="round"/><path d="M45 15.500C30 7 13 16 20 26" fill="none" stroke="#ffc3a4" stroke-width="1.600" stroke-linecap="round" opacity=".8"/></svg>`);

// A patch bay with cords strung across it.
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const W = 1000, H = 1200, cols = 9, rows = 11, dx = W / cols, dy = H / rows;
const at = (c, r) => [dx * (c + 0.5), dy * (r + 0.5)];
let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><rect width="${W}" height="${H}" fill="#14160f"/>`;
for (let r = 0; r < rows; r++) {
  if (r % 2 === 0) s += `<rect x="14" y="${r * dy + 8}" width="${W - 28}" height="${dy * 2 - 16}" rx="10" fill="#1b1e16"/>`;
}
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const [x, y] = at(c, r); s += `<circle cx="${x}" cy="${y}" r="17" fill="#2b2f24"/><circle cx="${x}" cy="${y}" r="10" fill="#0b0c08"/>`; }
const cords = [[0, 1, 5, 3, "#ff7a3d"], [2, 0, 7, 5, "#3fb8ae"], [1, 4, 6, 8, "#f2c14e"], [3, 6, 8, 2, "#ff7a3d"], [0, 8, 4, 5, "#e86a8a"], [5, 9, 8, 7, "#3fb8ae"], [2, 9, 7, 10, "#ff7a3d"], [4, 1, 8, 0, "#f2c14e"], [1, 6, 3, 10, "#8fa06a"]];
for (const [a, b, c, d, col] of cords) {
  const [x1, y1] = at(a, b), [x2, y2] = at(c, d), sag = 130 + rnd() * 170, p = `M${x1} ${y1}C${x1 + 30 + rnd() * 60} ${y1 + sag} ${x2 - 30 - rnd() * 60} ${y2 + sag} ${x2} ${y2}`;
  s += `<g fill="none" stroke-linecap="round"><path d="${p}" stroke="#000" stroke-opacity=".45" stroke-width="17" transform="translate(5 11)"/><path d="${p}" stroke="${col}" stroke-width="13"/><path d="${p}" stroke="#fff" stroke-opacity=".3" stroke-width="2.500" transform="translate(-2 -3)"/></g>`;
  for (const [x, y] of [[x1, y1], [x2, y2]]) s += `<circle cx="${x}" cy="${y}" r="15" fill="${col}"/><circle cx="${x}" cy="${y}" r="15" fill="#000" fill-opacity=".28"/><circle cx="${x}" cy="${y}" r="6" fill="#d9d6cd"/>`;
}
out("cords.svg", s + "</svg>");
