import { describe, it, expect, vi, afterEach } from 'vitest';
import { GAME_REGISTRY } from '../../../../shared/game-registry.js';
import { GameDispatcher } from './GameDispatcher.js';
import logger from '../utils/logger.js';

afterEach(() => vi.restoreAllMocks());

describe('GameDispatcher.initialize', () => {
    it('logs one aggregate after every enabled engine loads', async () => {
        const info = vi.spyOn(logger, 'info').mockImplementation(() => { });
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

    it('skips an import failure, logs only safe details, and loads healthy games', async () => {
        const game = GAME_REGISTRY.find(entry => entry.enabled);
        const originalPath = game.backend.enginePath;
        game.backend.enginePath = '../games/IMPORT_SECRET/backend/engine.js';
        const error = vi.spyOn(logger, 'error').mockImplementation(() => { });
        const info = vi.spyOn(logger, 'info').mockImplementation(() => { });
        const dispatcher = new GameDispatcher();

        try {
            await dispatcher.initialize();
            expect(dispatcher.getGameEngine(game.id)).toBeNull();
            expect(Object.keys(dispatcher.engines)).toEqual(GAME_REGISTRY
                .filter(entry => entry.enabled && entry !== game).map(entry => entry.id));
            expect(error).toHaveBeenCalledWith(expect.objectContaining({
                event: 'game_engine.rejected', result: 'rejected', gameType: game.id,
                reason: 'engine_load_failed',
            }));
            expect(JSON.stringify(error.mock.calls)).not.toContain('IMPORT_SECRET');
            expect(info).toHaveBeenCalledWith(expect.objectContaining({ rejectedGameTypes: [game.id] }));
        } finally {
            game.backend.enginePath = originalPath;
        }
    });

    it('skips an engine without a projection, including stale registrations from an earlier start', async () => {
        const game = GAME_REGISTRY.find(entry => entry.enabled);
        const dispatcher = new GameDispatcher();
        await dispatcher.initialize();
        const engine = dispatcher.getGameEngine(game.id);
        const project = engine.getStateForPlayer;
        const error = vi.spyOn(logger, 'error').mockImplementation(() => { });
        try {
            engine.getStateForPlayer = undefined;
            await dispatcher.initialize();
            expect(dispatcher.getGameEngine(game.id)).toBeNull();
            expect(error).toHaveBeenCalledWith(expect.objectContaining({
                event: 'game_engine.rejected', gameType: game.id,
                reason: 'missing_state_projection', missingMethod: 'getStateForPlayer',
            }));
        } finally {
            engine.getStateForPlayer = project;
        }
    });

    it('fails startup when no enabled engine is usable', async () => {
        const paths = GAME_REGISTRY.map(game => game.backend.enginePath);
        vi.spyOn(logger, 'error').mockImplementation(() => { });
        try {
            for (const game of GAME_REGISTRY) game.backend.enginePath = '../games/missing/backend/engine.js';
            await expect(new GameDispatcher().initialize()).rejects.toThrow('No available game engines');
        } finally {
            GAME_REGISTRY.forEach((game, index) => { game.backend.enginePath = paths[index]; });
        }
    });
});

describe('GameDispatcher privacy boundary', () => {
    it('rejects registration without a projection', () => {
        const dispatcher = new GameDispatcher();
        vi.spyOn(logger, 'error').mockImplementation(() => { });
        expect(() => dispatcher.registerGameEngine('unsafe', {})).toThrow('getStateForPlayer');
        expect(dispatcher.getGameEngine('unsafe')).toBeNull();
    });

    it('delegates the viewer and preserves the method receiver', () => {
        const dispatcher = new GameDispatcher();
        const state = { secret: 'PRIVATE', count: 3 };
        const engine = {
            getStateForPlayer(value, viewer) {
                expect(this).toBe(engine);
                expect(value).toBe(state);
                return { count: value.count, viewer };
            }
        };
        dispatcher.registerGameEngine('safe', engine);
        expect(dispatcher.getStateForPlayer('safe', state, 'alice')).toEqual({ count: 3, viewer: 'alice' });
        expect(state.secret).toBe('PRIVATE');
        expect(dispatcher.getStateForPlayer('safe', null, 'alice')).toBeNull();
    });

    it('rejects a projection removed after registration instead of returning raw state', () => {
        const dispatcher = new GameDispatcher();
        const engine = { getStateForPlayer: state => ({ count: state.count }) };
        dispatcher.registerGameEngine('safe', engine);
        engine.getStateForPlayer = undefined;
        vi.spyOn(logger, 'error').mockImplementation(() => { });
        expect(() => dispatcher.getStateForPlayer('safe', { secret: 'PRIVATE' }, 'alice')).toThrow();
    });

    it.each([null, undefined, 'raw'])('rejects invalid projection result %s', projected => {
        const dispatcher = new GameDispatcher();
        dispatcher.registerGameEngine('safe', { getStateForPlayer: () => projected });
        vi.spyOn(logger, 'error').mockImplementation(() => { });
        expect(() => dispatcher.getStateForPlayer('safe', { secret: 'PRIVATE' }, 'alice')).toThrow();
    });

    it('does not expose a projection exception in logs or the public error', () => {
        const dispatcher = new GameDispatcher();
        dispatcher.registerGameEngine('safe', { getStateForPlayer() { throw new Error('PROJECTION_SECRET'); } });
        const error = vi.spyOn(logger, 'error').mockImplementation(() => { });
        expect(() => dispatcher.getStateForPlayer('safe', { secret: 'PRIVATE' }, 'alice'))
            .toThrow('State projection failed for safe');
        expect(JSON.stringify(error.mock.calls)).not.toMatch(/PROJECTION_SECRET|PRIVATE/);
        expect(error).toHaveBeenCalledWith(expect.objectContaining({
            event: 'game_state.rejected', gameType: 'safe', reason: 'state_projection_failed',
        }));
    });

    it('rejects state requests for an unknown engine', () => {
        const dispatcher = new GameDispatcher();
        const error = vi.spyOn(logger, 'error').mockImplementation(() => { });
        const gameType = 'unknownGame';
        const state = { secret: 'ILOVEYOU' };
        const viewerId = 'chatGPT';
        expect(() => dispatcher.getStateForPlayer(gameType, state, viewerId)).toThrow(`State projection unavailable for ${gameType}`);
        expect(error).toHaveBeenCalledWith(expect.objectContaining({
            event: 'game_state.rejected', result: 'rejected',
            gameType, reason: 'unknown_game_engine'
        }));
    })
});
