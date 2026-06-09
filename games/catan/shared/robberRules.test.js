// Strict friendly-robber predicates — shared by the engine (validation) and
// the frontend (drag-layer gating).

import { describe, it, expect } from 'vitest';
import {
    FRIENDLY_ROBBER_VP_THRESHOLD,
    isProtected,
    isFriendlyRobberLegal,
    isLegalRobberTarget,
    hasLegalRobberTarget,
} from './robberRules.js';

// Hexes are placed far apart so no vertices are shared between them.
function buildState(friendlyRobber) {
    return {
        settings: { friendlyRobber },
        robberHex: { q: 0, r: 5 },               // current robber spot (empty hex D)
        map: [
            { q: 0, r: 0, terrain: 'FOREST', number: 6 },   // A — protected opp building
            { q: 5, r: 0, terrain: 'FIELDS', number: 8 },   // B — non-protected opp building
            { q: 10, r: 0, terrain: 'HILLS', number: 4 },   // C — empty
            { q: 0, r: 5, terrain: 'PASTURE', number: 9 },  // D — current robber hex
        ],
        players: [
            { id: 'me', color: 'red', score: 5 },      // current player
            { id: 'weak', color: 'blue', score: 2 },   // protected (≤ 2)
            { id: 'rich', color: 'orange', score: 4 },  // not protected
        ],
        settlements: [
            { q: 0, r: 0, vertex: 0, color: 'blue' },     // weak opp on hex A
            { q: 5, r: 0, vertex: 0, color: 'orange' },    // rich opp on hex B
        ],
        cities: [],
    };
}

describe('isProtected', () => {
    it('threshold is 2 victory points', () => {
        expect(FRIENDLY_ROBBER_VP_THRESHOLD).toBe(2);
    });
    it('protects players at or below the threshold', () => {
        expect(isProtected({ score: 2 })).toBe(true);
        expect(isProtected({ score: 0 })).toBe(true);
        expect(isProtected({ score: 3 })).toBe(false);
    });
});

describe('isFriendlyRobberLegal', () => {
    it('always legal when friendly robber is off', () => {
        const s = buildState(false);
        expect(isFriendlyRobberLegal(s, 'me', 0, 0)).toBe(true);  // protected hex, but rule off
    });

    it('forbids a hex touching a protected opponent building', () => {
        const s = buildState(true);
        expect(isFriendlyRobberLegal(s, 'me', 0, 0)).toBe(false);
    });

    it('allows a hex touching only a non-protected opponent', () => {
        const s = buildState(true);
        expect(isFriendlyRobberLegal(s, 'me', 5, 0)).toBe(true);
    });

    it('allows an empty hex', () => {
        const s = buildState(true);
        expect(isFriendlyRobberLegal(s, 'me', 10, 0)).toBe(true);
    });

    it("applies to ALL members incl. self — forbids a hex touching own protected building", () => {
        const s = buildState(true);
        s.players[0].score = 1;                         // me is protected
        s.settlements.push({ q: 10, r: 0, vertex: 0, color: 'red' }); // my own building on C
        expect(isFriendlyRobberLegal(s, 'me', 10, 0)).toBe(false);
    });

    it("allows a hex touching own building when self is NOT protected", () => {
        const s = buildState(true);
        s.players[0].score = 5;                         // me not protected
        s.settlements.push({ q: 10, r: 0, vertex: 0, color: 'red' });
        expect(isFriendlyRobberLegal(s, 'me', 10, 0)).toBe(true);
    });
});

describe('isLegalRobberTarget', () => {
    it('rejects the current robber hex (must move)', () => {
        const s = buildState(true);
        expect(isLegalRobberTarget(s, 'me', 0, 5)).toBe(false);
    });
    it('rejects a hex not on the map', () => {
        const s = buildState(true);
        expect(isLegalRobberTarget(s, 'me', 99, 99)).toBe(false);
    });
    it('accepts a legal non-protected hex', () => {
        const s = buildState(true);
        expect(isLegalRobberTarget(s, 'me', 5, 0)).toBe(true);
    });
    it('rejects a protected hex under friendly robber', () => {
        const s = buildState(true);
        expect(isLegalRobberTarget(s, 'me', 0, 0)).toBe(false);
    });
    it('rejects a fog tile (Fog Island) even when otherwise legal', () => {
        const s = buildState(true);
        // Turn an empty, non-protected hex into FOG and confirm it's rejected.
        s.map.find(h => h.q === 10 && h.r === 0).terrain = 'FOG';
        expect(isLegalRobberTarget(s, 'me', 10, 0)).toBe(false);
    });
});

describe('hasLegalRobberTarget', () => {
    it('true when at least one legal hex exists (B and C here)', () => {
        const s = buildState(true);
        expect(hasLegalRobberTarget(s, 'me')).toBe(true);
    });

    it('false when every non-current hex touches a protected opponent', () => {
        const s = buildState(true);
        // Make B and C also touch protected players; leave only D (current) clear.
        s.players[2].score = 2;                               // rich → now protected
        s.settlements.push({ q: 10, r: 0, vertex: 0, color: 'blue' }); // protected on C
        expect(hasLegalRobberTarget(s, 'me')).toBe(false);
    });
});
