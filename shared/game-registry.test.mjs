// All registered IDs match their game directories; legacy names are input aliases only.
import { describe, it, expect } from 'vitest';
import { GAME_REGISTRY, getGameRegistry } from './game-registry.js';

const dirFromEnginePath = (p) => {
    const m = /^\.\.\/games\/([^/]+)\/backend\/engine\.js$/.exec(p);
    return m ? m[1] : null;
};

describe('game-registry naming convention', () => {
    it('registers For Sale with matching frontend and backend paths', () => {
        const game = GAME_REGISTRY.find(candidate => candidate.id === 'for-sale');
        expect(game?.enabled).toBe(true);
        expect(game?.backend.enginePath).toBe('../games/for-sale/backend/engine.js');
        expect(game?.frontend.componentPath).toBeTypeOf('function');
    });

    it('every entry has a well-formed enginePath under games/<dir>/backend/', () => {
        for (const g of GAME_REGISTRY) {
            expect(dirFromEnginePath(g.backend.enginePath), `enginePath of ${g.id}`).toBeTruthy();
        }
    });

    it('every registered id uses lowercase kebab-case and matches its directory', () => {
        for (const g of GAME_REGISTRY) {
            expect(g.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
            expect(g.id).toBe(dirFromEnginePath(g.backend.enginePath));
        }
    });

    it.each([
        ['treasure_hunt', 'treasure-hunt'],
        ['battle_line', 'battle-line'],
    ])('resolves legacy input %s to the canonical game %s', (legacy, canonical) => {
        expect(getGameRegistry(legacy)?.id).toBe(canonical);
        expect(getGameRegistry(legacy)).toBe(getGameRegistry(canonical));
    });

    it('does not turn arbitrary underscore names into registered games', () => {
        expect(getGameRegistry('no_thanks')).toBeUndefined();
        expect(getGameRegistry('constructor')).toBeUndefined();
    });

});
