import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRoom } from './helpers.js';
import { REVEAL, PHASE, TIME, F, cleanName, makeCode, BREATH, SEARCH, LISTEN, GHOST, PEEK, POINTS, DUCKS } from '../shared/rules.js';

const start = (cfg = {}, n = 2, seed = 1) => { // humans only, nobody else in the room
  const g = makeRoom({ cfg: { map: 'house', fill: 1, ...cfg } }, seed), ps = Array.from({ length: n }, (_, i) => g.room.join({ name: `P${i}`, av: 'willie', key: `k${i}` }));
  g.room.msg(ps[0].id, { t: 'start' }); ps.forEach((p) => g.room.msg(p.id, { t: 'ready' })); g.run(0.1);
  const seeker = ps.find((p) => p.role === 'seek'), hiders = ps.filter((p) => p.role === 'hide'); return { ...g, ps, seeker, hiders, hider: hiders[0] };
};
const put = (p, x, y, z, yaw = 0) => Object.assign(p, { x, y, z, yaw });
const toSeek = (g) => { g.run(TIME.hide + 0.1); assert.equal(g.room.phase, PHASE.SEEK); };
const openFloor = (g) => g.room.level.base;

test('a round runs lobby, load, hide, seek, end and starts again with a new seeker', () => {
  const g = start({ time: 120 }); const { room } = g; assert.equal(room.phase, PHASE.HIDE); toSeek(g); g.run(121); assert.equal(room.phase, PHASE.END);
  const res = g.got(g.hider.id, (m) => m.t === 'result')[0]; assert.equal(res.won, 'hide'); assert.equal(res.away, 1); assert.ok(g.hider.score >= 150 + 115);
  g.run(TIME.end + REVEAL.most * REVEAL.each + 0.2); assert.equal(g.hider.role, 'seek'); assert.equal(g.seeker.role, 'hide');
});
test('only the host can start or change settings, and nonsense settings are ignored', () => {
  const g = makeRoom({ cfg: { fill: 1 } }), a = g.room.join({ name: 'A' }), b = g.room.join({ name: 'B' });
  g.room.msg(b.id, { t: 'start' }); assert.equal(g.room.phase, PHASE.LOBBY); g.room.msg(b.id, { t: 'cfg', map: 'park' }); assert.equal(g.room.cfg.map, 'house');
  g.room.msg(a.id, { t: 'cfg', map: 'park', mode: 'toString', time: 9, fill: 99, seekers: -4 }); assert.deepEqual([g.room.cfg.map, g.room.cfg.mode, g.room.cfg.time, g.room.cfg.fill, g.room.cfg.seekers], ['park', 'classic', 180, 10, 0]);
});
test('junk messages never throw', () => {
  const g = start(); for (const m of [null, 5, 'x', {}, { t: 'mv' }, { t: 'mv', p: [NaN, 1, 2] }, { t: 'mv', p: 'abc' }, { t: 'enter' }, { t: 'enter', id: 'x' }, { t: 'say', k: '__proto__' }, { t: 'emote', k: {} }, { t: 'throw', yaw: 'a', pitch: null }, { t: 'cfg', mode: {} }, { t: 'me', name: { a: 1 }, av: 7 }, { t: 'kick', id: 999 }]) for (const p of g.ps) g.room.msg(p.id, m);
  g.run(1);
});
test('teleporting and walking through walls is refused, ordinary walking is not', () => {
  const g = start(), { room, hider: h } = g, x = h.x, z = h.z; room.msg(h.id, { t: 'mv', p: [x + 6, h.y, z], yaw: 0, pitch: 0, f: 0 }); assert.equal(h.x, x); assert.ok(g.got(h.id, (m) => m.t === 'fix').length);
  const L = room.level, p = { x, y: h.y, z, vy: 0 }; let moved = 0;
  for (let i = 0; i < 60; i++) { L.move(p, 0.1 * Math.cos(i / 9), 0.1 * Math.sin(i / 9), 0.05); room.tick(0.05); room.msg(h.id, { t: 'mv', p: [p.x, p.y, p.z], yaw: 1, pitch: 0, f: 0 }); moved = Math.hypot(h.x - p.x, h.z - p.z); assert.ok(moved < 0.01, `step ${i}`); }
});
test('seekers cannot move or see anyone while hiders hide', () => {
  const g = start(), s = g.seeker, x = s.x; g.room.msg(s.id, { t: 'mv', p: [x + 0.1, s.y, s.z], f: 0 }); assert.equal(s.x, x); g.run(2);
  assert.ok(g.got(s.id, (m) => m.t === 's').every((m) => !m.p.length));
});
test('seekers are never told where an unseen hider is', () => {
  const g = start({ map: 'house' }, 3), { room, seeker: s } = g; toSeek(g); const far = room.level.spots.find((q) => Math.hypot(q.ox - s.x, q.oz - s.z) > 6); put(g.hiders[0], far.ox, far.y, far.oz); room.msg(g.hiders[0].id, { t: 'enter', id: far.id }); assert.equal(g.hiders[0].spot, far.id);
  g.out.set(s.id, []); g.run(3); assert.ok(!g.got(s.id, (m) => m.t === 's').some((m) => m.p.some((r) => r[0] === g.hiders[0].id)));
  assert.ok(!g.got(s.id, (m) => m.t === 'spot').length); assert.ok(g.got(g.hiders[1].id, (m) => m.t === 's').at(-1).p.some((r) => r[0] === g.hiders[0].id && r[6] & F.spot));
});
test('tagging needs reach, aim and a clear line', () => {
  const g = start({}, 3), { room, seeker: s, hider: h } = g, b = { ...openFloor(g) }; toSeek(g); put(s, b.x, b.y, b.z, b.yaw); const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
  put(g.hiders[1], b.x - fx * 0.3, b.y + 5, b.z); put(h, b.x + fx * 1.2, b.y, b.z + fz * 1.2); s.yaw = b.yaw + Math.PI; room.msg(s.id, { t: 'tag' }); assert.equal(h.role, 'hide'); g.run(1); s.yaw = b.yaw; room.msg(s.id, { t: 'tag' }); assert.equal(h.role, 'out'); assert.equal(s.score, 150); assert.equal(room.phase, PHASE.SEEK);
});
test('searching a hiding place finds whoever is inside, and an empty one is marked', () => {
  const g = start({}, 3), { room, seeker: s, hider: h } = g; toSeek(g); const [a, c] = room.level.spots; put(h, a.ox, a.y, a.oz); room.msg(h.id, { t: 'enter', id: a.id });
  put(s, c.ox, c.y, c.oz); room.msg(s.id, { t: 'search', id: a.id }); if (Math.hypot(a.x - c.ox, a.z - c.oz) > 3) assert.equal(s.search, null); s.search = null;
  room.msg(s.id, { t: 'search', id: c.id }); g.run(SEARCH.time + 0.1); assert.ok(room.checked.has(c.id)); put(s, a.ox, a.y, a.oz); room.msg(s.id, { t: 'search', id: a.id }); assert.ok(g.got(h.id, (m) => m.k === 'rattle').length); g.run(SEARCH.time + 0.1); assert.equal(h.role, 'out'); assert.equal(h.foundBy, s.id);
});
test('two people cannot share a hiding place', () => {
  const g = start({}, 3), [a, b] = g.hiders, s = g.room.level.spots[0]; for (const h of [a, b]) { put(h, s.ox, s.y, s.oz); g.room.msg(h.id, { t: 'enter', id: s.id }); } assert.equal(a.spot, s.id); assert.equal(b.spot, null);
});
test('holding your breath hides you from a listening seeker, until it runs out', () => {
  const g = start({}, 3), { room, seeker: s } = g; toSeek(g); const b = openFloor(g); put(s, b.x, b.y, b.z); g.hiders.forEach((h) => put(h, b.x + 1.5, b.y + 0, b.z)); room.msg(g.hiders[0].id, { t: 'hold', on: true }); room.msg(s.id, { t: 'listen' }); g.run(LISTEN.wait + 0.2);
  assert.equal(g.got(s.id, (m) => m.k === 'pings')[0].at.length, 1); assert.ok(g.got(g.hiders[0].id, (m) => m.k === 'hush').length);
  g.run(BREATH.hold); assert.ok(g.got(g.hiders[0].id, (m) => m.k === 'gasp').length); assert.equal(g.hiders[0].holding, false);
});
test('home base only saves you once it opens', () => {
  const g = start({}, 3), { room, hider: h, seeker: s } = g; toSeek(g); const b = openFloor(g), q = room.level.spots.find((v) => Math.hypot(v.ox - b.x, v.oz - b.z) > 7); s.x += 5; put(h, q.ox, q.y, q.oz); g.run(0.1); put(h, b.x, b.y, b.z); g.run(1); assert.equal(h.role, 'hide'); g.run(180 * TIME.baseOpens); assert.equal(h.role, 'safe'); assert.ok(h.score >= 200);
});
test('in Spreading, whoever is found comes back as a seeker', () => {
  const g = start({ mode: 'infection' }, 3), { room, hider: h, seeker: s } = g; toSeek(g); room.found(s, h); assert.equal(h.role, 'out'); g.run(4); assert.equal(h.role, 'seek'); assert.equal(room.phase, PHASE.SEEK); room.found(h, g.hiders[1]); assert.equal(room.phase, PHASE.END);
});
test('leaving passes the host on; coming back with the same key keeps your score', () => {
  const g = start({}, 3), [a, b] = g.ps; a.score = 70; g.room.drop(a.id); assert.equal(g.room.host, b.id); const c = g.room.join({ name: 'P0', key: 'k0' }); assert.equal(c.id, a.id); assert.equal(c.score, 70); g.room.drop(a.id); g.run(26); assert.ok(!g.room.players.has(a.id));
});
test('public rooms fill with bots, start by themselves and make room for people', () => {
  const g = makeRoom({ open: true }), a = g.room.join({ name: 'A' }); assert.equal(g.room.players.size, 6); g.run(TIME.quick + 0.2); assert.equal(g.room.phase, PHASE.LOAD); g.room.msg(a.id, { t: 'ready' }); g.run(0.1); const b = g.room.join({ name: 'B' }); assert.equal(b.role, 'hide'); assert.ok(g.room.players.size <= 7);
  for (let i = 0; i < 8; i++) g.room.join({ name: `C${i}` }); assert.equal(g.room.join({ name: 'Z' }), 'full'); assert.ok(g.room.players.size <= 12);
});
test('a full game of bots finishes on its own', () => {
  const g = makeRoom({ cfg: { map: 'depot', fill: 8 } }, 9), a = g.room.join({ name: 'A' }); g.room.msg(a.id, { t: 'start' }); g.room.msg(a.id, { t: 'ready' }); g.run(240); assert.ok(g.got(a.id, (m) => m.t === 'result').length >= 1);
});
test('names are tidied and rude ones dropped', () => { assert.equal(cleanName('  Ann <b>  Lee '), 'Ann b Lee'); assert.equal(cleanName('f u c k'), ''); assert.equal(cleanName(null), ''); assert.equal(cleanName('x'.repeat(40)).length, 14); assert.match(makeCode(), /^[B-Z]{4}$/); });

