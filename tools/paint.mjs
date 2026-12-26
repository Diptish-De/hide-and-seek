// Turns photographed props into painted ones: brush-like patches (a Kuwahara filter), new bright colours, no photographic bumps.
// Works from copies in .cache/orig, so it can be run again. node tools/paint.mjs [name...]
import fs from 'node:fs';
import os from 'node:os';
import sharp from 'sharp';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

/** Every pixel takes the average of whichever neighbouring corner is calmest, which leaves flat strokes with firm edges. */
function kuwahara(src, W, H, r) {
  const n = (W + 1) * (H + 1), pad = r, w = W + pad * 2, h = H + pad * 2, S = [0, 1, 2].map(() => new Float64Array((w + 1) * (h + 1))), Q = new Float64Array((w + 1) * (h + 1)), out = Buffer.alloc(W * H * 3); void n;
  for (let y = 0; y < h; y++) { const row = [0, 0, 0]; let q = 0; for (let x = 0; x < w; x++) { const i = ((((y - pad) % H) + H) % H * W + (((x - pad) % W) + W) % W) * 3; let l = 0; for (let c = 0; c < 3; c++) { const v = src[i + c]; row[c] += v; S[c][(y + 1) * (w + 1) + x + 1] = S[c][y * (w + 1) + x + 1] + row[c]; l += v; } q += (l * l) / 9; Q[(y + 1) * (w + 1) + x + 1] = Q[y * (w + 1) + x + 1] + q; } }
  const sum = (A, x0, y0, x1, y1) => A[y1 * (w + 1) + x1] - A[y0 * (w + 1) + x1] - A[y1 * (w + 1) + x0] + A[y0 * (w + 1) + x0], a = (r + 1) * (r + 1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let best = Infinity, m = null; for (let k = 0; k < 4; k++) { const x0 = x + pad - (k & 1 ? 0 : r), y0 = y + pad - (k & 2 ? 0 : r), R = S.map((s) => sum(s, x0, y0, x0 + r + 1, y0 + r + 1) / a), l = (R[0] + R[1] + R[2]) / 3, v = sum(Q, x0, y0, x0 + r + 1, y0 + r + 1) / a - l * l; if (v < best) { best = v; m = R; } } const o = (y * W + x) * 3; out[o] = m[0]; out[o + 1] = m[1]; out[o + 2] = m[2]; }
  return out;
}
// Drab things get a new coat: two tones of one colour, dark in the shadows and light on top.
const COAT = { sofa_02: '#2fb3a6', sofa_03: '#ff8a5c', CoffeeTable_01: '#e8a552', modern_wooden_cabinet: '#e0924a', mid_century_lounge_chair: '#ffc23d', modern_arm_chair_01: '#f2554a', ArmChair_01: '#5a8fe6', GreenChair_01: '#57b85b', Ottoman_01: '#ff7fa0', chinese_sofa: '#e23f52', Rockingchair_01: '#e08a4a', SchoolChair_01: '#ff5f45', SchoolDesk_01: '#f4bd6e', ClassicConsole_01: '#8e5fc2', ClassicNightstand_01: '#8e5fc2', GothicCommode_01: '#3f8fd0', GothicCabinet_01: '#3f8fd0', dining_chair_02: '#e5614a', dining_table: '#eba55a', vintage_cabinet_01: '#2f9f8f', chinese_cabinet: '#d8483e', chinese_commode: '#d8483e', chinese_screen_panels: '#f0a63c', vintage_grandfather_clock_01: '#c9774a', painted_wooden_bench: '#ff6a4d', painted_wooden_cabinet: '#8fd6c8', painted_wooden_cabinet_02: '#ffb2a0', covered_car: '#4f9be8', large_castle_door: '#b8703e', wooden_military_crate: '#7fae55', barrel_03: '#4fb5e6', bronze_whale_statue: '#43b8a0', bronze_shark_statue: '#4a9bd0', bull_head: '#b0703f', cannon_01: '#7278a8', drill_press_01: '#49b36a', tool_cart: '#ff5f45', industrial_storage_cart: '#ffc23d', portable_generator: '#ffb02e', drawer_cabinet: '#f2a65a', metal_office_desk: '#7fb3d9', wooden_bookshelf_worn: '#e6a563', wine_barrel_01: '#cf8544', trashbag: '#6a6390', old_tyre: '#5a5478', street_lamp_01: '#46588a', rock_a: '#b3adc4', rock_b: '#b3adc4', rock_c: '#b3adc4', boulder_01: '#b3adc4', concrete_cat_statue: '#d6cce0', gothic_statue: '#c2bbd4', lion_head: '#e0d0b0', wooden_picnic_table: '#e8a159', planter_box_02: '#e0924a', planter_box_01: '#e0924a', suitcase: '#e0593f', spinning_wheel_01: '#d08c4a', bar_chair_round_01: '#ffc23d', metal_stool_01: '#2fb3a6', WoodenTable_01: '#eba550', stone_fire_pit: '#beb6cc', concrete_road_barrier: '#ff8f4a', bin_rust: '#4fa36a', hand_truck: '#f2453f', worn_metal_rack: '#7f9fd0', steel_frame_shelves_01: '#5f9fd6', steel_frame_shelves_02: '#5f9fd6', steel_frame_shelves_03: '#5f9fd6', carved_wooden_elephant: '#d98545', cardboard_box_01: '#dba768', dead_tree_trunk: '#b98553', tree_stump_01: '#c9935c', wicker_basket_01: '#dda24f', treasure_chest: '#d9813c', standing_chalkboard_01: '#c98a4e', desk_lamp_arm_01: '#ff7f50', marble_bust_01: '#f0e6da', horse_statue_01: '#f0e6da' };
async function paint(buf, { px = 512, r = 6, sat = 1.45, lift = 0.1, passes = 2, coat, level } = {}) {
  const meta = await sharp(buf).metadata(), W = Math.min(px, meta.width), H = Math.round((W * meta.height) / meta.width), alpha = meta.hasAlpha ? await sharp(buf).resize(W, H).extractChannel(3).raw().toBuffer() : null;
  let d = await sharp(buf).resize(W, H).removeAlpha().toColourspace('srgb').raw().toBuffer(); for (let i = 0; i < passes; i++) d = kuwahara(d, W, H, i ? Math.max(2, r >> 1) : r);
  for (let i = 0; i < d.length; i += 3) { let R = d[i] / 255, G = d[i + 1] / 255, B = d[i + 2] / 255; const l = R * 0.3 + G * 0.59 + B * 0.11, up = l < 0.62 ? 1 + lift * 3 * (0.62 - l) + lift : 1 + lift * 0.4; for (let c = 0; c < 3; c++) { const v = (l + ([R, G, B][c] - l) * sat) * up; d[i + c] = Math.max(0, Math.min(255, v * 255)); } }
  if (coat || level) {
    const n = W * H, l = new Float32Array(n), ok = []; for (let i = 0; i < n; i++) { l[i] = (d[i * 3] * 0.3 + d[i * 3 + 1] * 0.59 + d[i * 3 + 2] * 0.11) / 255; if (!alpha || alpha[i] > 128) ok.push(l[i]); }
    ok.sort((a, b) => a - b); const q = (t) => ok[Math.floor(t * (ok.length - 1))] ?? 0.5, lo = q(0.03), hi = Math.max(lo + 0.12, q(0.97)), mid = q(0.5);
    if (coat) { const C = [1, 3, 5].map((i) => parseInt(coat.slice(i, i + 2), 16) / 255), D = [C[0] * 0.5, C[1] * 0.38, C[2] * 0.55], T = C.map((v) => v + (1 - v) * 0.35), m = Math.min(0.75, Math.max(0.25, (mid - lo) / (hi - lo))), g = Math.log(0.62) / Math.log(m); for (let i = 0; i < n; i++) { const t = Math.pow(Math.min(1, Math.max(0, (l[i] - lo) / (hi - lo))), g); for (let c = 0; c < 3; c++) { const v = t < 0.6 ? D[c] + (C[c] - D[c]) * (t / 0.6) : C[c] + (T[c] - C[c]) * ((t - 0.6) / 0.4); d[i * 3 + c] = Math.min(255, (v * 0.9 + (d[i * 3 + c] / 255) * 0.1) * 255); } } }
    else if (mid < level) { const g = Math.max(0.42, Math.log(level) / Math.log(Math.max(0.02, mid))); for (let i = 0; i < n; i++) { const k = Math.pow(Math.max(l[i], 0.004), g) / Math.max(l[i], 0.004); for (let c = 0; c < 3; c++) d[i * 3 + c] = Math.min(255, d[i * 3 + c] * k); } }
  }
  let o = sharp(d, { raw: { width: W, height: H, channels: 3 } }); if (alpha) o = sharp(await o.joinChannel(alpha, { raw: { width: W, height: H, channels: 1 } }).png().toBuffer()); return o.webp({ quality: 80, alphaQuality: 90 }).toBuffer();
}
const keep = (dir, f) => { const o = `.cache/orig/${dir}`; fs.mkdirSync(o, { recursive: true }); if (!fs.existsSync(`${o}/${f}`)) fs.copyFileSync(`public/${dir}/${f}`, `${o}/${f}`); return `${o}/${f}`; };

