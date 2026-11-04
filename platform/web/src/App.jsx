/**
 * App.jsx - 全局应用路由器
 * 
 * 职责：
 * 1. 管理应用的路由
 * 2. 提供全局上下文 (Theme / Dialog / Room)
 */

import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router';
import { normalizeGameId } from '@shared/game-registry';
import { ThemeProvider } from './core/contexts/ThemeContext';
import { DialogProvider } from './core/contexts/DialogContext';
import { RoomProvider } from './core/contexts/RoomContext';
import InactiveTabOverlay from './components/InactiveTabOverlay';
import { useTabActive } from './hooks/useTabActive';
import { P01Provider } from './i18n/P01Provider.jsx';
import { LocaleProvider } from './core/contexts/LocaleContext.jsx';
import SettingsShortcut from './components/SettingsShortcut.jsx';

import Lobby from './pages/Lobby';
import GameMenu from './pages/GameMenu';
import Room from './pages/Room';
import Game from './pages/Game';

// Dev-only routes — tree-shaken from production builds.
const DevScenario = import.meta.env.DEV ? lazy(() => import('./pages/DevScenario.jsx')) : null;
const DevWorkbench = import.meta.env.DEV ? lazy(() => import('./pages/DevWorkbench.jsx')) : null;
const DevGallery = import.meta.env.DEV ? lazy(() => import('./pages/DevGallery.jsx')) : null;
const P01Review = import.meta.env.DEV ? lazy(() => import('./pages/P01Review.jsx')) : null;
const MarrakechActionDockMockup = import.meta.env.DEV
  ? lazy(() => import('@games/marrakech/frontend/ActionDockMockup.jsx'))
  : null;
const RulesMockup = import.meta.env.DEV ? lazy(() => import('./pages/RulesMockup.jsx')) : null;
const RulesFormatGuide = import.meta.env.DEV ? lazy(() => import('./pages/RulesFormatGuide.jsx')) : null;
const NoThanksLayoutMockup = import.meta.env.DEV
  ? lazy(() => import('@games/no-thanks/frontend/LayoutMockup.jsx'))
  : null;
const RoomPanelMockup = import.meta.env.DEV
  ? lazy(() => import('./pages/RoomPanelMockup.jsx'))
  : null;
const RoomHeaderMockup = import.meta.env.DEV
  ? lazy(() => import('./pages/RoomHeaderMockup.jsx'))
  : null;
const ToastPreview = import.meta.env.DEV
  ? lazy(() => import('./pages/ToastPreview.jsx'))
  : null;
const HighSocietyPageMockup = import.meta.env.DEV
  ? lazy(() => import('@games/high-society/frontend/PageMockup.jsx'))
  : null;
const HighSocietyAssetGallery = import.meta.env.DEV
  ? lazy(() => import('@games/high-society/frontend/AssetGallery.jsx'))
  : null;

function App() {
  const isTabActive = useTabActive();
  const location = useLocation();
  const requestedId = location.pathname.split('/')[1];
  const canonicalId = normalizeGameId(requestedId);
  if (canonicalId !== requestedId) {
    const pathname = location.pathname.replace(`/${requestedId}`, `/${canonicalId}`);
    return <Navigate to={{ pathname, search: location.search, hash: location.hash }} state={location.state} replace />;
  }

  return (
    <LocaleProvider initialLocale={import.meta.env.DEV ? new URLSearchParams(location.search).get('p01locale') || undefined : undefined}>
    <P01Provider>
    <ThemeProvider>
      <DialogProvider>
        <RoomProvider>
          <SettingsShortcut />
          {!isTabActive && <InactiveTabOverlay />}
          <Routes>
            {import.meta.env.DEV && P01Review && (
              <Route path="/dev-ui/shared/p01-copy" element={(
                <Suspense fallback={<div>Loading P01 review…</div>}><P01Review /></Suspense>
              )} />
            )}
            {import.meta.env.DEV && RoomHeaderMockup && (
              <Route path="/dev-ui/shared/room-header" element={(
                <Suspense fallback={<div>加载房间导航预览…</div>}><RoomHeaderMockup /></Suspense>
              )} />
            )}
            {import.meta.env.DEV && HighSocietyAssetGallery && (
              <Route path="/dev-ui/high-society/assets" element={(
                <Suspense fallback={<div>加载牌面提案…</div>}><HighSocietyAssetGallery /></Suspense>
              )} />
            )}
            {import.meta.env.DEV && HighSocietyPageMockup && (
              <Route path="/dev-ui/high-society/page" element={(
                <Suspense fallback={<div>加载游戏页预览…</div>}><HighSocietyPageMockup /></Suspense>
              )} />
            )}
            {import.meta.env.DEV && RoomPanelMockup && (
              <Route path="/dev-ui/shared/room-panel" element={(
                <Suspense fallback={<div>Loading…</div>}><RoomPanelMockup /></Suspense>
              )} />
            )}
            {import.meta.env.DEV && ToastPreview && (
              <Route path="/dev-ui/shared/toasts" element={(
                <Suspense fallback={<div>Loading…</div>}><ToastPreview /></Suspense>
              )} />
            )}
            {/* 视图1: HOME_LOBBY - 游戏列表页面 */}
            <Route path="/" element={<Lobby />} />

            {/* 视图2: GAME_MENU - 加入/创建房间页面 */}
            <Route path="/:gameId" element={<GameMenu />} />

            {/* 视图3: ROOM - 房间大厅 */}
            <Route path="/:gameId/:roomId" element={<Room />} />

            {/* 视图4: IN_GAME - 游戏进行中 */}
            <Route path="/:gameId/:roomId/play" element={<Game />} />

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

            {/* DEV-only: 资产画廊 — 手机宽度下隔离预览游戏视觉资产 */}
            {import.meta.env.DEV && DevGallery && (
              <Route
                path="/dev-gallery/:gameId"
                element={(
                  <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-neutral-500">加载…</div>}>
                    <DevGallery />
                  </Suspense>
                )}
              />
            )}

            {import.meta.env.DEV && MarrakechActionDockMockup && (
              <Route
                path="/dev-ui/marrakech/action-dock"
                element={(
                  <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-neutral-500">Loading…</div>}>
                    <MarrakechActionDockMockup />
                  </Suspense>
                )}
              />
            )}
            {import.meta.env.DEV && RulesMockup && (
              <Route path="/dev-ui/rules" element={(
                <Suspense fallback={<div className="min-h-screen flex items-center justify-center">加载规则原型…</div>}>
                  <RulesMockup />
                </Suspense>
              )} />
            )}
            {import.meta.env.DEV && RulesFormatGuide && (
              <Route path="/dev-ui/rules/formats" element={(
                <Suspense fallback={<div className="min-h-screen flex items-center justify-center">加载格式示例…</div>}>
                  <RulesFormatGuide />
                </Suspense>
              )} />
            )}
            {import.meta.env.DEV && NoThanksLayoutMockup && (
              <Route path="/dev-ui/no-thanks/layouts" element={(
                <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-neutral-500">Loading…</div>}>
                  <NoThanksLayoutMockup />
                </Suspense>
              )} />
            )}
          </Routes>
        </RoomProvider>
      </DialogProvider>
    </ThemeProvider>
    </P01Provider>
    </LocaleProvider>
  );
}

export default App;
