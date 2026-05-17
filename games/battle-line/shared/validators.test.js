import { describe, it, expect } from 'vitest';
import {
    evaluateFormation,
    compareFormations,
    getBestPossibleFormation,
    getAllCards,
} from './validators.js';
import { FORMATIONS, TACTICS_CARDS } from './constants.js';

// Helpers to keep test cases readable.
const troop = (suit, value) => ({ suit, value, id: `${suit}_${value}` });
const morale = (id) => ({ ...TACTICS_CARDS[id] });

describe('evaluateFormation — 3-card formations (no environment)', () => {
    it('detects WEDGE (straight flush)', () => {
        const cards = [troop('Black', 3), troop('Black', 4), troop('Black', 5)];
        const result = evaluateFormation(cards);
        expect(result.type).toBe(FORMATIONS.WEDGE);
        expect(result.sum).toBe(12);
    });

    it('detects PHALANX (three of a kind)', () => {
        const cards = [troop('Black', 7), troop('Green', 7), troop('Orange', 7)];
        const result = evaluateFormation(cards);
        expect(result.type).toBe(FORMATIONS.PHALANX);
        expect(result.sum).toBe(21);
    });

    it('detects BATTALION (flush, non-consecutive)', () => {
        const cards = [troop('Pink', 1), troop('Pink', 4), troop('Pink', 9)];
        const result = evaluateFormation(cards);
        expect(result.type).toBe(FORMATIONS.BATTALION);
        expect(result.sum).toBe(14);
    });

    it('detects SKIRMISH (straight, mixed suits)', () => {
        const cards = [troop('Black', 2), troop('Green', 3), troop('Orange', 4)];
        const result = evaluateFormation(cards);
        expect(result.type).toBe(FORMATIONS.SKIRMISH);
        expect(result.sum).toBe(9);
    });

    it('falls back to RUBBLE for an unranked combo', () => {
        const cards = [troop('Black', 1), troop('Green', 4), troop('Orange', 9)];
        const result = evaluateFormation(cards);
        expect(result.type).toBe(FORMATIONS.RUBBLE);
        expect(result.sum).toBe(14);
    });

    it('returns RUBBLE when not yet full (size < 3)', () => {
        const cards = [troop('Black', 3), troop('Black', 4)];
        const result = evaluateFormation(cards);
        expect(result.type).toBe(FORMATIONS.RUBBLE);
    });
});

describe('evaluateFormation — wildcards (MORALE)', () => {
    it('ALEXANDER picks the value/suit that maximises the formation', () => {
        // 5-5 + ALEXANDER should resolve to a PHALANX of 5s (sum 15)
        const cards = [troop('Black', 5), troop('Green', 5), morale('ALEXANDER')];
        const result = evaluateFormation(cards);
        expect(result.type).toBe(FORMATIONS.PHALANX);
        expect(result.sum).toBe(15);
    });

    it('COMPANION_CAVALRY is locked to value 8', () => {
        // 7-9 + COMPANION should form a SKIRMISH with sum 24
        const cards = [troop('Black', 7), troop('Green', 9), morale('COMPANION_CAVALRY')];
        const result = evaluateFormation(cards);
        // It can also try a Wedge with 7-8-9 if suit matches; here suits differ → SKIRMISH
        expect(result.type).toBe(FORMATIONS.SKIRMISH);
        expect(result.sum).toBe(24);
    });

    it('SHIELD_BEARERS is restricted to values 1, 2, or 3', () => {
        // 1-2 + SHIELD should form a 1-2-3 SKIRMISH (sum 6)
        const cards = [troop('Black', 1), troop('Green', 2), morale('SHIELD_BEARERS')];
        const result = evaluateFormation(cards);
        expect(result.type).toBe(FORMATIONS.SKIRMISH);
        expect(result.sum).toBe(6);
    });

    it('two wildcards still find the best combo (WEDGE beats higher-sum PHALANX)', () => {
        // Black-10 + ALEXANDER + COMPANION_CAVALRY (locked to 8):
        //   PHALANX of 8s? COMPANION=8, ALEXANDER=8, but only one Black-8 needed; troop is Black-10 → no PHALANX
        //   WEDGE Black 8-9-10 → COMPANION=Black-8, ALEXANDER=Black-9, Black-10 → strength 5, sum 27
        const cards = [troop('Black', 10), morale('ALEXANDER'), morale('COMPANION_CAVALRY')];
        const result = evaluateFormation(cards);
        expect(result.type).toBe(FORMATIONS.WEDGE);
        expect(result.sum).toBe(27);
    });

    it('SHIELD_BEARERS + 1 leader makes a low PHALANX when troops match', () => {
        // Green-3 + Orange-3 + SHIELD_BEARERS (can be 3) → PHALANX of 3s, sum 9
        const cards = [troop('Green', 3), troop('Orange', 3), morale('SHIELD_BEARERS')];
        const result = evaluateFormation(cards);
        expect(result.type).toBe(FORMATIONS.PHALANX);
        expect(result.sum).toBe(9);
    });
});

