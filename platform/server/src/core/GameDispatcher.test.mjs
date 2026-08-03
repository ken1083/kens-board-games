import { describe, it, expect, vi } from 'vitest';
import { GAME_REGISTRY } from '../../../../shared/game-registry.js';
import { GameDispatcher } from './GameDispatcher.js';
import logger from '../utils/logger.js';

describe('GameDispatcher.initialize', () => {
    it('logs one aggregate after every enabled engine loads', async () => {
        const info = vi.spyOn(logger, 'info').mockImplementation(() => {});
        try {
            await new GameDispatcher().initialize();

            expect(info).toHaveBeenCalledOnce();
            expect(info).toHaveBeenCalledWith(expect.objectContaining({
                event: 'game_engines.loaded', result: 'success',
                count: GAME_REGISTRY.filter(game => game.enabled).length,
                gameTypes: GAME_REGISTRY.filter(game => game.enabled).map(game => game.id),
                durationMs: expect.any(Number),
            }));
        } finally {
            info.mockRestore();
        }
    });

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
