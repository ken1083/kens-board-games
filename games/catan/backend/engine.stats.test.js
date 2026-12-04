// Phase 9.5 · game statistics
// Backend tracks every roll + per-player resource production and computes a
// VP source breakdown on victory.

import { describe, it, expect } from 'vitest';
import engine from './engine.js';
import { PHASES, ACTIONS, DEV_CARDS } from '../shared/constants.js';

const FOUR_PLAYERS = [
    { playerId: 'p0', name: 'Alice' },
    { playerId: 'p1', name: 'Bob' },
    { playerId: 'p2', name: 'Carol' },
    { playerId: 'p3', name: 'Dave' },
];

function seqRng(values) {
    let i = 0;
    return () => values[i++ % values.length];
}

function turnStartState() {
    const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
    // Classic robber mechanics here (steal from any opponent); friendly robber
    // now defaults ON so disable it for these fixtures.
    s.settings.friendlyRobber = false;
    // Balanced dice also defaults ON; these fixtures assert plain-2d6 rng
    // mapping, so force it off.
    s.settings.balancedDice = false;
    delete s.diceBalance;
    s.phase = PHASES.TURN_START;
    s.currentPlayerIndex = 0;
    s.pendingSetupRoad = null;
    s.map = [
        { q:  0, r:  0, terrain: 'FOREST',    number: 6 },     // → WOOD
        { q:  0, r: -1, terrain: 'FIELDS',    number: 8 },     // → WHEAT
        { q:  1, r: -1, terrain: 'MOUNTAINS', number: 5 },     // → ORE
        { q: -1, r:  0, terrain: 'DESERT',    number: null },
    ];
    s.robberHex = { q: -1, r: 0 };
    return s;
}

describe('stats · initial state', () => {
    it('initializeGame seeds empty diceRolls and zero production for each player', () => {
        const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        expect(s.stats.diceRolls).toEqual([]);
        expect(s.endGameStats).toBeNull();
        for (const p of FOUR_PLAYERS) {
            expect(s.stats.production[p.playerId])
                .toEqual({ WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 });
        }
    });

    it('initializeGame seeds zeroed blocked + econ for each player', () => {
        const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        for (const p of FOUR_PLAYERS) {
            expect(s.stats.blocked[p.playerId])
                .toEqual({ WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 });
            expect(s.stats.econ[p.playerId]).toEqual({
                setupGained: 0, yopGained: 0, monoGained: 0, monoLost: 0,
                robberTook: 0, robberLost: 0, tradeInCards: 0, tradeOutCards: 0, discarded: 0,
                build: { road: 0, settlement: 0, city: 0, devCard: 0 },
                tradeCount: { player: 0, bank: 0 },
            });
        }
    });
});

describe('stats · ROLL_DICE history', () => {
    it('appends every roll to stats.diceRolls', () => {
        const s = turnStartState();
        engine.processAction(s, 'p0', { type: ACTIONS.ROLL_DICE },
            { rng: seqRng([0.5, 0.5]) });  // → 4+4=8
        expect(s.stats.diceRolls).toEqual([{ d1: 4, d2: 4, total: 8 }]);

        // Another roll (after END_TURN → next player)
        s.phase = PHASES.MAIN_PHASE;
        engine.processAction(s, 'p0', { type: ACTIONS.END_TURN });
        engine.processAction(s, 'p1', { type: ACTIONS.ROLL_DICE },
            { rng: seqRng([0.84, 0.34]) });  // → 6+3=9
        expect(s.stats.diceRolls).toHaveLength(2);
        expect(s.stats.diceRolls[1].total).toBe(9);
    });
});

