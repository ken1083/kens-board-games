import { describe, expect, it } from 'vitest';
import engine from './engine.js';
import { FLAG_STATUS, TACTICS_CARDS } from '../shared/constants.js';
import { getAllCards } from '../shared/validators.js';

function ending(mode = 'TACTICS', outcome = 'A', environment = 'NONE') {
    const troops = getAllCards();
    const take = (suit, values) => values.map(value => troops.splice(
        troops.findIndex(card => card.suit === suit && card.value === value), 1)[0]);
    const size = environment === 'MUD' ? 4 : 3;
    const full = Array.from({ length: size }, (_, i) => i + 3);
    const partial = Array.from({ length: size - 1 }, (_, i) => i + 1);
    const last = {
        status: FLAG_STATUS.UNCLAIMED, claimedBy: null, environment,
        completedOrder: outcome === 'draw' ? [] : [outcome],
        cards: {
            A: take('Black', outcome === 'A' ? full : partial),
            B: take('Green', outcome === 'B' ? full : partial),
        },
    };
    const owners = ['A', 'B', 'B', 'A', 'B', 'A', 'A', 'B'];
    return {
        mode, phase: 'PLAYING', subPhase: 'CLAIMING', turn: 'A', winner: null,
        troopDeck: [], tacticsDeck: [],
        players: Object.fromEntries(['A', 'B'].map(id => [id, {
            id, name: id, hand: [], claimedCount: 4, claimChances: 0,
            tacticsPlayed: 0, usedLeader: false,
        }])),
        flags: [...owners.map(owner => ({
            status: owner === 'A' ? FLAG_STATUS.P1_CLAIMED : FLAG_STATUS.P2_CLAIMED,
            claimedBy: owner, environment: 'NONE', completedOrder: ['A', 'B'],
            cards: { A: troops.splice(0, 3), B: troops.splice(0, 3) },
        })), last],
        discardPile: [...troops, ...(mode === 'TACTICS' ? Object.values(TACTICS_CARDS) : [])],
        message: '等待结束回合。',
    };
}

