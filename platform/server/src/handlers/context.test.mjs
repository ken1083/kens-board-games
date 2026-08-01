import { describe, expect, it } from 'vitest';
import { createHandlerContext } from './context.js';

describe('handler context resource limits', () => {
    it('bounds reaction cooldown state to 500 identities', () => {
        const ctx = createHandlerContext({
            io: {},
            roomManager: {},
            gameDispatcher: {},
        });

        for (let i = 0; i < 500; i++) {
            expect(ctx.reactionLimiter.allow(`player-${i}`)).toBe(true);
        }
        expect(ctx.reactionLimiter.allow('player-overflow')).toBe(false);
    });
});
