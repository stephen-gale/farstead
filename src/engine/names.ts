// Place names: every run's places are named afresh (each area, each separate stretch of forest, and the town, whose
// names live in town.ts), drawn from these lists without repeats in a run. Our own names throughout.

export const PLACE_NAMES: Record<'forest' | 'cave' | 'crypt' | 'swamp' | 'desert' | 'snow', string[]> = {
  forest: ['Gloomwood', 'Thornwood', 'Briarholt', 'Mossvale', 'Ravenholt', 'Fernhollow', 'Ashgrove', 'Blackthorn', 'Whisperwood', 'Oldbark',
    'Hazelwick', 'Bramblewood', 'Wychwood', 'Greenmantle', 'Hollowoak', 'Shadebrook', 'Owlsreach', 'Elmshade', 'Rookwood', 'Tanglewild'],
  cave: ['The Hollows', 'Deepmaw', 'Gloamdeep', 'Stonegullet', 'The Burrows', 'Echoing Delve', 'Blackvein', 'Drip Hollow', 'Grimdelve',
    'The Underhang', 'Copperdeep', 'Shalecrawl'],
  crypt: ['The Ashen Crypt', 'Mournvault', 'Bonegate', 'The Silent Tomb', 'Duskbarrow', 'Hollowcairn', 'The Sunken Ossuary', 'Cinderbarrow',
    'Whitebone Vault', 'Lichgate', 'Greymourn', 'The Quiet Halls'],
  swamp: ['Blackwater Mire', 'Sludgemire', 'Rotfen', 'Mirefall', 'Bogmoor', 'Murkwallow', 'Stinkwater', "Toad's Edge", 'Greyfen', 'Wailing Marsh',
    'Gloomfen', 'Sallowmere'],
  desert: ['The Searing Sands', 'Sunscald', 'Dustreach', 'Bleakdune', 'Scorchwaste', 'The Salt Pans', 'Ember Flats', 'Drywell Wastes',
    'The Bonedunes', 'Glarewind', 'Redsand Expanse', 'Thirstmoor'],
  snow: ['The Frostmarch', 'Rimeholt', 'Whitepeak Fields', 'Shiverdeep', 'Icemantle', 'Frostfang Reach', 'Hoarvale', 'Snowmere', 'Glacierside',
    'The Pale Wastes', 'Brumevale', 'Coldcairn'],
};

/** What kind of place each is, shown under its name. */
export const BIOME_LABEL: Record<'forest' | 'cave' | 'crypt' | 'swamp' | 'desert' | 'snow' | 'town', string> = {
  forest: 'Forest', cave: 'Cave', crypt: 'Crypt', swamp: 'Swamp', desert: 'Desert', snow: 'Snowfields', town: 'Town',
};

/** A namer for one run: each call gives the next name of that kind, in a shuffled order, never the same twice. */
export function namer(r: () => number) {
  const left = new Map<string, string[]>();
  return (kind: keyof typeof PLACE_NAMES) => {
    let l = left.get(kind);
    if (!l || !l.length) {
      l = [...PLACE_NAMES[kind]];
      for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
      left.set(kind, l);
    }
    return l.pop()!;
  };
}
