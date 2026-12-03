// ─── Catan engine — thin shell ───────────────────────────────────────────
// Owns initializeGame, the action dispatch table, per-viewer redaction
// (getStateForPlayer) and the platform timer hooks. All phase logic lives in
// the sibling modules:
//
//   engineHelpers.js  shared utilities (bags, costs, victory, phase stack)
//   setupPhase.js     snake-order opening placement
//   turnLoop.js       dice / production / discard / robber / end turn
//   buildDev.js       build road–settlement–city + dev cards
//   trading.js        bank & player trades
//   fogGold.js        Fog Island reveal + gold picks
//   turnTimer.js      per-phase deadlines + timeout auto-resolution

import {
    PHASES, PHASE_ACTIONS, ACTIONS, ERRORS, TERRAINS, PLAYER_COLOR_ORDER,
} from '../shared/constants.js';
import { generateBoard } from './mapGenerator.js';
import { defaultVariants, normalizeHiddenBank } from '../shared/variants.js';
import { createDiceBalance } from '../shared/balancedDice.js';
import { bucketize } from '../shared/bankVisibility.js';
import {
    emptyResourceBag, emptyEcon, initialBank, initialDevDeck, finalizeAction,
} from './engineHelpers.js';
import { handlePlaceSettlement, handlePlaceRoad } from './setupPhase.js';
import {
    handleRollDice, handleDiscardCards, handleMoveRobber, handleStealFrom,
    handleEndTurn,
} from './turnLoop.js';
import {
    handleBuildRoad, handleBuildSettlement, handleBuildCity,
    handleBuyDevCard, handlePlayDevCard,
} from './buildDev.js';
import {
    handleTradeWithBank, handleProposeTrade, handleRespondTrade,
    handleConfirmTrade, handleCancelTrade, computeBankRatesFor,
} from './trading.js';
import { handlePickGoldResource, settleGoldShortage, hasPendingGold } from './fogGold.js';
import { setTurnDeadline, resolveTimeout } from './turnTimer.js';

const OPENING_MESSAGE = '游戏即将开始 — 第 1 轮摆放';

/** Settle an expired shared main budget: complete free roads, yield to gold, then end the turn. */
function refreshWaitingTimer(gameState, opts) {
    setTurnDeadline(gameState, opts);
    const messages = [];
    while ((gameState.phase === PHASES.ROAD_BUILDING || gameState.phase === PHASES.MAIN_PHASE)
        && !hasPendingGold(gameState) && gameState.turnTimer?.status === 'expired') {
        const continuation = resolveTimeout(gameState, opts.rng ?? Math.random);
        if (continuation?.error) throw new Error(continuation.error);
        messages.push(...(continuation?.chatMessages || []), ...settleGoldShortage(gameState));
        setTurnDeadline(gameState, opts);
    }
    return messages;
}

// Map an exact bank/dev-deck count to its broadcast representation under the
// chosen hide mode. Used by getStateForPlayer; see that comment for shapes.
function redactBankCount(n, mode) {
    if (mode === 'half-hidden') {
        const b = bucketize(n);
        return { available: b.available, bucket: b.idx, label: b.label };
    }
    // 'fully-hidden' (or any other non-'off' truthy value): null = some/hidden, 0 = empty
    return n > 0 ? null : 0;
}

