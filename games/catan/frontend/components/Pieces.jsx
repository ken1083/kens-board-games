// ─────────────────────────────────────────────────────────────────────────
// Catan map · player pieces + robber
// ─────────────────────────────────────────────────────────────────────────
// Settlement · pitched-roof house
// City       · house + corner tower with battlements (a visible upgrade)
// Road       · slim plank, rotates to match its hex edge
// Robber     · hooded silhouette in dark gray, blocks one hex

import React from 'react';
import { PLAYER_COLORS } from './theme.js';

// ─── Settlement ──────────────────────────────────────────────────────────

export function Settlement({ color, scale = 1 }) {
  const p = PLAYER_COLORS[color] || PLAYER_COLORS.red;
  return (
    <g transform={`scale(${scale})`}>
      <ellipse cx="0" cy="8" rx="9" ry="1.8" fill="#000" opacity="0.18" />
      <path
        d="M -7 -2 L 7 -2 L 7 7 L -7 7 Z"
        fill={p.fill} stroke={p.ink} strokeWidth="1.4" strokeLinejoin="round"
      />
      <path
        d="M -8.5 -2 L 0 -9.5 L 8.5 -2 Z"
        fill={p.fill} stroke={p.ink} strokeWidth="1.4" strokeLinejoin="round"
      />
      <rect x="-1.8" y="2" width="3.6" height="5" fill={p.ink} opacity="0.55" />
    </g>
  );
}

// ─── City ────────────────────────────────────────────────────────────────

export function City({ color, scale = 1 }) {
  const p = PLAYER_COLORS[color] || PLAYER_COLORS.red;
  return (
    <g transform={`scale(${scale})`}>
      <ellipse cx="0" cy="9" rx="13" ry="2" fill="#000" opacity="0.18" />
      <path
        d="M -11 -2 L 4 -2 L 4 8 L -11 8 Z"
        fill={p.fill} stroke={p.ink} strokeWidth="1.4" strokeLinejoin="round"
      />
      <path
        d="M -12 -2 L -3.5 -9 L 5 -2 Z"
        fill={p.fill} stroke={p.ink} strokeWidth="1.4" strokeLinejoin="round"
      />
      <rect x="4" y="-6" width="7" height="14" fill={p.fill} stroke={p.ink} strokeWidth="1.4" strokeLinejoin="round" />
      <path
        d="M 4 -6 L 4 -8 L 5.4 -8 L 5.4 -6 M 6.8 -6 L 6.8 -8 L 8.2 -8 L 8.2 -6 M 9.6 -6 L 9.6 -8 L 11 -8 L 11 -6"
        stroke={p.ink} strokeWidth="1.4" fill={p.fill} strokeLinejoin="round"
      />
      <rect x="-5" y="2" width="3.6" height="6" fill={p.ink} opacity="0.55" />
      <rect x="0"  y="0" width="2.5" height="2.5" fill={p.ink} opacity="0.55" />
    </g>
  );
}

// ─── Road ────────────────────────────────────────────────────────────────

export function Road({ color, scale = 1, rotation = 0 }) {
  const p = PLAYER_COLORS[color] || PLAYER_COLORS.red;
  return (
    <g transform={`rotate(${rotation}) scale(${scale})`}>
      <ellipse cx="0" cy="3" rx="14" ry="1.4" fill="#000" opacity="0.18" />
      <rect
        x="-14" y="-3" width="28" height="6" rx="1.6"
        fill={p.fill} stroke={p.ink} strokeWidth="1.4" strokeLinejoin="round"
      />
      <line x1="-14" y1="0" x2="14" y2="0" stroke={p.ink} strokeWidth="0.6" opacity="0.55" />
    </g>
  );
}

// ─── Robber ──────────────────────────────────────────────────────────────

export function Robber({ scale = 1 }) {
  return (
    <g transform={`scale(${scale})`}>
      <ellipse cx="0" cy="13" rx="11" ry="2.2" fill="#000" opacity="0.32" />
      <path
        d="M -10 12 L -7 -4 Q -7 -14 0 -14 Q 7 -14 7 -4 L 10 12 Z"
        fill="#1a1814" stroke="#000" strokeWidth="0.8" strokeLinejoin="round"
      />
      <ellipse cx="0" cy="-6" rx="3.4" ry="3.8" fill="#000" opacity="0.4" />
      <rect x="-9" y="4" width="18" height="2.2" fill="#000" opacity="0.5" />
    </g>
  );
}
