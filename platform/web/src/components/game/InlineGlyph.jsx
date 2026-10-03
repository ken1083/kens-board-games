// ─────────────────────────────────────────────────────────────────────────
// InlineGlyph — inline SVG icons embeddable in rules text
// ─────────────────────────────────────────────────────────────────────────
// Usage: in any game's `rules.js`, write `{{wood}}` inside a `body` or
// `list` string. The RulesPanel runs strings through `parseInlineTokens`
// which splits on the token regex and substitutes a small inline SVG.
//
// Unknown tokens are left as plain text, so misspellings are visible.
//
// Adding a new glyph:
//   1. Add an entry to GLYPHS below with a `viewBox` and `render({fg, stroke})`
//      that returns the inner SVG nodes.
//   2. Use `{{your-token-name}}` in rules.js.
//
// Design constraints:
//   • All glyphs are designed inside a viewBox of '-8 -8 16 16' (16×16 box,
//     centered on origin) so they share a baseline. Size them via the `size`
//     prop on <InlineGlyph>; defaults to 1em so they ride with the text.

import React from 'react';

// ─── Player piece colors (Catan) ─────────────────────────────────────────
const PIECE_COLORS = {
    red:    { fill: 'oklch(0.55 0.20 25)',  stroke: 'oklch(0.28 0.12 25)' },
    blue:   { fill: 'oklch(0.48 0.15 250)', stroke: 'oklch(0.24 0.10 250)' },
    orange: { fill: 'oklch(0.72 0.17 55)',  stroke: 'oklch(0.42 0.13 55)' },
    purple: { fill: 'oklch(0.50 0.18 305)', stroke: 'oklch(0.28 0.13 305)' },
};

// ─── Glyph registry ──────────────────────────────────────────────────────

