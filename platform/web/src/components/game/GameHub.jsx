import { useState, useEffect } from 'react';
import { MessageSquare, ScrollText, X } from 'lucide-react';
import { cn } from '@utils/utils';
import { ChatPanel } from './ChatPanel';
import { RulesPanel } from './RulesPanel';

export function GameHub({ 
    chatLog, 
    chatContainerRef, 
    onSendChat, 
    rules, 
    isMobileModalOpen, 
    setMobileModalOpen 
}) {
    const [activeTab, setActiveTab] = useState('chat');
    const [lastSeenCount, setLastSeenCount] = useState(chatLog.length);
    const [hasUnread, setHasUnread] = useState(false);

    // Track unread messages
    useEffect(() => {
        if (isMobileModalOpen) {
            setLastSeenCount(chatLog.length);
            setHasUnread(false);
        } else {
            if (chatLog.length > lastSeenCount) {
                setHasUnread(true);
            }
        }
    }, [chatLog.length, isMobileModalOpen, lastSeenCount]);

    const renderContent = () => {
        if (activeTab === 'chat') {
            return <ChatPanel chatLog={chatLog} chatContainerRef={chatContainerRef} onSendChat={onSendChat} />;
        }
        return <RulesPanel rules={rules} />;
    };

    return (
        <>
            {/* Desktop HUB */}
            <div className="hidden lg:flex flex-col h-full overflow-hidden min-h-0 bg-white/50 backdrop-blur-md border-l border-[#e3d7c1]/50 z-10 shadow-[-4px_0_24px_rgba(0,0,0,0.03)]">
                <div className="h-20 flex items-center justify-between px-6 shrink-0 border-b border-[#e3d7c1]/50 bg-white/30 gap-2">
                    <span className="font-bold text-xl text-neutral-800 tracking-wide">
                        {activeTab === 'chat' ? '通讯频道' : '游戏规则'}
                    </span>
                    <div className="flex bg-neutral-200/50 p-1 rounded-xl border border-neutral-200/50">
                        <button
                            onClick={() => setActiveTab('chat')}
                            className={cn("p-2 px-3 rounded-lg transition-all", activeTab === 'chat' ? "bg-white shadow-sm text-blue-600" : "text-neutral-500 hover:text-neutral-700")}
                            title="通讯频道"
                        >
                            <MessageSquare size={18} />
                        </button>
                        <button
                            onClick={() => setActiveTab('rules')}
                            className={cn("p-2 px-3 rounded-lg transition-all", activeTab === 'rules' ? "bg-white shadow-sm text-[#a89574]" : "text-neutral-500 hover:text-neutral-700")}
                            title="游戏规则"
                        >
                            <ScrollText size={18} />
                        </button>
                    </div>
                </div>
                <div className="flex-1 overflow-hidden flex flex-col relative w-full h-full">
                    {renderContent()}
                </div>
            </div>

            {/* Mobile FAB */}
            <button
                className={cn(
                    "lg:hidden fixed bottom-6 right-6 w-14 h-14 bg-blue-600 border-[3px] border-white text-white rounded-full flex items-center justify-center shadow-[0_8px_24px_rgba(37,99,235,0.4)] z-40 hover:bg-blue-700 active:scale-95 transition-transform"
                )}
                onClick={() => setMobileModalOpen(true)}
            >
                <div className="relative">
                    <MessageSquare size={24} />
                    {hasUnread && (
                        <div className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 border-2 border-white rounded-full animate-in zoom-in duration-300" />
                    )}
                </div>
            </button>

            {/* Mobile Modal */}
            {isMobileModalOpen && (
                <div className="lg:hidden fixed inset-0 z-50 flex flex-col bg-neutral-100/95 backdrop-blur-xl transition-all animate-in fade-in zoom-in-95 duration-200">
                    <div className="h-16 flex items-center justify-between px-4 border-b border-neutral-200 shrink-0 bg-white shadow-sm">
                        <div className="flex gap-2 bg-neutral-100 p-1 rounded-xl border border-neutral-200">
                            <button onClick={() => setActiveTab('chat')} className={cn("px-4 py-1.5 rounded-lg font-bold text-sm flex gap-1.5 items-center transition-colors", activeTab === 'chat' ? "bg-white text-blue-600 shadow-sm border border-neutral-200/50" : "text-neutral-500")}><MessageSquare size={14} />通讯</button>
                            <button onClick={() => setActiveTab('rules')} className={cn("px-4 py-1.5 rounded-lg font-bold text-sm flex gap-1.5 items-center transition-colors", activeTab === 'rules' ? "bg-white text-[#a89574] shadow-sm border border-[#e3d7c1]/50" : "text-neutral-500")}><ScrollText size={14} />规则</button>
                        </div>
                        <button onClick={() => setMobileModalOpen(false)} className="p-2 bg-neutral-100 text-neutral-600 hover:text-neutral-900 rounded-full active:scale-95 transition-transform"><X size={20} /></button>
                    </div>
                    <div className="flex-1 overflow-hidden flex flex-col relative w-full h-full bg-neutral-50">
                        {renderContent()}
                    </div>
                </div>
            )}
        </>
    );
}
