import { describe, it, expect } from 'vitest';
import { generateBoard } from './mapGenerator.js';
import { TERRAINS, MAPS } from '../shared/constants.js';
import { vertexKey, verticesOfEdge } from '../shared/hexGeometry.js';
import pondMapDef from '../pond.mapdef.json' with { type: 'json' };

const key = (h) => `${h.q},${h.r}`;
const gen = () => generateBoard({ variant: MAPS.POND });

const LAND_TERRAINS = new Set([
    TERRAINS.FOREST, TERRAINS.HILLS, TERRAINS.PASTURE,
    TERRAINS.FIELDS, TERRAINS.MOUNTAINS, TERRAINS.DESERT,
]);

const NEIGHBORS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

function seeded() {
    let s = 0x12345678;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

describe('generateBoard — Pond variant (data-driven mapdef)', () => {
    it('produces 24 land tiles matching the mapdef coords', () => {
        const { map } = gen();
        expect(map).toHaveLength(24);
        expect(new Set(map.map(key))).toEqual(new Set(pondMapDef.land.map(key)));
        for (const h of map) expect(LAND_TERRAINS.has(h.terrain)).toBe(true);
    });

    it('matches the terrainBag distribution (1 desert, no gold)', () => {
        const { map } = gen();
        const counts = {};
        for (const h of map) counts[h.terrain] = (counts[h.terrain] ?? 0) + 1;
        expect(counts[TERRAINS.FOREST]).toBe(5);
        expect(counts[TERRAINS.HILLS]).toBe(4);
        expect(counts[TERRAINS.PASTURE]).toBe(5);
        expect(counts[TERRAINS.FIELDS]).toBe(5);
        expect(counts[TERRAINS.MOUNTAINS]).toBe(4);
        expect(counts[TERRAINS.DESERT]).toBe(1);
        expect(counts[TERRAINS.GOLD] ?? 0).toBe(0);
    });

    it('numbers all 23 producing tiles, desert none, all legal', () => {
        const { map } = gen();
        const numbered = map.filter(h => h.number != null);
        expect(numbered).toHaveLength(23);
        for (const h of map) {
            if (h.terrain === TERRAINS.DESERT) {
                expect(h.number).toBeNull();
            } else {
                expect(h.number).toBeGreaterThanOrEqual(2);
                expect(h.number).toBeLessThanOrEqual(12);
                expect(h.number).not.toBe(7);
            }
        }
    });

    it('includes all 20 declared tokens plus exactly 3 distinct fill tokens', () => {
        const { map } = gen();
        const numbers = map.filter(h => h.number != null).map(h => h.number);
        const declared = [];
        for (const [n, c] of Object.entries(pondMapDef.numberBag)) {
            for (let i = 0; i < c; i++) declared.push(Number(n));
        }
        expect(declared).toHaveLength(20);
        const remaining = numbers.slice();
        for (const d of declared) {
            const idx = remaining.indexOf(d);
            expect(idx).toBeGreaterThanOrEqual(0);
            remaining.splice(idx, 1);
        }
        expect(remaining).toHaveLength(3);
        expect(new Set(remaining).size).toBe(3);
        for (const n of remaining) {
            expect(n).toBeGreaterThanOrEqual(2);
            expect(n).toBeLessThanOrEqual(12);
            expect(n).not.toBe(7);
        }
    });

    it('never places two red (6/8) tokens on adjacent hexes', () => {
        for (let i = 0; i < 25; i++) {
            const { map } = generateBoard({ variant: MAPS.POND, redTokensNotAdjacent: true });
            const byKey = new Map(map.map(h => [key(h), h]));
            for (const h of map) {
                if (h.number !== 6 && h.number !== 8) continue;
                for (const [dq, dr] of NEIGHBORS) {
                    const nb = byKey.get(`${h.q + dq},${h.r + dr}`);
                    if (nb && (nb.number === 6 || nb.number === 8)) {
                        throw new Error(`red ${h.number} at ${key(h)} adjacent to red ${nb.number} at ${key(nb)}`);
                    }
                }
            }
        }
    });

    it('returns 8 ports at the fixed mapdef slots: 3×3:1 + one 2:1 per resource', () => {
        const { ports } = gen();
        expect(ports).toHaveLength(8);
        const slotKey = p => `${p.q},${p.r},${p.edge}`;
        expect(new Set(ports.map(slotKey)))
            .toEqual(new Set(pondMapDef.ports.map(slotKey)));
        const generic = ports.filter(p => p.ratio === '3:1');
        expect(generic).toHaveLength(3);
        for (const p of generic) expect(p.resource).toBeNull();
        const twoToOne = ports.filter(p => p.ratio === '2:1');
        expect(twoToOne).toHaveLength(5);
        expect(twoToOne.map(p => p.resource).sort())
            .toEqual(['BRICK', 'ORE', 'SHEEP', 'WHEAT', 'WOOD']);
    });

    it('places every port on a sea-hex edge facing the coast', () => {
        const { map, ports } = gen();
        const landKeys = new Set();
        for (const h of map) for (let v = 0; v < 6; v++) landKeys.add(vertexKey(h.q, h.r, v));
        for (const p of ports) {
            expect(map.some(h => h.q === p.q && h.r === p.r)).toBe(false);
            for (const ep of verticesOfEdge(p.q, p.r, p.edge)) {
                expect(landKeys.has(vertexKey(ep.q, ep.r, ep.vertex))).toBe(true);
            }
        }
    });

    it('starts the robber on the desert tile', () => {
        const { map, robberHex } = gen();
        const tile = map.find(h => h.q === robberHex.q && h.r === robberHex.r);
        expect(tile.terrain).toBe(TERRAINS.DESERT);
    });

    it('is deterministic under a seeded rng', () => {
        const a = generateBoard({ variant: MAPS.POND, rng: seeded() });
        const b = generateBoard({ variant: MAPS.POND, rng: seeded() });
        expect(a).toEqual(b);
    });
});
