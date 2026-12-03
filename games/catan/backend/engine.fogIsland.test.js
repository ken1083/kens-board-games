import { describe, it, expect, beforeEach } from 'vitest';
import engine from './engine.js';
import { PHASES, ACTIONS, ERRORS, TERRAINS, RESOURCES, MAPS } from '../shared/constants.js';
import { FOG_ISLAND_LAND_COORDS, FOG_INNER_KEYS } from './mapGenerator.js';
import { chatText } from './testChat.js';

const FOUR = [
    { playerId: 'p0', name: 'Alice' },
    { playerId: 'p1', name: 'Bob' },
    { playerId: 'p2', name: 'Carol' },
    { playerId: 'p3', name: 'Dave' },
];

/**
 * Builds a Fog Island state with a fully-controlled fixture: the 7 inner
 * hexes carry `terrain: FOG` with a known `hiddenTerrain`/`hiddenNumber`, and
 * the 24 outer hexes have specified terrains/numbers. Skips the usual setup
 * phase so production logic can be exercised directly.
 */
function fogIslandState({
    innerHidden,   // [{ q, r, hiddenTerrain, hiddenNumber }]   length 7
    outerTiles,    // [{ q, r, terrain, number }]               length 24
    phase = PHASES.MAIN_PHASE,
    currentPlayerIndex = 0,
}) {
    // balancedDice defaults ON; these fixtures force specific rolls via
    // plain-2d6 rng mapping, so turn it off.
    const base = engine.initializeGame(FOUR, {
        settings: { catan: { map: MAPS.FOG_ISLAND, balancedDice: false } },
    }, { rng: () => 0 });

    const innerByKey = new Map(innerHidden.map(h => [`${h.q},${h.r}`, h]));
    const outerByKey = new Map(outerTiles.map(h => [`${h.q},${h.r}`, h]));

    base.map = FOG_ISLAND_LAND_COORDS.map(c => {
        const key = `${c.q},${c.r}`;
        if (FOG_INNER_KEYS.has(key)) {
            const f = innerByKey.get(key);
            return {
                q: c.q, r: c.r,
                terrain: TERRAINS.FOG,
                number: null,
                hiddenTerrain: f.hiddenTerrain,
                hiddenNumber: f.hiddenNumber ?? null,
            };
        }
        const o = outerByKey.get(key);
        return { q: c.q, r: c.r, terrain: o.terrain, number: o.number ?? null };
    });

    base.phase = phase;
    base.currentPlayerIndex = currentPlayerIndex;
    base.turnFlags = { hasRolled: phase === PHASES.MAIN_PHASE, devCardPlayed: false };
    base.pendingSetupRoad = null;
    return base;
}

// Outer-tile fixture: every outer Fog Island coord with arbitrary FOREST + a
// rolling number from 3..11 (none on 7). Tests only care about specific tiles.
function defaultOuter() {
    const tiles = [];
    let n = 3;
    for (const c of FOG_ISLAND_LAND_COORDS) {
        if (FOG_INNER_KEYS.has(`${c.q},${c.r}`)) continue;
        tiles.push({ q: c.q, r: c.r, terrain: TERRAINS.FOREST, number: n });
        n += 1; if (n === 7) n = 8; if (n > 11) n = 3;
    }
    return tiles;
}

function defaultInner({ goldAt = { q: 0, r: 0 }, hiddenNumber = 9 } = {}) {
    const out = [];
    let n = 4;
    for (const key of FOG_INNER_KEYS) {
        const [q, r] = key.split(',').map(Number);
        const isGold = q === goldAt.q && r === goldAt.r;
        out.push({
            q, r,
            hiddenTerrain: isGold ? TERRAINS.GOLD : TERRAINS.HILLS,
            hiddenNumber: isGold ? hiddenNumber : (n === 7 ? 8 : n),
        });
        n += 1; if (n > 11) n = 4;
    }
    return out;
}

// ─────────────────────────────────────────────────────────────────────────
// Fog reveal during setup road placement
// ─────────────────────────────────────────────────────────────────────────

