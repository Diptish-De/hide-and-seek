import * as THREE from 'three';
import { cutaway } from './glow.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadBin, loadGlb, loadJson } from './assets.js';
import { Face } from './face.js';
import { floppy, outline } from './toon.js';
import { probeLit } from './light.js';
import { HEAD_UP, LOOKS } from '../shared/looks.js';

const REF_HIP = 0.895; // hip height of the rig the clips were captured on
let clipData;

async function clips() {
  if (clipData) return clipData;
  const [meta, bin] = await Promise.all([loadJson('avatars/clips.json'), loadBin('avatars/clips.bin')]);
  clipData = { meta, bin };
  return clipData;
}

function makeClip(name, { meta, bin }, hipRest, has) {
  const c = meta[name], n = c.bones.length;
  const q = new Int16Array(bin, c.q, n * c.frames * 4), hip = new Int16Array(bin, c.hip, c.frames * 3);
  const times = Float32Array.from({ length: c.frames }, (_, i) => (i / (c.frames - 1)) * c.dur);
  const tracks = c.bones.map((b, i) => has[THREE.PropertyBinding.sanitizeNodeName(b)] && new THREE.QuaternionKeyframeTrack(`${THREE.PropertyBinding.sanitizeNodeName(b)}.quaternion`, times,
    Float32Array.from(q.subarray(i * c.frames * 4, (i + 1) * c.frames * 4), (x) => x / 32767))).filter(Boolean);
  const k = hipRest / REF_HIP;
  tracks.push(new THREE.VectorKeyframeTrack('Bip01.position', times, Float32Array.from(hip, (x) => (x / 8192) * k)));
  return new THREE.AnimationClip(name, c.dur, tracks);
}

const FEMALE = new Set(['minnie', 'olive', 'betty', 'alice']);
const LOOPS_ONCE = new Set(['reach']);

/** A character on screen. Feed it a movement state each frame; it blends the mocap. */
export class Avatar {
  static async create(id) {
    const [g, data] = await Promise.all([loadGlb(`toons/${id}.glb`), clips()]);
    return new Avatar(id, g.scene, data);
  }

