// Outdoor dressing: hedges made of leaf cards, grass that follows the camera, water, playground shapes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { puff } from './trees.js';
import { probe, probeLit } from './light.js';
import { BUILD } from './fx.js';
import { rng } from '../shared/kit.js';

const mesh = (g, m) => new THREE.Mesh(g, m);
Object.assign(BUILD, {
  column(f, M) {
    const g = new THREE.Group(), m = M(f.mat), n = 20, s = new THREE.Shape(); // fluted shaft
    for (let i = 0; i <= n * 6; i++) { const a = (i / (n * 6)) * Math.PI * 2, r = f.r * (0.9 - 0.055 * Math.abs(Math.sin((a * n) / 2)) ** 0.7); i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(r, 0); }
    const shaft = mesh(new THREE.ExtrudeGeometry(s, { depth: f.h - 0.62, bevelEnabled: false, steps: 1 }), m); shaft.rotation.x = -Math.PI / 2; shaft.position.y = 0.32; g.add(shaft);
    const ring = (pts, y) => { const o = mesh(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 40), m); o.position.y = y; g.add(o); };
    ring([[f.r * 1.3, 0], [f.r * 1.3, 0.1], [f.r * 1.12, 0.12], [f.r * 1.2, 0.18], [f.r * 1.12, 0.25], [f.r * 0.94, 0.33]], 0.06); ring([[f.r * 0.88, 0], [f.r * 0.98, 0.04], [f.r * 0.92, 0.08], [f.r * 1.2, 0.22], [f.r * 1.25, 0.26]], f.h - 0.36);
    for (const y of [0.03, f.h - 0.05]) { const b = mesh(new THREE.BoxGeometry(f.r * 2.8, 0.1, f.r * 2.8), m); b.position.y = y; g.add(b); }
    return g;
  },
  hoop(f, M) { const g = new THREE.Group(), r = mesh(new THREE.TorusGeometry(0.23, 0.012, 8, 32), M('hazard')); r.rotation.x = Math.PI / 2; g.add(r); const net = mesh(new THREE.CylinderGeometry(0.22, 0.13, 0.42, 14, 4, true), new THREE.MeshStandardMaterial({ color: '#eee', wireframe: true })); net.position.y = -0.22; g.add(M.lit(net)); return g; },
  roof(f, M) { const g = new THREE.Group(), geo = new THREE.ConeGeometry(f.w * 0.7071, f.h, 4, 1).toNonIndexed(); geo.rotateY(Math.PI / 4); geo.computeVertexNormals(); planar(geo, 2); const r = mesh(geo, M(f.mat)); r.position.y = f.h / 2 + 0.1; const e = mesh(new THREE.BoxGeometry(f.w, 0.14, f.d), M('trim')); e.position.y = 0.05; g.add(r, e); return g; },
  gable(f, M) {
    const g = new THREE.Group(), { w, d, h } = f, a = Math.atan2(h, d / 2), L = Math.hypot(h, d / 2) + 0.15;
    for (const s of [-1, 1]) { const geo = new THREE.BoxGeometry(w, 0.07, L); planar(geo, 2, true); const p = mesh(geo, M(f.mat)); p.rotation.x = s * a; p.position.set(0, h / 2, (s * d) / 4 + s * 0.03); g.add(p); }
    const s = new THREE.Shape(); s.moveTo(-d / 2 + 0.25, 0).lineTo(d / 2 - 0.25, 0).lineTo(0, h - 0.1); for (const x of [-w / 2 + 0.35, w / 2 - 0.35]) { const t = mesh(new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }), M(f.end)); t.rotation.y = Math.PI / 2; t.position.x = x - 0.03; g.add(t); }
    return g;
  },
  slide(f, M) {
    const g = new THREE.Group(), pts = [[0, f.h], [0.35, f.h - 0.02], [f.l * 0.75, 0.3], [f.l, 0.2]].map(([x, y]) => new THREE.Vector3(x, y, 0)), c = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.3);
    const s = new THREE.Shape(); s.moveTo(-0.0, -0.32).lineTo(0.22, -0.34).lineTo(0.22, -0.3).lineTo(0.03, -0.27).lineTo(0.03, 0.27).lineTo(0.22, 0.3).lineTo(0.22, 0.34).lineTo(-0.0, 0.32); const geo = new THREE.ExtrudeGeometry(s, { steps: 40, extrudePath: c, bevelEnabled: false });
    const m = M(f.mat); g.add(mesh(geo, m)); geo.computeBoundingBox(); if (geo.boundingBox.max.y < f.h + 0.05) { geo.scale(1, 1, 1); } for (const x of [0.9, 2.3]) { const leg = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1), M('playblue')); const y = c.getPoint(x / f.l).y; leg.scale.y = y; leg.position.set(x, y / 2, 0); g.add(leg); } return g;
  },
  tube(f, M) { const g = new THREE.Group(), geo = new THREE.LatheGeometry([[f.r - 0.05, 0], [f.r, 0.02], [f.r + 0.03, 0.1], [f.r, 0.18], [f.r, f.l - 0.18], [f.r + 0.03, f.l - 0.1], [f.r, f.l - 0.02], [f.r - 0.05, f.l], [f.r - 0.05, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 40), t = mesh(geo, M(f.mat)); t.rotation.x = Math.PI / 2; t.position.set(0, 0, -f.l / 2); g.add(t); return g; },
  swing(f, M) {
    const g = new THREE.Group(), blue = M('playblue'), bar = (a, b, r = 0.045, m = blue) => { const d = b.clone().sub(a), c = mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), m); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); c.position.copy(a).add(b).multiplyScalar(0.5); return c; }, v = (...p) => new THREE.Vector3(...p);
    g.add(bar(v(-1.7, 2.3, 0), v(1.7, 2.3, 0))); for (const x of [-1.7, 1.7]) for (const z of [-0.75, 0.75]) g.add(bar(v(x, 2.3, 0), v(x, 0, z)));
    const seats = []; for (const x of [-0.75, 0.75]) { const p = new THREE.Group(); p.position.set(x, 2.3, 0); for (const s of [-0.2, 0.2]) p.add(bar(v(s, 0, 0), v(s, -1.78, 0), 0.008, M('steel'))); const b = mesh(new THREE.BoxGeometry(0.46, 0.035, 0.18), M('playred')); b.position.y = -1.8; p.add(b); g.add(p); seats.push(p); }
    g.userData.tick = (t) => seats.forEach((p, i) => { p.rotation.x = Math.sin(t * 1.9 + i * 1.7) * (i ? 0.05 : 0.22); }); return g;
  },
  pond(f, M) {
    const g = new THREE.Group(), geo = new THREE.CircleGeometry(1, 64); geo.rotateX(-Math.PI / 2); const m = M('water'); m.metalness = 0.1; m.envMapIntensity = 0.3; const w = mesh(geo, m); w.scale.set(f.w / 2, 1, f.d / 2); w.position.y = 0.045; const bed = mesh(geo, new THREE.MeshStandardMaterial({ color: '#2a2f1f' })); bed.scale.set(f.w / 2 + 0.35, 1, f.d / 2 + 0.35); bed.position.y = 0.02; g.add(M.lit(bed), w); return g;
  },
});
function planar(g, m, flat) { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + (flat ? 0 : p.getZ(i))) / m, (flat ? p.getZ(i) : p.getY(i) * 1.4) / m); }

