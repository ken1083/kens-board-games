import { useContext, useEffect, useState } from 'react';
import { useP01Copy } from '../../i18n/P01Provider.jsx';
import { Check, Copy, XCircle, Home, Keyboard, MessageSquare, MoreVertical, RotateCcw, Users, Settings } from 'lucide-react';
import { useDialog } from '@core/contexts/DialogContext';
import SettingsPanel from '../SettingsPanel.jsx';
import { settingsCopy } from '../settingsCopy.js';
import { useLocale } from '../../core/contexts/LocaleContext.jsx';
import { copyText } from '../../lib/copyText';
import { GameNavigationContext } from '../../core/contexts/GameNavigationContext';
import { RoomPanel, RoomSettingsIcon } from './RoomPanel';
import { RoomSettingsList } from './RoomSettingsList';
// Per-game chrome theming (data-chrome="<name>"). Co-located with GameTopNav —
// the one chrome component always present whether a game uses GameLayout or
// builds its own shell (e.g. No Thanks) — so the [data-chrome] overrides for
// .gl-bar / .gl-hub / etc. always load wherever the reused chrome appears.
import './chromeTheme.css';

function RoomCodeButton({ roomId }) {
    const t = useP01Copy();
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
            showToast(t('common:copyFailed'), 'error');
        }
    };

    return (
        <button type="button" onClick={copy} title={t('platform:room.copyCode')} aria-label={copied ? t('platform:room.codeCopied') : t('platform:room.copyCodeNamed', { roomCode: roomId })} className="min-h-11 w-full flex items-center gap-2 px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-100 rounded-lg">
            <span className="w-8 shrink-0 text-left text-xs text-neutral-500">房间</span>
            <span className="flex-1 min-w-0 whitespace-nowrap text-left font-bold select-text">{roomId}</span>
            {copied ? <Check size={16} className="shrink-0 text-emerald-600" /> : <Copy size={16} className="shrink-0" />}
            <span className="sr-only" role="status">{copied ? t('common:copied') : ''}</span>
        </button>
    );
}

// Pixel fallback for browsers without CSS anchor positioning.
function positionMore(event) {
    const menu = document.getElementById('game-more-menu');
    const rect = event.currentTarget.getBoundingClientRect();
    menu.style.setProperty('--more-top', `${rect.bottom + 8}px`);
    menu.style.setProperty('--more-right', `${window.innerWidth - rect.right}px`);
}

