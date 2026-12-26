// Computer players. They only act on what they could see or hear, and they make mistakes on purpose.
import { STAND, EYE } from './level.js';
import { PHASE, SPEED, F, TAG } from './rules.js';

export const BOT_NAMES = ['Marlow', 'Juno', 'Pip', 'Otto', 'Wren', 'Basil', 'Edie', 'Kit', 'Mabel', 'Rafi', 'Tamsin', 'Hugo', 'Nell', 'Ivo', 'Priya', 'Sol', 'Greta', 'Abel'];
const EASE = { pause: 2.2, search: 0.3, crowd: 1.4, breath: 0.25, near: 0.5 }; // how thorough computer seekers are; set so that about a third of hiders get away (see tests/balance.test.js)
const D = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.6, a.z - b.z);
const turn = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + Math.max(-k, Math.min(k, d)); };

export class Bot {
  constructor(room, me) {
    this.r = room; this.me = me; const R = room.rand;
    this.skill = 0.55 + R() * 0.4; this.brave = R(); this.cheek = R(); // how sharp, how likely to run home, how likely to whistle
    this.reset();
  }
  reset() { this.path = null; this.goal = null; this.mode = 'idle'; this.wait = 0; this.think = this.r.rand() * 0.3; this.seen = null; this.done = new Map(); this.scare = 0; this.wind = 1; this.hold = 0; this.look = null; this.stuck = 0; this.pingList = []; this.spotted = new Map(); }
  get L() { return this.r.level; }
  chance(p) { return this.r.rand() < p; }

  phase(ph) {
    if (ph === PHASE.HIDE || ph === PHASE.LOAD) { this.reset(); if (ph === PHASE.HIDE && this.me.role === 'hide') { this.wait = this.r.rand() * 1.5; this.pickHide(null); } }
    if (ph === PHASE.SEEK) { this.think = 0; if (this.me.role === 'seek') { this.reset(); this.wait = 0.4 + this.r.rand(); if (this.tipoff) this.noise = { ...this.tipoff, w: this.r.t + 5, kind: 'peek' }; } this.tipoff = null; }
  }

  // ---- getting about ----
  goTo(t, gait = 'run', cost = null) {
    this.path = this.L.nav.path(this.me, t, cost); this.step = 1; this.gait = gait; this.goal = t; this.stuck = 0; return !!this.path;
  }
  walk(dt) {
    const p = this.me, S = SPEED[p.role] ?? SPEED.hide; if (!this.path || this.step >= this.path.length) { this.path = null; p.flags &= ~(F.run | F.crouch); if (this.squat) p.flags |= F.crouch | (this.dress ? F.box : 0); p.moving = 0; return true; }
    let w = this.path[this.step], dx = w[0] - p.x, dz = w[2] - p.z, d = Math.hypot(dx, dz);
    while (d < 0.16 && this.step < this.path.length - 1) { w = this.path[++this.step]; dx = w[0] - p.x; dz = w[2] - p.z; d = Math.hypot(dx, dz); }
    if (d < 0.16) { this.path = null; return true; }
    let gait = this.gait; if (gait === 'run') { this.wind -= dt / (p.role === 'seek' ? 7 : 5); if (this.wind <= 0) this.puff = true; } else this.wind = Math.min(1, this.wind + dt * 0.3);
    if (this.puff) { gait = 'walk'; this.wind += dt * 0.5; if (this.wind > 0.7) this.puff = false; }
    const v = S[gait] * (0.86 + this.skill * 0.12), face = Math.atan2(dx, dz); p.yaw = turn(p.yaw, face, dt * 7);
    const m = Math.min(d, v * dt), ox = p.x, oz = p.z;
    p.flags = (p.flags & F.torch) | (gait === 'run' ? F.run : 0) | (gait === 'crouch' ? F.crouch : 0);
    this.L.move(p, (dx / d) * m, (dz / d) * m, dt, STAND);
    const got = Math.hypot(p.x - ox, p.z - oz); this.r.travel(p, got); p.moving = got;
    this.stuck = got < m * 0.3 ? this.stuck + dt : Math.max(0, this.stuck - dt);
    if (this.stuck > 0.8) { this.stuck = 0; const g = this.goal; if (++this.jams > 3) { this.jams = 0; this.path = null; return true; } this.goTo(g, this.gait); }
    return false;
  }

