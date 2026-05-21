// ─────────────────────────────────────────────────────────────────────────
// Catan · TurnBanner — top pill showing whose turn + current phase
// ─────────────────────────────────────────────────────────────────────────

import React from 'react';
import { PLAYER_COLORS } from '../theme.js';
import { getCurrentPlayer } from './playerHelpers.js';

const PHASE_LABEL = {
    SETUP_ROUND_1: '开局第一轮',
    SETUP_ROUND_2: '开局第二轮',
    TURN_START:    '准备掷骰',
    MAIN_PHASE:    '主回合',
    WAIT_DISCARD:  '弃牌中',
    MOVE_ROBBER:   '移动强盗',
    ROAD_BUILDING: '修路卡',
    END_GAME:      '游戏结束',
};

export default function TurnBanner({ gameState }) {
    const current = getCurrentPlayer(gameState);
    if (!current) return null;
    const p = PLAYER_COLORS[current.color] || PLAYER_COLORS.red;
    const phaseLabel = PHASE_LABEL[gameState?.phase] || gameState?.phase || '';
    return (
        <div style={{
            position: 'absolute', top: 18, left: 312, zIndex: 5,
            padding: '6px 14px',
            background: p.fill, color: '#fff',
            borderRadius: 20,
            fontSize: 11, fontWeight: 700, letterSpacing: 0.6,
            textTransform: 'uppercase',
            boxShadow: '0 2px 10px rgba(0,0,0,0.30)',
            fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
        }}>
            {current.name} ({current.color}) · {phaseLabel}
        </div>
    );
}
