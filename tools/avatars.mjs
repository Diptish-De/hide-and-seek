// Converts Microsoft Rocketbox avatars (MIT) to small GLBs and bakes the shared animation set.
// Input: .cache/av/<Name>/*.fbx|*.tga and .cache/anim/*.fbx  Output: public/avatars/*
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import sharp from 'sharp';
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const run = promisify(execFile);
const FBX = 'node_modules/fbx2gltf/bin/Windows_NT/FBX2glTF.exe';
const OUT = 'public/avatars';
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync('.cache/glb', { recursive: true });
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

export const CAST = {
  otis: 'Male_Adult_04', tracky: 'Male_Adult_10', denim: 'Male_Adult_12', argyle: 'Male_Adult_13',
  blue: 'Male_Adult_17', beanie: 'Delivery_Male_01', pinky: 'Female_Adult_01', riot: 'Female_Adult_12',
  ginger: 'Female_Adult_15', rose: 'Female_Adult_05', hivis: 'Construction_Female_01', wellies: 'Gardener_Male_01',
};

async function toGlb(src, name) {
  const out = `.cache/glb/${name}`;
  if (!fs.existsSync(out + '.glb')) await run(FBX, ['-b', '-i', src, '-o', out]);
  return io.read(out + '.glb');
}

function readTga(file) { // uncompressed 24/32-bit only, which is all Rocketbox uses
  const b = fs.readFileSync(file);
  const w = b.readUInt16LE(12), h = b.readUInt16LE(14), ch = b[16] / 8, off = 18 + b[0];
  if (b[2] !== 2) throw new Error(`${file}: tga type ${b[2]}`);
  const flip = !(b[17] & 0x20);
  const o = Buffer.alloc(w * h * ch);
  for (let y = 0; y < h; y++) {
    let s = off + (flip ? h - 1 - y : y) * w * ch, d = y * w * ch;
    for (let x = 0; x < w; x++, s += ch, d += ch) { o[d] = b[s + 2]; o[d + 1] = b[s + 1]; o[d + 2] = b[s]; if (ch === 4) o[d + 3] = b[s + 3]; }
  }
  return sharp(o, { raw: { width: w, height: h, channels: ch } });
}

async function avatar(id, name) {
  const dir = `.cache/av/${name}`;
  const doc = await toGlb(`${dir}/${name}.fbx`, name);
  const root = doc.getRoot();
  root.listAnimations().forEach((a) => a.dispose());
  root.listTextures().forEach((t) => t.dispose());
  const files = fs.readdirSync(dir);
  for (const m of root.listMaterials()) {
    const part = /head|body|opacity|helmet/.exec(m.getName().toLowerCase())?.[0];
    if (!part) { console.log('?', name, m.getName()); continue; }
    const color = files.find((f) => f.includes(`_${part}_color`));
    const normal = files.find((f) => f.includes(`_${part}_normal`));
    const tex = async (f, px, q) => doc.createTexture(f).setMimeType('image/webp')
      .setImage(await readTga(`${dir}/${f}`).resize(px, px, { kernel: 'lanczos3' }).webp({ quality: q, alphaQuality: 90 }).toBuffer());
    m.setName(part).setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0).setRoughnessFactor(part === 'body' ? 0.86 : 0.62);
    if (color) m.setBaseColorTexture(await tex(color, part === 'opacity' ? 512 : 1024, 84));
    if (normal) m.setNormalTexture(await tex(normal, 512, 80));
    if (part === 'opacity') m.setAlphaMode('MASK').setAlphaCutoff(0.4).setDoubleSided(true);
    else m.setAlphaMode('OPAQUE');
  }
  root.listMeshes().forEach((x) => x.listPrimitives().forEach((p) => p.setAttribute('TEXCOORD_1', null)));
  await doc.transform(dedup(), prune({ keepLeaves: true }), reorder({ encoder: MeshoptEncoder }), quantize());
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(`${OUT}/${id}.glb`, doc);
  console.log(id, (fs.statSync(`${OUT}/${id}.glb`).size / 1024) | 0, 'KB');
}

// ---------- animations ----------
const FPS = 24;
const wantBone = (n) => /^Bip01( Pelvis| Spine\d?| Neck| Head| [LR] (Clavicle|UpperArm|Forearm|Hand|Finger\d+|Thigh|Calf|Foot|Toe0))?$/.test(n);

function rig(doc) {
  const map = new Map();
  const conv = (n) => {
    const o = new THREE.Object3D(); o.name = n.getName();
    o.position.fromArray(n.getTranslation()); o.quaternion.fromArray(n.getRotation());
    map.set(n, o); n.listChildren().forEach((c) => o.add(conv(c))); return o;
  };
  const top = new THREE.Object3D();
  doc.getRoot().listScenes()[0].listChildren().forEach((c) => top.add(conv(c)));
  const bones = {}; top.traverse((o) => { bones[o.name] = o; });
  return { top, bones, map };
}

