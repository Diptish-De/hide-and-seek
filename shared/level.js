// Geometry of a map: solid boxes, collision, line of sight. Runs on server, browser host and light baker alike.
export const RADIUS = 0.27, STEP = 0.4, STAND = 1.72, CROUCH = 1.08, EYE = 1.58, EYE_CROUCH = 0.92;
export const PULL = 16, JUMP = 4.7, HOP = 3.3, LEDGE = 0.24; // gravity, take-off speeds standing and under a box, how high a lip your toes catch in mid-air
const CELL = 2;

export class Level {
  constructor(def) {
    this.def = def;
    this.id = def.id;
    this.spots = def.spots; this.base = def.base; this.spawns = def.spawns;
    this.solids = def.solids.map((s, i) => ({ ...s, i, c: Math.cos(s.yaw || 0), s: Math.sin(s.yaw || 0) }));
    this.grid = new Map();
    this.stamp = new Int32Array(this.solids.length); this.tick = 0;
    for (const b of this.solids) {
      const ex = Math.abs(b.c) * b.hx + Math.abs(b.s) * b.hz, ez = Math.abs(b.s) * b.hx + Math.abs(b.c) * b.hz;
      b.ex = ex; b.ez = ez;
      for (let i = Math.floor((b.x - ex) / CELL); i <= Math.floor((b.x + ex) / CELL); i++)
        for (let j = Math.floor((b.z - ez) / CELL); j <= Math.floor((b.z + ez) / CELL); j++) {
          const k = i * 4096 + j; let l = this.grid.get(k); if (!l) this.grid.set(k, l = []); l.push(b);
        }
    }
  }

