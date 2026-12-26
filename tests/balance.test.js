import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRoom } from './helpers.js';
import { PHASE } from '../shared/rules.js';
import { MAP_IDS } from '../shared/maps/index.js';

// Whole rounds between computer players. Hiding has to be worth trying, and so does seeking.
for (const [fill, least, most] of [[5, 0.25, 0.65], [9, 0.15, 0.55]]) test(`a fair share of hiders get away with ${fill} players`, () => {
  let away = 0, all = 0; for (let k = 0; k < 40; k++) {
    const g = makeRoom({ cfg: { map: MAP_IDS[k % MAP_IDS.length], fill, time: 180 } }, 300 + k), r = g.room, p = r.join({ name: 'A', key: 'k' }); r.msg(p.id, { t: 'start' }); r.msg(p.id, { t: 'ready' }); for (let n = 0; r.phase !== PHASE.END && n < 9000; n++) r.tick(0.05);
    const b = r.list.filter((q) => q.bot && !q.wasSeek); all += b.length; away += b.filter((q) => q.survived).length;
  }
  assert.ok(away / all > least && away / all < most, `${Math.round((away / all) * 100)}% got away`);
});
