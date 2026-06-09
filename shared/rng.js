// shared/rng.js
// Deterministic PRNG (mulberry32). Tiny, dependency-free. Dev tooling uses this
// to make engine shuffles/dice reproducible; production passes no rng (Math.random).
export function createRng(seed = 1) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
