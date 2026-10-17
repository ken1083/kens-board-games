// ─────────────────────────────────────────────────────────────────────────
// Catan · interactive board
// ─────────────────────────────────────────────────────────────────────────
// Renders the FULL playable board — sea/wood backdrop, gapped honeycomb tiles,
// docks + port coins, roads/settlements/cities/robber — plus interactive
// hit-target overlays when `buildMode` is active. Self-contained <svg>.
//
// Props:
//   gameState           — { map, ports, settlements, cities, roads, robberHex }
//   buildMode           — null | 'settlement' | 'city' | 'road' | 'road-free'
//                         | 'settlement-setup' | 'road-setup'
//   The two `-setup` modes are driven by the engine during SETUP_ROUND_1 / 2:
//     settlement-setup → ignore the road-connectivity rule (no roads yet)
//     road-setup       → only edges touching gameState.pendingSetupRoad pass
//   currentPlayerColor  — the active player's piece color (only used to tint
//                         the hit-target glow during build mode)
//   onPlaceSettlement   — ({q, r, vertex}) => void
//   onPlaceCity         — ({q, r, vertex}) => void
//   onPlaceRoad         — ({q, r, edge}) => void

import React, { useMemo, useState } from 'react';
import {
    SIZE, HW, HEX_VERTS, hexToPx, vertexAt, edgeAt,
    PLAYER_COLORS, TERRAIN_PALETTE,
} from './theme.js';
import { Settlement, City, Road, Robber } from './Pieces.jsx';
import { ResGlyph, TERRAIN_OF_RESOURCE } from './resources.jsx';
import {
    allLandVertices, allLandEdges, vertexKey,
} from '../../shared/hexGeometry.js';
import {
    canPlaceSettlement, canPlaceCity, canPlaceRoad, canPlaceSetupRoad,
} from '../../shared/placementRules.js';
import { TERRAINS } from '../../shared/constants.js';
import { isLegalRobberTarget } from '../../shared/robberRules.js';
import MapPlacementLayer from './MapPlacementLayer.jsx';

// ─── Constants ───────────────────────────────────────────────────────────

const TILE_GAP = 0.88;   // tile rendered at 88% of its grid cell → wood gap
const ROAD_LEN = SIZE * 0.86;   // rendered road plank length (placed + ghost)

// Terrain icons are inlined below: TerrainTile.jsx renders its own polygon,
// but the gapped layout needs the polygon defined locally so the tile sits
// at TILE_GAP scale of the grid cell. We duplicate the icon set rather than
// reaching into TerrainTile's private map.

const TERRAIN_LIGHT = {
    [TERRAINS.FOREST]: 'oklch(0.65 0.10 145)',
    [TERRAINS.HILLS]: 'oklch(0.80 0.10 50)',
    [TERRAINS.PASTURE]: 'oklch(0.94 0.04 132)',
    [TERRAINS.FIELDS]: 'oklch(0.95 0.05 95)',
    [TERRAINS.MOUNTAINS]: 'oklch(0.82 0.02 250)',
    [TERRAINS.DESERT]: 'oklch(0.96 0.03 80)',
    [TERRAINS.GOLD]: 'oklch(0.97 0.10 95)',
    [TERRAINS.FOG]: 'oklch(0.95 0.01 245)',
};

// ─── Terrain icons (inline; kept here so the gapped layout's exact icon
// translation can differ from the standalone TerrainTile if needed) ──────

