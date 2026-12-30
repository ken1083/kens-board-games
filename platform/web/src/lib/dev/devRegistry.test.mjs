import { describe, it, expect, vi, afterEach } from 'vitest';
import { GAME_REGISTRY } from '@shared/game-registry';
import {
  assignIds,
  findCanonicalGame,
  filterScenarios,
  getScenarioModes,
  normalizeScenarioOptions,
  normalizeScenarioSearchParams,
  resolveScenarioMembers,
  getScenarioPlayerLimits,
  validateScenario,
  getScenarioSource,
  listScenarios,
  SCENARIO_STAGES,
  SCENARIO_TOPICS,
  SCENARIO_SOURCES,
  SCENARIO_TAG_HINTS,
  readWorkbenchFilters,
  workbenchScrollKey,
  rememberWorkbenchSearch,
  workbenchReturnPath,
  readDockPrefs,
  saveDockPrefs,
} from './devRegistry.js';

// Every scenario must declare the catalog fields; fixtures share this minimal set.
const catalog = { label: { en: 'A · b', 'zh-CN': '甲 · 乙', 'zh-TW': '甲 · 乙' }, description: { en: 'A', 'zh-CN': '简', 'zh-TW': '繁' }, stage: 'mid', topics: ['rules'] };

describe('validateScenario', () => {
  const ok = { id: 'x', ...catalog, seats: [{ name: 'A' }, { name: 'B' }], seed: { replay: { actions: [] } } };
  it('accepts a valid replay scenario', () => { expect(validateScenario(ok)).toEqual({ valid: true }); });
  it('accepts a valid state scenario', () => {
    expect(validateScenario({ id: 'y', ...catalog, seats: [{ name: 'A' }], seed: { state: () => ({}) } })).toEqual({ valid: true });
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
  it('offers animation for an action factory without evaluating it', () => {
    const actions = () => { throw new Error('roster not selected yet'); };
    expect(getScenarioModes({ seed: { replay: { actions } } })).toEqual(['view', 'animate']);
  });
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
    })).toMatchObject({ mode: 'view', seat: 0, seed: undefined, speed: 700 });
  });

  it('keeps valid animate options as numbers', () => {
    expect(normalizeScenarioOptions(scenario, {
      mode: 'animate', seat: '2', seed: '42', speed: '0',
    })).toMatchObject({ mode: 'animate', seat: 2, seed: 42, speed: 0 });
  });

  it.each(['view', 'animate'])('supports an explicit spectator perspective in %s', mode => {
    expect(normalizeScenarioOptions(scenario, { mode, seat: 'spectator' }).seat).toBe('spectator');
  });

  it('keeps the live host on seat zero', () => {
    expect(normalizeScenarioOptions({ ...scenario, bots: { 1: {} } }, {
      mode: 'live', seat: '2', speed: '500',
    })).toMatchObject({ mode: 'live', seat: 0, seed: undefined, speed: 500 });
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

    expect(result.options).toMatchObject({ mode: 'live', seat: 0, seed: undefined, speed: 700 });
    expect(result.params.toString()).toBe('mode=live&seat=0&speed=700&note=keep');
  });
});

