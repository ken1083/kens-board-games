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
                <g>
                    {/* back trees */}
                    <g fill={t.deep} opacity="0.85">
                        <path d="M 14 40 L 9 52 L 19 52 Z" />
                        <path d="M 14 33 L 10 44 L 18 44 Z" />
                        <path d="M 44 42 L 39 54 L 49 54 Z" />
                        <path d="M 44 35 L 40 46 L 48 46 Z" />
                    </g>
                    {/* log stack */}
                    <g>
                        <rect x="16" y="44" width="28" height="7" rx="3.5" fill={t.accent} />
                        <rect x="13" y="51" width="34" height="7" rx="3.5" fill={t.accent} />
                        {/* log ends (rings) */}
                        <circle cx="16" cy="47.5" r="3.3" fill="#c89a63" stroke={t.ink} strokeWidth="0.6" />
                        <circle cx="16" cy="47.5" r="1.4" fill="none" stroke={t.ink} strokeWidth="0.5" />
                        <circle cx="30" cy="47.5" r="3.3" fill="#c89a63" stroke={t.ink} strokeWidth="0.6" />
                        <circle cx="30" cy="47.5" r="1.4" fill="none" stroke={t.ink} strokeWidth="0.5" />
                        <circle cx="13" cy="54.5" r="3.3" fill="#c89a63" stroke={t.ink} strokeWidth="0.6" />
                        <circle cx="13" cy="54.5" r="1.4" fill="none" stroke={t.ink} strokeWidth="0.5" />
                        <circle cx="27" cy="54.5" r="3.3" fill="#c89a63" stroke={t.ink} strokeWidth="0.6" />
                        <circle cx="27" cy="54.5" r="1.4" fill="none" stroke={t.ink} strokeWidth="0.5" />
                    </g>
                </g>
            );
        case 'BRICK':
            return (
                <g>
                    {/* kiln glow sun */}
                    <circle cx="44" cy="18" r="6" fill="#ffe1a8" opacity="0.7" />
                    {/* brick pyramid */}
                    <g stroke={t.ink} strokeWidth="0.6">
                        <rect x="18" y="48" width="11" height="6" rx="1" fill={t.accent} />
                        <rect x="30" y="48" width="11" height="6" rx="1" fill={t.accent} />
                        <rect x="24" y="41" width="11" height="6" rx="1" fill="#d4583a" />
                        <rect x="12" y="41" width="11" height="6" rx="1" fill="#d4583a" />
                        <rect x="36" y="41" width="11" height="6" rx="1" fill="#d4583a" />
                        <rect x="24" y="34" width="11" height="6" rx="1" fill="#e0664a" />
                        <rect x="18" y="55" width="11" height="6" rx="1" fill={t.accent} />
                        <rect x="30" y="55" width="11" height="6" rx="1" fill={t.accent} />
                    </g>
                </g>
            );
        case 'SHEEP':
            return (
                <g>
                    {/* rolling hill */}
                    <ellipse cx="30" cy="64" rx="34" ry="14" fill={t.deep} opacity="0.5" />
                    {/* sheep body */}
                    <g>
                        <ellipse cx="29" cy="44" rx="15" ry="11" fill={t.accent} stroke={t.ink} strokeWidth="0.7" />
                        <circle cx="17" cy="40" r="4.5" fill={t.accent} stroke={t.ink} strokeWidth="0.5" />
                        <circle cx="41" cy="40" r="4.5" fill={t.accent} stroke={t.ink} strokeWidth="0.5" />
                        <circle cx="24" cy="36" r="5" fill={t.accent} stroke={t.ink} strokeWidth="0.5" />
                        <circle cx="35" cy="36" r="5" fill={t.accent} stroke={t.ink} strokeWidth="0.5" />
                        {/* head */}
                        <ellipse cx="42" cy="47" rx="5" ry="6" fill={t.ink} />
                        <circle cx="40.5" cy="45" r="0.9" fill="#fff" />
                        {/* legs */}
                        <rect x="22" y="52" width="2" height="6" rx="1" fill={t.ink} />
                        <rect x="34" y="52" width="2" height="6" rx="1" fill={t.ink} />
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
                <g>
                    {/* mountain backdrop */}
                    <path d="M 3 58 L 20 28 L 33 48 L 44 30 L 57 58 Z" fill={t.deep} opacity="0.6" />
                    <path d="M 20 28 L 24 34 L 16 34 Z" fill="#eef2f6" opacity="0.85" />
                    <path d="M 44 30 L 48 37 L 40 37 Z" fill="#eef2f6" opacity="0.85" />
                    {/* ore boulder with crystal */}
                    <g stroke={t.ink} strokeWidth="0.7">
                        <path d="M 22 52 L 26 44 L 36 44 L 40 52 L 34 58 L 26 58 Z" fill={t.ground} />
                        <path d="M 30 41 L 33 47 L 30 50 L 27 47 Z" fill={t.accent} />
                        <path d="M 30 41 L 33 47 L 30 50 Z" fill="#eef2f6" opacity="0.6" />
                    </g>
                </g>
            );
        default:
            return null;
    }
}

/**
 * Generic card back — used face-down for deck draws / opponent hand fans and
 * as the in-flight look before a flying card flips to its face. Neutral wood
 * tone with a centered hex motif so it reads as "a Catan card".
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
                    <stop offset="0%" stopColor="oklch(0.46 0.06 60)" />
                    <stop offset="100%" stopColor="oklch(0.34 0.06 55)" />
                </linearGradient>
            </defs>
            <rect x="1" y="1" width="58" height="78" rx="7" fill="#fbf6e9" />
            <rect x="1" y="1" width="58" height="78" rx="7" fill="none" stroke="#1f1b15" strokeWidth="1.5" />
            <rect x="4" y="4" width="52" height="72" rx="5" fill={`url(#${backId})`} />
            {/* hex emblem */}
            <polygon
                points="30,22 44,30 44,50 30,58 16,50 16,30"
                fill="none" stroke="#fbf6e9" strokeWidth="1.6" opacity="0.85"
            />
            <polygon
                points="30,30 38,34.5 38,45.5 30,50 22,45.5 22,34.5"
                fill="#fbf6e9" opacity="0.18"
            />
            <circle cx="30" cy="40" r="3" fill="#fbf6e9" opacity="0.7" />
        </svg>
    );
}
