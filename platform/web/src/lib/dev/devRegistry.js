// platform/web/src/lib/dev/devRegistry.js
// DEV-only. Discovers games/<id>/frontend/devScenarios.js via Vite glob and
// validates/normalizes scenarios. Pure helpers (validateScenario, assignIds)
// are unit-tested in Node; the glob block is browser-only.
import { GAME_REGISTRY } from '@shared/game-registry';

export function validateScenario(sc) {
  if (!sc || !sc.id) return { valid: false, reason: 'missing id' };
  if (!Array.isArray(sc.seats) || sc.seats.length === 0) return { valid: false, reason: 'empty seats' };
  const hasReplay = !!sc.seed?.replay;
  const hasState = typeof sc.seed?.state === 'function';
  if (hasReplay && hasState) return { valid: false, reason: 'both replay and state' };
  if (!hasReplay && !hasState) return { valid: false, reason: 'neither replay nor state' };
  return { valid: true };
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
  const candidates = [folder, folder.replace(/-/g, '_')];
  return GAME_REGISTRY.find((g) => candidates.includes(g.id));
}

/** @returns Array<{ gameId, gameName, gameIcon, presets, ...scenario }> */
export function listScenarios() {
  const out = [];
  for (const [pathKey, mod] of Object.entries(MODULES)) {
    const game = folderToGame(folderFromPath(pathKey));
    if (!game || !game.enabled) continue;
    const scenarios = Array.isArray(mod.scenarios) ? mod.scenarios : [];
    for (const sc of scenarios) {
      const v = validateScenario(sc);
      if (!v.valid) { console.error(`[devRegistry] ${pathKey} scenario "${sc?.id}": ${v.reason}`); continue; }
      out.push({ gameId: game.id, gameName: game.name_ch || game.name_en, gameIcon: game.icon, presets: mod.presets || {}, ...sc });
    }
  }
  return out;
}

export function getScenario(gameId, scenarioId) {
  return listScenarios().find((s) => s.gameId === gameId && s.id === scenarioId) || null;
}