async function loadClip(file) {
  const doc = await toGlb(`.cache/anim/${file}.fbx`, 'anim_' + file);
  const r = rig(doc);
  const tracks = doc.getRoot().listAnimations()[0].listChannels().map((c) => {
    const s = c.getSampler(), t = s.getInput().getArray(), v = s.getOutput().getArray(), path = c.getTargetPath();
    const K = path === 'rotation' ? THREE.QuaternionLinearInterpolant : THREE.LinearInterpolant;
    return { o: r.map.get(c.getTargetNode()), path, it: new K(t, v, path === 'rotation' ? 4 : 3, new Float32Array(4)), end: t[t.length - 1] };
  }).filter((t) => t.o && t.path !== 'scale');
  const dur = Math.max(...tracks.map((t) => t.end));
  return { ...r, dur, pose(t) {
    for (const k of tracks) { const v = k.it.evaluate(Math.min(t, dur)); k.path === 'rotation' ? k.o.quaternion.fromArray(v) : k.o.position.fromArray(v); }
    r.top.updateMatrixWorld(true);
  } };
}

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const wpos = (o) => o.getWorldPosition(V());
function rotateWorld(o, q) { // premultiply a world-space rotation onto a bone
  const pq = o.parent.getWorldQuaternion(Q());
  o.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq)).normalize();
  o.updateMatrixWorld(true);
}
function aim(o, child, target) {
  const p = wpos(o);
  rotateWorld(o, Q().setFromUnitVectors(wpos(child).sub(p).normalize(), target.clone().sub(p).normalize()));
}
function ik(a, b, c, target, pole) { // analytic two-bone IK, c reaches target, b bends towards pole
  const pa = wpos(a), l1 = pa.distanceTo(wpos(b)), l2 = wpos(b).distanceTo(wpos(c));
  const d = target.clone().sub(pa); const len = Math.min(d.length(), (l1 + l2) * 0.998); d.normalize();
  const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  aim(a, b, pa.clone().addScaledVector(d, x).addScaledVector(side, h));
  aim(b, c, pa.clone().addScaledVector(d, len));
}

function capture(c, frames, dur, mod) {
  const names = Object.keys(c.bones).filter(wantBone);
  const q = Object.fromEntries(names.map((n) => [n, []])), hip = [];
  for (let f = 0; f < frames; f++) {
    c.pose((f / (frames - 1)) * dur); mod?.(c.bones, c, f / (frames - 1));
    for (const n of names) q[n].push(...c.bones[n].quaternion.toArray());
    hip.push(...c.bones.Bip01.position.toArray());
  }
  // Clips keep vertical bob but not travel: subtract linear drift on the ground plane.
  const n = frames - 1;
  for (const ax of [0, 2]) { const a = hip[ax], b = hip[n * 3 + ax]; for (let f = 0; f <= n; f++) hip[f * 3 + ax] -= a + (b - a) * (f / n); }
  return { dur, frames, names, q, hip };
}

const X = new THREE.Vector3(1, 0, 0), FWD = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0);
function crouchWalk(b) {
  const feet = ['L', 'R'].map((s) => ({ s, p: wpos(b[`Bip01 ${s} Foot`]), q: b[`Bip01 ${s} Foot`].getWorldQuaternion(Q()) }));
  b.Bip01.position.y -= 0.3; b.Bip01.position.z -= 0.1; b.Bip01.updateMatrixWorld(true);
  rotateWorld(b['Bip01 Spine'], Q().setFromAxisAngle(X, 0.42));
  rotateWorld(b['Bip01 Spine1'], Q().setFromAxisAngle(X, 0.24));
  rotateWorld(b['Bip01 Neck'], Q().setFromAxisAngle(X, -0.2));
  rotateWorld(b['Bip01 Head'], Q().setFromAxisAngle(X, -0.34));
  for (const { s, p, q } of feet) {
    const sg = s === 'L' ? 1 : -1;
    p.x += sg * 0.035; p.z *= 0.86;
    ik(b[`Bip01 ${s} Thigh`], b[`Bip01 ${s} Calf`], b[`Bip01 ${s} Foot`], p, new THREE.Vector3(sg * 0.22, 0, 1));
    const foot = b[`Bip01 ${s} Foot`];
    foot.quaternion.copy(foot.parent.getWorldQuaternion(Q()).invert().multiply(q)); foot.updateMatrixWorld(true);
    // Hands carried low in front, as if feeling the way.
    const sh = wpos(b[`Bip01 ${s} UpperArm`]);
    ik(b[`Bip01 ${s} UpperArm`], b[`Bip01 ${s} Forearm`], b[`Bip01 ${s} Hand`],
      sh.clone().add(new THREE.Vector3(sg * 0.02, -0.33, 0.27 - (p.z * 0.25))), new THREE.Vector3(sg * 0.7, -0.5, -0.6));
  }
}
function coverEyes(b) { // the counting pose
  rotateWorld(b['Bip01 Neck'], Q().setFromAxisAngle(X, 0.22));
  rotateWorld(b['Bip01 Head'], Q().setFromAxisAngle(X, 0.26));
  const eyes = wpos(b['Bip01 LEye'] ?? b['Bip01 Head']).add(wpos(b['Bip01 REye'] ?? b['Bip01 Head'])).multiplyScalar(0.5);
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1;
    const A = b[`Bip01 ${s} UpperArm`], F = b[`Bip01 ${s} Forearm`], H = b[`Bip01 ${s} Hand`];
    ik(A, F, H, eyes.clone().add(new THREE.Vector3(sg * 0.095, -0.07, 0.075)), new THREE.Vector3(sg * 0.75, -0.75, 0.25));
    aim(H, b[`Bip01 ${s} Finger2`], eyes.clone().add(new THREE.Vector3(-sg * 0.01, 0.05, 0.06)));
    // Roll the palm towards the face: index-to-pinky axis should run upward to downward.
    const across = wpos(b[`Bip01 ${s} Finger1`]).sub(wpos(b[`Bip01 ${s} Finger4`])).normalize();
    const axis = wpos(b[`Bip01 ${s} Finger2`]).sub(wpos(H)).normalize();
    const want = UP.clone().addScaledVector(axis, -UP.dot(axis)).normalize(); across.addScaledVector(axis, -across.dot(axis)).normalize();
    rotateWorld(H, Q().setFromUnitVectors(across, want));
  }
}
function reach(b, _c, t) { // tagging lunge, right arm out
  const k = Math.sin(Math.min(1, t * 1.15) * Math.PI) ** 0.7;
  rotateWorld(b['Bip01 Spine'], Q().setFromAxisAngle(X, 0.22 * k)); rotateWorld(b['Bip01 Spine2'], Q().setFromAxisAngle(UP, 0.35 * k));
  const sh = wpos(b['Bip01 R UpperArm']), hand = wpos(b['Bip01 R Hand']);
  ik(b['Bip01 R UpperArm'], b['Bip01 R Forearm'], b['Bip01 R Hand'], hand.lerp(sh.add(new THREE.Vector3(0.1, 0.0, 0.54)), k), new THREE.Vector3(-0.6, -0.8, 0));
}