  constructor(id, source, data) {
    this.id = id;
    this.female = FEMALE.has(id);
    this.object = new THREE.Group();
    this.model = cloneSkinned(source);
    this.object.add(this.model);
    this.materials = []; this.face = new Face(id); this.mood = null; this.model.scale.setScalar(LOOKS[id].tall); this.squash = 1; this.object.rotation.order = 'YXZ'; const skins = []; const flop = (this.flop = { value: new THREE.Vector3() }), dress = floppy(flop); this.lag = { x: new THREE.Vector3(), v: new THREE.Vector3(), at: null, w: new THREE.Vector3() };
    this.model.traverse((o) => { if (o.isMesh) skins.push(o); });
    for (const o of skins) {
      o.frustumCulled = false; const mask = /^face/.test(o.name); o.castShadow = !mask; o.receiveShadow = true; o.customDepthMaterial = cutaway;
      o.material = new THREE.MeshStandardMaterial({ roughness: 0.75, vertexColors: !mask, map: mask ? this.face.tex : null, transparent: mask, depthWrite: !mask, polygonOffset: mask, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      probeLit(o.material, dress); this.materials.push(o.material); if (mask) o.renderOrder = 2; else this.ink = outline(o, flop);
    }
    this.bones = {};
    this.model.traverse((o) => { if (o.isBone || /^Bip01/.test(o.name)) this.bones[o.name] = o; });
    this.data = data; this.object.updateMatrixWorld(true); const h = this.bones.Bip01_Head ?? this.bones.Bip01Head; this.head = h; if (!tops.has(id)) { const box = new THREE.Box3(); for (const o of skins) box.expandByObject(o, true); tops.set(id, h ? box.max.y - h.getWorldPosition(_s).y : 0.4); } this.top = LOOKS[id].crown ? LOOKS[id].crown * LOOKS[id].tall : tops.get(id); // how far the hair goes above the neck
    for (const o of skins) if (!o.geometry.attributes.aFlop) loosen(o, h, LOOKS[id]);
    this.hipRest = this.bones.Bip01.position.y;
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    this.weights = {};
    this.current = null;
    this.headYaw = 0; this.headPitch = 0;
    this.play('idle', 0);
  }

  action(name) {
    const key = this.female && this.data.meta[`${name}_f`] ? `${name}_f` : name;
    if (!this.actions[key]) {
      const a = this.mixer.clipAction(makeClip(key, this.data, this.hipRest, this.bones));
      a.enabled = true; a.setEffectiveWeight(0);
      if (LOOPS_ONCE.has(name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = false; }
      a.gait = this.data.meta[key].speed * (this.hipRest / REF_HIP) * LOOKS[this.id].tall;
      this.actions[key] = a; this.weights[key] = 0;
    }
    return [key, this.actions[key]];
  }

  play(name, fade = 0.22) {
    const [key, a] = this.action(name);
    if (this.current === key) return a;
    const prev = this.actions[this.current];
    // Walk, run and crouch-walk share a phase so feet do not scissor through a blend.
    if (prev?.gait && a.gait) a.time = (prev.time / prev.getClip().duration) * a.getClip().duration;
    else if (this.weights[key] < 0.05) a.time = LOOPS_ONCE.has(name) ? 0 : Math.random() * a.getClip().duration;
    a.play();
    this.current = key;
    this.fade = fade;
    if (!fade) for (const k in this.weights) this.weights[k] = k === key ? 1 : 0;
    return a;
  }

  /** Plays a one-shot gesture over whatever movement is going on. */
  gesture(name, seconds) { this.once = { name, until: performance.now() + seconds * 1000 }; }

  update(dt, { speed = 0, crouch = false, pose = null, air = false, vy = 0 } = {}) {
    let name = pose;
    if (!name && this.once) { if (performance.now() < this.once.until && speed < 0.6) name = this.once.name; else this.once = null; }
    if (!name) name = speed > 0.25 ? (crouch ? 'crouchwalk' : speed > 2.6 ? 'run' : 'walk') : crouch ? 'crouch' : 'idle';
    if (air && !pose) name = 'run';
    const a = this.play(name, air ? 0.09 : undefined);
    if (a.gait) a.timeScale = air ? 0.3 : THREE.MathUtils.clamp(speed / a.gait, 0.6, 2.1); if (this.wasAir && !air) this.land = 1; this.wasAir = air; this.rise = THREE.MathUtils.damp(this.rise ?? 0, air ? vy : 0, 16, dt);
    const step = dt / Math.max(0.001, this.fade || 0.001);
    let sum = 0;
    for (const k in this.weights) {
      const t = k === this.current ? 1 : 0;
      this.weights[k] += THREE.MathUtils.clamp(t - this.weights[k], -step, step);
      sum += this.weights[k];
    }
    for (const k in this.weights) {
      const w = this.weights[k] / (sum || 1);
      this.actions[k].setEffectiveWeight(w);
      if (w <= 0 && k !== this.current) this.actions[k].stop();
    }
    this.mixer.update(dt); if (this.current === 'count') this.coverEyes();
    this.bounce(dt, speed, crouch); this.face.update(dt, this.mood ?? MOOD[name] ?? (speed > 2.6 ? 'scared' : crouch ? 'sneaky' : 'calm'));
    // Heads follow where the player is looking.
    if (!pose && (this.headYaw || this.headPitch)) {
      const h = this.bones.Bip01_Head ?? this.bones.Bip01Head;
      if (h) { _q.setFromEuler(_e.set(-this.headYaw * 0.6, 0, -this.headPitch * 0.5)); h.quaternion.multiply(_q); }
    }
    this.wobble(dt);
  }

  /** A spring tied to the head: whatever is loose lags behind, overshoots and settles. */
  wobble(dt) {
    const h = this.head, L = this.lag; if (!h || dt <= 0) return; const p = h.getWorldPosition(_w); if (!L.at || L.at.distanceToSquared(p) > 1.5 || dt > 0.09) { (L.at ??= new THREE.Vector3()).copy(p); L.x.set(0, 0, 0); L.v.set(0, 0, 0); L.w.set(0, 0, 0); this.flop.value.set(0, 0, 0); return; }
    const v = _s.copy(p).sub(L.at).divideScalar(dt), n = Math.max(1, Math.ceil(dt * 120)), s = dt / n, k = 210, c = 8.5; L.at.copy(p);
    for (const a of ['x', 'y', 'z']) { const acc = THREE.MathUtils.clamp((v[a] - L.w[a]) / dt, -60, 60); L.w[a] += (v[a] - L.w[a]) * Math.min(1, dt * 30); for (let i = 0; i < n; i++) { L.v[a] += (-k * (L.x[a] + v[a] * (a === 'y' ? 0.035 : 0.022)) - c * L.v[a] - acc * 0.55) * s; L.x[a] += L.v[a] * s; } }
    const len = L.x.length(); if (len > 0.24) { L.x.multiplyScalar(0.24 / len); L.v.multiplyScalar(0.7); } this.flop.value.copy(L.x).applyMatrix3(_m3.setFromMatrix4(this.ink?.matrixWorld ?? this.model.matrixWorld).invert());
  }

  /** The captured counting pose was made for smaller heads: lift both hands over these eyes. */
  coverEyes() {
    const B = this.bones, n = (k) => B[k] ?? B[k.replaceAll('_', '')], head = n('Bip01_Head'); if (!head) return; this.object.updateMatrixWorld(true);
    const k = this.model.getWorldScale(_s).x, H = LOOKS[this.id].head, q = head.getWorldQuaternion(new THREE.Quaternion()), up = new THREE.Vector3(1, 0, 0).applyQuaternion(q), fw = new THREE.Vector3(0, 0, 1).applyQuaternion(this.object.getWorldQuaternion(_q)); if (up.y < 0) up.negate(); fw.addScaledVector(up, -fw.dot(up)).normalize();
    const side = new THREE.Vector3().crossVectors(up, fw), p = at(head);
    for (const [c, u] of [['L', 1], ['R', -1]]) { const x = n(`Bip01_${c}_UpperArm`), y = n(`Bip01_${c}_Forearm`), z = n(`Bip01_${c}_Hand`); if (!x || !y || !z) return; const t = p.clone().addScaledVector(up, (HEAD_UP - 0.03) * k).addScaledVector(fw, (H[2] + 0.055) * k).addScaledVector(side, u * 0.125 * k); reachTo(x, y, z, t, side.clone().multiplyScalar(u).addScaledVector(fw, 0.9).addScaledVector(up, -0.7)); turn(z, at(z).sub(at(y)), side.clone().multiplyScalar(-u * 0.75).addScaledVector(up, 0.75).addScaledVector(fw, 0.1)); }
  }
  /** Rubber: stretch with every stride and squash on stopping. */
  bounce(dt, speed, crouch) {
    const was = this.lastSpeed ?? 0; if (was > 2.5 && speed < 1) this.jelly = 1; this.lastSpeed = speed; this.jelly = Math.max(0, (this.jelly ?? 0) - dt * 2.2); this.beat = (this.beat ?? 0) + dt * (speed > 0.25 ? 5 + speed * 2.6 : 2.4);
    const k = speed > 0.25 ? 0.012 + Math.min(speed, 6) * 0.009 : 0.011, up = Math.min(0.16, Math.abs(this.rise ?? 0) * 0.034); this.land = Math.max(0, (this.land ?? 0) - dt * 3.4);
    const y = 1 + (up || Math.sin(this.beat) * k) - Math.sin(this.jelly * 14) * this.jelly * 0.13 - Math.sin(Math.min(1, this.land * 1.02) * Math.PI) * 0.24; this.object.scale.set(1 / Math.sqrt(y), y, 1 / Math.sqrt(y));
  }
  /** Under a disguise only the legs are wanted: fold everything from the waist up into the hips. */
  tuck(on) { if (this.tucked === on) return; this.tucked = on; (this.bones.Bip01_Spine1 ?? this.bones.Bip01Spine1)?.scale.setScalar(on ? 0.001 : 1); }
  /** A pop, for being found or cheering. */
  pop() { this.jelly = 1; }

  dispose() { this.face.dispose(); this.mixer.stopAllAction(); this.object.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.dispose(); }); this.materials.forEach((m) => m.dispose()); this.object.removeFromParent(); }
}
/** How loosely each point hangs: ears and hats above the skull, tails behind the hips, hems, long hair. */
function loosen(o, head, look) {
  const g = o.geometry, n = g.attributes.position.count, f = new Float32Array(n), v = new THREE.Vector3(), h = head.getWorldPosition(new THREE.Vector3()), T = look.tall, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = o.skeleton.bones, S = THREE.MathUtils.smoothstep, skull = h.y + (HEAD_UP + look.head[1]) * T, ears = look.ears === 'rabbit' ? 1.25 : look.ears === 'cat' ? 0.6 : look.ears === 'mouse' || look.ears === 'bear' ? 0.55 : look.hat ? 0.6 : 0.5; o.skeleton.update();
  if (/^face/.test(o.name)) { g.setAttribute('aFlop', new THREE.BufferAttribute(f, 1)); return; }
  for (let i = 0; i < n; i++) {
    let on = 0, best = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > best) { best = w; on = si.getComponent(i, k); } } const name = bones[on]?.name ?? ''; o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
    if (/Head$/.test(name)) { f[i] = S(v.y, skull - 0.05 * T, skull + 0.24 * T) * ears; if (v.z < h.z - 0.05 && v.y < h.y + 0.12 * T) f[i] = Math.max(f[i], S(h.y + 0.12 * T - v.y, 0, 0.22 * T) * 0.45); } // hair down the back
    else if (/Pelvis|Spine$/.test(name)) { if (look.tail) f[i] = S(h.z - v.z, 0.13 * T, 0.42 * T); if (look.skirt) f[i] = Math.max(f[i], S(h.y - 0.42 * T - v.y, 0, 0.3 * T) * 0.4); }
  }
  g.setAttribute('aFlop', new THREE.BufferAttribute(f, 1));
}
const _w = new THREE.Vector3(), _m3 = new THREE.Matrix3();
const tops = new Map(), _s = new THREE.Vector3(), at = (o) => o.getWorldPosition(new THREE.Vector3());
function turn(o, from, to) { const p = o.parent.getWorldQuaternion(new THREE.Quaternion()), q = new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize()); o.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p)); o.updateMatrixWorld(true); }
function reachTo(a, b, c, t, pole) { const A = at(a), l1 = A.distanceTo(at(b)), l2 = at(b).distanceTo(at(c)), d = t.clone().sub(A), L = Math.min(d.length(), (l1 + l2) * 0.995); d.normalize(); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), n = pole.addScaledVector(d, -pole.dot(d)).normalize(), e = A.clone().addScaledVector(d, x).addScaledVector(n, h); turn(a, at(b).sub(A), e.sub(A)); const B = at(b); turn(b, at(c).sub(B), A.clone().addScaledVector(d, L).sub(B)); }
const MOOD = { count: 'shut', cheer: 'happy', wave: 'happy', clap: 'happy', sad: 'sad', scratch: 'calm', look: 'calm' };
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
