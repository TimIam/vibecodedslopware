// The machines come from the cards on the home page, so a new game gets a cabinet as soon as it has a card.

export const ZONES = [
  { id: 'multi', name: 'Multiplayer', color: '#2de2e6' },
  { id: 'action', name: 'Action', color: '#ff3864' },
  { id: 'reverse', name: 'Reverse Games', color: '#b45cff' },
  { id: 'sim', name: 'Simulators', color: '#3da5ff' },
  { id: 'adventure', name: 'Quests & Puzzles', color: '#ffb000' },
  { id: 'strategy', name: 'Strategy & Idle', color: '#3dff8f' },
  { id: 'desktop', name: 'Screensavers', color: '#7c6cff' },
  { id: 'album', name: 'Album Games', color: '#ff6ad5' },
  { id: 'toys', name: 'Toys & Tools', color: '#ffe66d' },
  { id: 'wow', name: 'WoW Addons', color: '#ff8a1f' },
];

function zoneOf(cats) {
  const has = (k) => cats.includes(k);
  if (has('wow')) return 'wow';
  if (has('desktop')) return 'desktop';
  if (!has('games')) return 'toys';
  if (has('album')) return 'album';
  if (has('multiplayer')) return 'multi';
  if (has('reverse')) return 'reverse';
  if (has('action')) return 'action';
  if (has('sim')) return 'sim';
  if (has('strategy') || has('idle')) return 'strategy';
  return 'adventure';
}

const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();

export function parseCards(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const seen = new Set();
  const games = [];
  for (const a of doc.querySelectorAll('a.card')) {
    const href = a.getAttribute('href') || '';
    const slug = href.match(/^\/([^/?#]+)\/?$/)?.[1];
    if (!slug || seen.has(slug) || a.classList.contains('soon')) continue;
    seen.add(slug);
    const icon = a.querySelector('.icon');
    const img = icon?.querySelector('img');
    const cats = (a.dataset.cats || '').split(/\s+/).filter(Boolean);
    games.push({
      slug,
      href: `/${slug}/`,
      name: clean(a.querySelector('h2')?.textContent) || slug,
      blurb: clean(a.querySelector('p')?.textContent),
      tag: clean(a.querySelector('.tag')?.textContent),
      emoji: img ? '' : clean(icon?.textContent),
      iconSrc: img?.getAttribute('src') || '',
      zone: zoneOf(cats),
    });
  }
  return games;
}

export async function loadGames() {
  const [html, shots] = await Promise.all([
    fetch('/', { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(`home page ${r.status}`); return r.text(); }),
    fetch('/the-arcade/screens/index.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : [])).catch(() => []),
  ]);
  const have = new Set(shots);
  const games = parseCards(html);
  if (!games.length) throw new Error('no machines found on the home page');
  // Release dates from apps.js (loaded by the page) mark the newest machines.
  const stats = window.SLOPWARE?.apps || {};
  for (const g of games) {
    g.shot = have.has(g.slug) ? `/the-arcade/screens/${g.slug}.webp` : '';
    const versions = stats[g.slug]?.versions;
    g.released = versions?.length ? Date.parse(versions[0].date) : 0;
  }
  const newest = Math.max(0, ...games.map((g) => g.released));
  for (const g of games) g.isNew = g.released > 0 && newest - g.released < 8 * 864e5;
  return games;
}
