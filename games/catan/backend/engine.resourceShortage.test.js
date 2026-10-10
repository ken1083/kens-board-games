import { describe, it, expect } from 'vitest';
import engine from './engine.js';
import { ACTIONS, ERRORS, PHASES, TERRAINS } from '../shared/constants.js';

function productionState() {
    const state = engine.initializeGame([
        { playerId: 'p0', name: 'Alice' },
        { playerId: 'p1', name: 'Bob' },
        { playerId: 'p2', name: 'Carol' },
    ], { settings: { catan: { balancedDice: false, turnLimitSec: 60 } } }, { rng: () => 0 });
    state.phase = PHASES.TURN_START;
    state.currentPlayerIndex = 0;
    state.map = [
        { q: 0, r: 0, terrain: TERRAINS.FOREST, number: 6 },
        { q: 3, r: 0, terrain: TERRAINS.GOLD, number: 6 },
    ];
    state.robberHex = { q: -3, r: 0 };
    state.bank = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
    return state;
}

function roll(state) {
    return engine.processAction(state, 'p0', { type: ACTIONS.ROLL_DICE }, { rng: () => 2 / 6 });
}

function pick(state, playerId, resource) {
    return engine.processAction(state, playerId, {
        type: ACTIONS.PICK_GOLD_RESOURCE, payload: { resource },
    });
}

describe('Resource shortages · ordinary production before gold', () => {
    it('gives a sole ordinary recipient the remaining stock across hexes, with matching stats and animation', () => {
        const s = productionState();
        s.map[1].terrain = TERRAINS.FOREST;
        s.cities = [
            { q: 0, r: 0, vertex: 0, color: 'red' },
            { q: 3, r: 0, vertex: 0, color: 'red' },
        ];
        s.bank.WOOD = 3;
        expect(roll(s).success).toBe(true);
        expect(s.players[0].resources.WOOD).toBe(3);
        expect(s.bank.WOOD).toBe(0);
        expect(s.stats.production.p0.WOOD).toBe(3);
        expect(s.lastProduction.distributions).toEqual([
            { playerId: 'p0', q: 0, r: 0, resource: 'WOOD', count: 2 },
            { playerId: 'p0', q: 3, r: 0, resource: 'WOOD', count: 1 },
        ]);
    });

    it('cancels all gold when ordinary production leaves too few cards for multiple gold recipients', () => {
        const s = productionState();
        s.cities = [
            { q: 0, r: 0, vertex: 0, color: 'orange' },
            { q: 3, r: 0, vertex: 0, color: 'red' },
        ];
        s.settlements = [{ q: 3, r: 0, vertex: 2, color: 'blue' }];
        s.bank.WOOD = 2;
        s.bank.BRICK = 2;
        expect(roll(s).success).toBe(true);
        expect(s.players[2].resources.WOOD).toBe(2);
        expect(s.pendingGoldChoices).toBeUndefined();
        expect(s.players[0].resources.BRICK).toBe(0);
        expect(s.players[1].resources.BRICK).toBe(0);
        expect(s.bank.BRICK).toBe(2);
        expect(s.turnTimerContext).not.toBe('gold');
        expect(engine.processAction(s, 'p0', { type: ACTIONS.END_TURN }).success).toBe(true);
    });

    it('caps a sole gold recipient after ordinary production and rejects any extra pick', () => {
        const s = productionState();
        s.cities = [{ q: 3, r: 0, vertex: 0, color: 'red' }];
        s.settlements = [{ q: 0, r: 0, vertex: 0, color: 'blue' }];
        s.bank.WOOD = 1;
        s.bank.BRICK = 1;
        expect(roll(s).success).toBe(true);
        expect(s.players[1].resources.WOOD).toBe(1);
        expect(s.pendingGoldChoices).toEqual({ p0: 1 });
        expect(pick(s, 'p0', 'BRICK').success).toBe(true);
        expect(s.players[0].resources.BRICK).toBe(1);
        expect(s.pendingGoldChoices).toBeUndefined();
        expect(pick(s, 'p0', 'BRICK')).toEqual({ error: ERRORS.NO_PENDING_GOLD });
    });

    it('allows competing resource choices when total stock exactly covers all gold needs', () => {
        const s = productionState();
        s.cities = [{ q: 3, r: 0, vertex: 0, color: 'red' }];
        s.settlements = [{ q: 3, r: 0, vertex: 2, color: 'blue' }];
        s.bank.WOOD = 1;
        s.bank.BRICK = 2;
        expect(roll(s).success).toBe(true);
        expect(s.pendingGoldChoices).toEqual({ p0: 2, p1: 1 });
        expect(pick(s, 'p1', 'WOOD').success).toBe(true);
        const before = structuredClone(s);
        expect(pick(s, 'p0', 'WOOD')).toEqual({ error: ERRORS.INSUFFICIENT_RESOURCES });
        expect(s).toEqual(before);
        expect(pick(s, 'p0', 'BRICK').success).toBe(true);
        expect(pick(s, 'p0', 'BRICK').success).toBe(true);
        expect(s.pendingGoldChoices).toBeUndefined();
    });

    it('keeps ordinary shortage local to the resource and lets gold choose the retained stock', () => {
        const s = productionState();
        s.settlements = [
            { q: 0, r: 0, vertex: 0, color: 'red' },
            { q: 0, r: 0, vertex: 2, color: 'blue' },
            { q: 3, r: 0, vertex: 0, color: 'orange' },
        ];
        s.bank.WOOD = 1;
        expect(roll(s).success).toBe(true);
        expect(s.players[0].resources.WOOD).toBe(0);
        expect(s.players[1].resources.WOOD).toBe(0);
        expect(s.bank.WOOD).toBe(1);
        expect(pick(s, 'p2', 'WOOD').success).toBe(true);
        expect(s.players[2].resources.WOOD).toBe(1);
    });

    it('does not give a sole gold recipient more than their entitlement when stock is abundant', () => {
        const s = productionState();
        s.settlements = [{ q: 3, r: 0, vertex: 0, color: 'red' }];
        s.bank.WOOD = 3;
        expect(roll(s).success).toBe(true);
        expect(s.pendingGoldChoices).toEqual({ p0: 1 });
        expect(pick(s, 'p0', 'WOOD').success).toBe(true);
        expect(s.bank.WOOD).toBe(2);
        expect(pick(s, 'p0', 'WOOD')).toEqual({ error: ERRORS.NO_PENDING_GOLD });
    });

    it('cancels an underfunded multi-player gold event before timeout can award anyone a card', () => {
        const s = productionState();
        s.phase = PHASES.MAIN_PHASE;
        s.pendingGoldChoices = { p0: 2, p1: 1 };
        s.bank.WOOD = 1;
        s.bank.BRICK = 1;
        expect(engine.processTimeout(s, { rng: () => 0 }).success).toBe(true);
        expect(s.pendingGoldChoices).toBeUndefined();
        expect(s.bank.WOOD).toBe(1);
        expect(s.bank.BRICK).toBe(1);
        expect(s.players[0].resources.WOOD).toBe(0);
        expect(s.players[1].resources.BRICK).toBe(0);
    });
});
