// Sculpts the cartoon cast and hangs it on the Rocketbox skeleton, so all the motion capture still fits.
// Shapes are signed distance fields, meshed part by part (which keeps colours crisp). node tools/toons.mjs [id...]
import fs from 'node:fs';
import * as THREE from 'three';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { quantize, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { HEAD_UP, LOOKS } from '../shared/looks.js';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

// ---- skeleton: the captured one, squashed into cartoon proportions ----
const RIG = 'tools/rig.json'; // skeleton of the Rocketbox character the movement was recorded for
if (!fs.existsSync(RIG)) { // taken once from the realistic avatars
  const src = await io.read('public/avatars/otis.glb'), out = []; const walk = (n, parent) => { const name = n.getName(); if (!/^Bip01( (Pelvis|Spine\d?|Neck|Head|[LR] (Clavicle|UpperArm|Forearm|Hand|Thigh|Calf|Foot|Toe0)))?$/.test(name)) return; const i = out.length; out.push({ name, parent, t: n.getTranslation(), r: n.getRotation() }); n.listChildren().forEach((c) => walk(c, i)); };
  src.getRoot().listNodes().filter((n) => n.getName() === 'Bip01').forEach((n) => walk(n, -1)); fs.writeFileSync(RIG, JSON.stringify(out));
}
const SCALE = (n) => (n === 'Bip01' ? 0.6 : /Spine/.test(n) ? 0.62 : /Neck/.test(n) ? 0.6 : /Head/.test(n) ? 0.6 : /Clavicle/.test(n) ? 0.72 : /UpperArm/.test(n) ? 0.62 : /Forearm|Hand/.test(n) ? 0.74 : /Thigh/.test(n) ? 1.0 : /Calf|Foot/.test(n) ? 0.565 : /Toe/.test(n) ? 0.8 : 1);
function skeleton() {
  const rig = JSON.parse(fs.readFileSync(RIG)), objs = rig.map((b) => { const o = new THREE.Object3D(); o.name = b.name; o.position.fromArray(b.t).multiplyScalar(SCALE(b.name)); o.quaternion.fromArray(b.r); return o; });
  rig.forEach((b, i) => b.parent >= 0 && objs[b.parent].add(objs[i])); objs[0].updateMatrixWorld(true);
  const at = {}; objs.forEach((o) => { at[o.name.replace('Bip01 ', '')] = o.getWorldPosition(new THREE.Vector3()); }); return { rig, objs, at };
}

// ---- distance fields ----
const len = Math.hypot, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const F = {
  ball: (c, r) => (x, y, z) => len(x - c.x, y - c.y, z - c.z) - r,
  egg: (c, a, b, d) => (x, y, z) => { const px = x - c.x, py = y - c.y, pz = z - c.z, k0 = len(px / a, py / b, pz / d), k1 = len(px / (a * a), py / (b * b), pz / (d * d)); return k1 < 1e-9 ? -Math.min(a, b, d) : (k0 * (k0 - 1)) / k1; },
  cap: (p, q, r0, r1 = r0) => { const d = q.clone().sub(p), L = d.lengthSq() || 1e-9; return (x, y, z) => { const t = clamp(((x - p.x) * d.x + (y - p.y) * d.y + (z - p.z) * d.z) / L, 0, 1); return len(x - p.x - d.x * t, y - p.y - d.y * t, z - p.z - d.z * t) - (r0 + (r1 - r0) * t); }; },
  box: (c, h, r) => (x, y, z) => { const a = Math.abs(x - c.x) - h.x + r, b = Math.abs(y - c.y) - h.y + r, d = Math.abs(z - c.z) - h.z + r; return len(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r; },
  ring: (c, R, r, tilt = 0) => { const s = Math.sin(tilt), k = Math.cos(tilt); return (x, y, z) => { const px = x - c.x, py0 = y - c.y, pz0 = z - c.z, py = py0 * k - pz0 * s, pz = py0 * s + pz0 * k; return len(len(px, pz) - R, py) - r; }; },
  disc: (c, R, h, r) => (x, y, z) => { const a = len(x - c.x, z - c.z) - R + r, b = Math.abs(y - c.y) - h + r; return Math.min(Math.max(a, b), 0) + len(Math.max(a, 0), Math.max(b, 0)) - r; },
  any: (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; },
  both: (k, a, b) => (x, y, z) => smax(a(x, y, z), b(x, y, z), k), cut: (k, a, b) => (x, y, z) => smax(a(x, y, z), -b(x, y, z), k),
  grow: (f, d) => (x, y, z) => f(x, y, z) - d, shell: (f, d) => (x, y, z) => Math.abs(f(x, y, z)) - d, where: (g) => (x, y, z) => g(x, y, z),
  flat: (f, cz, s) => (x, y, z) => f(x, y, cz + (z - cz) / s) * Math.min(1, s),
};

/** Surface nets: smooth, evenly sized triangles from a distance field. */
function mesh(f, lo, hi, cell) {
  const n = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / cell) + 1), at = (i, j, k) => i + n[0] * (j + n[1] * k), g = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) g[at(i, j, k)] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const id = new Int32Array(g.length).fill(-1), P = [], I = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const c = []; let m = 0; for (let q = 0; q < 8; q++) { c[q] = g[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q; } if (!m || m === 255) continue;
    let x = 0, y = 0, z = 0, w = 0; for (const [a, b] of E) { if ((c[a] < 0) === (c[b] < 0)) continue; const t = c[a] / (c[a] - c[b]); x += (a & 1) + t * ((b & 1) - (a & 1)); y += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1)); z += (a >> 2) + t * ((b >> 2) - (a >> 2)); w++; }
    id[at(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / w) * cell, lo[1] + (j + y / w) * cell, lo[2] + (k + z / w) * cell);
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const a = g[at(i, j, k)] < 0; const quad = (p, q, r, s, flip) => { if (p < 0 || q < 0 || r < 0 || s < 0) return; flip ? I.push(p, r, q, p, s, r) : I.push(p, q, r, p, r, s); };
    if (a !== g[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !a);
    if (a !== g[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !a);
    if (a !== g[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !a);
  }
  return { P: new Float32Array(P), I: new Uint32Array(I) };
}

function sculpt(id) {
  const L = LOOKS[id], S = skeleton(), at = S.at, parts = [], fat = L.fat, col = (h) => new THREE.Color(h);
  const segs = { Pelvis: [at.Pelvis, at.Spine], Spine: [at.Spine, at.Spine1], Spine1: [at.Spine1, at.Spine2], Spine2: [at.Spine2, at.Neck], Neck: [at.Neck, at.Head], Head: [at.Head, at.Head.clone().add(V(0, 0.4, 0))] };
  for (const s of 'LR') { const g = (n) => at[`${s} ${n}`]; Object.assign(segs, { [`${s} UpperArm`]: [g('UpperArm'), g('Forearm')], [`${s} Forearm`]: [g('Forearm'), g('Hand')], [`${s} Hand`]: [g('Hand'), g('Hand').clone().add(g('Hand').clone().sub(g('Forearm')).setLength(0.1))], [`${s} Thigh`]: [g('Thigh'), g('Calf')], [`${s} Calf`]: [g('Calf'), g('Foot')], [`${s} Foot`]: [g('Foot'), g('Toe0')] }); }
  const near = (p, [a, b]) => { const d = b.clone().sub(a), t = clamp(p.clone().sub(a).dot(d) / d.lengthSq(), 0, 1); return p.distanceTo(a.clone().addScaledVector(d, t)); };
  /** Adds a part: field, colour, bones it follows, and roughly where it is. */
  const add = (f, color, bones, lo, hi, cell = 0.013, err = 0.0016) => parts.push({ f, color: col(color), bones, lo, hi, cell, err });
  const around = (c, r) => [[c.x - r, c.y - r, c.z - r], [c.x + r, c.y + r, c.z + r]], H = V(0, at.Head.y + HEAD_UP, 0.012), [hw, hh, hd] = L.head, fur = L.fur ?? L.skin, hand = L.hand ?? L.skin;
  /** A tube through several points. */
  const tube = (pts, r0, r1 = r0) => F.any(0.012, ...pts.slice(1).map((q, i) => F.cap(pts[i], q, r0 + (r1 - r0) * i / (pts.length - 1), r0 + (r1 - r0) * (i + 1) / (pts.length - 1)))), curve = (P, n = 14) => new THREE.CatmullRomCurve3(P).getPoints(n);
  const rings = (field, s, pairs, color, bones, w = 0.019) => { for (const [u, v, t] of pairs) { const m = u.clone().lerp(v, t), d = v.clone().sub(u).normalize(); add(F.both(0.004, F.grow(field, 0.007), (x, y, z) => Math.abs((x - m.x) * d.x + (y - m.y) * d.y + (z - m.z) * d.z) - w), color, bones, ...around(m, 0.12), 0.01); } };

  // ---- body ----
  const p0 = at.Pelvis, chest = at.Spine2, neck = at.Neck, belly = F.any(0.12, F.egg(V(0, p0.y + 0.085, 0.012 * fat), 0.145 * fat, 0.13, 0.128 * fat), F.egg(V(0, chest.y - 0.005, 0), 0.142 * (fat * 0.55 + 0.45), 0.125, 0.112 * (fat * 0.6 + 0.4)), ...(L.paunch ? [F.egg(V(0, p0.y + 0.085, 0.045), ...L.paunch)] : []));
  const arm = (s, r0, r1) => F.any(0.03, F.cap(at[`${s} UpperArm`], at[`${s} Forearm`], r0, (r0 + r1) / 2), F.cap(at[`${s} Forearm`], at[`${s} Hand`], (r0 + r1) / 2, r1));
  const armsOf = ['Spine1', 'Spine2', 'L UpperArm', 'L Forearm', 'R UpperArm', 'R Forearm', 'Pelvis', 'Spine'], TOP = [[-0.56, 0.4, -0.24], [0.56, neck.y + 0.12, 0.28]];
  const shirt = L.arms ? belly : F.any(0.07, belly, arm('L', 0.062, 0.064), arm('R', 0.062, 0.064)); add(shirt, L.top, armsOf, ...TOP, 0.0135);
  if (L.arms) for (const s of 'LR') {
    const u = s === 'L' ? 1 : -1, a = at[`${s} UpperArm`], b = at[`${s} Forearm`], c = at[`${s} Hand`], AB = [`${s} UpperArm`, `${s} Forearm`, 'Spine2'], AR = [[Math.min(0.04 * u, 0.56 * u), Math.min(a.y, c.y) - 0.16, -0.2], [Math.max(0.04 * u, 0.56 * u), a.y + 0.14, 0.24]];
    let f = arm(s, ...L.armR); if (L.forearm) f = F.any(0.05, f, F.cap(b.clone().lerp(c, 0.3), b.clone().lerp(c, 0.72), L.forearm * 0.8, L.forearm)); add(f, L.arms, AB, ...AR, 0.011);
    if (L.sleeve === 'short') { add(F.cap(a, a.clone().lerp(b, 0.72), 0.064, 0.068), L.top, ['Spine2', `${s} UpperArm`], ...AR, 0.012); }
    if (L.sleeve === 'puff') { add(F.ball(a.clone().lerp(b, 0.3), 0.092), L.top, ['Spine2', `${s} UpperArm`], ...AR, 0.012); rings(F.cap(a, b, 0.052), s, [[a, b, 0.92]], '#ffffff', [`${s} UpperArm`], 0.014); }
    if (L.joints) for (const j of [a, b]) add(F.ball(j, 0.06), L.joints, j === a ? ['Spine2', `${s} UpperArm`] : AB, ...around(j, 0.09), 0.011);
    if (L.anchor) { const m = b.clone().lerp(c, 0.55), d = c.clone().sub(b).normalize(), fw = V(0, 0, 1).addScaledVector(d, -d.z).normalize(), up = V().crossVectors(d, fw).multiplyScalar(u), q = (h, w) => m.clone().addScaledVector(d, h).addScaledVector(up, w).addScaledVector(fw, 0.09), K = [[q(-0.045, 0), q(0.04, 0)], [q(-0.03, -0.022), q(-0.03, 0.022)], [q(0.018, -0.036), q(0.042, 0)], [q(0.018, 0.036), q(0.042, 0)]].map(([i, j]) => F.cap(i, j, 0.0075)); add(F.both(0.002, F.grow(f, 0.004), (x, y, z) => { const e = ((x - m.x) * fw.x + (y - m.y) * fw.y + (z - m.z) * fw.z), px = x + fw.x * (0.09 - e), py = y + fw.y * (0.09 - e), pz = z + fw.z * (0.09 - e); return Math.max(-e, Math.min(...K.map((k) => k(px, py, pz)))); }), L.anchor, AB, ...around(m, 0.13), 0.006, 0.0006); }
  }
  const core = F.any(0.05, belly, F.cap(V(-0.12, chest.y + 0.03, -0.01), V(0.12, chest.y + 0.03, -0.01), 0.065)), TB = [[-0.26, 0.4, -0.24], [0.26, neck.y + 0.1, 0.28]], CORE = armsOf;
  const torso = (x, y, z) => Math.max(shirt(x, y, z), core(x, y, z) - 0.03); // what lies on the shirt takes its shape and bones from the shirt, so it never sinks in
  if (L.hoops) { const band = (y, h) => (x, Y) => Math.abs(Y - y) - h; for (let i = 0; i < 4; i++) add(F.both(0.004, F.grow(torso, 0.009), band(p0.y + 0.035 + i * 0.085, 0.021)), L.hoops, CORE, ...TB, 0.011); for (const s of 'LR') { const a = at[`${s} UpperArm`], b = at[`${s} Forearm`], c = at[`${s} Hand`]; for (const [u, v, t] of [[a, b, 0.7], [b, c, 0.25], [b, c, 0.75]]) { const m = u.clone().lerp(v, t), d = v.clone().sub(u).normalize(); add(F.both(0.004, F.grow(shirt, 0.009), (x, y, z) => Math.abs((x - m.x) * d.x + (y - m.y) * d.y + (z - m.z) * d.z) - 0.019), L.hoops, armsOf, ...around(m, 0.1), 0.01); } } }
  if (L.shirt) add(F.both(0.006, F.grow(torso, 0.009), (x, y, z) => Math.max(Math.abs(x) - 0.052 - (y - p0.y) * 0.06, -z)), L.shirt, CORE, ...TB, 0.011);
  if (L.stripe) for (const s of 'LR') { const u = s === 'L' ? 1 : -1; add(F.both(0.004, F.grow(shirt, 0.009), (x, y, z) => { const a = at[`${s} UpperArm`], b = at[`${s} Hand`], d = b.clone().sub(a).normalize(), nx = d.y * u, ny = -d.x * u; return Math.max(-0.012 - shirt(x, y, z), Math.abs(z + 0.01 - (b.z - a.z) * 0.4) - 0.016 + ((x - a.x) * -nx + (y - a.y) * -ny < 0.0 ? 0.2 : 0)); }), L.stripe, armsOf, ...TOP, 0.012); }
  if (L.vest) { add(F.cut(0.012, F.both(0.01, F.grow(torso, 0.02), (x, y) => Math.max(p0.y - 0.0 - y, Math.abs(x) - 0.19)), F.box(V(0, neck.y + 0.06, 0.14), V(0.05, 0.13, 0.2), 0.03)), L.vest, CORE, ...TB, 0.012); for (const y of [0.06, 0.16]) add(F.both(0.004, F.grow(torso, 0.026), (x, Y) => Math.max(Math.abs(Y - p0.y - y) - 0.019, Math.abs(x) - 0.2)), L.tape, CORE, ...TB, 0.011); }
  if (L.bib) { add(F.both(0.008, F.grow(torso, 0.012), (x, y, z) => Math.max(y - (chest.y + 0.015), y > p0.y + 0.1 ? Math.max(Math.abs(x) - 0.092, -z) : -1)), L.bib, CORE, ...TB, 0.012); for (const u of [-1, 1]) { add(F.both(0.004, F.grow(torso, 0.013), (x) => Math.abs(x - u * 0.075) - 0.017), L.bib, CORE, [-0.2, chest.y - 0.02, -0.24], [0.2, neck.y + 0.1, 0.28], 0.011); add(F.ball(V(u * 0.075, chest.y - 0.008, 0.125 * (fat * 0.6 + 0.4)), 0.017), '#ffe08a', ['Spine2'], ...around(V(u * 0.075, chest.y - 0.008, 0.125 * (fat * 0.6 + 0.4)), 0.03), 0.007); } }
  if (L.heart) add(F.both(0.003, F.grow(torso, 0.014), (x, y, z) => { const a = (x - 0.045) / 0.045, b = (y - chest.y + 0.012) / 0.045, k = a * a + b * b - 1; return z < 0 ? 1 : Math.cbrt(k * k * k - a * a * b * b * b) * 0.03; }), L.heart, CORE, ...TB, 0.007, 0.0008);
  if (L.rivets) for (const y of [p0.y + 0.045, chest.y + 0.06]) for (let i = -3; i <= 3; i++) { const t = i * 0.42; let r = 0.3; while (torso(Math.sin(t) * r, y, Math.cos(t) * r) > 0.001 && r > 0.02) r -= 0.002; add(F.ball(V(Math.sin(t) * r, y, Math.cos(t) * r), 0.0115), L.rivets, CORE, ...around(V(Math.sin(t) * r, y, Math.cos(t) * r), 0.02), 0.006); }
  if (L.ruff) for (let k = 0; k < 2; k++) add((x, y, z) => { const a = Math.atan2(x, z), r = len(x, z), w = 0.014 * Math.cos(a * 12 + k * 1.5); return (len(Math.max(0, Math.abs(r - 0.1) - 0.045 + k * 0.014), y - neck.y - 0.012 - k * 0.022 - w) - 0.012) * 0.7; }, L.ruff, ['Spine2', 'Neck'], ...around(neck.clone().add(V(0, 0.015, 0)), 0.19), 0.0095);
  if (L.pocket) add(F.both(0.01, F.grow(torso, 0.013), F.box(V(0, p0.y + 0.09, 0.2), V(0.1, 0.05, 0.2), 0.03)), L.pocket, CORE, ...TB, 0.011);
  if (L.buttons) for (let i = 0; i < 3; i++) { const y = p0.y + 0.07 + i * 0.075; let z = 0.3; while (torso(0, y, z) > 0.002 && z > 0) z -= 0.002; add(F.egg(V(0, y, z), 0.017, 0.017, 0.01), L.buttons, CORE, ...around(V(0, y, z), 0.03), 0.007); }
  if (L.tie) for (const u of [-1, 1]) add(F.egg(V(u * 0.042, neck.y + 0.0, 0.118 * (fat * 0.6 + 0.4)), 0.042, 0.032, 0.02), L.tie, ['Spine2'], ...around(V(u * 0.04, neck.y, 0.12), 0.09), 0.008);
  add(F.cap(neck.clone().add(V(0, -0.05, 0)), at.Head.clone().add(V(0, 0.04, 0)), L.arms ? 0.048 : 0.06), fur, ['Neck', 'Head', 'Spine2'], ...around(at.Neck, 0.17), 0.012);
  if (L.collar || L.stripe) add(F.ring(neck.clone().add(V(0, 0.005, 0.005)), 0.068, 0.022, 0.25), L.collar ?? L.stripe, ['Spine2', 'Neck'], ...around(neck, 0.13), 0.01);
  if (L.scarf) { add(F.ring(neck.clone().add(V(0, 0.018, 0.005)), 0.082, 0.036, 0.15), L.scarf, ['Spine2', 'Neck'], ...around(neck, 0.18), 0.011); add(F.cap(neck.clone().add(V(0.05, 0, 0.1)), neck.clone().add(V(0.075, -0.17, 0.14)), 0.026, 0.034), L.scarf, ['Spine2', 'Spine1'], ...around(neck.clone().add(V(0.06, -0.09, 0.11)), 0.15), 0.011); }

  // ---- legs, shoes, hands ----
  const slim = (s) => F.any(0.03, F.cap(at[`${s} Thigh`], at[`${s} Calf`], L.legR[0]), F.cap(at[`${s} Calf`], at[`${s} Foot`].clone().add(V(0, 0.022, 0)), L.legR[0], L.legR[1])), leg = (s) => L.legR ? slim(s) : wide(s), wide = (s) => F.any(0.04, F.cap(at[`${s} Thigh`], at[`${s} Calf`], 0.082 * (fat * 0.4 + 0.6), 0.072), F.cap(at[`${s} Calf`], at[`${s} Foot`].clone().add(V(0, 0.022, 0)), L.boots ? 0.066 : 0.072, L.boots ? 0.06 : 0.087));
  const LEGS = ['Pelvis', 'L Thigh', 'L Calf', 'R Thigh', 'R Calf'], hip0 = F.egg(V(0, p0.y + 0.012, 0), 0.146 * fat * 0.98, 0.09, 0.122 * fat), hips = L.paunch ? F.any(0.06, hip0, F.egg(V(0, p0.y + 0.045, 0.038), L.paunch[0] * 0.99, 0.125, L.paunch[2] * 0.97)) : hip0, LB = [[-0.28, 0.02, -0.22], [0.28, p0.y + 0.14, 0.24]];
  add(F.any(0.035, hips, leg('L'), leg('R')), L.legs, LEGS, ...LB, 0.013);
  if (L.leghoops) for (const s of 'LR') rings(leg(s), s, [[at[`${s} Thigh`], at[`${s} Calf`], 0.55], [at[`${s} Calf`], at[`${s} Foot`], 0.05], [at[`${s} Calf`], at[`${s} Foot`], 0.4], [at[`${s} Calf`], at[`${s} Foot`], 0.75]], L.leghoops, [`${s} Thigh`, `${s} Calf`], 0.015);
  if (L.shorts) { const y0 = L.skirt ? p0.y - (L.skirtLen ?? 0.15) + 0.035 : at['L Calf'].y + 0.035, sh = F.both(0.012, F.any(0.035, F.grow(hips, 0.012), F.cap(at['L Thigh'], at['L Calf'], 0.086), F.cap(at['R Thigh'], at['R Calf'], 0.086)), (x, y) => Math.max(y0 - y, y - p0.y - 0.062)); add(sh, L.shorts, LEGS, ...LB, 0.012); if (L.knobs) for (const u of [-1, 1]) { let z = 0.3; while (sh(u * 0.06, p0.y - 0.018, z) > 0.001 && z > 0) z -= 0.002; add(F.egg(V(u * 0.06, p0.y - 0.018, z), 0.024, 0.031, 0.012), L.knobs, ['Pelvis'], ...around(V(u * 0.06, p0.y - 0.018, z), 0.045), 0.007); } }
  if (L.skirt && L.skirtLen) {
    const D = L.skirtLen, cone = F.any(0.04, F.grow(hips, 0.012), (x, y, z) => { const t = clamp((p0.y + 0.03 - y) / D, 0, 1); return (len(x, z * 1.08) - (0.14 + 0.13 * t) * (fat * 0.4 + 0.6)) * 0.82; }), low = p0.y - D, SB = ['Pelvis'], SK = [[-0.36, low - 0.03, -0.32], [0.36, p0.y + 0.14, 0.34]];
    add(F.both(0.01, cone, (x, y) => Math.max(low - y, y - p0.y - 0.06)), L.skirt, SB, ...SK, 0.0125); if (L.hem) add(F.both(0.004, F.grow(cone, 0.008), (x, y) => Math.abs(y - low - 0.03) - 0.012), L.hem, SB, ...SK, 0.011);
    if (L.apron) add(F.both(0.008, F.grow(cone, 0.01), (x, y, z) => Math.max(low + 0.035 - y, y - p0.y - 0.062, Math.abs(x) - 0.12, -z)), '#ffffff', SB, ...SK, 0.011);
  } else if (L.skirt) add(F.both(0.012, F.any(0.05, F.grow(hips, 0.012), (x, y, z) => { const t = clamp((p0.y + 0.03 - y) / 0.2, 0, 1); return (len(x, z * 1.1) - (0.15 + 0.1 * t) * (fat * 0.5 + 0.5)) * 0.85; }), (x, y) => Math.max(p0.y - 0.15 - y, y - p0.y - 0.06)), L.skirt, ['Pelvis'], [-0.34, 0.3, -0.3], [0.34, p0.y + 0.14, 0.32], 0.013);
  if (L.dots) { const g = (x, y, z) => { const t = clamp((p0.y + 0.03 - y) / 0.2, 0, 1); return F.any(0.05, F.grow(hips, 0.012), () => (len(x, z * 1.1) - (0.15 + 0.1 * t) * (fat * 0.5 + 0.5)) * 0.85)(x, y, z); }; for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) { const a = (i + r * 0.5) * Math.PI / 4, y = p0.y - 0.005 - r * 0.085; let q = 0.34; while (g(Math.sin(a) * q, y, Math.cos(a) * q) > 0.001 && q > 0.05) q -= 0.002; const c = V(Math.sin(a) * q, y, Math.cos(a) * q); add(F.both(0.002, F.grow(g, 0.006), F.ball(c, 0.024)), L.dots, ['Pelvis'], ...around(c, 0.035), 0.0075); } }
  { const P = p0.y, back = -0.115 * fat, TL = { mouse: [[0, P - 0.01, back], [0.01, P - 0.06, back - 0.12], [0.05, P + 0.02, back - 0.24], [0.03, P + 0.17, back - 0.25], [0.07, P + 0.25, back - 0.17]], cat: [[0, P, back], [0.0, P - 0.05, back - 0.11], [0.03, P + 0.04, back - 0.2], [0.05, P + 0.2, back - 0.17], [0.0, P + 0.32, back - 0.2], [-0.05, P + 0.36, back - 0.25]] }[L.tail]; const B = [[-0.2, P - 0.16, back - 0.42], [0.22, P + 0.48, back + 0.08]];
    if (TL) { const pts = curve(TL.map((q) => V(...q))), r = L.tail === 'cat' ? 0.029 : 0.0115; add(tube(pts, r, r * 0.85), fur, ['Pelvis'], ...B, L.tail === 'cat' ? 0.011 : 0.0075); if (L.tailhoops) for (let i = 3; i < pts.length - 1; i += 3) add(F.cap(pts[i], pts[i].clone().lerp(pts[i + 1], 0.6), r + 0.006), L.tailhoops, ['Pelvis'], ...around(pts[i], 0.07), 0.009); }
    if (L.tail === 'puff') add(F.ball(V(0, P + 0.01, back - 0.045), 0.062), fur, ['Pelvis'], ...around(V(0, P + 0.01, back - 0.045), 0.08), 0.011); }
  for (const s of 'LR') {
    const u = s === 'L' ? 1 : -1, f = at[`${s} Foot`], toe = at[`${s} Toe0`], c = V((f.x + toe.x) / 2, 0.052, (f.z + toe.z) / 2 + 0.012), FT = [`${s} Foot`];
    if (L.legstripe) add(F.both(0.004, F.grow(leg(s), 0.009), (x, y, z) => Math.max(Math.abs(z - 0.005) - 0.016, (at[`${s} Calf`].x - x) * u, -0.012 - leg(s)(x, y, z))), L.legstripe, LEGS, [Math.min(0, u * 0.3), 0.06, -0.1], [Math.max(0, u * 0.3), p0.y, 0.12], 0.011);
    const shoe = F.any(0.05, F.egg(c.clone().add(V(0, 0.008, 0.045)), 0.074, 0.06, 0.082), F.egg(V(f.x, 0.062, f.z - 0.004), 0.064, 0.062, 0.064)), high = L.boots ? F.any(0.03, shoe, F.cap(V(f.x, 0.07, f.z), at[`${s} Calf`].clone().lerp(f, 0.25), 0.08, 0.092)) : shoe;
    add(F.both(0.008, high, (x, y) => 0.018 - y), L.shoes, L.boots ? [`${s} Foot`, `${s} Calf`] : FT, [f.x - 0.14, -0.02, f.z - 0.12], [f.x + 0.14, 0.32, toe.z + 0.16], 0.011);
    if (!L.soft) add(F.both(0.008, F.grow(shoe, 0.008), (x, y) => Math.max(0.002 - y, y - 0.03)), L.sole, FT, [f.x - 0.14, -0.02, f.z - 0.12], [f.x + 0.14, 0.05, toe.z + 0.16], 0.01);
    const h = at[`${s} Hand`], d = h.clone().sub(at[`${s} Forearm`]).normalize(), palm = h.clone().addScaledVector(d, 0.045), side = V(0, 0, 1).addScaledVector(d, -d.z).normalize(), down = V().crossVectors(d, side).normalize(), HB = [`${s} Hand`], fing = [-1, 0, 1].map((i) => F.cap(palm.clone().addScaledVector(side, i * 0.027).addScaledVector(d, 0.02), palm.clone().addScaledVector(side, i * 0.034).addScaledVector(d, 0.07 - Math.abs(i) * 0.008).addScaledVector(down, 0.006 * u), 0.0215, 0.019));
    add(F.any(0.016, F.ball(palm, 0.047), F.cap(palm, palm.clone().addScaledVector(side, 0.065).addScaledVector(d, 0.012), 0.024, 0.02), ...fing), hand, HB, ...around(palm, 0.13), 0.0085, 0.0008);
    add(F.ring(V(0, 0, 0), 0, 0.001), L.skin, HB, [0, 0, 0], [0.001, 0.001, 0.001], 1);
    if (!L.arms && !L.soft || L.cuff) { const w = h.clone().addScaledVector(d, -0.012); add((x, y, z) => { const px = x - w.x, py = y - w.y, pz = z - w.z, a = px * d.x + py * d.y + pz * d.z, r = Math.sqrt(Math.max(0, px * px + py * py + pz * pz - a * a)); return len(Math.max(0, Math.abs(a) - 0.012), Math.max(0, r - 0.05)) - 0.018; }, L.cuff ?? L.stripe ?? L.hoops ?? L.collar ?? L.top, [`${s} Forearm`], ...around(w, 0.1), 0.0095); }
  }

  // ---- head ----
  const HD = ['Head'], skull = F.any(L.snout ? 0.06 : 0.09, F.egg(H, hw, hh, hd), F.egg(H.clone().add(V(0, -0.075, 0.03)), hw * 0.86, hh * 0.62, hd * 0.86), ...(L.snout ? [F.egg(H.clone().add(V(0, L.snout[0], L.snout[1])), ...L.snout.slice(2))] : [])), big = around(H, 0.48);
  if (L.ears) add(skull, fur, HD, ...around(H, 0.34), 0.0125, 0.0008); else add(F.any(0.018, skull, F.egg(H.clone().add(V(hw + 0.004, -0.02, -0.012)), 0.026, 0.05, 0.036), F.egg(H.clone().add(V(-hw - 0.004, -0.02, -0.012)), 0.026, 0.05, 0.036)), L.skin, HD, ...around(H, 0.32), 0.0135, 0.0008);
  if (L.tip) { const c = H.clone().add(V(0, L.tip[0], L.tip[1])); add(F.egg(c, ...L.tip.slice(2)), L.tipc ?? INKY, HD, ...around(c, 0.07), 0.0075, 0.0005); }
  if (L.beak) { const [l, r0, r1, up] = L.beak, c = H.clone().add(V(0, -0.028, hd - 0.012)), e = c.clone().add(V(0, up, l + 0.012)); add(F.cap(c, e, r0, r1), `#${col(L.skin).lerp(col(L.joints ? '#ffffff' : '#ff5a4d'), 0.2).getHexString()}`, HD, ...around(c.clone().lerp(e, 0.5), l / 2 + 0.06), 0.0075, 0.0005); }
  for (const u of [-1, 1]) {
    const E = (x, y, z) => H.clone().add(V(u * x, y, z)), put = (f, color = fur, cell = 0.0115) => add(f, color, HD, [H.x - 0.42, H.y - 0.3, H.z - 0.3], [H.x + 0.42, H.y + 0.64, H.z + 0.3], cell, 0.0011);
    if (L.ears === 'mouse') put(F.egg(E(0.205, 0.2, -0.02), 0.128, 0.128, 0.034));
    if (L.ears === 'bear') { put(F.egg(E(0.165, 0.175, -0.01), 0.07, 0.07, 0.042)); put(F.egg(E(0.168, 0.176, 0.024), 0.04, 0.04, 0.018), '#c98a34', 0.009); }
    if (L.ears === 'cat') { put(F.any(0.02, F.cap(E(0.15, 0.11, -0.01), E(0.215, 0.3, -0.015), 0.082, 0.016))); if (L.earin) put(F.cap(E(0.158, 0.15, 0.052), E(0.206, 0.262, 0.012), 0.04, 0.012), L.earin, 0.009); }
    if (L.ears === 'rabbit') put(F.any(0.03, ...((p) => p.slice(1).map((q, i) => F.cap(p[i], q, [0.03, 0.047, 0.055][i], [0.047, 0.055, 0.03][i])))([E(0.075, 0.16, -0.02), E(0.1, 0.3, -0.03), E(0.15, 0.43, -0.05), E(0.225, 0.53, -0.06)])));
    if (L.ears === 'dog') put(F.any(0.03, F.cap(E(0.235, 0.075, -0.03), E(0.3, -0.01, -0.02), 0.035, 0.045), F.cap(E(0.3, -0.01, -0.02), E(0.305, -0.13, -0.01), 0.045, 0.055)), L.hair);
  }
  if (L.nose) { const n = L.nose, c = H.clone().add(V(0, -0.03, hd + 0.004)); if (L.snout) { c.z = 0.45; while (skull(0, c.y, c.z) > -0.004 && c.z > 0) c.z -= 0.002; } add(F.egg(c, 0.031 * n, 0.028 * n, 0.032 * n), `#${col(L.skin).lerp(col('#ff5a4d'), 0.28).getHexString()}`, HD, ...around(c, 0.08), 0.0085, 0.0006); }
  const front = (y0, k = 1) => (x, y, z) => { const t = clamp((z - 0.01) / 0.12, 0, 1); return ((H.y + y0) * t + (H.y - 0.1) * (1 - t) - y) * 0.75 * k; }; // hairline: high at the face, low at the back
  const cap = (g, y0) => F.both(0.02, F.grow(skull, g), front(y0)), blob = (x, y, z, r, q = r) => F.egg(H.clone().add(V(x, y, z)), r, q, r), hair = (f, c = L.hair, cell = 0.0135) => add(f, c, HD, ...big, cell, 0.0013);
  if (L.hat) {
    const [c0, c1] = L.hatc, up = (x, y, z) => H.clone().add(V(x, y, z)), put = (f, c, cell = 0.011) => add(f, c, HD, [H.x - 0.34, H.y, H.z - 0.34], [H.x + 0.34, H.y + 0.72, H.z + 0.36], cell, 0.001);
    if (L.hat === 'pilot') { put(F.any(0.03, F.egg(up(0, hh + 0.062, -0.01), 0.158, 0.058, 0.155), F.egg(up(0, hh + 0.04, 0.01), 0.12, 0.05, 0.12)), c0); put(F.disc(up(0, hh - 0.002, 0), 0.122, 0.036, 0.012), c1); put(F.both(0.006, F.egg(up(0, hh - 0.03, 0.075), 0.125, 0.018, 0.125), (x, y, z) => H.z + 0.08 - z), c1, 0.009); }
    if (L.hat === 'flower') { put(F.disc(up(0, hh - 0.006, 0), 0.125, 0.012, 0.01), c0); put(F.disc(up(0, hh + 0.035, 0), 0.08, 0.04, 0.02), c0); put(tube([up(0.02, hh + 0.05, 0), up(0.03, hh + 0.14, 0.01), up(0.015, hh + 0.2, 0.02)], 0.008), '#5c5855', 0.007); const f = up(0.015, hh + 0.225, 0.02); for (let i = 0; i < 6; i++) put(F.egg(f.clone().add(V(Math.sin(i * 1.047) * 0.036, Math.cos(i * 1.047) * 0.036, 0)), 0.024, 0.024, 0.014), c1, 0.008); put(F.ball(f.clone().add(V(0, 0, 0.012)), 0.018), '#3a363d', 0.007); }
    if (L.hat === 'cone') { put(F.both(0.012, F.cap(up(0, hh - 0.02, -0.01), up(-0.035, hh + 0.34, -0.05), 0.19, 0.006), (x, y) => H.y + hh - 0.075 - y), c0); put(F.both(0.004, F.grow(F.cap(up(0, hh - 0.02, -0.01), up(-0.035, hh + 0.34, -0.05), 0.19, 0.006), 0.009), (x, y) => Math.abs(y - H.y - hh + 0.05) - 0.022), c1); }
    if (L.hat === 'funnel') { const cone = (x, y, z) => { const t = clamp((y - H.y - hh + 0.075) / 0.2, 0, 1); return (len(x, z) - (0.215 - 0.185 * t)) * 0.7; }; put(F.both(0.01, cone, (x, y) => Math.max(H.y + hh - 0.075 - y, y - H.y - hh - 0.125)), c0); put(F.cap(up(0, hh + 0.1, 0), up(0.02, hh + 0.27, -0.01), 0.031, 0.025), c0, 0.009); put(F.ring(up(0, hh - 0.07, 0), 0.213, 0.013), c1, 0.0095); }
  }
  if (L.pipe) { const a = H.clone().add(V(-0.05, -0.128, 0.2)), b = a.clone().add(V(-0.085, -0.03, 0.115)); add(F.cap(a, b, 0.0125), '#f3e2b8', HD, ...around(b, 0.15), 0.007, 0.0005); const o = b.clone().add(V(-0.004, 0.03, 0.012)); add(F.cut(0.006, F.disc(o, 0.034, 0.042, 0.014), F.disc(o.clone().add(V(0, 0.03, 0)), 0.02, 0.03, 0.004)), '#d9a441', HD, ...around(o, 0.07), 0.0065, 0.0005); }
  const hatted = L.hat || L.beanie || L.hardhat || L.straw;
  switch (L.do) {
    case 'tufts': hair(F.any(0.03, ...[-1, 1].flatMap((u) => [blob(u * 0.215, 0.05, -0.03, 0.072), blob(u * 0.2, -0.02, -0.075, 0.066), blob(u * 0.17, 0.085, -0.095, 0.06)]))); break;
    case 'sides': hair(F.any(0.03, ...[-1, 1].flatMap((u) => [blob(u * 0.222, 0.0, -0.05, 0.045, 0.06), blob(u * 0.18, -0.03, -0.12, 0.055, 0.07)]))); if (!hatted) hair(F.any(0.02, F.cap(H.clone().add(V(-0.01, hh - 0.01, 0.0)), H.clone().add(V(0.05, hh + 0.05, 0.03)), 0.012, 0.007), F.cap(H.clone().add(V(0.02, hh - 0.01, -0.01)), H.clone().add(V(-0.04, hh + 0.045, 0.02)), 0.012, 0.007)), L.hair, 0.009); break;
    case 'quiff': hair(F.any(0.05, cap(0.016, 0.13), blob(0, hh * 0.86, 0.08, 0.1, 0.075), blob(0.035, hh + 0.055, 0.115, 0.075, 0.07), blob(0.075, hh + 0.115, 0.09, 0.045))); break;
    case 'flattop': hair(F.any(0.03, cap(0.014, 0.12), F.box(H.clone().add(V(0, hh + 0.05, -0.01)), V(0.185, 0.12, 0.165), 0.035))); break;
    case 'fringe': hair(F.any(0.03, F.both(0.02, cap(0.016, 0.095), (x, y) => y - H.y - 0.24), blob(-0.07, 0.135, 0.175, 0.05, 0.04), blob(0.02, 0.145, 0.185, 0.055, 0.04), blob(0.1, 0.13, 0.155, 0.045, 0.04))); break;
    case 'spacebuns': hair(F.any(0.025, cap(0.02, 0.1), blob(0, 0.15, 0.17, 0.07, 0.045), blob(-0.09, 0.13, 0.15, 0.06, 0.045), blob(0.09, 0.13, 0.15, 0.06, 0.045))); for (const u of [-1, 1]) { hair(F.any(0.02, blob(u * 0.175, 0.225, -0.02, 0.095))); hair(F.ring(H.clone().add(V(u * 0.142, 0.175, -0.012)), 0.055, 0.017, 0), '#ffd23f', 0.01); } break;
    case 'bob': hair(F.any(0.03, cap(0.026, 0.09), ...[-1, 1].flatMap((u) => [F.cap(H.clone().add(V(u * 0.2, 0.04, 0.02)), H.clone().add(V(u * 0.235, -0.17, 0.06)), 0.062, 0.05), F.cap(H.clone().add(V(u * 0.16, 0.0, -0.13)), H.clone().add(V(u * 0.17, -0.18, -0.1)), 0.08, 0.06)]), F.cap(H.clone().add(V(-0.11, 0.14, 0.17)), H.clone().add(V(0.1, 0.12, 0.175)), 0.045))); hair(F.cap(H.clone().add(V(0.05, 0.235, 0.075)), H.clone().add(V(0.13, 0.09, 0.2)), 0.03, 0.036), L.streak, 0.01); break;
    case 'curls': { const b = []; for (let i = 0; i < 46; i++) { const t = i * 2.39996, y = 1 - (i / 45) * 1.5, r = Math.sqrt(Math.max(0, 1 - y * y)), x = Math.cos(t) * r, z = Math.sin(t) * r; if (z > 0.35 && y < 0.62) continue; b.push(blob(x * (hw + 0.045), y * (hh + 0.045), z * (hd + 0.045) - 0.015, 0.068)); } hair(F.any(0.018, cap(0.03, 0.12), ...b), L.hair, 0.0145); break; }
    case 'topbun': hair(F.any(0.02, cap(0.02, 0.115), blob(-0.06, 0.15, 0.155, 0.075, 0.045), blob(0.06, 0.15, 0.155, 0.075, 0.045))); hair(blob(0, hh + 0.085, -0.03, 0.092, 0.08)); hair(F.ring(H.clone().add(V(0, hh + 0.018, -0.02)), 0.058, 0.018, 0), '#f15bb5', 0.01); break;
    case 'olive': hair(F.any(0.03, cap(0.017, 0.135), F.cap(H.clone().add(V(-0.012, 0.19, 0.12)), H.clone().add(V(-0.13, 0.05, 0.13)), 0.034, 0.03), F.cap(H.clone().add(V(0.012, 0.19, 0.12)), H.clone().add(V(0.13, 0.05, 0.13)), 0.034, 0.03))); hair(F.any(0.02, blob(0, -0.095, -0.215, 0.082, 0.07), blob(0, -0.05, -0.17, 0.06)), L.hair, 0.011); break;
    case 'betty': { const b = [], q = (x, y, z, r) => b.push(blob(x, y, z, r)); for (const u of [-1, 1]) { q(u * 0.055, 0.17, 0.175, 0.05); q(u * 0.14, 0.135, 0.15, 0.052); q(u * 0.205, 0.07, 0.105, 0.05); q(u * 0.235, -0.01, 0.07, 0.044); q(u * 0.23, -0.085, 0.055, 0.04); q(u * 0.225, 0.13, -0.02, 0.07); q(u * 0.14, 0.215, 0.02, 0.075); q(u * 0.21, 0.02, -0.11, 0.075); q(u * 0.12, 0.13, -0.19, 0.075); q(u * 0.15, -0.07, -0.16, 0.07); } q(0, 0.235, 0.075, 0.075); q(0, 0.11, 0.2, 0.026); q(0, 0.2, -0.13, 0.085); q(0, -0.02, -0.21, 0.08); hair(F.any(0.014, cap(0.03, 0.125), ...b), L.hair, 0.0125); break; }
    case 'alice': hair(F.any(0.05, cap(0.024, 0.115), ...[-1, 1].flatMap((u) => [F.cap(H.clone().add(V(u * 0.2, 0.06, 0.01)), H.clone().add(V(u * 0.245, -0.2, -0.02)), 0.055, 0.05), F.cap(H.clone().add(V(u * 0.245, -0.2, -0.02)), H.clone().add(V(u * 0.215, -0.33, 0.0)), 0.05, 0.026), F.cap(H.clone().add(V(u * 0.1, 0.0, -0.17)), H.clone().add(V(u * 0.12, -0.33, -0.17)), 0.105, 0.05)]), blob(-0.07, 0.15, 0.165, 0.062, 0.04), blob(0.05, 0.155, 0.168, 0.066, 0.04))); hair(F.both(0.004, F.grow(skull, 0.05), (x, y, z) => Math.max(Math.abs(z - 0.045 + (y - H.y) * 0.12) - 0.017, H.y + 0.03 - y)), L.band, 0.011); break;
    case 'ponytail': hair(F.any(0.04, cap(0.018, 0.09), F.cap(H.clone().add(V(0, 0.03, -0.24)), H.clone().add(V(0, -0.2, -0.31)), 0.07, 0.035))); break;
  }
  if (L.band && L.do !== 'alice') hair(F.both(0.006, F.grow(skull, 0.024), (x, y) => Math.abs(y - H.y - 0.112) - 0.027), L.band, 0.011);
  if (L.hood) { hair(F.cut(0.03, F.grow(F.any(0.1, skull, F.ball(H.clone().add(V(0, 0.0, -0.04)), 0.235), F.cap(neck.clone().add(V(0, 0.0, -0.03)), H, 0.12, 0.19)), 0.042), F.any(0.08, F.egg(H.clone().add(V(0, 0.0, 0.22)), 0.186, 0.182, 0.2), skull)), L.hood); for (const u of [-1, 1]) { hair(F.egg(H.clone().add(V(u * 0.165, 0.245, -0.02)), 0.072, 0.072, 0.045), L.hood, 0.011); hair(F.egg(H.clone().add(V(u * 0.165, 0.243, 0.014)), 0.042, 0.042, 0.026), L.ears, 0.009); } }
  if (L.beanie) { hair(F.both(0.02, F.grow(F.any(0.08, skull, F.egg(H.clone().add(V(0, 0.12, -0.02)), 0.2, 0.2, 0.19)), 0.03), (x, y) => H.y + 0.1 - y), L.beanie); hair(F.both(0.012, F.grow(F.any(0.08, skull, F.egg(H.clone().add(V(0, 0.12, -0.02)), 0.2, 0.2, 0.19)), 0.046), (x, y) => Math.abs(y - H.y - 0.118) - 0.034), '#fb8500', 0.012); hair(F.any(0.012, ...Array.from({ length: 14 }, (_, i) => { const t = i * 2.4, y = 1 - (i / 13) * 2, r = Math.sqrt(1 - y * y); return blob(Math.cos(t) * r * 0.04, 0.395 + y * 0.04, Math.sin(t) * r * 0.04 - 0.02, 0.034); })), L.pom, 0.011); }
  if (L.hardhat) { hair(F.both(0.012, F.any(0.03, F.egg(H.clone().add(V(0, 0.09, -0.005)), hw + 0.045, 0.225, hd + 0.05), F.both(0.01, F.egg(H.clone().add(V(0, 0.105, -0.005)), hw + 0.05, 0.235, hd + 0.055), (x) => Math.abs(x) - 0.03)), (x, y) => H.y + 0.105 - y), L.hardhat); hair(F.disc(H.clone().add(V(0, 0.112, 0.03)), hw + 0.085, 0.014, 0.012), L.hardhat); }
  if (L.straw) { hair(F.both(0.012, F.egg(H.clone().add(V(0, 0.1, -0.005)), hw + 0.015, 0.215, hd + 0.02), (x, y) => H.y + 0.11 - y), L.straw); hair((x, y, z) => (len(Math.max(0, len(x, z - 0.01) - 0.385), y - H.y - 0.125 + len(x, z) * len(x, z) * 0.32) - 0.015) * 0.75, L.straw, 0.0145); hair(F.both(0.006, F.egg(H.clone().add(V(0, 0.1, -0.005)), hw + 0.028, 0.228, hd + 0.033), (x, y) => Math.abs(y - H.y - 0.16) - 0.026), L.ribbon, 0.012); }
  const lip = H.clone().add(V(0, -0.083, hd * 0.99));
  if (L.stache === 'walrus') hair(F.any(0.02, ...[-1, 1].map((u) => F.cap(lip.clone().add(V(u * 0.018, 0.008, 0.012)), lip.clone().add(V(u * 0.088, -0.04, -0.022)), 0.034, 0.02))), L.hair, 0.01);
  if (L.stache === 'brush') hair(F.box(lip.clone().add(V(0, 0.004, 0.008)), V(0.055, 0.019, 0.022), 0.014), L.hair, 0.009);
  if (L.stache === 'handlebar') hair(F.any(0.014, ...[-1, 1].flatMap((u) => [F.cap(lip.clone().add(V(u * 0.012, 0.004, 0.014)), lip.clone().add(V(u * 0.075, -0.008, 0)), 0.024, 0.018), F.cap(lip.clone().add(V(u * 0.075, -0.008, 0)), lip.clone().add(V(u * 0.112, 0.03, -0.012)), 0.017, 0.009)])), L.hair, 0.009);
  if (L.beard) hair(F.cut(0.02, F.both(0.02, F.any(0.04, F.grow(skull, 0.022), F.egg(H.clone().add(V(0, -0.19, 0.075)), 0.15, 0.1, 0.12)), (x, y, z) => Math.max(y - H.y + 0.045 - Math.max(0, 0.15 - z) * 0.55, -z - 0.02)), F.egg(lip.clone().add(V(0, -0.022, 0.0)), 0.058, 0.032, 0.09)), L.hair);
  if (L.glasses) for (const u of [-1, 1]) { const c = H.clone().add(V(u * 0.082, 0.018, hd * 0.93 + 0.014)), q = u * 0.32; hair((x, y, z) => { const px = (x - c.x) * Math.cos(q) - (z - c.z) * Math.sin(q), pz = (x - c.x) * Math.sin(q) + (z - c.z) * Math.cos(q); return len(len(px, y - c.y) - 0.074, pz) - 0.0095; }, L.glasses, 0.0075); { const bend = H.clone().add(V(u * (hw * 0.76 + 0.016), 0.02, hd * 0.68 + 0.014)); hair(F.any(0.004, F.cap(c.clone().add(V(u * 0.07, 0.012, -0.022)), bend, 0.0085), F.cap(bend, H.clone().add(V(u * (hw + 0.014), 0.015, 0.02)), 0.0085)), L.glasses, 0.008); } if (u > 0) hair(F.cap(H.clone().add(V(-0.02, 0.028, hd + 0.022)), H.clone().add(V(0.02, 0.028, hd + 0.022)), 0.0085), L.glasses, 0.0075); }

  // ---- mesh, weights, colours ----
  const names = S.rig.map((b) => b.name.replace('Bip01 ', '')), pos = [], nor = [], rgb = [], ji = [], jw = [], idx = [];
  for (const p of parts) {
    if (p.cell === 1) continue; const lo = p.lo.map((v) => v - p.cell * 2), hi = p.hi.map((v) => v + p.cell * 2), m = mesh(p.f, lo, hi, p.cell); if (!m.I.length) { console.log('  empty part', id, p.color.getHexString()); continue; }
    const [I] = MeshoptSimplifier.simplify(m.I, m.P, 3, 0, p.err * 2.4, ['ErrorAbsolute']), map = new Map(), base = pos.length / 3; const e = 0.002;
    for (const i of I) { if (!map.has(i)) { map.set(i, map.size); const x = m.P[i * 3], y = m.P[i * 3 + 1], z = m.P[i * 3 + 2], g = V(p.f(x + e, y, z) - p.f(x - e, y, z), p.f(x, y + e, z) - p.f(x, y - e, z), p.f(x, y, z + e) - p.f(x, y, z - e)).normalize(), v = V(x, y, z);
      pos.push(x, y, z); nor.push(g.x, g.y, g.z); const sh = 1 - 0.13 * clamp(-g.y, 0, 1); rgb.push(p.color.r * sh, p.color.g * sh, p.color.b * sh);
      const w = p.bones.map((b) => [names.indexOf(b), 1 / Math.max(0.004, near(v, segs[b])) ** 5]).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = w.reduce((a, b) => a + b[1], 0); for (let q = 0; q < 4; q++) { ji.push(w[q]?.[0] ?? 0); jw.push((w[q]?.[1] ?? 0) / s); } }
      idx.push(base + map.get(i)); }
  }
  // A thin mask over the front of the head that src/face.js draws on. u and v run over +-0.2 m around the middle of the face.
  const mask = { pos: [], nor: [], uv: [], idx: [] }, N = 22, W = 0.2; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = i / N, v = j / N, x = H.x + (u * 2 - 1) * W * 0.98, y = H.y + (v * 2 - 1) * W; let z = 0.42; for (let k = 0; k < 60; k++) { const d = skull(x, y, z); if (d < 0.0005 || z < -0.05) break; z -= Math.max(0.001, d * 0.8); } const g = V(skull(x + 0.002, y, z) - skull(x - 0.002, y, z), skull(x, y + 0.002, z) - skull(x, y - 0.002, z), skull(x, y, z + 0.002) - skull(x, y, z - 0.002)).normalize(); mask.pos.push(x + g.x * 0.003, y + g.y * 0.003, z + g.z * 0.003); mask.nor.push(g.x, g.y, g.z); mask.uv.push(u, v); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, q = [a, a + 1, a + N + 2, a + N + 1]; if (q.some((k) => mask.pos[k * 3 + 2] < H.z + 0.045)) continue; mask.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
  return { S, pos, nor, rgb, ji, jw, idx, mask, head: names.indexOf('Head') };
}