describe('scenario member counts', () => {
  const variable = {
    id: 'layout', ...catalog, gamePlay: { minPlayers: 2, maxPlayers: 4 },
    playerCount: { min: 2, max: 4 },
    seats: ['A', 'B', 'C', 'D'].map(name => ({ name })),
    observers: [{ name: 'Ken', isHost: true }, { name: 'Amy', online: false }],
    seed: { state: ({ ids }) => ({ players: ids }) },
  };
  it.each([1, 5, 2.5, '2', null, NaN])('rejects an invalid player default %s', value => {
    expect(validateScenario({ ...variable, playerCount: { min: 2, max: 4, default: value } }).valid).toBe(false);
  });
  it.each([2, 3, 4])('accepts an integer player default %s within the limits', value => {
    expect(validateScenario({ ...variable, playerCount: { min: 2, max: 4, default: value } }).valid).toBe(true);
  });
  it('canonicalizes invalid requested players to the declared default while clamping valid integers', () => {
    const scenario = { ...variable, playerCount: { min: 2, max: 4, default: 3 } };
    for (const players of ['bad', '2.5', '', 'Infinity']) {
      const result = normalizeScenarioSearchParams(scenario, new URLSearchParams({ players, seat: '3' }));
      expect(result.params.toString()).toBe('players=3&seat=0');
    }
    expect(normalizeScenarioOptions(scenario, { players: '-5' }).players).toBe(2);
    expect(normalizeScenarioOptions(scenario, { players: '99' }).players).toBe(4);
  });
  it('keeps fixtures fixed unless they explicitly support variable players', () => {
    const fixed = { ...variable, playerCount: undefined };
    expect(getScenarioPlayerLimits(fixed)).toEqual({ min: 4, max: 4 });
    expect(normalizeScenarioOptions(fixed, { players: 2 }).players).toBe(4);
  });
  it('normalizes player and spectator counts within room and game limits', () => {
    expect(normalizeScenarioOptions(variable, { players: '2', observers: '999' }))
      .toMatchObject({ players: 2, observers: 18 });
    expect(normalizeScenarioOptions(variable, { players: '99', observers: '-1' }))
      .toMatchObject({ players: 4, observers: 0 });
    for (const players of ['oops', '2.5', 'Infinity']) {
      expect(normalizeScenarioOptions(variable, { players }).players).toBe(4);
    }
    expect(normalizeScenarioOptions(variable, { observers: '1.5' }).observers).toBe(2);
  });
  it('includes the viewer in the requested spectator count', () => {
    expect(normalizeScenarioOptions(variable, { seat: 'spectator', observers: 0 }))
      .toMatchObject({ seat: 'spectator', observers: 1 });
  });
  it('preserves member templates without mutating the source fixture', () => {
    const resolved = resolveScenarioMembers(variable, { players: 2, observers: 3 });
    expect(resolved.seats.map(p => p.name)).toEqual(['A', 'B']);
    expect(resolved.observers).toEqual([
      { name: 'Ken', isHost: true }, { name: 'Amy', online: false }, { name: 'Spectator 3' },
    ]);
    expect(variable.seats).toHaveLength(4);
    expect(variable.observers).toHaveLength(2);
  });
  it('canonicalizes both counts in the URL and keeps other options', () => {
    const result = normalizeScenarioSearchParams(variable,
      new URLSearchParams('players=2&observers=99&note=keep'));
    expect(result.params.toString()).toBe('players=2&observers=18&note=keep');
  });
  it('rejects variable fixtures outside game bounds or missing seat templates', () => {
    expect(validateScenario({ ...variable, playerCount: { min: 1, max: 4 } }).valid).toBe(false);
    expect(validateScenario({ ...variable, playerCount: { min: 2, max: 5 } }).valid).toBe(false);
    expect(validateScenario({ ...variable, playerCount: { min: 3, max: 2 } }).valid).toBe(false);
  });
  it('resets a removed perspective to seat zero when players shrink', () => {
    expect(normalizeScenarioOptions(variable, { players: 2, seat: 3 }).seat).toBe(0);
  });
});

