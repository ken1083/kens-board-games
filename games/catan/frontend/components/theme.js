// ─────────────────────────────────────────────────────────────────────────
// Catan map · theme + hex geometry
// ─────────────────────────────────────────────────────────────────────────
// Drop into  games/catan/frontend/components/theme.js
// Single source of truth for hex size, colors, and coordinate math. Tweak
// SIZE here and everything (tiles, pieces, number tokens) reflows.

export const SIZE = 55;                      // hex radius (vertex distance from center)
export const HW = Math.sqrt(3) * SIZE;     // hex flat-to-flat width
export const HH = 2 * SIZE;                // hex point-to-point height

// Pointy-top hex vertices, clockwise from top.
export const HEX_VERTS = [
  [0, -SIZE],   // 0 · top
  [HW / 2, -SIZE / 2],   // 1 · upper-right
  [HW / 2, SIZE / 2],   // 2 · lower-right
  [0, SIZE],   // 3 · bottom
  [-HW / 2, SIZE / 2],   // 4 · lower-left
  [-HW / 2, -SIZE / 2],   // 5 · upper-left
];

export const HEX_POINTS = HEX_VERTS.map(p => p.join(',')).join(' ');

// Axial → pixel (pointy-top)
export function hexToPx(q, r) {
  return {
    x: SIZE * Math.sqrt(3) * (q + r / 2),
    y: SIZE * 3 / 2 * r,
  };
}

// Vertex in board coords (idx 0–5, same order as HEX_VERTS).
export function vertexAt(q, r, idx) {
  const { x, y } = hexToPx(q, r);
  return { x: x + HEX_VERTS[idx][0], y: y + HEX_VERTS[idx][1] };
}

// Edge midpoint + angle in board coords. Edge i runs from vertex i to vertex (i+1)%6.
export function edgeAt(q, r, idx) {
  const { x, y } = hexToPx(q, r);
  const a = HEX_VERTS[idx], b = HEX_VERTS[(idx + 1) % 6];
  return {
    x: x + (a[0] + b[0]) / 2,
    y: y + (a[1] + b[1]) / 2,
    angle: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI,
  };
}

// ─────────────────────────────────────────────────────────────────────────
// Terrain palette — keyed by the TERRAINS string in shared/constants.js
// ─────────────────────────────────────────────────────────────────────────
// Each terrain has 3 colors:
//   bg    — hex ground
//   ink   — icon stroke / fill (dark)
//   light — highlight (snowcaps, crystals, lighter sub-shapes)
// Lightness ladder is intentional: forest 0.50 → desert 0.90, so terrains
// remain distinguishable in grayscale / for color-blind viewers.

export const TERRAIN_PALETTE = {
  FOREST: { bg: 'oklch(0.50 0.10 145)', ink: 'oklch(0.28 0.06 145)', light: 'oklch(0.65 0.10 145)' },
  MOUNTAINS: { bg: 'oklch(0.62 0.025 250)', ink: 'oklch(0.30 0.02 250)', light: 'oklch(0.82 0.02 250)' },
  HILLS: { bg: 'oklch(0.68 0.13 50)', ink: 'oklch(0.35 0.10 40)', light: 'oklch(0.80 0.10 50)' },
  PASTURE: { bg: 'oklch(0.80 0.12 132)', ink: 'oklch(0.40 0.07 132)', light: 'oklch(0.94 0.04 132)' },
  FIELDS: { bg: 'oklch(0.84 0.13 95)', ink: 'oklch(0.45 0.10 80)', light: 'oklch(0.95 0.05 95)' },
  DESERT: { bg: 'oklch(0.90 0.05 85)', ink: 'oklch(0.50 0.07 75)', light: 'oklch(0.96 0.03 80)' },
  // Deeper honey-amber ground so the bright glossy gold bars (drawn in
  // InteractiveBoard's GoldIcon) pop instead of blending into a same-gold tile.
  GOLD: { bg: 'oklch(0.74 0.15 78)', ink: 'oklch(0.40 0.12 60)', light: 'oklch(0.97 0.10 95)' },
  // Fog: a medium slate so the darker cloud bodies (ink) read with contrast and
  // the cream "?" stays legible. ink MUST be darker than bg.
  FOG: { bg: 'oklch(0.64 0.02 245)', ink: 'oklch(0.40 0.03 245)', light: 'oklch(0.95 0.01 245)' },
  OCEAN: { bg: 'oklch(0.74 0.07 230)', ink: 'oklch(0.45 0.10 235)', light: 'oklch(0.90 0.04 230)' },
};

// ─────────────────────────────────────────────────────────────────────────
// Player palette — 4 colors at 4 distinct L values
// ─────────────────────────────────────────────────────────────────────────
//   orange L 72
//   red    L 55
//   purple L 50
//   blue   L 48
// Different L means they stay distinguishable in grayscale.

export const PLAYER_COLORS = {
  red: { fill: 'oklch(0.55 0.20 25)', ink: 'oklch(0.28 0.12 25)', soft: 'oklch(0.78 0.10 25)' },
  blue: { fill: 'oklch(0.48 0.15 250)', ink: 'oklch(0.24 0.10 250)', soft: 'oklch(0.74 0.09 250)' },
  orange: { fill: 'oklch(0.72 0.17 55)', ink: 'oklch(0.42 0.13 55)', soft: 'oklch(0.88 0.08 60)' },
  purple: { fill: 'oklch(0.50 0.18 305)', ink: 'oklch(0.28 0.13 305)', soft: 'oklch(0.78 0.10 305)' },
};

// Join-order assignment: 1st player → red, 2nd → blue, 3rd → orange, 4th → purple.
// Re-exported from shared/constants.js so backend + frontend stay aligned.
export { PLAYER_COLOR_ORDER } from '../../shared/constants.js';

export const HEX_BORDER = '#2b2014';
export const HEX_BORDER_WIDTH = 3;

// ─────────────────────────────────────────────────────────────────────────
// HUD palette — warm "board-game-app" chrome for cards, modals, the dock
// ─────────────────────────────────────────────────────────────────────────

export const HUD_PALETTE = {
  paper: '#f6f1e6',
  paperDeep: '#ece4d2',
  ink: '#1f1b15',
  inkSoft: '#5a5247',
  rule: '#d6cdb8',
  cream: '#fbf6e9',
  accent: 'oklch(0.62 0.18 30)',   // warm red — for re-roll buttons, banners
};
