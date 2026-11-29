import { expect, test } from 'vitest';
import engine from './engine.js';
import { scenarios } from '../frontend/devScenarios.js';

test('Scout publishes draw counts while the cards remain private', () => {
    const scenario = scenarios.find(item => item.id === 'scout-two-cards-left');
    const state = scenario.seed.state({ ids: ['A', 'B'] });
    const result = engine.processAction(state, 'A', {
        type: 'RESOLVE_GUILE', payload: { drawSet: { troop: 1, tactics: 1 } },
    });
    expect(result.chatMessages.map(entry => entry.message)).toEqual([{
        code: 'battleLine.scoutDrew', params: { name: state.players.A.name, troop: 1, tactics: 1 },
    }]);
    for (const viewer of ['B', 'spectator']) {
        expect(engine.getStateForPlayer(state, viewer).players.A.hand).toEqual(Array.from({ length: 3 }, () => ({ hidden: true })));
    }
});
