import treasureHuntSpec from '../games/treasure-hunt/gameSpec.json' with { type: 'json' };
import { rules as treasureHuntRules } from '../games/treasure-hunt/shared/rules.js';

import battleLineSpec from '../games/battle-line/gameSpec.json' with { type: 'json' };
import { rules as battleLineRules } from '../games/battle-line/shared/rules.js';

import marrakechSpec from '../games/marrakech/gameSpec.json' with { type: 'json' };
import { rules as marrakechRules } from '../games/marrakech/shared/rules.js';

import catanSpec from '../games/catan/gameSpec.json' with { type: 'json' };
import { rules as catanRules } from '../games/catan/shared/rules.js';
import { CATAN_VARIANTS } from '../games/catan/shared/variants.js';

import noThanksSpec from '../games/no-thanks/gameSpec.json' with { type: 'json' };
import { rules as noThanksRules } from '../games/no-thanks/shared/rules.js';
import { NO_THANKS_VARIANTS } from '../games/no-thanks/shared/variants.js';

import highSocietySpec from '../games/high-society/gameSpec.json' with { type: 'json' };
import { rules as highSocietyRules } from '../games/high-society/shared/rules.js';
import { HIGH_SOCIETY_VARIANTS } from '../games/high-society/shared/variants.js';

import forSaleSpec from '../games/for-sale/gameSpec.json' with { type: 'json' };
import { rules as forSaleRules } from '../games/for-sale/shared/rules.js';

export const GAME_REGISTRY = [
    {
        // 展开基础信息与参数
        ...treasureHuntSpec,
        enabled: true,

        backend: {
            enginePath: '../games/treasure-hunt/backend/engine.js'
        },

        frontend: {
            componentPath: () => import('../games/treasure-hunt/frontend/index.js')
        },

        rules: treasureHuntRules
    },
    {
        ...marrakechSpec,
        enabled: true,

        backend: {
            enginePath: '../games/marrakech/backend/engine.js'
        },

        frontend: {
            componentPath: () => import('../games/marrakech/frontend/index.js')
        },

        rules: marrakechRules,
    },
    {
        ...battleLineSpec,
        enabled: true,

        backend: {
            enginePath: '../games/battle-line/backend/engine.js'
        },

        frontend: {
            componentPath: () => import('../games/battle-line/frontend/index.js')
        },

        rules: battleLineRules,
    },
    {
        ...catanSpec,
        enabled: true,

        backend: {
            enginePath: '../games/catan/backend/engine.js'
        },

        frontend: {
            componentPath: () => import('../games/catan/frontend/index.js')
        },

        rules: catanRules,

        // Declarative variant schema — drives room-settings validation
        // (RoomManager) and the room UI's auto-rendered setting rows.
        variants: CATAN_VARIANTS,
    },
    {
        ...noThanksSpec,
        enabled: true,

        backend: {
            enginePath: '../games/no-thanks/backend/engine.js'
        },

        frontend: {
            componentPath: () => import('../games/no-thanks/frontend/index.js')
        },

        rules: noThanksRules,

        variants: NO_THANKS_VARIANTS,
    },
    {
        ...highSocietySpec,
        enabled: true,
        backend: {
            enginePath: '../games/high-society/backend/engine.js'
        },
        frontend: {
            componentPath: () => import('../games/high-society/frontend/index.js')
        },
        rules: highSocietyRules,
        variants: HIGH_SOCIETY_VARIANTS,
    },
    {
        ...forSaleSpec,
        enabled: true,
        backend: {
            enginePath: '../games/for-sale/backend/engine.js'
        },
        frontend: {
            componentPath: () => import('../games/for-sale/frontend/index.js')
        },
        rules: forSaleRules,
    },
];

// Read compatibility for the two IDs published before the naming convention.
export function normalizeGameId(gameId) {
    if (gameId === 'treasure_hunt') return 'treasure-hunt';
    if (gameId === 'battle_line') return 'battle-line';
    return gameId;
}

export function getGameRegistry(gameId) {
    return GAME_REGISTRY.find(g => g.id === normalizeGameId(gameId));
}

export function getEnabledGames() {
    return GAME_REGISTRY.filter(g => g.enabled);
}

export function isGameEnabled(gameId) {
    const game = getGameRegistry(gameId);
    return game ? game.enabled : false;
}
