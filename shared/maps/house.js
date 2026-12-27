import { Kit, rng } from '../kit.js';

export function house() {
  const k = new Kit('house', {
    name: 'Number Nine', place: 'A family house at dusk', blurb: 'Two floors, a wardrobe in every wrong place, and boxes nobody remembers buying.',
    sky: 'qwantani_dusk_2_puresky', skyPower: 0.5, sun: null, ambience: 'house', flashlight: false, exposure: 1.0, gain: 1.75, dust: true, fog: null, halo: 0.5, mood: [0.76, 0.75],
    beam: { dir: [0.74, -0.4, 0.54], color: '#ffb24a', floor: 7, air: 0.17 }, key: { dir: [0.3, 1, 0.2], color: '#ffe2c4', power: 1.5, storeys: [[0, 2.66], [2.95, 5.66]] },
    bounds: [0, 0, 15, 11], vol: [0.25, 0.25, 14.75, 10.75], top: 5.55, step: 'wood', skyLight: [0.30, 0.40, 0.62],
  });
  const F = 3, H = 2.7; // upper floor level, ceiling height
  const D = (at, o = {}) => ({ at, w: 0.95, h: 2.08, ...o }), W = (at, w = 1.8, sill = 0.85, h = 2.1) => ({ at, w, sill, h });

  // ---- shell ----
  k.floor(0, 0, 6.5, 5, 0, 'tilekitchen'); k.floor(0, 5, 6.5, 11, 0, 'parquet'); k.floor(6.5, 0, 9, 11, 0, 'parquet'); k.floor(9, 0, 15, 11, 0, 'parquet');
  // Upper slab leaves a stairwell at x 7.9..9, z 3.8..8.
  const slab = (x0, z0, x1, z1, m) => k.box(x0, H, z0, x1, F, z1, m, { faces: { ny: 'ceiling' } });
  slab(0, 0, 6.5, 5, 'tilefloor'); slab(0, 5, 6.5, 11, 'carpet'); slab(9, 0, 15, 5, 'boards'); slab(9, 5, 15, 11, 'boards');
  slab(6.5, 0, 7.9, 11, 'boards'); slab(7.9, 0, 9, 3.8, 'boards'); slab(7.9, 8, 9, 11, 'boards');
  k.box(0, F + H, 0, 15, F + H + 0.15, 11, 'ceiling');

  // Outer walls, brick outside, papered room by room inside.
  const o = { h: H + 0.3 }, N = (x0, x1, y, b, open) => k.wall(x0, 0, x1, 0, { ...o, y, a: 'brick', b, open }), S = (x0, x1, y, a, open) => k.wall(x0, 11, x1, 11, { ...o, y, a, b: 'brick', open });
  const Wt = (z0, z1, y, b, open) => k.wall(0, z0, 0, z1, { ...o, y, a: 'brick', b, open }), E = (z0, z1, y, a, open) => k.wall(15, z0, 15, z1, { ...o, y, a, b: 'brick', open });
  N(-0.08, 6.5, 0, 'sage', [W(2.28, 1.8, 1.1)]); N(6.5, 9, 0, 'plasterwarm', [W(0.8, 0.9)]); N(9, 15.08, 0, 'damask', [W(3.4, 1.8)]);
  S(-0.08, 6.5, 0, 'petrol', [W(3.38, 2.2, 0.5)]); S(6.5, 9, 0, 'plasterwarm', []); S(9, 15.08, 0, 'damask', [W(3.2, 2.2, 0.5)]);
  Wt(0, 5, 0, 'sage', []); Wt(5, 11, 0, 'petrol', [W(3, 1.8)]); E(0, 4.5, 0, 'damask', [W(2.2, 1.6)]); E(4.5, 11, 0, 'damask', [W(4.7, 1.6)]);
  N(-0.08, 6.5, F, 'tilewhite', [W(3.28, 1.2, 1.2)]); N(6.5, 9, F, 'plasterwarm', [W(0.8, 0.9)]); N(9, 15.08, F, 'plaster', [W(3, 1.6)]);
  S(-0.08, 6.5, F, 'rosewall', [W(2.68, 2)]); S(6.5, 9, F, 'plasterwarm', [W(0.8, 0.9)]); S(9, 15.08, F, 'mustard', [W(3.2, 2)]);
  Wt(0, 5, F, 'tilewhite', []); Wt(5, 11, F, 'rosewall', [W(3.6, 1.6)]); E(0, 5, F, 'plaster', [W(2.4, 1.4)]); E(5, 11, F, 'mustard', [W(3, 1.8)]);

  // ---- ground floor partitions ----
  k.wall(0, 5, 6.5, 5, { h: H, a: 'sage', b: 'petrol', open: [D(5.4, { w: 1.1 })] });
  k.wall(6.5, 0, 6.5, 5, { h: H, a: 'sage', b: 'plasterwarm', open: [D(2.6)] }); k.wall(6.5, 5, 6.5, 11, { h: H, a: 'petrol', b: 'plasterwarm', open: [D(4.4, { w: 1.3 })] });
  k.wall(9, 0, 9, 11, { h: H, a: 'plasterwarm', b: 'damask', open: [D(2.6), D(9.5, { w: 1.3 })] });
  k.wall(9, 4.5, 15, 4.5, { h: H, a: 'damask', b: 'damask', open: [D(1.4)] });
  // ---- upper partitions ----
  k.wall(0, 5, 6.5, 5, { y: F, h: H, a: 'tilewhite', b: 'rosewall', open: [D(5.6)] });
  k.wall(6.5, 0, 6.5, 5, { y: F, h: H, a: 'tilewhite', b: 'plasterwarm', open: [D(2.4)] }); k.wall(6.5, 5, 6.5, 11, { y: F, h: H, a: 'rosewall', b: 'plasterwarm', open: [D(3.9)] });
  k.wall(9, 0, 9, 5, { y: F, h: H, a: 'plasterwarm', b: 'plaster', open: [D(2.2)] }); k.wall(9, 5, 9, 11, { y: F, h: H, a: 'plasterwarm', b: 'mustard', open: [D(4.2)] });
  k.wall(9, 5, 15, 5, { y: F, h: H, a: 'plaster', b: 'mustard', open: [D(4.9)] });

  // ---- stairs, banisters, cupboard underneath ----
  k.stairs(8.45, 8, 'n', 1.02, F, 4.2, 0, 'walnut');
  for (let i = 0; i < 15; i++) k.box(7.86, 0.19 * i, 8 - i * 0.28 - 0.16, 7.9, 0.19 * i + 1.05, 8 - i * 0.28 - 0.12, 'trim', { solid: false });
  k.rail(7.88, 1.13, 7.93, 7.88, F + 0.98, 3.95); k.box(7.83, 0, 7.89, 7.93, 1.2, 7.99, 'trim', { solid: false }); k.box(7.815, 1.2, 7.875, 7.945, 1.25, 8.005, 'walnut', { solid: false });
  k.box(7.84, F + 0.92, 3.8, 7.92, F + 0.98, 8.0, 'walnut', { solid: false }); k.box(7.86, F, 3.85, 7.9, F + 0.95, 8.05, 'glass', { draw: false, see: true });
  for (let i = 0; i <= 28; i++) k.box(7.865, F, 3.84 + i * 0.148, 7.895, F + 0.92, 3.87 + i * 0.148, 'trim', { solid: false });
  k.box(7.88, F, 7.98, 9, F + 0.98, 8.04, 'trim', { see: true });
  k.box(7.875, 0, 3.9, 7.9, 1.75, 4.75, 'whitewood', { solid: false }); k.box(7.86, 0.85, 4.62, 7.875, 0.95, 4.66, 'brass', { solid: false });
  k.spot('cupboard', 8.4, 4.35, 270, { out: 0.95, eye: 1.2, peek: 0.42 });

  // ---- living room ----
  k.block(2.5, 7.6, 3.4, 2.5, 0.012, 'rug', { solid: false });
  k.prop('modern_wooden_cabinet', 2.4, 5.42); k.prop('Television_01', 2.4, 5.4, { y: 0.68, s: 1.25, solid: false });
  k.prop('sofa_03', 2.5, 8.6, { yaw: 180, h: 1.05 }); k.prop('CoffeeTable_01', 2.5, 7.1, { s: 0.85 }); k.prop('tea_set_01', 2.5, 7.1, { y: 0.445, solid: false, s: 0.9 });
  k.prop('modern_arm_chair_01', 0.75, 6.9, { yaw: 80 }); k.prop('mid_century_lounge_chair', 4.7, 7.4, { yaw: 285 });
  k.prop('wooden_bookshelf_worn', 6.1, 6.9, { yaw: 270 }); k.books(6.12, 6.9, { yaw: 270, y: 1.02, w: 0.9 });
  k.prop('vintage_grandfather_clock_01', 0.42, 5.4); k.prop('chinese_screen_panels', 5.4, 10.25, { yaw: 205, s: 1.12 });
  k.prop('pachira_tall', 0.55, 10.4, { solid: [0.35, 1.8, 0.35] }); k.block(0.55, 10.4, 0.42, 0.42, 0.2, 'black');
  k.prop('fancy_picture_frame_01', 6.4, 8.3, { yaw: 270, y: 1.35, s: 1.5, solid: false }); k.prop('painted_wooden_bench', 0.4, 8.2, { yaw: 90, s: 0.9 });
  k.fx.push({ type: 'curtain', x: 3.3, y: 0, z: 10.72, yaw: Math.PI, w: 3.3, h: 2.45, mat: 'curtain', spot: k.spots.length });
  k.spot('curtain', 4.35, 10.72, 180, { out: 0.7, eye: 1.5, peek: 0.1 });

  // ---- kitchen ----
  const unit = (x0, x1, z0, z1, h = 0.9) => { k.box(x0, 0.08, z0, x1, h - 0.04, z1, 'whitewood'); k.box(x0 + 0.02, 0, z0, x1 - 0.02, 0.08, z1 - 0.06, 'black', { solid: false }); k.box(x0 - 0.02, h - 0.04, z0, x1 + 0.02, h, z1 + 0.03, 'stonetop'); };
  unit(0.1, 2.62, 0.1, 0.72); unit(3.16, 5.1, 0.1, 0.72);
  for (const x of [0.12, 0.62, 1.12, 1.62, 2.12, 3.18, 3.66, 4.14, 4.62]) { k.box(x + 0.01, 0.12, 0.72, x + 0.47, 0.82, 0.738, 'whitewood', { solid: false }); k.box(x + 0.4, 0.62, 0.738, x + 0.42, 0.76, 0.76, 'brass', { solid: false }); }
  k.prop('electric_stove', 2.89, 0.42); k.box(2.62, 1.5, 0.1, 3.16, 1.75, 0.55, 'steel', { solid: false }); k.box(2.8, 1.75, 0.1, 2.98, 2.7, 0.35, 'steel', { solid: false });
  k.box(3.2, 1.45, 0.08, 5.1, 2.2, 0.42, 'whitewood', { solid: false }); k.box(0.1, 1.45, 0.08, 1.15, 2.2, 0.42, 'whitewood', { solid: false });
  k.box(5.3, 0, 0.1, 6.08, 1.9, 0.8, 'ceramic'); k.box(5.34, 0.75, 0.8, 5.36, 1.2, 0.84, 'chrome', { solid: false }); k.box(5.3, 0.66, 0.795, 6.08, 0.68, 0.81, 'black', { solid: false });
  k.prop('vintage_microwave', 4.5, 0.4, { y: 0.9, s: 0.5, solid: false }); k.prop('potted_plant_04', 0.4, 0.4, { y: 0.9, solid: false });
  k.box(1.85, 0.0, 2.35, 4.25, 0.86, 3.2, 'bluewood'); k.box(1.75, 0.86, 2.25, 4.35, 0.91, 3.4, 'stonetop'); k.prop('ceramic_vase_01', 2.2, 2.7, { y: 0.91, solid: false }); k.prop('wicker_basket_01', 3.5, 2.8, { y: 0.91, solid: false });
  for (const x of [2.2, 3.05, 3.9]) k.prop('bar_chair_round_01', x, 3.65, { solid: false });
  k.spot('cupboard', 0.87, 0.42, 0, { out: 0.75, eye: 0.55, peek: 0.28, r: 1.2 });
  k.prop('painted_wooden_cabinet_02', 0.42, 4.2, { yaw: 90 }); k.prop('bin_rust', 6.05, 4.4, { s: 0.8, yaw: 90 });

  // ---- hall ----
  k.block(7.25, 10.955, 1.0, 0.06, 2.08, 'trimdark', { solid: false }); k.prop('ClassicConsole_01', 6.84, 5.4, { yaw: 90, s: 0.8, solid: [1.2, 0.75, 0.44] });
  k.prop('ornate_mirror_01', 6.6, 5.4, { yaw: 90, y: 1.15, s: 1.3, solid: false }); k.block(7.2, 9.4, 1.0, 1.7, 0.012, 'rug', { solid: false });
  k.prop('GothicCommode_01', 8.55, 1.6, { yaw: 270, s: 0.8 }); k.prop('brass_vase_01', 8.55, 1.6, { y: 0.97, solid: false }); k.prop('potted_plant_01', 8.6, 10.5);
  k.setBase(7.3, 10.35, 180);
  for (const [x, z] of [[7.1, 9.6], [7.9, 10.3], [7.2, 8.6], [7.2, 7.6], [7.8, 9.2], [7.1, 6.6], [6.95, 10.3], [7.3, 4], [7.3, 3], [8, 2.6], [7.3, 1.2]]) k.spawn(x, z, 180);

  // ---- dining ----
  k.prop('dining_table', 12.2, 7.9, { see: false }); for (const [x, z, y] of [[11.55, 8.95, 180], [12.85, 8.95, 180], [11.55, 6.85, 0], [12.85, 6.85, 0], [10.6, 7.9, 90], [13.8, 7.9, 270]]) k.prop('dining_chair_02', x, z, { yaw: y, see: true });
  k.spot('table', 12.2, 7.9, 180, { out: 1.55, eye: 0.45, peek: 0.5, r: 1.6 }); k.prop('chess_set', 12.2, 7.9, { y: 0.88, solid: false, s: 0.8 });
  k.prop('vintage_cabinet_01', 14.6, 6.9, { yaw: 270 }); k.prop('Chandelier_02', 12.2, 7.9, { y: H - 0.85, solid: false });
  k.prop('ArmChair_01', 14.3, 10.3, { yaw: 215 }); k.prop('potted_plant_02', 9.6, 5.1); k.prop('fancy_picture_frame_02', 9.11, 7, { yaw: 90, y: 1.3, s: 1.5, solid: false });
  k.fx.push({ type: 'curtain', x: 12.2, y: 0, z: 10.72, yaw: Math.PI, w: 3.2, h: 2.45, mat: 'curtain', spot: k.spots.length });
  k.spot('curtain', 11.1, 10.72, 180, { out: 0.7, eye: 1.5, peek: 0.1 });

  // ---- study ----
  k.prop('metal_office_desk', 12.6, 2.3, { yaw: 180 }); k.spot('desk', 12.6, 2.3, 0, { out: 1.05, eye: 0.5, peek: 0.42 }); k.prop('GreenChair_01', 12.3, 3.55, { yaw: 180, solid: false });
  k.prop('desk_lamp_arm_01', 13.35, 2.3, { y: 0.79, yaw: 230, solid: false, s: 0.8 });
  for (const x of [9.65, 10.7]) k.prop('Shelf_01', x, 0.3, { solid: [1, 2.08, 0.3] }); k.books(9.65, 0.3, { y: 1.2 }); k.books(10.7, 0.3, { y: 0.88, solid: false });
  k.prop('sofa_02', 14.45, 3.2, { yaw: 270 }); k.prop('pachira_mid', 14.5, 0.55, { solid: false }); k.block(12.4, 3, 3, 2, 0.012, 'rug', { solid: false });
  k.prop('ladder_sectioned_01', 11.4, 0.28, { solid: false });

  // ---- master bedroom ----
  k.prop('GothicBed_01', 2.4, 6.2, { y: F, s: 1.12, h: 0.75 }); k.spot('bed', 2.4, 6.3, 90, { y: F, out: 1.25, eye: 0.3, peek: 0.92, r: 1.5 });
  k.prop('ClassicNightstand_01', 1.05, 5.4, { y: F, s: 0.9 }); k.prop('ClassicNightstand_01', 3.75, 5.4, { y: F, s: 0.9 });
  k.prop('GothicCabinet_01', 5.75, 7.4, { y: F, yaw: 270, s: 0.92 }); k.spot('wardrobe', 5.75, 7.4, 270, { y: F, out: 0.95, eye: 1.4, peek: 0.45 });
  k.prop('GothicCommode_01', 0.42, 9.9, { y: F, yaw: 90 }); k.prop('marble_bust_01', 0.42, 9.9, { y: F + 1.21, yaw: 90, solid: false }); k.prop('Rockingchair_01', 4.9, 10.1, { y: F, yaw: 215 });
  k.block(2.4, 7.8, 2.6, 1.7, 0.012, 'rugblue', { y: F, solid: false }); k.prop('chinese_screen_panels', 0.95, 8.1, { y: F, yaw: 60 });
  k.fx.push({ type: 'curtain', x: 2.6, y: F, z: 10.72, yaw: Math.PI, w: 2.9, h: 2.45, mat: 'curtainblue', spot: k.spots.length });
  k.spot('curtain', 1.6, 10.72, 180, { y: F, out: 0.7, eye: 1.5, peek: 0.1 });

  // ---- bathroom ----
  k.fx.push({ type: 'bath', x: 0.98, y: F, z: 1.0, yaw: Math.PI / 2, w: 1.75, d: 0.8, spot: k.spots.length }); k.solids.push({ x: 0.55, z: 1.0, y0: F, y1: F + 0.6, hx: 0.42, hz: 0.88, yaw: 0 });
  k.spot('shower', 0.55, 1.0, 90, { y: F, out: 1.1, eye: 1.45, peek: 0.38 });
  k.fx.push({ type: 'toilet', x: 4.6, y: F, z: 0.45, yaw: 0 }); k.block(4.6, 0.45, 0.42, 0.68, 0.45, 'ceramic', { y: F, draw: false });
  k.box(2.1, F, 0.1, 3.7, F + 0.78, 0.6, 'walnut'); k.box(2.05, F + 0.78, 0.08, 3.75, F + 0.83, 0.64, 'stonetop'); k.fx.push({ type: 'basin', x: 2.9, y: F + 0.83, z: 0.36, yaw: 0 });
  k.wardrobe(0.42, 3.9, 90, { y: F, w: 1.1, mat: 'whitewood', h: 2.1 }); k.prop('metal_stool_01', 1.6, 2.6, { y: F, solid: false }); k.block(1.7, 1.2, 0.8, 1.3, 0.02, 'rug', { y: F, solid: false });
  k.prop('wicker_basket_01', 6, 0.5, { y: F, s: 1.8, solid: [0.6, 0.3, 0.5] }); k.prop('drawer_cabinet', 3.4, 4.65, { y: F, yaw: 180, s: 0.95 });

  // ---- second bedroom ----
  k.prop('vintage_day_bed', 10.1, 6.6, { y: F, yaw: 90, h: 0.55 }); k.spot('bed', 10.1, 6.6, 90, { y: F, out: 1.0, eye: 0.25, peek: 0.45 });
  k.wardrobe(14.6, 6.2, 270, { y: F, w: 1.3, mat: 'bluewood' }); k.prop('treasure_chest', 11.2, 10.5, { y: F, yaw: 180, s: 1.35 }); k.spot('chest', 11.2, 10.5, 180, { y: F, out: 0.8, eye: 0.7, peek: 0.3 });
  k.prop('WoodenTable_01', 14.55, 8.9, { y: F, yaw: 90, s: 0.9, see: true }); k.prop('painted_wooden_cabinet', 12.6, 5.42, { y: F });
  k.block(12.2, 8, 2.8, 2.2, 0.012, 'rugblue', { y: F, solid: false }); k.prop('carved_wooden_elephant', 14.5, 8.7, { y: F + 0.5, s: 2.4, yaw: 250, solid: false }); k.prop('dutch_ship_medium', 12.6, 5.42, { y: F + 1.18, s: 0.035, solid: false });

  // ---- box room: the messy one ----
  const R = rng(4);
  const boxes = (x, z, n) => { let y = F; for (let i = 0; i < n; i++) { const s = 1.5 + R() * 0.5 - i * 0.15; k.prop('cardboard_box_01', x + (R() - 0.5) * 0.08, z + (R() - 0.5) * 0.08, { y, s, yaw: R() * 26 - 13 }); y += 0.335 * s; } };
  boxes(11.2, 1.6, 3); boxes(11.95, 1.75, 2); boxes(12.7, 1.5, 3); boxes(14.4, 3.2, 3); boxes(14.45, 4.3, 2); boxes(11.4, 3.3, 2);
  k.prop('steel_frame_shelves_03', 10.4, 0.5, { y: F, solid: [2.2, 2.3, 0.6], s: 0.95 }); k.prop('suitcase', 10.9, 3.5, { y: F, yaw: 40 }); k.prop('spinning_wheel_01', 12.9, 4.4, { y: F, yaw: 100, see: true });
  k.wardrobe(14.6, 1.6, 270, { y: F, w: 1.1 }); k.prop('suitcase', 9.5, 4.3, { y: F, yaw: 90 });

  // ---- light ----
  const warm = '#ffcb90', soft = '#ffdfb8';
  k.lamp(2.5, 2.19, 8, warm, 9, { glow: 0.153 }); k.prop('modern_ceiling_lamp_01', 2.5, 8, { y: H - 0.95 * 0.7, s: 0.7, solid: false });
  k.lamp(3.05, 2.19, 2.8, '#ffe2bd', 11, { glow: 0.153 }); k.prop('modern_ceiling_lamp_01', 3.05, 2.8, { y: H - 0.95 * 0.7, s: 0.7, solid: false });
  k.lamp(12.2, 2.1, 7.9, warm, 9); k.lamp(7.25, 2.35, 8.7, soft, 5, { glow: 0.1 }); k.lamp(7.3, 2.35, 2.2, soft, 4, { glow: 0.1 });
  k.lamp(13.3, 1.35, 2.45, '#ffad5e', 5, { glow: 0.04 }); k.lamp(7.2, F + 2.35, 5.8, soft, 4, { glow: 0.1 }); k.lamp(3.75, F + 1.05, 5.45, warm, 4.5, { glow: 0.09 }); k.lamp(1.05, F + 1.05, 5.45, warm, 3, { glow: 0.09 });
  k.lamp(2.9, F + 2.2, 0.5, '#f4f1e6', 7, { glow: 0.07 }); k.lamp(12.2, F + 2.3, 8, '#ffcf93', 6, { glow: 0.14 }); k.lamp(12.2, F + 2.35, 3, '#ffb469', 2.6, { glow: 0.06, flicker: 0.25 });

  // ---- outside, seen through glass ----
  k.box(-30, -0.35, -30, 45, -0.21, 41, 'grass', { solid: false });
  for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283 + R() * 0.1, r = 17 + R() * 5; k.prop(i % 3 ? 'bush_b' : 'oak_a', 7.5 + Math.cos(a) * r * 1.15, 5.5 + Math.sin(a) * r, { y: -0.3, yaw: R() * 360, s: i % 3 ? 1.1 : 0.8, solid: false }); }
  return k.done();
}
