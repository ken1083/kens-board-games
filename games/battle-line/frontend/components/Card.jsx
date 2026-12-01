import React, { useMemo } from 'react';
import { useCopy } from '@/i18n/useCopy.js';
import { TACTICS_CARDS } from '../../shared/constants.js';
import { getBattleLineCardName } from '../cardCopy.js';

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

function escapeSvgText(text) {
    return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function Card({ card, isSelected, onClick, disabled = false, className = "", tabIndex, 'data-bl-group': group }) {
    const t = useCopy('battle-line');
    const isTactics = !!card?.type && !card?.suit;
    const rawSvg = isTactics ? SVG_ASSETS.tactics : (SVG_ASSETS.troops[card?.suit] || SVG_ASSETS.troops.Black);
    const cardName = getBattleLineCardName(card, t);
    const tactic = Object.hasOwn(TACTICS_CARDS, card?.id) ? TACTICS_CARDS[card.id] : null;
    const faceName = tactic?.id === 'COMPANION_CAVALRY' || tactic?.id === 'SHIELD_BEARERS'
        ? t(`cardFaces.${tactic.id}`)
        : cardName;
    const typeLabel = tactic ? t(`types.${tactic.type}`) : t('battlefield.tacticsPlayed');

    // Dynamically replace placeholders
    const processedSvg = useMemo(() => {
        if (!card) return '';
        let result = rawSvg.replace('<svg ', '<svg aria-hidden="true" focusable="false" ');

        if (isTactics) {
            const lines = faceName.split('\n').map(escapeSvgText);
            const name = lines.length === 1 ? lines[0] : lines.map((line, index) =>
                `<tspan x="38" y="${57 + index * 11}">${line}</tspan>`).join('');
            result = result
                .replace('NAME', () => name)
                .replace('NUM', tactic?.roman ?? '')
                .replace('TYPE', () => escapeSvgText(typeLabel));

            // // Customize icon based on type if needed
            // if (card.type === 'MORALE') {
            //     result = result.replace('M-4 -4L0 4L4 -4', 'M-5 0L0 -5L5 0L0 5Z'); // Diamond for Morale
            // } else if (card.type === 'ENVIRONMENT') {
            //     result = result.replace('M-4 -4L0 4L4 -4', 'M-6 0C-6 -3.31371 -3.31371 -6 0 -6C3.31371 -6 6 -3.31371 6 0C6 3.31371 3.31371 6 0 6C-3.31371 6 -6 3.31371 -6 0Z'); // Circle for Environment
            // } else if (card.type === 'GUILE') {
            //     result = result.replace('M-4 -4L0 4L4 -4', 'M-4 -4L4 4M4 -4L-4 4'); // X for Guile
            // }
        } else {
            const number = Number.isInteger(card.value) ? card.value : '';
            result = result.replace(/>7<\/text>/g, `>${number}</text>`);
        }

        return result.replace(/class="card-border"/g, isSelected ? 'class="card-border selected"' : 'class="card-border"')
            .replace(/class="t-border"/g, isSelected ? 'class="t-border selected"' : 'class="t-border"');
    }, [rawSvg, card, isSelected, isTactics, faceName, tactic, typeLabel]);

    if (!card) return null;
    const Root = onClick ? 'button' : 'div';
    return (
        <Root
            data-bl-group={group}
            tabIndex={tabIndex}
            type={onClick ? 'button' : undefined}
            disabled={onClick ? disabled : undefined}
            data-card-id={card.id}
            role={onClick ? undefined : 'img'}
            aria-label={cardName}
            title={cardName}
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
