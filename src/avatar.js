import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadBin, loadGlb, loadJson } from './assets.js';

const REF_HIP = 0.895; // hip height of the rig the clips were captured on
let clipData;

async function clips() {
  if (clipData) return clipData;
  const [meta, bin] = await Promise.all([loadJson('avatars/clips.json'), loadBin('avatars/clips.bin')]);
  clipData = { meta, bin };
  return clipData;
}

function makeClip(name, { meta, bin }, hipRest) {
  const c = meta[name], n = c.bones.length;
  const q = new Int16Array(bin, c.q, n * c.frames * 4), hip = new Int16Array(bin, c.hip, c.frames * 3);
  const times = Float32Array.from({ length: c.frames }, (_, i) => (i / (c.frames - 1)) * c.dur);
  const tracks = c.bones.map((b, i) => new THREE.QuaternionKeyframeTrack(`${THREE.PropertyBinding.sanitizeNodeName(b)}.quaternion`, times,
    Float32Array.from(q.subarray(i * c.frames * 4, (i + 1) * c.frames * 4), (x) => x / 32767)));
  const k = hipRest / REF_HIP;
  tracks.push(new THREE.VectorKeyframeTrack('Bip01.position', times, Float32Array.from(hip, (x) => (x / 8192) * k)));
  return new THREE.AnimationClip(name, c.dur, tracks);
}

const FEMALE = new Set(['pinky', 'riot', 'ginger', 'rose', 'hivis']);
const LOOPS_ONCE = new Set(['reach']);

/** A character on screen. Feed it a movement state each frame; it blends the mocap. */
export class Avatar {
  static async create(id) {
    const [g, data] = await Promise.all([loadGlb(`avatars/${id}.glb`), clips()]);
    return new Avatar(id, g.scene, data);
  }

  constructor(id, source, data) {
    this.id = id;
    this.female = FEMALE.has(id);
    this.object = new THREE.Group();
    this.model = cloneSkinned(source);
    this.object.add(this.model);
    this.materials = [];
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      o.frustumCulled = false;
      o.material = o.material.clone();
      this.materials.push(o.material);
    });
    this.bones = {};
    this.model.traverse((o) => { if (o.isBone || /^Bip01/.test(o.name)) this.bones[o.name] = o; });
    this.data = data;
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
      const a = this.mixer.clipAction(makeClip(key, this.data, this.hipRest));
      a.enabled = true; a.setEffectiveWeight(0);
      if (LOOPS_ONCE.has(name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = false; }
      a.gait = this.data.meta[key].speed * (this.hipRest / REF_HIP);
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

  update(dt, { speed = 0, crouch = false, pose = null } = {}) {
    let name = pose;
    if (!name && this.once) { if (performance.now() < this.once.until && speed < 0.6) name = this.once.name; else this.once = null; }
    if (!name) name = speed > 0.25 ? (crouch ? 'crouchwalk' : speed > 2.6 ? 'run' : 'walk') : crouch ? 'crouch' : 'idle';
    const a = this.play(name);
    if (a.gait) a.timeScale = THREE.MathUtils.clamp(speed / a.gait, 0.6, 1.9);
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
    this.mixer.update(dt);
    // Heads follow where the player is looking.
    if (!pose && (this.headYaw || this.headPitch)) {
      const h = this.bones.Bip01_Head ?? this.bones.Bip01Head;
      if (h) { _q.setFromEuler(_e.set(-this.headYaw * 0.6, 0, -this.headPitch * 0.5)); h.quaternion.multiply(_q); }
    }
  }

  dispose() { this.mixer.stopAllAction(); this.materials.forEach((m) => m.dispose()); this.object.removeFromParent(); }
}
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