class CatanEngine {
    /**
     * @param {Array<{playerId:string, name:string}>} players
     * @param {object} [roomData]                Pulls roomData.settings.catan for Phase 11.5 variants.
     * @param {object} [opts]
     * @param {() => number} [opts.rng]          Injectable RNG (defaults to Math.random) — used to pick the random starting player.
     */
    initializeGame(players, roomData = {}, { rng = Math.random } = {}) {
        const settings = { ...defaultVariants(), ...(roomData?.settings?.catan ?? {}) };
        const { redTokensNotAdjacent, map: mapVariant } = settings;

        const { map, ports, robberHex } = generateBoard({
            variant: mapVariant,
            redTokensNotAdjacent,
            rng,
        });

        const N = players.length;
        const startPlayerIndex = Math.floor(rng() * N);

        const state = {
            phase: PHASES.SETUP_ROUND_1,
            phaseStack: [],
            map,
            ports,
            robberHex,
            settlements: [],
            cities: [],
            roads: [],
            bank: initialBank(),
            devDeck: initialDevDeck(rng),
            diceRoll: null,
            // Balanced-dice tracker — present only when the variant is on. The
            // roll histogram is public (every roll is announced anyway).
            ...(settings.balancedDice ? { diceBalance: createDiceBalance() } : {}),
            turnFlags: { hasRolled: false, devCardPlayed: false },
            longestRoad: { holderId: null, length: 0 },
            largestArmy: { holderId: null, count: 0 },
            settings,
            // ── Game stats (Phase 9.5) ────────────────────────────────────
            // Recorded throughout the game and surfaced at END_GAME via
            // `endGameStats` (computed by finalizeAction).
            stats: {
                diceRolls: [],                                    // [{ d1, d2, total }]
                production: Object.fromEntries(                   // pid → resource bag
                    players.map(p => [p.playerId, emptyResourceBag()])
                ),
                blocked: Object.fromEntries(                      // pid → robber-blocked production
                    players.map(p => [p.playerId, emptyResourceBag()])
                ),
                econ: Object.fromEntries(                         // pid → economy counters
                    players.map(p => [p.playerId, emptyEcon()])
                ),
            },
            endGameStats: null,
            players: players.map((p, idx) => ({
                id: p.playerId,
                name: p.name,
                seatIndex: idx,
                color: PLAYER_COLOR_ORDER[idx % PLAYER_COLOR_ORDER.length],
                score: 0,
                resources: emptyResourceBag(),
                devCards: [],
                playedDevCards: [],
                knightsPlayed: 0,
                ports: [],
                piecesLeft: { ROAD: 15, SETTLEMENT: 5, CITY: 4 },
            })),
            winnerId: null,
            winnerIds: [],
            startPlayerIndex,
            currentPlayerIndex: startPlayerIndex,
            pendingSetupRoad: null,
            turnDeadline: null,            // set just below from the turn-limit setting
            turnTimer: null,               // authoritative shared countdown state
            turnTimerStack: [],            // paused Catan phase ancestry, never broadcast
            turnTimerContext: null,        // which waiting context the deadline belongs to
            // Opening chat record: legacy text plus a descriptor each viewer renders in their language.
            message: OPENING_MESSAGE,
            messageDescriptor: { code: 'catan.started', params: {}, text: OPENING_MESSAGE },
        };
        setTurnDeadline(state);            // arm the opening setup deadline if limited
        return state;
    }

    /** Recompute gameState.turnDeadline for the current phase (platform hook). */
    refreshTurnDeadline(gameState, opts = {}) {
        setTurnDeadline(gameState, opts);
    }

    /**
     * Timeout hook: resolve the waiting phase and finish an exhausted shared main budget,
     * yielding to any pending gold choice. Returns public/private notifications,
     * or null when nothing remains to resolve.
     */
    processTimeout(gameState, { rng = Math.random, nowMs = Date.now() } = {}) {
        const result = resolveTimeout(gameState, rng);
        if (result && result.chatMessages) {
            result.chatMessages.push(...settleGoldShortage(gameState));
        }
        if (result && result.success) {
            gameState.message = '';
            delete gameState.messageDescriptor;
        }
        const continuation = refreshWaitingTimer(gameState, { nowMs, rng });
        if (result && continuation.length) result.chatMessages = [...(result.chatMessages || []), ...continuation];
        return result;
    }

