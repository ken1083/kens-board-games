import { expect, test } from 'vitest';
import engine from '../backend/engine.js';
import { scenarios } from './devScenarios.js';
import { getScenarioModes } from '../../../platform/web/src/lib/dev/devRegistry.js';

test.each(['mud-claim-blocked', 'mud-claim-valid', 'morale-claim-proof'])('%s supports Live with seventy unique conserved cards and one Mud flag', id => {
    const scenario = scenarios.find(item => item.id === id);
    expect(scenario).toBeDefined();
    expect(getScenarioModes(scenario)).toContain('live');
    const state = scenario.seed.state({ ids: ['A', 'B'] });
    const cards = [...state.troopDeck, ...state.tacticsDeck, ...state.discardPile,
        ...Object.values(state.players).flatMap(player => player.hand),
        ...state.flags.flatMap(flag => Object.values(flag.cards).flat())];
    expect(cards).toHaveLength(70);
    expect(new Set(cards.map(card => card.id)).size).toBe(70);
    expect(state.flags.filter(flag => flag.environment === 'MUD')).toHaveLength(1);
});

test('Mud claim lab rejects flush 23 but accepts flush 26 against possible flush 25', () => {
    const state = scenarios.find(item => item.id === 'mud-claim-blocked').seed.state({ ids: ['A', 'B'] });
    expect(engine.processAction(state, 'A', { type: 'CLAIM_FLAG', payload: { flagIndex: 0 } }).success).toBe(true);
    expect(state.flags[0].claimedBy).toBeNull();
    expect(state.players.A.claimChances).toBe(2);
    const valid = scenarios.find(item => item.id === 'mud-claim-valid').seed.state({ ids: ['A', 'B'] });
    expect(engine.processAction(valid, 'A', { type: 'CLAIM_FLAG', payload: { flagIndex: 0 } }).success).toBe(true);
    expect(valid.players.A.claimChances).toBe(3);
});

test('a successful claim records the claimant as flag owner', () => {
    const state = scenarios.find(item => item.id === 'mud-claim-valid').seed.state({ ids: ['A', 'B'] });
    const result = engine.processAction(state, 'A', { type: 'CLAIM_FLAG', payload: { flagIndex: 0 } });
    expect(result.success).toBe(true);
    expect(state.flags[0].claimedBy).toBe('A');
});

test('morale proof lab shows Alexander as Black 5 even though the real Black 5 is publicly discarded', () => {
    const scenario = scenarios.find(item => item.id === 'morale-claim-proof');
    expect(scenario).toBeDefined();
    const state = scenario.seed.state({ ids: ['A', 'B'] });
    expect(state.discardPile.some(card => card.id === 'Black_5')).toBe(true);
    expect(state.flags[0].cards.B[0].id).toBe('ALEXANDER');
    const result = engine.processAction(state, 'A', { type: 'CLAIM_FLAG', payload: { flagIndex: 0 } });
    expect(result.success).toBe(true);
    expect(state.flags[0].claimedBy).toBeNull();
    expect(state.players.A.claimChances).toBe(2);
    expect(state.message).toContain('Black 5（ALEXANDER）');
});
