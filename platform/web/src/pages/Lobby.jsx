/**
 * Lobby.jsx - 游戏大厅：游戏选择页面
 * 
 * 职责：
 * 1. 从 game-registry 动态导入所有可用游戏
 * 2. 自适应卡片网格 (手机 1 列 / 平板及桌面 2 列)
 * 3. 共享设置入口（语言 / 外观）
 */

import { cn } from '@utils/utils';
import { lazy, Suspense } from 'react';
import { GAME_REGISTRY } from '@shared/game-registry';
import { ArrowRight, Lock } from 'lucide-react';
import KbgLogo from '../components/KbgLogo.jsx';
import { useNavigate } from 'react-router';
import SettingsButton from '../components/SettingsButton.jsx';
import { useRoom } from '../core/contexts/RoomContext';
import { useCopy } from '../i18n/useCopy.js';
import { SITE_NAME, useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { useLocale } from '../core/contexts/LocaleContext.jsx';
import { getLocalizedGame } from '../i18n/gameCopy.js';

// Gate the import itself so production never traverses the eager scenario registry.
const DevPanel = import.meta.env.DEV
    ? lazy(() => import('../components/DevPanel').then(module => ({ default: module.DevPanel })))
    : null;

export default function Lobby() {
    const t = useCopy();
    useDocumentTitle(t('lobby:title'), SITE_NAME);
    const { locale } = useLocale();
    const navigate = useNavigate();
    const { availableGameIds } = useRoom();
    const allGames = GAME_REGISTRY;

    return (
        <div className="flex flex-col min-h-screen bg-neutral-100 dark:bg-neutral-950 p-4 sm:p-8 font-sans transition-colors">
            <div className="w-full max-w-3xl mx-auto flex flex-col flex-1">
                {/* 顶部工具栏：个人设置 */}
                <div className="flex justify-end mb-2">
                    <SettingsButton />
                </div>

                {/* 页面头部 */}
                <header className="mb-8 sm:mb-10 flex flex-col items-center text-center">
                    <KbgLogo className="w-24 sm:w-28 h-auto mb-2" />
                    <h1 className="text-3xl sm:text-4xl font-extrabold text-neutral-900 dark:text-neutral-50 mb-2 tracking-tight">{t('lobby:title')}</h1>
                    <p className="text-sm sm:text-base text-neutral-500 dark:text-neutral-400 font-medium">{t('lobby:subtitle')}</p>
                </header>

                {/* 游戏卡片网格：手机1列，平板+ 2列 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    {allGames.map((registeredGame) => {
                        const game = getLocalizedGame(registeredGame, locale);
                        const isEnabled = game.enabled && !!availableGameIds?.includes(game.id);

                        return (
                            <button
                                key={game.id}
                                onClick={() => { if (isEnabled) navigate(`/${game.id}`); }}
                                disabled={!isEnabled}
                                className={cn(
                                    "px-4 py-4 sm:px-5 sm:py-5 rounded-2xl border-2 transition-all group flex items-center justify-between gap-3 sm:gap-4 text-left",
                                    isEnabled
                                        ? "border-neutral-200 bg-white hover:border-blue-500 hover:shadow-lg hover:shadow-blue-500/10 cursor-pointer dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-blue-400 dark:hover:shadow-blue-400/10"
                                        : "border-neutral-100 bg-neutral-50 opacity-60 cursor-not-allowed dark:border-neutral-900 dark:bg-neutral-900/40"
                                )}
                            >
                                {/* 左侧：图标 + 信息 */}
                                <div className="flex gap-3 sm:gap-4 items-center min-w-0">
                                    <span className="text-3xl sm:text-4xl shrink-0">{game.icon}</span>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <h3 className="font-bold text-lg sm:text-xl text-neutral-900 dark:text-neutral-50">{game.name_ch}</h3>
                                            {!isEnabled && (
                                                <span className="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-neutral-200 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-500">
                                                    <Lock size={10} />
                                                    {t(!game.enabled ? 'lobby:comingSoon' : availableGameIds === null ? 'lobby:connecting' : 'lobby:unavailable')}
                                                </span>
                                            )}
                                        </div>
                                        {locale !== 'en' && <p className="text-sm font-medium text-neutral-500 dark:text-neutral-400">{game.name_en}</p>}
                                        <p className="text-sm text-neutral-600 dark:text-neutral-500 mt-1 leading-normal">{game.description}</p>
                                    </div>
                                </div>

                                {/* 右侧：箭头 */}
                                {isEnabled && (
                                    <div className="shrink-0 text-neutral-400 group-hover:text-blue-500 dark:text-neutral-500 dark:group-hover:text-blue-400 transition-colors">
                                        <ArrowRight size={20} />
                                    </div>
                                )}
                            </button>
                        );
                    })}
                </div>

                {/* Dev-only unified scenario panel — auto-discovers games/[id]/frontend/devScenarios.js */}
                {import.meta.env.DEV && (
                    <Suspense fallback={null}>
                        <DevPanel />
                    </Suspense>
                )}

                {/* 免责声明 + 第三方素材与开源库的许可声明；open-source.txt 由 vite build 生成 */}
                <footer className="mt-auto pt-8 text-center text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                    <p className="max-w-xl mx-auto">{t('lobby:footer.disclaimer')}</p>
                    <div className="flex flex-wrap justify-center gap-x-6">
                        {[['image-credits', 'imageCredits'], ['open-source', 'openSource']].map(([file, key]) => (
                            <a key={file} href={`/licenses/${file}.txt`} target="_blank" rel="noopener noreferrer"
                                className="inline-flex items-center min-h-11 underline underline-offset-2 hover:text-neutral-900 dark:hover:text-neutral-50">
                                {t(`lobby:footer.${key}`)}
                            </a>
                        ))}
                    </div>
                </footer>
            </div>
        </div>
    );
}
