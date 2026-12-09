import { lazy } from 'react';

// Dev-only: ?holdLoading=boot|page|game|state keeps that loading screen up (state: the board gets no game state) for inspection
// (docs/dev-scenarios/platform.md#loading-screens). Always false in production builds.
export const holdsLoading = stage => import.meta.env.DEV
    && new URLSearchParams(globalThis.location?.search).get('holdLoading') === stage;

// A component that never finishes loading, so the nearest Suspense fallback stays.
export const NeverLoads = lazy(() => new Promise(() => {}));
