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
import { GameTopNav } from '../../../platform/web/src/components/game/GameTopNav';
import { GameHub } from '../../../platform/web/src/components/game/GameHub';
import { GameErrorBanner } from '../../../platform/web/src/components/game/GameErrorBanner';

import { PLAYER_COLOR_ORDER } from './components/theme.js';
import InteractiveBoard from './components/InteractiveBoard.jsx';
import IntelRail, { BankCard, computeBank } from './components/hud/IntelRail.jsx';
import TurnBanner from './components/hud/TurnBanner.jsx';
import BottomDock from './components/hud/BottomDock.jsx';
import DiscardModal from './components/hud/DiscardModal.jsx';
import StealPicker from './components/hud/StealPicker.jsx';
import TradeModal from './components/hud/TradeModal.jsx';
import ResourcePickerModal from './components/hud/ResourcePickerModal.jsx';
import EndGameStats from './components/hud/EndGameStats.jsx';
import RobberDragLayer from './components/RobberDragLayer.jsx';
import { TERRAINS, PHASES, DEV_CARDS, ACTIONS } from '../shared/constants.js';
import { rules } from '../shared/rules.js';

// ─── Default fallback map / ports ───────────────────────────────────────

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

const DEFAULT_PORTS = [
    { q:  1, r: -3, edge: 2, ratio: '3:1', resource: null },
    { q:  3, r: -3, edge: 3, ratio: '2:1', resource: 'WHEAT' },
    { q:  3, r: -1, edge: 4, ratio: '3:1', resource: null },
    { q:  2, r:  1, edge: 4, ratio: '2:1', resource: 'ORE' },
    { q:  0, r:  3, edge: 5, ratio: '3:1', resource: null },
    { q: -2, r:  3, edge: 0, ratio: '2:1', resource: 'SHEEP' },
    { q: -3, r:  2, edge: 0, ratio: '2:1', resource: 'WOOD' },
    { q: -3, r:  0, edge: 1, ratio: '2:1', resource: 'BRICK' },
    { q: -1, r: -2, edge: 2, ratio: '3:1', resource: null },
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
        { q: 0, r: -1, vertex: 4, color: 'blue' },
        { q: -1, r: 1, vertex: 0, color: 'purple' },
        { q: 1, r: 1, vertex: 2, color: 'orange' },
        { q: 0, r: -2, vertex: 5, color: 'red' },
    ];
    const mockCities = [
        { q: 1, r: -1, vertex: 1, color: 'red' },
        { q: -1, r: 0, vertex: 4, color: 'blue' },
    ];
    const mockRoads = [
        { q: 0, r: -1, edge: 4, color: 'blue' },
        { q: 0, r: -1, edge: 3, color: 'blue' },
        { q: -1, r: 0, edge: 4, color: 'blue' },
        { q: 1, r: -1, edge: 1, color: 'red' },
        { q: 1, r: -1, edge: 0, color: 'red' },
        { q: 0, r: -2, edge: 4, color: 'red' },
        { q: -1, r: 1, edge: 0, color: 'purple' },
        { q: -1, r: 1, edge: 1, color: 'purple' },
        { q: 1, r: 1, edge: 2, color: 'orange' },
        { q: 1, r: 1, edge: 3, color: 'orange' },
    ];

    return {
        ...(realState || {}),
        phase: realState?.phase || PHASES.MAIN_PHASE,
        currentPlayerIndex: realState?.currentPlayerIndex ?? 0,
        message: realState?.message || '示范界面 — 后端尚未接入',
        map: realState?.map || DEFAULT_MAP,
        ports: realState?.ports || DEFAULT_PORTS,
        settlements: mockSettlements,
        cities: mockCities,
        roads: mockRoads,
        robberHex: realState?.robberHex || { q: 0, r: 0 },
        players,
        diceRoll: realState?.diceRoll || { d1: 4, d2: 5, total: 9, rolling: false },
        devDeckRemaining: realState?.devDeckRemaining ?? 22,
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
    const isHost = initialRoomData?.hostId === currentPlayerId;

    const { gameState, errorMsg, chatLog, chatContainerRef, sendChat } = useGameState({
        roomId,
        gameId: gameDef.id,
        initialGameState,
        onBackToLobby,
        onBackToRoom,
    });

    // Hub (chat + rules) state
    const [isHubCollapsed, setIsHubCollapsed] = useState(false);
    const [mobileModalOpen, setMobileModalOpen] = useState(false);
    const [isMobileIntelOpen, setIsMobileIntelOpen] = useState(false);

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
    const [tradeOpen, setTradeOpen] = useState(false);
    const [devPrompt, setDevPrompt] = useState(null);
    // End-game stats overlay — dismissible so players can inspect the final
    // board behind it; toggled back on via the floating "view results" button.
    const [endStatsDismissed, setEndStatsDismissed] = useState(false);

    // ── Setup-phase override ──
    // During SETUP_ROUND_1 / SETUP_ROUND_2 the engine dictates the next move
    // for the active player — no manual buildMode picking, no main-phase build
    // buttons. We derive an "effective" buildMode that supersedes the local
    // one during your setup turn.
    const youSeatIndex = mergedState.players?.findIndex(p => p.id === currentPlayerId) ?? -1;
    const isSetup = mergedState.phase === PHASES.SETUP_ROUND_1
                 || mergedState.phase === PHASES.SETUP_ROUND_2;
    const isYourTurn = mergedState.currentPlayerIndex === youSeatIndex;
    const effectiveBuildMode = (isSetup && isYourTurn)
        ? (mergedState.pendingSetupRoad ? 'road-setup' : 'settlement-setup')
        : buildMode;

    const handlePlaceSettlement = ({ q, r, vertex }) => {
        if (effectiveBuildMode === 'settlement-setup') {
            sendAction(ACTIONS.PLACE_SETTLEMENT, { q, r, vertex });
            // Don't clear buildMode — engine state drives next mode.
        } else {
            sendAction(ACTIONS.BUILD_SETTLEMENT, { q, r, vertex });
            setBuildMode(null);
        }
    };
    const handlePlaceCity = ({ q, r, vertex }) => {
        sendAction(ACTIONS.BUILD_CITY, { q, r, vertex });
        setBuildMode(null);
    };
    const handlePlaceRoad = ({ q, r, edge }) => {
        if (effectiveBuildMode === 'road-setup') {
            sendAction(ACTIONS.PLACE_ROAD, { q, r, edge });
        } else {
            sendAction(ACTIONS.BUILD_ROAD, { q, r, edge });
            setBuildMode(null);
        }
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

    const currentPlayer = mergedState.players?.[mergedState.currentPlayerIndex ?? 0];
    const isYouCurrent = currentPlayer?.id === youPlayer?.id;

    return (
        <div
            style={{ height: '100dvh', display: 'flex', overflow: 'hidden' }}
        >
            <GameErrorBanner errorMsg={errorMsg} />

            {/* ── LEFT + CENTER: nav + game canvas ── */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                {/* Top nav (only spans left+center, not the hub) */}
                <div style={{ flexShrink: 0 }}>
                    <GameTopNav
                        gameDef={gameDef}
                        roomId={roomId}
                        isHost={isHost}
                        onEndGame={() => socket.emit('END_GAME')}
                        onRestartGame={() => socket.emit('RESTART_GAME')}
                        onBackToLobby={onBackToLobby}
                        onToggleIntel={() => setIsMobileIntelOpen(!isMobileIntelOpen)}
                        isIntelOpen={isMobileIntelOpen}
                    />
                </div>

                {/* Game canvas — CSS grid: [intel | board] / [you | action] */}
                <div
                    style={{
                        flex: 1,
                        display: 'grid',
                        gridTemplateRows: '1fr 20%',
                        gridTemplateColumns: '25% 1fr',
                        // SINGLE source of background for the whole catan HUD.
                        // Intel rail, board SVG, bank, and bottom dock are all
                        // transparent containers and inherit this one gradient
                        // — guarantees no visible seam anywhere. Center is
                        // shifted toward the board column (intel rail = 25%)
                        // so the "spotlight" lands on the island, not the rail.
                        background: 'radial-gradient(ellipse 70% 60% at 62% 42%, oklch(0.62 0.11 232) 0%, oklch(0.50 0.13 236) 45%, oklch(0.36 0.12 240) 100%)',
                        overflow: 'hidden',
                        fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
                        minWidth: 0,
                        position: 'relative',
                    }}
                >
                    {/* [row 0, col 0] Intel rail: players (opponents + YOU) */}
                    <div style={{
                        gridRow: 1, gridColumn: 1,
                        padding: '16px 16px 8px',
                        overflow: 'hidden',
                        zIndex: 5,
                    }}>
                        <IntelRail
                            gameState={mergedState}
                            currentPlayerId={currentPlayerId}
                            hideBank
                        />
                    </div>

                    {/* [row 0, col 1] Board area */}
                    <div
                        ref={boardWrapperRef}
                        style={{
                            gridRow: 1, gridColumn: 2,
                            position: 'relative',
                            overflow: 'hidden',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            padding: '40px 8px 8px',
                        }}
                    >
                        <TurnBanner gameState={mergedState} currentPlayerId={currentPlayerId} />

                        {/* Fill the entire column — let preserveAspectRatio in the SVG
                            handle aspect-fit. The SVG's viewBox is tight to content,
                            so it scales as big as the column geometry allows. */}
                        <div style={{ width: '100%', height: '100%' }}>
                            <InteractiveBoard
                                gameState={mergedState}
                                buildMode={effectiveBuildMode}
                                currentPlayerColor={currentPlayerColor}
                                onPlaceSettlement={handlePlaceSettlement}
                                onPlaceCity={handlePlaceCity}
                                onPlaceRoad={handlePlaceRoad}
                            />
                        </div>

                        {/* Build-mode cancel banner */}
                        {buildMode && (
                            <div style={{
                                position: 'absolute', top: 48, left: '50%', transform: 'translateX(-50%)',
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
                    </div>

                    {/* [row 1, col 0] Bank */}
                    <div style={{
                        gridRow: 2, gridColumn: 1,
                        padding: '0 16px 16px',
                        zIndex: 5,
                    }}>
                        <BankCard bank={computeBank(mergedState)} />
                    </div>

                    {/* [row 1, col 1] Action slot (BottomDock) */}
                    <div style={{
                        gridRow: 2, gridColumn: 2,
                        padding: '0 16px 16px',
                    }}>
                        <BottomDock
                            gameState={mergedState}
                            currentPlayerId={currentPlayerId}
                            sendAction={sendAction}
                            buildMode={buildMode}
                            onSelectBuild={setBuildMode}
                            onBuyDevCard={() => sendAction(ACTIONS.BUY_DEV_CARD)}
                            onOpenTrade={() => setTradeOpen(true)}
                            onPlayDevCard={handlePlayDevCard}
                        />
                    </div>

                    {/* Modals (overlay the entire canvas) */}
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

                    {/* End-game stats overlay (dismissible + re-openable) */}
                    {mergedState.phase === PHASES.END_GAME && !endStatsDismissed && (
                        <EndGameStats
                            gameState={mergedState}
                            onClose={() => setEndStatsDismissed(true)}
                        />
                    )}
                    {mergedState.phase === PHASES.END_GAME && endStatsDismissed && (
                        <button
                            type="button"
                            onClick={() => setEndStatsDismissed(false)}
                            style={{
                                position: 'absolute', top: 56, right: 16, zIndex: 50,
                                padding: '8px 14px',
                                background: '#1f1b15', color: '#fbf6e9',
                                borderRadius: 24, fontSize: 11, fontWeight: 700, letterSpacing: 0.6,
                                textTransform: 'uppercase', cursor: 'pointer',
                                boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
                                border: 'none', fontFamily: 'inherit',
                            }}
                        >查看战绩</button>
                    )}
                </div>
            </div>{/* end flex-column (nav + canvas) */}

            {/* ── RIGHT HUB: chat + rules (full page height) ── */}
            <div style={{ width: isHubCollapsed ? 80 : 370, flexShrink: 0, transition: 'width 0.3s ease-in-out' }}>
                <GameHub
                    chatLog={chatLog}
                    chatContainerRef={chatContainerRef}
                    onSendChat={sendChat}
                    rules={rules}
                    isMobileModalOpen={mobileModalOpen}
                    setMobileModalOpen={setMobileModalOpen}
                    isCollapsed={isHubCollapsed}
                    setIsCollapsed={setIsHubCollapsed}
                />
            </div>
        </div>
    );
}
