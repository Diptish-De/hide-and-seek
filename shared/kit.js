// Level-building kit. Maps are written in metres; +x east, +z south, y up.
import SIZES from './propsizes.js';

export class Kit {
  constructor(id, meta) {
    this.id = id; this.meta = meta;
    this.solids = []; this.boxes = []; this.props = []; this.spots = []; this.lamps = []; this.spawns = []; this.fx = []; this.windows = []; this.walls = [];
  }

  /** Box by corners. opts: solid, see (sight passes), draw, yaw, faces {px,nx,py,ny,pz,nz: material} */
  box(x0, y0, z0, x1, y1, z1, mat, o = {}) {
    const b = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, y0, y1, hx: Math.abs(x1 - x0) / 2, hz: Math.abs(z1 - z0) / 2, yaw: o.yaw || 0 };
    if (o.draw !== false) this.boxes.push({ ...b, mat, faces: o.faces, uv: o.uv, skip: o.skip });
    if (o.solid !== false) this.solids.push({ ...b, see: !!o.see, mat });
    return this;
  }
  /** Box by centre and size, standing on y. */
  block(x, z, w, d, h, mat, o = {}) { const y = o.y || 0; return this.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, mat, o); }
  floor(x0, z0, x1, z1, y, mat, t = 0.2, o = {}) { return this.box(x0, y - t, z0, x1, y, z1, mat, o); }

  /**
   * Straight axis-aligned wall. `a` is the material on the north/west side, `b` on the south/east side.
   * openings: [{at, w, h, sill}] with `at` measured from the wall's start to the opening's centre.
   * An opening with sill > 0 is a window (glazed); otherwise a doorway.
   */
  wall(x0, z0, x1, z1, { y = 0, h = 2.7, t = 0.16, a = 'plaster', b = a, open = [], trim = 'trim', skirt = true, cap = null } = {}) {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = alongX ? x1 - x0 : z1 - z0; if (h > 2) this.walls.push([alongX, alongX ? z0 : x0, alongX ? x0 : z0, alongX ? x1 : z1, y]);
    const seg = (s0, s1, y0, y1, mat, o = {}, th = t) => {
      if (s1 - s0 < 0.005 || y1 - y0 < 0.005) return;
      const faces = mat ? undefined : alongX ? { nz: a, pz: b } : { nx: a, px: b };
      if (alongX) this.box(x0 + s0, y0, z0 - th / 2, x0 + s1, y1, z0 + th / 2, mat || cap || a, { faces, ...o });
      else this.box(x0 - th / 2, y0, z0 + s0, x0 + th / 2, y1, z0 + s1, mat || cap || a, { faces, ...o });
    };
    let at = 0;
    const dress = (s0, s1) => { if (skirt && s1 - s0 > 0.02) seg(s0, s1, y, y + 0.11, trim, { solid: false }, t + 0.03); };
    for (const p of [...open].sort((p, q) => p.at - q.at)) {
      const s0 = p.at - p.w / 2, s1 = p.at + p.w / 2, sill = p.sill || 0, top = y + (p.h ?? 2.1);
      seg(at, s0, y, y + h); dress(at, s0);
      seg(s0, s1, top, y + h);
      if (sill) { seg(s0, s1, y, y + sill); dress(s0, s1); }
      const f = p.frame ?? 0.07, e = 0.015, fm = p.mat || trim;
      if (f) {
        seg(s0 - f, s0 + e, y + (sill ? sill - f : 0), top + f, fm, { solid: false }, t + 0.05);
        seg(s1 - e, s1 + f, y + (sill ? sill - f : 0), top + f, fm, { solid: false }, t + 0.05);
        seg(s0 - f, s1 + f, top - e, top + f, fm, { solid: false }, t + 0.05);
        if (sill) seg(s0 - f - 0.03, s1 + f + 0.03, y + sill - 0.05, y + sill, fm, { solid: false }, t + 0.16);
      }
      if (sill) {
        const mid = (s0 + s1) / 2; this.windows.push({ x: alongX ? x0 + mid : x0, z: alongX ? z0 : z0 + mid, alongX, w: p.w, y0: y + sill, y1: top, floor: y });
        seg(s0, s1, y + sill, top, 'glass', { see: true }, 0.02);
        if (p.bars !== false) {
          const n = Math.max(1, Math.round(p.w / 0.75));
          for (let i = 1; i < n; i++) { const s = s0 + (p.w * i) / n; seg(s - 0.02, s + 0.02, y + sill, top, fm, { solid: false }, 0.05); }
          const m = y + sill + (top - y - sill) * 0.55; seg(s0, s1, m - 0.02, m + 0.02, fm, { solid: false }, 0.05);
        }
      }
      at = s1;
    }
    seg(at, L, y, y + h); dress(at, L);
    return this;
  }

  /** Stairs rising in direction dir ('n','s','e','w') from the edge at (x,z), centred on it. */
  stairs(x, z, dir, w, rise, run, y0, mat, { side = 'trim', solidUnder = true } = {}) {
    const n = Math.round(rise / 0.19), sr = rise / n, st = run / n;
    const [dx, dz] = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[dir];
    for (let i = 0; i < n; i++) {
      const a = i * st, b = a + st, y1 = y0 + (i + 1) * sr, yb = solidUnder ? y0 : Math.max(y0, y1 - 0.3);
      const ax = x + dx * a - (dz ? w / 2 : 0), az = z + dz * a - (dx ? w / 2 : 0), bx = x + dx * b + (dz ? w / 2 : 0), bz = z + dz * b + (dx ? w / 2 : 0);
      this.box(Math.min(ax, bx), yb, Math.min(az, bz), Math.max(ax, bx), y1 - 0.035, Math.max(az, bz), side);
      const nx = -dx * 0.025, nz = -dz * 0.025; // tread with a nosing
      this.box(Math.min(ax, bx) + Math.min(0, nx), y1 - 0.035, Math.min(az, bz) + Math.min(0, nz), Math.max(ax, bx) + Math.max(0, nx), y1, Math.max(az, bz) + Math.max(0, nz), mat);
    }
    return this;
  }

  size(id, s = 1) { const z = SIZES[id]; if (!z) throw new Error(`${this.id}: unknown prop ${id}`); return z.map((v) => v * s); }

  /** Place a model. solid: true (its box), false, or [w,h,d]. see: legs you can look through. */
  prop(id, x, z, { y = 0, yaw = 0, s = 1, solid = true, see = false, h, far } = {}) {
    const [w, ph, d] = this.size(id, s), r = (yaw * Math.PI) / 180;
    this.props.push({ id, x, y, z, yaw: r, s, far });
    if (solid) {
      const [sw, sh, sd] = Array.isArray(solid) ? solid : [w * 0.94, h ?? ph, d * 0.94];
      this.solids.push({ x, z, y0: y, y1: y + sh, hx: sw / 2, hz: sd / 2, yaw: r, see, prop: id });
    }
    return this;
  }

  /**
   * Somewhere to climb into. Players stand at (outX,outZ) to use it and look out along `yaw` (degrees, 0 = +z).
   * kind picks the sound, label and peek overlay.
   */
  spot(kind, x, z, yaw, { y = 0, out = 0.75, eye = 1.35, peek = 0.2, r = 1.5 } = {}) {
    const a = (yaw * Math.PI) / 180, sx = Math.sin(a), cz = Math.cos(a);
    this.spots.push({ id: this.spots.length, kind, x, y, z, yaw: a, ox: x + sx * out, oz: z + cz * out, ex: x + sx * peek, ey: y + eye, ez: z + cz * peek, r });
    return this;
  }

  /** A run of books on a shelf, `w` long. */
  books(x, z, { y = 0, yaw = 0, w = 0.44 } = {}) { this.fx.push({ type: 'books', x, y, z, yaw: (yaw * Math.PI) / 180, w, seed: this.fx.length }); return this; }

  /** Round rail between two points. */
  rail(x0, y0, z0, x1, y1, z1, mat = 'walnut', r = 0.03) { this.fx.push({ type: 'rail', x: x0, y: y0, z: z0, yaw: 0, to: [x1 - x0, y1 - y0, z1 - z0], r, mat }); return this; }

  /** Light source. `glow` draws a small emissive bulb of that radius. */
  lamp(x, y, z, color, power, { glow = 0, flicker = 0 } = {}) { this.lamps.push({ x, y, z, color, power, glow, flicker }); return this; }

  /** A tall cupboard to hide in, built rather than modelled so its door can swing. */
  wardrobe(x, z, yaw, { y = 0, w = 1.0, d = 0.62, h = 2.05, mat = 'walnut', door = mat } = {}) {
    this.fx.push({ type: 'wardrobe', x, y, z, yaw: (yaw * Math.PI) / 180, w, d, h, mat, door, spot: this.spots.length });
    this.solids.push({ x, z, y0: y, y1: y + h, hx: w / 2, hz: d / 2, yaw: (yaw * Math.PI) / 180, mat });
    return this.spot('wardrobe', x, z, yaw, { y, out: d / 2 + 0.42, eye: 1.45, peek: d / 2 - 0.06 });
  }
  /** Bank of school lockers; `hide` lists which ones are big enough to stand in. */
  lockers(x, z, yaw, n, hide = [], { y = 0, w = 0.44, d = 0.5, h = 1.95, mat = 'locker' } = {}) {
    const a = (yaw * Math.PI) / 180, W = n * w;
    this.solids.push({ x, z, y0: y, y1: y + h, hx: W / 2, hz: d / 2, yaw: a, mat });
    for (let i = 0; i < n; i++) {
      const o = (i + 0.5) * w - W / 2, lx = x + Math.cos(a) * o, lz = z - Math.sin(a) * o, k = hide.includes(i);
      this.fx.push({ type: 'locker', x: lx, y, z: lz, yaw: a, w, d, h, mat, spot: k ? this.spots.length : -1 });
      if (k) this.spot('locker', lx, lz, yaw, { y, out: d / 2 + 0.42, eye: 1.5, peek: d / 2 - 0.04, r: 1.1 });
    }
    return this;
  }

  spawn(x, z, yaw = 0, y = 0) { this.spawns.push({ x, y, z, yaw: (yaw * Math.PI) / 180 }); return this; }
  setBase(x, z, yaw = 0, y = 0) { this.base = { x, y, z, yaw: (yaw * Math.PI) / 180 }; return this; }

  done() {
    const { id, solids, boxes, props, spots, lamps, spawns, base, fx, windows, walls } = this;
    return { id, ...this.meta, solids, boxes, props, spots, lamps, spawns, base, fx, windows, walls };
  }
}

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
