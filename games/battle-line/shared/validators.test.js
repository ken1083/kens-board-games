import { describe, it, expect } from 'vitest';
import {
    evaluateFormation,
    compareFormations,
    getBestPossibleFormation,
    getAllCards,
    formatCard,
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
    it.each([['ALEXANDER', 10, '10（ALEXANDER）'], ['DARIUS', 10, '10（DARIUS）'], ['COMPANION_CAVALRY', 8, '8（COMPANION）'], ['SHIELD_BEARERS', 3, '3（SHIELD）']])('shows the resolved Fog value for %s', (id, value, label) => {
        const cards = [troop('Black', 1), troop('Orange', 4), morale(id)];
        const before = structuredClone(cards);
        const result = evaluateFormation(cards, 'FOG');
        expect(result.sum).toBe(5 + value);
        expect(formatCard(result.cards.find(card => card.id === id))).toBe(label);
        expect(cards).toEqual(before);
    });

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

describe('Mud proof search keeps deployed cards', () => {
    const pool = [troop('Black', 4), troop('Black', 6), troop('Black', 8), troop('Black', 10),
        troop('Orange', 1), troop('Orange', 4), troop('Orange', 9)];
    const unavailable = available => getAllCards().filter(card => !available.some(candidate => candidate.id === card.id));

    function exhaustiveBest(current, available, env) {
        const needed = (env === 'MUD' ? 4 : 3) - current.length;
        let best = null;
        const search = (chosen, start) => {
            if (chosen.length === needed) {
                const result = evaluateFormation([...current, ...chosen], env);
                if (!best || compareFormations(result, best, []) > 0) best = result;
                return;
            }
            for (let index = start; index < available.length; index++) search([...chosen, available[index]], index + 1);
        };
        search([], 0);
        return best;
    }

    it.each([
        [troop('Black', 1), 25],
        [troop('Black', 2), 26],
        [morale('ALEXANDER'), 34],
        [morale('DARIUS'), 34],
        [morale('COMPANION_CAVALRY'), 32],
        [morale('SHIELD_BEARERS'), 27],
    ].map(([deployed, sum]) => ({ deployed, sum })))('keeps $deployed.id in the strongest flush with sum $sum', ({ deployed, sum }) => {
        const current = [deployed];
        const visible = unavailable(pool);
        const before = structuredClone({ current, visible });
        const result = getBestPossibleFormation(current, visible, 'MUD');
        expect(result.type).toBe(FORMATIONS.BATTALION);
        expect(result.sum).toBe(sum);
        expect(result.cards).toHaveLength(4);
        expect(result.cards.some(card => card.id === deployed.id)).toBe(true);
        const oracle = exhaustiveBest(current, pool, 'MUD');
        expect([result.type.id, result.sum]).toEqual([oracle.type.id, oracle.sum]);
        expect({ current, visible }).toEqual(before);
    });

    it.each([
        ['ALEXANDER', [['Black', 2], ['Black', 3], ['Black', 4]], 'WEDGE', 14, 5],
        ['DARIUS', [['Black', 2], ['Black', 3], ['Black', 4]], 'WEDGE', 14, 5],
        ['COMPANION_CAVALRY', [['Black', 5], ['Black', 6], ['Black', 7]], 'WEDGE', 26, 8],
        ['SHIELD_BEARERS', [['Black', 4], ['Black', 5], ['Black', 6]], 'WEDGE', 18, 3],
        ['ALEXANDER', [['Black', 7], ['Black', 8], ['Black', 9], ['Black', 10]], 'WEDGE', 34, [7, 8, 9, 10]],
        ['SHIELD_BEARERS', [['Black', 1], ['Black', 2], ['Black', 3], ['Black', 4]], 'WEDGE', 10, [1, 2, 3]],
        ['ALEXANDER', [['Black', 2], ['Green', 3], ['Pink', 4]], 'SKIRMISH', 14, 5],
        ['SHIELD_BEARERS', [['Black', 4], ['Green', 5], ['Pink', 6]], 'SKIRMISH', 18, 3],
    ])('retains %s identity in a consecutive proof (%j)', (id, choices, type, sum, value) => {
        const current = [morale(id)];
        const available = choices.map(([suit, number]) => troop(suit, number));
        const before = structuredClone(current);
        const result = getBestPossibleFormation(current, unavailable(available), 'MUD');
        expect(result.type.id).toBe(type);
        expect(result.sum).toBe(sum);
        const assigned = result.cards.find(card => card.id === id);
        expect(assigned).toMatchObject({ type: 'MORALE' });
        expect(Array.isArray(value) ? value : [value]).toContain(assigned.value);
        const additions = result.cards.filter(card => card.type !== 'MORALE');
        expect(additions).toHaveLength(3);
        expect(additions.every(card => available.some(option => option.suit === card.suit && option.value === card.value))).toBe(true);
        expect(current).toEqual(before);
    });

    it.each([
        ['ALEXANDER', 25, 10],
        ['DARIUS', 25, 10],
        ['COMPANION_CAVALRY', 23, 8],
        ['SHIELD_BEARERS', 18, 3],
    ])('resolves deployed %s when the strongest Mud completion is rubble', (id, sum, value) => {
        const current = [morale(id)];
        const available = [troop('Black', 1), troop('Orange', 4), troop('Pink', 10)];
        const visible = unavailable(available);
        const before = structuredClone({ current, visible });
        const result = getBestPossibleFormation(current, visible, 'MUD');
        expect(result.type).toBe(FORMATIONS.RUBBLE);
        expect(result.sum).toBe(sum);
        expect(result.cards).toHaveLength(4);
        expect(result.cards.find(card => card.id === id).value).toBe(value);
        const oracle = exhaustiveBest(current, available, 'MUD');
        expect([result.type.id, result.sum]).toEqual([oracle.type.id, oracle.sum]);
        expect({ current, visible }).toEqual(before);
    });

    it.each([
        [[], [troop('Black', 2), troop('Black', 5), troop('Black', 7), troop('Black', 9)], 'NONE'],
        [[], pool, 'MUD'],
        [[troop('Black', 1)], [troop('Green', 1), troop('Orange', 1), troop('Pink', 1), ...pool.slice(1)], 'MUD'],
    ])('matches exhaustive search while retaining stronger formation priority (%j)', (current, available, env) => {
        const result = getBestPossibleFormation(current, unavailable(available), env);
        const oracle = exhaustiveBest(current, available, env);
        expect([result.type.id, result.sum]).toEqual([oracle.type.id, oracle.sum]);
    });
});

it('formats resolved morale as a troop value followed by only its name in parentheses', () => {
    expect(formatCard({ ...morale('ALEXANDER'), suit: 'Black', value: 5 })).toBe('Black 5（ALEXANDER）');
    expect(formatCard(morale('ALEXANDER'))).toBe('ALEXANDER');
    expect(formatCard(TACTICS_CARDS.MUD)).toBe('MUD');
    expect(formatCard(troop('Black', 5))).toBe('Black 5');
});