    /**
     * Per-viewer redaction (Phase 9). Called by GameDispatcher.getStateForPlayer
     * before broadcasting. Redacts:
     *   • Opponent resources → zero bag + `cardCount` total
     *   • Opponent devCards  → empty array + `devCardCount` (unplayed cards)
     *     (playedDevCards / knightsPlayed stay public — they were announced when played)
     *   • devDeck contents   → top-level `devDeckRemaining` count, devDeck dropped
     *   • pendingTrade       → only visible to proposer, listed targets, or all if
     *                          targetIds is null (broadcast)
     * Spectators (viewerId == null) get opponent-view for all players.
     */
    getStateForPlayer(gameState, viewerId) {
        if (!gameState) return gameState;
        const out = { ...gameState };
        // Only the active clock is public; phase ancestry remains engine bookkeeping.
        if (gameState.turnTimer) out.turnTimer = { ...gameState.turnTimer };
        delete out.turnTimerStack;
        delete out.turnTimerContext;
        delete out.turnTimerPaused;
        // Discard the obsolete picker limits, including from restored snapshots.
        delete out.resourceChoiceLimits;

        // Top-level deck redaction.
        out.devDeckRemaining = gameState.devDeck?.length || 0;
        delete out.devDeck;

        // Hidden Bank variant: redact bank stock and dev-deck remaining per
        // the room's chosen mode. Engine bookkeeping in gameState.bank stays
        // intact; only the broadcast is redacted, so the hide is a real
        // privacy gate (no leak via dev tools).
        //
        //   off          → no change (exact numbers)
        //   half-hidden  → { available, bucket, label } — e.g. { bucket: 3, label: '10-14' }
        //   fully-hidden → null (some, count hidden) or 0 (verifiably empty)
        //
        // normalizeHiddenBank maps legacy values (boolean schema, old
        // 'range'/'full' enum names) onto the canonical enum.
        const hideMode = normalizeHiddenBank(gameState.settings?.hiddenBank ?? 'off');
        if (hideMode !== 'off') {
            const bag = gameState.bank || {};
            const redacted = {};
            for (const k of Object.keys(bag)) {
                redacted[k] = redactBankCount(bag[k] || 0, hideMode);
            }
            out.bank = redacted;
            out.devDeckRemaining = redactBankCount(out.devDeckRemaining || 0, hideMode);
        }

        // Fog Island: strip what's hidden under each fog tile before broadcast
        // so clients can't peek at the underlying terrain/number until reveal.
        if (gameState.map?.some?.(t => t.terrain === TERRAINS.FOG)) {
            out.map = gameState.map.map(t => {
                if (t.terrain !== TERRAINS.FOG) return t;
                const { hiddenTerrain, hiddenNumber, ...visible } = t;
                return visible;
            });
        }

        // Mid-game running stats (dice history + per-player production) are
        // engine-only bookkeeping. Players see the consolidated `endGameStats`
        // when the game ends — no need to leak running totals mid-game.
        delete out.stats;

        // Per-player redaction.
        out.players = gameState.players.map(p => {
            if (p.id === viewerId) {
                // Self → unfiltered, plus per-resource bank rates so the trade
                // UI can display the player's actual port ratios.
                return { ...p, bankRates: computeBankRatesFor(gameState, p) };
            }
            const cardCount = Object.values(p.resources || {}).reduce((a, b) => a + b, 0);
            return {
                ...p,
                resources: emptyResourceBag(),
                cardCount,
                devCards: [],
                devCardCount: (p.devCards || []).length,
            };
        });

        // pendingTrade visibility.
        if (out.pendingTrade) {
            const t = out.pendingTrade;
            const visible = t.proposerId === viewerId
                || t.targetIds === null
                || (Array.isArray(t.targetIds) && t.targetIds.includes(viewerId));
            if (!visible) delete out.pendingTrade;
        }

        return out;
    }

    /** Apply a legal action and refresh budgets for server and dev-replay callers alike. */
    processAction(gameState, playerId, action, opts = {}) {
        opts = { ...opts, nowMs: opts.nowMs ?? Date.now() };
        const result = finalizeAction(gameState, this._dispatchAction(gameState, playerId, action, opts));
        // Check the remaining bank only after the action has paid ordinary resources.
        if (result && result.success) {
            const shortage = settleGoldShortage(gameState);
            if (shortage.length) {
                result.chatMessages = [...(result.chatMessages || []), ...shortage];
            }
            // Clear the initial setup message so useGameState.appendStateMessage
            // doesn't re-append it to chat after every action (Catan uses the
            // chatMessages array for action log entries; message stays stale otherwise).
            gameState.message = '';
            delete gameState.messageDescriptor;
            result.chatMessages = [...(result.chatMessages || []), ...refreshWaitingTimer(gameState, opts)];
        }
        return result;
    }

