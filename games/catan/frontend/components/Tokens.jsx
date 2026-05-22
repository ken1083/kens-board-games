// ─────────────────────────────────────────────────────────────────────────
// Catan map · number token + port badge
// ─────────────────────────────────────────────────────────────────────────
// Number token sits on each land hex showing 2–12. 6 and 8 highlighted red.
// Dot count below the digit redundantly encodes probability (5 dots = most
// frequent rolls; 1 dot = least). Helps players read pip counts at a glance.

import React from 'react';

const DOT_COUNT = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };

export function NumberToken({ value, scale = 1 }) {
  if (value == null) return null;
  const isRed = value === 6 || value === 8;
  const fg = isRed ? '#b8341d' : '#2b2014';

  const dots = DOT_COUNT[value] || 0;
  const dotR = 1.3;
  const dotGap = 3.6;
  const w = dots * (dotR * 2) + (dots - 1) * dotGap;
  const startX = -w / 2 + dotR;

  return (
    <g transform={`translate(0, 22) scale(${scale})`}>
      <circle cx="0" cy="0" r="14.5" fill="#fbf2dc" stroke="#7a6a45" strokeWidth="1" />
      <circle cx="0" cy="0" r="12.5" fill="none" stroke="#7a6a45" strokeWidth="0.6" opacity="0.45" />
      <text
        x="0" y="-0.5" textAnchor="middle" dominantBaseline="middle"
        fontFamily="Georgia, serif" fontSize="14" fontWeight="700" fill={fg}
      >
        {value}
      </text>
      <g transform="translate(0, 8.5)">
        {Array.from({ length: dots }).map((_, i) => (
          <circle key={i} cx={startX + i * (dotR * 2 + dotGap)} cy="0" r={dotR} fill={fg} />
        ))}
      </g>
    </g>
  );
}

// ─── Port badge ──────────────────────────────────────────────────────────
// Small wax-seal-ish badge with the exchange ratio and resource glyph.

const RES_GLYPH = {
  WOOD: { color: 'oklch(0.50 0.10 145)', d: <path d="M 0 -5 L -3.5 1 L -1.5 1 L -4 5 L 4 5 L 1.5 1 L 3.5 1 Z" /> },
  BRICK: {
    color: 'oklch(0.55 0.13 40)', d: (
      <g>
        <rect x="-4" y="-3" width="3.4" height="2.2" rx="0.3" />
        <rect x="0.6" y="-3" width="3.4" height="2.2" rx="0.3" />
        <rect x="-2" y="0" width="3.4" height="2.2" rx="0.3" />
        <rect x="-4" y="3" width="3.4" height="2.2" rx="0.3" />
        <rect x="0.6" y="3" width="3.4" height="2.2" rx="0.3" />
      </g>
    )
  },
  SHEEP: {
    color: 'oklch(0.60 0.08 132)', d: (
      <g><ellipse cx="-1" cy="0" rx="4" ry="3" /><circle cx="3" cy="-1.5" r="2" /></g>
    )
  },
  WHEAT: {
    color: 'oklch(0.55 0.13 80)', d: (
      <g strokeWidth="0.9" fill="none" strokeLinecap="round">
        <line x1="0" y1="-5" x2="0" y2="5" />
        <path d="M 0 -3 q -2 -1 -3 -3" />
        <path d="M 0 -3 q  2 -1  3 -3" />
        <path d="M 0  0 q -2 -1 -3 -3" />
        <path d="M 0  0 q  2 -1  3 -3" />
      </g>
    )
  },
  ORE: { color: 'oklch(0.40 0.02 250)', d: <path d="M -3 -2 L 0 -5 L 3 -2 L 1.5 3 L -1.5 3 Z" /> },
};

export function PortBadge({ ratio, resource }) {
  const glyph = resource ? RES_GLYPH[resource] : null;
  const accent = glyph ? glyph.color : '#2b2014';
  return (
    <g>
      <circle cx="0" cy="0" r="12" fill="#fbf2dc" stroke="#3a2e1c" strokeWidth="1.4" />
      <circle cx="0" cy="0" r="10" fill="none" stroke={accent} strokeWidth="0.8" opacity="0.7" />
      <g transform="translate(0, -2)">
        {glyph ? (
          <g fill={accent} stroke={accent}>{glyph.d}</g>
        ) : (
          <text x="0" y="1" textAnchor="middle" dominantBaseline="middle"
            fontFamily="Georgia, serif" fontSize="11" fontWeight="700" fill="#2b2014">?</text>
        )}
      </g>
      <text
        x="0" y="8" textAnchor="middle" dominantBaseline="middle"
        fontFamily="ui-monospace, SF Mono, Menlo, monospace"
        fontSize="6.5" fontWeight="700" letterSpacing="0.5" fill="#2b2014"
      >
        {ratio}
      </text>
    </g>
  );
}
