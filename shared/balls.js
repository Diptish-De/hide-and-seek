// Balls lying about that anyone can kick. The host decides where they are; every player runs the same sums so a kick is felt at once.
import { RADIUS } from './level.js';

/** r radius, g pull downwards, up how much of a fall comes back, roll how fast it stops, drag air, w how much of your speed it takes, loud how far a hard knock is heard. */
export const BALL = {
  beach: { r: 0.24, g: 5.2, up: 0.78, roll: 0.75, drag: 0.6, w: 1.35, loud: 6 },
  kick: { r: 0.17, g: 11, up: 0.76, roll: 0.85, drag: 0.08, w: 1.25, loud: 11 },
  foot: { r: 0.12, g: 12, up: 0.6, roll: 0.95, drag: 0.06, w: 1.3, loud: 10 },
  bowl: { r: 0.12, g: 14, up: 0.16, roll: 0.42, drag: 0, w: 0.8, loud: 13 },
};
/** What lies about on each map. */
export const PILE = {
  house: ['foot', 'beach', 'kick', 'kick'], school: ['foot', 'foot', 'kick', 'kick', 'beach', 'foot'], park: ['beach', 'beach', 'foot', 'foot', 'kick', 'kick'],
  depot: ['kick', 'foot', 'bowl', 'beach', 'kick'], museum: ['bowl', 'bowl', 'kick', 'beach'],
};
const FAST = 8;
export const ball = (id, kind, x, y, z) => ({ id, kind, x, y: y + BALL[kind].r, z, vx: 0, vy: 0, vz: 0, home: [x, y + BALL[kind].r, z], awake: false, rest: 0, hit: 0 });

/** Move one ball by dt. Leaves the hardest knock it took in `hit`. */
export function roll(L, b, dt) {
  b.hit = 0; if (!b.awake) return; const k = BALL[b.kind], r = k.r, sp = Math.hypot(b.vx, b.vy, b.vz); if (sp > FAST) { const s = FAST / sp; b.vx *= s; b.vy *= s; b.vz *= s; }
  const n = Math.max(1, Math.ceil((Math.min(sp, FAST) * dt) / (r * 0.6)), Math.ceil(dt / 0.02)), h = dt / n; let floor = false;
  for (let i = 0; i < n; i++) {
    b.vy -= k.g * h; const a = Math.exp(-k.drag * h); b.vx *= a; b.vz *= a; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
    for (const s of L.near(b.x, b.z, r + 0.02, (L._b ??= []))) {
      if (b.y - r >= s.y1 || b.y + r <= s.y0) continue;
      const ox = b.x - s.x, oz = b.z - s.z, lx = ox * s.c - oz * s.s, lz = ox * s.s + oz * s.c, cx = Math.max(-s.hx, Math.min(s.hx, lx)), cy = Math.max(s.y0, Math.min(s.y1, b.y)), cz = Math.max(-s.hz, Math.min(s.hz, lz));
      let nx = lx - cx, ny = b.y - cy, nz = lz - cz, d = Math.hypot(nx, ny, nz), out; if (d >= r) continue;
      if (d > 1e-6) { nx /= d; ny /= d; nz /= d; out = r - d; } else { // centre inside: leave by the nearest face
        const e = [s.hx - Math.abs(lx), s.y1 - b.y, s.hz - Math.abs(lz)], m = Math.min(...e); nx = ny = nz = 0; if (m === e[1]) ny = 1; else if (m === e[0]) nx = Math.sign(lx) || 1; else nz = Math.sign(lz) || 1; out = m + r;
      }
      const wx = nx * s.c + nz * s.s, wz = -nx * s.s + nz * s.c; b.x += wx * out; b.y += ny * out; b.z += wz * out;
      const v = b.vx * wx + b.vy * ny + b.vz * wz; if (ny > 0.7) floor = true; if (v >= 0) continue;
      const e = -v > 0.7 ? k.up : 0; b.hit = Math.max(b.hit, -v); b.vx -= (1 + e) * v * wx; b.vy -= (1 + e) * v * ny; b.vz -= (1 + e) * v * wz;
    }
  }
  if (floor) { const v = Math.hypot(b.vx, b.vz), q = Math.max(0, v - (0.12 + k.roll * v) * dt); if (v > 0) { b.vx *= q / v; b.vz *= q / v; } }
  b.rest = floor && Math.hypot(b.vx, b.vy, b.vz) < 0.14 ? b.rest + dt : 0; if (b.rest > 0.35) { b.awake = false; b.vx = b.vy = b.vz = 0; }
  if (b.y < -8) { [b.x, b.y, b.z] = b.home; b.vx = b.vy = b.vz = 0; }
}

/** Somebody walking at (vx,vz) runs into it. Returns how hard, 0 for a miss. */
export function kick(b, p, vx, vz, tall = 1.6) {
  const k = BALL[b.kind], reach = RADIUS + k.r; if (b.y + k.r < p.y + 0.02 || b.y - k.r > p.y + tall) return 0;
  let nx = b.x - p.x, nz = b.z - p.z, d = Math.hypot(nx, nz); if (d >= reach) return 0; const sp = Math.hypot(vx, vz);
  if (d < 1e-4) { nx = sp ? vx / sp : 1; nz = sp ? vz / sp : 0; } else { nx /= d; nz /= d; }
  if (sp > 0.5) { nx = nx * 0.65 + (vx / sp) * 0.35; nz = nz * 0.65 + (vz / sp) * 0.35; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; } // feet aim a little
  const push = Math.min(reach - d, 0.12); b.x += nx * push; b.z += nz * push; b.awake = true; b.rest = 0;
  const on = vx * nx + vz * nz, got = on * k.w - (b.vx * nx + b.vz * nz); if (got <= 0) return 0.01;
  b.vx += nx * got; b.vz += nz * got; if (on > 2 && b.vy < 1) b.vy += on * (b.kind === 'bowl' ? 0.02 : 0.42); return on;
}
/** Two balls meeting. */
export function clack(a, b) {
  const R = BALL[a.kind].r + BALL[b.kind].r, x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, d = Math.hypot(x, y, z); if (d >= R || d < 1e-5) return; const nx = x / d, ny = y / d, nz = z / d, o = (R - d) / 2;
  a.x -= nx * o; a.y -= ny * o; a.z -= nz * o; b.x += nx * o; b.y += ny * o; b.z += nz * o; const v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny + (a.vz - b.vz) * nz; if (v <= 0) return; const j = v * 0.9;
  a.vx -= nx * j; a.vy -= ny * j; a.vz -= nz * j; b.vx += nx * j; b.vy += ny * j; b.vz += nz * j; a.awake = b.awake = true; a.rest = b.rest = 0;
}