describe('stats · production tracking', () => {
    it('settlement at producing hex increments stats.production', () => {
        const s = turnStartState();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        engine.processAction(s, 'p0', { type: ACTIONS.ROLL_DICE },
            { rng: seqRng([0.34, 0.34]) });   // → 2+4=6 matches WOOD hex
        expect(s.stats.production.p0.WOOD).toBe(1);
    });

    it('city at producing hex counts as 2', () => {
        const s = turnStartState();
        s.cities.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        engine.processAction(s, 'p0', { type: ACTIONS.ROLL_DICE },
            { rng: seqRng([0.34, 0.34]) });   // → 6
        expect(s.stats.production.p0.WOOD).toBe(2);
    });

    it('bank-exhaust suppression also suppresses production tracking', () => {
        const s = turnStartState();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.settlements.push({ q: 0, r: 0, vertex: 1, color: 'blue' });
        s.bank.WOOD = 1;       // demand=2 > stock=1 → full suppression
        engine.processAction(s, 'p0', { type: ACTIONS.ROLL_DICE },
            { rng: seqRng([0.34, 0.34]) });   // → 6
        expect(s.stats.production.p0.WOOD).toBe(0);
        expect(s.stats.production.p1.WOOD).toBe(0);
    });

    it('robbed hex contributes zero to production stats', () => {
        const s = turnStartState();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.robberHex = { q: 0, r: 0 };
        engine.processAction(s, 'p0', { type: ACTIONS.ROLL_DICE },
            { rng: seqRng([0.34, 0.34]) });
        expect(s.stats.production.p0.WOOD).toBe(0);
    });

    it('robber-blocked production accumulates into stats.blocked', () => {
        const s = turnStartState();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.robberHex = { q: 0, r: 0 };     // robber parked on the WOOD/6 hex
        engine.processAction(s, 'p0', { type: ACTIONS.ROLL_DICE },
            { rng: seqRng([0.34, 0.34]) });   // → 6
        expect(s.stats.blocked.p0.WOOD).toBe(1);
        expect(s.stats.production.p0.WOOD).toBe(0);
    });
});

describe('stats · endGameStats on victory', () => {
    function nearVictoryState() {
        const s = turnStartState();
        s.phase = PHASES.MAIN_PHASE;
        s.turnFlags = { hasRolled: true, devCardPlayed: false };
        // Pre-populate some history.
        s.stats.diceRolls = [
            { d1: 3, d2: 4, total: 7 },
            { d1: 4, d2: 4, total: 8 },
            { d1: 4, d2: 4, total: 8 },
            { d1: 5, d2: 6, total: 11 },
        ];
        s.stats.production = {
            p0: { WOOD: 3, BRICK: 1, SHEEP: 0, WHEAT: 2, ORE: 0 },
            p1: { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 },
            p2: { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 },
            p3: { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 },
        };
        return s;
    }

    it('populates endGameStats.diceCounts as a histogram of all rolls', () => {
        const s = nearVictoryState();
        s.players[0].score = 9;
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 0 };
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.roads.push({ q: 0, r: 0, edge: 0, color: 'red' });
        s.players[0].piecesLeft.SETTLEMENT = 4;
        s.roads.push({ q: 0, r: 0, edge: 1, color: 'red' });

        engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_SETTLEMENT, payload: { q: 0, r: 0, vertex: 2 },
        });

        expect(s.phase).toBe(PHASES.END_GAME);
        expect(s.endGameStats).toBeTruthy();
        expect(s.endGameStats.diceCounts).toMatchObject({
            7: 1,
            8: 2,
            11: 1,
        });
        // Unused values are still keys at 0.
        expect(s.endGameStats.diceCounts[2]).toBe(0);
    });

    it('endGameStats.production matches stats.production at victory time', () => {
        const s = nearVictoryState();
        s.players[0].score = 9;
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 0 };
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.roads.push({ q: 0, r: 0, edge: 0, color: 'red' });
        s.roads.push({ q: 0, r: 0, edge: 1, color: 'red' });
        s.players[0].piecesLeft.SETTLEMENT = 4;

        engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_SETTLEMENT, payload: { q: 0, r: 0, vertex: 2 },
        });
        expect(s.endGameStats.production.p0).toEqual({
            WOOD: 3, BRICK: 1, SHEEP: 0, WHEAT: 2, ORE: 0,
        });
    });

    it('VP breakdown sums settlement / city / longestRoad / largestArmy / devCardVp', () => {
        const s = nearVictoryState();
        // Pre-game state to give p0 a colorful breakdown:
        //   2 settlements (2 VP), 2 cities (4 VP), longest road (2),
        //   largest army (2), one hidden VP card (1) → 11.
        // We'll buy a VP card to push from 9 → 10 effectiveScore.
        s.settlements = [
            { q: 0, r: 0, vertex: 0, color: 'red' },
            { q: 2, r: 0, vertex: 0, color: 'red' },
        ];
        s.cities = [
            { q: 0, r: -1, vertex: 0, color: 'red' },
            { q: 1, r: -1, vertex: 0, color: 'red' },
        ];
        s.longestRoad = { holderId: 'p0', length: 7 };
        s.largestArmy = { holderId: 'p0', count: 4 };
        // public score = 2 + 4 + 2 + 2 = 10 → checkVictory should fire as soon
        // as the player's score becomes 10. Bumping to 9 here ensures we instead
        // exercise the VP-card path; reset score to match the cards-on-board.
        s.players[0].score = 9;
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 1, WHEAT: 1, ORE: 1 };
        s.devDeck = [DEV_CARDS.VP];

        engine.processAction(s, 'p0', { type: ACTIONS.BUY_DEV_CARD });
        expect(s.phase).toBe(PHASES.END_GAME);
        const b = s.endGameStats.vpBreakdown.p0;
        expect(b.settlements).toBe(2);
        expect(b.cities).toBe(4);
        expect(b.longestRoad).toBe(2);
        expect(b.largestArmy).toBe(2);
        expect(b.devCardVp).toBe(1);
        expect(b.total).toBe(11);
    });

    it('VP breakdown for non-winning players also computed', () => {
        const s = nearVictoryState();
        s.players[0].score = 9;
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 0 };
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.roads.push({ q: 0, r: 0, edge: 0, color: 'red' });
        s.roads.push({ q: 0, r: 0, edge: 1, color: 'red' });
        s.players[0].piecesLeft.SETTLEMENT = 4;
        // Bob has 1 settlement.
        s.settlements.push({ q: 3, r: 0, vertex: 0, color: 'blue' });

        engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_SETTLEMENT, payload: { q: 0, r: 0, vertex: 2 },
        });
        expect(s.endGameStats.vpBreakdown.p1.settlements).toBe(1);
        expect(s.endGameStats.vpBreakdown.p1.total).toBe(1);
    });
});

