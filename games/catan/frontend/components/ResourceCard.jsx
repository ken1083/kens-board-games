// ─────────────────────────────────────────────────────────────────────────
// Catan · resource card faces + back (Phase 11 B1)
// ─────────────────────────────────────────────────────────────────────────
// Bright, illustrative "physical-Catan" card faces, distinct from the small
// ResGlyph icon used in the rules panel / bank tiles. Each face is a
// self-contained SVG (viewBox 0 0 60 80, a 3:4 card) that scales to its
// container — callers size it via width/height on the wrapper.
//
//   <ResourceCardFace resource="WOOD" />   — illustrated front
//   <ResourceCardBack />                    — generic patterned back
//
// Used by: ResChip (own hand), FlyingCards (in-flight payload), TradeModal /
// ResourcePickerModal pickers. The deck/opponent animations use the back.

import React, { useId } from 'react';
import { RES_LABEL_CH, RES_LABEL } from './resources.jsx';

// Per-resource palette for the card scene. Brighter and more saturated than
// the muted board terrain so cards "pop" in the hand the way printed cards do.
const CARD_THEME = {
    WOOD:  { sky: '#bfe3a8', ground: '#6fae54', deep: '#3f7d3a', ink: '#2f5a26', accent: '#8a5a32' },
    BRICK: { sky: '#f3c79a', ground: '#d98a55', deep: '#b45f33', ink: '#7a3c1f', accent: '#c0492b' },
    SHEEP: { sky: '#d8f0c4', ground: '#9fd17a', deep: '#6fae54', ink: '#3f6b2e', accent: '#f7f3ea' },
    WHEAT: { sky: '#fbe9a8', ground: '#f1c94e', deep: '#d29a23', ink: '#8a6212', accent: '#e8b22e' },
    ORE:   { sky: '#cdd6e0', ground: '#8c98a8', deep: '#5d6878', ink: '#39414e', accent: '#aeb8c6' },
};

/**
 * Full illustrated card front. Renders an <svg> that fills its container.
 * `showLabel` (default true) toggles the bottom name banner — set false for
 * tiny renders (e.g. flying cards) where the banner would be illegible.
 */
export function ResourceCardFace({ resource, showLabel = true }) {
    const t = CARD_THEME[resource] || CARD_THEME.WOOD;
    // Per-instance unique IDs — multiple same-resource cards (e.g. two BRICK
    // flying from a city) must not share gradient/clip IDs, or one unmounting
    // would break the others' url(#...) references.
    const uid = useId().replace(/:/g, '');
    const gradId = `rescard-sky-${uid}`;
    const clipId = `rescard-clip-${uid}`;
    return (
        <svg
            viewBox="0 0 60 80"
            width="100%"
            height="100%"
            preserveAspectRatio="xMidYMid meet"
            style={{ display: 'block' }}
        >
            <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={t.sky} />
                    <stop offset="100%" stopColor={t.ground} />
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
                <rect x="3" y="3" width="54" height="74" fill={`url(#${gradId})`} />
                <ResourceScene resource={resource} theme={t} />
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
                    >{RES_LABEL_CH[resource] || resource}</text>
                    <text
                        x="30" y="75.5" textAnchor="middle"
                        fontSize="4.5" fontWeight="700" fill="#fbf6e9" opacity="0.75"
                        letterSpacing="1"
                        fontFamily='"Helvetica Neue", Helvetica, Arial, sans-serif'
                    >{(RES_LABEL[resource] || resource).toUpperCase()}</text>
                </g>
            )}
        </svg>
    );
}

// ─── Per-resource scene illustrations (drawn within the 3..57 × 3..62 area) ──

