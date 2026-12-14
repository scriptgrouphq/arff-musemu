// theme.js — the museum has ONE fixed visual identity: Armenian Red & Graphite on off-white.
// CSS holds the interface tokens (main.css :root); this module mirrors the few values that the
// canvas layers (atlas, map plates, landmark sprite) need.

/** Canvas palette. RGB triplets are used as `rgba(${COL.ac},a)`. */
export const COL = {
  v: 2,
  sea: '#0D0F11', // Obsidian Black
  land: '#202429', // Graphite
  grat: 'rgba(240,241,242,0.045)',
  coast: 'rgba(105,115,124,0.7)', // Steel Gray
  ac: '195,38,56', // Scarlet Red
  ac2: '229,86,106', // lighter scarlet for strokes and labels on dark
  blue: '#E5566A',
  blue2: '#EE6C7D',
  txr: '240,241,242',
  tx: '#F0F1F2', // Pure White
  tx2: '#C5CACF',
  tx3: '#8D969E',
  halo: 'rgba(13,15,17,0.9)',
  pole: '#8D969E',
  poleTop: '#F0F1F2',
  node: '#202429',
  node2: '#2B3036',
  border: 'rgba(56,189,248,0.55)', // other countries: light Electric Blue
  armBorder: '#C32638', // present-day Armenia: bold Scarlet Red
  hist: '255,140,30', // historical Armenia: orange
  arm: 'rgba(195,38,56,0.16)',
  armLine: '#E5566A',
};
