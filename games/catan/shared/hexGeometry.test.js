import { describe, it, expect } from 'vitest';
import { hexesAtVertex } from './hexGeometry.js';

describe('hexesAtVertex', () => {
    it('returns 3 hexes for an interior vertex', () => {
        // Vertex 0 (top) of hex (0,0) is shared with hexes (0,-1) and (1,-1).
        const out = hexesAtVertex(0, 0, 0);
        const keys = out.map(h => `${h.q},${h.r}`).sort();
        expect(keys).toEqual(['0,-1', '0,0', '1,-1']);
    });

    it('deduplicates: querying any of the 3 representations returns the same set', () => {
        const a = hexesAtVertex(0, 0, 0).map(h => `${h.q},${h.r}`).sort();
        const b = hexesAtVertex(0, -1, 2).map(h => `${h.q},${h.r}`).sort();
        const c = hexesAtVertex(1, -1, 4).map(h => `${h.q},${h.r}`).sort();
        expect(a).toEqual(b);
        expect(b).toEqual(c);
    });
});