test('someone who leaves and comes back keeps their score, and others never see their key', () => {
  const { room, got } = makeRoom(), key = 'a-private-key-1234'; room.join({ name: 'Asha', av: 'betty', key: 'another-key-5678' }); const b = room.join({ name: 'Bo', av: 'pooh', key }); b.score = 340; room.leave(b.id);
  const again = room.join({ name: 'Bo', av: 'pooh', key }); assert.notEqual(again, b); assert.equal(again.score, 340); assert.equal(room.past.size, 0); room.leave(again.id); assert.equal(room.join({ name: 'Bo', av: 'pooh', key: 'someone-else-9999' }).score, 0);
  assert.ok(!JSON.stringify(got(1, () => true)).includes(key));
});
test('the round ends by naming at most two survivors and where they hid', () => {
  const { room, got, run } = makeRoom({ cfg: { map: 'house', fill: 8 } }, 3), a = room.join({ name: 'Asha', av: 'betty' }); room.begin(); for (let i = 0; i < 400 && room.phase !== 'hide'; i++) { room.msg(a.id, { t: 'ready' }); run(0.1); } run(29); room.ends = room.t + 0.01; run(0.2);
  const m = got(a.id, (x) => x.t === 'result').at(-1); assert.ok(m.show.length >= 1 && m.show.length <= 2); for (const s of m.show) { const w = m.rows.find((r) => r.id === s.id); assert.ok(w.survived && !w.safe); assert.ok(Number.isFinite(s.x)); }
});
test('under a disguise a hider is slow, silent and not given away, and fooling a seeker pays', () => {
  const g = start(), { room, hider: h, seeker: s } = g; toSeek(g); const b = openFloor(g); put(h, b.x, b.y, b.z); put(s, b.x + Math.sin(b.yaw) * 1.5, b.y, b.z + Math.cos(b.yaw) * 1.5, b.yaw + Math.PI); g.run(0.2);
  room.msg(h.id, { t: 'mv', p: [h.x, h.y, h.z], yaw: 0, pitch: 0, f: F.box | F.run }); assert.ok(h.flags & F.box && h.flags & F.crouch && !(h.flags & F.run)); h.alarms.clear(); g.run(0.5); assert.equal(h.alarms.size, 0); assert.ok(h.passed);
  const row = g.got(s.id, (m) => m.t === 's').at(-1).p.find((r) => r[0] === h.id); assert.ok(row[6] & F.box, 'the seeker is told it is a box'); const was = h.score; h.near = 9; put(s, room.level.spawns[0].x, room.level.spawns[0].y, room.level.spawns[0].z); g.run(0.2);
  if (h.near > 4.5) assert.ok(h.score >= was + 40); room.msg(s.id, { t: 'mv', p: [s.x, s.y, s.z], yaw: 0, pitch: 0, f: F.box }); assert.ok(!(s.flags & F.box), 'seekers get no disguise');
});
test('hitting a disguise finds the hider; hitting a decoy only uses it up', () => {
  const g = start({}, 3), { room, hiders: [h], seeker: s } = g; toSeek(g); assert.ok(room.decoys.length >= 5); for (const [, x, y, z] of room.decoys) assert.ok(room.level.free(x, y, z, 1), 'decoys stand on open floor');
  const n = room.decoys.length, [, x, y, z] = room.decoys[0]; put(s, x, y, z); room.msg(s.id, { t: 'tag' }); assert.equal(room.decoys.length, n - 1); assert.equal(h.role, 'hide'); assert.equal(g.got(h.id, (m) => m.k === 'dud').length, 1); g.run(1);
  const b = openFloor(g); put(h, b.x, b.y, b.z); h.flags = F.box | F.crouch; put(s, b.x + Math.sin(b.yaw), b.y, b.z + Math.cos(b.yaw), b.yaw + Math.PI); room.msg(s.id, { t: 'tag' }); assert.equal(h.role, 'out'); assert.equal(h.hidIn, 'disguise'); assert.equal(g.got(s.id, (m) => m.k === 'found')[0].box, 1);
});
test('several seekers count side by side on open floor on every map', () => {
  for (const map of ['house', 'school', 'park', 'depot', 'museum']) { const g = start({ map, seekers: 3 }, 5), s = g.ps.filter((p) => p.role === 'seek'); assert.equal(s.length, 3); for (const p of s) assert.ok(g.room.level.free(p.x, p.y, p.z, 1.7), map); for (const a of s) for (const b of s) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.5, `${map}: seekers overlap`); }
});

