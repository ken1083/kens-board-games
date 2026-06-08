import { describe, it, expect } from 'vitest';
import { validateScenario, assignIds } from './devRegistry.js';

describe('validateScenario', () => {
  const ok = { id: 'x', seats: [{ name: 'A' }, { name: 'B' }], seed: { replay: { actions: [] } } };
  it('accepts a valid replay scenario', () => { expect(validateScenario(ok)).toEqual({ valid: true }); });
  it('accepts a valid state scenario', () => {
    expect(validateScenario({ id: 'y', seats: [{ name: 'A' }], seed: { state: () => ({}) } })).toEqual({ valid: true });
  });
  it('rejects missing id', () => { expect(validateScenario({ ...ok, id: undefined }).valid).toBe(false); });
  it('rejects empty seats', () => { expect(validateScenario({ ...ok, seats: [] }).valid).toBe(false); });
  it('rejects both replay and state', () => {
    expect(validateScenario({ ...ok, seed: { replay: { actions: [] }, state: () => ({}) } }).valid).toBe(false);
  });
  it('rejects neither replay nor state', () => {
    expect(validateScenario({ ...ok, seed: {} }).valid).toBe(false);
  });
});

describe('assignIds', () => {
  it('view/animate: viewer seat gets myId, others get dev-seat-N', () => {
    expect(assignIds(3, { mode: 'view', seat: 1, myId: 'ME' })).toEqual(['dev-seat-0', 'ME', 'dev-seat-2']);
  });
  it('live: host seat 0 gets myId, others come from botIds', () => {
    expect(assignIds(3, { mode: 'live', myId: 'HOST', botIds: ['b1', 'b2'] })).toEqual(['HOST', 'b1', 'b2']);
  });
});
