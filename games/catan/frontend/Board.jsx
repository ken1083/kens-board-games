// ─────────────────────────────────────────────────────────────────────────
// Catan · top-level Board (composition root)
// ─────────────────────────────────────────────────────────────────────────
// Platform contract (per platform/web/src/pages/Game.jsx):
//   props: { gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }
// This component then:
//   - reads roomId from URL params,
//   - reads playerId from useIdentity(),
//   - subscribes to live state via useGameState(...),
//   - sends actions via socket.emit('GAME_ACTION', { type, payload }).
//
// While the backend engine is still a stub, a MOCK overlay is applied so the
// HUD renders meaningfully. As soon as `gameState.players[*].resources` has
// real keys, the mock falls away.

import React, { useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { socket } from '@services/socket';
import { useIdentity } from '@hooks/useIdentity';
import { useGameState } from '@hooks/useGameState';

import { PLAYER_COLOR_ORDER } from './components/theme.js';
import InteractiveBoard from './components/InteractiveBoard.jsx';
import IntelRail from './components/hud/IntelRail.jsx';
import TurnBanner from './components/hud/TurnBanner.jsx';
import BottomDock from './components/hud/BottomDock.jsx';
import BuildMenu from './components/hud/BuildMenu.jsx';
import DiscardModal from './components/hud/DiscardModal.jsx';
import StealPicker from './components/hud/StealPicker.jsx';
import TradeModal from './components/hud/TradeModal.jsx';
import ResourcePickerModal from './components/hud/ResourcePickerModal.jsx';
import RobberDragLayer from './components/RobberDragLayer.jsx';
import { TERRAINS, PHASES, DEV_CARDS, ACTIONS } from '../shared/constants.js';

// ─── Default fallback map / ports ───────────────────────────────────────

const DEFAULT_MAP = [
    { q: 0,  r: -2, terrain: TERRAINS.MOUNTAINS, number: 10 },
    { q: 1,  r: -2, terrain: TERRAINS.PASTURE,   number: 2 },
    { q: 2,  r: -2, terrain: TERRAINS.FOREST,    number: 9 },
    { q: -1, r: -1, terrain: TERRAINS.FIELDS,    number: 12 },
    { q: 0,  r: -1, terrain: TERRAINS.HILLS,     number: 6 },
    { q: 1,  r: -1, terrain: TERRAINS.PASTURE,   number: 4 },
    { q: 2,  r: -1, terrain: TERRAINS.MOUNTAINS, number: 10 },
    { q: -2, r:  0, terrain: TERRAINS.FIELDS,    number: 9 },
    { q: -1, r:  0, terrain: TERRAINS.FOREST,    number: 11 },
    { q: 0,  r:  0, terrain: TERRAINS.DESERT,    number: null },
    { q: 1,  r:  0, terrain: TERRAINS.FOREST,    number: 3 },
    { q: 2,  r:  0, terrain: TERRAINS.HILLS,     number: 8 },
    { q: -2, r:  1, terrain: TERRAINS.FOREST,    number: 8 },
    { q: -1, r:  1, terrain: TERRAINS.MOUNTAINS, number: 3 },
    { q: 0,  r:  1, terrain: TERRAINS.FIELDS,    number: 4 },
    { q: 1,  r:  1, terrain: TERRAINS.PASTURE,   number: 5 },
    { q: -2, r:  2, terrain: TERRAINS.HILLS,     number: 5 },
    { q: -1, r:  2, terrain: TERRAINS.FIELDS,    number: 6 },
    { q: 0,  r:  2, terrain: TERRAINS.PASTURE,   number: 11 },
];

const DEFAULT_PORTS = [
    { q: 1,  r: -3, edge: 2, ratio: '3:1', resource: null },
    { q: 3,  r: -3, edge: 3, ratio: '2:1', resource: 'WHEAT' },
    { q: 3,  r: -1, edge: 4, ratio: '3:1', resource: null },
    { q: 3,  r:  0, edge: 4, ratio: '2:1', resource: 'ORE' },
    { q: 2,  r:  1, edge: 4, ratio: '3:1', resource: null },
    { q: 1,  r:  2, edge: 4, ratio: '2:1', resource: 'SHEEP' },
    { q: -1, r:  3, edge: 5, ratio: '2:1', resource: 'WOOD' },
    { q: -3, r:  2, edge: 0, ratio: '2:1', resource: 'BRICK' },
    { q: -3, r:  0, edge: 1, ratio: '3:1', resource: null },
];

// ─── Mock overlay ───────────────────────────────────────────────────────
// Drops away as soon as the engine populates `players[*].resources.WOOD`
// (i.e. once the backend's setup/main loop actually deals resources).

function hasRealResources(state) {
    if (!state?.players) return false;
    return state.players.some(p => p?.resources && Object.keys(p.resources).length > 0);
}

function buildMockGameState(realState, roomPlayers, playerId) {
    if (hasRealResources(realState)) return realState;

    // Build a player list from whatever we have. Prefer engine's players (so
    // ids line up for sendAction), fall back to room players for names.
    const seedPlayers = realState?.players?.length
        ? realState.players
        : (roomPlayers || []).map(rp => ({ id: rp.playerId, name: rp.name }));

    const seats = seedPlayers.slice(0, 4);
    while (seats.length < 4) {
        seats.push({ id: `mock-${seats.length}`, name: `玩家${seats.length + 1}` });
    }
    const players = seats.map((seat, i) => ({
        ...seat,
        color: PLAYER_COLOR_ORDER[i],
        resources: { WOOD: 3, BRICK: 2, SHEEP: 1, WHEAT: 4, ORE: 1 },
        devCards: i === 0
            ? [{ kind: DEV_CARDS.KNIGHT }, { kind: DEV_CARDS.YEAR_OF_PLENTY }]
            : [],
        knightsPlayed: i === 1 ? 2 : 0,
    }));

    const mockSettlements = [
        { q: 0,  r: -1, vertex: 4, color: 'blue'   },
        { q: -1, r:  1, vertex: 0, color: 'purple' },
        { q: 1,  r:  1, vertex: 2, color: 'orange' },
        { q: 0,  r: -2, vertex: 5, color: 'red'    },
    ];
    const mockCities = [
        { q: 1,  r: -1, vertex: 1, color: 'red'  },
        { q: -1, r:  0, vertex: 4, color: 'blue' },
    ];
    const mockRoads = [
        { q: 0,  r: -1, edge: 4, color: 'blue'   },
        { q: 0,  r: -1, edge: 3, color: 'blue'   },
        { q: -1, r:  0, edge: 4, color: 'blue'   },
        { q: 1,  r: -1, edge: 1, color: 'red'    },
        { q: 1,  r: -1, edge: 0, color: 'red'    },
        { q: 0,  r: -2, edge: 4, color: 'red'    },
        { q: -1, r:  1, edge: 0, color: 'purple' },
        { q: -1, r:  1, edge: 1, color: 'purple' },
        { q: 1,  r:  1, edge: 2, color: 'orange' },
        { q: 1,  r:  1, edge: 3, color: 'orange' },
    ];

    return {
        ...(realState || {}),
        phase:              realState?.phase || PHASES.MAIN_PHASE,
        currentPlayerIndex: realState?.currentPlayerIndex ?? 0,
        message:            realState?.message || '示范界面 — 后端尚未接入',
        map:                realState?.map      || DEFAULT_MAP,
        ports:              realState?.ports    || DEFAULT_PORTS,
        settlements:        mockSettlements,
        cities:             mockCities,
        roads:              mockRoads,
        robberHex:          realState?.robberHex || { q: 0, r: 0 },
        players,
        diceRoll:           realState?.diceRoll || { d1: 4, d2: 5, total: 9, rolling: false },
        devDeckRemaining:   realState?.devDeckRemaining ?? 22,
        bankRates: Object.fromEntries(players.map(p => [
            p.id,
            { WOOD: 4, BRICK: 4, SHEEP: 4, WHEAT: 4, ORE: 4 },
        ])),
    };
}

// ─────────────────────────────────────────────────────────────────────────

export default function Board({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
    const { roomId } = useParams();
    const currentPlayerId = useIdentity();

    const { gameState, errorMsg } = useGameState({
        roomId,
        gameId: gameDef.id,
        initialGameState,
        onBackToLobby,
        onBackToRoom,
    });

    // Generic action dispatcher matching the existing platform protocol.
    const sendAction = (type, payload = {}) => {
        socket.emit('GAME_ACTION', { type, payload });
    };

    const mergedState = buildMockGameState(
        gameState,
        initialRoomData?.players,
        currentPlayerId,
    );
    const boardWrapperRef = useRef(null);

    // ── Local UI state (not part of authoritative gameState) ──
    const [buildMode, setBuildMode] = useState(null);
    const [buildMenuOpen, setBuildMenuOpen] = useState(false);
    const [tradeOpen, setTradeOpen] = useState(false);
    const [devPrompt, setDevPrompt] = useState(null);

    const handlePlaceSettlement = ({ q, r, vertex }) => {
        sendAction(ACTIONS.BUILD_SETTLEMENT, { q, r, vertex });
        setBuildMode(null);
    };
    const handlePlaceCity = ({ q, r, vertex }) => {
        sendAction(ACTIONS.BUILD_CITY, { q, r, vertex });
        setBuildMode(null);
    };
    const handlePlaceRoad = ({ q, r, edge }) => {
        sendAction(ACTIONS.BUILD_ROAD, { q, r, edge });
        setBuildMode(null);
    };

    const handlePlayDevCard = (card, index) => {
        if (card.kind === DEV_CARDS.YEAR_OF_PLENTY || card.kind === DEV_CARDS.MONOPOLY) {
            setDevPrompt({ kind: card.kind, index });
            return;
        }
        sendAction(ACTIONS.PLAY_DEV_CARD, { kind: card.kind, index });
    };

    const handleResourcePick = (picks) => {
        if (!devPrompt) return;
        const payload = devPrompt.kind === DEV_CARDS.YEAR_OF_PLENTY
            ? { kind: devPrompt.kind, index: devPrompt.index, resources: picks }
            : { kind: devPrompt.kind, index: devPrompt.index, resource: picks[0] };
        sendAction(ACTIONS.PLAY_DEV_CARD, payload);
        setDevPrompt(null);
    };

    const youPlayer = mergedState.players?.find(p => p.id === currentPlayerId)
        || mergedState.players?.[0];
    const currentPlayerColor = youPlayer?.color || 'red';

    return (
        <div
            style={{
                position: 'relative',
                width: '100%',
                minHeight: '100dvh',
                background: 'radial-gradient(circle at 50% 40%, oklch(0.62 0.10 230) 0%, oklch(0.32 0.13 245) 85%)',
                overflow: 'hidden',
                fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
            }}
            onClick={() => { if (buildMenuOpen) setBuildMenuOpen(false); }}
        >
            {/* Back-to-lobby chip */}
            <button
                type="button"
                onClick={onBackToLobby}
                style={{
                    position: 'absolute', top: 16, right: 16, zIndex: 6,
                    padding: '6px 14px',
                    background: 'rgba(0,0,0,0.5)',
                    border: '1px solid rgba(255,255,255,0.2)',
                    borderRadius: 20,
                    color: '#fff', fontSize: 12, fontWeight: 600,
                    letterSpacing: 0.5,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    backdropFilter: 'blur(8px)',
                }}
            >
                ← 返回大厅
            </button>

            {/* Error banner */}
            {errorMsg && (
                <div style={{
                    position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)',
                    zIndex: 7,
                    padding: '8px 14px',
                    background: 'oklch(0.50 0.20 25)', color: '#fff',
                    borderRadius: 20, fontSize: 12, fontWeight: 600,
                    boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
                }}>
                    {errorMsg}
                </div>
            )}

            {/* Left intel rail */}
            <IntelRail
                gameState={mergedState}
                currentPlayerId={currentPlayerId}
            />

            {/* Top turn banner */}
            <TurnBanner gameState={mergedState} />

            {/* Board canvas */}
            <div
                ref={boardWrapperRef}
                style={{
                    position: 'absolute',
                    top: 0, bottom: 220,
                    left: 312, right: 16,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    padding: '60px 0 0',
                }}
            >
                <div style={{
                    width:  'min(calc(100vw - 340px), calc(100vh - 240px))',
                    height: 'min(calc(100vw - 340px), calc(100vh - 240px))',
                    maxWidth: '92%', maxHeight: '92%',
                }}>
                    <InteractiveBoard
                        gameState={mergedState}
                        buildMode={buildMode}
                        currentPlayerColor={currentPlayerColor}
                        onPlaceSettlement={handlePlaceSettlement}
                        onPlaceCity={handlePlaceCity}
                        onPlaceRoad={handlePlaceRoad}
                    />
                </div>
            </div>

            {/* Build-mode cancel banner */}
            {buildMode && (
                <div style={{
                    position: 'absolute', top: 110, left: '50%', transform: 'translateX(-50%)',
                    padding: '8px 14px',
                    background: '#1f1b15', color: '#fbf6e9',
                    borderRadius: 24, fontSize: 12, fontWeight: 700, letterSpacing: 0.6,
                    textTransform: 'uppercase', zIndex: 6,
                    boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
                }}>
                    放置 {buildMode === 'road-free' ? '道路（免费）' : buildMode} —
                    <button
                        type="button"
                        onClick={() => setBuildMode(null)}
                        style={{
                            marginLeft: 10,
                            background: 'transparent', color: '#fbf6e9',
                            border: '1px solid rgba(255,255,255,0.4)',
                            borderRadius: 12, padding: '2px 8px',
                            fontSize: 10, fontWeight: 700, cursor: 'pointer',
                            fontFamily: 'inherit', letterSpacing: 0.5,
                        }}
                    >取消</button>
                </div>
            )}

            <RobberDragLayer
                gameState={mergedState}
                currentPlayerId={currentPlayerId}
                sendAction={sendAction}
                svgRef={boardWrapperRef}
            />

            <BottomDock
                gameState={mergedState}
                currentPlayerId={currentPlayerId}
                sendAction={sendAction}
                onOpenBuildMenu={(e) => { e?.stopPropagation?.(); setBuildMenuOpen(true); }}
                onOpenTrade={() => setTradeOpen(true)}
                onPlayDevCard={handlePlayDevCard}
            />

            {buildMenuOpen && youPlayer && (
                <BuildMenu
                    player={youPlayer}
                    onPickBuildMode={setBuildMode}
                    sendAction={sendAction}
                    onClose={() => setBuildMenuOpen(false)}
                />
            )}

            {tradeOpen && (
                <TradeModal
                    gameState={mergedState}
                    currentPlayerId={currentPlayerId}
                    sendAction={sendAction}
                    onClose={() => setTradeOpen(false)}
                />
            )}

            <DiscardModal
                gameState={mergedState}
                currentPlayerId={currentPlayerId}
                sendAction={sendAction}
            />

            <StealPicker
                gameState={mergedState}
                currentPlayerId={currentPlayerId}
                sendAction={sendAction}
            />

            {devPrompt?.kind === DEV_CARDS.YEAR_OF_PLENTY && (
                <ResourcePickerModal
                    title="丰收 (Year of Plenty)"
                    sub="从银行选 2 张资源"
                    count={2}
                    onPick={handleResourcePick}
                    onCancel={() => setDevPrompt(null)}
                />
            )}
            {devPrompt?.kind === DEV_CARDS.MONOPOLY && (
                <ResourcePickerModal
                    title="垄断 (Monopoly)"
                    sub="选 1 种资源，掠取所有对手手中的该资源"
                    count={1}
                    onPick={handleResourcePick}
                    onCancel={() => setDevPrompt(null)}
                />
            )}
        </div>
    );
}
