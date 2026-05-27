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

/**
 * Build flying-card descriptors from the engine's authoritative production
 * record. The engine emits `gameState.lastProduction = { seq, distributions }`
 * on every producing roll; each distribution is the final post-suppression,
 * post-robber-block tally, so the client never needs to second-guess.
 *
 *   lastProduction       — { seq, distributions: [{ playerId, q, r, resource, count }] }
 *   hexToScreenPx        — (q, r) → { x, y } screen-space converter (built from
 *                          the board SVG's CTM at call time)
 *   hudPosByPlayerId     — { [playerId]: { x, y } } HUD slot centers in screen space
 *
 * One descriptor per card (cities expand to two), with randomized rotation.
 */
export function buildFlyingCardsFromProduction(lastProduction, hexToScreenPx, hudPosByPlayerId) {
    if (!lastProduction?.distributions?.length) return [];

    const cards = [];
    let id = 0;
    const seqTag = lastProduction.seq ?? 'x';
    for (const d of lastProduction.distributions) {
        const target = hudPosByPlayerId[d.playerId];
        if (!target) continue;
        const hexScreen = hexToScreenPx(d.q, d.r);
        if (!hexScreen) continue;
        for (let i = 0; i < d.count; i++) {
            cards.push({
                // Prefix with seq so consecutive rolls don't share React keys
                // and never reuse an in-flight card instance.
                id: `${seqTag}-${id++}`,
                resource: d.resource,
                from: hexScreen,
                to: target,
                rotStart: (Math.random() - 0.5) * 60,
                rotEnd:   (Math.random() - 0.5) * 30,
            });
        }
    }
    return cards;
}
