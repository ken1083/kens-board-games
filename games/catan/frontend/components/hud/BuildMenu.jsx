// ─────────────────────────────────────────────────────────────────────────
// Catan · BuildMenu — popover above the BottomDock for choosing what to build
// ─────────────────────────────────────────────────────────────────────────

import React from 'react';
import { HUD_PALETTE } from '../theme.js';
import { BUILD_COSTS, ACTIONS } from '../../../shared/constants.js';

const OPTIONS = [
    { key: 'settlement', label: '村庄 Settlement', sub: '1 木 · 1 砖 · 1 羊 · 1 麦', cost: BUILD_COSTS.SETTLEMENT,
      buildMode: 'settlement' },
    { key: 'city',       label: '城市 City',       sub: '2 麦 · 3 矿',              cost: BUILD_COSTS.CITY,
      buildMode: 'city' },
    { key: 'road',       label: '道路 Road',       sub: '1 木 · 1 砖',              cost: BUILD_COSTS.ROAD,
      buildMode: 'road' },
    { key: 'dev',        label: '发展卡 Dev Card', sub: '1 羊 · 1 麦 · 1 矿',       cost: BUILD_COSTS.DEV_CARD,
      buildMode: null },
];

function canAfford(resources, cost) {
    return Object.entries(cost).every(([k, v]) => (resources?.[k] || 0) >= v);
}

export default function BuildMenu({ player, onPickBuildMode, sendAction, onClose }) {
    const pick = (opt) => {
        if (opt.key === 'dev') {
            sendAction(ACTIONS.BUY_DEV_CARD);
            onClose();
            return;
        }
        onPickBuildMode?.(opt.buildMode);
        onClose();
    };

    return (
        <div
            onClick={e => e.stopPropagation()}
            style={{
                position: 'absolute', bottom: 220, right: 24, zIndex: 20,
                background: HUD_PALETTE.paper,
                border: `2px solid ${HUD_PALETTE.rule}`,
                borderRadius: 14,
                boxShadow: '0 14px 36px rgba(0,0,0,0.32)',
                padding: 10, width: 280,
                fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
            }}
        >
            <div style={{
                fontSize: 10, fontWeight: 700, color: HUD_PALETTE.inkSoft,
                textTransform: 'uppercase', letterSpacing: 0.6,
                marginBottom: 6, padding: '0 4px',
            }}>
                选择建造目标
            </div>
            {OPTIONS.map(o => {
                const affordable = canAfford(player?.resources, o.cost);
                return (
                    <button
                        key={o.key}
                        type="button"
                        disabled={!affordable}
                        onClick={() => pick(o)}
                        style={{
                            width: '100%', textAlign: 'left',
                            display: 'flex', alignItems: 'center', gap: 10,
                            padding: '8px 10px',
                            border: `1px solid ${HUD_PALETTE.rule}`,
                            background: affordable ? HUD_PALETTE.cream : HUD_PALETTE.paperDeep,
                            borderRadius: 8,
                            marginBottom: 4,
                            cursor: affordable ? 'pointer' : 'not-allowed',
                            opacity: affordable ? 1 : 0.5,
                            fontFamily: 'inherit',
                        }}
                    >
                        <div style={{ flex: 1 }}>
                            <div style={{ fontSize: 13, fontWeight: 700, color: HUD_PALETTE.ink }}>
                                {o.label}
                            </div>
                            <div style={{ fontSize: 10, color: HUD_PALETTE.inkSoft, marginTop: 1 }}>
                                {o.sub}
                            </div>
                        </div>
                        {affordable
                            ? <span style={{ fontSize: 11, fontWeight: 700, color: 'oklch(0.45 0.18 145)' }}>OK</span>
                            : <span style={{ fontSize: 10, color: HUD_PALETTE.inkSoft }}>资源不足</span>}
                    </button>
                );
            })}
        </div>
    );
}