const GLYPHS = {
    // ── Catan resources ─────────────────────────────────────────────────
    wood: {
        title: '木',
        viewBox: '-8 -8 16 16',
        render: () => (
            <path
                d="M 0 -7 L -4.5 -1 L -2.5 -1 L -5.5 4 L -1 4 L -1 7 L 1 7 L 1 4 L 5.5 4 L 2.5 -1 L 4.5 -1 Z"
                fill="#3d6b3d" stroke="#1f3a1f" strokeWidth="0.6" strokeLinejoin="round"
            />
        ),
    },
    brick: {
        title: '砖',
        viewBox: '-8 -8 16 16',
        render: () => (
            <g fill="#a04e2c" stroke="#5c2a14" strokeWidth="0.4">
                <rect x="-5.5" y="-5" width="4.5" height="2.5" rx="0.4" />
                <rect x= "1"   y="-5" width="4.5" height="2.5" rx="0.4" />
                <rect x="-3.2" y="-1.5" width="4.5" height="2.5" rx="0.4" />
                <rect x="-5.5" y= "2" width="4.5" height="2.5" rx="0.4" />
                <rect x= "1"   y= "2" width="4.5" height="2.5" rx="0.4" />
                <rect x="-3.2" y= "5.5" width="4.5" height="2.5" rx="0.4" />
            </g>
        ),
    },
    sheep: {
        title: '羊',
        viewBox: '-8 -8 16 16',
        render: () => (
            <g>
                <ellipse cx="-1.5" cy="1" rx="5.5" ry="4" fill="#f5efe0" stroke="#3a3a3a" strokeWidth="0.6" />
                <ellipse cx="3.5" cy="-0.5" rx="2.5" ry="2.2" fill="#3a3a3a" />
                <circle cx="3" cy="-1" r="0.5" fill="#f5efe0" />
                <rect x="-4" y="4" width="1.4" height="2.6" fill="#3a3a3a" />
                <rect x="-0.5" y="4" width="1.4" height="2.6" fill="#3a3a3a" />
            </g>
        ),
    },
    wheat: {
        title: '麦',
        viewBox: '-8 -8 16 16',
        render: () => (
            <g stroke="#a87420" strokeWidth="1" fill="#e0b040" strokeLinecap="round">
                <line x1="0" y1="-7" x2="0" y2="7" />
                <ellipse cx="0" cy="-5" rx="1" ry="2" />
                <ellipse cx="-2.5" cy="-3" rx="1" ry="2" transform="rotate(-30 -2.5 -3)" />
                <ellipse cx= "2.5" cy="-3" rx="1" ry="2" transform="rotate( 30  2.5 -3)" />
                <ellipse cx="-2.5" cy= "0" rx="1" ry="2" transform="rotate(-30 -2.5  0)" />
                <ellipse cx= "2.5" cy= "0" rx="1" ry="2" transform="rotate( 30  2.5  0)" />
                <ellipse cx="0" cy="-1.5" rx="1" ry="2" />
            </g>
        ),
    },
    ore: {
        title: '矿',
        viewBox: '-8 -8 16 16',
        render: () => (
            <g>
                <path
                    d="M -5 -2 L -2 -6 L 3 -6 L 6 -2 L 3 5 L -2 5 Z"
                    fill="#8e8eaa" stroke="#3a3a52" strokeWidth="0.6" strokeLinejoin="round"
                />
                <path
                    d="M -2 -6 L 0 -2 L 3 -6 M 0 -2 L -5 -2 M 0 -2 L 6 -2 M 0 -2 L 3 5 M 0 -2 L -2 5"
                    stroke="#3a3a52" strokeWidth="0.5" fill="none" opacity="0.6"
                />
            </g>
        ),
    },

    // ── Catan pieces / score ────────────────────────────────────────────
    vp: {
        title: '胜利点',
        viewBox: '-8 -8 16 16',
        render: () => (
            <path
                d="M 0 -7 L 1.9 -2.2 L 7 -1.7 L 3.1 1.6 L 4.3 7 L 0 4.1 L -4.3 7 L -3.1 1.6 L -7 -1.7 L -1.9 -2.2 Z"
                fill="#f5c842" stroke="#8a6418" strokeWidth="0.6" strokeLinejoin="round"
            />
        ),
    },
    knight: {
        title: '骑士',
        viewBox: '-8 -8 16 16',
        render: (c) => (
            <g>
                <path
                    d="M -5 -6 L 5 -6 L 5 0 Q 5 5 0 7 Q -5 5 -5 0 Z"
                    fill={c?.fill || '#c93d3d'} stroke={c?.stroke || '#5e1818'} strokeWidth="0.7" strokeLinejoin="round"
                />
                <path
                    d="M 0 -4 L 0 4 M -3 0 L 3 0"
                    stroke="#f5efd8" strokeWidth="1.2" strokeLinecap="round"
                />
            </g>
        ),
    },
    road: {
        title: '道路',
        viewBox: '-10 -8 20 16',
        ratio: 20 / 16,
        render: (c) => (
            <g>
                <rect x="-10" y="-3.7" width="20" height="7.4" rx="2" fill={c?.fill || '#a26a3f'} opacity="0.8" />
                <rect x="-10" y="-3.7" width="20" height="2" fill="#fff" opacity="0.20" />
                <rect x="-10" y="1.7" width="20" height="2" fill="#000" opacity="0.18" />
            </g>
        ),
    },
    settlement: {
        title: '村庄',
        viewBox: '-8 -8 16 16',
        render: (c) => {
            const fill = c?.fill || '#c93d3d';
            const ink = c?.stroke || '#5e1818';
            return (
                <g>
                    <path d="M -6 -1 L 0 -6.5 L 6 -1 Z" fill={fill} />
                    <path d="M -6 -1 L 0 -6.5 L 0 -1 Z" fill="#000" opacity="0.20" />
                    <rect x="-5" y="-1" width="10" height="7" rx="0.5" fill={fill} />
                    <rect x="-5" y="-1" width="10" height="1.6" fill="#fff" opacity="0.18" />
                    <rect x="-5" y="4" width="10" height="2" fill="#000" opacity="0.20" />
                    <rect x="-1.2" y="1.3" width="2.4" height="4.7" rx="0.3" fill={ink} opacity="0.7" />
                </g>
            );
        },
    },
    city: {
        title: '城市',
        viewBox: '-8 -8 16 16',
        render: (c) => {
            const fill = c?.fill || '#c93d3d';
            const ink = c?.stroke || '#5e1818';
            return (
                <g>
                    <path d="M -7.5 -1 L -2.5 -6 L 2.5 -1 Z" fill={fill} />
                    <path d="M -7.5 -1 L -2.5 -6 L -2.5 -1 Z" fill="#000" opacity="0.20" />
                    <rect x="-7" y="-1" width="9" height="7" rx="0.5" fill={fill} />
                    <rect x="-7" y="-1" width="9" height="1.7" fill="#fff" opacity="0.18" />
                    <rect x="-7" y="4" width="9" height="2" fill="#000" opacity="0.20" />
                    <rect x="2" y="-4" width="5" height="10" rx="0.4" fill={fill} />
                    <rect x="2" y="-4" width="5" height="1.7" fill="#fff" opacity="0.18" />
                    <rect x="2" y="4" width="5" height="2" fill="#000" opacity="0.20" />
                    <path d="M 2 -4 L 2 -5 L 3.2 -5 L 3.2 -4 M 4.4 -4 L 4.4 -5 L 5.6 -5 L 5.6 -4 M 6.8 -4 L 6.8 -5 L 7 -5" fill={fill} />
                    <rect x="-5" y="1.3" width="1.7" height="3.2" rx="0.3" fill={ink} opacity="0.6" />
                    <rect x="-2" y="1.3" width="1.7" height="3.2" rx="0.3" fill={ink} opacity="0.6" />
                    <rect x="3.6" y="-2.5" width="2" height="2.4" rx="0.3" fill={ink} opacity="0.6" />
                </g>
            );
        },
    },
    robber: {
        title: '强盗',
        viewBox: '-8 -8 16 16',
        render: () => (
            <g>
                <path
                    d="M -5 6 L -3.5 -2 Q -3.5 -7 0 -7 Q 3.5 -7 3.5 -2 L 5 6 Z"
                    fill="#2a2620" stroke="#000" strokeWidth="0.6" strokeLinejoin="round"
                />
                <ellipse cx="0" cy="-3" rx="1.6" ry="2" fill="#5a5a5a" />
            </g>
        ),
    },
    dice: {
        title: '骰子',
        viewBox: '-8 -8 16 16',
        render: () => (
            <g>
                <rect x="-6" y="-6" width="12" height="12" rx="2" fill="#fbf2dc" stroke="#3a2e1c" strokeWidth="0.8" />
                <circle cx="-2.5" cy="-2.5" r="1.2" fill="#3a2e1c" />
                <circle cx= "2.5" cy="-2.5" r="1.2" fill="#3a2e1c" />
                <circle cx= "0"   cy= "0"   r="1.2" fill="#3a2e1c" />
                <circle cx="-2.5" cy= "2.5" r="1.2" fill="#3a2e1c" />
                <circle cx= "2.5" cy= "2.5" r="1.2" fill="#3a2e1c" />
            </g>
        ),
    },

    // ── Trade ────────────────────────────────────────────────────────────
    trade: {
        title: '交易',
        viewBox: '-8 -8 16 16',
        render: () => (
            <g fill="none" stroke="#3a2e1c" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M -6 -2.6 L 4.6 -2.6" />
                <path d="M 2.6 -4.8 L 5.4 -2.6 L 2.6 -0.4" />
                <path d="M 6 2.6 L -4.6 2.6" />
                <path d="M -2.6 0.4 L -5.4 2.6 L -2.6 4.8" />
            </g>
        ),
    },
    bank: {
        title: '银行',
        viewBox: '-8 -8 16 16',
        render: () => (
            <g fill="#d9c9a3" stroke="#5e4a2a" strokeWidth="0.7" strokeLinejoin="round">
                <path d="M -7.4 -1.5 L 0 -7 L 7.4 -1.5 Z" />
                <rect x="-6"   y="-1.5" width="1.8" height="6" />
                <rect x="-2.6" y="-1.5" width="1.8" height="6" />
                <rect x="0.8"  y="-1.5" width="1.8" height="6" />
                <rect x="4.2"  y="-1.5" width="1.8" height="6" />
                <rect x="-7.4" y="4.2" width="14.8" height="2.2" rx="0.4" />
            </g>
        ),
    },

    // ── Number card (No Thanks) — value-keyed via the token param: {{card:15}}.
    //    Self-contained petrol/gold mini-card (no game-asset import); the param
    //    is the face value, rendered as the parchment numeral. ──
    card: {
        title: '牌',
        viewBox: '-6 -8 12 16',
        ratio: 12 / 16,   // portrait (≈ the real 5:7 card), so it isn't squashed
        render: (_c, val) => (
            <g>
                <rect x="-5" y="-7" width="10" height="14" rx="1.6"
                      fill="#15302d" stroke="#D9AE52" strokeWidth="0.8" />
                <text x="0" y="0.5" textAnchor="middle" dominantBaseline="central"
                      fontFamily="Fraunces, serif" fontWeight="600" fontSize="8"
                      fill="#F2E9D4">{val ?? ''}</text>
            </g>
        ),
    },
};

