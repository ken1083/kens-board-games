// platform/web/src/lib/dev/devRegistry.js
// DEV-only. Discovers games/<id>/frontend/devScenarios.js via Vite glob and
// validates/normalizes scenarios. Pure helpers (validateScenario, assignIds)
// are unit-tested in Node; the glob block is browser-only.
import { GAME_REGISTRY } from '@shared/game-registry';
import { MAX_ROOM_MEMBERS } from '@shared/constants';
import { translate } from '../../i18n/runtime.js';

export const SCENARIO_LOCALES = ['en', 'zh-CN', 'zh-TW'];

/**
 * Pick scenario text for a locale.
 * value: undefined, a legacy string, or { en?, 'zh-CN'?, 'zh-TW'? }.
 * Order: locale → zh-CN → en → first non-empty value. Empty strings count as missing.
 */
export function localizeScenarioText(value, locale) {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  return value[locale] || value['zh-CN'] || value.en || Object.values(value).find(Boolean) || '';
}

const names = (en, zhCN, zhTW) => ({ en, 'zh-CN': zhCN, 'zh-TW': zhTW });
// Not 动画 for animate: that is the Motion topic, and animate opens paused to step through.
export const SCENARIO_MODES = {
  view: names('View', '查看', '檢視'),
  animate: names('Animate', '逐帧', '逐格'),
  live: names('Live', '实战', '實戰'),
};
export const SCENARIO_STAGES = {
  opening: names('Opening', '开局', '開局'),
  mid: names('Mid game', '中局', '中局'),
  end: names('End game', '终局', '終局'),
  other: names('Other', '其他', '其他'),
};
export const SCENARIO_TOPICS = {
  layout: names('Layout', '布局', '版面'),
  rules: names('Rules', '规则', '規則'),
  motion: names('Motion', '动画', '動畫'),
  timer: names('Timer', '计时', '計時'),
  assets: names('Assets', '素材', '素材'),
  shared: names('Shared UI', '共享界面', '共用介面'),
};
export const SCENARIO_SOURCES = {
  replay: names('Replay', '真实回放', '真實回放'),
  constructed: names('Constructed', '人工构造', '人工建構'),
};

// One-line explanations, shown as hover titles and in the workbench's tag guide.
export const SCENARIO_TAG_HINTS = {
  stage: {
    opening: names('Setup and the first rounds', '布置与最初几轮', '布置與最初幾輪'),
    mid: names('Normal play once the game is under way', '游戏进行中的常规回合', '遊戲進行中的一般回合'),
    end: names('Last rounds, scoring and results', '最后几轮、计分与结果', '最後幾輪、計分與結果'),
    other: names('Not tied to a game stage, e.g. shared room UI', '与游戏阶段无关，例如共享房间界面', '與遊戲階段無關，例如共用房間介面'),
  },
  topic: {
    layout: names('Spacing, long names, narrow and wide screens', '排版、长名字、窄屏与宽屏', '版面、長名字、窄螢幕與寬螢幕'),
    rules: names('Rule edge cases and server checks', '规则边界情况与服务器校验', '規則邊界情況與伺服器驗證'),
    motion: names('Animations and their timing', '动画及其时序', '動畫及其時序'),
    timer: names('Turn timers and time-outs', '回合计时与超时', '回合計時與逾時'),
    assets: names('Cards, boards and other artwork', '卡牌、棋盘等美术素材', '卡牌、棋盤等美術素材'),
    shared: names('UI every game shares: chat, rules, header, members', '所有游戏共用的界面：聊天、规则、顶栏、成员', '所有遊戲共用的介面：聊天、規則、頂欄、成員'),
  },
  source: {
    replay: names('Replays real actions through the engine, so it is closest to a real game', '从开局按真实动作重放得到，最接近真实游戏', '從開局依真實動作重播得到，最接近真實遊戲'),
    constructed: names('Hand-written state, good for edge cases a real game rarely reaches', '手写的局面，适合真实游戏很少出现的边界情况', '手寫的局面，適合真實遊戲很少出現的邊界情況'),
  },
};