const INKY = '#17141b';
async function write(id) {
  const m = sculpt(id), doc = new Document(), buf = doc.createBuffer(), acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf), scene = doc.createScene();
  const nodes = m.S.rig.map((b, i) => doc.createNode(b.name).setTranslation(m.S.objs[i].position.toArray()).setRotation(b.r)); m.S.rig.forEach((b, i) => b.parent >= 0 && nodes[b.parent].addChild(nodes[i]));
  const ibm = new Float32Array(nodes.length * 16); m.S.objs.forEach((o, i) => ibm.set(o.matrixWorld.clone().invert().elements, i * 16)); const skin = doc.createSkin().setInverseBindMatrices(acc('MAT4', ibm)); nodes.forEach((n) => skin.addJoint(n));
  const prim = doc.createPrimitive().setIndices(acc('SCALAR', new Uint16Array(m.idx))).setAttribute('POSITION', acc('VEC3', new Float32Array(m.pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(m.nor))).setAttribute('COLOR_0', acc('VEC3', new Float32Array(m.rgb))).setAttribute('JOINTS_0', acc('VEC4', new Uint8Array(m.ji))).setAttribute('WEIGHTS_0', acc('VEC4', new Float32Array(m.jw))).setMaterial(doc.createMaterial('toon').setRoughnessFactor(0.8).setMetallicFactor(0));
  if (m.pos.length / 3 > 65535) throw new Error(`${id}: too many vertices`); const root = doc.createNode('root'); root.addChild(nodes[0]); root.addChild(doc.createNode('body').setMesh(doc.createMesh('body').addPrimitive(prim)).setSkin(skin)); { const f = m.mask, n = f.pos.length / 3, j = new Uint8Array(n * 4), w = new Float32Array(n * 4); for (let i = 0; i < n; i++) { j[i * 4] = m.head; w[i * 4] = 1; } root.addChild(doc.createNode('face').setMesh(doc.createMesh('face').addPrimitive(doc.createPrimitive().setIndices(acc('SCALAR', new Uint16Array(f.idx))).setAttribute('POSITION', acc('VEC3', new Float32Array(f.pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(f.nor))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(f.uv))).setAttribute('JOINTS_0', acc('VEC4', j)).setAttribute('WEIGHTS_0', acc('VEC4', w)).setMaterial(doc.createMaterial('face').setAlphaMode('BLEND')))).setSkin(skin)); } scene.addChild(root);
  await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8, quantizeWeight: 8, quantizeTexcoord: 12 })); doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  fs.mkdirSync('public/toons', { recursive: true }); await io.write(`public/toons/${id}.glb`, doc); console.log(id, (m.idx.length / 3) | 0, 'tris', (fs.statSync(`public/toons/${id}.glb`).size / 1024) | 0, 'KB');
}
for (const id of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(LOOKS)) await write(id);
