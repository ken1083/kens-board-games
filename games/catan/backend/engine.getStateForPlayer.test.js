// Phase 9 · per-viewer state redaction.
// engine.getStateForPlayer must:
//   • leave the viewer's own slot untouched
//   • zero out opponent resources/devCards and add count fallbacks
//   • hide the dev deck contents, exposing only devDeckRemaining
//   • show pendingTrade only to its participants

import { describe, it, expect } from 'vitest';
import engine from './engine.js';
import { DEV_CARDS } from '../shared/constants.js';

function makeState() {
    const s = engine.initializeGame(
        [
            { playerId: 'p0', name: 'Alice' },
            { playerId: 'p1', name: 'Bob' },
            { playerId: 'p2', name: 'Carol' },
        ],
        {},
        { rng: () => 0 },
    );
    // Populate hidden info we want to verify gets redacted.
    s.players[0].resources = { WOOD: 1, BRICK: 2, SHEEP: 0, WHEAT: 3, ORE: 0 };
    s.players[1].resources = { WOOD: 4, BRICK: 0, SHEEP: 1, WHEAT: 0, ORE: 0 };
    s.players[2].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 7 };
    s.players[1].devCards = [
        { type: DEV_CARDS.KNIGHT, boughtThisTurn: false },
        { type: DEV_CARDS.VP,     boughtThisTurn: false },
    ];
    return s;
}

describe('getStateForPlayer · resource picker privacy', () => {
    it.each(['off', 'fully-hidden', 'half-hidden'])('pickers use the existing bank view in %s mode', hiddenBank => {
        const s = makeState();
        s.phase = 'MAIN_PHASE';
        s.currentPlayerIndex = 0;
        s.settings.hiddenBank = hiddenBank;
        s.bank = { WOOD: 1, BRICK: 0, SHEEP: 9, WHEAT: 19, ORE: 0 };
        s.players[0].devCards = [{ type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false }];
        s.pendingGoldChoices = { p1: 2 };
        s.resourceChoiceLimits = { WOOD: 99 }; // Must never pass through from stored state.
        const view = engine.getStateForPlayer(s, 'p0');
        expect(view.resourceChoiceLimits).toBeUndefined();
        if (hiddenBank === 'fully-hidden') expect(view.bank).toEqual({ WOOD: null, BRICK: 0, SHEEP: null, WHEAT: null, ORE: 0 });
        if (hiddenBank === 'half-hidden') expect(view.bank.WOOD.label).toBe('1-4');
        expect(engine.getStateForPlayer(s, 'p1').resourceChoiceLimits).toBeUndefined();
        expect(engine.getStateForPlayer(s, 'p2').resourceChoiceLimits).toBeUndefined();
        expect(engine.getStateForPlayer(s, null).resourceChoiceLimits).toBeUndefined();
        s.turnFlags.devCardPlayed = true;
        expect(engine.getStateForPlayer(s, 'p0').resourceChoiceLimits).toBeUndefined();
        expect(s.bank.SHEEP).toBe(9);
        if (hiddenBank !== 'off') {
            s.bank.WOOD = 2;
            expect(engine.getStateForPlayer(s, 'p0').bank).toEqual(view.bank);
        }
    });
});

describe('getStateForPlayer · self view', () => {
    it("returns the viewer's own resources and devCards unfiltered", () => {
        const s = makeState();
        s.players[0].devCards = [{ type: DEV_CARDS.MONOPOLY, boughtThisTurn: false }];
        const view = engine.getStateForPlayer(s, 'p0');
        const self = view.players.find(p => p.id === 'p0');
        expect(self.resources).toEqual(s.players[0].resources);
        expect(self.devCards).toEqual(s.players[0].devCards);
        // No need for cardCount/devCardCount on self.
        expect(self.cardCount).toBeUndefined();
        expect(self.devCardCount).toBeUndefined();
    });
});

