// lets Node run the rules: site-absolute imports, and the same swaps the page's import map makes (../js/maps.js)
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
const ROOT = ${JSON.stringify(new URL('../../', import.meta.url).href)};
const SWAP = { 'the-endgame-is-me/js/world.js': 'the-endgame-is-we/js/world.js', 'the-endgame-is-me/js/props.js': 'the-endgame-is-we/js/props.js', 'the-endgame-is-me/js/tally.js': 'the-endgame-is-we/js/stubs.js', 'the-endgame-is-me/js/achievements.js': 'the-endgame-is-we/js/stubs.js' };
export async function resolve(s, c, next) {
  let u = s.startsWith('/') ? ROOT + s.slice(1) : /^\\.\\.?\\//.test(s) && c.parentURL ? new URL(s, c.parentURL).href : null;
  if (!u) return next(s, c);
  if (u.startsWith(ROOT)) { const r = u.slice(ROOT.length); if (SWAP[r]) u = ROOT + SWAP[r]; }
  return { url: u, shortCircuit: true, format: 'module' };
}
`));
