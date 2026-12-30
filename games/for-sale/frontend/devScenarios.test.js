import { describe, expect, it } from 'vitest';
import engine from '../backend/engine.js';
import { ACTIONS, INITIAL_BILLS, PHASES, REMOVED_CARD_COUNTS } from '../shared/constants.js';
import { replayScenario } from '../../../platform/web/src/lib/dev/engineRunner.js';
import { scenarios } from './devScenarios.js';

const variable = ['members', 'opening-bid', 'full-hand', 'manual-pass', 'resolution-motion', 'buying-turn', 'selling-partial', 'game-over'];
const run = (scenario, count, viewerId = 'p0', redact = false, seed) => {
    const ids = Array.from({ length: count }, (_, index) => `p${index}`);
    return replayScenario(engine, { ...scenario, seats: scenario.seats.slice(0, count) }, { ids, viewerId, redact, seed }).finalState;
};

describe('For Sale scenario rosters', () => {
    it.each(variable)('%s supports the default and both endpoints', id => {
        const scenario = scenarios.find(item => item.id === id);
        expect(scenario.playerCount).toMatchObject({ min: 3, max: 6 });
        if (id === 'game-over') expect(scenario.description.en).toContain('additional players have no checks');
        for (const count of new Set([3, scenario.playerCount.default, 6])) {
            const raw = run(scenario, count);
            expect(raw.players).toHaveLength(count);
            expect(raw.players.map(player => player.id)).toEqual(Array.from({ length: count }, (_, i) => `p${i}`));
            const spectator = run(scenario, count, 'spectator', true);
            const participant = run(scenario, count, 'p0', true);
            if (raw.phase !== PHASES.GAME_OVER) {
                expect(spectator.players[0].properties).toBeUndefined();
                expect(participant.players[0].properties).toEqual(raw.players[0].properties);
                expect(participant.players[1].properties).toBeUndefined();
            } else {
                expect(raw.finalScores).toHaveLength(count);
                expect(raw.winnerIds.every(winner => raw.players.some(player => player.id === winner))).toBe(true);
                expect(raw.finalScores.map(row => row.total)).toEqual(raw.finalScores.map(row => row.total).sort((a, b) => b - a));
            }
            for (const entry of raw.lastSale ?? []) expect(raw.players.some(player => player.id === entry.playerId)).toBe(true);
            if (id === 'buying-turn') expect(engine.processAction(structuredClone(raw), 'p0', { type: ACTIONS.BID, payload: { amount: 6 } }).success).toBe(true);
            if (id === 'selling-partial') expect(engine.processAction(structuredClone(raw), 'p0', { type: ACTIONS.PLAY_PROPERTY, payload: { property: 3 } }).success).toBe(true);
        }
    });

    it.each(['members-many', '4-player-buying', '5-player-buying', '6-player-buying', 'six-player-selling'])('%s retains its fixed layout roster', id => {
        const scenario = scenarios.find(item => item.id === id);
        const count = scenario.playerCount.default;
        expect(scenario.playerCount).toMatchObject({ min: count, max: count });
        const state = run(scenario, count);
        expect(state.players).toHaveLength(count);
        expect(state.phase).toBe(id === 'six-player-selling' ? PHASES.SELLING : PHASES.BUYING);
        if (id === 'members-many') expect(count + scenario.observers.length).toBe(20);
        if (id === 'six-player-selling') expect(state.players.every(player => player.properties.length === 5)).toBe(true);
    });

    it.each(['opening-bid', 'full-hand', 'manual-pass', 'resolution-motion'])('%s replays legal, conserved games', id => {
        const scenario = scenarios.find(item => item.id === id);
        for (const [count, seed] of [3, 4, 5, 6].flatMap(count => [1, 7, 8].map(seed => [count, seed]))) {
            const state = run(scenario, count, 'p0', false, seed);
            const total = 30 - REMOVED_CARD_COUNTS[count];
            const properties = state.propertyDeck.length + state.propertiesInPlay.length + state.players.reduce((sum, player) => sum + player.properties.length + Number(player.playedProperty !== null), 0) + (state.lastSale?.length ?? 0);
            expect(properties).toBe(total);
            expect(state.checkDeck.length + state.checksInPlay.length + state.players.reduce((sum, player) => sum + player.checks.length, 0)).toBe(total);
            if (id === 'full-hand') {
                expect(state.phase).toBe(PHASES.SELLING);
                expect(state.players.every(player => player.properties.length === total / count)).toBe(true);
                expect(engine.processAction(structuredClone(state), 'p0', { type: ACTIONS.PLAY_PROPERTY, payload: { property: state.players[0].properties[0] } }).success).toBe(true);
            }
            if (id === 'manual-pass') {
                expect(state.players[0].bills).toBe(0);
                expect(state.currentPlayerIndex).toBe(0);
            }
            if (id === 'opening-bid') {
                expect(state.phase).toBe(PHASES.BUYING);
                expect(state.currentPlayerIndex).toBe(0);
                expect(state.players[0].bills).toBe(INITIAL_BILLS[count]);
            }
            if (id === 'resolution-motion') {
                expect(state.phase).toBe(PHASES.SELLING);
                expect(state.lastSale).toHaveLength(count);
                expect(state.players.every(player => player.properties.length === total / count - 1)).toBe(true);
            }
        }
    });
});
