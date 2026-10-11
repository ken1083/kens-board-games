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

import { useState, useEffect } from 'react';
import { useRoom } from '../core/contexts/RoomContext';
import { useDialog } from '../core/contexts/DialogContext';
import { socket, SOCKET_ACK_TIMEOUT_MS } from '../core/services/socket';
import { CLIENT_EVENTS } from '@shared/events';
import { cn } from '../lib/utils';
import { User, Hash, ArrowLeft, BookOpen, Info, ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import { isValidRoomId } from '../../../../shared/validators';
import { getEnabledGames } from '@shared/game-registry';
import { useParams, useNavigate } from 'react-router';
import ThemeToggle from '../components/ThemeToggle';
import { parseInlineTokens } from '../components/game/InlineGlyph';
import forSaleRulebookUrl from '@games/for-sale/For-Sale_Rulebook_EN_IELLO_2020.pdf?url';
import noThanksRulebookUrl from '@games/no-thanks/02455-GB-AmigoRule.pdf?url';

const rulebookUrls = {
    'for-sale': forSaleRulebookUrl,
    'no-thanks': noThanksRulebookUrl,
};

function renderRuleList(items, ordered = true, depth = 0) {
    const Tag = ordered ? 'ol' : 'ul';
    const paddingClass = `ml-${depth * 4 + 2}`;
    const listClass = ordered ? 'list-decimal' : 'list-disc';
    const className = `${listClass} list-inside ${paddingClass} space-y-1 text-xs sm:text-sm`;

    return (
        <Tag className={className}>
            {items.map((item, index) => {
                if (typeof item === 'string') {
                    return <li key={index}>{parseInlineTokens(item)}</li>;
                }

                return (
                    <li key={index}>
                        {item.text && <span>{parseInlineTokens(item.text)}</span>}
                        {item.list && renderRuleList(item.list, true, depth + 1)}
                    </li>
                );
            })}
        </Tag>
    );
}

export default function GameMenu() {
    const { gameId } = useParams();
    const navigate = useNavigate();
    const gameDef = getEnabledGames().find(g => g.id === gameId);

    // ⚠️ Rules of Hooks: ALL hooks must be called unconditionally on every render.
    // Don't early-return before hooks. Use useEffect for side-effects like navigate().
    const { getActiveRoomsByGame, updateActiveRoom } = useRoom();
    const { showToast } = useDialog();
    // 本游戏里玩家所在的全部房间（最近加入在最前）。一游一房对进行中的房间
    // 不生效，所以可能不止一个 —— 列全部，避免跳进被遗弃的房间。
    const activeRoomsForGame = gameDef ? getActiveRoomsByGame(gameId) : [];

    const [name, setName] = useState('');
    const [roomCode, setRoomCode] = useState('');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [roomsExpanded, setRoomsExpanded] = useState(true);
    // 手机/平板：tab 切换
    const [tab, setTab] = useState('join'); // 'join' | 'rules'

    // 如果 gameDef 找不到，安全地在 effect 中跳回首页（不要在 render 期间 navigate）
    useEffect(() => {
        if (!gameDef) navigate('/');
    }, [gameDef, navigate]);

    if (!gameDef) return null;

    const handleJoin = (e) => {
        e.preventDefault();
        setError('');

        if (roomCode.trim().length > 0 && !isValidRoomId(roomCode.trim())) {
            setError('房间号必须是4个字符，仅能包含字母和数字 (A-Z, 0-9)');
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
                    setError('连接服务器超时，请检查网络后重试');
                    return;
                }
                if (res.success) {
                    updateActiveRoom(res.room);
                    // 用户输入了一个不存在的房间号 → 服务器自动创建了它。
                    // 提示用户他们现在是新房间的房主，避免 "为什么我变成了房主" 的困惑。
                    if (res.isNew && userTypedCode.length > 0) {
                        showToast(
                            `房间 ${res.room.id} 不存在，已为你创建一个新房间`,
                            'info'
                        );
                    }
                    navigate(`/${gameId}/${res.room.id}`);
                } else {
                    setError(res.error || 'Failed to join room');
                }
            }
        );
    };

    const rules = rulebookUrls[gameDef.id] && gameDef.rules?.rulebook
        ? {
            ...gameDef.rules,
            rulebook: { ...gameDef.rules.rulebook, href: rulebookUrls[gameDef.id] },
        }
        : gameDef.rules;

    // ═══════════════════════════════════════════════════════════════════════════
    // 复用渲染：表单 + 规则（在两种布局中复用）
    // ═══════════════════════════════════════════════════════════════════════════

    const FormSection = (
        <form onSubmit={handleJoin} className="space-y-5">
            {/* 玩家昵称 */}
            <div className="space-y-2">
                <label className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 ml-1 block">您的名称 (Nickname)</label>
                <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 dark:text-neutral-500" size={16} />
                    <input
                        type="text"
                        maxLength={15}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="不填则随机生成"
                        className="w-full pl-10 pr-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all font-medium text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-600"
                    />
                </div>
            </div>

            {/* 房间号 */}
            <div className="space-y-2">
                <label className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 ml-1 block">房间号码 (Room Code)</label>
                <div className="relative">
                    <Hash className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 dark:text-neutral-500" size={16} />
                    <input
                        type="text"
                        maxLength={4}
                        value={roomCode}
                        onChange={(e) => {
                            const filtered = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                            setRoomCode(filtered);
                        }}
                        placeholder="留空 = 创建新房间"
                        className="w-full pl-10 pr-4 py-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all font-medium text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-600"
                    />
                </div>
                {roomCode.length > 0 && (
                    <div className={cn(
                        "text-xs font-semibold ml-1",
                        roomCode.length === 4 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                    )}>
                        {roomCode.length === 4 ? '✓ 房间号有效' : '⚠ 共需要4个字母/数字'}
                    </div>
                )}

                {/* 活动房间列表（本游戏全部，最近在最上，可展开/收起） */}
                {activeRoomsForGame.length > 0 && (
                    <div className="mt-2 rounded-xl border border-blue-100 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 overflow-hidden">
                        <button
                            type="button"
                            onClick={(e) => { e.preventDefault(); setRoomsExpanded(v => !v); }}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-blue-700 dark:text-blue-300 text-xs font-semibold"
                            aria-expanded={roomsExpanded}
                        >
                            <span className="flex items-center gap-2 min-w-0">
                                <Info className="shrink-0" size={14} />
                                <span className="truncate">
                                    你在本游戏有 {activeRoomsForGame.length} 个进行中的房间
                                </span>
                            </span>
                            {roomsExpanded
                                ? <ChevronUp className="shrink-0" size={14} />
                                : <ChevronDown className="shrink-0" size={14} />}
                        </button>
                        {roomsExpanded && (
                            <ul className="border-t border-blue-100 dark:border-blue-900 divide-y divide-blue-100 dark:divide-blue-900">
                                {activeRoomsForGame.map((room) => (
                                    <li key={room.id} className="flex items-center justify-between gap-2 px-3 py-2">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className="font-mono font-bold text-sm text-blue-800 dark:text-blue-200">Room {room.id}</span>
                                            <span className={cn(
                                                "text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0",
                                                room.status === 'playing'
                                                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300"
                                                    : "bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
                                            )}>
                                                {room.status === 'playing' ? '进行中' : '等待中'}
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={(e) => { e.preventDefault(); navigate(`/${gameId}/${room.id}`); }}
                                            className="shrink-0 bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white px-2.5 py-1 rounded-md text-xs transition-colors flex items-center"
                                            aria-label={`回到房间 ${room.id}`}
                                        >
                                            <ArrowRight size={14} />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}
            </div>

            {error && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-sm font-semibold rounded-xl text-center border border-red-100 dark:border-red-900">
                    {error}
                </div>
            )}

            <button
                type="submit"
                disabled={isLoading || (roomCode.length > 0 && !isValidRoomId(roomCode))}
                className="w-full bg-neutral-900 hover:bg-black text-white dark:bg-neutral-100 dark:hover:bg-white dark:text-neutral-900 font-bold py-3.5 rounded-xl transition-all shadow-lg shadow-black/10 dark:shadow-black/40 flex items-center justify-center gap-2 mt-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
                {roomCode.length > 0 ? '进入房间' : '创建房间'}
            </button>
        </form>
    );

    const RulesSection = (
        rules?.sections?.length > 0 ? (
            <div className="space-y-3 sm:space-y-4">
                {rules.brief && (
                    <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 leading-relaxed px-1">{parseInlineTokens(rules.brief)}</p>
                )}
                {rules.rulebook?.href && (
                    <a
                        href={rules.rulebook.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[52px] items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50/70 p-4 text-sm font-semibold text-blue-700 transition-colors hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-950/70"
                    >
                        <span>Click here to read the {rules.rulebook.label}</span>
                        <ArrowRight size={16} aria-hidden="true" />
                    </a>
                )}
                {rules.sections.map((step, i) => (
                    <div key={i} className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-100 dark:border-neutral-800 p-4 sm:p-5 flex gap-3 sm:gap-4 shadow-sm">
                        <div className="shrink-0 w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-xl sm:text-2xl">
                            {step.emoji}
                        </div>
                        <div className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed min-w-0">
                            <p className="text-[10px] font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-widest mb-1">{step.label}</p>
                            <p className="font-bold text-neutral-800 dark:text-neutral-200 text-sm sm:text-base mb-1.5">{step.title}</p>
                            <div className="space-y-2">
                                <p className="text-xs sm:text-sm">{parseInlineTokens(step.body)}</p>
                                {step.list && renderRuleList(step.list)}
                            </div>
                        </div>
                    </div>
                ))}
                {rules.source && (
                    <div className="mt-6 pt-6 border-t border-neutral-100 dark:border-neutral-800 text-center">
                        <p className="text-[10px] font-black tracking-[0.2em] text-neutral-400 dark:text-neutral-500 uppercase mb-2">游戏来源说明</p>
                        <p className="text-xs italic text-neutral-500 dark:text-neutral-400 leading-relaxed px-4 font-medium">{rules.source}</p>
                    </div>
                )}
            </div>
        ) : (
            <p className="text-sm text-neutral-400 dark:text-neutral-600">暂无介绍。</p>
        )
    );

    // ═══════════════════════════════════════════════════════════════════════════
    // 主渲染
    // ═══════════════════════════════════════════════════════════════════════════

    return (
        <div className="min-h-screen bg-neutral-100 dark:bg-neutral-950 font-sans transition-colors">
            {/* ── 桌面布局 (lg+)：左右两栏 ── */}
            <div className="hidden lg:flex lg:flex-row lg:h-screen max-w-[1400px] mx-auto">
                {/* 左栏：返回 + 游戏信息 + 表单 */}
                <div className="w-[38%] min-w-[340px] max-w-[460px] bg-white dark:bg-neutral-900 px-10 py-10 flex flex-col border-r border-neutral-100 dark:border-neutral-800 overflow-y-auto">
                    <div className="flex items-center justify-between mb-8">
                        <button
                            onClick={() => navigate('/')}
                            className="flex items-center gap-1.5 text-sm font-medium text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100 transition-colors"
                        >
                            <ArrowLeft size={15} /> 返回
                        </button>
                        <ThemeToggle />
                    </div>

                    <header className="mb-8 text-center">
                        <div className="text-5xl mb-3">{gameDef.icon}</div>
                        <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-50">{gameDef.name_ch}</h1>
                        <p className="text-base font-medium text-neutral-500 dark:text-neutral-400 mb-1">{gameDef.name_en}</p>
                        {rules?.brief && (
                            <p className="text-sm text-neutral-500 leading-relaxed text-justify mt-3">{parseInlineTokens(rules.brief)}</p>
                        )}
                    </header>

                    {/* <h2 className="text-center text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4">房间通行证</h2> */}
                    {FormSection}
                </div>

                {/* 右栏：规则 */}
                <div className="flex-1 bg-neutral-50 dark:bg-neutral-950/50 px-10 py-10 overflow-y-auto">
                    <h2 className="flex items-center gap-2 text-neutral-800 dark:text-neutral-200 font-bold text-base mb-6 pb-3 border-b border-neutral-200 dark:border-neutral-800">
                        <BookOpen size={18} className="text-blue-600 dark:text-blue-400" />
                        游戏介绍 / 规则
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
                            className="flex items-center gap-1.5 text-sm font-medium text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
                        >
                            <ArrowLeft size={15} /> 返回
                        </button>
                        <ThemeToggle />
                    </div>

                    {/* 游戏头部 */}
                    <div className="flex items-center gap-4 py-2 mb-2">
                        <span className="text-4xl">{gameDef.icon}</span>
                        <div className="min-w-0">
                            <h1 className="text-xl font-bold text-neutral-900 dark:text-neutral-50">{gameDef.name_ch}</h1>
                            <p className="text-sm text-neutral-500 dark:text-neutral-400 font-medium">{gameDef.name_en}</p>
                        </div>
                    </div><div>
                        {rules?.brief && (
                            <p className="text-sm text-neutral-500 leading-relaxed text-justify mb-5">{rules.brief}</p>
                        )}
                    </div>

                    {/* Tab 切换 */}
                    <div className="sticky top-0 z-10 bg-neutral-100 dark:bg-neutral-950 py-3 mb-5">
                        <div className="flex gap-1 bg-neutral-200/70 dark:bg-neutral-900 rounded-xl p-1 backdrop-blur">
                            {/* <div className="flex gap-1 bg-neutral-200/70 dark:bg-neutral-900 rounded-xl p-1 mb-5"> */}
                            <button
                                onClick={() => setTab('join')}
                                className={cn(
                                    "flex-1 py-2.5 rounded-lg text-sm font-semibold transition-all",
                                    tab === 'join'
                                        ? "bg-white text-neutral-900 shadow-sm dark:bg-neutral-800 dark:text-neutral-50"
                                        : "text-neutral-500 dark:text-neutral-400"
                                )}
                            >
                                加入 / 创建
                            </button>
                            <button
                                onClick={() => setTab('rules')}
                                className={cn(
                                    "flex-1 py-2.5 rounded-lg text-sm font-semibold transition-all",
                                    tab === 'rules'
                                        ? "bg-white text-neutral-900 shadow-sm dark:bg-neutral-800 dark:text-neutral-50"
                                        : "text-neutral-500 dark:text-neutral-400"
                                )}
                            >
                                游戏规则
                            </button>
                        </div>
                    </div>

                    {tab === 'join' ? (
                        <div className="bg-white dark:bg-neutral-900 rounded-2xl p-5 border border-neutral-200 dark:border-neutral-800">
                            {FormSection}
                        </div>
                    ) : (
                        RulesSection
                    )}
                </div>
            </div>
        </div >
    );
}
