import { expect, it } from 'vitest';
import { normalizeScenarioOptions } from './devRegistry.js';

const scenario = {
  id: 'default-two', playerCount: { min: 2, max: 4, default: 2 },
  seats: ['You', 'Mira', 'Taro', 'Amina'].map(name => ({ name })),
  seed: { replay: { actions: [] } },
};

it('keeps the original two-player default while allowing up to four players', () => {
  expect(normalizeScenarioOptions(scenario).players).toBe(2);
});
