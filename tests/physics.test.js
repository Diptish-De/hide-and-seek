import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRoom } from './helpers.js';
import { levelOf } from '../shared/room.js';
import { MAP_IDS } from '../shared/maps/index.js';
import { CROUCH, JUMP, PULL, STAND, STEP } from '../shared/level.js';
import { BALL, PILE, ball, clack, kick, roll } from '../shared/balls.js';
import { F, NOISE, PHASE } from '../shared/rules.js';

const open = (L, room = 1.5) => { const n = L.nav; for (let k = 0; k < n.n; k++) if (n.links[k].length === 8 && L.free(n.x[k], n.y[k], n.z[k], 2.5, room)) return { x: n.x[k], y: n.y[k], z: n.z[k], vy: 0 }; };
const finite = (b) => [b.x, b.y, b.z, b.vx, b.vy, b.vz].every(Number.isFinite);

test('a jump rises, comes back down to the same floor, and is the same height at any frame rate', () => {
  for (const id of MAP_IDS) { const L = levelOf(id), top = []; for (const dt of [1 / 144, 1 / 60, 1 / 30, 1 / 15]) { const p = open(L), y0 = p.y; let hi = y0, t = 0; assert.ok(L.jump(p)); assert.equal(L.jump(p), false, 'no jumping in mid-air'); while ((p.air || t === 0) && t < 2) { L.move(p, 0, 0, dt); hi = Math.max(hi, p.y); t += dt; } assert.equal(p.air, false); assert.ok(Math.abs(p.y - y0) < 0.01); top.push(hi - y0); } const want = (JUMP * JUMP) / (2 * PULL); for (const h of top) assert.ok(Math.abs(h - want) < 0.17, `${id} ${top}`); }
});
test('running and jumping at random never leaves the map, falls through a floor or ends inside something', () => {
  for (const id of MAP_IDS) { const L = levelOf(id), [x0, z0, x1, z1] = L.def.bounds; let s = 7; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let run = 0; run < 12; run++) { const n = L.nav, k = (R() * n.n) | 0, p = { x: n.x[k], y: n.y[k], z: n.z[k], vy: 0 }; let a = R() * 6.28; for (let i = 0; i < 1500; i++) { if (R() < 0.02) a = R() * 6.28; if (R() < 0.05) L.jump(p); L.move(p, Math.sin(a) * 5 / 60, Math.cos(a) * 5 / 60, 1 / 60, STAND); assert.ok(p.x > x0 - 0.5 && p.x < x1 + 0.5 && p.z > z0 - 0.5 && p.z < z1 + 0.5 && p.y > -4, `${id} left at ${p.x},${p.y},${p.z}`); } assert.ok(L.free(p.x, p.y, p.z, CROUCH, 0.2), `${id} stuck at ${p.x},${p.y},${p.z}`); } }
});
test('balls bounce, stay in the map, and come to rest', () => {
  for (const id of MAP_IDS) { const L = levelOf(id), [x0, z0, x1, z1] = L.def.bounds; let s = 11; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (const kind of Object.keys(BALL)) for (let i = 0; i < 12; i++) { const n = L.nav, k = (R() * n.n) | 0, b = ball(0, kind, n.x[k], n.y[k], n.z[k]), a = R() * 6.28; Object.assign(b, { awake: true, vx: Math.sin(a) * 7, vz: Math.cos(a) * 7, vy: R() * 4 }); let t = 0; for (; b.awake && t < 40; t += 1 / 30) { roll(L, b, 1 / 30); assert.ok(finite(b)); } assert.equal(b.awake, false, `${id} ${kind} still rolling`); assert.ok(b.x > x0 - 0.5 && b.x < x1 + 0.5 && b.z > z0 - 0.5 && b.z < z1 + 0.5, `${id} ${kind} got out to ${b.x},${b.y},${b.z}`); } }
});
test('running into a ball sends it off ahead of you; standing next to it does not', () => {
  const L = levelOf('park'), p = open(L), b = ball(0, 'kick', p.x + 0.3, p.y, p.z); assert.ok(kick(b, p, 5, 0) > 4); assert.ok(b.vx > 5 && b.vy > 0); const c = ball(1, 'kick', p.x + 2, p.y, p.z); assert.equal(kick(c, p, 5, 0), 0); assert.equal(c.awake, false);
  const d = ball(2, 'foot', p.x, p.y, p.z), e = ball(3, 'foot', p.x + 0.2, p.y, p.z); d.vx = 3; d.awake = true; clack(d, e); assert.ok(e.vx > 2 && d.vx < 1 && e.awake);
});

