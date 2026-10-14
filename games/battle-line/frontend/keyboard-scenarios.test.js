import { expect, test } from 'vitest';
import engine from '../backend/engine.js';
import { scenarios } from './devScenarios.js';

test.each([
    ['keyboard-classic', { type: 'PLAY_CARD', payload: { cardIndex: 0, flagIndex: 8 } }],
    ['keyboard-claiming', { type: 'CLAIM_FLAG', payload: { flagIndex: 0 } }],
    ['keyboard-discard', { type: 'DISCARD_CARD', payload: { cardIndex: 0 } }],
    ['keyboard-redeploy', { type: 'RESOLVE_GUILE', payload: { flagIndex: 1, cardIndex: 0 } }],
    ['keyboard-deserter', { type: 'RESOLVE_GUILE', payload: { flagIndex: 1, cardIndex: 0 } }],
    ['keyboard-traitor', { type: 'RESOLVE_GUILE', payload: { flagIndex: 1, cardIndex: 0 } }],
    ['keyboard-scout-drawing', { type: 'RESOLVE_GUILE', payload: { drawSet: { troop: 2, tactics: 1 } } }],
])('%s provides an engine-accepted keyboard step with conserved cards', (id, action) => {
    const scenario = scenarios.find(item => item.id === id);
    expect(Boolean(scenario)).toBe(true);
    const state = scenario.seed.state({ ids: ['A', 'B'] });
    const cards = [...state.troopDeck, ...state.tacticsDeck, ...state.discardPile,
        ...Object.values(state.players).flatMap(player => player.hand),
        ...state.flags.flatMap(flag => Object.values(flag.cards).flat())];
    expect(cards.length).toBe(state.mode === 'CLASSIC' ? 60 : 70);
    expect(new Set(cards.map(card => card.id)).size).toBe(cards.length);
    expect(engine.processAction(state, 'A', action)).toEqual({ success: true });
});
