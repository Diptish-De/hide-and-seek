// Built furniture: things that open, or that no scanned model covers.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const g = new THREE.BoxGeometry(w, h, d); uvBox(g, w, h, d, m.userData.m || 1); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
function uvBox(g, w, h, d, m) {
  const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, (uv.getX(k) * dims[f][0]) / m, (uv.getY(k) * dims[f][1]) / m); }
}
const lathe = (pts, m, seg = 40) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), m);

export const BUILD = {
  books(f, M) {
    const g = new THREE.Group(); let s = f.seed * 97 + 13, x = -f.w / 2; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    while (x < f.w / 2 - 0.03) { const w = 0.018 + R() * 0.028, h = 0.19 + R() * 0.08, d = 0.13 + R() * 0.04; if (R() < 0.06) { x += 0.05; continue; } const b = box(w - 0.002, h, d, M(`book${(R() * 6) | 0}`), x + w / 2, h / 2, 0.01); if (R() < 0.08) b.rotation.z = 0.12; g.add(b); x += w; }
    return g;
  },
  rail(f, M) {
    const g = new THREE.Group(), d = new THREE.Vector3(...f.to), L = d.length(), c = new THREE.Mesh(new THREE.CylinderGeometry(f.r, f.r, L, 12), M(f.mat)); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()); c.position.copy(d).multiplyScalar(0.5); g.add(c); return g;
  },
  wardrobe(f, M) {
    const g = new THREE.Group(), body = M(f.mat), door = M(f.door), inside = M('black'), { w, h, d } = f, t = 0.035;
    g.add(box(t, h, d, body, -w / 2 + t / 2, h / 2), box(t, h, d, body, w / 2 - t / 2, h / 2), box(w, t, d, body, 0, h - t / 2), box(w, 0.09, d - 0.03, body, 0, 0.045, -0.015),
      box(w, h, 0.015, inside, 0, h / 2, -d / 2 + 0.01), box(w + 0.07, 0.05, d + 0.06, body, 0, h + 0.02, 0.01));
    const doors = [];
    for (const s of [-1, 1]) {
      const p = new THREE.Group(); p.position.set((s * w) / 2, 0, d / 2); const dw = w / 2 - 0.006, dh = h - 0.13, x = (-s * dw) / 2, cy = 0.1 + dh / 2;
      p.add(box(dw, dh, 0.022, door, x, cy, 0.01));
      for (const [bw, bh, bx, by] of [[0.07, dh, x - dw / 2 + 0.035, cy], [0.07, dh, x + dw / 2 - 0.035, cy], [dw, 0.08, x, 0.14], [dw, 0.08, x, cy + dh / 2 - 0.04], [dw, 0.08, x, cy - 0.12]]) p.add(box(bw, bh, 0.036, door, bx, by, 0.01));
      const k = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8), M('brass')); k.position.set(-s * (dw - 0.04), 1.0, 0.045); p.add(k);
      p.userData.s = s; doors.push(p); g.add(p);
    }
    g.userData.set = (o) => doors.forEach((p) => { p.rotation.y = -p.userData.s * -o * 1.5; });
    return g;
  },
  locker(f, M) {
    const g = new THREE.Group(), m = M(f.mat), { w, h, d } = f;
    g.add(box(0.012, h, d, m, -w / 2 + 0.006, h / 2), box(0.012, h, d, m, w / 2 - 0.006, h / 2), box(w, 0.012, d, m, 0, h - 0.006), box(w, 0.08, d - 0.04, M('black'), 0, 0.04, -0.02), box(w, h, 0.01, M('black'), 0, h / 2, -d / 2 + 0.008));
    const p = new THREE.Group(); p.position.set(-w / 2 + 0.01, 0, d / 2); const dw = w - 0.02, dh = h - 0.11;
    p.add(box(dw, dh, 0.018, m, dw / 2, 0.09 + dh / 2, 0));
    for (let i = 0; i < 5; i++) for (const y of [h - 0.24, 0.3]) p.add(box(dw * 0.55, 0.012, 0.012, M('black'), dw / 2, y + i * 0.032, 0.006));
    p.add(box(0.03, 0.13, 0.03, M('chrome'), dw - 0.06, 1.05, 0.02), box(0.09, 0.045, 0.004, M('trim'), dw / 2, h - 0.36, 0.011));
    g.add(p); g.userData.set = (o) => { p.rotation.y = -o * 1.7; }; return g;
  },
  curtain(f, M) {
    const g = new THREE.Group(), m = M(f.mat); const sides = [];
    for (const s of [-1, 1]) {
      const w = f.w * 0.33, n = 64, geo = new THREE.PlaneGeometry(w, f.h, n, 8), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), k = 0.55 + 0.45 * (0.5 - y / f.h); p.setZ(i, Math.sin((x / w) * 34 + Math.sin(x * 9) * 1.4) * 0.055 * k); }
      geo.computeVertexNormals(); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * 2.2, uv.getY(i) * f.h * 1.4);
      const c = new THREE.Mesh(geo, m); c.position.set(s * (f.w / 2 - w / 2), f.h / 2, 0.12); sides.push(c); g.add(c);
    }
    m.side = THREE.DoubleSide;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, f.w + 0.25, 12), M('brass')); rod.rotation.z = Math.PI / 2; rod.position.set(0, f.h + 0.02, 0.12); g.add(rod);
    g.userData.set = (o) => sides.forEach((c, i) => { c.rotation.y = (i ? -1 : 1) * o * 0.25; c.scale.x = 1 - o * 0.35; });
    return g;
  },
  bath(f, M) {
    const g = new THREE.Group(), c = M('ceramic'), { w, d } = f, R = 0.24;
    const shape = (W, D, r) => { const s = new THREE.Shape(), x = W / 2, y = D / 2; s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y); return s; };
    const o = shape(w, d, R), i = shape(w - 0.12, d - 0.12, R * 0.8); o.holes.push(i);
    const rim = new THREE.Mesh(new THREE.ExtrudeGeometry(o, { depth: 0.52, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 3, curveSegments: 14 }), c); rim.rotation.x = -Math.PI / 2; rim.position.set(0, 0.05, -0.43); g.add(rim);
    const base = new THREE.Mesh(new THREE.ShapeGeometry(shape(w - 0.1, d - 0.1, R * 0.8)), c); base.rotation.x = -Math.PI / 2; base.position.set(0, 0.16, -0.43); g.add(base);
    const n = 90, cw = w + 0.15, geo = new THREE.PlaneGeometry(cw, 1.75, n, 4), p = geo.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 27) * 0.03); geo.computeVertexNormals();
    const cur = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#dfe6e4', roughness: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0.93 })); cur.position.set(0, 1.18, 0.0); g.add(M.lit(cur));
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, w + 0.4), M('chrome')); rod.rotation.z = Math.PI / 2; rod.position.set(0, 2.07, 0); g.add(rod);
    g.userData.set = (v) => { cur.scale.x = 1 - v * 0.6; cur.position.x = (-v * cw) / 3.3; }; return g;
  },
  toilet(f, M) {
    const g = new THREE.Group(), c = M('ceramic');
    const bowl = lathe([[0.1, 0], [0.12, 0.05], [0.1, 0.18], [0.17, 0.32], [0.2, 0.4], [0.19, 0.41], [0.13, 0.36], [0.05, 0.25]], c); bowl.scale.z = 1.3; bowl.position.z = 0.1;
    const seat = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.028, 10, 40), c); seat.rotation.x = Math.PI / 2; seat.scale.y = 1.3; seat.position.set(0, 0.425, 0.1);
    const lid = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.46, 0.03, 3, 0.012), c); lid.position.set(0, 0.68, -0.15); lid.rotation.x = -0.12;
    const tank = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.36, 0.19, 3, 0.025), c); tank.position.set(0, 0.62, -0.27); g.add(bowl, seat, lid, tank); return g;
  },
  basin(f, M) {
    const g = new THREE.Group(), b = lathe([[0.03, 0.01], [0.13, 0.02], [0.2, 0.09], [0.22, 0.13], [0.205, 0.13], [0.12, 0.04], [0.02, 0.03]], M('ceramic')); b.scale.x = 1.25;
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.011, 8, 20, Math.PI), M('chrome')); t.rotation.y = Math.PI / 2; t.position.set(0, 0.25, -0.14); const s = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.25), M('chrome')); s.position.set(0, 0.125, -0.2); g.add(b, t, s); return g;
  },
};
