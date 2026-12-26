// Poly Haven model ids used by the maps, with a triangle budget where the default is wrong.
export const PROPS = Object.fromEntries(`
Sofa_01 sofa_02 sofa_03 ArmChair_01 modern_arm_chair_01 mid_century_lounge_chair CoffeeTable_01 modern_coffee_table_01 Television_01
GothicBed_01 ClassicNightstand_01 GothicCabinet_01 GothicCommode_01 ClassicConsole_01 dining_table dining_chair_02 WoodenTable_01
wooden_bookshelf_worn Shelf_01 electric_stove potted_plant_01 potted_plant_02 potted_plant_04 pachira_aquatica_01 vintage_grandfather_clock_01
ornate_mirror_01 fancy_picture_frame_01 fancy_picture_frame_02 hanging_picture_frame_01 hanging_picture_frame_02 hanging_picture_frame_03 painted_wooden_cabinet painted_wooden_cabinet_02 modern_wooden_cabinet
vintage_cabinet_01 desk_lamp_arm_01 Chandelier_02 modern_ceiling_lamp_01 ceiling_fan wicker_basket_01 Ottoman_01 chess_set
chinese_screen_panels vintage_suitcase marble_bust_01 tea_set_01 vintage_microwave wall_clock vintage_day_bed Rockingchair_01 drawer_cabinet
SchoolChair_01 SchoolDesk_01 standing_chalkboard_01 metal_office_desk GreenChair_01 steel_frame_shelves_01 steel_frame_shelves_02 steel_frame_shelves_03
wooden_display_shelves_01 korean_fire_extinguisher_01 WetFloorSign_01 football metal_trash_can industrial_microscope bunsen_burner chemistry_set
mounted_fluorescent_lights cardboard_box_01 fire_alarm worn_metal_rack plastic_monobloc_chair_01 metal_stool_01 bar_chair_round_01
shrub_01 shrub_02 shrub_03 shrub_04 fern_02 painted_wooden_bench wooden_picnic_table outdoor_table_chair_set_01 stone_fire_pit boulder_01 rock_moss_set_01
tree_stump_01 dead_tree_trunk street_lamp_01 garden_gnome planter_box_01 planter_box_02 watering_can_metal_01 covered_car concrete_cat_statue horse_statue_01 gothic_statue
wooden_crate_01 wooden_crate_02 wooden_military_crate Barrel_01 Barrel_02 barrel_03 hand_truck tool_cart metal_tool_chest portable_generator concrete_road_barrier old_tyre
hanging_industrial_lamp industrial_storage_cart cement_bag plastic_crate_01 plastic_crate_02 drill_press_01 propane_tank utility_box_01 trashbag wine_barrel_01 wooden_barrels_01
industrial_wall_lamp modular_airduct_rectangular_01 ladder_sectioned_01 power_box_01
cannon_01 dutch_ship_medium spinning_wheel_01 treasure_chest vintage_spacecraft_instrument lion_head bull_head kite_shield antique_ceramic_vase_01
ceramic_vase_01 ceramic_vase_02 brass_vase_01 bronze_whale_statue bronze_shark_statue carved_wooden_elephant chinese_cabinet chinese_commode chinese_sofa chinese_chandelier vintage_telephone_wall_clock large_castle_door
`.trim().split(/\s+/).map((id) => [id, {}]));
const set = (ids, o) => ids.split(' ').forEach((id) => Object.assign(PROPS[id], o));
set('Sofa_01 sofa_02 sofa_03 GothicBed_01 GothicCabinet_01 covered_car chinese_screen_panels vintage_cabinet_01 painted_wooden_cabinet horse_statue_01 gothic_statue', { tex: 1024, tris: 6000 });
set('chemistry_set tea_set_01 industrial_microscope', { tris: 2500 });
set('dutch_ship_medium', { tex: 1024, tris: 14000 });
set('shrub_01 shrub_02 shrub_03 shrub_04 fern_02 potted_plant_01 potted_plant_02 potted_plant_04 pachira_aquatica_01', { tris: 5000 });
set('football', { pick: /_inflated/ });
set('SchoolChair_01 SchoolDesk_01 dining_chair_02 cardboard_box_01 wooden_crate_01 wooden_crate_02 Barrel_01 Barrel_02 barrel_03 plastic_crate_01 plastic_crate_02 metal_trash_can', { tris: 1800 });
// Single pieces taken out of Poly Haven sets.
const from = (src, parts, o = {}) => { for (const [id, pick] of Object.entries(parts)) PROPS[id] = { src, pick, ...o }; };
from('rock_moss_set_01', { rock_a: /rock01/, rock_b: /rock02/, rock_c: /rock04/ }, { tris: 1800 });
from('pachira_aquatica_01', { pachira_tall: /_d$/, pachira_mid: /_c$/ }, { tris: 5000 });
from('metal_trash_can', { bin_rust: /rust/ }, { tris: 2500 });
from('vintage_suitcase', { suitcase: /_02_/ }, { tris: 2500 });
from('fern_02', { fern: /_a$/ }, { tris: 2500 });
from('shrub_02', { shrub_a: /_a$/, shrub_d: /_d$/ }, { tris: 5000 });
from('modular_airduct_rectangular_01', { duct: /straight|_a$|01$/ }, { tris: 1500 });
for (const id of ['rock_moss_set_01', 'pachira_aquatica_01', 'metal_trash_can', 'vintage_suitcase', 'fern_02', 'shrub_02', 'shrub_01', 'shrub_03', 'shrub_04', 'modular_airduct_rectangular_01', 'wooden_barrels_01']) delete PROPS[id];
// Trees and hedging grown with ez-tree (MIT).
for (const id of ['oak_a', 'oak_b', 'ash_a', 'aspen_a', 'pine_a', 'pine_b', 'bush_a', 'bush_b']) PROPS[id] = { src: 'tree:' + id, tris: 1e6, tex: 512, rooted: true };
