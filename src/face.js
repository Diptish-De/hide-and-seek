// Drawn faces. Each character has a small canvas stretched over the front of the head; it is redrawn only when the expression changes.
import * as THREE from 'three';
import { LOOKS } from '../shared/looks.js';

const S = 256, M = S / 0.4, INK = '#231a26'; // pixels per metre; the canvas covers 0.4 m

export class Face {
  constructor(id) {
    this.L = LOOKS[id]; const c = (this.c = document.createElement('canvas')); c.width = c.height = S; this.x = c.getContext('2d');
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.flipY = true; this.tex.anisotropy = 4; this.tex.generateMipmaps = true;
    this.mood = 'calm'; this.lx = this.ly = 0; this.blinkAt = 1 + Math.random() * 3; this.lookAt = 0; this.t = Math.random() * 9; this.key = ''; this.draw(1);
  }
  /** mood: calm, scared, happy, sad, puff, shock, sneaky */
  update(dt, mood = 'calm') {
    this.t += dt; const n = this.t; if (n > this.lookAt) { this.lookAt = n + 0.5 + Math.random() * (mood === 'scared' ? 0.5 : 2.4); const wild = mood === 'scared' ? 1 : 0.65; this.lx = (Math.random() * 2 - 1) * wild; this.ly = (Math.random() * 2 - 1) * wild * 0.5; if (Math.random() < 0.35) this.lx = this.ly = 0; }
    let open = 1; if (n > this.blinkAt) { const k = (n - this.blinkAt) / 0.16; if (k > 1) this.blinkAt = n + (mood === 'puff' ? 5 : 1.4 + Math.random() * 3.6); else open = Math.round(Math.abs(k * 2 - 1) * 3) / 3; }
    this.mood = mood; const shiver = mood === 'puff' || mood === 'scared' ? Math.round(n * 14) % 2 : 0, key = `${mood}|${open}|${this.lx.toFixed(1)}|${this.ly.toFixed(1)}|${shiver}`; if (key !== this.key) { this.key = key; this.draw(open, shiver); }
  }
  draw(open, shiver = 0) {
    const { x, L, mood } = this, P = (mx, my) => [S / 2 + mx * M, S / 2 - my * M], skin = new THREE.Color(L.skin), dark = `#${skin.clone().multiplyScalar(0.62).getHexString()}`; x.clearRect(0, 0, S, S); x.lineCap = x.lineJoin = 'round';
    const ell = (mx, my, rx, ry, fill, line = 0, rot = 0) => { x.beginPath(); x.ellipse(...P(mx, my), rx * M, ry * M, rot, 0, 7); if (fill) { x.fillStyle = fill; x.fill(); } if (line) { x.lineWidth = line * M; x.strokeStyle = INK; x.stroke(); } };
    const curve = (pts, w, color = INK) => { x.beginPath(); x.moveTo(...P(...pts[0])); x.quadraticCurveTo(...P(...pts[1]), ...P(...pts[2])); x.lineWidth = w * M; x.strokeStyle = color; x.stroke(); };
    // cheeks
    const puff = mood === 'puff'; for (const u of [-1, 1]) { x.globalAlpha = puff ? 0.75 : 0.34; ell(u * (puff ? 0.128 : 0.122), puff ? -0.072 : -0.058, puff ? 0.052 : 0.034, puff ? 0.046 : 0.023, puff ? '#ff4d4d' : '#ff6b6b'); x.globalAlpha = 1; if (puff) curve([[u * 0.092, -0.05], [u * 0.078, -0.082], [u * 0.094, -0.112]], 0.006, dark); }
    if (L.freckles) for (const u of [-1, 1]) for (const [a, b] of [[0.1, -0.034], [0.122, -0.042], [0.112, -0.056], [0.136, -0.03]]) ell(u * a, b, 0.0045, 0.004, '#c8794a');
    // eyes
    const big = { scared: 1.2, shock: 1.3, puff: 1.12, sneaky: 0.95 }[mood] ?? 1, rx = 0.05 * big, ry = 0.06 * big, shut = mood === 'happy' || mood === 'shut';
    for (const u of [-1, 1]) {
      const ex = u * 0.082 + (shiver ? 0.003 : 0), ey = 0.018;
      if (shut || open === 0) { if (shut) curve([[ex - 0.04, ey - 0.012], [ex, ey + 0.05], [ex + 0.04, ey - 0.012]], 0.013); else curve([[ex - 0.042, ey], [ex, ey - 0.026], [ex + 0.042, ey]], 0.011); } else {
        x.save(); x.beginPath(); x.ellipse(...P(ex, ey), rx * M, ry * M, 0, 0, 7); x.clip(); x.fillStyle = '#ffffff'; x.fillRect(0, 0, S, S);
        const pr = { scared: 0.015, shock: 0.012, puff: 0.022 }[mood] ?? 0.03, cross = puff ? -u * 0.014 : 0, px = ex + cross + this.lx * 0.017, py = ey + (puff ? 0.004 : this.ly * 0.017); ell(px, py, pr, pr * 1.18, INK); ell(px + pr * 0.35, py + pr * 0.45, pr * 0.34, pr * 0.34, '#ffffff');
        const lid = mood === 'sneaky' ? 0.45 : mood === 'sad' ? 0.3 : 0.06, down = 1 - (1 - lid) * open, [lx, ly] = P(ex, ey + ry); x.fillStyle = dark; x.save(); x.translate(lx, ly); x.rotate(mood === 'sad' ? u * 0.3 : mood === 'sneaky' ? -u * 0.2 : 0); x.fillRect(-rx * 1.4 * M, -0.03 * M, rx * 2.8 * M, (0.03 + down * ry * 2) * M); x.restore(); x.restore(); ell(ex, ey, rx, ry, null, 0.0075);
      }
      if (L.lash && !shut) for (const k of [0, 1, 2]) { const a = 0.5 + k * 0.34, cx = ex + u * Math.cos(a) * rx, cy = ey + Math.sin(a) * ry; curve([[cx, cy], [cx + u * 0.008, cy + 0.006], [cx + u * Math.cos(a) * 0.02, cy + Math.sin(a) * 0.02]], 0.007); }
      const lift = { scared: 0.026, shock: 0.034, happy: 0.014, puff: -0.004, sad: 0.008, sneaky: -0.014 }[mood] ?? 0.004, tilt = { scared: 0.02, sad: 0.024, puff: -0.02, sneaky: -0.02, shock: 0.008 }[mood] ?? -0.003, by = 0.096 + lift; // brows do most of the acting
      curve([[ex - u * 0.036, by + tilt], [ex, by + 0.012], [ex + u * 0.04, by - tilt]], 0.0125 * L.brow, L.do === 'tufts' || L.do === 'sides' ? '#f7f4ee' : L.hair === '#dcd7e6' ? '#a79fbd' : L.hair);
    }
    // mouth
    const my = -0.106, wob = shiver ? 0.004 : 0;
    if (mood === 'happy') { x.beginPath(); x.moveTo(...P(-0.055, my + 0.014)); x.quadraticCurveTo(...P(0, my + 0.006), ...P(0.055, my + 0.014)); x.quadraticCurveTo(...P(0.045, my - 0.05), ...P(0, my - 0.05)); x.quadraticCurveTo(...P(-0.045, my - 0.05), ...P(-0.055, my + 0.014)); x.fillStyle = '#7d1f35'; x.fill(); x.save(); x.clip(); ell(0, my - 0.05, 0.034, 0.024, '#ff7a8a'); x.fillStyle = '#fff'; x.fillRect(...P(-0.05, my + 0.02), 0.1 * M, 0.017 * M); x.restore(); x.lineWidth = 0.0075 * M; x.strokeStyle = INK; x.stroke(); }
    else if (mood === 'shock') ell(0, my - 0.01, 0.025, 0.036, '#7d1f35', 0.0075);
    else if (mood === 'scared') { x.beginPath(); x.moveTo(...P(-0.045, my)); for (let i = 1; i <= 6; i++) x.lineTo(...P(-0.045 + i * 0.015, my + (i % 2 ? 0.009 : -0.005) + wob)); x.lineWidth = 0.0095 * M; x.strokeStyle = INK; x.stroke(); }
    else if (puff) curve([[-0.014, my + wob], [0, my + 0.008], [0.014, my + wob]], 0.014);
    else if (mood === 'sad') curve([[-0.036, my - 0.016], [0, my + 0.02], [0.036, my - 0.016]], 0.0095);
    else if (mood === 'sneaky') curve([[-0.03, my - 0.002], [0.014, my - 0.016], [0.048, my + 0.016]], 0.0095);
    else curve([[-0.036, my + 0.006], [0, my - 0.026], [0.036, my + 0.006]], 0.0095);
    this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); }
}
