import { describe, expect, it } from 'vitest';
import engine from './engine.js';
import { scenarios, presets } from '../frontend/devScenarios.js';
import { replayScenario } from '../../../platform/web/src/lib/dev/engineRunner.js';
import { createRng } from '../../../shared/rng.js';

const ids = ['A', 'B', 'C', 'D', 'E'];
const replay = id => replayScenario(engine, scenarios.find(s => s.id === id), {
    ids, viewerId: 'A', redact: false,
}).finalState;

describe('High Society scenario coverage', () => {
    it('distinguishes automatic, pending choice, chosen and deferred Faux Pas states', () => {
        expect(replay('faux-pas-lowest').players[0].tableau.map(c => c.id)).toEqual(['lux8']);
        const choosing = replay('faux-pas-choose');
        expect(choosing.phase).toBe('DISCARD_LUXURY');
        expect(choosing.current.id).toBe('fauxpas');
        expect(replay('faux-pas-chosen').players[0].tableau.map(c => c.id)).toEqual(['lux2']);
        expect(replay('faux-pas-pending').players[0].pendingFauxPas).toBe(true);
        expect(replay('faux-pas-voided').players[0].pendingFauxPas).toBe(false);
        const restored = JSON.parse(JSON.stringify(choosing));
        expect(engine.processAction(restored, 'A', presets.turn.minimal(
            engine.getStateForPlayer(restored, 'A'), 'A',
        ))).toEqual({ success: true });
        expect(restored.phase).toBe('AUCTION');
        expect(restored.players[0].tableau.map(c => c.id)).toEqual(['lux8']);
    });

    it('covers populated five-player bids, no money, fourth green and each terminal outcome', () => {
        const five = replay('five-player-bidding');
        expect(five.players).toHaveLength(5);
        expect(five.players.every(p => p.bid.length > 0)).toBe(true);
        expect(replay('empty-wallet').players[0].money).toEqual([]);
        expect(replay('three-green').greenCount).toBe(3);
        expect(replay('ended-winner').winnerIds).toEqual(['A']);
        expect(replay('ended-poorest-tie').players.filter(p => p.castOut).map(p => p.id)).toEqual(['B', 'C']);
        expect(replay('ended-tied-winners').winnerIds).toEqual(['B', 'C']);
        const all = replay('ended-all-cast-out');
        expect(all).toMatchObject({ phase: 'ENDED', allCastOut: true, winnerIds: [], greenCount: 4 });
        expect(presets.turn.minimal(engine.getStateForPlayer(all, 'A'), 'A')).toBeNull();
        expect(engine.getStateForPlayer(five, null).players.every(p => p.money === undefined)).toBe(true);
        expect(engine.getStateForPlayer(all, null).players.every(p => Array.isArray(p.money))).toBe(true);
    });

    it.each(['LOWEST', 'CHOOSE'])('%s completes seeded three/five-player games without losing money', fauxPasDiscard => {
        for (const count of [3, 5]) for (let seed = 1; seed <= 30; seed++) {
            const state = engine.initializeGame(ids.slice(0, count).map(playerId => ({ playerId, name: playerId })), {
                settings: { 'high-society': { fauxPasDiscard } },
            }, { rng: createRng(seed) });
            for (let steps = 0; state.phase !== 'ENDED'; steps++) {
                expect(steps).toBeLessThan(100);
                const player = state.players[state.active];
                const view = engine.getStateForPlayer(state, player.id);
                expect(view.currentPlayerIndex).toBe(state.active);
                const action = state.phase === 'AUCTION' && state.mode === 'NORMAL'
                    && state.highBid === 0 && player.money.length
                    ? { type: 'BID', payload: { cards: [player.money[0]], actionSeq: state.actionSeq } }
                    : presets.turn.minimal(view, player.id);
                expect(engine.processAction(state, player.id, action)).toEqual({ success: true });
                for (const p of state.players) {
                    const spent = state.discard.filter(c => c.owner === p.seatIndex).map(c => c.v);
                    const money = [...p.money, ...p.bid, ...spent];
                    expect(money.reduce((sum, v) => sum + v, 0)).toBe(106);
                    expect(new Set(money).size).toBe(11);
                }
            }
            expect(state.greenCount).toBe(4);
        }
    });
});
