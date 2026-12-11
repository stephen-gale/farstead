// Builds public/models/*.glb from the CC0 model packs shared with Dungeon Healer (KayKit Adventurers and Skeletons,
// Quaternius monsters). Unlike the healer build, each model keeps the clips it needs under their own names, so the
// knight keeps his whole combo, block and dodge set.
//
//   node scripts/build-models.mjs <quaternius raw dir> <KayKit Adventurers dir> <KayKit Skeletons dir> \
//     <KayKit Medieval Hexagon dir> <KayKit Dungeon Remastered dir> <KayKit Forest Nature Pack dir> [keys...]
//
// Scenery (the PROPS list) goes to public/models/props/: trees, rocks and camp bits from Medieval Hexagon, ruins from
// Dungeon Remastered, and every tree, bush, rock and grass tuft from the Forest Nature Pack (as `f_<name>`; the raw zip
// is on this repo's `models` branch).
//
// Raw Quaternius files live on the healer repo's `models` branch; the KayKit packs are on GitHub. The wolf comes from
// Quaternius's Ultimate Animated Animals (CC0; the glTF folder is on this repo's `models` branch under
// animals/): point the ANIMALS environment variable at it.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { copyToDocument, dedup, meshopt, prune, resample, simplify, textureCompress, unpartition, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { statSync } from 'node:fs';

const [RAW, ADV, SKEL, HEX, DUN, FOREST] = process.argv.slice(2, 8);
const raw = n => `${RAW}/${n}`;
const animal = n => `${process.env.ANIMALS ?? 'animals'}/glTF/${n}.gltf`;
// Quaternius's Easy Animated Enemy Pack (CC0), on this repo's `models` branch as easy_enemy/ (FBX, plus glb converted
// with FBX2glTF: npm i fbx2gltf, then FBX2glTF --binary --input X.fbx --output X): point EASY at easy_enemy/glb.
const easy = n => `${process.env.EASY ?? 'easy_enemy/glb'}/${n}.glb`;
// Quaternius's Nature Crops Pack (CC0), the models the swamp uses, on the `models` branch as nature_crops/ (converted
// the same way): point CROPS at nature_crops/glb.
const crop = n => `${process.env.CROPS ?? 'nature_crops/glb'}/${n}.glb`;
// Quaternius's Fantasy Props MegaKit (CC0): the props the game uses are on the `models` branch as props_megakit/ (the
// glTF, their .bin and the trim sheets' base colours; the normal and ORM maps are left out, too heavy for a phone):
// point MEGA at it. Its trim sheets are big, so they're cut to 256 px, lossy.
const mk = n => `${process.env.MEGA ?? 'props_megakit'}/${n}.gltf`;
// Quaternius's Ultimate Nature Pack (CC0): the forest's oaks, birches, pines and willows, dead trees, a stump and a
// log, on the `models` branch as ultimate_nature/ (FBX converted with FBX2glTF): point NATURE at ultimate_nature/glb.
const town = n => `${process.env.TOWN ?? 'medieval_hexagon'}/gltf/buildings/${n}.gltf`, townDeco = n => `${process.env.TOWN ?? 'medieval_hexagon'}/gltf/decoration/props/${n}.gltf`;
const nat = n => `${process.env.NATURE ?? 'ultimate_nature/glb'}/${n}.glb`;
const nats = (key, n, count) => Object.fromEntries(Array.from({ length: count }, (_, k) => [`${key}_${k + 1}`, nat(`${n}_${k + 1}`)]));
const crops = (key, n, count) => Object.fromEntries(Array.from({ length: count }, (_, k) => [`${key}_${k + 1}`, crop(`${n}_${k + 1}`)]));
// KayKit Resource Bits (the zip is on this repo's `models` branch): point RESOURCE at the unzipped folder.
// KayKit Halloween Bits and Fantasy Weapons Bits (zips on the `models` branch): HALLOWEEN and WEAPONS point at them.
const hw = n => `${process.env.HALLOWEEN ?? 'halloween'}/KayKit_HalloweenBits_1.0_FREE/Assets/gltf/${n}.gltf`;
const fw = n => `${process.env.WEAPONS ?? 'weapons'}/KayKit_FantasyWeaponsBits_1.0_FREE/Assets/gltf/${n}.gltf`;
const res = n => `${process.env.RESOURCE ?? 'resource'}/KayKit_ResourceBits_1.0_FREE/Assets/gltf/${n}.gltf`;
const adv = n => `${ADV}/addons/kaykit_character_pack_adventures/Characters/gltf/${n}.glb`;
const advAsset = n => `${ADV}/addons/kaykit_character_pack_adventures/Assets/gltf/${n}.gltf`;
const skel = n => `${SKEL}/addons/kaykit_character_pack_skeletons/Characters/gltf/${n}.glb`;
const skelAsset = n => `${SKEL}/addons/kaykit_character_pack_skeletons/Assets/gltf/${n}.gltf`;
const hex = n => `${HEX}/addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration/${n}.gltf`;
const dun = n => `${DUN}/addons/kaykit_dungeon_remastered/Assets/gltf/${n}.gltf.glb`;

