import React, { useMemo } from 'react';
import { FLAG_STATUS } from '@games/battle-line/shared/constants';
import { useCopy } from '@/i18n/useCopy.js';
import flagBannerSvg from '../assets/Flag_Banner.svg?raw';

export function Flag({ index, accessibleName, status, claimedBy, player1Id, onClick, isSelected, disabled = false, tabIndex, 'data-bl-group': group }) {
    const t = useCopy('battle-line');
    const isUnclaimed = status === FLAG_STATUS.UNCLAIMED;

    const processedSvg = useMemo(() => {
        let svg = flagBannerSvg;

        // 1. Replace the example '5' with dynamic flag index
        svg = svg.replace(/>5<\/text>/g, `>${index + 1}</text>`);

        // 2. Change color based on capture status
        if (isUnclaimed) {
            svg = svg.replace(/fill="#94A3B8"/g, 'fill="#6b645c"');
        } else {
            const captureColor = claimedBy === player1Id ? '#b13a3a' : '#3a5ab1';
            svg = svg.replace(/fill="#94A3B8"/g, `fill="${captureColor}"`);
        }

        return svg;
    }, [index, claimedBy, player1Id, isUnclaimed]);

    return (
        <button
            data-bl-group={group}
            tabIndex={tabIndex}
            type="button"
            disabled={disabled}
            aria-label={accessibleName ?? t('battlefield.flag', { number: index + 1 })}
            aria-pressed={Boolean(isSelected)}
            onClick={onClick}
            className={`
                bl-key-control relative w-12 h-18 flex flex-col items-center cursor-pointer transition-all duration-500
                ${isSelected ? 'scale-110 -translate-y-3 z-30' : 'hover:scale-110 z-10'}
            `}
        >
            <div
                className="w-full h-full relative z-10"
                aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: processedSvg }}
            />

            {/* Capture Glow */}
            {!isUnclaimed && (
                <div
                    className="absolute inset-0 blur-lg opacity-40 -z-10 rounded-full"
                    style={{
                        backgroundColor: claimedBy === player1Id ? '#b13a3a' : '#3a5ab1',
                        boxShadow: `0 0 20px ${claimedBy === player1Id ? 'rgba(177,58,58,0.6)' : 'rgba(58,90,177,0.6)'}`
                    }}
                />
            )}

            {/* Selection indicator - A soft shadow instead of a bright glow */}
            {/* Selection Glow */}
            {isSelected && (
                <div className="absolute inset-0 bg-[#e0b97a]/40 blur-xl rounded-full scale-150 animate-pulse -z-10 shadow-[0_0_40px_rgba(224,185,122,0.8)]" />
            )}
        </button>
    );
}
