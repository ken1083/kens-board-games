import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from 'react';
import { MessageSquare, ScrollText, X, Menu } from 'lucide-react';
import { cn } from '@utils/utils';
import { ChatPanel } from './ChatPanel';
import { RulesPanel } from './RulesPanel';
import { handleRuleEscape } from './rulesSelection';
import { CHAT_MAX_CHARACTERS } from '@shared/constants';
import { chatHistoryId, latestChatCursor, unreadChatCount } from '../../lib/chat-history';
import { useCopy } from '../../i18n/useCopy.js';

export function GameHub({
    chatLog,
    currentPlayerId,
    chatContainerRef,
    onSendChat,
    rules,
    isMobileModalOpen,
    setMobileModalOpen,
    isCollapsed,
    setIsCollapsed,
    boardFirst,
    desktopMediaQuery = boardFirst ? '(min-width: 1280px)' : '(min-width: 1024px)',
    showMobileTrigger = true
}) {
    const t = useCopy();
    const [activeTab, setActiveTab] = useState('chat');
    const messageCount = latestChatCursor(chatLog);
    const historyId = chatHistoryId(chatLog);
    const [lastSeenCount, setLastSeenCount] = useState(() => ({ historyId, value: messageCount }));
    const [chatDraft, setChatDraft] = useState('');
    const [chatSendState, setChatSendState] = useState({ status: 'idle', error: '' });
    const [chatDisplayPreferences, setChatDisplayPreferences] = useState({ filter: 'all', folded: false, expanded: [] });
    const chatSendRef = useRef(null);
    const mobileHubRef = useRef(null);
    const closeHubRef = useRef(null);
    const hubRootRef = useRef(null);
    const openerRef = useRef(null);
    const chatScrollStateRef = useRef({ top: 0, following: true });
    const chatDisplayStateRef = useRef({ preferences: { filter: 'all', folded: false, expanded: [] }, scroll: {} });
    const ruleScrollStateRef = useRef(0);
    const [ruleDirectoryOpen, setRuleDirectoryOpen] = useState(false);
    const [selectedRuleChapter, setSelectedRuleChapter] = useState(null);
    const isDesktop = useSyncExternalStore(useCallback(notify => {
        const query = window.matchMedia(desktopMediaQuery);
        query.addEventListener('change', notify);
        return () => query.removeEventListener('change', notify);
    }, [desktopMediaQuery]), () => typeof window !== 'undefined' && Boolean(window.matchMedia?.(desktopMediaQuery).matches), () => false);
    const handleRead = useCallback(value => setLastSeenCount(previous =>
        previous.value === value && previous.historyId === historyId ? previous : { historyId, value }), [historyId]);
    const unreadCount = unreadChatCount(chatLog, lastSeenCount);
    const desktopVisibility = boardFirst ? 'hidden xl:flex' : 'hidden lg:flex';
    const mobileVisibility = boardFirst ? 'xl:hidden' : 'lg:hidden';
    const mobileModalLayout = boardFirst
        ? 'absolute left-4 top-2 w-[calc(100%-2rem)] max-w-[24rem] h-[75dvh] rounded-2xl overflow-hidden'
        : 'absolute inset-x-0 top-0 bottom-24';

    // Nav invokers live in different game shells and share the Hub's read state.
    useEffect(() => {
        const shell = hubRootRef.current?.closest('[data-chrome]');
        for (const trigger of shell?.querySelectorAll('[data-game-hub-trigger]') || []) {
            trigger.setAttribute('aria-expanded', String(isMobileModalOpen));
            if (unreadCount) trigger.setAttribute('data-hub-unread', String(unreadCount));
            else trigger.removeAttribute('data-hub-unread');
        }
    }, [chatContainerRef, isMobileModalOpen, unreadCount, isDesktop]);

    useEffect(() => {
        const shell = hubRootRef.current?.closest('[data-chrome]');
        const rememberOpener = event => {
            const invoker = event.target.closest?.('[data-game-hub-trigger]');
            if (invoker) openerRef.current = invoker;
        };
        shell?.addEventListener('click', rememberOpener, true);
        return () => shell?.removeEventListener('click', rememberOpener, true);
    }, []);

    useEffect(() => {
        if (!isMobileModalOpen) return;
        const dialog = mobileHubRef.current;
        const shell = dialog?.closest?.('[data-chrome]');
        const active = document.activeElement;
        // Touch browsers need not focus a tapped button. Remember its invoker
        // for focus restoration without duplicating or repositioning it.
        const trigger = openerRef.current?.isConnected ? openerRef.current : active?.matches?.('[data-game-hub-trigger]') ? active
            : [...(shell?.querySelectorAll?.('[data-game-hub-trigger]') || [])].find(element => element.getClientRects?.().length > 0) || active;
        const focusableSelector = 'button:not([disabled]), summary, [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
        const getFocusable = () => [...(dialog?.querySelectorAll?.(focusableSelector) || [])]
            .filter(element => !element.getClientRects || element.getClientRects().length > 0);
        const inerted = [];
        const browserWindow = typeof window === 'undefined' ? {} : window;
        const viewport = browserWindow.visualViewport;
        const positionOverlay = () => {
            const height = viewport?.height || browserWindow.innerHeight || 800;
            const offsetTop = viewport?.offsetTop || 0;
            if (dialog?.style) {
                dialog.style.top = `${offsetTop}px`;
                dialog.style.height = `${height}px`;
            }
        };
        const desktopQuery = typeof window !== 'undefined' && window.matchMedia
            ? window.matchMedia(desktopMediaQuery)
            : null;
        const closeOnDesktop = event => {
            if (event.matches) setMobileModalOpen(false);
        };
        let branch = dialog;
        while (shell && branch && branch !== shell) {
            const parent = branch.parentElement;
            if (!parent) break;
            for (const sibling of parent.children) {
                if (sibling === branch || sibling.inert) continue;
                sibling.inert = true;
                inerted.push(sibling);
            }
            branch = parent;
        }
        const handleKeyDown = event => {
            if (event.key === 'Escape' && !event.isComposing) {
                if (handleRuleEscape(event, dialog, setSelectedRuleChapter)) return;
                event.preventDefault?.();
                event.stopPropagation?.();
                setMobileModalOpen(false);
                return;
            }
            if (event.key !== 'Tab') return;
            const focusable = getFocusable();
            if (!focusable.length) {
                event.preventDefault();
                dialog?.focus();
                return;
            }
            const first = focusable[0];
            const last = focusable.at(-1);
            const active = document.activeElement;
            if (event.shiftKey && (active === first || !dialog?.contains(active))) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && (active === last || !dialog?.contains(active))) {
                event.preventDefault();
                first.focus();
            }
        };

        positionOverlay();
        (closeHubRef.current || getFocusable()[0] || dialog)?.focus();
        desktopQuery?.addEventListener('change', closeOnDesktop);
        viewport?.addEventListener('resize', positionOverlay);
        viewport?.addEventListener('scroll', positionOverlay);
        browserWindow.addEventListener?.('resize', positionOverlay);
        document.addEventListener('keydown', handleKeyDown, true);
        return () => {
            desktopQuery?.removeEventListener('change', closeOnDesktop);
            viewport?.removeEventListener('resize', positionOverlay);
            viewport?.removeEventListener('scroll', positionOverlay);
            browserWindow.removeEventListener?.('resize', positionOverlay);
            document.removeEventListener('keydown', handleKeyDown, true);
            for (const element of inerted) element.inert = false;
            if (trigger?.isConnected) trigger.focus({ preventScroll: true });
        };
    }, [desktopMediaQuery, isMobileModalOpen, setMobileModalOpen]);
    const hasUnread = unreadCount > 0;

    const changeDraft = text => {
        if (chatSendRef.current?.sending) return;
        setChatDraft(text);
        if (text !== chatSendRef.current?.text) {
            chatSendRef.current = null;
            setChatSendState({ status: 'idle', error: '' });
        }
    };
    const sendChat = async text => {
        if (chatSendRef.current?.sending || !text.trim() || Array.from(text).length > CHAT_MAX_CHARACTERS) return { success: false };
        const attempt = chatSendRef.current?.text === text ? chatSendRef.current
            : { text, requestId: `${Date.now()}-${Math.random().toString(36).slice(2)}` };
        chatSendRef.current = attempt;
        attempt.sending = true;
        setChatSendState({ status: 'sending', error: '' });
        let result;
        try {
            result = await onSendChat(text, attempt.requestId);
        } catch {
            result = { success: false, error: '发送失败，请重试' };
        }
        attempt.sending = false;
        if (result?.success) {
            setChatDraft('');
            chatSendRef.current = null;
            chatScrollStateRef.current.following = true;
            setChatSendState({ status: 'idle', error: '' });
        } else {
            setChatSendState({ status: 'error', error: result?.error || '发送失败，请重试' });
        }
        return result;
    };

    const renderContent = () => {
        if (activeTab === 'chat') {
            return <ChatPanel chatLog={chatLog} currentPlayerId={currentPlayerId} chatContainerRef={chatContainerRef} onSendChat={sendChat} sendState={chatSendState} draft={chatDraft} onDraftChange={changeDraft} scrollStateRef={chatScrollStateRef} displayStateRef={chatDisplayStateRef} displayPreferences={chatDisplayPreferences} onDisplayChange={setChatDisplayPreferences} readCount={lastSeenCount} onRead={handleRead} />;
        }
        return <RulesPanel rules={rules} scrollStateRef={ruleScrollStateRef}
            directoryOpen={ruleDirectoryOpen} onDirectoryToggle={setRuleDirectoryOpen}
            selectedChapter={selectedRuleChapter} onChapterSelect={setSelectedRuleChapter} />;
    };

    return (
        <>
            {/* Desktop HUB */}
            <div ref={hubRootRef} onKeyDown={event => handleRuleEscape(event, event.currentTarget, setSelectedRuleChapter)} className={cn(
                "gl-hub sticky top-0 flex-col h-[100dvh] self-start overflow-hidden min-h-0 bg-white/50 backdrop-blur-md border-l border-[#e3d7c1]/50 z-10 shadow-[-4px_0_24px_rgba(0,0,0,0.03)] transition-all duration-300 ease-in-out",
                desktopVisibility,
                isCollapsed ? "w-20" : "w-full"
            )}>
                {/* Header / Toggle */}
                <div className={cn(
                    "gl-bar h-20 flex items-center shrink-0 border-b border-[#e3d7c1]/50 bg-white/30 gap-3 transition-all duration-300",
                    isCollapsed ? "justify-center px-4" : "justify-start px-6"
                )}>
                    <button
                        onClick={() => setIsCollapsed(!isCollapsed)}
                        className="h-11 w-11 inline-flex items-center justify-center hover:bg-neutral-200/50 rounded-lg text-neutral-500 hover:text-neutral-700 transition-colors shrink-0"
                        aria-label={t(isCollapsed ? 'gameHub.expand' : 'gameHub.collapse')}
                    >
                        <Menu size={22} />
                    </button>

                    {!isCollapsed && (
                        <div className="flex-1 flex items-center justify-between animate-in fade-in slide-in-from-left-2 duration-300 overflow-hidden">
                            <span className="gl-bar-title font-bold text-lg text-neutral-800 tracking-tight whitespace-nowrap">
                                {t(activeTab === 'chat' ? 'gameHub.chat' : 'menu:tabs.rules')}
                            </span>

                            <div className="flex bg-neutral-200/50 p-1 rounded-xl border border-neutral-200/50 ml-1">
                                <button
                                    onClick={() => setActiveTab('chat')}
                                    className={cn("h-11 w-11 inline-flex items-center justify-center shrink-0 rounded-lg transition-all", activeTab === 'chat' ? "bg-white shadow-sm text-blue-600" : "text-neutral-500 hover:text-neutral-700")}
                                    aria-label={t('gameHub.switchChat')}
                                >
                                    <MessageSquare size={16} />
                                </button>
                                <button
                                    onClick={() => setActiveTab('rules')}
                                    className={cn("h-11 w-11 inline-flex items-center justify-center shrink-0 rounded-lg transition-all", activeTab === 'rules' ? "bg-white shadow-sm text-[#a89574]" : "text-neutral-500 hover:text-neutral-700")}
                                    aria-label={t('gameHub.switchRules')}
                                >
                                    <ScrollText size={16} />
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Collapsed Sidebar Icons */}
                {isCollapsed ? (
                    <div className="flex-1 flex flex-col items-center py-6 gap-6 animate-in slide-in-from-right duration-500">
                        <button
                            onClick={() => { setActiveTab('chat'); setIsCollapsed(false); }}
                            aria-label={t('gameHub.openChat')}
                            className={cn(
                                "relative p-3 rounded-2xl transition-all shadow-sm",
                                activeTab === 'chat' ? "bg-blue-600 text-white shadow-blue-200" : "bg-white text-neutral-400 hover:text-neutral-600 hover:bg-neutral-50"
                            )}
                        >
                            <MessageSquare size={24} />
                            {hasUnread && (
                                <div className={cn(
                                    "absolute top-0 right-0 w-4 h-4 bg-red-500 border-2 border-white rounded-full",
                                    !boardFirst && "animate-bounce",
                                )} />
                            )}
                        </button>
                        <button
                            onClick={() => { setActiveTab('rules'); setIsCollapsed(false); }}
                            aria-label={t('gameHub.openRules')}
                            className={cn(
                                "p-3 rounded-2xl transition-all shadow-sm",
                                activeTab === 'rules' ? "bg-[#a89574] text-white shadow-stone-200" : "bg-white text-neutral-400 hover:text-neutral-600 hover:bg-neutral-50"
                            )}
                        >
                            <ScrollText size={24} />
                        </button>
                    </div>
                ) : (
                    <div className="flex-1 overflow-hidden flex flex-col relative w-full h-full animate-in fade-in duration-500">
                        {isDesktop && renderContent()}
                    </div>
                )}
            </div>

            {/* Mobile FAB */}
            {showMobileTrigger && (
                <button
                    className={cn(
                        "fixed bottom-6 right-6 w-14 h-14 bg-blue-600 border-[3px] border-white text-white rounded-full flex items-center justify-center shadow-[0_8px_24px_rgba(37,99,235,0.4)] z-40 hover:bg-blue-700 active:scale-95 transition-transform",
                        mobileVisibility
                    )}
                    data-game-hub-trigger=""
                    onClick={() => setMobileModalOpen(!isMobileModalOpen)}
                    aria-label={t('gameHub.open')}
                >
                    <MessageSquare size={24} />
                </button>
            )}

            {/* Mobile Modal */}
            {isMobileModalOpen && (
                <div
                    ref={mobileHubRef}
                    role="dialog"
                    aria-modal="true"
                    aria-label={t('gameHub.dialog')}
                    tabIndex={-1}
                    className={`${mobileVisibility} gamehub-modal fixed inset-0 z-50`}
                >
                    <div data-gamehub-backdrop="" className="absolute inset-0 bg-black/30" aria-hidden="true" onClick={event => { event.preventDefault(); event.stopPropagation(); setMobileModalOpen(false); }} />
                    <div data-gamehub-panel={boardFirst ? 'board-first' : 'full'} className={`${mobileModalLayout} gamehub-sheet flex flex-col bg-neutral-100/95 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-200`}>
                        <div className="h-16 flex items-center justify-between px-4 py-2 border-b border-neutral-200 shrink-0 bg-white shadow-sm">
                            <div className="flex gap-2 bg-neutral-100 p-1 rounded-xl border border-neutral-200">
                                <button onClick={() => setActiveTab('chat')} className={cn("min-h-11 min-w-11 px-4 py-1.5 rounded-lg font-bold text-sm flex gap-1.5 items-center transition-colors", activeTab === 'chat' ? "bg-white text-blue-600 shadow-sm border border-neutral-200/50" : "text-neutral-500")}><MessageSquare size={14} />{t('gameHub.chat')}{hasUnread && <span className="text-xs text-red-600">{unreadCount}</span>}</button>
                                <button onClick={() => setActiveTab('rules')} className={cn("min-h-11 min-w-11 px-4 py-1.5 rounded-lg font-bold text-sm flex gap-1.5 items-center transition-colors", activeTab === 'rules' ? "bg-white text-[#a89574] shadow-sm border border-[#e3d7c1]/50" : "text-neutral-500")}><ScrollText size={14} />{t('gameHub.rulesTab')}</button>
                            </div>
                            <button ref={closeHubRef} onClick={() => setMobileModalOpen(false)} className="min-h-11 min-w-11 p-2 inline-flex items-center justify-center bg-neutral-100 text-neutral-600 hover:text-neutral-900 rounded-full active:scale-95 transition-transform" aria-label={t('gameHub.close')}><X size={20} /></button>
                        </div>
                        <div className="flex-1 min-h-0 overflow-hidden flex flex-col relative w-full h-full bg-neutral-50">
                            {renderContent()}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
