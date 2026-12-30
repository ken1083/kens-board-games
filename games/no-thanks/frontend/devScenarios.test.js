import { expect, it } from 'vitest';
import engine from '../backend/engine.js';
import { GAME_PHASES } from '../shared/constants.js';
import { NO_THANKS_RECORD_CODES, readNoThanksStateRecord } from '../shared/feedback.js';
import { scenarios } from './devScenarios.js';
import { replayScenario } from '../../../platform/web/src/lib/dev/engineRunner.js';

const ids = ['A', 'B', 'C'];
const load = id => replayScenario(engine, scenarios.find(s => s.id === id), { ids, viewerId: 'A', redact: false }).finalState;
const take = state => ({ type: 'TAKE_CARD', payload: { roundId: state.roundId, actionSeq: state.actionSeq } });

it.each(['mid-runs', 'mid-runs-public', 'big-pot', 'game-over'])('%s preserves its synthetic display for every roster', id => {
    const scenario = scenarios.find(s => s.id === id);
    expect(scenario.playerCount).toMatchObject({ min: 3, max: 7, default: 3 });
    expect(scenario.description['zh-CN']).toContain('合成');
    expect(scenario.bots).toBeUndefined();
    for (const count of [3, 4, 5, 6, 7]) {
        const seatIds = Array.from({ length: count }, (_, i) => `seat-${i}`);
        const selected = { ...scenario, seats: scenario.seats.slice(0, count) };
        const state = replayScenario(engine, selected, { ids: seatIds, viewerId: seatIds[0], redact: false }).finalState;
        expect(state.players.map(p => p.id)).toEqual(seatIds);
        expect(state.players[state.currentPlayerIndex].id).toBe(seatIds[id === 'game-over' ? 2 : 0]);
        const observer = engine.getStateForPlayer(state, 'observer');
        const participant = engine.getStateForPlayer(state, seatIds[0]);
        expect(observer.deck).toBeUndefined();
        expect(observer.removedCards).toBeUndefined();
        if (id === 'game-over') {
            expect(state.phase).toBe(GAME_PHASES.GAME_OVER);
            expect(state.winnerIds).toEqual([seatIds[2]]);
            expect(state.finalScores.map(row => row.playerId).sort()).toEqual([...seatIds].sort());
            expect(state.finalScores.filter(row => seatIds.slice(0, 3).includes(row.playerId)).map(row => row.score)).toEqual([19, 25, 29]);
            expect(observer.finalScores).toEqual(state.finalScores);
            expect(observer.players.every(p => typeof p.chips === 'number')).toBe(true);
            expect(readNoThanksStateRecord(observer)).toEqual({
                code: NO_THANKS_RECORD_CODES.ended,
                params: { names: [state.players[2].name], score: 19 },
            });
        } else {
            expect(state.phase).toBe(GAME_PHASES.PLAYING);
            expect(state.message).toBeUndefined();
            expect(state.players.slice(0, 3).map(p => p.chips)).toEqual(id === 'big-pot' ? [4, 6, 2] : [5, 8, 3]);
            expect(state.players[0].cards).toEqual([7, 8, 9, 20]);
            expect(state.currentCardChips).toBe(id === 'big-pot' ? 12 : 2);
            expect(participant.players[0].chips).toBe(state.players[0].chips);
            if (id === 'mid-runs') expect(observer.players.every(p => p.chips === '?')).toBe(true);
        }
    }
});

it.each(['fresh', 'decision-guard', 'no-chips', 'bridge-runs', 'layout-many-runs', 'layout-long-hand', 'replay-motion'])('%s supports three and seven players with complete supplies', id => {
    const scenario = scenarios.find(s => s.id === id);
    expect(scenario.playerCount).toMatchObject({ min: 3, max: 7, default: 3 });
    for (const count of [3, 4, 5, 6, 7]) {
        const seatIds = Array.from({ length: count }, (_, i) => `seat-${i}`);
        const selected = { ...scenario, seats: scenario.seats.slice(0, count) };
        const state = replayScenario(engine, selected, { ids: seatIds, viewerId: seatIds[0], redact: false }).finalState;
        expect(state.players.map(p => p.id)).toEqual(seatIds);
        expect(state.phase).toBe(GAME_PHASES.PLAYING);
        expect(seatIds).toContain(state.players[state.currentPlayerIndex].id);
        const cards = [...state.deck, ...state.removedCards, ...state.players.flatMap(p => p.cards), state.currentCard];
        expect(cards.sort((a, b) => a - b)).toEqual(Array.from({ length: 33 }, (_, i) => i + 3));
        expect(state.players.reduce((sum, p) => sum + p.chips, state.currentCardChips)).toBe(count * (count === 7 ? 7 : count === 6 ? 9 : 11));
        const observer = replayScenario(engine, selected, { ids: seatIds, viewerId: 'observer' }).finalState;
        expect(observer.deck).toBeUndefined();
        expect(observer.removedCards).toBeUndefined();
        if (state.settings.hiddenTokens) expect(observer.players.every(p => p.chips === '?')).toBe(true);
        const participant = replayScenario(engine, selected, { ids: seatIds, viewerId: seatIds[0] }).finalState;
        expect(participant.players[0].chips).toBe(state.players[0].chips);
        if (state.settings.hiddenTokens) expect(participant.players[1].chips).toBe('?');
    }
});

