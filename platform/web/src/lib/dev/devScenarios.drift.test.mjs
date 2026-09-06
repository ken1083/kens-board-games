// Anti-drift net: replay every game's dev scenarios through the REAL engine.
// If an engine's state shape changes in a way that breaks a scenario, this fails.
// Engines + scenarios are imported explicitly (no glob) so it runs under Node vitest.
import { describe, it, expect } from 'vitest';
import { replayScenario } from './engineRunner.js';
import { validateScenario } from './devRegistry.js';

import battleLineEngine from '@games/battle-line/backend/engine.js';
import { scenarios as battleLineScenarios } from '@games/battle-line/frontend/devScenarios.js';
import catanEngine from '@games/catan/backend/engine.js';
import { scenarios as catanScenarios } from '@games/catan/frontend/devScenarios.js';
import noThanksEngine from '@games/no-thanks/backend/engine.js';
import { scenarios as noThanksScenarios } from '@games/no-thanks/frontend/devScenarios.js';
import highSocietyEngine from '@games/high-society/backend/engine.js';
import { scenarios as highSocietyScenarios } from '@games/high-society/frontend/devScenarios.js';
import forSaleEngine from '@games/for-sale/backend/engine.js';
import { scenarios as forSaleScenarios } from '@games/for-sale/frontend/devScenarios.js';
import marrakechEngine from '@games/marrakech/backend/engine.js';
import { scenarios as marrakechScenarios } from '@games/marrakech/frontend/devScenarios.js';
import treasureHuntEngine from '@games/treasure-hunt/backend/engine.js';
import { scenarios as treasureHuntScenarios } from '@games/treasure-hunt/frontend/devScenarios.js';

const GAMES = [
    { name: 'battle-line', engine: battleLineEngine, scenarios: battleLineScenarios },
    { name: 'catan', engine: catanEngine, scenarios: catanScenarios },
    { name: 'no-thanks', engine: noThanksEngine, scenarios: noThanksScenarios },
    { name: 'high-society', engine: highSocietyEngine, scenarios: highSocietyScenarios },
    { name: 'for-sale', engine: forSaleEngine, scenarios: forSaleScenarios },
    { name: 'marrakech', engine: marrakechEngine, scenarios: marrakechScenarios },
    { name: 'treasure-hunt', engine: treasureHuntEngine, scenarios: treasureHuntScenarios },
];

it('Battle Line Scout previews reach nine and eight cards through real actions', () => {
    for (const [id, count, step] of [
        ['scout-nine-cards', 9, 'RETURNING_FIRST'],
        ['scout-eight-cards', 8, 'RETURNING_SECOND'],
    ]) {
        const scenario = battleLineScenarios.find(s => s.id === id);
        expect(scenario).toBeDefined();
        const { finalState } = replayScenario(battleLineEngine, scenario, {
            ids: ['A', 'B'], viewerId: 'A', redact: false,
        });
        expect(finalState.players.A.hand).toHaveLength(count);
        expect(finalState.guileAction).toEqual({ type: 'SCOUT', step });
        while (finalState.guileAction) {
            expect(battleLineEngine.handleScoutResolution(finalState, 'A', { handIndex: 0 }))
                .toEqual({ success: true });
        }
        expect(finalState.players.A.hand).toHaveLength(7);
        expect(finalState.subPhase).toBe('CLAIMING');
    }
});

it('Battle Line dense preview covers environments, full formations and a populated discard pile', () => {
    const scenario = battleLineScenarios.find(s => s.id === 'dense-battlefield');
    expect(scenario).toBeDefined();
    const { finalState: state } = replayScenario(battleLineEngine, scenario, {
        ids: ['A', 'B'], viewerId: 'A', redact: false,
    });
    expect(state.flags[6].environment).toBe('MUD');
    expect(state.flags[6].cards.A).toHaveLength(4);
    expect(state.flags[6].cards.B).toHaveLength(4);
    expect(state.flags[0].cards.A).toHaveLength(1);
    expect(state.flags[1]).toMatchObject({ status: 'P1_CLAIMED', claimedBy: 'A' });
    expect(state.flags[2]).toMatchObject({ status: 'P2_CLAIMED', claimedBy: 'B' });
    expect(state.players.A.claimedCount).toBe(1);
    expect(state.players.B.claimedCount).toBe(1);
    expect(state.flags[1].environment).toBe('FOG');
    expect(state.flags[2].cards.A).toHaveLength(3);
    expect(state.flags[2].cards.B).toHaveLength(3);
    expect(state.flags[3].cards.A).toHaveLength(3);
    expect(state.flags[3].cards.B).toHaveLength(1);
    expect(state.discardPile).toHaveLength(18);
    const troops = [...state.troopDeck, ...state.discardPile,
        ...Object.values(state.players).flatMap(p => p.hand),
        ...state.flags.flatMap(f => Object.values(f.cards).flat())].filter(c => c.suit);
    expect(troops).toHaveLength(60);
    expect(new Set(troops.map(c => c.id)).size).toBe(60);
});

describe('dev scenarios — anti-drift', () => {
    for (const g of GAMES) {
        describe(g.name, () => {
            for (const sc of g.scenarios) {
                it(`"${sc.id}" is structurally valid`, () => {
                    expect(validateScenario(sc)).toEqual({ valid: true });
                });
                it(`"${sc.id}" runs without engine error`, () => {
                    const ids = sc.seats.map((_, i) => `p${i}`);
                    const { finalState, frames } = replayScenario(g.engine, sc, { ids, viewerId: ids[0] });
                    expect(frames.length).toBeGreaterThanOrEqual(1);
                    expect(finalState).toBeTruthy();
                });
            }
        });
    }
});