describe('Fog Island · revealFogAroundRoad', () => {
    // Geometry note (post fog-placement restrictions):
    //   - Settlement at outer hex (2, 0) vertex 0 → touches (2,0), (2,-1),
    //     (3,-1). All non-fog, all in-bounds. Legal settlement spot.
    //   - Road on (2, 0) edge 5 → incident hexes are (2, 0) and (2, -1),
    //     neither fog → legal road. The edge's endpoints are vertex 5 and
    //     vertex 0 of (2, 0); vertex 5 touches fog (1, 0) → triggers the
    //     reveal of exactly that one fog tile.
    const ROAD_TARGET = { q: 2, r: 0, edge: 5 };
    const SETTLE_VERTEX = 0;

    it('flips a fog tile and grants 1 resource when a road endpoint touches it', () => {
        const s = fogIslandState({
            innerHidden: defaultInner({ goldAt: { q: -1, r: 0 } }), // gold far away
            outerTiles: defaultOuter(),
            phase: PHASES.SETUP_ROUND_1,
        });
        // Force fog hex (1, 0) to hide HILLS with hiddenNumber 4.
        const fog10 = s.map.find(h => h.q === 1 && h.r === 0);
        fog10.hiddenTerrain = TERRAINS.HILLS;
        fog10.hiddenNumber = 4;

        const settle = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: ROAD_TARGET.q, r: ROAD_TARGET.r, vertex: SETTLE_VERTEX },
        });
        expect(settle.success).toBe(true);

        const before = { ...s.players[0].resources };
        const road = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_ROAD,
            payload: ROAD_TARGET,
        });
        expect(road.success).toBe(true);

        // Fog at (1,0) should now be HILLS with number 4.
        const tile = s.map.find(h => h.q === 1 && h.r === 0);
        expect(tile.terrain).toBe(TERRAINS.HILLS);
        expect(tile.number).toBe(4);
        expect(tile.hiddenTerrain).toBeUndefined();
        expect(tile.hiddenNumber).toBeUndefined();

        // Exactly 1 BRICK from the reveal.
        expect(s.players[0].resources[RESOURCES.BRICK]).toBe(before[RESOURCES.BRICK] + 1);
    });

    it('queues a pending gold pick when the revealed tile is GOLD', () => {
        const s = fogIslandState({
            innerHidden: defaultInner({ goldAt: { q: 1, r: 0 }, hiddenNumber: 9 }),
            outerTiles: defaultOuter(),
            phase: PHASES.SETUP_ROUND_1,
        });

        engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT,
            payload: { q: ROAD_TARGET.q, r: ROAD_TARGET.r, vertex: SETTLE_VERTEX },
        });
        const before = { ...s.players[0].resources };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_ROAD,
            payload: ROAD_TARGET,
        });
        expect(res.success).toBe(true);

        // Tile is now GOLD (visible) with number 9.
        const tile = s.map.find(h => h.q === 1 && h.r === 0);
        expect(tile.terrain).toBe(TERRAINS.GOLD);
        expect(tile.number).toBe(9);

        // Pending pick queued, no resource granted yet.
        expect(s.pendingGoldChoices).toEqual({ p0: 1 });
        expect(s.players[0].resources).toEqual(before);

        // Setup turn should NOT have advanced — still p0's pick to resolve.
        expect(s.currentPlayerIndex).toBe(0);
    });
});

// ─────────────────────────────────────────────────────────────────────────
// PICK_GOLD_RESOURCE action
// ─────────────────────────────────────────────────────────────────────────

describe('Fog Island · PICK_GOLD_RESOURCE', () => {
    it('awards the chosen resource, decrements the pending counter, then deletes the key', () => {
        const s = fogIslandState({
            innerHidden: defaultInner(),
            outerTiles: defaultOuter(),
        });
        s.pendingGoldChoices = { p0: 1 };

        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PICK_GOLD_RESOURCE,
            payload: { resource: RESOURCES.WHEAT },
        });
        expect(res.success).toBe(true);
        expect(s.players[0].resources[RESOURCES.WHEAT]).toBe(1);
        expect(s.pendingGoldChoices).toBeUndefined();
    });

    it('rejects when the picker has no pending gold', () => {
        const s = fogIslandState({
            innerHidden: defaultInner(),
            outerTiles: defaultOuter(),
        });
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PICK_GOLD_RESOURCE,
            payload: { resource: RESOURCES.WHEAT },
        });
        expect(res.error).toBe(ERRORS.NO_PENDING_GOLD);
    });

    it('rejects an invalid resource', () => {
        const s = fogIslandState({
            innerHidden: defaultInner(),
            outerTiles: defaultOuter(),
        });
        s.pendingGoldChoices = { p0: 1 };
        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.PICK_GOLD_RESOURCE,
            payload: { resource: 'GOLD_NUGGET' },
        });
        expect(res.error).toBe(ERRORS.INVALID_GOLD_PICK);
    });
});

// ─────────────────────────────────────────────────────────────────────────
// Gold production on dice rolls + END_TURN guard
// ─────────────────────────────────────────────────────────────────────────