const PROPS = {
  tree_a: hex('nature/tree_single_A'), tree_b: hex('nature/tree_single_B'),
  trees_a_large: hex('nature/trees_A_large'), trees_a_medium: hex('nature/trees_A_medium'), trees_a_small: hex('nature/trees_A_small'),
  trees_b_large: hex('nature/trees_B_large'), trees_b_medium: hex('nature/trees_B_medium'), trees_b_small: hex('nature/trees_B_small'),
  tree_cut: hex('nature/tree_single_A_cut'),
  rock_a: hex('nature/rock_single_A'), rock_b: hex('nature/rock_single_B'), rock_c: hex('nature/rock_single_C'), rock_d: hex('nature/rock_single_D'), rock_e: hex('nature/rock_single_E'),
  mountain: hex('nature/mountain_A_grass_trees'), hill: hex('nature/hills_A_trees'),
  tent: hex('props/tent'), crate: hex('props/crate_A_big'), barrel: hex('props/barrel'), sack: hex('props/sack'),
  fence: hex('../buildings/neutral/fence_wood_straight'), weaponrack: hex('props/weaponrack'), lumber: hex('props/resource_lumber'), flag: hex('props/flag_red'),
  ruin_house: hex('../buildings/neutral/building_destroyed'),
  wall: dun('wall'), wall_broken: dun('wall_broken'), wall_arched: dun('wall_arched'), pillar: dun('pillar'), pillar_dec: dun('pillar_decorated'),
  rubble: dun('rubble_large'), rubble_half: dun('rubble_half'), column: dun('column'), banner: dun('banner_patternA_red'),
  torch: dun('torch_lit'), floor_tile: dun('floor_tile_large'), barrier: dun('barrier'), chest: dun('chest').replace('.gltf.glb', '.glb'),
  bones_sword: dun('sword_shield_broken'),
  // Cave dressing from Resource Bits: ore glinting in the rock, rubble and old timber.
  rb_stone_l: res('Stone_Chunks_Large'), rb_stone_s: res('Stone_Chunks_Small'),
  rb_gold: res('Gold_Nuggets'), rb_silver: res('Silver_Nuggets'), rb_iron: res('Iron_Nuggets'), rb_copper: res('Copper_Nuggets'),
  rb_gold_l: res('Gold_Nugget_Large'), rb_iron_l: res('Iron_Nugget_Large'),
  rb_logs: res('Wood_Log_Stack'), rb_planks: res('Wood_Planks_Stack_Small'), rb_pallet: res('Pallet_Wood'),
  // Bones, skulls, candles and coffins from Halloween Bits, for the skeletons' caves.
  hw_bone_a: hw('bone_A'), hw_bone_b: hw('bone_B'), hw_bone_c: hw('bone_C'), hw_ribcage: hw('ribcage'), hw_skull: hw('skull'),
  hw_skull_candle: hw('skull_candle'), hw_candles: hw('candle_triple'), hw_candle_melted: hw('candle_melted'), hw_coffin: hw('coffin'),
  hw_lantern: hw('lantern_standing'),
  // The graveyard round the crypt's mausoleum.
  hw_crypt: hw('crypt'), hw_grave_a: hw('grave_A'), hw_grave_b: hw('grave_B'), hw_grave_broken: hw('grave_A_destroyed'), hw_gravestone: hw('gravestone'),
  hw_marker_a: hw('gravemarker_A'), hw_marker_b: hw('gravemarker_B'), hw_fence: hw('fence'), hw_fence_broken: hw('fence_broken'), hw_fence_pillar: hw('fence_pillar'),
  hw_dead_l: hw('tree_dead_large'), hw_dead_m: hw('tree_dead_medium'), hw_dead_s: hw('tree_dead_small'), hw_post_lantern: hw('post_lantern'), hw_post_skull: hw('post_skull'),
  // Weapons the warrior can wield (shown in his hand by the weapon he has on).
  fw_sword_a: fw('sword_A'), fw_sword_b: fw('sword_B'), fw_sword_c: fw('sword_C'), fw_sword_d: fw('sword_D'), fw_sword_e: fw('sword_E'),
  // The gear's weapons and shields (src/ui/gearLook.ts picks one per class and type): the rest of Fantasy Weapons Bits,
  // and the Adventurers and Skeletons packs' own weapons and shields.
  fw_spear: fw('spear_A'), fw_halberd: fw('halberd'), fw_shield_a: fw('shield_A'), fw_shield_b: fw('shield_B'), fw_shield_c: fw('shield_C'),
  aw_sword_1h: advAsset('sword_1handed'), aw_sword_2h: advAsset('sword_2handed'), aw_sword_2h_c: advAsset('sword_2handed_color'),
  aw_axe_1h: advAsset('axe_1handed'), aw_axe_2h: advAsset('axe_2handed'),
  aw_shield_round: advAsset('shield_round'), aw_shield_square: advAsset('shield_square'), aw_shield_badge: advAsset('shield_badge'), aw_shield_spikes: advAsset('shield_spikes'),
  sk_axe: skelAsset('Skeleton_Axe'), sk_shield_a: skelAsset('Skeleton_Shield_Large_A'), sk_shield_b: skelAsset('Skeleton_Shield_Large_B'),
  // The Archer's: bows and crossbows.
  fw_bow_a: fw('bow_A_withString'), fw_bow_b: fw('bow_B_withString'),
  aw_quiver: advAsset('quiver'), aw_crossbow_1h: advAsset('crossbow_1handed'), aw_crossbow_2h: advAsset('crossbow_2handed'), sk_crossbow: skelAsset('Skeleton_Crossbow'),
  fw_axe_a: fw('axe_A'), fw_axe_b: fw('axe_B'), fw_axe_c: fw('axe_C'), fw_hammer_a: fw('hammer_A'), fw_hammer_b: fw('hammer_B'), fw_hammer_c: fw('hammer_C'),
  hw_dirt_grave: hw('floor_dirt_grave'),
  // The swamp: reeds (rice), bamboo, berry bushes, mushrooms, palms, grass, flowers and a vine.
  ...crops('sw_reed', 'Rice', 4), ...crops('sw_bamboo', 'Bamboo', 4), ...crops('sw_bush', 'BushBerries', 4), ...crops('sw_mush', 'Mushroom', 4),
  ...crops('sw_palm', 'PalmTree', 4), ...crops('sw_grass', 'Grass', 4), ...crops('sw_flower', 'Flower', 4), sw_vine: crop('Pumpkin_Crop'),
  // Dressing from the Props MegaKit: crates, barrels and a weapon stand for camps, the cave's wall lanterns, an anvil
  // and chains, the crypt's cages, candle stands and chests, a banner, and a cauldron and pot for the swamp.
  mk_crate: mk('Crate_Wooden'), mk_barrel: mk('Barrel'), mk_weaponstand: mk('WeaponStand'), mk_lantern: mk('Lantern_Wall'), mk_anvil: mk('Anvil'),
  mk_chain: mk('Chain_Coil'), mk_cage: mk('Cage_Small'), mk_candles: mk('CandleStick_Stand'), mk_chest: mk('Chest_Wood'), mk_banner: mk('Banner_1'),
  mk_cauldron: mk('Cauldron'), mk_pot: mk('Pot_1'),
  // The forest's trees (Ultimate Nature Pack).
  ...nats('un_oak', 'CommonTree', 5), ...nats('un_birch', 'BirchTree', 5), ...nats('un_pine', 'PineTree', 5), ...nats('un_willow', 'Willow', 5),
  un_dead_1: nat('CommonTree_Dead_1'), un_dead_2: nat('CommonTree_Dead_2'), un_willow_dead: nat('Willow_Dead_1'), un_stump: nat('TreeStump_Moss'), un_log: nat('WoodLog_Moss'),
  // The town you set out from (the Medieval Hexagon pack's buildings, from the zip on the models branch: `medieval_hexagon/`),
  // in each of its four roof colours, and its walls, gate (doors swung open), corner towers and clutter.
  ...Object.fromEntries(['blue', 'red', 'green', 'yellow'].flatMap(c => [
    ['home_A', 'home_a'], ['home_B', 'home_b'], ['tavern', 'tavern'], ['blacksmith', 'blacksmith'], ['church', 'church'], ['market', 'market'], ['well', 'well'], ['windmill', 'windmill'], ['tower_base', 'tower'], ['lumbermill', 'lumbermill'],
  ].map(([n, k]) => [`t_${k}_${c}`, town(`${c}/building_${n}_${c}`)]).concat([[`t_flag_${c}`, townDeco(`flag_${c}`)]]))),
  t_wall: town('neutral/wall_straight'), t_gate: town('neutral/wall_straight_gate'), t_fence: town('neutral/fence_wood_straight'), t_stage: town('neutral/building_stage_A'),
  t_barrel: townDeco('barrel'), t_crate: townDeco('crate_A_big'), t_crate_b: townDeco('crate_B_small'), t_sack: townDeco('sack'), t_bucket: townDeco('bucket_water'), t_lumber: townDeco('resource_lumber'), t_crates_long: townDeco('crate_long_A'), t_wheelbarrow: townDeco('wheelbarrow'),
  // The snowfields: the same pack's snowy pines, oaks, birches, dead trees, rocks, bushes, a stump and a log.
  ...nats('sn_pine', 'PineTree_Snow', 5), sn_oak_1: nat('CommonTree_Snow_1'), sn_oak_3: nat('CommonTree_Snow_3'), sn_birch_1: nat('BirchTree_Snow_1'), sn_birch_2: nat('BirchTree_Snow_2'),
  sn_dead_1: nat('CommonTree_Dead_Snow_1'), sn_dead_3: nat('CommonTree_Dead_Snow_3'), ...nats('sn_rock', 'Rock_Snow', 4), ...nats('sn_bush', 'Bush_Snow', 2), sn_stump: nat('TreeStump_Snow'), sn_log: nat('WoodLog_Snow'),
  // The desert: cacti and dry grass (wheat).
  ...crops('ds_cactus', 'Cactus', 4), ds_cactus_5: crop('Cactus_Crop'), ...crops('ds_grass', 'Wheat', 4), hw_pumpkin: hw('pumpkin_orange_jackolantern'), hw_pine_o: hw('tree_pine_orange_medium'), hw_pine_y: hw('tree_pine_yellow_medium'),
};
// The Forest Nature Pack: every model except the bare grass meshes and single-sided duplicates.
import { readdirSync } from 'node:fs';
const forestDir = `${FOREST}/KayKit_Forest_Nature_Pack_1.0_FREE/Assets/gltf`;
for (const f of readdirSync(forestDir)) {
  if (!f.endsWith('.gltf') || /_Mesh|Singlesided/i.test(f)) continue;
  PROPS[`f_${f.replace('_Color1.gltf', '').toLowerCase()}`] = `${forestDir}/${f}`;
}