it('decision-guard rejects the duplicated request and permits a fresh take of 14', () => {
    const state = load('decision-guard');
    expect(state.currentCard).toBe(13);
    const request = take(state);
    expect(engine.processAction(state, 'A', request).success).toBe(true);
    expect(state.currentCard).toBe(14);
    expect(engine.processAction(state, 'A', request).error).toBeTruthy();
    expect(state.players[0].cards).toEqual([13]);
    expect(engine.processAction(state, 'A', take(state)).success).toBe(true);
    expect(state.players[0].cards).toEqual([13, 14]);
});

it('no-chips cannot pass but can take', () => {
    const state = load('no-chips');
    expect(engine.processAction(state, 'A', { ...take(state), type: 'PASS_CARD' }).error).toContain('没有筹码');
    expect(engine.processAction(state, 'A', take(state)).success).toBe(true);
});

it('bridge-runs scores the merged chain and collects the pot', () => {
    const state = load('bridge-runs');
    expect(engine.getStateForPlayer(state, 'A').players[0].cardScore).toBe(28);
    expect(engine.processAction(state, 'A', take(state)).success).toBe(true);
    expect(engine.getStateForPlayer(state, 'A').players[0]).toMatchObject({ cardScore: 13, chips: 7, score: 6 });
});

it('tied-game-over exposes both winners and full results to spectators', () => {
    const state = load('tied-game-over');
    const view = engine.getStateForPlayer(state, 'spectator');
    expect(view.winnerIds).toEqual(['A', 'B']);
    expect(view.finalScores.map(row => [row.playerId, row.cardScore, row.chips, row.score]))
        .toEqual([['A', 3, 9, -6], ['B', 11, 17, -6], ['C', 19, 7, 12]]);
});

it.each(['decision-guard', 'no-chips', 'bridge-runs', 'tie-last-card', 'tied-game-over', 'layout-long-hand', 'layout-many-runs'])('%s has a complete card set and conserves all 33 chips', id => {
    const state = load(id);
    const cards = [...state.deck, ...state.removedCards, ...state.players.flatMap(p => p.cards),
        ...(state.currentCard == null ? [] : [state.currentCard])];
    expect(cards.sort((a, b) => a - b)).toEqual(Array.from({ length: 33 }, (_, i) => i + 3));
    expect(state.players.reduce((sum, p) => sum + p.chips, state.currentCardChips)).toBe(33);
});

it('layout-many-runs supplies eleven independent groups and a legal bridge decision', () => {
    const state = load('layout-many-runs');
    expect(state.players[0].cards).toEqual(Array.from({ length: 11 }, (_, i) => 3 + i * 2));
    expect(state.currentCard).toBe(14);
    expect(engine.processAction(state, 'A', take(state)).success).toBe(true);
    expect(engine.getStateForPlayer(state, 'A').players[0].cards).toContain(14);
});

it('layout-long-hand has a 23-card run for checking horizontal hand scrolling', () => {
    const state = load('layout-long-hand');
    expect(state.players[0].cards).toEqual(Array.from({ length: 23 }, (_, i) => i + 3));
    expect(state.currentCard).toBe(26);
    expect(state.deck).toEqual([]);
    expect(engine.getStateForPlayer(state, 'A').players[0].cardScore).toBe(3);
    expect(engine.processAction(state, 'A', take(state)).success).toBe(true);
    expect(state.phase).toBe(GAME_PHASES.GAME_OVER);
});

it.each([3, 4, 5, 6, 7])('layout-%i uses scenario identities and preserves resources and privacy', count => {
    const seatIds = Array.from({ length: count }, (_, i) => `seat-${i}`);
    const scenario = scenarios.find(s => s.id === `layout-${count}`);
    const state = replayScenario(engine, scenario, { ids: seatIds, viewerId: seatIds[0], redact: false }).finalState;
    expect(state.players.map(player => player.id)).toEqual(seatIds);
    expect(scenario.seats).toHaveLength(count);
    expect(state.players[1].cards).toEqual([3, 4, 10, 11, 18, 19, 20]);
    const cards = [...state.deck, ...state.removedCards, state.currentCard, ...state.players.flatMap(p => p.cards)];
    expect(cards.sort((a, b) => a - b)).toEqual(Array.from({ length: 33 }, (_, i) => i + 3));
    const chipsPerPlayer = count <= 5 ? 11 : count === 6 ? 9 : 7;
    expect(state.players.reduce((sum, p) => sum + p.chips, state.currentCardChips)).toBe(count * chipsPerPlayer);
    const spectator = engine.getStateForPlayer(state, 'observer');
    expect(spectator.players.every(player => player.chips === '?')).toBe(true);
    expect(spectator.deck).toBeUndefined();
    expect(spectator.removedCards).toBeUndefined();
    expect(engine.processAction(state, seatIds[0], take(state)).success).toBe(true);
    expect([...state.players[0].cards].sort((a, b) => a - b)).toEqual([13, 14, 15, 16]);
});

it('layout-7-long is a public waiting turn with real scene identities', () => {
    const seatIds = Array.from({ length: 7 }, (_, i) => `seat-${i}`);
    const state = replayScenario(engine, scenarios.find(s => s.id === 'layout-7-long'), { ids: seatIds, viewerId: seatIds[0], redact: false }).finalState;
    expect(state.players[state.currentPlayerIndex].id).toBe(seatIds[1]);
    expect(state.players[0].name.length).toBeGreaterThan(10);
    expect(engine.getStateForPlayer(state, 'observer').players.every(player => typeof player.chips === 'number')).toBe(true);
});
