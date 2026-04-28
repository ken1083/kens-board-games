import React from 'react';
import forestImg from './assets/hex_forest.png';
import hillsImg from './assets/hex_hills.png';
import pastureImg from './assets/hex_pasture.png';
import fieldsImg from './assets/hex_fields.png';
import mountainsImg from './assets/hex_mountains.png';
import desertImg from './assets/hex_desert.png';
import { TERRAINS } from '../shared/constants.js';

const TERRAIN_IMAGES = {
    [TERRAINS.FOREST]: forestImg,
    [TERRAINS.HILLS]: hillsImg,
    [TERRAINS.PASTURE]: pastureImg,
    [TERRAINS.FIELDS]: fieldsImg,
    [TERRAINS.MOUNTAINS]: mountainsImg,
    [TERRAINS.DESERT]: desertImg
};

const SIZE = 55;
const HEX_WIDTH = Math.sqrt(3) * SIZE;
const HEX_HEIGHT = 2 * SIZE;

// Pointy-topped hexagon points relative to center
const hexPoints = `0,${-SIZE} ${Math.sqrt(3)/2*SIZE},${-SIZE/2} ${Math.sqrt(3)/2*SIZE},${SIZE/2} 0,${SIZE} ${-Math.sqrt(3)/2*SIZE},${SIZE/2} ${-Math.sqrt(3)/2*SIZE},${-SIZE/2}`;

function Hex({ hex }) {
    // Cube to pixel (pointy top)
    const x = SIZE * Math.sqrt(3) * (hex.q + hex.r / 2);
    const y = SIZE * 3/2 * hex.r;

    const isRed = hex.number === 6 || hex.number === 8;

    return (
        <g transform={`translate(${x}, ${y})`}>
            <clipPath id={`hex-clip-${hex.q}-${hex.r}`}>
                <polygon points={hexPoints} />
            </clipPath>
            
            {/* Draw terrain image */}
            <image 
                href={TERRAIN_IMAGES[hex.terrain]} 
                x={-HEX_WIDTH/2} 
                y={-HEX_HEIGHT/2} 
                width={HEX_WIDTH} 
                height={HEX_HEIGHT} 
                preserveAspectRatio="xMidYMid slice" 
                clipPath={`url(#hex-clip-${hex.q}-${hex.r})`} 
            />
            
            {/* Border Overlay */}
            <polygon points={hexPoints} fill="none" stroke="#3e2723" strokeWidth="2" opacity="0.8"/>

            {/* Number Token */}
            {hex.number && (
                <g>
                    <circle cx="0" cy="0" r="18" fill="#fff3e0" stroke="#8d6e63" strokeWidth="2" />
                    <text 
                        x="0" 
                        y="6" 
                        textAnchor="middle" 
                        fontSize="16" 
                        fontWeight="900" 
                        fontFamily="Georgia, serif"
                        fill={isRed ? '#d32f2f' : '#212121'}
                    >
                        {hex.number}
                    </text>
                </g>
            )}
        </g>
    );
}

export default function Board({ gameState, sendAction, currentPlayerId, players }) {
    if (!gameState || !gameState.map) return <div className="flex h-full items-center justify-center text-white">加载中...</div>;

    const viewWidth = 600;
    const viewHeight = 600;

    return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-blue-800 to-blue-950 overflow-hidden relative font-sans">
            <h2 className="absolute top-6 left-6 text-yellow-50 text-3xl drop-shadow-lg font-bold tracking-wider">CATAN</h2>
            
            <div className="w-full max-w-3xl aspect-square flex items-center justify-center p-2">
                <svg 
                    viewBox={`${-viewWidth/2} ${-viewHeight/2} ${viewWidth} ${viewHeight}`} 
                    className="w-[90%] h-[90%] drop-shadow-2xl"
                    style={{ filter: 'drop-shadow(0px 20px 30px rgba(0,0,0,0.6))' }}
                >
                    {/* Hex Map */}
                    {gameState.map.map(hex => (
                        <Hex key={`${hex.q}-${hex.r}`} hex={hex} />
                    ))}
                </svg>
            </div>
            
            <div className="absolute bottom-6 right-6 bg-black/40 p-4 rounded-xl text-yellow-50 backdrop-blur border border-white/10 shadow-xl">
                <p className="text-sm opacity-80 mb-1">当前阶段</p>
                <p className="font-bold text-lg">{gameState.phase}</p>
                <div className="h-px bg-white/20 my-2"></div>
                <p className="text-sm">{gameState.message}</p>
            </div>
        </div>
    );
}
