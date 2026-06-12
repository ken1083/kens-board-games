import { describe, it, expect } from 'vitest';
import { generateBoard, MALAYSIA_LAND_COORDS, MALAYSIA_MASSES } from './mapGenerator.js';
import { TERRAINS, MAPS } from '../shared/constants.js';
import { vertexKey, verticesOfEdge } from '../shared/hexGeometry.js';

const key = (h) => `${h.q},${h.r}`;
const gen = () => generateBoard({ variant: MAPS.MALAYSIA });

const LAND_TERRAINS = new Set([
    TERRAINS.FOREST, TERRAINS.HILLS, TERRAINS.PASTURE,
    TERRAINS.FIELDS, TERRAINS.MOUNTAINS, TERRAINS.DESERT,
]);

describe('generateBoard — Malaysia variant', () => {
    it('produces 44 land tiles and no bridge (two separate masses)', () => {
        const { map } = gen();
        expect(map).toHaveLength(44);
        for (const h of map) expect(LAND_TERRAINS.has(h.terrain)).toBe(true);
    });

    it('land tiles match the bitmap-derived shape (axial coords)', () => {
        const { map } = gen();
        expect(new Set(map.map(key))).toEqual(new Set(MALAYSIA_LAND_COORDS.map(key)));
    });

    it('adds 2 non-desert non-duplicate bonus terrains (two types at 9×, three at 8×)', () => {
        const { map } = gen();
        const counts = {};
        for (const h of map) counts[h.terrain] = (counts[h.terrain] ?? 0) + 1;
        expect(counts[TERRAINS.DESERT]).toBe(2);
        const resCounts = [TERRAINS.FOREST, TERRAINS.HILLS, TERRAINS.PASTURE, TERRAINS.FIELDS, TERRAINS.MOUNTAINS]
            .map(t => counts[t] ?? 0)
            .sort((a, b) => b - a);
        expect(resCounts).toEqual([9, 9, 8, 8, 8]);
    });

    it('gives every producing tile a legal number, deserts none', () => {
        const { map } = gen();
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

    it('splits into exactly 2 land masses of 22 tiles each', () => {
        expect(MALAYSIA_MASSES).toHaveLength(2);
        for (const mass of MALAYSIA_MASSES) expect(mass).toHaveLength(22);
    });

    it('places exactly one desert on each land mass (never 2 on the same)', () => {
        for (let i = 0; i < 20; i++) {
            const { map } = gen();
            const terrainByKey = new Map(map.map(h => [`${h.q},${h.r}`, h.terrain]));
            for (const mass of MALAYSIA_MASSES) {
                const deserts = mass.filter(c => terrainByKey.get(`${c.q},${c.r}`) === TERRAINS.DESERT);
                expect(deserts).toHaveLength(1);
            }
        }
    });

    it('starts the robber on a desert tile', () => {
        const { map, robberHex } = gen();
        const tile = map.find(h => h.q === robberHex.q && h.r === robberHex.r);
        expect(tile.terrain).toBe(TERRAINS.DESERT);
    });

    it('returns 8 ports: 3 generic 3:1 + one 2:1 per resource', () => {
        const { ports } = gen();
        expect(ports).toHaveLength(8);

        const generic = ports.filter(p => p.ratio === '3:1');
        expect(generic).toHaveLength(3);
        for (const p of generic) expect(p.resource).toBeNull();

        const twoToOne = ports.filter(p => p.ratio === '2:1');
        expect(twoToOne).toHaveLength(5);
        const resources = twoToOne.map(p => p.resource).sort();
        expect(resources).toEqual(['BRICK', 'ORE', 'SHEEP', 'WHEAT', 'WOOD']);
    });

    it('places every port on a sea-hex edge facing the coast (mooring vertices are land vertices)', () => {
        const { map, ports } = gen();
        const landKeys = new Set();
        for (const h of map) {
            for (let v = 0; v < 6; v++) landKeys.add(vertexKey(h.q, h.r, v));
        }
        for (const p of ports) {
            // The port's own (q,r) must be SEA (not a land tile)…
            expect(map.some(h => h.q === p.q && h.r === p.r)).toBe(false);
            // …and both dock moorings must be real land vertices.
            for (const ep of verticesOfEdge(p.q, p.r, p.edge)) {
                expect(landKeys.has(vertexKey(ep.q, ep.r, ep.vertex))).toBe(true);
            }
        }
    });
});
