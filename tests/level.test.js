import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP_IDS, getMap } from '../shared/maps/index.js';
import { levelOf } from '../shared/room.js';
import { rng } from '../shared/kit.js';
import { STAND, EYE } from '../shared/level.js';

for (const id of MAP_IDS) {
  test(`${id}: every hiding place and spawn can be walked to from home`, () => {
    const L = levelOf(id); assert.ok(L.spots.length >= 14, `${L.spots.length} spots`); assert.ok(L.spawns.length >= 10);
    for (const s of L.spots) { const p = L.nav.path(L.base, { x: s.ox, y: s.y, z: s.oz }); assert.ok(p, `spot ${s.id} ${s.kind}`); const e = p.at(-1); assert.ok(Math.hypot(e[0] - s.ox, e[2] - s.oz) < 0.9, `spot ${s.id} ${s.kind} is ${Math.hypot(e[0] - s.ox, e[2] - s.oz).toFixed(2)} m from the floor`); }
    for (const s of L.spawns) assert.ok(L.free(s.x, s.y, s.z), `spawn ${s.x},${s.z}`);
  });
  test(`${id}: nobody can walk out of the map or fall through it`, () => {
    const L = levelOf(id), R = rng(5), [x0, z0, x1, z1] = getMap(id).bounds;
    for (let k = 0; k < 40; k++) {
      const s = L.spawns[k % L.spawns.length], p = { x: s.x, y: s.y, z: s.z, vy: 0 }; let a = R() * 6.28;
      for (let i = 0; i < 900; i++) { if (R() < 0.04) a = R() * 6.28; L.move(p, Math.sin(a) * 0.27, Math.cos(a) * 0.27, 0.05, STAND); }
      assert.ok(p.x > x0 - 1 && p.x < x1 + 1 && p.z > z0 - 1 && p.z < z1 + 1 && p.y > -0.6, `ended at ${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`);
    }
  });
}
test('walls block sight and a clear floor does not', () => {
  const L = levelOf('house'), b = L.base; assert.ok(L.sees(b.x, b.y + EYE, b.z, b.x + 0.3, b.y + EYE, b.z)); assert.ok(!L.sees(b.x, b.y + EYE, b.z, b.x, b.y + EYE, b.z + 60) || L.def.outdoor);
});
