// Keyboard + mouse, or thumbs. Produces a movement vector, look deltas and named actions.
export const isTouch = () => matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');

const KEYS = { KeyE: 'use', Space: 'jump', KeyV: 'breath', KeyQ: 'signal', KeyG: 'throw', KeyF: 'torch', KeyC: 'crouch', KeyX: 'box', ControlLeft: 'crouch', KeyT: 'say', KeyR: 'emote', Tab: 'board', Escape: 'menu' };

export class Input {
  constructor(canvas, pad) {
    this.canvas = canvas; this.pad = pad; this.keys = new Set(); this.dx = 0; this.dy = 0; this.sens = Number(localStorage.getItem('hush.sens') ?? 1); this.on = () => {}; this.off = () => {}; this.active = false; this.touch = isTouch(); this.stick = { x: 0, y: 0, id: null };
    addEventListener('keydown', (e) => { if (!this.active || e.target.matches?.('input')) return; const a = KEYS[e.code]; if (a || /^(Key[WASD]|Arrow|Shift|Digit)/.test(e.code)) e.preventDefault(); if (e.repeat) return; this.keys.add(e.code); if (a) this.on(a); else if (/^Digit\d/.test(e.code)) this.on('digit', Number(e.code.slice(5))); });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); const a = KEYS[e.code]; if (a) this.off(a); });
    addEventListener('blur', () => { this.keys.clear(); this.off('breath'); this.off('jump'); this.off('board'); });
    canvas.addEventListener('mousedown', (e) => { if (!this.active || this.touch) return; if (!this.locked) return this.lock(); if (e.button === 0) this.on('primary'); if (e.button === 2) this.on('throw'); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('mousemove', (e) => { if (!this.locked || !this.active) return; if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; this.dx += e.movementX * 0.0022 * this.sens; this.dy += e.movementY * 0.0022 * this.sens; });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === canvas; if (was && !this.locked && this.active) this.on('unlocked'); });
    if (this.touch) this.thumbs();
  }
  get usable() { return this.touch || this.locked; }
  lock() { if (this.touch || this.locked) return; try { const p = this.canvas.requestPointerLock(); p?.catch?.(() => {}); } catch { /* needs a click first */ } }
  release() { if (this.locked) document.exitPointerLock(); this.keys.clear(); this.stick.x = this.stick.y = 0; }
  setSens(v) { this.sens = v; localStorage.setItem('hush.sens', v); }

  thumbs() {
    const knob = this.pad.querySelector('.stick'), nub = knob.querySelector('i'), R = 52; let look = null;
    const home = () => { knob.style.cssText = ''; nub.style.transform = ''; knob.classList.remove('live', 'run'); };
    const down = (e) => {
      if (!this.active || e.target.closest('button')) return; e.preventDefault();
      if (e.clientX < innerWidth * 0.45 && this.stick.id == null) { this.stick = { x: 0, y: 0, id: e.pointerId, ox: e.clientX, oy: e.clientY }; knob.style.left = `${e.clientX}px`; knob.style.top = `${e.clientY}px`; knob.style.bottom = 'auto'; knob.classList.add('live'); } else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY };
      this.pad.setPointerCapture?.(e.pointerId);
    };
    const move = (e) => {
      if (e.pointerId === this.stick.id) { let x = e.clientX - this.stick.ox, y = e.clientY - this.stick.oy; const d = Math.hypot(x, y), k = d > R ? R / d : 1; if (d > R * 1.6) { this.stick.ox += (x / d) * (d - R * 1.6); this.stick.oy += (y / d) * (d - R * 1.6); } x *= k; y *= k; nub.style.transform = `translate(${x}px,${y}px)`; const m = Math.min(1, d / R), dead = m < 0.14 ? 0 : 1; this.stick.x = (x / R) * dead; this.stick.y = (y / R) * dead; this.stick.run = d > R * 1.18; knob.classList.toggle('run', this.stick.run); } else if (look?.id === e.pointerId) { const s = 0.0052 * this.sens * (680 / Math.max(520, Math.min(innerWidth, innerHeight) + 180)); this.dx += (e.clientX - look.x) * s; this.dy += (e.clientY - look.y) * s * 0.85; look.x = e.clientX; look.y = e.clientY; }
    };
    const up = (e) => { if (e.pointerId === this.stick.id) { this.stick = { x: 0, y: 0, id: null, run: false }; home(); } else if (look?.id === e.pointerId) look = null; };
    this.pad.addEventListener('pointerdown', down); this.pad.addEventListener('pointermove', move); this.pad.addEventListener('pointerup', up); this.pad.addEventListener('pointercancel', up); this.pad.addEventListener('contextmenu', (e) => e.preventDefault());
    for (const b of this.pad.querySelectorAll('button[data-act]')) {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId); b.classList.add('down'); if (this.active) this.on(b.dataset.act); });
      const end = () => { if (!b.classList.contains('down')) return; b.classList.remove('down'); this.off(b.dataset.act); }; b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
    }
  }

  /** Movement: x right, y forward, both -1..1, plus whether to run. */
  move() {
    if (this.touch && this.stick.id != null) return { x: this.stick.x, y: -this.stick.y, run: !!this.stick.run };
    const k = this.keys, h = (...c) => c.some((x) => k.has(x)); let x = +h('KeyD', 'ArrowRight') - +h('KeyA', 'ArrowLeft'), y = +h('KeyW', 'ArrowUp') - +h('KeyS', 'ArrowDown'); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } return { x, y, run: h('ShiftLeft', 'ShiftRight') };
  }
  look() { const r = [this.dx, this.dy]; this.dx = this.dy = 0; return r; }
}
