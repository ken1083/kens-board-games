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

// Knight card-center motif for compact HUD labels. It reuses the same scene
// geometry as the full card instead of maintaining a second knight drawing.
export function KnightGlyph({ size = 16, title = '骑士' }) {
    const t = DEV_THEME[DEV_CARDS.KNIGHT];
    return (
        <svg
            data-knight-symbol="card-center"
            viewBox="12 19 36 41"
            width={typeof size === 'number' ? size * 36 / 41 : `calc(${size} * ${36 / 41})`}
            height={size}
            aria-label={title}
            role="img"
            style={{ display: 'inline-block', verticalAlign: '-0.18em', margin: '0 0.08em', flexShrink: 0 }}
        >
            <title>{title}</title>
            <DevScene type={DEV_CARDS.KNIGHT} theme={t} />
        </svg>
    );
}

// ─── Per-type scene illustrations (drawn within 3..57 × 3..62) ───────────

function DevScene({ type, theme: t }) {
    switch (type) {
        case DEV_CARDS.KNIGHT:
            return <KnightCardScene theme={t} />;
        case DEV_CARDS.VP:
            return (
                <g transform="translate(0 2)">
                    {/* five-point victory star */}
                    <polygon
                        data-vp-symbol="star"
                        points="30,20 35,33 49,33 37.5,41.5 42,55 30,47 18,55 22.5,41.5 11,33 25,33"
                        fill={t.accent} stroke={t.ink} strokeWidth="1.2" strokeLinejoin="round"
                    />
                </g>
            );
        case DEV_CARDS.ROAD_BUILDING:
            return (
                <g
                    data-road-symbol="bag-and-roads"
                    data-road-arrangement="current-v"
                    stroke={t.ink}
                    strokeLinejoin="round"
                >
                    {/* two wooden roads rising from the pouch in the current V arrangement */}
                    <g data-road-material="wood" strokeWidth="0.9">
                        <g data-road-segment="1" transform="rotate(-18 25 42)">
                            <rect x="21" y="24" width="8" height="22" rx="0.8" fill={t.accent} />
                            <rect x="21" y="24" width="8" height="2.2" fill="#b77f4f" stroke="none" />
                            <rect x="27" y="24" width="2" height="22" fill="#5e3a25" stroke="none" />
                        </g>
                        <g data-road-segment="2" transform="rotate(18 35 42)">
                            <rect x="31" y="24" width="8" height="22" rx="0.8" fill={t.accent} />
                            <rect x="31" y="24" width="8" height="2.2" fill="#b77f4f" stroke="none" />
                            <rect x="37" y="24" width="2" height="22" fill="#5e3a25" stroke="none" />
                        </g>
                    </g>

                    {/* simple canvas pouch with a braided drawstring */}
                    <g data-road-bag="canvas-pouch" strokeWidth="0.9">
                        <path d="M16 40 Q30 43.5 44 40 L43 57 Q42.5 62 37 64 H23 Q17.5 62 17 57 Z" fill="#e5c98e" />
                        <path d="M16 40 Q30 43.5 44 40 L44 43 Q30 47 16 43 Z" fill="#f1ddb0" />
                        <path d="M16 41.5 Q30 45.5 44 41.5" fill="none" stroke="#6e4b2c" strokeWidth="1.5" strokeDasharray="2 1" />
                        <path data-road-rope="drawstring" d="M17 41 Q12 44 11 49 M43 41 Q48 44 49 49" fill="none" stroke="#6e4b2c" strokeWidth="1.1" />
                        <circle cx="11" cy="49" r="1.7" fill="#9b7047" />
                        <circle cx="49" cy="49" r="1.7" fill="#9b7047" />
                        <path d="M20 48 Q30 51 40 48 M19 55 Q30 58 41 55" fill="none" stroke="#c09a61" strokeWidth="0.55" opacity="0.75" />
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
                <g data-monopoly-symbol="copied-card-pickup-hand" stroke={t.ink} strokeLinejoin="round">
                    {/* four blank cards sit below the supplied hand */}
                    <g data-neutral-card="four-card-pack" transform="translate(0 -10)" fill={t.accent}>
                        <rect data-card="1" x="17" y="45" width="14" height="28" rx="1.8" transform="rotate(-14 24 59)" strokeWidth="0.9" />
                        <rect data-card="2" x="22" y="43" width="14" height="30" rx="1.8" transform="rotate(-6 29 58)" strokeWidth="0.9" />
                        <rect data-card="3" x="27" y="43" width="14" height="30" rx="1.8" transform="rotate(4 34 58)" strokeWidth="0.9" />
                        <rect data-card="4" x="32" y="45" width="14" height="28" rx="1.8" transform="rotate(14 39 59)" strokeWidth="0.9" />
                    </g>

                    {/* main hand path copied from card-pickup-svgrepo-com.svg */}
                    <g data-hand="copied-from-card-pickup" transform="translate(7 10) scale(.1)" fill={t.accent} strokeWidth="5">
                        <path
                            data-hand-part="palm-and-index"
                            d="M272.824 24.318c-14.929.312-25.66 3.246-32.767 8.446L142.899 84.91l-54.106 73.514C77.42 175.98 85.518 210 121.112 188.197l38.9-51.351c49.476-42.711 150.484-23.032 102.586 62.591-23.53 49.582-12.457 73.79 17.76 83.95l13.812-46.381c23.95-53.825 68.502-63.51 66.684-106.905l107.303 7.725-.866-112.045z"
                        />
                        <path
                            data-hand-part="remaining-three-fingers"
                            transform="translate(165 185) scale(1.1) translate(-165 -185)"
                            d="M218.734 127.656c-17.41-.3-34.485 6.898-46.92 17.375l-39.044 51.33c10.713 8.506 21.413 3.959 32.125-6.363 12.626 6.394 22.365-3.522 30.365-23.297 3.317-13.489 8.21-23.037 23.475-39.045z"
                            strokeWidth="5.2"
                        />
                    </g>
                </g>
            );
        default:
            return null;
    }
}

