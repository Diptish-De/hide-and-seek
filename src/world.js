import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TREE } from './trees.js';
import { DISGUISE } from '../shared/rules.js';
import { MATERIALS } from '../shared/materials.js';
import { loadProp, loadSky, loadTex } from './assets.js';
import { loadVolume, probe, probeLit } from './light.js';
import { BUILD } from './fx.js';
import { dust, grass, hedges } from './outdoor.js';
import { beams, breeze, clouds, cutaway, halos, roofCut } from './glow.js';

const FACES = [ // name, normal, corner order (counter-clockwise from outside)
  ['px', [1, 0, 0], [[1, 0, 1], [1, 0, -1], [1, 1, -1], [1, 1, 1]]], ['nx', [-1, 0, 0], [[-1, 0, -1], [-1, 0, 1], [-1, 1, 1], [-1, 1, -1]]],
  ['py', [0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]], ['ny', [0, -1, 0], [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]]],
  ['pz', [0, 0, 1], [[-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1]]], ['nz', [0, 0, -1], [[1, 0, -1], [-1, 0, -1], [-1, 1, -1], [1, 1, -1]]],
];

const uTime = { value: 0 }; // shared, because models outlive the world that first used them

export class World {
  constructor(renderer, map, quality) {
    this.renderer = renderer; this.map = map; this.q = quality;
    this.scene = new THREE.Scene();
    this.mats = {}; this.spotFx = new Map(); this.anim = []; this.time = 0;
    this.M = (id) => this.material(id);
    this.M.lit = (mesh) => { probeLit(mesh.material); return mesh; };
  }

  async load(progress = () => {}) {
    const ids = [...new Set(this.map.props.map((p) => p.id))]; const dress = (this.pending ??= []); dress.push(loadProp(DISGUISE[this.map.id][0]).then((g) => { this.dressing = g.scene; }));
    let done = 0; const total = ids.length + 3, tick = (x) => { progress(++done / total); return x; };
    const [, sky, ...props] = await Promise.all([
      loadVolume(this.map.id).then((v) => { this.volume = v; tick(); }), loadSky(this.map.sky).then(tick), ...ids.map((id) => loadProp(id).then(tick)),
    ]);
    this.setSky(sky); this.architecture(); ids.forEach((id, i) => this.instances(id, props[i].scene)); this.furniture(); this.lights();
    if (this.map.grass) { grass(this); (this.pending ??= []).push(hedges(this)); }
    beams(this); halos(this); if (this.map.clouds) clouds(this); if (this.map.outdoor) breeze(this);
    if (this.map.dust && this.q.name !== 'low') dust(this);
    await Promise.all(this.pending ?? []); this.settle(); tick();
    return this;
  }

  setSky(sky) {
    const s = this.scene, m = this.map, pm = new THREE.PMREMGenerator(this.renderer);
    this.env = pm.fromEquirectangular(sky); pm.dispose();
    s.background = sky; s.backgroundIntensity = m.skyPower ?? 1; s.environment = this.env.texture; s.environmentIntensity = 0.55;
    if (m.skyYaw) { s.backgroundRotation.y = m.skyYaw; s.environmentRotation.y = m.skyYaw; }
    probe.uPGain.value = m.gain ?? 1; probe.uPOut.value.set(...m.skyLight).multiplyScalar((m.outside ?? 2) * (m.gain ?? 1)); probe.uPEdge.value = m.edge ?? 0.9; probe.uPMood.value.set(...(m.mood ?? [1.3, 0.55]));
    if (m.fog) s.fog = new THREE.FogExp2(m.fog.color, m.fog.density);
  }

