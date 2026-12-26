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
  async extra() { this.counter?.dispose(); const id = CAST.filter((c) => c !== this.av)[(Math.random() * (CAST.length - 1)) | 0], a = await this.put(id); if (!this.on) return a.dispose(); this.counter = a; a.object.position.set(...VIEW.other); a.object.rotation.y = Math.PI; this.g.scene.add(a.object); }
  async show(av, dir) { this.av = av; const a = await this.put(av); if (!this.on || this.av !== av || !this.g.scene) return a.dispose(); this.mine?.dispose(); this.mine = a; a.object.position.set(...VIEW.me); a.object.rotation.y = VIEW.yaw; this.g.scene.add(a.object); this.turn = dir * 1.1; if (dir) a.gesture(['wave', 'clap', 'scratch', 'cheer'][(Math.random() * 4) | 0], 2.4); }
  refresh() { if (this.on) this.enter(this.av); }
  leave() { this.on = false; this.mine?.dispose(); this.counter?.dispose(); this.mine = this.counter = null; this.g.stage = null; }
  pose(dt) {
    this.t += dt; const c = this.g.cam, tall = this.g.portrait, w = Math.sin(this.t * 0.13) * 0.16; c.position.set(VIEW.cam[0] + w, VIEW.cam[1] + Math.sin(this.t * 0.21) * 0.03, VIEW.cam[2]); c.lookAt(VIEW.look[0] + w * 0.4 + (tall ? 0.35 : -0.55), VIEW.look[1] - (tall ? 0.78 : 0), VIEW.look[2]); const f = tall ? 62 : 42; if (c.fov !== f) { c.fov = f; c.updateProjectionMatrix(); }
    this.turn = (this.turn ?? 0) * Math.exp(-dt * 5); if (this.mine) { this.mine.object.rotation.y = VIEW.yaw + this.turn; this.mine.update(dt, {}); } this.counter?.update(dt, { pose: 'count' });
  }
  frame(dt) { if (this.g.stage) this.g.frame(dt); }
}
