import { describe, it, expect } from 'vitest';
import {
  assignIds,
  findCanonicalGame,
  filterScenarios,
  getScenarioModes,
  normalizeScenarioOptions,
  normalizeScenarioSearchParams,
  validateScenario,
} from './devRegistry.js';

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
  it('keeps a spectator identity outside every game seat', () => {
    expect(assignIds(3, { mode: 'view', seat: 'spectator', myId: 'ME' }))
      .toEqual(['dev-seat-0', 'dev-seat-1', 'dev-seat-2']);
  });
  it('view/animate: viewer seat gets myId, others get dev-seat-N', () => {
    expect(assignIds(3, { mode: 'view', seat: 1, myId: 'ME' })).toEqual(['dev-seat-0', 'ME', 'dev-seat-2']);
  });
  it('live: host seat 0 gets myId, others come from botIds', () => {
    expect(assignIds(3, { mode: 'live', myId: 'HOST', botIds: ['b1', 'b2'] })).toEqual(['HOST', 'b1', 'b2']);
  });
});

describe('getScenarioModes', () => {
  it('only exposes modes that can do useful work', () => {
    expect(getScenarioModes({ seed: { state: () => ({}) } })).toEqual(['view']);
    expect(getScenarioModes({ seed: { replay: { actions: [] } } })).toEqual(['view']);
    expect(getScenarioModes({ seed: { replay: { actions: [{ type: 'PASS' }] } } })).toEqual(['view', 'animate']);
    expect(getScenarioModes({ seed: { replay: { actions: [] } }, bots: { 1: {} } })).toEqual(['view', 'live']);
  });
});

describe('normalizeScenarioOptions', () => {
  const scenario = {
    animateSpeed: 1200,
    seats: [{ name: 'A' }, { name: 'B' }, { name: 'C' }],
    seed: { rngSeed: 7, replay: { actions: [{ type: 'PASS' }] } },
  };

  it('clamps invalid URL options to usable scenario defaults', () => {
    expect(normalizeScenarioOptions(scenario, {
      mode: 'live', seat: '9', seed: 'bad', speed: '-1',
    })).toEqual({ mode: 'view', seat: 0, seed: undefined, speed: 700 });
  });

  it('keeps valid animate options as numbers', () => {
    expect(normalizeScenarioOptions(scenario, {
      mode: 'animate', seat: '2', seed: '42', speed: '0',
    })).toEqual({ mode: 'animate', seat: 2, seed: 42, speed: 0 });
  });

  it.each(['view', 'animate'])('supports an explicit spectator perspective in %s', mode => {
    expect(normalizeScenarioOptions(scenario, { mode, seat: 'spectator' }).seat).toBe('spectator');
  });

  it('keeps the live host on seat zero', () => {
    expect(normalizeScenarioOptions({ ...scenario, bots: { 1: {} } }, {
      mode: 'live', seat: '2', speed: '500',
    })).toEqual({ mode: 'live', seat: 0, seed: undefined, speed: 500 });
  });
});

describe('normalizeScenarioSearchParams', () => {
  it('returns canonical query values without dropping unrelated params', () => {
    const scenario = {
      seats: [{ name: 'A' }, { name: 'B' }], bots: { 1: {} },
      seed: { state: () => ({}) },
    };
    const result = normalizeScenarioSearchParams(
      scenario,
      new URLSearchParams('mode=live&seat=2&seed=bad&speed=-1&note=keep'),
    );

    expect(result.options).toEqual({ mode: 'live', seat: 0, seed: undefined, speed: 700 });
    expect(result.params.toString()).toBe('mode=live&seat=0&speed=700&note=keep');
  });
});

describe('filterScenarios', () => {
  const scenarios = [
    {
      id: 'buying-turn', gameId: 'for-sale', gameName: '地产达人',
      gameNameEn: 'For Sale', gameNameCh: '地产达人', label: 'Buying: your turn',
      description: 'Raise or pass.', seats: [{ name: 'A' }], seed: { state: () => ({}) },
    },
    {
      id: 'roll-production', gameId: 'catan', gameName: 'Catan', label: 'Roll production',
      description: 'Replay the dice.', seats: [{ name: 'A' }],
      seed: { replay: { actions: [{ type: 'ROLL_DICE' }] } }, bots: { 1: {} },
    },
  ];

  it('matches text and capability filters without changing the source list', () => {
    expect(filterScenarios(scenarios, { query: 'raise' }).map(sc => sc.id)).toEqual(['buying-turn']);
    expect(filterScenarios(scenarios, { gameId: 'catan', mode: 'animate' }).map(sc => sc.id))
      .toEqual(['roll-production']);
    expect(filterScenarios(scenarios, { mode: 'live' }).map(sc => sc.id)).toEqual(['roll-production']);
    expect(scenarios).toHaveLength(2);
  });

  it('matches both English and Chinese game names', () => {
    expect(filterScenarios(scenarios, { query: 'for sale' }).map(sc => sc.id)).toEqual(['buying-turn']);
    expect(filterScenarios(scenarios, { query: '地产达人' }).map(sc => sc.id)).toEqual(['buying-turn']);
  });
});

describe('findCanonicalGame', () => {
  const games = [{ id: 'for-sale' }, { id: 'battle-line' }];

  it('accepts equivalent hyphen and underscore game ids', () => {
    expect(findCanonicalGame(games, 'for_sale')).toEqual({ id: 'for-sale' });
    expect(findCanonicalGame(games, 'battle-line')).toEqual({ id: 'battle-line' });
    expect(findCanonicalGame(games, 'missing')).toBeNull();
  });
});
