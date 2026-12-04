// Unit tests for the pure longest-road algorithm + holder/transfer logic.
// Realistic 5+ edge chains use the 6 perimeter edges of hex (0,0):
//   e0:v0-v1, e1:v1-v2, e2:v2-v3, e3:v3-v4, e4:v4-v5, e5:v5-v0.
// A chain of e0..e4 (5 edges) visits v0→v1→v2→v3→v4→v5 → length 5.
// Putting all 6 perimeter edges in gives length 6 (a single cycle).

import { describe, it, expect } from 'vitest';
import { longestRoadFor, updateLongestRoad } from './longestRoad.js';
import { chatText } from './testChat.js';

function emptyState(playerCount = 2) {
    const colors = ['red', 'blue', 'orange', 'purple'];
    return {
        roads:        [],
        settlements:  [],
        cities:       [],
        longestRoad:  { holderId: null, length: 0 },
        players: Array.from({ length: playerCount }, (_, i) => ({
            id:    `p${i}`,
            name:  `P${i}`,
            color: colors[i],
            score: 0,
        })),
    };
}

function chain(color, edgeCount) {
    const roads = [];
    for (let e = 0; e < edgeCount; e++) {
        roads.push({ q: 0, r: 0, edge: e, color });
    }
    return roads;
}

describe('longestRoadFor', () => {
    it('returns 0 when player has no roads', () => {
        const s = emptyState();
        expect(longestRoadFor(s, 'red')).toBe(0);
    });

    it('returns 1 for a single road', () => {
        const s = emptyState();
        s.roads = [{ q: 0, r: 0, edge: 0, color: 'red' }];
        expect(longestRoadFor(s, 'red')).toBe(1);
    });

    it('returns 5 for a 5-edge straight chain', () => {
        const s = emptyState();
        s.roads = chain('red', 5);   // e0..e4
        expect(longestRoadFor(s, 'red')).toBe(5);
    });

    it('returns 6 for the full hex perimeter (closed cycle of 6 edges)', () => {
        const s = emptyState();
        s.roads = chain('red', 6);   // e0..e5
        expect(longestRoadFor(s, 'red')).toBe(6);
    });

    it('opponent settlement at interior vertex cuts the chain', () => {
        const s = emptyState();
        s.roads = chain('red', 5);
        // Block v2 (between e1 and e2) with a blue settlement.
        s.settlements.push({ q: 0, r: 0, vertex: 2, color: 'blue' });
        // Segments: v0-v1-v2 (length 2) and v2-v3-v4-v5 (length 3).
        expect(longestRoadFor(s, 'red')).toBe(3);
    });

    it('own settlement at interior vertex does NOT cut the chain', () => {
        const s = emptyState();
        s.roads = chain('red', 5);
        s.settlements.push({ q: 0, r: 0, vertex: 2, color: 'red' });
        expect(longestRoadFor(s, 'red')).toBe(5);
    });

    it('opponent city has the same blocking effect as a settlement', () => {
        const s = emptyState();
        s.roads = chain('red', 5);
        s.cities.push({ q: 0, r: 0, vertex: 3, color: 'blue' });
        // Segments: e0-e1-e2 (length 3) ends at blocked v3; e3-e4 (length 2) starts at blocked v3.
        expect(longestRoadFor(s, 'red')).toBe(3);
    });

    it('ignores roads of other colors', () => {
        const s = emptyState();
        s.roads = [
            ...chain('red', 3),
            { q: 0, r: 0, edge: 3, color: 'blue' },
        ];
        expect(longestRoadFor(s, 'red')).toBe(3);
        expect(longestRoadFor(s, 'blue')).toBe(1);
    });
});

describe('updateLongestRoad — award + transfer', () => {
    it('no-op when nobody has ≥ 5 roads', () => {
        const s = emptyState();
        s.roads = chain('red', 4);
        const msgs = chatText(updateLongestRoad(s));
        expect(msgs).toEqual([]);
        expect(s.longestRoad).toEqual({ holderId: null, length: 0 });
        expect(s.players[0].score).toBe(0);
    });

    it('awards title + 2 VP when a player first reaches 5', () => {
        const s = emptyState();
        s.roads = chain('red', 5);
        const msgs = chatText(updateLongestRoad(s));
        expect(s.longestRoad).toEqual({ holderId: 'p0', length: 5 });
        expect(s.players[0].score).toBe(2);
        expect(msgs[0]).toContain('获得最长路');
    });

    it('tied opponent does NOT take title (ties keep holder)', () => {
        const s = emptyState();
        s.longestRoad = { holderId: 'p0', length: 5 };
        s.players[0].score = 2;
        s.roads = [
            ...chain('red', 5),
            // 5 blue edges on a different hex won't share vertices → independent chain.
            ...chain('blue', 5).map(r => ({ ...r, q: 3, r: 0 })),
        ];
        const msgs = chatText(updateLongestRoad(s));
        expect(s.longestRoad.holderId).toBe('p0');
        expect(s.players[0].score).toBe(2);
        expect(s.players[1].score).toBe(0);
        expect(msgs).toEqual([]);
    });

    it('strictly-longer opponent takes the title', () => {
        const s = emptyState();
        s.longestRoad = { holderId: 'p0', length: 5 };
        s.players[0].score = 2;
        s.roads = [
            ...chain('red', 5),
            ...chain('blue', 6).map(r => ({ ...r, q: 3, r: 0 })),
        ];
        const msgs = chatText(updateLongestRoad(s));
        expect(s.longestRoad).toEqual({ holderId: 'p1', length: 6 });
        expect(s.players[0].score).toBe(0);   // -2
        expect(s.players[1].score).toBe(2);   // +2
        expect(msgs.some(m => m.includes('P1') && m.includes('获得最长路'))).toBe(true);
    });

    it('holder drops below 5 → title removed (no transfer)', () => {
        const s = emptyState();
        s.longestRoad = { holderId: 'p0', length: 5 };
        s.players[0].score = 2;
        s.roads = chain('red', 5);
        // Opponent cuts: settlement at v2.
        s.settlements.push({ q: 0, r: 0, vertex: 2, color: 'blue' });
        // Red's longest is now 3; blue has no roads.
        const msgs = chatText(updateLongestRoad(s));
        expect(s.longestRoad).toEqual({ holderId: null, length: 0 });
        expect(s.players[0].score).toBe(0);
        expect(msgs.some(m => m.includes('失去最长路'))).toBe(true);
    });

    it('two opponents tied at strict max → no holder', () => {
        const s = emptyState(3);
        s.longestRoad = { holderId: null, length: 0 };
        s.roads = [
            ...chain('blue',   5).map(r => ({ ...r, q:  3, r: 0 })),
            ...chain('orange', 5).map(r => ({ ...r, q: -3, r: 0 })),
        ];
        const msgs = chatText(updateLongestRoad(s));
        expect(s.longestRoad).toEqual({ holderId: null, length: 0 });
        expect(s.players[1].score).toBe(0);
        expect(s.players[2].score).toBe(0);
        expect(msgs).toEqual([]);
    });
});
