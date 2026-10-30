import React, { useState, useMemo, useEffect, useLayoutEffect } from 'react';
import { ArrowLeftRight, Search } from 'lucide-react';
import { useParams } from 'react-router';
import { socket } from '@services/socket';
import { CLIENT_EVENTS } from '@shared/events';
import { useIdentity } from '@hooks/useIdentity';
import { useGameState } from '@hooks/useGameState';
import { getGameViewer } from '@shared/game-viewer.js';
import { GameLayout } from '@/components/game/GameLayout';
import { ACTION_TYPES, FLAG_STATUS, TROOP_SUITS, TACTICS_TYPES, GAME_CONFIG } from '@games/battle-line/shared/constants';
import { Battlefield } from './components/Battlefield';
import { Card } from './components/Card';
import { HandScroll } from './components/HandScroll';
import { battleLineOverlayOpen, focusBattleLineControl, handleBattleLineKeyDown, syncBattleLineTabStops } from './keyboard-controls.js';
import { KeyBindingsContent } from './KeyBindingsContent';
import './battle-line.css';
import rulebookUrl from '../BattleLineRules.pdf?url';
import cardBack from './assets/CardBack.svg';
import tacticsCardBack from './assets/TacticsCardBack.svg';
import { PLAYER_COLORS } from '@shared/constants';
// Removed ScoutOverlay import

/**
 * BATTLE LINE - PREMIUM TABLETOP RE-IMAGINATION
 */