describe('getStateForPlayer · opponent redaction', () => {
    it('opponents have zero resources + cardCount total', () => {
        const s = makeState();
        const view = engine.getStateForPlayer(s, 'p0');
        const bob = view.players.find(p => p.id === 'p1');
        expect(bob.resources).toEqual({ WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 });
        expect(bob.cardCount).toBe(5);   // 4 + 1
        const carol = view.players.find(p => p.id === 'p2');
        expect(carol.cardCount).toBe(7);
    });

    it('opponents have empty devCards + devCardCount = unplayed count', () => {
        const s = makeState();
        const view = engine.getStateForPlayer(s, 'p0');
        const bob = view.players.find(p => p.id === 'p1');
        expect(bob.devCards).toEqual([]);
        expect(bob.devCardCount).toBe(2);
    });

    it('public per-player fields (score / color / knightsPlayed / piecesLeft) stay visible', () => {
        const s = makeState();
        s.players[1].score = 4;
        s.players[1].knightsPlayed = 2;
        s.players[1].piecesLeft = { ROAD: 13, SETTLEMENT: 3, CITY: 4 };
        const view = engine.getStateForPlayer(s, 'p0');
        const bob = view.players.find(p => p.id === 'p1');
        expect(bob.score).toBe(4);
        expect(bob.color).toBe('blue');
        expect(bob.knightsPlayed).toBe(2);
        expect(bob.piecesLeft).toEqual({ ROAD: 13, SETTLEMENT: 3, CITY: 4 });
    });
});

describe('getStateForPlayer · devDeck', () => {
    it('drops devDeck contents, exposes devDeckRemaining', () => {
        const s = makeState();
        s.devDeck = [DEV_CARDS.KNIGHT, DEV_CARDS.MONOPOLY, DEV_CARDS.VP];
        const view = engine.getStateForPlayer(s, 'p0');
        expect(view.devDeck).toBeUndefined();
        expect(view.devDeckRemaining).toBe(3);
    });

    it('empty deck → devDeckRemaining = 0', () => {
        const s = makeState();
        s.devDeck = [];
        const view = engine.getStateForPlayer(s, 'p0');
        expect(view.devDeckRemaining).toBe(0);
    });
});