describe('Fog Island · gold production', () => {
    it('a roll matching a gold hex with the player\'s settlement queues a pending pick', () => {
        const s = fogIslandState({
            innerHidden: defaultInner(),
            outerTiles: defaultOuter(),
        });
        // Force fog at (0,0) to be already-revealed GOLD with number 6.
        const tile = s.map.find(h => h.q === 0 && h.r === 0);
        tile.terrain = TERRAINS.GOLD;
        tile.number = 6;
        delete tile.hiddenTerrain;
        delete tile.hiddenNumber;

        // Add a settlement at (0, 0) vertex 0 → adjacent to gold (0,0).
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: s.players[0].color });

        // Phase back to TURN_START so handleRollDice runs cleanly.
        s.phase = PHASES.TURN_START;
        s.turnFlags = { hasRolled: false, devCardPlayed: false };

        // Force roll to total 6 via injected RNG (3 + 3): rng()*6+1 = 3.
        const rngSeq = [2 / 6, 2 / 6];
        let i = 0;
        const rng = () => rngSeq[i++ % rngSeq.length];

        const res = engine.processAction(s, 'p0', { type: ACTIONS.ROLL_DICE, payload: {} }, { rng });
        expect(res.success).toBe(true);
        expect(s.diceRoll.total).toBe(6);
        expect(s.pendingGoldChoices).toEqual({ p0: 1 });
    });

    it('a CITY on gold queues 2 picks, resolvable as a MIXED combination (1 wheat + 1 ore)', () => {
        const s = fogIslandState({
            innerHidden: defaultInner(),
            outerTiles: defaultOuter(),
        });
        // Reveal gold at (0,0) on number 8 and put the player's CITY there.
        const tile = s.map.find(h => h.q === 0 && h.r === 0);
        tile.terrain = TERRAINS.GOLD;
        tile.number = 8;
        delete tile.hiddenTerrain;
        delete tile.hiddenNumber;
        s.cities.push({ q: 0, r: 0, vertex: 0, color: s.players[0].color });

        s.phase = PHASES.TURN_START;
        s.turnFlags = { hasRolled: false, devCardPlayed: false };

        // Force roll to total 8 (4 + 4): rng()*6+1 = 4 → rng = 3/6.
        const rng = () => 3 / 6;
        const roll = engine.processAction(s, 'p0', { type: ACTIONS.ROLL_DICE, payload: {} }, { rng });
        expect(roll.success).toBe(true);
        expect(s.diceRoll.total).toBe(8);
        // City = 2 cards → 2 pending picks.
        expect(s.pendingGoldChoices).toEqual({ p0: 2 });

        const before = { ...s.players[0].resources };

        // Pick 1: WHEAT.
        const p1 = engine.processAction(s, 'p0', {
            type: ACTIONS.PICK_GOLD_RESOURCE, payload: { resource: RESOURCES.WHEAT },
        });
        expect(p1.success).toBe(true);
        expect(s.pendingGoldChoices).toEqual({ p0: 1 });

        // Pick 2: a DIFFERENT resource, ORE.
        const p2 = engine.processAction(s, 'p0', {
            type: ACTIONS.PICK_GOLD_RESOURCE, payload: { resource: RESOURCES.ORE },
        });
        expect(p2.success).toBe(true);

        // Mixed combination granted; pending fully cleared.
        expect(s.players[0].resources[RESOURCES.WHEAT]).toBe(before[RESOURCES.WHEAT] + 1);
        expect(s.players[0].resources[RESOURCES.ORE]).toBe(before[RESOURCES.ORE] + 1);
        expect(s.pendingGoldChoices).toBeUndefined();
    });

    it('records a robber-blocked gold pick in stats and emits a chat line', () => {
        const s = fogIslandState({
            innerHidden: defaultInner(),
            outerTiles: defaultOuter(),
        });
        const tile = s.map.find(h => h.q === 0 && h.r === 0);
        tile.terrain = TERRAINS.GOLD;
        tile.number = 6;
        delete tile.hiddenTerrain;
        delete tile.hiddenNumber;
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: s.players[0].color });
        // Robber sits ON the gold hex → blocks the pick.
        s.robberHex = { q: 0, r: 0 };
        s.phase = PHASES.TURN_START;
        s.turnFlags = { hasRolled: false, devCardPlayed: false };

        const rng = () => 2 / 6;   // total 6
        const res = engine.processAction(s, 'p0', { type: ACTIONS.ROLL_DICE, payload: {} }, { rng });
        expect(res.success).toBe(true);
        expect(s.diceRoll.total).toBe(6);
        // No gold pick queued.
        expect(s.pendingGoldChoices?.p0 ?? 0).toBe(0);
        // Stats: one blocked gold credited to p0.
        expect(s.stats.blockedGold?.p0).toBe(1);
        // Chat: a robber-blocked line mentioning gold (金矿).
        const chat = chatText(res.chatMessages) || [];
        expect(chat.some(m => m.includes('被强盗挡住') && m.includes('金矿'))).toBe(true);
    });

    it('two SETTLEMENTS on gold also queue 2 picks (same as a city)', () => {
        const s = fogIslandState({
            innerHidden: defaultInner(),
            outerTiles: defaultOuter(),
        });
        const tile = s.map.find(h => h.q === 0 && h.r === 0);
        tile.terrain = TERRAINS.GOLD;
        tile.number = 8;
        delete tile.hiddenTerrain;
        delete tile.hiddenNumber;
        // Two of the player's settlements on different vertices of the gold hex.
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: s.players[0].color });
        s.settlements.push({ q: 0, r: 0, vertex: 2, color: s.players[0].color });

        s.phase = PHASES.TURN_START;
        s.turnFlags = { hasRolled: false, devCardPlayed: false };
        const rng = () => 3 / 6;   // total 8
        engine.processAction(s, 'p0', { type: ACTIONS.ROLL_DICE, payload: {} }, { rng });
        expect(s.pendingGoldChoices).toEqual({ p0: 2 });
    });

    it('END_TURN is blocked while any gold pick is outstanding', () => {
        const s = fogIslandState({
            innerHidden: defaultInner(),
            outerTiles: defaultOuter(),
        });
        s.pendingGoldChoices = { p0: 1 };
        const res = engine.processAction(s, 'p0', { type: ACTIONS.END_TURN, payload: {} });
        expect(res.error).toBe(ERRORS.GOLD_PICK_PENDING);
    });
});

