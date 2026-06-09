// shared/rng.test.mjs
import { describe, it, expect } from 'vitest';
import { createRng } from './rng.js';

describe('createRng', () => {
  it('is deterministic for the same seed', () => {
    const a = createRng(42); const b = createRng(42);
    const seqA = Array.from({ length: 5 }, () => a());
    const seqB = Array.from({ length: 5 }, () => b());
    expect(seqA).toEqual(seqB);
  });
  it('produces different sequences for different seeds', () => {
    const a = createRng(1); const b = createRng(2);
    expect(a()).not.toEqual(b());
  });
  it('returns floats in [0, 1)', () => {
    const r = createRng(7);
    for (let i = 0; i < 100; i++) { const v = r(); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
  });
});
