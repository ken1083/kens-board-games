// ─────────────────────────────────────────────────────────────────────────
// Catan · TurnBanner — top pill showing whose turn + current phase
// ─────────────────────────────────────────────────────────────────────────

import React from 'react';
import { PLAYER_COLORS } from '../theme.js';
import { getCurrentPlayer } from './playerHelpers.js';
import { PHASES } from '../../../shared/constants.js';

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

const KEY_HINT = {
    TURN_START: '(按 R 掷骰)',
    MAIN_PHASE: '(按 E 结束回合)',
};

function setupBannerText(gameState, current, isYou) {
    const round = gameState.phase === PHASES.SETUP_ROUND_1 ? '1' : '2';
    if (isYou) {
        return gameState.pendingSetupRoad
            ? `第 ${round} 轮摆放 — 请放置一条道路`
            : `第 ${round} 轮摆放 — 请放置你的村庄`;
    }
    return `第 ${round} 轮摆放 — 等待 ${current.name} 摆放...`;
}

export default function TurnBanner({ gameState, currentPlayerId }) {
    const current = getCurrentPlayer(gameState);
    if (!current) return null;
    const p = PLAYER_COLORS[current.color] || PLAYER_COLORS.red;

    const isSetup = gameState?.phase === PHASES.SETUP_ROUND_1
                 || gameState?.phase === PHASES.SETUP_ROUND_2;
    const isYou = currentPlayerId && current.id === currentPlayerId;

    const hint = KEY_HINT[gameState?.phase];
    const text = isSetup
        ? setupBannerText(gameState, current, isYou)
        : `${current.name} (${current.color}) · ${PHASE_LABEL[gameState?.phase] || gameState?.phase || ''}${hint ? ` ${hint}` : ''}`;

    return (
        <div style={{
            position: 'absolute', top: 18, left: 16, zIndex: 5,
            padding: '6px 14px',
            background: p.fill, color: '#fff',
            borderRadius: 20,
            fontSize: 11, fontWeight: 700, letterSpacing: 0.6,
            textTransform: isSetup ? 'none' : 'uppercase',
            boxShadow: '0 2px 10px rgba(0,0,0,0.30)',
            fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
        }}>
            {text}
        </div>
    );
}
