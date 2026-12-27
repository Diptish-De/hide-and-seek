// One game room. Knows nothing about sockets: whoever hosts it (Node server or a player's browser) feeds it messages
// and time, and gives it a send(id, message) function.
import { getMap, MAP_IDS } from './maps/index.js';
import { Level, RADIUS, STEP, STAND, CROUCH, EYE, EYE_CROUCH, JUMP, PULL } from './level.js';
import { BALL, PILE, ball, clack, kick, roll } from './balls.js';
import { MAX_PLAYERS, PHASE, TIME, SPEED, BREATH, NOISE, TAG, SEARCH, LISTEN, PEBBLES, WHISTLE_COOL, SAFE_RANGE, POINTS, MODES, SAY, EMOTES, CAST, F, REVEAL, DECOYS, FOOLED, GHOST, PEEK, DUCKS, autoSeekers, cleanName, tagOf } from './rules.js';
import { awards, tally, watch } from './awards.js';
import { Bot, BOT_NAMES } from './bots.js';

const levels = new Map();
const RISE = (JUMP * JUMP) / (2 * PULL) + 0.12; // the highest a jump can lift you
export const levelOf = (id) => { if (!levels.has(id)) levels.set(id, new Level(getMap(id))); return levels.get(id); };
const num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const NICK = ['Quiet', 'Sneaky', 'Tiptoe', 'Lucky', 'Sleepy', 'Nosy', 'Shifty', 'Dusty'], NOUN = ['Otter', 'Heron', 'Magpie', 'Badger', 'Lodger', 'Moth', 'Teapot', 'Fox'];

export class Room {
  constructor({ code, open = false, send, rand = Math.random, cfg = {} }) {
    this.code = code; this.open = open; this.send = send; this.rand = rand;
    this.t = 0; this.phase = PHASE.LOBBY; this.ends = 0; this.round = 0; this.seq = 0; this.nextId = 1;
    this.players = new Map(); this.host = null; this.checked = new Map(); this.throws = []; this.decoys = []; this.ducks = []; this.flock = 0; this.missing = [];
    this.cfg = { map: 'house', mode: 'classic', seekers: 0, fill: 6, time: 180, ...cfg };
    this.level = null; this.snapAt = 0; this.empty = 0; this.past = new Map(); // scores of people who left, by tag
  }

  // ---- people ----
  get list() { return [...this.players.values()]; }
  get humans() { return this.list.filter((p) => !p.bot && !p.gone); }
  add(o) {
    const p = { id: this.nextId++, name: 'Player', av: CAST[0], bot: null, role: 'wait', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, flags: 0, spot: null, breath: 1, holding: false, score: 0, seeks: 0, last: 0, gone: 0, ready: false, ...o };
    this.players.set(p.id, p); this.fresh(p); return p;
  }
  fresh(p) { Object.assign(p, { spot: null, breath: 1, holding: false, gaspLock: 0, pebbles: PEBBLES, whistleAt: -99, listenAt: -99, swingAt: -99, search: null, stepAt: 0, breathAt: 0, budget: 1, finds: 0, whistles: 0, round: 0, foundAt: null, foundBy: null, safeAt: null, hidIn: null, near: 0, seenBy: new Map(), survived: false, close: null, away: false, passed: false, haunt: null, hauntAt: 0, booAt: -99, nextBoo: 0, boos: 0, scaredAt: -99, stunned: 0, peeks: 0, peekUntil: -99, ducks: 0, carry: 0, vx: 0, vz: 0, movedAt: 0, foot: null, top: 0, alarms: new Map(), turnAt: 0, listenDue: 0 }); }

  /** Returns the player, or a string saying why not. */
  join({ name, av, key }) {
    const back = key && this.list.find((p) => p.key === key && !p.bot);
    if (back) { back.gone = 0; back.ready = false; this.announce(); this.sync(back); return back; }
    if (this.humans.length >= MAX_PLAYERS) return 'full';
    const p = this.add({ name: this.unique(cleanName(name) || `${this.pick(NICK)} ${this.pick(NOUN)}`), av: CAST.includes(av) ? av : this.pick(CAST), key, tag: tagOf(key) });
    if (this.past.has(p.tag)) { p.score = this.past.get(p.tag); this.past.delete(p.tag); }
    if (!this.host) this.host = p.id;
    const twin = this.phase === PHASE.LOBBY && this.list.find((b) => b.bot && b.av === p.av); if (twin) { const free = CAST.filter((c) => !this.list.some((x) => x.av === c)); if (free.length) twin.av = this.pick(free); } // people look like nobody else
    if (this.phase === PHASE.LOBBY) { this.fillBots(); if (this.open && !this.ends) this.ends = this.t + TIME.quick; } else if (this.phase === PHASE.LOAD || this.phase === PHASE.HIDE) {
      const b = this.list.find((q) => q.bot && q.role === 'hide'); if (b && this.players.size > Math.max(this.cfg.fill, 2)) this.players.delete(b.id);
      if (this.players.size <= MAX_PLAYERS) { p.role = 'hide'; this.place(p, this.round + p.id); }
    }
    this.announce(); this.sync(p); return p;
  }
  /** Take someone off the list, but remember their score in case they come back. */
  forget(p) { this.players.delete(p.id); if (!p.bot && p.key && p.score) { this.past.delete(p.tag); this.past.set(p.tag, p.score); if (this.past.size > 30) this.past.delete(this.past.keys().next().value); } }
  /** Someone's connection dropped. They keep their place for a little while. */
  drop(id) { const p = this.players.get(id); if (!p) return; p.gone = this.t + 0.001; p.holding = false; if (this.phase === PHASE.LOBBY) return this.leave(id); this.passHost(); this.announce(); }
  leave(id) {
    const p = this.players.get(id); if (!p) return;
    this.forget(p); for (const q of this.players.values()) q.seenBy.delete(id);
    this.passHost(); if (this.phase === PHASE.LOBBY) this.fillBots(); this.announce();
  }
  passHost() { const h = this.players.get(this.host); if (!h || h.gone) this.host = this.humans[0]?.id ?? null; }
  unique(n) { const has = (x) => this.list.some((p) => p.name.toLowerCase() === x.toLowerCase()); let k = n, i = 2; while (has(k)) k = `${n.slice(0, 11)} ${i++}`; return k; }
  pick(a) { return a[(this.rand() * a.length) | 0]; }
  fillBots() {
    const h = this.list.filter((p) => !p.bot).length, want = Math.max(0, Math.min(MAX_PLAYERS, this.cfg.fill) - h), bots = this.list.filter((p) => p.bot);
    while (bots.length > want) this.players.delete(bots.pop().id);
    while (bots.length < want) {
      const used = new Set(this.list.map((p) => p.av)), av = this.pick(CAST.filter((c) => !used.has(c)).concat(used.size >= CAST.length ? CAST : []));
      const p = this.add({ name: this.unique(this.pick(BOT_NAMES.filter((n) => !this.list.some((p) => p.name === n)))), av }); p.bot = new Bot(this, p); p.ready = true; bots.push(p);
    }
  }

