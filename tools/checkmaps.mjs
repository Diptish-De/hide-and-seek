// Sanity checks for every map: materials exist, every hiding spot and spawn is reachable. `--draw` prints the walkable grid.
import { getMap, MAP_IDS } from '../shared/maps/index.js';
import { Level } from '../shared/level.js';
import { MATERIALS } from '../shared/materials.js';
let bad = 0; const fail = (...a) => { bad++; console.log('  !!', ...a); };
for (const id of MAP_IDS) {
  const m = getMap(id), l = new Level(m), t = performance.now(), n = l.nav;
  console.log(id, `solids ${m.solids.length} boxes ${m.boxes.length} props ${m.props.length} spots ${m.spots.length} spawns ${m.spawns.length} nav ${n.n} in ${(performance.now() - t).toFixed()}ms`);
  for (const b of m.boxes) for (const x of [b.mat, ...Object.values(b.faces || {})]) if (!MATERIALS[x]) fail('material', x);
  for (const f of m.fx) for (const x of [f.mat, f.door]) if (x && !MATERIALS[x]) fail('material', x);
  for (const s of m.spots) {
    const e = n.path(l.base, { x: s.ox, y: s.y, z: s.oz })?.at(-1);
    if (!e || Math.hypot(e[0] - s.ox, e[2] - s.oz) > 0.45 || Math.abs(e[1] - s.y) > 0.35) fail('spot unreachable', s.id, s.kind, s.ox.toFixed(2), s.y, s.oz.toFixed(2), 'got', e?.map((v) => v.toFixed(1)).join());
  }
  for (const s of m.spawns) if (!l.free(s.x, s.y, s.z) || !n.path(l.base, s)) fail('spawn blocked', s.x, s.z);
  if (m.spawns.length < 11) fail('needs 11 spawns');
  if (process.argv.includes('--draw')) for (const y of new Set([0, ...m.spots.map((s) => s.y)])) {
    const [x0, z0, x1, z1] = m.bounds; console.log('level', y);
    for (let j = Math.floor(z0 / 0.3); j <= z1 / 0.3; j++) { let r = ''; for (let i = Math.floor(x0 / 0.3); i <= x1 / 0.3; i++) { const h = n.at.get(i * 65536 + j)?.find((a) => Math.abs(n.y[a] - y) < 1.4); r += h === undefined ? '·' : Math.abs(n.y[h] - y) < 0.05 ? '#' : '^'; } console.log(r); }
  }
}
process.exit(bad ? 1 : 0);
