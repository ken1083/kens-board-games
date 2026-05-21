// ─────────────────────────────────────────────────────────────────────────
// Catan · resource chip — one card-back tile with glyph + count
// ─────────────────────────────────────────────────────────────────────────

import React from 'react';
import { HUD_PALETTE, TERRAIN_PALETTE } from '../theme.js';
import { ResGlyph, RES_COLORS, TERRAIN_OF_RESOURCE } from '../resources.jsx';

export function ResChip({ resource, count, small = false }) {
    const s = small ? 0.85 : 1;
    const terrainKey = TERRAIN_OF_RESOURCE[resource];
    const tone = TERRAIN_PALETTE[terrainKey]?.bg || HUD_PALETTE.paperDeep;
    const glyphColor = RES_COLORS[resource];

    return (
        <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            width: 56 * s, padding: '6px 0 4px',
            background: HUD_PALETTE.cream,
            border: `1.5px solid ${HUD_PALETTE.rule}`,
            borderRadius: 10,
            position: 'relative',
        }}>
            <div style={{
                width: 36 * s, height: 36 * s, borderRadius: '50%',
                background: tone,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: 'inset 0 -2px 0 rgba(0,0,0,0.06)',
            }}>
                <svg viewBox="-9 -9 18 18" width={26 * s} height={26 * s}>
                    <ResGlyph resource={resource} color={glyphColor} size={1.2} />
                </svg>
            </div>
            <div style={{
                marginTop: 4,
                fontWeight: 700, fontSize: 14 * s, color: HUD_PALETTE.ink,
                lineHeight: 1, fontVariantNumeric: 'tabular-nums',
            }}>
                {count}
            </div>
        </div>
    );
}
