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
//   1. Add an entry to GLYPHS below with a `viewBox` and `render(color)`
//      that returns the inner SVG nodes.
//   2. Use `{{your-token-name}}` in rules.js.
//
// Design constraints:
//   • All glyphs are designed inside a viewBox of '-8 -8 16 16' (16×16 box,
//     centered on origin) so they share a baseline. Size them via the `size`
//     prop on <InlineGlyph>; defaults to 1.1em so they ride with the text.

import React from 'react';
import { ResGlyph } from '../../../../../games/catan/frontend/components/resources.jsx';
import { Road, Settlement, City, Robber } from '../../../../../games/catan/frontend/components/Pieces.jsx';
import { KnightGlyph } from '../../../../../games/catan/frontend/components/DevCard.jsx';

// ─── Glyph registry ──────────────────────────────────────────────────────

const GLYPHS = {
    // Catan resources and pieces share the artwork used on cards and the board.
    wood: {
        title: '木', viewBox: '-8 -8 16 16',
        render: () => <ResGlyph resource="WOOD" />,
    },
    brick: {
        title: '砖', viewBox: '-8 -8 16 16',
        render: () => <ResGlyph resource="BRICK" />,
    },
    sheep: {
        title: '羊', viewBox: '-8 -8 16 16',
        render: () => <ResGlyph resource="SHEEP" />,
    },
    wheat: {
        title: '麦', viewBox: '-8 -8 16 16',
        render: () => <ResGlyph resource="WHEAT" />,
    },
    ore: {
        title: '矿', viewBox: '-8 -8 16 16',
        render: () => <ResGlyph resource="ORE" />,
    },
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
    road: {
        title: '道路', viewBox: '-10 -8 20 16', ratio: 20 / 16,
        render: color => <Road color={color} length={18} scale={0.95} />,
    },
    settlement: {
        title: '村庄', viewBox: '-8 -8 16 16',
        render: color => <Settlement color={color} scale={0.66} />,
    },
    city: {
        title: '城市', viewBox: '-8 -8 16 16',
        render: color => <City color={color} scale={0.5} />,
    },
    robber: {
        title: '强盗', viewBox: '-8 -8 16 16',
        render: () => <Robber scale={0.44} />,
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
        render: val => (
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
    if (token === 'knight') return <KnightGlyph size={size} title={title} />;
    const glyph = GLYPHS[token];
    if (!glyph) return <span>{`{{${token}}}`}</span>;
    const label = title || glyph.title;
    // Glyphs default to a square box; a few (e.g. the portrait number card) opt
    // into their own aspect ratio so they aren't squashed to a square.
    const width = glyph.ratio ? (typeof size === 'number' ? size * glyph.ratio : `calc(${size} * ${glyph.ratio})`) : size;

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
            {glyph.render(color)}
        </svg>
    );
}

// ─── Token parser ────────────────────────────────────────────────────────

const TOKEN_RE = /\{\{(\w[\w-]*)(?::(\w+))?\}\}/g;
const GLYPH_LEAD_RE = /(?:[A-Za-z0-9]+|\S)\s*$/;       // last Latin word/number, or one CJK character
const GLYPH_TRAIL_RE = /^[.,:!?)\]、。，：！？）」』]+/;

export function parseInlineTokens(text, glyphLabels) {
    if (typeof text !== 'string') return text;
    if (!text.includes('{{')) return text;

    const parts = [];
    let lastIndex = 0;
    let match;
    let key = 0;

    TOKEN_RE.lastIndex = 0;
    while ((match = TOKEN_RE.exec(text)) !== null) {
        // Keep the word or number before a glyph and punctuation after it on the glyph's line ("→ 1 [ore].").
        const before = text.slice(lastIndex, match.index);
        const lead = before.match(GLYPH_LEAD_RE)?.[0] ?? '';
        if (before.length > lead.length) parts.push(before.slice(0, before.length - lead.length));
        const token = match[1].toLowerCase();
        const end = match.index + match[0].length;
        const trail = text.slice(end).match(GLYPH_TRAIL_RE)?.[0] ?? '';
        parts.push(
            <span key={`g${key++}`} className="whitespace-nowrap">
                {lead}<InlineGlyph token={token} color={match[2]} title={glyphLabels?.[token]} />{trail}
            </span>,
        );
        lastIndex = end + trail.length;
        TOKEN_RE.lastIndex = lastIndex;
    }
    if (lastIndex < text.length) parts.push(text.slice(lastIndex));

    return parts;
}
