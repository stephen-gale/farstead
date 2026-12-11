#!/usr/bin/env python3
"""Builds the game's recorded sounds and music into public/sounds/ from free (CC0) packs.

Sources (all CC0; credits in public/sounds/CREDITS.md):
  - Kenney's Impact Sounds and RPG Audio (already in public/sounds/: hits, thuds, leather, coins, grass steps); this
    script adds Kenney's concrete and snow footsteps from KENNEY (the Impact Sounds pack's folder).
  - OpenGameArt packs, taken from the zuujis-cc0 GitHub mirrors (github.com/zuujis-cc0/opengameart-*), cloned
    sparsely into MIRROR (one folder per repo, named r-<repo>, e.g. r-sound-effect-8):
      sound-effect-8   medieval-sound-effects-weapon-textures / -weapon-impacts (MedicineStorm): sword swings, clashes
      sound-effect-9   10-impactshield-blocks, air-woosh-move (StarNinjas, Almitory): shield blocks, the charge's rush
      sound-effect-10  horse-trotting (EZduzziteh): hooves
      sound-effect-11  fantozzis-footsteps-grasssand-stone (qubodup), different-steps-on-wood-stone-leaves-gravel-and-mud
                       (TinyWorlds), walking-on-snow-sound (IgnasD), footsteps-leather-cloth-armor and
                       male-gruntyelling-sounds (HaelDB)
      sound-effect     150-combat-sound-effects (untamedpixels): blade slices (the full repo clone, as oga1)
      music-*          one track for each kind of ground (MUSIC below)
Usage: python3 scripts/build-sounds.py MIRROR KENNEY
Long multi-take recordings are cut into single sounds at their silences; every sound is trimmed, faded and
normalised, then written as mono Ogg Vorbis. Music is written as stereo Ogg Vorbis (about 80 kbps).
"""
import subprocess, sys, os, glob
import numpy as np

MIRROR, KENNEY = sys.argv[1], sys.argv[2]
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'sounds')
SR = 44100


def load(f):
    raw = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def cut(x, thr_db=-38, gap=0.12, minlen=0.08, maxlen=1.5, tail=0.0):
    """The separate takes in a recording: runs above the threshold, split at gaps of silence."""
    hop = 256; n = len(x) // hop
    env = np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(1)); on = env > env.max() * 10 ** (thr_db / 20)
    segs, i, g = [], 0, int(gap * SR / hop)
    while i < n:
        if not on[i]: i += 1; continue
        j = last = i
        while j < n and j - last < g:
            if on[j]: last = j
            j += 1
        a, b = max(0, i - 4) * hop, min(len(x), (last + 6) * hop + int(tail * SR))
        if minlen * SR <= b - a <= (maxlen + tail) * SR: segs.append(x[a:b])
        i = j
    return segs


def write(name, x, peak_db=-1.0):
    x = x.astype(np.float32)
    fi, fo = min(len(x), int(0.004 * SR)), min(len(x), int(0.03 * SR))
    x[:fi] *= np.linspace(0, 1, fi); x[-fo:] *= np.linspace(1, 0, fo)
    x *= 10 ** (peak_db / 20) / (np.abs(x).max() + 1e-9)
    subprocess.run(['ffmpeg', '-v', 'quiet', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libvorbis', '-q:a', '4',
                    os.path.join(OUT, f'{name}.ogg')], input=x.tobytes(), check=True)


def pick(segs, k):
    """k of the takes, spread through the recording (the loudest of each stretch)."""
    if len(segs) <= k: return segs
    groups = np.array_split(np.arange(len(segs)), k)
    return [segs[max(g, key=lambda i: np.abs(segs[i]).max())] for g in groups]


def files(pattern):
    out = sorted(glob.glob(os.path.join(MIRROR, pattern)))
    assert out, pattern
    return out


def many(prefix, xs):
    for k, x in enumerate(xs): write(f'{prefix}_{k:02d}', x)
    print(f'{prefix}: {len(xs)}')


tex = 'r-sound-effect-8/medieval-sound-effects-weapon-textures/*/'
imp = 'r-sound-effect-8/medieval-sound-effects-weapon-impacts/*/'
# Sword swings: the sabre's for the combo, the axe's (heavier, longer) for the finisher.
many('swing', pick(cut(load(files(tex + 'Sabre Swing.wav')[0])), 8))
many('swingheavy', [s[:int(0.6 * SR)] for s in pick(cut(load(files(tex + 'Axe Swing.wav')[0]), maxlen=1.0), 6)])
# Blade on blade, with their ring: blocks and parries.
many('clash', pick(cut(load(files(imp + 'Sabre Norse Sword Blade on Blade.wav')[0]), tail=0.35), 5)
     + pick(cut(load(files(imp + 'Axe Norse Sword Blade on Blade.wav')[0]), tail=0.35), 3))
