// Sound. Footsteps, doors and knocks are recordings; breath, whistles, heartbeat and room tone are synthesised.
import { loadBin, loadJson } from './assets.js';

const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[(Math.random() * a.length) | 0];

class Sound {
  constructor() { this.volume = Number(localStorage.getItem('hush.vol') ?? 0.8); this.ctx = null; this.bank = {}; this.beat = 0; }

  /** Browsers only allow sound after a tap or key press. */
  async unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* newer iPhones: play even when the ring switch is off */ }
    const c = (this.ctx = new C({ latencyHint: 'interactive' }));
    this.master = c.createGain(); this.master.gain.value = this.volume; const lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8; this.master.connect(lim).connect(c.destination);
    this.wet = c.createConvolver(); this.wetGain = c.createGain(); this.wetGain.gain.value = 0.25; this.wet.connect(this.wetGain).connect(this.master); this.room(1.1, 0.25);
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.white = n;
    if (this.wantAmb) this.ambience(...this.wantAmb);
    try {
      const [meta, bin] = await Promise.all([loadJson('sfx.json'), loadBin('sfx.bin')]);
      for (const [k, l] of Object.entries(meta.index)) this.bank[k] = l.map(([o, len]) => { const s = new Int16Array(bin, o * 2, len), b = c.createBuffer(1, len, meta.rate), f = b.getChannelData(0); for (let i = 0; i < len; i++) f[i] = s[i] / 32768; return b; });
    } catch { /* the game is playable without recordings */ }
  }
  setVolume(v) { this.volume = v; localStorage.setItem('hush.vol', v); if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  room(len, wet) { if (!this.ctx) return; const c = this.ctx, b = c.createBuffer(2, c.sampleRate * len, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < d.length; i++) { const k = i / d.length; lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.4 * k); d[i] = lp * (1 - k) ** 3.2; } } this.wet.buffer = b; this.wetGain.gain.value = wet; }

  listen(p, yaw, pitch = 0) {
    if (!this.ctx) return; this.ear = p; const l = this.ctx.listener, t = this.ctx.currentTime + 0.03, fx = Math.sin(yaw) * Math.cos(pitch), fy = Math.sin(pitch), fz = Math.cos(yaw) * Math.cos(pitch);
    if (l.positionX) { for (const [k, v] of [['positionX', p.x], ['positionY', p.y], ['positionZ', p.z], ['forwardX', fx], ['forwardY', fy], ['forwardZ', fz], ['upX', 0], ['upY', 1], ['upZ', 0]]) l[k].linearRampToValueAtTime(v, t); } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(fx, fy, fz, 0, 1, 0); }
  }
  /** Where a sound goes: at a place in the world (muffled if behind a wall), or straight to the ears. */
  out(gain, at, muffle) {
    const c = this.ctx, g = c.createGain(); g.gain.value = gain; let tail = g;
    if (muffle) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 750; tail.connect(f); tail = f; }
    if (at) { const p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2.2; p.rolloffFactor = 1.1; if (p.positionX) { p.positionX.value = at.x; p.positionY.value = at.y + 0.5; p.positionZ.value = at.z; } else p.setPosition(at.x, at.y, at.z); tail.connect(p); tail = p; tail.connect(this.wet); }
    tail.connect(this.master); return g;
  }
  play(name, { gain = 1, at = null, muffle = 0, rate = 1, delay = 0 } = {}) {
    if (!this.ctx || !this.bank[name]?.length) return; const s = this.ctx.createBufferSource(); s.buffer = pick(this.bank[name]); s.playbackRate.value = rate * rnd(0.94, 1.06); s.connect(this.out(gain, at, muffle)); s.start(this.ctx.currentTime + delay);
  }
  hiss({ from = 900, to = from, q = 1.2, dur = 0.5, gain = 0.2, at = null, muffle = 0, attack = 0.3, delay = 0, type = 'bandpass' }) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(); s.buffer = this.white; s.loop = true; const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.linearRampToValueAtTime(to, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * attack); g.gain.linearRampToValueAtTime(0, t + dur); s.connect(f).connect(g).connect(this.out(1, at, muffle)); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  tone({ f = 440, to = f, dur = 0.3, gain = 0.2, type = 'sine', at = null, muffle = 0, attack = 0.01, delay = 0, vib = 0 }) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 6; lg.gain.value = vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur); }
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(g).connect(this.out(1, at, muffle)); o.start(t); o.stop(t + dur + 0.02);
  }

  // ---- the vocabulary of the game ----
  step(surface, run, o = {}) { const k = { wood: 'wood', carpet: 'carpet', grass: 'grass', marble: 'hard', hard: 'hard' }[surface] ?? 'hard'; this.play(k, { gain: (run ? 0.75 : 0.34) * (o.gain ?? 1), rate: (surface === 'marble' ? 1.18 : 1) * (run ? 1.06 : 0.96), ...o.where }); if (surface === 'marble' && run) this.play('click', { gain: 0.12 * (o.gain ?? 1), ...o.where }); }
  noise(kind, v, at, muffle, map) {
    const w = { at, muffle }, seekerGain = 1.25;
    switch (kind) {
      case 'walk': case 'run': return this.step(map.step, kind === 'run', { gain: seekerGain, where: w });
      case 'door': this.play(pick(['open', 'creak']), { gain: 0.6, ...w }); return this.play('close', { gain: 0.35, delay: 0.32, ...w });
      case 'search': this.play('latch', { gain: 0.55, ...w }); this.play('woodhit', { gain: 0.6, delay: 0.14, ...w }); return this.play('creak', { gain: 0.5, delay: 0.3, ...w });
      case 'breath': this.hiss({ from: 700, to: 1100, dur: 0.55, gain: 0.22, attack: 0.6, ...w }); return this.hiss({ from: 900, to: 450, dur: 0.7, gain: 0.17, attack: 0.2, delay: 0.62, ...w });
      case 'gasp': this.hiss({ from: 900, to: 2300, dur: 0.38, gain: 0.7, attack: 0.75, q: 1.6, ...w }); return this.hiss({ from: 1500, to: 500, dur: 0.7, gain: 0.4, attack: 0.15, delay: 0.42, ...w });
      case 'whistle': { const f = rnd(1250, 1500); this.tone({ f, to: f * 1.45, dur: 0.34, gain: 0.3, attack: 0.06, vib: 14, ...w }); this.tone({ f: f * 1.5, to: f * 0.9, dur: 0.6, gain: 0.3, attack: 0.05, delay: 0.36, vib: 18, ...w }); return this.hiss({ from: 2600, to: 3200, dur: 0.8, gain: 0.03, ...w }); }
      case 'quack': return this.quack(at, 1, muffle);
      case 'land': return this.land(v, at, muffle);
      case 'ball': return;
      case 'boo': return this.boo(at, 0.6, muffle);
      case 'pebble': this.play('stone', { gain: 0.8, rate: 1.5, ...w }); return this.play('click', { gain: 0.5, ...w });
      case 'swing': return this.hiss({ from: 500, to: 1800, dur: 0.22, gain: 0.3, attack: 0.4, ...w });
    }
  }
  found(me) { this.boing(); this.play('punch', { gain: 0.6 }); this.play('thud', { gain: 0.8, rate: 0.7 }); this.tone({ f: me ? 330 : 520, to: me ? 110 : 780, dur: me ? 0.9 : 0.4, gain: 0.16, type: 'triangle' }); }
  hop(at = null, box) { this.tone({ f: box ? 190 : 260, to: box ? 330 : 520, dur: 0.13, gain: 0.1, type: 'triangle', at }); this.hiss({ from: 700, to: 1500, dur: 0.12, gain: 0.07, at }); }
  land(v = 0.6, at = null, muffle = 0) { this.play('thud', { gain: 0.35 + 0.4 * v, rate: 1.15, at, muffle }); this.tone({ f: 190, to: 90, dur: 0.12, gain: 0.12, type: 'triangle', at, muffle }); }
  /** A ball hitting something, 0..1 hard. */
  bounce(kind, v, at = null) {
    const g = 0.12 + 0.5 * v; if (kind === 'bowl') { this.play('woodhit', { gain: g, rate: 0.55, at }); return this.hiss({ from: 160, to: 90, dur: 0.5, gain: g * 0.4, q: 2, at }); }
    const f = { beach: 170, kick: 250, foot: 130 }[kind] * (0.92 + Math.random() * 0.16); this.tone({ f: f * 1.5, to: f * 0.8, dur: kind === 'beach' ? 0.2 : 0.14, gain: g * 0.5, type: 'triangle', at, vib: kind === 'kick' ? 26 : 0 }); this.hiss({ from: kind === 'beach' ? 900 : 500, to: 220, dur: 0.07, gain: g * 0.6, at });
  }
  chalk(gain = 0.14) { this.hiss({ from: 3800, to: 2600, q: 0.8, dur: 0.16, gain, attack: 0.15 }); this.play('click', { gain: gain * 0.6, rate: 1.4 }); }
  pop(at = null) { this.tone({ f: 240, to: 720, dur: 0.12, gain: 0.22, type: 'triangle', at }); this.hiss({ from: 900, to: 300, dur: 0.12, gain: 0.12, at }); }
  boing(at = null) { this.tone({ f: 150, to: 420, dur: 0.16, gain: 0.25, type: 'triangle', at }); this.tone({ f: 420, to: 170, dur: 0.45, gain: 0.2, type: 'triangle', at, delay: 0.14, vib: 40 }); }
  eek(at = null) { this.tone({ f: 620, to: 1240, dur: 0.1, gain: 0.16, type: 'square', at }); this.tone({ f: 1240, to: 1180, dur: 0.22, gain: 0.12, type: 'square', at, delay: 0.09, vib: 30 }); }
  boo(at = null, gain = 1, muffle = 0) { const w = { at, muffle }; this.tone({ f: 210, to: 520, dur: 0.24, gain: 0.26 * gain, type: 'triangle', attack: 0.05, ...w }); this.tone({ f: 520, to: 190, dur: 0.95, gain: 0.24 * gain, type: 'triangle', attack: 0.04, delay: 0.2, vib: 34, ...w }); this.hiss({ from: 500, to: 1500, dur: 0.9, gain: 0.1 * gain, attack: 0.3, ...w }); }
  quack(at = null, gain = 1, muffle = 0) { const w = { at, muffle }; [[0, 1], [0.17, 0.92]].forEach(([d, k]) => { this.tone({ f: 330 * k, to: 245 * k, dur: 0.15, gain: 0.2 * gain, type: 'sawtooth', attack: 0.02, delay: d, ...w }); this.tone({ f: 1080 * k, to: 760 * k, dur: 0.13, gain: 0.09 * gain, type: 'square', attack: 0.015, delay: d, ...w }); this.hiss({ from: 1500, to: 900, q: 3, dur: 0.14, gain: 0.16 * gain, attack: 0.12, delay: d, ...w }); }); }
  giggle() { for (let i = 0; i < 4; i++) this.tone({ f: 700 - i * 45, to: 560 - i * 45, dur: 0.1, gain: 0.1, type: 'triangle', delay: i * 0.11 }); }
  tap() { this.play('woodhit', { gain: 0.2, rate: 1.7 }); }
  bell(n = 1) { for (let i = 0; i < n; i++) this.play('bell', { gain: 0.5, rate: 1.2, delay: i * 0.45 }); }
  /** A small brass fanfare and a cymbal for the winner. */
  tada() { [[0, 392], [0.13, 392], [0.26, 523]].forEach(([d, f], i) => [1, 1.26, 1.5].forEach((k) => this.tone({ f: f * k, dur: i === 2 ? 0.9 : 0.12, gain: 0.055, type: 'sawtooth', attack: 0.02, delay: d, vib: i === 2 ? 5 : 0 }))); this.hiss({ from: 7000, to: 5200, q: 0.5, dur: 1.1, gain: 0.1, attack: 0.02, delay: 0.26, type: 'highpass' }); }
  good() { [523, 659, 784].forEach((f, i) => this.tone({ f, dur: 0.5, gain: 0.1, type: 'triangle', delay: i * 0.09 })); }
  listenStart() { this.hiss({ from: 260, to: 2400, dur: 1.6, gain: 0.16, attack: 0.9, q: 4 }); }
  ping(at) { this.tone({ f: 980, to: 700, dur: 0.8, gain: 0.2, at }); }

  /** Heartbeat that speeds up as the seeker closes in. Call every frame. */
  heart(dt, near) {
    if (!this.ctx || near > 13) { this.beat = 0; return 0; } const k = 1 - near / 13, gap = 1.15 - 0.68 * k; this.beat += dt; this.pulse = Math.max(0, (this.pulse ?? 0) - dt * 3.2);
    if (this.beat > gap) { this.beat = 0; this.pulse = k; const g = 0.12 + 0.5 * k * k; this.tone({ f: 62, to: 38, dur: 0.16, gain: g }); this.tone({ f: 54, to: 34, dur: 0.2, gain: g * 0.7, delay: 0.17 }); } return this.pulse;
  }

  ambience(kind) {
    this.wantAmb = [kind]; if (!this.ctx) return; this.quiet(); const c = this.ctx, g = (this.amb = c.createGain()); g.gain.value = 0; g.gain.linearRampToValueAtTime(1, c.currentTime + 2.5); g.connect(this.master); this.ambNodes = [];
    const bed = (type, f, q, gain, wob = 0) => { const s = c.createBufferSource(); s.buffer = this.white; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const v = c.createGain(); v.gain.value = gain; s.connect(b).connect(v).connect(g); s.start(); this.ambNodes.push(s); if (wob) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = wob; lg.gain.value = gain * 0.6; l.connect(lg).connect(v.gain); l.start(); this.ambNodes.push(l); } };
    const hum = (f, gain) => { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f; const v = c.createGain(); v.gain.value = gain; o.connect(v).connect(g); o.start(); this.ambNodes.push(o); };
    const every = (lo, hi, fn) => { let id; const go = () => { id = setTimeout(() => { if (document.visibilityState === 'visible' && this.ctx.state === 'running') fn(); go(); }, rnd(lo, hi) * 1000); }; go(); (this.ambStop ??= []).push(() => clearTimeout(id)); };
    const far = () => { const a = Math.random() * 6.28, e = this.ear ?? { x: 0, y: 1, z: 0 }; return { x: e.x + Math.sin(a) * 9, y: e.y + 3, z: e.z + Math.cos(a) * 9 }; };
    if (kind === 'park') { this.room(0.5, 0.05); bed('lowpass', 420, 0.3, 0.05, 0.09); bed('bandpass', 2600, 0.6, 0.006, 0.17); every(2.5, 7, () => { const at = far(), f = rnd(2300, 3600), n = 2 + ((Math.random() * 4) | 0); for (let i = 0; i < n; i++) this.tone({ f: f * rnd(0.9, 1.15), to: f * rnd(0.8, 1.3), dur: 0.11, gain: 0.06, delay: i * rnd(0.12, 0.17), at }); }); every(14, 30, () => this.hiss({ from: 300, to: 700, dur: 3, gain: 0.05, type: 'lowpass' })); }
    else if (kind === 'depot') { this.room(2.4, 0.5); bed('lowpass', 160, 0.5, 0.09, 0.05); hum(50, 0.018); hum(100, 0.01); every(9, 22, () => this.play('metal', { gain: 0.22, rate: 0.55, at: far() })); }
    else if (kind === 'museum') { this.room(2.9, 0.55); bed('lowpass', 210, 0.4, 0.05, 0.06); every(1, 1.001, () => this.play('click', { gain: 0.018, rate: 1.9 })); every(12, 28, () => this.play('creak', { gain: 0.09, rate: 0.7, at: far() })); }
    else if (kind === 'school') { this.room(1.4, 0.32); bed('lowpass', 260, 0.4, 0.035, 0.07); hum(120, 0.005); every(10, 24, () => this.play('woodhit', { gain: 0.09, rate: 0.7, at: far() })); }
    else { this.room(0.7, 0.16); bed('lowpass', 300, 0.4, 0.035, 0.05); every(0.999, 1, () => this.play('click', { gain: 0.012, rate: 1.7 })); every(9, 22, () => this.play('creak', { gain: 0.08, rate: 0.8, at: far() })); }
  }
  quiet() { this.ambStop?.forEach((f) => f()); this.ambStop = []; this.ambNodes?.forEach((n) => { try { n.stop(this.ctx.currentTime + 0.5); } catch { /* already stopped */ } }); if (this.amb) { this.amb.gain.cancelScheduledValues(this.ctx.currentTime); this.amb.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15); } this.ambNodes = []; }
}
export const sound = new Sound();
document.addEventListener('visibilitychange', () => { if (sound.ctx) document.hidden ? sound.ctx.suspend() : sound.ctx.resume(); });
