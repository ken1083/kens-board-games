// ─────────────────────────────────────────────────────────────────────────
// Catan map · Board (drop-in replacement for the current Board.jsx)
// ─────────────────────────────────────────────────────────────────────────
// Renders the full island: 19 land hexes in classic 3-4-5-4-3 layout,
// surrounded by an 18-hex sea ring, with 9 ports along the coast.
//
// Drives from `gameState`. When gameState is missing pieces (early dev),
// falls back to a sensible default so the board is always something to look at.
//
// Game-state shape this board understands (all optional except `map`):
//   {
//     map: [{ q, r, terrain: 'FOREST', number: 6 }, ...]
//     seaMap: [{ q, r }, ...]               // outer water ring
//     ports:  [{ q, r, edge: 0..5, ratio: '3:1' | '2:1', resource: 'WHEAT' | null }]
//     settlements: [{ q, r, vertex: 0..5, color: 'red' }]
//     cities:      [{ q, r, vertex: 0..5, color: 'red' }]
//     roads:       [{ q, r, edge:   0..5, color: 'red' }]
//     robberHex:   { q, r }                 // current robber location
//     phase, message                        // UI hints (existing)
//   }

import React from 'react';
import {
  SIZE, HW, HEX_VERTS, hexToPx, vertexAt, edgeAt,
} from './components/theme.js';
import TerrainTile from './components/TerrainTile.jsx';
import SeaTile from './components/SeaTile.jsx';
import { NumberToken, PortBadge } from './components/Tokens.jsx';
import { Settlement, City, Road, Robber } from './components/Pieces.jsx';
import { TERRAINS } from '../shared/constants.js';

// ─── Defaults (used until backend wires real state) ──────────────────────

const DEFAULT_MAP = [
  { q: 0, r: -2, terrain: TERRAINS.MOUNTAINS, number: 10 },
  { q: 1, r: -2, terrain: TERRAINS.PASTURE, number: 2 },
  { q: 2, r: -2, terrain: TERRAINS.FOREST, number: 9 },
  { q: -1, r: -1, terrain: TERRAINS.FIELDS, number: 12 },
  { q: 0, r: -1, terrain: TERRAINS.HILLS, number: 6 },
  { q: 1, r: -1, terrain: TERRAINS.PASTURE, number: 4 },
  { q: 2, r: -1, terrain: TERRAINS.MOUNTAINS, number: 10 },
  { q: -2, r: 0, terrain: TERRAINS.FIELDS, number: 9 },
  { q: -1, r: 0, terrain: TERRAINS.FOREST, number: 11 },
  { q: 0, r: 0, terrain: TERRAINS.DESERT, number: null },
  { q: 1, r: 0, terrain: TERRAINS.FOREST, number: 3 },
  { q: 2, r: 0, terrain: TERRAINS.HILLS, number: 8 },
  { q: -2, r: 1, terrain: TERRAINS.FOREST, number: 8 },
  { q: -1, r: 1, terrain: TERRAINS.MOUNTAINS, number: 3 },
  { q: 0, r: 1, terrain: TERRAINS.FIELDS, number: 4 },
  { q: 1, r: 1, terrain: TERRAINS.PASTURE, number: 5 },
  { q: -2, r: 2, terrain: TERRAINS.HILLS, number: 5 },
  { q: -1, r: 2, terrain: TERRAINS.FIELDS, number: 6 },
  { q: 0, r: 2, terrain: TERRAINS.PASTURE, number: 11 },
];

const DEFAULT_SEA = [
  { q: 0, r: -3 }, { q: 1, r: -3 }, { q: 2, r: -3 }, { q: 3, r: -3 },
  { q: -1, r: -2 }, { q: 3, r: -2 },
  { q: -2, r: -1 }, { q: 3, r: -1 },
  { q: -3, r: 0 }, { q: 3, r: 0 },
  { q: -3, r: 1 }, { q: 2, r: 1 },
  { q: -3, r: 2 }, { q: 1, r: 2 },
  { q: -3, r: 3 }, { q: -2, r: 3 }, { q: -1, r: 3 }, { q: 0, r: 3 },
];

// 9 standard ports. `edge` is the sea-hex edge index facing the land.
const DEFAULT_PORTS = [
  { q: 1, r: -3, edge: 2, ratio: '3:1', resource: null },
  { q: 3, r: -3, edge: 3, ratio: '2:1', resource: 'WHEAT' },
  { q: 3, r: -1, edge: 4, ratio: '3:1', resource: null },
  { q: 3, r: 0, edge: 4, ratio: '2:1', resource: 'ORE' },
  { q: 2, r: 1, edge: 4, ratio: '3:1', resource: null },
  { q: 1, r: 2, edge: 4, ratio: '2:1', resource: 'SHEEP' },
  { q: -1, r: 3, edge: 5, ratio: '2:1', resource: 'WOOD' },
  { q: -3, r: 2, edge: 0, ratio: '2:1', resource: 'BRICK' },
  { q: -3, r: 0, edge: 1, ratio: '3:1', resource: null },
];

// ─── Helpers ─────────────────────────────────────────────────────────────

