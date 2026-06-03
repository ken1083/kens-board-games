// ─────────────────────────────────────────────────────────────────────────
// Catan map · TerrainTile
// ─────────────────────────────────────────────────────────────────────────
// Drop into  games/catan/frontend/components/TerrainTile.jsx
// Renders one hex with its ground color, border, and a centered illustration.
// Icon sits in the upper half of the hex (translateY -12) so the number token
// can live in the lower half without overlapping.

import React from 'react';
import { HEX_POINTS, TERRAIN_PALETTE, HEX_BORDER, HEX_BORDER_WIDTH } from './theme.js';

// ─── individual icons ────────────────────────────────────────────────────
// Each icon function returns SVG children; the caller provides the parent <g>.
// All icons are designed centered around (0, 0) with extents about ±18 px.

function ForestIcon({ ink }) {
  return (
    <g fill={ink}>
      <g transform="translate(-15, 4)">
        <rect x="-1.4" y="8" width="2.8" height="5" rx="0.5" />
        <path d="M 0 -14 L -7 -2 L -3.5 -2 L -8 6 L -2 6 L -5 11 L 5 11 L 2 6 L 8 6 L 3.5 -2 L 7 -2 Z" />
      </g>
      <g>
        <rect x="-1.6" y="11" width="3.2" height="6" rx="0.5" />
        <path d="M 0 -20 L -8 -7 L -4 -7 L -9 1 L -4 1 L -10 9 L -3 9 L -6 14 L 6 14 L 3 9 L 10 9 L 4 1 L 9 1 L 4 -7 L 8 -7 Z" />
      </g>
      <g transform="translate(14, 6)">
        <rect x="-1.4" y="6" width="2.8" height="5" rx="0.5" />
        <path d="M 0 -12 L -6 -2 L -3 -2 L -7 4 L -2 4 L -4 9 L 4 9 L 2 4 L 7 4 L 3 -2 L 6 -2 Z" />
      </g>
    </g>
  );
}

function HillsIcon({ ink }) {
  const Brick = ({ x, y, w = 10, h = 5 }) => (
    <rect x={x} y={y} width={w} height={h} rx="0.6" fill={ink} />
  );
  return (
    <g>
      <Brick x={-16} y={8} /> <Brick x={-5} y={8} /> <Brick x={6} y={8} />
      <Brick x={-11} y={2} /> <Brick x={0} y={2} />
      <Brick x={-5} y={-4} />
      <g transform="translate(13, 13) rotate(20)">
        <Brick x={-5} y={-2.5} w={10} h={5} />
      </g>
    </g>
  );
}

function PastureIcon({ ink }) {
  const Sheep = ({ tx }) => (
    <g transform={`translate(${tx}, 0)`}>
      <g fill="#f5efe0" stroke={ink} strokeWidth="1" strokeLinejoin="round">
        <path d="M -10 0 q -3 -1 -3 -4 q 0 -4 4 -4 q 1 -3 5 -3 q 2 -2 5 -1 q 3 -1 5 1 q 4 0 4 4 q 0 3 -3 4 q 0 3 -4 3 l -10 0 q -3 0 -3 0 z" />
      </g>
      <rect x="-7" y="-0.5" width="2" height="5" fill={ink} />
      <rect x="5" y="-0.5" width="2" height="5" fill={ink} />
      <g transform="translate(9, -3)">
        <ellipse cx="0" cy="0" rx="3.2" ry="2.8" fill={ink} />
        <circle cx="-0.5" cy="-1" r="0.6" fill="#f5efe0" />
      </g>
    </g>
  );
  return (
    <g>
      <Sheep tx={-9} />
      <Sheep tx={10} />
      <g stroke={ink} strokeWidth="0.9" strokeLinecap="round" opacity="0.6">
        <path d="M -18 14 v -3" /> <path d="M -16 14 v -2" />
        <path d="M   0 14 v -3" /> <path d="M   2 14 v -2" />
        <path d="M  16 14 v -3" /> <path d="M  18 14 v -2" />
      </g>
    </g>
  );
}

function FieldsIcon({ ink }) {
  const Stalk = ({ tx, ty, scale = 1, rot = 0 }) => (
    <g transform={`translate(${tx}, ${ty}) rotate(${rot}) scale(${scale})`}>
      <path d="M 0 14 L 0 -14" stroke={ink} strokeWidth="1.2" strokeLinecap="round" />
      <g fill={ink}>
        <ellipse cx="0" cy="-12" rx="1.4" ry="2.5" />
        <ellipse cx="-2.5" cy="-9" rx="1.4" ry="2.5" transform="rotate(-25 -2.5 -9)" />
        <ellipse cx="2.5" cy="-9" rx="1.4" ry="2.5" transform="rotate( 25  2.5 -9)" />
        <ellipse cx="-2.5" cy="-5" rx="1.4" ry="2.5" transform="rotate(-25 -2.5 -5)" />
        <ellipse cx="2.5" cy="-5" rx="1.4" ry="2.5" transform="rotate( 25  2.5 -5)" />
        <ellipse cx="0" cy="-7" rx="1.4" ry="2.5" />
      </g>
      <path d="M 0 2 q -4 -2 -6 -6" stroke={ink} strokeWidth="1" fill="none" strokeLinecap="round" />
      <path d="M 0 2 q  4 -2  6 -6" stroke={ink} strokeWidth="1" fill="none" strokeLinecap="round" />
    </g>
  );
  return (
    <g>
      <Stalk tx={-9} ty={2} scale={0.95} rot={-8} />
      <Stalk tx={0} ty={0} scale={1.05} rot={0} />
      <Stalk tx={9} ty={2} scale={0.95} rot={8} />
      <rect x="-9" y="8" width="18" height="3" rx="1.2" fill={ink} opacity="0.85" />
      <rect x="-9" y="8" width="18" height="3" rx="1.2" fill="none" stroke={ink} strokeWidth="0.6" />
    </g>
  );
}

