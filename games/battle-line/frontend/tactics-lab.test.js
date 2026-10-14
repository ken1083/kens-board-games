import { expect, test } from 'vitest';
import engine from '../backend/engine.js';
import { scenarios } from './devScenarios.js';
import { getScenarioModes } from '../../../platform/web/src/lib/dev/devRegistry.js';

function seed() {
    const scenario = scenarios.find(item => item.id === 'tactics-lab');
    expect(Boolean(scenario)).toBe(true);
    return { scenario, state: scenario.seed.state({ ids: ['A', 'B'] }) };
}

test('the single live midgame fixture has all seven representative tactics and conserves cards', () => {
    const { scenario, state } = seed();
    expect(getScenarioModes(scenario)).toContain('live');
    expect(state.turn).toBe('A');
    expect(state.players.A.hand.map(card => card.id).sort()).toEqual(['ALEXANDER', 'DESERTER', 'FOG', 'MUD', 'REDEPLOY', 'SCOUT', 'TRAITOR']);
    expect(state.players.A.claimedCount).toBe(1);
    expect(state.players.B.claimedCount).toBe(1);
    const cards = [...state.troopDeck, ...state.tacticsDeck, ...state.discardPile,
        ...Object.values(state.players).flatMap(player => player.hand),
        ...state.flags.flatMap(flag => Object.values(flag.cards).flat())];
    expect(cards.length).toBe(70);
    expect(new Set(cards.map(card => card.id)).size).toBe(70);
});

test.each(['ALEXANDER', 'FOG', 'MUD', 'SCOUT', 'REDEPLOY', 'DESERTER', 'TRAITOR'])('fresh tactics-lab can play %s and finish its effect through the real engine', id => {
    const { state } = seed();
    const cardIndex = state.players.A.hand.findIndex(card => card.id === id);
    const guile = ['SCOUT', 'REDEPLOY', 'DESERTER', 'TRAITOR'].includes(id);
    expect(engine.processAction(state, 'A', { type: guile ? 'PLAY_GUILE' : 'PLAY_CARD', payload: { cardIndex, flagIndex: 5 } }).success).toBe(true);
    const resolve = payload => expect(engine.processAction(state, 'A', { type: 'RESOLVE_GUILE', payload }).success).toBe(true);
    if (id === 'SCOUT') {
        resolve({ drawSet: { troop: 2, tactics: 1 } });
        resolve({ handIndex: 0 });
        resolve({ handIndex: 0 });
    } else if (id === 'REDEPLOY') {
        resolve({ flagIndex: 1, cardIndex: 0 });
        resolve({ destinationFlagIndex: 8 });
    } else if (id === 'DESERTER') {
        resolve({ flagIndex: 1, cardIndex: 0 });
    } else if (id === 'TRAITOR') {
        resolve({ flagIndex: 1, cardIndex: 0 });
        resolve({ destinationFlagIndex: 8 });
    }
    expect(state.guileAction).toBeUndefined();
});