// Port badge sits 55% of the way from sea-hex center toward the edge midpoint.
// That keeps it on the water side of the coast but readable, with the two
// mooring lines reaching the two land vertices the port connects to.
function portBadgePos({ q, r, edge }) {
  const center = hexToPx(q, r);
  const a = HEX_VERTS[edge], b = HEX_VERTS[(edge + 1) % 6];
  return {
    x: center.x + (a[0] + b[0]) / 2 * 0.55,
    y: center.y + (a[1] + b[1]) / 2 * 0.55,
  };
}

function portMooringEnds({ q, r, edge }) {
  return [vertexAt(q, r, edge), vertexAt(q, r, (edge + 1) % 6)];
}

// ─── Board ───────────────────────────────────────────────────────────────

export default function Board({ gameState, sendAction, currentPlayerId, players }) {
  const map = gameState?.map || DEFAULT_MAP;
  const seaMap = gameState?.seaMap || DEFAULT_SEA;
  const ports = gameState?.ports || DEFAULT_PORTS;
  const settlements = gameState?.settlements || [];
  const cities = gameState?.cities || [];
  const roads = gameState?.roads || [];
  const robberHex = gameState?.robberHex
    || map.find(h => h.terrain === TERRAINS.DESERT)
    || null;

  // viewBox spans the full island + a small margin.
  // q ∈ [-3, 3] → x extent ≈ ±3 · HW; r ∈ [-3, 3] → y extent ≈ ±SIZE · 4.5
  const halfW = HW * 3.6;
  const halfH = SIZE * 5.2;

  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-blue-800 to-blue-950 overflow-hidden relative font-sans">
      <h2 className="absolute top-6 left-6 text-yellow-50 text-3xl drop-shadow-lg font-bold tracking-wider">
        CATAN
      </h2>

      <div className="w-full max-w-4xl aspect-square flex items-center justify-center p-2">
        <svg
          viewBox={`${-halfW} ${-halfH} ${halfW * 2} ${halfH * 2}`}
          className="w-[95%] h-[95%] drop-shadow-2xl"
          style={{ filter: 'drop-shadow(0px 20px 30px rgba(0,0,0,0.6))' }}
        >
          {/* 1 · sea ring (behind everything) */}
          {seaMap.map(({ q, r }) => {
            const { x, y } = hexToPx(q, r);
            return (
              <g key={`sea-${q}-${r}`} transform={`translate(${x}, ${y})`}>
                <SeaTile />
              </g>
            );
          })}

          {/* 2 · mooring lines (above sea, behind land) */}
          {ports.map((p, i) => {
            const badge = portBadgePos(p);
            const [v1, v2] = portMooringEnds(p);
            return (
              <g key={`moor-${i}`}>
                <line
                  x1={badge.x} y1={badge.y} x2={v1.x} y2={v1.y}
                  stroke="#3a2e1c" strokeWidth="1.4"
                  strokeLinecap="round" opacity="0.7" strokeDasharray="3 3"
                />
                <line
                  x1={badge.x} y1={badge.y} x2={v2.x} y2={v2.y}
                  stroke="#3a2e1c" strokeWidth="1.4"
                  strokeLinecap="round" opacity="0.7" strokeDasharray="3 3"
                />
              </g>
            );
          })}

          {/* 3 · land hexes + their number tokens */}
          {map.map(h => {
            const { x, y } = hexToPx(h.q, h.r);
            return (
              <g key={`land-${h.q}-${h.r}`} transform={`translate(${x}, ${y})`}>
                <TerrainTile terrain={h.terrain} />
                <NumberToken value={h.number} />
              </g>
            );
          })}

          {/* 4 · port badges */}
          {ports.map((p, i) => {
            const { x, y } = portBadgePos(p);
            return (
              <g key={`port-${i}`} transform={`translate(${x}, ${y})`}>
                <PortBadge ratio={p.ratio} resource={p.resource} />
              </g>
            );
          })}

          {/* 5 · roads */}
          {roads.map((r, i) => {
            const e = edgeAt(r.q, r.r, r.edge);
            return (
              <g key={`road-${i}`} transform={`translate(${e.x}, ${e.y})`}>
                <Road color={r.color} rotation={e.angle} />
              </g>
            );
          })}

          {/* 6 · settlements + cities */}
          {settlements.map((s, i) => {
            const v = vertexAt(s.q, s.r, s.vertex);
            return (
              <g key={`stl-${i}`} transform={`translate(${v.x}, ${v.y})`}>
                <Settlement color={s.color} />
              </g>
            );
          })}
          {cities.map((c, i) => {
            const v = vertexAt(c.q, c.r, c.vertex);
            return (
              <g key={`city-${i}`} transform={`translate(${v.x}, ${v.y})`}>
                <City color={c.color} />
              </g>
            );
          })}

          {/* 7 · robber */}
          {robberHex && (() => {
            const { x, y } = hexToPx(robberHex.q, robberHex.r);
            return (
              <g transform={`translate(${x}, ${y + 4})`}>
                <Robber scale={0.85} />
              </g>
            );
          })()}
        </svg>
      </div>

      <div className="absolute bottom-6 right-6 bg-black/40 p-4 rounded-xl text-yellow-50 backdrop-blur border border-white/10 shadow-xl">
        <p className="text-sm opacity-80 mb-1">当前阶段</p>
        <p className="font-bold text-lg">{gameState?.phase || '测试阶段 (Test Phase)'}</p>
        <div className="h-px bg-white/20 my-2"></div>
        <p className="text-sm">{gameState?.message || '等待游戏开始... (Waiting to start...)'}</p>
      </div>
    </div>
  );
}