export default function BattleLineBoard({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
    const { roomId } = useParams();
    const playerId = useIdentity();
    const isHost = initialRoomData?.hostId === playerId;

    const {
        gameState,
        errorEvent,
        setErrorMsg,
        chatLog,
        chatContainerRef,
        sendChat
    } = useGameState({
        roomId,
        gameId: gameDef.id,
        initialGameState,
        onBackToLobby,
        onBackToRoom
    });

    const [selectedCardIdx, setSelectedCardIdx] = useState(null);
    const mainActionRef = React.useRef(null);
    const boardRef = React.useRef(null), actionsRef = React.useRef(null);
    const ownsFocusRef = React.useRef(false);
    const [dockSide, setDockSide] = useState('right');
    const [showOverview, setShowOverview] = useState(true);
    const [selectedFlagIdx, setSelectedFlagIdx] = useState(null);
    const [isDiscardSelected, setIsDiscardSelected] = useState(false);
    const [claimingFlagIdx, setClaimingFlagIdx] = useState(null);
    const [selectedDeck, setSelectedDeck] = useState(null); // 'TROOP' | 'TACTICS' | null
    const [scoutDrawCounts, setScoutDrawCounts] = useState({ troop: 0, tactics: 0 });
    const [scoutReturnIdx, setScoutReturnIdx] = useState(null);
    const [redeployTarget, setRedeployTarget] = useState(null); // { type: 'FLAG'|'DISCARD', index?: number }
    const [pendingRedeploySource, setPendingRedeploySource] = useState(null); // { flagIndex, cardIndex }
    const [pendingDeserterTarget, setPendingDeserterTarget] = useState(null); // { flagIndex, cardIndex }
    const [pendingTraitorSource, setPendingTraitorSource] = useState(null); // { flagIndex, cardIndex }
    const [traitorTarget, setTraitorTarget] = useState(null); // { type: 'FLAG', index: number }

    const isTacticsMode = gameState?.mode === 'TACTICS';
    const isMyTurn = gameState?.turn === playerId;
    const isDrawingPhase = gameState?.subPhase === 'DRAWING' && isMyTurn;
    const isGuileResolving = gameState?.phase === 'PLAYING' && gameState?.subPhase === 'RESOLVING_GUILE' && isMyTurn;
    const scoutAction = isGuileResolving && gameState?.guileAction?.type === 'SCOUT' ? gameState?.guileAction : null;
    const redeployAction = isGuileResolving && gameState?.guileAction?.type === 'REDEPLOY' ? gameState?.guileAction : null;
    const deserterAction = isGuileResolving && gameState?.guileAction?.type === 'DESERTER' ? gameState?.guileAction : null;
    const traitorAction = isGuileResolving && gameState?.guileAction?.type === 'TRAITOR' ? gameState?.guileAction : null;

    const { role: viewerRole, player: myPlayer } = getGameViewer(gameState, playerId);
    const boardPlayerId = myPlayer ? playerId : Object.keys(gameState?.players ?? {})[0];
    const canAct = Boolean(myPlayer && isMyTurn && gameState?.phase === 'PLAYING');

    useLayoutEffect(() => { syncBattleLineTabStops([boardRef.current, actionsRef.current]); });
    useEffect(() => {
        const trackFocus = event => {
            const roots = [boardRef.current, actionsRef.current].filter(Boolean);
            ownsFocusRef.current = roots.some(root => root.contains(event.target));
            const control = event.target.closest?.('[data-bl-group]');
            if (ownsFocusRef.current && control && !control.disabled) focusBattleLineControl(control, roots);
        };
        document.addEventListener('focusin', trackFocus);
        return () => document.removeEventListener('focusin', trackFocus);
    }, []);
    const keyboardGroup = scoutAction?.step === 'DRAWING' ? 'decks'
        : scoutAction ? 'hand'
            : isGuileResolving ? (gameState.guileAction.step === 'SELECT_DESTINATION' ? 'flags' : 'targets')
                : isDrawingPhase ? 'decks' : gameState?.subPhase === 'CLAIMING' ? 'flags' : 'hand';
    useEffect(() => {
        if (!canAct || !ownsFocusRef.current || battleLineOverlayOpen(document)) return;
        const roots = [boardRef.current, actionsRef.current];
        const choices = syncBattleLineTabStops(roots);
        const next = choices.find(control => control.dataset.blGroup === keyboardGroup);
        if (next) focusBattleLineControl(next, roots);
        else if (mainActionRef.current && !mainActionRef.current.disabled) mainActionRef.current.focus({ preventScroll: true });
    }, [canAct, keyboardGroup, gameState?.subPhase, gameState?.guileAction?.step]);

    useEffect(() => {
        if (scoutAction?.step === 'DRAWING') {
            setScoutDrawCounts({ troop: 0, tactics: 0 });
        }
        setScoutReturnIdx(null);
        if (!redeployAction) {
            setRedeployTarget(null);
            setPendingRedeploySource(null);
        }
        if (!deserterAction) {
            setPendingDeserterTarget(null);
        }
        if (!traitorAction) {
            setPendingTraitorSource(null);
            setTraitorTarget(null);
        }
        if (redeployAction?.step === 'SELECT_DESTINATION') {
            setPendingRedeploySource(null);
        }
        if (traitorAction?.step === 'SELECT_DESTINATION') {
            setPendingTraitorSource(null);
        }
    }, [scoutAction?.step, redeployAction, deserterAction, traitorAction]);

    const opponentId = gameState?.players ? Object.keys(gameState.players).find(id => id !== boardPlayerId) : null;
    const selectedCard = selectedCardIdx !== null ? myPlayer?.hand?.[selectedCardIdx] : null;
    const isGuileSelected = selectedCard?.type === TACTICS_TYPES.GUILE;

    // --- Core Action Handlers (Moved up for scoping) ---

    const confirmScoutDraw = () => {
        socket.emit(CLIENT_EVENTS.GAME_ACTION, {
            type: ACTION_TYPES.RESOLVE_GUILE,
            payload: { drawSet: scoutDrawCounts }
        });
        setScoutDrawCounts({ troop: 0, tactics: 0 });
    };

    const confirmScoutReturn = () => {
        if (scoutReturnIdx === null) return;
        socket.emit(CLIENT_EVENTS.GAME_ACTION, {
            type: ACTION_TYPES.RESOLVE_GUILE,
            payload: { handIndex: scoutReturnIdx }
        });
        setScoutReturnIdx(null);
    };

    const confirmDeserterTarget = () => {
        if (!pendingDeserterTarget) return;
        socket.emit(CLIENT_EVENTS.GAME_ACTION, {
            type: ACTION_TYPES.RESOLVE_GUILE,
            payload: { flagIndex: pendingDeserterTarget.flagIndex, cardIndex: pendingDeserterTarget.cardIndex }
        });
        setPendingDeserterTarget(null);
    };

    const confirmRedeploySource = () => {
        if (!pendingRedeploySource) return;
        socket.emit(CLIENT_EVENTS.GAME_ACTION, {
            type: ACTION_TYPES.RESOLVE_GUILE,
            payload: { flagIndex: pendingRedeploySource.flagIndex, cardIndex: pendingRedeploySource.cardIndex }
        });
        setPendingRedeploySource(null);
    };

    const confirmTraitorSource = () => {
        if (!pendingTraitorSource) return;
        socket.emit(CLIENT_EVENTS.GAME_ACTION, {
            type: ACTION_TYPES.RESOLVE_GUILE,
            payload: { flagIndex: pendingTraitorSource.flagIndex, cardIndex: pendingTraitorSource.cardIndex }
        });
        setPendingTraitorSource(null);
    };

    const handleTraitorMove = (targetIdx) => {
        if (!isMyTurn || traitorAction?.step !== 'SELECT_DESTINATION') return;
        socket.emit(CLIENT_EVENTS.GAME_ACTION, {
            type: ACTION_TYPES.RESOLVE_GUILE,
            payload: { destinationFlagIndex: targetIdx }
        });
        setTraitorTarget(null);
    };

    const handleRedeployMove = (targetIdx) => {
        if (!isMyTurn || redeployAction?.step !== 'SELECT_DESTINATION') return;
        socket.emit(CLIENT_EVENTS.GAME_ACTION, {
            type: ACTION_TYPES.RESOLVE_GUILE,
            payload: { destinationFlagIndex: targetIdx }
        });
    };

    const handleRedeployDiscard = () => {
        if (!isMyTurn || redeployAction?.step !== 'SELECT_DESTINATION') return;
        socket.emit(CLIENT_EVENTS.GAME_ACTION, {
            type: ACTION_TYPES.RESOLVE_GUILE,
            payload: { isDiscard: true }
        });
    };

    const confirmDraw = () => {
        if (!isDrawingPhase) return;
        if (!selectedDeck) {
            setErrorMsg('请先选择一个牌库（部队牌或技能牌）进行抽牌。');
            return;
        }
        socket.emit(CLIENT_EVENTS.GAME_ACTION, {
            type: ACTION_TYPES.DRAW_CARD,
            payload: { deckType: selectedDeck }
        });
        setSelectedDeck(null);
    };

    const handleClaim = (idx) => {
        socket.emit(CLIENT_EVENTS.GAME_ACTION, {
            type: ACTION_TYPES.CLAIM_FLAG,
            payload: { flagIndex: idx }
        });
    };

    const handleEndTurn = () => {
        socket.emit(CLIENT_EVENTS.GAME_ACTION, {
            type: ACTION_TYPES.END_TURN
        });
    };

    const handleConfirmPlacement = () => {
        if (selectedCardIdx !== null && selectedFlagIdx !== null) {
            const card = myPlayer?.hand[selectedCardIdx];
            if (card?.type === TACTICS_TYPES.GUILE) {
                socket.emit(CLIENT_EVENTS.GAME_ACTION, {
                    type: ACTION_TYPES.PLAY_GUILE,
                    payload: { cardIndex: selectedCardIdx }
                });
                setSelectedCardIdx(null);
                setSelectedFlagIdx(null);
                return;
            }
            socket.emit(CLIENT_EVENTS.GAME_ACTION, {
                type: ACTION_TYPES.PLAY_CARD,
                payload: {
                    cardIndex: selectedCardIdx,
                    flagIndex: selectedFlagIdx
                }
            });
            setSelectedCardIdx(null);
            setSelectedFlagIdx(null);
        } else if (selectedCardIdx !== null && isDiscardSelected) {
            socket.emit(CLIENT_EVENTS.GAME_ACTION, {
                type: ACTION_TYPES.DISCARD_CARD,
                payload: {
                    cardIndex: selectedCardIdx
                }
            });
            setSelectedCardIdx(null);
            setIsDiscardSelected(false);
        } else if (selectedCardIdx !== null) {
            const card = myPlayer?.hand[selectedCardIdx];
            if (card?.type === TACTICS_TYPES.GUILE) {
                socket.emit(CLIENT_EVENTS.GAME_ACTION, {
                    type: ACTION_TYPES.PLAY_GUILE,
                    payload: { cardIndex: selectedCardIdx }
                });
                setSelectedCardIdx(null);
            }
        }
    };

    const handleMainAction = () => {
        if (!canAct) return;

        if (scoutAction?.step === 'DRAWING') {
            if (scoutDrawCounts.troop + scoutDrawCounts.tactics < Math.min(3, (gameState.troopDeck?.length || 0) + (gameState.tacticsDeck?.length || 0))) return;
            confirmScoutDraw();
        } else if (scoutAction?.step === 'RETURNING_FIRST' || scoutAction?.step === 'RETURNING_SECOND') {
            if (scoutReturnIdx === null) return;
            confirmScoutReturn();
        } else if (redeployAction?.step === 'SELECT_SOURCE') {
            if (pendingRedeploySource === null) return;
            confirmRedeploySource();
        } else if (redeployAction?.step === 'SELECT_DESTINATION') {
            if (!redeployTarget) return;
            if (redeployTarget.type === 'DISCARD') {
                handleRedeployDiscard();
            } else {
                handleRedeployMove(redeployTarget.index);
            }
        } else if (deserterAction?.step === 'SELECT_TARGET') {
            if (pendingDeserterTarget === null) return;
            confirmDeserterTarget();
        } else if (traitorAction?.step === 'SELECT_SOURCE') {
            if (pendingTraitorSource === null) return;
            confirmTraitorSource();
        } else if (traitorAction?.step === 'SELECT_DESTINATION') {
            if (!traitorTarget) return;
            handleTraitorMove(traitorTarget.index);
        } else if (claimingFlagIdx !== null) {
            handleClaim(claimingFlagIdx);
            setClaimingFlagIdx(null);
        } else if (gameState.subPhase === 'CLAIMING') {
            handleEndTurn();
        } else if (gameState.subPhase === 'DRAWING') {
            if (!selectedDeck) return;
            confirmDraw();
        } else {
            if (selectedCardIdx === null || (selectedFlagIdx === null && !isDiscardSelected && !isGuileSelected)) return;
            handleConfirmPlacement();
        }
    };

    const getStatusText = () => {
        if (gameState.phase === 'FINISHED') return gameState.isDraw ? '游戏结束 · 和局' : '游戏已结束';

        if (scoutAction?.step === 'DRAWING') {
            return `抽${scoutDrawCounts.troop}张部队卡+${scoutDrawCounts.tactics}张技能卡`;
        }

        if (scoutAction?.step === 'RETURNING_FIRST' || scoutAction?.step === 'RETURNING_SECOND') {
            const ordinal = scoutAction.step === 'RETURNING_FIRST' ? '第 1 张' : '第 2 张';
            if (scoutReturnIdx !== null) {
                const card = myPlayer?.hand?.[scoutReturnIdx];
                if (card) {
                    const cardName = card.suit ? `${card.suit} ${card.value}` : card.name;
                    return `${ordinal}：${cardName}`;
                }
            }
            return `从手牌中选择${ordinal}放回牌库顶`;
        }

        if (redeployAction?.step === 'SELECT_SOURCE') {
            if (pendingRedeploySource) {
                const card = gameState.flags[pendingRedeploySource.flagIndex].cards[playerId][pendingRedeploySource.cardIndex];
                const cardName = card.suit ? `${card.suit} ${card.value}` : card.name;
                return `重新部署 ${cardName}`;
            }
            return '请选择战场上的一张己方卡牌';
        }

        if (redeployAction?.step === 'SELECT_DESTINATION') {
            if (redeployTarget) {
                return redeployTarget.type === 'DISCARD' ? '你已选择弃牌堆' : `你已选择战场 ${redeployTarget.index + 1}`;
            }
            const cardName = redeployAction.source.card.suit ? `${redeployAction.source.card.suit} ${redeployAction.source.card.value}` : redeployAction.source.card.name;
            return `已选: ${cardName}。请选择目标。`;
        }

        if (deserterAction?.step === 'SELECT_TARGET') {
            if (pendingDeserterTarget) {
                const card = gameState.flags[pendingDeserterTarget.flagIndex].cards[opponentId][pendingDeserterTarget.cardIndex];
                const cardName = card.suit ? `${card.suit} ${card.value}` : card.name;
                return `已选: ${cardName}`;
            }
            return '选择对方场上的卡牌进行弃置';
        }

        if (traitorAction?.step === 'SELECT_SOURCE') {
            if (pendingTraitorSource) {
                const card = gameState.flags[pendingTraitorSource.flagIndex].cards[opponentId][pendingTraitorSource.cardIndex];
                const cardName = card.suit ? `${card.suit} ${card.value}` : card.name;
                return `策反: ${cardName}`;
            }
            return '选择对方场上的一张部队卡';
        }

        if (traitorAction?.step === 'SELECT_DESTINATION') {
            if (traitorTarget) {
                return `已选择战场 ${traitorTarget.index + 1}`;
            }
            const cardName = traitorAction.source.card.suit ? `${traitorAction.source.card.suit} ${traitorAction.source.card.value}` : traitorAction.source.card.name;
            return `已选 ${cardName}\n请选择放置目标`;
        }

        if (!isMyTurn) return '轮到对方行动';

        if (claimingFlagIdx !== null) return `你已选择战场 ${claimingFlagIdx + 1}`;
        if (isDiscardSelected) return '你已选择弃牌堆';
        if (isGuileSelected) return `已选择诡计牌: ${selectedCard?.name}`;

        if (gameState.subPhase === 'CLAIMING') return '选择旗帜进行申领，或结束回合';

        if (gameState.subPhase === 'DRAWING') {
            if (selectedDeck === 'TROOP') return '你已选择部队牌库';
            if (selectedDeck === 'TACTICS') return '你已选择技能牌库';
            return '请选择一个牌库补牌';
        }

        if (selectedFlagIdx !== null && selectedCardIdx !== null) return `你已选择战场 ${selectedFlagIdx + 1}`;

        return '请选择卡牌和战场进行摆放';
    };

    useEffect(() => {
        if (!canAct) return;
        const cancel = () => {
            setSelectedCardIdx(null);
            setSelectedFlagIdx(null);
            setIsDiscardSelected(false);
            setClaimingFlagIdx(null);
            setSelectedDeck(null);
            setScoutDrawCounts({ troop: 0, tactics: 0 });
            setScoutReturnIdx(null);
            setRedeployTarget(null);
            setPendingRedeploySource(null);
            setPendingDeserterTarget(null);
            setPendingTraitorSource(null);
            setTraitorTarget(null);
        };
        const handleKeyDown = event => handleBattleLineKeyDown(event, {
            board: boardRef.current, actions: actionsRef.current, cancel,
        });
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [canAct]);

    // --- Sorting Logic ---
    const hand = myPlayer?.hand;
    const sortedHand = useMemo(() => {
        if (!hand) return [];
        return hand
            .map((card, originalIndex) => ({ ...card, originalIndex }))
            .sort((a, b) => {
                const isATactics = !!a.type;
                const isBTactics = !!b.type;

                // 1. Troops on the left, Tactics on the right
                if (isATactics && !isBTactics) return 1;
                if (!isATactics && isBTactics) return -1;

                // 2. Sorting within same major type
                if (isATactics && isBTactics) {
                    const romanMap = { 'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5, 'VI': 6, 'VII': 7, 'VIII': 8, 'IX': 9, 'X': 10 };
                    const aVal = romanMap[a.roman] || 0;
                    const bVal = romanMap[b.roman] || 0;
                    if (aVal !== bVal) return aVal - bVal;
                    return (a.id || "").localeCompare(b.id || "");
                } else {
                    if (a.value !== b.value) return a.value - b.value;
                    return TROOP_SUITS.indexOf(a.suit) - TROOP_SUITS.indexOf(b.suit);
                }
            });
    }, [hand]);

    if (!gameState || !gameState.flags || !gameState.players) {
        return (
            <div className="min-h-screen bg-[#fdfaf6] flex items-center justify-center">
                <div className="animate-pulse flex flex-col items-center">
                    <div className="w-16 h-16 border-4 border-appleBlue border-t-transparent rounded-full animate-spin mb-4" />
                    <p className="text-neutral-500 font-bold uppercase tracking-widest text-sm">Loading...</p>
                </div>
            </div>
        );
    }

    // --- Action Handlers ---
    const handleDraw = (deckType) => {
        if (!canAct) return;
        if (isDrawingPhase) {
            setSelectedDeck(deckType === selectedDeck ? null : deckType);
        } else if (scoutAction?.step === 'DRAWING') {
            const counts = { ...scoutDrawCounts };
            const maxTroops = gameState.troopDeck?.length || 0;
            const maxTactics = gameState.tacticsDeck?.length || 0;

            if (deckType === 'TROOP') {
                if (counts.troop < maxTroops && counts.troop < 3) {
                    counts.troop++;
                    if (counts.troop + counts.tactics > 3) {
                        counts.tactics--;
                    }
                }
            } else {
                if (counts.tactics < maxTactics && counts.tactics < 3) {
                    counts.tactics++;
                    if (counts.troop + counts.tactics > 3) {
                        counts.troop--;
                    }
                }
            }
            setScoutDrawCounts(counts);
        }
    };


    const handleSelectCard = (idx) => {
        if (!canAct) return;
        if (scoutAction?.step === 'RETURNING_FIRST' || scoutAction?.step === 'RETURNING_SECOND') {
            setScoutReturnIdx(idx === scoutReturnIdx ? null : idx);
            return;
        }
        if (gameState.subPhase !== 'PLAYING') return;
        setClaimingFlagIdx(null);
        setSelectedCardIdx(idx === selectedCardIdx ? null : idx);
    };

    const handleSelectForPlacement = (idx) => {
        if (!canAct) return;
        if (redeployAction?.step === 'SELECT_DESTINATION') {
            if (gameState.flags[idx].status !== FLAG_STATUS.UNCLAIMED) {
                setErrorMsg('目标旗帜必须是未完成的。');
                return;
            }

            const limit = gameState.flags[idx].environment === 'MUD' ? GAME_CONFIG.CARDS_PER_FLAG_MUD : GAME_CONFIG.CARDS_PER_FLAG;
            if (gameState.flags[idx].cards[playerId].length >= limit) {
                setErrorMsg('目标旗帜已满。');
                return;
            }

            if (idx === redeployAction.source.flagIndex) {
                setErrorMsg('目标旗帜不能与源旗帜相同。');
                return;
            }
            setRedeployTarget({ type: 'FLAG', index: idx });
            return;
        }

        if (traitorAction?.step === 'SELECT_DESTINATION') {
            if (gameState.flags[idx].status !== FLAG_STATUS.UNCLAIMED) {
                setErrorMsg('目标旗帜必须是未完成的。');
                return;
            }

            const limit = gameState.flags[idx].environment === 'MUD' ? GAME_CONFIG.CARDS_PER_FLAG_MUD : GAME_CONFIG.CARDS_PER_FLAG;
            if (gameState.flags[idx].cards[playerId].length >= limit) {
                setErrorMsg('目标旗帜已满。');
                return;
            }

            setTraitorTarget({ type: 'FLAG', index: idx });
            return;
        }

        if (gameState.subPhase !== 'PLAYING') return;
        if (gameState.flags[idx].status !== FLAG_STATUS.UNCLAIMED) return;
        setClaimingFlagIdx(null);
        setIsDiscardSelected(false);
        setSelectedFlagIdx(idx === selectedFlagIdx ? null : idx);
    };

    const handleSelectCardOnField = (flagIndex, cardIndex) => {
        if (!canAct || redeployAction?.step !== 'SELECT_SOURCE') return;
        if (pendingRedeploySource?.flagIndex === flagIndex && pendingRedeploySource?.cardIndex === cardIndex) {
            setPendingRedeploySource(null);
        } else {
            setPendingRedeploySource({ flagIndex, cardIndex });
        }
    };

    const handleSelectOpponentCardOnField = (flagIndex, cardIndex) => {
        if (!canAct) return;
        if (deserterAction?.step === 'SELECT_TARGET') {
            if (pendingDeserterTarget?.flagIndex === flagIndex && pendingDeserterTarget?.cardIndex === cardIndex) {
                setPendingDeserterTarget(null);
            } else {
                setPendingDeserterTarget({ flagIndex, cardIndex });
            }
        } else if (traitorAction?.step === 'SELECT_SOURCE') {
            if (pendingTraitorSource?.flagIndex === flagIndex && pendingTraitorSource?.cardIndex === cardIndex) {
                setPendingTraitorSource(null);
            } else {
                setPendingTraitorSource({ flagIndex, cardIndex });
            }
        }
    };


    const handleSelectForDiscard = () => {
        if (!canAct) return;
        if (redeployAction?.step === 'SELECT_DESTINATION') {
            setRedeployTarget({ type: 'DISCARD' });
            return;
        }
        if (gameState.subPhase !== 'PLAYING') return;
        setClaimingFlagIdx(null);
        setSelectedFlagIdx(null);
        setIsDiscardSelected(!isDiscardSelected);
    };

    const handleSelectForClaim = (idx) => {
        if (!canAct || gameState.subPhase !== 'CLAIMING') return;
        if (gameState.flags[idx].status !== FLAG_STATUS.UNCLAIMED) return;
        setSelectedCardIdx(null);
        setSelectedFlagIdx(null);
        setIsDiscardSelected(false);
        setClaimingFlagIdx(idx === claimingFlagIdx ? null : idx);
    };



    return (
        <>
            <style>{`
                @import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@700;900&family=Outfit:wght@400;700;900&family=Brawler:wght@400;700&display=swap');
                
                :root {
                    --bg-main: #a67c52; /* Rich Desert Brown */
                    --text-main: #2d241e; /* Deep Coffee */
                    --text-secondary: #5d4a3a;
                    --accent-gold: #3d0f0f; /* Using Wine as a dark accent */
                    --flag-neutral: #8b6b4a;
                    --flag-red: #8c2a2a;
                    --flag-blue: #2a4a8c;

                    /* Card geometry — desktop defaults. Scaling happens via media query below. */
                    --card-w: 76px;
                    --card-h: 106px;
                    --card-stack-gap: 28px;            /* visible portion of each stacked card (was h-7) */
                    --opp-card-y: -65px;
                    --opp-card-hover-y: -68px;
                    --opp-card-hover-active-y: -70px;  /* extra lift when selectable target */
                    --my-card-y: -10px;
                    --my-card-hover-y: -12px;
                    --my-card-hover-active-y: -14px;
                    --card-zone-h: 140px;              /* deployment zone height per side */
                }

                @media (max-width: 767px) {
                    :root {
                        --card-w: 56px;
                        --card-h: 78px;
                        --card-stack-gap: 21px;
                        --opp-card-y: -48px;
                        --opp-card-hover-y: -50px;
                        --opp-card-hover-active-y: -52px;
                        --my-card-y: -8px;
                        --my-card-hover-y: -9px;
                        --my-card-hover-active-y: -10px;
                        --card-zone-h: 104px;
                    }
                }

                .bl-stack-slot { height: var(--card-stack-gap); }
                .bl-empty-slot { height: var(--card-h); }
                .bl-zone { height: var(--card-zone-h); }

                .bl-stack-opp {
                    transform: translateY(var(--opp-card-y));
                    transition: transform 300ms;
                }
                .bl-stack-opp:hover { transform: translateY(var(--opp-card-hover-y)); }
                .bl-stack-opp.is-active:hover { transform: translateY(var(--opp-card-hover-active-y)); }

                .bl-stack-my {
                    transform: translateY(var(--my-card-y));
                    transition: transform 300ms;
                }
                .bl-stack-my:hover { transform: translateY(var(--my-card-hover-y)); }
                .bl-stack-my.is-active:hover { transform: translateY(var(--my-card-hover-active-y)); }

                .title-font { font-family: 'Cinzel', serif; }
                .body-font { font-family: 'Outfit', sans-serif; }

                .bg-texture {
                    background-image: radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.1) 0%, transparent 100%),
                                      url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.6' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E");
                    opacity: 0.15;
                    position: fixed;
                    inset: 0;
                    pointer-events: none;
                    z-index: 1;
                }

                .action-slot-container, .bl-spectator-dock {
                    background: linear-gradient(180deg, #5d4037 0%, #3e2b25 100%);
                    border-top: 2px solid #7b5c3d;
                    box-shadow: 0 -20px 80px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.05);
                    position: relative;
                    z-index: 10;
                }

                .hand-slot-inner {
                    background: #2d1e1a;
                    border: 1px solid #4a332d;
                    border-radius: 24px;
                    box-shadow: inset 0 8px 32px rgba(0,0,0,0.6), 0 1px 0 rgba(255,255,255,0.05);
                    position: relative;
                }

                .wine-text {
                    color: #d4c4a8; /* Brighter Parchment for legibility */
                    text-shadow: 0 2px 4px rgba(0,0,0,0.3);
                }

                .selected-card {
                    outline: 2px solid var(--accent-gold);
                    box-shadow: 0 0 12px rgba(224,185,122,0.6);
                    transform: translateY(-6px);
                }

                .is-active-turn {
                    box-shadow: inset 0 8px 32px rgba(0,0,0,0.6), 0 0 20px rgba(224,185,122,0.15);
                    border-color: #fbbf24 !important;
                    background: linear-gradient(180deg, #3a2823 0%, #2d1e1a 100%) !important;
                }

                .is-active-turn::after {
                    content: '';
                    position: absolute;
                    inset: -2px;
                    border-radius: 26px;
                    background: linear-gradient(180deg, #fbbf24, transparent);
                    pointer-events: none;
                    z-index: -1;
                    opacity: 0.8;
                    animation: pulse-glow 2s infinite ease-in-out;
                }

                @keyframes pulse-glow {
                    0% { opacity: 0.5; filter: blur(4px); }
                    50% { opacity: 1.0; filter: blur(8px); }
                    100% { opacity: 0.5; filter: blur(4px); }
                }
            `}</style>

            <GameLayout
                gameDef={gameDef}
                roomId={roomId}
                isHost={isHost}
                onEndGame={() => socket.emit(CLIENT_EVENTS.END_GAME)}
                onRestartGame={() => socket.emit(CLIENT_EVENTS.RESTART_GAME)}
                onBackToLobby={onBackToLobby}
                errorEvent={errorEvent}
                chatLog={chatLog}
                currentPlayerId={playerId}
                chatContainerRef={chatContainerRef}
                onSendChat={sendChat}
                rules={{ ...gameDef.rules, rulebook: { ...gameDef.rules?.rulebook, href: rulebookUrl } }}
                keyBindings={<KeyBindingsContent />}
                themeThemeBg="bg-[#a67c52] text-[#2d241e]"
                theme="battle-line"
                boardFirst
                actionDockSide={dockSide}
                topNavActions={
                    <>
                        <button
                            type="button"
                            className="bl-overview-toggle min-h-11 min-w-11 p-2 items-center justify-center text-neutral-600 bg-neutral-100 hover:bg-neutral-200 rounded-xl"
                            aria-label={showOverview ? '隐藏战场总览' : '显示战场总览'}
                            title={showOverview ? '隐藏战场总览' : '显示战场总览'}
                            aria-expanded={showOverview}
                            aria-controls="bl-flag-overview"
                            onClick={() => setShowOverview(show => !show)}
                        >
                            <Search size={18} aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            className="bl-dock-side-toggle min-h-11 min-w-11 p-2 items-center justify-center text-neutral-600 bg-neutral-100 hover:bg-neutral-200 rounded-xl"
                            aria-label={dockSide === 'right' ? '将操作栏移到左侧' : '将操作栏移到右侧'}
                            title={dockSide === 'right' ? '将操作栏移到左侧' : '将操作栏移到右侧'}
                            onClick={() => setDockSide(side => side === 'right' ? 'left' : 'right')}
                        >
                            <ArrowLeftRight size={18} aria-hidden="true" />
                        </button>
                    </>
                }
                hideIntel={true}

                boardSlot={
                    <div ref={boardRef} data-bl-scroll className="w-full h-full flex flex-col items-center gap-6 animate-fade-in overflow-y-auto relative z-10">
                        <div className="bg-texture" />
                        {/* Game outcome banner */}
                        {gameState.phase === 'FINISHED' && (
                            <div className="w-full flex items-center justify-center animate-in fade-in slide-in-from-top-6 duration-1000 shrink-0">
                                <div role="status" aria-label={gameState.isDraw ? '和局' : '对局胜者'} className="flex flex-col items-center gap-2 px-8 py-5 rounded-[24px] border border-[#e8c070]/20 bg-[#1c1a18]/80 shadow-[0_10px_40px_rgba(0,0,0,0.5)] backdrop-blur-lg relative overflow-hidden">
                                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(232,192,112,0.1),transparent)]" />
                                    <div className="flex items-center">
                                        <div style={{ fontSize: '18px' }}>⚔️</div>
                                        <div className="w-12 h-[1px] bg-gradient-to-r from-transparent to-[#e8c070]/30" />
                                        <div className="text-[15px] text-[#e6d8c5] title-font uppercase tracking-[0.3em] font-bold">
                                            {gameState.isDraw ? '和局' : `${gameState.players[gameState.winner]?.name} 赢得了战争`}
                                        </div>
                                        <div className="w-12 h-[1px] bg-gradient-to-l from-transparent to-[#e8c070]/30" />
                                        <div style={{ fontSize: '18px' }}>⚔️</div>
                                    </div>
                                    {gameState.isDraw && <p className="relative text-center text-xs text-[#e6d8c5]">双方牌已耗尽，无人达到胜利条件。</p>}
                                </div>
                            </div>
                        )}

                        {/* Main Battlefield Area */}
                        <div className="w-full relative">
                            <Battlefield
                                showOverview={showOverview}
                                isTacticsMode={isTacticsMode}
                                gameState={gameState}
                                playerId={boardPlayerId}
                                viewerId={playerId}
                                opponentId={opponentId}
                                onSelectForPlacement={handleSelectForPlacement}
                                onSelectForClaim={handleSelectForClaim}
                                onSelectForDiscard={handleSelectForDiscard}
                                onSelectCardOnField={handleSelectCardOnField}
                                onSelectOpponentCardOnField={handleSelectOpponentCardOnField}
                                selectedPlacementIdx={
                                    redeployTarget?.type === 'FLAG' ? redeployTarget.index :
                                        traitorTarget?.type === 'FLAG' ? traitorTarget.index : selectedFlagIdx
                                }
                                selectedClaimIdx={claimingFlagIdx}
                                isDiscardSelected={redeployTarget?.type === 'DISCARD' || isDiscardSelected}
                                guileAction={gameState?.guileAction}
                                redeployPendingSource={pendingRedeploySource}
                                deserterPendingTarget={pendingDeserterTarget}
                                traitorPendingSource={pendingTraitorSource}
                            />
                        </div>
                    </div>
                }
                actionSlot={
                    viewerRole === 'spectator' ? (
                        <div className="bl-spectator-dock w-full max-w-7xl mx-auto grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-t-[24px] px-3 py-3 wine-text font-bold" style={{ containerType: 'inline-size' }}>
                            <div className="flex items-center gap-2">
                                {[
                                    { label: '部队牌库', back: cardBack, count: gameState.troopDeck?.length ?? 0 },
                                    ...(isTacticsMode ? [{ label: '技能牌库', back: tacticsCardBack, count: gameState.tacticsDeck?.length ?? 0 }] : []),
                                ].map(deck => (
                                    <div key={deck.label} className="flex flex-col items-center gap-1 text-xs" aria-label={`${deck.label}：${deck.count}`}>
                                        <img src={deck.back} alt={deck.label} className="aspect-[76/106] object-contain" style={{ width: 'clamp(24px, 14cqw, 56px)' }} />
                                        <span>{deck.count}</span>
                                    </div>
                                ))}
                            </div>
                            <p className="min-w-0 text-center [overflow-wrap:anywhere]" style={{ fontSize: 'clamp(12px, 5cqw, 16px)' }} role="status">You are spectating</p>
                        </div>
                    ) : <div ref={actionsRef} className="w-full max-w-7xl mx-auto flex flex-col md:flex-row md:items-center gap-3 md:gap-0 px-3 md:px-12 py-3 translate-y-5 action-slot-container rounded-t-[40px]">
                        {/* Deck (Left on desktop, top-row on mobile alongside action button) */}
                        <div className="md:flex-1 flex justify-center order-2 md:order-none">
                            <div className="flex items-center mr-2 md:mr-6 gap-2 md:gap-0">
                                <div className="flex flex-col items-center gap-1 md:gap-3 w-16 md:w-28">
                                    <button
                                        type="button"
                                        data-bl-group="decks"
                                        tabIndex={0}
                                        disabled={!canAct || !(isDrawingPhase || scoutAction?.step === 'DRAWING') || !gameState.troopDeck?.length}
                                        aria-label={scoutAction?.step === 'DRAWING' ? `Scout 部队牌库：已选 ${scoutDrawCounts.troop} 张` : '选择部队牌库'}
                                        aria-pressed={selectedDeck === 'TROOP'}
                                        style={{ width: 'var(--card-w)', height: 'var(--card-h)' }}
                                        className={`bl-key-control group relative mt-1 md:mt-3 transition-all duration-500 ${((isDrawingPhase || scoutAction?.step === 'DRAWING') && gameState.troopDeck?.length > 0) ? (selectedDeck === 'TROOP' ? 'cursor-pointer scale-110 ring-4 ring-amber-400 ring-offset-4 ring-offset-[#a67c52] rounded-lg shadow-[0_0_20px_rgba(251,191,36,1)] brightness-125' : 'cursor-pointer scale-105 ring-2 ring-amber-400/50 ring-offset-2 ring-offset-[#a67c52] rounded-lg shadow-[0_0_15px_rgba(251,191,36,0.6)] animate-pulse') : 'cursor-help hover:scale-105'}`}
                                        onClick={() => handleDraw('TROOP')}
                                    >
                                        <img
                                            src={cardBack}
                                            alt="Troop Deck"
                                            className="w-full h-full object-contain brightness-[1.02] contrast-[1.05] drop-shadow-[0_15px_30px_rgba(0,0,0,0.6)]"
                                        />
                                        <div className="absolute -top-[35px] left-1/2 -translate-x-1/2 bg-[#5d4037] text-[#e8c070] text-[9px] text-bold px-4 py-2 rounded-xl opacity-0 group-hover:opacity-100 transition-all duration-300 whitespace-nowrap shadow-xl border border-[#7b5c3d] uppercase tracking-[0.2em] title-font z-50">
                                            {isDrawingPhase ? (selectedDeck === 'TROOP' ? '已选择' : '点击选择部队牌库') : 'Troop Deck'}
                                        </div>
                                    </button>
                                    <div className="wine-text text-[10px] md:text-[15px] title-font uppercase tracking-[0.15em] md:tracking-[0.2em] font-bold">
                                        {gameState.deck !== undefined ? gameState.deck.length : (gameState.troopDeck?.length || 0)}<span className="bl-deck-count-suffix"> LEFT</span>
                                    </div>
                                </div>
                                {isTacticsMode && (
                                    <div className="flex flex-col items-center gap-1 md:gap-3 w-16 md:w-28">
                                        <button
                                            type="button"
                                            data-bl-group="decks"
                                            tabIndex={-1}
                                            disabled={!canAct || !(isDrawingPhase || scoutAction?.step === 'DRAWING') || !gameState.tacticsDeck?.length}
                                            aria-label={scoutAction?.step === 'DRAWING' ? `Scout 战术牌库：已选 ${scoutDrawCounts.tactics} 张` : '选择战术牌库'}
                                            aria-pressed={selectedDeck === 'TACTICS'}
                                            style={{ width: 'var(--card-w)', height: 'var(--card-h)' }}
                                            className={`bl-key-control group relative mt-1 md:mt-3 transition-all duration-500 ${((isDrawingPhase || scoutAction?.step === 'DRAWING') && gameState.tacticsDeck?.length > 0) ? (selectedDeck === 'TACTICS' ? 'cursor-pointer scale-110 ring-4 ring-purple-500 ring-offset-4 ring-offset-[#a67c52] rounded-lg shadow-[0_0_20px_rgba(168,85,247,1)] brightness-125' : 'cursor-pointer scale-105 ring-2 ring-purple-500/50 ring-offset-2 ring-offset-[#a67c52] rounded-lg shadow-[0_0_15px_rgba(168,85,247,0.6)] animate-pulse') : 'cursor-help hover:scale-105'}`}
                                            onClick={() => handleDraw('TACTICS')}
                                        >
                                            <img
                                                src={tacticsCardBack}
                                                alt="Tactics Deck"
                                                className="w-full h-full object-contain brightness-[1.02] contrast-[1.05] drop-shadow-[0_15px_30px_rgba(0,0,0,0.6)]"
                                            />
                                            <div className="absolute -top-[35px] left-1/2 -translate-x-1/2 bg-[#36173d] text-[#e8c070] text-[9px] text-bold px-4 py-2 rounded-xl opacity-0 group-hover:opacity-100 transition-all duration-300 whitespace-nowrap shadow-xl border border-[#5c2e5c] uppercase tracking-[0.2em] title-font z-50">
                                                {isDrawingPhase ? (selectedDeck === 'TACTICS' ? '已选择' : '点击选择技能牌库') : 'Tactics Deck'}
                                            </div>
                                        </button>
                                        <div className="text-[#a080b0] text-[10px] md:text-[15px] title-font uppercase tracking-[0.15em] md:tracking-[0.2em] font-bold drop-shadow-md">
                                            {gameState.tacticsDeck ? gameState.tacticsDeck.length : 10}<span className="bl-deck-count-suffix"> LEFT</span>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Player Hand (Center) — full-width scroll strip on mobile, fixed pill on desktop */}
                        <div
                            style={{ '--hand-slot-count': Math.max(7, sortedHand.length) }}
                            className={`flex items-center justify-start md:justify-center gap-2 md:gap-5 hand-slot-inner px-3 md:px-8 py-3 md:py-6 rounded-[24px] md:rounded-[32px] w-full md:w-auto md:shrink-0 order-1 md:order-none overflow-x-auto md:overflow-visible snap-x snap-mandatory md:snap-none transition-all duration-700 ${isMyTurn ? 'is-active-turn' : 'opacity-80'}`}
                        >
                            <HandScroll>
                                {sortedHand.map((card, index) => {
                                    const isScoutReturning = scoutAction?.step === 'RETURNING_FIRST' || scoutAction?.step === 'RETURNING_SECOND';
                                    const isCardSelected = isScoutReturning
                                        ? scoutReturnIdx === card.originalIndex
                                        : selectedCardIdx === card.originalIndex;
                                    return (
                                        <div key={card.originalIndex} className="snap-center md:snap-align-none shrink-0">
                                            <Card
                                                data-bl-group="hand"
                                                tabIndex={index === 0 ? 0 : -1}
                                                disabled={!canAct || !(gameState.subPhase === 'PLAYING' || isScoutReturning)}
                                                card={card}
                                                isSelected={isCardSelected}
                                                onClick={() => handleSelectCard(card.originalIndex)}
                                                className={`${isCardSelected ? '-translate-y-2 selected' : ''}`}
                                            />
                                        </div>
                                    );
                                })}
                            </HandScroll>
                        </div>

                        {/* Action Area (Right on desktop, second row on mobile) */}
                        <div className="md:flex-1 flex justify-end order-3 md:order-none w-full md:w-auto">
                            <div className="flex flex-col items-center gap-2 md:gap-3 transition-all duration-700 w-full md:w-48">
                                <button
                                    ref={mainActionRef}
                                    data-bl-confirm
                                    disabled={!canAct ||
                                        (gameState.subPhase === 'PLAYING' && (selectedCardIdx === null || (selectedFlagIdx === null && !isDiscardSelected && !isGuileSelected))) ||
                                        (scoutAction?.step === 'DRAWING' &&
                                            scoutDrawCounts.troop + scoutDrawCounts.tactics < Math.min(3, (gameState.troopDeck?.length || 0) + (gameState.tacticsDeck?.length || 0))) ||
                                        ((scoutAction?.step === 'RETURNING_FIRST' || scoutAction?.step === 'RETURNING_SECOND') && scoutReturnIdx === null) ||
                                        (redeployAction?.step === 'SELECT_SOURCE' && pendingRedeploySource === null) ||
                                        (deserterAction?.step === 'SELECT_TARGET' && pendingDeserterTarget === null) ||
                                        (redeployAction?.step === 'SELECT_DESTINATION' && !redeployTarget) ||
                                        (traitorAction?.step === 'SELECT_SOURCE' && pendingTraitorSource === null) ||
                                        (traitorAction?.step === 'SELECT_DESTINATION' && !traitorTarget)}
                                    onClick={handleMainAction}
                                    className={`w-full py-3.5 rounded-xl font-bold title-font text-[16px] uppercase tracking-[0.2em] transition-all
                                        ${(redeployAction?.step === 'SELECT_DESTINATION' || (redeployAction?.step === 'SELECT_SOURCE' && pendingRedeploySource) || traitorAction?.step === 'SELECT_DESTINATION' || (traitorAction?.step === 'SELECT_SOURCE' && pendingTraitorSource)) ? 'mt-0' : 'mt-6'}
                                        ${(!canAct || (gameState.subPhase === 'PLAYING' && (selectedCardIdx === null || (selectedFlagIdx === null && !isDiscardSelected && !isGuileSelected))) || (scoutAction?.step === 'DRAWING' && scoutDrawCounts.troop + scoutDrawCounts.tactics < Math.min(3, (gameState.troopDeck?.length || 0) + (gameState.tacticsDeck?.length || 0))) || ((scoutAction?.step === 'RETURNING_FIRST' || scoutAction?.step === 'RETURNING_SECOND') && scoutReturnIdx === null) || (redeployAction?.step === 'SELECT_SOURCE' && pendingRedeploySource === null) || (deserterAction?.step === 'SELECT_TARGET' && pendingDeserterTarget === null) || (redeployAction?.step === 'SELECT_DESTINATION' && !redeployTarget) || (traitorAction?.step === 'SELECT_SOURCE' && pendingTraitorSource === null) || (traitorAction?.step === 'SELECT_DESTINATION' && !traitorTarget))
                                            ? 'bg-black/40 text-white/20 border border-white/5 cursor-not-allowed text-opacity-20'
                                            : 'bg-[#f0d090] text-[#2d1e1a] shadow-[0_4px_20px_rgba(0,0,0,0.4)] border border-[#b8860b] hover:bg-[#ffdf9f] hover:scale-105 active:scale-95'
                                        }`}
                                >
                                    {redeployAction?.step === 'SELECT_SOURCE'
                                        ? pendingRedeploySource ? '确认选择' : '请选择卡牌'
                                        : deserterAction?.step === 'SELECT_TARGET'
                                            ? pendingDeserterTarget ? '确认弃置' : '请选择卡牌'
                                            : redeployAction?.step === 'SELECT_DESTINATION'
                                                ? redeployTarget?.type === 'DISCARD' ? '确认丢弃' : '确认部署'
                                                : traitorAction?.step === 'SELECT_SOURCE'
                                                    ? pendingTraitorSource ? '确认策反' : '请选择部队牌'
                                                    : traitorAction?.step === 'SELECT_DESTINATION'
                                                        ? traitorTarget ? '确认部署' : '请选择战场'
                                                        : claimingFlagIdx !== null
                                                            ? '确认申领'
                                                            : isDiscardSelected
                                                                ? '确认弃牌'
                                                                : gameState.phase === 'FINISHED'
                                                                    ? '游戏已结束'
                                                                    : scoutAction?.step === 'DRAWING'
                                                                        ? '确认抽卡'
                                                                        : scoutAction?.step === 'RETURNING_FIRST'
                                                                            ? scoutReturnIdx !== null ? '确认放回（1/2）' : '请选择第 1 张'
                                                                            : scoutAction?.step === 'RETURNING_SECOND'
                                                                                ? scoutReturnIdx !== null ? '确认放回（2/2）' : '请选择第 2 张'
                                                                                : gameState.subPhase === 'CLAIMING'
                                                                                    ? '结束回合'
                                                                                    : gameState.subPhase === 'DRAWING'
                                                                                        ? '确认抽牌'
                                                                                        : (selectedCardIdx !== null && myPlayer?.hand?.[selectedCardIdx]?.type === TACTICS_TYPES.GUILE)
                                                                                            ? '确认使用'
                                                                                            : '确认摆放'}
                                </button>

                                <div className="bl-action-guidance text-[12px] font-bold uppercase tracking-[0.12em] wine-text title-font min-h-[3em] text-center leading-relaxed max-w-[280px]">
                                    {getStatusText().split('\n').map((line, index) => (
                                        <div key={index}>{line}</div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                }
            />
        </>
    );
}
