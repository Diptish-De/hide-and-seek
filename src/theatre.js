// The end of a round: an old picture-house stage. Red curtain, painted sunburst, the best three on boxes and everybody else beside them.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Avatar } from './avatar.js';
import { cone } from './glow.js';
import { probe, probeLit } from './light.js';
import { rng } from '../shared/kit.js';

const AT = 900, FOOT = 56; // room under the characters for the footlights and a button // far outside any baked light, so the stage has its own
const lit = (o) => probeLit(new THREE.MeshStandardMaterial({ roughness: 0.85, ...o }));
const paint = (w, h, draw, repeat) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); } return t; };
const FONT = "'Bricolage Grotesque Variable', system-ui, sans-serif", GOLD = '#ffc928', INK = '#231a26';
const SPOTS = [{ x: 0, h: 0.78 }, { x: -1.02, h: 0.5 }, { x: 1.02, h: 0.3 }];

/** Heavy cloth: folds that are lighter on the crest, darker in the valley, and flare a little at the hem. */
function cloth(w, h, folds, deep, hi, lo) {
  const g = new THREE.PlaneGeometry(w, h, folds * 8, 6), p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(hi), b = new THREE.Color(lo), m = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const u = (p.getX(i) / w + 0.5) * folds * 6.283, v = 0.5 - p.getY(i) / h, s = Math.sin(u + Math.sin(u * 0.37) * 0.8); p.setZ(i, s * deep * (0.6 + 0.6 * v)); m.copy(b).lerp(a, 0.5 + 0.5 * s).toArray(c, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); const o = new THREE.Mesh(g, lit({ vertexColors: true, side: THREE.DoubleSide })); o.receiveShadow = true; return o;
}
const label = (text, mine) => { const t = paint(512, 128, (x) => { x.font = `800 ${mine ? 74 : 60}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 20; x.strokeStyle = INK; x.strokeText(text, 256, 64, 480); x.fillStyle = mine ? GOLD : '#fff'; x.fillText(text, 256, 64, 480); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); s.scale.set(0.92, 0.23, 1); s.renderOrder = 20; return s; };

export class Theatre {
  constructor(game) { this.g = game; this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#3a0f1c'); this.root = new THREE.Group(); this.root.position.x = AT; this.scene.add(this.root); this.cam = new THREE.PerspectiveCamera(40, 1, 0.5, 60); this.folk = []; this.t = 0; this.build(); }

  build() {
    const add = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); this.root.add(o); return o; }, R = rng(5);
    const boards = paint(512, 512, (x) => { for (let i = 0; i < 6; i++) { x.fillStyle = ['#d98a3d', '#cf7f35', '#e09447'][i % 3]; x.fillRect(0, i * 86, 512, 86); x.fillStyle = 'rgba(70,28,10,.75)'; x.fillRect(0, i * 86, 512, 4); x.fillRect(((i * 197) % 460) + 20, i * 86, 4, 86); x.strokeStyle = 'rgba(120,56,20,.35)'; x.lineWidth = 3; for (let k = 0; k < 3; k++) { const y = i * 86 + 18 + k * 24; x.beginPath(); x.moveTo(R() * 200, y); x.bezierCurveTo(200, y + 8, 300, y - 8, 330 + R() * 180, y); x.stroke(); } } }, [14, 2.4]);
    const floor = add(new THREE.Mesh(new THREE.PlaneGeometry(44, 7), lit({ map: boards })), 0, 0, -1.1); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    const rays = paint(1024, 1024, (x, w) => { x.fillStyle = '#ffe9b0'; x.fillRect(0, 0, w, w); x.translate(w / 2, w * 0.6); for (let i = 0; i < 24; i += 2) { x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, w, (i / 24) * 6.2832, ((i + 1) / 24) * 6.2832); x.fillStyle = '#ffcf6b'; x.fill(); } const g = x.createRadialGradient(0, 0, 20, 0, 0, w * 0.42); g.addColorStop(0, 'rgba(255,252,235,.95)'); g.addColorStop(1, 'rgba(255,252,235,0)'); x.fillStyle = g; x.fillRect(-w, -w, w * 2, w * 2); });
    add(new THREE.Mesh(new THREE.PlaneGeometry(11, 7.4), lit({ map: rays })), 0, 2.6, -3.4);
    for (const s of [-1, 1]) { add(cloth(3, 6.4, 7, 0.13, '#e8323f', '#8f1226'), s * 4.75, 3.1, -1.6); add(cloth(18, 6.8, 40, 0.15, '#d92a3a', '#7d0f22'), s * 13.6, 3.2, 0.7); }
    const top = add(cloth(44, 1.5, 96, 0.11, '#d92a3a', '#7d0f22'), 0, 4.75, 0.9); { const p = top.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.1) p.setY(i, p.getY(i) - Math.abs(Math.sin((p.getX(i) / 2.2) * Math.PI)) * 0.34 * (0.5 - p.getY(i) / 1.5)); }
    const fringe = []; for (let i = -120; i < 120; i++) fringe.push(i * 0.183); const fr = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.05, 0.1, 3, 8), lit({ color: GOLD }), fringe.length), M = new THREE.Matrix4(); fringe.forEach((x, i) => fr.setMatrixAt(i, M.makeTranslation(x, 3.99 - Math.abs(Math.sin((x / 2.2) * Math.PI)) * 0.34, 1.0))); add(fr); fr.frustumCulled = false;
    const front = add(new THREE.Mesh(new THREE.BoxGeometry(44, 16, 0.3), lit({ map: paint(256, 256, (x) => { x.fillStyle = '#5c1730'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#6e1d39'; x.fillRect(18, 18, 220, 220); x.strokeStyle = '#8d2c49'; x.lineWidth = 6; x.strokeRect(18, 18, 220, 220); }, [22, 8]) })), 0, -8.06, 2.45); front.receiveShadow = false;
    add(new THREE.Mesh(new RoundedBoxGeometry(44, 0.16, 0.5, 3, 0.05), lit({ color: GOLD })), 0, -0.02, 2.45);
    const bulbs = [], bulb = new THREE.SphereGeometry(0.085, 16, 12), glass = new THREE.MeshBasicMaterial({ color: '#fff2c0' }), cup = lit({ color: '#c8402f' }); for (let i = -9; i <= 9; i++) { add(new THREE.Mesh(bulb, glass), i * 0.62, 0.13, 2.5); const c = add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.13, 16, 1, true, 0, Math.PI), cup), i * 0.62, 0.12, 2.52); c.rotation.y = -Math.PI / 2; bulbs.push(c); }
    this.boxes = SPOTS.map(({ x, h }, i) => { const o = new THREE.Group(), b = new THREE.Mesh(new RoundedBoxGeometry(0.98, h, 0.94, 4, 0.05), lit({ color: ['#f2b91d', '#c9d2dc', '#d98b52'][i] })); b.position.y = h / 2; b.castShadow = b.receiveShadow = true; o.add(b); this.root.add(o); o.position.set(x, 0, 0); return o; });
    this.plates = SPOTS.map(({ h }, i) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.24), lit({ transparent: true })); p.position.set(0, h - 0.17, 0.476); this.boxes[i].add(p); return p; });
    for (const x of [-2.4, 0, 2.4]) { const c = add(cone(5.4, 1.15, '#fff3d0', x ? 0.1 : 0.2), x * 1.25, 5, 0.6); c.rotation.z = -x * 0.11; c.rotation.x = 0.09; }
    const sun = (this.sun = new THREE.DirectionalLight('#fff0d2', 2.1)); sun.position.set(1.6, 6.5, 6); sun.castShadow = this.g.q.shadows > 0; sun.shadow.mapSize.setScalar(1024); Object.assign(sun.shadow.camera, { left: -4.6, right: 4.6, top: 4, bottom: -3, near: 1, far: 16 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3; this.root.add(sun, sun.target); sun.target.position.y = 0.8;
    this.root.add(this.paper());
  }

  /** Confetti, all of it done by the graphics card. */
  paper() {
    const n = 220, g = new THREE.InstancedBufferGeometry(), R = rng(3); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.045, -0.03, 0, 0.045, -0.03, 0, 0.045, 0.03, 0, -0.045, 0.03, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aS', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, () => R()), 4)); g.instanceCount = n;
    this.u = { uT: { value: -1 } }; const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: `attribute vec4 aS; uniform float uT; varying vec3 vC; void main(){ float t = uT - aS.w * 1.1, f = 3.4 + aS.x * 2.2, a = uT * (3. + aS.z * 5.) + aS.x * 30.; float y = 4.6 - max(t, 0.) * 4.6 / f; vec3 b = vec3((aS.y - .5) * 8.6 + sin(uT * 1.3 + aS.x * 20.) * .22, y, -1.4 + aS.z * 3.4);
        vec3 p = position; if (y < .02) { b.y = .02 + aS.x * .01; p = vec3(p.x, 0., p.y); p.xz = mat2(cos(aS.x * 9.), -sin(aS.x * 9.), sin(aS.x * 9.), cos(aS.x * 9.)) * p.xz; } else { p.yz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.yz; p.xy = mat2(cos(a * .6), -sin(a * .6), sin(a * .6), cos(a * .6)) * p.xy; }
        if (t < 0.) p *= 0.; float k = floor(aS.w * 5.); vC = k < 1. ? vec3(.85, .03, .05) : k < 2. ? vec3(.03, .3, .85) : k < 3. ? vec3(1., .5, .01) : k < 4. ? vec3(.05, .5, .08) : vec3(.3, .07, .75); vC *= .82 + .3 * sin(a); gl_Position = projectionMatrix * modelViewMatrix * vec4(b + p, 1.); }`,
      fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 0.);\n#ifdef TONE_MAPPING\n gl_FragColor.a = 1.;\n#endif\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); o.frustumCulled = false; return o;
  }

  /** `rows` best first. Everyone is made ready behind the curtain, so nothing stutters when it opens. */
  async cast(rows, me) {
    const rest = rows.slice(3).sort((a, b) => (b.id === me) - (a.id === me)).slice(0, 8), all = [...rows.slice(0, 3).map((r, i) => ({ r, i, x: SPOTS[i].x, y: SPOTS[i].h, z: 0 })), ...rest.map((r, k) => { const s = k % 2 ? 1 : -1, n = k >> 1; return { r, i: 3 + k, x: s * (1.86 + n * 0.52), y: 0, z: 0.55 - n * 0.22 + (k % 2) * 0.08 }; })];
    await Promise.all(all.map(async (f) => {
      const a = await Avatar.create(f.r.av); if (this.gone) return a.dispose(); a.materials.forEach((m) => probeLit(m)); f.a = a; const o = a.object; f.blob = this.g.blob(); f.blob.visible = false; f.blob.position.set(f.x, f.y + 0.012, f.z); this.root.add(f.blob); o.position.set(f.x, f.y, f.z); o.rotation.y = -f.x * 0.09; o.visible = false; this.root.add(o); this.folk.push(f);
      f.at = f.i === 0 ? 1.5 : f.i === 1 ? 0.95 : f.i === 2 ? 0.5 : 0.1 + f.i * 0.05; f.mine = f.r.id === me; const won = f.r.seek ? f.r.finds : f.r.survived;
      [f.pose, a.mood] = f.i === 0 ? ['cheer', 'happy'] : f.i === 1 ? ['clap', 'happy'] : f.i === 2 ? ['wave', 'happy'] : f.r.round <= 0 ? ['sad', 'sad'] : won ? ['clap', 'happy'] : [['scratch', 'calm'], ['clap', 'happy'], ['look', 'calm']][f.i % 3];
      if (f.i > 2 || f.mine) { f.tag = label(f.mine ? 'You' : f.r.name, f.mine); f.tag.visible = false; this.root.add(f.tag); }
      a.update(0.016, { pose: f.pose }); o.updateMatrixWorld(true); f.tall = a.head ? a.head.getWorldPosition(new THREE.Vector3()).y - f.y + a.top + 0.16 : 1.7;
    }));
    rows.slice(0, 3).forEach((r, i) => { this.plates[i].material.map = paint(512, 144, (x) => { x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = INK; x.font = `800 ${i ? 100 : 108}px ${FONT}`; x.fillText(r.name, 256, 76, 490); }); this.plates[i].material.needsUpdate = true; }); this.boxes.forEach((b, i) => { b.visible = i < rows.length; });
  }

  open(place) {
    this.place = place; this.t = 0; const keep = ['uPOut', 'uPEdge', 'uPMood', 'uWN', 'uPSpec', 'uPGain']; this.was = keep.map((k) => { const v = probe[k].value; return [k, v?.clone ? v.clone() : v]; }); this.exposure = this.g.r.toneMappingExposure; this.set(); this.fit(true);
  }
  set() { probe.uPOut.value.set(0.94, 0.86, 0.84); probe.uPEdge.value = 0.5; probe.uPMood.value.set(1.75, 1); probe.uWN.value = 0; probe.uPSpec.value = 0; this.g.r.toneMappingExposure = 1.5; }
  close() { this.gone = true; if (this.was) for (const [k, v] of this.was) { if (v?.clone) probe[k].value.copy(v); else probe[k].value = v; } if (this.exposure != null) this.g.r.toneMappingExposure = this.exposure;
    for (const f of this.folk) f.a.dispose(); this.scene.traverse((o) => { if (o.isMesh || o.isSprite) { if (!o.isSprite) o.geometry.dispose(); o.material.map?.dispose?.(); o.material.dispose?.(); } }); this.sun.shadow.map?.dispose(); }

  /** The stage goes where the page has left room for it, whatever the shape of the screen. */
  fit(now) {
    const w = innerWidth, h = innerHeight, b = this.place?.getBoundingClientRect(); if (!b?.width) return; const k = `${w} ${h} ${b.left | 0} ${b.top | 0} ${b.width | 0} ${b.height | 0}`; if (!now && k === this.key) return; this.key = k;
    const n = Math.ceil(Math.max(0, this.folk.length - 3) / 2), wide = Math.min(h > w ? 5 : 12, 3.5 + (n ? 0.55 + (n - 1) * 0.52 : 0) * 2), unit = Math.min(b.width / wide, (b.height - FOOT) / 2.9), mid = b.bottom - FOOT - 1.3 * unit, c = this.cam; c.clearViewOffset(); c.aspect = w / h; c.position.set(AT, 1.9, 9.5); c.lookAt(AT, 1.3, 0); c.fov = THREE.MathUtils.radToDeg(2 * Math.atan(h / (2 * unit * 9.5)));
    c.setViewOffset(w, h, w / 2 - (b.left + b.width / 2), h / 2 - mid, w, h); c.updateProjectionMatrix();
  }

  /** Somebody shows off: a somersault, a spin or a wiggle. */
  trick(id, k) { const f = this.folk.find((o) => o.r.id === id); if (!f || f.trick) return; if (this.t < f.at + 0.5) { f.want = k; return; } f.want = null; f.trick = { t: 0, k }; this.on?.('trick', f.i); }

  update(dt) {
    this.t += dt; this.fit(); const s = this.t; if (s > 1.5 && this.u.uT.value < 0) { this.u.uT.value = 0; this.on?.('best'); } if (this.u.uT.value >= 0) this.u.uT.value += dt;
    for (const f of this.folk) {
      const q = s - f.at, o = f.a.object; if (q < 0) continue; if (!o.visible) { o.visible = true; this.on?.('pop', f.i); }
      const up = Math.min(1, q / 0.32), hop = f.i === 0 && q > 0.6 ? Math.abs(Math.sin((q - 0.6) * 5.2)) * 0.17 : f.i < 3 && q > 0.6 ? Math.abs(Math.sin((q + f.i) * 3.1)) ** 3 * 0.07 : 0, k = up < 1 ? 1 + Math.sin(up * Math.PI) * 0.25 : 1;
      o.scale.set(up / Math.sqrt(k), up * k, up / Math.sqrt(k)); o.position.y = f.y + Math.sin(up * Math.PI) * 0.45 + hop; 
      if (f.r.bot && q > 1.6 && (f.next ??= q + 0.5 + Math.random() * 5) < q) { f.next = q + 5 + Math.random() * 6; this.trick(f.r.id, ['cheer', 'wave', 'clap'][(Math.random() * 3) | 0]); }
      if (f.want && this.t >= f.at + 0.5) this.trick(f.r.id, f.want); // asked for while still arriving
      let turn = 0, flip = 0, lean = 0; if (f.trick) { const T = f.trick, L = T.k === 'clap' ? 1.5 : 0.85, u = (T.t += dt) / L, e = u * u * (3 - 2 * u), j = Math.sin(Math.min(1, u) * Math.PI); if (u >= 1) f.trick = null; else if (T.k === 'clap') { lean = Math.sin(u * Math.PI * 6) * 0.24 * j; o.position.y += Math.abs(Math.sin(u * Math.PI * 6)) * 0.12; } else { o.position.y += j * (T.k === 'cheer' ? 1 : 0.6); if (T.k === 'cheer') flip = -e * Math.PI * 2; else turn = e * Math.PI * 4; } }
      o.rotation.set(flip, turn - f.x * 0.09, lean); if (flip) { o.position.y += (1 - Math.cos(flip)) * 0.62; o.position.z = f.z + Math.sin(flip) * 0.62; } else o.position.z = f.z; f.a.update(dt, { pose: f.pose }); f.blob.visible = true; f.blob.scale.setScalar(up / (1 + Math.max(0, o.position.y - f.y) * 0.5));
      if (f.tag) { f.tag.visible = up >= 1; f.tag.position.set(f.x, f.y + f.tall + (f.mine ? 0.06 + Math.abs(Math.sin(s * 3)) * 0.07 : 0), f.z); }
    }
  }
}
