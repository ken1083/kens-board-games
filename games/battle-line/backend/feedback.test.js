import { expect, test } from 'vitest';
import engine from './engine.js';
import { scenarios } from '../frontend/devScenarios.js';

function scenario(id) {
    return scenarios.find(item => item.id === id).seed.state({ ids: ['A', 'B'] });
}

test('moves emit a public card record and rejects carry a stable error code', () => {
    const state = scenario('keyboard-classic');
    const card = state.players.A.hand[0];
    const play = { type: 'PLAY_CARD', payload: { cardIndex: 0, flagIndex: 8 } };
    expect(engine.processAction(state, 'B', play)).toMatchObject({ code: 'battle_line_not_your_turn' });
    expect(engine.processAction(state, 'A', play)).toMatchObject({
        chatMessages: [{ message: { code: 'battleLine.deployed', params: {
            name: state.players.A.name, lane: 9, card: { suit: card.suit, value: card.value },
        } } }],
    });
});
