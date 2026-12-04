// Our own square icons for the talents: a bold glyph on a painted gradient with a bevelled frame.

const GLYPH: Record<string, string> = {
  might: '<path d="M19 2l3 0 0 3-9.5 9.5 1.5 1.5-1.5 1.5-1.8-1.8L6 20l-2 2-2-2 2-2 4.3-4.7-1.8-1.8L8 10l1.5 1.5z"/>',
  fury: '<path d="M13 2L4 14h6l-2 8 10-12h-6z"/>',
  vigour: '<path d="M12 21s-8-5-8-11a4.5 4.5 0 018-3 4.5 4.5 0 018 3c0 6-8 11-8 11z"/>',
  leech: '<path d="M12 2s7 8 7 13a7 7 0 01-14 0c0-5 7-13 7-13z"/>',
  cleave: '<path d="M3 15a9 9 0 0118 0h-3a6 6 0 00-12 0z"/><path d="M11 4h2v6h-2z"/>',
  ram: '<path d="M2 12h10l-4-6h4l6 6-6 6h-4l4-6H2z"/><path d="M19 5h3v14h-3z"/>',
  bulwark: '<path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z"/><path fill="#0005" d="M12 6l4 1.5v3.5c0 2.6-1.7 4.8-4 5.7z"/>',
  execute: '<path d="M12 2a8 8 0 00-8 8c0 3 1.6 5 3 6v3h10v-3c1.4-1 3-3 3-6a8 8 0 00-8-8z"/><circle fill="#0006" cx="9" cy="10" r="2"/><circle fill="#0006" cx="15" cy="10" r="2"/>',
  swift: '<path d="M3 6l7 6-7 6V6zm8 0l7 6-7 6V6z"/>',
  crit: '<path d="M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/>',
  thorns: '<path d="M12 1l2 5 4-3-1 5 5 1-4 3 4 3-5 1 1 5-4-3-2 5-2-5-4 3 1-5-5-1 4-3-4-3 5-1-1-5 4 3z"/>',
  mend: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  impale: '<path d="M21 3l-2 7-2.5-2.5L5 19l-2-2L14.5 5.5 12 3z"/><path d="M4 21l2-5 3 3z"/>',
  shock: '<circle cx="12" cy="12" r="3"/><path d="M12 5a7 7 0 017 7h-2a5 5 0 00-10 0H5a7 7 0 017-7z"/><path d="M12 1a11 11 0 0111 11h-2a9 9 0 00-18 0H1A11 11 0 0112 1z" opacity=".6"/><path d="M5 14h14l-2 6H7z"/>',
  sweep: '<path d="M12 3a9 9 0 019 9h3l-4 5-4-5h3a7 7 0 00-7-7z"/><path d="M12 21a9 9 0 01-9-9H0l4-5 4 5H5a7 7 0 007 7z"/><circle cx="12" cy="12" r="2.5"/>',
};

const TINT: Record<string, [string, string]> = {
  might: ['#e05a3a', '#5a1408'], fury: ['#f0c040', '#6a4008'], vigour: ['#e04a6a', '#5a0a20'], leech: ['#c02a3a', '#3a0408'],
  cleave: ['#d8d0c0', '#4a4440'], ram: ['#d8a040', '#5a3008'], bulwark: ['#5a8ae0', '#0a2050'], execute: ['#b07ae0', '#2a0a50'],
  swift: ['#6ad8a0', '#0a4a2a'], crit: ['#fff0a0', '#8a6a10'], thorns: ['#a0b060', '#2a3008'], mend: ['#70e070', '#0a4a10'],
  impale: ['#e0c0a0', '#5a2a10'], shock: ['#f0d870', '#6a4a08'], sweep: ['#ff9050', '#6a1a04'],
};

/** Which glyph each talent uses. */
const FOR: Record<string, string> = {
  cruelty: 'crit', toughness: 'vigour', impCharge: 'ram', bloodCraze: 'leech', shieldMastery: 'bulwark', impOverpower: 'execute',
  flurry: 'fury', cleave: 'cleave', spiked: 'thorns', impale: 'impale', shockwave: 'shock', secondWind: 'mend', fleet: 'swift', sweep: 'sweep',
};

/** A square icon, `size` px. */
export function talentIcon(talent: string, size = 56): string {
  const id = FOR[talent] ?? 'crit', [a, b] = TINT[id];
  return `<span class="picon" style="width:${size}px;height:${size}px;background:radial-gradient(circle at 35% 30%, ${a}, ${b})">
    <svg viewBox="0 0 24 24">${GLYPH[id]}</svg></span>`;
}