export const getScenarioSource = (scenario) => (scenario.seed?.replay ? 'replay' : 'constructed');

function validateCatalogFields(sc) {
  for (const field of ['label', 'description']) for (const locale of SCENARIO_LOCALES) {
    const text = sc[field]?.[locale];
    if (typeof text !== 'string' || !text.trim()) return `${field} missing ${locale}`;
  }
  const { min, max, reason } = sc.playerCount ?? {};
  // A fixed count has no control, so its reason is only a note for scenario authors.
  const untranslated = reason && min < max && SCENARIO_LOCALES.find(locale => !reason[locale]);
  if (untranslated) return `playerCount reason missing ${untranslated}`;
  if (sc.seedable && !sc.seed?.replay) return 'seedable needs a replay';
  if (sc.stage === undefined) return 'stage required';
  if (!SCENARIO_STAGES[sc.stage]) return `unknown stage ${sc.stage}`;
  if (!Array.isArray(sc.topics) || sc.topics.length < 1 || sc.topics.length > 2) return 'topics must have 1-2 values';
  const unknown = sc.topics.find(topic => !SCENARIO_TOPICS[topic]);
  return unknown === undefined ? null : `unknown topic ${unknown}`;
}

export function validateScenario(sc) {
  if (!sc || !sc.id) return { valid: false, reason: 'missing id' };
  if (!Array.isArray(sc.seats) || sc.seats.length === 0) return { valid: false, reason: 'empty seats' };
  if (sc.seats.length > MAX_ROOM_MEMBERS) return { valid: false, reason: 'too many seats' };
  if (sc.playerCount) {
    const { min, max, default: defaultCount } = sc.playerCount;
    if (!Number.isInteger(min) || !Number.isInteger(max)
      || min < (sc.gamePlay?.minPlayers ?? 1)
      || max > (sc.gamePlay?.maxPlayers ?? MAX_ROOM_MEMBERS)
      || min > max || max !== sc.seats.length) {
      return { valid: false, reason: 'invalid playerCount or missing seat templates' };
    }
    if (defaultCount !== undefined && (!Number.isInteger(defaultCount) || defaultCount < min || defaultCount > max)) {
      return { valid: false, reason: 'invalid playerCount default' };
    }
  }
  const hasReplay = !!sc.seed?.replay;
  const hasState = typeof sc.seed?.state === 'function';
  if (hasReplay && hasState) return { valid: false, reason: 'both replay and state' };
  if (!hasReplay && !hasState) return { valid: false, reason: 'neither replay nor state' };
  const catalogError = validateCatalogFields(sc);
  if (catalogError) return { valid: false, reason: catalogError };
  return { valid: true };
}

export function getScenarioModes(scenario) {
  const modes = ['view'];
  const actions = scenario.seed?.replay?.actions;
  if (typeof actions === 'function' || (actions?.length ?? 0) > 0) modes.push('animate');
  if (scenario.bots && Object.keys(scenario.bots).length > 0) modes.push('live');
  return modes;
}

const finiteNumber = (value) => {
  if (value == null || value === '') return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
};

export function getScenarioPlayerLimits(scenario) {
  return scenario.playerCount ?? { min: scenario.seats.length, max: scenario.seats.length };
}

const normalizeCount = (value, fallback, min, max) => {
  const requested = finiteNumber(value);
  return Math.max(min, Math.min(max, Number.isInteger(requested) ? requested : fallback));
};

/** Resolve templates before IDs and engine seeds so room and state share one roster. */
export function resolveScenarioMembers(scenario, values) {
  const { players, observers, seat } = normalizeScenarioOptions(scenario, values);
  return {
    ...scenario,
    seats: scenario.seats.slice(0, players),
    observers: Array.from({ length: observers }, (_, index) => ({
      ...(scenario.observers?.[index] ?? { name: seat === 'spectator' && index === 0 ? 'You' : `Spectator ${index + 1}` }),
    })),
  };
}

