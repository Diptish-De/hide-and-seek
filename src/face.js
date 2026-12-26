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
    // the light part of an animal's face
    if (L.plate === 'heart') { for (const u of [-1, 1]) ell(u * 0.06, 0.036, 0.074, 0.112, L.skin); ell(0, -0.082, 0.152, 0.1, L.skin); } else if (L.plate === 'muzzle') { ell(0, -0.095, 0.15, 0.085, L.skin); for (const u of [-1, 1]) ell(u * L.eye[2], L.eye[3], L.eye[0], L.eye[1], L.skin); } else if (L.plate === 'pale') { x.globalAlpha = 0.5; ell(0, -0.082, 0.115, 0.078, '#ffe7b8'); x.globalAlpha = 1; }
    if (L.tabby) for (const [a, b, h] of [[-0.05, 0.13, 0.05], [0, 0.125, 0.065], [0.05, 0.13, 0.05]]) curve([[a, b], [a * 1.15, b + h / 2], [a * 1.5, b + h]], 0.017, L.tabby);
    if (L.whisk) for (const u of [-1, 1]) for (const k of [-1, 0, 1]) curve([[u * 0.12, -0.062 + k * 0.013], [u * 0.155, -0.055 + k * 0.024], [u * 0.19, -0.056 + k * 0.036]], 0.0045);
    if (L.jaw) { for (const u of [-1, 1]) curve([[u * 0.074, -0.09], [u * 0.077, -0.125], [u * 0.07, -0.17]], 0.006, dark); if (L.joints) for (const u of [-1, 1]) { ell(u * 0.135, -0.075, 0.012, 0.012, L.joints, 0.004); ell(u * 0.13, 0.13, 0.012, 0.012, L.joints, 0.004); } }
    // cheeks
    const puff = mood === 'puff', rosy = L.blush ?? 1; if (rosy || puff) for (const u of [-1, 1]) { x.globalAlpha = puff ? (rosy ? 0.75 : 0.3) : 0.34 * rosy; ell(u * (puff ? 0.128 : 0.122), puff ? -0.072 : -0.058, puff ? 0.052 : 0.034, puff ? 0.046 : 0.023, !rosy ? '#8d8882' : puff ? '#ff4d4d' : '#ff6b6b'); x.globalAlpha = 1; if (puff) curve([[u * 0.092, -0.05], [u * 0.078, -0.082], [u * 0.094, -0.112]], 0.006, dark); }
    if (L.freckles) for (const u of [-1, 1]) for (const [a, b] of [[0.1, -0.034], [0.122, -0.042], [0.112, -0.056], [0.136, -0.03]]) ell(u * a, b, 0.0045, 0.004, '#c8794a');
    // eyes
    const big = { scared: 1.2, shock: 1.3, puff: 1.12, sneaky: 0.95 }[mood] ?? 1, [ex0, ey0, dx0, y0] = L.eye ?? (L.eyes === 'pie' ? [0.034, 0.064, 0.056, 0.03] : [0.05, 0.06, 0.082, 0.018]), pop = mood === 'scared' || mood === 'shock' || puff, rx = ex0 * (L.eyes === 'pie' ? (pop ? 0.82 : 1) : big), ry = ey0 * (L.eyes === 'pie' ? (pop ? 0.7 : 1) : big), shut = mood === 'happy' || mood === 'shut';
    for (const u of [-1, 1]) {
      const ex = u * dx0 + (shiver ? 0.003 : 0), ey = y0, squint = L.wink && u < 0 && mood !== 'shock';
      if (squint && !shut) { curve([[ex - 0.036, ey + 0.004], [ex, ey - 0.02], [ex + 0.036, ey + 0.006]], 0.0125); curve([[ex - 0.03, ey - 0.022], [ex, ey - 0.036], [ex + 0.026, ey - 0.022]], 0.006, dark); } else if (L.eyes === 'dot' && !pop && !shut && open !== 0) { const q = 0.0175; ell(ex + this.lx * 0.01, ey + this.ly * 0.01, q, q * 1.35 * open, INK); ell(ex + this.lx * 0.01 + 0.005, ey + this.ly * 0.01 + 0.008, 0.005, 0.005, '#ffffff'); }
      else if (L.eyes === 'pie' && !shut && open !== 0) { // the old way: a black oval with a slice of pie missing
        const lid = mood === 'sneaky' ? 0.62 : mood === 'sad' ? 0.75 : 1, px = ex + this.lx * 0.012, py = ey + this.ly * 0.012 - (1 - lid) * ry; ell(px, py, rx, ry * lid * open, INK); const a = Math.atan2(0.5 + this.ly, this.lx || 0.5), R = rx * 1.25; x.save(); x.beginPath(); x.ellipse(...P(px, py), (rx + 0.002) * M, (ry * lid * open + 0.002) * M, 0, 0, 7); x.clip(); x.beginPath(); x.moveTo(...P(px, py + ry * 0.1)); x.lineTo(...P(px + Math.cos(a - 0.36) * R * 2, py + ry * 0.1 + Math.sin(a - 0.36) * R * 2.4)); x.lineTo(...P(px + Math.cos(a + 0.36) * R * 2, py + ry * 0.1 + Math.sin(a + 0.36) * R * 2.4)); x.closePath(); x.fillStyle = L.skin; x.fill(); x.restore(); if (lid < 1) curve([[px - rx * 1.25, py + ry * lid + (mood === 'sad' ? -u : u) * 0.006], [px, py + ry * lid + 0.006], [px + rx * 1.25, py + ry * lid + (mood === 'sad' ? u : -u) * 0.006]], 0.009);
      } else if (shut || open === 0) { if (shut) curve([[ex - 0.04, ey - 0.012], [ex, ey + 0.05], [ex + 0.04, ey - 0.012]], 0.013); else curve([[ex - 0.042, ey], [ex, ey - 0.026], [ex + 0.042, ey]], 0.011); } else {
        x.save(); x.beginPath(); x.ellipse(...P(ex, ey), rx * M, ry * M, 0, 0, 7); x.clip(); x.fillStyle = L.iris ?? '#ffffff'; x.fillRect(0, 0, S, S);
        const pr = { scared: 0.015, shock: 0.012, puff: 0.022 }[mood] ?? 0.03, cross = puff ? -u * 0.014 : 0, px = ex + cross + this.lx * 0.017, py = ey + (puff ? 0.004 : this.ly * 0.017); ell(px, py, pr, pr * 1.18, INK); ell(px + pr * 0.35, py + pr * 0.45, pr * 0.34, pr * 0.34, '#ffffff');
        const lid = mood === 'sneaky' ? 0.45 : mood === 'sad' ? 0.3 : 0.06, down = 1 - (1 - lid) * open, [lx, ly] = P(ex, ey + ry); x.fillStyle = dark; x.save(); x.translate(lx, ly); x.rotate(mood === 'sad' ? u * 0.3 : mood === 'sneaky' ? -u * 0.2 : 0); x.fillRect(-rx * 1.4 * M, -0.03 * M, rx * 2.8 * M, (0.03 + down * ry * 2) * M); x.restore(); x.restore(); ell(ex, ey, rx, ry, null, 0.0075);
      }
      if (L.lash && !shut) for (const k of [0, 1, 2]) { const a = 0.5 + k * 0.34, cx = ex + u * Math.cos(a) * rx, cy = ey + Math.sin(a) * ry; curve([[cx, cy], [cx + u * 0.008, cy + 0.006], [cx + u * Math.cos(a) * 0.02 * L.lash, cy + Math.sin(a) * 0.02 * L.lash]], 0.007); }
      if (!L.brow) continue;
      const lift = { scared: 0.026, shock: 0.034, happy: 0.014, puff: -0.004, sad: 0.008, sneaky: -0.014 }[mood] ?? 0.004, tilt = { scared: 0.02, sad: 0.024, puff: -0.02, sneaky: -0.02, shock: 0.008 }[mood] ?? -0.003, by = y0 + 0.078 + lift; // brows do most of the acting
      curve([[ex - u * 0.036, by + tilt], [ex, by + 0.012], [ex + u * 0.04, by - tilt]], 0.0125 * L.brow, L.hair);
    }
    // mouth
    const my = -0.106, wob = shiver ? 0.004 : 0, wide = L.mouth ?? 1; x.save(); x.translate(S / 2, 0); x.scale(wide, 1); x.translate(-S / 2, 0);
    if (L.grin && !['shock', 'scared', 'puff', 'sad'].includes(mood)) { // the last part of him to vanish
      const line = () => { x.beginPath(); x.moveTo(...P(-0.135, my + 0.05)); x.quadraticCurveTo(...P(0, my - 0.035), ...P(0.135, my + 0.05)); x.quadraticCurveTo(...P(0.085, my - 0.082), ...P(0, my - 0.082)); x.quadraticCurveTo(...P(-0.085, my - 0.082), ...P(-0.135, my + 0.05)); }; line(); x.fillStyle = '#fffdf2'; x.fill(); x.save(); x.clip(); for (let i = -5; i <= 5; i++) curve([[i * 0.022, my + 0.05], [i * 0.021, my - 0.03], [i * 0.019, my - 0.09]], 0.005); curve([[-0.13, my + 0.012], [0, my - 0.075], [0.13, my + 0.012]], 0.005); x.restore(); line(); x.lineWidth = 0.009 * M; x.strokeStyle = INK; x.stroke(); }
    else if (L.lips && ['calm', 'sneaky', 'puff'].includes(mood)) { for (const u of [-1, 1]) ell(u * 0.011, my + 0.004, 0.0145, 0.0095, L.lips); ell(0, my - 0.006, 0.017, 0.0095, L.lips); curve([[-0.022, my + 0.001], [0, my - 0.004], [0.022, my + 0.001]], 0.004, '#5e1020'); }
    else     if (mood === 'happy') { x.beginPath(); x.moveTo(...P(-0.055, my + 0.014)); x.quadraticCurveTo(...P(0, my + 0.006), ...P(0.055, my + 0.014)); x.quadraticCurveTo(...P(0.045, my - 0.05), ...P(0, my - 0.05)); x.quadraticCurveTo(...P(-0.045, my - 0.05), ...P(-0.055, my + 0.014)); x.fillStyle = '#7d1f35'; x.fill(); x.save(); x.clip(); ell(0, my - 0.05, 0.034, 0.024, '#ff7a8a'); x.fillStyle = '#fff'; x.fillRect(...P(-0.05, my + 0.02), 0.1 * M, 0.017 * M); x.restore(); x.lineWidth = 0.0075 * M; x.strokeStyle = INK; x.stroke(); }
    else if (mood === 'shock') ell(0, my - 0.01, 0.025, 0.036, '#7d1f35', 0.0075);
    else if (mood === 'scared') { x.beginPath(); x.moveTo(...P(-0.045, my)); for (let i = 1; i <= 6; i++) x.lineTo(...P(-0.045 + i * 0.015, my + (i % 2 ? 0.009 : -0.005) + wob)); x.lineWidth = 0.0095 * M; x.strokeStyle = INK; x.stroke(); }
    else if (puff) curve([[-0.014, my + wob], [0, my + 0.008], [0.014, my + wob]], 0.014);
    else if (mood === 'sad') curve([[-0.036, my - 0.016], [0, my + 0.02], [0.036, my - 0.016]], 0.0095);
    else if (mood === 'sneaky') curve([[-0.03, my - 0.002], [0.014, my - 0.016], [0.048, my + 0.016]], 0.0095);
    else curve([[-0.036, my + 0.006], [0, my - 0.026], [0.036, my + 0.006]], 0.0095);
    x.restore(); this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); }
}
