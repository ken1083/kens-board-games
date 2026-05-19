// ─────────────────────────────────────────────────────────────────────────
// Catan map · SeaTile
// ─────────────────────────────────────────────────────────────────────────
// One hex of sea — calmer L=74 blue with a horizontal wave pattern so it
// reads as water without competing visually with the land tiles.

import React from 'react';
import { HEX_POINTS, TERRAIN_PALETTE, HEX_BORDER, HEX_BORDER_WIDTH } from './theme.js';

export default function SeaTile() {
  const p = TERRAIN_PALETTE.OCEAN;
  return (
    <g>
      <polygon
        points={HEX_POINTS}
        fill={p.bg}
        stroke={HEX_BORDER}
        strokeWidth={HEX_BORDER_WIDTH}
        strokeLinejoin="round"
      />
      <g stroke={p.ink} strokeWidth="1" fill="none" strokeLinecap="round" opacity="0.55">
        <path d="M -28 -20 q 7 -3 14 0 t 14 0 t 14 0" />
        <path d="M -28  -8 q 7 -3 14 0 t 14 0 t 14 0" />
        <path d="M -28   4 q 7 -3 14 0 t 14 0 t 14 0" />
        <path d="M -28  16 q 7 -3 14 0 t 14 0 t 14 0" />
        <path d="M -28  28 q 7 -3 14 0 t 14 0 t 14 0" />
      </g>
    </g>
  );
}