export function normalizeScenarioOptions(scenario, values = {}) {
  const availableModes = getScenarioModes(scenario);
  const mode = availableModes.includes(values.mode) ? values.mode : 'view';
  const limits = getScenarioPlayerLimits(scenario);
  const players = normalizeCount(values.players, limits.default ?? scenario.seats.length, limits.min, limits.max);
  const requestedSeat = finiteNumber(values.seat);
  const seat = mode === 'live' ? 0 : values.seat === 'spectator' ? 'spectator' : Number.isInteger(requestedSeat)
    && requestedSeat >= 0
    && requestedSeat < players
    ? requestedSeat
    : 0;
  const seed = finiteNumber(values.seed);
  const requestedSpeed = finiteNumber(values.speed);
  const defaultSpeed = mode === 'animate' ? scenario.animateSpeed ?? 900 : 700;
  const speed = requestedSpeed != null && requestedSpeed >= 0 ? requestedSpeed : defaultSpeed;
  const observers = normalizeCount(values.observers, scenario.observers?.length ?? 0,
    seat === 'spectator' ? 1 : 0, MAX_ROOM_MEMBERS - players);
  return { mode, seat, seed, speed, players, observers };
}

export function normalizeScenarioSearchParams(scenario, params) {
  const current = new URLSearchParams(params);
  const next = new URLSearchParams(current);
  const options = normalizeScenarioOptions(scenario, Object.fromEntries(current));
  for (const key of ['mode', 'seat', 'seed', 'speed', 'players', 'observers']) {
    if (!current.has(key)) continue;
    const value = options[key];
    if (value == null) next.delete(key);
    else next.set(key, String(value));
  }
  return { options, params: next };
}

// Every language is searched as written, so 无 finds zh-CN and 無 finds zh-TW.
const allText = value => (value && typeof value === 'object' ? Object.values(value) : [value]);

export function filterScenarios(scenarios, {
  query = '', gameId = 'all', mode = 'all', stage = 'all', topic = 'all', source = 'all',
} = {}) {
  const needle = query.trim().toLocaleLowerCase();
  return scenarios.filter((scenario) => {
    if (gameId !== 'all' && scenario.gameId !== gameId) return false;
    if (mode !== 'all' && !getScenarioModes(scenario).includes(mode)) return false;
    if (stage !== 'all' && scenario.stage !== stage) return false;
    if (topic !== 'all' && !scenario.topics?.includes(topic)) return false;
    if (source !== 'all' && getScenarioSource(scenario) !== source) return false;
    if (!needle) return true;
    return [...allText(scenario.gameName), scenario.id,
      ...allText(scenario.label), ...allText(scenario.description)]
      .filter(Boolean)
      .some(value => String(value).toLocaleLowerCase().includes(needle));
  });
}

const pick = (value, allowed) => (allowed.includes(value) ? value : 'all');

/** URL keys: q, game, mode, stage, topic, source. Unknown values mean "all". */
export function readWorkbenchFilters(searchParams, gameIds) {
  return {
    query: searchParams.get('q') ?? '',
    gameId: pick(searchParams.get('game'), gameIds),
    mode: pick(searchParams.get('mode'), Object.keys(SCENARIO_MODES)),
    stage: pick(searchParams.get('stage'), Object.keys(SCENARIO_STAGES)),
    topic: pick(searchParams.get('topic'), Object.keys(SCENARIO_TOPICS)),
    source: pick(searchParams.get('source'), Object.keys(SCENARIO_SOURCES)),
  };
}

export const workbenchScrollKey = search => `dev-workbench-scroll:${search}`;

// In-app "back to workbench" links reopen the filters the user left from.
const RETURN_KEY = 'dev-workbench-return';
export function rememberWorkbenchSearch(search) {
  try { sessionStorage.setItem(RETURN_KEY, search); } catch { /* Storage blocked: links fall back to /dev. */ }
}
export function workbenchReturnPath() {
  try { return `/dev${sessionStorage.getItem(RETURN_KEY) || ''}`; } catch { return '/dev'; }
}