function ResourceScene({ resource, theme: t }) {
    switch (resource) {
        case 'WOOD':
            return (
                <g data-wood-log-layout="2-row" stroke={t.ink} strokeWidth="0.9" strokeLinejoin="round">
                    <g data-wood-row="1" transform="translate(-1.5 -6)">
                        <path d="M 18 35 H 48 Q 53 35 53 40 Q 53 45 48 45 H 18 Z" fill={t.accent} />
                        <path d="M 29 38.5 H 41 M 33 41.5 H 48" fill="none" stroke="#7a4a2a" strokeWidth="0.45" />
                        <g transform="translate(18 40)">
                            <circle r="5" fill="#c89a63" />
                            <path d="M -1 1.2 Q -3 -0.2 -1.8 -2 Q -0.4 -3.5 1.3 -2.4 Q 2.8 -1.1 1.3 1" fill="none" stroke="#7a4a2a" strokeWidth="0.65" strokeLinecap="round" />
                        </g>
                        <g transform="translate(31 40)">
                            <circle r="5" fill="#c89a63" />
                            <path d="M -1 1.2 Q -3 -0.2 -1.8 -2 Q -0.4 -3.5 1.3 -2.4 Q 2.8 -1.1 1.3 1" fill="none" stroke="#7a4a2a" strokeWidth="0.65" strokeLinecap="round" />
                        </g>
                    </g>
                    <g data-wood-row="2" transform="translate(0 -6)">
                        <path d="M 11 45 H 48 Q 54 45 54 50 Q 54 55 48 55 H 11 Z" fill={t.accent} />
                        <path d="M 31 48.5 H 43 M 34 51.5 H 49" fill="none" stroke="#7a4a2a" strokeWidth="0.45" />
                        <g transform="translate(11 50)">
                            <circle r="5" fill="#c89a63" />
                            <path d="M -1 1.2 Q -3 -0.2 -1.8 -2 Q -0.4 -3.5 1.3 -2.4 Q 2.8 -1.1 1.3 1" fill="none" stroke="#7a4a2a" strokeWidth="0.65" strokeLinecap="round" />
                        </g>
                        <g transform="translate(24 50)">
                            <circle r="5" fill="#c89a63" />
                            <path d="M -1 1.2 Q -3 -0.2 -1.8 -2 Q -0.4 -3.5 1.3 -2.4 Q 2.8 -1.1 1.3 1" fill="none" stroke="#7a4a2a" strokeWidth="0.65" strokeLinecap="round" />
                        </g>
                        <g transform="translate(37 50)">
                            <circle r="5" fill="#c89a63" />
                            <path d="M -1 1.2 Q -3 -0.2 -1.8 -2 Q -0.4 -3.5 1.3 -2.4 Q 2.8 -1.1 1.3 1" fill="none" stroke="#7a4a2a" strokeWidth="0.65" strokeLinecap="round" />
                        </g>
                    </g>
                </g>
            );
        case 'BRICK':
            return (
                <g data-brick-layout="1-2-3" stroke={t.ink} strokeWidth="0.6" strokeLinejoin="round">
                    <g data-brick-row="1">
                        <rect x="24" y="26" width="12" height="7" rx="0.8" fill="#e0664a" />
                    </g>
                    <g data-brick-row="2">
                        <rect x="17" y="35" width="12" height="7" rx="0.8" fill="#d4583a" />
                        <rect x="31" y="35" width="12" height="7" rx="0.8" fill="#d4583a" />
                    </g>
                    <g data-brick-row="3">
                        <rect x="10" y="44" width="12" height="7" rx="0.8" fill={t.accent} />
                        <rect x="24" y="44" width="12" height="7" rx="0.8" fill={t.accent} />
                        <rect x="38" y="44" width="12" height="7" rx="0.8" fill={t.accent} />
                    </g>
                </g>
            );
        case 'SHEEP':
            return (
                <g transform="translate(30, 42) scale(1.1)">
                    <g data-terrain-sheep="one" transform="translate(-9, 0)">
                        <g fill="#f5efe0" stroke={t.ink} strokeWidth="1" strokeLinejoin="round">
                            <path d="M -10 0 q -3 -1 -3 -4 q 0 -4 4 -4 q 1 -3 5 -3 q 2 -2 5 -1 q 3 -1 5 1 q 4 0 4 4 q 0 3 -3 4 q 0 3 -4 3 l -10 0 q -3 0 -3 0 z" />
                        </g>
                        <rect x="-7" y="-0.5" width="2" height="5" fill={t.ink} />
                        <rect x="5" y="-0.5" width="2" height="5" fill={t.ink} />
                        <g transform="translate(9, -3)">
                            <ellipse cx="0" cy="0" rx="3.2" ry="2.8" fill={t.ink} />
                            <circle cx="-0.5" cy="-1" r="0.6" fill="#f5efe0" />
                        </g>
                    </g>
                    <g data-terrain-sheep="two" transform="translate(10, 0)">
                        <g fill="#f5efe0" stroke={t.ink} strokeWidth="1" strokeLinejoin="round">
                            <path d="M -10 0 q -3 -1 -3 -4 q 0 -4 4 -4 q 1 -3 5 -3 q 2 -2 5 -1 q 3 -1 5 1 q 4 0 4 4 q 0 3 -3 4 q 0 3 -4 3 l -10 0 q -3 0 -3 0 z" />
                        </g>
                        <rect x="-7" y="-0.5" width="2" height="5" fill={t.ink} />
                        <rect x="5" y="-0.5" width="2" height="5" fill={t.ink} />
                        <g transform="translate(9, -3)">
                            <ellipse cx="0" cy="0" rx="3.2" ry="2.8" fill={t.ink} />
                            <circle cx="-0.5" cy="-1" r="0.6" fill="#f5efe0" />
                        </g>
                    </g>
                    <g stroke={t.ink} strokeWidth="0.9" strokeLinecap="round" opacity="0.6">
                        <path d="M -18 14 v -3" /> <path d="M -16 14 v -2" />
                        <path d="M   0 14 v -3" /> <path d="M   2 14 v -2" />
                        <path d="M  16 14 v -3" /> <path d="M  18 14 v -2" />
                    </g>
                </g>
            );
        case 'WHEAT':
            return (
                <g stroke={t.ink} strokeWidth="0.9" strokeLinecap="round">
                    {/* field rows */}
                    <g stroke={t.deep} strokeWidth="1.2" opacity="0.5">
                        <line x1="8" y1="58" x2="52" y2="58" />
                        <line x1="10" y1="54" x2="50" y2="54" />
                    </g>
                    {[20, 30, 40].map((cx, i) => (
                        <g key={i}>
                            <line x1={cx} y1="55" x2={cx} y2="24" stroke={t.ink} />
                            <g fill={t.accent} stroke={t.ink} strokeWidth="0.5">
                                <ellipse cx={cx} cy="22" rx="2" ry="4" />
                                <ellipse cx={cx - 4} cy="27" rx="1.8" ry="3.4" transform={`rotate(-28 ${cx - 4} 27)`} />
                                <ellipse cx={cx + 4} cy="27" rx="1.8" ry="3.4" transform={`rotate(28 ${cx + 4} 27)`} />
                                <ellipse cx={cx - 4} cy="33" rx="1.8" ry="3.4" transform={`rotate(-28 ${cx - 4} 33)`} />
                                <ellipse cx={cx + 4} cy="33" rx="1.8" ry="3.4" transform={`rotate(28 ${cx + 4} 33)`} />
                            </g>
                        </g>
                    ))}
                </g>
            );
        case 'ORE':
            return (
                <g data-ore-symbol="faceted-rock" transform="translate(30 40)" stroke={t.ink} strokeWidth="0.85" strokeLinejoin="round">
                    <path d="M -17 8 L -13 -5 L -3 -13 L 9 -10 L 17 1 L 12 12 L 1 15 L -11 13 Z" fill={t.ground} />
                    <path d="M -13 -5 L -3 -13 L 0 -2 L -8 4 Z" fill={t.accent} />
                    <path d="M -3 -13 L 9 -10 L 17 1 L 5 4 L 0 -2 Z" fill={t.deep} />
                    <path d="M -8 4 L 0 -2 L 5 4 L 12 12 L 1 15 L -11 13 Z" fill={t.ground} />
                </g>
            );
        default:
            return null;
    }
}

