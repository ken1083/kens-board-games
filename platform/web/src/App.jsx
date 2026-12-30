/**
 * App.jsx - 全局应用路由器
 * 
 * 职责：
 * 1. 管理应用的路由
 * 2. 提供全局上下文 (Theme / Dialog / Room)
 */

import { lazy, Suspense, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router';
import { holdsLoading, NeverLoads } from './components/loadingHold.js';
import LoadingLogo from './components/LoadingLogo.jsx';
import { normalizeGameId } from '@shared/game-registry';
import { ThemeProvider } from './core/contexts/ThemeContext';
import { DialogProvider } from './core/contexts/DialogContext';
import { RoomProvider } from './core/contexts/RoomContext';
import InactiveTabOverlay from './components/InactiveTabOverlay';
import { useTabActive } from './hooks/useTabActive';
import { I18nextProvider } from 'react-i18next';
import { i18n } from './i18n/runtime.js';
import { LocaleProvider } from './core/contexts/LocaleContext.jsx';
import { getPreviewLocale } from './core/contexts/locale.js';
import SettingsShortcut from './components/SettingsShortcut.jsx';

import Lobby from './pages/Lobby';

// Pages after the lobby stay out of the entry chunk, then preload while the browser
// is idle so in-app navigation never waits on a chunk (and never shows a blank fallback).
// React.lazy suspends on first render even when the module is cached, so a preloaded
// page renders its loaded component directly. The choice is fixed per mount: swapping
// Lazy for Loaded on a mounted page would remount it and lose its state.
function lazyPage(load) {
  const Lazy = lazy(load);
  let Loaded = null;
  function Page(props) {
    const [Component] = useState(() => Loaded ?? Lazy);
    if (holdsLoading('page')) return <NeverLoads />;
    return <Component {...props} />;
  }
  Page.preload = () => load().then(module => { Loaded = module.default; });
  return Page;
}

const GameMenu = lazyPage(() => import('./pages/GameMenu'));
const Room = lazyPage(() => import('./pages/Room'));
const Game = lazyPage(() => import('./pages/Game'));
// Same logo as the index.html boot screen, so a direct link stays on one loading screen.
const pageLoading = <LoadingLogo />;

function preloadPages() {
  if (navigator.connection?.saveData) return;
  const run = () => [GameMenu, Room, Game].forEach(page => page.preload().catch(() => {})); // a failed preload retries on navigation
  if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 3000 });
  else setTimeout(run, 1500);
}

// Dev-only routes — tree-shaken from production builds.
const DevScenario = import.meta.env.DEV ? lazy(() => import('./pages/DevScenario.jsx')) : null;
const DevWorkbench = import.meta.env.DEV ? lazy(() => import('./pages/DevWorkbench.jsx')) : null;
const DevLogs = import.meta.env.DEV ? lazy(() => import('./pages/DevLogs.jsx')) : null;
const RulesFormatGuide = import.meta.env.DEV ? lazy(() => import('./pages/RulesFormatGuide.jsx')) : null;
const ToastPreview = import.meta.env.DEV
  ? lazy(() => import('./pages/ToastPreview.jsx'))
  : null;

function App() {
  const isTabActive = useTabActive();
  const location = useLocation();
  useEffect(preloadPages, []);
  const requestedId = location.pathname.split('/')[1];
  const canonicalId = normalizeGameId(requestedId);
  if (canonicalId !== requestedId) {
    const pathname = location.pathname.replace(`/${requestedId}`, `/${canonicalId}`);
    return <Navigate to={{ pathname, search: location.search, hash: location.hash }} state={location.state} replace />;
  }

  const initialLocale = import.meta.env.DEV ? getPreviewLocale(location.search) : undefined;

  return (
    <LocaleProvider initialLocale={initialLocale}>
    <I18nextProvider i18n={i18n}>
    <ThemeProvider>
      <DialogProvider>
        <RoomProvider>
          <SettingsShortcut />
          {!isTabActive && <InactiveTabOverlay />}
          <Routes>
            {import.meta.env.DEV && ToastPreview && (
              <Route path="/dev-ui/shared/toasts" element={(
                <Suspense fallback={<div>Loading…</div>}><ToastPreview /></Suspense>
              )} />
            )}
            {/* 视图1: HOME_LOBBY - 游戏列表页面 */}
            <Route path="/" element={<Lobby />} />

            {/* 视图2: GAME_MENU - 加入/创建房间页面 */}
            <Route path="/:gameId" element={<Suspense fallback={pageLoading}><GameMenu /></Suspense>} />

            {/* 视图3: ROOM - 房间大厅 */}
            <Route path="/:gameId/:roomId" element={<Suspense fallback={pageLoading}><Room /></Suspense>} />

            {/* 视图4: IN_GAME - 游戏进行中 */}
            <Route path="/:gameId/:roomId/play" element={<Suspense fallback={pageLoading}><Game /></Suspense>} />

            {/* DEV-only: 统一 dev scenario 入口 (view/animate/live) */}
            {import.meta.env.DEV && DevWorkbench && (
              <Route
                path="/dev"
                element={(
                  <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-neutral-500">Loading workbench...</div>}>
                    <DevWorkbench />
                  </Suspense>
                )}
              />
            )}

            {import.meta.env.DEV && DevLogs && (
              <Route path="/dev/logs" element={<Suspense fallback={pageLoading}><DevLogs /></Suspense>} />
            )}

            {import.meta.env.DEV && DevScenario && (
              <Route
                path="/dev/:gameId/:scenarioId"
                element={(
                  <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-neutral-500">加载…</div>}>
                    <DevScenario />
                  </Suspense>
                )}
              />
            )}

            {import.meta.env.DEV && RulesFormatGuide && (
              <Route path="/dev-ui/rules/formats" element={(
                <Suspense fallback={<div className="min-h-screen flex items-center justify-center">加载格式示例…</div>}>
                  <RulesFormatGuide />
                </Suspense>
              )} />
            )}
          </Routes>
        </RoomProvider>
      </DialogProvider>
    </ThemeProvider>
    </I18nextProvider>
    </LocaleProvider>
  );
}

export default App;
