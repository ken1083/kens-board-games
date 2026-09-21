// ─────────────────────────────────────────────────────────────────────────
// Catan · development card faces + back (Phase 11 B2)
// ─────────────────────────────────────────────────────────────────────────
// Bright, illustrative "physical-Catan" dev-card faces, the sibling of
// ResourceCard.jsx. Each face is a self-contained SVG (viewBox 0 0 60 80,
// a 3:4 card) that scales to its container.
//
//   <DevCardFace type={DEV_CARDS.KNIGHT} />  — illustrated front
//   <DevCardBack />                           — generic patterned back
//
// Types come from shared/constants.js DEV_CARDS:
//   KNIGHT · VP · ROAD_BUILDING · YEAR_OF_PLENTY · MONOPOLY
//
// Used by: DevCardChip (DevChip pill + DevCardRow hand). The back is used
// face-down for deck draws / opponent dev-card counts.

import React, { useId } from 'react';
import { DEV_CARDS } from '../../shared/constants.js';

// Per-type label + scene palette. Hues echo DEV_META in DevCardChip so the
// big card and the small pill read as the same card.
const DEV_THEME = {
    [DEV_CARDS.KNIGHT]: { ch: '骑士', en: 'KNIGHT', sky: '#e7b6a3', ground: '#bd6b4e', deep: '#8a3c25', ink: '#5e2616', accent: '#d8d2c4' },
    [DEV_CARDS.VP]: { ch: '胜利点', en: 'VICTORY', sky: '#f6e2a0', ground: '#dca93a', deep: '#b07e1c', ink: '#7a5410', accent: '#fff4cf' },
    [DEV_CARDS.ROAD_BUILDING]: { ch: '修路', en: 'ROAD BLDG', sky: '#bfe0b0', ground: '#6fa658', deep: '#3f7a38', ink: '#2c5527', accent: '#8a5a32' },
    [DEV_CARDS.YEAR_OF_PLENTY]: { ch: '丰收', en: 'PLENTY', sky: '#cdeab0', ground: '#84bb5e', deep: '#4f8a3a', ink: '#356025', accent: '#f1c94e' },
    [DEV_CARDS.MONOPOLY]: { ch: '垄断', en: 'MONOPOLY', sky: '#cdb8e6', ground: '#9670c0', deep: '#6b4794', ink: '#46295e', accent: '#f3ead8' },
};

/**
 * Full illustrated dev-card front. Renders an <svg> that fills its container.
 * `showLabel` (default true) toggles the bottom name banner.
 */
export function DevCardFace({ type, showLabel = true }) {
    const t = DEV_THEME[type] || DEV_THEME[DEV_CARDS.KNIGHT];
    const ground = t.ground;
    // Per-instance unique IDs — multiple same-type cards (e.g. several Knights
    // in hand) must not share gradient/clip IDs.
    const uid = useId().replace(/:/g, '');
    const skyId = `devcard-sky-${uid}`;
    const clipId = `devcard-clip-${uid}`;
    return (
        <svg
            viewBox="0 0 60 80"
            width="100%"
            height="100%"
            preserveAspectRatio="xMidYMid meet"
            style={{ display: 'block' }}
        >
            <defs>
                <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={t.sky} />
                    <stop offset="100%" stopColor={ground} />
                </linearGradient>
                <clipPath id={clipId}>
                    <rect x="3" y="3" width="54" height="74" rx="5" />
                </clipPath>
            </defs>

            {/* Card stock + border */}
            <rect x="1" y="1" width="58" height="78" rx="7" fill="#fbf6e9" />
            <rect x="1" y="1" width="58" height="78" rx="7" fill="none" stroke="#1f1b15" strokeWidth="1.5" />

            {/* Scene */}
            <g clipPath={`url(#${clipId})`}>
                <rect x="3" y="3" width="54" height="74" fill={`url(#${skyId})`} />
                <DevScene type={type} theme={{ ...t, ground }} />
            </g>

            {/* Inner frame line */}
            <rect x="3" y="3" width="54" height="74" rx="5" fill="none" stroke="#1f1b15" strokeWidth="0.8" opacity="0.5" />

            {showLabel && (
                <g>
                    <rect x="3" y="62" width="54" height="15" fill="#1f1b15" opacity="0.78" />
                    <text
                        x="30" y="69.5" textAnchor="middle"
                        fontSize="8.5" fontWeight="800" fill="#fbf6e9"
                        fontFamily='"Helvetica Neue", Helvetica, Arial, sans-serif'
                    >{t.ch}</text>
                    <text
                        x="30" y="75.5" textAnchor="middle"
                        fontSize="4.5" fontWeight="700" fill="#fbf6e9" opacity="0.75"
                        letterSpacing="1"
                        fontFamily='"Helvetica Neue", Helvetica, Arial, sans-serif'
                    >{t.en}</text>
                </g>
            )}
        </svg>
    );
}

