// ─────────────────────────────────────────────────────────────────────────
// Catan · resource chip — card-style tile with glyph + count below
// ─────────────────────────────────────────────────────────────────────────

import React from 'react';
import { HUD_PALETTE, TERRAIN_PALETTE } from '../theme.js';
import { ResGlyph, RES_COLORS, RES_LABEL_CH, TERRAIN_OF_RESOURCE } from '../resources.jsx';

export function ResChip({ resource, count, small = false }) {
    const s = small ? 0.85 : 1;
    const terrainKey = TERRAIN_OF_RESOURCE[resource];
    const tone = TERRAIN_PALETTE[terrainKey]?.bg || HUD_PALETTE.paperDeep;
    const glyphColor = RES_COLORS[resource];
    const label = RES_LABEL_CH[resource] || resource;

    return (
        <div
            title={label}
            style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center',
                minWidth: 0, gap: 6,
            }}
        >
            {/* Card — rectangular with rounded corners */}
            <div style={{
                width: '100%',
                aspectRatio: '3 / 4',
                background: tone,
                border: `1.5px solid ${HUD_PALETTE.rule}`,
                borderRadius: 8,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: 'inset 0 -2px 0 rgba(0,0,0,0.06), 0 1px 3px rgba(0,0,0,0.10)',
            }}>
                <svg viewBox="-9 -9 18 18" width={34 * s} height={34 * s}>
                    <ResGlyph resource={resource} color={glyphColor} size={1.4} />
                </svg>
            </div>
            {/* Count below the card */}
            <div style={{
                fontWeight: 700, fontSize: 13 * s, color: HUD_PALETTE.ink,
                lineHeight: 1, fontVariantNumeric: 'tabular-nums',
                textAlign: 'center',
            }}>
                {count}
            </div>
        </div>
    );
}
