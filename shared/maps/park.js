import { Kit, rng } from '../kit.js';

export function park() {
  const k = new Kit('park', {
    name: 'Picnic Park', place: 'A town park, sunny', blurb: 'Hedges, a maze, a playground, a very suspicious car. If a bush has feet, look twice.',
    sky: 'qwantani_sunset_puresky', skyPower: 1, sun: { dir: [-0.7, 0.62, 0.42], color: '#ffe9c4', power: 5.2 }, ambience: 'park', exposure: 0.95, gain: 1.1, outdoor: true, tile: 16,
    bounds: [0, 0, 56, 46], vol: [-3, -3, 59, 49], top: 4.6, step: 'grass', skyLight: [0.62, 0.62, 0.68], groundLight: [0.35, 0.33, 0.2], outside: 2.6, edge: 6, probe: [1.15, 0.75], fog: { color: '#cfe6ee', density: 0.0065 }, grass: true, clouds: true, halo: 0.4,
  });
  const R = rng(77);
  k.floor(-30, -30, 86, 76, 0, 'grass', 0.4, { uv: 1 });
  const path = (x0, z0, x1, z1) => { k.box(x0, 0, z0, x1, 0.012, z1, 'path', { solid: false }); (k.meta.paths ??= []).push([x0, z0, x1, z1]); };
  path(26.6, 0, 29.4, 46); path(0, 21.6, 56, 24.4); path(24, 19, 32, 27); path(29.4, 8, 42, 9.6); path(10, 24.4, 11.6, 38);
  // Boundary: hedge you cannot pass
  const hedge = (x0, z0, x1, z1, h = 1.9) => { k.solids.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, y0: 0, y1: h, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, mat: 'hedge' }); k.fx.push({ type: 'hedge', x: (x0 + x1) / 2, y: 0, z: (z0 + z1) / 2, yaw: 0, w: x1 - x0, d: z1 - z0, h }); };
  hedge(-0.9, -0.9, 56.9, 0.1, 2.4); hedge(-0.9, 45.9, 56.9, 46.9, 2.4); hedge(-0.9, 0.1, 0.1, 45.9, 2.4); hedge(55.9, 0.1, 56.9, 45.9, 2.4);
  // ---- maze (north west), 1.9 m hedges ----
  const M = ['+-+-+-+-+-+-+', '|     |     |', '+ +-+ + +-+ +', '| |     |   |', '+ + +-+-+ +-+', '    |     |  ', '+-+ + + +-+ +', '|   | |     |', '+ +-+ +-+-+ +', '| |       | |', '+ + +-+ + + +', '|     | |   |', '+-+-+ +-+-+-+'];
  const mx = 3, mz = 2.6, c = 2.35, t = 0.55; // cell pitch and hedge thickness
  for (let j = 0; j < M.length; j += 2) { let s = -1; for (let i = 0; i <= 13; i++) { const on = i < 13 && M[j][i] !== ' ' && (i % 2 === 0 ? (M[j][i - 1] === '-' || M[j][i + 1] === '-') : true); if (on && s < 0) s = i; if (!on && s >= 0) { const a = Math.ceil(s / 2), b = Math.floor((i - 1) / 2); if (b > a) hedge(mx + a * c - t / 2, mz + (j / 2) * c - t / 2, mx + b * c + t / 2, mz + (j / 2) * c + t / 2); s = -1; } } }
  for (let i = 0; i < 13; i += 2) { let s = -1; for (let j = 1; j <= 13; j += 2) { const on = j < 13 && M[j][i] === '|'; if (on && s < 0) s = j; if (!on && s >= 0) { const a = (s - 1) / 2, b = (j - 1) / 2; hedge(mx + (i / 2) * c - t / 2, mz + a * c + t / 2, mx + (i / 2) * c + t / 2, mz + b * c - t / 2); s = -1; } } }
  k.prop('concrete_cat_statue', mx + 2.5 * c, mz + 2.5 * c, { s: 3.4, solid: true });
  // ---- bandstand at the crossing ----
  const bx = 28, bz = 23; k.block(bx, bz, 5.4, 5.4, 0.36, 'sleepers'); k.block(bx, bz, 5.6, 5.6, 0.1, 'deck', { y: 0.3 }); for (const [x, z] of [[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]]) k.block(bx + x, bz + z, 0.16, 0.16, 2.6, 'trim', { y: 0.4 });
  k.fx.push({ type: 'roof', x: bx, y: 3, z: bz, yaw: 0, w: 6.4, d: 6.4, h: 1.5, mat: 'rooftile' }); k.solids.push({ x: bx, z: bz, y0: 3, y1: 3.4, hx: 3, hz: 3 }); for (const [x0, z0, x1, z1] of [[-2.5, -2.5, -0.9, -2.5], [0.9, -2.5, 2.5, -2.5], [-2.5, 2.5, -0.9, 2.5], [0.9, 2.5, 2.5, 2.5], [-2.5, -2.5, -2.5, 2.5], [2.5, -2.5, 2.5, 2.5]]) { k.rail(bx + x0, 1.3, bz + z0, bx + x1, 1.3, bz + z1, 'trim', 0.035); const X = x0 !== x1, n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.2); for (let i = 0; i <= n; i++) k.box(bx + x0 + (x1 - x0) * i / n - 0.012, 0.4, bz + z0 + (z1 - z0) * i / n - 0.012, bx + x0 + (x1 - x0) * i / n + 0.012, 1.3, bz + z0 + (z1 - z0) * i / n + 0.012, 'trim', { solid: false }); k.box(bx + x0 - (X ? 0 : 0.04), 0.4, bz + z0 - (X ? 0.04 : 0), bx + x1 + (X ? 0 : 0.04), 1.32, bz + z1 + (X ? 0.04 : 0), 'trim', { draw: false, see: true }); }
  for (const [x, z] of [[28, 19.9], [28, 26.1]]) k.block(x, z, 1.6, 0.45, 0.2, 'sleepers');
  // ---- playground (north east) ----
  k.box(37, 0, 3.4, 52, 0.02, 15.4, 'rubber', { solid: false }); for (const [x0, z0, x1, z1] of [[36.9, 3.3, 52.1, 3.4], [36.9, 15.4, 52.1, 15.5], [36.9, 3.3, 37, 15.5], [52, 3.3, 52.1, 15.5]]) k.box(x0, 0, z0, x1, 0.12, z1, 'sleepers', { solid: false });
  const tx = 45, tz = 7; for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) k.block(tx + x, tz + z, 0.14, 0.14, 3.3, 'playblue'); k.block(tx, tz, 2.5, 2.5, 0.1, 'deck', { y: 1.4 }); k.fx.push({ type: 'roof', x: tx, y: 3.3, z: tz, yaw: 0, w: 3, d: 3, h: 1, mat: 'playred' });
  k.stairs(tx, tz + 3.05, 'n', 1.1, 1.5, 1.8, 0, 'deck', { side: 'playyellow', solidUnder: false }); for (const [x, z, w, d] of [[-1.2, 0, 0.06, 2.4], [0, -1.2, 2.4, 0.06]]) k.block(tx + x, tz + z, w, d, 0.85, 'playyellow', { y: 1.5 });
  k.fx.push({ type: 'slide', x: tx + 1.25, y: 0, z: tz, yaw: 0, l: 3.2, h: 1.5, mat: 'playred' }); for (let i = 0; i < 8; i++) k.box(tx + 1.25 + i * 0.4, 0, tz - 0.35, tx + 1.65 + i * 0.4, 1.4 - i * 0.18, tz + 0.35, 'playred', { draw: false });
  k.fx.push({ type: 'tube', x: 41, y: 0.62, z: 12.6, yaw: Math.PI / 2, l: 2.8, r: 0.62, mat: 'playyellow' }); k.block(41, 12.6, 2.8, 1.25, 1.25, 'playyellow', { draw: false }); k.spot('tube', 41, 12.6, 90, { out: 1.85, eye: 0.6, peek: 1.2, r: 1.8 });
  k.fx.push({ type: 'swing', x: 49, y: 0, z: 12.4, yaw: 0 }); for (const x of [47.3, 50.7]) k.block(x, 12.4, 0.15, 1.5, 2.3, 'playblue', { draw: false, see: true }); k.block(39.6, 5.6, 2.8, 2.8, 0.3, 'sleepers', {}); k.block(39.6, 5.6, 2.5, 2.5, 0.02, 'sand', { y: 0.29, solid: false }); k.prop('football', 40, 5.2, { y: 0.31, solid: false });
  k.prop('painted_wooden_bench', 38, 14.9, { yaw: 180 }); k.prop('painted_wooden_bench', 51.3, 5, { yaw: 270 });
  // ---- garden shed & greenhouse corner (south west) ----
  const sx = 5.2, sz = 33; k.floor(sx - 2.2, sz - 1.8, sx + 2.2, sz + 1.8, 0.1, 'deck', 0.1); const sw = { y: 0.1, h: 2.3, t: 0.1, a: 'sleepers', trim: 'trimdark', skirt: false };
  k.wall(sx - 2.2, sz - 1.8, sx + 2.2, sz - 1.8, { ...sw, open: [{ at: 1.2, w: 1, sill: 1, h: 1.8 }] }); k.wall(sx - 2.2, sz + 1.8, sx + 2.2, sz + 1.8, { ...sw, open: [{ at: 1, w: 1.0, h: 2 }] }); k.wall(sx - 2.2, sz - 1.8, sx - 2.2, sz + 1.8, sw); k.wall(sx + 2.2, sz - 1.8, sx + 2.2, sz + 1.8, { ...sw, open: [{ at: 1.8, w: 1, h: 2 }] });
  k.fx.push({ type: 'gable', x: sx, y: 2.4, z: sz, yaw: 0, w: 5, d: 4.2, h: 1.1, mat: 'rooftile', end: 'sleepers' }); k.solids.push({ x: sx, z: sz, y0: 2.4, y1: 2.6, hx: 2.4, hz: 2 });
  k.prop('WoodenTable_01', sx + 0.4, sz - 1.4, { y: 0.1, see: true }); k.prop('watering_can_metal_01', sx + 0.6, sz - 1.4, { y: 0.65, solid: false }); k.wardrobe(sx - 1.8, sz - 0.5, 90, { y: 0.1, w: 1, mat: 'sleepers', h: 1.95 }); k.prop('ladder_sectioned_01', sx - 0.5, sz - 1.65, { y: 0.1, solid: false }); k.prop('cement_bag', sx + 1.7, sz + 1.3, { y: 0.1 });
  k.prop('covered_car', 12.6, 40.4, { yaw: 96, s: 1.05 }); k.spot('car', 12.6, 40.4, 186, { out: 1.5, eye: 0.7, peek: 1.12, r: 2 }); k.box(9, 0, 37.6, 17, 0.014, 43.4, 'path', { solid: false }); k.prop('bin_rust', 8.6, 38.4); k.prop('trashbag', 8.4, 39.2); k.prop('hand_truck', 7.6, 35.4, { yaw: 40, solid: false }); k.prop('garden_gnome', 8, 31.4, { yaw: 60, s: 1.1 }); k.prop('garden_gnome', 21.3, 40.8, { yaw: 200 });
  for (const [x, z, y] of [[3, 37.5, 0], [4.6, 37.5, 0], [3, 39.6, 0], [4.6, 39.6, 0], [3, 41.7, 0], [4.6, 41.7, 0]]) { k.prop('planter_box_02', x, z, { yaw: y, s: 1.1 }); k.prop('fern', x - 0.3, z, { y: 0.4, solid: false, s: 1.1, yaw: x * 77 }); k.prop('fern', x + 0.3, z, { y: 0.4, solid: false, s: 0.9, yaw: z * 57 }); }
  // ---- pond (south east) ----
  k.fx.push({ type: 'pond', x: 43, y: 0, z: 35, yaw: 0, w: 13, d: 8.6 }); k.solids.push({ x: 43, z: 35, y0: -1, y1: 0.9, hx: 4.9, hz: 2.4, see: true }, { x: 43, z: 35, y0: -1, y1: 0.9, hx: 3, hz: 3.7, see: true }); k.meta.pond = [43, 35, 6.6, 4.4];
  for (let i = 0; i < 17; i++) { const a = (i / 17) * 6.283 + R() * 0.2, x = 43 + Math.cos(a) * 6.7, z = 35 + Math.sin(a) * 4.5; k.prop(['rock_a', 'rock_b', 'rock_c'][i % 3], x, z, { s: 0.3 + R() * 0.28, yaw: R() * 360, y: -0.08 }); }
  k.prop('rock_c', 51.6, 40.4, { s: 1.2 }); k.prop('rock_a', 53.4, 41.6, { s: 0.9, yaw: 40 }); k.prop('rock_b', 50.6, 42.6, { s: 0.85, yaw: 80 }); k.prop('dead_tree_trunk', 36.4, 41, { yaw: 25, s: 1.4, h: 0.4 }); k.prop('tree_stump_01', 34.2, 38.4);
  // ---- picnic lawn ----
  for (const [x, z, y] of [[17, 31, 10], [21, 35, 80], [36, 18.4, 0]]) k.prop('wooden_picnic_table', x, z, { yaw: y, s: 0.92, solid: [1.6, 0.72, 2.1], see: true }); k.prop('stone_fire_pit', 17.6, 36.2, { solid: true }); k.prop('outdoor_table_chair_set_01', 33.4, 28.6, { yaw: 60, see: true });
  k.box(18, 0, 28, 24.4, 0.85, 28.45, 'castle'); k.box(17.95, 0.85, 27.95, 24.45, 0.95, 28.5, 'marble'); k.box(34, 0, 30.4, 34.45, 0.85, 36, 'castle').box(33.95, 0.85, 30.35, 34.5, 0.95, 36.05, 'marble'); k.prop('gothic_statue', 21, 25.8 + 0.6, { s: 1.1, y: 0 });
  // ---- bushes to dive into ----
  const bush = (x, z, yaw, s = 0.72, id = 'bush_a') => { k.prop(id, x, z, { s, yaw: R() * 360, solid: false }); k.prop('bush_b', x + 0.3, z - 0.2, { s: s * 0.85, yaw: R() * 360, solid: false }); k.solids.push({ x, z, y0: 0, y1: 1.5, hx: 0.6, hz: 0.6, mat: 'hedge' }); k.spot('bush', x, z, yaw, { out: 1.25, eye: 0.95, peek: 0.45, r: 1.9 }); };
  bush(22.4, 12.6, 90); bush(34.6, 12.4, 0); bush(20.4, 41.6, 180); bush(33, 42.8, 270); bush(51.4, 19, 270); bush(53.4, 28.4, 270); bush(2.4, 27, 90); bush(37.4, 27.6, 180); bush(23.4, 4.6, 90); bush(47.6, 43.6, 180); bush(14.2, 27.6, 0); bush(32.2, 3.6, 270);
  // ---- trees ----
  const tree = (id, x, z, s = 1) => { k.prop(id, x, z, { s, yaw: R() * 360, solid: false }); k.solids.push({ x, z, y0: 0, y1: 5, hx: 0.3 * s, hz: 0.3 * s, yaw: 0.7, mat: 'walnut' }); };
  for (const [id, x, z, s] of [['oak_b', 20.6, 8.6, 1], ['oak_a', 33, 16, 0.95], ['ash_a', 38.6, 22, 0.9], ['oak_a', 48.4, 24.8, 1.05], ['pine_a', 53, 33.6, 1.1], ['pine_b', 50, 30.4, 1.2], ['pine_a', 53.6, 37, 1], ['oak_b', 24, 32.4, 0.9], ['ash_a', 14, 34, 0.85], ['pine_b', 21.6, 44, 1.1], ['aspen_a', 35.6, 44, 1], ['aspen_a', 38, 43, 0.9], ['aspen_a', 31.6, 33.4, 0.95], ['oak_a', 6, 24 + 4.6, 0.8], ['pine_a', 25, 16, 0.9], ['ash_a', 41.6, 27 - 1.4, 0.7], ['aspen_a', 35, 5, 0.95], ['pine_b', 54, 12, 1]]) tree(id, x, z, s);
  for (let i = 0; i < 34; i++) { const a = (i / 34) * 6.283 + R() * 0.12, r = 1 + R() * 0.18; k.prop(['oak_a', 'pine_a', 'oak_b', 'ash_a'][i % 4], 28 + Math.cos(a) * 38 * r, 23 + Math.sin(a) * 32 * r, { s: 0.95 + R() * 0.35, yaw: R() * 360, solid: false, far: true }); }
  // lamps & benches along the paths
  for (const [x, z] of [[25.9, 10], [30.1, 34], [14, 20.9], [42, 25.1], [25.9, 40]]) { k.prop('street_lamp_01', x, z, { solid: [0.2, 3.8, 0.2] }); k.lamp(x, 3.45, z, '#ffd08a', 5, { glow: 0.11 }); }
  for (const [x, z, y] of [[25.8, 14, 90], [30.2, 38, 270], [18, 20.9, 0], [46, 20.9, 0], [8, 25, 180]]) k.prop('painted_wooden_bench', x, z, { yaw: y, s: 1.15 });
  for (let i = 0; i < 26; i++) { const x = 1.2 + R() * 53, z = 1.2 + R() * 43; if ((x < 19 && z < 18) || (x > 36 && z < 17) || (Math.abs(x - 28) < 5) || Math.abs(z - 23) < 2.4) continue; k.prop(R() > 0.5 ? 'fern' : 'shrub_a', x, z, { solid: false, s: 0.8 + R() * 0.7, yaw: R() * 360 }); }
  k.setBase(28, 23, 0, 0.4); for (let i = 0; i < 12; i++) k.spawn(26.6 + (i % 4) * 0.93, 21.6 + Math.floor(i / 4) * 1.2, (i * 90) % 360, 0.4);
  return k.done();
}
