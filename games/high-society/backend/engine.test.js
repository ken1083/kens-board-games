import { describe, it, expect } from 'vitest';
import { createRng } from '../../../shared/rng.js';
import engine from './engine.js';

const players = [
    { playerId: 'A', name: 'Vivienne' },
    { playerId: 'B', name: 'Augustus' },
    { playerId: 'C', name: 'Cordelia' },
];

describe('initializeGame', () => {
    it('seats players in order with full money and a revealed first card', () => {
        const s = engine.initializeGame(players, {}, { rng: createRng(1) });
        expect(s.players.map(p => p.id)).toEqual(['A', 'B', 'C']);
        expect(s.players[0].seatIndex).toBe(0);
        expect(s.players[0].money).toHaveLength(11);
        expect(s.phase).toBe('AUCTION');
        expect(s.current).toBeTruthy();
        expect(s.deck).toHaveLength(15);
    });
    it('is deterministic for a fixed seed', () => {
        const a = engine.initializeGame(players, {}, { rng: createRng(42) });
        const b = engine.initializeGame(players, {}, { rng: createRng(42) });
        expect(a.deck.map(c => c.id)).toEqual(b.deck.map(c => c.id));
        expect(a.current.id).toBe(b.current.id);
    });
    it('rejects <3 or >5 players', () => {
        expect(() => engine.initializeGame([{ playerId: 'A', name: 'A' }], {}, {})).toThrow();
    });
});

describe('processAction turn enforcement', () => {
    it('rejects an action from a non-active player', () => {
        const s = engine.initializeGame(players, {}, { rng: createRng(1) });
        const notActive = s.players[(s.active + 1) % 3].id;
        const res = engine.processAction(s, notActive, { type: 'PASS', payload: {} });
        expect(res).toHaveProperty('error');
    });
    it('rejects an unknown action type from the active player', () => {
        const s = engine.initializeGame(players, {}, { rng: createRng(1) });
        const active = s.players[s.active].id;
        const res = engine.processAction(s, active, { type: 'FLIP_TABLE', payload: {} });
        expect(res).toHaveProperty('error');
    });
    it('rejects any action once phase is ENDED', () => {
        const s = engine.initializeGame(players, {}, { rng: createRng(1) });
        s.phase = 'ENDED';
        const res = engine.processAction(s, s.players[s.active].id, { type: 'PASS', payload: {} });
        expect(res).toEqual({ error: expect.any(String), code: 'high_society_game_over' });
    });
});

describe('processAction BID/PASS flow with auto-reveal', () => {
    it('a full NORMAL round resolves and auto-reveals (or ends)', () => {
        const s = engine.initializeGame(players, {}, { rng: createRng(3) });
        const firstCardId = s.current.id;
        const a0 = s.players[s.active].id;
        expect(engine.processAction(s, a0, { type: 'BID', payload: {
            cards: [s.players[s.active].money[0]], actionSeq: s.actionSeq,
        } })).toMatchObject({ success: true });
        let guard = 0;
        while (s.current && s.current.id === firstCardId && guard++ < 10) {
            const act = s.players[s.active].id;
            expect(engine.processAction(s, act, { type: 'PASS', payload: { actionSeq: s.actionSeq } }))
                .toMatchObject({ success: true });
        }
        expect(s.current === null || s.current.id !== firstCardId || s.phase === 'ENDED').toBe(true);
    });
    it('getStateForPlayer redacts opponent money', () => {
        const s = engine.initializeGame(players, {}, { rng: createRng(1) });
        const view = engine.getStateForPlayer(s, 'A');
        const opp = view.players.find(p => p.id === 'B');
        expect(opp.money).toBeUndefined();
        expect(opp).not.toHaveProperty('moneyCount');
    });
});
