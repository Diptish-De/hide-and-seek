import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadProp } from '../src/assets.js';
import { Avatar } from '../src/avatar.js';
const q = new URLSearchParams(location.search), W = innerWidth, H = innerHeight;
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true }); r.setSize(W, H); r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.3;
const env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
const items = [];
if (q.get('props')) for (const id of q.get('props').split(',')) {
  try { const g = (await loadProp(id)).scene; const b = new THREE.Box3().setFromObject(g), s = b.getSize(new THREE.Vector3()); items.push({ o: g, label: id + ' ' + s.toArray().map((x) => x.toFixed(2)).join('x'), c: b.getCenter(new THREE.Vector3()), d: s.length() * 1.25 }); } catch (e) { items.push({ o: new THREE.Group(), label: 'ERR ' + id + e.message, c: new THREE.Vector3(), d: 1 }); }
}
if (q.get('av')) for (const id of q.get('av').split(',')) for (const p of (q.get('pose') || 'idle').split(',')) {
  const a = await Avatar.create(id); const [n, t] = p.split('@');
  a.play(n, 0).time = +(t || 0.3) * a.action(n)[1].getClip().duration; a.mixer.timeScale = 0; a.update(0.001, { pose: n });
  if (n == 'crouchwalk' || q.get('side')) a.object.rotation.y = 0.9;
  items.push({ o: a.object, label: id + ' ' + p, c: new THREE.Vector3(0, q.get('face') ? 1.6 : 0.9, 0), d: q.get('face') ? 0.9 : 2.6 });
}
const cols = +q.get('cols') || Math.ceil(Math.sqrt(items.length * W / H)), rows = Math.ceil(items.length / cols), cw = W / cols, ch = H / rows;
r.setScissorTest(true);
items.forEach((it, i) => {
  const s = new THREE.Scene(); s.background = new THREE.Color('#8b8f94'); s.environment = env; const l = new THREE.DirectionalLight('#fff', 2.2); l.position.set(2, 3, 3); s.add(l, it.o);
  const cam = new THREE.PerspectiveCamera(32, cw / ch, 0.01, 200); const a = +(q.get('yaw') || (q.get('av') ? 0.25 : 0.6)); cam.position.copy(it.c).add(new THREE.Vector3(Math.sin(a), 0.35, Math.cos(a)).multiplyScalar(it.d * 1.5)); cam.lookAt(it.c);
  const x = (i % cols) * cw, y = (i / cols | 0) * ch; r.setViewport(x, H - y - ch, cw, ch); r.setScissor(x, H - y - ch, cw, ch); r.render(s, cam);
  const e = document.createElement('span'); e.textContent = it.label; e.style.cssText = `left:${x}px;top:${y + ch - 16}px`; document.getElementById('l').append(e);
});
window.ready = true;
