// Run node stage.mjs first, then node itch.mjs [output.zip] with Node 22+.
// Only app/game is exported. Keep the Steam launcher and DLC out of the web build.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';

const here = path.dirname(fileURLToPath(import.meta.url));
const game = path.join(here, 'app', 'game');
const out = path.resolve(process.argv[2] || path.join(here, 'dist', 'endgame-itch.zip'));
const story = 'the-endgame-is-3d';
const free = '<meta name="endgame-free">';
const files = new Map();

// itch serves each upload below a different path. Place the Storybook document
// at the ZIP root and keep its original base for relative links, CSS and images.
for (const file of fs.readdirSync(game, { recursive: true }).sort()) {
  const src = path.join(game, file);
  if (!fs.statSync(src).isFile()) continue;
  let name = file.split(path.sep).join('/');
  if (name.startsWith(story + '/assets/') && name.split('/').length > 3 || name.startsWith(story + '/assets-real/') || name === story + '/moonrise.webp') {
    throw Error('Unexpected DLC asset in the free game: ' + name);
  }
  let data = fs.readFileSync(src);
  if (name === 'index.html') {
    name = 'classic.html';
    data = Buffer.from(data.toString().replace('<head>', '<head>\n' + free));
  } else if (name === story + '/index.html') {
    name = 'index.html';
    data = Buffer.from(data.toString()
      .replace('<head>', '<head>\n' + free + '\n<base href="./' + story + '/">')
      .replaceAll('"/the-endgame-is-me/', '"../')
      .replaceAll('"/the-endgame-is-3d/', '"./')
      .replaceAll('"/fonts/', '"../fonts/')
      .replace('"/splash.js"', '"../splash.js"')
      .replace('"/index.html"', '"../classic.html"'));
  } else if (name === 'js/graphics.js') {
    // This module runs in both documents. Anchor cross-game navigation and the
    // picker thumbnails to the module itself, independent of the current base.
    data = Buffer.from(data.toString()
      .replaceAll("'/the-endgame-is-me/graphics/'", "new URL('../graphics/', import.meta.url).href")
      .replaceAll(/'\/(?:index\.html|the-endgame-is-me\/)'/g, "new URL('../classic.html', import.meta.url).href")
      .replaceAll("'/the-endgame-is-3d/'", "new URL('../index.html', import.meta.url).href"));
  } else if (name.startsWith(story + '/js/')) {
    const shared = path.posix.relative(path.posix.dirname(name), 'js');
    data = Buffer.from(data.toString()
      .replaceAll('/the-endgame-is-me/js/', shared + '/')
      .replaceAll("'/the-endgame-is-3d/assets/'", "new URL('../assets/', import.meta.url).href"));
  }
  if (files.has(name)) throw Error('Duplicate web build path: ' + name);
  files.set(name, data);
}
for (const page of ['index.html', 'classic.html']) {
  if (!files.get(page)?.includes(free)) throw Error('Missing free edition flag on ' + page);
}
for (const file of ['js/edition.js', 'graphics/chooser.css', story + '/assets/boss.glb', story + '/js/main3d.js']) {
  if (!files.has(file)) throw Error('Missing ' + file + '. Run node stage.mjs first.');
}

// Small, deterministic ZIP32 using Node's built-in zlib on all three platforms.
const parts = [], directory = [];
let offset = 0;
for (const [name, data] of files) {
  const filename = Buffer.from(name), body = deflateRawSync(data, { level: 9 });
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50);
  local.writeUInt16LE(20, 4); local.writeUInt16LE(0x800, 6); // ZIP 2.0, UTF-8 names
  local.writeUInt16LE(8, 8); local.writeUInt16LE(33, 12); // Deflate, Jan 1 1980
  local.writeUInt32LE(crc32(data), 14);
  local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(filename.length, 26);
  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50); entry.writeUInt16LE(20, 4);
  local.copy(entry, 6, 4); // Same metadata as the per-file header
  entry.writeUInt32LE(offset, 42);
  parts.push(local, filename, body);
  directory.push(entry, filename);
  offset += local.length + filename.length + body.length;
}
const central = Buffer.concat(directory), end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50);
end.writeUInt16LE(files.size, 8); end.writeUInt16LE(files.size, 10);
end.writeUInt32LE(central.length, 12); end.writeUInt32LE(offset, 16);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.concat([...parts, central, end]));
console.log('Packaged', files.size, 'files in', out);
