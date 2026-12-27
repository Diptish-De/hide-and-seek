// The playing view: predicts your own movement, draws everyone else a moment behind, and turns room events into things you see and hear.
import * as THREE from 'three';
import { getMap } from '../shared/maps/index.js';
import { Level, STAND, CROUCH, EYE, EYE_CROUCH, JUMP, HOP } from '../shared/level.js';
import { SPEED, STAMINA, F, PHASE, TAG, SAFE_RANGE, DISGUISE, GHOST } from '../shared/rules.js';
import { World, QUALITY } from './world.js';
import { Post, TONE } from './post.js';
import { Avatar } from './avatar.js';
import { cone } from './glow.js';
import { Theatre } from './theatre.js';
import { probeLit } from './light.js';
import { setAnisotropy, releaseProps } from './assets.js';
import { sound } from './audio.js';
import { BALL, ball, clack, kick, roll } from '../shared/balls.js';
import { Ball, Disguise, Duck, Sheet, SHEETS, drawing, PARTY } from './comic.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;
const angle = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const levels = new Map(), levelOf = (id) => { if (!levels.has(id)) levels.set(id, new Level(getMap(id))); return levels.get(id); };
const DELAY = 0.13;

export function guessQuality(gl, touch) {
  const info = gl.getExtension('WEBGL_debug_renderer_info'), gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), mem = navigator.deviceMemory ?? 4;
  if (/swiftshader|llvmpipe|basic render/i.test(gpu)) return 'low';
  if (touch) return /Apple GPU|Adreno \(TM\) (7[3-9]|8)|Mali-G7[1-9]\d|Immortalis|Xclipse/i.test(gpu) && mem >= 4 ? 'medium' : 'low';
  return /RTX|GTX 1[06]|Radeon (RX|Pro)|Apple M\d|Arc/i.test(gpu) ? 'high' : 'medium';
}