  material(id) {
    if (this.mats[id]) return this.mats[id];
    const d = MATERIALS[id]; if (!d) throw new Error(`material ${id}`);
    const mat = new THREE.MeshStandardMaterial({ color: d.tint || d.color || '#fff', roughness: d.rough ?? 0.9, metalness: d.metal ?? 0 });
    mat.name = id; mat.userData.m = d.m || 1; mat.envMapIntensity = 1;
    if (d.glass) { mat.transparent = true; mat.opacity = d.glass; mat.depthWrite = false; if (d.glass < 0.5) { mat.color.multiplyScalar(0.25); mat.opacity *= 0.7; } }
    if (d.emit) { mat.emissive.set('#fff3df'); mat.emissiveIntensity = d.emit; }
    if (d.tex) {
      const set = (k, slot) => loadTex(d.tex, k).then((t) => { mat[slot] = t; mat.needsUpdate = true; }).catch(() => {});
      const jobs = [set('c', 'map')]; if (d.rough == null) mat.roughness = d.gloss ? 0.42 : 0.95;
      (this.pending ??= []).push(...jobs);
    }
    probeLit(mat); return (this.mats[id] = mat);
  }

  architecture() {
    const buckets = new Map(), v = new THREE.Vector3();
    const bucket = (m) => { if (!buckets.has(m)) buckets.set(m, { p: [], n: [], u: [], i: [] }); return buckets.get(m); };
    for (const b of this.map.boxes) {
      const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0), h = b.y1 - b.y0;
      for (const [name, n, quad] of FACES) {
        if (b.skip?.includes(name)) continue;
        const id = b.faces?.[name] || b.mat, k = bucket(id), base = k.p.length / 3, m = MATERIALS[id]?.m || 1;
        for (const [qx, qy, qz] of quad) {
          const lx = qx * b.hx, lz = qz * b.hz; v.set(b.x + lx * c + lz * s, b.y0 + qy * h, b.z - lx * s + lz * c);
          k.p.push(v.x, v.y, v.z); k.n.push(n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c);
          // World-locked UVs so neighbouring boxes line up.
          const wx = b.yaw ? lx : v.x, wz = b.yaw ? lz : v.z;
          if (n[1]) k.u.push(wx / m, -wz / m); else if (n[0]) k.u.push((-n[0] * wz) / m, v.y / m); else k.u.push((n[2] * wx) / m, v.y / m);
        }
        k.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
    for (const [id, k] of buckets) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(k.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(k.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(k.u, 2)); g.setIndex(k.i);
      const mesh = new THREE.Mesh(g, this.material(id)); mesh.receiveShadow = true; mesh.castShadow = !MATERIALS[id].glass; mesh.name = id; mesh.matrixAutoUpdate = false; this.scene.add(mesh);
      if (MATERIALS[id].glass) mesh.renderOrder = 5;
    }
  }

  instances(id, src) {
    const list = this.map.props.filter((p) => p.id === id), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    src.updateMatrixWorld(true);
    // Split far-apart copies into tiles so the camera can cull them.
    const tiles = new Map(), T = this.map.tile ?? 12;
    for (const p of list) { const k = `${Math.floor(p.x / T)},${Math.floor(p.z / T)}${p.far ? 'f' : ''}`; if (!tiles.has(k)) tiles.set(k, []); tiles.get(k).push(p); }
    src.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.morphAttributes = {};
      const mat = o.material; mat.envMapIntensity = 1;
      const leafy = mat.alphaTest > 0 || mat.transparent;
      if (leafy) { mat.transparent = false; mat.alphaTest = Math.max(0.35, mat.alphaTest || 0); mat.side = THREE.DoubleSide; }
      if (TREE.test(id) || id === 'fern') { mat.roughness = 0.95; if (mat.name === 'leaves' || mat.alphaTest > 0) this.sway(mat, id); }
      probeLit(mat, mat.userData.sway);
      for (const ps of tiles.values()) {
        const mesh = new THREE.InstancedMesh(o.geometry, mat, ps.length);
        ps.forEach((p, i) => mesh.setMatrixAt(i, m4.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(up, p.yaw), new THREE.Vector3(p.s, p.s, p.s)).multiply(o.matrixWorld)));
        mesh.computeBoundingSphere(); mesh.castShadow = !ps[0].far; mesh.receiveShadow = true; mesh.name = id; this.scene.add(mesh);
      }
    });
  }

  /** A copy of what hiders on this map can hide under. */
  disguise() {
    const g = new THREE.Group(), o = this.dressing.clone(); o.scale.setScalar(DISGUISE[this.map.id][1]); g.add(o);
    o.traverse((m) => { if (m.isMesh) { m.userData = { shared: true }; m.castShadow = m.receiveShadow = true; if (this.storeys) m.customDepthMaterial = cutaway; probeLit(m.material, m.material.userData.sway); } }); return g;
  }
  sway(mat, id) {
    const t = (this.uTime = uTime), k = /^(oak|ash|pine|aspen)/.test(id) ? 0.05 : 0.02;
    const f = (s) => { s.uniforms.uT = t; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\n vec3 ip = instanceMatrix[3].xyz;\n#else\n vec3 ip = vec3(0.);\n#endif\n float sw = sin(uT * 1.3 + ip.x + position.x * 1.7 + position.z) + 0.5 * sin(uT * 2.9 + ip.z + position.y * 2.);\n transformed.xz += sw * ${k.toFixed(3)} * vec2(1., .6);`); };
    const g = f; const h = (x) => { g(x); x.fragmentShader = x.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular *= 0.12; reflectedLight.indirectSpecular *= 0.12;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a = ' + (id === 'fern' ? '0.3' : '0.8') + ';'); }; h.key = `sway${k}`; mat.userData.sway = h;
  }

  furniture() {
    const still = new Map(), inv = new THREE.Matrix4();
    this.map.fx.forEach((f) => {
      if (!BUILD[f.type]) return;
      const g = BUILD[f.type](f, this.M); g.position.set(f.x, f.y, f.z); g.rotation.y = f.yaw;
      g.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
      if (!(f.spot >= 0) && !g.userData.tick) { // nothing moves: fold into one mesh per material
        g.updateMatrixWorld(true);
        g.traverse((o) => { if (!o.isMesh) return; let q = o.geometry.clone().applyMatrix4(inv.copy(o.matrixWorld)); if (!q.index) q.setIndex([...Array(q.attributes.position.count).keys()]); if (!still.has(o.material)) still.set(o.material, []); still.get(o.material).push(q); });
        return;
      }
      if (g.userData.tick) this.anim.push(g.userData.tick); g.userData.open = 0; g.userData.target = 0; this.scene.add(g);
      if (f.spot >= 0) this.spotFx.set(f.spot, g);
    });
    for (const [m, list] of still) { const o = new THREE.Mesh(mergeGeometries(list), m); o.castShadow = o.receiveShadow = true; this.scene.add(o); }
  }

  lights() {
    const m = this.map;
    this.glows = [];
    for (const l of m.lamps) if (l.glow) {
      const c = new THREE.Color(l.color), b = new THREE.Mesh(new THREE.SphereGeometry(l.glow, 20, 14), new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(2.6) })); b.position.set(l.x, l.y, l.z); b.material.toneMapped = true; this.scene.add(b);
      this.glows.push({ b, l, c });
    }
    roofCut.value = 99; const key = !m.sun && m.key && this.q.shadows ? m.key : null; if (key) this.scene.traverse((o) => { if (o.isMesh && o.castShadow) o.customDepthMaterial = cutaway; }); this.storeys = key?.storeys; if (key) probe.uPMood.value.x *= 0.84; // the overhead light makes up the rest
    if (key || (m.sun && (this.q.shadows || !m.indoor))) {
      const sun = key ?? m.sun, s = (this.sun = new THREE.DirectionalLight(sun.color, sun.power * (key ? 1.25 : 1))); this.sunDir = new THREE.Vector3(...sun.dir).normalize();
      s.castShadow = this.q.shadows > 0; const r = (this.shadowR = key ? 13 : this.q.shadows > 2000 ? 26 : 20);
      s.shadow.mapSize.setScalar(key ? 1024 : this.q.shadows || 512); Object.assign(s.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 90 }); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.05; s.shadow.radius = 3;
      this.scene.add(s, s.target);
    }
  }

  /** Furniture does not move, so its shadows are drawn once for each storey and kept. After that only what moves is drawn again. */
  settle() {
    if (!this.storeys) return; const m = this.map, [x0, z0, x1, z1] = m.bounds, r = Math.hypot(x1 - x0, z1 - z0) / 2 + 1, cam = new THREE.PerspectiveCamera(1, 1, 0.01, 0.02), to = new THREE.WebGLRenderTarget(1, 1), R = this.renderer, was = R.getRenderTarget();
    const l = (this.still = new THREE.DirectionalLight(m.key.color, m.key.power * 0.6)), s = l.shadow; l.castShadow = true; l.target.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); l.position.copy(l.target.position).addScaledVector(this.sunDir, 45); s.mapSize.setScalar(this.q.shadows); Object.assign(s.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 90 }); s.bias = -0.0004; s.normalBias = 0.05; s.radius = 3; s.autoUpdate = false; this.scene.add(l, l.target);
    cam.position.y = 500; cam.lookAt(0, 900, 0); cam.updateMatrixWorld(); this.sun.castShadow = false; R.setRenderTarget(to);
    this.maps = this.storeys.map(([, top]) => { roofCut.value = top; s.map = null; s.needsUpdate = true; R.render(this.scene, cam); return s.map; }); s.map = this.maps[0];
    R.setRenderTarget(was); to.dispose(); this.sun.castShadow = true; this.scene.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  }

  /** Who is standing in the grass: [x, z, radius]. */
  trodden(list) { const F = this.feet; if (!F) return; for (let i = 0; i < F.length; i++) { const f = list[i]; f ? F[i].set(f[0], f[1], f[2], 1) : F[i].set(0, 0, 1, 0); } }
  /** Swing a hiding place open for a moment. */
  openSpot(id) { const g = this.spotFx.get(id); if (g) { g.userData.target = 1; g.userData.close = this.time + 0.55; } }

  update(dt, focus) {
    this.time += dt; this.focus = focus; if (this.uTime) this.uTime.value = this.time;
    for (const g of this.spotFx.values()) {
      const u = g.userData; if (u.target && this.time > u.close) u.target = 0;
      if (Math.abs(u.open - u.target) > 0.001) { u.open += (u.target - u.open) * Math.min(1, dt * 11); u.set?.(u.open); }
    }
    for (const { b, l, c } of this.glows) if (l.flicker) b.material.color.copy(c).multiplyScalar(2.6 * (1 - l.flicker * (Math.sin(this.time * 31) * Math.sin(this.time * 7.3) > 0.55 ? 1 : 0)));
    if (this.maps && focus) { const i = Math.max(0, this.storeys.findLastIndex(([y]) => focus.y > y)); roofCut.value = this.storeys[i][1]; this.still.shadow.map = this.maps[i]; }
    if (this.sun && focus) { // keep the shadow map over the camera, snapped so edges do not crawl
      const g = (2 * this.shadowR) / this.sun.shadow.mapSize.x * 8, t = this.sun.target.position; t.set(Math.round(focus.x / g) * g, 0, Math.round(focus.z / g) * g); this.sun.position.copy(t).addScaledVector(this.sunDir, 45); t.y = 0; this.sun.target.updateMatrixWorld();
    }
    for (const f of this.anim) f(this.time, dt);
  }

  dispose() {
    this.env?.dispose(); if (this.still) { this.still.shadow.map = null; this.maps.forEach((m) => m.dispose()); }
    this.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh && !o.userData.shared) o.geometry.dispose(); });
    Object.values(this.mats).forEach((m) => m.dispose()); this.scene.clear();
  }
}

export const QUALITY = {
  low: { shadows: 0, ao: false, dpr: 1, name: 'low' },
  medium: { shadows: 1024, ao: false, ink: true, dpr: 1.5, name: 'medium' },
  high: { shadows: 2048, ao: true, dpr: 2, name: 'high' },
};