const MODELS = {
  knight: {
    src: adv('Knight'), drop: ['Badge_Shield', 'Rectangle_Shield', 'Spike_Shield'], // (his off-hand and two-handed swords stay, hidden: where gear's weapons go)
    clips: ['Idle', 'Running_A', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal', '1H_Melee_Attack_Chop',
      '1H_Melee_Attack_Stab', '2H_Melee_Attack_Chop', '2H_Melee_Attack_Spin', '2H_Melee_Attack_Slice', '2H_Melee_Attack_Stab', '2H_Melee_Idle',
      'Dualwield_Melee_Attack_Chop', 'Dualwield_Melee_Attack_Slice', 'Dualwield_Melee_Attack_Stab', 'Blocking', 'Block_Hit', 'Block_Attack', 'Dodge_Forward', 'Hit_A', 'Death_A', 'Cheer', 'Sit_Chair_Pose'], // (Sit_Chair_Pose: in the saddle)
  },
  // The Archer: the Rogue, her hood (from Rogue_Hooded) added as a head of its own, shown with a helm (gearLook.ts).
  // Her knife, off-hand knife and crossbows stay, hidden: where gear's weapons go.
  rogue: {
    src: adv('Rogue'), hood: adv('Rogue_Hooded'), drop: ['Throwable'],
    clips: ['Idle', 'Running_A', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal', '1H_Melee_Attack_Chop',
      '1H_Melee_Attack_Stab', 'Dualwield_Melee_Attack_Chop', 'Dualwield_Melee_Attack_Slice', 'Dualwield_Melee_Attack_Stab',
      '2H_Ranged_Shoot', '2H_Ranged_Aiming', '1H_Ranged_Shoot', 'Blocking', 'Block_Hit', 'Dodge_Forward', 'Hit_A', 'Death_A', 'Cheer', 'Sit_Chair_Pose'],
  },
  minion: {
    src: skel('Skeleton_Minion'),
    clips: ['Idle_Combat', 'Running_C', '1H_Melee_Attack_Slice_Diagonal', 'Hit_A', 'Hit_B', 'Death_C_Skeletons', 'Spawn_Ground_Skeletons', 'Skeletons_Inactive_Floor_Pose', 'Skeletons_Awaken_Floor'],
  },
  brute: {
    src: skel('Skeleton_Warrior'),
    clips: ['Idle_Combat', 'Walking_D_Skeletons', '1H_Melee_Attack_Jump_Chop', 'Hit_A', 'Block_Hit', 'Death_C_Skeletons', 'Spawn_Ground_Skeletons', 'Skeletons_Inactive_Floor_Pose', 'Skeletons_Awaken_Floor', 'Taunt'],
  },
  wolf: { src: animal('Wolf'), clips: ['Idle', 'Walk', 'Gallop', 'Attack', 'Idle_HitReact_Left', 'Death'] },
  // The cave's vermin.
  rat: { src: easy('Rat'), clips: ['Rat_Idle', 'Rat_Run', 'Rat_Attack', 'Rat_Jump', 'Rat_Death'] },
  // The swamp's creatures.
  wasp: { src: easy('Wasp'), clips: ['Wasp_Flying', 'Wasp_Attack', 'Wasp_Death'] },
  snake: { src: easy('Snake'), clips: ['Snake_Idle', 'Snake_Walk', 'Snake_Attack', 'Snake_Jump'] },
  frog: { src: easy('Frog'), clips: ['Frog_Idle', 'Frog_Jump', 'Frog_Attack', 'Frog_Death'] },
  spider: { src: easy('Spider'), clips: ['Spider_Idle', 'Spider_Walk', 'Spider_Attack', 'Spider_Jump', 'Spider_Death'] },
  // From Quaternius's Ultimate Animated Character Pack (raw on the healer repo's models branch): the crypt's zombies and
  // the desert's bandits; and from his Ultimate Monsters, the desert's cactus creatures.
  zombie: { src: raw('char__Zombie_Male.gltf'), clips: ['Idle', 'Walk', 'Punch', 'RecieveHit', 'Death'] },
  bandit: { src: raw('char__Ninja_Sand.gltf'), clips: ['Idle', 'Run', 'SwordSlash', 'RecieveHit', 'Death'] },
  // The forest's: woodland bandits (the desert's bandit in forest green and brown), ogres (Ultimate Monsters' orc, with
  // his own club) and rock elementals (its Goleling, evolved).
  // (Red hoods, dark brown armour: the hood is cut off the cloth's material by height, so it can have a colour of its own.)
  woodbandit: { src: raw('char__Ninja_Sand.gltf'), clips: ['Idle', 'Run', 'SwordSlash', 'RecieveHit', 'Death'], hoodCut: { from: 'Main', above: 2.2, colour: [0.42, 0.035, 0.03] }, recolour: { Main: [0.085, 0.05, 0.025], Grey: [0.05, 0.03, 0.015], Details: [0.03, 0.018, 0.01] } },
  ogre: { src: raw('big__Orc.gltf'), clips: ['Idle', 'Walk', 'Weapon', 'HitReact', 'Death'] },
  golem: { src: raw('flying__Goleling_Evolved.gltf'), clips: ['Flying_Idle', 'Fast_Flying', 'Punch', 'HitReact', 'Death'], stone: true },
  thornhulk: { src: raw('big__Cactoro.gltf'), clips: ['Idle', 'Walk', 'Punch', 'HitReact', 'Death'] },
  prickling: { src: raw('blob__Cactoro.gltf'), clips: ['Idle', 'Walk', 'Bite_Front', 'HitRecieve', 'Death'] },
  // The snowfields' creatures: snowlings (Ultimate Monsters' little yeti), ice wolves (the animals pack's husky), frost
  // raiders (the character pack's viking) and yetis.
  snowling: { src: raw('blob__Yeti.gltf'), clips: ['Idle', 'Walk', 'Bite_Front', 'HitRecieve', 'Death'] },
  // The warrior's horse (the animals pack's), mounted after a few seconds' running.
  horse: { src: animal('Horse'), clips: ['Idle', 'Walk', 'Gallop'] },
  icewolf: { src: animal('Husky'), clips: ['Idle', 'Walk', 'Gallop', 'Attack', 'Idle_HitReact_Left', 'Death'] },
  raider: { src: raw('char__Viking_Male.gltf'), clips: ['Idle', 'Run', 'SwordSlash', 'RecieveHit', 'Death'] },
  yeti: { src: raw('big__Yeti.gltf'), clips: ['Idle', 'Walk', 'Punch', 'HitReact', 'Death'] },
  // Each area's boss (from Ultimate Monsters): the cave's Sporeking, the swamp's Bog Tyrant, the desert's Sand Reaver and
  // the snowfields' Rime Fiend. (The forest's Chieftain and the crypt's Lich are the skeleton warrior and mage, grown.)
  sporeking: { src: raw('big__MushroomKing.gltf'), clips: ['Idle', 'Walk', 'Weapon', 'HitReact', 'Death'] },
  bogtyrant: { src: raw('big__Frog.gltf'), clips: ['Idle', 'Walk', 'Punch', 'HitReact', 'Death'] },
  sandreaver: { src: raw('big__Ninja.gltf'), clips: ['Idle', 'Run', 'Weapon', 'HitReact', 'Death'] },
  rimefiend: { src: raw('big__BlueDemon.gltf'), clips: ['Idle', 'Walk', 'Weapon', 'HitReact', 'Death'] },
  // The town's folk (Quaternius's characters): loaded when a run starts, standing about, chatting and walking the
  // streets, and a guard by the gate.
  ...Object.fromEntries([['v_chef', 'Chef_Male'], ['v_elder', 'OldClassy_Male'], ['v_lady', 'OldClassy_Female'], ['v_worker', 'Worker_Male'], ['v_workwoman', 'Worker_Female'],
    ['v_man', 'Casual_Male'], ['v_woman', 'Casual_Female'], ['v_lass', 'Casual2_Female'], ['v_guard', 'BlueSoldier_Male']].map(([k, n]) => [k, { src: raw(`char__${n}.gltf`), clips: ['Idle', 'Walk', 'Victory'] }])),
  goblin: { src: raw('char__Goblin_Male.gltf'), clips: ['Idle', 'Run', 'SwordSlash', 'RecieveHit', 'Death'] },
  mage: {
    src: adv('Mage'), drop: ['Spellbook', 'Spellbook_open', '1H_Wand'],
    clips: ['Idle', 'Running_A', 'Spellcast_Shoot', 'Spellcast_Raise', 'Spellcast_Long', 'Blocking', 'Block_Hit', 'Dodge_Forward', 'Hit_A', 'Death_A', 'Cheer'],
  },
  archer: { src: skel('Skeleton_Rogue'), clips: ['Idle_Combat', 'Running_C', '1H_Ranged_Shoot', 'Hit_A', 'Death_C_Skeletons', 'Spawn_Ground_Skeletons', 'Skeletons_Inactive_Floor_Pose', 'Skeletons_Awaken_Floor'] },
  skelmage: { src: skel('Skeleton_Mage'), clips: ['Idle_Combat', 'Running_C', 'Spellcast_Shoot', 'Hit_A', 'Death_C_Skeletons', 'Spawn_Ground_Skeletons', 'Skeletons_Inactive_Floor_Pose', 'Skeletons_Awaken_Floor'] },
  crossbow: { src: skelAsset('Skeleton_Crossbow'), clips: [] },
  staff: { src: skelAsset('Skeleton_Staff'), clips: [] },
  arrow: { src: skelAsset('Skeleton_Arrow'), clips: [] },
  // Weapons, attached to a hand bone in the game.
  blade: { src: skelAsset('Skeleton_Blade'), clips: [] },
  axe: { src: skelAsset('Skeleton_Axe'), clips: [] },
};

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const only = process.argv.slice(8);
import { existsSync, mkdirSync } from 'node:fs';
mkdirSync('public/models/props', { recursive: true });
for (const [key, src] of Object.entries(PROPS)) {
  if (only.length && !only.includes(key) && !only.includes('props')) continue; // `props` builds all scenery
  if (!existsSync(src)) throw new Error(`${key}: ${src} not found`);
  const doc = await io.read(src);
  for (const a of doc.getRoot().listAnimations()) a.dispose();
  // The town gate's doors stand open (swung in, a little past square), so the way out reads at a glance.
  if (key === 't_gate') for (const n of doc.getRoot().listNodes()) {
    const s = /door_left/.test(n.getName()) ? 1 : /door_right/.test(n.getName()) ? -1 : 0, a = s * 1.9 / 2;
    if (s) n.setRotation([0, Math.sin(a), 0, Math.cos(a)]);
  }
  // The FBX-converted nature models come out part metal (dull and dark under our light): matte, a little brighter.
  // Their leaves made a touch greener (closer to the KayKit trees beside them), and their meshes simplified to about half
  // (1,600–2,900 triangles a tree is a lot for a phone with a forest of them).
  if (key.startsWith('un_') || key.startsWith('sn_')) {
    for (const m of doc.getRoot().listMaterials()) {
      m.setMetallicFactor(0); m.setRoughnessFactor(0.95);
      const [r, g, b, a] = m.getBaseColorFactor(), leaf = /green/i.test(m.getName());
      // (The snowy ones' snow comes out a dull lilac: made white with a cold tint; their needles a deep evergreen.)
      if (key.startsWith('sn_')) { m.setBaseColorFactor(/snow/i.test(m.getName()) ? [0.86, 0.9, 0.97, a] : leaf ? [r * 1.1, g * 1.4, b * 1.2, a] : [Math.min(1, r * 1.5), Math.min(1, g * 1.5), Math.min(1, b * 1.5), a]); continue; }
      m.setBaseColorFactor(leaf ? [Math.min(1, r * 1.3), Math.min(1, g * 2.1), Math.min(1, b * 1.2), a] : [Math.min(1, r * 1.35), Math.min(1, g * 1.35), Math.min(1, b * 1.35), a]);
    }
    // (Faceted models split every corner by its normal, so nothing would merge: the normals go, the game draws them
    // flat-shaded, and the shared corners can then be simplified.)
    for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) prim.setAttribute('NORMAL', null);
    await MeshoptSimplifier.ready;
    await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.45, error: 0.015 }));
  }
  const big = key.startsWith('mk_'); // (the MegaKit's trim sheets)
  await doc.transform(prune(), dedup(), weld(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: big ? [256, 256] : [512, 512], lossless: !big, quality: 80 }), prune());
  await doc.transform(meshopt({ encoder: MeshoptEncoder }));
  await io.write(`public/models/props/${key}.glb`, doc);
  console.log('prop', key.padEnd(14), `${(statSync(`public/models/props/${key}.glb`).size / 1024).toFixed(0)} KB`);
}
let total = 0;
for (const [key, m] of Object.entries(MODELS)) {
  if (only.length && !only.includes(key)) continue;
  const doc = await io.read(m.src);
  const root = doc.getRoot();
  for (const n of root.listNodes()) if (m.drop?.includes(n.getName())) n.dispose();
  if (m.hood) {
    // The hooded head: its mesh copied in, on a node of its own bound to this rig's skin (the same rig, joint for joint).
    const hd = await io.read(m.hood), hn = hd.getRoot().listNodes().find(n => n.getName() === 'Rogue_Head_Hooded');
    const head = root.listNodes().find(n => n.getName() === 'Rogue_Head');
    const names = s => s.listJoints().map(j => j.getName()).join();
    if (names(hn.getSkin()) !== names(head.getSkin())) throw new Error('hood: rigs differ');
    const map = copyToDocument(doc, hd, [hn.getMesh()]);
    const node = doc.createNode('Rogue_Head_Hooded').setMesh(map.get(hn.getMesh())).setSkin(head.getSkin())
      .setTranslation(hn.getTranslation()).setRotation(hn.getRotation()).setScale(hn.getScale());
    head.getParentNode()?.addChild(node);
    await doc.transform(unpartition()); // (one buffer, as a .glb needs)
  }
  // Quaternius's people ship with their skin left near black (to be set): a warm mid tone (the townsfolk get their
  // own tones in the game).
  for (const mat of root.listMaterials()) if (mat.getName() === 'Skin' && Math.max(...mat.getBaseColorFactor().slice(0, 3)) < 0.02) mat.setBaseColorFactor([0.7, 0.42, 0.25, 1]);
  if (m.hoodCut) {
    // Triangles of the `from` material above `above` (mesh space) move to a primitive of their own, the hood.
    for (const mesh of root.listMeshes()) for (const prim of [...mesh.listPrimitives()]) {
      if (prim.getMaterial()?.getName() !== m.hoodCut.from) continue;
      const pos = prim.getAttribute('POSITION'), idx = prim.getIndices(), all = idx.getArray(), keep = [], hood = [];
      for (let t = 0; t < all.length; t += 3) {
        const y = (pos.getElement(all[t], [])[1] + pos.getElement(all[t + 1], [])[1] + pos.getElement(all[t + 2], [])[1]) / 3;
        (y > m.hoodCut.above ? hood : keep).push(all[t], all[t + 1], all[t + 2]);
      }
      if (!hood.length) continue;
      const Arr = all.constructor;
      idx.setArray(new Arr(keep));
      const hp = prim.clone(), hm = prim.getMaterial().clone().setName('Hood').setBaseColorFactor([...m.hoodCut.colour, 1]);
      hp.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Arr(hood)).setBuffer(idx.getBuffer())).setMaterial(hm);
      mesh.addPrimitive(hp);
    }
  }
  for (const mat of root.listMaterials()) { const c = m.recolour?.[mat.getName()]; if (c) mat.setBaseColorFactor([...c, 1]); }
  if (m.stone) {
    // (The rock elemental: its atlas turned to grey-brown stone, the darks kept for its eyes and mouth.)
    for (const tex of root.listTextures()) {
      const img = await sharp(Buffer.from(tex.getImage())).greyscale().linear(1.15, -10).tint({ r: 150, g: 136, b: 118 }).png().toBuffer();
      tex.setImage(new Uint8Array(img)).setMimeType('image/png');
    }
  }
  const short = a => a.getName().replace(/^.*\|/, '');
  const anims = root.listAnimations();
  const kept = [];
  for (const a of anims) {
    if (m.clips.includes(short(a))) { a.setName(short(a)); kept.push(a); continue; }
    // Samplers outlive their animation unless disposed too.
    a.listChannels().forEach(c => c.dispose()); a.listSamplers().forEach(x => x.dispose()); a.dispose();
  }
  const missing = m.clips.filter(c => !kept.some(a => a.getName() === c));
  if (missing.length) throw new Error(`${key}: missing clips ${missing.join(', ')}`);
  await doc.transform(resample(), prune(), dedup(), weld(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], lossless: true }), prune());
  await doc.transform(meshopt({ encoder: MeshoptEncoder }));
  const out = `public/models/${key}.glb`;
  await io.write(out, doc);
  const size = statSync(out).size; total += size;
  console.log(key.padEnd(8), `${(size / 1024).toFixed(0)} KB`.padStart(7), kept.map(a => a.getName()).join(' '));
}
console.log('total', `${(total / 1024).toFixed(0)} KB`);