describe('stats · steals', () => {
    it('single-candidate auto-steal records took/lost', () => {
        const s = turnStartState();
        s.phase = PHASES.MOVE_ROBBER;
        s.robberHex = { q: 1, r: -1 };                 // away from (0,0)
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'blue' });  // p1
        s.players[1].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        engine.processAction(s, 'p0',
            { type: ACTIONS.MOVE_ROBBER, payload: { q: 0, r: 0 } }, { rng: () => 0 });
        expect(s.stats.econ.p0.robberTook).toBe(1);
        expect(s.stats.econ.p1.robberLost).toBe(1);
    });

    it('STEAL_FROM records took/lost', () => {
        const s = turnStartState();
        s.phase = PHASES.MOVE_ROBBER;
        s.pendingSteal = { candidates: ['p1', 'p2'] };
        s.players[1].resources = { WOOD: 2, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        engine.processAction(s, 'p0',
            { type: ACTIONS.STEAL_FROM, payload: { targetId: 'p1' } }, { rng: () => 0 });
        expect(s.stats.econ.p0.robberTook).toBe(1);
        expect(s.stats.econ.p1.robberLost).toBe(1);
    });
});

describe('stats · spending', () => {
    function mainPhase() {
        const s = turnStartState();
        s.phase = PHASES.MAIN_PHASE;
        s.turnFlags = { hasRolled: true, devCardPlayed: false };
        return s;
    }

    it('road build records build.road = 2', () => {
        const s = mainPhase();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });   // connectivity
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 0, WHEAT: 0, ORE: 0 };
        engine.processAction(s, 'p0', { type: ACTIONS.BUILD_ROAD, payload: { q: 0, r: 0, edge: 0 } });
        expect(s.stats.econ.p0.build.road).toBe(2);
    });

    it('free Road Building road does NOT record build.road', () => {
        const s = turnStartState();
        s.phase = PHASES.ROAD_BUILDING;
        s.pendingRoadBuilding = { roadsLeft: 2 };
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });   // connectivity
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        engine.processAction(s, 'p0', { type: ACTIONS.BUILD_ROAD, payload: { q: 0, r: 0, edge: 0 } });
        expect(s.stats.econ.p0.build.road).toBe(0);
    });

    it('settlement build records build.settlement = 4', () => {
        const s = mainPhase();
        s.roads.push({ q: 0, r: 0, edge: 2, color: 'red' });           // ends at vertex 2
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 0 };
        engine.processAction(s, 'p0', { type: ACTIONS.BUILD_SETTLEMENT, payload: { q: 0, r: 0, vertex: 2 } });
        expect(s.stats.econ.p0.build.settlement).toBe(4);
    });

    it('city build records build.city = 5', () => {
        const s = mainPhase();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 2, ORE: 3 };
        engine.processAction(s, 'p0', { type: ACTIONS.BUILD_CITY, payload: { q: 0, r: 0, vertex: 0 } });
        expect(s.stats.econ.p0.build.city).toBe(5);
    });

    it('dev card buy records build.devCard = 3', () => {
        const s = mainPhase();
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 1, WHEAT: 1, ORE: 1 };
        engine.processAction(s, 'p0', { type: ACTIONS.BUY_DEV_CARD });
        expect(s.stats.econ.p0.build.devCard).toBe(3);
    });

    it('seven-discard records discarded count', () => {
        const s = turnStartState();
        s.phase = PHASES.WAIT_DISCARD;
        s.pendingDiscards = { p0: 2 };
        s.players[0].resources = { WOOD: 2, BRICK: 1, SHEEP: 0, WHEAT: 0, ORE: 0 };
        engine.processAction(s, 'p0', { type: ACTIONS.DISCARD_CARDS, payload: { discards: { WOOD: 2 } } });
        expect(s.stats.econ.p0.discarded).toBe(2);
    });
});