/** Someone on screen. */
class Actor {
  constructor(game, info) { this.g = game; this.info = info; this.buf = []; this.pos = V(); this.yaw = 0; this.speed = 0; this.flags = 0; this.root = new THREE.Group(); this.root.visible = false; game.scene.add(this.root); this.blob = game.blob(); this.root.add(this.blob); this.load(); }
  async load() {
    const av = this.info.av; const a = await Avatar.create(av); if (this.dead || this.info.av !== av) return; if (this.avatar) this.avatar.dispose();
    this.avatar = a; a.materials.forEach((m) => probeLit(m)); this.root.add(a.object); this.tag();
  }
  tag() { // name over the head
    this.label?.removeFromParent(); this.label?.material.map.dispose(); if (this.info.id === this.g.me) return;
    const c = document.createElement('canvas'), x = c.getContext('2d'), seek = this.info.role === 'seek'; c.width = 384; c.height = 72; x.font = '700 44px "Bricolage Grotesque Variable", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 9; x.lineJoin = 'round'; x.strokeStyle = 'rgba(12,13,16,.75)'; x.fillStyle = seek ? '#ff6a4f' : '#f3f1ea'; x.strokeText(this.info.name, 192, 38); x.fillText(this.info.name, 192, 38);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false })); this.label.scale.set(1.05, 0.197, 1); this.label.position.y = 1.8; this.root.add(this.label);
  }
  push(T, r) { const l = this.buf.at(-1); if (l && T - l.T > 0.6) this.buf.length = 0; this.buf.push({ T, x: r[1], y: r[2], z: r[3], yaw: r[4], pitch: r[5], f: r[6], spot: r[7], ducks: r[8] ?? 0 }); if (this.buf.length > 24) this.buf.shift(); this.seen = T; }
  update(dt, T) {
    if (this.ghost) { this.ghost -= dt; if (this.sheet) { this.sheet.remove(); this.sheet = null; this.blob.visible = true; } if (this.ghost <= 0) { this.ghost = 0; this.root.visible = false; } else { this.root.visible = true; this.root.position.copy(this.pos); if (this.label) this.label.visible = !this.glad; if (this.box) { this.flags &= ~F.box; this.undress(); } if (this.avatar) { this.tumble(dt); this.avatar.object.visible = true; this.avatar.mood = this.glad ? 'happy' : this.ghost > 1.1 ? 'shock' : 'sad'; this.avatar.update(dt, this.glad ? {} : { pose: 'sad' }); if (!this.ghost) this.avatar.mood = null; } return; } }
    const b = this.buf; if (!b.length) { this.root.visible = false; return; }
    while (b.length > 2 && b[1].T <= T) b.shift();
    const p = b[0], q = b[1] ?? p, k = q === p ? 0 : clamp((T - p.T) / (q.T - p.T), 0, 1), ox = this.pos.x, oz = this.pos.z;
    this.pos.set(p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k, p.z + (q.z - p.z) * k); this.yaw = p.yaw + angle(p.yaw, q.yaw) * k; this.pitch = p.pitch + (q.pitch - p.pitch) * k; this.flags = q.f; this.spot = q.spot; this.ducks = q.ducks;
    const on = T - this.seen < 0.28 && !(q.f & F.spot); if (on && !this.root.visible) { this.speed = 0; this.body = this.yaw; this.root.visible = true; } else if (!on) { this.root.visible = false; return; }
    const v = dt > 0 ? Math.hypot(this.pos.x - ox, this.pos.z - oz) / dt : 0; this.speed = damp(this.speed, Math.min(v, 7), 12, dt); this.pose(dt, v > 0.3 ? Math.atan2(this.pos.x - ox, this.pos.z - oz) : null);
  }
  /** Knocked head over heels, landing on your feet. */
  tumble(dt) {
    const o = this.avatar.object, T = 0.62; if (this.toss == null) return; this.toss += dt; const k = Math.min(1, this.toss / T), a = -Math.PI * 2 * k; o.rotation.x = k < 1 ? a : 0; o.position.set(0, 0, 0); if (k < 1) { const c = V(0, 0.75, 0); o.position.copy(c).sub(c.applyEuler(o.rotation)).y += Math.sin(k * Math.PI) * 0.95; } else { this.toss = null; this.avatar.land = 1; this.g.burst('puff', ['#fff3dc'], 6, this.pos.x, this.pos.y + 0.1, this.pos.z, { speed: 1.6, size: 0.3, life: 0.45, up: 0.4 }); sound.land(0.9, this.pos); }
  }
  pose(dt, heading) {
    if (this.flags & F.ghost) return this.drift(dt); if (this.sheet) { this.sheet.remove(); this.sheet = null; }
    let seen = true; if (this.avatar && this.info.id !== this.g.me) { const c = this.g.cam.position; seen = Math.hypot(c.x - this.pos.x, c.z - this.pos.z) > 0.46 || Math.abs(c.y - this.pos.y - 1.1) > 1; } if (this.avatar) this.avatar.object.visible = seen; // never show the inside of a head
    if (this.label) { this.label.visible = !(this.g.role === 'seek' && this.info.role === 'hide') && this.pos.distanceToSquared(this.g.cam.position) > 4; this.label.position.y = this.flags & F.box ? 1.5 : this.flags & F.crouch ? 1.35 : 1.8; }
    this.root.position.copy(this.pos); const count = this.flags & F.count, a = this.avatar;
    this.body ??= this.yaw; const face = heading == null ? this.yaw : Math.abs(angle(this.yaw, heading)) > 2 ? heading + Math.PI : heading; this.body += angle(this.body, count ? this.yaw : face) * Math.min(1, dt * 10);
    if (!a) return; if (this.toss == null) a.object.position.set(0, 0, 0); this.lean(dt); a.object.rotation.y = this.body; a.headYaw = clamp(angle(this.body, this.yaw), -1.1, 1.1); a.headPitch = this.pitch; a.mood = count ? 'shut' : this.flags & F.hold ? 'puff' : this.fright > this.g.time ? 'shock' : this.info.role === 'seek' && this.speed > 2.6 ? 'happy' : null; a.update(dt, { speed: this.speed, crouch: !!(this.flags & F.crouch) && !(this.flags & F.box), pose: count ? 'count' : null, air: !!(this.flags & F.air), vy: this.vy }); this.dress(dt, seen); this.balance(dt, seen);
    if (this.speed > 3.6 && !(this.flags & (F.box | F.air))) { this.stride = (this.stride ?? 0) + this.speed * dt; if (this.stride > 1.15) { this.stride = 0; this.g.burst('puff', ['#fff3dc'], 1, this.pos.x, this.pos.y + 0.12, this.pos.z, { speed: 0.35, size: 0.26, life: 0.45, up: 0.3 }); } }
  }
  /** Weight: lean into speed and bends, and thump down after a jump. */
  lean(dt) {
    const o = this.avatar.object, y = this.pos.y, air = !!(this.flags & F.air), t = Math.max(dt, 1e-3); if (Math.abs(y - (this.lastY ?? y)) > 1) this.lastY = y; this.vy = damp(this.vy ?? 0, clamp((y - (this.lastY ?? y)) / t, -8, 8), 22, dt); this.lastY = y;
    const push = clamp((this.speed - (this.wasSpeed ?? this.speed)) / t, -14, 14), bend = clamp(angle(this.wasBody ?? this.body, this.body) / t, -7, 7); this.wasSpeed = this.speed; this.wasBody = this.body; const fast = Math.min(this.speed, 6) / 6;
    this.tip = damp(this.tip ?? 0, fast * 0.1 + push * 0.016 + (air ? clamp(-this.vy, -4, 4) * 0.03 : 0), 9, dt); this.roll = damp(this.roll ?? 0, -bend * fast * 0.075, 8, dt); o.rotation.x = this.tip; o.rotation.z = this.roll;
    if (this.inAir && !air) { if (this.box) this.box.squash = 1; this.g.thump(this.pos, this.info.id === this.g.me ? this.g.fell ?? 0 : 3); } this.inAir = air;
  }
  /** Ducks you have picked up ride on your head, wobbling. Under a disguise they are out of sight. */
  balance(dt, seen) {
    const n = this.flags & F.box ? 0 : this.ducks ?? 0, S = (this.stack ??= []), a = this.avatar; while (S.length > n) S.pop().remove(); while (S.length < n) { const d = new Duck(); d.squash = 1; d.body.traverse((o) => { o.castShadow = false; }); this.root.add(d.root); S.push(d); } if (!n || !a?.head) return;
    const p = this.root.worldToLocal(a.head.getWorldPosition(V())), k = 0.62; this.sway = damp(this.sway ?? 0, Math.min(this.speed, 6) * 0.045, 6, dt); const up = V(1, 0, 0).applyQuaternion(a.head.getWorldQuaternion(new THREE.Quaternion())); if (up.y < 0) up.negate(); let x = p.x + up.x * a.top, y = p.y + up.y * a.top - 0.045, z = p.z + up.z * a.top; // on top of the hat, whichever way it leans
    const back = V(-Math.sin(this.body), 0, -Math.cos(this.body)), t = this.g.time;
    S.forEach((d, i) => { const w = Math.sin(t * (this.speed > 0.4 ? 11 : 2.2) - i * 0.7) * (0.006 + this.sway * 0.1) * (i + 1); d.root.position.set(x + back.x * this.sway * i * 0.35 + Math.cos(this.body) * w, y, z + back.z * this.sway * i * 0.35 - Math.sin(this.body) * w); d.root.rotation.set(0, this.body + (i % 2 ? 0.3 : -0.15), w * 2.5); d.root.scale.setScalar(k); d.root.visible = seen; d.update(dt); y += 0.345 * k; });
    if (this.label) this.label.position.y += 0.08 + n * 0.345 * k;
  }
  /** Found, and floating about under a sheet. */
  drift(dt) {
    if (!this.sheet) { this.sheet = new Sheet(SHEETS[this.info.id % SHEETS.length]); this.root.add(this.sheet.root); this.undress(); } const c = this.g.cam.position;
    if (this.avatar) this.avatar.object.visible = false; this.blob.visible = false; this.root.position.copy(this.pos); this.body ??= this.yaw; this.body += angle(this.body, this.yaw) * Math.min(1, dt * 9); this.sheet.root.rotation.y = this.body; if (this.info.id === this.g.me) this.sheet.root.scale.setScalar(0.8); this.sheet.update(dt, this.speed);
    this.sheet.root.visible = Math.hypot(c.x - this.pos.x, c.z - this.pos.z) > 0.55 || Math.abs(c.y - this.pos.y - 0.9) > 1; if (this.label) { this.label.visible = this.pos.distanceToSquared(c) > 4; this.label.position.y = 1.5; }
  }
  /** Put on or take off the box. */
  dress(dt, seen) {
    const on = !!(this.flags & F.box), a = this.avatar; if (on !== !!this.box) {
      if (on) { this.box = new Disguise(this.g.world); this.root.add(this.box.root); } else this.undress(); this.box && (this.box.squash = 1); if (this.root.visible) { this.g.burst('puff', ['#fff6e4'], 7, this.pos.x, this.pos.y + 0.5, this.pos.z, { speed: 1.5, size: 0.34, life: 0.5, up: 0.4 }); sound.pop({ x: this.pos.x, y: this.pos.y, z: this.pos.z }); }
    }
    if (!on) return; const go = this.speed > 0.25 ? 1 : 0; this.box.root.rotation.y = this.body; this.box.update(dt, go, this.g.role !== 'seek'); this.box.root.visible = seen;
    if (a) { a.object.visible = seen && this.box.up > 0.25; a.object.scale.set(0.85, 0.5, 0.85); a.tuck(true); } // only the feet show
  }
  undress() { this.box?.remove(); this.box = null; this.avatar?.tuck(false); }
  dispose() { this.dead = true; this.undress(); this.stack?.forEach((d) => d.remove()); this.sheet?.remove(); this.avatar?.dispose(); this.label?.material.map.dispose(); this.root.removeFromParent(); }
}

