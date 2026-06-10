// ─────────────────────────────────────────────────────────────────────────
// Catan · top-level Board (composition root)
// ─────────────────────────────────────────────────────────────────────────
// Platform contract (per platform/web/src/pages/Game.jsx):
//   props: { gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }
// This component then:
//   - reads roomId from URL params,
//   - reads playerId from useIdentity(),
//   - subscribes to live state via useGameState(...),
//   - sends actions via socket.emit(CLIENT_EVENTS.GAME_ACTION, { type, payload }).
//
// For UI dev WITHOUT a running room, see games/catan/frontend/devScenarios.js
// (auto-discovered by platform/web/src/lib/dev/devRegistry.js; opened via the
// Dev Scenarios lobby panel at /dev/:gameId/:scenarioId).

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { socket } from '@services/socket';
import { CLIENT_EVENTS } from '@shared/events';
import { useIdentity } from '@hooks/useIdentity';
import { useGameState } from '@hooks/useGameState';
import { GameTopNav } from '../../../platform/web/src/components/game/GameTopNav';
import { GameHub } from '../../../platform/web/src/components/game/GameHub';
import { GameErrorBanner } from '../../../platform/web/src/components/game/GameErrorBanner';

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
import { FlyingCardsLayer, buildFlyingCardsFromProduction } from './components/FlyingCards.jsx';
import { hexToPx } from './components/theme.js';
import { PHASES, DEV_CARDS, ACTIONS } from '../shared/constants.js';
import { rules } from '../shared/rules.js';

// Delay between the engine's roll broadcast and FlyingCards lifting off, so
// the dice tumble visibly settles first (BottomDock tumble ≈ 600ms).
const FLYING_CARDS_TRIGGER_DELAY_MS = 700;
// Total card flight duration matches FlyingCards.jsx (0.95s travel + 0.25s
// fade). Clearing slightly later avoids a flash when state churns mid-flight.
const FLYING_CARDS_CLEAR_MS = 1300;

// Engine returns terse error codes via GAME_ERROR (e.g. 'CANT_PLAY_DEV_CARD').
// Map them to human-readable Chinese so the existing GameErrorBanner shows
// something useful. Anything not in this map falls through unchanged.
const ERROR_MESSAGES = {
    WRONG_PHASE:             '此阶段不能进行该操作',
    NOT_YOUR_TURN:           '不是你的回合',
    MUST_PLACE_ROAD:         '请先放置道路',
    MUST_PLACE_SETTLEMENT:   '请先放置村庄',
    INVALID_SETTLEMENT_SPOT: '该位置不能建造村庄',
    INVALID_ROAD_SPOT:       '该位置不能建造道路',
    INVALID_DISCARD:         '弃牌数量不正确',
    INVALID_ROBBER_HEX:      '强盗不能移到该位置',
    INVALID_STEAL_TARGET:    '该玩家不是有效偷牌目标',
    INSUFFICIENT_RESOURCES:  '资源不足',
    INVALID_CITY_SPOT:       '该位置不能升级为城市',
    OUT_OF_PIECES:           '该类型棋子已用完',
    NO_DEV_CARDS_LEFT:       '发展卡牌堆已空',
    CANT_PLAY_DEV_CARD:      '当前不能出该发展卡',
    INVALID_DEV_CARD_PLAY:   '发展卡使用无效',
    INVALID_TRADE:           '交易请求无效',
    INVALID_BANK_TRADE:      '银行交易无效',
    TRADE_NOT_OPEN:          '当前没有待回应的交易',
    NOT_A_TRADE_TARGET:      '你不是该交易的目标',
    TRADE_PARTNER_NOT_READY: '对方尚未接受该交易',
    TRADE_IN_PROGRESS:       '已有一笔交易进行中，请先完成或撤销',
};

// ─────────────────────────────────────────────────────────────────────────