function KnightCardScene({ theme: t }) {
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
}

/**
 * Generic dev-card back — used face-down for deck draws / opponent dev-card
 * counts. Blue stock with a centered "?" emblem so it reads as a hidden
 * development card. The back has no corner ornament.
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
                    <stop offset="0%" stopColor="#2f6bb0" />
                    <stop offset="100%" stopColor="#173760" />
                </linearGradient>
            </defs>
            <rect x="1" y="1" width="58" height="78" rx="7" fill="#fbf6e9" />
            <rect x="1" y="1" width="58" height="78" rx="7" fill="none" stroke="#1f1b15" strokeWidth="1.5" />
            <rect x="4" y="4" width="52" height="72" rx="5" fill={`url(#${backId})`} />
            {/* restrained rays and question emblem; corners stay plain */}
            <g stroke="#75a6df" strokeWidth="0.7" opacity="0.45">
                <line x1="30" y1="12" x2="30" y2="23" />
                <line x1="30" y1="57" x2="30" y2="68" />
                <line x1="8" y1="40" x2="19" y2="40" />
                <line x1="41" y1="40" x2="52" y2="40" />
                <line x1="14" y1="24" x2="22" y2="31" />
                <line x1="38" y1="49" x2="46" y2="56" />
                <line x1="46" y1="24" x2="38" y2="31" />
                <line x1="22" y1="49" x2="14" y2="56" />
            </g>
            <circle cx="30" cy="40" r="15" fill="none" stroke="#f3c85b" strokeWidth="1.6" opacity="0.95" />
            <text
                x="30" y="48" textAnchor="middle"
                fontSize="22" fontWeight="900" fill="#f3c85b" opacity="0.95"
                fontFamily='"Helvetica Neue", Helvetica, Arial, sans-serif'
            >?</text>
        </svg>
    );
}
