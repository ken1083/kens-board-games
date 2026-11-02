import { expect, it } from 'vitest';
import engine from '../backend/engine.js';
import { scenarios } from './devScenarios.js';
import { replayScenario } from '../../../platform/web/src/lib/dev/engineRunner.js';
import { getScenarioModes, normalizeScenarioOptions, resolveScenarioMembers } from '../../../platform/web/src/lib/dev/devRegistry.js';

const ordinaryIds = ['opening', 'partial-setup', 'playing', 'moving'];
const find = id => scenarios.find(scenario => scenario.id === id);
const load = (id, players, viewerId = 'player-0', redact = false) => {
    const scenario = resolveScenarioMembers(find(id), { players });
    const ids = scenario.seats.map((_, index) => `player-${index}`);
    return replayScenario(engine, scenario, { ids, viewerId, redact });
};

it.each(ordinaryIds)('%s preserves two default seats and supports both roster limits', id => {
    const scenario = find(id);
    expect(normalizeScenarioOptions(scenario).players).toBe(2);
    expect(normalizeScenarioOptions(scenario, { players: 'bad' }).players).toBe(2);
    expect(normalizeScenarioOptions(scenario, { players: 1 }).players).toBe(2);
    expect(normalizeScenarioOptions(scenario, { players: 4 }).players).toBe(3);
    expect(load(id).finalState.players.map(player => player.name)).toEqual(['You', 'Mira']);
    for (const count of [2, 3]) {
        const state = load(id, count).finalState;
        expect(state.players.map(player => player.id)).toEqual(['player-0', 'player-1', 'player-2'].slice(0, count));
        expect(state.players.map(player => player.name)).toEqual(['You', 'Mira', 'Theo'].slice(0, count));
        expect(Object.keys(state.playerConfigCount).every(playerId => state.players.some(player => player.id === playerId))).toBe(true);
    }
});

it.each([2, 3])('%i-player fixtures reach their intended setup and action phases', count => {
    expect(load('opening', count).frames).toHaveLength(1);
    const partial = load('partial-setup', count).finalState;
    expect(partial.phase).toBe('SETUP_POSITIONS');
    expect(partial.playerConfigCount).toEqual({ 'player-0': 2 });
    expect(partial.players[1]).toMatchObject({ startPos: { r: 9, c: 5 }, targetPos: { r: 9, c: 9 } });
    expect(partial.players.filter(player => player.currentPos !== null)).toHaveLength(1);
    for (const [id, phase] of [['playing', 'PLACE_X'], ['moving', 'MOVE']]) {
        const state = load(id, count).finalState;
        expect(state.phase).toBe(phase);
        expect(state.turnIndex).toBe(0);
        expect(Object.values(state.playerConfigCount)).toEqual(Array(count).fill(2));
        for (const player of state.players) {
            expect(player.currentPos).toEqual(player.startPos);
            expect(player.targetPos).not.toEqual(player.startPos);
            expect(engine.checkPath(state.board, player.currentPos, player.targetPos)).toBe(true);
        }
        expect(new Set(state.players.map(player => JSON.stringify(player.startPos))).size).toBe(count);
    }
    expect(load('moving', count).finalState.board[5][5]).toBe('x');
});

it.each([2, 3])('%i-player replay frames keep targets private to each configurer', count => {
    for (const id of ordinaryIds) {
        const raw = load(id, count).frames;
        for (const viewerIndex of [-1, ...Array.from({ length: count }, (_, index) => index)]) {
            const viewerId = viewerIndex < 0 ? 'spectator' : `player-${viewerIndex}`;
            const frames = load(id, count, viewerId, true).frames;
            frames.forEach((frame, frameIndex) => {
                frame.players.forEach((player, index) => {
                    if (viewerIndex >= 0 && index === (viewerIndex + 1) % count) {
                        expect(player.targetPos).toEqual(raw[frameIndex].players[index].targetPos);
                    } else {
                        expect(player.targetPos).toBeNull();
                        expect(player.targetName).toBe('?');
                        if (frame.phase === 'SETUP_POSITIONS') expect(player.currentPos).toBeNull();
                    }
                });
                expect(Object.keys(frame.setupTempSelection).every(playerId => playerId === viewerId)).toBe(true);
            });
        }
    }
});

it('keeps the exact two-player winning replay and public final reveal', () => {
    const scenario = find('game-over');
    expect(normalizeScenarioOptions(scenario, { players: 3 }).players).toBe(2);
    expect(scenario.playerCount.reason).toMatch(/two-player.*winning path/i);
    const { finalState, frames } = load('game-over');
    expect(frames).toHaveLength(23);
    expect(finalState.winner).toBe('You');
    expect(finalState.players[0]).toMatchObject({ currentPos: { r: 1, c: 1 }, targetPos: { r: 1, c: 1 } });
    expect(load('game-over', 2, 'spectator', true).finalState.players).toEqual(finalState.players);
});

it('keeps opening View-only and existing action fixtures animatable without Live', () => {
    expect(getScenarioModes(find('opening'))).toEqual(['view']);
    for (const id of ['partial-setup', 'playing', 'moving', 'game-over']) {
        expect(getScenarioModes(find(id))).toEqual(['view', 'animate']);
    }
});
