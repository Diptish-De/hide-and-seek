import { Kit, rng } from '../kit.js';

export function school() {
  const k = new Kit('school', {
    name: 'After the Bell', place: 'An empty school, 3.40 pm', blurb: 'Lockers you can squeeze into, a gym that echoes, and one long corridor nobody wants to cross.',
    sky: 'kloofendal_48d_partly_cloudy_puresky', skyPower: 1, sun: { dir: [0.42, 0.62, 0.72], color: '#fff0d8', power: 5.2 }, indoor: true, ambience: 'school', exposure: 0.92, gain: 1.15, dust: true,
    bounds: [0, -3, 30, 19.5], vol: [0.25, -2.75, 29.75, 19.25], top: 4.9, step: 'hard', skyLight: [1.5, 1.8, 2.3], groundLight: [0.5, 0.5, 0.42], outside: 1.6, probe: [0.5, 0.5],
  });
  const H = 3.1, GH = 5, R = rng(12);
  const D = (at, o = {}) => ({ at, w: 1.05, h: 2.1, ...o }), W = (at, w = 2.4, sill = 0.95, h = 2.6) => ({ at, w, sill, h });
  // ---- floors, ceilings ----
  k.floor(0, 8.5, 30, 11.5, 0, 'terrazzo'); k.floor(0, 11.5, 20, 19.5, 0, 'lino'); k.floor(20, 11.5, 30, 19.5, 0, 'carpet'); k.floor(0, -3, 14, 8.5, 0, 'gymfloor');
  k.floor(14, -3, 18.5, 8.5, 0, 'tilefloor'); k.floor(18.5, -3, 30, 8.5, 0, 'lino');
  k.box(0, H, 8.5, 30, H + 0.2, 19.5, 'ceilingtile'); k.box(14, H, -3, 30, H + 0.2, 8.5, 'ceilingtile'); k.box(0, GH, -3, 14, GH + 0.2, 8.5, 'ceiling'); k.box(0, H, 8.42, 14, GH, 8.58, 'schoolwall');
  k.box(13.92, H, -3, 14.08, GH, 8.5, 'schoolwall');
  // ---- outer walls ----
  k.wall(-0.08, 19.5, 10, 19.5, { h: H, a: 'schoolwall', b: 'brick', open: [W(2, 2.6), W(5.1, 2.6), W(8.2, 2.6)] });
  k.wall(10, 19.5, 20, 19.5, { h: H, a: 'schoolwall', b: 'brick', open: [W(1.9, 2.6), W(5, 2.6), W(8.1, 2.6)] });
  k.wall(20, 19.5, 30.08, 19.5, { h: H, a: 'schoolblue', b: 'brick', open: [W(2, 2.6), W(5.1, 2.6), W(8.2, 2.6)] });
  k.wall(0, 8.5, 0, 19.5, { h: H, a: 'brick', b: 'schoolwall', open: [W(1.5, 1.6, 0.95, 2.4)] }); k.wall(30, 8.5, 30, 19.5, { h: H, a: 'schoolwall', b: 'brick', open: [W(1.5, 1.6, 0.95, 2.4), W(7, 2.4)] });
  k.wall(0, -3, 0, 8.5, { h: GH, a: 'brick', b: 'schoolwall', open: [W(3, 3, 2.7, 4.3), W(8, 3, 2.7, 4.3)] }); k.wall(-0.08, -3, 14, -3, { h: GH, a: 'brick', b: 'schoolwall', open: [W(3.5, 3, 2.7, 4.3), W(10.5, 3, 2.7, 4.3)] });
  k.wall(14, -3, 30.08, -3, { h: H, a: 'brick', b: 'schoolwall', open: [W(2.2, 1.4, 1.7, 2.6), W(7.4, 2.2), W(13, 2.4)] }); k.wall(30, -3, 30, 8.5, { h: H, a: 'schoolwall', b: 'brick', open: [W(3, 2.2), W(8.6, 2.2)] });
  // ---- corridor walls ----
  const half = { h: H, a: 'schoolwall', b: 'schoolwall' };
  k.wall(0, 11.5, 10, 11.5, { ...half, open: [D(1.6), D(8.6)] }); k.wall(10, 11.5, 20, 11.5, { ...half, open: [D(1.4), D(8.6)] }); k.wall(20, 11.5, 30, 11.5, { ...half, b: 'schoolblue', open: [D(1.6), D(8.4)] });
  k.wall(0, 8.5, 14, 8.5, { ...half, open: [D(2.4, { w: 1.7 }), D(11.8, { w: 1.7 })] }); k.wall(14, 8.5, 18.5, 8.5, { ...half, open: [D(2.2)] }); k.wall(18.5, 8.5, 30, 8.5, { ...half, open: [D(1.5), D(9.6)] });
  // green dado along the corridor
  for (const [x0, x1] of [[0, 1], [2.2, 8], [9.2, 10.8], [12, 18], [19.2, 21], [22.2, 27.8], [29, 30]]) k.box(x0, 0.11, 11.36, x1, 1.15, 11.42, 'schoolgreen', { solid: false });
  // ---- cross walls ----
  k.wall(10, 11.5, 10, 19.5, { h: H, a: 'schoolwall', open: [D(6.9)] }); k.wall(20, 11.5, 20, 19.5, { h: H, a: 'schoolwall', b: 'schoolblue', open: [D(1.2)] });
  k.wall(14, -3, 14, 8.5, { h: H, a: 'schoolwall', b: 'tilewhite', open: [D(1.6)] }); k.wall(18.5, -3, 18.5, 8.5, { h: H, a: 'tilewhite', b: 'schoolwall', open: [D(1.6)] }); k.wall(24.5, -3, 24.5, 8.5, { h: H, a: 'schoolwall', open: [D(7.4)] });

  // ---- corridor: lockers, displays ----
  k.lockers(4.9, 11.13, 180, 10, [2, 7]); k.lockers(15.1, 11.13, 180, 10, [1, 8], { mat: 'lockerblue' }); k.lockers(24.9, 11.13, 180, 10, [4], {});
  k.lockers(7.2, 8.87, 0, 12, [3, 9], { mat: 'lockerblue' }); k.lockers(22.8, 8.87, 0, 9, [2, 6]);
  k.box(17.2, 1.1, 8.58, 18.3, 2.1, 8.61, 'cork', { solid: false }); for (let i = 0; i < 6; i++) { const x = 17.25 + (i % 3) * 0.35, y = 1.18 + (i >> 1 & 1) * 0.45; k.box(x, y, 8.61, x + 0.24, y + 0.33, 8.615, ['trim', 'mustard', 'schoolblue'][i % 3], { solid: false }); }
  k.prop('WetFloorSign_01', 13.4, 10.4, { yaw: 30, solid: false }); k.prop('korean_fire_extinguisher_01', 9.6, 8.85, {}); k.prop('painted_wooden_bench', 29.4, 9.9, { yaw: 270 }); k.prop('potted_plant_01', 0.6, 10.9); k.prop('wall_clock', 15, 11.4, { y: 2.45, yaw: 180, solid: false, s: 1.3 });

  // ---- classroom A ----
  const board = (x, z, yaw, w = 3.4) => { const a = yaw === 90; if (a) { k.box(x, 0.95, z - w / 2, x + 0.03, 2.15, z + w / 2, 'chalkboard', { solid: false }); k.box(x, 0.9, z - w / 2 - 0.05, x + 0.09, 0.95, z + w / 2 + 0.05, 'oak', { solid: false }); k.box(x, 2.15, z - w / 2 - 0.05, x + 0.05, 2.2, z + w / 2 + 0.05, 'oak', { solid: false }); } else { k.box(x - 0.03, 0.95, z - w / 2, x, 2.15, z + w / 2, 'chalkboard', { solid: false }); k.box(x - 0.09, 0.9, z - w / 2 - 0.05, x, 0.95, z + w / 2 + 0.05, 'oak', { solid: false }); } };
  board(0.09, 15.6, 90, 4);
  k.prop('metal_office_desk', 2, 17.6, { yaw: 90 }); k.spot('desk', 2, 17.6, 270, { out: 0.95, eye: 0.5, peek: 0.38 });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { if ((i === 3 && j === 3) || (i === 1 && j === 0)) continue; const x = 3.9 + i * 1.45, z = 13.2 + j * 1.45, a = (R() - 0.5) * 14; k.prop('SchoolDesk_01', x, z, { yaw: 270 + a, see: true }); k.prop('SchoolChair_01', x + 0.62, z + 0.05, { yaw: 270 + a, solid: false }); }
  k.prop('wooden_display_shelves_01', 9.72, 13.6, { yaw: 180, s: 1.05 }); k.wardrobe(9.6, 15.3, 270, { w: 1.2, mat: 'oak' }); k.prop('standing_chalkboard_01', 1, 12.5, { yaw: 50 }); k.prop('pachira_mid', 9.4, 19, { solid: false });
  // ---- science lab ----
  const bench = (x, z, w) => { k.box(x - w / 2, 0.06, z - 0.42, x + w / 2, 0.86, z + 0.42, 'whitewood'); k.box(x - w / 2 - 0.06, 0.86, z - 0.5, x + w / 2 + 0.06, 0.92, z + 0.5, 'black'); };
  bench(13.4, 14.4, 3); bench(17, 14.4, 2.4); bench(13.4, 16.8, 3); bench(17, 16.8, 2.4);
  k.spot('cupboard', 17, 14.4, 0, { out: 0.95, eye: 0.55, peek: 0.42 }); k.spot('cupboard', 13, 16.8, 180, { out: 0.95, eye: 0.55, peek: 0.42 });
  k.prop('industrial_microscope', 12.6, 14.4, { y: 0.92, yaw: 30, solid: false, s: 0.8 }); k.prop('industrial_microscope', 17.4, 16.8, { y: 0.92, yaw: 200, solid: false, s: 0.8 }); k.prop('chemistry_set', 14, 14.4, { y: 0.92, solid: false }); k.prop('chemistry_set', 13.6, 16.8, { y: 0.92, yaw: 180, solid: false }); k.prop('bunsen_burner', 16.6, 14.3, { y: 0.92, solid: false });
  for (const [x, z] of [[12.4, 15.45], [13.4, 15.5], [14.4, 15.4], [16.5, 15.5], [17.6, 15.45], [12.5, 17.9], [14.2, 17.8], [17, 17.85]]) k.prop('metal_stool_01', x, z, { solid: false, s: 0.8 });
  k.prop('steel_frame_shelves_03', 18.4, 19.0, { yaw: 180, s: 0.95 }); k.prop('utility_box_01', 10.45, 12.4, { yaw: 90 }); k.prop('drawer_cabinet', 19.65, 16.6, { yaw: 270 }); board(19.9, 14.6, 270, 2.6); k.prop('bin_rust', 10.5, 19, { s: 0.7 });
  // ---- library ----
  for (const [x, z] of [[23, 13.6], [23, 15.4], [26.2, 13.6], [26.2, 15.4]]) { // double-sided stacks
    for (const [dz, yaw] of [[-0.16, 180], [0.16, 0]]) { for (const dx of [-0.52, 0.52]) k.prop('Shelf_01', x + dx, z + dz, { yaw, solid: false }); for (let s = 0; s < 5; s++) for (const dx of [-0.75, -0.28, 0.28, 0.75]) if (R() > 0.25) k.prop('book_encyclopedia_set_01', x + dx, z + dz, { yaw, y: 0.16 + s * 0.345, solid: false, s: 0.86 }); }
    k.block(x, z, 2.06, 0.56, 2.06, 'whitewood', { draw: false }); }
  k.prop('sofa_02', 28.9, 16.7, { yaw: 270 }); k.prop('GreenChair_01', 27.2, 18.6, { yaw: 160 }); k.prop('modern_coffee_table_01', 27.7, 17, { see: true }); k.prop('Ottoman_01', 21, 18.6); k.wardrobe(29.6, 12.6, 270, { w: 1.1, mat: 'oak' });
  k.prop('WoodenTable_01', 24.2, 17.7, { see: true }); k.prop('dining_chair_02', 23.7, 18.5, { yaw: 180, see: true, solid: false }); k.block(26, 17.3, 5, 2.6, 0.012, 'rugblue', { solid: false }); k.prop('pachira_tall', 20.7, 12.6, { solid: [0.3, 1.8, 0.3] }); k.prop('marble_bust_01', 24.6, 15.4, { y: 0, solid: true, s: 1.5 });
  // ---- gym ----
  for (const [x0, z0, x1, z1] of [[1, -2, 13, -1.94], [1, 7.44, 13, 7.5], [1, -2, 1.06, 7.5], [12.94, -2, 13, 7.5], [6.97, -2, 7.03, 7.5]]) k.box(x0, 0, z0, x1, 0.004, z1, 'trim', { solid: false });
  for (const s of [0, 1]) { const x = s ? 13.7 : 0.3; k.box(x - 0.03, 2.75, 1.85, x + 0.03, 3.8, 3.65, 'trim', { solid: false }); k.fx.push({ type: 'hoop', x: x + (s ? -0.28 : 0.28), y: 3.05, z: 2.75, yaw: s ? -Math.PI / 2 : Math.PI / 2 }); }
  const mats = (x, z, n, yaw = 0) => { for (let i = 0; i < n; i++) k.box(x - 1, i * 0.21, z - 0.65, x + 1, i * 0.21 + 0.2, z + 0.65, i % 2 ? 'playblue' : 'schoolblue', { yaw }); };
  mats(2.2, -2.1, 6); mats(4.6, -2.1, 3); // vaulting box: hollow inside
  k.box(9.4, 0, 3.4, 11, 1.12, 4.2, 'oak'); k.box(9.34, 1.12, 3.34, 11.06, 1.3, 4.26, 'curtain', {}); k.spot('crate', 10.2, 3.8, 0, { out: 0.95, eye: 0.7, peek: 0.36 });
  for (let i = 0; i < 3; i++) k.box(10.1 + i * 0.75, 0, -2.9, 10.1 + (i + 1) * 0.75, 0.42 * (3 - i) , -0.2, 'oak'); // bleachers against the north wall
  k.box(5.6, 0, -2.95, 9.6, 2.6, -2.85, 'curtainblue', { solid: false }); k.fx.push({ type: 'curtain', x: 7.4, y: 0, z: -2.7, yaw: 0, w: 4.6, h: 2.7, mat: 'curtainblue', spot: k.spots.length }); k.spot('curtain', 6.0, -2.7, 0, { out: 0.75, eye: 1.5, peek: 0.12 });
  for (const [x, z] of [[4, 1.2], [5.1, 3.3], [8.2, 0.8], [3.2, 5.8]]) k.prop('football', x, z, { solid: false }); k.prop('painted_wooden_bench', 12.9, 5.2, { yaw: 270, s: 1.1 }); k.prop('industrial_storage_cart', 1.3, 6.6, { yaw: 90, s: 0.8 });
  k.wardrobe(5.8, 8.05, 180, { w: 1.4, mat: 'locker', d: 0.6 });
  // ---- toilets ----
  for (let i = 0; i < 3; i++) { const z = -2.2 + i * 1.35; k.box(16.7, 0.12, z + 0.66, 18.42, 2.05, z + 0.7, 'schoolgreen'); k.fx.push({ type: 'toilet', x: 18.05, y: 0, z, yaw: -Math.PI / 2 }); k.block(18.05, z, 0.7, 0.42, 0.45, 'ceramic', { draw: false });
    k.box(16.68, 0.12, z - 0.66, 16.72, 2.05, z - 0.3, 'schoolgreen'); k.box(16.68, 0.12, z + 0.4, 16.72, 2.05, z + 0.68, 'schoolgreen'); }
  k.box(16.1, 0.12, -1.86 + 0.02, 16.7, 2.05, -1.82 + 0.02, 'schoolgreen', { solid: false }); // one door ajar
  k.box(14.1, 0.75, -2.6, 14.6, 0.85, -0.2, 'stonetop'); for (const z of [-2.2, -1.4, -0.6]) k.fx.push({ type: 'basin', x: 14.33, y: 0.8, z, yaw: Math.PI / 2 }); k.box(14.08, 1.2, -2.6, 14.1, 2, -0.2, 'chrome', { solid: false });
  k.wardrobe(14.45, 3.2, 90, { w: 1, mat: 'whitewood' }); k.prop('trashbag', 14.5, 7.9); k.prop('bin_rust', 18.0, 3.6, { s: 0.8, yaw: 270 });
  // ---- staff room ----
  k.prop('sofa_03', 21.2, -2.3, { h: 1.05 }); k.prop('CoffeeTable_01', 21.2, -0.9, { s: 0.8 }); k.prop('mid_century_lounge_chair', 23.4, -0.9, { yaw: 270 }); k.prop('modern_arm_chair_01', 19.3, -0.6, { yaw: 90 });
  k.box(24.0, 0, 0.6, 24.4, 0.86, 3.8, 'bluewood'); k.box(23.9, 0.86, 0.55, 24.4, 0.91, 3.85, 'stonetop'); k.spot('cupboard', 24.1, 1.6, 270, { out: 0.85, eye: 0.5, peek: 0.24 }); k.prop('vintage_microwave', 24.15, 3.2, { yaw: 270, y: 0.91, s: 0.5, solid: false });
  k.prop('metal_office_desk', 20.6, 4.2, { yaw: 0 }); k.spot('desk', 20.6, 4.2, 180, { out: 1.0, eye: 0.5, peek: 0.4 }); k.prop('GreenChair_01', 20.6, 3.0, { solid: false }); k.wardrobe(22.6, 8.0, 180, { w: 1.2, mat: 'oak' }); k.prop('potted_plant_02', 24, -2.4);
  // ---- art & props store ----
  k.prop('WoodenTable_01', 27.2, 2, { s: 1.15, see: true }); k.prop('WoodenTable_01', 27.2, 4.4, { s: 1.15, see: true }); for (const [x, z] of [[26.4, 1.1], [27.8, 1.05], [26.6, 3.3], [27.9, 5.3]]) k.prop('metal_stool_01', x, z, { solid: false, s: 0.7 });
  k.prop('standing_chalkboard_01', 25.4, 7.4, { yaw: 130 }); k.prop('chinese_screen_panels', 28.4, 7.3, { yaw: 200, s: 1.1 }); k.prop('marble_bust_01', 27.2, 2, { y: 0.63, solid: false, yaw: 30 }); k.prop('ceramic_vase_01', 26.8, 4.4, { y: 0.63, solid: false });
  k.prop('steel_frame_shelves_03', 29.6, -0.6, { yaw: 270 }); k.prop('steel_frame_shelves_02', 25, -2.6, {}); k.wardrobe(29.6, 2.6, 270, { w: 1.3, mat: 'playyellow' }); k.prop('treasure_chest', 26.4, -2.4, { s: 1.35 }); k.spot('chest', 26.4, -2.4, 0, { out: 0.8, eye: 0.7, peek: 0.3 });
  for (const [x, z, n] of [[28.2, -2.5, 3], [29.2, 5, 2]]) for (let i = 0, y = 0; i < n; i++) { const s = 1.7 - i * 0.2; k.prop('cardboard_box_01', x, z, { y, s, yaw: R() * 24 - 12 }); y += 0.335 * s; }

  // ---- light: ceiling panels ----
  const panel = (x, z, y = H, p = 3.4) => { k.lamp(x, y - 0.18, z, '#fff6e6', p); k.box(x - 0.6, y - 0.05, z - 0.15, x + 0.6, y - 0.005, z + 0.15, 'panel', { solid: false }); };
  for (const x of [3, 9, 15, 21, 27]) panel(x, 10); for (const [x, z] of [[3, 14], [7.5, 14], [5, 17.5], [13, 15.5], [17, 15.5], [22, 14.5], [27, 14.5], [16.3, 1], [16.3, 6], [21.5, 1], [21.5, 6], [27, 1], [27, 6]]) panel(x, z);
  for (const [x, z] of [[4, 1], [10, 1], [4, 5.5], [10, 5.5]]) panel(x, z, GH, 6);
  k.setBase(15, 9.6, 180); for (let i = 0; i < 12; i++) k.spawn(11.5 + (i % 6) * 1.3, 9.75 + (i > 5 ? 0.6 : 0), 0);
  k.box(-40, -0.4, -40, 70, -0.21, 60, 'grass', { solid: false }); k.box(-4, -0.21, 20, 34, -0.2, 26, 'paving', { solid: false });
  for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283, r = 26 + R() * 6; k.prop(['oak_a', 'ash_a', 'oak_b'][i % 3], 15 + Math.cos(a) * r * 1.1, 8 + Math.sin(a) * r, { y: -0.3, yaw: R() * 360, solid: false }); }
  return k.done();
}