describe('getStateForPlayer · hiddenBank variant', () => {
    it('fully-hidden mode: non-zero bank counts → null, empty → 0', () => {
        const s = makeState();
        s.settings = { ...s.settings, hiddenBank: 'fully-hidden' };
        s.bank = { WOOD: 14, BRICK: 0, SHEEP: 17, WHEAT: 16, ORE: 13 };
        s.devDeck = [DEV_CARDS.KNIGHT, DEV_CARDS.VP];
        const view = engine.getStateForPlayer(s, 'p0');
        expect(view.bank).toEqual({ WOOD: null, BRICK: 0, SHEEP: null, WHEAT: null, ORE: null });
        expect(view.devDeckRemaining).toBeNull();
    });

    it('fully-hidden mode: empty dev deck still surfaces as 0 (not null)', () => {
        const s = makeState();
        s.settings = { ...s.settings, hiddenBank: 'fully-hidden' };
        s.devDeck = [];
        const view = engine.getStateForPlayer(s, 'p0');
        expect(view.devDeckRemaining).toBe(0);
    });

    it('half-hidden mode: per-resource counts bucket into { available, bucket, label }', () => {
        const s = makeState();
        s.settings = { ...s.settings, hiddenBank: 'half-hidden' };
        s.bank = { WOOD: 14, BRICK: 0, SHEEP: 17, WHEAT: 4, ORE: 9 };
        s.devDeck = new Array(22).fill(DEV_CARDS.KNIGHT);
        const view = engine.getStateForPlayer(s, 'p0');
        expect(view.bank.WOOD).toEqual({ available: true,  bucket: 3, label: '10-14' });
        expect(view.bank.BRICK).toEqual({ available: false, bucket: 0, label: '空'    });
        expect(view.bank.SHEEP).toEqual({ available: true,  bucket: 4, label: '15-19' });
        expect(view.bank.WHEAT).toEqual({ available: true,  bucket: 1, label: '1-4'   });
        expect(view.bank.ORE).toEqual({ available: true,  bucket: 2, label: '5-9'   });
        // Dev deck has its own bucket (20-25) for the full-deck range.
        expect(view.devDeckRemaining).toEqual({ available: true, bucket: 5, label: '20-25' });
    });

    it('half-hidden mode: empty dev deck is still bucket 0 / "空"', () => {
        const s = makeState();
        s.settings = { ...s.settings, hiddenBank: 'half-hidden' };
        s.devDeck = [];
        const view = engine.getStateForPlayer(s, 'p0');
        expect(view.devDeckRemaining).toEqual({ available: false, bucket: 0, label: '空' });
    });

    it('legacy enum names: range buckets, full hides', () => {
        const s = makeState();
        s.settings = { ...s.settings, hiddenBank: 'range' };
        s.bank = { WOOD: 14, BRICK: 0, SHEEP: 17, WHEAT: 16, ORE: 13 };
        let view = engine.getStateForPlayer(s, 'p0');
        expect(view.bank.WOOD).toEqual({ available: true, bucket: 3, label: '10-14' });
        s.settings = { ...s.settings, hiddenBank: 'full' };
        view = engine.getStateForPlayer(s, 'p0');
        expect(view.bank).toEqual({ WOOD: null, BRICK: 0, SHEEP: null, WHEAT: null, ORE: null });
    });

    it('legacy boolean hiddenBank: true still hides like fully-hidden mode', () => {
        const s = makeState();
        s.settings = { ...s.settings, hiddenBank: true };
        s.bank = { WOOD: 14, BRICK: 0, SHEEP: 17, WHEAT: 16, ORE: 13 };
        const view = engine.getStateForPlayer(s, 'p0');
        expect(view.bank).toEqual({ WOOD: null, BRICK: 0, SHEEP: null, WHEAT: null, ORE: null });
    });

    it('does not affect the engine-side bank object (only the broadcast)', () => {
        const s = makeState();
        s.settings = { ...s.settings, hiddenBank: 'half-hidden' };
        s.bank = { WOOD: 14, BRICK: 0, SHEEP: 17, WHEAT: 16, ORE: 13 };
        engine.getStateForPlayer(s, 'p0');
        expect(s.bank).toEqual({ WOOD: 14, BRICK: 0, SHEEP: 17, WHEAT: 16, ORE: 13 });
    });

    it('off mode: no redaction', () => {
        const s = makeState();
        s.bank = { WOOD: 14, BRICK: 0, SHEEP: 17, WHEAT: 16, ORE: 13 };
        s.devDeck = [DEV_CARDS.KNIGHT];
        const view = engine.getStateForPlayer(s, 'p0');
        expect(view.bank).toEqual({ WOOD: 14, BRICK: 0, SHEEP: 17, WHEAT: 16, ORE: 13 });
        expect(view.devDeckRemaining).toBe(1);
    });
});

describe('getStateForPlayer · pendingTrade visibility', () => {
    function withTrade(targetIds) {
        const s = makeState();
        s.pendingTrade = {
            proposerId: 'p0',
            give:       { WOOD: 1 },
            want:       { ORE: 1 },
            targetIds,
            responses:  { p1: 'accept' },
        };
        return s;
    }

    it('a viewer who can see the trade also sees the responses map', () => {
        const s = withTrade(null);
        const view = engine.getStateForPlayer(s, 'p2');
        expect(view.pendingTrade.responses).toEqual({ p1: 'accept' });
    });

    it('proposer always sees the trade', () => {
        const s = withTrade(['p1']);
        const view = engine.getStateForPlayer(s, 'p0');
        expect(view.pendingTrade).toEqual(s.pendingTrade);
    });

    it('listed target sees the trade', () => {
        const s = withTrade(['p1']);
        const view = engine.getStateForPlayer(s, 'p1');
        expect(view.pendingTrade).toEqual(s.pendingTrade);
    });

    it('non-target opponent does NOT see the trade', () => {
        const s = withTrade(['p1']);
        const view = engine.getStateForPlayer(s, 'p2');
        expect(view.pendingTrade).toBeUndefined();
    });

    it('broadcast trade (targetIds=null) is visible to everyone', () => {
        const s = withTrade(null);
        for (const pid of ['p0', 'p1', 'p2']) {
            const view = engine.getStateForPlayer(s, pid);
            expect(view.pendingTrade).toEqual(s.pendingTrade);
        }
    });

    it('spectator (viewerId=null) does not see a targeted trade', () => {
        const s = withTrade(['p1']);
        const view = engine.getStateForPlayer(s, null);
        expect(view.pendingTrade).toBeUndefined();
    });
});