/**
 * Generic card back — used face-down for deck draws / opponent hand fans and
 * as the in-flight look before a flying card flips to its face. Warm brown
 * stock with a centered island-in-hex motif.
 */
export function ResourceCardBack() {
    const uid = useId().replace(/:/g, '');
    const backId = `rescard-back-${uid}`;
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
                    <stop offset="0%" stopColor="#D6A086" />
                    <stop offset="100%" stopColor="#B77D62" />
                </linearGradient>
            </defs>
            <rect x="1" y="1" width="58" height="78" rx="7" fill="#fbf6e9" />
            <rect x="1" y="1" width="58" height="78" rx="7" fill="none" stroke="#1f1b15" strokeWidth="1.5" />
            <rect x="4" y="4" width="52" height="72" rx="5" fill={`url(#${backId})`} />
            {/* plain corners; the island emblem carries the card identity */}
            <polygon
                points="30,20 45,29 45,51 30,60 15,51 15,29"
                fill="#f0d28d" stroke="#2f241a" strokeWidth="1.2" opacity="0.95"
            />
            <polygon
                points="30,25 40,31 40,49 30,55 20,49 20,31"
                fill="#4c9fc0" stroke="#2f241a" strokeWidth="0.8"
            />
            <circle cx="30" cy="31" r="4" fill="#fff0c4" opacity="0.9" />
            <polygon points="20,42 27,34 33,40 40,36 40,49 30,55 20,49" fill="#4e8a57" />
            <polygon points="20,44 29,41 40,44 40,49 30,55 20,49" fill="#f0d28d" opacity="0.8" />
        </svg>
    );
}