describe('stats · trades', () => {
    function mainPhase() {
        const s = turnStartState();
        s.phase = PHASES.MAIN_PHASE;
        s.turnFlags = { hasRolled: true, devCardPlayed: false };
        return s;
    }

    it('bank trade records tradeInCards + tradeCount.bank', () => {
        const s = mainPhase();
        s.players[0].resources = { WOOD: 4, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        engine.processAction(s, 'p0', { type: ACTIONS.TRADE_WITH_BANK, payload: { give: 'WOOD', want: 'ORE' } });
        expect(s.stats.econ.p0.tradeInCards).toBe(1);
        expect(s.stats.econ.p0.tradeOutCards).toBe(4);   // 4:1 without a port
        expect(s.stats.econ.p0.tradeCount.bank).toBe(1);
    });

    it('accepted player trade records cards-in + player count for both sides', () => {
        const s = mainPhase();
        s.players[0].resources = { WOOD: 2, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[1].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 3 };
        s.pendingTrade = { proposerId: 'p0', give: { WOOD: 2 }, want: { ORE: 3 }, targetIds: ['p1'], responses: {} };
        // Responder accepts (records stance), then proposer seals → stats land on confirm.
        engine.processAction(s, 'p1', { type: ACTIONS.RESPOND_TRADE, payload: { response: 'accept' } });
        engine.processAction(s, 'p0', { type: ACTIONS.CONFIRM_TRADE, payload: { partnerId: 'p1' } });
        expect(s.stats.econ.p0.tradeInCards).toBe(3);   // proposer received want (ORE×3)
        expect(s.stats.econ.p1.tradeInCards).toBe(2);   // responder received give (WOOD×2)
        expect(s.stats.econ.p0.tradeOutCards).toBe(2);  // proposer gave WOOD×2
        expect(s.stats.econ.p1.tradeOutCards).toBe(3);  // responder gave ORE×3
        expect(s.stats.econ.p0.tradeCount.player).toBe(1);
        expect(s.stats.econ.p1.tradeCount.player).toBe(1);
    });

    it('rejected trade increments nothing', () => {
        const s = mainPhase();
        s.players[0].resources = { WOOD: 2, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[1].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 3 };
        s.pendingTrade = { proposerId: 'p0', give: { WOOD: 2 }, want: { ORE: 3 }, targetIds: ['p1'] };
        engine.processAction(s, 'p1', { type: ACTIONS.RESPOND_TRADE, payload: { response: 'reject' } });
        expect(s.stats.econ.p0.tradeCount.player).toBe(0);
        expect(s.stats.econ.p1.tradeCount.player).toBe(0);
        expect(s.stats.econ.p0.tradeInCards).toBe(0);
        expect(s.stats.econ.p1.tradeInCards).toBe(0);
    });
});

describe('stats · income sources', () => {
    function mainPhase() {
        const s = turnStartState();
        s.phase = PHASES.MAIN_PHASE;
        s.turnFlags = { hasRolled: true, devCardPlayed: false };
        return s;
    }

    it('round-2 setup settlement records setupGained = cards granted', () => {
        const s = turnStartState();
        s.phase = PHASES.SETUP_ROUND_2;
        s.pendingSetupRoad = null;
        // vertex 0 of (0,0) touches FOREST(0,0) + FIELDS(0,-1) + MOUNTAINS(1,-1)
        engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT, payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(s.stats.econ.p0.setupGained).toBe(3);
    });

    it('year of plenty records yopGained = 2', () => {
        const s = mainPhase();
        s.players[0].devCards = [{ type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false }];
        engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD,
            payload: { cardType: 'YEAR_OF_PLENTY', resources: ['WOOD', 'ORE'] },
        });
        expect(s.stats.econ.p0.yopGained).toBe(2);
    });

    it('monopoly records monoGained for caster and monoLost for victims', () => {
        const s = mainPhase();
        s.players[0].devCards = [{ type: DEV_CARDS.MONOPOLY, boughtThisTurn: false }];
        s.players[1].resources = { WOOD: 3, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[2].resources = { WOOD: 2, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: 'MONOPOLY', resource: 'WOOD' },
        });
        expect(s.stats.econ.p0.monoGained).toBe(5);
        expect(s.stats.econ.p1.monoLost).toBe(3);
        expect(s.stats.econ.p2.monoLost).toBe(2);
    });
});