export function GameTopNav({ gameDef, roomId: suppliedRoomId, isHost, onEndGame, onRestartGame, onBackToLobby, onToggleIntel, boardFirst, onOpenHub, actionsBeforeHub, desktopActions, roomSettings: suppliedRoomSettings, keyBindings }) {
    const t = useP01Copy();
    const { locale } = useLocale();
    const settingsLabel = settingsCopy(locale).title;
    const { confirm } = useDialog();
    const session = useContext(GameNavigationContext);
    const [roomTab, setRoomTab] = useState(null);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const members = session?.members;
    const isRoomHost = members ? members.some(member => member.isHost && member.id === session.viewerId) : isHost;
    const roomId = session?.roomId ?? suppliedRoomId;
    const modes = gameDef?.gamePlay?.gameModes || [];
    const gameModeLabel = modes.length > 1 && modes.includes(session?.mode) ? session.mode : null;
    const modeDescription = gameDef?.gamePlay?.modeDescriptions?.[gameModeLabel];
    const play = gameDef?.gamePlay;
    const roomSettings = play ? <>
        <RoomSettingsList rows={[
            { key: 'players', label: '玩家人数', value: members ? `${members.filter(member => member.role === 'participant').length} 人` : '—',
                description: `${play.minPlayers === play.maxPlayers ? `固定 ${play.maxPlayers}` : `支持 ${play.minPlayers}–${play.maxPlayers}`} 位玩家。观众不计入玩家人数。` },
            ...(gameModeLabel ? [{ key: 'mode', label: '游戏模式', value: gameModeLabel, description: modeDescription || '当前对局使用的规则模式。' }] : []),
        ]} />
        {suppliedRoomSettings}
    </> : suppliedRoomSettings;
    const mobileVisibility = boardFirst ? 'xl:hidden' : 'lg:hidden';
    const desktopVisibility = boardFirst ? 'hidden xl:flex' : 'hidden lg:flex';
    const hasRoomPanel = members !== undefined || Boolean(roomSettings || keyBindings);

    useEffect(() => {
        if (!hasRoomPanel || roomTab) return;
        const editable = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
        const openRoomPanel = event => {
            if (event.key.toLowerCase() !== 'o' || event.defaultPrevented || event.repeat || event.isComposing
                || event.keyCode === 229 || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
            if (event.target?.closest?.(editable) || document.activeElement?.closest?.(editable)) return;
            const overlays = document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], [popover]:popover-open');
            if ([...overlays].some(element => element.getClientRects().length)) return;
            event.preventDefault();
            setRoomTab('members');
        };
        document.addEventListener('keydown', openRoomPanel);
        return () => document.removeEventListener('keydown', openRoomPanel);
    }, [hasRoomPanel, roomTab]);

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
                <div className="gl-nav-identity min-w-0 flex flex-1 items-center gap-2 overflow-hidden">
                    <span className="text-2xl drop-shadow-sm shrink-0">{gameDef?.icon || '🎮'}</span>
                    <div className="min-w-0 flex flex-col truncate">
                        <h1 className="gl-bar-title text-sm font-black text-[#5D4037] leading-tight truncate">
                            {gameDef?.name_ch || '游戏进行中'}
                        </h1>
                        <div className="gl-bar-sub font-black text-[#8d7c67]/60 tracking-widest uppercase text-[8px] flex items-center gap-1.5 truncate">
                            <span className="min-w-0 truncate">{gameDef?.name_en || ''}</span>
                        </div>
                    </div>
                </div>
                <div className="flex shrink-0 gap-2">
                    {!boardFirst && onToggleIntel && (
                        <button
                            type="button"
                            onClick={onToggleIntel}
                            className="min-h-11 min-w-11 p-2 flex items-center justify-center text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-xl transition-all active:scale-95"
                            title="玩家信息"
                            aria-label="玩家信息"
                        >
                            <Users size={18} />
                        </button>
                    )}
                    {actionsBeforeHub}
                    {onOpenHub && (
                        <button
                            type="button"
                            onClick={onOpenHub}
                            data-game-hub-trigger=""
                            className="min-h-11 min-w-11 p-2 flex items-center justify-center text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-xl transition-all active:scale-95"
                            aria-label="打开聊天和规则"
                        >
                            <MessageSquare size={18} />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={positionMore}
                        popoverTarget="game-more-menu"
                        aria-controls="game-more-menu"
                        aria-haspopup="menu"
                        className="min-h-11 min-w-11 list-none p-2 text-neutral-600 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors cursor-pointer flex items-center justify-center"
                        aria-label={t('platform:navigation.more')}
                    >
                        <MoreVertical size={18} />
                    </button>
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
                </div>
                <div className="flex items-center gap-3">
                    {desktopActions}
                    <button type="button" onClick={positionMore} popoverTarget="game-more-menu" aria-controls="game-more-menu" aria-haspopup="menu"
                        aria-label={t('platform:navigation.more')} className="min-h-11 min-w-11 p-2 text-neutral-600 bg-neutral-100 hover:bg-neutral-200 rounded-xl flex items-center justify-center">
                        <MoreVertical size={18} />
                    </button>
                </div>
            </div>
            <div id="game-more-menu" popover="auto" aria-label={t('platform:navigation.more')} className="game-more-menu fixed z-[100] m-0 w-[10rem] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl bg-white p-1 shadow-lg border border-neutral-200">
                {roomId && <RoomCodeButton roomId={roomId} />}
                {roomId && <hr className="my-1 border-neutral-200" />}
                <button type="button" data-open-settings="" popoverTarget="game-more-menu" popoverTargetAction="hide" aria-haspopup="dialog" aria-keyshortcuts="S" title={locale === 'en' ? `${settingsLabel} (S)` : `${settingsLabel}（S）`} onClick={() => setSettingsOpen(true)} className="min-h-11 min-w-11 w-full grid grid-cols-[1rem_1fr] items-center gap-2 px-3 py-2 text-left text-sm text-neutral-700 hover:bg-neutral-100 rounded-lg"><Settings size={16} aria-hidden="true" /><span className="justify-self-center text-center">{settingsLabel}</span></button>
                {members !== undefined && <button type="button" popoverTarget="game-more-menu" popoverTargetAction="hide" aria-haspopup="dialog" aria-keyshortcuts="O" title={t('platform:room.openPanelShortcut')} onClick={() => setRoomTab('members')} className="min-h-11 min-w-11 w-full grid grid-cols-[1rem_1fr] items-center gap-2 px-3 py-2 text-left text-sm text-neutral-700 hover:bg-neutral-100 rounded-lg"><Users size={16} aria-hidden="true" /><span className="justify-self-center text-center">{members ? `成员 · ${members.length}` : t('platform:room.members')}</span></button>}
                {roomSettings && <button type="button" popoverTarget="game-more-menu" popoverTargetAction="hide" aria-haspopup="dialog" onClick={() => setRoomTab('settings')} className="min-h-11 min-w-11 w-full grid grid-cols-[1rem_1fr] items-center gap-2 px-3 py-2 text-left text-sm text-neutral-700 hover:bg-neutral-100 rounded-lg"><RoomSettingsIcon /><span className="justify-self-center text-center">{t('platform:room.settings')}</span></button>}
                {keyBindings && <button type="button" popoverTarget="game-more-menu" popoverTargetAction="hide" aria-haspopup="dialog" onClick={() => setRoomTab('keys')} className="min-h-11 min-w-11 w-full grid grid-cols-[1rem_1fr] items-center gap-2 px-3 py-2 text-left text-sm text-neutral-700 hover:bg-neutral-100 rounded-lg"><Keyboard size={16} aria-hidden="true" /><span className="justify-self-center text-center">{t('platform:help.keyboard')}</span></button>}
                {isRoomHost && <>
                    <button type="button" popoverTarget="game-more-menu" popoverTargetAction="hide" onClick={handleRestartGame} className="min-h-11 min-w-11 w-full grid grid-cols-[1rem_1fr] items-center gap-2 px-3 py-2 text-left text-sm text-emerald-600 hover:bg-emerald-50 rounded-lg"><RotateCcw size={16} /><span className="justify-self-center text-center">重开一局</span></button>
                    <button type="button" popoverTarget="game-more-menu" popoverTargetAction="hide" onClick={handleEndGame} className="min-h-11 min-w-11 w-full grid grid-cols-[1rem_1fr] items-center gap-2 px-3 py-2 text-left text-sm text-red-500 hover:bg-red-50 rounded-lg"><XCircle size={16} /><span className="justify-self-center text-center">终止游戏</span></button>
                </>}
                <button type="button" popoverTarget="game-more-menu" popoverTargetAction="hide" onClick={handleHome} className="min-h-11 min-w-11 w-full grid grid-cols-[1rem_1fr] items-center gap-2 px-3 py-2 text-left text-sm text-[#8d7c67] hover:bg-[#f4ebd8] rounded-lg"><Home size={16} /><span className="justify-self-center text-center">{t('platform:navigation.backToLobby')}</span></button>
            </div>
            {roomTab && <RoomPanel members={members} viewerId={session?.viewerId} roomSettings={roomSettings} keyBindings={keyBindings} initialTab={roomTab} onClose={() => setRoomTab(null)} gameDef={gameDef} roomId={roomId} />}
            {settingsOpen && <SettingsPanel fixedGameTheme={!gameDef?.supportsTheme} onClose={() => setSettingsOpen(false)} />}
        </>
    );
}
