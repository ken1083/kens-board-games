import { describe, it, expect } from 'vitest';
import { generateBoard, FOG_INNER_KEYS } from './mapGenerator.js';
import { TERRAINS, MAPS } from '../shared/constants.js';

describe('generateBoard — Fog Island variant', () => {
    function gen() {
        return generateBoard({ variant: MAPS.FOG_ISLAND });
    }

    it('produces 31 land tiles in a radius-3-minus-corners shape', () => {
        const { map } = gen();
        expect(map).toHaveLength(31);
        // No corner tile of the radius-3 hex should appear.
        const corners = new Set(['0,-3', '3,-3', '3,0', '0,3', '-3,3', '-3,0']);
        for (const h of map) expect(corners.has(`${h.q},${h.r}`)).toBe(false);
    });

    it('places GOLD under the fog (exactly one tile, in the inner cluster)', () => {
        const { map } = gen();
        const fog = map.filter(h => h.terrain === TERRAINS.FOG);
        expect(fog).toHaveLength(7);

        const goldUnderFog = fog.filter(h => h.hiddenTerrain === TERRAINS.GOLD);
        expect(goldUnderFog).toHaveLength(1);

        const visibleGold = map.filter(h => h.terrain === TERRAINS.GOLD);
        expect(visibleGold).toHaveLength(0);

        for (const h of fog) {
            expect(FOG_INNER_KEYS.has(`${h.q},${h.r}`)).toBe(true);
        }
    });

    it('respects the terrain bag: 7 forest, 7 hills, 5 pasture, 5 fields, 5 mountains, 1 desert, 1 gold', () => {
        const { map } = gen();
        const counts = { FOREST: 0, HILLS: 0, PASTURE: 0, FIELDS: 0, MOUNTAINS: 0, DESERT: 0, GOLD: 0 };
        for (const h of map) {
            const t = h.terrain === TERRAINS.FOG ? h.hiddenTerrain : h.terrain;
            counts[t] = (counts[t] || 0) + 1;
        }
        expect(counts).toEqual({
            FOREST: 7, HILLS: 7, PASTURE: 5, FIELDS: 5, MOUNTAINS: 5, DESERT: 1, GOLD: 1,
        });
    });

    it('keeps the desert in the outer ring (visible), so robber spawns on a real tile', () => {
        const { map, robberHex } = gen();
        const robberTile = map.find(h => h.q === robberHex.q && h.r === robberHex.r);
        expect(robberTile.terrain).toBe(TERRAINS.DESERT);
        expect(FOG_INNER_KEYS.has(`${robberTile.q},${robberTile.r}`)).toBe(false);
    });

    it('assigns a number to every non-desert tile (including fog tiles, hidden)', () => {
        const { map } = gen();
        for (const h of map) {
            const realTerrain = h.terrain === TERRAINS.FOG ? h.hiddenTerrain : h.terrain;
            if (realTerrain === TERRAINS.DESERT) {
                const realNumber = h.terrain === TERRAINS.FOG ? h.hiddenNumber : h.number;
                expect(realNumber).toBeNull();
                continue;
            }
            const realNumber = h.terrain === TERRAINS.FOG ? h.hiddenNumber : h.number;
            expect(realNumber).toBeGreaterThanOrEqual(2);
            expect(realNumber).toBeLessThanOrEqual(12);
            expect(realNumber).not.toBe(7);
        }
    });

    it('places 6 ports on the corner-notch sea hexes, each facing a land tile', () => {
        const { ports, map } = gen();
        expect(ports).toHaveLength(6);
        const landKeys = new Set(map.map(h => `${h.q},${h.r}`));
        const EDGE_OFFSETS = {
            0: [1, -1], 1: [1, 0], 2: [0, 1],
            3: [-1, 1], 4: [-1, 0], 5: [0, -1],
        };
        for (const p of ports) {
            const [dq, dr] = EDGE_OFFSETS[p.edge];
            const target = `${p.q + dq},${p.r + dr}`;
            expect(landKeys.has(target)).toBe(true);
        }
    });

    it('respects the ≤1-per-resource constraint for 2:1 ports', () => {
        // Run many trials to ensure the rule holds across random shuffles.
        for (let i = 0; i < 100; i++) {
            const { ports } = gen();
            const seenResources = new Set();
            for (const p of ports) {
                if (p.ratio !== '2:1') continue;
                expect(seenResources.has(p.resource)).toBe(false);
                seenResources.add(p.resource);
            }
        }
    });

    it('always puts a red number (6 or 8) under the gold tile', () => {
        // Run many trials — gold's token is a coin-flip between 6 and 8.
        const seen = new Set();
        for (let i = 0; i < 100; i++) {
            const { map } = gen();
            const goldFog = map.find(h => h.terrain === TERRAINS.FOG && h.hiddenTerrain === TERRAINS.GOLD);
            expect([6, 8]).toContain(goldFog.hiddenNumber);
            seen.add(goldFog.hiddenNumber);
        }
        // Across 100 trials both 6 and 8 should appear at least once.
        expect(seen.has(6)).toBe(true);
        expect(seen.has(8)).toBe(true);
    });

    it('keeps the full token distribution intact across all 30 producing tiles', () => {
        const { map } = gen();
        const counts = {};
        for (const h of map) {
            const realTerrain = h.terrain === TERRAINS.FOG ? h.hiddenTerrain : h.terrain;
            if (realTerrain === TERRAINS.DESERT) continue;
            const num = h.terrain === TERRAINS.FOG ? h.hiddenNumber : h.number;
            counts[num] = (counts[num] || 0) + 1;
        }
        expect(counts).toEqual({
            2: 2, 3: 3, 4: 4, 5: 3, 6: 3, 8: 3, 9: 3, 10: 4, 11: 3, 12: 2,
        });
    });

    it('falls back to CLASSIC when no variant is passed', () => {
        const { map } = generateBoard();
        expect(map).toHaveLength(19);
        for (const h of map) expect(h.terrain).not.toBe(TERRAINS.FOG);
    });
});
