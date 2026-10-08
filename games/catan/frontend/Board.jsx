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
import { useParams } from 'react-router';
import { socket } from '@services/socket';
import { CLIENT_EVENTS } from '@shared/events';
import { getGameViewer } from '@shared/game-viewer.js';
import { useIdentity } from '@hooks/useIdentity';
import { useGameState } from '@hooks/useGameState';
import { GameTopNav } from '../../../platform/web/src/components/game/GameTopNav';
import { GameHub } from '../../../platform/web/src/components/game/GameHub';
import { GameErrorBanner } from '../../../platform/web/src/components/game/GameErrorBanner';

import InteractiveBoard from './components/InteractiveBoard.jsx';
import IntelRail, { BankCard, computeBank, SettingsSummary } from './components/hud/IntelRail.jsx';
import TurnBanner from './components/hud/TurnBanner.jsx';
import BottomDock from './components/hud/BottomDock.jsx';
import DiscardModal from './components/hud/DiscardModal.jsx';
import StealPicker from './components/hud/StealPicker.jsx';
import TradeModal from './components/hud/TradeModal.jsx';
import ResourcePickerModal from './components/hud/ResourcePickerModal.jsx';
import EndGameStats from './components/hud/EndGameStats.jsx';
import KeyBindingsModal from './components/hud/KeyBindingsModal.jsx';
import { recordPanelSubmission, panelSubmissionSettled } from './panelSubmission.js';
import RobberDragLayer from './components/RobberDragLayer.jsx';
import { FlyingCardsLayer, buildFlyingCardsFromProduction } from './components/FlyingCards.jsx';
import { hexToPx, HUD_PALETTE } from './components/theme.js';
import { PHASES, DEV_CARDS, ACTIONS } from '../shared/constants.js';
import { rules } from '../shared/rules.js';
import { normalizeHiddenBank } from '../shared/variants.js';
import { RES_LABEL_CH } from './components/resources.jsx';
import { useReducedMotion } from './useReducedMotion.js';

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
    GOLD_PICK_PENDING: '请先完成所有玩家的金矿领取',
    WRONG_PHASE: '此阶段不能进行该操作',
    NOT_YOUR_TURN: '不是你的回合',
    MUST_PLACE_ROAD: '请先放置道路',
    MUST_PLACE_SETTLEMENT: '请先放置村庄',
    INVALID_SETTLEMENT_SPOT: '该位置不能建造村庄',
    INVALID_ROAD_SPOT: '该位置不能建造道路',
    INVALID_DISCARD: '弃牌数量不正确',
    INVALID_ROBBER_HEX: '强盗不能移到该位置',
    INVALID_STEAL_TARGET: '该玩家不是有效偷牌目标',
    INSUFFICIENT_RESOURCES: '资源不足',
    INVALID_CITY_SPOT: '该位置不能升级为城市',
    OUT_OF_PIECES: '该类型棋子已用完',
    NO_DEV_CARDS_LEFT: '发展卡牌堆已空',
    CANT_PLAY_DEV_CARD: '当前不能出该发展卡',
    INVALID_DEV_CARD_PLAY: '发展卡使用无效',
    INVALID_TRADE: '交易请求无效',
    INVALID_BANK_TRADE: '银行交易无效',
    TRADE_NOT_OPEN: '当前没有待回应的交易',
    NOT_A_TRADE_TARGET: '你不是该交易的目标',
    TRADE_PARTNER_NOT_READY: '对方尚未接受该交易',
    TRADE_IN_PROGRESS: '已有一笔交易进行中，请先完成或撤销',
};

// ─────────────────────────────────────────────────────────────────────────

