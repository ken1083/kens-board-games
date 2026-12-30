import { expect, it } from 'vitest';
import engine from '../backend/engine.js';
import { scenarios } from './devScenarios.js';
import { getRankings } from './rankings.js';
import { replayScenario } from '../../../platform/web/src/lib/dev/engineRunner.js';
import { getScenarioModes, normalizeScenarioOptions, resolveScenarioMembers, validateScenario } from '../../../platform/web/src/lib/dev/devRegistry.js';

const variable = ['opening', 'normal-win', 'committed-bid', 'long-bid-combinations', 'passed-waiting', 'reverse-faux-pas', 'reverse-passe', 'reverse-scandale'];
const find = id => scenarios.find(s => s.id === id);
const load = (scenario, count, viewerId, redact) => {
    const selected = resolveScenarioMembers(scenario, { players: count });
    const ids = selected.seats.map((_, i) => `player-${i}`);
    return replayScenario(engine, selected, { ids, viewerId, redact });
};

it.each(variable)('%s supports three to five players with the original default', id => {
    const scenario = find(id);
    expect(scenario.playerCount).toMatchObject({ min: 3, max: 5, default: 3 });
    expect(normalizeScenarioOptions(scenario).players).toBe(3);
    for (const count of [3, 4, 5]) {
        const state = load(scenario, count, 'player-0', false).finalState;
        expect(state.players).toHaveLength(count);
        expect(state.phase).toBe('AUCTION');
        if (id === 'normal-win') expect(state.players[0].tableau.map(c => c.id)).toContain('lux8');
        if (id === 'passed-waiting') expect(state.passed).toContain(0);
    }
});

it('replays every supported roster through raw, participant and spectator projections', () => {
    for (const scenario of scenarios) {
        expect(validateScenario(scenario)).toEqual({ valid: true });
        const { min, max, default: defaultCount } = scenario.playerCount;
        if (min === max) expect(scenario.playerCount.reason).toBeTruthy();
        for (const count of new Set([min, max, defaultCount])) {
            const raw = load(scenario, count, 'player-0', false);
            expect(raw.finalState.players).toHaveLength(count);
            for (const viewer of [...raw.finalState.players.map(p => p.id), 'spectator']) {
                const projected = load(scenario, count, viewer, true);
                expect(projected.frames).toHaveLength(raw.frames.length);
                projected.frames.forEach((frame, frameIndex) => {
                    expect(frame.players).toHaveLength(count);
                    frame.players.forEach((player, index) => {
                        const visible = frame.phase === 'ENDED' || player.id === viewer;
                        expect(player.money).toEqual(visible ? raw.frames[frameIndex].players[index].money : undefined);
                    });
                });
                if (projected.finalState.phase === 'ENDED') {
                    expect(getRankings(projected.finalState)).toHaveLength(count);
                    expect(getRankings(projected.finalState).map(row => row.id).sort()).toEqual(raw.finalState.players.map(p => p.id).sort());
                }
            }
        }
    }
});

it('preserves opening modes', () => {
    expect(getScenarioModes(find('opening'))).toEqual(['view', 'live']);
    expect(getScenarioModes(find('reverse-scandale'))).toEqual(['view']);
});

it.each([3, 4, 5])('preserves the bid and waiting examples with %i players', count => {
    const committed = load(find('committed-bid'), count, 'player-0', false).finalState;
    expect(committed.players.slice(0, 3).map(p => p.bid)).toEqual([[1, 2], [4], [6]]);
    const reverse = load(find('reverse-passe'), count, 'player-0', false).finalState;
    expect(reverse.mode).toBe('REVERSE');
    expect(reverse.players.slice(0, 3).map(p => p.bid)).toEqual([[4], [6], [8]]);
    const waiting = load(find('passed-waiting'), count, 'player-0', false).finalState;
    expect(waiting.players[0].bid).toEqual([]);
    expect(waiting.players[0].money).toContain(8);
    expect(waiting.passed).toContain(0);
    for (const id of ['opening', 'committed-bid', 'reverse-faux-pas']) {
        for (let seat = 1; seat < count; seat++) expect(find(id).bots[seat].onMyTurn).toBe('minimal');
    }
});