describe('empty hands and exhausted decks — shared by every mode', () => {
    it.each(['CLASSIC', 'TACTICS'])('%s skips an empty player to claiming with a private notification', mode => {
        const state = ending(mode, 'draw');
        state.turn = 'B';
        state.players.B.hand.push(state.discardPile.splice(0, 1)[0]);
        const result = engine.processAction(state, 'B', { type: 'END_TURN' });
        expect(state).toMatchObject({ phase: 'PLAYING', subPhase: 'CLAIMING', turn: 'A' });
        expect(result.privateMessages).toEqual([{
            playerIds: ['A'], text: 'A 手牌已空且牌库也已空，因此进入申领阶段。',
            message: { code: 'battleLine.emptyHand', params: {} },
        }]);
        for (const viewer of ['A', 'B', null]) {
            expect(JSON.stringify(engine.getStateForPlayer(state, viewer))).not.toContain('手牌已空且牌库也已空');
        }
        expect(result.chatMessages.map(entry => entry.message.code)).toEqual(['battleLine.turnStarted']);
    });

    for (const mode of ['CLASSIC', 'TACTICS']) {
        for (const outcome of ['A', 'B', 'draw']) {
            it(`${mode} settles exhaustion with ${outcome} at the unclaimed flag`, () => {
                const state = ending(mode, outcome);
                const lockedFlags = structuredClone(state.flags.slice(0, 8));
                const result = engine.processAction(state, 'A', { type: 'END_TURN' });
                expect(result.success).toBe(true);
                expect(result.privateMessages).toBeUndefined();
                expect(result.chatMessages.map(entry => entry.message.code)).toEqual(outcome === 'draw'
                    ? ['battleLine.exhaustion', 'battleLine.draw']
                    : ['battleLine.exhaustion', 'battleLine.exhaustedPartial', 'battleLine.won']);
                expect(state.flags.slice(0, 8)).toEqual(lockedFlags);
                // Settlement is certain, so it ignores the exhausted claim attempts.
                expect(state.players.A.claimChances).toBe(0);
                expect(state.players.B.claimChances).toBe(0);
                if (outcome === 'draw') {
                    expect(state).toMatchObject({ phase: 'FINISHED', winner: null, isDraw: true, result: { reason: 'draw' } });
                    expect(state.flags[8].claimedBy).toBeNull();
                } else {
                    expect(state).toMatchObject({ phase: 'FINISHED', winner: outcome, result: { reason: 'fiveFlags', decidingFlag: 9 } });
                    expect(state.flags[8]).toMatchObject({ claimedBy: outcome, claimMethod: 'exhaustion' });
                    expect(result.chatMessages[1].message.params).toMatchObject({ lane: 9, full: 3, partial: 2 });
                }
                const before = structuredClone(state);
                expect(engine.processAction(state, state.turn, { type: 'END_TURN' }).error).toBeTruthy();
                expect(state).toEqual(before);
            });
        }
    }

    it('awards the full Mud flag right after the final discard', () => {
        const state = ending('TACTICS', 'A', 'MUD');
        state.players.A.hand.push(state.discardPile.splice(0, 1)[0]);
        state.subPhase = 'PLAYING';
        const result = engine.processAction(state, 'A', { type: 'DISCARD_CARD', payload: { cardIndex: 0 } });
        expect(result.success).toBe(true);
        expect(state).toMatchObject({ phase: 'FINISHED', winner: 'A', result: { reason: 'fiveFlags', decidingFlag: 9 } });
        expect(result.chatMessages.map(entry => entry.message.code)).toEqual([
            'battleLine.discarded', 'battleLine.exhaustion', 'battleLine.exhaustedPartial', 'battleLine.won',
        ]);
        expect(result.chatMessages[2].message.params).toMatchObject({ full: 4, partial: 3 });
    });

    it.each([['A', 3, 8], ['B', 9, 2]])('lets current player %s settle first when both sides could reach three adjacent flags',
        (current, decidingFlag, otherIndex) => {
            const state = ending('TACTICS', 'draw');
            const cards = state.flags.flatMap(flag => [...flag.cards.A, ...flag.cards.B]);
            const lane = (owner, a, b) => ({
                status: { A: FLAG_STATUS.P1_CLAIMED, B: FLAG_STATUS.P2_CLAIMED }[owner] ?? FLAG_STATUS.UNCLAIMED,
                claimedBy: owner, environment: 'NONE', completedOrder: [],
                cards: { A: cards.splice(0, a), B: cards.splice(0, b) },
            });
            // Settling flag 3 completes A's 1-2-3; settling flag 9 completes B's 7-8-9. Nobody is near five flags.
            state.flags = [lane('A', 3, 3), lane('A', 3, 3), lane(null, 3, 2), lane(null, 2, 2), lane('A', 3, 3),
                lane(null, 1, 1), lane('B', 3, 3), lane('B', 3, 3), lane(null, 2, 3)];
            state.players.A.claimedCount = 3;
            state.players.B.claimedCount = 2;
            // The other player ends the turn, so the turn passes to `current` as the cards run out.
            state.turn = current === 'A' ? 'B' : 'A';
            const result = engine.processAction(state, state.turn, { type: 'END_TURN' });
            expect(state.turn).toBe(current);
            expect(state).toMatchObject({ phase: 'FINISHED', winner: current, result: { reason: 'threeAdjacent', decidingFlag } });
            expect(state.flags[otherIndex].claimedBy).toBeNull();
            expect(result.chatMessages.map(entry => entry.message.code)).toEqual([
                'battleLine.exhaustion', 'battleLine.exhaustedPartial', 'battleLine.won',
            ]);
        });

    it('leaves two full formations to normal auto-claiming instead of settling them', () => {
        const state = ending('TACTICS', 'A', 'FOG');
        state.flags[8].cards.B = [3, 4, 5].map(value => ({ id: `Green_${value}`, suit: 'Green', value }));
        state.flags[8].completedOrder = ['B', 'A'];
        engine.processAction(state, 'A', { type: 'END_TURN' });
        expect(state.isDraw).toBe(true);
        expect(state.flags[8].claimedBy).toBeNull();
    });

    it('does not settle while a player or a deck still has cards', () => {
        for (const location of ['hand', 'troopDeck', 'tacticsDeck']) {
            const state = ending();
            const card = state.discardPile.splice(0, 1)[0];
            if (location === 'hand') state.players.B.hand.push(card);
            else state[location].push(card);
            const result = engine.processAction(state, 'A', { type: 'END_TURN' });
            expect(result.success).toBe(true);
            expect(state.phase).toBe('PLAYING');
            expect(result.chatMessages.map(entry => entry.message.code)).toEqual(['battleLine.turnStarted']);
        }
    });

    it('finishes the pending guile effect before checking exhausted hands', () => {
        const state = ending('TACTICS', 'A');
        state.subPhase = 'RESOLVING_GUILE';
        state.guileAction = { type: 'REDEPLOY', step: 'SELECT_SOURCE' };
        const selected = engine.processAction(state, 'A', {
            type: 'RESOLVE_GUILE', payload: { flagIndex: 8, cardIndex: 0 },
        });
        expect(selected).toEqual({ success: true });
        expect(state.phase).toBe('PLAYING');
        expect(state.guileAction.step).toBe('SELECT_DESTINATION');
        const resolved = engine.processAction(state, 'A', {
            type: 'RESOLVE_GUILE', payload: { isDiscard: true },
        });
        expect(resolved.success).toBe(true);
        expect(state).toMatchObject({ phase: 'FINISHED', winner: null, isDraw: true });
        expect(state.guileAction).toBeUndefined();
    });
});
