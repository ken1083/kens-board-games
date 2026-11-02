// platform/web/src/lib/dev/devRegistry.js
// DEV-only. Discovers games/<id>/frontend/devScenarios.js via Vite glob and
// validates/normalizes scenarios. Pure helpers (validateScenario, assignIds)
// are unit-tested in Node; the glob block is browser-only.
import { GAME_REGISTRY } from '@shared/game-registry';
import { MAX_ROOM_MEMBERS } from '@shared/constants';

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

export function filterScenarios(scenarios, { query = '', gameId = 'all', mode = 'all' } = {}) {
  const needle = query.trim().toLocaleLowerCase();
  return scenarios.filter((scenario) => {
    if (gameId !== 'all' && scenario.gameId !== gameId) return false;
    if (mode !== 'all' && !getScenarioModes(scenario).includes(mode)) return false;
    if (!needle) return true;
    return [scenario.gameName, scenario.gameNameEn, scenario.gameNameCh, scenario.label, scenario.id, scenario.description]
      .filter(Boolean)
      .some(value => String(value).toLocaleLowerCase().includes(needle));
  });
}

export const getInitialScenarioFrameIndex = (mode, frameCount) => mode === 'view' ? frameCount - 1 : 0;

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

/** @returns Array<{ gameId, gameName, gameNameEn, gameNameCh, gameIcon, presets, ...scenario }> */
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
        gameName: game.name_ch || game.name_en,
        gameNameEn: game.name_en,
        gameNameCh: game.name_ch,
        gameIcon: game.icon,
        gamePlay: game.gamePlay,
        presets: mod.presets || {},
        ...sc,
      });
    }
  }
  return out;
}

export function getScenario(gameId, scenarioId) {
  return listScenarios().find((s) => s.gameId === gameId && s.id === scenarioId) || null;
}
