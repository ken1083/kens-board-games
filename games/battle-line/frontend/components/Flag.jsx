import React, { useMemo } from 'react';
import { FLAG_STATUS } from '@games/battle-line/shared/constants';
import flagBannerSvg from '../assets/Flag_Banner.svg?raw';

export function Flag({ index, status, claimedBy, playerId, player1Id, onClick, isSelected }) {
    const isUnclaimed = status === FLAG_STATUS.UNCLAIMED;

    const processedSvg = useMemo(() => {
        let svg = flagBannerSvg;
        
        // 1. Replace the example '5' with dynamic flag index
        svg = svg.replace(/>5<\/text>/g, `>${index + 1}</text>`);
        
        // 2. Change color based on capture status (Absolute: Player 1 = Blue, Player 2 = Red)
        if (!isUnclaimed) {
            const captureColor = claimedBy === player1Id ? '#3b82f6' : '#ef4444';
            svg = svg.replace(/fill="#94A3B8"/g, `fill="${captureColor}"`);
        }
        
        return svg;
    }, [index, status, claimedBy, player1Id, isUnclaimed]);

    return (
        <div 
            onClick={onClick}
            className={`
                relative w-12 h-20 flex flex-col items-center cursor-pointer transition-all duration-300
                ${isSelected ? 'scale-110 -translate-y-2' : 'hover:scale-105'}
            `}
        >
            <div 
                className="w-full h-full relative"
                dangerouslySetInnerHTML={{ __html: processedSvg }}
            />
            
            {/* Secured Text Overlay (Using DOM instead of SVG for better control) */}
            {!isUnclaimed && (
                <div className="absolute inset-0 flex items-center justify-center animate-in fade-in zoom-in duration-500 pointer-events-none">
                    <div className="w-10 h-10 border border-white/20 rounded-full flex items-center justify-center bg-white/5 backdrop-blur-[1px]">
                         <span className="text-white font-black text-[5px] uppercase tracking-tighter opacity-80">SECURED</span>
                    </div>
                </div>
            )}

            {/* Selection/Hover Glow */}
            {isSelected && (
                <div className="absolute inset-0 bg-blue-400/20 blur-xl rounded-full -z-10" />
            )}
        </div>
    );
}