function ForestIcon({ ink }) {
    return (
        <g fill={ink}>
            <g transform="translate(-14, 4)">
                <rect x="-1.4" y="8" width="2.8" height="5" rx="0.5" />
                <path d="M 0 -14 L -7 -2 L -3.5 -2 L -8 6 L -2 6 L -5 11 L 5 11 L 2 6 L 8 6 L 3.5 -2 L 7 -2 Z" />
            </g>
            <g>
                <rect x="-1.6" y="11" width="3.2" height="6" rx="0.5" />
                <path d="M 0 -20 L -8 -7 L -4 -7 L -9 1 L -4 1 L -10 9 L -3 9 L -6 14 L 6 14 L 3 9 L 10 9 L 4 1 L 9 1 L 4 -7 L 8 -7 Z" />
            </g>
            <g transform="translate(14, 6)">
                <rect x="-1.4" y="6" width="2.8" height="5" rx="0.5" />
                <path d="M 0 -12 L -6 -2 L -3 -2 L -7 4 L -2 4 L -4 9 L 4 9 L 2 4 L 7 4 L 3 -2 L 6 -2 Z" />
            </g>
        </g>
    );
}
function HillsIcon({ ink }) {
    const B = ({ x, y, w = 9 }) => <rect x={x} y={y} width={w} height="4.5" rx="0.6" fill={ink} />;
    return (
        <g>
            <B x={-15} y={8} /> <B x={-5} y={8} /> <B x={5} y={8} />
            <B x={-10} y={2} /> <B x={0} y={2} />
            <B x={-5} y={-4} />
        </g>
    );
}
function PastureIcon({ ink }) {
    const Sheep = ({ tx }) => (
        <g transform={`translate(${tx}, 0)`}>
            <g fill="#f5efe0" stroke={ink} strokeWidth="1" strokeLinejoin="round">
                <path d="M -10 0 q -3 -1 -3 -4 q 0 -4 4 -4 q 1 -3 5 -3 q 2 -2 5 -1 q 3 -1 5 1 q 4 0 4 4 q 0 3 -3 4 q 0 3 -4 3 l -10 0 z" />
            </g>
            <rect x="-7" y="-0.5" width="2" height="5" fill={ink} />
            <rect x="5" y="-0.5" width="2" height="5" fill={ink} />
            <g transform="translate(9, -3)">
                <ellipse cx="0" cy="0" rx="3.2" ry="2.8" fill={ink} />
                <circle cx="-0.5" cy="-1" r="0.6" fill="#f5efe0" />
            </g>
        </g>
    );
    return <g><Sheep tx={-9} /><Sheep tx={10} /></g>;
}
function FieldsIcon({ ink }) {
    const Stalk = ({ tx, ty, scale = 1, rot = 0 }) => (
        <g transform={`translate(${tx}, ${ty}) rotate(${rot}) scale(${scale})`}>
            <path d="M 0 14 L 0 -14" stroke={ink} strokeWidth="1.2" strokeLinecap="round" />
            <g fill={ink}>
                <ellipse cx="0" cy="-12" rx="1.4" ry="2.5" />
                <ellipse cx="-2.5" cy="-9" rx="1.4" ry="2.5" transform="rotate(-25 -2.5 -9)" />
                <ellipse cx="2.5" cy="-9" rx="1.4" ry="2.5" transform="rotate( 25  2.5 -9)" />
                <ellipse cx="-2.5" cy="-5" rx="1.4" ry="2.5" transform="rotate(-25 -2.5 -5)" />
                <ellipse cx="2.5" cy="-5" rx="1.4" ry="2.5" transform="rotate( 25  2.5 -5)" />
                <ellipse cx="0" cy="-7" rx="1.4" ry="2.5" />
            </g>
        </g>
    );
    return (
        <g>
            <Stalk tx={-9} ty={2} scale={0.95} rot={-8} />
            <Stalk tx={0} ty={0} scale={1.05} rot={0} />
            <Stalk tx={9} ty={2} scale={0.95} rot={8} />
        </g>
    );
}
function MountainsIcon({ ink, light }) {
    return (
        <g>
            <path d="M -8 12 L 0 -16 L 8 12 Z" fill={ink} opacity="0.65" />
            <path d="M -18 14 L -8 -8 L 0 6 L -2 14 Z" fill={ink} />
            <path d="M  18 14 L  8 -4 L 2 6 L  4 14 Z" fill={ink} />
            <path d="M 0 -16 L -3 -10 L 3 -10 Z" fill={light} />
            <path d="M -8 -8 L -10.5 -3 L -5.5 -3 Z" fill={light} />
            <path d="M 8 -4 L 6 0 L 10 0 Z" fill={light} />
        </g>
    );
}
function DesertIcon({ ink }) {
    return (
        <g>
            <g transform="translate(12, -10)">
                <circle r="3.5" fill={ink} opacity="0.85" />
                <g stroke={ink} strokeWidth="1.1" strokeLinecap="round" opacity="0.7">
                    <line x1="0" y1="-6" x2="0" y2="-8" /><line x1="5" y1="0" x2="7" y2="0" />
                    <line x1="-5" y1="0" x2="-7" y2="0" /><line x1="0" y1="5" x2="0" y2="7" />
                    <line x1="3.5" y1="-3.5" x2="5" y2="-5" /><line x1="-3.5" y1="-3.5" x2="-5" y2="-5" />
                    <line x1="3.5" y1="3.5" x2="5" y2="5" /><line x1="-3.5" y1="3.5" x2="-5" y2="5" />
                </g>
            </g>
            <g fill={ink}>
                <rect x="-8" y="-6" width="6" height="20" rx="3" />
                <path d="M -2 -1 q 4 0 4 -4 l 0 -3 q 0 -2 2 -2 q 2 0 2 2 l 0 7 q 0 4 -4 4 l -4 0 z" />
                <path d="M -8 1 q -3 0 -3 -3 l 0 -2 q 0 -2 -2 -2 q -2 0 -2 2 l 0 5 q 0 4 4 4 l 3 0 z" />
            </g>
        </g>
    );
}