// ─── Component ───────────────────────────────────────────────────────────

export function InlineGlyph({ token, color, title, size = '1.1em' }) {
    const glyph = GLYPHS[token];
    if (!glyph) return <span>{`{{${token}}}`}</span>;
    const pieceColor = PIECE_COLORS[color] || null;
    const label = title || glyph.title;
    // Glyphs default to a square box; a few (e.g. the portrait number card) opt
    // into their own aspect ratio so they aren't squashed to a square.
    const width = glyph.ratio ? `calc(${size} * ${glyph.ratio})` : size;

    return (
        <svg
            viewBox={glyph.viewBox}
            width={width}
            height={size}
            aria-label={label}
            role="img"
            style={{
                display: 'inline-block',
                verticalAlign: '-0.18em',
                margin: '0 0.08em',
                flexShrink: 0,
            }}
        >
            {/* Native hover tooltip — names the icon on hover, everywhere
                InlineGlyph is used (rules panel, chat, stats panel headers). */}
            <title>{label}</title>
            {glyph.render(pieceColor, color)}
        </svg>
    );
}

// ─── Token parser ────────────────────────────────────────────────────────

const TOKEN_RE = /\{\{(\w[\w-]*)(?::(\w+))?\}\}/g;

export function parseInlineTokens(text) {
    if (typeof text !== 'string') return text;
    if (!text.includes('{{')) return text;

    const parts = [];
    let lastIndex = 0;
    let match;
    let key = 0;

    TOKEN_RE.lastIndex = 0;
    while ((match = TOKEN_RE.exec(text)) !== null) {
        if (match.index > lastIndex) {
            parts.push(text.slice(lastIndex, match.index));
        }
        parts.push(<InlineGlyph key={`g${key++}`} token={match[1].toLowerCase()} color={match[2]} />);
        lastIndex = match.index + match[0].length;
    }
    if (lastIndex < text.length) parts.push(text.slice(lastIndex));

    return parts;
}
