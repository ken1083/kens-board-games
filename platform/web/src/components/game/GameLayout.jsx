import { useState } from 'react';
import { GameTopNav } from './GameTopNav';
import { GameHub } from './GameHub';
import { GameErrorBanner } from './GameErrorBanner';
import { useCopy } from '../../i18n/useCopy.js';
import { cn } from '@utils/utils';
import { X, Users } from 'lucide-react';

export function GameLayout({
    gameDef,
    roomId,
    isHost,
    onEndGame,
    onRestartGame,
    onBackToLobby,
    errorEvent,
    chatLog,
    currentPlayerId,
    chatContainerRef,
    onSendChat,
    rules,
    themeThemeBg, // e.g. "bg-[#fdfaf6] text-[#5D4037]"
    
    // Configurable slots
    intelSlot,
    compactIntelSlot,
    boardSlot,
    actionSlot,
    topNavActions,
    roomSettings,
    keyBindings,
    actionDockSide,

    // Layout configuration
    boardFirst: boardFirstOverride,
    hideIntel = false,
    hideHub = false,
    theme = 'default',
}) {
    const t = useCopy();
    const [mobileModalOpen, setMobileModalOpen] = useState(false);
    const [isMobileIntelOpen, setIsMobileIntelOpen] = useState(false);
    const boardFirst = boardFirstOverride ?? Boolean(compactIntelSlot);
    const [isHubCollapsed, setIsHubCollapsed] = useState(boardFirst);

    const boardFirstGridCols = cn(
        !hideIntel && !hideHub ? (isHubCollapsed ? 'xl:grid-cols-[clamp(260px,22vw,320px)_minmax(0,1fr)_80px]' : 'xl:grid-cols-[clamp(260px,22vw,320px)_minmax(0,1fr)_clamp(300px,22vw,340px)]') : '',
        hideIntel && !hideHub ? (isHubCollapsed ? 'xl:grid-cols-[minmax(0,1fr)_80px]' : 'xl:grid-cols-[minmax(0,1fr)_clamp(300px,22vw,340px)]') : '',
        !hideIntel && hideHub ? 'xl:grid-cols-[clamp(260px,22vw,320px)_minmax(0,1fr)]' : '',
        hideIntel && hideHub ? 'xl:grid-cols-1' : '',
    );

    // Compute dynamic column layout based on configuration
    const desktopGridCols = boardFirst ? boardFirstGridCols : cn(
        !hideIntel && !hideHub ? (isHubCollapsed ? "lg:grid-cols-[370px_1fr_80px]" : "lg:grid-cols-[370px_1fr_370px]") : "",
        hideIntel && !hideHub ? (isHubCollapsed ? "lg:grid-cols-[1fr_80px]" : "lg:grid-cols-[1fr_370px]") : "",
        !hideIntel && hideHub ? "lg:grid-cols-[370px_1fr]" : "",
        hideIntel && hideHub ? "lg:grid-cols-1" : ""
    );

    return (
        <div data-chrome={theme} data-action-side={actionDockSide} data-layout={boardFirst ? 'board-first' : undefined} data-hub={hideHub ? undefined : isHubCollapsed ? 'collapsed' : 'expanded'} className={`min-h-[100dvh] flex flex-col ${boardFirst ? 'xl:grid' : 'lg:grid'} ${desktopGridCols} ${themeThemeBg || 'bg-white'} font-sans transition-all duration-500 ease-in-out`}>
            
            <GameErrorBanner errorEvent={errorEvent} />

            {/* COLUMN 1: INTEL (Optional) */}
            {!hideIntel && (
                <div className={`gl-col hidden ${boardFirst ? 'xl:flex' : 'lg:flex'} flex-col h-full overflow-hidden min-h-0 bg-white/50 backdrop-blur-md border-r border-[#e3d7c1]/50 z-10 shadow-[4px_0_24px_rgba(0,0,0,0.03)]`}>
                    <div className="gl-bar h-20 flex items-center justify-between px-6 shrink-0 border-b border-[#e3d7c1]/50 bg-white/30 gap-2">
                        <span className="gl-bar-title font-bold text-xl text-neutral-800 tracking-wide px-5">
                            {t('gameNav.intel')}
                        </span>
                    </div>
                    <div className="flex-1 overflow-hidden flex flex-col relative w-full h-full p-5 pb-8">
                        {intelSlot}
                    </div>
                </div>
            )}

            {/* COLUMN 2: MAIN BOARD */}
            <div className="gl-col flex-1 flex flex-col min-h-[100dvh] min-w-0 bg-neutral-50/50 relative shadow-inner">
                <GameTopNav 
                    gameDef={gameDef}
                    roomId={roomId}
                    isHost={isHost}
                    onEndGame={onEndGame}
                    onRestartGame={onRestartGame}
                    onBackToLobby={onBackToLobby}
                    onToggleIntel={() => setIsMobileIntelOpen(true)}
                    boardFirst={boardFirst}
                    onOpenHub={hideHub || !boardFirst ? undefined : () => setMobileModalOpen(open => !open)}
                    isIntelOpen={isMobileIntelOpen}
                    actionsBeforeHub={topNavActions}
                    roomSettings={roomSettings}
                    keyBindings={keyBindings}
                />

                {boardFirst ? (
                    <div className="gl-game-stage flex-1">
                        {compactIntelSlot && (
                            <div className="gl-compact-intel xl:hidden">{compactIntelSlot}</div>
                        )}
                        <div className="gl-board-slot">{boardSlot}</div>
                        <div className="gl-action-slot">{actionSlot}</div>
                    </div>
                ) : (
                    <div className="flex-1 px-4 py-2 md:p-6 flex flex-col items-center relative w-full">
                        {boardSlot}
                        {actionSlot}
                    </div>
                )}
            </div>

            {/* COLUMN 3: HUB (Optional) */}
            {!hideHub && (
                <GameHub 
                    chatLog={chatLog}
                    currentPlayerId={currentPlayerId}
                    chatContainerRef={chatContainerRef}
                    onSendChat={onSendChat}
                    rules={rules}
                    isMobileModalOpen={mobileModalOpen}
                    setMobileModalOpen={setMobileModalOpen}
                    isCollapsed={isHubCollapsed}
                    setIsCollapsed={setIsHubCollapsed}
                    boardFirst={boardFirst}
                    showMobileTrigger={!boardFirst}
                />
            )}

            {/* MOBILE INTEL DRAWER (Bottom Sheet) */}
            {!boardFirst && !hideIntel && isMobileIntelOpen && (
                <div className="lg:hidden fixed inset-0 z-[60] flex flex-col justify-end transition-all duration-300">
                    <div 
                        className="absolute inset-0 bg-black/30 backdrop-blur-sm animate-in fade-in duration-300"
                        onClick={() => setIsMobileIntelOpen(false)}
                    />
                    <div className="relative w-full max-h-[85vh] bg-white rounded-t-[32px] shadow-[0_-8px_40px_rgba(0,0,0,0.15)] flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-500 ease-out border-t border-neutral-100">
                        {/* Drag Handle Decoration */}
                        <div className="w-full flex justify-center py-3 shrink-0">
                            <div className="w-12 h-1.5 bg-neutral-200 rounded-full" />
                        </div>
                        
                        <div className="flex items-center justify-between px-8 py-2 shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
                                    <Users size={20} />
                                </div>
                                <span className="font-bold text-xl text-neutral-800">{t('gameNav.intel')}</span>
                            </div>
                            <button 
                                onClick={() => setIsMobileIntelOpen(false)}
                                className="p-2 hover:bg-neutral-100 rounded-full transition-colors text-neutral-400 hover:text-neutral-600"
                            >
                                <X size={24} />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto px-6 py-4 pb-12 custom-scrollbar">
                            {intelSlot}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