// Gold has a number token (6/8) below it, so it draws in the upper icon area
// (the GappedHex wrapper shifts it up by 14). Two glossy bullion bars in 3/4
// view (ref: standard 1000g gold ingots) — bright top face, a metallic
// gradient front face with a central reflection band, and a deep side face.
function GoldIcon() {
    const EDGE = '#6b4a0e';   // dark gold-brown edge for definition on the gold hex
    const DX = 5, DY = -3.2;  // 3/4 depth vector (up-right)

    const Bar = ({ x, y, w, h }) => (
        <g stroke={EDGE} strokeWidth="0.7" strokeLinejoin="round">
            {/* right end face */}
            <path d={`M ${x + w} ${y} L ${x + w} ${y - h} L ${x + w + DX} ${y - h + DY} L ${x + w + DX} ${y + DY} Z`} fill="#b07d10" />
            {/* top face — bright, near-white gold */}
            <path d={`M ${x} ${y - h} L ${x + w} ${y - h} L ${x + w + DX} ${y - h + DY} L ${x + DX} ${y - h + DY} Z`} fill="#fff1bd" />
            {/* top sheen sweep */}
            <path d={`M ${x + 2.5} ${y - h - 1.4} L ${x + w - 4} ${y - h - 1.4}`}
                stroke="#fff" strokeWidth="1.1" opacity="0.6" strokeLinecap="round" />
            {/* long front face — glossy metallic gradient */}
            <path d={`M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y - h} L ${x} ${y - h} Z`} fill="url(#catan-gold-front)" />
            {/* bright reflection band across the front (metal gloss) */}
            <rect x={x + 0.6} y={y - h * 0.62} width={w - 1.2} height={h * 0.16} fill="#fff" opacity="0.30" />
            {/* faint engraving stamp lines (FINE GOLD / 999.9) */}
            <g stroke={EDGE} strokeWidth="0.5" opacity="0.38">
                <line x1={x + 3} y1={y - h + 2} x2={x + w - 3} y2={y - h + 2} />
                <line x1={x + 3} y1={y - 2.2} x2={x + w - 3} y2={y - 2.2} />
            </g>
        </g>
    );

    return (
        <g transform="translate(-2, 0)">
            <defs>
                <linearGradient id="catan-gold-front" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f8d35c" />
                    <stop offset="34%" stopColor="#e2ad22" />
                    <stop offset="52%" stopColor="#f9d152" />
                    <stop offset="72%" stopColor="#d39c1c" />
                    <stop offset="100%" stopColor="#b9850f" />
                </linearGradient>
            </defs>
            <ellipse cx="4" cy="11.5" rx="18" ry="2.6" fill="#000" opacity="0.22" />
            {/* back bar (upper-left), then front bar (lower-right) on top —
                offset so both bars stay clearly distinct */}
            <Bar x={-13} y={1} w={17} h={5.5} />
            <Bar x={-7} y={10} w={22} h={6.5} />
            {/* sparkle glint on the front bar's top */}
            <g transform="translate(9, -5)">
                <path d="M 0 -2.6 L 0.6 -0.5 L 2.6 0 L 0.6 0.5 L 0 2.6 L -0.6 0.5 L -2.6 0 L -0.6 -0.5 Z" fill="#fff" />
            </g>
        </g>
    );
}

// Fog tiles render only the slate hex base here; the drifting/churning mist +
// "?" are drawn as an animated overlay (FogMistOverlay) clipped to the fog-hex
// union, so the expensive feTurbulence is computed once for the whole cluster
// rather than per tile.

const TERRAIN_ICONS = {
    [TERRAINS.FOREST]: ForestIcon,
    [TERRAINS.HILLS]: HillsIcon,
    [TERRAINS.PASTURE]: PastureIcon,
    [TERRAINS.FIELDS]: FieldsIcon,
    [TERRAINS.MOUNTAINS]: MountainsIcon,
    [TERRAINS.DESERT]: DesertIcon,
    [TERRAINS.GOLD]: GoldIcon,
};

// ─── Fog Island · animated drifting-mist overlay ─────────────────────────
// One fractal-noise turbulence layer (morphing slowly = churn) inside a group
// that drifts sideways, clipped to the union of all fog hexes. The rect is
// padded just past the cluster so the (costly) turbulence only covers the
// centre. A faint "?" sits above the mist on each fog hex.
function FogMistOverlay({ fogHexes, reducedMotion }) {
    if (!fogHexes || fogHexes.length === 0) return null;
    const fs = SIZE * TILE_GAP;
    const hexPts = [
        [0, -fs], [Math.sqrt(3) * fs / 2, -fs / 2], [Math.sqrt(3) * fs / 2, fs / 2],
        [0, fs], [-Math.sqrt(3) * fs / 2, fs / 2], [-Math.sqrt(3) * fs / 2, -fs / 2],
    ].map(p => p.join(',')).join(' ');

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const centers = fogHexes.map(h => {
        const c = hexToPx(h.q, h.r);
        minX = Math.min(minX, c.x); maxX = Math.max(maxX, c.x);
        minY = Math.min(minY, c.y); maxY = Math.max(maxY, c.y);
        return c;
    });
    const pad = SIZE + 10;   // ≥ drift amplitude so the rect never reveals an edge
    const rx = minX - pad, ry = minY - pad;
    const rw = (maxX - minX) + pad * 2, rh = (maxY - minY) + pad * 2;

    return (
        <g style={{ pointerEvents: 'none' }}>
            <clipPath id="fog-union-clip" clipPathUnits="userSpaceOnUse">
                {centers.map((c, i) => (
                    <polygon key={i} points={hexPts} transform={`translate(${c.x}, ${c.y})`} />
                ))}
            </clipPath>
            <g clipPath="url(#fog-union-clip)">
                <g>
                    {!reducedMotion && <animateTransform attributeName="transform" type="translate" dur="5s"
                        values="-7 1; 7 -1; -7 1" repeatCount="indefinite" />}
                    <rect x={rx} y={ry} width={rw} height={rh} fill="#fff" filter="url(#fog-fx)" opacity="0.6" />
                </g>
            </g>
        </g>
    );
}

// ─── Inline tile / token / port primitives ───────────────────────────────