  tick(dt) {
    const p = this.me, ph = this.r.phase; if (p.role !== 'hide' && p.role !== 'seek') return;
    if (this.L.def.flashlight) p.flags |= F.torch;
    if (this.wait > 0) { this.wait -= dt; if (this.look != null) p.yaw = turn(p.yaw, this.look, dt * 3); return; }
    if (p.role === 'hide') this.hide(dt, ph); else if (ph === PHASE.SEEK) this.seek(dt);
  }

  // ---- hiding ----
  pickHide(away) {
    const { r, me, L } = this, taken = new Set(r.list.map((q) => q.spot ?? q.bot?.want).filter((v) => v != null)); this.want = null;
    const pts = L.spots.filter((s) => !taken.has(s.id)).map((s) => ({ s, x: s.ox, y: s.y, z: s.oz }));
    if (this.chance(0.28)) { // tuck in behind something instead
      const n = L.nav; for (let i = 0; i < 26; i++) { const k = (r.rand() * n.n) | 0; if (n.links[k].length > 5) continue; const q = { x: n.x[k], y: n.y[k], z: n.z[k] }; if (!L.sees(L.base.x, L.base.y + EYE, L.base.z, q.x, q.y + 0.8, q.z)) pts.push(q); }
    }
    let best = null, bs = -1e9;
    for (const q of pts) {
      const d = D(me, q), b = D(L.base, q); let s = Math.min(b, 16) * 0.5 - d * (away ? 0.5 : 0.12) + r.rand() * 9; if (d > 48) s -= 20;
      if (away) { s += Math.min(D(away, q), 18) * 0.9; if (this.L.sees(away.x, away.y + EYE, away.z, q.x, q.y + 1, q.z)) s -= 6; }
      if (s > bs) { bs = s; best = q; }
    }
    if (!best) return; this.mode = 'go'; this.want = best.s?.id ?? null; this.target = best; this.squat = this.dress = false; this.jams = 0;
    this.goTo(best, 'run', away ? this.fear(away) : null) || (this.mode = 'stay');
  }
  fear(a) { const n = this.L.nav; return (m) => { const d = Math.hypot(n.x[m] - a.x, n.z[m] - a.z); return d < 6 ? (6 - d) * 1.5 : 0; }; }
  threat() { // nearest seeker this hider can see
    let best = null, bd = 99; const p = this.me, a = this.r.at(p);
    for (const q of this.r.players.values()) { if (q.role !== 'seek') continue; const d = D(q, a); if (d < bd && d < 22 && (d < 5 || this.L.sees(a.x, a.y + 1, a.z, q.x, q.y + 1.4, q.z))) { bd = d; best = q; } }
    this.td = bd; return best;
  }
  hide(dt, ph) {
    const { me: p, r } = this; this.think -= dt; const go = this.think <= 0; if (go) this.think = 0.22 + r.rand() * 0.15;
    if (ph === PHASE.SEEK) {
      const near = p.near < 5.5 || this.scare > 0; this.scare -= dt; this.hold = near ? this.hold + dt : 0;
      const want = near && this.hold > 0.35 * (1.6 - this.skill) && (p.breath > 0.12 || p.holding && p.breath > 0.06); if (want !== p.holding) p.holding = want && r.t > (this.noHold ?? 0); if (!p.holding && near && p.breath <= 0.12) this.noHold = r.t + 2;
    }
    if (p.spot != null) {
      if (go && ph === PHASE.SEEK) {
        if (this.duckRun(p)) { r.exit(p); this.goTo(this.target, 'walk'); return; }
        if (this.homeRun(p)) { r.exit(p); return; }
        if (this.chance(0.012 * this.cheek) && p.near > 12) r.whistle(p);
        if (p.near > 11 && r.t - p.spotAt > 50 && this.chance(0.01)) { r.exit(p); this.pickHide(null); this.gait = 'crouch'; }
      }
      return;
    }
    const t = go && ph === PHASE.SEEK ? (this.enemy = this.threat()) : this.enemy;
    if (go && t && this.td < 11 && this.mode !== 'flee') {
      const looking = Math.cos(Math.atan2(p.x - t.x, p.z - t.z) - t.yaw) > 0.4;
      if (this.td < 4.2 || (looking && this.td < 9 && this.chance(0.5))) { this.mode = 'flee'; this.fleeing = r.t; this.pickHide(t); this.mode = 'flee'; }
    }
    if (this.mode === 'flee' && go && r.t - this.fleeing > 1.6) { if (t && this.td < 8) { this.fleeing = r.t; this.pickHide(t); this.mode = 'flee'; } else if (!t) this.mode = this.path ? 'go' : 'stay'; }
    if (go && this.mode !== 'home' && this.mode !== 'flee' && this.homeRun(p)) return;
    if (go && ph === PHASE.SEEK && this.mode === 'stay' && this.duckRun(p)) { this.goTo(this.target, 'walk'); return; }
    if (this.mode === 'home' && go && t && this.td < 5) { this.mode = 'flee'; this.fleeing = r.t; this.pickHide(t); this.mode = 'flee'; }
    if (ph === PHASE.SEEK && this.mode === 'go' && this.gait === 'run' && p.near < 12) this.gait = 'crouch';
    if (!this.walk(dt)) return;
    if (this.mode === 'duck') return this.pickHide(null);
    if (this.mode === 'stay') { if (go && this.chance(0.004)) this.pickHide(null); return; }
    if (this.want != null) { if (!t || this.td > 5 || !this.chance(0.7)) r.enter(p, this.want); if (p.spot == null && (this.fail = (this.fail || 0) + 1) > 3) { this.fail = 0; this.pickHide(t); return; } if (p.spot != null) { this.want = null; this.mode = 'stay'; } return; }
    if (this.mode !== 'home') { this.mode = 'stay'; this.squat = true; this.dress = this.chance(0.65); }
  }
  /** Fancy a duck? Only when the coast is clear, and the last two are left for people. */
  duckRun(p) {
    const { r } = this; if (!r.ducks.length || this.cheek < 0.3 || p.near < 13 || r.t - r.seekStart < 15 || !this.chance(0.02 * this.cheek) || (r.ducks.length <= 2 && r.humans.some((q) => q.role === 'hide'))) return false;
    const a = r.at(p), d = r.ducks.map(([, x, y, z]) => ({ x, y, z })).sort((m, n) => D(m, a) - D(n, a))[0]; if (D(d, a) > 20) return false;
    this.mode = 'duck'; this.want = null; this.squat = this.dress = false; this.jams = 0; this.target = d; return true;
  }
  homeRun(p) {
    const { r, L } = this; if (r.t < r.baseAt || this.brave < 0.35) return false;
    const d = D(this.r.at(p), L.base); let g = 99; for (const q of r.players.values()) if (q.role === 'seek') g = Math.min(g, D(q, L.base));
    if (p.near < 9 || g < d * 0.75 + 3 || !this.chance(0.2)) return false;
    this.mode = 'home'; this.want = null; this.squat = this.dress = false; this.goTo(L.base, 'run'); return true;
  }
  /** A ghost jumped out at this seeker. */
  spooked() { this.path = null; this.seen = null; this.noise = null; this.mode = 'idle'; this.wait = 1.4; }
  /** Someone is peeking: stand very still, if quick enough. */
  freeze() { if (this.path && this.chance(0.35 + this.skill * 0.5)) { this.wait = 0.8 + this.r.rand() * 0.8; this.me.moving = 0; this.me.flags &= ~F.run; } }
  /** What this seeker saw while cheating. */
  glimpse() { const q = this.r.list.find((h) => h.role === 'hide' && this.r.canSee(this.me, h)); this.tipoff = q ? { x: q.x, y: q.y, z: q.z } : null; }
  /** With several seekers about, each takes it easier, or nothing would stay hidden for long. */
  get crowd() { let n = 0; for (const q of this.r.players.values()) if (q.role === 'seek') n++; return 1 + EASE.crowd * (Math.min(n, 4) - 1); }
  warned() { if (this.chance(this.skill * 0.75)) this.scare = 2.4; }

