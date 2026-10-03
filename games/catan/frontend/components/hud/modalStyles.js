// ─────────────────────────────────────────────────────────────────────────
// Catan · shared modal styles
// ─────────────────────────────────────────────────────────────────────────
// Tiny shared style helpers so every modal looks consistent.

import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';

export const overlay = {
    position: 'fixed', inset: 0, zIndex: 65,
    background: 'rgba(20,15,8,0.55)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    boxSizing: 'border-box', padding: 8,
    fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
};

export function modalBox(accentColor) {
    const p = accentColor ? (PLAYER_COLORS[accentColor] || PLAYER_COLORS.red) : null;
    return {
        background: HUD_PALETTE.paper,
        border: `2px solid ${HUD_PALETTE.rule}`,
        ...(p ? { borderTop: `5px solid ${p.fill}` } : {}),
        borderRadius: 14,
        padding: 20,
        minWidth: 'min(440px, calc(100vw - 16px))',
        boxSizing: 'border-box',
        maxWidth: 'calc(100vw - 16px)',
        maxHeight: 'calc(100dvh - 16px)',
        overflow: 'auto',
        boxShadow: '0 18px 48px rgba(0,0,0,0.4)',
        color: HUD_PALETTE.ink,
    };
}

export const primaryBtn = (enabled = true) => ({
    padding: '8px 18px',
    fontFamily: 'inherit', fontSize: 13, fontWeight: 700,
    letterSpacing: 0.4, textTransform: 'uppercase',
    border: 'none', borderRadius: 8,
    background: enabled ? HUD_PALETTE.ink : HUD_PALETTE.paperDeep,
    color: enabled ? HUD_PALETTE.cream : HUD_PALETTE.inkSoft,
    cursor: enabled ? 'pointer' : 'not-allowed',
    boxShadow: enabled ? '0 2px 0 rgba(0,0,0,0.18)' : 'none',
});

export const secondaryBtn = () => ({
    padding: '6px 12px',
    fontFamily: 'inherit', fontSize: 11, fontWeight: 600,
    border: `1.5px solid ${HUD_PALETTE.rule}`,
    background: HUD_PALETTE.cream,
    color: HUD_PALETTE.ink,
    borderRadius: 6, cursor: 'pointer',
});

export const miniBtn = () => ({
    width: 24, height: 22,
    border: `1px solid ${HUD_PALETTE.rule}`,
    background: HUD_PALETTE.cream,
    borderRadius: 4,
    fontSize: 13, fontWeight: 700,
    cursor: 'pointer',
    fontFamily: 'inherit',
});