if (isMainThread) {
  const a = process.argv.slice(2), only = a, jobs = [];
  for (const f of fs.readdirSync('public/props')) jobs.push(['props', f]);
  const todo = jobs.filter(([, f]) => !only.length || only.some((o) => f.startsWith(o))), t0 = Date.now(); let bytes = 0;
  await Promise.all(Array.from({ length: Math.min(8, os.cpus().length - 3) }, () => new Promise((ok) => { const w = new Worker(new URL(import.meta.url), { workerData: 1 }), next = () => { const j = todo.pop(); if (j) w.postMessage(j); else { w.terminate(); ok(); } }; w.on('message', (n) => { bytes += n; next(); }); w.on('error', (e) => { console.log(e); ok(); }); next(); })));
  console.log('painted', jobs.length, 'files,', (bytes / 1e6).toFixed(1), 'MB,', ((Date.now() - t0) / 1000).toFixed(0), 's');
} else if (workerData) {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]); const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  parentPort.on('message', async ([dir, f]) => {
    const from = keep(dir, f), to = `public/${dir}/${f}`;
    try {
      {
        const doc = await io.read(from), leafy = /^(oak|ash|aspen|pine|bush|shrub|fern|grass)/.test(f); for (const m of doc.getRoot().listMaterials()) { m.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setMetallicFactor(Math.min(0.15, m.getMetallicFactor())).setRoughnessFactor(0.78); }
        const seen = new Set(); for (const m of doc.getRoot().listMaterials()) { const t = m.getBaseColorTexture(); if (!t || seen.has(t)) continue; seen.add(t); const im = t.getImage(); if (im) t.setImage(await paint(Buffer.from(im), leafy ? { r: 3, sat: 1.3, lift: 0.1, passes: 1, level: 0.46 } : { r: 5, coat: COAT[f.slice(0, -4)], level: 0.5 })).setMimeType('image/webp'); }
        await doc.transform(prune({ keepAttributes: false })); doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE }); await io.write(to, doc);
      }
    } catch (e) { console.log('FAILED', f, e.message); fs.copyFileSync(from, to); }
    parentPort.postMessage(fs.statSync(to).size);
  });
}