    /** Validate phase, ownership and payload before dispatching the normal game handler. */
    _dispatchAction(gameState, playerId, action, { rng = Math.random } = {}) {
        // ── pre-gate ─────────────────────────────────────────────────
        if (!action || typeof action !== 'object' || typeof action.type !== 'string') {
            return { error: ERRORS.WRONG_PHASE };
        }
        const allowed = PHASE_ACTIONS[gameState.phase] || [];
        if (!allowed.includes(action.type)) {
            return { error: ERRORS.WRONG_PHASE };
        }
        // Gold is an interrupt for everyone; resume the underlying phase only
        // after all owed picks resolve (or shortage settlement clears them).
        if (hasPendingGold(gameState) && action.type !== ACTIONS.PICK_GOLD_RESOURCE) {
            return { error: ERRORS.GOLD_PICK_PENDING };
        }

        // DISCARD_CARDS is the only action that any player (in pendingDiscards)
        // may submit out-of-turn during WAIT_DISCARD.
        if (action.type === ACTIONS.DISCARD_CARDS) {
            const player = gameState.players.find(p => p.id === playerId);
            if (!player) return { error: ERRORS.NOT_YOUR_TURN };
            return handleDiscardCards(gameState, player, action.payload);
        }

        // RESPOND_TRADE is also out-of-turn — only the proposer is the current
        // player; responders are opponents who must be allowed to accept/reject.
        if (action.type === ACTIONS.RESPOND_TRADE) {
            const responder = gameState.players.find(p => p.id === playerId);
            if (!responder) return { error: ERRORS.NOT_YOUR_TURN };
            return handleRespondTrade(gameState, responder, action.payload);
        }

        // PICK_GOLD_RESOURCE is also out-of-turn — any player owed a gold pick
        // resolves it independently (a single roll on a gold hex can owe
        // picks to multiple players).
        if (action.type === ACTIONS.PICK_GOLD_RESOURCE) {
            const player = gameState.players.find(p => p.id === playerId);
            if (!player) return { error: ERRORS.NOT_YOUR_TURN };
            return handlePickGoldResource(gameState, player, action.payload);
        }

        const current = gameState.players[gameState.currentPlayerIndex];
        if (!current || current.id !== playerId) {
            return { error: ERRORS.NOT_YOUR_TURN };
        }

        // ── setup sub-state gating ───────────────────────────────────
        const isSetup = gameState.phase === PHASES.SETUP_ROUND_1
            || gameState.phase === PHASES.SETUP_ROUND_2;
        if (isSetup) {
            if (action.type === ACTIONS.PLACE_SETTLEMENT && gameState.pendingSetupRoad !== null) {
                return { error: ERRORS.MUST_PLACE_ROAD };
            }
            if (action.type === ACTIONS.PLACE_ROAD && gameState.pendingSetupRoad === null) {
                return { error: ERRORS.MUST_PLACE_SETTLEMENT };
            }
        }

        // ── dispatch ─────────────────────────────────────────────────
        if (action.type === ACTIONS.PLACE_SETTLEMENT) {
            return handlePlaceSettlement(gameState, current, action.payload);
        }
        if (action.type === ACTIONS.PLACE_ROAD) {
            return handlePlaceRoad(gameState, current, action.payload);
        }
        if (action.type === ACTIONS.ROLL_DICE) {
            return handleRollDice(gameState, current, { rng });
        }
        if (action.type === ACTIONS.MOVE_ROBBER) {
            return handleMoveRobber(gameState, current, action.payload, { rng });
        }
        if (action.type === ACTIONS.STEAL_FROM) {
            return handleStealFrom(gameState, current, action.payload, { rng });
        }
        if (action.type === ACTIONS.BUILD_ROAD) {
            return handleBuildRoad(gameState, current, action.payload);
        }
        if (action.type === ACTIONS.BUILD_SETTLEMENT) {
            return handleBuildSettlement(gameState, current, action.payload);
        }
        if (action.type === ACTIONS.BUILD_CITY) {
            return handleBuildCity(gameState, current, action.payload);
        }
        if (action.type === ACTIONS.BUY_DEV_CARD) {
            return handleBuyDevCard(gameState, current);
        }
        if (action.type === ACTIONS.PLAY_DEV_CARD) {
            return handlePlayDevCard(gameState, current, action.payload, { rng });
        }
        if (action.type === ACTIONS.TRADE_WITH_BANK) {
            return handleTradeWithBank(gameState, current, action.payload);
        }
        if (action.type === ACTIONS.PROPOSE_TRADE) {
            return handleProposeTrade(gameState, current, action.payload);
        }
        if (action.type === ACTIONS.CONFIRM_TRADE) {
            return handleConfirmTrade(gameState, current, action.payload);
        }
        if (action.type === ACTIONS.CANCEL_TRADE) {
            return handleCancelTrade(gameState, current);
        }
        if (action.type === ACTIONS.END_TURN) {
            return handleEndTurn(gameState);
        }
        return { error: ERRORS.WRONG_PHASE };
    }
}

export default new CatanEngine();
