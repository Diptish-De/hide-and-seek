import test from 'node:test';
import assert from 'node:assert/strict';
import { awards, tally, watch } from '../shared/awards.js';
import { PHASE } from '../shared/rules.js';
import { makeRoom } from './helpers.js';

const person = (id, o = {}, did = {}) => ({ id, role: 'hide', x: 0, z: 0, flags: 0, near: 99, finds: 0, ducks: 0, boos: 0, wasSeek: false, survived: false, ...o, did: { ...tally(), ...did } });

test('walking counts, being moved across the map does not', () => {
  const p = person(1); for (let i = 0; i <= 20; i++) { p.x = i * 0.1; watch(p, 0.05, true); } assert.ok(Math.abs(p.did.walk - 2) < 0.01); p.x = 30; watch(p, 0.05, true); assert.ok(p.did.walk < 2.01);
  for (let i = 0; i < 40; i++) watch(p, 0.05, true); assert.ok(p.did.still > 1.9); p.x += 0.1; watch(p, 0.05, true); assert.equal(p.did.now, 0);
});
test('nobody gets two awards and nothing dull is mentioned', () => {
  const list = [person(1, { ducks: 4, boos: 3 }, { kicks: 9, jumps: 30 }), person(2, { survived: true }, { near: 0.7 }), person(3)]; const a = awards(list);
  assert.equal(new Set(a.map((x) => x.id)).size, a.length); assert.ok(!a.some((x) => x.id === 3)); assert.deepEqual(a.find((x) => x.id === 2), { id: 2, k: 'near', v: 0.7 });
});
test('last one standing only when everybody was found', () => {
  const a = person(1, { foundAt: 1, lasted: 90 }), b = person(2, { survived: true }); assert.ok(!awards([a, b]).some((x) => x.k === 'last')); assert.equal(awards([a])[0].k, 'last');
});
test('real rounds hand out a few awards, to people who were there', () => {
  let n = 0; for (let k = 0; k < 6; k++) { const { room: r, got } = makeRoom({ cfg: { map: ['house', 'park', 'museum'][k % 3], fill: 8, time: 120 } }, 70 + k), p = r.join({ name: 'A', key: 'k' }); r.msg(p.id, { t: 'start' }); r.msg(p.id, { t: 'ready' }); for (let i = 0; i < 4200 && r.phase !== PHASE.END; i++) r.tick(0.05); const m = got(p.id, (x) => x.t === 'result')[0]; assert.ok(m, 'round ended'); for (const a of m.awards) { assert.ok(m.rows.some((w) => w.id === a.id)); assert.ok(Number.isFinite(a.v)); } n += m.awards.length; }
  assert.ok(n >= 12, `only ${n} awards in six rounds`);
});
