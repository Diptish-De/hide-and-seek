import { Kit, rng } from '../kit.js';

export function depot() {
  const k = new Kit('depot', {
    name: 'Bay Fourteen', place: 'A freight depot, 1 am', blurb: 'Crates, containers and rows of barrels. Seekers get a torch. You get to be a barrel.',
    sky: 'qwantani_night_puresky', skyPower: 0.1, sun: null, ambience: 'depot', flashlight: true, exposure: 1.05, gain: 1.3, dust: true, halo: 1, cones: 0.4, mood: [0.92, 0.78],
    beam: { dir: [0.35, -0.8, 0.5], color: '#7f9dff', floor: 3.2, air: 0.17 }, key: { dir: [0.24, 1, 0.16], color: '#ffe9cc', power: 1.15, storeys: [[0, 6.6]] },
    bounds: [0, 0, 38, 26], vol: [0.3, 0.3, 37.7, 25.7], top: 6.7, step: 'hard', skyLight: [0.05, 0.07, 0.13], groundLight: [0.02, 0.02, 0.03], probe: [0.62, 0.6], outside: 3,
  });
  const R = rng(31), H = 7;
  k.floor(0, 0, 38, 26, 0, 'concrete'); k.box(0, H, 0, 38, H + 0.15, 26, 'sheet');
  const W = (at, w = 3) => ({ at, w, sill: 4.4, h: 5.9 });
  k.wall(-0.1, 0, 38.1, 0, { h: H, t: 0.2, a: 'sheet', b: 'sheet', trim: 'concretewall', open: [W(6), W(14), W(24), W(32)] }); k.wall(-0.1, 26, 38.1, 26, { h: H, t: 0.2, a: 'sheet', trim: 'concretewall', open: [W(6), W(14), W(24), W(32)] });
  k.wall(0, 0, 0, 26, { h: H, t: 0.2, a: 'sheet', trim: 'concretewall' }); k.wall(38, 0, 38, 26, { h: H, t: 0.2, a: 'sheet', trim: 'concretewall' });
  for (const z of [0.13, 25.87]) k.box(0.1, 0, z - 0.04, 37.9, 1.3, z + 0.04, 'concretewall');
  for (let x = 0.3; x < 38; x += 7.48) for (const z of [0.35, 25.65]) k.box(x - 0.13, 0, z - 0.18, x + 0.13, H, z + 0.18, 'steelbeam');
  for (let x = 0.3; x < 38; x += 7.48) k.box(x - 0.1, H - 0.5, 0.2, x + 0.1, H - 0.05, 25.8, 'steelbeam', { solid: false });

  // Shipping container. axis 'x' or 'z'; open: 'a' (low end), 'b' (high end), 'both', ''.
  const container = (x, z, axis, mat, open = '', y = 0, L = 6.06) => {
    const W = 2.44, h = 2.6, t = 0.07, X = axis === 'x', l = X ? L : W, d = X ? W : L, x0 = x - l / 2, x1 = x + l / 2, z0 = z - d / 2, z1 = z + d / 2;
    k.box(x0, y, z0, x1, y + 0.13, z1, 'pallet', { faces: { px: mat, nx: mat, pz: mat, nz: mat } }); k.box(x0, y + h - t, z0, x1, y + h, z1, mat);
    if (X) { k.box(x0, y + 0.13, z0, x1, y + h - t, z0 + t, mat); k.box(x0, y + 0.13, z1 - t, x1, y + h - t, z1, mat); } else { k.box(x0, y + 0.13, z0, x0 + t, y + h - t, z1, mat); k.box(x1 - t, y + 0.13, z0, x1, y + h - t, z1, mat); }
    for (const [end, s] of [['a', 0], ['b', 1]]) {
      const isOpen = open === 'both' || open === end, p = s ? (X ? x1 : z1) : X ? x0 : z0, o = s ? 1 : -1;
      if (isOpen) for (const q of [0, 1]) { // doors folded back along the outside
        const e = q ? (X ? z1 : x1) : X ? z0 : x0, f = q ? 1 : -1;
        if (X) k.box(p, y + 0.13, e + f * 0.02, p + o * 1.15, y + h - 0.1, e + f * 0.08, mat, { yaw: 0 }); else k.box(e + f * 0.02, y + 0.13, p, e + f * 0.08, y + h - 0.1, p + o * 1.15, mat);
      } else {
        if (X) k.box(p - (s ? t : 0), y + 0.13, z0, p + (s ? 0 : t), y + h - t, z1, mat); else k.box(x0, y + 0.13, p - (s ? t : 0), x1, y + h - t, p + (s ? 0 : t), mat);
        for (const q of [-0.75, -0.35, 0.35, 0.75]) X ? k.box(p + o * 0.02, y + 0.2, z + q - 0.02, p + o * 0.06, y + h - 0.15, z + q + 0.02, 'steel', { solid: false }) : k.box(x + q - 0.02, y + 0.2, p + o * 0.02, x + q + 0.02, y + h - 0.15, p + o * 0.06, 'steel', { solid: false });
      }
    }
    for (const cx of [x0, x1]) for (const cz of [z0, z1]) k.box(cx - 0.04, y, cz - 0.04, cx + 0.04, y + h + 0.01, cz + 0.04, mat, { solid: false });
  };
  container(9.5, 4.4, 'x', 'contred', 'both'); container(9.7, 4.4, 'x', 'contblue', '', 2.61); container(16.6, 5.6, 'z', 'contgreen', 'b'); container(9.3, 9.6, 'x', 'contyellow', 'b'); container(9.5, 12.05, 'x', 'contblue', 'a');
  container(4, 19.6, 'z', 'contred', 'a'); container(4, 19.6, 'z', 'contgreen', '', 2.61); container(30.5, 21.8, 'x', 'contblue', 'both'); container(30.2, 21.8, 'x', 'contred', '', 2.61);

  // Pallet racking: real gaps to look and crouch through.
  const rack = (x, z, n) => {
    const w = 2.6, d = 1.1;
    for (let i = 0; i <= n; i++) for (const dz of [-d / 2, d / 2]) k.box(x + i * w - 0.05, 0, z + dz - 0.05, x + i * w + 0.05, 4.7, z + dz + 0.05, 'playblue');
    for (let i = 0; i < n; i++) for (const y of [1.3, 2.75, 4.2]) { for (const dz of [-d / 2, d / 2]) k.box(x + i * w, y - 0.13, z + dz - 0.03, x + (i + 1) * w, y, z + dz + 0.03, 'steelbeam', { solid: false }); k.box(x + i * w + 0.05, y, z - d / 2, x + (i + 1) * w - 0.05, y + 0.05, z + d / 2, 'pallet'); }
    for (let i = 0; i < n; i++) for (const y of [0, 1.35, 2.8, 4.25]) { let a = x + i * w + 0.45; if (y === 0 && R() < 0.45) continue;
      while (a < x + (i + 1) * w - 0.4) { const p = R(); if (p < 0.4) { const s = 1.5 + R() * 0.5; k.prop('cardboard_box_01', a + 0.1, z, { y, s, yaw: R() * 12 - 6, solid: y < 2 }); a += 0.85; } else if (p < 0.62) { k.prop('wooden_military_crate', a + 0.35, z, { y, solid: y < 2, s: 1 }); a += 1.35; } else if (p < 0.75) { k.prop('Barrel_02', a, z, { y, solid: y < 2 }); a += 0.6; } else if (p < 0.88) { k.prop('plastic_crate_02', a, z, { y, s: 1.4, solid: y < 2, yaw: 90 }); a += 0.8; } else a += 0.9; } }
  };
  rack(20.5, 3.2, 4); rack(20.5, 7, 4); rack(20.5, 10.8, 4);

  // Mezzanine office over the south side.
  k.box(13, 2.95, 18, 22, 3.1, 25.9, 'plate', { faces: { ny: 'sheet' } }); for (const [x, z] of [[13.15, 18.15], [21.85, 18.15], [17.5, 18.15], [13.15, 25.6], [21.85, 25.6]]) k.box(x - 0.1, 0, z - 0.1, x + 0.1, 2.95, z + 0.1, 'steelbeam');
  k.stairs(22.9, 17.4, 's', 1.2, 3.1, 4.3, 0, 'plate', { side: 'steelbeam', solidUnder: false }); k.box(22, 2.95, 21.7, 23.55, 3.1, 25.9, 'plate');
  k.rail(22.3, 1.05, 17.5, 22.3, 4.1, 21.7, 'hazard', 0.028); k.rail(23.5, 1.05, 17.5, 23.5, 4.1, 21.7, 'hazard', 0.028); k.box(23.5, 3.1, 21.7, 23.56, 4.15, 25.9, 'hazard', { draw: false, see: true }); for (const y of [3.65, 4.15]) k.rail(23.52, y, 21.7, 23.52, y, 25.85, 'hazard', 0.028);
  for (const y of [3.65, 4.15]) k.rail(13, y, 18.05, 22.2, y, 18.05, 'hazard', 0.028); k.box(13, 3.1, 18, 22.25, 4.15, 18.08, 'hazard', { draw: false, see: true }); for (let x = 13; x < 22.3; x += 1.5) k.rail(x, 3.1, 18.05, x, 4.15, 18.05, 'hazard', 0.02);
  k.box(22.2, 3.1, 18, 22.28, 4.15, 21.6, 'hazard', { draw: false, see: true }); for (const y of [3.65, 4.15]) k.rail(22.24, y, 18.05, 22.24, y, 21.6, 'hazard', 0.028);
  k.wall(13, 20.6, 20, 20.6, { y: 3.1, h: 2.5, a: 'sheet', b: 'plaster', open: [{ at: 1, w: 1.05, h: 2.08 }, { at: 4, w: 2.8, sill: 0.95, h: 2.1 }] }); k.wall(20, 20.52, 20, 25.9, { y: 3.1, h: 2.5, a: 'plaster', b: 'sheet', open: [{ at: 3.2, w: 1.05, h: 2.08 }] }); k.wall(13, 18, 13, 25.9, { y: 3.1, h: 2.5, a: 'sheet', b: 'plaster', skirt: false }); k.box(13, 5.6, 20.5, 20.1, 5.7, 25.9, 'ceilingtile');
  k.prop('metal_office_desk', 16.4, 22.4, { y: 3.1, yaw: 180 }); k.spot('desk', 16.4, 22.4, 0, { y: 3.1, out: 1.0, eye: 0.5, peek: 0.4 }); k.prop('modern_arm_chair_01', 16.3, 23.8, { y: 3.1, yaw: 180, solid: false }); k.wardrobe(13.45, 23.4, 90, { y: 3.1, w: 1.1, mat: 'lockerblue' }); k.prop('drawer_cabinet', 18.6, 25.5, { y: 3.1, yaw: 180 }); k.prop('wall_clock', 16.5, 25.75, { y: 4.9, yaw: 180, s: 1.3, solid: false }); k.prop('desk_lamp_arm_01', 17.1, 22.4, { y: 3.89, yaw: 200, solid: false, s: 0.8 });
  // Under the mezzanine: workshop.
  k.prop('metal_tool_chest', 14, 25.3, { yaw: 180, s: 1.3 }); k.prop('tool_cart', 15.6, 24.9, { yaw: 180 }); k.prop('WoodenTable_01', 18.4, 25.2, { s: 1.3, yaw: 180, see: true }); k.prop('drill_press_01', 18, 25.2, { y: 0.71, yaw: 180, solid: false }); k.wardrobe(21.3, 25.4, 180, { w: 1.2, mat: 'locker' });
  k.prop('covered_car', 16.6, 21.2, { yaw: 78 }); k.spot('car', 16.6, 21.2, 0, { out: 1.45, eye: 0.7, peek: 1.12, r: 2 }); k.prop('old_tyre', 14.2, 19.4, { solid: false, yaw: 20 }); k.prop('propane_tank', 20.6, 24.9);
  // Loose freight.
  const crates = (x, z, n, yaw = 0) => { for (let i = 0; i < n; i++) k.prop('wooden_military_crate', x + (R() - 0.5) * 0.1, z, { y: i * 0.51, yaw: yaw + R() * 8 - 4, s: 1.1 }); };
  crates(13.6, 14.6, 3); crates(13.7, 15.4, 2, 5); crates(26.5, 14.2, 3, 90); crates(35.6, 13.4, 2, 90); crates(35.7, 14.9, 3, 85); crates(7.2, 15.4, 2, 20);
  const big = (x, z, s, mat = 'pallet', hide = null) => { k.box(x - s / 2, 0.1, z - s / 2, x + s / 2, 0.1 + s, z + s / 2, mat); for (const o of [-1, 0, 1]) k.box(x + o * (s / 2 - 0.08) - 0.05, 0, z - s / 2, x + o * (s / 2 - 0.08) + 0.05, 0.1, z + s / 2, mat); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(x + a * s / 2 - 0.05, 0.1, z + b * s / 2 - 0.05, x + a * s / 2 + 0.05, 0.12 + s, z + b * s / 2 + 0.05, 'sleepers', { solid: false }); if (hide !== null) k.spot('crate', x, z, hide, { out: s / 2 + 0.5, eye: 0.85, peek: s / 2 - 0.06 }); };
  big(12.4, 17, 1.4, 'pallet', 90); big(26.6, 16.6, 1.5, 'sleepers', 180); big(34.6, 17.6, 1.4, 'pallet', 270); big(2.2, 13.6, 1.4, 'pallet', 90); big(33.2, 12.6, 1.3, 'pallet', 0); big(1.6, 2, 1.5, 'sleepers', 0); big(28.4, 13.4, 1.25, 'sleepers', 180); k.lockers(27, 0.55, 0, 5, [1, 3], { mat: 'lockerblue' }); k.lockers(11, 25.5, 180, 4, [0, 2]);
  for (const [x, z] of [[36.6, 3], [36.5, 3.75], [35.8, 3.3], [36.4, 9], [35.7, 9.3], [24.6, 15.2], [25.2, 24.9], [24.6, 25.1]]) k.prop(R() > 0.5 ? 'Barrel_01' : 'barrel_03', x, z);
  k.spot('barrel', 36.6, 6, 270, { out: 0.9, eye: 0.8, peek: 0.25 }); k.block(36.6, 6, 0.9, 0.9, 1.15, 'contblue'); k.box(36.1, 1.15, 5.5, 37.1, 1.22, 6.5, 'contyellow');
  for (const [x, z, y] of [[23.9, 13.2, 0], [25.6, 12.9, 8], [15.8, 14, 80]]) k.prop('concrete_road_barrier', x, z, { yaw: y }); k.prop('portable_generator', 19, 16.6, { yaw: 40 }); k.prop('hand_truck', 11.8, 14.9, { yaw: 200, solid: false }); k.prop('industrial_storage_cart', 29.5, 17.4, { yaw: 70 }); k.prop('trashbag', 37.2, 24.6); k.prop('trashbag', 36.6, 25); k.prop('utility_box_01', 37.4, 11.4, { yaw: 270, s: 1.4 }); k.prop('power_box_01', 37.7, 19, { y: 1.2, yaw: 270, solid: false });
  for (const [x, z] of [[28, 24.8], [28.6, 24.8], [28.3, 24.8]]) k.prop('cement_bag', x, z, { y: x === 28.3 ? 0.18 : 0, solid: x !== 28.3, s: 1.2 }); k.prop('ladder_sectioned_01', 37.65, 16, { yaw: 270, solid: false, s: 1.4 }); k.prop('WetFloorSign_01', 28.6, 9, { solid: false, yaw: 15 });
  // Dock doors
  for (const z of [5, 12.6, 20]) { k.box(37.82, 0, z - 1.8, 37.9, 3.6, z + 1.8, 'steel', { solid: false }); for (let y = 0.3; y < 3.6; y += 0.3) k.box(37.79, y, z - 1.8, 37.83, y + 0.02, z + 1.8, 'black', { solid: false }); for (const s of [-1.9, 1.8]) k.box(37.7, 0, z + s, 37.9, 3.7, z + s + 0.1, 'hazard', { solid: false }); }
  for (const [x0, z0, x1, z1] of [[12.9, 13, 13, 17.9], [24, 1.2, 24.1, 1.3], [12.9, 13, 27.6, 13.1], [19, 0.6, 19.1, 13]]) k.box(x0, 0, z0, x1, 0.004, z1, 'hazard', { solid: false });

  const pend = (x, z, p = 26, y = 4.6, c = '#ffd29a') => { k.prop('hanging_industrial_lamp', x, z, { y, s: 1.3, solid: false }); k.box(x - 0.01, y + 1.7, z - 0.01, x + 0.01, H, z + 0.01, 'black', { solid: false }); k.lamp(x, y - 0.08, z, c, p, { glow: 0.12 }); };
  pend(5, 7, 24); pend(19, 15, 30); pend(31.3, 5, 22, 5.2); pend(33.5, 15.2, 28); pend(8.5, 22.5, 24, 4.6, '#cfe2ff'); pend(25.6, 21.6, 20, 5);
  k.lamp(16.5, 5.2, 23, '#ffe0b0', 8, { glow: 0.09 }); k.lamp(17.5, 2.6, 22.6, '#ffb46a', 5, { glow: 0.07 }); k.lamp(9.5, 2.3, 4.4, '#ff8d5c', 1.6, { glow: 0.05, flicker: 0.6 }); k.lamp(37.4, 3.3, 9, '#ff5a3c', 2.2, { glow: 0.06 }); k.lamp(0.6, 3.3, 11, '#7fd6a2', 2.4, { glow: 0.06 });
  k.setBase(20.4, 14.9, 0); for (let i = 0; i < 12; i++) k.spawn(17.2 + (i % 6) * 0.95, 14.2 + (i > 5 ? 1.5 : 0), 0);
  k.box(-30, -0.35, -30, 68, -0.22, 56, 'concrete', { solid: false });
  return k.done();
}