  // ---- messages ----
  tell(id, m) { const p = this.players.get(id); if (p && !p.bot && !p.gone) this.send(id, m); }
  all(m, f) { for (const p of this.players.values()) if (!p.bot && !p.gone && (!f || f(p))) this.send(p.id, m); }
  state() {
    return { t: 'room', code: this.code, open: this.open, host: this.host, cfg: this.cfg, phase: this.phase, left: this.ends ? r2(Math.max(0, this.ends - this.t)) : null, round: this.round, baseIn: r2(this.baseAt - this.t || 0), past: [...this.past],
      players: this.list.map((p) => ({ id: p.id, name: p.name, av: p.av, bot: !!p.bot, role: p.role, score: p.score, tag: p.tag, gone: !!p.gone, ready: p.ready })) };
  }
  announce() { this.all(this.state()); }
  sync(p) { this.tell(p.id, { t: 'you', id: p.id, ...this.pose(p), pebbles: p.pebbles, spot: p.spot }); for (const [id, until] of this.checked) this.tell(p.id, { t: 'ev', k: 'checked', spot: id, for: until - this.t }); if (this.level && this.phase !== PHASE.LOBBY) this.tell(p.id, { t: 'ev', k: 'decoys', at: this.decoys }); if (this.level && this.phase !== PHASE.LOBBY) this.tell(p.id, { t: 'ev', k: 'balls', of: this.balls.map((b) => b.kind), at: this.ballRows(true) }); if (this.phase === PHASE.SEEK) this.tell(p.id, this.pond(p)); }
  pose(p) { return { x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: r2(p.yaw) }; }

  msg(id, m) {
    const p = this.players.get(id); if (!p || !m || typeof m !== 'object' || Object.values(m).some((v) => v && typeof v === 'object' && !((m.t === 'mv' || m.t === 'gh') && Array.isArray(v)))) return; // every field is a plain value
    const play = this.phase === PHASE.HIDE || this.phase === PHASE.SEEK, active = play && (p.role === 'hide' || (p.role === 'seek' && this.phase === PHASE.SEEK));
    switch (m.t) {
      case 'mv': return active && !p.spotLock ? this.moved(p, m) : undefined;
      case 'gh': return this.haunts(p) ? this.float(p, m) : undefined;
      case 'boo': return this.haunts(p) ? this.boo(p) : undefined;
      case 'peek': return this.phase === PHASE.HIDE && p.role === 'seek' ? this.peek(p) : undefined;
      case 'cfg': return id === this.host ? this.configure(m) : undefined;
      case 'start': if (id === this.host && (this.phase === PHASE.LOBBY || this.phase === PHASE.END)) this.begin(); return;
      case 'lobby': if (id === this.host && !this.open) this.toLobby(); return;
      case 'kick': if (id === this.host && !this.open && m.id !== id) { this.tell(m.id, { t: 'kicked' }); this.leave(m.id); } return;
      case 'me': { const n = cleanName(m.name); if (n && n !== p.name) { p.name = ''; p.name = this.unique(n); } if (CAST.includes(m.av)) p.av = m.av; return this.announce(); }
      case 'ready': p.ready = true; return this.announce();
      case 'hold': p.holding = !!m.on && p.role === 'hide'; return;
      case 'enter': return active ? this.enter(p, m.id) : undefined;
      case 'exit': return active ? this.exit(p) : undefined;
      case 'search': return active && p.role === 'seek' ? this.startSearch(p, m.id) : undefined;
      case 'stop': if (p.search) p.search = null; return;
      case 'tag': return active && p.role === 'seek' ? this.swing(p) : undefined;
      case 'whistle': return active && p.role === 'hide' ? this.whistle(p) : undefined;
      case 'throw': return active && p.role === 'hide' ? this.throwPebble(p, num(m.yaw, -99, 99), num(m.pitch, -1.4, 1.4)) : undefined;
      case 'listen': return active && p.role === 'seek' ? this.listen(p) : undefined;
      case 'emote': if (EMOTES.includes(m.k) && this.t - (p.emoteAt ?? -9) > 1) { p.emoteAt = this.t; this.all({ t: 'ev', k: 'emote', id, e: m.k }, (q) => this.canSee(q, p)); } return;
      case 'say': if (SAY[m.k] && this.t - (p.sayAt ?? -9) > 1.2) { p.sayAt = this.t; const team = play && p.role !== 'seek'; this.all({ t: 'say', id, k: m.k | 0 }, (q) => !team || q.role !== 'seek'); } return;
    }
  }

  configure(m) {
    if (this.open) return; const c = this.cfg;
    if (MAP_IDS.includes(m.map)) c.map = m.map;
    if (Object.hasOwn(MODES, m.mode ?? '')) c.mode = m.mode;
    if ([0, 1, 2, 3].includes(m.seekers)) c.seekers = m.seekers;
    if (TIME.seek.includes(m.time)) c.time = m.time;
    if (Number.isInteger(m.fill)) c.fill = num(m.fill, 1, MAX_PLAYERS);
    if (this.phase === PHASE.LOBBY) this.fillBots();
    this.announce();
  }