const catchOne = (g, h = g.hider) => { const { room, seeker: s } = g; put(h, s.x + 0.3, s.y, s.z); room.found(s, h); };
test('someone who is found becomes a ghost: seekers never see it, the others do', () => {
  const g = start({}, 4), { room, seeker: s, hider: h } = g; toSeek(g); catchOne(g); assert.equal(h.role, 'out'); assert.equal(g.got(h.id, (m) => m.k === 'haunt').length, 1);
  const x = h.haunt.x; for (let i = 0; i < 20; i++) { g.run(0.05); room.msg(h.id, { t: 'gh', p: [h.haunt.x + 0.25, h.haunt.y, h.haunt.z], yaw: 1 }); } assert.ok(h.haunt.x - x > 3);
  g.out.clear(); g.run(0.5); const sees = (p) => g.got(p.id, (m) => m.t === 's').some((m) => m.p.some((r) => r[0] === h.id)); assert.equal(sees(s), false); assert.equal(sees(g.hiders[1]), true); assert.ok(g.got(g.hiders[1].id, (m) => m.t === 's').at(-1).p.find((r) => r[0] === h.id)[6] & F.ghost);
});
test('ghosts cannot jump across the map or leave it, and living players cannot haunt', () => {
  const g = start({}, 4), { room, hider: h } = g; toSeek(g); room.msg(g.hiders[1].id, { t: 'boo' }); room.msg(g.hiders[1].id, { t: 'gh', p: [1, 1, 1] }); assert.equal(g.hiders[1].haunt, null); catchOne(g); g.run(0.1);
  const { x, y, z } = h.haunt; for (const p of [[900, 0, 0], 'abc', [NaN, 1, 1], [1, 2], [1, 2, 3, 4], null, [{}, 1, 1]]) room.msg(h.id, { t: 'gh', p }); assert.ok(Math.hypot(h.haunt.x - x, h.haunt.y - y, h.haunt.z - z) < 2);
  for (let i = 0; i < 900; i++) { g.run(0.05); room.msg(h.id, { t: 'gh', p: [900, 900, 900] }); if (room.phase !== PHASE.SEEK) break; } const B = room.level.reach; assert.ok(h.haunt.x <= B[3] && h.haunt.y <= B[4] && h.haunt.z <= B[5]);
});
test('a boo stops a seeker for a moment, once in a while', () => {
  const g = start({}, 4), { room, seeker: s, hider: h, hiders } = g; toSeek(g); catchOne(g); Object.assign(h.haunt, { x: s.x + 0.6, y: s.y, z: s.z }); const before = h.score; room.msg(h.id, { t: 'boo' }); assert.equal(h.score - before, POINTS.boo); assert.equal(g.got(s.id, (m) => m.k === 'boo' && m.you).length, 1);
  put(hiders[2], 1, 0, 1); put(hiders[1], s.x + Math.sin(s.yaw), s.y, s.z + Math.cos(s.yaw)); room.msg(s.id, { t: 'tag' }); assert.equal(hiders[1].role, 'hide'); room.msg(h.id, { t: 'boo' }); assert.equal(h.boos, 1);
  g.run(GHOST.stun + 0.1); room.msg(s.id, { t: 'tag' }); assert.equal(hiders[1].role, 'out'); Object.assign(hiders[1].haunt, { x: s.x + 0.6, y: s.y, z: s.z }); room.msg(hiders[1].id, { t: 'boo' }); assert.equal(hiders[1].boos, 0, 'not again so soon');
});
test('rattling furniture misleads seekers but never picks a place with somebody in it', () => {
  const g = start({}, 4), { room, seeker: s, hider: h, hiders } = g; toSeek(g); catchOne(g); const a = room.level.spots.find((o) => Math.hypot(o.x - s.x, o.z - s.z) > 4 && Math.hypot(o.x - s.x, o.z - s.z) < 9 && Math.abs(o.y - s.y) < 1); put(s, a.ox, a.y, a.oz + 4.5); Object.assign(h.haunt, { x: a.x, y: a.y, z: a.z });
  room.msg(h.id, { t: 'boo' }); assert.ok(g.got(s.id, (m) => m.k === 'noise' && m.n === 'door' && m.spot != null).length); assert.equal(g.got(s.id, (m) => m.k === 'boo').length, 0);
  put(hiders[1], a.ox, a.y, a.oz); room.msg(hiders[1].id, { t: 'enter', id: a.id }); g.run(GHOST.cool + 0.1); g.out.clear(); room.msg(h.id, { t: 'boo' }); assert.equal(g.got(s.id, (m) => m.k === 'noise' && m.spot === a.id).length, 0);
});
test('found players in Spreading turn into seekers, not ghosts', () => { const g = start({ mode: 'infection' }, 4); toSeek(g); catchOne(g); assert.equal(g.hider.haunt, null); g.run(4); assert.equal(g.hider.role, 'seek'); });
test('peeking shows who is in plain view, costs points, warns everyone and runs out', () => {
  const g = start({}, 3), { room, seeker: s, hider: h } = g, b = room.level.base; put(h, b.x + Math.sin(b.yaw) * 1.5, b.y, b.z + Math.cos(b.yaw) * 1.5); g.run(1); const sees = () => g.got(s.id, (m) => m.t === 's').some((m) => m.p.some((r) => r[0] === h.id)); assert.equal(sees(), false);
  room.msg(h.id, { t: 'peek' }); assert.equal(h.score, 0); room.msg(s.id, { t: 'peek' }); g.run(0.3); assert.equal(sees(), true); assert.equal(s.score, -PEEK.cost); assert.equal(g.got(h.id, (m) => m.k === 'peek').length, 1); room.msg(s.id, { t: 'peek' }); assert.equal(s.peeks, 1);
  g.run(PEEK.for + 0.6); g.out.clear(); g.run(0.5); assert.equal(sees(), false); for (let i = 0; i < 4; i++) { g.run(PEEK.gap + PEEK.for); room.msg(s.id, { t: 'peek' }); } assert.equal(s.peeks, PEEK.times);
});
test('whole rounds with computer players that haunt and peek', () => {
  let boos = 0, peeks = 0; for (let k = 0; k < 6; k++) { const g = makeRoom({ cfg: { map: ['house', 'school', 'park'][k % 3], fill: 9, time: 180, seekers: 2 } }, 40 + k), p = g.room.join({ name: 'A', key: 'k' }); g.room.msg(p.id, { t: 'start' }); g.room.msg(p.id, { t: 'ready' }); const boo = g.room.boo.bind(g.room), peek = g.room.peek.bind(g.room); g.room.boo = (q) => { boos++; boo(q); }; g.room.peek = (q) => { peeks++; peek(q); }; g.run(TIME.hide + 175); }
  assert.ok(boos > 2, `boos ${boos}`); assert.ok(peeks > 1, `peeks ${peeks}`);
});

