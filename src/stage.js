// The front page: your character standing in the hall of Number Nine while somebody counts behind them.
import * as THREE from 'three';
import { Avatar } from './avatar.js';
import { probeLit } from './light.js';
import { CAST } from '../shared/rules.js';

export const VIEW = { cam: [7.3, 1.36, 10.35], look: [7.1, 0.98, 5], me: [7.62, 0, 8.05], yaw: -0.18, other: [7.3, 0, 1.15] };
export class Stage {
  constructor(game) { this.g = game; this.on = false; }
  async enter(av) {
    this.on = true; this.av = av; const g = this.g;
    try { await g.loadMap('house'); } catch (e) { console.warn('front page scene', e); return; } // the still picture stays up
    if (!this.on) return; this.t = 0; await Promise.all([this.extra(), this.show(av, 0)]); if (!this.on) return; g.stage = (dt) => this.pose(dt); document.querySelector('#still').classList.add('gone');
  }
  async put(id) { const a = await Avatar.create(id); a.materials.forEach((m) => probeLit(m)); const b = this.g.blob(); a.object.add(b); return a; }
  async extra(id = CAST.filter((c) => c !== this.av)[(Math.random() * (CAST.length - 1)) | 0]) { this.counter?.dispose(); const a = await this.put(id); if (!this.on) return a.dispose(); this.counter = a; a.object.position.set(...VIEW.other); a.object.rotation.y = Math.PI; this.g.scene.add(a.object); }
  async show(av, dir) { this.av = av; const a = await this.put(av); if (!this.on || this.av !== av || !this.g.scene) return a.dispose(); this.mine?.dispose(); this.mine = a; a.object.position.set(...VIEW.me); a.object.rotation.y = VIEW.yaw; this.g.scene.add(a.object); this.turn = dir * 1.1; if (dir) a.gesture(['wave', 'clap', 'scratch', 'cheer'][(Math.random() * 4) | 0], 2.4); }
  refresh() { if (this.on) this.enter(this.av); }
  leave() { this.on = false; this.mine?.dispose(); this.counter?.dispose(); this.mine = this.counter = null; this.g.stage = null; this.g.cam.clearViewOffset(); }
  pose(dt) {
    this.t += dt; if (this.g.portrait) this.beside(dt); else { if (this.g.cam.view?.enabled) this.g.cam.clearViewOffset();
    const c = this.g.cam, w = Math.sin(this.t * 0.13) * 0.16; c.position.set(VIEW.cam[0] + w, VIEW.cam[1] + Math.sin(this.t * 0.21) * 0.03, VIEW.cam[2]); c.lookAt(VIEW.look[0] + w * 0.4 - 0.55, VIEW.look[1], VIEW.look[2]); const f = 42; if (c.fov !== f) { c.fov = f; c.updateProjectionMatrix(); } }
    this.turn = (this.turn ?? 0) * Math.exp(-dt * 5); if (this.mine) { this.mine.object.rotation.y = VIEW.yaw + this.turn; this.mine.update(dt, {}); } this.counter?.update(dt, { pose: 'count' });
  }
  /** Upright screens: the face goes to the right of the name of the game, above the box where you type yours. */
  beside(dt) {
    const c = this.g.cam, w = innerWidth, h = innerHeight, sway = Math.sin(this.t * 0.13) * 0.1; this.wait = (this.wait ?? 0) - dt; if (this.wait <= 0 || this.size !== w * 1e4 + h) { this.wait = 0.5; this.size = w * 1e4 + h; this.floor = document.querySelector('.who').getBoundingClientRect().top || this.floor || h * 0.42; }
    const space = this.floor - 8, unit = Math.min(space / 0.9, w * 0.9, h * 0.42), low = 0.88 - (space / unit - 0.9) * 0.6; c.position.set(VIEW.cam[0] + sway, VIEW.cam[1], VIEW.cam[2]); c.lookAt(VIEW.me[0], 1.25, VIEW.me[2]);
    _p.set(VIEW.me[0], low, VIEW.me[2]); c.clearViewOffset(); c.fov = THREE.MathUtils.radToDeg(2 * Math.atan(h / (2 * unit * c.position.distanceTo(_p)))); c.updateProjectionMatrix(); c.updateMatrixWorld(); _p.project(c);
    c.setViewOffset(w, h, (_p.x * 0.5 + 0.5) * w - w * (w < 600 ? 0.74 : 0.66), (0.5 - _p.y * 0.5) * h - this.floor, w, h);
  }
  frame(dt) { if (this.g.stage) this.g.frame(dt); }
}
const _p = new THREE.Vector3();