async function anims() {
  const spec = {
    idle: ['m_idle_breathe_02'], idle_f: ['f_idle_breathe_02'], look: ['m_idle_look_around_03'],
    walk: ['m_walk_neutral'], walk_f: ['f_walk_neutral'], run: ['m_run_neutral'], run_f: ['f_run_neutral'],
    crouch: ['m_crouch_idle'], crouch_f: ['f_crouch_idle'], crouchwalk: ['m_walk_neutral', crouchWalk],
    count: ['m_idle_breathe_02', coverEyes], reach: ['m_idle_breathe_02', reach, 0.6],
    cheer: ['m_cheer_01'], cheer_f: ['f_cheer_02'], wave: ['m_wave_02'], clap: ['f_claphands_01'], sad: ['m_gestic_listen_sad_01'], scratch: ['m_idle_scratch_head_01'],
  };
  const clips = {}, bin = []; let off = 0;
  const push = (arr) => { const b = Buffer.from(arr.buffer); bin.push(b); const o = off; off += b.length; return o; };
  await Promise.all(Object.entries(spec).map(async ([id, [file, mod, forced]]) => {
    const c = await loadClip(file);
    const dur = forced ?? Math.min(c.dur, 9);
    const frames = Math.max(8, Math.round(dur * FPS) + 1);
    // Stance speed: how fast the planted foot slides back relative to the hips. Used to sync steps to movement.
    const cap = capture(c, frames, dur, mod);
    let speed = 0;
    if (/walk|run/.test(id)) {
      const zs = []; let start;
      for (let f = 0; f < 60; f++) {
        c.pose((f / 59) * dur); mod?.(c.bones, c, 0);
        const f1 = wpos(c.bones['Bip01 L Foot']), h = wpos(c.bones.Bip01); zs.push([f1.z - h.z, f1.y]); if (!f) start = h.clone(); else if (f === 59) zs.travel = h.distanceTo(start);
      }
      const v = zs.slice(1).map((z, i) => ({ v: (zs[i][0] - z[0]) * 59 / dur, y: z[1] })).sort((a, b) => a.y - b.y).slice(0, 14).map((x) => x.v).sort((a, b) => a - b);
      speed = +v[v.length >> 1].toFixed(2);
    }
    clips[id] = { dur: +dur.toFixed(4), frames, speed, bones: cap.names, hipMin: +Math.min(...cap.hip.filter((_, i) => i % 3 === 1)).toFixed(3),
      q: push(Int16Array.from(cap.names.flatMap((n) => cap.q[n]), (x) => Math.round(THREE.MathUtils.clamp(x, -1, 1) * 32767))),
      hip: push(Int16Array.from(cap.hip, (x) => Math.round(x * 8192))) };
  }));
  fs.writeFileSync(`${OUT}/clips.json`, JSON.stringify(clips)); fs.writeFileSync(`${OUT}/clips.bin`, Buffer.concat(bin));
  for (const [k, c] of Object.entries(clips)) console.log(k.padEnd(12), c.dur, 's speed', c.speed, 'hipMin', c.hipMin, c.bones.length);
  console.log('clips', (off / 1024) | 0, 'KB');
}

await Promise.all([anims(), ...Object.entries(CAST).map(([i, n]) => avatar(i, n))]);
