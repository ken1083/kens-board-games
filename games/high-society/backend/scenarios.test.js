import { describe, expect, it } from 'vitest';
import engine from './engine.js';
import { scenarios, presets } from '../frontend/devScenarios.js';
import { replayScenario } from '../../../platform/web/src/lib/dev/engineRunner.js';
import { createRng } from '../../../shared/rng.js';
import { getRankings } from '../frontend/rankings.js';

const ids = ['A', 'B', 'C', 'D', 'E'];
const replay = id => replayScenario(engine, scenarios.find(s => s.id === id), {
    ids, viewerId: 'A', redact: false,
}).finalState;

describe('High Society scenario coverage', () => {
    it('replays score ties decided first by cash, then by highest single luxury', () => {
        const cash = replay('ended-tie-cash');
        expect(cash).toMatchObject({ phase: 'ENDED', winnerIds: ['B'] });
        const cashRanks = getRankings(engine.getStateForPlayer(cash, null));
        expect(cashRanks.slice(0, 2)).toMatchObject([
            { id: 'B', score: 1, cash: 81, highestLuxury: 1, rank: 1 },
            { id: 'A', score: 1, cash: 58, highestLuxury: 2, rank: 2 },
        ]);
        const highest = replay('ended-tie-highest-luxury');
        expect(highest).toMatchObject({ phase: 'ENDED', winnerIds: ['C'] });
        expect(getRankings(engine.getStateForPlayer(highest, null)).slice(0, 2)).toMatchObject([
            { id: 'C', score: 6, cash: 74, highestLuxury: 3, rank: 1 },
            { id: 'A', score: 6, cash: 74, highestLuxury: 2, rank: 2 },
        ]);
        expect(cashRanks.at(-1)).toMatchObject({ id: 'C', castOut: true, rank: null });
    });

    it('automatically discards from one/many luxuries and can immediately end the game', () => {
        const one = replay('faux-pas-one');
        expect(one.phase).toBe('AUCTION');
        expect(one.players[0].tableau.filter(c => c.type === 'LUXURY')).toHaveLength(0);
        expect(one.discard).toContainEqual({ status: 'lux2' });
        const many = replay('faux-pas-many');
        expect(many.players).toHaveLength(5);
        expect(many.phase).toBe('AUCTION');
        expect(many.players[0].tableau.filter(c => c.type === 'LUXURY')).toHaveLength(5);
        expect(many.players[0].tableau).toHaveLength(7);
        expect(many.discard).toContainEqual({ status: 'lux2' });
        expect(many.players[0].tableau.some(c => c.type === 'PRESTIGE')).toBe(true);
        expect(many.players[0].tableau.some(c => c.disgrace === 'SCANDALE')).toBe(true);
        const last = replay('faux-pas-last-green');
        expect(last).toMatchObject({ phase: 'ENDED', greenCount: 4 });
        expect(last.players[0].tableau.filter(c => c.type === 'LUXURY')).toHaveLength(6);
        expect(last.discard).toContainEqual({ status: 'lux1' });
    });

    it('keeps refundable bids separate from a genuinely spent empty wallet', () => {
        const state = replay('committed-empty-wallet');
        expect(state).toMatchObject({ phase: 'AUCTION', active: 0 });
        expect(state.players[0].money).toEqual([]);
        expect(state.players[0].bid).toEqual([3]);
        expect(engine.processAction(state, 'A', { type: 'PASS', payload: { actionSeq: state.actionSeq } })).toMatchObject({ success: true });
        expect(state.players[0].money).toEqual([3]);
    });
    it('crowds the same player with five face-up cards and seven bid chips without inventing hidden state', () => {
        const state = replay('crowded-tableau');
        expect(state.phase).toBe('AUCTION');
        expect(state.players[2].tableau).toHaveLength(5);
        expect(state.players[2].bid).toEqual([4, 6, 8, 10, 12, 15, 20]);
        expect(state.highBid).toBe(75);
        expect(engine.getStateForPlayer(state, null).players[2].money).toBeUndefined();
    });

    it.each([['mixed-normal', 'NORMAL'], ['mixed-reverse', 'REVERSE']])('%s covers all four tableau/bid combinations through legal actions', (id, mode) => {
        const state = replay(id);
        expect(state).toMatchObject({ phase: 'AUCTION', mode, active: 0, highBid: 18 });
        expect(state.players).toHaveLength(5);
        const combinations = state.players.map(p => `${Boolean(p.tableau.length)}/${Boolean(p.bid.length)}`);
        expect(new Set(combinations)).toEqual(new Set(['true/false', 'false/false', 'true/true', 'false/true']));
        expect(state.players[2].tableau.some(c => c.type === 'PRESTIGE')).toBe(true);
        expect(state.players[2].tableau.some(c => c.disgrace === 'PASSE')).toBe(true);
        const spectator = engine.getStateForPlayer(state, null);
        expect(spectator.players.every(p => p.money === undefined)).toBe(true);
        const result = engine.processAction(state, 'A', { type: 'BID', payload: { cards: [20], actionSeq: state.actionSeq } });
        expect(result).toMatchObject({ success: true });
        expect(state.highBid).toBe(20);
    });

    it('distinguishes automatic and deferred Faux Pas states', () => {
        expect(replay('faux-pas-lowest').players[0].tableau.map(c => c.id)).toEqual(['lux8']);
        expect(replay('faux-pas-pending').players[0].pendingFauxPas).toBe(true);
        expect(replay('faux-pas-voided').players[0].pendingFauxPas).toBe(false);
        const restored = JSON.parse(JSON.stringify(replay('faux-pas-lowest')));
        expect(engine.processAction(restored, 'A', presets.turn.minimal(
            engine.getStateForPlayer(restored, 'A'), 'A',
        ))).toMatchObject({ success: true });
        expect(restored.phase).toBe('AUCTION');
        expect(restored.players[0].tableau.map(c => c.id)).toEqual(['lux8', 'passe']);
    });

    it('covers populated five-player bids, no money, fourth green and each terminal outcome', () => {
        const five = replay('five-player-bidding');
        expect(five.players).toHaveLength(5);
        expect(five.players.every(p => p.bid.length > 0)).toBe(true);
        const tableau = replay('five-player-tableau');
        expect(tableau.players.every(p => p.tableau.length > 0 && p.bid.length > 0)).toBe(true);
        expect(tableau.highBid).toBe(12);
        expect(tableau.active).toBe(0);
        const longBids = engine.getStateForPlayer(replay('long-bid-combinations'), null);
        expect(longBids.players[0].bid).toEqual([1, 2, 3, 4, 6, 8]);
        expect(longBids.highBid).toBe(45);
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

    it('completes seeded three/five-player games without losing money', () => {
        for (const count of [3, 5]) for (let seed = 1; seed <= 30; seed++) {
            const state = engine.initializeGame(ids.slice(0, count).map(playerId => ({ playerId, name: playerId })), {}, { rng: createRng(seed) });
            for (let steps = 0; state.phase !== 'ENDED'; steps++) {
                expect(steps).toBeLessThan(100);
                const player = state.players[state.active];
                const view = engine.getStateForPlayer(state, player.id);
                expect(view.currentPlayerIndex).toBe(state.active);
                const action = state.phase === 'AUCTION' && state.mode === 'NORMAL'
                    && state.highBid === 0 && player.money.length
                    ? { type: 'BID', payload: { cards: [player.money[0]], actionSeq: state.actionSeq } }
                    : presets.turn.minimal(view, player.id);
                expect(engine.processAction(state, player.id, action)).toMatchObject({ success: true });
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