  near(x, z, r, out = []) {
    const t = ++this.tick; out.length = 0;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
        const l = this.grid.get(i * 4096 + j); if (!l) continue;
        for (const b of l) if (this.stamp[b.i] !== t) { this.stamp[b.i] = t; if (Math.abs(b.x - x) <= b.ex + r && Math.abs(b.z - z) <= b.ez + r) out.push(b); }
      }
    return out;
  }

  /** Highest surface under a foot-sized disc, no higher than `top`. */
  ground(x, z, top, r = 0.13) {
    let g = -50;
    for (const b of this.near(x, z, r, this._g ??= [])) {
      if (b.y1 > top || b.y1 <= g) continue;
      const dx = x - b.x, dz = z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
      const px = Math.max(0, Math.abs(lx) - b.hx), pz = Math.max(0, Math.abs(lz) - b.hz);
      if (px * px + pz * pz <= r * r) g = b.y1;
    }
    return g;
  }

  /** Can a body of this height stand here without touching anything? */
  free(x, y, z, h = STAND, r = RADIUS) {
    for (const b of this.near(x, z, r, this._f ??= [])) {
      if (b.y1 <= y + STEP || b.y0 >= y + h) continue;
      const dx = x - b.x, dz = z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
      const px = Math.max(0, Math.abs(lx) - b.hx), pz = Math.max(0, Math.abs(lz) - b.hz);
      if (px * px + pz * pz < r * r - 1e-6) return false;
    }
    return true;
  }

  /** Slide a body {x,y,z,vy} by (dx,dz), handling walls, stairs and falling. */
  move(p, dx, dz, dt, h = STAND) {
    const up = p.air ? LEDGE : STEP;
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
    for (let k = 0; k < n; k++) {
      let x = p.x + dx / n, z = p.z + dz / n;
      const list = this.near(x, z, RADIUS + 0.05, this._m ??= []);
      let shut = false; // no headroom that way
      for (let it = 0; it < 3 && !shut; it++) {
        let hit = false;
        for (const b of list) {
          if (b.y1 <= p.y + up || b.y0 >= p.y + h) continue;
          const ox = x - b.x, oz = z - b.z, lx = ox * b.c - oz * b.s, lz = ox * b.s + oz * b.c;
          const cx = Math.max(-b.hx, Math.min(b.hx, lx)), cz = Math.max(-b.hz, Math.min(b.hz, lz));
          let nx = lx - cx, nz = lz - cz, d = Math.hypot(nx, nz), push;
          if (d >= RADIUS) continue;
          if (d > 1e-5) { nx /= d; nz /= d; push = RADIUS - d; } else if (b.y0 > p.y + 0.9) { shut = true; break; } else { // centre is inside: leave by the nearest side
            const sx = b.hx - Math.abs(lx), sz = b.hz - Math.abs(lz);
            if (sx < sz) { nx = Math.sign(lx) || 1; nz = 0; push = sx + RADIUS; } else { nx = 0; nz = Math.sign(lz) || 1; push = sz + RADIUS; }
          }
          x += (nx * b.c + nz * b.s) * push; z += (-nx * b.s + nz * b.c) * push; hit = true;
        }
        if (!hit) break;
      }
      const g = this.ground(x, z, p.y + up + 0.01);
      if (shut || (g > p.y + 0.02 && !this.free(x, g, z, h, RADIUS - 0.05))) break;
      p.x = x; p.z = z;
      if (g > p.y && !(p.vy > 0)) { p.fell = Math.max(0, -(p.vy || 0)); p.y = g; p.vy = 0; p.air = false; } else if (p.y - g < 0.3 && !p.vy && !p.air) p.y = g; // glue to stairs going down
    }
    const g = this.ground(p.x, p.z, p.y + 0.05);
    if (p.y > g + 0.001 || p.vy > 0) {
      p.vy = (p.vy || 0) - PULL * dt; let y = p.y + p.vy * dt; if (p.vy > 0 && !this.free(p.x, y, p.z, h, RADIUS - 0.03)) { y = p.y; p.vy = 0; } // bumped a ceiling
      p.y = Math.max(g, y); if (p.y === g && p.vy <= 0) { if (p.air || p.vy < -2) p.fell = -p.vy; p.vy = 0; p.air = false; }
    } else { p.vy = 0; p.air = false; }
    if (p.y < -20) { const s = this.spawns[0]; p.x = s.x; p.y = s.y || 0; p.z = s.z; p.vy = 0; }
    return p;
  }

  /** Leave the ground. */
  jump(p, v = JUMP) { if (p.air || p.vy) return false; p.vy = v; p.air = true; return true; }

  /** Distance along a ray to the first solid, or `max`. `sight` skips things you can see through. */
  ray(ox, oy, oz, dx, dy, dz, max, sight = false, hit = null) {
    let best = max;
    const t = ++this.tick;
    // Walk grid cells along the ray.
    let i = Math.floor(ox / CELL), j = Math.floor(oz / CELL);
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
    const ix = Math.abs(dx) < 1e-9 ? 1e30 : 1 / dx, iz = Math.abs(dz) < 1e-9 ? 1e30 : 1 / dz;
    let tx = Math.abs(dx) < 1e-9 ? 1e30 : ((i + (dx > 0 ? 1 : 0)) * CELL - ox) * ix, tz = Math.abs(dz) < 1e-9 ? 1e30 : ((j + (dz > 0 ? 1 : 0)) * CELL - oz) * iz;
    const ddx = Math.abs(ix * CELL), ddz = Math.abs(iz * CELL);
    let at = 0;
    for (let guard = 0; guard < 200 && at <= best; guard++) {
      const l = this.grid.get(i * 4096 + j);
      if (l) for (const b of l) {
        if (this.stamp[b.i] === t || (sight && b.see)) continue;
        this.stamp[b.i] = t;
        const px = ox - b.x, pz = oz - b.z;
        const lx = px * b.c - pz * b.s, lz = px * b.s + pz * b.c, vx = dx * b.c - dz * b.s, vz = dx * b.s + dz * b.c;
        let t0 = 0, t1 = best, ax = 0;
        const slab = (o, v, lo, hi, a) => {
          if (Math.abs(v) < 1e-9) { if (o < lo || o > hi) t1 = -1; return; }
          let u = (lo - o) / v, w = (hi - o) / v; if (u > w) { const q = u; u = w; w = q; }
          if (u > t0) { t0 = u; ax = a; } if (w < t1) t1 = w;
        };
        slab(lx, vx, -b.hx, b.hx, 1); if (t1 < t0) continue;
        slab(oy, dy, b.y0, b.y1, 2); if (t1 < t0) continue;
        slab(lz, vz, -b.hz, b.hz, 3); if (t1 < t0) continue;
        if (t0 < best && ax) {
          best = t0;
          if (hit) {
            hit.box = b;
            if (ax === 2) { hit.nx = 0; hit.ny = -Math.sign(dy); hit.nz = 0; } else {
              const nx = ax === 1 ? -Math.sign(vx) : 0, nz = ax === 3 ? -Math.sign(vz) : 0;
              hit.nx = nx * b.c + nz * b.s; hit.ny = 0; hit.nz = -nx * b.s + nz * b.c;
            }
          }
        }
      }
      if (tx < tz) { at = tx; tx += ddx; i += si; } else { at = tz; tz += ddz; j += sj; }
    }
    return best;
  }

  sees(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz);
    return d < 0.01 || this.ray(ax, ay, az, dx / d, dy / d, dz / d, d, true) >= d - 0.02;
  }

  /** Can an eye at `e` see any of a body's head, chest or knees? */
  seesBody(ex, ey, ez, p, crouch) {
    const h = crouch ? CROUCH : STAND;
    return this.sees(ex, ey, ez, p.x, p.y + h - 0.12, p.z) || this.sees(ex, ey, ez, p.x, p.y + h * 0.6, p.z) || this.sees(ex, ey, ez, p.x, p.y + 0.3, p.z);
  }

  /** Walkable cells and links, flood-filled from the spawns. Built on first use because only the host needs it. */
  /** How far a ghost may drift: everywhere people can walk, and a little beyond. */
  get reach() { if (this._reach) return this._reach; const n = this.nav, r = (this._reach = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); for (let i = 0; i < n.n; i++) [n.x[i], n.y[i], n.z[i]].forEach((v, a) => { r[a] = Math.min(r[a], v); r[a + 3] = Math.max(r[a + 3], v); }); [-1.5, 0, -1.5, 1.5, 2.2, 1.5].forEach((v, a) => { r[a] += v; }); return r; }
  get nav() { return this._nav ??= new Nav(this); }
}