function MountainsIcon({ ink, light }) {
  return (
    <g>
      <path d="M -8 12 L 0 -16 L 8 12 Z" fill={ink} opacity="0.65" />
      <path d="M -18 14 L -8 -8 L 0 6 L -2 14 Z" fill={ink} />
      <path d="M  18 14 L  8 -4 L 2 6 L  4 14 Z" fill={ink} />
      <path d="M 0 -16 L -3 -10 L 3 -10 Z" fill={light} />
      <path d="M -8 -8 L -10.5 -3 L -5.5 -3 Z" fill={light} />
      <path d="M 8 -4 L 6 0 L 10 0 Z" fill={light} />
      <g transform="translate(0, 12)">
        <path d="M -3 0 L 0 -5 L 3 0 L 0 3 Z" fill={light} stroke={ink} strokeWidth="0.8" />
        <path d="M 0 -5 L 0 3" stroke={ink} strokeWidth="0.6" />
        <path d="M -3 0 L 3 0" stroke={ink} strokeWidth="0.6" />
      </g>
    </g>
  );
}

function GoldIcon({ ink, light }) {
  // Two stacked gold ingots (back row, perspective trapezoids) with a third
  // ingot perched on top, three sparkle stars dotted around for shimmer,
  // and bright gleam strokes on each top face. The dispatcher translates
  // icons up by 12 so the number-token has room — keep that convention.
  const Sparkle = ({ x, y, s = 1, opacity = 0.95 }) => (
    <g transform={`translate(${x}, ${y}) scale(${s})`} opacity={opacity}>
      <path d="M 0 -4 L 0.8 -0.8 L 4 0 L 0.8 0.8 L 0 4 L -0.8 0.8 L -4 0 L -0.8 -0.8 Z" fill={light} />
      <circle r="0.9" fill="#fff" />
    </g>
  );
  return (
    <g>
      {/* drop shadow under the stack */}
      <ellipse cx="0" cy="11" rx="17" ry="2.6" fill="#000" opacity="0.28" />

      {/* back row — two ingots side-by-side, slight perspective */}
      <g>
        {/* left ingot */}
        <path d="M -16 4 L -4 4 L -2 10 L -16 10 Z" fill={ink} />
        <path d="M -16 4 L -4 4 L -4 5.6 L -16 5.6 Z" fill={light} />
        <path d="M -3.2 4.2 L -2.5 10 L -2.5 5.4 Z" fill="#000" opacity="0.28" />
        {/* right ingot */}
        <path d="M 4 4 L 16 4 L 16 10 L 2 10 Z" fill={ink} />
        <path d="M 4 4 L 16 4 L 16 5.6 L 4 5.6 Z" fill={light} />
        <path d="M 4 4.2 L 3 10 L 4 5.4 Z" fill="#000" opacity="0.18" />
      </g>

      {/* top ingot — centered, smaller, sits on the back row */}
      <g>
        <path d="M -10 -3 L 10 -3 L 8 4 L -8 4 Z" fill={ink} />
        <path d="M -10 -3 L 10 -3 L 9 -1.4 L -9 -1.4 Z" fill={light} />
        <path d="M 8.5 -2.8 L 8 4 L 7.5 -1.8 Z" fill="#000" opacity="0.22" />
      </g>

      {/* gleam strokes on the polished top faces */}
      <g stroke="#fff" strokeWidth="0.8" opacity="0.55" strokeLinecap="round">
        <line x1="-13" y1="4.5" x2="-9" y2="4.5" />
        <line x1="7" y1="4.5" x2="13" y2="4.5" />
        <line x1="-6" y1="-2.2" x2="3" y2="-2.2" />
      </g>

      {/* sparkle stars — randomized scatter around the gold pile */}
      <Sparkle x={-14} y={-8} s={0.9} />
      <Sparkle x={2} y={-12} s={1.1} />
      <Sparkle x={13} y={-6} s={0.75} />
      <Sparkle x={-2} y={9} s={0.6} opacity={0.7} />
    </g>
  );
}