describe('filterScenarios', () => {
  const scenarios = [
    {
      id: 'buying-turn', gameId: 'for-sale', gameName: { en: 'For Sale', 'zh-CN': '地产达人', 'zh-TW': '地產大亨' },
      label: 'Buying: your turn',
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

describe('game names', () => {
  it('names each game in all three languages, as the lobby does', () => {
    const catan = listScenarios().find(scenario => scenario.gameId === 'catan');
    expect(catan.gameName).toEqual({ en: 'Catan', 'zh-CN': '卡坦岛', 'zh-TW': '卡坦島' });
  });
  it('finds a game by its Traditional Chinese name', () => {
    const found = filterScenarios(listScenarios(), { query: '卡坦島' });
    expect(found.length).toBeGreaterThan(0);
    expect(new Set(found.map(scenario => scenario.gameId))).toEqual(new Set(['catan']));
  });
});

describe('scenario order', () => {
  const STAGE_RANK = { opening: 0, mid: 1, end: 2, other: 3 };
  it('lists games in registry order, the same order as the game filter and the lobby', () => {
    const listed = [...new Set(listScenarios().map(scenario => scenario.gameId))];
    expect(listed).toEqual(GAME_REGISTRY.map(game => game.id).filter(id => listed.includes(id)));
  });
  it('orders each game by stage and keeps the written order within a stage', async () => {
    const all = listScenarios();
    for (const gameId of new Set(all.map(scenario => scenario.gameId))) {
      const ranks = all.filter(scenario => scenario.gameId === gameId).map(scenario => STAGE_RANK[scenario.stage]);
      expect(ranks, gameId).toEqual([...ranks].sort((a, b) => a - b));
    }
    const { scenarios: written } = await import('@games/catan/frontend/devScenarios.js');
    const midIds = all.filter(scenario => scenario.gameId === 'catan' && scenario.stage === 'mid').map(scenario => scenario.id);
    expect(midIds).toEqual(written.filter(scenario => scenario.stage === 'mid').map(scenario => scenario.id));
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

describe('catalog fields', () => {
  it('Chinese text names the modes the way the buttons do', () => {
    const english = listScenarios().flatMap(scenario => [scenario.label, scenario.description, scenario.playerCount?.reason]
      .flatMap(text => [text?.['zh-CN'], text?.['zh-TW']])
      .filter(text => /\b(view|animate|live)\b/i.test(text ?? '')));
    expect(english).toEqual([]);
  });
  const label = { en: 'Road · blocked', 'zh-CN': '修路 · 无落点', 'zh-TW': '修路 · 無落點' };
  const base = { id: 'c', seats: [{ name: 'A' }], seed: { state: () => ({}) }, ...catalog, label };

  it('accepts a complete trilingual scenario', () => {
    expect(validateScenario(base)).toEqual({ valid: true });
  });
  it('requires topics on every scenario', () => {
    expect(validateScenario({ ...base, topics: undefined })).toEqual({ valid: false, reason: 'topics must have 1-2 values' });
  });
  it('rejects a null or string label', () => {
    expect(validateScenario({ ...base, label: null })).toEqual({ valid: false, reason: 'label missing en' });
    expect(validateScenario({ ...base, label: 'Old' })).toEqual({ valid: false, reason: 'label missing en' });
  });
  it('requires a description in all three languages', () => {
    expect(validateScenario({ ...base, description: undefined })).toEqual({ valid: false, reason: 'description missing en' });
    expect(validateScenario({ ...base, description: 'Old' })).toEqual({ valid: false, reason: 'description missing en' });
    expect(validateScenario({ ...base, description: { ...base.description, en: 42 } })).toEqual({ valid: false, reason: 'description missing en' });
    expect(validateScenario({ ...base, description: { ...base.description, 'zh-CN': ' ' } })).toEqual({ valid: false, reason: 'description missing zh-CN' });
    expect(validateScenario({ ...base, description: { en: 'A', 'zh-CN': '简' } })).toEqual({ valid: false, reason: 'description missing zh-TW' });
  });
  it('rejects a missing label locale', () => {
    expect(validateScenario({ ...base, label: { en: 'A', 'zh-CN': 'B' } })).toEqual({ valid: false, reason: 'label missing zh-TW' });
  });
  it('explains every stage, topic and source in all three languages', () => {
    for (const [group, vocabulary] of [['stage', SCENARIO_STAGES], ['topic', SCENARIO_TOPICS], ['source', SCENARIO_SOURCES]]) {
      expect(Object.keys(SCENARIO_TAG_HINTS[group])).toEqual(Object.keys(vocabulary));
      for (const [value, hint] of Object.entries(SCENARIO_TAG_HINTS[group])) {
        for (const locale of ['en', 'zh-CN', 'zh-TW']) expect(hint[locale], `${group} ${value} ${locale}`).toMatch(/\S/);
      }
    }
  });
  it('allows seedable only on a replay, because a hand-written state ignores the seed', () => {
    expect(validateScenario({ ...base, seedable: true, seed: { replay: { actions: [] } } })).toEqual({ valid: true });
    expect(validateScenario({ ...base, seedable: true, seed: { state: () => ({}) } })).toEqual({ valid: false, reason: 'seedable needs a replay' });
  });
  it('requires a visible player count reason in every language', () => {
    const count = reason => ({ ...base, seats: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], playerCount: { min: 2, max: 3, reason } });
    expect(validateScenario(count({ en: 'a', 'zh-CN': 'b', 'zh-TW': 'c' }))).toEqual({ valid: true });
    expect(validateScenario(count('English only'))).toEqual({ valid: false, reason: 'playerCount reason missing en' });
    expect(validateScenario(count({ en: 'a', 'zh-CN': 'b' }))).toEqual({ valid: false, reason: 'playerCount reason missing zh-TW' });
  });
  it('requires a stage, with other for scenarios outside the game flow', () => {
    expect(validateScenario({ ...base, stage: undefined })).toEqual({ valid: false, reason: 'stage required' });
    expect(validateScenario({ ...base, stage: 'other' })).toEqual({ valid: true });
  });
  it('rejects unknown topics and stages', () => {
    expect(validateScenario({ ...base, topics: ['layot'] })).toEqual({ valid: false, reason: 'unknown topic layot' });
    expect(validateScenario({ ...base, stage: 'late' })).toEqual({ valid: false, reason: 'unknown stage late' });
  });
  it('requires one or two topics', () => {
    expect(validateScenario({ ...base, topics: [] })).toEqual({ valid: false, reason: 'topics must have 1-2 values' });
    expect(validateScenario({ ...base, topics: ['rules', 'layout', 'motion'] })).toEqual({ valid: false, reason: 'topics must have 1-2 values' });
  });
  it('derives the data source from the seed', () => {
    expect(getScenarioSource({ seed: { replay: {} } })).toBe('replay');
    expect(getScenarioSource({ seed: { state: () => ({}) } })).toBe('constructed');
  });
});

describe('catalog filters', () => {
  const scenarios = [
    { id: 'tagged', gameId: 'catan', stage: 'end', topics: ['layout'], seats: [{ name: 'A' }], seed: { replay: { actions: [] } },
      label: { en: 'Road · none', 'zh-CN': '修路 · 无落点', 'zh-TW': '修路 · 無落點' }, description: { en: 'Blocked builder' } },
    { id: 'legacy', gameId: 'catan', label: 'Legacy', seats: [{ name: 'A' }], seed: { state: () => ({}) } },
  ];
  const ids = values => filterScenarios(scenarios, values).map(sc => sc.id);

  it('filters by stage and topic, leaving out untagged scenarios', () => {
    expect(ids({ topic: 'layout' })).toEqual(['tagged']);
    expect(ids({ stage: 'end' })).toEqual(['tagged']);
    expect(ids({ topic: 'all', stage: 'all' })).toEqual(['tagged', 'legacy']);
  });
  it('filters by derived source for tagged and legacy scenarios', () => {
    expect(ids({ source: 'replay' })).toEqual(['tagged']);
    expect(ids({ source: 'constructed' })).toEqual(['legacy']);
  });
  it('searches every label language, descriptions and ids', () => {
    expect(ids({ query: '無' })).toEqual(['tagged']);
    expect(ids({ query: '无' })).toEqual(['tagged']);
    expect(ids({ query: 'blocked builder' })).toEqual(['tagged']);
    expect(ids({ query: 'legacy' })).toEqual(['legacy']);
  });
  it('reads URL filters and drops unknown values', () => {
    expect(readWorkbenchFilters(new URLSearchParams('stage=foo&topic=bar&source=x&game=nope&mode=zzz&q=修路'), ['catan']))
      .toEqual({ query: '修路', gameId: 'all', mode: 'all', stage: 'all', topic: 'all', source: 'all' });
    expect(readWorkbenchFilters(new URLSearchParams('stage=end&topic=layout&source=replay&game=catan&mode=animate'), ['catan']))
      .toEqual({ query: '', gameId: 'catan', mode: 'animate', stage: 'end', topic: 'layout', source: 'replay' });
  });
  it('keys saved scroll positions by query', () => {
    expect(workbenchScrollKey('?topic=layout')).not.toBe(workbenchScrollKey('?topic=rules'));
  });
  describe('return path', () => {
    afterEach(() => vi.unstubAllGlobals());
    it('returns to the remembered filters', () => {
      const store = new Map();
      vi.stubGlobal('sessionStorage', { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) });
      expect(workbenchReturnPath()).toBe('/dev');
      rememberWorkbenchSearch('?game=marrakech&topic=layout');
      expect(workbenchReturnPath()).toBe('/dev?game=marrakech&topic=layout');
    });
    it('falls back to /dev when storage is unavailable', () => {
      vi.stubGlobal('sessionStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
      expect(() => rememberWorkbenchSearch('?q=x')).not.toThrow();
      expect(workbenchReturnPath()).toBe('/dev');
    });
  });
});

describe('dock preferences', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stubStorage = (initial = {}) => {
    const store = new Map(Object.entries(initial));
    vi.stubGlobal('localStorage', { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) });
    return store;
  };
  const fresh = { corner: 'tl', bar: true };
  it('defaults to the bar at the top left, over the game title', () => {
    stubStorage();
    expect(readDockPrefs('catan')).toEqual(fresh);
  });
  it('starts collapsed on phones too narrow for the bar and the game header buttons', () => {
    stubStorage();
    const matchMedia = vi.fn(() => ({ matches: false }));
    vi.stubGlobal('matchMedia', matchMedia);
    expect(readDockPrefs('catan')).toEqual({ corner: 'tl', bar: false });
    expect(matchMedia).toHaveBeenCalledWith('(min-width: 24rem)');
    saveDockPrefs('catan', fresh); // the user's own choice wins
    expect(readDockPrefs('catan')).toEqual(fresh);
  });
  it('round-trips per game', () => {
    stubStorage();
    saveDockPrefs('catan', { corner: 'tr', bar: false });
    expect(readDockPrefs('catan')).toEqual({ corner: 'tr', bar: false });
    expect(readDockPrefs('no-thanks')).toEqual(fresh);
  });
  it('ignores corrupt or unknown values and the old panel state', () => {
    stubStorage({ 'dev-dock:catan': '{not json', 'dev-dock:for-sale': '{"corner":"middle","bar":"yes"}', 'dev-dock:marrakech': '{"corner":"br","open":false,"more":true}' });
    expect(readDockPrefs('catan')).toEqual(fresh);
    expect(readDockPrefs('for-sale')).toEqual(fresh);
    expect(readDockPrefs('marrakech')).toEqual({ corner: 'br', bar: true });
  });
});