// ─────────────────────────────────────────────────────────────────────────
// getStateForPlayer — hidden-terrain redaction
// ─────────────────────────────────────────────────────────────────────────

describe('Fog Island · per-viewer redaction', () => {
    it('strips hiddenTerrain and hiddenNumber from fog tiles before broadcast', () => {
        const s = fogIslandState({
            innerHidden: defaultInner({ goldAt: { q: 0, r: 0 }, hiddenNumber: 9 }),
            outerTiles: defaultOuter(),
        });
        const view = engine.getStateForPlayer(s, 'p0');
        for (const tile of view.map) {
            if (tile.terrain !== TERRAINS.FOG) continue;
            expect(tile.hiddenTerrain).toBeUndefined();
            expect(tile.hiddenNumber).toBeUndefined();
        }
        // Sanity: the underlying state still has the hidden fields.
        const internal = s.map.find(t => t.terrain === TERRAINS.FOG);
        expect(internal.hiddenTerrain).toBeDefined();
    });
});

// ─────────────────────────────────────────────────────────────────────────
// Robber cannot land on an unrevealed FOG tile
// ─────────────────────────────────────────────────────────────────────────

describe('Fog Island · robber placement', () => {
    it('rejects MOVE_ROBBER onto an unrevealed FOG tile', () => {
        const s = fogIslandState({
            innerHidden: defaultInner(),
            outerTiles: defaultOuter(),
        });
        // Move into MOVE_ROBBER phase as p0.
        s.phase = PHASES.MOVE_ROBBER;
        s.phaseStack = [PHASES.MAIN_PHASE];
        s.turnFlags = { hasRolled: true, devCardPlayed: false };

        // Pick an inner fog hex as the target.
        const fogTile = s.map.find(t => t.terrain === TERRAINS.FOG);
        expect(fogTile).toBeDefined();

        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.MOVE_ROBBER,
            payload: { q: fogTile.q, r: fogTile.r },
        });
        expect(res.error).toBe(ERRORS.INVALID_ROBBER_HEX);
        // Robber didn't move.
        expect(s.robberHex).not.toEqual({ q: fogTile.q, r: fogTile.r });
    });

    it('allows MOVE_ROBBER onto a revealed fog tile', () => {
        const s = fogIslandState({
            innerHidden: defaultInner(),
            outerTiles: defaultOuter(),
        });
        s.phase = PHASES.MOVE_ROBBER;
        s.phaseStack = [PHASES.MAIN_PHASE];
        s.turnFlags = { hasRolled: true, devCardPlayed: false };

        // Reveal a fog tile to HILLS so it's a legal robber target.
        const fogTile = s.map.find(t => t.terrain === TERRAINS.FOG);
        fogTile.terrain = TERRAINS.HILLS;
        fogTile.number = 6;
        delete fogTile.hiddenTerrain;
        delete fogTile.hiddenNumber;

        const res = engine.processAction(s, 'p0', {
            type: ACTIONS.MOVE_ROBBER,
            payload: { q: fogTile.q, r: fogTile.r },
        });
        expect(res.success).toBe(true);
        expect(s.robberHex).toEqual({ q: fogTile.q, r: fogTile.r });
    });
});
