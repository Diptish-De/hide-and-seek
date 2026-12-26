// Bakes an irradiance volume per map: node tools/bake.mjs [map...]
// Each probe stores average irradiance (rgb) and a luminance direction, so one 3D lookup lights walls, props and people.
import fs from 'node:fs';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import * as THREE from 'three';
import { getMap, MAP_IDS } from '../shared/maps/index.js';
import { Level } from '../shared/level.js';
import { MATERIALS } from '../shared/materials.js';

const RAYS = process.env.QUICK ? 48 : 144; // QUICK=1 while laying out a map
const lum = (r, g, b) => r * 0.2126 + g * 0.7152 + b * 0.0722;

if (isMainThread) {
  const sharp = (await import('sharp')).default;
  const albedo = {};
  await Promise.all(Object.entries(MATERIALS).map(async ([id, m]) => {
    const c = new THREE.Color(m.tint || m.color || '#fff');
    if (m.tex) {
      const { data } = await sharp(`public/tex/${m.tex}_c.webp`).resize(1, 1, { kernel: 'cubic' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      c.multiply(new THREE.Color().setRGB(data[0] / 255, data[1] / 255, data[2] / 255, THREE.SRGBColorSpace));
    }
    if (m.emit) c.set('#fff');
    albedo[id] = c.toArray().map((v) => Math.min(0.85, v));
  }));
  fs.mkdirSync('public/light', { recursive: true });
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : MAP_IDS;
  const nw = Math.max(2, Math.min(8, os.cpus().length - 2));
  for (const id of ids) {
    const t0 = performance.now(), m = getMap(id);
    let cell = m.probe?.[0] ?? 0.42, cy = m.probe?.[1] ?? 0.45;
    const [x0, z0, x1, z1] = m.vol ?? m.bounds, y0 = m.probeY ?? 0.12;
    const nx = Math.ceil((x1 - x0) / cell) + 1, nz = Math.ceil((z1 - z0) / cell) + 1, ny = Math.ceil((m.top - y0) / cy) + 1;
    cy = (m.top - y0) / (ny - 1); const cz = (z1 - z0) / (nz - 1); cell = (x1 - x0) / (nx - 1);
    const n = nx * ny * nz;
    const buf = () => new Float32Array(new SharedArrayBuffer(n * 6 * 4));
    const vol = { nx, ny, nz, x0, y0, z0, cell, cy, cz, a: buf(), b: buf(), valid: new Uint8Array(new SharedArrayBuffer(n)) };
    let done = 0;
    const workers = Array.from({ length: nw }, () => new Worker(new URL(import.meta.url), { workerData: { id, vol, albedo } }));
    const pass = (p) => new Promise((res) => { done = 0; const jobs = Array.from({ length: nz }, (_, i) => i);
      for (const w of workers) { w.removeAllListeners('message'); const next = () => (jobs.length ? w.postMessage({ p, k: jobs.pop() }) : 0); w.on('message', () => { if (++done === nz) res(); else next(); }); next(); } });
    for (let p = 0; p < 3; p++) { await pass(p); if (p === 2) smooth(m, vol, vol.b); dilate(vol, p % 2 ? vol.a : vol.b); }
    workers.forEach((w) => w.terminate());
    const out = vol.b, H = THREE.DataUtils.toHalfFloat;
    const A = new Uint16Array(n * 4), B = new Uint16Array(n * 4);
    for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { A[i * 4 + c] = H(out[i * 6 + c]); B[i * 4 + c] = H(out[i * 6 + 3 + c]); } A[i * 4 + 3] = B[i * 4 + 3] = H(1); }
    fs.writeFileSync(`public/light/${id}.bin`, Buffer.concat([new Float32Array([nx, ny, nz, x0, y0, z0, cell, cy, cz, 0]), A, B].map((x) => Buffer.from(x.buffer))));
    let mean = 0, c = 0; for (let i = 0; i < n; i++) if (vol.valid[i]) { mean += lum(out[i * 6], out[i * 6 + 1], out[i * 6 + 2]); c++; }
    console.log(id, `${nx}x${ny}x${nz}`, 'mean', (mean / c).toFixed(3), ((performance.now() - t0) / 1000).toFixed(1) + 's', ((n * 16) / 1024) | 0, 'KB');
  }
} else {
  const { id, vol, albedo } = workerData, m = getMap(id);
  const lvl = new Level({ ...m, solids: m.solids.filter((s) => !(s.see && !s.prop) && s.mat !== 'glass') });
  const { nx, ny, nz, x0, y0, z0, cell, cy, cz: cellz, valid } = vol;
  const lamps = m.lamps.map((l) => { const c = new THREE.Color(l.color).toArray().map((v) => v * l.power); return { ...l, c, L: lum(...c) }; });
  const sun = m.sun && { d: new THREE.Vector3(...m.sun.dir).normalize(), c: new THREE.Color(m.sun.color).toArray().map((v) => v * m.sun.power) };
  const sky = m.skyLight, ground = m.groundLight ?? [0.04, 0.045, 0.04];
  let seed = 1; const R = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;

  const sample = (src, x, y, z, nx_, ny_, nz_, out) => { // trilinear, pushed off the surface
    const fx = Math.min(nx - 1.001, Math.max(0, (x + nx_ * cell * 0.5 - x0) / cell)), fy = Math.min(ny - 1.001, Math.max(0, (y + ny_ * cy * 0.5 - y0) / cy)), fz = Math.min(nz - 1.001, Math.max(0, (z + nz_ * cellz * 0.5 - z0) / cellz));
    const i = fx | 0, j = fy | 0, k = fz | 0, u = fx - i, v = fy - j, w = fz - k; let r = 0, g = 0, b = 0, dx = 0, dy = 0, dz = 0;
    for (let q = 0; q < 8; q++) { const o = ((i + (q & 1)) + nx * ((j + ((q >> 1) & 1)) + ny * (k + (q >> 2)))) * 6, t = (q & 1 ? u : 1 - u) * (q & 2 ? v : 1 - v) * (q & 4 ? w : 1 - w);
      r += src[o] * t; g += src[o + 1] * t; b += src[o + 2] * t; dx += src[o + 3] * t; dy += src[o + 4] * t; dz += src[o + 5] * t; }
    const s = Math.max(0, 1 + (dx * nx_ + dy * ny_ + dz * nz_) / Math.max(1e-5, lum(r, g, b))); out[0] += r * s; out[1] += g * s; out[2] += b * s;
  };
  // Direct light at a point; calls back with (rgb irradiance facing the light, direction).
  const direct = (x, y, z, jitter, cb, N, floor = 0.006) => {
    for (const l of lamps) {
      const jx = l.x + (R() - 0.5) * jitter, jy = l.y + (R() - 0.5) * jitter * 0.5, jz = l.z + (R() - 0.5) * jitter;
      let dx = jx - x, dy = jy - y, dz = jz - z; const d = Math.hypot(dx, dy, dz); const e = 1 / Math.max(0.16, d * d);
      if (l.L * e < floor) continue; dx /= d; dy /= d; dz /= d; if (N && dx * N[0] + dy * N[1] + dz * N[2] <= 0) continue;
      if (lvl.ray(x, y, z, dx, dy, dz, d - 0.12) < d - 0.13) continue;
      cb(l.c[0] * e, l.c[1] * e, l.c[2] * e, dx, dy, dz);
    }
  };
  const hit = {}, acc = [0, 0, 0];
  parentPort.on('message', ({ p, k }) => {
    seed = 7919 * (k + 1) + p * 131;
    const src = p % 2 ? vol.b : vol.a, dst = p % 2 ? vol.a : vol.b;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * cell, y = y0 + j * cy, z = z0 + k * cellz, idx = i + nx * (j + ny * k), o = idx * 6;
      if (p === 0) valid[idx] = lvl.near(x, z, 0.02).some((b) => { if (y < b.y0 - 0.02 || y > b.y1 + 0.02) return false; const ax = x - b.x, az = z - b.z; return Math.abs(ax * b.c - az * b.s) < b.hx + 0.02 && Math.abs(ax * b.s + az * b.c) < b.hz + 0.02; }) ? 0 : 1;
      let r = 0, g = 0, b = 0, vx = 0, vy = 0, vz = 0;
      if (valid[idx]) {
        const add = (cr, cg, cb, dx, dy, dz) => { r += cr * 0.25; g += cg * 0.25; b += cb * 0.25; const e = lum(cr, cg, cb) * 0.5; vx += e * dx; vy += e * dy; vz += e * dz; };
        for (let q = 0; q < 6; q++) direct(x, y, z, 0.35, (cr, cg, cb, dx, dy, dz) => add(cr / 6, cg / 6, cb / 6, dx, dy, dz));
        const rot = R() * 6.283, off = R(), w = (4 * Math.PI) / RAYS;
        for (let q = 0; q < RAYS; q++) {
          const cz = 1 - (2 * (q + off)) / RAYS, sr = Math.sqrt(Math.max(0, 1 - cz * cz)), f = q * 2.399963 + rot, dx = sr * Math.cos(f), dy = cz, dz = sr * Math.sin(f);
          hit.box = null; const t = lvl.ray(x, y, z, dx, dy, dz, 60, false, hit);
          let cr, cg, cb;
          if (!hit.box) { const s = dy > -0.02 ? sky : ground, h = dy > 0 ? 0.75 + 0.5 * dy : 1; cr = s[0] * h; cg = s[1] * h; cb = s[2] * h; } else {
            const hx = x + dx * (t - 0.01), hy = y + dy * (t - 0.01), hz = z + dz * (t - 0.01), al = albedo[hit.box.mat] ?? [0.3, 0.24, 0.18], N = [hit.nx, hit.ny, hit.nz];
            acc[0] = acc[1] = acc[2] = 0;
            direct(hx, hy, hz, 0.35, (lr, lg, lb, lx, ly, lz) => { const c = Math.max(0, lx * N[0] + ly * N[1] + lz * N[2]); acc[0] += lr * c; acc[1] += lg * c; acc[2] += lb * c; }, N, 0.03);
            if (sun) { const c = sun.d.x * N[0] + sun.d.y * N[1] + sun.d.z * N[2]; if (c > 0 && lvl.ray(hx, hy, hz, sun.d.x, sun.d.y, sun.d.z, 50) >= 50) { acc[0] += sun.c[0] * c; acc[1] += sun.c[1] * c; acc[2] += sun.c[2] * c; } }
            if (p) sampleIndirect(src, hx, hy, hz, N);
            cr = acc[0] * al[0] / Math.PI; cg = acc[1] * al[1] / Math.PI; cb = acc[2] * al[2] / Math.PI;
          }
          add(cr * w, cg * w, cb * w, dx, dy, dz);
        }
      }
      dst[o] = r; dst[o + 1] = g; dst[o + 2] = b; dst[o + 3] = vx; dst[o + 4] = vy; dst[o + 5] = vz;
    }
    parentPort.postMessage(k);
  });
  // The volume already includes direct lamp light at probes; bounce only the part that is not direct by damping it.
  function sampleIndirect(src, x, y, z, N) { const t = [0, 0, 0]; sample(src, x, y, z, ...N, t); acc[0] = Math.max(acc[0], t[0]); acc[1] = Math.max(acc[1], t[1]); acc[2] = Math.max(acc[2], t[2]); }
}