const DOWN = V(0, -1, 0);
const buzzLand = (touch, v) => { if (touch && v > 5) try { navigator.vibrate?.(18); } catch { /* not every phone can */ } };
export class Game {
  constructor(canvas, input) {
    this.canvas = canvas; this.input = input;
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })); r.toneMapping = TONE; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; setAnisotropy(Math.min(8, r.capabilities.getMaxAnisotropy()));
    this.qname = localStorage.getItem('hush.quality') || 'auto'; this.setQuality(this.qname); this.cam = new THREE.PerspectiveCamera(70, 1, 0.05, 240); this.scale = 1;
    this.actors = new Map(); this.me = 0; this.on = () => {}; this.mode = 'menu'; this.marks = new Map(); this.bits = []; this.p = { x: 0, y: 0, z: 0, vy: 0 }; this.yaw = 0; this.pitch = 0; this.shake = 0; this.offset = null; this.fps = 60;
    addEventListener('resize', () => { this.stale = true; if (!this.world) this.resize(); }); canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.on('lostgl'); });
  }
  setQuality(name) { this.curtain(); this.qname = name; localStorage.setItem('hush.quality', name); this.q = QUALITY[name === 'auto' ? guessQuality(this.r.getContext(), this.input.touch) : name]; this.r.shadowMap.enabled = this.q.shadows > 0; this.scale = 1; this.post = new Post(this.r, this.q); if (this.world) { const id = this.world.map.id; this.world.dispose(); this.world = null; return this.loadMap(id).then(() => this.actors.forEach((a) => { this.scene.add(a.root); })); } }

  async loadMap(id, progress = () => {}) {
    if (this.world?.map.id === id) { progress(1); return; }
    const n = (this.loading = (this.loading ?? 0) + 1), map = getMap(id), w = await new World(this.r, map, this.q).load(progress); if (n !== this.loading) { w.dispose(); return this.pendingLoad; }
    const old = this.world; this.world = w; this.scene = w.scene; this.level = levelOf(id); this.map = map; old?.dispose(); releaseProps(new Set([DISGUISE[id][0], ...map.props.map((p) => p.id)])); this.duds = new Map(); this.pond = new Map(); this.toys = new Map(); for (const a of this.actors.values()) a.undress();
    this.r.toneMappingExposure = (map.exposure ?? 1) * 1.5; this.marks.clear(); this.bits.length = 0; for (const a of this.actors.values()) this.scene.add(a.root);
    this.torches = []; if (map.flashlight) for (let i = 0; i < (this.q.name === 'low' ? 1 : 3); i++) { const s = new THREE.SpotLight('#fff1d6', 0, 26, 0.5, 0.85, 1.4); const c = cone(6.5, 2.5, '#fff1d6', 0.42); c.visible = false; this.scene.add(s, s.target, c); s.userData.cone = c; this.torches.push(s); }
    this.home = this.ring(); this.scene.add(this.home); this.resize();
    if (this.wantBalls) this.balls(this.wantBalls); this.r.compile(this.scene, this.cam); progress(1);
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.r.setPixelRatio(Math.min(devicePixelRatio, this.q.dpr) * this.scale); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.portrait = h > w; this.cam.updateProjectionMatrix(); if (this.scene) this.post.set(...(this.show?.place ? [this.show.scene, this.show.cam] : [this.scene, this.cam]));
  }

  /** The stage at the end of a round: made ready while the camera is still visiting hiding places. */
  async rehearse(rows, me) { this.curtain(); const s = (this.show = new Theatre(this)); try { await s.cast(rows, me); s.ready = true; } catch (e) { console.warn('stage', e); if (this.show === s) this.curtain(); } }
  perform(place, on) { const s = this.show; if (!s?.ready) return false; s.on = on; s.open(place); this.post.set(s.scene, s.cam); return true; }
  curtain() { const s = this.show; if (!s) return; this.show = null; s.close(); if (s.place && this.scene) this.post.set(this.scene, this.cam); }

  // ---- small things in the scene ----
  blob() { this.blobTex ??= (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(0.55, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })(); const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), new THREE.MeshBasicMaterial({ map: this.blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.renderOrder = 1; return m; }
  chalk(draw, size = 256) { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = 'round'; draw(x, size); x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 1500; i++) { x.globalAlpha = Math.random() * 0.6; x.fillRect(Math.random() * size, Math.random() * size, 2, 2); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  ring() { const b = this.level.base, t = this.chalk((x, s) => { x.lineWidth = 9; for (let k = 0; k < 2; k++) { x.beginPath(); x.ellipse(s / 2, s / 2, s * 0.44 - k * 5, s * 0.43, k * 0.5, 0.1, 6.2); x.stroke(); } x.font = `800 ${s * 0.19}px "Bricolage Grotesque Variable", sans-serif`; x.textAlign = 'center'; x.fillText('HOME', s / 2, s * 0.56); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(SAFE_RANGE * 2, SAFE_RANGE * 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.3, polygonOffset: true, polygonOffsetFactor: -3 })); m.rotation.set(-Math.PI / 2, 0, b.yaw + Math.PI); m.position.set(b.x, b.y + 0.02, b.z); m.renderOrder = 2; return m; }
  sprite(tex, color, size, x, y, z, { through = false, life = 1, grow = 0, fade = true } = {}) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthTest: !through, depthWrite: false, toneMapped: false, fog: false })); s.scale.setScalar(size); s.position.set(x, y, z); s.renderOrder = 9; this.scene.add(s); const b = { s, t: 0, life, size, grow, fade }; this.bits.push(b); return b; }
  /** Throw a handful of little drawings into the air. */
  burst(what, colors, n, x, y, z, { speed = 2.5, size = 0.2, life = 0.8, up = 1.5, fall = 0, through = false } = {}) {
    if (!this.scene || this.bits.length > 90) return; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, k = speed * (0.5 + Math.random() * 0.7), b = this.sprite(drawing(what), colors[i % colors.length], size * (0.7 + Math.random() * 0.6), x, y, z, { life: life * (0.75 + Math.random() * 0.5), through }); b.v = V(Math.sin(a) * k, up * (0.5 + Math.random()), Math.cos(a) * k); b.fall = fall; b.shrink = true; b.s.material.rotation = Math.random() * 6; b.spin = what === 'puff' ? 0 : (Math.random() - 0.5) * 9; }
  }
  confetti(x, y, z) { this.burst('paper', PARTY, 34, x, y + 1.2, z, { speed: 2.2, size: 0.11, life: 2, up: 4.2, fall: 6 }); }
  /** "!" over someone's head. */
  shout(id, mark = '!', color = '#ffd21f') { const a = this.actors.get(id); if (!a) return; const b = this.sprite(drawing(mark), color, 0.55, 0, 0, 0, { life: 0.95, through: true }); b.over = a; b.pop = true; a.fright = (this.time ?? 0) + 1.2; a.avatar?.pop(); if (a.box) a.box.squash = 1; }
  decoys(at) { for (const d of this.duds?.values() ?? []) d.remove(); this.duds = new Map(); if (!this.world) return; for (const [id, x, y, z, yaw] of at) { const d = new Disguise(this.world, false); d.root.position.set(x, y, z); d.root.rotation.y = yaw; this.scene.add(d.root); this.duds.set(id, d); } }
  dud(m) { const d = this.duds?.get(m.id); if (d) { d.remove(); this.duds.delete(m.id); } this.burst('puff', ['#fff6e4', '#ffe3b8'], 9, m.x, m.y + 0.5, m.z, { speed: 2, size: 0.4, life: 0.6, up: 1 }); }
  thump(p, v) { const k = clamp(v / 6, 0.25, 1); this.burst('puff', ['#fff3dc'], 3 + Math.round(k * 4), p.x, p.y + 0.08, p.z, { speed: 1 + k, size: 0.24, life: 0.4, up: 0.25 }); }
  /** Balls: the host says where they are, but a kick of yours shows at once and is put right afterwards. */
  balls(m) { this.wantBalls = m; for (const t of this.toys?.values() ?? []) t.view.remove(); this.toys = new Map(); if (!this.world) return; m.of.forEach((kind, i) => { const r = m.at[i], b = ball(r[0], kind, r[1], r[2] - BALL[kind].r, r[3]), view = new Ball(kind, BALL[kind].r); Object.assign(b, { vx: r[4], vy: r[5], vz: r[6], awake: !!r[7] }); this.scene.add(view.root); this.toys.set(b.id, { b, view, off: V(), mine: -9 }); }); }
  juggle(dt) {
    if (!this.toys?.size || !this.level) return; const p = this.p, on = this.mode === 'play' && this.spot == null && !this.haunt && (this.role === 'hide' || (this.role === 'seek' && this.phase === PHASE.SEEK)) && (this.phase === PHASE.HIDE || this.phase === PHASE.SEEK), all = [...this.toys.values()];
    for (const t of all) {
      const { b, view } = t; if (on && kick(b, p, this.vx ?? 0, this.vz ?? 0, this.flags & F.crouch ? CROUCH : 1.6) > 1.2) { if (this.time - t.mine > 0.3) { sound.bounce(b.kind, 0.5, b); view.squash = 1; } t.mine = this.time; }
      if (b.awake) { for (const o of all) if (o !== t && (o.b.id > b.id || !o.b.awake)) clack(b, o.b); roll(this.level, b, dt); if (b.hit > 1.3) { view.squash = Math.max(view.squash, clamp(b.hit / 7, 0.2, 1)); if (this.time - (t.said ?? -9) > 0.09) { t.said = this.time; sound.bounce(b.kind, clamp(b.hit / 9, 0, 1), b); } } }
      t.off.multiplyScalar(Math.exp(-dt * 9)); view.place(b.x + t.off.x, b.y + t.off.y, b.z + t.off.z, dt);
    }
  }
  ballsFrom(rows) { for (const [id, x, y, z, vx, vy, vz, awake] of rows) { const t = this.toys?.get(id); if (!t || this.time - t.mine < 0.28) continue; const b = t.b; t.off.set(b.x + t.off.x - x, b.y + t.off.y - y, b.z + t.off.z - z); if (t.off.length() > 2) t.off.set(0, 0, 0); Object.assign(b, { x, y, z, vx, vy, vz, awake: !!awake }); } }

  /** Rubber ducks on the floor. Hiders and ghosts also get a little marker they can see through walls. */
  ducks(at) { for (const d of this.pond?.values() ?? []) this.unduck(d); this.pond = new Map(); if (!this.world) return; for (const [id, x, y, z, yaw] of at) { const d = new Duck(), m = new THREE.Sprite(new THREE.SpriteMaterial({ map: drawing('duck'), transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false, sizeAttenuation: false })); d.root.position.set(x, y, z); d.root.rotation.y = yaw; d.root.scale.setScalar(1.25); m.position.set(x, y + 0.75, z); m.renderOrder = 8; m.visible = false; d.mark = m; this.scene.add(d.root, m); this.pond.set(id, d); } }
  unduck(d) { d.remove(); d.mark.removeFromParent(); d.mark.material.dispose(); }
  duck(id) { const d = this.pond?.get(id); if (!d) return null; const { x, y, z } = d.root.position; this.unduck(d); this.pond.delete(id); this.burst('star', ['#ffd21f', '#ffffff'], 7, x, y + 0.3, z, { speed: 1.8, size: 0.16, life: 0.6, up: 1.8, fall: 4 }); return { x, y, z }; }
  paddle(dt) {
    if (!this.pond?.size) return; const c = this.focus ?? this.cam.position, show = this.mode === 'play' && this.phase === PHASE.SEEK && this.role !== 'seek' && !this.star, zoom = Math.tan((this.cam.fov * Math.PI) / 360);
    for (const d of this.pond.values()) { const p = d.root.position, dx = c.x - p.x, dz = c.z - p.z, dist = Math.hypot(dx, dz); d.update(dt); if (dist < 5) d.root.rotation.y += angle(d.root.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 5); d.mark.visible = show && dist > 2.2; d.mark.scale.setScalar((this.portrait ? 0.085 : 0.125) * zoom * clamp(1.25 - dist / 60, 0.7, 1.2)); d.mark.material.opacity = clamp((dist - 2.2) / 1.5, 0, 1) * 0.92; }
  }
  crossTex() { return (this._x ??= this.chalk((x, s) => { x.lineWidth = s * 0.09; x.beginPath(); x.moveTo(s * 0.25, s * 0.24); x.lineTo(s * 0.76, s * 0.78); x.moveTo(s * 0.77, s * 0.25); x.lineTo(s * 0.24, s * 0.75); x.stroke(); })); }
  circleTex() { return (this._c ??= this.chalk((x, s) => { x.lineWidth = s * 0.045; for (let k = 0; k < 2; k++) { x.beginPath(); x.ellipse(s / 2, s / 2, s * 0.42 - k * 6, s * 0.4, k, 0.2, 6.1); x.stroke(); } })); }

  // ---- room state ----
  roster(players, me) {
    this.me = me; const ids = new Set(players.map((p) => p.id)); for (const [id, a] of this.actors) if (!ids.has(id)) { a.dispose(); this.actors.delete(id); }
    for (const p of players) { const a = this.actors.get(p.id); if (!a) { if (this.scene) this.actors.set(p.id, new Actor(this, { ...p })); continue; } const o = a.info; a.info = { ...p }; if (o.av !== p.av) a.load(); else if (o.role !== p.role || o.name !== p.name) a.tag(); if (o.role !== p.role) a.buf.length = 0; }
    const m = players.find((p) => p.id === me); if (m && m.role !== this.role) { this.role = m.role; this.run = 1; this.crouched = this.boxed = false; this.spot = null; this.search = null; this.torch = m.role === 'seek'; this.watching = null; this.haunt = null; }
  }
  /** Are you a ghost, and not looking over somebody's shoulder? */
  get floating() { return !!this.haunt && !this.following && this.phase === PHASE.SEEK && (this.role === 'out' || this.role === 'safe'); }
  get peeking() { return this.role === 'seek' && this.phase === PHASE.HIDE && (this.peekEnd ?? 0) > this.time; }
  rise(m) { this.haunt = { x: m.x, y: m.y, z: m.z }; this.riseAt = this.time + 1.5; this.following = false; this.pitch = -0.1; this.sm = null; this.vx = this.vy = this.vz = 0; this.speed = 0; }
  /** The way to face to see most of the place from where the counting happens. */
  openYaw() { const L = this.level, n = L.nav, p = this.p, seen = []; for (let k = 0; k < n.n; k++) { const dx = n.x[k] - p.x, dz = n.z[k] - p.z, d = Math.hypot(dx, dz); if (d > 1 && d < 16 && Math.abs(n.y[k] - p.y) < 2 && L.sees(p.x, p.y + 1.5, p.z, n.x[k], n.y[k] + 1, n.z[k])) seen.push([dx / d, dz / d]); } let best = this.yaw, bs = -1; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); let c = 0; for (const [u, v] of seen) { const q = u * x + v * z; if (q > 0.75) c += q; } if (c > bs) { bs = c; best = a; } } return best; }
  peek(secs) { this.peekEnd = this.time + secs; this.yaw = this.openYaw(); this.pitch = -0.05; }
  /** A ghost, right in your face. */
  scare(m) {
    const s = new Sheet(SHEETS[m.id % SHEETS.length]), c = this.cam, a = this.yaw, d = Math.max(0.9, Math.min(1.45, this.level.ray(this.p.x, this.p.y + 1.2, this.p.z, Math.sin(a), 0, Math.cos(a), 1.8) - 0.3)); this.scene.add(s.root); s.boo(); let last = 0; this.stun = this.time + GHOST.stun; this.shake = 1.3;
    this.bits.push({ s: s.root, t: 0, life: 1.25, done: () => s.remove(), fn: (t) => { const k = t / 1.25, e = Math.min(1, t * 7); s.root.position.set(this.p.x + Math.sin(this.yaw) * d, c.position.y - 0.62 - e * 0.5 + this.pitch * d + k * k * 0.9, this.p.z + Math.cos(this.yaw) * d); s.root.rotation.y = this.yaw + Math.PI; s.root.scale.setScalar(0.35 + e * 0.75); s.update(t - last); last = t; } });
  }
  clear() { this.curtain(); this.haunt = this.wantBalls = null; for (const t of this.toys?.values() ?? []) t.view.remove(); this.toys = new Map(); for (const a of this.actors.values()) a.dispose(); this.actors.clear(); this.star = this.shot = null; this.role = null; this.spot = null; }
  setPhase(ph) { if (ph === this.phase) return; if (ph !== PHASE.END) this.curtain(); this.phase = ph; this.reveal(null); for (const a of this.actors.values()) a.glad = false; this.baseOpen = false; this.offset = null; if (ph === PHASE.LOAD || ph === PHASE.HIDE) { for (const m of this.marks.values()) m.life = 0; this.watching = null; this.ducks([]); this.carry = 0; } if (ph !== PHASE.SEEK) this.haunt = null; this.peekEnd = 0; }
  you(m) { Object.assign(this.p, { x: m.x, y: m.y, z: m.z, vy: 0 }); this.yaw = m.yaw; this.pitch = 0; this.vx = this.vz = 0; this.spot = m.spot ?? null; this.sm = null; if (m.pebbles != null) this.pebbles = m.pebbles; }
  fix(m) { const d = Math.hypot(this.p.x - m.x, this.p.z - m.z); if (d > 0.05) Object.assign(this.p, { x: m.x, y: m.y, z: m.z }); }
  intoSpot(m) { const was = this.spot; this.spot = m.id; if (m.id != null) { const s = this.level.spots[m.id]; this.yaw = s.yaw; this.pitch = 0; this.crouched = this.boxed = false; const g = this.world.spotFx.get(m.id); if (g) g.visible = false; sound.play('cloth', { gain: 0.4 }); } else { const g = this.world.spotFx.get(m.was ?? was); if (g) g.visible = true; if (m.x != null) this.you({ ...m, spot: null }); } this.vx = this.vz = 0; }
  snapshot(m) {
    const now = performance.now() / 1000, off = m.T - now; this.offset = this.offset == null || Math.abs(this.offset - off) > 0.5 ? off : this.offset + (off - this.offset) * (off > this.offset ? 0.2 : 0.02);
    for (const r of m.p) this.actors.get(r[0])?.push(m.T, r); if (m.b) this.ballsFrom(m.b); [this.breath, this.held, this.near, this.listenIn] = m.m;
  }

  /** The thing you would use if you pressed the button now. */
  aim() {
    if (!this.level || this.spot != null || (this.role !== 'hide' && this.role !== 'seek') || (this.role === 'seek' && this.phase !== PHASE.SEEK) || (this.phase !== PHASE.HIDE && this.phase !== PHASE.SEEK)) return null;
    const p = this.p, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); let best = null, bs = 9;
    for (const s of this.level.spots) {
      if (Math.abs(s.y - p.y) > 1.3) continue; const d = Math.min(Math.hypot(s.ox - p.x, s.oz - p.z), Math.hypot(s.x - p.x, s.z - p.z)); if (d > 1.7) continue;
      const dx = s.x - p.x, dz = s.z - p.z, l = Math.hypot(dx, dz) || 1, c = (dx * fx + dz * fz) / l; if (c < 0.15 && d > 0.5) continue; const k = d - c * 0.9; if (k < bs) { bs = k; best = s; }
    }
    return best;
  }
  /** Seeker only: is somebody close enough to tag? */
  reach() { if (this.role !== 'seek') return null; const p = this.p, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); for (const a of this.actors.values()) { if (!a.root.visible || a.info.role !== 'hide' || (a.flags & F.box && a.speed < 0.3)) continue; const dx = a.pos.x - p.x, dz = a.pos.z - p.z, d = Math.hypot(dx, dz); if (d < TAG.range + 0.1 && Math.abs(a.pos.y - p.y) < 1.6 && (d < 0.5 || (dx * fx + dz * fz) / d > 0.4)) return a; } return null; }

  mark(id, secs) { const old = this.marks.get(id); if (old) old.life = 0; const s = this.level.spots[id]; const b = this.sprite(this.crossTex(), '#f3f1ea', 0.5, s.x + Math.sin(s.yaw) * 0.5, s.y + 1.25, s.z + Math.cos(s.yaw) * 0.5, { life: secs }); this.marks.set(id, b); }
  pings(at) { for (const [x, y, z] of at) { sound.ping({ x, y, z }); for (let i = 0; i < 3; i++) { const b = this.sprite(this.circleTex(), '#ffc21a', 0.7 + i * 0.5, x, y, z, { through: true, life: 2.6, grow: 0.5 }); b.t = -i * 0.18; } } }
  pebble(pts) { const m = new THREE.Mesh((this._peb ??= new THREE.DodecahedronGeometry(0.035, 0)), (this._pebm ??= probeLit(new THREE.MeshStandardMaterial({ color: '#a59c8c', roughness: 0.9 })))); this.scene.add(m); this.bits.push({ s: m, t: 0, life: pts.length * 0.04 + 6, pts }); }

  /** Leaves someone standing there, looking sorry for themselves, for a moment after they are found. */
  caught(m) { const a = this.actors.get(m.id); if (!a) return; if (m.ducks) { a.ducks = 0; a.stack?.splice(0).forEach((d) => d.remove()); this.burst('duck', ['#ffffff'], m.ducks * 2, m.x, m.y + 1.5, m.z, { speed: 1.8, size: 0.34, life: 1.1, up: 3.4, fall: 7 }); } this.burst('star', ['#ffd21f', '#ff8a3c', '#ffffff'], 12, m.x, m.y + 1, m.z, { speed: 2.6, size: 0.24, life: 0.8, up: 2.6, fall: 4 }); a.avatar?.pop(); a.pos.set(m.x, m.y, m.z); if (m.spot != null) { const s = this.level.spots[m.spot]; a.pos.set(s.ox, s.y, s.oz); a.pos.y = Math.max(m.y, this.level.ground(s.ox, s.oz, s.y + 0.4)); if (a.avatar) a.avatar.object.rotation.y = s.yaw; } a.ghost = 1.9; a.toss = 0; }

  /** Time is up: show where a survivor was all along. The camera finds itself a clear view of them. */
  reveal(m) {
    if (this.star) { this.star.ghost = 0.01; this.star = null; } this.shot = null; const a = m && this.actors.get(m.id); if (!a || !this.level) return false;
    const L = this.level, s = m.spot == null ? null : L.spots[m.spot], x = s ? s.ox : m.x, z = s ? s.oz : m.z, y = Math.max(s ? s.y : m.y, L.ground(x, z, (s ? s.y : m.y) + 0.4)), yaw = s ? s.yaw : m.yaw; a.pos.set(x, y, z); a.ghost = 9; a.glad = true; a.blob && (a.blob.visible = true); if (a.avatar) { a.avatar.object.visible = true; a.avatar.object.rotation.y = yaw; a.avatar.gesture('cheer', 2.6); }
    let best = null; for (let i = -4; i <= 4; i++) { const t = yaw + i * 0.24, d = Math.min(3.1, L.ray(x, y + 1.25, z, Math.sin(t), 0.08, Math.cos(t), 3.4) - 0.3), v = d - Math.abs(i) * 0.09 - (i === 0 ? 0.12 : 0); if (!best || v > best.v) best = { v, d: Math.max(0.6, d), t }; }
    this.star = a; this.shot = { x, y, z, ...best, at: this.time }; if (m.spot != null) this.world.openSpot(m.spot); this.confetti(x, y, z); return true;
  }

  // ---- every frame ----
  frame(dt) {
    if (!this.world) return; if (this.stale) { this.stale = false; this.resize(); } // resizing clears the picture, so only do it right before drawing
    this.r.info.reset(); dt = Math.min(dt, 0.1); this.time = (this.time ?? 0) + dt; if (this.show?.place) { this.show.update(dt); this.post.render(this.time); return this.pace(dt); } const T = performance.now() / 1000 + (this.offset ?? 0) - DELAY;
    const playing = this.mode === 'play'; if (playing) this.control(dt);
    for (const [id, a] of this.actors) if (id !== this.me || this.star === a) a.update(dt, T);
    if (playing) { this.self(dt); this.view(dt); } else this.stage?.(dt);
    this.lamps(dt); this.things(dt); this.paddle(dt); this.juggle(dt); this.world.trodden(this.feet()); this.world.update(dt, playing ? this.focus ?? this.cam.position : this.cam.position);
    const e = this.cam.position; sound.listen(e, this.mode === 'play' ? this.yaw : 0, 0); this.post.render(this.time); this.pace(dt);
  }
  /** Everyone near enough for the grass to notice. */
  feet() { const c = this.focus ?? this.cam.position, out = (this._feet ??= []); out.length = 0; for (const a of this.actors.values()) if (a.root.visible && !a.sheet && Math.abs(a.pos.x - c.x) + Math.abs(a.pos.z - c.z) < 16) out.push([a.pos.x, a.pos.z, a.flags & F.air ? 0.3 : 0.62]); if (this.role === 'seek' && this.phase === PHASE.SEEK) out.push([this.p.x, this.p.z, 0.62]); for (const t of this.toys?.values() ?? []) out.push([t.b.x, t.b.z, BALL[t.b.kind].r + 0.14]); return out; }
  /** Jump, a moment early or not. */
  leap() { this.wantJump = this.time + 0.16; }
  pace(dt) { // drop resolution before dropping frames
    if (document.hidden || dt > 0.09) return; this.fps += (1 / Math.max(dt, 0.001) - this.fps) * 0.04; this.hold = (this.hold ?? 3) - dt; if (this.hold > 0) return;
    const s = this.scale; if (this.fps < 42 && s > 0.55) this.scale = Math.max(0.55, s - 0.12); else if (this.fps > 57 && s < 1) this.scale = Math.min(1, s + 0.06); if (s !== this.scale) { this.stale = true; this.hold = 2.5; } else this.hold = 1;
  }
  things(dt) {
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i]; b.t += dt; if (b.t > b.life) { b.s.removeFromParent(); if (b.s.isSprite) b.s.material.dispose(); b.done?.(); this.bits.splice(i, 1); continue; }
      if (b.fn) { b.fn(b.t); continue; }
      if (b.pts) { const k = Math.min(b.pts.length - 1.001, b.t / 0.04), n = k | 0, a = b.pts[n], c = b.pts[n + 1]; b.s.position.set(a[0] + (c[0] - a[0]) * (k - n), a[1] + (c[1] - a[1]) * (k - n), a[2] + (c[2] - a[2]) * (k - n)); b.s.rotation.x += dt * 9; continue; }
      if (b.v) { b.v.y -= b.fall * dt; b.v.multiplyScalar(1 - Math.min(0.9, dt * 1.8)); b.s.position.addScaledVector(b.v, dt); b.s.material.rotation += b.spin * dt; const q = b.t / b.life; b.s.scale.setScalar(b.size * Math.min(1, q * 8) * (1 - q * q)); b.s.material.opacity = 1; continue; }
      if (b.over) { const a = b.over, q = b.t / 0.28, g = q < 1 ? 1 + 0.6 * Math.sin(q * Math.PI) - (1 - q) * (1 - q) : 1; b.s.position.set(a.pos.x, a.pos.y + (a.flags & F.crouch ? 1.45 : 1.95) + Math.sin(this.time * 22) * 0.012, a.pos.z); b.s.scale.setScalar(b.size * Math.max(0.05, g)); b.s.visible = a.root.visible; b.s.material.opacity = Math.min(1, (b.life - b.t) * 6); continue; }
      const k = Math.max(0, b.t) / b.life; b.s.visible = b.t >= 0; if (b.grow) b.s.scale.setScalar(b.size * (1 + k * b.grow)); b.s.material.opacity = Math.min(1, (1 - k) * (b.grow ? 1.4 : 5)) * 0.9;
    }
    if (this.home) this.home.material.opacity = damp(this.home.material.opacity, this.mode !== 'play' ? 0 : this.baseOpen ? 0.8 + 0.2 * Math.sin(this.time * 4) : 0.24, 4, dt), this.home.material.color.set(this.baseOpen ? '#ffc21a' : '#ffffff');
  }
  lamps(dt) {
    if (!this.torches?.length) return; const want = [];
    if (this.mode === 'play' && this.torch && this.spot == null && (this.role === 'seek' ? this.phase === PHASE.SEEK : this.role === 'hide')) { const d = this.cam.getWorldDirection(V()), c = this.cam.position; let near = this.level.ray(c.x, c.y, c.z, d.x, d.y, d.z, 6); const prey = this.reach(); if (prey) near = Math.min(near, prey.pos.distanceTo(c)); this.beam = damp(this.beam ?? 24, 24 * clamp(near / 4.5, 0.16, 1), 9, dt); want.push([c, d, this.beam, this.first ? 0 : 0.5]); }
    const o = [...this.actors.values()].filter((a) => a.info.id !== this.me && a.root.visible && a.flags & F.torch && !(a.flags & F.count)).sort((a, b) => a.pos.distanceToSquared(this.cam.position) - b.pos.distanceToSquared(this.cam.position));
    for (const a of o) { const c = Math.cos(a.pitch); want.push([V(a.pos.x + Math.sin(a.yaw) * 0.35, a.pos.y + 1.3, a.pos.z + Math.cos(a.yaw) * 0.35), V(Math.sin(a.yaw) * c, Math.sin(a.pitch) - 0.08, Math.cos(a.yaw) * c), 26, 0, true]); }
    this.torches.forEach((s, i) => { const w = want[i]; const c = s.userData.cone; c.visible = !!w?.[4]; if (!w) { s.intensity = 0; return; } if (w[4]) { c.position.copy(w[0]); c.quaternion.setFromUnitVectors(DOWN, w[1].clone().normalize()); } s.intensity = w[2]; s.position.copy(w[0]).addScaledVector(w[1], w[3]); s.target.position.copy(s.position).add(w[1]); s.target.updateMatrixWorld(); });
  }

  control(dt) {
    const [lx, ly] = this.input.look(); this.yaw -= lx; this.pitch = clamp(this.pitch - ly, -1.35, 1.3); const p = this.p, free = (this.role === 'hide' && (this.phase === PHASE.HIDE || this.phase === PHASE.SEEK)) || (this.role === 'seek' && this.phase === PHASE.SEEK);
    if (this.spot != null) { const s = this.level.spots[this.spot]; this.yaw = s.yaw + clamp(angle(s.yaw, this.yaw), -1.15, 1.15); this.pitch = clamp(this.pitch, -0.55, 0.5); const m = this.input.move(); if (m.y > 0.6 && this.time - (this.inAt ?? 0) > 1.2) { /* stay put: leaving is a decision, not a nudge */ } return; }
    this.inAt = this.time; if (this.haunt && this.level) this.fly(dt); if (!free || !this.level) return;
    const m = this.input.move(), S = SPEED[this.role], st = STAMINA[this.role]; if (this.role !== 'hide') this.boxed = false; let crouch = this.crouched || this.boxed; if (m.run && this.boxed && (m.x || m.y)) this.boxed = false; if (m.run && crouch && this.level.free(p.x, p.y, p.z, STAND)) crouch = this.crouched = false; if (!crouch && !this.level.free(p.x, p.y, p.z, STAND - 0.05)) crouch = true;
    const moving = Math.hypot(m.x, m.y) > 0.05; let run = m.run && !crouch && moving && m.y > -0.2 && !this.winded; if (run) { this.run -= dt / st; if (this.run <= 0) { this.run = 0; this.winded = this.time + STAMINA.lock; run = false; } } else this.run = Math.min(1, this.run + dt * STAMINA.back); if (this.winded && this.time > this.winded) this.winded = 0;
    const v = (crouch ? S.crouch : run ? S.run : S.walk) * (this.time < (this.stun ?? 0) ? 0.3 : 1), s = Math.sin(this.yaw), c = Math.cos(this.yaw), tx = (s * m.y - c * m.x) * v, tz = (c * m.y + s * m.x) * v; const grip = p.air ? 2.6 : moving ? 12 : 9.5; this.vx = damp(this.vx ?? 0, tx, grip, dt); this.vz = damp(this.vz ?? 0, tz, grip, dt); if (Math.abs(this.vx) + Math.abs(this.vz) < 0.02 && !moving) this.vx = this.vz = 0;
    if ((this.wantJump ?? -1) > this.time && !p.air && !p.vy && !(this.time < (this.stun ?? 0))) { const tall = this.boxed ? CROUCH : STAND; if (this.level.free(p.x, p.y + 0.25, p.z, tall)) { if (!this.boxed) crouch = this.crouched = false; this.level.jump(p, this.boxed ? HOP : JUMP); this.wantJump = -1; sound.hop(null, this.boxed); } }
    p.fell = 0;
    const ox = p.x, oz = p.z; this.level.move(p, this.vx * dt, this.vz * dt, dt, crouch ? CROUCH : STAND); this.jostle(dt, crouch); if (p.fell > 2.5) { this.fell = p.fell; this.dip = Math.min(1, p.fell / 6); sound.land(clamp(p.fell / 7, 0.2, 1)); this.thump(p, p.fell); buzzLand(this.input.touch, p.fell); } const d = Math.hypot(p.x - ox, p.z - oz); this.speed = d / Math.max(dt, 1e-4); if (d < 0.35 * Math.hypot(this.vx, this.vz) * dt) { this.vx *= 0.6; this.vz *= 0.6; }
    this.walked = (this.walked ?? 0) + d; const stride = run ? 1.25 : 0.82; if (!crouch && !p.air && this.walked > stride) { this.walked = 0; sound.step(this.map.step, run, { gain: this.role === 'seek' ? 0.55 : 0.5, where: {} }); }
    this.flags = (crouch ? F.crouch : 0) | (run ? F.run : 0) | (this.boxed ? F.box : this.torch ? F.torch : 0) | (p.air || p.vy < -1.5 ? F.air : 0); this.sentAt = (this.sentAt ?? 0) + dt;
    if (this.sentAt > 1 / 16) { const key = `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)},${this.yaw.toFixed(2)},${this.pitch.toFixed(1)},${this.flags}`; if (key !== this.sentKey || this.sentAt > 0.5) { this.sentAt = 0; this.sentKey = key; this.send({ t: 'mv', p: [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)], yaw: +(this.yaw % 6.28319).toFixed(3), pitch: +this.pitch.toFixed(2), f: this.flags }); } }
  }
  /** You cannot stand inside somebody on your own side. */
  jostle(dt, crouch) {
    const p = this.p; for (const a of this.actors.values()) {
      if (a.info.id === this.me || a.info.role !== this.role || !a.root.visible || a.ghost || a.flags & (F.box | F.ghost) || Math.abs(a.pos.y - p.y) > 1.2) continue; let x = p.x - a.pos.x, z = p.z - a.pos.z; const d = Math.hypot(x, z), near = 0.5; if (d >= near) continue; if (d < 1e-3) { x = 1; z = 0; } else { x /= d; z /= d; }
      const k = (near - d) * Math.min(1, dt * 9); this.level.move(p, x * k, z * k, 0, crouch ? CROUCH : STAND); if (this.speed > 3 && this.time - (a.bumped ?? -9) > 0.8) { a.bumped = this.time; a.avatar?.pop(); this.actors.get(this.me)?.avatar?.pop(); this.shake = Math.max(this.shake, 0.3); sound.play('cloth', { gain: 0.5 }); }
    }
  }
  /** Ghosts go where they look, through walls and floors. */
  fly(dt) {
    if (this.role !== 'out' && this.role !== 'safe') return; const m = this.input.move(), go = Math.hypot(m.x, m.y) > 0.05; if (this.following) { if (!go) return; this.following = false; this.sm = null; }
    const h = this.haunt, B = this.level.reach, v = this.time < this.riseAt ? 0 : GHOST.speed * (m.run ? 1.15 : 0.85), s = Math.sin(this.yaw), c = Math.cos(this.yaw), up = Math.abs(this.pitch) < 0.22 ? 0 : Math.sin(this.pitch) * 1.1; this.vx = damp(this.vx ?? 0, (s * m.y - c * m.x) * v, 5, dt); this.vz = damp(this.vz ?? 0, (c * m.y + s * m.x) * v, 5, dt); this.vy = damp(this.vy ?? 0, up * m.y * v, 5, dt);
    h.x = clamp(h.x + this.vx * dt, B[0], B[3]); h.y = clamp(h.y + this.vy * dt, B[1], B[4]); h.z = clamp(h.z + this.vz * dt, B[2], B[5]); this.speed = Math.hypot(this.vx, this.vz);
    this.sentAt = (this.sentAt ?? 0) + dt; if (this.sentAt > 1 / 12) { const key = `${h.x.toFixed(2)},${h.y.toFixed(2)},${h.z.toFixed(2)},${this.yaw.toFixed(1)}`; if (key !== this.sentKey || this.sentAt > 1) { this.sentAt = 0; this.sentKey = key; this.send({ t: 'gh', p: [+h.x.toFixed(2), +h.y.toFixed(2), +h.z.toFixed(2)], yaw: +(this.yaw % 6.28319).toFixed(2) }); } }
  }
  self(dt) {
    if (this.haunt && this.phase === PHASE.SEEK) { const a = this.actors.get(this.me); if (!a) return; a.root.visible = this.floating && this.time > this.riseAt - 0.4 && (this.camDist ?? 2) > 0.6; a.pos.set(this.haunt.x, this.haunt.y, this.haunt.z); a.yaw = this.yaw; a.speed = this.speed ?? 0; a.flags = F.ghost; a.pose(dt, null); return; }
    const a = this.actors.get(this.me); if (!a || this.star === a) return; const counting = this.role === 'seek' && this.phase !== PHASE.SEEK, alive = this.role === 'hide' || this.role === 'seek'; const show = alive && this.spot == null && (this.role === 'hide' || (counting && !this.peeking) || this.phase === PHASE.END) && (counting || (this.camDist ?? 2) > 0.5); a.root.visible = show; if (!show) return;
    a.pos.set(this.p.x, this.p.y, this.p.z); a.yaw = this.yaw; a.pitch = this.pitch; a.ducks = this.role === 'hide' ? this.carry ?? 0 : 0; a.flags = counting ? F.count : (this.flags ?? 0) | (this.held ? F.hold : 0); if (counting) a.yaw = this.level.base.yaw; a.speed = damp(a.speed, this.phase === PHASE.HIDE || this.phase === PHASE.SEEK ? this.speed ?? 0 : 0, 14, dt); const mv = Math.hypot(this.vx ?? 0, this.vz ?? 0) > 0.4 && a.speed > 0.3; a.pose(dt, mv ? Math.atan2(this.vx, this.vz) : null);
  }
  /** Who a spectator is following. */
  target() {
    const live = [...this.actors.values()].filter((a) => a.info.id !== this.me && (a.info.role === 'hide' || a.info.role === 'seek') && a.buf.length); let t = live.find((a) => a.info.id === this.watching); if (!t && live.length) { t = live.find((a) => a.info.role === 'hide') ?? live[0]; this.watching = t.info.id; } return t;
  }
  nextTarget() { if (this.haunt) { if (!this.following) { this.following = true; this.sm = null; this.target(); return; } } const l = [...this.actors.values()].filter((a) => a.info.id !== this.me && (a.info.role === 'hide' || a.info.role === 'seek') && a.buf.length); if (!l.length) return; const i = l.findIndex((a) => a.info.id === this.watching); this.watching = l[(i + 1) % l.length].info.id; this.sm = null; }

  behind(dt, x, y, z, crouch, back, side) { // over-the-shoulder camera that never goes through a wall
    const h = crouch ? 1.02 : 1.42; this.camH = damp(this.camH ?? h, h, 12, dt); this.sm ??= V(x, y, z); this.sm.x = x; this.sm.z = z; this.sm.y = damp(this.sm.y, y, 18, dt); const L = this.level, cp = Math.cos(this.pitch), f = V(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp), r = V(-Math.cos(this.yaw), 0, Math.sin(this.yaw)), py = this.sm.y + this.camH;
    const sr = L.ray(x, py, z, r.x, 0, r.z, side + 0.2) - 0.2, sd = clamp(sr, 0, side), ax = x + r.x * sd, az = z + r.z * sd; const want = Math.max(0.12, L.ray(ax, py, az, -f.x, -f.y, -f.z, back + 0.25) - 0.25); this.camDist = want < (this.camDist ?? back) ? want : damp(this.camDist ?? back, want, 6, dt);
    const tight = clamp(1 - this.camDist / 1.5, 0, 1), rise = tight * Math.max(0, Math.min(0.62, L.ray(ax, py, az, 0, 1, 0, 0.8) - 0.18)); // squeezed against a wall: look over the top of the head instead of into the hair
    this.cam.position.set(ax - f.x * this.camDist, py - f.y * this.camDist + rise, az - f.z * this.camDist);
  }
  view(dt) {
    const c = this.cam, p = this.p; let fov = this.portrait ? 78 : 68; this.first = false; this.focus = c.position; const seekerLive = this.role === 'seek' && this.phase === PHASE.SEEK;
    if (this.shot && this.phase === PHASE.END) { const o = this.shot, k = this.time - o.at, d = o.d * (1 - 0.05 * Math.min(k, 3)), t = o.t + Math.sin(k * 0.4) * 0.05; c.position.set(o.x + Math.sin(t) * d, o.y + 1.4, o.z + Math.cos(t) * d); c.lookAt(o.x, o.y + 0.98, o.z); fov = this.portrait ? 66 : 50; c.fov = fov; c.updateProjectionMatrix(); this.sm = null; }
    else if (this.phase === PHASE.END || this.role === 'out' || this.role === 'safe' || this.role === 'wait' || !this.role) {
      const a = this.floating ? null : this.target(), h = this.floating && this.haunt; if (h) { this.behind(dt, h.x, h.y - 0.05, h.z, false, this.portrait ? 3.1 : 2.8, 0); this.focus = V(h.x, h.y, h.z); } else if (a) { const s = a.spot >= 0 ? this.level.spots[a.spot] : null, q = s ?? a.pos; if (s && !this.sm) this.yaw = s.yaw + Math.PI; this.behind(dt, s ? s.x + Math.sin(s.yaw) * 0.5 : q.x, q.y, s ? s.z + Math.cos(s.yaw) * 0.5 : q.z, a.flags & F.crouch, 2.7, 0.25); } else { const b = this.level?.base; if (b) { this.yaw += dt * 0.1; this.behind(dt, b.x, b.y, b.z, false, 3, 0); } }
      c.rotation.set(this.pitch, this.yaw + Math.PI, 0, 'YXZ');
    } else if (this.spot != null) { const s = this.level.spots[this.spot]; c.position.set(s.ex, s.ey + Math.sin(this.time * (this.held ? 0.6 : 1.7)) * (this.held ? 0.002 : 0.008), s.ez); c.rotation.set(this.pitch, this.yaw + Math.PI, 0, 'YXZ'); fov = this.portrait ? 74 : 62; this.sm = null; }
    else if (this.peeking) { c.position.set(p.x, p.y + EYE, p.z); c.rotation.set(this.pitch, this.yaw + Math.PI, 0, 'YXZ'); this.first = true; }
    else if (seekerLive) {
      const crouch = this.flags & F.crouch, h = crouch ? EYE_CROUCH : EYE; this.eyeH = damp(this.eyeH ?? h, h, 12, dt); this.eyeY = damp(this.eyeY ?? p.y, p.y, 20, dt); if (Math.abs(this.eyeY - p.y) > 1) this.eyeY = p.y; const bob = Math.min(1, (this.speed ?? 0) / 4); this.phaseB = (this.phaseB ?? 0) + dt * (this.speed ?? 0) * 2.25;
      c.position.set(p.x + Math.cos(this.yaw) * Math.sin(this.phaseB) * 0.022 * bob, this.eyeY + this.eyeH + Math.abs(Math.cos(this.phaseB)) * 0.035 * bob, p.z - Math.sin(this.yaw) * Math.sin(this.phaseB) * 0.022 * bob); this.lunge = Math.max(0, (this.lunge ?? 0) - dt * 4); const l = Math.sin(this.lunge * Math.PI) * 0.16; c.position.x += Math.sin(this.yaw) * l; c.position.z += Math.cos(this.yaw) * l; c.rotation.set(this.pitch - l * 0.35, this.yaw + Math.PI, 0, 'YXZ'); this.first = true; fov += this.flags & F.run && this.speed > 4 ? 6 : 0;
    } else if (this.role === 'seek') { const b = this.level.base, L = this.level, y = p.y + 1.35, room = (a) => Math.max(0.5, L.ray(p.x, y, p.z, Math.sin(a), 0.05, Math.cos(a), 2.6) - 0.3); const at = `${this.map.id}${p.x}${p.z}`; if (this.countAt !== at) { this.countAt = at; this.countYaw = [0.7, -0.7, 1.05, -1.05, 1.5, -1.5, 2.2, -2.2].map((o) => [b.yaw + o, Math.min(room(b.yaw + o - 0.15), room(b.yaw + o + 0.15)) - Math.abs(o) * 0.25]).sort((m, n) => n[1] - m[1])[0][0]; } const a = this.countYaw + Math.sin(this.time * 0.3) * 0.13, d = room(a); c.position.set(p.x + Math.sin(a) * d, y + 0.12, p.z + Math.cos(a) * d); c.lookAt(p.x, p.y + 1.24, p.z); fov = 52; }
    else { const crouch = this.flags & F.crouch; this.behind(dt, p.x, p.y, p.z, crouch, this.portrait ? 2.9 : 2.5, this.portrait ? 0.3 : 0.5); c.rotation.set(this.pitch, this.yaw + Math.PI, 0, 'YXZ'); this.focus = V(p.x, p.y, p.z); fov += this.flags & F.run && this.speed > 4 ? 5 : 0; }
    if (this.dip > 0) { this.dip = Math.max(0, this.dip - dt * 4.2); c.position.y -= Math.sin(this.dip * Math.PI) * 0.09; }
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 2.2); const k = this.shake * this.shake * 0.05; c.rotation.z += Math.sin(this.time * 47) * k; c.rotation.x += Math.sin(this.time * 39) * k; }
    const f2 = damp(c.fov, fov, 9, dt); if (Math.abs(f2 - c.fov) > 0.01) { c.fov = f2; c.updateProjectionMatrix(); }
  }
  /** Direction of a world position relative to where you look: 0 ahead, positive to the right. */
  bearing(x, z) { const e = this.cam.position; return -angle(this.yaw, Math.atan2(x - e.x, z - e.z)); }
}

