// platform/web/src/lib/dev/engineRunner.js
// DEV-only. Re-runs a scenario through the REAL game engine to produce
// deterministic, real-redacted state frames. The pure core (replayScenario)
// takes the engine as an argument so it is unit-testable in Node; the
// Vite-glob wrapper (runScenario) is added in a later task and is browser-only.
import { createRng } from '@shared/rng';

const clone = (x) => structuredClone(x);

/**
 * @param engine   game engine instance (default export of backend/engine.js)
 * @param scenario { id, seats, seed:{ rngSeed?, replay?:{settings,actions}, state? } }
 * @param ctx      { ids: string[], viewerId: string, seed?: number }
 * @returns { frames: object[], finalState: object }
 */
export function replayScenario(engine, scenario, { ids, viewerId, seed }) {
  const rngSeed = seed ?? scenario.seed?.rngSeed ?? 1;
  const rng = createRng(rngSeed);
  const players = scenario.seats.map((s, i) => ({
    playerId: ids[i], name: s.name, ...(s.color ? { color: s.color } : {}),
  }));

  let frames;
  if (scenario.seed?.state) {
    const st = scenario.seed.state({ ids, seats: scenario.seats });
    frames = [clone(st)];
  } else if (scenario.seed?.replay) {
    const { settings = {}, actions = [] } = scenario.seed.replay;
    let state = engine.initializeGame(players, { settings }, { rng });
    state = state?.gameState ?? state;     // battle-line returns raw; others may wrap
    frames = [clone(state)];
    actions.forEach((a, n) => {
      let res;
      try {
        res = engine.processAction(state, ids[a.seat], { type: a.type, payload: a.payload ?? {} }, { rng });
      } catch (e) {
        throw new Error(`scenario "${scenario.id}" action #${n} (${a.type}) threw: ${e.message}`);
      }
      if (res && res.error) {
        throw new Error(`scenario "${scenario.id}" action #${n} (${a.type}): ${res.error}`);
      }
      frames.push(clone(state));
    });
  } else {
    throw new Error(`scenario "${scenario.id}" has neither seed.replay nor seed.state`);
  }

  const view = (s) => (typeof engine.getStateForPlayer === 'function' ? engine.getStateForPlayer(s, viewerId) : s);
  const filtered = frames.map(view);
  return { frames: filtered, finalState: filtered[filtered.length - 1] };
}

// ── Browser-only: lazily import a game's engine and run a scenario ──────────
const ENGINES = import.meta.glob('../../../../../games/*/backend/engine.js');

function engineLoaderFor(gameId) {
  const folder = gameId.replace(/_/g, '-');
  for (const [pathKey, loader] of Object.entries(ENGINES)) {
    if (pathKey.includes(`/games/${folder}/`)) return loader;
  }
  return null;
}

/** Browser entry: lazy-load the engine, then replay. */
export async function runScenario(gameId, scenario, ctx) {
  const loader = engineLoaderFor(gameId);
  if (!loader) throw new Error(`No engine found for game '${gameId}'`);
  const mod = await loader();
  const engine = mod.default || mod;
  return replayScenario(engine, scenario, ctx);
}
