// CC0 surface textures and skies from Poly Haven -> public/tex/<name>_{c,n,r}.webp and public/sky/*.hdr
import fs from 'node:fs';
import sharp from 'sharp';
const UA = { headers: { 'User-Agent': 'game-asset-fetch' } };
const TEX = ['herringbone_parquet', 'laminate_floor_02', 'interior_tiles', 'square_tiles', 'long_white_tiles', 'painted_plaster_wall', 'white_plaster_02', 'grey_plaster_03', 'blue_plaster_wall',
  'terrazzo_tiles', 'floor_tiles_06', 'brick_wall_006', 'red_brick_03', 'leafy_grass', 'forest_ground_04', 'gravel_floor', 'corrugated_iron', 'corrugated_iron_02', 'box_profile_metal_sheet', 'concrete_floor_worn_001', 'concrete_wall_008',
  'dark_wooden_planks', 'wood_planks_grey', 'weathered_planks', 'marble_tiles', 'marble_01', 'dirty_carpet', 'fabric_pattern_07', 'metal_plate', 'wood_floor_deck', 'grey_roof_tiles_02', 'patterned_brick_wall', 'oak_veneer_01', 'rubber_tiles', 'concrete_pavement', 'decrepit_wallpaper', 'quatrefoil_jacquard_fabric', 'castle_brick_02_white'];
const SKY = ['kloppenheim_06_puresky', 'qwantani_sunset_puresky', 'qwantani_dusk_2_puresky', 'qwantani_night_puresky', 'kloofendal_48d_partly_cloudy_puresky', 'rosendal_park_sunset_puresky'];
fs.mkdirSync('public/tex', { recursive: true }); fs.mkdirSync('public/sky', { recursive: true });
const get = async (u) => { const r = await fetch(u, UA); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; };
await Promise.all(TEX.map(async (id) => {
  if (fs.existsSync(`public/tex/${id}_r.webp`)) return;
  try {
    const f = await (await get(`https://api.polyhaven.com/files/${id}`)).json();
    const pick = (...k) => { for (const x of k) if (f[x]?.['1k']?.jpg) return f[x]['1k'].jpg.url; };
    const maps = { c: pick('Diffuse', 'diffuse', 'col_1', 'coll1', 'col_01'), n: pick('nor_gl'), r: pick('Rough', 'rough', 'arm') };
    for (const [k, u] of Object.entries(maps)) {
      if (!u) { console.log(id, 'no', k, Object.keys(f)); continue; }
      const px = k === 'r' ? 512 : 1024;
      await sharp(Buffer.from(await (await get(u)).arrayBuffer())).resize(px, px).webp({ quality: k === 'c' ? 76 : 70 }).toFile(`public/tex/${id}_${k}.webp`);
    }
  } catch (e) { console.log('FAILED', id, e.message); }
}));
await Promise.all(SKY.map(async (id) => {
  if (fs.existsSync(`public/sky/${id}.hdr`)) return;
  const f = await (await get(`https://api.polyhaven.com/files/${id}`)).json();
  fs.writeFileSync(`public/sky/${id}.hdr`, Buffer.from(await (await get(f.hdri['1k'].hdr.url)).arrayBuffer()));
}));
// Neutral, evenly bright versions of surfaces that maps tint to any colour.
const NEUTRAL = { white_plaster_02: 205, painted_plaster_wall: 200, quatrefoil_jacquard_fabric: 215, corrugated_iron_02: 190, box_profile_metal_sheet: 190 };
await Promise.all(Object.entries(NEUTRAL).map(async ([id, target]) => {
  const src = sharp(`public/tex/${id}_c.webp`).removeAlpha().greyscale(), { channels: [c] } = await src.clone().stats(), k = Math.min(1.35, 30 / Math.max(6, c.stdev));
  await src.linear(k, target - c.mean * k).webp({ quality: 78 }).toFile(`public/tex/${id}-n_c.webp`);
  for (const m of ['n', 'r']) if (fs.existsSync(`public/tex/${id}_${m}.webp`)) fs.copyFileSync(`public/tex/${id}_${m}.webp`, `public/tex/${id}-n_${m}.webp`);
}));