const duckless = (g) => { const [d] = g.room.ducks; return { x: d[1], y: d[2], z: d[3], id: d[0] }; };
test('rubber ducks appear when seeking starts: apart, on open floor and away from home', async () => {
  for (const map of ['house', 'school', 'park', 'depot', 'museum']) {
    const g = start({ map }, 2, 7); assert.equal(g.room.ducks.length, 0); toSeek(g); const { ducks, level: L } = g.room; assert.equal(ducks.length, DUCKS.few, map);
    for (const [id, x, y, z] of ducks) { assert.ok(L.free(x, y, z, 1.7), map); assert.ok(L.nav.path(L.base, { x, y, z }), map); assert.ok(Math.hypot(x - L.base.x, z - L.base.z) > 3, map); for (const o of ducks) if (o[0] !== id) assert.ok(Math.hypot(o[1] - x, o[3] - z) + Math.abs(o[2] - y) * 2 > 3, map); }
    for (const p of g.ps) assert.equal(g.got(p.id, (m) => m.k === 'ducks').at(-1).at.length, DUCKS.few);
  }
});
test('a hider who touches a duck gets points and quacks, and a seeker who could not see it learns later and is not told who', () => {
  const g = start({}, 3); toSeek(g); const { room, hider: h, seeker: s } = g, d = duckless(g); put(s, room.level.base.x, room.level.base.y, room.level.base.z); const was = h.score; put(h, d.x, d.y, d.z); g.run(0.1);
  assert.equal(h.ducks, 1); assert.ok(h.score >= was + POINTS.duck); assert.equal(room.ducks.length, DUCKS.few - 1); const seen = (id) => g.got(id, (m) => m.k === 'duck');
  assert.deepEqual([seen(h.id)[0].by, seen(h.id)[0].n, seen(h.id)[0].of], [h.id, 1, DUCKS.few]); assert.equal(seen(g.hiders[1].id).length, 1);
  if (!room.level.sees(s.x, s.y + 1.58, s.z, d.x, d.y + 0.3, d.z)) assert.equal(seen(s.id).length, 0); g.run(DUCKS.late + 0.2); assert.equal(seen(s.id).length, 1); assert.equal(seen(s.id)[0].by, undefined); assert.equal(seen(s.id)[0].n, undefined);
});
test('seekers, ghosts and people inside furniture cannot take ducks', () => {
  const g = start({}, 3); toSeek(g); const { room, hiders: [h], seeker: s } = g, d = duckless(g); put(s, d.x, d.y, d.z); g.run(0.2); assert.equal(room.ducks.length, DUCKS.few);
  put(s, room.level.base.x, room.level.base.y, room.level.base.z); put(h, d.x, d.y, d.z); h.spot = 0; g.run(0.2); assert.equal(room.ducks.length, DUCKS.few); room.found(s, h); Object.assign(h.haunt, { x: d.x, y: d.y, z: d.z }); g.run(0.2); assert.equal(room.ducks.length, DUCKS.few);
});
test('the last duck opens home early and pays every hider still in', () => {
  const g = start({ time: 300 }, 3); toSeek(g); const { room, hiders: [h, o] } = g, was = o.score; assert.ok(room.baseAt > room.t + 60);
  while (room.ducks.length) { const d = duckless(g); put(h, d.x, d.y, d.z); g.run(0.05); } g.run(0.2);
  assert.equal(h.ducks, DUCKS.few); assert.ok(o.score >= was + POINTS.flock); assert.ok(g.got(o.id, (m) => m.k === 'base').length === 1); assert.equal(g.got(o.id, (m) => m.k === 'flock')[0].early, 1);
  room.found(g.seeker, h); assert.equal(g.got(o.id, (m) => m.k === 'found')[0].ducks, DUCKS.few); assert.equal(h.carry, 0);
});
test('someone who comes back mid-round is told which ducks are left', () => {
  const g = start({}, 3); toSeek(g); const { room, hider: h } = g, d = duckless(g); put(h, d.x, d.y, d.z); g.run(0.1); room.drop(h.id); room.join({ name: 'x', key: h.key }); const m = g.got(h.id, (q) => q.k === 'ducks').at(-1); assert.deepEqual([m.at.length, m.n, m.mine], [DUCKS.few - 1, 1, 1]);
});