const NC = 0.3;
class Nav {
  constructor(level) {
    this.level = level;
    this.x = []; this.y = []; this.z = []; this.links = []; this.at = new Map();
    const q = [];
    const add = (i, j, y) => {
      const k = i * 65536 + j, l = this.at.get(k);
      if (l) for (const n of l) if (Math.abs(this.y[n] - y) < 0.3) return n;
      const x = i * NC, z = j * NC;
      if (!level.free(x, y, z, STAND, RADIUS + 0.01)) return -1;
      const n = this.x.length; this.x.push(x); this.y.push(y); this.z.push(z); this.links.push([]);
      if (l) l.push(n); else this.at.set(k, [n]);
      q.push([i, j, n]); return n;
    };
    for (const s of [...level.spawns, level.base]) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const i = Math.round(s.x / NC) + a, j = Math.round(s.z / NC) + b; add(i, j, level.ground(i * NC, j * NC, (s.y || 0) + STEP));
    }
    const D = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (let h = 0; h < q.length && q.length < 90000; h++) {
      const [i, j, n] = q[h];
      for (const [a, b] of D) {
        const g = level.ground((i + a) * NC, (j + b) * NC, this.y[n] + STEP);
        if (g < this.y[n] - 0.45) continue;
        if (a && b && (!this.has(i + a, j, this.y[n]) || !this.has(i, j + b, this.y[n]))) { if (!level.free(this.x[n] + a * NC / 2, this.y[n], this.z[n] + b * NC / 2, STAND, RADIUS)) continue; }
        const m = add(i + a, j + b, g);
        if (m >= 0 && m !== n) this.links[n].push(m);
      }
    }
    this.n = this.x.length;
    this.g = new Float32Array(this.n); this.from = new Int32Array(this.n); this.seen = new Int32Array(this.n); this.run = 0;
  }
  has(i, j, y) { const l = this.at.get(i * 65536 + j); return !!l && l.some((n) => Math.abs(this.y[n] - y) < 0.45); }
  nearest(x, y, z) {
    const ci = Math.round(x / NC), cj = Math.round(z / NC); let best = -1, bd = 1e9;
    for (let r = 0; r < 8 && best < 0; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      const l = this.at.get((ci + i) * 65536 + cj + j); if (!l) continue;
      for (const n of l) { if (Math.abs(this.y[n] - y) > 1.85) continue; const d = (this.x[n] - x) ** 2 + (this.z[n] - z) ** 2 + 6 * (this.y[n] - y) ** 2; if (d < bd) { bd = d; best = n; } }
    }
    return best;
  }
  /** A* from a to b (points). `cost(n)` can make cells unattractive. Returns [[x,y,z]...] or null. */
  path(a, b, cost = null) {
    const s = this.nearest(a.x, a.y, a.z), e = this.nearest(b.x, b.y, b.z); if (s < 0 || e < 0) return null;
    const run = ++this.run, { g, from, seen, x, y, z } = this, ex = x[e], ey = y[e], ez = z[e];
    const heap = [], key = [];
    const push = (n, k) => { let i = heap.length; heap.push(n); key.push(k); while (i) { const p = (i - 1) >> 1; if (key[p] <= k) break; heap[i] = heap[p]; key[i] = key[p]; i = p; } heap[i] = n; key[i] = k; };
    const pop = () => { const r = heap[0], n = heap.pop(), k = key.pop(), L = heap.length; if (L) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= L) break; if (c + 1 < L && key[c + 1] < key[c]) c++; if (key[c] >= k) break; heap[i] = heap[c]; key[i] = key[c]; i = c; } heap[i] = n; key[i] = k; } return r; };
    const H = (n) => Math.hypot(x[n] - ex, (y[n] - ey) * 2, z[n] - ez);
    g[s] = 0; seen[s] = run; from[s] = -1; push(s, H(s));
    const done = this.done?.length === this.n ? this.done : (this.done = new Int32Array(this.n));
    while (heap.length) {
      const n = pop(); if (done[n] === run) continue; done[n] = run;
      if (n === e) { const out = []; for (let k = e; k >= 0; k = from[k]) out.push([x[k], y[k], z[k]]); return this.smooth(out.reverse()); }
      for (const m of this.links[n]) {
        if (done[m] === run) continue;
        const c = g[n] + Math.hypot(x[m] - x[n], z[m] - z[n]) * (1 + (this.links[m].length < 7 ? 0.35 : 0)) + (cost ? cost(m) : 0);
        if (seen[m] !== run || c < g[m]) { g[m] = c; seen[m] = run; from[m] = n; push(m, c + H(m)); }
      }
    }
    return null;
  }
  straight(a, b) {
    const d = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.ceil(d / 0.25);
    if (Math.abs(a[1] - b[1]) > 0.05) return false;
    for (let i = 1; i < n; i++) if (!this.level.free(a[0] + (b[0] - a[0]) * i / n, a[1], a[2] + (b[2] - a[2]) * i / n, STAND, RADIUS + 0.02)) return false;
    return true;
  }
  smooth(p) {
    const out = [p[0]]; let i = 0;
    while (i < p.length - 1) { let j = Math.min(p.length - 1, i + 14); while (j > i + 1 && !this.straight(p[i], p[j])) j--; out.push(p[j]); i = j; }
    return out;
  }
}