/** Clipped hedges: a leafy block with puffs along the top and sides, so the outline is soft. */
export function hedges(world) {
  const list = world.map.fx.filter((f) => f.type === 'hedge'); if (!list.length) return;
  const R = rng(5), core = [], puffs = [], every = world.q.name === 'low' ? 0.75 : 0.5, C = ['#4aa53f', '#58b548', '#6cc653'].map((c) => new THREE.Color(c));
  for (const f of list) {
    const b = new THREE.BoxGeometry(f.w - 0.1, f.h - 0.1, f.d - 0.1); b.translate(f.x, f.h / 2 - 0.05, f.z); const p = b.attributes.position, n = b.attributes.normal, uv = b.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (n.getX(i) ? p.getZ(i) : p.getX(i)) / 1.6, (n.getY(i) ? p.getZ(i) : p.getY(i)) / 1.6); core.push(b);
    const along = (x0, z0, x1, z1, y, r) => { const L = Math.hypot(x1 - x0, z1 - z0), k = Math.max(1, Math.round(L / every)); for (let i = 0; i <= k; i++) { const t = i / k; puffs.push([x0 + (x1 - x0) * t, y + (R() - 0.5) * 0.08, z0 + (z1 - z0) * t, r * (0.85 + R() * 0.35)]); } };
    const x0 = f.x - f.w / 2 + 0.2, x1 = f.x + f.w / 2 - 0.2, z0 = f.z - f.d / 2 + 0.2, z1 = f.z + f.d / 2 - 0.2, r = every * 0.62, y = f.h - 0.16;
    if (f.w >= f.d) { along(x0, z0, x1, z0, y, r); if (z1 - z0 > 0.25) along(x0, z1, x1, z1, y, r); } else { along(x0, z0, x0, z1, y, r); if (x1 - x0 > 0.25) along(x1, z0, x1, z1, y, r); }
  }
  const c = mesh(mergeGeometries(core), world.material('hedge')); c.castShadow = c.receiveShadow = true; world.scene.add(c);
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95 }), g = puff(0, 0, 0, 1, R, 12, 8), o = new THREE.Object3D(); probeLit(m);
  const tiles = new Map(); for (const k of puffs) { const id = `${Math.floor(k[0] / 15)},${Math.floor(k[2] / 15)}`; tiles.has(id) ? tiles.get(id).push(k) : tiles.set(id, [k]); } // tiled so distant hedges are culled
  for (const t of tiles.values()) { const im = new THREE.InstancedMesh(g, m, t.length); t.forEach(([x, y, z, r], i) => { o.position.set(x, y, z); o.rotation.y = R() * 6.283; o.scale.setScalar(r); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, C[Math.floor(R() * 3)]); }); im.computeBoundingSphere(); im.receiveShadow = true; world.scene.add(im); }
}