export default function Board({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
    const { roomId } = useParams();
    const currentPlayerId = useIdentity();
    const isHost = initialRoomData?.hostId === currentPlayerId;

    const { gameState, errorMsg, setErrorMsg, chatLog, chatContainerRef, sendChat } = useGameState({
        roomId,
        gameId: gameDef.id,
        initialGameState,
        onBackToLobby,
        onBackToRoom,
    });

    // Translate engine error codes to Chinese; pass through anything else.
    const displayedError = errorMsg ? (ERROR_MESSAGES[errorMsg] || errorMsg) : '';

    // Hub (chat + rules) state
    const [isHubCollapsed, setIsHubCollapsed] = useState(false);
    const [mobileModalOpen, setMobileModalOpen] = useState(false);

    // Generic action dispatcher matching the existing platform protocol.
    const sendAction = (type, payload = {}) => {
        socket.emit(CLIENT_EVENTS.GAME_ACTION, { type, payload });
    };

    const boardWrapperRef = useRef(null);
    const canvasRef = useRef(null);

    // ── Map zoom / pan ────────────────────────────────────────────────────
    const [mapTransform, setMapTransform] = useState({ scale: 1, x: 0, y: 0 });
    const mapTransformRef = useRef({ scale: 1, x: 0, y: 0 });
    mapTransformRef.current = mapTransform;
    const mapDragRef = useRef(null);    // { startX, startY, panX, panY }
    const mapDraggedRef = useRef(false); // true when last mousedown moved > 5 px
    const mapPinchRef = useRef(null);   // { dist, midX, midY } for pinch zoom

    // Per-color refs into IntelRail player cards — used as destination anchors
    // for the flying-card animation. Stable across renders so React keeps
    // attaching to the same DOM nodes.
    const playerSlotRefs = useMemo(() => ({
        red:    React.createRef(),
        blue:   React.createRef(),
        orange: React.createRef(),
        purple: React.createRef(),
    }), []);

    // ── Local UI state (not part of authoritative gameState) ──
    const [buildMode, setBuildMode] = useState(null);
    const [tradeOpen, setTradeOpen] = useState(false);
    const [devPrompt, setDevPrompt] = useState(null);
    // Closeable/reopenable modals. Each is auto-opened when its pending state
    // first appears, then the player can ✕-close and reopen via the floating
    // chip tray. Auto-closes when the underlying pending state clears.
    const [discardOpen, setDiscardOpen] = useState(false);
    const [stealOpen, setStealOpen] = useState(false);
    const [goldOpen, setGoldOpen] = useState(false);

    // Pop the trade panel open ONCE when a new incoming offer appears, and close
    // it once the offer resolves — but otherwise leave it under the player's
    // control (they can close/reopen freely via the X and the dock badge).
    const hadOfferForUsRef = useRef(false);
    useEffect(() => {
        const pt = gameState.pendingTrade;
        const offerForUs = !!(pt && pt.proposerId !== currentPlayerId &&
            (!pt.targetIds || pt.targetIds.includes(currentPlayerId)));
        if (offerForUs && !hadOfferForUsRef.current) setTradeOpen(true);
        else if (!offerForUs && hadOfferForUsRef.current) setTradeOpen(false);
        hadOfferForUsRef.current = offerForUs;
    }, [gameState.pendingTrade, currentPlayerId]);

    // Discard / steal / gold-pick: each modal auto-opens when its pending state
    // newly appears, and auto-closes when it clears. Between those edges the
    // player is free to ✕-close and reopen via the chip tray.
    const needsDiscard = typeof gameState.pendingDiscards?.[currentPlayerId] === 'number';
    const youAreStealer = !!gameState.pendingSteal
        && gameState.players?.[gameState.currentPlayerIndex]?.id === currentPlayerId;
    const goldOwed = (gameState.pendingGoldChoices?.[currentPlayerId] ?? 0) > 0;
    const prevNeedsDiscardRef = useRef(false);
    const prevYouAreStealerRef = useRef(false);
    const prevGoldOwedRef = useRef(false);
    useEffect(() => {
        if (needsDiscard && !prevNeedsDiscardRef.current) setDiscardOpen(true);
        else if (!needsDiscard && prevNeedsDiscardRef.current) setDiscardOpen(false);
        prevNeedsDiscardRef.current = needsDiscard;
    }, [needsDiscard]);
    useEffect(() => {
        if (youAreStealer && !prevYouAreStealerRef.current) setStealOpen(true);
        else if (!youAreStealer && prevYouAreStealerRef.current) setStealOpen(false);
        prevYouAreStealerRef.current = youAreStealer;
    }, [youAreStealer]);
    useEffect(() => {
        if (goldOwed && !prevGoldOwedRef.current) setGoldOpen(true);
        else if (!goldOwed && prevGoldOwedRef.current) setGoldOpen(false);
        prevGoldOwedRef.current = goldOwed;
    }, [goldOwed]);
    // Active flying-card descriptors. Cleared on each new roll trigger.
    const [flyingCards, setFlyingCards] = useState([]);

    // ── FlyingCards trigger ──
    // The engine emits `lastProduction = { seq, distributions }` on each
    // producing roll (matched to `diceRoll.seq`). When seq advances, wait for
    // the dice tumble to settle, then build descriptors using current DOM
    // geometry and hand them to FlyingCardsLayer.
    //
    // IMPORTANT: depend ONLY on `productionSeq` so other gameState broadcasts
    // (chat, opponent actions) don't re-run this effect — its cleanup would
    // otherwise cancel the auto-clear timeout mid-flight, leaving stale cards
    // pinned over the intel rail. Live state is read off `gameStateRef`.
    const gameStateRef = useRef(gameState);
    gameStateRef.current = gameState;

    const productionSeq = gameState?.lastProduction?.seq;
    const lastSeenSeqRef = useRef(productionSeq);
    // Track in-flight timeouts in a ref so re-renders don't accidentally cancel
    // them via useEffect cleanup. We only cancel them explicitly when a NEW
    // production seq arrives.
    const flyingTimeoutsRef = useRef({ startT: null, clearT: null });
    useEffect(() => {
        if (productionSeq === undefined) return undefined;
        if (productionSeq === lastSeenSeqRef.current) return undefined;
        lastSeenSeqRef.current = productionSeq;

        // New seq: cancel any in-flight animation from a prior seq.
        if (flyingTimeoutsRef.current.startT) clearTimeout(flyingTimeoutsRef.current.startT);
        if (flyingTimeoutsRef.current.clearT) clearTimeout(flyingTimeoutsRef.current.clearT);

        flyingTimeoutsRef.current.startT = setTimeout(() => {
            const liveState = gameStateRef.current;
            const lastProd = liveState?.lastProduction;
            if (!lastProd?.distributions?.length) return;
            const canvas = canvasRef.current;
            const svg = boardWrapperRef.current?.querySelector?.('svg');
            if (!canvas || !svg) return;
            const ctm = svg.getScreenCTM();
            if (!ctm) return;
            const canvasRect = canvas.getBoundingClientRect();

            const hexToScreenPx = (q, r) => {
                const { x: hx, y: hy } = hexToPx(q, r);
                const sx = ctm.a * hx + ctm.c * hy + ctm.e;
                const sy = ctm.b * hx + ctm.d * hy + ctm.f;
                return { x: sx - canvasRect.left, y: sy - canvasRect.top };
            };

            const hudPosByPlayerId = {};
            for (const p of (liveState.players || [])) {
                const node = playerSlotRefs[p.color]?.current;
                if (!node) continue;
                const r = node.getBoundingClientRect();
                hudPosByPlayerId[p.id] = {
                    x: r.left + r.width / 2 - canvasRect.left,
                    y: r.top + r.height / 2 - canvasRect.top,
                };
            }

            const cards = buildFlyingCardsFromProduction(lastProd, hexToScreenPx, hudPosByPlayerId);
            setFlyingCards(cards);
        }, FLYING_CARDS_TRIGGER_DELAY_MS);

        flyingTimeoutsRef.current.clearT = setTimeout(() => {
            setFlyingCards([]);
        }, FLYING_CARDS_TRIGGER_DELAY_MS + FLYING_CARDS_CLEAR_MS);

        // NOTE: no cleanup returned. We don't want React to cancel our
        // timeouts on every re-render — that was the original bug. Cancellation
        // for a new seq is handled at the top of this effect.
        return undefined;
    }, [productionSeq, playerSlotRefs]);
    // End-game stats overlay — dismissible so players can inspect the final
    // board behind it; toggled back on via the floating "view results" button.
    const [endStatsDismissed, setEndStatsDismissed] = useState(false);
    // Re-arm the auto-popup for the NEXT game. On RESTART_GAME the Board stays
    // mounted, so a dismissal from the previous game would otherwise suppress
    // the overlay when the new game ends. Reset whenever we leave END_GAME.
    useEffect(() => {
        if (gameState.phase !== PHASES.END_GAME) setEndStatsDismissed(false);
    }, [gameState.phase]);

    // ── Engine-driven build mode overrides ──
    // The engine dictates the next legal placement for the active player during:
    //   • SETUP_ROUND_1 / 2  — must place settlement then road
    //   • ROAD_BUILDING      — must place ≤ 2 free roads (Road Building dev card)
    // These supersede whatever manual buildMode the player may have chosen.
    const youSeatIndex = gameState.players?.findIndex(p => p.id === currentPlayerId) ?? -1;
    const isSetup = gameState.phase === PHASES.SETUP_ROUND_1
                 || gameState.phase === PHASES.SETUP_ROUND_2;
    const isRoadBuilding = gameState.phase === PHASES.ROAD_BUILDING;
    const isYourTurn = gameState.currentPlayerIndex === youSeatIndex;

    // When YOUR turn ends (incl. a turn-limit timeout that auto-ends it), close
    // any action panels you left open — an unconfirmed trade / build / dev-card
    // pick silently vanishes (nothing happens; cards are not consumed).
    const wasYourTurnRef = useRef(isYourTurn);
    useEffect(() => {
        if (wasYourTurnRef.current && !isYourTurn) {
            setTradeOpen(false);
            setBuildMode(null);
            setDevPrompt(null);
        }
        wasYourTurnRef.current = isYourTurn;
    }, [isYourTurn]);

    const effectiveBuildMode = (isSetup && isYourTurn)
        ? (gameState.pendingSetupRoad ? 'road-setup' : 'settlement-setup')
        : (isRoadBuilding && isYourTurn)
            ? 'road-free'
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
            // BUILD_ROAD covers both main-phase paid roads and ROAD_BUILDING free roads
            // — engine reads `phase === ROAD_BUILDING` to skip the cost.
            sendAction(ACTIONS.BUILD_ROAD, { q, r, edge });
            // Only clear manual buildMode; 'road-free' clears when engine exits ROAD_BUILDING.
            if (effectiveBuildMode === 'road') setBuildMode(null);
        }
    };

    const handlePlayDevCard = (card, index) => {
        if (card.type === DEV_CARDS.YEAR_OF_PLENTY || card.type === DEV_CARDS.MONOPOLY) {
            setDevPrompt({ cardType: card.type, index });
            return;
        }
        sendAction(ACTIONS.PLAY_DEV_CARD, { cardType: card.type });
    };

    const handleResourcePick = (picks) => {
        if (!devPrompt) return;
        const payload = devPrompt.cardType === DEV_CARDS.YEAR_OF_PLENTY
            ? { cardType: devPrompt.cardType, resources: picks }
            : { cardType: devPrompt.cardType, resource: picks[0] };
        sendAction(ACTIONS.PLAY_DEV_CARD, payload);
        setDevPrompt(null);
    };

    const youPlayer = gameState.players?.find(p => p.id === currentPlayerId)
        || gameState.players?.[0];
    const currentPlayerColor = youPlayer?.color || 'red';

    const currentPlayer = gameState.players?.[gameState.currentPlayerIndex ?? 0];
    const isYouCurrent = currentPlayer?.id === youPlayer?.id;

    // ── Map zoom / pan effects ────────────────────────────────────────────
    // Non-passive wheel listener (passive:false needed to call preventDefault).
    useEffect(() => {
        const el = boardWrapperRef.current;
        if (!el) return undefined;
        const onWheel = (e) => {
            e.preventDefault();
            const rect = el.getBoundingClientRect();
            const cx = e.clientX - rect.left;
            const cy = e.clientY - rect.top;
            const factor = e.deltaY < 0 ? 1.1 : 0.9;
            setMapTransform(prev => {
                const s = Math.max(0.35, Math.min(4, prev.scale * factor));
                const dx = (cx - prev.x) / prev.scale;
                const dy = (cy - prev.y) / prev.scale;
                return { scale: s, x: cx - dx * s, y: cy - dy * s };
            });
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
    }, []); // boardWrapperRef.current is stable

    // Document-level mouse listeners for smooth drag (handles leaving the element).
    useEffect(() => {
        const onMove = (e) => {
            if (!mapDragRef.current) return;
            const dx = e.clientX - mapDragRef.current.startX;
            const dy = e.clientY - mapDragRef.current.startY;
            if (!mapDraggedRef.current && Math.hypot(dx, dy) > 5) mapDraggedRef.current = true;
            if (!mapDraggedRef.current) return;
            const { panX, panY } = mapDragRef.current;
            setMapTransform(prev => ({ ...prev, x: panX + dx, y: panY + dy }));
        };
        const onUp = () => { mapDragRef.current = null; };
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        return () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
        };
    }, []);

    // Non-passive touchmove for pinch zoom and touch pan.
    useEffect(() => {
        const el = boardWrapperRef.current;
        if (!el) return undefined;
        const onTouchMove = (e) => {
            if (e.touches.length === 2 && mapPinchRef.current) {
                e.preventDefault();
                const t = e.touches;
                const newDist = Math.hypot(t[1].clientX - t[0].clientX, t[1].clientY - t[0].clientY);
                const factor = newDist / mapPinchRef.current.dist;
                const rect = el.getBoundingClientRect();
                const cx = mapPinchRef.current.midX - rect.left;
                const cy = mapPinchRef.current.midY - rect.top;
                setMapTransform(prev => {
                    const s = Math.max(0.35, Math.min(4, prev.scale * factor));
                    const dx = (cx - prev.x) / prev.scale;
                    const dy = (cy - prev.y) / prev.scale;
                    return { scale: s, x: cx - dx * s, y: cy - dy * s };
                });
                mapPinchRef.current = { ...mapPinchRef.current, dist: newDist };
            } else if (e.touches.length === 1 && mapDragRef.current) {
                e.preventDefault();
                const dx = e.touches[0].clientX - mapDragRef.current.startX;
                const dy = e.touches[0].clientY - mapDragRef.current.startY;
                mapDraggedRef.current = true;
                const { panX, panY } = mapDragRef.current;
                setMapTransform(prev => ({ ...prev, x: panX + dx, y: panY + dy }));
            }
        };
        el.addEventListener('touchmove', onTouchMove, { passive: false });
        return () => el.removeEventListener('touchmove', onTouchMove);
    }, []);

    const handleMapMouseDown = (e) => {
        if (e.button !== 0 || e.defaultPrevented) return;
        mapDraggedRef.current = false;
        mapDragRef.current = {
            startX: e.clientX, startY: e.clientY,
            panX: mapTransformRef.current.x, panY: mapTransformRef.current.y,
        };
    };
    // Capture-phase click intercept: if mousedown turned into a drag, swallow
    // the synthetic click so SVG placement handlers don't fire accidentally.
    const handleMapClickCapture = (e) => {
        if (mapDraggedRef.current) { mapDraggedRef.current = false; e.stopPropagation(); }
    };
    // Double-click anywhere on the board resets zoom/pan.
    const handleMapDoubleClick = () => setMapTransform({ scale: 1, x: 0, y: 0 });
    const handleMapTouchStart = (e) => {
        const t = e.touches;
        if (t.length === 2) {
            mapDragRef.current = null;
            mapPinchRef.current = {
                dist: Math.hypot(t[1].clientX - t[0].clientX, t[1].clientY - t[0].clientY),
                midX: (t[0].clientX + t[1].clientX) / 2,
                midY: (t[0].clientY + t[1].clientY) / 2,
            };
        } else if (t.length === 1) {
            mapPinchRef.current = null;
            mapDraggedRef.current = false;
            mapDragRef.current = {
                startX: t[0].clientX, startY: t[0].clientY,
                panX: mapTransformRef.current.x, panY: mapTransformRef.current.y,
            };
        }
    };
    const handleMapTouchEnd = () => { mapDragRef.current = null; mapPinchRef.current = null; };

    return (
        <div
            style={{ height: '100dvh', display: 'flex', overflow: 'hidden' }}
        >
            <GameErrorBanner errorMsg={displayedError} />

            {/* ── LEFT + CENTER: nav + game canvas ── */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                {/* Top nav (only spans left+center, not the hub) */}
                <div style={{ flexShrink: 0 }}>
                    <GameTopNav
                        gameDef={gameDef}
                        roomId={roomId}
                        isHost={isHost}
                        onEndGame={() => socket.emit(CLIENT_EVENTS.END_GAME)}
                        onRestartGame={() => socket.emit(CLIENT_EVENTS.RESTART_GAME)}
                        onBackToLobby={onBackToLobby}
                    />
                </div>

                {/* Game canvas — CSS grid: [intel | board] / [you | action] */}
                <div
                    ref={canvasRef}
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
                            gameState={gameState}
                            currentPlayerId={currentPlayerId}
                            playerSlotRefs={playerSlotRefs}
                            hideBank
                        />
                    </div>

                    {/* [row 0, col 1] Board area */}
                    <div
                        ref={boardWrapperRef}
                        onMouseDown={handleMapMouseDown}
                        onClickCapture={handleMapClickCapture}
                        onDoubleClick={handleMapDoubleClick}
                        onTouchStart={handleMapTouchStart}
                        onTouchEnd={handleMapTouchEnd}
                        style={{
                            gridRow: 1, gridColumn: 2,
                            position: 'relative',
                            overflow: 'hidden',
                        }}
                    >
                        <TurnBanner gameState={gameState} currentPlayerId={currentPlayerId} />

                        {/* Floating reopen chips — sibling of TurnBanner so
                            absolute positioning is relative to THIS column
                            (not the whole canvas, which would push the row
                            left into the IntelRail). One tray hosts every
                            reopen chip (pending-action reopens + END_GAME
                            查看战绩) so they always share the same row. */}
                        <PendingChipTray
                            items={[
                                needsDiscard && !discardOpen && {
                                    key: 'discard', label: '弃牌',
                                    count: gameState.pendingDiscards[currentPlayerId],
                                    bg: '#b91c1c',
                                    onClick: () => setDiscardOpen(true),
                                },
                                youAreStealer && !stealOpen && {
                                    key: 'steal', label: '偷牌',
                                    bg: '#6b21a8',
                                    onClick: () => setStealOpen(true),
                                },
                                goldOwed && !goldOpen && {
                                    key: 'gold', label: '金矿',
                                    count: gameState.pendingGoldChoices[currentPlayerId],
                                    bg: '#b45309',
                                    onClick: () => setGoldOpen(true),
                                },
                                gameState.phase === PHASES.END_GAME && endStatsDismissed && {
                                    key: 'endstats', label: '查看战绩',
                                    bg: '#1f1b15',
                                    onClick: () => setEndStatsDismissed(false),
                                },
                            ].filter(Boolean)}
                        />

                        {/* Zoom / pan layer — fills the full board cell.
                            The CSS transform is applied here; all absolutely-
                            positioned overlays (TurnBanner, banners, etc.) sit
                            outside this div and are unaffected by zoom. */}
                        <div style={{
                            position: 'absolute', inset: 0,
                            transform: `translate(${mapTransform.x}px, ${mapTransform.y}px) scale(${mapTransform.scale})`,
                            transformOrigin: '0 0',
                            cursor: 'grab',
                        }}>
                            <InteractiveBoard
                                gameState={gameState}
                                buildMode={effectiveBuildMode}
                                currentPlayerColor={currentPlayerColor}
                                onPlaceSettlement={handlePlaceSettlement}
                                onPlaceCity={handlePlaceCity}
                                onPlaceRoad={handlePlaceRoad}
                            />
                        </div>

                        {/* Build-mode banner — shows manual buildMode (with cancel)
                            or engine-driven ROAD_BUILDING progress (no cancel). */}
                        {(buildMode || effectiveBuildMode === 'road-free') && (
                            <div style={{
                                position: 'absolute', top: 48, left: '50%', transform: 'translateX(-50%)',
                                padding: '8px 14px',
                                background: '#1f1b15', color: '#fbf6e9',
                                borderRadius: 24, fontSize: 12, fontWeight: 700, letterSpacing: 0.6,
                                textTransform: 'uppercase', zIndex: 6,
                                boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
                            }}>
                                {effectiveBuildMode === 'road-free'
                                    ? `修路卡 — 免费放置 ${gameState.pendingRoadBuilding?.roadsLeft ?? 0} 条道路`
                                    : `放置 ${buildMode}`}
                                {buildMode && effectiveBuildMode !== 'road-free' && (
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
                                )}
                            </div>
                        )}

                        <RobberDragLayer
                            gameState={gameState}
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
                        <BankCard bank={computeBank(gameState)} />
                    </div>

                    {/* [row 1, col 1] Action slot (BottomDock) */}
                    <div style={{
                        gridRow: 2, gridColumn: 2,
                        padding: '0 16px 16px',
                    }}>
                        <BottomDock
                            gameState={gameState}
                            currentPlayerId={currentPlayerId}
                            sendAction={sendAction}
                            buildMode={buildMode}
                            onSelectBuild={setBuildMode}
                            onBuyDevCard={() => sendAction(ACTIONS.BUY_DEV_CARD)}
                            onOpenTrade={() => setTradeOpen(true)}
                            onPlayDevCard={handlePlayDevCard}
                            onInvalidAction={setErrorMsg}
                        />
                    </div>

                    {/* Modals (overlay the entire canvas) */}
                    {/* TradeModal visibility is driven purely by `tradeOpen`. An
                        incoming offer pops it open ONCE (effect below) but never
                        traps the player — the X always closes, and the dock badge
                        reopens it. */}
                    {tradeOpen && (
                        <TradeModal
                            gameState={gameState}
                            currentPlayerId={currentPlayerId}
                            sendAction={sendAction}
                            onClose={() => setTradeOpen(false)}
                        />
                    )}

                    {discardOpen && (
                        <DiscardModal
                            gameState={gameState}
                            currentPlayerId={currentPlayerId}
                            sendAction={sendAction}
                            onClose={() => setDiscardOpen(false)}
                        />
                    )}

                    {stealOpen && (
                        <StealPicker
                            gameState={gameState}
                            currentPlayerId={currentPlayerId}
                            sendAction={sendAction}
                            onClose={() => setStealOpen(false)}
                        />
                    )}

                    {devPrompt?.cardType === DEV_CARDS.YEAR_OF_PLENTY && (
                        <ResourcePickerModal
                            title="丰收 (Year of Plenty)"
                            sub="从银行选 2 张资源"
                            count={2}
                            onPick={handleResourcePick}
                            onCancel={() => setDevPrompt(null)}
                        />
                    )}
                    {devPrompt?.cardType === DEV_CARDS.MONOPOLY && (
                        <ResourcePickerModal
                            title="垄断 (Monopoly)"
                            sub="选 1 种资源，掠取所有对手手中的该资源"
                            count={1}
                            onPick={handleResourcePick}
                            onCancel={() => setDevPrompt(null)}
                        />
                    )}

                    {/* Fog Island: gold-pick modal — fires whenever YOU are
                        owed a pick, whether from a fog reveal during your road
                        placement or from a gold hex producing on a dice roll.
                        Closeable; reopen via the floating chip while picks remain. */}
                    {goldOpen && goldOwed && (
                        <ResourcePickerModal
                            title="金矿产出 (Gold)"
                            sub={`任选 1 种资源（剩余 ${gameState.pendingGoldChoices[currentPlayerId]}）`}
                            count={1}
                            onPick={(picks) => sendAction(ACTIONS.PICK_GOLD_RESOURCE, { resource: picks[0] })}
                            onCancel={() => setGoldOpen(false)}
                            cancelLabel="暂时关闭"
                        />
                    )}

                    {/* PendingChipTray now lives next to TurnBanner above so
                        its absolute positioning anchors to the board column
                        rather than the full canvas grid. */}

                    {/* Flying-cards overlay — spans the whole canvas so cards
                        can travel from the board column to intel-rail cards. */}
                    <FlyingCardsLayer flyingCards={flyingCards} />

                    {/* End-game stats overlay (dismissible + re-openable) */}
                    {gameState.phase === PHASES.END_GAME && !endStatsDismissed && (
                        <EndGameStats
                            gameState={gameState}
                            onClose={() => setEndStatsDismissed(true)}
                        />
                    )}
                    {/* 查看战绩 chip now lives inside PendingChipTray above. */}
                </div>
            </div>{/* end flex-column (nav + canvas) */}

            {/* ── RIGHT HUB: chat + rules (full page height) ──
                Wrapper width tracks GameHub's own `lg` breakpoint. Below 1024px
                GameHub renders only a `fixed`-positioned FAB + modal; the
                wrapper goes to `w-0` so no dead column is left behind.
                Above lg, width follows the collapse state (80 vs 370). */}
            <div
                className={`flex-shrink-0 transition-[width] duration-300 ease-in-out w-0 ${
                    isHubCollapsed ? 'lg:w-20' : 'lg:w-[370px]'
                }`}
            >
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

// Shared style for all floating reopen buttons — the in-game pending-action
// chips and the END_GAME 查看战绩 button. Color is the only per-button override;
// everything else (size, font, radius, shadow) stays uniform so the row reads
// as a single family of controls below the phase banner.
const REOPEN_CHIP_STYLE = {
    position: 'absolute', top: 56, left: 16, zIndex: 50,
    padding: '8px 14px',
    color: '#fbf6e9',
    borderRadius: 24,
    fontSize: 11, fontWeight: 700, letterSpacing: 0.6,
    textTransform: 'uppercase',
    boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
    border: 'none', cursor: 'pointer', fontFamily: 'inherit',
};

// Floating reopen-chip tray. Items are { key, label, count?, bg, onClick }.
// Anchored below the phase banner (top-left); hidden when nothing is pending.
function PendingChipTray({ items }) {
    if (!items || items.length === 0) return null;
    return (
        <div style={{
            position: 'absolute', top: 56, left: 16, zIndex: 50,
            display: 'flex', gap: 8,
        }}>
            {items.map(it => (
                <button
                    key={it.key}
                    type="button"
                    onClick={it.onClick}
                    title={`重新打开${it.label}面板`}
                    style={{
                        // Share REOPEN_CHIP_STYLE's visual language, but drop the
                        // `position` overrides since the wrapper handles layout.
                        ...REOPEN_CHIP_STYLE,
                        position: 'static',
                        background: it.bg || '#1f1b15',
                        display: 'inline-flex', alignItems: 'center', gap: 6,
                    }}
                >
                    <span>{it.label}</span>
                    {typeof it.count === 'number' && (
                        <span style={{
                            background: '#fbf6e9', color: it.bg || '#1f1b15',
                            borderRadius: 999, padding: '0 6px',
                            fontWeight: 800, fontSize: 10,
                            fontVariantNumeric: 'tabular-nums',
                            letterSpacing: 0,
                        }}>{it.count}</span>
                    )}
                </button>
            ))}
        </div>
    );
}