describe('stats · endGameStats assembly', () => {
    it('assembles income/expense/trade/robber/dev from econ + blocked', () => {
        const s = turnStartState();
        s.phase = PHASES.MAIN_PHASE;
        s.turnFlags = { hasRolled: true, devCardPlayed: false };

        // Seed p1's stats — must survive untouched into endGameStats. No tradeOutCards:
        // games saved before that field existed still assemble, with trade-out 0.
        s.stats.econ.p1 = {
            setupGained: 3, yopGained: 2, monoGained: 5, monoLost: 1,
            robberTook: 4, robberLost: 2, tradeInCards: 7, discarded: 6,
            build: { road: 8, settlement: 12, city: 10, devCard: 9 },
            tradeCount: { player: 5, bank: 3 },
        };
        s.stats.blocked.p1 = { WOOD: 2, BRICK: 0, SHEEP: 0, WHEAT: 1, ORE: 0 };
        s.stats.production.p1 = { WOOD: 10, BRICK: 5, SHEEP: 0, WHEAT: 8, ORE: 0 };  // dice = 23
        s.players[1].knightsPlayed = 4;
        s.players[1].playedDevCards = ['KNIGHT', 'KNIGHT', 'KNIGHT', 'KNIGHT', 'MONOPOLY'];
        s.players[1].devCards = [{ type: 'VP', boughtThisTurn: false }];

        // p0 wins by building a settlement (score 9 → 10) — doesn't touch p1's stats.
        s.players[0].score = 9;
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 0 };
        s.roads.push({ q: 0, r: 0, edge: 2, color: 'red' });
        engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_SETTLEMENT, payload: { q: 0, r: 0, vertex: 2 },
        });

        expect(s.phase).toBe(PHASES.END_GAME);
        const st = s.endGameStats;
        expect(st.income.p1).toEqual({ dice: 23, setup: 3, yop: 2, mono: 5, steal: 4, trade: 7, total: 44 });
        expect(st.expense.p1).toEqual({ road: 8, settlement: 12, city: 10, devCard: 9, discard: 6, mono: 1, stolen: 2, trade: 0, total: 48 });
        expect(st.trade.p1).toEqual({ player: 5, bank: 3 });
        expect(st.robber.p1).toEqual({
            blocked: { WOOD: 2, BRICK: 0, SHEEP: 0, WHEAT: 1, ORE: 0 },
            blockedGold: 0,
            blockedTotal: 3, knights: 4, took: 4, lost: 2,
        });
        expect(st.dev.p1).toEqual({ bought: 6, knight: 4, road: 0, yop: 0, mono: 1, vp: 1 });
    });

    it('getStateForPlayer still drops the (now larger) stats object', () => {
        const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        s.stats.econ.p0.robberTook = 3;
        s.stats.blocked.p0.WOOD = 2;
        const view = engine.getStateForPlayer(s, 'p0');
        expect(view.stats).toBeUndefined();
    });
});
