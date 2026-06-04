// Balanced dice — weighted (no-pool) model. Each roll is re-weighted toward
// under-represented totals so the empirical distribution drifts toward the
// theoretical 2d6 triangle, WITHOUT a deterministic deck (the next roll is
// never computable). Includes a statistical simulation proving it is, in fact,
// more balanced than pure random over realistic game lengths.

import { describe, it, expect } from 'vitest';
import {
    DICE_FREQ,
    createDiceBalance,
    totalWeights,
    facesForTotal,
    rollBalanced,
} from './balancedDice.js';

// Deterministic PRNG so the simulation is reproducible (no CI flakiness).
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const THEORETICAL = {};
for (let t = 2; t <= 12; t++) THEORETICAL[t] = DICE_FREQ[t] / 36;

describe('balancedDice · primitives', () => {
    it('createDiceBalance starts at zero counts and zero rolls', () => {
        const b = createDiceBalance();
        expect(b.rolls).toBe(0);
        for (let t = 2; t <= 12; t++) expect(b.counts[t]).toBe(0);
    });

    it('facesForTotal returns a valid pair summing to the total', () => {
        expect(facesForTotal(2, () => 0)).toEqual([1, 1]);
        expect(facesForTotal(12, () => 0)).toEqual([6, 6]);
        for (let t = 2; t <= 12; t++) {
            const [d1, d2] = facesForTotal(t, () => 0.5);
            expect(d1 + d2).toBe(t);
            expect(d1).toBeGreaterThanOrEqual(1);
            expect(d2).toBeLessThanOrEqual(6);
        }
    });

    it('rollBalanced updates counts/rolls and returns consistent faces', () => {
        const b = createDiceBalance();
        const { d1, d2, total } = rollBalanced(b, mulberry32(1));
        expect(total).toBeGreaterThanOrEqual(2);
        expect(total).toBeLessThanOrEqual(12);
        expect(d1 + d2).toBe(total);
        expect(b.rolls).toBe(1);
        expect(b.counts[total]).toBe(1);
    });
});

describe('balancedDice · weighting', () => {
    it('fresh balance weights are proportional to the 2d6 frequencies', () => {
        const w = totalWeights(createDiceBalance());
        // every weight ratio matches FREQ ratio (pure theoretical first roll)
        for (let t = 2; t <= 12; t++) {
            expect(w[t] / w[7]).toBeCloseTo(DICE_FREQ[t] / DICE_FREQ[7], 6);
        }
    });

    it('all totals keep positive weight (never deterministic / starved)', () => {
        // Heavily skewed history: 7 massively over-rolled, 2 never rolled.
        const b = createDiceBalance();
        b.rolls = 100; b.counts[7] = 60; b.counts[2] = 0;
        const w = totalWeights(b);
        for (let t = 2; t <= 12; t++) expect(w[t]).toBeGreaterThan(0);
    });

    it('boosts an under-rolled total relative to an over-rolled one', () => {
        const b = createDiceBalance();
        b.rolls = 36; b.counts[7] = 12; b.counts[2] = 0;  // 7 over, 2 under
        const w = totalWeights(b);
        // 2 (lagging) outweighs 7 (saturated) despite 7's higher base frequency.
        expect(w[2]).toBeGreaterThan(w[7]);
    });
});

// ─── Statistical simulation ───────────────────────────────────────────────
// Sum of squared deviations from the theoretical count, per game.
function gameSSD(counts, n) {
    let ssd = 0;
    for (let t = 2; t <= 12; t++) {
        const expected = THEORETICAL[t] * n;
        const d = (counts[t] || 0) - expected;
        ssd += d * d;
    }
    return ssd;
}

describe('balancedDice · statistical simulation', () => {
    it('converges close to the theoretical distribution over a long run', () => {
        const rng = mulberry32(12345);
        const b = createDiceBalance();
        const N = 60000;
        for (let i = 0; i < N; i++) rollBalanced(b, rng);
        for (let t = 2; t <= 12; t++) {
            const p = b.counts[t] / N;
            // within 8% relative of theoretical for every total
            expect(Math.abs(p - THEORETICAL[t]) / THEORETICAL[t]).toBeLessThan(0.08);
            expect(b.counts[t]).toBeGreaterThan(0);
        }
    });

    it('is measurably MORE balanced than pure random over game-length samples', () => {
        const G = 4000;        // games
        const N = 72;          // rolls per game (a long Catan game)
        const rngB = mulberry32(777);
        const rngR = mulberry32(99999);

        let ssdBalanced = 0;
        for (let g = 0; g < G; g++) {
            const b = createDiceBalance();
            for (let i = 0; i < N; i++) rollBalanced(b, rngB);
            ssdBalanced += gameSSD(b.counts, N);
        }

        let ssdRandom = 0;
        for (let g = 0; g < G; g++) {
            const counts = {};
            for (let i = 0; i < N; i++) {
                const total = (Math.floor(rngR() * 6) + 1) + (Math.floor(rngR() * 6) + 1);
                counts[total] = (counts[total] || 0) + 1;
            }
            ssdRandom += gameSSD(counts, N);
        }

        const meanB = ssdBalanced / G;
        const meanR = ssdRandom / G;
        // Balanced dice should cut deviation from theoretical substantially.
        expect(meanB).toBeLessThan(meanR * 0.6);
    });
});
