import React, { useMemo } from 'react';

// Use Vite's ?raw import to load SVG source code as strings
import troopBlackSvg from '../assets/TroopCard_Black.svg?raw';
import troopGreenSvg from '../assets/TroopCard_Green.svg?raw';
import troopOrangeSvg from '../assets/TroopCard_Orange.svg?raw';
import troopPinkSvg from '../assets/TroopCard_Pink.svg?raw';
import troopPurpleSvg from '../assets/TroopCard_Purple.svg?raw';
import troopTealSvg from '../assets/TroopCard_Teal.svg?raw';

import slotP1Svg from '../assets/CardSlot_P1.svg?raw';
import slotP2Svg from '../assets/CardSlot_P2.svg?raw';

const SVG_ASSETS = {
    troops: {
        Black: troopBlackSvg,
        Green: troopGreenSvg,
        Orange: troopOrangeSvg,
        Pink: troopPinkSvg,
        Purple: troopPurpleSvg,
        Teal: troopTealSvg
    },
    slots: {
        1: slotP1Svg,
        2: slotP2Svg
    }
};

export function Card({ card, isSelected, isSmall, onClick, className = "" }) {
    if (!card) return null;

    const rawSvg = SVG_ASSETS.troops[card.suit] || SVG_ASSETS.troops.Black;
    const number = card.value;

    // Dynamically replace the example "7" with the real number
    const processedSvg = useMemo(() => {
        return rawSvg
            .replace(/>7<\/text>/g, `>${number}</text>`) // Replace all instances of example number
            .replace(/class="card-border"/g, isSelected ? 'class="card-border selected"' : 'class="card-border"'); // Handle selected class if asset supports it
    }, [rawSvg, number, isSelected]);

    return (
        <div
            onClick={onClick}
            className={`
                relative cursor-pointer transition-all duration-300 transform-gpu
                ${isSmall ? 'w-[76px] h-[106px]' : 'w-[76px] h-[106px]'}
                ${isSelected
                    ? 'outline outline-0 outline-[#e0b97a] shadow-[0_0_15px_rgba(224,185,122,0.6)] -translate-y-4 scale-110 z-10'
                    : 'hover:-translate-y-2 hover:shadow-[0_10px_20px_rgba(0,0,0,0.4)]'}
                ${className}
            `}
            dangerouslySetInnerHTML={{ __html: processedSvg }}
        />
    );
}

export function CardSlot({ isSelected, onClick, className = "", playerNumber = 1, color }) {
    const rawSvg = SVG_ASSETS.slots[playerNumber] || SVG_ASSETS.slots[1];

    const processedSvg = useMemo(() => {
        if (!color) return rawSvg;
        const targetColor = playerNumber === 1 ? '#93C5FD' : '#FCA5A5';
        // Replace tactical colors in SVG
        return rawSvg
            .replaceAll(targetColor, color)
            .replaceAll(targetColor.toLowerCase(), color);
    }, [rawSvg, color, playerNumber]);

    // Slots might not need dynamic numbering but they can have opacity/glow
    return (
        <div
            onClick={onClick}
            className={`
                relative cursor-pointer transition-all duration-300 transform-gpu
                w-[76px] h-[106px]
                ${isSelected ? 'scale-110 z-10 brightness-125 opacity-100' : 'hover:scale-[1.05] opacity-40'}
                ${className}
            `}
            dangerouslySetInnerHTML={{ __html: processedSvg }}
        />
    );
}
