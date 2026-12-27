// Light you can see: sun and moon through the windows, halos round lamps, torch beams. And what moves in the air outdoors.
import * as THREE from 'three';
import { probe } from './light.js';
import { puff } from './trees.js';
import { rng } from '../shared/kit.js';

const only = { blending: THREE.CustomBlending, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }; // adds light, leaves the ink-line channel alone
const add = { transparent: true, depthWrite: false, ...only, blendSrc: THREE.OneFactor, side: THREE.DoubleSide, fog: false };

/** Where the light from each window lands. `beam.dir` is the way it travels. */
function openings(map) {
  const { dir: [dx, , dz] } = map.beam, [x0, z0, x1, z1] = map.bounds, out = [];
  // the walls of the room the light comes into, on the far sides
  const wall = (alongX, at, side, d, y) => map.walls.reduce((m, [ax, c, a, b, wy]) => ax === alongX && Math.abs(wy - y) < 0.5 && a < side && b > side && (c - at) * d > 0 && (c - at) * d < (m - at) * d ? c : m, d * 999);
  for (const w of map.windows ?? []) {
    const n = w.alongX ? (Math.abs(w.z - z0) < 0.6 ? [0, 1] : Math.abs(w.z - z1) < 0.6 ? [0, -1] : null) : Math.abs(w.x - x0) < 0.6 ? [1, 0] : Math.abs(w.x - x1) < 0.6 ? [-1, 0] : null;
    if (!n || dx * n[0] + dz * n[1] < 0.22) continue; const u = w.alongX ? [w.w / 2, 0, 0] : [0, 0, w.w / 2], h = (w.y1 - w.y0) / 2;
    out.push({ c: [w.x + n[0] * 0.1, w.y0 + h, w.z + n[1] * 0.1], u, v: [0, h, 0], floor: w.floor, axis: w.alongX ? 0 : 1, h: [w.w / 2, h], end: [wall(false, w.x + n[0] * 0.3, w.z + n[1] * 0.3, dx, w.floor), wall(true, w.z + n[1] * 0.3, w.x + n[0] * 0.3, dz, w.floor)] });
  }
  for (const r of map.skylights ?? []) out.push({ c: [(r[0] + r[2]) / 2, r[4], (r[1] + r[3]) / 2], u: [(r[2] - r[0]) / 2, 0, 0], v: [0, 0, (r[3] - r[1]) / 2], floor: r[5] ?? 0, axis: 2, h: [(r[2] - r[0]) / 2, (r[3] - r[1]) / 2], end: [dx * 999, dz * 999] });
  return out;
}

/** Shafts of light, and the bright shape each window throws on whatever is in its way (drawn by the lighting, see light.js). */
export function beams(world) {
  const m = world.map, b = m.beam; probe.uWN.value = 0; if (!b) return; const [dx, dy, dz] = b.dir, col = new THREE.Color(b.color), S = { p: [], a: [], i: [] }, list = openings(m);
  const quad = (o, pts, extra) => { const k = o.p.length / 3; pts.forEach((q) => o.p.push(...q)); extra(o); o.i.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (const { c, u, v, floor, end } of list) {
    const at = (s, t) => [c[0] + u[0] * s + v[0] * t, c[1] + u[1] * s + v[1] * t, c[2] + u[2] * s + v[2] * t], down = (q, k = 1, lift = 0.02) => { const L = Math.min((q[1] - floor - lift) / -dy, (end[0] - q[0]) / dx, (end[1] - q[2]) / dz) * k; return [q[0] + dx * L, q[1] + dy * L, q[2] + dz * L]; };
    const sheet = (A, B) => quad(S, [A, B, down(B, 0.96), down(A, 0.96)], (o) => o.a.push(0, 0, 1, 0, 1, 1, 0, 1)); // thin sheets, seen edge-on they vanish, together they look solid
    const n = Math.max(3, Math.min(9, Math.round(Math.hypot(...u) * 4))); for (let i = 0; i < n; i++) { const s = ((i + 0.5) / n) * 2 - 1; sheet(at(s, -1), at(s, 1)); } for (let i = 0; i < 4; i++) { const t = ((i + 0.5) / 4) * 2 - 1; sheet(at(-1, t), at(1, t)); }
  }
  if (!S.i.length) return; const T = (world.uTime ??= { value: 0 });
  if (!m.sun || !world.q.shadows) { // with real sun shadows the light finds its own way in
    probe.uWN.value = Math.min(10, list.length); probe.uWD.value.set(dx, dy, dz); probe.uWC.value.set(b.color).multiplyScalar(b.floor ?? 3);
    list.slice(0, 10).forEach((o, i) => { probe.uWA.value[i].set(...o.c, o.axis); probe.uWB.value[i].set(o.h[0], o.h[1], o.floor, 0); probe.uWE.value[i].set(...o.end); });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(S.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(S.a, 2)); g.setIndex(S.i);
  const shaft = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...add, uniforms: { uC: { value: col.clone().multiplyScalar(b.air ?? 0.1) }, uT: T },
    vertexShader: 'varying vec2 vU; varying vec3 vP; varying float vD; void main(){ vU = uv; vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec2 vU; varying vec3 vP; varying float vD; uniform vec3 uC; uniform float uT; void main(){ float e = smoothstep(0., .22, vU.x) * smoothstep(1., .78, vU.x), f = pow(clamp(1. - vU.y, 0., 1.), 1.15) * smoothstep(0., .04, vU.y), m = .78 + .22 * sin(vP.x * 2.3 + uT * .35) * sin(vP.z * 1.9 - uT * .27 + vP.y * 1.3); gl_FragColor = vec4(uC * e * f * m * smoothstep(.3, 1.6, vD), 0.); }' })); shaft.renderOrder = 6; shaft.frustumCulled = false; world.scene.add(shaft);
}

