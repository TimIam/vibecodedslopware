// Run with --write to update only the generated block. Without it, check for drift.
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { TOWN } from '../js/game.js';
import { ZONE } from '../js/world.js';
import { buildZone, TOWN_BLOCKERS } from '../js/zone.js';

const migration = fileURLToPath(new URL('../../supabase/migrations/20261220233502_aotd_field_terrain.sql', import.meta.url));

export function terrainRows() {
  const rocks = [], gates = [];
  function obstacle(zone, x, z, r) {
    if (![x,z,r].every(Number.isFinite) || r <= 0 || r > 6) throw Error('Invalid radius or position in ' + zone);
    rocks.push([zone,x,z,r]);
  }
  for (const zone of Object.keys(ZONE)) {
    const field = buildZone(zone);
    for (const b of field.blockers) obstacle(zone,b.x,b.z,b.r);
    for (const d of field.dungeons) gates.push([zone,'dungeon',d.x,d.z,d.x+2,d.z+2]);
    for (const n of field.npcs.filter(n=>n.kind === 'store')) gates.push([zone,'shop',n.x,n.z,null,null]);
  }
  for (const b of TOWN_BLOCKERS) obstacle('town',b.x,b.z,b.r);
  for (const b of TOWN.spots) if (b.r > 1) obstacle('town',b.x,b.z,b.r);
  for (const [x,z] of TOWN.houses) {
    obstacle('town',x,z,3.6);
    const door = z + (z>0 ? -5 : 5);
    gates.push(['town','visit',x,door,x,door]);
  }
  for (const [id,kind,dx,dz] of [['store','shop',0,1.5], ['cellar','dungeon',0,1.5], ['duel','duel',0,2]]) {
    const [x,z] = TOWN.spots.find(s=>s.id===id).door;
    gates.push(['town',kind,x,z,id==='duel' ? 0 : x,id==='duel' ? 2 : z+dz]);
  }
  return {rocks,gates};
}

export function generateTerrain() {
  const {rocks,gates} = terrainRows();
  const values = rows => rows.map(row => '  (' + row.map(n=>n==null ? 'null' :
    typeof n==='string' ? "'" + n.replaceAll("'","''") + "'" : +n.toFixed(8)).join(',') + ')').join(',\n') + ';';
  return ['-- BEGIN GENERATED TERRAIN', 'insert into aotd.terrain values',values(rocks),
    'insert into aotd.room_gates values',values(gates),'-- END GENERATED TERRAIN'].join('\n');
}

export function checkTerrain(write = false) {
  const source = fs.readFileSync(migration, 'utf8').replaceAll('\r\n','\n');
  const match = /-- BEGIN GENERATED TERRAIN[\s\S]*?-- END GENERATED TERRAIN/;
  if (!match.test(source)) throw Error('Terrain data block missing');
  const next = source.replace(match,generateTerrain());
  if (source === next) return;
  if (!write) throw Error('Terrain differs from the game. Generate the revised geometry in a new migration for released worlds.');
  fs.writeFileSync(migration,next);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  checkTerrain(process.argv.includes('--write'));
  console.log('Terrain matches zone.js and game.js');
}
