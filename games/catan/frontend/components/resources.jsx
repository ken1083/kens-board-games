// ─────────────────────────────────────────────────────────────────────────
// Catan · resource constants + ResGlyph (richer than Tokens.jsx's internal
// port-badge glyph — designed for HUD chips, flying cards, resource pickers)
// ─────────────────────────────────────────────────────────────────────────

import React from 'react';

export const RES_LIST = ['WOOD', 'BRICK', 'SHEEP', 'WHEAT', 'ORE'];

export const RES_LABEL_CH = {
    WOOD: '木材',
    BRICK: '砖块',
    SHEEP: '羊毛',
    WHEAT: '小麦',
    ORE: '矿石',
};

/** Localized resource name; pass any useCopy() translator. */
export const resourceName = (t, resource) => t(`games:glyphs.${resource.toLowerCase()}`, { defaultValue: resource });

export const RES_COLORS = {
    WOOD: 'oklch(0.30 0.10 145)',
    BRICK: 'oklch(0.45 0.13 40)',
    SHEEP: 'oklch(0.50 0.08 132)',
    WHEAT: 'oklch(0.55 0.13 80)',
    ORE: 'oklch(0.35 0.02 250)',
};

// Resource ↔ producing terrain (used by flying-card animation to colorize
// the disc behind the glyph in the HUD).
export const TERRAIN_OF_RESOURCE = {
    WOOD: 'FOREST',
    BRICK: 'HILLS',
    SHEEP: 'PASTURE',
    WHEAT: 'FIELDS',
    ORE: 'MOUNTAINS',
};

/**
 * Centered around (0, 0), extents roughly ±6 * size. Pass `color` to override
 * the default per-resource RES_COLORS hue.
 */
