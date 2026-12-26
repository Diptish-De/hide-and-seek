// The silly things: disguises with feet, "!" over heads, puffs of dust, stars and confetti.
import * as THREE from 'three';

const INK = '#231a26', made = new Map();
/** A small drawing used as a sprite: white where it takes the sprite's colour, with an ink line. */
export function drawing(name) {
  if (made.has(name)) return made.get(name);
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.lineJoin = x.lineCap = 'round'; x.strokeStyle = INK; x.fillStyle = '#fff'; x.lineWidth = 9; x.beginPath();
  if (name === 'puff') { for (const [a, b, r] of [[42, 74, 24], [66, 54, 28], [88, 76, 22], [64, 84, 24]]) { x.moveTo(a + r, b); x.arc(a, b, r, 0, 7); } x.stroke(); x.fill(); }
  else if (name === 'star') { for (let i = 0; i < 10; i++) { const a = (i / 5) * Math.PI - Math.PI / 2, r = i % 2 ? 24 : 54; x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } x.closePath(); x.stroke(); x.fill(); }
  else if (name === 'paper') { x.rect(34, 44, 60, 40); x.fill(); }
  else if (name === 'heart') { x.moveTo(64, 108); x.bezierCurveTo(4, 66, 22, 14, 64, 42); x.bezierCurveTo(106, 14, 124, 66, 64, 108); x.stroke(); x.fill(); }
  else { x.font = '900 118px "Bricolage Grotesque Variable", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 22; x.strokeText(name, 64, 68); x.fillText(name, 64, 68); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; made.set(name, t); return t;
}
export const PARTY = ['#ff4b5c', '#ffc928', '#34b7f1', '#5fd068', '#b26bff', '#ff8a3c'];

/** Something to hide under: a box, bin, bush, barrel or vase, with a pair of eyes that can look out of it. */
export class Disguise {
  constructor(world, eyes = true) {
    this.root = new THREE.Group(); this.body = world.disguise(); this.root.add(this.body); this.t = Math.random() * 9; this.up = 0; this.squash = 0;
    if (!eyes) return; const b = new THREE.Box3().setFromObject(this.body), h = b.max.y, d = b.max.z;
    const disc = new THREE.CircleGeometry(1, 20), m = (color) => new THREE.MeshBasicMaterial({ color }); this.eyes = new THREE.Group(); this.pupils = [];
    const slot = new THREE.Mesh(disc, m('#1a1220')); slot.scale.set(0.2, 0.1, 1); this.eyes.add(slot);
    for (const u of [-1, 1]) { const w = new THREE.Mesh(disc, m('#ffffff')), p = new THREE.Mesh(disc, m('#1a1220')); w.scale.set(0.058, 0.066, 1); w.position.set(u * 0.075, 0, 0.006); p.scale.setScalar(0.026); p.position.set(u * 0.075, 0, 0.012); this.eyes.add(w, p); this.pupils.push(p); }
    this.eyes.position.set(0, h * 0.6, d + 0.012); this.body.add(this.eyes);
  }
  /** moving 0..1; watching: whether the viewer may see eyes while it stands still */
  update(dt, moving, watching) {
    this.t += dt; this.up += ((moving > 0.1 ? 1 : 0) - this.up) * Math.min(1, dt * 14); this.squash = Math.max(0, this.squash - dt * 2.4); const k = this.up, s = Math.sin(this.t * 13), j = 1 - Math.sin(this.squash * 15) * this.squash * 0.28;
    this.body.position.y = k * (0.2 + Math.abs(s) * 0.05); this.body.rotation.z = k * s * 0.09; this.body.scale.set(1 / Math.sqrt(j), j, 1 / Math.sqrt(j));
    if (!this.eyes) return; const blink = this.t % 3.1 < 0.13; this.eyes.visible = !blink && (watching || k > 0.4); const lx = Math.sin(this.t * 0.9) > 0.2 ? 0.02 : Math.sin(this.t * 0.9) < -0.4 ? -0.022 : 0; this.pupils.forEach((p, i) => { p.position.x = (i ? 1 : -1) * 0.075 + lx; });
  }
  remove() { this.root.removeFromParent(); }
}

/** Someone who has been found: a bedsheet with a face. */
export class Sheet {
  constructor(tint = '#ffffff') {
    const RINGS = 16, SEG = 42, pos = [], idx = [];
    for (let j = 0; j <= RINGS; j++) for (let i = 0; i < SEG; i++) {
      const t = j / RINGS, a = (i / SEG) * Math.PI * 2, dome = t < 0.34 ? Math.sin((t / 0.34) * Math.PI / 2) : 1, low = Math.max(0, (t - 0.34) / 0.66), wave = Math.cos(a * 7), r = 0.33 * dome * (1 + low * 0.24) + wave * low * low * 0.036;
      const y = t < 0.34 ? 1.02 + 0.33 * Math.cos((t / 0.34) * Math.PI / 2) : 1.02 - low * 0.84 + (j === RINGS ? wave * 0.055 : 0); pos.push(Math.sin(a) * r, y, Math.cos(a) * r);
      if (j < RINGS) { const n = (i + 1) % SEG, p = j * SEG + i, q = j * SEG + n; idx.push(p, p + SEG, q, q, p + SEG, q + SEG); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const skin = new THREE.MeshStandardMaterial({ color: tint, roughness: 1, emissive: tint, emissiveIntensity: 0.32, side: THREE.DoubleSide }), black = new THREE.MeshBasicMaterial({ color: INK }), pink = new THREE.MeshBasicMaterial({ color: '#ff9db0' }), ball = new THREE.SphereGeometry(1, 18, 12);
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); this.t = Math.random() * 9; this.squash = 0; this.own = [g, skin, black, pink, ball];
    const line = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })); line.scale.set(1.05, 1.015, 1.05); this.own.push(line.material); this.body.add(new THREE.Mesh(g, skin), line);
    const part = (m, x, y, z, sx, sy, sz) => { const o = new THREE.Mesh(ball, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); this.body.add(o); return o; };
    this.eyes = [-1, 1].map((u) => part(black, u * 0.115, 1.06, 0.3, 0.05, 0.078, 0.03)); for (const u of [-1, 1]) { part(new THREE.MeshBasicMaterial({ color: '#ffffff' }), u * 0.115 + 0.014, 1.09, 0.328, 0.016, 0.02, 0.01); part(pink, u * 0.2, 0.95, 0.26, 0.042, 0.025, 0.02); }
    this.mouth = part(black, 0, 0.93, 0.33, 0.04, 0.03, 0.03); this.arms = [-1, 1].map((u) => part(skin, u * 0.37, 0.8, 0.1, 0.1, 0.085, 0.12));
  }
  /** Jump: arms up, mouth wide open. */
  boo() { this.squash = 1; }
  update(dt, speed = 0) {
    this.t += dt; this.squash = Math.max(0, this.squash - dt * 0.9); const k = Math.min(1, this.squash * 1.6), s = 1 + k * 0.22 + Math.sin(this.squash * 22) * this.squash * 0.08;
    this.body.position.y = 0.12 + Math.sin(this.t * 2.6) * 0.06; this.body.rotation.x = Math.min(0.42, speed * 0.075); this.body.rotation.z = Math.sin(this.t * 1.9) * 0.05; this.body.scale.set(0.82 / Math.sqrt(s), 0.82 * s, 0.82 / Math.sqrt(s));
    this.mouth.scale.set(0.04 + k * 0.055, 0.03 + k * 0.1, 0.03 + k * 0.05); this.mouth.position.y = 0.93 - k * 0.05; this.arms.forEach((a, i) => { a.position.y = 0.8 + k * 0.28 + Math.sin(this.t * 3 + i * 2) * 0.03; a.position.z = 0.1 + k * 0.2; }); const blink = this.t % 3.7 < 0.12 ? 0.1 : 1; this.eyes.forEach((e) => { e.scale.y = 0.078 * blink * (1 + k * 0.35); });
  }
  remove() { this.root.removeFromParent(); this.own.forEach((o) => o.dispose()); }
}
export const SHEETS = ['#ffffff', '#dff1ff', '#ffe6f0', '#e9e2ff', '#e2fbe6', '#fff4d2'];