/** Grass tufts wrapped around the camera; the shader hides them on paths, water and buildings. */
export function grass(world) {
  const m = world.map, count = { low: 1200, medium: 3000, high: 8000 }[world.q.name], RAD = world.q.name === 'high' ? 15 : 10;
  const [x0, z0, x1, z1] = m.bounds, N = 512, mask = new Uint8Array(N * N).fill(255), sx = N / (x1 - x0), sz = N / (z1 - z0);
  const cut = (a, b, c, d, pad = 0.08) => { for (let j = Math.max(0, Math.floor((b - pad - z0) * sz)); j < Math.min(N, (d + pad - z0) * sz); j++) for (let i = Math.max(0, Math.floor((a - pad - x0) * sx)); i < Math.min(N, (c + pad - x0) * sx); i++) mask[j * N + i] = 0; };
  for (const b of m.boxes) if (b.y0 < 0.3 && b.mat !== 'grass') cut(b.x - b.hx, b.z - b.hz, b.x + b.hx, b.z + b.hz); for (const f of m.fx) if (f.type === 'hedge') cut(f.x - f.w / 2, f.z - f.d / 2, f.x + f.w / 2, f.z + f.d / 2, -0.05);
  if (m.pond) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = x0 + i / sx - m.pond[0], z = z0 + j / sz - m.pond[1]; if ((x / (m.pond[2] + 0.4)) ** 2 + (z / (m.pond[3] + 0.4)) ** 2 < 1) mask[j * N + i] = 0; }
  const tex = new THREE.DataTexture(mask, N, N, THREE.RedFormat); tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const pos = [], nor = [], col = [], idx = [], R = rng(3);
  for (let b = 0; b < 4; b++) { const a = R() * 6.283, w = 0.024 + R() * 0.012, h = 0.6 + R() * 0.4, lean = 0.12 + R() * 0.3, cx = (R() - 0.5) * 0.14, cz = (R() - 0.5) * 0.14, dx = Math.cos(a), dz = Math.sin(a), i0 = pos.length / 3;
    for (const [s, y, l] of [[-1, 0, 0], [1, 0, 0], [-0.75, 0.55, 0.35], [0.75, 0.55, 0.35], [0, 1, 1]]) { pos.push(cx + dx * w * s - dz * lean * l * 0.35, y * h, cz + dz * w * s + dx * lean * l * 0.35); nor.push(0, 1, 0); const g = 0.78 + y * 0.6; col.push(g * (0.86 + y * 0.3), g, g * 0.8); } idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2, i0 + 2, i0 + 3, i0 + 4); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  const off = new Float32Array(count * 4); for (let i = 0; i < count; i++) { off[i * 4] = R() * RAD * 2; off[i * 4 + 1] = R() * RAD * 2; off[i * 4 + 2] = R(); off[i * 4 + 3] = R(); } g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = count;
  const mat = new THREE.MeshStandardMaterial({ color: '#7cc248', roughness: 0.9, side: THREE.DoubleSide, vertexColors: true });
  world.feet = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 1, 0)); const uC = { value: new THREE.Vector3() }, extra = (s) => {
    Object.assign(s.uniforms, { uC, uMask: { value: tex }, uB: { value: new THREE.Vector4(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)) }, uT: world.uTime ??= { value: 0 }, uFeet: { value: world.feet } });
    s.vertexShader = 'uniform vec4 uFeet[8]; attribute vec4 aOff; uniform vec3 uC; uniform sampler2D uMask; uniform vec4 uB; uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `
      float RR = ${RAD.toFixed(1)}; vec2 gp = uC.xz + mod(aOff.xy - uC.xz, 2.0 * RR) - RR; float gd = distance(gp, uC.xz);
      float gs = texture2D(uMask, (gp - uB.xy) * uB.zw).r * step(uB.x, gp.x) * step(uB.y, gp.y) * step(gp.x, uB.x + 1.0 / uB.z) * step(gp.y, uB.y + 1.0 / uB.w); gs = step(0.6, gs) * (1.0 - smoothstep(RR * 0.6, RR, gd)) * (0.09 + 0.13 * aOff.z);
      float ga = aOff.w * 6.283; vec3 q = vec3(position.x * cos(ga) - position.z * sin(ga), position.y * gs, position.x * sin(ga) + position.z * cos(ga)); q.xz *= step(0.001, gs);
      float wv = sin(uT * 1.7 + gp.x * 0.6 + gp.y * 0.4) * 0.05 + sin(uT * 4.1 + gp.x * 2.0) * 0.015; q.xz += wv * position.y * position.y * vec2(1.0, 0.5) * step(0.001, gs);
      for (int i = 0; i < 8; i++) { vec2 fd = gp - uFeet[i].xy; float fl = length(fd); float fk = uFeet[i].w * (1.0 - smoothstep(uFeet[i].z * 0.35, uFeet[i].z, fl)); q.xz += normalize(fd + 0.001) * fk * position.y * gs * 1.1; q.y *= 1.0 - 0.72 * fk; }
      vec3 transformed = vec3(gp.x, 0.0, gp.y) + q;`); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a = 0.0;');
  }; extra.key = 'grass' + RAD; probeLit(mat, extra);
  const o = new THREE.Mesh(g, mat); o.frustumCulled = false; o.receiveShadow = true; world.scene.add(o); world.anim.push(() => world.focus && uC.value.copy(world.focus)); void probe;
}

/** Slow motes in lamp light. */
export function dust(world, count = 260) {
  const p = new Float32Array(count * 3); for (let i = 0; i < p.length; i++) p[i] = Math.random() * 9;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const u = { uC: { value: new THREE.Vector3() }, uT: world.uTime ??= { value: 0 }, uPA: probe.uPA, uPO: probe.uPO, uPS: probe.uPS, uPx: { value: innerHeight } };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'uniform vec3 uC; uniform float uT, uPx; uniform highp sampler3D uPA; uniform vec3 uPO, uPS; varying vec3 vC; void main(){ vec3 p = position + vec3(sin(uT*.13+position.y*3.), uT*.02+sin(uT*.1+position.x*2.)*.2, cos(uT*.11+position.z*3.))*.3; p = uC + mod(p - uC, 9.) - 4.5; vec4 mv = modelViewMatrix * vec4(p,1.); vC = texture(uPA, (p-uPO)*uPS).rgb * smoothstep(.4,1.2,-mv.z) * smoothstep(4.5,3.,-mv.z); gl_Position = projectionMatrix*mv; gl_PointSize = clamp(uPx*.0032/-mv.z, 1., 5.); }',
    fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(vC * .3 * smoothstep(.5,.1,d), 1.); }' });
  const o = new THREE.Points(g, m); o.frustumCulled = false; world.scene.add(o); world.anim.push(() => world.focus && u.uC.value.copy(world.focus));
}