export function ResGlyph({ resource, color, size = 1 }) {
    const c = color || RES_COLORS[resource] || '#2b2014';
    const s = size;
    switch (resource) {
        case 'WOOD':
            return (
                <g
                    data-res-glyph="wood-logs"
                    data-glyph-center="0"
                    data-wood-arrangement="resource-card-2-3"
                    transform={`scale(${s * 0.68})`}
                    stroke="#3a2e1c"
                    strokeWidth="0.8"
                    strokeLinejoin="round"
                >
                    <g data-wood-row="1" transform="translate(0 -2.4)">
                        <path d="M-7.3-2 H8.5 Q10-2 10 0 Q10 2 8.5 2 H-7.3Z" fill="#8a5a32" />
                        <g data-wood-log="1" transform="translate(-7.3)">
                            <circle r="2.1" fill="#c89a63" stroke="#7a4a2a" strokeWidth="0.55" />
                            <path d="M-.5 .7 Q-1.3 .1-.7-.7 Q0-1.4 .7-.6 Q1.2 .1 .5 .8" fill="none" stroke="#7a4a2a" strokeWidth="0.55" />
                        </g>
                        <g data-wood-log="2" transform="translate(-3.1)">
                            <circle r="2.1" fill="#c89a63" stroke="#7a4a2a" strokeWidth="0.55" />
                            <path d="M-.5 .7 Q-1.3 .1-.7-.7 Q0-1.4 .7-.6 Q1.2 .1 .5 .8" fill="none" stroke="#7a4a2a" strokeWidth="0.55" />
                        </g>
                        <path d="M1.5-.9 H5.5 M2.5 .7 H7" fill="none" stroke="#7a4a2a" strokeWidth="0.45" />
                    </g>
                    <g data-wood-row="2" transform="translate(0 2.4)">
                        <path d="M-8.2-2 H8.5 Q10-2 10 0 Q10 2 8.5 2 H-8.2Z" fill="#754a2b" />
                        <g data-wood-log="3" transform="translate(-8.2)">
                            <circle r="2.1" fill="#c89a63" stroke="#7a4a2a" strokeWidth="0.55" />
                            <path d="M-.5 .7 Q-1.3 .1-.7-.7 Q0-1.4 .7-.6 Q1.2 .1 .5 .8" fill="none" stroke="#7a4a2a" strokeWidth="0.55" />
                        </g>
                        <g data-wood-log="4" transform="translate(-4.1)">
                            <circle r="2.1" fill="#c89a63" stroke="#7a4a2a" strokeWidth="0.55" />
                            <path d="M-.5 .7 Q-1.3 .1-.7-.7 Q0-1.4 .7-.6 Q1.2 .1 .5 .8" fill="none" stroke="#7a4a2a" strokeWidth="0.55" />
                        </g>
                        <g data-wood-log="5" transform="translate(0)">
                            <circle r="2.1" fill="#c89a63" stroke="#7a4a2a" strokeWidth="0.55" />
                            <path d="M-.5 .7 Q-1.3 .1-.7-.7 Q0-1.4 .7-.6 Q1.2 .1 .5 .8" fill="none" stroke="#7a4a2a" strokeWidth="0.55" />
                        </g>
                        <path d="M3-.9 H6.3 M4 .7 H7.5" fill="none" stroke="#7a4a2a" strokeWidth="0.45" />
                    </g>
                </g>
            );
        case 'BRICK':
            return (
                <g
                    data-res-glyph="brick-1-2-3"
                    data-glyph-center="0"
                    transform={`translate(0 2.9) scale(${s * 0.72})`}
                    fill={c}
                    stroke="#5c2a14"
                    strokeWidth="1.05"
                    strokeLinejoin="round"
                >
                    <g data-brick-row="1">
                        <rect data-brick="1" x="-2.3" y="-8.2" width="4.6" height="2.8" rx="0.45" />
                    </g>
                    <g data-brick-row="2">
                        <rect data-brick="2" x="-5" y="-4.5" width="4.6" height="2.8" rx="0.45" />
                        <rect data-brick="3" x="0.4" y="-4.5" width="4.6" height="2.8" rx="0.45" />
                    </g>
                    <g data-brick-row="3">
                        <rect data-brick="4" x="-7.7" y="-0.8" width="4.6" height="2.8" rx="0.45" />
                        <rect data-brick="5" x="-2.3" y="-0.8" width="4.6" height="2.8" rx="0.45" />
                        <rect data-brick="6" x="3.1" y="-0.8" width="4.6" height="2.8" rx="0.45" />
                    </g>
                </g>
            );
        case 'SHEEP':
            return (
                <g
                    data-res-glyph="sheep-terrain"
                    data-glyph-center="0"
                    transform={`translate(0 -.58) scale(${s * 0.55})`}
                    stroke="#3a2e1c"
                    strokeWidth="1.15"
                    strokeLinejoin="round"
                >
                    <path
                        data-sheep-body="wool"
                        d="M-10 3 Q-11-1-7-2 Q-7-7-3-6 Q0-9 3-6 Q7-7 8-3 Q12-2 10 2 Q9 5 5 5 H-6 Q-10 5-10 3Z"
                        fill="#efe5cd"
                    />
                    <ellipse data-sheep-head="oval" cx="8.2" cy="-1.5" rx="3.2" ry="2.8" fill="#3a2e1c" />
                    <circle cx="7.2" cy="-2.3" r="0.75" fill="#fbf6e9" stroke="none" />
                    <path d="M-6 5 V9 M5 5 V9" fill="none" stroke="#3a2e1c" strokeWidth="1.5" strokeLinecap="round" />
                </g>
            );
        case 'WHEAT':
            return (
                <g
                    data-res-glyph="wheat-field-stalks"
                    data-glyph-center="0"
                    transform={`translate(0 .33) scale(${s * 0.56})`}
                    stroke="#7d5d1a"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                >
                    <g data-wheat-stalk="1" transform="translate(-6 1) rotate(-8)">
                        <path d="M0 12 L0-13" fill="none" strokeWidth="1.4" />
                        <g fill={c} strokeWidth="0.55">
                            <ellipse cx="0" cy="-12" rx="1.5" ry="2.5" />
                            <ellipse cx="-2.6" cy="-9" rx="1.4" ry="2.5" transform="rotate(-25 -2.6 -9)" />
                            <ellipse cx="2.6" cy="-9" rx="1.4" ry="2.5" transform="rotate(25 2.6 -9)" />
                            <ellipse cx="-2.6" cy="-5" rx="1.4" ry="2.5" transform="rotate(-25 -2.6 -5)" />
                            <ellipse cx="2.6" cy="-5" rx="1.4" ry="2.5" transform="rotate(25 2.6 -5)" />
                        </g>
                    </g>
                    <g data-wheat-stalk="2">
                        <path d="M0 12 L0-13" fill="none" strokeWidth="1.4" />
                        <g fill={c} strokeWidth="0.55">
                            <ellipse cx="0" cy="-12" rx="1.5" ry="2.5" />
                            <ellipse cx="-2.6" cy="-9" rx="1.4" ry="2.5" transform="rotate(-25 -2.6 -9)" />
                            <ellipse cx="2.6" cy="-9" rx="1.4" ry="2.5" transform="rotate(25 2.6 -9)" />
                            <ellipse cx="-2.6" cy="-5" rx="1.4" ry="2.5" transform="rotate(-25 -2.6 -5)" />
                            <ellipse cx="2.6" cy="-5" rx="1.4" ry="2.5" transform="rotate(25 2.6 -5)" />
                        </g>
                    </g>
                    <g data-wheat-stalk="3" transform="translate(6 1) rotate(8)">
                        <path d="M0 12 L0-13" fill="none" strokeWidth="1.4" />
                        <g fill={c} strokeWidth="0.55">
                            <ellipse cx="0" cy="-12" rx="1.5" ry="2.5" />
                            <ellipse cx="-2.6" cy="-9" rx="1.4" ry="2.5" transform="rotate(-25 -2.6 -9)" />
                            <ellipse cx="2.6" cy="-9" rx="1.4" ry="2.5" transform="rotate(25 2.6 -9)" />
                            <ellipse cx="-2.6" cy="-5" rx="1.4" ry="2.5" transform="rotate(-25 -2.6 -5)" />
                            <ellipse cx="2.6" cy="-5" rx="1.4" ry="2.5" transform="rotate(25 2.6 -5)" />
                        </g>
                    </g>
                </g>
            );
        case 'ORE':
            return (
                <g
                    data-res-glyph="ore-faceted-rock"
                    data-glyph-center="0"
                    transform={`translate(0 .42) scale(${s * 0.65})`}
                    stroke="#3a3a52"
                    strokeWidth="1.1"
                    strokeLinejoin="round"
                >
                    <path data-ore-facet="base" d="M-9-3 L-4-9 L4-8 L9-2 L5 7 L-3 8 L-9 3Z" fill={c} />
                    <path data-ore-facet="left" d="M-9-3 L-4-9 L0-1 L-3 8 L-9 3Z" fill="#5f6674" />
                    <path data-ore-facet="top" d="M-4-9 L4-8 L0-1Z" fill="#b9bdc4" />
                    <path data-ore-facet="right" d="M0-1 L9-2 L5 7 L-3 8Z" fill="#707784" />
                    <path d="M-4-9 L0-1 L9-2 M0-1 L-3 8" fill="none" opacity="0.8" />
                </g>
            );
        default:
            return null;
    }
}