describe('getStateForPlayer · bank visibility', () => {
    it('exposes the authoritative bank to every viewer (not redacted)', () => {
        const s = makeState();
        s.bank = { WOOD: 13, BRICK: 11, SHEEP: 14, WHEAT: 11, ORE: 12 };
        for (const viewerId of ['p0', 'p1', 'p2', null]) {
            const view = engine.getStateForPlayer(s, viewerId);
            expect(view.bank).toEqual({ WOOD: 13, BRICK: 11, SHEEP: 14, WHEAT: 11, ORE: 12 });
        }
    });
});

describe('getStateForPlayer · stats redaction', () => {
    it('drops running stats (diceRolls + production) from the broadcast', () => {
        const s = makeState();
        s.stats.diceRolls = [{ d1: 1, d2: 1, total: 2 }];
        s.stats.production.p1 = { WOOD: 5, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        const view = engine.getStateForPlayer(s, 'p0');
        expect(view.stats).toBeUndefined();
    });

    it('endGameStats (set on victory) is left intact', () => {
        const s = makeState();
        s.endGameStats = { diceCounts: { 8: 1 }, production: {}, vpBreakdown: {} };
        const view = engine.getStateForPlayer(s, 'p0');
        expect(view.endGameStats).toEqual(s.endGameStats);
    });
});

describe('getStateForPlayer · spectator view', () => {
    it.each([null, 'spectator'])('redacts private inventory for spectator %s throughout the game', viewerId => {
        const s = makeState();
        s.pendingTrade = { proposerId: 'p0', targetIds: ['p1'], give: { WOOD: 1 }, want: { ORE: 1 } };
        for (const phase of ['SETUP_ROUND_1', 'WAIT_DISCARD', 'MOVE_ROBBER', 'MAIN_PHASE', 'END_GAME']) {
            s.phase = phase;
            const view = engine.getStateForPlayer(s, viewerId);
            expect(view.devDeck).toBeUndefined();
            expect(view.stats).toBeUndefined();
            expect(view.pendingTrade).toBeUndefined();
            for (let i = 0; i < view.players.length; i++) {
                expect(view.players[i].resources).toEqual({ WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 });
                expect(view.players[i].devCards).toEqual([]);
                expect(view.players[i].cardCount).toBe(Object.values(s.players[i].resources).reduce((a, b) => a + b, 0));
                expect(view.players[i].devCardCount).toBe(s.players[i].devCards.length);
            }
        }
    });

    it.each(['off', 'half-hidden', 'fully-hidden'])('spectators get the same public bank and fog limits in %s mode', hiddenBank => {
        const s = makeState();
        s.settings.hiddenBank = hiddenBank;
        s.map.push({ terrain: 'FOG', hiddenTerrain: 'GOLD', hiddenNumber: 8 });
        s.pendingTrade = { proposerId: 'p0', targetIds: null, give: { WOOD: 1 }, want: { ORE: 1 } };
        const view = engine.getStateForPlayer(s, 'spectator');
        const playerView = engine.getStateForPlayer(s, 'p1');
        expect(view.bank).toEqual(playerView.bank);
        expect(view.devDeckRemaining).toEqual(playerView.devDeckRemaining);
        expect(view.map.at(-1)).toEqual({ terrain: 'FOG' });
        expect(view.pendingTrade).toEqual(s.pendingTrade);
        expect(s.map.at(-1).hiddenTerrain).toBe('GOLD');
    });

    it('null viewerId redacts every player', () => {
        const s = makeState();
        const view = engine.getStateForPlayer(s, null);
        for (const p of view.players) {
            expect(p.cardCount).toBeDefined();
            expect(p.devCardCount).toBeDefined();
            expect(p.devCards).toEqual([]);
        }
    });
});

describe('getStateForPlayer · isolation', () => {
    it("does not mutate the original gameState", () => {
        const s = makeState();
        const beforeBobResources = { ...s.players[1].resources };
        const beforeDeckLength = s.devDeck.length;
        engine.getStateForPlayer(s, 'p0');
        expect(s.players[1].resources).toEqual(beforeBobResources);
        expect(s.devDeck.length).toBe(beforeDeckLength);
    });
});
