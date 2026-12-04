import { expect, test } from 'vitest';
import engine from '../backend/engine.js';
import { scenarios, presets } from './devScenarios.js';
import { getFlagDetails } from './endgameResult.js';
import { getScenarioModes } from '../../../platform/web/src/lib/dev/devRegistry.js';

test.each(['empty-hand-claim', 'exhaustion-win', 'exhaustion-draw'])('%s supports Live and conserves all seventy cards', id => {
    const scenario = scenarios.find(item => item.id === id);
    const state = scenario.seed.state({ ids: ['A', 'B'] });
    expect(getScenarioModes(scenario)).toContain('live');
    const cards = [...state.troopDeck, ...state.tacticsDeck, ...state.discardPile,
        ...Object.values(state.players).flatMap(player => player.hand),
        ...state.flags.flatMap(flag => Object.values(flag.cards).flat())];
    expect(cards).toHaveLength(70);
    expect(new Set(cards.map(card => card.id)).size).toBe(70);
});

test.each([
    ['exhaustion-win', ['battleLine.exhaustedPartial', 'battleLine.won'], { winner: 'A', result: { reason: 'fiveFlags', decidingFlag: 9 } }],
    ['exhaustion-draw', ['battleLine.draw'], { winner: null, isDraw: true }],
])('%s settles after the last legal discard', (id, codes, outcome) => {
    const state = scenarios.find(item => item.id === id).seed.state({ ids: ['A', 'B'] });
    expect(engine.canPlayerPlay(state, 'A')).toBe(false);
    const result = engine.processAction(state, 'A', { type: 'DISCARD_CARD', payload: { cardIndex: 0 } });
    expect(result.success).toBe(true);
    expect(result.chatMessages.map(entry => entry.message.code)).toEqual(['battleLine.discarded', 'battleLine.exhaustion', ...codes]);
    expect(state).toMatchObject({ phase: 'FINISHED', ...outcome });
});

test('the fifth-flag fixture keeps a readable proof for its manual claim', () => {
    const { replay } = scenarios.find(item => item.id === 'endgame-fifth-flag').seed;
    const state = { players: { A: {}, B: {} } };
    replay.prepare(state);
    expect(getFlagDetails(state.flags[3], ['A', 'B'])).toMatchObject({ reason: 'proof', claimProof: { rank: 'PHALANX', sum: 21 } });
});

test('the fifth-flag replay can still win by playing the last card', () => {
    const { replay } = scenarios.find(item => item.id === 'endgame-fifth-flag').seed;
    const state = { players: { A: {}, B: {} } };
    replay.prepare(state);
    const [move] = replay.actions;
    expect(state.players.A.hand).toHaveLength(1);
    expect(engine.processAction(state, 'A', move).success).toBe(true);
    expect(state.players.A.hand).toHaveLength(0);
    expect(state.result).toEqual({ reason: 'fiveFlags', decidingFlag: 9 });
    expect(state.flags[8].claimedBy).toBe('A');
});

test('the private-notification bot responds to a user action, then leaves the empty player able to end their turn', () => {
    const state = scenarios.find(item => item.id === 'empty-hand-claim').seed.state({ ids: ['A', 'B'] });
    expect(engine.processAction(state, 'A', { type: 'END_TURN' }).success).toBe(true);
    expect(engine.processAction(state, 'B', presets.turn['empty-turn-demo'](state, 'B')).success).toBe(true);
    const result = engine.processAction(state, 'B', presets.turn['empty-turn-demo'](state, 'B'));
    expect(result.privateMessages[0].playerIds).toEqual(['A']);
    expect(state.subPhase).toBe('CLAIMING');
    expect(state.turn).toBe('A');
    expect(engine.processAction(state, 'A', { type: 'END_TURN' }).success).toBe(true);
    expect(state.subPhase).toBe('PLAYING');
    expect(state.turn).toBe('B');
    expect(presets.turn['empty-turn-demo'](state, 'B')).toBeNull();
});

test('the frozen draw fixture matches the real engine result', () => {
    const state = scenarios.find(item => item.id === 'endgame-draw').seed.state({ ids: ['A', 'B'] });
    const replayed = scenarios.find(item => item.id === 'exhaustion-draw').seed.state({ ids: ['A', 'B'] });
    engine.processAction(replayed, 'A', { type: 'DISCARD_CARD', payload: { cardIndex: 0 } });
    expect(state).toEqual(replayed);
    expect(state).toMatchObject({ phase: 'FINISHED', winner: null, isDraw: true });
    expect(state.message).toContain('本局为平局');
});
