import { lazy } from 'react';
import { getGameRegistry } from '@shared/game-registry';

// Module-level cache: gameId → lazy component. lazy() lives here (a plain
// module, not a React render scope), so each game's component is created once
// and callers can pass the stable reference into GameMount as a prop.
const cache = new Map();

export function getLazyGameComponent(gameId) {
    if (!gameId) return null;
    if (cache.has(gameId)) return cache.get(gameId);
    const reg = getGameRegistry(gameId);
    const component = reg && reg.enabled ? lazy(() => reg.frontend.componentPath()) : null;
    cache.set(gameId, component);
    return component;
}
