// Puffy storybook trees and bushes, built here instead of downloaded.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../shared/kit.js';
import PROP_SIZES from '../shared/propsizes.js';

export const TREE = /^(oak|ash|aspen|pine|bush|shrub)_/;
const KIND = {
  oak: { leaf: ['#2f9444', '#7fd256'], bark: '#8a5a3c', puffs: 9, low: 0.44, wide: 0.3 }, ash: { leaf: ['#2f9a63', '#7fe07a'], bark: '#7d5847', puffs: 8, low: 0.4, wide: 0.27 },
  aspen: { leaf: ['#e8952e', '#ffd94d'], bark: '#e8dccb', puffs: 7, low: 0.36, wide: 0.27 }, pine: { leaf: ['#1f7f6d', '#5fcf96'], bark: '#7a4a38' },
  bush: { leaf: ['#2f9048', '#86d65c'], bark: '#7a4a38', puffs: 8, low: 0.2, wide: 0.27, berry: '#ff5a6e' }, shrub: { leaf: ['#3c9650', '#a0dc68'], bark: '#7a4a38', puffs: 5, low: 0.3, wide: 0.32, berry: '#fff3f8' },
};
const colour = (g, fn) => { const p = g.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color(); for (let i = 0; i < p.count; i++) { fn(k, p.getX(i), p.getY(i), p.getZ(i), i); k.toArray(c, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };

/** A lumpy cloud of leaves. */
export function puff(x, y, z, r, R, W = 16, H = 11) {
  const g = new THREE.SphereGeometry(1, W, H), p = g.attributes.position, n = g.attributes.normal, a = R() * 6, b = R() * 6, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + 0.075 * Math.sin(v.x * 5 + a) * Math.sin(v.y * 6 + b) + 0.06 * Math.sin(v.z * 7 + a + v.y * 4); n.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, x + v.x * r * k, y + v.y * r * k * 0.86, z + v.z * r * k); }
  return g;
}
const limb = (a, b, r0, r1) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), 9, 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); return g.translate(...a.clone().add(b).multiplyScalar(0.5).toArray()); };

const made = new Map();
export function tree(id) {
  if (made.has(id)) return made.get(id);
  const [w, h, d] = PROP_SIZES[id], name = id.split('_')[0], K = KIND[name], R = rng([...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 9973), v = (...p) => new THREE.Vector3(...p), leaves = [], wood = [], berries = [], small = name === 'bush' || name === 'shrub', tr = small ? 0.04 * w : 0.028 * h;
  if (name === 'pine') {
    wood.push(limb(v(0, -0.2, 0), v(0, h * 0.5, 0), tr * 1.25, tr * 0.7));
    for (let i = 0; i < 4; i++) { const y0 = h * (0.16 + i * 0.185), hh = h * (0.36 - i * 0.03), r = (w / 2) * (1 - i * 0.2), n = 24, g = new THREE.ConeGeometry(r, hh, n, 4, false), p = g.attributes.position, a0 = R() * 6; for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getZ(k), t = 0.5 - p.getY(k) / hh, a = Math.atan2(z, x), s = 1 + t * 0.14 * Math.cos(a * 8 + a0); p.setXYZ(k, x * s, p.getY(k) - t * t * hh * 0.1 * Math.cos(a * 8 + a0), z * s); } g.computeVertexNormals(); leaves.push(g.translate(0, y0 + hh / 2, 0)); }
  } else {
    const c = v(0, h * (K.low + (1 - K.low) * 0.45), 0);
    if (!small) { wood.push(limb(v(0, -0.2, 0), v(0, h * 0.3, 0), tr * 1.35, tr * 0.85), limb(v(0, h * 0.28, 0), v(0, h * 0.62, 0), tr * 0.88, tr * 0.5)); for (let i = 0; i < 3; i++) { const a = i * 2.1 + R(); wood.push(limb(v(0, h * (0.27 + i * 0.03), 0), v(Math.cos(a) * w * 0.26, h * 0.52, Math.sin(a) * d * 0.26), tr * 0.5, tr * 0.28)); } }
    leaves.push(puff(0, small ? h * 0.52 : c.y + h * 0.1, 0, w * (small ? 0.36 : 0.32), R, 20, 14));
    for (let i = 0; i < K.puffs; i++) { const a = (i / K.puffs) * 6.283 * 2 + R() * 0.5, up = i % 2, r = w * K.wide * (0.8 + R() * 0.3) * (up ? 0.88 : 1), q = (up ? 0.17 : 0.27) + R() * 0.03; leaves.push(puff(Math.cos(a) * w * q, small ? h * (up ? 0.6 : 0.3) : h * (up ? 0.8 : K.low + 0.12) - (up ? r * 0.3 : 0), Math.sin(a) * d * q, r, R)); }
    if (K.berry) for (let i = 0; i < 26; i++) { const g = leaves[1 + Math.floor(R() * (leaves.length - 1))].attributes.position, k = Math.floor(R() * g.count); if (g.getY(k) > h * 0.2) berries.push(new THREE.SphereGeometry(w * 0.013 + 0.008, 7, 5).translate(g.getX(k), g.getY(k), g.getZ(k))); }
  }
  const [lo, hi] = K.leaf.map((c) => new THREE.Color(c)), hc = new THREE.Color(K.berry ?? '#fff');
  const L = mergeGeometries([...leaves.map((g) => { g.computeBoundingBox(); const { min, max } = g.boundingBox; return colour(g, (k, x, y) => k.lerpColors(lo, hi, THREE.MathUtils.smoothstep(((y - min.y) / (max.y - min.y)) * 0.72 + (y / h) * 0.28, 0.12, 0.95))); }), ...berries.map((g) => colour(g, (k) => k.copy(hc)))]);
  const scene = new THREE.Group(), leaf = new THREE.Mesh(L, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); leaf.material.name = 'leaves'; scene.add(leaf);
  if (wood.length) { const m = new THREE.Mesh(mergeGeometries(wood), new THREE.MeshStandardMaterial({ color: K.bark, roughness: 0.95 })); m.material.name = 'bark'; scene.add(m); }
  const o = { scene }; made.set(id, o); return o;
}
