import { useState, useEffect, useRef } from 'react';
import { MessageSquare, ScrollText, X, Menu } from 'lucide-react';
import { cn } from '@utils/utils';
import { ChatPanel } from './ChatPanel';
import { RulesPanel } from './RulesPanel';

export function GameHub({
    chatLog,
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
    const [activeTab, setActiveTab] = useState('chat');
    const [lastSeenCount, setLastSeenCount] = useState(chatLog.length);
    const mobileHubRef = useRef(null);
    const desktopVisibility = boardFirst ? 'hidden xl:flex' : 'hidden lg:flex';
    const mobileVisibility = boardFirst ? 'xl:hidden' : 'lg:hidden';
    const mobileModalLayout = boardFirst
        ? 'fixed left-4 top-16 w-[calc(100%-2rem)] max-w-[24rem] h-[70dvh] rounded-2xl overflow-hidden'
        : 'fixed inset-0';

    // 未读追踪：hasUnread 完全可由（是否聚焦聊天、消息数、已读数）推导，
    // 不需要独立 state。唯一要存的是 lastSeenCount —— 聚焦聊天期间随消息
    // 数同步（rAF 延迟一帧，避免 effect 内同步 setState 触发级联渲染）。
    const isFocusingChat = isMobileModalOpen || (!isCollapsed && activeTab === 'chat');
    useEffect(() => {
        if (!isFocusingChat) return;
        const id = requestAnimationFrame(() => setLastSeenCount(chatLog.length));
        return () => cancelAnimationFrame(id);
    }, [isFocusingChat, chatLog.length]);

    useEffect(() => {
        if (!isMobileModalOpen) return;
        const trigger = document.activeElement;
        const dialog = mobileHubRef.current;
        const focusableSelector = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
        const getFocusable = () => [...(dialog?.querySelectorAll?.(focusableSelector) || [])]
            .filter(element => !element.getClientRects || element.getClientRects().length > 0);
        const inerted = [];
        const shell = dialog?.closest?.('[data-chrome]');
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
            if (event.key === 'Escape') {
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

        (getFocusable()[0] || dialog)?.focus();
        desktopQuery?.addEventListener('change', closeOnDesktop);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            desktopQuery?.removeEventListener('change', closeOnDesktop);
            document.removeEventListener('keydown', handleKeyDown);
            for (const element of inerted) element.inert = false;
            if (trigger?.isConnected) trigger.focus();
        };
    }, [desktopMediaQuery, isMobileModalOpen, setMobileModalOpen]);
    const hasUnread = !isFocusingChat && chatLog.length > lastSeenCount;

    const renderContent = () => {
        if (activeTab === 'chat') {
            return <ChatPanel chatLog={chatLog} chatContainerRef={chatContainerRef} onSendChat={onSendChat} />;
        }
        return <RulesPanel rules={rules} />;
    };

    return (
        <>
            {/* Desktop HUB */}
            <div className={cn(
                "gl-hub flex-col h-[100dvh] self-start overflow-hidden min-h-0 bg-white/50 backdrop-blur-md border-l border-[#e3d7c1]/50 z-10 shadow-[-4px_0_24px_rgba(0,0,0,0.03)] transition-all duration-300 ease-in-out",
                desktopVisibility,
                isCollapsed ? "w-20" : "w-full"
            )}>
                {/* Header / Toggle */}
                <div className={cn(
                    "gl-bar h-20 flex items-center shrink-0 border-b border-[#e3d7c1]/50 bg-white/30 gap-3 px-6 transition-all duration-300",
                    isCollapsed ? "justify-center" : "justify-start"
                )}>
                    <button
                        onClick={() => setIsCollapsed(!isCollapsed)}
                        className="hover:bg-neutral-200/50 rounded-lg text-neutral-500 hover:text-neutral-700 transition-colors shrink-0"
                        aria-label={isCollapsed ? '展开游戏中心' : '收起游戏中心'}
                    >
                        <Menu size={22} />
                    </button>

                    {!isCollapsed && (
                        <div className="flex-1 flex items-center justify-between animate-in fade-in slide-in-from-left-2 duration-300 overflow-hidden">
                            <span className="gl-bar-title font-bold text-lg text-neutral-800 tracking-tight whitespace-nowrap">
                                {activeTab === 'chat' ? '通讯频道' : '游戏规则'}
                            </span>

                            <div className="flex bg-neutral-200/50 p-1 rounded-xl border border-neutral-200/50 ml-1">
                                <button
                                    onClick={() => setActiveTab('chat')}
                                    className={cn("p-1.5 px-2 rounded-lg transition-all", activeTab === 'chat' ? "bg-white shadow-sm text-blue-600" : "text-neutral-500 hover:text-neutral-700")}
                                    aria-label="切换到聊天"
                                >
                                    <MessageSquare size={16} />
                                </button>
                                <button
                                    onClick={() => setActiveTab('rules')}
                                    className={cn("p-1.5 px-2 rounded-lg transition-all", activeTab === 'rules' ? "bg-white shadow-sm text-[#a89574]" : "text-neutral-500 hover:text-neutral-700")}
                                    aria-label="切换到规则"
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
                            aria-label="打开聊天"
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
                            aria-label="打开规则"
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
                        {renderContent()}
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
                    onClick={() => setMobileModalOpen(true)}
                    aria-label="打开聊天和规则"
                >
                    <div className="relative">
                        <MessageSquare size={24} />
                        {hasUnread && (
                            <div className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 border-2 border-white rounded-full animate-in zoom-in duration-300" />
                        )}
                    </div>
                </button>
            )}

            {/* Mobile Modal */}
            {isMobileModalOpen && (
                <div
                    ref={mobileHubRef}
                    role="dialog"
                    aria-modal="true"
                    aria-label="聊天和规则"
                    tabIndex={-1}
                    className={`${mobileVisibility} ${mobileModalLayout} z-50 flex flex-col bg-neutral-100/95 backdrop-blur-xl transition-all animate-in fade-in zoom-in-95 duration-200`}
                >
                    <div className="h-16 flex items-center justify-between px-4 py-10 border-b border-neutral-200 shrink-0 bg-white shadow-sm">
                        <div className="flex gap-2 bg-neutral-100 p-1 rounded-xl border border-neutral-200">
                            <button onClick={() => setActiveTab('chat')} className={cn("min-h-11 min-w-11 px-4 py-1.5 rounded-lg font-bold text-sm flex gap-1.5 items-center transition-colors", activeTab === 'chat' ? "bg-white text-blue-600 shadow-sm border border-neutral-200/50" : "text-neutral-500")}><MessageSquare size={14} />通讯</button>
                            <button onClick={() => setActiveTab('rules')} className={cn("min-h-11 min-w-11 px-4 py-1.5 rounded-lg font-bold text-sm flex gap-1.5 items-center transition-colors", activeTab === 'rules' ? "bg-white text-[#a89574] shadow-sm border border-[#e3d7c1]/50" : "text-neutral-500")}><ScrollText size={14} />规则</button>
                        </div>
                        <button onClick={() => setMobileModalOpen(false)} className="min-h-11 min-w-11 p-2 inline-flex items-center justify-center bg-neutral-100 text-neutral-600 hover:text-neutral-900 rounded-full active:scale-95 transition-transform" aria-label="关闭聊天和规则"><X size={20} /></button>
                    </div>
                    <div className="flex-1 overflow-hidden flex flex-col relative w-full h-full bg-neutral-50">
                        {renderContent()}
                    </div>
                </div>
            )}
        </>
    );
}
