import { describe, it, expect } from 'vitest';
import { getPlayerId, setPlayerId } from './useIdentity.js';

describe('server-issued browser identity', () => {
  it('is unavailable before bootstrap and stable afterward', () => {
    expect(() => getPlayerId()).toThrow(/not initialized/);
    setPlayerId('public-player-id');
    expect(getPlayerId()).toBe('public-player-id');
  });
});
