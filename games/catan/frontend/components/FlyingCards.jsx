// ─────────────────────────────────────────────────────────────────────────
// Catan · flying-card animation layer
// ─────────────────────────────────────────────────────────────────────────
// Resource cards animate from a producing hex toward each receiving player's
// HUD slot. Driven by an externally-built descriptor list (each item describes
// from→to screen coords + the resource), keeping this component free of any
// gameState knowledge.

import React, { useEffect, useRef } from 'react';
import { HUD_PALETTE } from './theme.js';
import { ResGlyph, RES_COLORS } from './resources.jsx';
import { vertexKey } from '../../shared/hexGeometry.js';

export function FlyingCardsLayer({ flyingCards }) {
    return (
        <div style={{
            position: 'absolute', inset: 0,
            pointerEvents: 'none', zIndex: 8,
        }}>
            {flyingCards.map(card => (
                <FlyingCard key={card.id} card={card} />
            ))}
        </div>
    );
}

function FlyingCard({ card }) {
    const ref = useRef(null);
    useEffect(() => {
        const el = ref.current;
        if (!el) return undefined;

        // Start at source, opacity 0; double-rAF, then transition to destination.
        el.style.transform = `translate(${card.from.x}px, ${card.from.y}px) scale(0.4) rotate(${card.rotStart}deg)`;
        el.style.opacity = '0';

        const r1 = requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                el.style.transition = 'transform 0.95s cubic-bezier(0.35, 0.05, 0.4, 1), opacity 0.95s';
                el.style.transform = `translate(${card.to.x}px, ${card.to.y}px) scale(1) rotate(${card.rotEnd}deg)`;
                el.style.opacity = '1';
            });
        });

        const fadeT = setTimeout(() => {
            if (!el) return;
            el.style.transition = 'transform 0.25s ease-in, opacity 0.25s';
            el.style.transform = `translate(${card.to.x}px, ${card.to.y - 12}px) scale(0.7) rotate(${card.rotEnd}deg)`;
            el.style.opacity = '0';
        }, 850);

        return () => {
            cancelAnimationFrame(r1);
            clearTimeout(fadeT);
        };
    }, [card]);

    return (
        <div
            ref={ref}
            style={{
                position: 'absolute', top: 0, left: 0,
                width: 44, height: 60,
                marginLeft: -22, marginTop: -30,
                background: HUD_PALETTE.cream,
                border: `1.5px solid ${HUD_PALETTE.ink}`,
                borderRadius: 6,
                boxShadow: '0 6px 14px rgba(0,0,0,0.35)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                willChange: 'transform, opacity',
            }}
        >
            <svg viewBox="-10 -10 20 20" width="32" height="32">
                <ResGlyph resource={card.resource} color={RES_COLORS[card.resource]} size={1.4} />
            </svg>
        </div>
    );
}

// Engine terrain → resource it produces.
const TERRAIN_TO_RES = {
    FOREST:    'WOOD',
    HILLS:     'BRICK',
    PASTURE:   'SHEEP',
    FIELDS:    'WHEAT',
    MOUNTAINS: 'ORE',
};

/**
 * Build flying-card descriptors for a given dice roll.
 *
 *   gameState        — { map, settlements, cities, robberHex }
 *   roll             — the dice total (2..12)
 *   hexToScreenPx    — (q, r) → { x, y } screen-space converter (built from
 *                      the board SVG's CTM at call time)
 *   playerHudPosByColor — { red: {x,y}, blue: {x,y}, ... } HUD slot centers
 *                      in screen space
 *
 * Returns [] when 7 is rolled (no production) or the robber is missing.
 */
export function buildFlyingCardsForRoll(gameState, roll, hexToScreenPx, playerHudPosByColor) {
    if (roll === 7) return [];
    if (!gameState?.robberHex) return [];

    const producing = (gameState.map || []).filter(h =>
        h.number === roll
        && !(h.q === gameState.robberHex.q && h.r === gameState.robberHex.r)
    );

    const cards = [];
    let id = 0;

    for (const h of producing) {
        const res = TERRAIN_TO_RES[h.terrain];
        if (!res) continue;
        const hexScreen = hexToScreenPx(h.q, h.r);
        const hexVertKeys = new Set();
        for (let v = 0; v < 6; v++) hexVertKeys.add(vertexKey(h.q, h.r, v));

        const buildings = [
            ...(gameState.settlements || []).map(b => ({ ...b, isCity: false })),
            ...(gameState.cities      || []).map(b => ({ ...b, isCity: true  })),
        ];

        for (const b of buildings) {
            if (!hexVertKeys.has(vertexKey(b.q, b.r, b.vertex))) continue;
            const target = playerHudPosByColor[b.color];
            if (!target) continue;
            const count = b.isCity ? 2 : 1;
            for (let i = 0; i < count; i++) {
                cards.push({
                    id: id++,
                    resource: res,
                    from: hexScreen,
                    to: target,
                    rotStart: (Math.random() - 0.5) * 60,
                    rotEnd:   (Math.random() - 0.5) * 30,
                    color: b.color,
                });
            }
        }
    }
    return cards;
}
