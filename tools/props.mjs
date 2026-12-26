// Downloads CC0 models from Poly Haven, simplifies them for phones and writes public/props/*.glb
// plus shared/propsizes.js (bounding boxes that collision and level layout use).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, flatten, join, weld, simplify, prune, quantize, reorder, textureCompress, getBounds } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { PROPS } from './proplist.mjs';

const UA = { headers: { 'User-Agent': 'game-asset-fetch' } };
const CACHE = '.cache/ph';
const OUT = 'public/props';
fs.mkdirSync(OUT, { recursive: true });
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const sizesPath = 'shared/propsizes.js';
const sizes = fs.existsSync(sizesPath) ? (await import('../' + sizesPath)).default : {};
const only = process.argv.slice(2).filter((a) => !a.startsWith('-'));

async function download(id) {
  if (id.startsWith('tree:')) return `.cache/trees/${id.slice(5)}.glb`; // made by tools/trees.mjs
  const dir = path.join(CACHE, id);
  const main = path.join(dir, `${id}.gltf`);
  if (fs.existsSync(main)) return main;
  const files = await (await fetch(`https://api.polyhaven.com/files/${id}`, UA)).json();
  const g = files.gltf?.['1k']?.gltf;
  if (!g) throw new Error('no gltf');
  const jobs = Object.entries(g.include ?? {}).map(([p, f]) => [path.join(dir, p), f.url]);
  await Promise.all(jobs.map(async ([p, url]) => {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, Buffer.from(await (await fetch(url, UA)).arrayBuffer()));
  }));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(main, Buffer.from(await (await fetch(g.url, UA)).arrayBuffer()));
  return main;
}

const tris = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())
  .reduce((n, p) => n + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0);

async function build([id, opt]) {
  const out = `${OUT}/${id}.glb`;
  if (fs.existsSync(out) && sizes[id] && !process.argv.includes('--force')) return;
  const doc = await io.read(await download(opt.src ?? id));
  const root = doc.getRoot();
  // Some assets ship several variants laid out side by side: keep the requested one, centred.
  const scene = root.listScenes()[0];
  if (opt.pick) {
    const kids = scene.listChildren();
    const keep = kids.filter((k) => opt.pick.test(k.getName()));
    if (!keep.length) throw new Error(`pick ${opt.pick} not in ${kids.map((k) => k.getName())}`);
    kids.filter((k) => !keep.includes(k)).forEach((k) => k.dispose());
  }
  await doc.transform(prune());
  for (const m of root.listMaterials()) m.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]);
  const before = tris(doc);
  const target = opt.tris ?? 4000;
  await doc.transform(dedup({ propertyTypes: [PropertyType.MATERIAL, PropertyType.TEXTURE] }), flatten(), join({ keepNamed: false }), weld());
  if (before > target) {
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: target / before, error: opt.err ?? 0.02 }));
    if (tris(doc) > target * 1.6) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: target / tris(doc), error: 0.12 }));
  }
  const b = getBounds(scene);
  const c = opt.rooted ? [0, 0, 0] : [(b.min[0] + b.max[0]) / 2, b.min[1], (b.min[2] + b.max[2]) / 2];
  // Origin at the centre of the footprint, on the floor.
  for (const n of scene.listChildren()) { const t = n.getTranslation(); n.setTranslation([t[0] - c[0], t[1] - c[1], t[2] - c[2]]); }
  sizes[id] = [0, 1, 2].map((i) => +(b.max[i] - b.min[i]).toFixed(3));
  const px = opt.tex ?? 512;
  await doc.transform(
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /baseColor/, resize: [px, px], quality: 82 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(?!baseColor)/, resize: [px / 2, px / 2], quality: 78 }),
    reorder({ encoder: MeshoptEncoder }), quantize(),
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(out, doc);
  console.log(id.padEnd(32), `${before | 0} -> ${tris(doc) | 0} tris`, `${(fs.statSync(out).size / 1024) | 0} KB`, sizes[id].join(' x '));
}

const list = Object.entries(PROPS).filter(([id]) => !only.length || only.includes(id));
let i = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (i < list.length) { const p = list[i++]; try { await build(p); } catch (e) { console.log('FAILED', p[0], e.message); } }
}));
fs.writeFileSync(sizesPath, '// Generated by tools/props.mjs\nexport default ' + JSON.stringify(Object.fromEntries(Object.entries(sizes).sort()), null, 0).replace(/\],/g, '],\n') + ';\n');
const total = fs.readdirSync(OUT).reduce((n, f) => n + fs.statSync(`${OUT}/${f}`).size, 0);
console.log('total', (total / 1e6).toFixed(1), 'MB');