function GappedHex({ terrain, opacity = 1, withIcon = true }) {
    const palette = TERRAIN_PALETTE[terrain];
    if (!palette) return null;
    const s = SIZE * TILE_GAP;
    const pts = [
        [0, -s], [Math.sqrt(3) * s / 2, -s / 2], [Math.sqrt(3) * s / 2, s / 2],
        [0, s], [-Math.sqrt(3) * s / 2, s / 2], [-Math.sqrt(3) * s / 2, -s / 2],
    ].map(p => p.join(',')).join(' ');
    const Icon = TERRAIN_ICONS[terrain];
    return (
        <g opacity={opacity}>
            <polygon
                points={pts}
                fill={palette.bg}
                stroke={palette.ink} strokeOpacity="0.5"
                strokeWidth="1.2" strokeLinejoin="round"
            />
            <polygon points={pts} fill="url(#tile-sheen)" opacity="0.5" />
            {withIcon && Icon && (
                <g transform="translate(0, -14)">
                    <Icon ink={palette.ink} light={TERRAIN_LIGHT[terrain]} />
                </g>
            )}
        </g>
    );
}

const DOT_COUNT = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };

function NumberTokenV2({ value }) {
    if (value == null) return null;
    const isRed = value === 6 || value === 8;
    const fg = isRed ? '#b8341d' : '#2b2014';
    const n = DOT_COUNT[value] || 0;
    const dotR = 1.3, gap = 2.4;
    const w = n * (dotR * 2) + (n - 1) * gap;
    const startX = -w / 2 + dotR;
    // Terrain icon sits at y ≈ -14 with extents ≈ ±18 → icon bottom ≈ y=4.
    // Token at translate(0, 24) with r=17 spans (7, 41) → 3 px clearance.
    return (
        <g transform="translate(0, 24)">
            <ellipse cx="0" cy="2.5" rx="17" ry="3.5" fill="#000" opacity="0.18" />
            <circle r="17" fill="#fbf2dc" stroke="#7a6a45" strokeWidth="1.4" />
            <circle r="17" fill="url(#token-sheen)" opacity="0.55" />
            <circle r="14" fill="none" stroke="#7a6a45" strokeWidth="0.7" opacity="0.45" />
            <text y="-1.5" textAnchor="middle" dominantBaseline="middle"
                fontFamily='Georgia, "Times New Roman", serif'
                fontSize="17" fontWeight="700" fill={fg}>
                {value}
            </text>
            <g transform="translate(0, 9.5)">
                {Array.from({ length: n }).map((_, i) => (
                    <circle key={i} cx={startX + i * (dotR * 2 + gap)} cy="0" r={dotR} fill={fg} />
                ))}
            </g>
        </g>
    );
}

function CoinPort({ ratio, resource }) {
    // 2:1 ports take the producing terrain's color so they're identifiable
    // at a glance (forest green for wood, sand for wheat, etc.). 3:1 stays
    // neutral cream so it reads as "generic any-resource".
    const terrainKey = resource ? TERRAIN_OF_RESOURCE[resource] : null;
    const palette = terrainKey ? TERRAIN_PALETTE[terrainKey] : null;
    const fill = palette?.bg ?? '#fbf6e9';
    const stroke = palette?.ink ?? '#2b2014';
    // FOREST bg is dark (L≈0.50); switch the label to cream so "2:1" stays
    // readable. Other terrains are light enough to keep ink-dark text.
    const labelInk = terrainKey === 'FOREST' ? '#fbf6e9' : '#1f1b15';
    return (
        <g>
            <circle r="18" fill="#000" opacity="0.22" transform="translate(1, 2)" />
            <circle r="18" fill={fill} stroke={stroke} strokeWidth="2.4" />
            <circle r="14.5" fill="none" stroke={stroke} strokeWidth="0.6" opacity="0.55" />
            {resource ? (
                <>
                    <text y="-3" textAnchor="middle" dominantBaseline="middle"
                        fontFamily='"Helvetica Neue", Helvetica, Arial, sans-serif'
                        fontSize="11" fontWeight="800" fill={labelInk} letterSpacing="0.3">
                        {ratio}
                    </text>
                    <g transform="translate(0, 7)">
                        <ResGlyph resource={resource} size={0.9} />
                    </g>
                </>
            ) : (
                <text y="1" textAnchor="middle" dominantBaseline="middle"
                    fontFamily='"Helvetica Neue", Helvetica, Arial, sans-serif'
                    fontSize="14" fontWeight="800" fill="#1f1b15" letterSpacing="0.5">
                    {ratio}
                </text>
            )}
        </g>
    );
}

// ─── Port positioning helpers (sea-side, with dock plank) ───────────────

function portBadgePos({ q, r, edge }) {
    // Vector from sea-hex center toward the *inward* (coast-side) edge mid-
    // point. Positive multiplier → closer to land; negative → offshore.
    // We sit offshore so the badge reads as a buoy out in the water and the
    // wooden planks have visible length anchoring it to the two coast
    // vertices.
    const PORT_OFFSET = 0.25;
    const center = hexToPx(q, r);
    const a = HEX_VERTS[edge], b = HEX_VERTS[(edge + 1) % 6];
    return {
        x: center.x + (a[0] + b[0]) / 2 * PORT_OFFSET,
        y: center.y + (a[1] + b[1]) / 2 * PORT_OFFSET,
    };
}

