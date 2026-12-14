#!/usr/bin/env node
// Writes the-endgame-is-3d/assets/manifest.json: the list of GLBs the game should load (assets3d.js reads it, so a
// file that isn't there is never asked for). Run it after adding or removing a GLB:
//   node the-endgame-is-3d/tools/manifest.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets');
fs.mkdirSync(dir, { recursive: true });
const files = fs.readdirSync(dir).filter(f => /\.glb$/i.test(f)).sort();
const out = path.join(dir, 'manifest.json');
const json = JSON.stringify(files, null, 1) + '\n';
if (!fs.existsSync(out) || fs.readFileSync(out, 'utf8') !== json) fs.writeFileSync(out, json);
console.log(`manifest: ${files.length} GLB${files.length === 1 ? '' : 's'}${files.length ? ' (' + files.join(', ') + ')' : ''}`);
