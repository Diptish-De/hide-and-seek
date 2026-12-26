import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { TREE, tree } from './trees.js';

const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const texLoader = new THREE.TextureLoader();
const cache = new Map();
const base = import.meta.env.BASE_URL;
let anisotropy = 4;
export const setAnisotropy = (n) => { anisotropy = n; };

/** Free hosts sometimes answer "busy" when a scene asks for many files at once, so ask again before giving up. */
async function stubborn(fn) {
  for (const wait of [400, 1500, 4000]) { try { return await fn(); } catch { await new Promise((r) => setTimeout(r, wait * (0.7 + Math.random() * 0.6))); } }
  return fn();
}
function once(key, fn) {
  if (!cache.has(key)) cache.set(key, stubborn(fn).catch((e) => { cache.delete(key); throw e; }));
  return cache.get(key);
}

export const loadGlb = (path) => once(path, () => gltf.loadAsync(base + path));
export const loadProp = async (id) => (TREE.test(id) ? tree(id) : loadGlb(`props/${id}.glb`));
export const loadSky = (id) => once(`sky/${id}`, async () => {
  const t = await new HDRLoader().loadAsync(`${base}sky/${id}.hdr`);
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
});
export const loadTex = (id, kind) => once(`tex/${id}_${kind}`, async () => {
  const t = await texLoader.loadAsync(`${base}tex/${id}_${kind}.webp`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (kind === 'c') t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
});
export const loadBin = (path) => once(path, async () => {
  const r = await fetch(base + path);
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.arrayBuffer();
});
export const loadJson = (path) => once(path, async () => {
  const r = await fetch(base + path);
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
});
/** Frees models the next map does not use, so a phone survives an evening of changing scenes. */
export function releaseProps(keep) {
  for (const [key, job] of cache) {
    const m = /^props\/(.+)\.glb$/.exec(key); if (!m || keep.has(m[1])) continue; cache.delete(key);
    job.then((g) => g.scene.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) o.material[k]?.dispose(); o.material.dispose(); })).catch(() => {});
  }
}
