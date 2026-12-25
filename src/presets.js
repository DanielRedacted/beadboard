// Per-medium defaults. A medium's palette here only seeds palettes/<medium>.json on first use;
// after that the saved palette (with Jess's additions) is what new designs start from.
// note: hex values are screen approximations of the physical colors; edit them in-app to match real beads.

const pal = s => s.trim().split('\n').map(l => { const [hex, ...n] = l.trim().split(' '); return { name: n.join(' '), hex }; });

export const MEDIA = {
  perler: {
    label: 'Perler beads (iron)',
    pitch: 5, // mm between peg centers, editable in the print dialog
    lattice: 'straight',
    sizes: [
      { label: 'Square pegboard 29 × 29', board: { shape: 'rect', w: 29, h: 29 } },
      { label: '4 joined boards 58 × 58', board: { shape: 'rect', w: 58, h: 58 } },
      { label: 'Small square 14 × 14', board: { shape: 'rect', w: 14, h: 14 } },
      { label: 'Large hexagon, 15 per side', board: { shape: 'hex', n: 15 }, lattice: 'bond' },
      { label: 'Small hexagon, 8 per side', board: { shape: 'hex', n: 8 }, lattice: 'bond' },
    ],
    // The 30 colors of the Perler Multi-Mix jar (item 17500, 11,000 beads), the set Jess owns.
    // note: neon hex values are guesses (no official values found). Clear is skipped for photos.
    palette: [...pal(`
      #f1f1f1 White
      #ecd800 Yellow
      #e2ee1f Neon Yellow
      #f1aa0c Cheddar
      #ff7a1f Neon Orange
      #bf2e40 Red
      #ff3956 Hot Coral
      #ff8283 Blush
      #ff3fa4 Neon Pink
      #e44892 Pink
      #a5294d Raspberry
      #a24b9c Plum
      #604089 Purple
      #8a72c1 Pastel Lavender
      #3370c0 Light Blue
      #2b89c6 Turquoise
      #93c8d4 Toothpaste
      #2b3f87 Dark Blue
      #76c882 Pastel Green
      #2fd05b Neon Green
      #6cbe13 Kiwi Lime
      #1c753e Dark Green
      #068f5e Parrot Green
      #bc9371 Tan
      #d08a2d Butterscotch
      #815d34 Light Brown
      #513931 Brown
      #8a8d91 Grey
      #2e2f32 Black
    `), { name: 'Clear', hex: '#e3e8e6', use: false }],
  },
  fuse: {
    label: 'Water-fuse beads (spray)',
    pitch: 5,
    lattice: 'straight',
    sizes: [
      { label: 'Square tray 20 × 20', board: { shape: 'rect', w: 20, h: 20 } },
      { label: 'Square tray 30 × 30', board: { shape: 'rect', w: 30, h: 30 } },
      { label: 'Hex tray, 10 per side', board: { shape: 'hex', n: 10 }, lattice: 'bond' },
    ],
    // The 24 colors of the KACAGA water fuse kit (K-09, 3600 beads) plus the 6 crystal colors of the
    // Beados Crystal Designer Studio (Moose item 10756, 500 beads), the sets Jess owns.
    // note: neither maker publishes names or values; hexes are sampled from product photos and box art.
    palette: pal(`
      #dee2ed White
      #dde788 Light Yellow
      #d9f635 Neon Yellow
      #e5c010 Yellow
      #fc9348 Light Orange
      #f88e12 Orange
      #fc6d59 Coral
      #f94034 Red
      #f2cbb5 Peach
      #fbaae2 Light Pink
      #fb618d Pink
      #fa4780 Hot Pink
      #9b84f0 Lavender
      #7d60e3 Purple
      #44349f Dark Purple
      #5ebaf4 Sky Blue
      #278eef Blue
      #9ee89f Mint Green
      #58e461 Neon Green
      #0b7f3c Dark Green
      #804a2f Brown
      #a5a8bf Light Grey
      #71778c Dark Grey
      #15161e Black
      #f3ce26 Crystal Yellow
      #faadc4 Crystal Light Pink
      #f163a8 Crystal Pink
      #9560b0 Crystal Purple
      #78abe2 Crystal Blue
      #93b839 Crystal Green
    `),
  },
  lego: {
    label: 'LEGO 1×1',
    pitch: 8,
    lattice: 'straight', // studs can't be offset by half a stud, so no running bond or hexagon boards
    sizes: [
      { label: 'Baseplate 16 × 16', board: { shape: 'rect', w: 16, h: 16 } },
      { label: 'Baseplate 32 × 32', board: { shape: 'rect', w: 32, h: 32 } },
      { label: 'Baseplate 48 × 48', board: { shape: 'rect', w: 48, h: 48 } },
    ],
    // The plentiful, cheap solid colors of 1×1 plates and tiles (BrickLink / Rebrickable names and reference colors).
    // note: chosen from general availability, not from a price list; rarer colors can be added in-app.
    palette: pal(`
      #ffffff White
      #05131d Black
      #a0a5a9 Light Bluish Gray
      #6c6e68 Dark Bluish Gray
      #c91a09 Red
      #720e0f Dark Red
      #fe8a18 Orange
      #f8bb3d Bright Light Orange
      #f2cd37 Yellow
      #bbe90b Lime
      #237841 Green
      #184632 Dark Green
      #a0bcac Sand Green
      #36aebf Medium Azure
      #0055bf Blue
      #0a3463 Dark Blue
      #ac78ba Medium Lavender
      #3f3691 Dark Purple
      #e4adc8 Bright Pink
      #e4cd9e Tan
      #958a73 Dark Tan
      #aa7d55 Medium Nougat
      #a95500 Dark Orange
      #582a12 Reddish Brown
    `),
  },
};

