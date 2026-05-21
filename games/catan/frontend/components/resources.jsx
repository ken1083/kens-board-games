// ─────────────────────────────────────────────────────────────────────────
// Catan · resource constants + ResGlyph (richer than Tokens.jsx's internal
// port-badge glyph — designed for HUD chips, flying cards, resource pickers)
// ─────────────────────────────────────────────────────────────────────────

import React from 'react';

export const RES_LIST = ['WOOD', 'BRICK', 'SHEEP', 'WHEAT', 'ORE'];

export const RES_LABEL = {
    WOOD:  'Wood',
    BRICK: 'Brick',
    SHEEP: 'Sheep',
    WHEAT: 'Wheat',
    ORE:   'Ore',
};

export const RES_LABEL_CH = {
    WOOD:  '木材',
    BRICK: '砖头',
    SHEEP: '羊毛',
    WHEAT: '麦子',
    ORE:   '矿石',
};

export const RES_COLORS = {
    WOOD:  'oklch(0.50 0.10 145)',
    BRICK: 'oklch(0.55 0.13 40)',
    SHEEP: 'oklch(0.60 0.08 132)',
    WHEAT: 'oklch(0.65 0.13 80)',
    ORE:   'oklch(0.45 0.02 250)',
};

// Resource ↔ producing terrain (used by flying-card animation to colorize
// the disc behind the glyph in the HUD).
export const TERRAIN_OF_RESOURCE = {
    WOOD:  'FOREST',
    BRICK: 'HILLS',
    SHEEP: 'PASTURE',
    WHEAT: 'FIELDS',
    ORE:   'MOUNTAINS',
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
                <path
                    transform={`scale(${s})`}
                    d="M 0 -6 L -4 1 L -1.6 1 L -4.6 6 L 4.6 6 L 1.6 1 L 4 1 Z"
                    fill={c}
                />
            );
        case 'BRICK':
            return (
                <g transform={`scale(${s})`} fill={c}>
                    <rect x="-4.5" y="-4"   width="4" height="2.4" rx="0.3" />
                    <rect x= "0.5" y="-4"   width="4" height="2.4" rx="0.3" />
                    <rect x="-2"   y="-1.2" width="4" height="2.4" rx="0.3" />
                    <rect x="-4.5" y= "1.6" width="4" height="2.4" rx="0.3" />
                    <rect x= "0.5" y= "1.6" width="4" height="2.4" rx="0.3" />
                </g>
            );
        case 'SHEEP':
            return (
                <g transform={`scale(${s})`} fill={c}>
                    <ellipse cx="-1" cy="0.5" rx="4.6" ry="3.6" />
                    <circle cx= "3.4" cy="-1.6" r="2.4" />
                    <circle cx="-4"   cy= "3.4" r="0.9" />
                    <circle cx="-1"   cy= "3.6" r="0.9" />
                    <circle cx= "2"   cy= "3.4" r="0.9" />
                </g>
            );
        case 'WHEAT':
            return (
                <g transform={`scale(${s})`} stroke={c} strokeWidth="1.1" fill="none" strokeLinecap="round">
                    <line x1="0" y1="-6" x2="0" y2="6" />
                    <path d="M 0 -3 q -2.5 -1 -3.5 -3.5" />
                    <path d="M 0 -3 q  2.5 -1  3.5 -3.5" />
                    <path d="M 0  0 q -2.5 -1 -3.5 -3.5" />
                    <path d="M 0  0 q  2.5 -1  3.5 -3.5" />
                    <path d="M 0  3 q -2.5 -1 -3.5 -3.5" />
                    <path d="M 0  3 q  2.5 -1  3.5 -3.5" />
                </g>
            );
        case 'ORE':
            return (
                <g transform={`scale(${s})`} fill={c}>
                    <path d="M -4 -2 L 0 -6 L 4 -2 L 2 4 L -2 4 Z" />
                    <path d="M -4 -2 L 0 -6 L 0 4 Z" fill="#fff" opacity="0.2" />
                </g>
            );
        default:
            return null;
    }
}