function FogIcon({ ink, light }) {
  // Layered fog: dim shadow lobes anchor the cluster, soft mid-tone bodies
  // pop forward, and bright highlight curls catch the light. A second layer
  // of thin wisp trails to either side adds atmosphere. The outer dispatcher
  // translates icons up by 12 so the number-token has room — but fog tiles
  // carry no token, so we re-center by translating down 12 here.
  const mid = light;
  return (
    <g transform="translate(0, 10)">
      {/* shadow base lobes — sit under the cluster */}
      <g fill="#1a1f2e" opacity="0.28">
        <ellipse cx="-10" cy="9" rx="13" ry="5.5" />
        <ellipse cx="9" cy="9" rx="12" ry="5" />
        <ellipse cx="0" cy="6" rx="16" ry="6" />
      </g>
      {/* mid-tone cloud bodies */}
      <g fill={ink} opacity="0.92">
        <ellipse cx="-13" cy="0" rx="10" ry="6.5" />
        <ellipse cx="13" cy="0" rx="10" ry="6.5" />
        <ellipse cx="0" cy="-5" rx="14" ry="8.5" />
        <ellipse cx="-6" cy="5" rx="10" ry="5.5" />
        <ellipse cx="7" cy="5" rx="9.5" ry="5" />
      </g>
      {/* highlight curls — catch the "sun" on top */}
      <g fill={mid} opacity="0.85">
        <ellipse cx="-9" cy="-6" rx="5" ry="2.8" />
        <ellipse cx="2" cy="-9" rx="6.5" ry="3" />
        <ellipse cx="11" cy="-4" rx="4" ry="2.4" />
        <ellipse cx="-3" cy="2" rx="3.5" ry="1.6" />
      </g>
      {/* thin wisps trailing left + right */}
      <g stroke={mid} strokeWidth="1.1" fill="none" strokeLinecap="round" opacity="0.55">
        <path d="M -22 -1 q 4 -2 7 0 q 3 2 6 0" />
        <path d="M  22 -1 q -4 -2 -7 0 q -3 2 -6 0" />
        <path d="M -18 7 q 3 -1 5 1" />
        <path d="M  18 7 q -3 -1 -5 1" />
      </g>
      {/* centered "?" — the unknown indicator */}
      <text
        x="0" y="-1"
        textAnchor="middle" dominantBaseline="middle"
        fontSize="20" fontWeight="900" fill="#fbf6e9"
        fontFamily="ui-rounded, system-ui, sans-serif"
        style={{ pointerEvents: 'none', filter: 'drop-shadow(0 1px 1px rgba(0,0,0,0.35))' }}
      >?</text>
    </g>
  );
}

function DesertIcon({ ink }) {
  return (
    <g>
      {/* sun */}
      <g transform="translate(13, -12)">
        <circle r="3.5" fill={ink} opacity="0.85" />
        <g stroke={ink} strokeWidth="1.1" strokeLinecap="round" opacity="0.75">
          <line x1="0" y1="-6" x2="0" y2="-8" />
          <line x1="5" y1="0" x2="7" y2="0" />
          <line x1="-5" y1="0" x2="-7" y2="0" />
          <line x1="0" y1="5" x2="0" y2="7" />
          <line x1="3.5" y1="-3.5" x2="5" y2="-5" />
          <line x1="-3.5" y1="-3.5" x2="-5" y2="-5" />
          <line x1="3.5" y1="3.5" x2="5" y2="5" />
          <line x1="-3.5" y1="3.5" x2="-5" y2="5" />
        </g>
      </g>
      {/* saguaro */}
      <g fill={ink}>
        <rect x="-8" y="-6" width="6" height="20" rx="3" />
        <path d="M -2 -1 q 4 0 4 -4 l 0 -3 q 0 -2 2 -2 q 2 0 2 2 l 0 7 q 0 4 -4 4 l -4 0 z" />
        <path d="M -8 1 q -3 0 -3 -3 l 0 -2 q 0 -2 -2 -2 q -2 0 -2 2 l 0 5 q 0 4 4 4 l 3 0 z" />
      </g>
      <g stroke={ink} strokeWidth="0.9" fill="none" strokeLinecap="round" opacity="0.55">
        <path d="M -18 16 q 6 -3 12 0 t 12 0 q 4 -1 8 0" />
      </g>
    </g>
  );
}

// ─── dispatcher ──────────────────────────────────────────────────────────

const ICONS = {
  FOREST: ForestIcon,
  HILLS: HillsIcon,
  PASTURE: PastureIcon,
  FIELDS: FieldsIcon,
  MOUNTAINS: MountainsIcon,
  DESERT: DesertIcon,
  GOLD: GoldIcon,
  FOG: FogIcon,
};

// ─── public component ────────────────────────────────────────────────────

export default function TerrainTile({ terrain, iconScale = 1 }) {
  const palette = TERRAIN_PALETTE[terrain];
  if (!palette) return null;

  const Icon = ICONS[terrain];
  return (
    <g>
      <polygon
        points={HEX_POINTS}
        fill={palette.bg}
        stroke={HEX_BORDER}
        strokeWidth={HEX_BORDER_WIDTH}
        strokeLinejoin="round"
      />
      {Icon && (
        <g transform={`translate(0, -12) scale(${iconScale})`}>
          <Icon ink={palette.ink} light={palette.light} />
        </g>
      )}
    </g>
  );
}
