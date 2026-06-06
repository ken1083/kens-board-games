// ─────────────────────────────────────────────────────────────────────────
// Catan · player pieces + robber — "Carved Wood" direction
// ─────────────────────────────────────────────────────────────────────────
// Soft warm fills + 3-tone shading (highlight band / mid / shadow band)
// to suggest physical wooden game pieces sitting on the board. No outline
// strokes — depth comes from the highlight/shadow rectangles overlaid on
// each face of the form.
//
// All shapes are designed around (0, 0) with extents about ±15 px; the caller
// translates each piece to its vertex / edge / hex position.

import React from 'react';
import { PLAYER_COLORS } from './theme.js';

// ─── Settlement · pitched-roof house ─────────────────────────────────────

// `raised` wraps the building (not the cast shadow) in the #piece-lift drop-
// shadow filter so the piece lifts off a same-coloured road end while keeping
// its 3D look. The caller that passes it (InteractiveBoard) defines the filter.
export function Settlement({ color, scale = 1, raised = false }) {
  const p = PLAYER_COLORS[color] || PLAYER_COLORS.red;
  return (
    <g transform={`scale(${scale})`}>
      <ellipse cx="0" cy="8.5" rx="10" ry="2.2" fill="#000" opacity="0.30" />
      <g filter={raised ? 'url(#piece-lift)' : undefined}>
        {/* roof */}
        <path d="M -9 -1 L 0 -10 L 9 -1 Z" fill={p.fill} />
        <path d="M -9 -1 L 0 -10 L 0 -1 Z" fill="#000" opacity="0.20" />
        {/* body */}
        <rect x="-7" y="-1" width="14" height="9" rx="0.5" fill={p.fill} />
        <rect x="-7" y="-1" width="14" height="2" fill="#fff" opacity="0.18" />
        <rect x="-7" y="5" width="14" height="3" fill="#000" opacity="0.20" />
        {/* door */}
        <rect x="-1.6" y="2" width="3.2" height="6" rx="0.4" fill={p.ink} opacity="0.7" />
      </g>
    </g>
  );
}

// ─── City · house + corner tower with battlements ────────────────────────

export function City({ color, scale = 1, raised = false }) {
  const p = PLAYER_COLORS[color] || PLAYER_COLORS.red;
  return (
    <g transform={`scale(${scale})`}>
      <ellipse cx="0" cy="9.5" rx="14" ry="2.4" fill="#000" opacity="0.30" />
      <g filter={raised ? 'url(#piece-lift)' : undefined}>
        {/* low wing roof */}
        <path d="M -12 -1 L -4 -8 L 4 -1 Z" fill={p.fill} />
        <path d="M -12 -1 L -4 -8 L -4 -1 Z" fill="#000" opacity="0.20" />
        {/* low wing body */}
        <rect x="-11" y="-1" width="15" height="10" rx="0.5" fill={p.fill} />
        <rect x="-11" y="-1" width="15" height="2.2" fill="#fff" opacity="0.18" />
        <rect x="-11" y="6" width="15" height="3" fill="#000" opacity="0.20" />
        {/* tower */}
        <rect x="3.5" y="-7" width="8" height="16" rx="0.4" fill={p.fill} />
        <rect x="3.5" y="-7" width="8" height="2.2" fill="#fff" opacity="0.18" />
        <rect x="3.5" y="6" width="8" height="3" fill="#000" opacity="0.20" />
        {/* battlements */}
        <path
          d="M 3.5 -7 L 3.5 -9 L 5 -9 L 5 -7 M 6.5 -7 L 6.5 -9 L 8 -9 L 8 -7 M 9.5 -7 L 9.5 -9 L 11.5 -9 L 11.5 -7"
          fill={p.fill}
        />
        {/* windows */}
        <rect x="-7" y="2" width="2.5" height="4" rx="0.3" fill={p.ink} opacity="0.6" />
        <rect x="-2.5" y="2" width="2.5" height="4" rx="0.3" fill={p.ink} opacity="0.6" />
        <rect x="6" y="-3" width="3" height="3" rx="0.3" fill={p.ink} opacity="0.6" />
      </g>
    </g>
  );
}

// ─── Road · slim plank, rotates to match its hex edge ────────────────────

export function Road({ color, length = 30, scale = 1, rotation = 0 }) {
  const p = PLAYER_COLORS[color] || PLAYER_COLORS.red;
  const half = length / 2;

  return (
    <g transform={`rotate(${rotation}) scale(${scale})`}>
      <ellipse cx="0" cy="3" rx={half + 1} ry="2.4" fill="#000" opacity="0.12" />
      <rect x={-half} y="-3.7" width={length} height="7.4" rx="2" fill={p.fill} opacity="0.8" />
      <rect x={-half} y="-3.7" width={length} height="2.0" fill="#fff" opacity="0.20" />
      <rect x={-half} y="1.7" width={length} height="2.0" fill="#000" opacity="0.18" />
    </g>
  );
}

// ─── Robber · cloaked silhouette in dark gray, blocks one hex ────────────

export function Robber({ scale = 1 }) {
  return (
    <g transform={`scale(${scale})`}>
      <ellipse cx="0" cy="14" rx="12" ry="2.6" fill="#000" opacity="0.38" />
      {/* cloaked body */}
      <path
        d="M -11 14 L -8 -3 Q -8 -16 0 -16 Q 8 -16 8 -3 L 11 14 Z"
        fill="#22201c"
      />
      <path d="M -11 14 L -8 -3 Q -8 -16 0 -16 L 0 14 Z" fill="#000" opacity="0.22" />
      {/* hood opening */}
      <ellipse cx="0" cy="-6" rx="4" ry="4.5" fill="#000" />
      {/* eyes — warm amber glow under the hood */}
      <ellipse cx="-1.2" cy="-7.5" rx="0.9" ry="0.9" fill="#e9b94c" opacity="0.8" />
      <ellipse cx="1.4" cy="-7.5" rx="0.9" ry="0.9" fill="#e9b94c" opacity="0.8" />
      {/* belt + buckle */}
      <rect x="-10" y="4" width="20" height="2.4" fill="#000" opacity="0.45" />
      <rect x="-1.5" y="4" width="3" height="2.4" fill="#8a6a2a" />
    </g>
  );
}
