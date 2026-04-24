import React, { useMemo } from 'react';
import { FLAG_STATUS } from '@games/battle-line/shared/constants';
import flagBannerSvg from '../assets/Flag_Banner.svg?raw';
import { PLAYER_COLORS } from '@shared/constants';

export function Flag({ index, status, claimedBy, playerId, player1Id, onClick, isSelected }) {
    const isUnclaimed = status === FLAG_STATUS.UNCLAIMED;

    const processedSvg = useMemo(() => {
        let svg = flagBannerSvg;

        // 1. Replace the example '5' with dynamic flag index
        svg = svg.replace(/>5<\/text>/g, `>${index + 1}</text>`);

        // 2. Change color based on capture status
        if (!isUnclaimed) {
            const captureColor = claimedBy === player1Id ? PLAYER_COLORS[0] : PLAYER_COLORS[1];
            svg = svg.replace(/fill="#94A3B8"/g, `fill="${captureColor}"`);
        }

        return svg;
    }, [index, status, claimedBy, player1Id, isUnclaimed]);

    return (
        <div
            onClick={onClick}
            className={`
                relative w-12 h-18 flex flex-col items-center cursor-pointer transition-all duration-500
                ${isSelected ? 'scale-110 -translate-y-2' : 'hover:scale-105'}
            `}
        >
            <div
                className="w-full h-full relative z-10"
                dangerouslySetInnerHTML={{ __html: processedSvg }}
            />

            {/* Selection indicator - A soft shadow instead of a bright glow */}
            {isSelected && (
                <div className="absolute inset-x-0 -bottom-2 h-4 bg-[#8c7e6a]/20 blur-md rounded-full -z-10" />
            )}
        </div>
    );
}
