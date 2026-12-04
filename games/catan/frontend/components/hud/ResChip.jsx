// ─────────────────────────────────────────────────────────────────────────
// Catan · resource chip — card-style tile with glyph + count below
// ─────────────────────────────────────────────────────────────────────────

import React from 'react';
import { HUD_PALETTE } from '../theme.js';
import { useCopy } from '@/i18n/useCopy.js';
import { resourceName } from '../resources.jsx';
import { ResourceCardFace } from '../ResourceCard.jsx';

export function ResChip({ resource, count, small = false }) {
    const s = small ? 0.85 : 1;
    const t = useCopy();
    const label = resourceName(t, resource);

    return (
        <div
            className="catan-resource-chip"
            role="img"
            title={label}
            aria-label={t('catan:dock.resourceCount', { resource: label, count })}
            style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center',
                minWidth: 0, gap: 6,
            }}
        >
            {/* Illustrated resource card front */}
            <div className="catan-resource-face" style={{
                width: '100%',
                aspectRatio: '3 / 4',
                filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.18))',
            }}>
                <ResourceCardFace resource={resource} />
            </div>
            {/* Count below the card */}
            <div className="catan-resource-count" style={{
                fontWeight: 700, fontSize: 13 * s, color: HUD_PALETTE.ink,
                lineHeight: 1, fontVariantNumeric: 'tabular-nums',
                textAlign: 'center',
            }}>
                {count}
            </div>
        </div>
    );
}