many('shield', [load(f) for f in files('r-sound-effect-9/10-impactshield-blocks/*/impact.[1-5].ogg')])
many('slice', [load(f)[:int(0.4 * SR)] for f in files('oga1/150-combat-sound-effects/*/01_combat_melee/knife_slice*.wav')])
write('rush_00', cut(load(files('r-sound-effect-9/air-woosh-move/air_move.wav')[0]), thr_db=-30, gap=0.15, maxlen=3)[0])
many('grunt', [load(f) for f in files('r-sound-effect-11/male-gruntyelling-sounds/*/*/3grunt[1-6].wav')])
# Footsteps, one set to each ground (grass is Kenney's, already in).
many('step_stone', [load(f) for f in files('r-sound-effect-11/fantozzis-footsteps-grasssand-stone/*/*/flac/Fantozzi-Stone*.flac')])
many('step_sand', [load(f) for f in files('r-sound-effect-11/fantozzis-footsteps-grasssand-stone/*/*/flac/Fantozzi-Sand*.flac')])
kdd = 'r-sound-effect-11/different-steps-on-wood-stone-leaves-gravel-and-mud/*/'
many('step_leaves', [load(f) for f in files(kdd + 'leaves0*.ogg')])
many('step_gravel', [load(f) for f in files(kdd + 'stone01.ogg')] + pick(cut(load(files(kdd + 'gravel.ogg')[0]), thr_db=-20, gap=0.04, minlen=0.05), 3))
many('step_mud', [load(f) for f in files(kdd + 'mud02.ogg')] + [load(f) for f in sorted(glob.glob(os.path.join(KENNEY, 'impact_soft_medium_00*.ogg')))[:4]])
many('step_snow', [load(f) for f in sorted(glob.glob(os.path.join(KENNEY, 'footstep_snow_00*.ogg')))]
     + [load(f) for f in files('r-sound-effect-11/walking-on-snow-sound/*/*/SnowWalk*.ogg')])
many('step_concrete', [load(f) for f in sorted(glob.glob(os.path.join(KENNEY, 'footstep_concrete_00*.ogg')))])
many('armour', [load(f) for f in files('r-sound-effect-11/footsteps-leather-cloth-armor/*/*/step_metal*.ogg')])
many('hoof', pick([s for s in cut(load(files('r-sound-effect-10/horse-trotting/Trot.ogg')[0]), thr_db=-20, gap=0.03, minlen=0.06) if len(s) < 0.2 * SR], 8))

# Music: a track to each kind of ground, looped (the forest's five in turn).
MUSIC = {
    'town': 'r-music-39/orchestral-and-world-music-pack/02_-_the_town_where_i_got_the_magic_bottle.ogg',  # Ragnar Random
    'forest': 'r-music-51/medieval-harvest-season/harvestseason_2.mp3',  # RandomMind (upbeat, in place of Joth's Fantasy Orchestral Theme)
    # (The forest has five, played in turn: RandomMind's other Medieval tracks and Mageonduty's Pretty Maiden.)
    'forest_2': 'r-music-69/medieval-the-bards-tale/The_Bards_Tale.mp3',  # RandomMind
    'forest_3': 'r-music-52/pretty-maiden-medievalfantasy-game-cheerful-opening/pretty-maiden-mageonduty.mp3',  # Mageonduty
    'forest_4': 'r-music-69/medieval-the-old-tower-inn/The_Old_Tower_Inn.mp3',  # RandomMind
    'forest_5': 'r-music-69/medieval-kings-feast/Kings_Feast_0.mp3',  # RandomMind
    'cave': 'r-music-55/the-deeper-caverns/the_deeper_caverns.flac',  # Tsorthan Grove
    'crypt': 'r-music-39/orchestral-and-world-music-pack/05_-_tower_of_the_vampire.ogg',  # Ragnar Random
    'swamp': 'r-music-39/ooskla-swamplands-1/oosklaswampland1_0.ogg',  # Tozan
    'desert': 'r-music-39/orchestral-and-world-music-pack/08_-_poison_the_sultan_with_saltpeter_slower_world_version.ogg',  # Ragnar Random
    'snow': 'r-music-74/fields-of-ice/Fields of Ice.wav',  # Jonathan So
}
for k, f in MUSIC.items():
    subprocess.run(['ffmpeg', '-v', 'quiet', '-y', '-i', os.path.join(MIRROR, f), '-ac', '2', '-ar', '44100', '-af', 'loudnorm=I=-18:TP=-1.5',
                    '-c:a', 'libvorbis', '-q:a', '1', os.path.join(OUT, f'music_{k}.ogg')], check=True)
    print('music', k)
