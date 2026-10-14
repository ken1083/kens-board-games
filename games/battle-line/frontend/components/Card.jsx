import React, { useMemo } from 'react';

// Use Vite's ?raw import to load SVG source code as strings
import troopBlackSvg from '../assets/TroopCard_Black.svg?raw';
import troopGreenSvg from '../assets/TroopCard_Green.svg?raw';
import troopOrangeSvg from '../assets/TroopCard_Orange.svg?raw';
import troopPinkSvg from '../assets/TroopCard_Pink.svg?raw';
import troopPurpleSvg from '../assets/TroopCard_Purple.svg?raw';
import troopTealSvg from '../assets/TroopCard_Teal.svg?raw';
import tacticsTemplateSvg from '../assets/TacticsCard_Template.svg?raw';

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
    },
    tactics: tacticsTemplateSvg
};

export function Card({ card, isSelected, onClick, disabled = false, className = "", tabIndex, 'data-bl-group': group }) {

    const isTactics = !!card?.type && !card?.suit;
    const rawSvg = isTactics ? SVG_ASSETS.tactics : (SVG_ASSETS.troops[card?.suit] || SVG_ASSETS.troops.Black);

    // Dynamically replace placeholders
    const processedSvg = useMemo(() => {
        if (!card) return '';
        let result = rawSvg;

        if (isTactics) {
            result = result
                .replace('NAME', card.name || 'Unknown')
                .replace('NUM', card.roman || '')
                .replace('TYPE', card.type || 'Tactics');

            // // Customize icon based on type if needed
            // if (card.type === 'MORALE') {
            //     result = result.replace('M-4 -4L0 4L4 -4', 'M-5 0L0 -5L5 0L0 5Z'); // Diamond for Morale
            // } else if (card.type === 'ENVIRONMENT') {
            //     result = result.replace('M-4 -4L0 4L4 -4', 'M-6 0C-6 -3.31371 -3.31371 -6 0 -6C3.31371 -6 6 -3.31371 6 0C6 3.31371 3.31371 6 0 6C-3.31371 6 -6 3.31371 -6 0Z'); // Circle for Environment
            // } else if (card.type === 'GUILE') {
            //     result = result.replace('M-4 -4L0 4L4 -4', 'M-4 -4L4 4M4 -4L-4 4'); // X for Guile
            // }
        } else {
            const number = card.value;
            result = result.replace(/>7<\/text>/g, `>${number}</text>`);
        }

        return result.replace(/class="card-border"/g, isSelected ? 'class="card-border selected"' : 'class="card-border"')
            .replace(/class="t-border"/g, isSelected ? 'class="t-border selected"' : 'class="t-border"');
    }, [rawSvg, card, isSelected, isTactics]);

    if (!card) return null;
    const Root = onClick ? 'button' : 'div';
    return (
        <Root
            data-bl-group={group}
            tabIndex={tabIndex}
            type={onClick ? 'button' : undefined}
            disabled={onClick ? disabled : undefined}
            aria-label={onClick ? (isTactics ? card.name : `${card.suit} ${card.value}`) : undefined}
            aria-pressed={onClick ? Boolean(isSelected) : undefined}
            onClick={onClick}
            style={{ width: 'var(--card-w)', height: 'var(--card-h)' }}
            className={`
                ${onClick ? 'bl-key-control' : ''} relative cursor-pointer transition-all duration-300 transform-gpu
                ${isSelected
                    ? 'outline outline-0 outline-[#e0b97a] shadow-[0_0_15px_rgba(224,185,122,0.6)] -translate-y-4 scale-110 z-10'
                    : 'hover:-translate-y-2 hover:shadow-[0_10px_20px_rgba(0,0,0,0.4)]'}
                ${className}
            `}
            dangerouslySetInnerHTML={{ __html: processedSvg }}
        />
    );
}

export function CardSlot({ isSelected, isDestination, onClick, className = "", playerNumber = 1, color }) {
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
            style={{ width: 'var(--card-w)', height: 'var(--card-h)' }}
            className={`
                relative cursor-pointer transition-all duration-300 transform-gpu
                ${isSelected ? 'scale-110 z-10 brightness-125 opacity-100' : isDestination ? 'scale-105 opacity-80 brightness-110 ring-2 ring-yellow-400/50 rounded-lg animate-pulse' : 'hover:scale-[1.05] opacity-40'}
                ${className}
            `}
            dangerouslySetInnerHTML={{ __html: processedSvg }}
        />
    );
}
