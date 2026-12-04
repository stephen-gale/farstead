// Builds public/models/*.glb from the CC0 model packs shared with Dungeon Healer (KayKit Adventurers and Skeletons,
// Quaternius monsters). Unlike the healer build, each model keeps the clips it needs under their own names, so the
// knight keeps his whole combo, block and dodge set.
//
//   node scripts/build-models.mjs <quaternius raw dir> <KayKit Adventurers dir> <KayKit Skeletons dir> [keys...]
//
// Raw Quaternius files live on the healer repo's `models` branch; the KayKit packs are on GitHub.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { statSync } from 'node:fs';

const [RAW, ADV, SKEL] = process.argv.slice(2, 5);
const raw = n => `${RAW}/${n}`;
const adv = n => `${ADV}/addons/kaykit_character_pack_adventures/Characters/gltf/${n}.glb`;
const skel = n => `${SKEL}/addons/kaykit_character_pack_skeletons/Characters/gltf/${n}.glb`;
const skelAsset = n => `${SKEL}/addons/kaykit_character_pack_skeletons/Assets/gltf/${n}.gltf`;

const MODELS = {
  knight: {
    src: adv('Knight'), drop: ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Spike_Shield', '2H_Sword'],
    clips: ['Idle', 'Running_A', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal', '1H_Melee_Attack_Chop',
      '1H_Melee_Attack_Stab', 'Blocking', 'Block_Hit', 'Block_Attack', 'Dodge_Forward', 'Hit_A', 'Death_A', 'Cheer'],
  },
  minion: {
    src: skel('Skeleton_Minion'),
    clips: ['Idle_Combat', 'Running_C', '1H_Melee_Attack_Slice_Diagonal', 'Hit_A', 'Hit_B', 'Death_C_Skeletons', 'Spawn_Ground_Skeletons'],
  },
  brute: {
    src: skel('Skeleton_Warrior'),
    clips: ['Idle_Combat', 'Walking_D_Skeletons', '1H_Melee_Attack_Jump_Chop', 'Hit_A', 'Block_Hit', 'Death_C_Skeletons', 'Spawn_Ground_Skeletons', 'Taunt'],
  },
  goblin: { src: raw('char__Goblin_Male.gltf'), clips: ['Idle', 'Run', 'SwordSlash', 'RecieveHit', 'Death'] },
  // Weapons, attached to a hand bone in the game.
  blade: { src: skelAsset('Skeleton_Blade'), clips: [] },
  axe: { src: skelAsset('Skeleton_Axe'), clips: [] },
};

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const only = process.argv.slice(5);
let total = 0;
for (const [key, m] of Object.entries(MODELS)) {
  if (only.length && !only.includes(key)) continue;
  const doc = await io.read(m.src);
  const root = doc.getRoot();
  for (const n of root.listNodes()) if (m.drop?.includes(n.getName())) n.dispose();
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