const start = (map) => { const g = makeRoom({ cfg: { map, fill: 2, seekers: 1 } }), r = g.room, a = r.join({ name: 'A', key: 'a' }), b = r.join({ name: 'B', key: 'b' }); r.msg(a.id, { t: 'start' }); r.msg(a.id, { t: 'ready' }); r.msg(b.id, { t: 'ready' }); g.run(0.2); assert.equal(r.phase, PHASE.HIDE); return { ...g, r, h: r.list.find((p) => p.role === 'hide'), s: r.list.find((p) => p.role === 'seek') }; };
test('the host accepts a real jump, and hears the landing', () => {
  const { r, h, s, got } = start('park'), L = r.level, p = { ...open(L), yaw: 0 }; Object.assign(h, { x: p.x, y: p.y, z: p.z, foot: p.y, top: p.y }); Object.assign(s, { x: p.x + 1, z: p.z, y: p.y }); let sent = 0; L.jump(p);
  for (let i = 0; i < 60; i++) { L.move(p, 0.03, 0, 1 / 60); if (i % 4 === 0) { r.tick(1 / 15); r.msg(h.id, { t: 'mv', p: [p.x, p.y, p.z], yaw: 0, pitch: 0, f: p.air ? F.air : 0 }); sent = Math.max(sent, h.y - h.foot); assert.ok(Math.abs(h.y - p.y) < 0.01, `refused at ${i}`); } }
  assert.ok(sent > 0.4); assert.ok(got(s.id, (m) => m.k === 'noise' && m.n === 'land').length === 1); assert.ok(NOISE.land > 0);
});
test('nobody can climb the air', () => {
  const { r, h } = start('park'), p = open(r.level); Object.assign(h, { x: p.x, y: p.y, z: p.z, foot: p.y, top: p.y }); for (let i = 1; i < 30; i++) { r.tick(1 / 15); r.msg(h.id, { t: 'mv', p: [p.x, p.y + i * 0.15, p.z], yaw: 0, pitch: 0, f: F.air }); } assert.ok(h.y - p.y < 1.1, `got to ${h.y - p.y}`);
});
test('every map has its balls, everybody is told about them, and a kicked one makes a noise', () => {
  for (const id of MAP_IDS) { const { r, h, s, got, run } = start(id); assert.equal(r.balls.length, PILE[id].length, id); assert.equal(got(h.id, (m) => m.k === 'balls').at(-1).at.length, r.balls.length); if (id !== 'park') continue; const b = r.balls[0]; r.go(PHASE.SEEK, 60); Object.assign(h, { x: b.x - 0.3, y: b.y - BALL[b.kind].r, z: b.z, vx: 5, vz: 0, movedAt: r.t }); Object.assign(s, { x: b.x - 1.5, y: h.y, z: b.z }); run(0.1); assert.ok(b.awake || b.vx); assert.ok(got(s.id, (m) => m.k === 'noise' && m.n === 'ball').length >= 1); assert.ok(got(s.id, (m) => m.t === 's' && m.b?.some((q) => q[0] === b.id)).length >= 1); run(25); const n = got(h.id, (m) => m.t === 's').length; run(1); assert.ok(got(h.id, (m) => m.t === 's').slice(n + 2).every((m) => !m.b || m.b.length < r.balls.length), 'a ball at rest is not sent for ever'); }
  assert.ok(STEP < 0.5);
});
