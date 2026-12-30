import { expect, it } from 'vitest';
import engine from '../backend/engine.js';
import { GAME_PHASES, MARRAKECH_COLORS } from '../shared/constants.js';
import { scenarios } from './devScenarios.js';
import { replayScenario } from '../../../platform/web/src/lib/dev/engineRunner.js';
import { getScenarioModes, normalizeScenarioOptions, resolveScenarioMembers } from '../../../platform/web/src/lib/dev/devRegistry.js';

const find = id => scenarios.find(scenario => scenario.id === id);
const load = (id, count, viewerId = 'spectator', redact = false) => {
    const scenario = resolveScenarioMembers(find(id), { players: count });
    const ids = scenario.seats.map((_, index) => `player-${index}`);
    return replayScenario(engine, scenario, { ids, viewerId, redact });
};

it.each([
    ['opening', 2, 4, 2], ['ready-to-roll', 2, 4, 2], ['dice-roll-animation', 2, 4, 2],
    ['payment-phase', 2, 4, 2], ['game-over', 2, 4, 4],
    ['mid-game-bankrupt', 3, 4, 3], ['game-over-winner-bankrupt', 3, 4, 3],
    ['player-intel-2p-bankrupt', 2, 2, 2], ['player-intel-3p-bankrupt', 3, 3, 3], ['player-intel-4p-bankrupt', 4, 4, 4],
])('%s keeps its default and produces coherent selected rosters', (id, min, max, defaultCount) => {
    const scenario = find(id);
    expect(scenario.playerCount).toMatchObject({ min, max, default: defaultCount });
    expect(normalizeScenarioOptions(scenario).players).toBe(defaultCount);
    if (min === max) expect(scenario.playerCount.reason).toMatch(/regression/i);
    for (const count of new Set([min, max, defaultCount])) {
        const { finalState: state, frames } = load(id, count);
        const ids = Array.from({ length: count }, (_, index) => `player-${index}`);
        expect(state.players.map(player => player.id)).toEqual(ids);
        expect(state.players.map(player => player.name)).toEqual(scenario.seats.slice(0, count).map(seat => seat.name));
        state.players.forEach((player, index) => {
            expect(player.assignedColors).toEqual(count === 2 ? MARRAKECH_COLORS.slice(index * 2, index * 2 + 2) : [MARRAKECH_COLORS[index]]);
            expect(player.rugInventory).toHaveLength(Object.values(player.rugCountsRemaining).reduce((sum, value) => sum + value, 0));
            for (const color of player.assignedColors) expect(player.rugCountsRemaining[color]).toBe(player.rugInventory.filter(value => value === color).length);
            expect(player.rugsRemaining).toBe(player.rugInventory.length + Number(player.currentRugColor !== null));
            if (player.currentRugColor) expect(player.assignedColors).toContain(player.currentRugColor);
        });
        for (const rug of state.board.flat().filter(Boolean)) {
            expect(ids).toContain(rug.ownerId);
            expect(state.players.find(player => player.id === rug.ownerId).assignedColors).toContain(rug.color);
        }
        if (state.pendingTax) expect(ids).toContain(state.pendingTax.receiverId);
        for (const viewer of ['spectator', ...ids]) {
            const projected = load(id, count, viewer, true).frames;
            expect(projected).toHaveLength(frames.length);
            for (const frame of projected) for (const player of frame.players) expect(player).not.toHaveProperty('rugInventory');
        }
        if (state.phase === GAME_PHASES.GAME_OVER) {
            const expected = structuredClone(state);
            engine.calculateFinalScoresAndWin(expected);
            expect(state.finalScores).toEqual(expected.finalScores);
            expect(state.winner).toBe(expected.winner);
            expect(state.finalScores.map(score => score.playerId).sort()).toEqual(ids.slice().sort());
        }
    }
});

it('preserves replay phases and existing View/Animate capabilities', () => {
    for (const count of [2, 4]) {
        expect(load('opening', count).finalState.phase).toBe(GAME_PHASES.MOVE_ASSAM_TURN);
        expect(load('ready-to-roll', count).finalState.phase).toBe(GAME_PHASES.MOVE_ASSAM_ROLL);
        const roll = load('dice-roll-animation', count);
        expect(roll.frames).toHaveLength(3);
        expect(roll.finalState.phase).toBe(GAME_PHASES.PLACE_RUG);
        expect(roll.finalState.diceRollSeq).toBe(1);
    }
    for (const scenario of scenarios) expect(getScenarioModes(scenario)).toEqual(['ready-to-roll', 'dice-roll-animation'].includes(scenario.id) ? ['view', 'animate'] : ['view']);
});

it('preserves bankruptcy roles and the original final-board winner and scores', () => {
    for (const count of [3, 4]) {
        const midgame = load('mid-game-bankrupt', count).finalState;
        expect(midgame.phase).toBe(GAME_PHASES.PLACE_RUG);
        expect(midgame.players.filter(player => player.isBankrupt).map(player => player.name)).toEqual(['Bankrupt Player']);
        expect(midgame.players[0].isBankrupt).toBe(false);
        expect(midgame.players[1].isBankrupt).toBe(false);
        expect(find('mid-game-bankrupt').playerCount.reason.en).toMatch(/normal.*bankrupt/);
        const finished = load('game-over-winner-bankrupt', count).finalState;
        expect(finished.winner).toBe('You · Winner');
        expect(finished.finalScores.find(score => score.isBankrupt)).toMatchObject({ rank: null, points: 0, isWinner: false });
    }
    expect(load('game-over').finalState.finalScores.map(score => [score.name, score.points])).toEqual([
        ['Amina (You)', 39], ['Dario', 37], ['Basil', 34], ['Celine', 32],
    ]);
    for (const count of [2, 3, 4]) {
        const state = load(`player-intel-${count}p-bankrupt`, count).finalState;
        expect(state.phase).toBe(GAME_PHASES.PLACE_RUG);
        expect(state.players.filter(player => player.isBankrupt).map(player => player.id)).toEqual([`player-${count - 1}`]);
    }
});

it.each([2, 3, 4])('keeps the %i-player payment region and engine payment coherent', count => {
    const state = load('payment-phase', count).finalState;
    expect(state.phase).toBe(GAME_PHASES.PAY_TAX);
    expect(state.pendingTax.amount).toBe(engine.calculateTaxBFS(state.board, state.assam.r, state.assam.c));
    const receiver = state.players.find(player => player.id === state.pendingTax.receiverId);
    const before = receiver.dirhams;
    expect(engine.processAction(state, state.players[0].id, { type: 'CONFIRM_PAYMENT' })).toEqual({ success: true });
    expect(receiver.dirhams).toBe(before + 4);
    expect(state.phase).toBe(GAME_PHASES.PLACE_RUG);
});