describe('evaluateFormation — FOG environment', () => {
    it('FOG ignores formation type and only sums values', () => {
        const cards = [troop('Black', 3), troop('Black', 4), troop('Black', 5)];
        const result = evaluateFormation(cards, 'FOG');
        expect(result.type).toBe(FORMATIONS.RUBBLE);
        expect(result.sum).toBe(12);
        expect(result.isFog).toBe(true);
    });

    it('FOG with wildcards maxes their values', () => {
        // 1 + COMPANION (locked 8) + SHIELD (max 3) → 1 + 8 + 3 = 12
        const cards = [troop('Black', 1), morale('COMPANION_CAVALRY'), morale('SHIELD_BEARERS')];
        const result = evaluateFormation(cards, 'FOG');
        expect(result.sum).toBe(12);
        expect(result.isFog).toBe(true);
    });
});

describe('evaluateFormation — MUD environment (4-card formations)', () => {
    it('detects WEDGE of 4', () => {
        const cards = [troop('Black', 2), troop('Black', 3), troop('Black', 4), troop('Black', 5)];
        const result = evaluateFormation(cards, 'MUD');
        expect(result.type).toBe(FORMATIONS.WEDGE);
        expect(result.sum).toBe(14);
    });

    it('detects PHALANX of 4 (four of a kind)', () => {
        const cards = [troop('Black', 6), troop('Green', 6), troop('Orange', 6), troop('Pink', 6)];
        const result = evaluateFormation(cards, 'MUD');
        expect(result.type).toBe(FORMATIONS.PHALANX);
        expect(result.sum).toBe(24);
    });

    it('returns RUBBLE when only 3 cards in MUD (need 4)', () => {
        const cards = [troop('Black', 2), troop('Black', 3), troop('Black', 4)];
        const result = evaluateFormation(cards, 'MUD');
        expect(result.type).toBe(FORMATIONS.RUBBLE);
    });
});

describe('compareFormations', () => {
    const wedge = { type: FORMATIONS.WEDGE, sum: 12, playerId: 'A' };
    const phalanx = { type: FORMATIONS.PHALANX, sum: 30, playerId: 'B' };

    it('higher type strength wins regardless of sum', () => {
        // WEDGE strength 5 beats PHALANX strength 4 even though phalanx has more sum
        expect(compareFormations(wedge, phalanx, [])).toBeGreaterThan(0);
    });

    it('same type, higher sum wins', () => {
        const f1 = { type: FORMATIONS.SKIRMISH, sum: 18, playerId: 'A' };
        const f2 = { type: FORMATIONS.SKIRMISH, sum: 9, playerId: 'B' };
        expect(compareFormations(f1, f2, [])).toBeGreaterThan(0);
    });

    it('tie broken by first-to-complete (earlier index wins)', () => {
        const f1 = { type: FORMATIONS.SKIRMISH, sum: 9, playerId: 'A' };
        const f2 = { type: FORMATIONS.SKIRMISH, sum: 9, playerId: 'B' };
        // A completed first (index 0), B second (index 1) → A wins
        expect(compareFormations(f1, f2, ['A', 'B'])).toBeGreaterThan(0);
        expect(compareFormations(f2, f1, ['A', 'B'])).toBeLessThan(0);
    });

    it('tie with no completedOrder returns 0 (no winner)', () => {
        const f1 = { type: FORMATIONS.SKIRMISH, sum: 9, playerId: 'A' };
        const f2 = { type: FORMATIONS.SKIRMISH, sum: 9, playerId: 'B' };
        expect(compareFormations(f1, f2, [])).toBe(0);
    });

    it('a completed formation beats an incomplete one in tie-breaker', () => {
        const f1 = { type: FORMATIONS.SKIRMISH, sum: 9, playerId: 'A' };
        const f2 = { type: FORMATIONS.SKIRMISH, sum: 9, playerId: 'B' };
        // Only A is in completedOrder; B never completed
        expect(compareFormations(f1, f2, ['A'])).toBeGreaterThan(0);
    });
});