// ─── Per-type scene illustrations (drawn within 3..57 × 3..62) ───────────

function DevScene({ type, theme: t }) {
    switch (type) {
        case DEV_CARDS.KNIGHT:
            return (
                <g>
                    {/* shield */}
                    <path
                        d="M 30 22 L 44 27 L 44 40 Q 44 52 30 58 Q 16 52 16 40 L 16 27 Z"
                        fill={t.accent} stroke={t.ink} strokeWidth="1"
                    />
                    {/* crossed swords */}
                    <g stroke={t.deep} strokeWidth="2.4" strokeLinecap="round">
                        <line x1="22" y1="30" x2="38" y2="50" />
                        <line x1="38" y1="30" x2="22" y2="50" />
                    </g>
                    <g stroke={t.ink} strokeWidth="1.4" strokeLinecap="round">
                        <line x1="20" y1="34" x2="26" y2="30" />
                        <line x1="40" y1="34" x2="34" y2="30" />
                    </g>
                </g>
            );
        case DEV_CARDS.VP:
            return (
                <g>
                    {/* sunburst */}
                    <g stroke={t.accent} strokeWidth="1.2" opacity="0.6">
                        {[0, 45, 90, 135, 180, 225, 270, 315].map(a => (
                            <line key={a} x1="30" y1="38" x2={30 + 22 * Math.cos(a * Math.PI / 180)} y2={38 + 22 * Math.sin(a * Math.PI / 180)} />
                        ))}
                    </g>
                    {/* crown */}
                    <path
                        d="M 16 48 L 16 34 L 23 41 L 30 30 L 37 41 L 44 34 L 44 48 Z"
                        fill={t.accent} stroke={t.ink} strokeWidth="1"
                    />
                    <rect x="16" y="48" width="28" height="5" fill={t.deep} stroke={t.ink} strokeWidth="1" />
                    {/* gems */}
                    <circle cx="23" cy="44" r="1.4" fill={t.deep} />
                    <circle cx="30" cy="42" r="1.6" fill={t.deep} />
                    <circle cx="37" cy="44" r="1.4" fill={t.deep} />
                </g>
            );
        case DEV_CARDS.ROAD_BUILDING:
            return (
                <g>
                    {/* distant hills / build site */}
                    <path
                        d="M 3 34 Q 12 27 21 33 Q 30 23 39 31 Q 48 26 57 33 L 57 62 L 3 62 Z"
                        fill={t.deep} opacity="0.24"
                    />
                    <path
                        d="M 3 42 Q 13 36 23 41 Q 34 34 44 40 Q 51 36 57 40 L 57 62 L 3 62 Z"
                        fill={t.deep} opacity="0.34"
                    />

                    {/* pale route under construction — narrows toward the horizon */}
                    <path
                        d="M 27 31 C 24 37 20 41 18 46 C 16 51 19 55 25 62
                           L 43 62 C 34 54 31 50 33 46 C 35 41 39 37 40 31 Z"
                        fill="#fbf6e9" opacity="0.72"
                    />
                    <path
                        d="M 29 32 C 27 37 23 42 22 46 C 21 50 24 54 30 60"
                        fill="none" stroke={t.ink} strokeWidth="0.8"
                        strokeDasharray="2.2 2.2" opacity="0.5"
                    />

                    {/* road piece 1 — foreground */}
                    <g transform="rotate(-8 30 53)">
                        <rect x="17" y="49" width="26" height="8" rx="2.2"
                            fill={t.accent} stroke={t.ink} strokeWidth="1.1" />
                        <line x1="20" y1="51.4" x2="40" y2="51.4"
                            stroke="#fbf6e9" strokeWidth="0.65" opacity="0.55" />
                        <line x1="20" y1="55" x2="40" y2="55"
                            stroke={t.deep} strokeWidth="0.6" opacity="0.55" />
                        <circle cx="21" cy="53" r="0.8" fill={t.ink} opacity="0.7" />
                        <circle cx="39" cy="53" r="0.8" fill={t.ink} opacity="0.7" />
                    </g>

                    {/* road piece 2 — ahead on the route */}
                    <g transform="rotate(15 35 41)">
                        <rect x="25" y="37.5" width="20" height="6.5" rx="1.8"
                            fill={t.accent} stroke={t.ink} strokeWidth="1" />
                        <line x1="28" y1="39.4" x2="42" y2="39.4"
                            stroke="#fbf6e9" strokeWidth="0.55" opacity="0.5" />
                        <circle cx="29" cy="41" r="0.65" fill={t.ink} opacity="0.65" />
                        <circle cx="41" cy="41" r="0.65" fill={t.ink} opacity="0.65" />
                    </g>

                    {/* construction sign: the card grants two roads */}
                    <g>
                        <path d="M 13 24 L 19 18 L 25 24 L 19 30 Z"
                            fill={t.accent} stroke={t.ink} strokeWidth="1" />
                        <text x="19" y="26.4" textAnchor="middle"
                            fontSize="7" fontWeight="900" fill="#fbf6e9"
                            fontFamily='"Helvetica Neue", Helvetica, Arial, sans-serif'>2</text>
                        <line x1="19" y1="30" x2="19" y2="36"
                            stroke={t.ink} strokeWidth="1.2" strokeLinecap="round" />
                    </g>

                    {/* small build sparkle */}
                    <g stroke="#fbf6e9" strokeWidth="1.25" strokeLinecap="round" opacity="0.85">
                        <line x1="45" y1="20" x2="45" y2="26" />
                        <line x1="42" y1="23" x2="48" y2="23" />
                    </g>
                </g>
            );
        case DEV_CARDS.YEAR_OF_PLENTY:
            return (
                <g>
                    {/* two cards fanned from the bank */}
                    <g stroke={t.ink} strokeWidth="1">
                        <rect x="16" y="30" width="18" height="24" rx="2.5" fill="#fbf6e9" transform="rotate(-14 25 42)" />
                        <rect x="26" y="30" width="18" height="24" rx="2.5" fill={t.accent} transform="rotate(14 35 42)" />
                    </g>
                    {/* sparkle "+2" */}
                    <text x="30" y="24" textAnchor="middle" fontSize="9" fontWeight="900" fill="#fbf6e9"
                        fontFamily='"Helvetica Neue", Helvetica, Arial, sans-serif'>+2</text>
                </g>
            );
        case DEV_CARDS.MONOPOLY:
            return (
                <g>
                    {/* arrows converging to a central card */}
                    <g stroke="#fbf6e9" strokeWidth="2" strokeLinecap="round" opacity="0.85">
                        <line x1="12" y1="26" x2="24" y2="36" />
                        <line x1="48" y1="26" x2="36" y2="36" />
                        <line x1="12" y1="54" x2="24" y2="44" />
                        <line x1="48" y1="54" x2="36" y2="44" />
                    </g>
                    {/* arrowheads */}
                    <g fill="#fbf6e9" opacity="0.85">
                        <path d="M 24 36 l -4 -1 l 1 4 Z" />
                        <path d="M 36 36 l 4 -1 l -1 4 Z" />
                        <path d="M 24 44 l -4 1 l 1 -4 Z" />
                        <path d="M 36 44 l 4 1 l -1 -4 Z" />
                    </g>
                    {/* central card */}
                    <rect x="25" y="33" width="10" height="14" rx="2" fill={t.accent} stroke={t.ink} strokeWidth="1" />
                </g>
            );
        default:
            return null;
    }
}

