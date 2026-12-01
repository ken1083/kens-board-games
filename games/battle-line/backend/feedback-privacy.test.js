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

test('an early claim freezes the public proof without adding hidden card information', () => {
    const scenario = scenarios.find(item => item.id === 'mud-claim-valid');
    const state = scenario.seed.state({ ids: ['A', 'B'] });
    const result = engine.processAction(state, 'A', { type: 'CLAIM_FLAG', payload: { flagIndex: 0 } });
    const won = result.chatMessages.find(entry => entry.message?.code === 'battleLine.claimWon');
    const expected = structuredClone(won.message.params.other);

    expect(state.flags[0].claimProof).toEqual(expected);
    expect(expected.rank).toBe('BATTALION');
    expect(expected.sum).toBe(25);
    expect(expected.cards).toHaveLength(4);

    const discarded = state.players.B.hand.find(card => card.id === 'Black_10');
    expect(discarded).toBeDefined();
    state.players.B.hand = state.players.B.hand.filter(card => card !== discarded);
    state.discardPile.push(discarded);
    for (const viewer of ['A', 'B', 'spectator']) {
        const view = engine.getStateForPlayer(state, viewer);
        expect(view.flags[0].claimProof).toEqual(expected);
        expect(view.flags[0].cards.B.map(card => card.id)).toEqual(['Black_1']);
        const opponent = viewer === 'B' ? 'A' : 'B';
        expect(view.players[opponent].hand.every(card => card.hidden)).toBe(true);
    }
});