function portMooring({ q, r, edge }) {
    return [vertexAt(q, r, edge), vertexAt(q, r, (edge + 1) % 6)];
}

// ─── Main component ─────────────────────────────────────────────────────

export default function InteractiveBoard({
    gameState,
    buildMode = null,
    currentPlayerColor = 'red',
    onPlaceSettlement,
    onPlaceCity,
    onPlaceRoad,
    currentPlayerId,
    svgRef,
    canMoveRobber = false,
    onMoveRobber,
    errorMsg,
    onClearError,
    reducedMotion = false,
}) {
    const map = gameState?.map || [];
    const ports = gameState?.ports || [];
    const settlements = gameState?.settlements || [];
    const cities = gameState?.cities || [];
    const roads = gameState?.roads || [];
    const robberHex = gameState?.robberHex
        || map.find(h => h.terrain === TERRAINS.DESERT)
        || null;
    const fogHexes = map.filter(h => h.terrain === TERRAINS.FOG);

    // viewBox bounds — the ACTUAL bounding box of the map + port extents, so any
    // layout fits snugly AND centered regardless of where its coords sit. Classic
    // / Fog Island are centered on (0,0); Malaysia's coords are all positive, so
    // we can't assume a symmetric box around the origin. The 28 px pad gives room
    // for port badges and the cast-shadow of pieces.
    const bounds = useMemo(() => {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        const probe = (q, r) => {
            const c = hexToPx(q, r);
            for (const v of HEX_VERTS) {
                const x = c.x + v[0], y = c.y + v[1];
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
        };
        for (const h of map) probe(h.q, h.r);
        for (const p of ports) probe(p.q, p.r);
        const PAD = 40;   // room for port badges + build-mode placement highlights
        // Fall back to classic-ish bounds when map/ports are empty (e.g. the very
        // first render before initialGameState resolves).
        if (!Number.isFinite(minX)) {
            return { x: -HW * 3.25, y: -SIZE * 5.15, w: HW * 6.5, h: SIZE * 10.3 };
        }
        return { x: minX - PAD, y: minY - PAD, w: (maxX - minX) + PAD * 2, h: (maxY - minY) + PAD * 2 };
    }, [map, ports]);

    // For placement-rule lookups, build a normalized state slice.
    // Includes `map` so Fog Island's fog-adjacency restrictions in
    // placementRules.js trigger client-side too (and the build-mode highlight
    // skips fog-adjacent vertices/edges). `phase` is included so the setup
    // wasFog rule (settlements around originally-fog tiles stay blocked even
    // after reveal) fires for the highlight-legal-spots pass.
    const placementState = { settlements, cities, roads, map, phase: gameState?.phase };

    const pendingSetupRoad = gameState?.pendingSetupRoad ?? null;

    const validVertices = useMemo(() => {
        if (buildMode === 'settlement') {
            // Main-phase settlement: distance rule + must touch own road.
            return allLandVertices(map).filter(v =>
                canPlaceSettlement(placementState, currentPlayerColor, v.q, v.r, v.vertex)
            );
        }
        if (buildMode === 'settlement-setup') {
            // Setup placement: same distance rule, but ignore the road-must-touch rule
            // (roads come AFTER the settlement in the setup turn order).
            return allLandVertices(map).filter(v =>
                canPlaceSettlement(placementState, currentPlayerColor, v.q, v.r, v.vertex, {
                    ignoreRoadRule: true,
                })
            );
        }
        if (buildMode === 'city') {
            return allLandVertices(map).filter(v =>
                canPlaceCity(placementState, currentPlayerColor, v.q, v.r, v.vertex)
            );
        }
        return [];
    }, [buildMode, currentPlayerColor, map, settlements, cities, roads, gameState?.phase]);

    const validEdges = useMemo(() => {
        if (buildMode === 'road' || buildMode === 'road-free') {
            return allLandEdges(map).filter(e =>
                canPlaceRoad(placementState, currentPlayerColor, e.q, e.r, e.edge)
            );
        }
        if (buildMode === 'road-setup' && pendingSetupRoad) {
            return allLandEdges(map).filter(e =>
                canPlaceSetupRoad(placementState, currentPlayerColor, e.q, e.r, e.edge, pendingSetupRoad)
            );
        }
        return [];
    }, [buildMode, currentPlayerColor, map, settlements, cities, roads, pendingSetupRoad]);

    // In city build-mode the upgrade targets ARE the player's own settlements,
    // so the ghost City renders on the exact vertex of the placed Settlement and
    // the two pieces smear together (the city upgrades FROM the settlement). Hide
    // the underlying settlement at each upgrade-target vertex so the city ghost
    // reads cleanly on an empty spot.
    const cityUpgradeKeys = useMemo(() => {
        if (buildMode !== 'city') return null;
        return new Set(validVertices.map(v => v.key));
    }, [buildMode, validVertices]);

    // Build/setup mode draws placement highlights (haloed vertex/edge frames)
    // that extend beyond the tiles, so widen the viewBox a touch to keep the
    // outermost tiles + their frames from clipping. (The old code zoomed IN
    // here, which clipped once the viewBox became a tight bounding box.)
    const margin = buildMode ? 1.06 : 1;
    const cx = bounds.x + bounds.w / 2;
    const cy = bounds.y + bounds.h / 2;
    const vbW = bounds.w * margin;
    const vbH = bounds.h * margin;
    const vbX = cx - vbW / 2;
    const vbY = cy - vbH / 2;
    const tintFill = (PLAYER_COLORS[currentPlayerColor] || PLAYER_COLORS.red).fill;

    // Which placement hit-target the pointer is currently over. Keyed
    // "v-<vertexKey>" / "e-<edgeKey>" so vertices and edges never collide.
    const [hoverKey, setHoverKey] = useState(null);
    const clearHover = (id) => setHoverKey(curr => (curr === id ? null : curr));
    const targets = validVertices.map(v => ({ ...v, ...vertexAt(v.q, v.r, v.vertex), id: `v-${v.key}`,
        kind: buildMode === 'city' ? 'city' : 'settlement', label: buildMode === 'city' ? '城市位置' : '村庄位置',
    })).concat(validEdges.map(e => ({ ...e, ...edgeAt(e.q, e.r, e.edge), id: `e-${e.key}`, kind: 'road', label: '道路位置' })));
    if (canMoveRobber) targets.push(...map.filter(hex => isLegalRobberTarget(gameState, currentPlayerId, hex.q, hex.r))
        .map(hex => ({ ...hex, ...hexToPx(hex.q, hex.r), id: `h-${hex.q}-${hex.r}`, kind: 'robber', label: '强盗落点' })));
    const confirmTarget = target => {
        const { q, r, vertex, edge } = target;
        if (target.kind === 'robber') onMoveRobber?.({ q, r });
        else if (target.kind === 'road') onPlaceRoad?.({ q, r, edge });
        else if (target.kind === 'city') onPlaceCity?.({ q, r, vertex });
        else onPlaceSettlement?.({ q, r, vertex });
    };

    return (
        <svg
            className="catan-map-svg"
            viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
            preserveAspectRatio="xMidYMid meet"
            style={{
                width: '100%', height: '100%', display: 'block',
                transition: 'all 0.4s ease',
                // SVG itself is fully transparent — the parent canvas grid
                // owns the sea gradient. This avoids any "seam" between
                // viewBox content, letterbox bands, the intel rail, and
                // the bottom dock (they all share one bg).
                background: 'transparent',
            }}
        >
            <defs>
                <linearGradient id="tile-sheen" x1="0" y1="-1" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fff" stopOpacity="0.35" />
                    <stop offset="40%" stopColor="#fff" stopOpacity="0" />
                    <stop offset="100%" stopColor="#000" stopOpacity="0.10" />
                </linearGradient>
                <radialGradient id="token-sheen" cx="0.35" cy="0.3" r="0.7">
                    <stop offset="0%" stopColor="#fff" stopOpacity="0.6" />
                    <stop offset="100%" stopColor="#fff" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="wood-bg" cx="0.5" cy="0.45" r="0.65">
                    {/* Lightened wood — recedes behind the player pieces. */}
                    <stop offset="0%" stopColor="oklch(0.90 0.05 70)" />
                    <stop offset="60%" stopColor="oklch(0.80 0.05 60)" />
                    <stop offset="100%" stopColor="oklch(0.68 0.05 55)" />
                </radialGradient>
                <pattern id="wood-grain" patternUnits="userSpaceOnUse" width="240" height="14">
                    <rect width="240" height="14" fill="transparent" />
                    <path d="M 0 7  q 60 -3 120 0 t 120 0" stroke="oklch(0.55 0.04 50)" strokeWidth="0.5" fill="none" opacity="0.30" />
                    <path d="M 0 3  q 80 -2 160 0 t 80  0" stroke="oklch(0.55 0.04 50)" strokeWidth="0.4" fill="none" opacity="0.20" />
                    <path d="M 0 11 q 50 -2 100 0 t 140 0" stroke="oklch(0.55 0.04 50)" strokeWidth="0.4" fill="none" opacity="0.20" />
                </pattern>
                <filter id="island-shadow" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="6" stdDeviation="6" floodOpacity="0.35" />
                </filter>
                {/* Soft drop-shadow that lifts settlements/cities off the board
                    so they read against a same-coloured road end while keeping
                    their 3D look. Applied to placed pieces via the
                    Settlement/City `raised` prop. */}
                <filter id="piece-lift" x="-50%" y="-60%" width="200%" height="220%">
                    <feDropShadow dx="0" dy="0.4" stdDeviation="1.8" floodColor="#1c140a" floodOpacity="0.55" />
                </filter>
                {/* Fog Island drifting mist: fractal-noise turbulence whose
                    baseFrequency morphs slowly (churn), mapped to soft white
                    mist (white colour, alpha from the noise). Applied to the
                    FogMistOverlay rect, which is clipped to the fog-hex union. */}
                <filter id="fog-fx" x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
                    <feTurbulence type="fractalNoise" baseFrequency="0.018 0.026" numOctaves="5"
                        seed="7" stitchTiles="stitch" result="noise">
                        {!reducedMotion && <animate attributeName="baseFrequency" dur="200s"
                            values="0.016 0.024; 0.022 0.031; 0.016 0.024" repeatCount="indefinite" />}
                    </feTurbulence>
                    <feColorMatrix in="noise" type="matrix"
                        values="0 0 0 0 1
                                0 0 0 0 1
                                0 0 0 0 1
                                0 0 0 1.1 -0.28" />
                </filter>
            </defs>

            {/* No sea backdrop inside the SVG — the parent canvas grid owns
                the gradient (see Board.jsx). SVG stays transparent so the
                whole HUD (intel rail / board / bank / dock) sits on one
                unbroken background. */}

            {/* ViewBox boundary — dashed outline at the viewBox edge so you
                can see exactly where the content area clips. */}
            {/* <rect x={vbX} y={vbY} width={vbW} height={vbH}
                fill="none" stroke="rgba(255,255,255,0.20)" strokeWidth={3}
                strokeDasharray="12 8" pointerEvents="none" /> */}

            {/* wood plank under the island */}
            <g filter="url(#island-shadow)">
                {map.map(h => {
                    const { x, y } = hexToPx(h.q, h.r);
                    const s = SIZE;
                    const pts = [
                        [0, -s], [Math.sqrt(3) * s / 2, -s / 2], [Math.sqrt(3) * s / 2, s / 2],
                        [0, s], [-Math.sqrt(3) * s / 2, s / 2], [-Math.sqrt(3) * s / 2, -s / 2],
                    ].map(p => [p[0] + x, p[1] + y].join(',')).join(' ');
                    return (
                        <polygon
                            key={`wood-${h.q}-${h.r}`}
                            points={pts}
                            fill="url(#wood-bg)"
                            stroke="oklch(0.58 0.04 50)" strokeWidth="2.4" strokeLinejoin="round"
                        />
                    );
                })}
            </g>
            <g style={{ pointerEvents: 'none' }}>
                {map.map(h => {
                    const { x, y } = hexToPx(h.q, h.r);
                    const s = SIZE;
                    const pts = [
                        [0, -s], [Math.sqrt(3) * s / 2, -s / 2], [Math.sqrt(3) * s / 2, s / 2],
                        [0, s], [-Math.sqrt(3) * s / 2, s / 2], [-Math.sqrt(3) * s / 2, -s / 2],
                    ].map(p => [p[0] + x, p[1] + y].join(',')).join(' ');
                    return (
                        <polygon
                            key={`grain-${h.q}-${h.r}`}
                            points={pts}
                            fill="url(#wood-grain)" opacity="0.55"
                        />
                    );
                })}
            </g>

            {/* port docks — two wooden planks running from each settlement vertex to the offshore coin */}
            {ports.flatMap((p, i) => {
                const badge = portBadgePos(p);
                const [v1, v2] = portMooring(p);
                return [v1, v2].map((v, k) => {
                    const ang = Math.atan2(v.y - badge.y, v.x - badge.x) * 180 / Math.PI;
                    const dist = Math.hypot(v.x - badge.x, v.y - badge.y);
                    const tick1 = dist * 0.4;
                    const tick2 = dist * 0.7;
                    return (
                        <g
                            key={`dock-${i}-${k}`}
                            transform={`translate(${badge.x}, ${badge.y}) rotate(${ang})`}
                        >
                            {/* drop shadow */}
                            <rect x="0" y="-3.5" width={dist} height="7" fill="#000" opacity="0.18" transform="translate(0, 2)" />
                            {/* plank */}
                            <rect x="0" y="-3" width={dist} height="6" fill="#6e4a22" stroke="#2a1808" strokeWidth="1.2" />
                            {/* cross grain */}
                            <line x1={tick1} y1="-3" x2={tick1} y2="3" stroke="#2a1808" strokeWidth="0.8" opacity="0.7" />
                            <line x1={tick2} y1="-3" x2={tick2} y2="3" stroke="#2a1808" strokeWidth="0.8" opacity="0.7" />
                            {/* top highlight */}
                            <rect x="0" y="-3" width={dist} height="1.4" fill="#fff" opacity="0.14" />
                        </g>
                    );
                });
            })}

            {/* land hexes + number tokens */}
            {map.map(h => {
                const { x, y } = hexToPx(h.q, h.r);
                return (
                    <g key={`land-${h.q}-${h.r}`} transform={`translate(${x}, ${y})`}>
                        <GappedHex terrain={h.terrain} opacity={buildMode ? 0.85 : 1} />
                        <NumberTokenV2 value={h.number} />
                    </g>
                );
            })}

            {/* Fog Island · animated drifting mist over the covered tiles */}
            <FogMistOverlay fogHexes={fogHexes} reducedMotion={reducedMotion} />

            {/* port coins */}
            {ports.map((p, i) => {
                const { x, y } = portBadgePos(p);
                return (
                    <g key={`coin-${i}`} transform={`translate(${x}, ${y})`}>
                        <CoinPort ratio={p.ratio} resource={p.resource} />
                    </g>
                );
            })}

            {/* roads */}
            {roads.map((rd, i) => {
                const e = edgeAt(rd.q, rd.r, rd.edge);
                return (
                    <g key={`road-${i}`} transform={`translate(${e.x}, ${e.y})`}>
                        <Road color={rd.color} rotation={e.angle} length={ROAD_LEN} />
                    </g>
                );
            })}

            {/* settlements */}
            {settlements.map((s, i) => {
                // In city build-mode, hide the settlement the player is about to
                // upgrade so the city ghost isn't muddled by the house beneath it.
                if (cityUpgradeKeys?.has(vertexKey(s.q, s.r, s.vertex))) return null;
                const v = vertexAt(s.q, s.r, s.vertex);
                return (
                    <g key={`stl-${i}`} transform={`translate(${v.x}, ${v.y})`}>
                        <Settlement color={s.color} scale={1.25} raised />
                    </g>
                );
            })}

            {/* cities */}
            {cities.map((c, i) => {
                const v = vertexAt(c.q, c.r, c.vertex);
                return (
                    <g key={`city-${i}`} transform={`translate(${v.x}, ${v.y})`}>
                        <City color={c.color} scale={1.25} raised />
                    </g>
                );
            })}

            {/* robber */}
            {robberHex && (() => {
                const { x, y } = hexToPx(robberHex.q, robberHex.r);
                return (
                    <g data-catan-robber transform={`translate(${x}, ${y + 4})`}>
                        <Robber scale={0.95} />
                    </g>
                );
            })()}

            {/* ── Build-mode hit targets ─────────────────────────────────── */}
            {(buildMode === 'settlement' || buildMode === 'settlement-setup' || buildMode === 'city') && (
                <g>
                    {validVertices.map(v => {
                        const pos = vertexAt(v.q, v.r, v.vertex);
                        // Ghost the piece the player will actually place, so a
                        // city upgrade looks different from a fresh settlement.
                        const GhostPiece = buildMode === 'city' ? City : Settlement;
                        const id = `v-${v.key}`;
                        const isHover = hoverKey === id;
                        return (
                            <g
                                key={`hit-v-${v.key}`}
                                transform={`translate(${pos.x}, ${pos.y})`}
                                style={{ cursor: 'pointer' }}
                                pointerEvents="none"
                                onMouseEnter={() => setHoverKey(id)}
                                onMouseLeave={() => clearHover(id)}
                            >
                                {/* generous transparent hit area */}
                                <circle r="15" fill="transparent" />
                                {/* halo — gently pulses while idle; steadies + brightens on hover */}
                                <circle r="13" fill={tintFill} opacity={isHover ? 0.45 : 0.16}>
                                    {!isHover && !reducedMotion && (
                                        <>
                                            <animate attributeName="r" values="11;15;11" dur="1.6s" repeatCount="indefinite" />
                                            <animate attributeName="opacity" values="0.16;0.34;0.16" dur="1.6s" repeatCount="indefinite" />
                                        </>
                                    )}
                                </circle>
                                {/* ghost piece preview in the player's color */}
                                <g opacity={isHover ? 0.96 : 0.5}>
                                    <GhostPiece color={currentPlayerColor} scale={isHover ? 1.35 : 1.25} />
                                </g>
                                {/* "selected" ring on hover */}
                                {isHover && <circle r="15" fill="none" stroke="#fff" strokeWidth="2" />}
                            </g>
                        );
                    })}
                </g>
            )}
            {(buildMode === 'road' || buildMode === 'road-free' || buildMode === 'road-setup') && (
                <g>
                    {validEdges.map(e => {
                        const ep = edgeAt(e.q, e.r, e.edge);
                        const id = `e-${e.key}`;
                        const isHover = hoverKey === id;
                        return (
                            <g
                                key={`hit-e-${e.key}`}
                                transform={`translate(${ep.x}, ${ep.y}) rotate(${ep.angle})`}
                                style={{ cursor: 'pointer' }}
                                pointerEvents="none"
                                onMouseEnter={() => setHoverKey(id)}
                                onMouseLeave={() => clearHover(id)}
                            >
                                {/* generous transparent hit area */}
                                <rect x={-(ROAD_LEN + 8) / 2} y="-8" width={ROAD_LEN + 8} height="16" fill="transparent" />
                                {/* halo — gently pulses while idle; steadies + brightens on hover */}
                                <rect x={-(ROAD_LEN + 4) / 2} y="-6" width={ROAD_LEN + 4} height="12" rx="3" fill={tintFill} opacity={isHover ? 0.45 : 0.18}>
                                    {!isHover && !reducedMotion && (
                                        <animate attributeName="opacity" values="0.18;0.45;0.18" dur="1.4s" repeatCount="indefinite" />
                                    )}
                                </rect>
                                {/* ghost road preview (parent g already rotated → rotation=0) */}
                                <g opacity={isHover ? 0.96 : 0.5}>
                                    <Road color={currentPlayerColor} scale={isHover ? 1 : 0.9} rotation={0} length={ROAD_LEN} />
                                </g>
                                {/* "selected" outline on hover */}
                                {isHover && (
                                    <rect x={-(ROAD_LEN + 2) / 2} y="-5" width={ROAD_LEN + 2} height="10" rx="2.5" fill="none" stroke="#fff" strokeWidth="1.6" />
                                )}
                            </g>
                        );
                    })}
                </g>
            )}
            <MapPlacementLayer key={buildMode || (canMoveRobber ? 'robber' : 'idle')}
                targets={targets} gameState={gameState} currentPlayerId={currentPlayerId}
                svgRef={svgRef} onConfirm={confirmTarget} errorMsg={errorMsg}
                onClearError={onClearError} onHover={setHoverKey} />
        </svg>
    );
}