let halo = null;
const soft = () => (halo ??= (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.16, 'rgba(255,255,255,.42)'); g.addColorStop(0.45, 'rgba(255,255,255,.11)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })());
const CONE = { vertexShader: 'varying float vY; varying vec3 vN, vV; void main(){ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'varying float vY; varying vec3 vN, vV; uniform vec3 uC; void main(){ float f = pow(clamp(abs(dot(vN, vV)), 0., 1.), 1.6), k = pow(clamp(vY, 0., 1.), 1.7) * smoothstep(1., .93, vY); gl_FragColor = vec4(uC * f * k, 0.); }' };
/** A cone of light opening downwards (-y) from its tip at the origin. */
export function cone(len, r, color, power) { const g = new THREE.CylinderGeometry(r * 0.07, r, len, 28, 1, true); g.translate(0, -len / 2, 0); const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...add, ...CONE, uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(power) } } })); o.renderOrder = 6; return o; }

/** A glow round every bulb you can see, and a pool of light in the air under big hanging lamps. */
export function halos(world) {
  const m = world.map, out = []; for (const l of m.lamps) {
    if (!l.glow) continue; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft(), color: l.color, transparent: true, opacity: m.halo ?? 0.55, depthWrite: false, ...only, blendSrc: THREE.SrcAlphaFactor, fog: false })); s.scale.setScalar(0.7 + l.glow * 6.5); s.position.set(l.x, l.y, l.z); s.renderOrder = 7; world.scene.add(s); const o = { l, s, base: m.halo ?? 0.55 };
    if (m.cones && l.power >= 20) { o.c = cone(l.y - 0.2, 2.4, l.color, m.cones); o.c.position.set(l.x, l.y + 0.1, l.z); world.scene.add(o.c); } out.push(o);
  }
  world.anim.push((t) => { for (const o of out) if (o.l.flicker) { const k = 1 - o.l.flicker * (Math.sin(t * 31) * Math.sin(t * 7.3) > 0.55 ? 1 : 0); o.s.material.opacity = o.base * k; } });
}

