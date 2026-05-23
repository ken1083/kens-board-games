// ─────────────────────────────────────────────────────────────────────────
// Catan · development card chips
// ─────────────────────────────────────────────────────────────────────────
// DevChip     — single-card pill (icon + name + optional count).
// DevCardRow  — your full dev-card hand. Pressing a card emits onPlay(card,
//               index); the caller decides whether to dispatch immediately
//               (KNIGHT / ROAD_BUILDING) or prompt for a target (YEAR_OF_PLENTY
//               / MONOPOLY).

import React from 'react';
import { HUD_PALETTE } from './theme.js';
import { DEV_CARDS } from '../../shared/constants.js';

// Visual metadata, keyed by the engine's DEV_CARDS enum. Keeping a single
// source of truth here means renaming a dev card in constants.js doesn't
// silently break the chip.
export const DEV_META = {
    [DEV_CARDS.KNIGHT]:          { name: '骑士',   nameEn: 'Knight',     icon: '⚔', color: 'oklch(0.42 0.10 30)'  },
    [DEV_CARDS.VP]:              { name: '胜利点', nameEn: 'Victory',    icon: '★', color: 'oklch(0.60 0.13 80)'  },
    [DEV_CARDS.ROAD_BUILDING]:   { name: '修路',   nameEn: 'Road Bldg',  icon: '▬', color: 'oklch(0.50 0.10 145)' },
    [DEV_CARDS.YEAR_OF_PLENTY]:  { name: '丰收',   nameEn: 'Plenty',     icon: '✦', color: 'oklch(0.55 0.13 130)' },
    [DEV_CARDS.MONOPOLY]:        { name: '垄断',   nameEn: 'Monopoly',   icon: '◈', color: 'oklch(0.52 0.15 280)' },
};

export function DevChip({ kind, count }) {
    const meta = DEV_META[kind];
    if (!meta) return null;
    return (
        <div style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '5px 9px',
            background: HUD_PALETTE.cream,
            border: `1.5px solid ${HUD_PALETTE.rule}`,
            borderRadius: 20,
            fontSize: 12, fontWeight: 600, color: HUD_PALETTE.ink,
        }}>
            <span style={{
                width: 18, height: 18, borderRadius: '50%',
                background: meta.color, color: '#fff',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 11, fontWeight: 700,
            }}>{meta.icon}</span>
            <span>{meta.name}</span>
            {count != null && <span style={{ color: HUD_PALETTE.inkSoft }}>×{count}</span>}
        </div>
    );
}

/**
 * Render the current player's individual dev cards as clickable pills.
 * `cards` is an array of `{ type, boughtThisTurn }` (engine model).
 * `onPlay(card, index)` is called when a playable card is clicked.
 *   - VP cards and cards bought this turn are disabled.
 */
export function DevCardRow({ cards, onPlay }) {
    if (!cards || cards.length === 0) {
        return (
            <div style={{ fontSize: 11, color: HUD_PALETTE.inkSoft, padding: '4px 0' }}>
                没有发展卡
            </div>
        );
    }
    return (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {cards.map((c, i) => {
                const meta = DEV_META[c.type];
                if (!meta) return null;
                const disabled = c.boughtThisTurn || c.type === DEV_CARDS.VP;
                const title = c.boughtThisTurn
                    ? '本回合刚买，下回合才能出'
                    : meta.name;
                return (
                    <button
                        key={i}
                        type="button"
                        onClick={() => !disabled && onPlay?.(c, i)}
                        disabled={disabled}
                        title={title}
                        style={{
                            display: 'flex', alignItems: 'center', gap: 6,
                            padding: '5px 9px',
                            background: c.boughtThisTurn ? HUD_PALETTE.paperDeep : HUD_PALETTE.cream,
                            border: `1.5px solid ${HUD_PALETTE.rule}`,
                            borderRadius: 20,
                            fontSize: 12, fontWeight: 600, color: HUD_PALETTE.ink,
                            cursor: disabled ? 'default' : 'pointer',
                            opacity: disabled ? 0.5 : 1,
                            fontFamily: 'inherit',
                        }}
                    >
                        <span style={{
                            width: 18, height: 18, borderRadius: '50%',
                            background: meta.color, color: '#fff',
                            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 11, fontWeight: 700,
                        }}>{meta.icon}</span>
                        <span>{meta.name}</span>
                    </button>
                );
            })}
        </div>
    );
}
