#!/usr/bin/env node
// Writes the zones' quest lines (js/quest-lines.js, as js/net.js questRows makes them) into their migration.
//   node aisle-of-the-damned/tools/gen-zone-quests.mjs          rewrite supabase/migrations/20261225170000_aotd_zone_quests.sql
// Once that file is applied it is frozen: point MIGRATION at a new one. tools/quest-db.test.mjs fails when it is stale.
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as S from '../js/story.js';
import * as W from '../js/world.js';
import { questRows } from '../js/net.js';

export const MIGRATION = fileURLToPath(new URL('../../supabase/migrations/20261225170000_aotd_zone_quests.sql', import.meta.url));
const q = s => (s == null ? 'null' : `'${String(s).replaceAll("'", "''")}'`), arr = a => (a.length ? `array[${a.map(q).join(', ')}]::text[]` : `'{}'::text[]`);
export const addedRows = () => { const ids = new Set(W.QUESTS.filter(x => x.added && !x.siege).map(x => x.id)); return questRows(S, W).filter(r => ids.has(r.id)); };
export function sql() {
  const cols = ['title', 'line_kind', 'min_level', 'prereqs', 'gold', 'xp', 'xp_pct', 'reward_goods', 'repeat', 'min_secs'];
  return `-- Aisle of the Damned: enough quests in every zone to take a character from its first level to its last, and a quest that
-- sends them on to the next zone (Tim, 2026-12-25; docs/ROADS.md QUESTS). New rows only: the game that is live while this
-- is applied does not know them and is not touched. Safe to run again.
-- Written by aisle-of-the-damned/tools/gen-zone-quests.mjs from js/quest-lines.js; do not edit by hand.
insert into aotd.quests (id, ${cols.join(', ')}) values
${addedRows().map(r => `  (${[q(r.id), q(r.title), q(r.line_kind), r.min_level, arr(r.prereqs), r.gold, r.xp, r.xp_pct, `${q(JSON.stringify(r.reward_goods))}::jsonb`, q(r.repeat), r.min_secs].join(', ')})`).join(',\n')}
on conflict (id) do update set ${cols.map(c => `${c} = excluded.${c}`).join(', ')};
`;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { fs.writeFileSync(MIGRATION, sql()); console.log(`${addedRows().length} quests written`); }
