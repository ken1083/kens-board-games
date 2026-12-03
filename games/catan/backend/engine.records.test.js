// Every chat record the engine emits must pass the shared Catan schema, or the server drops its descriptor.
// catanEntry validates each record under Vitest, so every engine test checks the records it triggers; these whole
// games played through the turn timer (setup, rolls, discards, robber, gold, end turn) add the private/public split.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import engine from './engine.js';
import { MAPS } from '../shared/constants.js';
import { readCatanRecord, readPublicCatanRecord, CATAN_PRIVATE_RECORDS, CATAN_RECORD_KEYS } from '../shared/feedback.js';

const FOUR = ['Alice', 'Bob', 'Carol', 'Dave'].map((name, i) => ({ playerId: `p${i}`, name }));
/** Small deterministic PRNG so each seed replays the same game. */
const seeded = seed => () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};

function playByTimeouts(map, seed, steps = 250) {
    const rng = seeded(seed);
    const state = engine.initializeGame(FOUR, { settings: { catan: { map, turnLimitSec: 60 } } }, { rng });
    const records = [];
    for (let i = 0; i < steps; i++) {
        const result = engine.processTimeout(state, { rng });
        records.push(...(result?.chatMessages || []).map(entry => ({ entry, private: false })));
        records.push(...(result?.privateMessages || []).map(entry => ({ entry, private: true })));
    }
    return records;
}

describe('Catan chat records', () => {
    it.each([[MAPS.CLASSIC, 1], [MAPS.CLASSIC, 7], [MAPS.FOG_ISLAND, 3], [MAPS.FOG_ISLAND, 11]])('map %s seed %i: every record is valid', (map, seed) => {
        const records = playByTimeouts(map, seed);
        expect(records.length).toBeGreaterThan(50);
        for (const { entry, private: isPrivate } of records) {
            expect(readCatanRecord(entry.message), JSON.stringify(entry)).not.toBeNull();
            expect(typeof entry.text).toBe('string');
            // Private records name the stolen card, so they must never pass the public reader.
            expect(CATAN_PRIVATE_RECORDS.includes(entry.message.code)).toBe(isPrivate);
            if (isPrivate) expect(readPublicCatanRecord(entry.message)).toBeNull();
        }
    });

    it('rejects descriptors with unknown keys, bad values or missing fields', () => {
        const ok = { code: 'catan.bankTrade', params: { name: 'Alice', give: 'WOOD', rate: 4, want: 'ORE' } };
        expect(readCatanRecord(ok)).toEqual(ok);
        expect(readCatanRecord({ code: 'catan.nope', params: {} })).toBeNull();
        expect(readCatanRecord({ ...ok, params: { ...ok.params, give: 'GOLD' } })).toBeNull();
        expect(readCatanRecord({ ...ok, params: { ...ok.params, rate: -1 } })).toBeNull();
        expect(readCatanRecord({ code: 'catan.produced', params: { name: 'Alice', gained: { WOOD: 0 } } })).toBeNull();
        expect(readCatanRecord({ code: 'catan.rolled', params: { name: 'Alice', d1: 3 } })).toBeNull();
        expect(readCatanRecord({ code: 'catan.settlementBuilt', params: { name: '', color: 'red' } })).toBeNull();
        // Extra fields are dropped rather than stored.
        expect(readCatanRecord({ code: 'catan.turnStarted', params: { name: 'Bob', secret: 1 } })).toEqual({ code: 'catan.turnStarted', params: { name: 'Bob' } });
    });

    it('every record key the engine emits has a schema', () => {
        const dir = new URL('./', import.meta.url);
        const keys = fs.readdirSync(dir).filter(file => file.endsWith('.js') && !file.includes('test'))
            .flatMap(file => [...fs.readFileSync(new URL(file, dir), 'utf8').matchAll(/catanEntry\('(\w+)'/g)].map(match => match[1]));
        expect(keys.length).toBeGreaterThan(40);
        for (const key of keys) expect(CATAN_RECORD_KEYS, key).toContain(key);
    });
});