describe('getBestPossibleFormation — proof logic', () => {
    it('returns the actual formation when opponent already full', () => {
        const oppCards = [troop('Black', 3), troop('Black', 4), troop('Black', 5)];
        const result = getBestPossibleFormation(oppCards, [], 'NONE');
        expect(result.type).toBe(FORMATIONS.WEDGE);
        expect(result.sum).toBe(12);
    });

    it('with 2 opponent cards and full deck available, finds the best 1-card completion', () => {
        // Opp has Black-3 and Black-4; best completion is Black-5 → WEDGE 3-4-5 (sum 12)
        // or higher straight flush like Black 4-5-6? No, locked to existing values.
        // Actually with Black-3 + Black-4, the wedge must include them → Black-2-3-4 (sum 9) or Black-3-4-5 (sum 12)
        // Best is 3-4-5 (sum 12).
        const oppCards = [troop('Black', 3), troop('Black', 4)];
        const result = getBestPossibleFormation(oppCards, [], 'NONE');
        expect(result.type).toBe(FORMATIONS.WEDGE);
        expect(result.sum).toBe(12);
    });

    it('marks needed cards as unusable correctly — Black 5 already discarded prevents that wedge', () => {
        const oppCards = [troop('Black', 3), troop('Black', 4)];
        // All Black-5s are gone (only one exists, but be explicit)
        const unusable = [troop('Black', 5)];
        const result = getBestPossibleFormation(oppCards, unusable, 'NONE');
        // Wedge with 5 is impossible; should fall back to 2-3-4 wedge (sum 9)
        expect(result.type).toBe(FORMATIONS.WEDGE);
        expect(result.sum).toBe(9);
    });

    it('falls back to PHALANX/BATTALION/SKIRMISH/RUBBLE if no WEDGE possible', () => {
        // Opp has Black-1 + Green-5; can't be wedge. Best phalanx? need same value, not possible
        // with only 1 card needed. Best is BATTALION? Need same suit; only one of each suit. No.
        // Could form SKIRMISH 3-4-5 with Green-5 fixed value at 5? No, must use both cards.
        // So it has to include Black-1 and Green-5. That can never be SKIRMISH (gap), never PHALANX, never BATTALION.
        // → RUBBLE with the highest 3rd value, which is some 10. Sum 1 + 5 + 10 = 16.
        const oppCards = [troop('Black', 1), troop('Green', 5)];
        const result = getBestPossibleFormation(oppCards, [], 'NONE');
        expect(result.type).toBe(FORMATIONS.RUBBLE);
        expect(result.sum).toBe(16);
    });

    it('needs 3 cards (empty flag): returns the strongest possible across full deck', () => {
        const result = getBestPossibleFormation([], [], 'NONE');
        // Best possible from empty: WEDGE 8-9-10 in any suit → sum 27
        expect(result.type).toBe(FORMATIONS.WEDGE);
        expect(result.sum).toBe(27);
    });

    it('FOG environment: best possible is the 3 highest values in the deck', () => {
        const result = getBestPossibleFormation([], [], 'FOG');
        // Top 3 distinct values are 10, 10, 10 (different suits) → sum 30
        expect(result.sum).toBe(30);
        expect(result.isFog).toBe(true);
    });
});

describe('getAllCards', () => {
    it('builds a 60-card deck (6 suits × 10 values)', () => {
        const deck = getAllCards();
        expect(deck.length).toBe(60);
        const ids = new Set(deck.map(c => c.id));
        expect(ids.size).toBe(60); // all unique
    });
});