/** Big painted clouds, drifting round far away. */
export function clouds(world) {
  const [x0, z0, x1, z1] = world.map.bounds, R = rng(21), g = puff(0, 0, 0, 1, R, 14, 10), o = new THREE.Object3D(), list = [];
  for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283 + R() * 0.3, d = 125 + R() * 45, y = 30 + R() * 34, s = 6 + R() * 6, n = 5 + ((R() * 4) | 0); for (let k = 0; k < n; k++) { const u = (k / (n - 1)) * 2 - 1, r = s * (1.05 - Math.abs(u) * 0.55) * (0.8 + R() * 0.4), side = u * s * 1.9; list.push([Math.cos(a) * d - Math.sin(a) * side, y + r * 0.35, Math.sin(a) * d + Math.cos(a) * side, r]); } }
  const mat = new THREE.ShaderMaterial({ fog: false, uniforms: { uL: { value: new THREE.Vector3(...(world.map.sun?.dir ?? [0.3, 0.8, 0.3])).normalize() } }, vertexShader: 'varying vec3 vN; varying float vY; void main(){ vec4 p = instanceMatrix * vec4(position, 1.); vN = normalize(mat3(instanceMatrix) * normal); vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * p; }',
    fragmentShader: 'varying vec3 vN; varying float vY; uniform vec3 uL; void main(){ float k = smoothstep(-.35, .15, dot(normalize(vN), uL)) * .6 + smoothstep(-.5, .25, vY) * .4; gl_FragColor = vec4(mix(vec3(.66, .76, .90), vec3(1.02, 1.0, .97), k), 0.);\n#ifdef TONE_MAPPING\n gl_FragColor.a = 1.;\n#endif\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const im = new THREE.InstancedMesh(g, mat, list.length); list.forEach(([x, y, z, r], i) => { o.position.set(x, y, z); o.scale.set(r, r * 0.72, r); o.rotation.y = i; o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.frustumCulled = false; im.renderOrder = -1; im.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); world.scene.add(im); world.anim.push((t) => { im.rotation.y = t * 0.0035; });
}

/** Leaves coming down, and a few butterflies going nowhere in particular. */
export function breeze(world) {
  const u = { uC: { value: new THREE.Vector3() }, uT: (world.uTime ??= { value: 0 }) }, R = rng(9), [x0, z0, x1, z1] = world.map.bounds;
  const make = (pos, idx, n, attrs, vert, frag) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); for (const [k, size, fn] of attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * size }, fn), size)); g.instanceCount = n; const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: vert, fragmentShader: frag })); o.frustumCulled = false; world.scene.add(o); };
  make([0, 0, -0.075, 0.034, 0.008, 0, 0, 0, 0.075, -0.034, 0.008, 0], [0, 1, 2, 0, 2, 3], world.q.name === 'low' ? 24 : 60, [['aS', 4, () => R()]],
    'attribute vec4 aS; uniform vec3 uC; uniform float uT; varying vec3 vC; void main(){ float t = uT * (.35 + aS.w * .25) + aS.x * 40.; vec3 b = vec3(aS.x * 22. + sin(t * 1.3) * .8, 6. - mod(t + aS.y * 6., 6.), aS.z * 22. + cos(t * 1.1) * .8); b.xz = uC.xz + mod(b.xz - uC.xz, 22.) - 11.; float a = t * 2.2, c = cos(a), s = sin(a), d = cos(a * .7), e = sin(a * .7); vec3 p = position; p.yz = mat2(d, -e, e, d) * p.yz; p.xz = mat2(c, -s, s, c) * p.xz; vC = mix(vec3(.93, .55, .12), vec3(.55, .74, .2), step(.45, aS.w)) * (.85 + .3 * p.y * 8.); gl_Position = projectionMatrix * viewMatrix * vec4(b + p, 1.); }',
    'varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 0.);\n#ifdef TONE_MAPPING\n gl_FragColor.a = 1.;\n#endif\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}');
  if (world.q.name === 'low') return;
  make([0, 0, -0.07, 0.11, 0, -0.1, 0.13, 0, 0.02, 0, 0, 0.05, 0, 0, -0.07, -0.11, 0, -0.1, -0.13, 0, 0.02, 0, 0, 0.05], [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6], 14, [['aS', 4, (_, i) => (i % 4 === 0 ? x0 + R() * (x1 - x0) : i % 4 === 1 ? z0 + R() * (z1 - z0) : R())]],
    'attribute vec4 aS; uniform float uT; varying vec3 vC; varying float vE; void main(){ float t = uT * (.5 + aS.z * .4) + aS.w * 50.; vec3 b = vec3(aS.x + sin(t) * 2.2 + sin(t * 2.7) * .5, 1. + aS.z * .8 + sin(t * 3.1) * .22, aS.y + cos(t * .8) * 2.2); float h = atan(cos(t) * 2.2, -sin(t * .8) * 1.8), f = .25 + .95 * abs(sin(uT * 11. + aS.w * 9.)); vec3 p = position; float w = abs(p.x); p = vec3(sign(p.x) * w * cos(f), w * sin(f), p.z); p.xz = mat2(cos(h), -sin(h), sin(h), cos(h)) * p.xz; vE = w; vC = aS.w < .33 ? vec3(1., .78, .15) : aS.w < .66 ? vec3(.98, .98, 1.) : vec3(.35, .62, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(b + p, 1.); }',
    'varying vec3 vC; varying float vE; void main(){ gl_FragColor = vec4(mix(vec3(.12, .08, .12), vC, smoothstep(.008, .02, vE) * smoothstep(.128, .11, vE)), 0.);\n#ifdef TONE_MAPPING\n gl_FragColor.a = 1.;\n#endif\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}');
  world.anim.push(() => world.focus && u.uC.value.copy(world.focus));
}

/** For shadows indoors: one light straight overhead, which must not see the storey above. */
export const roofCut = { value: 99 };
export const cutaway = new THREE.MeshDepthMaterial();
cutaway.onBeforeCompile = (s) => {
  s.uniforms.uRoof = roofCut; s.vertexShader = 'varying float vWY;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vec4 cw = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n cw = instanceMatrix * cw;\n#endif\n vWY = (modelMatrix * cw).y;');
  s.fragmentShader = 'varying float vWY; uniform float uRoof;\n' + s.fragmentShader.replace('void main() {', 'void main() {\n if (vWY > uRoof) discard;');
};
cutaway.customProgramCacheKey = () => 'cutaway';
