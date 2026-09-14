import { useEffect, useState } from 'react';
import { Check, Copy, XCircle, Home, MessageSquare, MoreVertical, RotateCcw, Users } from 'lucide-react';
import { useDialog } from '@core/contexts/DialogContext';
import ThemeToggle from '../ThemeToggle';
import { copyText } from '../../lib/copyText';
// Per-game chrome theming (data-chrome="<name>"). Co-located with GameTopNav —
// the one chrome component always present whether a game uses GameLayout or
// builds its own shell (e.g. No Thanks) — so the [data-chrome] overrides for
// .gl-bar / .gl-hub / etc. always load wherever the reused chrome appears.
import './chromeTheme.css';

function RoomCodeButton({ roomId }) {
    const [copied, setCopied] = useState(false);
    const { showToast } = useDialog();
    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), 1500);
        return () => clearTimeout(timer);
    }, [copied]);

    const copy = async (event) => {
        try {
            await copyText(roomId, event.currentTarget.closest('[popover]') || document.body);
            setCopied(true);
        } catch {
            showToast('复制失败，请手动复制', 'error');
        }
    };

    return (
        <button type="button" onClick={copy} title="复制房间号" aria-label={copied ? '房间号已复制' : `复制房间号 ${roomId}`} className="min-h-11 w-full flex items-center gap-2 px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-100 rounded-lg">
            <span className="w-8 shrink-0 text-left text-xs text-neutral-500">房间</span>
            <span className="flex-1 min-w-0 whitespace-nowrap text-left font-bold select-text">{roomId}</span>
            {copied ? <Check size={16} className="shrink-0 text-emerald-600" /> : <Copy size={16} className="shrink-0" />}
            <span className="sr-only" role="status">{copied ? '已复制' : ''}</span>
        </button>
    );
}

