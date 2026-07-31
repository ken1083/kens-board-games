import { describe, it, expect } from 'vitest';
import { GAME_REGISTRY } from '../../../../shared/game-registry.js';
import { GameDispatcher } from './GameDispatcher.js';

describe('GameDispatcher.initialize', () => {
    it('rejects when an enabled engine cannot be imported', async () => {
        const game = GAME_REGISTRY.find(entry => entry.enabled);
        const originalPath = game.backend.enginePath;
        game.backend.enginePath = '../games/missing/backend/engine.js';

        try {
            await expect(new GameDispatcher().initialize()).rejects.toThrow();
        } finally {
            game.backend.enginePath = originalPath;
        }
    });
});