  // ---- phases ----
  toLobby() { this.phase = PHASE.LOBBY; this.ends = 0; for (const p of this.list) { p.role = 'wait'; p.spot = null; if (p.gone) this.forget(p); } this.fillBots(); this.announce(); }
  begin() {
    for (const p of this.list) if (p.gone) this.forget(p);
    this.passHost(); this.fillBots();
    if (this.players.size < 2) { this.cfg.fill = Math.max(this.cfg.fill, 4); this.fillBots(); }
    const changed = this.level?.id !== this.cfg.map; this.level = levelOf(this.cfg.map); this.level.nav; this.round++;
    this.checked.clear(); this.throws.length = 0; this.missing.length = 0; this.ducks = []; this.flock = 0; this.scatter(); this.spill();
    const n = this.players.size, k = Math.min(n - 1, this.cfg.seekers || autoSeekers(n));
    const order = this.list.map((p) => ({ p, w: p.seeks + this.rand() * 0.9 })).sort((a, b) => a.w - b.w).map((o) => o.p);
    order.forEach((p, i) => { this.fresh(p); p.did = tally(); p.lasted = null; p.role = i < k ? 'seek' : 'hide'; if (i < k) p.seeks++; p.wasSeek = i < k; p.ready = !!p.bot; });
    const base = this.level.base;
    order.filter((p) => p.role === 'seek').forEach((p, i) => Object.assign(p, this.beside(base, i), { yaw: base.yaw, pitch: 0 }));
    order.filter((p) => p.role === 'hide').forEach((p, i) => this.place(p, i));
    this.go(PHASE.LOAD, changed ? TIME.load : 6);
    this.list.forEach((p) => this.sync(p));
  }
  /** Empty boxes, bins or bushes around the place, so a real one is not alone. */
  scatter() {
    const { level: L } = this, n = L.nav, out = (this.decoys = []);
    for (let i = 0; i < 600 && out.length < DECOYS; i++) {
      const k = (this.rand() * n.n) | 0, x = n.x[k], y = n.y[k], z = n.z[k]; if (n.links[k].length > 6 || Math.hypot(x - L.base.x, z - L.base.z) < 4) continue;
      if (out.some((d) => Math.hypot(d[1] - x, d[3] - z) < 4 && Math.abs(d[2] - y) < 1.5) || L.spots.some((s) => Math.hypot(s.ox - x, s.oz - z) < 0.9 && Math.abs(s.y - y) < 1.5)) continue;
      out.push([out.length + 1, r2(x), r2(y), r2(z), r2(this.rand() * 6.28)]);
    }
  }
  /** Balls to kick about, on open floor. */
  spill() {
    const { level: L } = this, n = L.nav, out = (this.balls = []), pile = PILE[L.id] ?? [];
    for (let i = 0; i < 1500 && out.length < pile.length; i++) {
      const k = (this.rand() * n.n) | 0, x = n.x[k], y = n.y[k], z = n.z[k], ease = 1 - i / 1800; if (n.links[k].length < 8 || Math.hypot(x - L.base.x, z - L.base.z) < 2.5 || out.some((b) => Math.hypot(b.x - x, b.z - z) + Math.abs(b.y - y) * 2 < 6 * ease)) continue;
      out.push(ball(out.length, pile[out.length], r2(x), r2(y), r2(z)));
    }
  }
  ballRows(all) { return this.balls.filter((b) => all || b.awake || b.tail > 0).map((b) => [b.id, r3(b.x), r3(b.y), r3(b.z), r2(b.vx), r2(b.vy), r2(b.vz), b.awake ? 1 : 0]); }
  /** Who is running into what. A ball somebody has knocked is a sound like any other, and it gives away where they were. */
  bounce(dt) {
    const { level: L, balls: B } = this; if (!B?.length) return;
    for (const p of this.players.values()) {
      if (p.spot != null || (p.role !== 'hide' && !(p.role === 'seek' && this.phase === PHASE.SEEK))) continue;
      if (p.bot) { const lx = p.lx ?? p.x, lz = p.lz ?? p.z; p.vx = num((p.x - lx) / dt, -6, 6); p.vz = num((p.z - lz) / dt, -6, 6); p.lx = p.x; p.lz = p.z; } else if (this.t - p.movedAt > 0.15) p.vx = p.vz = 0;
      for (const b of B) { const s = kick(b, p, p.vx, p.vz, p.flags & F.crouch ? CROUCH : 1.6); if (s > 1.8 && this.t - (b.saidAt ?? -9) > 0.5) { b.saidAt = this.t; b.by = p.role; if (p.did) p.did.kicks++; this.thud(b, s / 5); } }
    }
    for (let i = 0; i < B.length; i++) if (B[i].awake) for (let j = 0; j < B.length; j++) if (j !== i && (j > i || !B[j].awake)) clack(B[i], B[j]);
    for (const b of B) { if (b.awake) { b.tail = 4; roll(L, b, dt); if (b.hit > 3.2 && this.t - (b.saidAt ?? -9) > 0.6) { b.saidAt = this.t; this.thud(b, b.hit / 9); } } }
  }
  thud(b, v) { this.noise({ x: b.x, y: b.y - 0.6, z: b.z, role: b.by }, 'ball', BALL[b.kind].loud * num(v, 0.35, 1), { b: b.id, s: b.by === 'seek' ? 1 : 0 }); }
  /** Rubber ducks on open floor, well apart, and not where the seeker is standing. */
  hatch() {
    const { level: L } = this, n = L.nav, out = (this.ducks = []), want = this.players.size > 6 ? DUCKS.many : DUCKS.few; this.missing.length = 0;
    for (let i = 0; i < 1500 && out.length < want; i++) {
      const k = (this.rand() * n.n) | 0, x = n.x[k], y = n.y[k], z = n.z[k], ease = 1 - i / 1800; if (n.links[k].length < 8 || Math.hypot(x - L.base.x, z - L.base.z) < DUCKS.clear * ease || out.some((d) => Math.hypot(d[1] - x, d[3] - z) + Math.abs(d[2] - y) * 2 < DUCKS.apart * ease)) continue;
      out.push([out.length + 1, r2(x), r2(y), r2(z), r2(this.rand() * 6.28)]);
    }
    this.flock = out.length; for (const p of this.players.values()) this.tell(p.id, this.pond(p));
  }
  pond(p) { const seek = p.role === 'seek', late = seek ? this.missing.filter((o) => o.to === p.id).map((o) => o.duck) : []; return { t: 'ev', k: 'ducks', at: [...this.ducks, ...late], n: seek ? 0 : this.flock - this.ducks.length, of: this.flock, mine: p.carry }; }
  grab(p, i) {
    const duck = this.ducks.splice(i, 1)[0], n = this.flock - this.ducks.length, L = this.level; p.ducks++; p.carry++; this.give(p, POINTS.duck, 'Duck'); this.noise(p, 'quack', NOISE.quack);
    this.all({ t: 'ev', k: 'duck', id: duck[0], by: p.id, n, of: this.flock }, (q) => q.role !== 'seek');
    for (const q of this.players.values()) if (q.role === 'seek' && !q.bot) { if (L.sees(q.x, this.eye(q), q.z, duck[1], duck[2] + 0.3, duck[3])) this.tell(q.id, { t: 'ev', k: 'duck', id: duck[0] }); else this.missing.push({ to: q.id, duck, at: this.t + DUCKS.late }); }
    if (this.ducks.length) return; const early = this.t < this.baseAt; for (const q of this.list) if (q.role === 'hide') this.give(q, POINTS.flock, 'All the ducks');
    if (early) this.baseAt = this.t - 0.01; this.all({ t: 'ev', k: 'flock', early: early ? 1 : 0 });
  }
  /** Room for several people to count: the first on the spot, the rest on open floor next to them. */
  beside(b, i) {
    const L = this.level, got = [{ x: b.x, y: b.y, z: b.z }];
    for (const r of [0.75, 1.1, 1.5, 2]) for (let k = 0; k < 16 && got.length <= i; k++) {
      const t = b.yaw + Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8), q = { x: b.x + Math.sin(t) * r, y: b.y, z: b.z + Math.cos(t) * r };
      if (got.every((o) => Math.hypot(o.x - q.x, o.z - q.z) > 0.65) && L.free(q.x, q.y, q.z, 1.7) && L.sees(b.x, b.y + 1, b.z, q.x, q.y + 1, q.z) && Math.abs(L.ground(q.x, q.z, q.y + 0.3) - b.y) < 0.1) got.push(q);
    }
    return got[i] ?? got[0];
  }
  place(p, i) { const s = this.level.spawns[i % this.level.spawns.length]; Object.assign(p, { x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: 0 }); }
  go(phase, secs) {
    this.phase = phase; this.ends = this.t + secs; this.baseAt = Infinity;
    if (phase === PHASE.SEEK) { this.baseAt = this.t + secs * TIME.baseOpens; this.seekStart = this.t; this.nervous = false; this.hatch(); }
    this.announce();
    for (const p of this.list) p.bot?.phase(phase);
  }
  finish(why) {
    if (this.phase === PHASE.END) return;
    for (const p of this.list) if (p.role === 'hide') { p.score += POINTS.survive; p.round += POINTS.survive; p.survived = true; } else p.survived = !!p.safeAt;
    const len = this.t - this.seekStart, hid = this.list.filter((p) => !p.wasSeek && p.role !== 'wait'), away = hid.filter((p) => p.survived).length;
    const row = (p) => ({ id: p.id, name: p.name, av: p.av, bot: !!p.bot, seek: !!p.wasSeek, finds: p.finds, whistles: p.whistles, boos: p.boos, ducks: p.ducks, round: p.round, score: p.score, survived: p.survived, safe: !!p.safeAt, found: p.foundAt == null ? null : r2(p.foundAt - this.seekStart), by: p.foundBy, in: p.hidIn });
    const rows = this.list.filter((p) => p.role !== 'wait').map(row).sort((a, b) => b.round - a.round);
    const show = this.list.filter((p) => p.survived && !p.safeAt && p.role === 'hide').sort((a, b) => (b.spot != null) - (a.spot != null) || !!a.bot - !!b.bot || b.round - a.round).slice(0, REVEAL.most).map((p) => ({ id: p.id, spot: p.spot, x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: r2(p.yaw) }));
    if (this.open) { const o = MAP_IDS.filter((m) => m !== this.cfg.map); if (this.round % 2 === 0) this.cfg.map = this.pick(o); }
    this.go(PHASE.END, TIME.end + show.length * REVEAL.each); this.all({ t: 'result', show, why, won: away ? 'hide' : 'seek', len: r2(len), away, hiders: hid.length, rows, awards: awards(this.list.filter((p) => p.role !== 'wait')), next: this.cfg.map });
  }

  // ---- movement ----
  eye(p) { return p.y + (p.flags & F.crouch ? EYE_CROUCH : EYE); }
  at(p) { const s = p.spot == null ? null : this.level.spots[p.spot]; return s ? { x: s.x, y: s.y, z: s.z } : p; }
  moved(p, m) {
    if (p.spot != null || p.role === 'out') return;
    const L = this.level; let [x, y, z] = Array.isArray(m.p) ? m.p : [];
    if (![x, y, z].every(Number.isFinite)) return;
    p.yaw = num(m.yaw, -99, 99); p.pitch = num(m.pitch, -1.5, 1.5);
    const box = p.role === 'hide' && !!(m.f & F.box), crouch = box || !!(m.f & F.crouch), run = !!(m.f & F.run) && !crouch;
    p.flags = (crouch ? F.crouch : 0) | (run ? F.run : 0) | (box ? F.box : m.f & F.torch) | (m.f & F.air);
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < 0.002 && Math.abs(y - p.y) < 0.01) { p.moving = p.vx = p.vz = 0; p.movedAt = this.t; return; }
    const g = L.ground(x, z, Math.max(y, p.y) + STEP + 0.05);
    const h = crouch ? CROUCH : STAND, my = Math.max(p.y, y) + 0.7;
    const ok = d <= p.budget + 0.06 && y >= g - 0.12 && y <= p.y + Math.max(STEP * 2, d * 1.4) + 0.1 && (y <= p.y + 0.01 || y <= Math.max(g, p.foot ?? p.y) + RISE) && L.free(x, y, z, Math.min(h, 1), RADIUS - 0.07) && (d < 0.05 || L.sees(p.x, my, p.z, x, my, z) || d < 0.6);
    if (!ok) { p.bad = (p.bad || 0) + 1; this.tell(p.id, { t: 'fix', ...this.pose(p) }); return; }
    const el = num(this.t - p.movedAt, 0.03, 0.2); p.vx = num((x - p.x) / el, -6, 6); p.vz = num((z - p.z) / el, -6, 6); p.movedAt = this.t;
    p.budget -= d; p.moving = Math.max(d, y > g + 0.05 ? 0.02 : 0); if (!(p.flags & F.air)) this.travel(p, d); p.x = x; p.y = y; p.z = z; p.top = Math.max(p.top, y);
    if (y - g < 0.12) { if (p.top - y > 0.35) this.noise(p, 'land', NOISE.land * num((p.top - y) * 1.1, 0.6, 1.5) * (p.flags & F.crouch ? 0.7 : 1)); p.foot = p.top = y; } // feet back on something
  }
  travel(p, d) { // footsteps come from distance actually covered
    if (p.flags & F.crouch) return;
    const run = p.flags & F.run; p.stepAt += d; if (p.stepAt < (run ? 1.25 : 0.82)) return; p.stepAt = 0;
    const s = p.role === 'seek'; this.noise(p, run ? 'run' : 'walk', s ? (run ? NOISE.seekrun : NOISE.seekwalk) : run ? NOISE.run : NOISE.walk);
  }

  /** A sound at a place. Everyone within range hears it; walls take some of it away. */
  noise(src, kind, range, extra) {
    if (src.did && this.phase === PHASE.SEEK && kind !== 'breath' && kind !== 'whistle') src.did.noise++;
    const a = src.id ? this.at(src) : src, L = this.level, y = a.y + 1;
    for (const q of this.players.values()) {
      if (q === src || q.role === 'wait') continue;
      const b = this.at(q), d = Math.hypot(a.x - b.x, (a.y - b.y) * 1.6, a.z - b.z); if (d > range) continue;
      const clear = L.sees(a.x, y, a.z, b.x, b.y + 1.4, b.z); if (!clear && d > range * 0.72) continue;
      if (q.bot) { q.bot.hear(kind, a, d, range, src); continue; }
      if (q.gone) continue;
      const blur = q.role === 'seek' && src.id && src.role === 'hide' && !clear ? Math.min(2.2, d * 0.14) : 0, j = () => (this.rand() - 0.5) * 2 * blur;
      this.send(q.id, { t: 'ev', k: 'noise', n: kind, id: blur ? 0 : src.id || 0, x: r2(a.x + j()), y: r2(a.y), z: r2(a.z + j()), v: r2(1 - d / range), m: clear ? 0 : 1, ...extra });
    }
  }

  /** May this viewer know where that player is? Seekers only get people they could actually see. */
  canSee(q, p) {
    if (q === p || q.role === 'out' || q.role === 'safe' || q.role === 'wait') return true;
    if (this.phase === PHASE.END) return true;
    if (this.phase === PHASE.HIDE) { if (q.role === 'hide') return true; if (this.t > q.peekUntil) return false; }
    if (p.role === 'out' || p.role === 'safe') return false;
    if (q.role === p.role) return true;
    if (p.spot != null) return false;
    const last = q.seenBy.get(p.id); if (last && this.t - last < 0.35) return true;
    const e = this.at(q), ey = q.spot != null ? this.level.spots[q.spot].ey : this.eye(q), d = Math.hypot(p.x - e.x, p.z - e.z), nx = d ? (p.z - e.z) / d : 0, nz = d ? -(p.x - e.x) / d : 0, c = p.flags & F.crouch;
    const see = (d < 2.6 && Math.abs(p.y - e.y) < 1.5) || this.level.seesBody(e.x, ey, e.z, p, c) || this.level.seesBody(e.x + nx * 0.6, ey, e.z + nz * 0.6, p, c) || this.level.seesBody(e.x - nx * 0.6, ey, e.z - nz * 0.6, p, c);
    if (see) q.seenBy.set(p.id, this.t); return see;
  }

  // ---- hiding ----
  spotFor(p, id, range) { const s = this.level.spots[id]; if (!s) return null; return Math.abs(s.y - p.y) < 1.6 && Math.min(Math.hypot(s.ox - p.x, s.oz - p.z), Math.hypot(s.x - p.x, s.z - p.z)) <= range ? s : null; }
  enter(p, id) {
    if (p.role !== 'hide' || p.spot != null) return;
    const s = this.spotFor(p, id, 2.2); if (!s) return;
    if (this.list.some((q) => q.spot === id)) return this.tell(p.id, { t: 'ev', k: 'full' });
    this.noise({ x: s.x, y: s.y, z: s.z }, 'door', NOISE.door, { spot: id }); p.spot = id; p.hidIn = s.kind; p.flags &= ~F.box; p.spotAt = this.t; p.x = s.ox; p.z = s.oz;
    const g = this.level.ground(s.ox, s.oz, s.y + STEP); if (g > -10) p.y = g;
    this.tell(p.id, { t: 'spot', id }); this.all({ t: 'ev', k: 'spot', spot: id }, (q) => q !== p);
  }
  exit(p, quiet) {
    if (p.spot == null) return; const id = p.spot, s = this.level.spots[id];
    p.spot = null; p.budget = 1.2; p.yaw = s.yaw;
    if (!quiet) this.noise({ x: s.x, y: s.y, z: s.z }, 'door', NOISE.door, { spot: id });
    this.tell(p.id, { t: 'spot', id: null, was: id, ...this.pose(p) }); this.all({ t: 'ev', k: 'spot', spot: id }, (q) => q !== p);
  }
  whistle(p) {
    if (this.t - p.whistleAt < WHISTLE_COOL || this.phase !== PHASE.SEEK) return; p.whistleAt = this.t; p.whistles++;
    const n = this.nearestSeeker(p); if (n < 14) this.give(p, POINTS.whistle, 'Cheeky whistle');
    this.noise(p, 'whistle', NOISE.whistle); this.tell(p.id, { t: 'ev', k: 'whistled' });
  }
  throwPebble(p, yaw, pitch) {
    if (p.pebbles <= 0 || p.spot != null || this.t - (p.threwAt ?? -9) < 0.6) return; p.pebbles--; p.threwAt = this.t;
    let x = p.x, y = this.eye(p) - 0.1, z = p.z, t = 0; const c = Math.cos(pitch), v = 11.5; let vx = Math.sin(yaw) * c * v, vy = Math.sin(pitch) * v + 2.4, vz = Math.cos(yaw) * c * v; const pts = [[x, y, z]], hit = {};
    for (let i = 0, b = 0; i < 70 && b < 3; i++) {
      const dt = 0.04; vy -= 9.8 * dt; const d = Math.hypot(vx, vy, vz) * dt, ux = (vx * dt) / d, uy = (vy * dt) / d, uz = (vz * dt) / d, r = this.level.ray(x, y, z, ux, uy, uz, d, false, hit);
      const k = Math.max(0, r - 0.03); x += ux * k; y += uy * k; z += uz * k; t += dt; pts.push([r2(x), r2(y), r2(z)]);
      if (r < d - 1e-6) { b++; const s = vx * hit.nx + vy * hit.ny + vz * hit.nz; vx = (vx - 1.5 * s * hit.nx) * 0.5; vy = (vy - 1.5 * s * hit.ny) * 0.5; vz = (vz - 1.5 * s * hit.nz) * 0.5; this.throws.push({ at: this.t + t, x, y, z, p, v: b === 1 ? 1 : 0.5 }); }
      if (y < -5) break;
    }
    this.all({ t: 'ev', k: 'pebble', id: p.id, pts }, (q) => q === p || q.role !== 'seek' || this.canSee(q, p));
    this.tell(p.id, { t: 'ev', k: 'pebbles', n: p.pebbles });
  }

  // ---- seeking ----
  startSearch(p, id) {
    if (this.t < p.stunned) return;
    const s = this.spotFor(p, id, SEARCH.range); if (!s || p.search) return;
    p.search = { id, until: this.t + SEARCH.time }; this.noise({ x: s.x, y: s.y, z: s.z }, 'search', NOISE.search, { spot: id });
    this.tell(p.id, { t: 'ev', k: 'searching', spot: id });
    const q = this.list.find((h) => h.spot === id); if (q) this.tell(q.id, { t: 'ev', k: 'rattle' });
  }
  finishSearch(p) {
    const id = p.search.id; p.search = null; if (!this.spotFor(p, id, SEARCH.range + 0.5)) return this.tell(p.id, { t: 'ev', k: 'searched', spot: id, hit: false, off: true });
    const q = this.list.find((h) => h.spot === id && h.role === 'hide');
    this.all({ t: 'ev', k: 'opened', spot: id });
    if (q) return this.found(p, q);
    this.checked.set(id, this.t + SEARCH.checked); this.all({ t: 'ev', k: 'checked', spot: id, for: SEARCH.checked }, (h) => h.role !== 'hide');
    const s = this.level.spots[id]; for (const h of this.list) if (h.role === 'hide' && h.spot != null && h.spot !== id && !h.close?.has(id)) { const a = this.at(h); if (Math.hypot(a.x - s.x, a.z - s.z) < 2.6 && Math.abs(a.y - s.y) < 1.5) { (h.close ??= new Set()).add(id); this.give(h, POINTS.closecall, 'Close call'); } }
  }
  swing(p) {
    if (this.t - p.swingAt < TAG.cool || this.t < p.stunned) return; p.swingAt = this.t;
    const ex = p.x, ey = this.eye(p), ez = p.z, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw); let best = null, bd = 9;
    for (const q of this.players.values()) {
      if (q.role !== 'hide' || q.spot != null) continue;
      const dx = q.x - ex, dz = q.z - ez, d = Math.hypot(dx, dz); if (d > TAG.range + (p.bot ? 0 : TAG.slack) || Math.abs(q.y - p.y) > 1.7) continue;
      if (d > 0.5 && (dx * fx + dz * fz) / d < TAG.cone) continue;
      if (!this.level.seesBody(ex, ey, ez, q, q.flags & F.crouch)) continue; if (d < bd) { bd = d; best = q; }
    }
    let dud = -1; if (!best) this.decoys.forEach(([, x, y, z], i) => { const dx = x - ex, dz = z - ez, d = Math.hypot(dx, dz); if (d < Math.min(bd, TAG.range) && Math.abs(y - p.y) < 1.5 && (d < 0.5 || (dx * fx + dz * fz) / d > TAG.cone) && this.level.sees(ex, ey, ez, x, y + 0.6, z)) { bd = d; dud = i; } });
    if (dud >= 0) { const [id, x, y, z] = this.decoys.splice(dud, 1)[0]; this.all({ t: 'ev', k: 'dud', id, x, y, z, by: p.id }); }
    this.all({ t: 'ev', k: 'swing', id: p.id }, (q) => this.canSee(q, p)); if (best) this.found(p, best); else this.noise(p, 'swing', NOISE.swing);
  }
  found(p, q) {
    if (q.role !== 'hide') return; const first = !this.list.some((h) => h.foundAt != null);
    q.foundAt = this.t; q.foundBy = p.id; q.lasted = this.t - this.seekStart; if (p.did) p.did.first ??= q.lasted; const boxed = !!(q.flags & F.box); q.flags &= ~F.box; if (boxed) q.hidIn = 'disguise'; const spot = q.spot, a = this.at(q);
    p.finds++; this.give(p, POINTS.find + (first ? POINTS.first : 0), first ? 'First find' : 'Found');
    if (spot != null) this.exit(q, true); q.role = 'out'; q.holding = false; const lost = q.carry; q.carry = 0;
    this.all({ t: 'ev', k: 'found', id: q.id, by: p.id, box: boxed ? 1 : 0, ducks: lost, spot, x: r2(a.x), y: r2(a.y), z: r2(a.z) });
    if (this.cfg.mode === 'infection') q.turnAt = this.t + 3.5;
    this.announce(); if (!q.turnAt) this.rise(q, a); this.checkEnd();
  }
  listen(p) {
    if (this.t - p.listenAt < LISTEN.cool) return; p.listenAt = this.t; p.listenDue = this.t + LISTEN.wait;
    this.tell(p.id, { t: 'ev', k: 'listening' }); for (const q of this.list) if (q.role === 'hide') { const a = this.at(q); if (Math.hypot(a.x - p.x, a.z - p.z) < LISTEN.range) { if (q.bot) q.bot.warned(); else this.tell(q.id, { t: 'ev', k: 'hush', for: LISTEN.wait }); } }
  }
  heard(p) {
    p.listenDue = 0; const out = [], j = () => (this.rand() - 0.5) * 2 * LISTEN.jitter;
    for (const q of this.list) if (q.role === 'hide' && !(q.holding && q.breath > 0)) { const a = this.at(q); if (Math.hypot(a.x - p.x, (a.y - p.y) * 1.3, a.z - p.z) < LISTEN.range) out.push([r2(a.x + j()), r2(a.y + 1), r2(a.z + j())]); }
    if (p.bot) p.bot.pinged(out); else this.tell(p.id, { t: 'ev', k: 'pings', at: out });
  }
  /** A seeker has just laid eyes on someone: tell the hider, so they can panic. */
  alarm(s, h) {
    if (this.phase !== PHASE.SEEK || h.role !== 'hide' || h.spot != null || (h.flags & F.box && !(h.moving > 0.01))) return; const last = h.alarms.get(s.id) ?? -99; h.alarms.set(s.id, this.t);
    if (this.t - last > 5) this.all({ t: 'ev', k: 'spotted', id: h.id, by: s.id }, (q) => q === h || q === s || q.role === 'out');
  }
  give(p, n, why) { p.score += n; p.round += n; this.tell(p.id, { t: 'ev', k: 'points', n, why }); }
  nearestSeeker(p) { const a = this.at(p); let d = 99; for (const q of this.players.values()) if (q.role === 'seek') d = Math.min(d, Math.hypot(q.x - a.x, (q.y - a.y) * 1.8, q.z - a.z)); return d; }
  checkEnd() { if (this.phase === PHASE.SEEK && !this.list.some((p) => p.role === 'hide' && !(p.gone && this.t - p.gone > 20))) this.finish('all'); }

  // ---- ghosts ----
  haunts(p) { return this.phase === PHASE.SEEK && !!p.haunt && !p.gone && (p.role === 'out' || p.role === 'safe'); }
  rise(p, a) { if (this.phase !== PHASE.SEEK) return; p.haunt = { x: a.x, y: a.y, z: a.z, yaw: p.yaw }; p.hauntAt = this.t; p.nextBoo = this.t + 10 + this.rand() * 25; this.tell(p.id, { t: 'ev', k: 'haunt', x: r2(a.x), y: r2(a.y), z: r2(a.z) }); }
  float(p, m) { // through walls, but no faster than a ghost can go and not out of the place
    if (!Array.isArray(m.p) || m.p.length !== 3 || !m.p.every(Number.isFinite)) return; const g = p.haunt, B = this.level.reach, [x, y, z] = m.p;
    const dx = x - g.x, dy = y - g.y, dz = z - g.z, d = Math.hypot(dx, dy, dz), k = Math.min(1, (GHOST.speed * 1.4 * Math.min(1, this.t - p.hauntAt) + 0.4) / (d || 1)); p.hauntAt = this.t; g.yaw = num(m.yaw, -99, 99);
    g.x = num(g.x + dx * k, B[0], B[3]); g.y = num(g.y + dy * k, B[1], B[4]); g.z = num(g.z + dz * k, B[2], B[5]);
  }
  /** Frighten a seeker who is close, or else make a noise that sends them the wrong way. */
  boo(p) {
    if (this.t - p.booAt < GHOST.cool) return; p.booAt = this.t; const g = p.haunt, L = this.level; let hit = 0;
    for (const q of this.list) {
      if (q.role !== 'seek' || q.gone || this.t - q.scaredAt < GHOST.again) continue; const d = Math.hypot(q.x - g.x, q.z - g.z); if (d > GHOST.reach || Math.abs(q.y - g.y) > 2 || (d > 1.2 && !L.sees(g.x, g.y + 1, g.z, q.x, this.eye(q), q.z))) continue;
      hit++; q.scaredAt = this.t; q.stunned = this.t + GHOST.stun; if (q.search) { q.search = null; this.tell(q.id, { t: 'ev', k: 'searched' }); } this.tell(q.id, { t: 'ev', k: 'boo', id: p.id, you: 1, x: r2(g.x), y: r2(g.y), z: r2(g.z) }); q.bot?.spooked();
      this.all({ t: 'ev', k: 'fright', id: q.id }, (o) => o !== q);
    }
    if (hit) { p.boos += hit; this.give(p, POINTS.boo * hit, 'Boo!'); } else {
      const s = L.spots.filter((o) => Math.abs(o.y - g.y) < 1.8 && Math.hypot(o.x - g.x, o.z - g.z) < 1.9 && !this.list.some((h) => h.spot === o.id)).sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z))[0]; // never gives away a friend
      if (s) this.noise({ x: s.x, y: s.y, z: s.z }, 'door', GHOST.noise, { spot: s.id }); else this.noise({ x: g.x, y: g.y, z: g.z }, 'boo', GHOST.noise);
    }
    this.all({ t: 'ev', k: 'boo', id: p.id, x: r2(g.x), y: r2(g.y), z: r2(g.z) }, (q) => q.role !== 'seek');
  }
  botGhost(p) { // computer players haunt now and then: mostly furniture, sometimes a seeker
    if (this.t < p.nextBoo) return; p.nextBoo = this.t + 24 + this.rand() * 26; const s = this.pick(this.list.filter((q) => q.role === 'seek')); if (!s) return;
    const near = this.level.spots.filter((o) => { const d = Math.hypot(o.x - s.x, o.z - s.z); return d > 4 && d < 12 && Math.abs(o.y - s.y) < 2; }), o = this.rand() < 0.35 || !near.length ? null : this.pick(near);
    Object.assign(p.haunt, o ? { x: o.x, y: o.y, z: o.z } : { x: s.x + Math.sin(s.yaw) * 1.1, y: s.y, z: s.z + Math.cos(s.yaw) * 1.1, yaw: s.yaw + Math.PI }); this.boo(p);
  }

  // ---- cheating ----
  peek(p) {
    if (p.peeks >= PEEK.times || this.t < p.peekUntil + PEEK.gap || this.ends - this.t < PEEK.for) return; p.peeks++; p.peekUntil = this.t + PEEK.for; p.score -= PEEK.cost; p.round -= PEEK.cost;
    this.all({ t: 'ev', k: 'peek', id: p.id, for: PEEK.for, left: PEEK.times - p.peeks, cost: PEEK.cost });
    for (const q of this.list) if (q.bot && q.role === 'hide') q.bot.freeze(p); if (p.bot) p.bot.glimpse();
  }

  // ---- time ----
  tick(dt) {
    this.t += dt; const { t, phase } = this;
    if (!this.humans.length) { this.empty += dt; } else this.empty = 0;
    for (const p of this.list) if (p.gone && t - p.gone > 25) this.leave(p.id);
    if (phase === PHASE.LOBBY) { if (this.open && this.ends && t > this.ends && this.humans.length) this.begin(); return; }
    if (phase === PHASE.LOAD) { if (this.humans.length && this.humans.every((p) => p.ready) || t > this.ends) this.go(PHASE.HIDE, TIME.hide); return this.snap(); }
    if (phase === PHASE.END) { if (t > this.ends) { if (this.humans.length) this.begin(); else this.ends = t + 5; } return this.snap(); }
    for (const [id, until] of this.checked) if (until < t) this.checked.delete(id);
    for (let i = this.throws.length - 1; i >= 0; i--) { const w = this.throws[i]; if (w.at <= t) { this.throws.splice(i, 1); this.noise({ x: w.x, y: w.y, z: w.z }, 'pebble', NOISE.pebble * w.v); } }
    const seek = phase === PHASE.SEEK;
    for (let i = this.missing.length - 1; i >= 0; i--) if (this.missing[i].at <= t) { const o = this.missing.splice(i, 1)[0]; this.tell(o.to, { t: 'ev', k: 'duck', id: o.duck[0] }); }
    for (const p of this.players.values()) {
      const S = SPEED[p.role] ?? SPEED.hide; p.budget = Math.min(2.6, p.budget + S[p.flags & F.crouch ? 'crouch' : p.flags & F.run ? 'run' : 'walk'] * 1.18 * dt);
      if (p.bot) p.bot.tick(dt);
      if (p.turnAt && t > p.turnAt) { p.turnAt = 0; p.role = 'seek'; const b = this.level.base; Object.assign(p, { x: b.x, y: b.y, z: b.z, yaw: b.yaw }); this.sync(p); this.announce(); p.bot?.phase(PHASE.SEEK); }
      if (p.search && t >= p.search.until) this.finishSearch(p);
      if (p.listenDue && t >= p.listenDue) this.heard(p);
      if (p.bot && this.haunts(p)) this.botGhost(p);
      if (p.bot && phase === PHASE.HIDE && p.role === 'seek' && !p.peeks && this.ends - t < 20 && this.rand() < dt * 0.045) this.peek(p);
      if (p.role !== 'hide') continue;
      if (seek && p.spot == null && this.ducks.length) { const i = this.ducks.findIndex((d) => Math.hypot(d[1] - p.x, d[3] - p.z) < DUCKS.reach && Math.abs(d[2] - p.y) < 1); if (i >= 0) this.grab(p, i); }
      // Breath: holding hides you from ears, until it runs out.
      if (p.holding && p.breath > 0 && t > p.gaspLock) { p.breath -= dt / BREATH.hold; if (p.breath <= 0) { p.breath = 0; p.holding = false; p.gaspLock = t + BREATH.lock; this.noise(p, 'gasp', NOISE.gasp); this.tell(p.id, { t: 'ev', k: 'gasp' }); } } else { if (t < p.gaspLock) p.holding = false; p.breath = Math.min(1, p.breath + dt / BREATH.back); }
      if (!seek) continue;
      p.near = this.nearestSeeker(p);
      if (!p.holding && p.near < BREATH.heard && t > p.breathAt) { p.breathAt = t + 1.5 + this.rand() * 0.5; this.noise(p, 'breath', NOISE.breath); }
      if (p.near < FOOLED.near && p.flags & F.box && !(p.moving > 0.01)) p.passed = true; else if (!(p.flags & F.box)) p.passed = false; else if (p.passed && p.near > FOOLED.gone) { p.passed = false; this.give(p, POINTS.fooled, 'Fooled them'); this.tell(p.id, { t: 'ev', k: 'fooled' }); }
      p.tick1 = (p.tick1 ?? 0) + dt; if (p.tick1 >= 1) { p.tick1 -= 1; p.score += POINTS.second; p.round += POINTS.second; }
      const b = this.level.base, d = Math.hypot(p.x - b.x, p.z - b.z); if (d > 6) p.away = true;
      if (t > this.baseAt && p.spot == null) { if (p.away && d < SAFE_RANGE && Math.abs(p.y - b.y) < 1.2) this.home(p); }
    }
    if (seek && this.phase === PHASE.SEEK) {
      if (t > this.baseAt && !this.baseSaid) { this.baseSaid = this.round; this.all({ t: 'ev', k: 'base' }); }
      if (!this.nervous && this.ends - t < TIME.nervous) { this.nervous = true; this.all({ t: 'ev', k: 'nervous' }); for (const p of this.list) if (p.role === 'hide') this.noise(p, 'whistle', NOISE.whistle); }
      this.checkEnd();
    } else this.baseSaid = 0;
    if (this.phase === phase && t > this.ends) { if (phase === PHASE.HIDE) this.go(PHASE.SEEK, this.cfg.time); else this.finish('time'); }
    if (this.phase === phase) for (const p of this.players.values()) watch(p, dt, seek);
    this.bounce(dt); this.snap();
  }
  home(p) { p.safeAt = this.t; p.role = 'safe'; p.holding = false; this.give(p, POINTS.safe, 'Home safe'); this.all({ t: 'ev', k: 'safe', id: p.id }); this.announce(); this.rise(p, p); this.checkEnd(); }

  snap() {
    if (this.t < this.snapAt) return; this.snapAt = this.t + 1 / 15 - 0.004;
    const rows = new Map(), balls = this.balls?.length ? this.ballRows(false) : []; for (const b of this.balls ?? []) if (!b.awake && b.tail > 0) b.tail--;
    const count = this.phase === PHASE.HIDE || this.phase === PHASE.LOAD;
    for (const p of this.players.values()) { if (p.role === 'wait') continue; const a = p.spot != null ? this.at(p) : p; rows.set(p.id, [p.id, r2(a.x), r2(a.y), r2(a.z), r2(p.yaw), r2(p.pitch), (p.flags & (7 | F.box | F.air)) | (p.role === 'seek' ? F.seek : 0) | (p.spot != null ? F.spot : 0) | (p.holding ? F.hold : 0) | (count && p.role === 'seek' && this.t > p.peekUntil ? F.count : 0), p.spot ?? -1, p.flags & F.box ? 0 : p.carry]); }
    const ghosts = this.phase === PHASE.SEEK ? this.list.filter((p) => this.haunts(p) && (!p.bot || this.t - p.booAt < 1.6)).map((p) => [p.id, r2(p.haunt.x), r2(p.haunt.y), r2(p.haunt.z), r2(p.haunt.yaw), 0, F.ghost, -1]) : [];
    for (const q of this.players.values()) {
      if (q.bot || q.gone) continue; const out = q.role === 'seek' ? [] : ghosts.filter((g) => g[0] !== q.id);
      for (const p of this.players.values()) if (p !== q && rows.has(p.id) && !((p.role === 'out' || p.role === 'safe') && this.phase !== PHASE.END) && this.canSee(q, p)) { out.push(rows.get(p.id)); if (q.role === 'seek' && p.role === 'hide') { const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz); if (d < 14 && (dx * Math.sin(q.yaw) + dz * Math.cos(q.yaw)) / (d || 1) > 0.7) this.alarm(q, p); } }
      this.send(q.id, { t: 's', T: r2(this.t), l: r2(this.ends - this.t), p: out, m: [r2(q.breath), q.holding ? 1 : 0, r2(Math.min(99, q.near || 99)), r2(Math.max(0, LISTEN.cool - (this.t - q.listenAt)))], n: this.list.filter((p) => p.role === 'hide').length, ...(balls.length ? { b: balls } : {}) });
    }
  }
}