export function GameTopNav({ gameDef, roomId, isHost, onEndGame, onRestartGame, onBackToLobby, onToggleIntel, gameModeLabel, boardFirst, onOpenHub, actionsBeforeHub }) {
    const { confirm } = useDialog();
    const mobileVisibility = boardFirst ? 'xl:hidden' : 'lg:hidden';
    const desktopVisibility = boardFirst ? 'hidden xl:flex' : 'hidden lg:flex';

    const handleEndGame = async () => {
        if (await confirm("确定要终止游戏吗？")) {
            onEndGame && onEndGame();
        }
    };

    const handleRestartGame = async () => {
        if (await confirm("确定要重开吗？当前游戏进度将丢失。")) {
            onRestartGame && onRestartGame();
        }
    };

    const handleHome = async () => {
        if (await confirm("确定要回到大厅吗？（游戏不会停止）")) {
            onBackToLobby && onBackToLobby();
        }
    };

    return (
        <>
            {/* Mobile Top Nav */}
            <div className={`gl-bar ${mobileVisibility} h-16 flex justify-between items-center px-4 shrink-0 border-b border-[#e3d7c1]/50 bg-white/50 backdrop-blur-md z-30 w-full mb-1`}>
                <div className={boardFirst ? "gl-nav-identity min-w-0 flex flex-1 items-center gap-2 overflow-hidden" : "flex items-center gap-2 overflow-hidden"}>
                    <span className="text-2xl drop-shadow-sm shrink-0">{gameDef?.icon || '🎮'}</span>
                    <div className="min-w-0 flex flex-col truncate">
                        <h1 className="gl-bar-title text-sm font-black text-[#5D4037] leading-tight truncate">
                            {gameDef?.name_ch || '游戏进行中'}
                        </h1>
                        <div className="gl-bar-sub font-black text-[#8d7c67]/60 tracking-widest uppercase text-[8px] flex items-center gap-1.5 truncate">
                            <span className="min-w-0 truncate">{gameDef?.name_en || ''}</span>
                            {gameModeLabel && <span className="gl-nav-meta shrink-0 text-amber-600/80"> // {gameModeLabel}</span>}
                            <span className="gl-nav-meta shrink-0 opacity-40">// Room {roomId}</span>
                        </div>
                    </div>
                </div>
                <div className={boardFirst ? "flex shrink-0 gap-2" : "flex gap-2"}>
                    {gameDef?.supportsTheme && <ThemeToggle className={boardFirst ? "min-h-11 min-w-11 p-2 rounded-xl" : "p-2 rounded-xl"} />}
                    {boardFirst ? (
                        <>
                            {actionsBeforeHub}
                            {onOpenHub && (
                                <button
                                    onClick={onOpenHub}
                                    className="min-h-11 min-w-11 p-2 flex items-center justify-center text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-xl transition-all active:scale-95"
                                    aria-label="打开聊天和规则"
                                >
                                    <MessageSquare size={18} />
                                </button>
                            )}
                            <button
                                type="button"
                                popoverTarget="game-more-menu"
                                aria-controls="game-more-menu"
                                aria-haspopup="menu"
                                className="min-h-11 min-w-11 list-none p-2 text-neutral-600 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors cursor-pointer flex items-center justify-center"
                                aria-label="更多操作"
                            >
                                <MoreVertical size={18} />
                            </button>
                            <div id="game-more-menu" popover="auto" aria-label="更多操作" className="fixed inset-auto right-4 top-[4.5rem] z-[100] m-0 w-[10rem] max-w-[calc(100vw-2rem)] rounded-xl bg-white p-1 shadow-lg border border-neutral-200">
                                {gameModeLabel && <div className="flex items-center gap-2 px-3 py-2 text-left text-xs text-neutral-600"><span className="w-8 shrink-0">模式</span><span className="min-w-0 font-bold break-words">{gameModeLabel}</span></div>}
                                {roomId && <RoomCodeButton roomId={roomId} />}
                                {(gameModeLabel || roomId) && <hr className="my-1 border-neutral-200" />}
                                {isHost && (
                                    <>
                                        <button type="button" popoverTarget="game-more-menu" popoverTargetAction="hide" onClick={handleRestartGame} className="min-h-11 min-w-11 w-full grid grid-cols-[1rem_1fr] items-center gap-2 px-3 py-2 text-left text-sm text-emerald-600 hover:bg-emerald-50 rounded-lg"><RotateCcw size={16} /><span className="justify-self-center text-center">重开一局</span></button>
                                        <button type="button" popoverTarget="game-more-menu" popoverTargetAction="hide" onClick={handleEndGame} className="min-h-11 min-w-11 w-full grid grid-cols-[1rem_1fr] items-center gap-2 px-3 py-2 text-left text-sm text-red-500 hover:bg-red-50 rounded-lg"><XCircle size={16} /><span className="justify-self-center text-center">终止游戏</span></button>
                                    </>
                                )}
                                <button type="button" popoverTarget="game-more-menu" popoverTargetAction="hide" onClick={handleHome} className="min-h-11 min-w-11 w-full grid grid-cols-[1rem_1fr] items-center gap-2 px-3 py-2 text-left text-sm text-[#8d7c67] hover:bg-[#f4ebd8] rounded-lg"><Home size={16} /><span className="justify-self-center text-center">回到大厅</span></button>
                            </div>
                        </>
                    ) : (
                        <>
                            <button
                                onClick={onToggleIntel}
                                className="p-2 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-xl transition-all active:scale-95"
                                title="玩家信息"
                            >
                                <Users size={18} />
                            </button>
                            {isHost && (
                                <>
                                    <button onClick={handleRestartGame} className="p-2 text-emerald-600 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition-colors" title="重开一局"><RotateCcw size={18} /></button>
                                    <button onClick={handleEndGame} className="p-2 text-red-500 bg-red-50 hover:bg-red-100 rounded-xl transition-colors" title="终止游戏"><XCircle size={18} /></button>
                                </>
                            )}
                            <button onClick={handleHome} className="p-2 text-[#a89574] bg-[#f4ebd8] hover:bg-[#eadecc] rounded-xl transition-colors"><Home size={18} /></button>
                        </>
                    )}
                </div>
            </div>

            {/* Desktop Top Nav */}
            <div className={`gl-bar ${desktopVisibility} h-20 justify-between items-center px-6 shrink-0 border-b border-[#e3d7c1]/50 bg-white/50 backdrop-blur-md z-30 w-full`}>
                <div className="flex items-center gap-6">
                    <div className="flex items-center gap-3">
                        <span className="text-3xl drop-shadow-sm">{gameDef?.icon || '🎮'}</span>
                        <div>
                            <h1 className="gl-bar-title text-xl font-black text-[#5D4037] tracking-tight leading-none mt-3.5 mb-1">
                                {gameDef?.name_ch || 'In Game'}
                            </h1>
                            <div className="text-[10px] text-[#8d7c67] font-black uppercase tracking-widest">{gameDef?.name_en || ''}</div>
                        </div>
                    </div>
                    <div className="gl-bar-sub font-black text-[#8d7c67]/75 tracking-[0.1em] uppercase text-xs -mt-0.5 pl-2 flex items-center">
                        {gameModeLabel && <span className="text-amber-700/80 mr-2 flex items-center bg-[#f4ebd8] px-2 py-0.5 rounded shadow-sm border border-[#e8c070]/50">{gameModeLabel}</span>}
                        Room // {roomId}
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    {gameDef?.supportsTheme && <ThemeToggle className="p-2.5 rounded-xl" />}
                    {isHost && (
                        <>
                            <button onClick={handleRestartGame} className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 rounded-xl font-bold text-sm transition-all border border-emerald-200 shadow-sm hover:shadow-md hover:-translate-y-0.5">
                                <RotateCcw size={16} /> 重开一局
                            </button>
                            <button onClick={handleEndGame} className="flex items-center gap-1.5 px-4 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl font-bold text-sm transition-all border border-red-200 shadow-sm hover:shadow-md hover:-translate-y-0.5">
                                <XCircle size={16} /> 终止游戏
                            </button>
                        </>
                    )}
                    <button onClick={handleHome} className="p-2.5 text-[#8d7c67] hover:text-[#5D4037] transition-all bg-[#f4ebd8] hover:bg-[#eadecc] rounded-xl border border-[#e3d7c1] shadow-sm hover:shadow-md hover:-translate-y-0.5" title="返回大厅">
                        <Home size={20} />
                    </button>
                </div>
            </div>
        </>
    );
}
