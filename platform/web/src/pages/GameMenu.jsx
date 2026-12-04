/**
 * GameMenu.jsx - 加入/创建房间页面
 * 
 * 职责：
 * 1. 显示游戏详情和规则
 * 2. 提供玩家输入表单（昵称、房间号）
 * 3. 处理加入/创建房间的Socket通讯
 * 
 * 响应式：
 *   手机/平板 (< lg)：tabbed 布局 — 加入 vs 规则
 *   桌面 (≥ lg)：左右两栏布局 — 表单 + 规则
 */

import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useCopy } from '../i18n/useCopy.js';
import { useLocale } from '../core/contexts/LocaleContext.jsx';
import { getLocalizedGame, getGlyphLabels, localizeGameRules } from '../i18n/gameCopy.js';
import { roomRequestFailure } from '../i18n/roomCopy.js';
import { useRoom } from '../core/contexts/RoomContext';
import { useDialog } from '../core/contexts/DialogContext';
import { socket, SOCKET_ACK_TIMEOUT_MS } from '../core/services/socket';
import { CLIENT_EVENTS } from '@shared/events';
import { cn } from '../lib/utils';
import { User, Hash, ArrowLeft, BookOpen, Info, ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import { isValidRoomId } from '../../../../shared/validators';
import { getEnabledGames } from '@shared/game-registry';
import { useParams, useNavigate } from 'react-router';
import SettingsButton from '../components/SettingsButton.jsx';
import { RulesContent } from '../components/game/RulesContent';
import { handleRuleEscape } from '../components/game/rulesSelection';
import { RulesText } from '../components/game/RulesText';
import { SITE_NAME, useDocumentTitle } from '../hooks/useDocumentTitle.js';
import forSaleRulebookUrl from '@games/for-sale/For-Sale_Rulebook_EN_IELLO_2020.pdf?url';
import noThanksRulebookUrl from '@games/no-thanks/02455-GB-AmigoRule.pdf?url';
import marrakechRulebookUrl from '@games/marrakech/GIGAMIC_MARRAKESH_RULES_EN.pdf?url';
import battleLineRulebookUrl from '@games/battle-line/BattleLineRules.pdf?url';

const rulebookUrls = {
    'for-sale': forSaleRulebookUrl,
    'no-thanks': noThanksRulebookUrl,
    'marrakech': marrakechRulebookUrl,
    'battle-line': battleLineRulebookUrl,
};

export default function GameMenu() {
    const t = useCopy();
    const { locale } = useLocale();
    const { gameId } = useParams();
    const navigate = useNavigate();
    const gameDef = getLocalizedGame(getEnabledGames().find(g => g.id === gameId), locale);

    // ⚠️ Rules of Hooks: ALL hooks must be called unconditionally on every render.
    // Don't early-return before hooks. Use useEffect for side-effects like navigate().
    const { getActiveRoomsByGame, updateActiveRoom, availableGameIds } = useRoom();
    const isAvailable = !!availableGameIds?.includes(gameId);
    const { showToast } = useDialog();
    // Include retained lobbies and games so the player can switch back to either.
    const activeRoomsForGame = gameDef ? getActiveRoomsByGame(gameId) : [];
    useDocumentTitle(gameDef?.name_ch, SITE_NAME);   // getLocalizedGame puts the current language's name in name_ch

    const [name, setName] = useState('');
    const [roomCode, setRoomCode] = useState('');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [roomsExpanded, setRoomsExpanded] = useState(true);
    // 手机/平板：tab 切换
    const [tab, setTab] = useState('join'); // 'join' | 'rules'
    const [ruleDirectoryOpen, setRuleDirectoryOpen] = useState(false);
    const [selectedRuleChapter, setSelectedRuleChapter] = useState(null);
    const tabScrollRef = useRef({ join: 0, rules: 0 });
    const restoreTabScrollRef = useRef(false);
    const changeTab = next => {
        if (next === tab) return;
        tabScrollRef.current[tab] = window.scrollY;
        restoreTabScrollRef.current = true;
        setTab(next);
    };
    useLayoutEffect(() => {
        if (!restoreTabScrollRef.current) return;
        window.scrollTo({ top: tabScrollRef.current[tab], behavior: 'instant' });
        restoreTabScrollRef.current = false;
    }, [tab]);

    // 如果 gameDef 找不到，安全地在 effect 中跳回首页（不要在 render 期间 navigate）
    useEffect(() => {
        if (!gameDef) navigate('/');
    }, [gameDef, navigate]);

    if (!gameDef) return null;

    const handleJoin = (e) => {
        e.preventDefault();
        setError('');
        if (!isAvailable || isLoading) return;

        if (roomCode.trim().length > 0 && !isValidRoomId(roomCode.trim())) {
            setError({ key: 'menu:roomCode.invalid' });
            return;
        }

        setIsLoading(true);
        // 名字留空时直接发空串 —— 服务端 sanitizeName 的 fallback 会生成
        // "Player N" 随机名（RoomManager 对 create/join 两条路径都兜底）。
        // 不在前端调用 Math.random：组件内的非纯函数会被 react 编译器规则拒绝。
        const finalName = name.trim();

        const userTypedCode = roomCode.trim();
        socket.timeout(SOCKET_ACK_TIMEOUT_MS).emit(
            CLIENT_EVENTS.JOIN_OR_CREATE_ROOM,
            {
                roomId: userTypedCode,
                playerName: finalName,
                gameType: gameDef.id
            },
            (timeoutError, res) => {
                setIsLoading(false);
                if (timeoutError) {
                    setError({ key: 'menu:request.timeout' });
                    return;
                }
                if (res?.success) {
                    updateActiveRoom(res.room);
                    // 用户输入了一个不存在的房间号 → 服务器自动创建了它。
                    // 提示用户他们现在是新房间的房主，避免 "为什么我变成了房主" 的困惑。
                    if (res.isNew && userTypedCode.length > 0) {
                        showToast(
                            { key: 'menu:room.createdMissing', params: { roomCode: res.room.id } },
                            'info'
                        );
                    }
                    navigate(`/${gameId}/${res.room.id}`);
                } else {
                    setError(roomRequestFailure(res, 'room:feedback.serverRequestFailed'));
                }
            }
        );
    };

    const localizedRules = localizeGameRules(gameDef.id, gameDef.rules, locale);
    const rules = rulebookUrls[gameDef.id] && localizedRules?.rulebook
        ? {
            ...localizedRules,
            rulebook: { ...localizedRules.rulebook, href: rulebookUrls[gameDef.id] },
        }
        : localizedRules;

    // ═══════════════════════════════════════════════════════════════════════════
    // 复用渲染：表单 + 规则（在两种布局中复用）
    // ═══════════════════════════════════════════════════════════════════════════

    const renderFormSection = (idSuffix) => (
        <form onSubmit={handleJoin} className="space-y-5">
            {!isAvailable && (
                <p role="status" className="text-sm font-semibold text-amber-700 dark:text-amber-400">
                    {t(availableGameIds === null ? 'menu:availability.checking' : 'menu:availability.unavailable')}
                </p>
            )}
            {/* 玩家昵称 */}
            <div>
                <label className="block space-y-2">
                    <span className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 ml-1 block">{t('room:nickname')}</span>
                    <span className="relative block">
                        <User aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 dark:text-neutral-500" size={16} />
                        <input
                            type="text"
                            maxLength={15}
                            value={name}
                            disabled={isLoading}
                            onChange={(e) => setName(e.target.value)}
                            placeholder={t('menu:nickname.placeholder')}
                            aria-describedby={`menu-nickname-hint-${idSuffix}`}
                            className="w-full pl-10 pr-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all font-normal text-base leading-normal text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-600"
                        />
                    </span>
                </label>
                <p id={`menu-nickname-hint-${idSuffix}`} className="mt-1.5 mx-1 text-[13px] font-normal leading-normal text-slate-500 dark:text-neutral-400 [overflow-wrap:anywhere]">
                    {t('menu:nickname.hint')}
                </p>
            </div>

            {/* 房间号 */}
            <div className="space-y-2">
                <div>
                    <label className="block space-y-2">
                        <span className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 ml-1 block">{t('room:code')}</span>
                        <span className="relative block">
                            <Hash aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 dark:text-neutral-500" size={16} />
                            <input
                                type="text"
                                maxLength={4}
                                value={roomCode}
                                disabled={isLoading}
                                onChange={(e) => {
                                    const filtered = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                                    setRoomCode(filtered);
                                }}
                                placeholder={t('menu:roomCode.placeholder')}
                                aria-describedby={`menu-room-code-hint-${idSuffix}`}
                                className="w-full pl-10 pr-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all font-normal text-base leading-normal text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-600"
                            />
                        </span>
                    </label>
                    <p id={`menu-room-code-hint-${idSuffix}`} className="mt-1.5 mx-1 text-[13px] font-normal leading-normal text-slate-500 dark:text-neutral-400 [overflow-wrap:anywhere]">
                        {t('menu:roomCode.hint')}
                    </p>
                </div>
                {roomCode.length > 0 && (
                    <div className={cn(
                        "text-xs font-semibold ml-1",
                        roomCode.length === 4 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                    )}>
                        {roomCode.length === 4 ? t('room:codeFormatValid') : '⚠ ' + t('menu:roomCode.incomplete')}
                    </div>
                )}
                {roomCode.length === 4 && (
                    <p className="text-[13px] text-neutral-500 dark:text-neutral-400 ml-1 leading-normal">
                        {t('menu:roomCode.willCreate')}
                    </p>
                )}

                {/* 活动房间列表（本游戏全部，最近在最上，可展开/收起） */}
                {activeRoomsForGame.length > 0 && (
                    <div className="mt-2 rounded-xl border border-blue-100 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 overflow-hidden">
                        <button
                            type="button"
                            onClick={(e) => { e.preventDefault(); setRoomsExpanded(v => !v); }}
                            className="w-full min-h-11 flex items-center justify-between gap-2 px-3 py-2.5 text-blue-700 dark:text-blue-300 text-xs font-semibold"
                            aria-expanded={roomsExpanded}
                        >
                            <span className="flex items-center gap-2 min-w-0">
                                <Info className="shrink-0" size={14} />
                                <span className="truncate">
                                    {t('menu:savedRooms.summary', { count: activeRoomsForGame.length })}
                                </span>
                            </span>
                            {roomsExpanded
                                ? <ChevronUp className="shrink-0" size={14} />
                                : <ChevronDown className="shrink-0" size={14} />}
                        </button>
                        {roomsExpanded && (
                            <ul className="border-t border-blue-100 dark:border-blue-900 divide-y divide-blue-100 dark:divide-blue-900">
                                {activeRoomsForGame.map((room) => (
                                    <li key={room.id}>
                                        <button
                                            type="button"
                                            onClick={(e) => { e.preventDefault(); navigate(`/${gameId}/${room.id}`); }}
                                            className="w-full min-h-11 flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-blue-100 dark:hover:bg-blue-900/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                                            aria-label={t('menu:savedRooms.return', { roomCode: room.id })}
                                        >
                                            <span className="flex items-center gap-2 min-w-0">
                                                <span className="font-mono font-bold text-sm text-blue-800 dark:text-blue-200">{t('menu:savedRooms.code', { roomCode: room.id })}</span>
                                                <span className={cn(
                                                    "text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0",
                                                    room.status === 'playing'
                                                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300"
                                                        : "bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
                                                )}>
                                                    {t(room.status === 'playing' ? 'menu:savedRooms.playing' : 'menu:savedRooms.waiting')}
                                                </span>
                                            </span>
                                            <span className="shrink-0 bg-blue-600 dark:bg-blue-500 text-white px-2.5 py-1 rounded-md text-[13px] leading-normal flex items-center" aria-hidden="true">
                                                <ArrowRight size={14} />
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}
            </div>

            {error && (
                <div role="alert" className="p-3 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-sm font-semibold rounded-xl text-left border border-red-100 dark:border-red-900">
                    {typeof error === 'string' ? error : t(error.key)}
                </div>
            )}

            <button
                type="submit"
                aria-busy={isLoading}
                disabled={!isAvailable || isLoading || (roomCode.length > 0 && !isValidRoomId(roomCode))}
                className="w-full bg-neutral-900 hover:bg-black text-white dark:bg-neutral-100 dark:hover:bg-white dark:text-neutral-900 font-bold py-3.5 rounded-xl transition-all shadow-lg shadow-black/10 dark:shadow-black/40 flex items-center justify-center gap-2 mt-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
                {isLoading
                    ? t(roomCode.length > 0 ? 'menu:request.entering' : 'menu:request.creating')
                    : t(roomCode.length > 0 ? 'room:enter' : 'room:create')}
            </button>
        </form>
    );

    const RulesSection = <div className="gm-rules rules-reader"><RulesContent rules={rules} showBrief={false}
        directoryOpen={ruleDirectoryOpen} onDirectoryToggle={setRuleDirectoryOpen}
        selectedChapter={selectedRuleChapter} onChapterSelect={setSelectedRuleChapter} /></div>;

    // ═══════════════════════════════════════════════════════════════════════════
    // 主渲染
    // ═══════════════════════════════════════════════════════════════════════════

    return (
        <div className="min-h-screen bg-neutral-100 dark:bg-neutral-950 font-sans transition-colors"
            onKeyDown={event => {
                if (event.target.closest?.('dialog[open]')) return;
                handleRuleEscape(event, event.currentTarget, setSelectedRuleChapter);
            }}>
            {/* ── 桌面布局 (lg+)：左右两栏 ── */}
            <div className="hidden lg:flex lg:flex-row lg:h-screen max-w-[1400px] mx-auto">
                {/* 左栏：返回 + 游戏信息 + 表单 */}
                <div className="w-[38%] min-w-[340px] max-w-[460px] bg-white dark:bg-neutral-900 px-10 py-10 flex flex-col border-r border-neutral-100 dark:border-neutral-800 overflow-y-auto">
                    <div className="flex items-center justify-between mb-8">
                        <button
                            onClick={() => navigate('/')}
                            title={t('common:navigation.backToLobby')}
                            aria-label={t('common:navigation.backToLobby')}
                            className="flex items-center gap-1.5 text-sm font-medium text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100 transition-colors"
                        >
                            <ArrowLeft size={15} /> {t('common:back')}
                        </button>
                        <SettingsButton />
                    </div>

                    <header className="mb-8 text-center">
                        <div aria-hidden="true" className="text-5xl mb-3">{gameDef.icon}</div>
                        <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-50">{gameDef.name_ch}</h1>
                        {rules?.brief && (
                            <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed text-left mt-3"><RulesText text={rules.brief} glyphLabels={getGlyphLabels(locale)} /></p>
                        )}
                    </header>

                    {/* <h2 className="text-center text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4">房间通行证</h2> */}
                    {renderFormSection('desktop')}
                </div>

                {/* 右栏：规则 */}
                <div className="gm-rules-scroll rules-reader flex-1 bg-neutral-50 dark:bg-neutral-950/50 px-10 py-10 overflow-y-auto">
                    <h2 className="flex items-center gap-2 text-neutral-800 dark:text-neutral-200 font-bold text-base mb-6 pb-3 border-b border-neutral-200 dark:border-neutral-800">
                        <BookOpen size={18} className="text-blue-600 dark:text-blue-400" />
                        {t('menu:rules.heading')}
                    </h2>
                    {RulesSection}
                </div>
            </div>

            {/* ── 手机/平板布局 (< lg)：Tab 切换 ── */}
            <div className="lg:hidden">
                <div className="max-w-[480px] mx-auto px-5 pb-12">
                    {/* 顶部栏 */}
                    <div className="py-4 flex items-center justify-between">
                        <button
                            onClick={() => navigate('/')}
                            title={t('common:navigation.backToLobby')}
                            aria-label={t('common:navigation.backToLobby')}
                            className="flex items-center gap-1.5 text-sm font-medium text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
                        >
                            <ArrowLeft size={15} /> {t('common:back')}
                        </button>
                        <SettingsButton />
                    </div>

                    {/* 游戏头部 */}
                    <div className="flex items-center gap-4 py-2 mb-2">
                        <span aria-hidden="true" className="shrink-0 text-4xl leading-none">
                            <span className="relative -top-1">{gameDef.icon}</span>
                        </span>
                        <h1 className="min-w-0 text-xl font-bold text-neutral-900 dark:text-neutral-50">{gameDef.name_ch}</h1>
                    </div><div>
                        {rules?.brief && (
                            <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed mb-5"><RulesText text={rules.brief} glyphLabels={getGlyphLabels(locale)} /></p>
                        )}
                    </div>

                    {/* Tab 切换 */}
                    <div className="sticky top-0 z-10 bg-neutral-100 dark:bg-neutral-950 py-3 mb-5">
                        <div className="flex gap-1 bg-neutral-200/70 dark:bg-neutral-900 rounded-xl p-1 backdrop-blur">
                            {/* <div className="flex gap-1 bg-neutral-200/70 dark:bg-neutral-900 rounded-xl p-1 mb-5"> */}
                            <button
                                onClick={() => changeTab('join')}
                                className={cn(
                                    "flex-1 py-2.5 rounded-lg text-sm font-semibold transition-all",
                                    tab === 'join'
                                        ? "bg-white text-neutral-900 shadow-sm dark:bg-neutral-800 dark:text-neutral-50"
                                        : "text-neutral-500 dark:text-neutral-400"
                                )}
                            >
                                {t('menu:tabs.joinCreate')}
                            </button>
                            <button
                                onClick={() => changeTab('rules')}
                                className={cn(
                                    "flex-1 py-2.5 rounded-lg text-sm font-semibold transition-all",
                                    tab === 'rules'
                                        ? "bg-white text-neutral-900 shadow-sm dark:bg-neutral-800 dark:text-neutral-50"
                                        : "text-neutral-500 dark:text-neutral-400"
                                )}
                            >
                                {t('menu:tabs.rules')}
                            </button>
                        </div>
                    </div>

                    {tab === 'join' ? (
                        <div className="bg-white dark:bg-neutral-900 rounded-2xl p-5 border border-neutral-200 dark:border-neutral-800">
                            {renderFormSection('mobile')}
                        </div>
                    ) : (
                        RulesSection
                    )}
                </div>
            </div>
        </div >
    );
}