// LEGO part types. Only plates stack (one plate is 3.2 mm tall on an 8 mm stud pitch).
export const PARTS = {
  plate: { label: 'Plates', unit: 'plate' },
  tile: { label: 'Tiles', unit: 'tile' },
};

// A design's type: its medium, plus the part for LEGO. Each type keeps its own pieces and palette (design.stash in app.js).
export const typeKey = d => (d.medium === 'lego' ? `lego/${d.part || 'plate'}` : d.medium);
export const TYPES = Object.keys(MEDIA).flatMap(m => (m === 'lego' ? Object.keys(PARTS).map(part => ({ medium: m, part })) : [{ medium: m }]));

export const mediumLabel = d => (d.medium === 'lego' ? `LEGO 1×1 ${PARTS[d.part || 'plate'].label.toLowerCase()}` : MEDIA[d.medium].label);

// Bracelets (lengths in mm). The fit allowances are rule-of-thumb starting points; Jess can change them under
// Edit > Bracelet Fit Settings. Bead thickness is added on top by the calculator (core.js stringLength).
export const BRACELET = {
  fits: { snug: 'Snug', regular: 'Regular', loose: 'Loose' },
  ease: { snug: 0, regular: 6.4, loose: 12.7 },
  wrists: [{ name: 'Small', mm: 152.4 }, { name: 'Medium', mm: 165.1 }, { name: 'Large', mm: 177.8 }],
  sizes: [3, 4, 6, 8, 10, 12, 14],
  // The starting bead tray: the 24 colors of the XSEINO red/pink series 6mm glass bead kit (24-compartment box), the set Jess owns.
  // note: XSEINO doesn't name its colors; names are descriptive and hexes are sampled from the product photo's
  // row of loose sample beads. Two-tone beads (crackle, frosted, ombré) use the tray's marbled / soft blend looks.
  beads: [
    { mm: 6, hex: '#86080d', name: 'Garnet' },
    { mm: 6, hex: '#b0070d', name: 'Cherry red' },
    { mm: 6, hex: '#bd1313', name: 'Poppy red' },
    { mm: 6, hex: '#d11013', name: 'Ruby red' },
    { mm: 6, hex: '#a50d1c', name: 'Red frost', hex2: '#e57185', mix: 'blend' },
    { mm: 6, hex: '#d23751', name: 'Red ombré', hex2: '#eeb5c1', mix: 'blend' },
    { mm: 6, hex: '#cf2a16', name: 'Orange crackle', hex2: '#f8caa4', mix: 'marble' },
    { mm: 6, hex: '#f867a8', name: 'Hot pink' },
    { mm: 6, hex: '#de5a8a', name: 'Rose crackle' },
    { mm: 6, hex: '#e65eaa', name: 'Bubblegum pink' },
    { mm: 6, hex: '#fb8bc7', name: 'Carnation pink' },
    { mm: 6, hex: '#f69fcd', name: 'Light pink' },
    { mm: 6, hex: '#f9b7d8', name: 'Baby pink' },
    { mm: 6, hex: '#fcabaf', name: 'Peach' },
    { mm: 6, hex: '#dcb6be', name: 'Pale blush' },
    { mm: 6, hex: '#fac0e2', name: 'Pink speckle', hex2: '#ea7ac4', mix: 'marble' },
    { mm: 6, hex: '#fbc7e3', name: 'Pink ombré', hex2: '#f680d6', mix: 'blend' },
    { mm: 6, hex: '#ebb6b0', name: 'Pink-gold crackle', hex2: '#e7c49f', mix: 'marble' },
    { mm: 6, hex: '#f0c1df', name: 'Orchid crackle', hex2: '#d067a4', mix: 'marble' },
    { mm: 6, hex: '#db11a1', name: 'Magenta crackle' },
    { mm: 6, hex: '#bd1c78', name: 'Magenta pearl' },
    { mm: 6, hex: '#dcbdb3', name: 'Champagne pearl' },
    { mm: 6, hex: '#fdebf3', name: 'Clear crackle' },
    { mm: 6, hex: '#f3e6eb', name: 'Clear' },
  ],
};