/** Compose authoritative Catan state, local controls and dialogs; terminal state shows results only. */
export default function Board({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
    const { roomId: routeRoomId } = useParams();
    const roomId = routeRoomId ?? initialRoomData?.id;
    const currentPlayerId = useIdentity();
    const isHost = initialRoomData?.hostId === currentPlayerId;

    const { gameState, errorMsg, setErrorMsg, chatLog, chatContainerRef, sendChat } = useGameState({
        roomId,
        gameId: gameDef.id,
        initialGameState,
        onBackToLobby,
        onBackToRoom,
        onGameError: msg => {
            // Capture rejection before a batched state update clears the toast.
            const pending = panelSubmissionRef.current;
            if (pending) {
                setPanelError({ type: pending.type, message: `${ERROR_MESSAGES[msg] || msg}${pending.type === ACTIONS.TRADE_WITH_BANK ? '。请以当前手牌为准，重新选择剩余交换。' : ''}` });
                panelSubmissionRef.current = null;
                setPanelSubmission(null);
            }
            if (resourceSubmission) {
                setResourceError({ kind: resourceSubmission.kind, message: ERROR_MESSAGES[msg] || msg });
                setResourceSubmission(null);
            }
        },
    });

    // Translate engine error codes to Chinese; pass through anything else.
    const displayedError = errorMsg ? (ERROR_MESSAGES[errorMsg] || errorMsg) : '';

    // Hub (chat + rules) state
    const [isHubCollapsed, setIsHubCollapsed] = useState(false);
    const [mobileModalOpen, setMobileModalOpen] = useState(false);
    const [mobileIntelOpen, setMobileIntelOpen] = useState(false);
    const mobileIntelDialogRef = useRef(null);
    const mobileIntelReturnFocusRef = useRef(null);

    const openMobileIntel = () => {
        mobileIntelReturnFocusRef.current = document.activeElement;
        setMobileIntelOpen(true);
    };

    useEffect(() => {
        if (!mobileIntelOpen) return undefined;
        const dialog = mobileIntelDialogRef.current;
        const focusableSelector = 'button:not([disabled]), [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';
        const getFocusable = () => [...(dialog?.querySelectorAll(focusableSelector) || [])]
            .filter(element => element.tabIndex >= 0 && element.getClientRects().length > 0);
        getFocusable()[0]?.focus();

        const handleDialogKeys = (event) => {
            if (event.key === 'Escape') {
                setMobileIntelOpen(false);
                return;
            }
            if (event.key !== 'Tab') return;
            const focusable = getFocusable();
            if (!focusable.length) {
                event.preventDefault();
                return;
            }
            const first = focusable[0];
            const last = focusable.at(-1);
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        };
        document.addEventListener('keydown', handleDialogKeys);
        return () => {
            document.removeEventListener('keydown', handleDialogKeys);
            mobileIntelReturnFocusRef.current?.focus();
        };
    }, [mobileIntelOpen]);

    // Generic action dispatcher matching the existing platform protocol.
    const goldPending = Object.values(gameState.pendingGoldChoices || {}).some(n => n > 0);
    const sendAction = (type, payload = {}) => {
        if (getGameViewer(gameState, currentPlayerId).role !== 'participant') return;
        if (goldPending && type !== ACTIONS.PICK_GOLD_RESOURCE) {
            setErrorMsg(ERROR_MESSAGES.GOLD_PICK_PENDING);
            return;
        }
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
        red: React.createRef(),
        blue: React.createRef(),
        orange: React.createRef(),
        purple: React.createRef(),
    }), []);

    // ── Local UI state (not part of authoritative gameState) ──
    const [buildMode, setBuildMode] = useState(null);
    const [tradeOpen, setTradeOpen] = useState(false);
    const [devPrompt, setDevPrompt] = useState(null);
    const [resourceSubmission, setResourceSubmission] = useState(null);
    const [panelSubmission, setPanelSubmission] = useState(null);
    const panelSubmissionRef = useRef(null);
    const [panelError, setPanelError] = useState(null);
    const [resourceError, setResourceError] = useState(null);
    const [keyBindingsOpen, setKeyBindingsOpen] = useState(false);
    const sendPanelAction = (type, payload = {}) => {
        if (goldPending) return sendAction(type, payload);
        const previous = panelSubmissionRef.current;
        // BankTradeBody sends its already-validated batch in one synchronous loop.
        if (previous && !(type === ACTIONS.TRADE_WITH_BANK && previous.type === type)) return;
        const submission = recordPanelSubmission(previous, type, payload, gameState, currentPlayerId);
        panelSubmissionRef.current = submission;
        setPanelSubmission(submission);
        setPanelError(null);
        setErrorMsg('');
        sendAction(type, payload);
    };
    useEffect(() => {
        if (panelSubmission && (errorMsg || panelSubmissionSettled(panelSubmission, gameState, currentPlayerId))) {
            if (errorMsg) setPanelError({ type: panelSubmission.type, message: `${ERROR_MESSAGES[errorMsg] || errorMsg}${panelSubmission.type === ACTIONS.TRADE_WITH_BANK ? '。请以当前手牌为准，重新选择剩余交换。' : ''}` });
            panelSubmissionRef.current = null;
            setPanelSubmission(null);
        }
    }, [panelSubmission, gameState, currentPlayerId, errorMsg]);
    const [resourceNotice, setResourceNotice] = useState('');
    const [goldReceived, setGoldReceived] = useState({});
    const goldReceivedCount = Object.values(goldReceived).reduce((total, n) => total + n, 0);
    const stockMode = normalizeHiddenBank(gameState.settings?.hiddenBank ?? 'off');
    const bankStock = gameState.bank;
    const bankEmpty = Object.values(bankStock || {}).length > 0
        && Object.values(bankStock).every(n => n === 0 || n?.available === false);
    const plentyCount = bankEmpty ? 0 : stockMode !== 'off' ? 2
        : Math.min(2, Object.values(bankStock || {}).reduce((total, n) => total + n, 0));
    useEffect(() => {
        if (!resourceSubmission) return;
        const { kind, before } = resourceSubmission;
        const me = gameState.players?.find(p => p.id === currentPlayerId);
        const remaining = kind === 'gold' ? (gameState.pendingGoldChoices?.[currentPlayerId] || 0)
            : (me?.devCards || []).filter(c => c.type === kind).length;
        if (remaining < before) {
            if (kind === 'gold') {
                const resource = resourceSubmission.resource;
                if (me?.resources[resource] > resourceSubmission.resources[resource]) {
                    setGoldReceived(prev => ({ ...prev, [resource]: (prev[resource] || 0) + 1 }));
                }
            } else if (kind === DEV_CARDS.YEAR_OF_PLENTY && bankEmpty) {
                const gained = Object.entries(me?.resources || {}).filter(([r, n]) => n > resourceSubmission.resources[r]);
                setResourceNotice(`已领取${gained.map(([r, n]) => `${RES_LABEL_CH[r]}×${n - resourceSubmission.resources[r]}`).join('、')}，银行已空。`);
            }
            if (kind !== 'gold') setDevPrompt(null);
            setResourceSubmission(null);
        } else if (errorMsg) {
            setResourceError({ kind, message: ERROR_MESSAGES[errorMsg] || errorMsg });
            setResourceSubmission(null);
        }
    }, [resourceSubmission, gameState.players, gameState.pendingGoldChoices, currentPlayerId, errorMsg, bankEmpty]);
    // Closeable/reopenable modals. Each is auto-opened when its pending state
    // first appears, then the player can close and reopen from the turn button.
    // Auto-closes when the underlying pending state clears.
    const [discardOpen, setDiscardOpen] = useState(false);
    const [stealOpen, setStealOpen] = useState(false);
    const [goldOpen, setGoldOpen] = useState(false);

    // Pop the trade panel open ONCE when a new incoming offer appears, and close
    // it once the offer resolves — but otherwise leave it under the player's
    // control (they can close/reopen freely via the X and the trade card).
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
    // player is free to close and reopen via the turn button.
    const needsDiscard = typeof gameState.pendingDiscards?.[currentPlayerId] === 'number';
    const youAreStealer = !!gameState.pendingSteal
        && gameState.players?.[gameState.currentPlayerIndex]?.id === currentPlayerId;
    const goldOwed = gameState.phase !== PHASES.END_GAME && (gameState.pendingGoldChoices?.[currentPlayerId] ?? 0) > 0;
    const prevNeedsDiscardRef = useRef(false);
    const prevYouAreStealerRef = useRef(false);
    const prevGoldOwedRef = useRef(0);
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
    /** Close completed or terminal gold decisions and reset the next game's open trigger. */
    useEffect(() => {
        if (goldOwed && !prevGoldOwedRef.current) {
            setGoldOpen(true);
            setResourceNotice('');
            setGoldReceived({});
        } else if (!goldOwed && prevGoldOwedRef.current) {
            setGoldOpen(false);
            if (bankEmpty) {
                const me = gameState.players?.find(p => p.id === currentPlayerId);
                const tookOne = resourceSubmission?.kind === 'gold'
                    && me?.resources[resourceSubmission.resource] > resourceSubmission.resources[resourceSubmission.resource];
                const unfulfilled = prevGoldOwedRef.current - (tookOne ? 1 : 0);
                const message = unfulfilled > 0 ? `银行已空，剩余 ${unfulfilled} 张金矿资源无法领取。` : '银行已空，金矿选牌已结束。';
                setResourceNotice(prev => resourceSubmission?.kind === DEV_CARDS.YEAR_OF_PLENTY ? `${prev} ${message}` : message);
            }
        }
        prevGoldOwedRef.current = goldOwed ? gameState.pendingGoldChoices[currentPlayerId] : 0;
    }, [goldOwed, bankEmpty, gameState.pendingGoldChoices, gameState.players, currentPlayerId, resourceSubmission]);
    // Active flying-card descriptors. Cleared on each new roll trigger.
    const [flyingCards, setFlyingCards] = useState([]);
    const reducedMotion = useReducedMotion();

    // ── FlyingCards trigger ──
    // The engine emits `lastProduction = { seq, distributions }` on each
    // producing roll (matched to `diceRoll.seq`). When seq advances, wait for
    // the dice tumble to settle, then build descriptors using current DOM
    // geometry and hand them to FlyingCardsLayer.
    //
    // Depend on productionSeq and the motion preference, so other state broadcasts
    // (chat, opponent actions) don't re-run this effect — their cleanup would
    // otherwise cancel the auto-clear timeout mid-flight, leaving stale cards
    // pinned over the intel rail. Live state is read off `gameStateRef`.
    const gameStateRef = useRef(gameState);
    gameStateRef.current = gameState;

    const productionSeq = gameState?.lastProduction?.seq;
    const lastSeenSeqRef = useRef(productionSeq);
    // Track in-flight timeouts in a ref so re-renders don't accidentally cancel
    // them via useEffect cleanup. We only cancel them explicitly when a NEW
    // production seq arrives or reduced motion is enabled.
    const flyingTimeoutsRef = useRef({ startT: null, clearT: null });
    useEffect(() => {
        if (reducedMotion) {
            clearTimeout(flyingTimeoutsRef.current.startT);
            clearTimeout(flyingTimeoutsRef.current.clearT);
            setFlyingCards([]);
            lastSeenSeqRef.current = productionSeq;
            return undefined;
        }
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
            const svg = boardWrapperRef.current?.querySelector?.('.catan-map-svg');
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
    }, [productionSeq, playerSlotRefs, reducedMotion]);
    // End-game stats overlay — dismissible so players can inspect the final
    // board behind it; toggled back on via the turn button.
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
    const isYourTurn = gameState.phase !== PHASES.END_GAME && gameState.currentPlayerIndex === youSeatIndex;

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

    const turnAction = gameState.phase === PHASES.END_GAME
        ? { label: '战绩', title: '查看战绩', onClick: () => setEndStatsDismissed(false) }
        : goldPending
            ? goldOwed
                ? { label: '金矿', title: `领取金矿资源（剩余 ${gameState.pendingGoldChoices[currentPlayerId]} 张）`, onClick: () => setGoldOpen(true) }
                : { label: 'WAITING', title: '等待所有玩家完成金矿领取', disabled: true }
            : needsDiscard
                ? { label: '弃牌', title: `重新打开弃牌面板（需弃 ${gameState.pendingDiscards[currentPlayerId]} 张）`, onClick: () => setDiscardOpen(true) }
                : youAreStealer
                    ? { label: '偷牌', title: '重新打开偷牌面板', onClick: () => setStealOpen(true) }
                    : gameState.phase === PHASES.WAIT_DISCARD || (gameState.phase === PHASES.MOVE_ROBBER && !isYourTurn)
                        ? { label: 'WAITING', title: '等待其他玩家完成操作', disabled: true }
                        : null;

    const effectiveBuildMode = goldPending ? null : (isSetup && isYourTurn)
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
            // Preserve free-placement intent across delayed clicks / phase changes.
            // The server still decides whether a free road is legal.
            const payload = { q, r, edge };
            if (effectiveBuildMode === 'road-free') payload.free = true;
            sendAction(ACTIONS.BUILD_ROAD, payload);
            // Only clear manual buildMode; 'road-free' clears when engine exits ROAD_BUILDING.
            if (effectiveBuildMode === 'road') setBuildMode(null);
        }
    };

    const handlePlayDevCard = (card, index) => {
        if (goldPending) return;
        if (card.type === DEV_CARDS.ROAD_BUILDING) setBuildMode(null);
        if (card.type === DEV_CARDS.YEAR_OF_PLENTY || card.type === DEV_CARDS.MONOPOLY) {
            setErrorMsg('');
            setResourceError(null);
            setResourceNotice('');
            setDevPrompt({ cardType: card.type, index });
            return;
        }
        sendAction(ACTIONS.PLAY_DEV_CARD, { cardType: card.type });
    };

    const handleResourcePick = (picks) => {
        if (!devPrompt || resourceSubmission) return;
        const payload = devPrompt.cardType === DEV_CARDS.YEAR_OF_PLENTY
            ? { cardType: devPrompt.cardType, resources: picks }
            : { cardType: devPrompt.cardType, resource: picks[0] };
        setErrorMsg('');
        setResourceError(null);
        setResourceSubmission({ kind: devPrompt.cardType,
            resources: { ...gameState.players.find(p => p.id === currentPlayerId)?.resources },
            before: (gameState.players.find(p => p.id === currentPlayerId)?.devCards || []).filter(c => c.type === devPrompt.cardType).length });
        sendAction(ACTIONS.PLAY_DEV_CARD, payload);
    };

    const { player: youPlayer } = getGameViewer(gameState, currentPlayerId);
    const currentPlayerColor = youPlayer?.color || 'red';

    const currentPlayer = gameState.players?.[gameState.currentPlayerIndex ?? 0];
    const isYouCurrent = currentPlayer?.id === youPlayer?.id;

    // ── Map zoom / pan effects ────────────────────────────────────────────
    // Non-passive wheel listener (passive:false needed to call preventDefault).
    useEffect(() => {
        const el = boardWrapperRef.current;
        if (!el) return undefined;
        const onWheel = (e) => {
            if (e.target.closest('.catan-board-settings, .catan-robber-prompt')) return;
            e.preventDefault();
            const rect = el.getBoundingClientRect();
            const cx = e.clientX - rect.left;
            const cy = e.clientY - rect.top;
            const zoomIntensity = 0.03;
            const factor = e.deltaY < 0 ? 1 + zoomIntensity : 1 - zoomIntensity;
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

    // One finger pans the map; two fingers pan/pinch. Scroll starts outside the map.
    useEffect(() => {
        const el = boardWrapperRef.current;
        if (!el) return undefined;
        const onTouchMove = (e) => {
            if (e.touches.length === 1 && mapDragRef.current) {
                e.preventDefault();
                const { startX, startY, panX, panY } = mapDragRef.current;
                const dx = e.touches[0].clientX - startX;
                const dy = e.touches[0].clientY - startY;
                if (Math.hypot(dx, dy) > 5) mapDraggedRef.current = true;
                if (mapDraggedRef.current) setMapTransform(prev => ({ ...prev, x: panX + dx, y: panY + dy }));
            } else if (e.touches.length === 2 && mapPinchRef.current) {
                e.preventDefault();
                const t = e.touches;
                const newDist = Math.hypot(t[1].clientX - t[0].clientX, t[1].clientY - t[0].clientY);
                if (!newDist || !mapPinchRef.current.dist) return;
                const factor = newDist / mapPinchRef.current.dist;
                const rect = el.getBoundingClientRect();
                const cx = mapPinchRef.current.midX - rect.left;
                const cy = mapPinchRef.current.midY - rect.top;
                const midX = (t[0].clientX + t[1].clientX) / 2;
                const midY = (t[0].clientY + t[1].clientY) / 2;
                setMapTransform(prev => {
                    const s = Math.max(0.35, Math.min(4, prev.scale * factor));
                    const dx = (cx - prev.x) / prev.scale;
                    const dy = (cy - prev.y) / prev.scale;
                    return { scale: s, x: midX - rect.left - dx * s, y: midY - rect.top - dy * s };
                });
                mapDraggedRef.current = true;
                mapPinchRef.current = { dist: newDist, midX, midY };
            }
        };
        el.addEventListener('touchmove', onTouchMove, { passive: false });
        return () => el.removeEventListener('touchmove', onTouchMove);
    }, []);

    const handleMapMouseDown = (e) => {
        if (e.target.closest?.('.catan-robber-handle, .catan-robber-prompt') || e.button !== 0 || e.defaultPrevented) return;
        mapDraggedRef.current = false;
        mapDragRef.current = {
            startX: e.clientX, startY: e.clientY,
            panX: mapTransformRef.current.x, panY: mapTransformRef.current.y,
        };
    };
    // Capture-phase click intercept: if mousedown turned into a drag, swallow
    // the synthetic click so SVG placement handlers don't fire accidentally.
    const handleMapClickCapture = (e) => {
        if (e.target.closest('.catan-board-settings, .catan-robber-prompt')) return;
        if (mapDraggedRef.current) { mapDraggedRef.current = false; e.stopPropagation(); }
    };
    // Double-click anywhere on the board resets zoom/pan.
    const handleMapDoubleClick = (e) => {
        if (!e.target.closest('.catan-robber-handle, .catan-robber-prompt')) setMapTransform({ scale: 1, x: 0, y: 0 });
    };
    const handleMapTouchStart = (e) => {
        if (e.target.closest?.('.catan-robber-handle, .catan-robber-prompt')) {
            mapDragRef.current = null;
            mapPinchRef.current = null;
            return;
        }
        const t = e.touches;
        if (t.length === 2) {
            mapDragRef.current = null;
            mapDraggedRef.current = true;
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

    const settingsButton = (
        <div className="catan-nav-settings">
            <button type="button" popoverTarget="catan-settings-panel" aria-label="对局设置" title="对局设置"
                className="min-h-11 min-w-11 p-2 flex items-center justify-center text-neutral-600 bg-neutral-100 hover:bg-neutral-200 rounded-xl">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
                    <path d="M4 7h16M4 17h16" /><circle cx="9" cy="7" r="3" fill="currentColor" /><circle cx="15" cy="17" r="3" fill="currentColor" />
                </svg>
            </button>
        </div>
    );

    return (
        <div
            data-chrome="catan"
            className="catan-shell"
            style={{ minHeight: '100dvh', display: 'flex', '--catan-hub-width': isHubCollapsed ? '80px' : '370px' }}
        >
            <GameErrorBanner errorMsg={displayedError} />
            {resourceNotice && <div role="status" className="catan-resource-notice" style={{
                position: 'fixed', top: 8, left: '50%', transform: 'translateX(-50%)', zIndex: 70,
                width: 'max-content', maxWidth: 'calc(100vw - 16px)', display: 'flex', alignItems: 'center', gap: 8,
                padding: '4px 8px 4px 12px', background: HUD_PALETTE.cream, color: HUD_PALETTE.ink,
                border: `1px solid ${HUD_PALETTE.rule}`, borderRadius: 8, fontSize: 12,
            }}>
                <span>{resourceNotice}</span>
                <button type="button" aria-label="关闭资源提示" onClick={() => setResourceNotice('')}
                    style={{ width: 44, height: 44, flexShrink: 0, border: 0, background: 'transparent', color: 'inherit', cursor: 'pointer' }}>×</button>
            </div>}

            {/* ── LEFT + CENTER: nav + game canvas ── */}
            <div
                className="catan-stage-shell"
                inert={mobileIntelOpen ? true : undefined}
                aria-hidden={mobileIntelOpen || undefined}
                style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}
            >
                {/* Top nav (only spans left+center, not the hub) */}
                <div style={{ flexShrink: 0 }}>
                    <GameTopNav
                        gameDef={gameDef}
                        roomId={roomId}
                        isHost={isHost}
                        onEndGame={() => socket.emit(CLIENT_EVENTS.END_GAME)}
                        onRestartGame={() => socket.emit(CLIENT_EVENTS.RESTART_GAME)}
                        onBackToLobby={onBackToLobby}
                        boardFirst
                        onOpenKeyBindings={() => setKeyBindingsOpen(true)}
                        desktopActions={<>
                            {settingsButton}
                            <button type="button" className="catan-portrait-hub min-h-11 min-w-11 p-2 items-center justify-center text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-xl"
                                data-game-hub-trigger="" aria-label="打开聊天和规则" onClick={() => setMobileModalOpen(open => !open)}>
                                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" />
                                </svg>
                            </button>
                        </>}
                        actionsBeforeHub={
                            <>
                            <button
                                type="button"
                                onClick={openMobileIntel}
                                className="gl-intel-trigger min-h-11 min-w-11 p-2 items-center justify-center text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-xl transition-all active:scale-95"
                                aria-label="Open player and bank information"
                            >
                                <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                                    <circle cx="9" cy="7" r="4" />
                                    <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                                </svg>
                            </button>
                            {settingsButton}
                            </>
                        }
                        onOpenHub={() => setMobileModalOpen(open => !open)}
                    />
                    <div id="catan-settings-panel" popover="auto" aria-label="对局设置（只读）">
                        <SettingsSummary gameState={gameState} expanded />
                    </div>
                </div>

                {/* Game canvas — CSS grid: [intel | board] / [you | action] */}
                <div
                    ref={canvasRef}
                    className="catan-canvas"
                    data-game-focus
                    tabIndex={-1}
                    aria-label={turnAction?.disabled ? turnAction.title : '卡坦岛对局'}
                    style={{
                        flex: 1,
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
                    <div className="catan-intel-slot" style={{
                        padding: '16px 16px 8px',
                        overflow: 'hidden',
                        zIndex: 5,
                    }}>
                        <IntelRail
                            gameState={gameState}
                            currentPlayerId={currentPlayerId}
                            playerSlotRefs={playerSlotRefs}
                            hostId={initialRoomData?.hostId}
                            hideBank
                        />
                    </div>

                    {/* [row 0, col 1] Board area */}
                    <div
                        className="catan-board-slot"
                        ref={boardWrapperRef}
                        onMouseDown={handleMapMouseDown}
                        onClickCapture={handleMapClickCapture}
                        onDoubleClick={handleMapDoubleClick}
                        onTouchStart={handleMapTouchStart}
                        onTouchEnd={handleMapTouchEnd}
                        onTouchCancel={handleMapTouchEnd}
                        style={{
                            position: 'relative',
                            overflow: 'hidden',
                        }}
                    >
                        <div className="catan-board-header">
                        <div className="catan-turn-banner">
                            <TurnBanner gameState={gameState} currentPlayerId={currentPlayerId} />
                        </div>
                        <div className="catan-board-settings"
                            onPointerDown={event => event.stopPropagation()}
                            onMouseDown={event => event.stopPropagation()}
                            onTouchStart={event => event.stopPropagation()}
                            onTouchEnd={event => event.stopPropagation()}
                            onClick={event => event.stopPropagation()}
                            onDoubleClick={event => event.stopPropagation()}
                            onWheel={event => event.stopPropagation()}
                        >
                            <SettingsSummary gameState={gameState} />
                        </div>
                        </div>


                        {/* Zoom / pan layer — fills the full board cell.
                            The CSS transform is applied here; all absolutely-
                            positioned overlays (TurnBanner, banners, etc.) sit
                            outside this div and are unaffected by zoom. */}
                        <div className="catan-map-layer" style={{
                            position: 'absolute', inset: 0,
                            transform: `translate(${mapTransform.x}px, ${mapTransform.y}px) scale(${mapTransform.scale})`,
                            transformOrigin: '0 0',
                            cursor: 'grab',
                        }}>
                            <InteractiveBoard
                                gameState={gameState}
                                reducedMotion={reducedMotion}
                                buildMode={effectiveBuildMode}
                                currentPlayerColor={currentPlayerColor}
                                onPlaceSettlement={handlePlaceSettlement}
                                onPlaceCity={handlePlaceCity}
                                onPlaceRoad={handlePlaceRoad}
                                robberLayer={
                                    <RobberDragLayer
                                        gameState={gameState}
                                        currentPlayerId={currentPlayerId}
                                        sendAction={sendAction}
                                        svgRef={boardWrapperRef}
                                    />
                                }
                            />
                        </div>

                    </div>

                    {/* [row 1, col 0] Bank */}
                    <div className="catan-bank-slot" style={{
                        padding: '0 16px 16px',
                        zIndex: 5,
                    }}>
                        <BankCard bank={computeBank(gameState)} />
                    </div>

                    {/* [row 1, col 1] Action slot (BottomDock) */}
                    <div className="catan-dock-slot" style={{
                        padding: '0 16px 16px',
                    }}>
                        <BottomDock
                            reducedMotion={reducedMotion}
                            gameState={gameState}
                            currentPlayerId={currentPlayerId}
                            sendAction={sendAction}
                            buildMode={buildMode}
                            onSelectBuild={setBuildMode}
                            onBuyDevCard={() => sendAction(ACTIONS.BUY_DEV_CARD)}
                            onOpenTrade={() => setTradeOpen(true)}
                            onPlayDevCard={handlePlayDevCard}
                            turnAction={turnAction}
                        />
                    </div>

                    {/* Modals (overlay the entire canvas) */}
                    {/* Terminal states must not mount stale action dialogs over the results. */}
                    {gameState.phase !== PHASES.END_GAME && <>
                    {/* TradeModal visibility is driven purely by `tradeOpen`. An
                        incoming offer pops it open ONCE but never
                        traps the player — the X always closes, and the trade card
                        reopens it. */}
                    {tradeOpen && (
                        <TradeModal
                            gameState={gameState}
                            currentPlayerId={currentPlayerId}
                            sendAction={sendPanelAction}
                            onClose={() => { setTradeOpen(false); setPanelError(null); }}
                            error={panelError && [ACTIONS.PROPOSE_TRADE, ACTIONS.RESPOND_TRADE, ACTIONS.CANCEL_TRADE, ACTIONS.CONFIRM_TRADE, ACTIONS.TRADE_WITH_BANK].includes(panelError.type) ? panelError.message : ''}
                            onClearError={() => setPanelError(null)}
                            actionsBlocked={goldPending}
                            busy={!!panelSubmission}
                        />
                    )}

                    {discardOpen && (
                        <DiscardModal
                            gameState={gameState}
                            currentPlayerId={currentPlayerId}
                            sendAction={sendPanelAction}
                            onClose={() => { setDiscardOpen(false); setPanelError(null); }}
                            error={panelError?.type === ACTIONS.DISCARD_CARDS ? panelError.message : ''}
                            onClearError={() => setPanelError(null)}
                            busy={panelSubmission?.type === ACTIONS.DISCARD_CARDS}
                        />
                    )}

                    {stealOpen && (
                        <StealPicker
                            gameState={gameState}
                            currentPlayerId={currentPlayerId}
                            sendAction={sendPanelAction}
                            onClose={() => { setStealOpen(false); setPanelError(null); }}
                            error={panelError?.type === ACTIONS.STEAL_FROM ? panelError.message : ''}
                            onClearError={() => setPanelError(null)}
                            busy={panelSubmission?.type === ACTIONS.STEAL_FROM}
                        />
                    )}

                    {devPrompt?.cardType === DEV_CARDS.YEAR_OF_PLENTY && (
                        <ResourcePickerModal
                            title="丰收 (Year of Plenty)"
                            returnFocusSelector={'[data-dev-type="YEAR_OF_PLENTY"]'}
                            sub={plentyCount === 0 ? '银行已空' : plentyCount === 1 ? '银行只剩 1 张资源，可领取这 1 张'
                                : stockMode !== 'off' ? '选择 2 张资源（可重复）；银行总共仅剩 1 张时领取 1 张' : '从银行选 2 张资源'}
                            count={plentyCount}
                            stock={bankStock}
                            stockMode={stockMode}
                            busy={resourceSubmission?.kind === DEV_CARDS.YEAR_OF_PLENTY}
                            error={resourceError?.kind === DEV_CARDS.YEAR_OF_PLENTY ? resourceError.message : ''}
                            onClearError={() => setResourceError(null)}
                            onPick={handleResourcePick}
                            onCancel={() => { setDevPrompt(null); setResourceError(null); }}
                        />
                    )}
                    {devPrompt?.cardType === DEV_CARDS.MONOPOLY && (
                        <ResourcePickerModal
                            title="垄断 (Monopoly)"
                            returnFocusSelector={'[data-dev-type="MONOPOLY"]'}
                            sub="选 1 种资源，掠取所有对手手中的该资源"
                            count={1}
                            busy={resourceSubmission?.kind === DEV_CARDS.MONOPOLY}
                            error={resourceError?.kind === DEV_CARDS.MONOPOLY ? resourceError.message : ''}
                            onClearError={() => setResourceError(null)}
                            onPick={handleResourcePick}
                            onCancel={() => { setDevPrompt(null); setResourceError(null); }}
                        />
                    )}

                    {/* Fog Island: gold-pick modal — fires whenever YOU are
                        owed a pick, whether from a fog reveal during your road
                        placement or from a gold hex producing on a dice roll.
                        Closeable; reopen via the turn button while picks remain. */}
                    {goldOpen && goldOwed && (
                        <ResourcePickerModal
                            title="金矿产出 (Gold)"
                            sub={`${goldReceivedCount ? `已领取 ${goldReceivedCount} 张 · ` : ''}待领取 ${gameState.pendingGoldChoices[currentPlayerId]} 张 · 每次点击领取 1 张`}
                            count={bankEmpty ? 0 : 1}
                            stock={bankStock}
                            stockMode={stockMode}
                            received={goldReceived}
                            busy={resourceSubmission?.kind === 'gold'}
                            error={resourceError?.kind === 'gold' ? resourceError.message : ''}
                            onClearError={() => setResourceError(null)}
                            onPick={(picks) => {
                                if (resourceSubmission) return;
                                setErrorMsg('');
                                setResourceError(null);
                                setResourceSubmission({ kind: 'gold', resource: picks[0], resources: { ...youPlayer.resources }, before: gameState.pendingGoldChoices[currentPlayerId] });
                                sendAction(ACTIONS.PICK_GOLD_RESOURCE, { resource: picks[0] });
                            }}
                            onCancel={() => { setGoldOpen(false); setResourceError(null); }}
                            cancelLabel="暂时关闭"
                        />
                    )}
                    </>}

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
                    {keyBindingsOpen && <KeyBindingsModal onClose={() => setKeyBindingsOpen(false)} />}
                </div>
            </div>{/* end flex-column (nav + canvas) */}

            {mobileIntelOpen && (
                <div
                    ref={mobileIntelDialogRef}
                    className="catan-mobile-intel-dialog"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="catan-mobile-intel-title"
                >
                    <button
                        type="button"
                        className="catan-mobile-intel-backdrop"
                        onClick={() => setMobileIntelOpen(false)}
                        aria-hidden="true"
                        tabIndex={-1}
                    />
                    <aside className="catan-mobile-intel-sheet">
                        <header className="catan-mobile-intel-header">
                            <h2 id="catan-mobile-intel-title">Players &amp; bank</h2>
                            <button
                                type="button"
                                className="catan-mobile-intel-close"
                                onClick={() => setMobileIntelOpen(false)}
                                aria-label="Close player and bank information"
                            >×</button>
                        </header>
                        <div className="catan-mobile-intel-content">
                            <IntelRail gameState={gameState} currentPlayerId={currentPlayerId} hostId={initialRoomData?.hostId} />
                        </div>
                    </aside>
                </div>
            )}

            {/* Hub shares the xl (1280px) breakpoint and stays above game HUD/modals. */}
            <div
                inert={mobileIntelOpen ? true : undefined}
                aria-hidden={mobileIntelOpen || undefined}
                style={{ position: 'relative', zIndex: 70 }}
                className={`catan-hub-slot flex-shrink-0 transition-[width] duration-300 ease-in-out w-0 ${isHubCollapsed ? 'xl:w-20' : 'xl:w-[370px]'
                    }`}
            >
                <GameHub
                    chatLog={chatLog}
                    currentPlayerId={currentPlayerId}
                    chatContainerRef={chatContainerRef}
                    onSendChat={sendChat}
                    rules={rules}
                    isMobileModalOpen={mobileModalOpen}
                    setMobileModalOpen={setMobileModalOpen}
                    isCollapsed={isHubCollapsed}
                    setIsCollapsed={setIsHubCollapsed}
                    boardFirst
                    desktopMediaQuery="(min-width: 1280px) and (orientation: landscape)"
                    showMobileTrigger={false}
                />
            </div>
        </div>
    );
}