function smooth(m, { nx, ny, nz, x0, y0, z0, cell, cy, cz, valid }, a) { // average out ray noise, never across a wall
  const lvl = new Level({ ...m, solids: m.solids.filter((s) => s.y1 - s.y0 > 0.5) }), n = nx * ny * nz, S = [1, nx, nx * ny], open = new Uint8Array(n * 3);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const o = i + nx * (j + ny * k); if (!valid[o]) continue;
    [[i < nx - 1, cell], [j < ny - 1, cy], [k < nz - 1, cz]].forEach(([in_, d], e) => { if (in_ && valid[o + S[e]] && lvl.ray(x0 + i * cell, y0 + j * cy, z0 + k * cz, +(e === 0), +(e === 1), +(e === 2), d) >= d - 1e-3) open[o * 3 + e] = 1; });
  }
  let t = new Float32Array(a.length);
  for (let it = 0; it < 3; it++) {
    for (let o = 0; o < n; o++) for (let c = 0; c < 6; c++) {
      let s = a[o * 6 + c] * 3, w = 3;
      for (let e = 0; e < 3; e++) { if (open[o * 3 + e]) { s += a[(o + S[e]) * 6 + c]; w++; } const b = o - S[e]; if (b >= 0 && open[b * 3 + e]) { s += a[b * 6 + c]; w++; } }
      t[o * 6 + c] = s / w;
    }
    a.set(t);
  }
}

function dilate({ nx, ny, nz, valid }, a) { // fill probes buried in walls from their open neighbours
  let v = Uint8Array.from(valid);
  for (let it = 0; it < 4; it++) {
    const w = Uint8Array.from(v);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const o = i + nx * (j + ny * k); if (v[o]) continue;
      const s = [0, 0, 0, 0, 0, 0]; let c = 0;
      for (let dk = -1; dk <= 1; dk++) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const x = i + di, y = j + dj, z = k + dk; if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
        const q = x + nx * (y + ny * z); if (!v[q]) continue; const g = di * di + dj * dj + dk * dk === 1 ? 2 : 1; for (let e = 0; e < 6; e++) s[e] += a[q * 6 + e] * g; c += g;
      }
      if (c) { for (let e = 0; e < 6; e++) a[o * 6 + e] = (s[e] / c) * (e > 2 ? 0.4 : 1); w[o] = 1; }
    }
    v = w;
  }
}