/**
 * Generic dev-card back — used face-down for deck draws / opponent dev-card
 * counts. Violet stock with a centered "?" emblem so it reads as a hidden
 * development card.
 */
export function DevCardBack() {
    const uid = useId().replace(/:/g, '');
    const backId = `devcard-back-${uid}`;
    return (
        <svg
            viewBox="0 0 60 80"
            width="100%"
            height="100%"
            preserveAspectRatio="xMidYMid meet"
            style={{ display: 'block' }}
        >
            <defs>
                <linearGradient id={backId} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="oklch(0.50 0.16 300)" />
                    <stop offset="100%" stopColor="oklch(0.36 0.15 300)" />
                </linearGradient>
            </defs>
            <rect x="1" y="1" width="58" height="78" rx="7" fill="#fbf6e9" />
            <rect x="1" y="1" width="58" height="78" rx="7" fill="none" stroke="#1f1b15" strokeWidth="1.5" />
            <rect x="4" y="4" width="52" height="72" rx="5" fill={`url(#${backId})`} />
            {/* scroll / question emblem */}
            <circle cx="30" cy="40" r="15" fill="none" stroke="#fbf6e9" strokeWidth="1.6" opacity="0.85" />
            <text
                x="30" y="48" textAnchor="middle"
                fontSize="22" fontWeight="900" fill="#fbf6e9" opacity="0.9"
                fontFamily='"Helvetica Neue", Helvetica, Arial, sans-serif'
            >?</text>
        </svg>
    );
}
