import { Kit, rng } from '../kit.js';

export function museum() {
  const k = new Kit('museum', {
    name: 'Closed Mondays', place: 'A museum, after the guards go home', blurb: 'Marble floors carry every footstep. Stand very still and you could be a priceless vase.',
    sky: 'qwantani_night_puresky', skyPower: 0.14, sun: null, ambience: 'museum', flashlight: true, exposure: 1.05, gain: 1.8, dust: true, halo: 0.7, mood: [0.88, 0.84],
    beam: { dir: [0.34, -0.82, 0.3], color: '#86a4ff', floor: 2.6, air: 0.07 }, skylights: [[11.2, 9.2, 22.8, 16.8, 5.35]], key: { dir: [0.26, 1, 0.18], color: '#dfe6ff', power: 1.25, storeys: [[0, 5.2]] },
    bounds: [0, 0, 34, 26], vol: [0.3, 0.3, 33.7, 25.7], top: 5.1, step: 'marble', skyLight: [0.12, 0.17, 0.32], groundLight: [0.03, 0.04, 0.06], probe: [0.55, 0.55], outside: 2,
  });
  const H = 4.2, R = rng(8), D = (at, w = 1.8) => ({ at, w, h: 2.7, frame: 0.14, mat: 'trimdark' }), W = (at, w = 1.6) => ({ at, w, sill: 1.5, h: 3.4 });
  k.floor(0, 0, 34, 26, 0, 'marblefloor');
  for (const [x0, z0, x1, z1] of [[0, 0, 34, 9], [0, 17, 34, 26], [0, 9, 11, 17], [23, 9, 34, 17]]) k.box(x0, H, z0, x1, H + 0.2, z1, 'ceiling');
  // Glazed roof over the central hall
  k.box(11, H + 0.2, 9, 23, 5.4, 9.1, 'plaster'); k.box(11, H + 0.2, 16.9, 23, 5.4, 17, 'plaster'); k.box(11, H + 0.2, 9, 11.1, 5.4, 17, 'plaster'); k.box(22.9, H + 0.2, 9, 23, 5.4, 17, 'plaster');
  k.box(11, 5.4, 9, 23, 5.42, 17, 'glass', { see: true }); for (let x = 11; x <= 23; x += 1.5) k.box(x - 0.04, 5.36, 9, x + 0.04, 5.46, 17, 'black', { solid: false }); for (let z = 9; z <= 17; z += 2) k.box(11, 5.36, z - 0.04, 23, 5.46, z + 0.04, 'black', { solid: false });
  const out = { h: H, t: 0.3, trim: 'trimdark' };
  // Rooms: antiquities (NW), sea (N), armoury (NE), east wing (E), porcelain (SE), entrance (S), natural history (SW), store (W)
  k.wall(-0.15, 0, 12, 0, { ...out, a: 'castle', b: 'galleryred', open: [W(4), W(8.5)] }); k.wall(12, 0, 23, 0, { ...out, a: 'castle', b: 'galleryblue', open: [W(3), W(8)] }); k.wall(23, 0, 34.15, 0, { ...out, a: 'castle', b: 'castle', open: [W(5.5)] });
  k.wall(-0.15, 26, 11, 26, { ...out, a: 'gallerygreen', b: 'castle', open: [W(4), W(8.5)] }); k.wall(11, 26, 23, 26, { ...out, a: 'museumwall', b: 'castle' }); k.wall(23, 26, 34.15, 26, { ...out, a: 'galleryblue', b: 'castle', open: [W(3), W(8)] });
  k.wall(0, 0, 0, 9, { ...out, a: 'castle', b: 'galleryred', open: [W(4.5)] }); k.wall(0, 9, 0, 17, { ...out, a: 'castle', b: 'concretewall' }); k.wall(0, 17, 0, 26, { ...out, a: 'castle', b: 'gallerygreen', open: [W(4.5)] });
  k.wall(34, 0, 34, 9, { ...out, a: 'castle', b: 'castle', open: [W(4.5)] }); k.wall(34, 9, 34, 17, { ...out, a: 'galleryred', b: 'castle', open: [W(4)] }); k.wall(34, 17, 34, 26, { ...out, a: 'galleryblue', b: 'castle', open: [W(4.5)] });
  const inn = { h: H, t: 0.3, trim: 'trimdark' };
  k.wall(0, 9, 11, 9, { ...inn, a: 'galleryred', b: 'concretewall', open: [D(8.6, 1.2)] }); k.wall(11, 9, 23, 9, { ...inn, a: 'galleryblue', b: 'museumwall', open: [D(6, 2.6)] }); k.wall(23, 9, 34, 9, { ...inn, a: 'castle', b: 'galleryred', open: [D(5.5)] });
  k.wall(0, 17, 11, 17, { ...inn, a: 'concretewall', b: 'gallerygreen', open: [D(2.6, 1.2)] }); k.wall(11, 17, 23, 17, { ...inn, a: 'museumwall', b: 'museumwall', open: [D(6, 3)] }); k.wall(23, 17, 34, 17, { ...inn, a: 'galleryred', b: 'galleryblue', open: [D(6.5)] });
  k.wall(12, 0, 12, 9, { ...inn, a: 'galleryred', b: 'galleryblue', open: [D(4.4)] }); k.wall(23, 0, 23, 9, { ...inn, a: 'galleryblue', b: 'castle', open: [D(4.4)] });
  k.wall(11, 9, 11, 17, { ...inn, a: 'concretewall', b: 'museumwall', open: [D(5.6, 1.2)] }); k.wall(23, 9, 23, 17, { ...inn, a: 'museumwall', b: 'galleryred', open: [D(4)] });
  k.wall(11, 17, 11, 26, { ...inn, a: 'gallerygreen', b: 'museumwall', open: [D(5)] }); k.wall(23, 17, 23, 26, { ...inn, a: 'museumwall', b: 'galleryblue', open: [D(5)] });

  const plinth = (x, z, h = 1, w = 0.6, m = 'marble') => { k.block(x, z, w, w, h, m); k.block(x, z, w + 0.12, w + 0.12, 0.1, m); k.block(x, z, w + 0.08, w + 0.08, 0.05, m, { y: h, solid: false }); return h + 0.05; };
  const on = (id, x, z, h, o = {}, w, m) => { const y = plinth(x, z, h, w, m); k.prop(id, x, z, { y, solid: false, ...o }); };
  const vitrine = (x, z, w, d, id, o = {}) => { k.block(x, z, w, d, 0.8, 'walnut'); k.box(x - w / 2 + 0.03, 0.8, z - d / 2 + 0.03, x + w / 2 - 0.03, 1.7, z + d / 2 - 0.03, 'glass', { see: true }); k.block(x, z, w, d, 0.04, 'walnut', { y: 1.7, solid: false }); if (id) k.prop(id, x, z, { y: 0.81, solid: false, ...o }); };
  const column = (x, z) => { k.fx.push({ type: 'column', x, y: 0, z, yaw: 0, h: H + 0.05, r: 0.27, mat: 'marble' }); k.block(x, z, 0.5, 0.5, H, 'marble', { draw: false }); };
  // ---- central hall ----
  for (const x of [12.6, 15.4, 18.6, 21.4]) for (const z of [10.3, 15.7]) column(x, z);
  k.block(17, 13, 4.2, 1.9, 0.6, 'marble'); k.block(17, 13, 4.5, 2.2, 0.12, 'marble'); k.prop('dutch_ship_medium', 17, 13, { y: 0.6, s: 0.155, solid: false }); k.box(15.2, 0.6, 12.5, 18.8, 1.5, 13.5, 'walnut', { draw: false, see: true });
  for (const [x, z] of [[12.4, 13], [21.6, 13]]) k.prop('painted_wooden_bench', x, z, { yaw: x < 17 ? 90 : 270 });
  // ---- antiquities ----
  for (const [x, z, id, s, y] of [[2, 2, 'marble_bust_01', 1.5, 45], [2, 5.4, 'lion_head', 1.8, 90], [2, 7.6, 'marble_bust_01', 1.5, 100], [5, 1.6, 'bull_head', 1.9, 0], [8, 1.6, 'marble_bust_01', 1.5, 0], [10.4, 1.7, 'lion_head', 1.8, 315]]) on(id, x, z, 1, { s, yaw: y });
  k.block(6, 5, 1.9, 1.9, 0.5, 'marble'); k.prop('gothic_statue', 6, 5, { y: 0.5, s: 1.15, solid: [1.2, 1.9, 1.2], yaw: 20 }); on('horse_statue_01', 9.4, 5.8, 0.9, { s: 5, yaw: 220 }, 0.9); k.block(9.4, 5.8, 0.8, 0.6, 1.1, 'marble', { y: 0.95, draw: false });
  // sarcophagus
  k.block(3.6, 8, 2.4, 0.9, 0.85, 'castle'); k.block(3.6, 8, 2.55, 1.02, 0.14, 'marble', { y: 0.85 }); k.spot('chest', 3.6, 8, 180, { out: 1.0, eye: 0.75, peek: 0.42, r: 1.6 });
  // ---- sea room ----
  vitrine(14.6, 2.2, 1.6, 0.8, 'dutch_ship_medium', { s: 0.034 }); vitrine(20.4, 2.2, 1.6, 0.8, 'dutch_ship_medium', { s: 0.034, yaw: 180 }); k.block(17.5, 4.4, 1.7, 2.2, 0.45, 'black'); k.prop('bronze_whale_statue', 17.5, 4.4, { y: 0.45, s: 1.7, solid: [0.9, 1.6, 1.6], yaw: 30 }); on('bronze_shark_statue', 13.4, 6.8, 0.95, { s: 1.4, yaw: 45 }, 0.75); on('bronze_shark_statue', 21.7, 6.8, 0.95, { s: 1.4, yaw: 315 }, 0.75);
  k.prop('wine_barrel_01', 13, 8.2); k.prop('wine_barrel_01', 13.85, 8.3); k.prop('treasure_chest', 21.6, 8.2, { yaw: 180, s: 1.4 }); k.spot('chest', 21.6, 8.2, 180, { out: 0.85, eye: 0.7, peek: 0.32 }); k.wardrobe(12.6, 1.3, 90, { w: 1.1, mat: 'walnut' });
  // ---- armoury ----
  for (const x of [25, 27.6, 30.2, 32.6]) k.prop('kite_shield', x, 0.24, { y: 1.35, solid: false, s: 1.05 }); k.prop('cannon_01', 26.4, 4.2, { yaw: 65, s: 1.15 }); k.prop('cannon_01', 31, 4.4, { yaw: 300, s: 1.15 }); k.prop('large_castle_door', 33.72, 7.2, { yaw: 270, s: 0.95, solid: false }); k.prop('wooden_military_crate', 24.1, 7.9); k.prop('wooden_military_crate', 24.1, 7.9, { y: 0.46, yaw: 8 }); k.prop('wine_barrel_01', 33.1, 1); k.prop('wine_barrel_01', 32.4, 0.9, {});
  k.fx.push({ type: 'curtain', x: 24.4, y: 0, z: 0.45, yaw: 0, w: 2, h: 3, mat: 'velvet', spot: k.spots.length }); k.spot('curtain', 24.4, 0.45, 0, { out: 0.8, eye: 1.5, peek: 0.12 }); k.prop('spinning_wheel_01', 28.8, 6.9, { yaw: 40 });
  // ---- east wing: furniture of a merchant's house ----
  k.prop('chinese_sofa', 32.9, 12.4, { yaw: 270 }); k.prop('chinese_cabinet', 25.2, 9.6, {}); k.prop('chinese_screen_panels', 28.9, 11.4, { yaw: 15, s: 1.35 }); k.prop('chinese_screen_panels', 26.6, 14.6, { yaw: 100, s: 1.35 }); k.prop('chinese_cabinet', 32, 9.6, {}); k.wardrobe(24.0, 15.6, 90, { w: 1.4, mat: 'walnut', h: 2.2 }); k.prop('chinese_chandelier', 28.5, 13, { y: H - 1, s: 1.1, solid: false }); vitrine(30.4, 14.4, 1.1, 1.1, 'antique_ceramic_vase_01', { s: 1.5 }); k.prop('CoffeeTable_01', 31.4, 12.4, { yaw: 90, s: 0.9 }); k.prop('tea_set_01', 31.4, 12.4, { y: 0.47, yaw: 90, solid: false }); k.block(30.5, 12.6, 4, 2.6, 0.012, 'rug', { solid: false });
  // ---- porcelain & timepieces ----
  for (const [x, z, id, s] of [[25, 19, 'antique_ceramic_vase_01', 1.6], [27.4, 19.6, 'ceramic_vase_01', 1.8], [32.4, 19, 'brass_vase_01', 1.2], [25, 24.4, 'ceramic_vase_02', 1.9], [28.2, 24.6, 'antique_ceramic_vase_01', 1.6]]) on(id, x, z, 0.95, { s }, 0.55);
  k.prop('vintage_grandfather_clock_01', 33.6, 21.3, { yaw: 270, s: 1.1 }); k.prop('vintage_grandfather_clock_01', 33.6, 23, { yaw: 270, s: 1.1 }); vitrine(29.6, 21.8, 2, 0.9, 'vintage_spacecraft_instrument', { s: 1.6 }); k.prop('GothicCabinet_01', 31.6, 25.2, { yaw: 180 }); k.spot('wardrobe', 31.6, 25.2, 180, { out: 0.95, eye: 1.4, peek: 0.5 });
  k.fx.push({ type: 'curtain', x: 24.6, y: 0, z: 25.55, yaw: Math.PI, w: 2, h: 3, mat: 'velvet', spot: k.spots.length }); k.spot('curtain', 24.6, 25.55, 180, { out: 0.8, eye: 1.5, peek: 0.12 });
  // ---- entrance ----
  k.box(14.6, 0, 20.4, 19.4, 1.05, 21.2, 'marble'); k.box(14.5, 1.05, 20.3, 19.5, 1.12, 21.3, 'walnut'); k.spot('desk', 17, 20.8, 180, { out: 0.95, eye: 0.6, peek: 0.38 }); k.prop('Chandelier_02', 17, 22.6, { y: H - 1.7, s: 2, solid: false }); k.block(17, 25.82, 3, 0.1, 3, 'trimdark', { solid: false }); k.block(16.97, 25.76, 0.03, 0.04, 2.9, 'black', { solid: false });
  for (const x of [12, 22]) { column(x + (x < 17 ? 0.2 : -0.2), 24.6); k.prop('pachira_tall', x + (x < 17 ? 0.2 : -0.2), 18.1, { solid: [0.4, 1.9, 0.4] }); } k.block(17, 23.6, 3.2, 3.4, 0.012, 'rug', { solid: false }); k.prop('Ottoman_01', 13.6, 23, { yaw: 90 }); k.prop('Ottoman_01', 20.6, 23, { yaw: 90 });
  // ---- natural history ----
  k.prop('rock_c', 5.5, 21.4, { s: 0.8, h: 1.2 }); for (const [x, z] of [[4.2, 20.6], [6.8, 20.4], [6.6, 22.6], [4.4, 22.4]]) k.prop('fern', x, z, { solid: false, s: 1.5, yaw: R() * 360 }); k.prop('pachira_tall', 5.5, 20.2, { solid: false, s: 1.2 }); k.block(5.5, 21.4, 4.4, 3.8, 0.14, 'forest'); k.block(5.5, 21.4, 4.6, 4, 0.12, 'walnut');
  vitrine(1.4, 19.8, 0.8, 1.8, 'carved_wooden_elephant', { s: 5, yaw: 90 }); vitrine(1.4, 23.4, 0.8, 1.8, 'bronze_shark_statue', { s: 1 }); vitrine(9.6, 19, 1.6, 0.8, 'industrial_microscope'); k.wardrobe(9.8, 25.3, 180, { w: 1.4, mat: 'walnut' }); k.prop('dead_tree_trunk', 5.6, 22.9, { y: 0.14, solid: false, s: 0.9, yaw: 10 });
  // ---- store room ----
  for (const [x, z, y, n] of [[1.2, 10.2, 0, 3], [1.4, 11.4, 90, 2], [4.4, 10, 5, 2], [7.4, 15.6, 0, 3], [8.9, 15.7, 4, 2]]) for (let i = 0; i < n; i++) k.prop('wooden_military_crate', x, z, { y: i * 0.51, yaw: y, s: 1.1 });
  k.box(4.5, 0.05, 12.4, 6, 1.5, 13.8, 'pallet'); k.spot('crate', 5.25, 13.1, 180, { out: 1.2, eye: 0.9, peek: 0.68 }); k.prop('steel_frame_shelves_03', 0.6, 14.4, { yaw: 90 }); k.prop('worn_metal_rack', 6.2, 9.6, {}); k.prop('hand_truck', 7.6, 12, { yaw: 60, solid: false }); k.prop('marble_bust_01', 8.6, 10.2, { s: 1.4, yaw: 200 }); k.prop('ladder_sectioned_01', 9.9, 9.4, { solid: false, s: 1.3 });
  for (const [x, z, s] of [[2.9, 15.9, 1.8], [2.9, 15.9, 1.5]]) k.prop('cardboard_box_01', x, z, { y: s === 1.5 ? 0.6 : 0, s });
  k.spot('cupboard', 25.2, 9.6, 0, { out: 0.95, eye: 1.0, peek: 0.42 }); k.spot('cupboard', 32, 9.6, 0, { out: 0.95, eye: 1.0, peek: 0.42 }); k.spot('barrel', 13.85, 8.3, 180, { out: 0.9, eye: 0.85, peek: 0.3, r: 1.2 });
  for (const [x, z] of [[1.6, 25.55], [14, 25.55]]) { k.fx.push({ type: 'curtain', x, y: 0, z, yaw: Math.PI, w: 2, h: 3, mat: 'velvet', spot: k.spots.length }); k.spot('curtain', x, z, 180, { out: 0.8, eye: 1.5, peek: 0.12 }); }
  // paintings
  const art = (x, z, yaw, id = 'fancy_picture_frame_01', s = 2.6, y = 1.4) => { k.prop(id, x, z, { yaw, y, s, solid: false }); k.lamp(x + Math.sin(yaw * Math.PI / 180) * 0.55, y + s * 0.5 + 0.35, z + Math.cos(yaw * Math.PI / 180) * 0.55, '#ffdcae', 1.5); };
  art(11.78, 1.8, 270); art(11.78, 7.2, 270, 'fancy_picture_frame_02', 2.2); art(0.24, 1.9, 90, 'fancy_picture_frame_02', 2.2); art(12.22, 7.2, 90, 'fancy_picture_frame_02', 2); art(33.76, 15.6, 270); art(23.22, 10.8, 90, 'fancy_picture_frame_02', 2); art(0.24, 24.9, 90); art(10.78, 19, 270, 'fancy_picture_frame_02', 2.2); art(23.22, 24, 90, 'fancy_picture_frame_01', 2.2); art(33.76, 18.4, 270);
  // light
  const spot = (x, z, p = 6, c = '#ffdcae') => k.lamp(x, H - 0.25, z, c, p, { glow: 0.05 });
  spot(6, 5, 9); spot(17.5, 4.4, 9, '#cfe0ff'); spot(28.6, 4.3, 7); spot(17, 22.8, 11, '#ffd49a'); spot(5.5, 21.4, 9, '#dff0c8'); spot(29.6, 21.8, 7); k.lamp(28.5, H - 0.7, 13, '#ffb066', 8, { glow: 0.08 }); k.lamp(5.4, 3.2, 14.6, '#ffe3b5', 3, { glow: 0.07, flicker: 0.5 }); k.lamp(10.6, 2.95, 14.6, '#77e0a0', 1.1, { glow: 0.04 }); k.lamp(17, 4.9, 13, '#9db9ff', 7);
  k.setBase(17, 24.3, 180); for (let i = 0; i < 12; i++) k.spawn(14.4 + (i % 6) * 1.05, 22 + (i > 5 ? 1.7 : 0), 180);
  k.box(-30, -0.35, -30, 64, -0.22, 56, 'grass', { solid: false }); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; k.prop(i % 2 ? 'oak_a' : 'pine_a', 17 + Math.cos(a) * 28, 13 + Math.sin(a) * 23, { y: -0.3, solid: false, yaw: R() * 360 }); }
  return k.done();
}