  // ---- seeking ----
  hear(kind, a, d, range, src) {
    const p = this.me; if (p.role !== 'seek' || src?.role === 'seek' || (this.seen && this.r.t - this.seen.t < 1.5)) return;
    if (kind === 'breath' ? !this.chance(EASE.breath / this.crowd) : !this.chance(0.35 + 0.5 * (1 - d / range))) return;
    if (this.noise && this.noise.w > this.r.t && d > 6) return;
    const j = () => (this.r.rand() - 0.5) * Math.min(4, 0.6 + d * 0.22); this.noise = { x: a.x + j(), y: a.y, z: a.z + j(), w: this.r.t + 3, kind };
  }
  pinged(at) { for (const [x, y, z] of at) this.pingList.push({ x, y: y - 1, z }); }
  spy() {
    const { me: p, r, L } = this; let best = null, bd = 99;
    for (const q of r.players.values()) {
      if (q.role !== 'hide' || q.spot != null) continue; const d = D(p, q), c = q.flags & F.crouch, dark = L.def.flashlight ? 0.7 : 1;
      const box = q.flags & F.box, far = (box ? (q.moving > 0.01 ? 9 : 2.6) : q.moving > 0.01 ? 19 : c ? 8 : 13) * dark; if (d > far) { continue; }
      const a = Math.cos(Math.atan2(q.x - p.x, q.z - p.z) - p.yaw); if (a < 0.5 && d > 1.6) continue;
      if (!L.seesBody(p.x, p.y + EYE, p.z, q, c)) continue;
      const k = (this.spotted.get(q.id) ?? 0) + 0.2 * (1.6 - d / far) * (0.6 + this.skill) * (box && !(q.moving > 0.01) ? 0.22 : 1); this.spotted.set(q.id, k); if (k < 0.45) { this.look = Math.atan2(q.x - p.x, q.z - p.z); continue; }
      if (d < bd) { bd = d; best = q; }
    }
    if (best) this.seen = { q: best, t: r.t, x: best.x, y: best.y, z: best.z, d: bd }; else for (const [id, k] of this.spotted) this.spotted.set(id, Math.max(0, k - 0.05));
    return best;
  }
  seek(dt) {
    const { me: p, r, L } = this; if (p.search) return;
    this.think -= dt; if (this.think <= 0) {
      this.think = 0.16 + r.rand() * 0.08; const q = this.spy();
      if (q) {
        r.alarm(p, q); this.mode = 'chase'; const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d < TAG.range * 0.86) { this.reach = (this.reach ?? 0) + 0.2; p.yaw = Math.atan2(q.x - p.x, q.z - p.z); if (this.reach > 0.3 * (1.7 - this.skill)) { r.swing(p); this.reach = 0; } } else this.reach = 0;
        if (!this.path || Math.hypot(this.goal.x - q.x, this.goal.z - q.z) > 0.8) this.goTo({ x: q.x, y: q.y, z: q.z }, 'run');
      } else if (this.mode === 'chase') {
        if (r.t - this.seen.t < 3.5 && !this.path) { // lost them: check what they could have dived into
          const s = L.spots.filter((s) => D({ x: s.ox, y: s.y, z: s.oz }, this.seen) < 4.5).sort((a, b) => D({ x: a.ox, y: a.y, z: a.oz }, this.seen) - D({ x: b.ox, y: b.y, z: b.oz }, this.seen)); this.queue = s.slice(0, 2).map((x) => x.id); this.mode = 'idle';
        } else if (!this.path) this.mode = 'idle'; else if (r.t - this.seen.t < 0.8) this.goTo(this.seen.q.role === 'hide' && this.seen.q.spot == null ? this.seen.q : this.seen, 'run');
      } else if (this.noise && this.noise.w > r.t && this.mode !== 'noise') { this.mode = 'noise'; this.goTo(this.noise, 'run'); this.noise.w = 0; } else if (this.pingList.length && this.mode === 'idle') { const n = this.pingList.sort((a, b) => D(p, a) - D(p, b)).shift(); this.mode = 'noise'; this.goTo(n, 'run'); }
      if (!q && this.mode === 'patrol' && this.chance(0.12)) { const d = r.decoys.find(([, x, y, z]) => Math.hypot(x - p.x, z - p.z) < 1.9 && Math.abs(y - p.y) < 1); if (d) { p.yaw = Math.atan2(d[1] - p.x, d[3] - p.z); r.swing(p); this.wait = 0.7; } } // suspicious box
      if (this.mode === 'patrol' && this.chance(0.004) && r.t - p.listenAt > 22) { this.path = null; this.mode = 'idle'; r.listen(p); this.wait = 1.9; return; }
    }
    if (!this.walk(dt)) return;
    if (this.mode === 'check' && this.want != null) {
      const s = L.spots[this.want]; p.yaw = Math.atan2(s.x - p.x, s.z - p.z); r.startSearch(p, this.want); this.done.set(this.want, r.t); this.want = null; this.mode = 'idle'; this.wait = Math.min(2.8, (0.7 + r.rand() * EASE.pause) * this.crowd); this.look = p.yaw + (r.rand() - 0.5) * 4; return;
    }
    if (this.mode === 'noise') { const s = L.spots.filter((s) => D({ x: s.ox, y: s.y, z: s.oz }, p) < 3.6 && !(r.t - this.done.get(s.id) < 25)); if (s.length && this.chance(EASE.near)) this.queue = s.sort((a, b) => D(a, p) - D(b, p)).slice(0, this.crowd > 1 ? 1 : 2).map((x) => x.id); else { this.look = p.yaw + (r.rand() - 0.5) * 4; this.wait = 0.7; } }
    this.next();
  }
  next() {
    const { me: p, r, L } = this; this.mode = 'patrol'; this.jams = 0;
    let id = this.queue?.shift();
    if (id == null && this.chance(EASE.search / this.crowd)) { // the nearest place not looked in lately, more or less
      let bs = 1e9; for (const s of L.spots) { if (r.t - (this.done.get(s.id) ?? -99) < 55) continue; const c = D({ x: s.ox, y: s.y, z: s.oz }, p) + r.rand() * 12; if (c < bs) { bs = c; id = s.id; } }
    }
    if (id != null && !(r.checked.get(id) > r.t)) { const s = L.spots[id]; this.want = id; this.mode = 'check'; if (this.goTo({ x: s.ox, y: s.y, z: s.oz }, this.chance(0.2) ? 'run' : 'walk')) return; this.done.set(id, r.t); }
    const n = L.nav; let b = null, bs = -1e9; for (let i = 0; i < 12; i++) { const k = (r.rand() * n.n) | 0, q = { x: n.x[k], y: n.y[k], z: n.z[k] }, d = D(p, q), s = -Math.abs(d - 9) - (this.last && D(this.last, q) < 7 ? 8 : 0) + r.rand() * 4; if (s > bs) { bs = s; b = q; } }
    this.last = { x: p.x, y: p.y, z: p.z }; this.mode = 'patrol'; if (!this.goTo(b, 'walk')) this.wait = 0.3; if (this.chance(0.3)) { this.look = p.yaw + (r.rand() - 0.5) * 3.5; this.wait = 0.5; }
  }
}