// The scenario dock remembers its corner and whether its bar is shown per game, because each game keeps its HUD in different corners.
// Top-left is the default: every game shows only its title there, while bottom corners hold turn buttons on mobile.
export const DOCK_CORNERS = ['tl', 'tr', 'bl', 'br'];
export function readDockPrefs(gameId) {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(`dev-dock:${gameId}`)); } catch { /* Blocked or corrupt storage: use the defaults. */ }
  return {
    corner: DOCK_CORNERS.includes(saved?.corner) ? saved.corner : 'tl',
    // Below 24rem the bar would cover the game's own header buttons, so it starts as only its wrench.
    bar: typeof saved?.bar === 'boolean' ? saved.bar : globalThis.matchMedia?.('(min-width: 24rem)').matches ?? true,
  };
}
export function saveDockPrefs(gameId, prefs) {
  try { localStorage.setItem(`dev-dock:${gameId}`, JSON.stringify(prefs)); } catch { /* Storage blocked: the dock still works for this visit. */ }
}

export const getInitialScenarioFrameIndex = (mode, frameCount, requested) =>
  Math.max(0, Math.min(frameCount - 1, Math.trunc(finiteNumber(requested) ?? (mode === 'view' ? frameCount - 1 : 0))));

export function findCanonicalGame(games, requestedId) {
  const compact = String(requestedId ?? '').replace(/[-_]/g, '');
  return games.find(game => game.id === requestedId)
    ?? games.find(game => game.id.replace(/[-_]/g, '') === compact)
    ?? null;
}

/**
 * Map seat indices → real player ids per mode.
 *  - view/animate: seat `seat` = myId; others = synthetic 'dev-seat-<i>'
 *  - live:         seat 0 = myId (host); seats 1.. = botIds[i-1]
 */
export function assignIds(seatCount, { mode, seat = 0, myId, botIds = [] }) {
  if (mode === 'live') {
    return Array.from({ length: seatCount }, (_, i) => (i === 0 ? myId : botIds[i - 1]));
  }
  return Array.from({ length: seatCount }, (_, i) => (i === seat ? myId : `dev-seat-${i}`));
}

// ─── Browser-only glob discovery ───────────────────────────────────────────
const MODULES = import.meta.glob('../../../../../games/*/frontend/devScenarios.js', { eager: true });

function folderFromPath(p) { const m = p.match(/games\/([^/]+)\//); return m ? m[1] : null; }
function folderToGame(folder) {
  if (!folder) return null;
  return GAME_REGISTRY.find((g) => g.id === folder);
}

// Same source as the lobby (games.json); the registry names are only the fallback.
export const gameNames = game => Object.fromEntries(SCENARIO_LOCALES.map(locale => [locale,
  translate(`games:${game.id}.name`, locale, { defaultValue: (locale === 'en' ? game.name_en : game.name_ch) || game.name_en })]));

/** @returns Array<{ gameId, gameName: {en,'zh-CN','zh-TW'}, gameIcon, presets, ...scenario }> */
export function listScenarios() {
  const out = [];
  for (const [pathKey, mod] of Object.entries(MODULES)) {
    const game = folderToGame(folderFromPath(pathKey));
    if (!game || !game.enabled) continue;
    const scenarios = Array.isArray(mod.scenarios) ? mod.scenarios : [];
    for (const sc of scenarios) {
      const v = validateScenario({ ...sc, gamePlay: game.gamePlay });
      if (!v.valid) { console.error(`[devRegistry] ${pathKey} scenario "${sc?.id}": ${v.reason}`); continue; }
      out.push({
        gameId: game.id,
        gameName: gameNames(game),
        gameIcon: game.icon,
        gamePlay: game.gamePlay,
        presets: mod.presets || {},
        ...sc,
      });
    }
  }
  // Games in registry order (as the game filter and lobby), then by stage; sort is stable, so the written order holds within a stage.
  const gameRank = id => GAME_REGISTRY.findIndex(game => game.id === id);
  const stageRank = Object.keys(SCENARIO_STAGES);
  return out.sort((a, b) => gameRank(a.gameId) - gameRank(b.gameId) || stageRank.indexOf(a.stage) - stageRank.indexOf(b.stage));
}

export function getScenario(gameId, scenarioId) {
  return listScenarios().find((s) => s.gameId === gameId && s.id === scenarioId) || null;
}
