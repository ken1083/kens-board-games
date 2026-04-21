import { useState } from 'react';
import { GameTopNav } from './GameTopNav';
import { GameHub } from './GameHub';
import { GameErrorBanner } from './GameErrorBanner';
import { cn } from '@utils/utils';

export function GameLayout({
    gameDef,
    roomId,
    isHost,
    onEndGame,
    onRestartGame,
    onBackToLobby,
    errorMsg,
    chatLog,
    chatContainerRef,
    onSendChat,
    rules,
    themeThemeBg, // e.g. "bg-[#fdfaf6] text-[#5D4037]"
    
    // Configurable slots
    intelSlot,
    boardSlot,
    actionSlot,

    // Layout configuration
    hideIntel = false,
    hideHub = false,
    intelTitle = 'Player Intel',
}) {
    const [mobileModalOpen, setMobileModalOpen] = useState(false);

    // Compute dynamic column layout based on configuration
    const desktopGridCols = cn(
        !hideIntel && !hideHub ? "lg:grid-cols-[370px_1fr_370px]" : "",
        hideIntel && !hideHub ? "lg:grid-cols-[1fr_370px]" : "",
        !hideIntel && hideHub ? "lg:grid-cols-[370px_1fr]" : "",
        hideIntel && hideHub ? "lg:grid-cols-1" : ""
    );

    return (
        <div className={`h-[100dvh] overflow-hidden flex flex-col lg:grid ${desktopGridCols} ${themeThemeBg || 'bg-white'} font-sans transition-colors duration-500`}>
            
            <GameErrorBanner errorMsg={errorMsg} />

            {/* COLUMN 1: INTEL (Optional) */}
            {!hideIntel && (
                <div className="hidden lg:flex flex-col h-full overflow-hidden min-h-0 bg-white/50 backdrop-blur-md border-r border-[#e3d7c1]/50 z-10 shadow-[4px_0_24px_rgba(0,0,0,0.03)]">
                    <div className="h-20 flex items-center justify-between px-6 shrink-0 border-b border-[#e3d7c1]/50 bg-white/30 gap-2">
                        <span className="font-bold text-xl text-neutral-800 tracking-wide px-5">
                            {intelTitle}
                        </span>
                    </div>
                    <div className="flex-1 overflow-hidden flex flex-col relative w-full h-full p-5 pb-8">
                        {intelSlot}
                    </div>
                </div>
            )}

            {/* COLUMN 2: MAIN BOARD */}
            <div className="flex-1 flex flex-col h-full min-h-0 bg-neutral-50/50 relative overflow-hidden shadow-inner">
                <GameTopNav 
                    gameDef={gameDef}
                    roomId={roomId}
                    isHost={isHost}
                    onEndGame={onEndGame}
                    onRestartGame={onRestartGame}
                    onBackToLobby={onBackToLobby}
                />

                <div className="flex-1 overflow-y-auto p-4 md:p-6 flex flex-col items-center relative w-full h-full">
                    {boardSlot}
                    {actionSlot}
                </div>
            </div>

            {/* COLUMN 3: HUB (Optional) */}
            {!hideHub && (
                <GameHub 
                    chatLog={chatLog}
                    chatContainerRef={chatContainerRef}
                    onSendChat={onSendChat}
                    rules={rules}
                    isMobileModalOpen={mobileModalOpen}
                    setMobileModalOpen={setMobileModalOpen}
                />
            )}
        </div>
    );
}
