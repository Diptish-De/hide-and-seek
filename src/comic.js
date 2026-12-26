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
