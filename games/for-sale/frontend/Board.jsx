import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useParams } from 'react-router';
import { socket } from '@services/socket';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';
import { useCopy } from '../../../platform/web/src/i18n/useCopy.js';
import { useLocale } from '../../../platform/web/src/core/contexts/LocaleContext.jsx';
import { localizeGameRules } from '../../../platform/web/src/i18n/gameCopy.js';
import { useIdentity } from '../../../platform/web/src/hooks/useIdentity';
import { useGameState } from '../../../platform/web/src/hooks/useGameState';
import { getGameViewer } from '../../../shared/game-viewer.js';
import { GameTopNav } from '../../../platform/web/src/components/game/GameTopNav';
import { GameHub } from '../../../platform/web/src/components/game/GameHub';
import { GameErrorBanner } from '../../../platform/web/src/components/game/GameErrorBanner';
import { ACTIONS, PHASES, RESOLUTION_KINDS } from '../shared/constants.js';
import { formatMoney, getBidLimits, getPropertyTier, withRanks } from './model.js';
import {
    buildResolutionSnapshot,
    buildResolutionSteps,
    RESOLUTION_FLIGHT_MS,
    RESOLUTION_STEP_GAP_MS,
    resolutionWatchdogMs,
    shouldPresentResolution,
} from './resolution-motion.js';
import { ResolutionFlyLayer } from './ResolutionFlyLayer.jsx';
import { RankingDialog } from '../../../platform/web/src/components/game/RankingDialog.jsx';
import { KeyBindingsContent } from './KeyBindingsContent.jsx';
import { handleForSaleKeyDown } from './keyboard-controls.js';
import lowPropertyArt from './assets/property-low-512.webp';
import midPropertyArt from './assets/property-mid-512.webp';
import highPropertyArt from './assets/property-high-512.webp';
import propertyBackArt from './assets/property-back.webp';
import checkFaceArt from './assets/check-face.webp';
import rulebookUrl from '../For-Sale_Rulebook_EN_IELLO_2020.pdf?url';
import './for-sale.css';

const PROPERTY_ART = {
    low: lowPropertyArt,
    mid: midPropertyArt,
    high: highPropertyArt,
};

export function PropertyCard({
    value,
    selected = false,
    disabled = false,
    hidden = false,
    sourceHidden = false,
    onClick,
    id,
}) {
    const t = useCopy('for-sale');
    if (hidden) {
        return (
            <div className="fs-property fs-property-back" aria-label={t('cards.hiddenProperty')} id={id}>
                <img className="fs-property-back-art" src={propertyBackArt} alt="" draggable="false" />
            </div>
        );
    }

    const content = (
        <>
            <span className="fs-property-art">
                <img src={PROPERTY_ART[getPropertyTier(value)]} alt="" draggable="false" />
            </span>
            <strong className="fs-property-value">{value}</strong>
        </>
    );

    if (!onClick) {
        return (
            <div
                className={`fs-property${sourceHidden ? ' is-flight-source' : ''}`}
                aria-label={t('cards.property', { value })}
                id={id}
                aria-hidden={sourceHidden || undefined}
            >
                {content}
            </div>
        );
    }

    return (
        <button
            type="button"
            className={`fs-property fs-property-button${selected ? ' is-selected' : ''}`}
            aria-label={t('cards.property', { value })}
            id={id}
            aria-pressed={selected}
            disabled={disabled}
            onClick={onClick}
        >
            {content}
        </button>
    );
}

function CheckCard({ value, id, sourceHidden = false }) {
    const label = formatMoney(value);
    return (
        <div
            className={`fs-check${sourceHidden ? ' is-flight-source' : ''}`}
            aria-label={label}
            id={id}
            aria-hidden={sourceHidden || undefined}
        >
            <img className="fs-check-art" src={checkFaceArt} alt="" />
            <span className="fs-check-value" aria-hidden="true">{label}</span>
        </div>
    );
}

function playerStatus(player, gameState, submitted, t) {
    if (gameState.phase === PHASES.BUYING) {
        if (gameState.passedSeatIndexes?.includes(player.seatIndex)) return t('players.passed');
        if (player.bid > 0) return t('players.bidAmount', { amount: formatMoney(player.bid) });
        return t('players.waiting');
    }
    if (gameState.phase === PHASES.SELLING) {
        return t(submitted ? 'players.submitted' : 'players.choosing');
    }
    return t('players.finished');
}

function PlayerStrip({ players, meId, gameState }) {
    const t = useCopy('for-sale');
    return (
        <section className="fs-players" aria-label={t('players.players')}>
            {players.map(player => {
                const isSelf = player.id === meId;
                const isCurrent = gameState.phase === PHASES.BUYING
                    && gameState.currentPlayerIndex === player.seatIndex;
                const submitted = gameState.phase === PHASES.SELLING
                    && (isSelf ? player.playedProperty !== null : Boolean(player.hasPlayedProperty));
                const propertyCount = player.properties?.length ?? player.propertyCount ?? 0;
                const checkCount = player.checks?.length ?? player.checkCount ?? 0;
                const initial = String(player.name ?? '').trim().charAt(0).toUpperCase() || '?';
                return (
                    <article
                        className={`fs-player${isCurrent ? ' is-current' : ''}${isSelf ? ' is-self' : ''}${submitted ? ' is-submitted' : ''}`}
                        key={player.id}
                    >
                        <div className="fs-player-ring-wrap">
                            <span className="fs-player-ring" id={`fs-player-${player.id}`} aria-hidden="true">{initial}</span>
                            {isSelf && <span className="fs-player-you">{t('players.you')}</span>}
                        </div>
                        <strong className="fs-player-name">{player.name}</strong>
                        <p className="fs-player-counts">
                            <span className="fs-player-counts-full">
                                {propertyCount} {t('cards.propertyCount', { count: propertyCount })} · {checkCount} {t('cards.checkCount', { count: checkCount })}
                            </span>
                            <span className="fs-player-counts-compact" aria-hidden="true">{propertyCount}{t('cards.compactProperties')}{checkCount}{t('cards.compactChecks')}</span>
                        </p>
                        <p className="fs-player-status">{playerStatus(player, gameState, submitted, t)}</p>
                    </article>
                );
            })}
        </section>
    );
}

export function OfferArea({
    gameState,
    heading,
    hiddenPropertyValues = [],
    hiddenCheckIndexes = [],
}) {
    const t = useCopy('for-sale');
    const isBuying = gameState.phase === PHASES.BUYING;
    const values = isBuying ? gameState.propertiesInPlay ?? [] : gameState.checksInPlay ?? [];
    const remaining = isBuying ? gameState.propertyDeckRemaining : gameState.checkDeckRemaining;
    const highestBid = gameState.highestBid ?? 0;
    const highestBidder = gameState.players.find(player => player.bid === highestBid);
    const bidAmountLabel = formatMoney(highestBid);
    const bidStatusLabel = highestBid === 0
        ? t('offer.noBids')
        : t('offer.highestBidStatus', { amount: bidAmountLabel, name: highestBidder?.name ?? t('players.unknownPlayer') });
    return (
        <section className="fs-offer" aria-label={t(isBuying ? 'offer.propertiesInPlay' : 'offer.checksInPlay')}>
            <div className="fs-section-heading">
                <span>{t(isBuying ? 'offer.buyingPhase' : 'offer.sellingPhase')}</span>
                <strong>{heading}</strong>
                <small>{t('offer.remaining', { count: remaining ?? 0 })}</small>
            </div>
            <div className="fs-cards">
                {values.map((value, index) => isBuying
                    ? (
                        <PropertyCard
                            key={value}
                            id={`fs-offer-property-${value}`}
                            value={value}
                            sourceHidden={hiddenPropertyValues.includes(value)}
                        />
                    )
                    : (
                        <CheckCard
                            key={`${value}-${index}`}
                            id={`fs-offer-check-${index}`}
                            value={value}
                            sourceHidden={hiddenCheckIndexes.includes(index)}
                        />
                    ))}
            </div>
            {isBuying && (
                <p className="fs-current-bid" aria-live="polite" aria-label={bidStatusLabel}>
                    {highestBid === 0 ? (
                        <span className="fs-current-bid-empty">{t('offer.noBids')}</span>
                    ) : (
                        <>
                            <span className="fs-current-bid-label">{t('offer.highestBid')}</span>
                            <strong className="fs-current-bid-amount">{bidAmountLabel}</strong>
                            <span className="fs-current-bid-separator" aria-hidden="true">·</span>
                            <span className="fs-current-bidder">{highestBidder?.name ?? t('players.unknownPlayer')}</span>
                        </>
                    )}
                </p>
            )}
        </section>
    );
}

export function SellingPlayStrip({ players, meId, resolutionAwards = null, activePlayerId = null }) {
    const t = useCopy('for-sale');
    const resolved = new Map((resolutionAwards ?? []).map(award => [award.playerId, award.property]));

    return (
        <section className="fs-played" aria-label={t('offer.propertiesPlayed')}>
            <div className="fs-played-holders">
                {players.map(player => {
                    const property = resolved.get(player.id) ?? (player.id === meId ? player.playedProperty : null);
                    const submitted = property !== null || (player.id !== meId && player.hasPlayedProperty);
                    const active = player.id === activePlayerId;
                    const holderLabel = property !== null
                        ? t('offer.playedProperty', { name: player.name, value: property })
                        : submitted
                            ? t('offer.hiddenSubmission', { name: player.name })
                            : t('offer.notSubmitted', { name: player.name });

                    return (
                        <article
                            className={`fs-played-holder${active ? ' is-resolving' : ''}`}
                            key={player.id}
                            aria-label={holderLabel}
                        >
                            <span className="fs-played-player">{player.name}</span>
                            <div className="fs-played-slot">
                                {property !== null ? <PropertyCard value={property} />
                                    : submitted ? <PropertyCard hidden />
                                        : null}
                            </div>
                        </article>
                    );
                })}
            </div>
        </section>
    );
}

export function BidStepper({ value, min, max, disabled, onChange }) {
    const t = useCopy('for-sale');
    return (
        <div className="fs-stepper" aria-label={t('controls.bidControl')}>
            <button
                type="button"
                data-fs-action="decrease"
                aria-label={t('controls.decrease')}
                disabled={disabled || value <= min}
                onClick={() => onChange(value - 1)}
            >
                -
            </button>
            <output aria-live="polite">{formatMoney(value)}</output>
            <button
                type="button"
                data-fs-action="increase"
                aria-label={t('controls.increase')}
                disabled={disabled || value >= max}
                onClick={() => onChange(value + 1)}
            >
                +
            </button>
        </div>
    );
}

function BuyingControls({ bidAmount, limits, disabled, pending, waitingFor, onChange, onBid, onPass }) {
    const t = useCopy('for-sale');
    const canBid = !disabled && limits.max >= limits.min
        && bidAmount >= limits.min && bidAmount <= limits.max;
    return (
        <>
            <p className="fs-play-status" aria-live="polite">
                {pending ? t('controls.serverPending') : waitingFor ? t('controls.waitingFor', { name: waitingFor }) : limits.max < limits.min
                    ? t('controls.cannotRaise')
                    : t('controls.validBid', { min: formatMoney(limits.min), max: formatMoney(limits.max) })}
            </p>
            <div className="fs-action-content">
                <BidStepper
                    value={bidAmount}
                    min={limits.min}
                    max={limits.max}
                    disabled={disabled}
                    onChange={onChange}
                />
                <div className="fs-action-buttons">
                    <button type="button" data-fs-action="bid" className="fs-action fs-action-primary" disabled={!canBid} onClick={onBid}>
                        {t('controls.bid')}
                    </button>
                    <button type="button" data-fs-action="pass" className="fs-action fs-action-secondary" disabled={disabled} onClick={onPass}>
                        {t('controls.pass')}
                    </button>
                </div>
            </div>
        </>
    );
}

function SellingControls({ selectedProperty, disabled, pending, submitted, onPlay }) {
    const t = useCopy('for-sale');
    const status = submitted !== null
        ? t('controls.submittedProperty', { value: submitted })
        : pending ? t('controls.serverPending')
            : selectedProperty === null ? t('controls.selectProperty')
                : t('controls.selectedProperty', { value: selectedProperty });
    return (
        <>
            <p className="fs-play-status" aria-live="polite">{status}</p>
            <div className="fs-action-content fs-selling-action">
                <button
                    type="button"
                    data-fs-action="play"
                    className="fs-action fs-action-primary"
                    disabled={disabled || submitted !== null || selectedProperty === null}
                    onClick={onPlay}
                >
                    {t('controls.playCard')}
                </button>
            </div>
        </>
    );
}

function RankingModal({ finalScores, winnerIds, onClose }) {
    const t = useCopy('for-sale');
    const winners = new Set(winnerIds ?? []);
    return (
        <RankingDialog className="fs-modal-backdrop" titleId="fs-ranking-title" onClose={onClose} returnFocusSelector=".fs-rankings-button">
            <section className="fs-ranking">
                <header>
                    <div>
                        <span>{t('rankings.gameOver')}</span>
                        <h2 id="fs-ranking-title" className='fs-ranking-title' data-dialog-title tabIndex={-1}>{t('rankings.rankings')}</h2>
                    </div>
                    <button type="button" autoFocus onClick={onClose} aria-label={t('rankings.closeRankings')}>
                        <X size={20} aria-hidden="true" />
                    </button>
                </header>
                <div className="fs-ranking-scroll" tabIndex={0} role="region" aria-label={t('rankings.rankingTable')}>
                    <table>
                        <thead>
                            <tr>
                                <th className="fs-ranking-center">{t('rankings.rank')}</th>
                                <th>{t('rankings.player')}</th>
                                <th className="fs-ranking-center">{t('cards.checkCount', { count: 2 })}</th>
                                <th className="fs-ranking-center">{t('rankings.bills')}</th>
                                <th className="fs-ranking-center">{t('rankings.total')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {withRanks(finalScores).map(row => (
                                <tr className={winners.has(row.playerId) ? 'is-winner' : ''} key={row.playerId}>
                                    <td className="fs-ranking-center">{row.rank}</td>
                                    <th scope="row">
                                        {row.name}
                                        {winners.has(row.playerId) && <span className="fs-winner">{t('rankings.winner')}</span>}
                                    </th>
                                    <td className="fs-ranking-center">{formatMoney(row.checkTotal)}</td>
                                    <td className="fs-ranking-center">{formatMoney(row.bills)}</td>
                                    <td className="fs-ranking-center"><strong>{formatMoney(row.total)}</strong></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </RankingDialog>
    );
}

export default function ForSaleBoard({
    gameDef,
    initialRoomData,
    initialGameState,
    onBackToLobby,
    onBackToRoom,
    previewMode = false,
}) {
    const t = useCopy('for-sale');
    const { locale } = useLocale();
    const localizedRules = useMemo(() => localizeGameRules(gameDef.id, gameDef.rules, locale), [gameDef.id, gameDef.rules, locale]);
    const { roomId: routeRoomId } = useParams();
    const roomId = routeRoomId ?? initialRoomData?.id;
    const meId = useIdentity();
    const isHost = initialRoomData?.hostId === meId;
    const [isHubCollapsed, setIsHubCollapsed] = useState(false);
    const [mobileModalOpen, setMobileModalOpen] = useState(false);
    const [pending, setPending] = useState(false);
    const pendingRef = useRef(false);
    const [selectedProperty, setSelectedProperty] = useState(null);
    const boardRef = useRef(null);
    const reopenRankingsRef = useRef(null);
    const [flyer, setFlyer] = useState(null);
    const [salePlayback, setSalePlayback] = useState(null);
    const [activeSalePlayerId, setActiveSalePlayerId] = useState(null);
    const [hiddenPropertyValues, setHiddenPropertyValues] = useState([]);
    const [hiddenSaleCheckIndexes, setHiddenSaleCheckIndexes] = useState([]);
    const resolutionTimerIdsRef = useRef([]);
    const resolutionPlaybackTokenRef = useRef(0);

    const { gameState, errorMsg, errorEvent, chatLog, chatContainerRef, sendChat } = useGameState({
        roomId,
        gameId: gameDef.id,
        initialGameState,
        onBackToLobby,
        onBackToRoom,
    });

    const latestGameStateRef = useRef(gameState);
    latestGameStateRef.current = gameState;
    const [presentedGameState, setPresentedGameState] = useState(gameState);
    const presentedGameStateRef = useRef(gameState);
    const presentedResolutionIdRef = useRef(gameState?.resolutionId ?? null);
    const activeResolutionIdRef = useRef(null);
    const presentationActiveRef = useRef(false);
    const [presentationActive, setPresentationActive] = useState(false);
    const displayGameState = presentedGameState ?? gameState;

    const { role: viewerRole, player: me } = getGameViewer(displayGameState, meId);
    const bidLimits = getBidLimits(displayGameState, me);
    const [bidAmount, setBidAmount] = useState(bidLimits.min);
    const isGameOver = displayGameState?.phase === PHASES.GAME_OVER;
    const [rankingsOpen, setRankingsOpen] = useState(isGameOver);

    const clearResolutionPlayback = useCallback(() => {
        resolutionPlaybackTokenRef.current += 1;
        resolutionTimerIdsRef.current.forEach(clearTimeout);
        resolutionTimerIdsRef.current = [];
        setFlyer(null);
        setSalePlayback(null);
        setActiveSalePlayerId(null);
        setHiddenPropertyValues([]);
        setHiddenSaleCheckIndexes([]);
    }, []);

    const presentGameState = useCallback(nextGameState => {
        presentedGameStateRef.current = nextGameState;
        presentedResolutionIdRef.current = nextGameState?.resolutionId ?? null;
        setPresentedGameState(nextGameState);
    }, []);

    const releaseResolutionPresentation = useCallback(expectedToken => {
        if (expectedToken !== undefined
            && expectedToken !== resolutionPlaybackTokenRef.current) return;
        clearResolutionPlayback();
        activeResolutionIdRef.current = null;
        presentationActiveRef.current = false;
        setPresentationActive(false);
        presentGameState(latestGameStateRef.current);
    }, [clearResolutionPlayback, presentGameState]);

    const scheduleResolutionTimer = useCallback((callback, delay, token) => {
        const timerId = setTimeout(() => {
            resolutionTimerIdsRef.current = resolutionTimerIdsRef.current.filter(id => id !== timerId);
            if (token === resolutionPlaybackTokenRef.current) callback();
        }, delay);
        resolutionTimerIdsRef.current.push(timerId);
    }, []);

    const renderFlyer = useCallback(nextFlyer => nextFlyer.kind === 'check'
        ? <CheckCard value={nextFlyer.value} />
        : <PropertyCard value={nextFlyer.value} />, []);

    const handleFlyerDone = useCallback(flyerId => {
        setFlyer(currentFlyer => currentFlyer?.id === flyerId ? null : currentFlyer);
    }, []);

    const setActionPending = value => {
        pendingRef.current = value;
        setPending(value);
    };

    useEffect(() => {
        const settlePending = () => setActionPending(false);
        socket.on(SERVER_EVENTS.GAME_STATE_UPDATED, settlePending);
        socket.on(SERVER_EVENTS.GAME_STARTED, settlePending);
        socket.on(SERVER_EVENTS.GAME_ERROR, settlePending);
        return () => {
            socket.off(SERVER_EVENTS.GAME_STATE_UPDATED, settlePending);
            socket.off(SERVER_EVENTS.GAME_STARTED, settlePending);
            socket.off(SERVER_EVENTS.GAME_ERROR, settlePending);
        };
    }, []);

    useEffect(() => {
        setBidAmount(bidLimits.min);
    }, [bidLimits.min]);

    useEffect(() => {
        if (displayGameState?.phase !== PHASES.SELLING
            || (selectedProperty !== null && !me?.properties?.includes(selectedProperty))) {
            setSelectedProperty(null);
        }
    }, [displayGameState?.phase, me?.properties, selectedProperty]);

    useEffect(() => {
        setRankingsOpen(isGameOver);
    }, [isGameOver]);

    useEffect(() => clearResolutionPlayback, [clearResolutionPlayback]);

    useLayoutEffect(() => {
        if (!gameState || typeof document === 'undefined') return;

        const nextId = gameState.resolutionId ?? 0;
        const previousId = presentedResolutionIdRef.current;
        const activeId = activeResolutionIdRef.current;

        if (presentationActiveRef.current) {
            if (nextId === activeId || nextId === activeId + 1) return;
            releaseResolutionPresentation();
            return;
        }

        const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        if (!shouldPresentResolution({
            previousId,
            nextId,
            hasSnapshot: Boolean(presentedGameStateRef.current),
            hidden: document.hidden,
            reducedMotion,
            active: false,
        })) {
            releaseResolutionPresentation();
            return;
        }

        const propertyByValue = new Map(
            [...document.querySelectorAll('[id^="fs-offer-property-"]')]
                .map(element => [Number(element.id.replace('fs-offer-property-', '')), centerOf(element)])
                .filter(([, point]) => point),
        );
        const checkByIndex = [...document.querySelectorAll('[id^="fs-offer-check-"]')]
            .map(centerOf)
            .filter(Boolean);
        const playerById = new Map(
            (presentedGameStateRef.current?.players ?? [])
                .map(player => [player.id, centerOf(document.getElementById(`fs-player-${player.id}`))])
                .filter(([, point]) => point),
        );
        const resolution = gameState.lastResolution;
        const steps = buildResolutionSteps(resolution, { propertyByValue, checkByIndex, playerById });
        if (!steps.length) {
            releaseResolutionPresentation();
            return;
        }

        clearResolutionPlayback();
        const token = resolutionPlaybackTokenRef.current;
        const isSale = resolution.kind === RESOLUTION_KINDS.SALE;
        activeResolutionIdRef.current = nextId;
        presentationActiveRef.current = true;
        setPresentationActive(true);
        presentGameState(buildResolutionSnapshot(
            presentedGameStateRef.current,
            resolution,
            meId,
        ));
        if (isSale) {
            setSalePlayback([...resolution.awards].sort((a, b) => a.property - b.property));
        }

        const playStep = index => {
            if (token !== resolutionPlaybackTokenRef.current) return;
            const step = steps[index];
            if (isSale) {
                setActiveSalePlayerId(step.playerId);
                setHiddenSaleCheckIndexes(hiddenIndexes => hiddenIndexes.includes(step.sourceIndex)
                    ? hiddenIndexes
                    : [...hiddenIndexes, step.sourceIndex]);
            } else {
                setHiddenPropertyValues(hiddenValues => hiddenValues.includes(step.value)
                    ? hiddenValues
                    : [...hiddenValues, step.value]);
            }
            setFlyer(step);
            scheduleResolutionTimer(() => {
                setFlyer(currentFlyer => currentFlyer?.id === step.id ? null : currentFlyer);
                scheduleResolutionTimer(() => {
                    if (index + 1 < steps.length) {
                        playStep(index + 1);
                        return;
                    }
                    releaseResolutionPresentation(token);
                }, RESOLUTION_STEP_GAP_MS, token);
            }, RESOLUTION_FLIGHT_MS, token);
        };

        playStep(0);
        scheduleResolutionTimer(
            () => releaseResolutionPresentation(token),
            resolutionWatchdogMs(steps.length),
            token,
        );
    }, [
        clearResolutionPlayback,
        gameState,
        meId,
        presentGameState,
        releaseResolutionPresentation,
        scheduleResolutionTimer,
    ]);

    useEffect(() => {
        if (typeof document === 'undefined') return undefined;
        const releaseWhenHidden = () => {
            if (document.hidden && presentationActiveRef.current) {
                releaseResolutionPresentation();
            }
        };
        document.addEventListener('visibilitychange', releaseWhenHidden);
        return () => document.removeEventListener('visibilitychange', releaseWhenHidden);
    }, [releaseResolutionPresentation]);

    useEffect(() => {
        const handleKeyDown = event => {
            handleForSaleKeyDown(event, {
                root: boardRef.current,
                phase: displayGameState?.phase,
                locked: viewerRole !== 'participant' || pendingRef.current || presentationActiveRef.current,
                clearSelection: () => setSelectedProperty(null),
            });
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [displayGameState?.phase, viewerRole]);

    if (!displayGameState || viewerRole === 'pending') {
        return (
            <div className="fs-loading" aria-live="polite">
                <div className="fs-loading-card" />
                <p>{t('board.loading')}</p>
            </div>
        );
    }

    const currentPlayer = displayGameState.players[displayGameState.currentPlayerIndex];
    const isMyTurn = displayGameState.phase === PHASES.BUYING && currentPlayer?.id === meId;
    const submittedProperty = me?.playedProperty ?? null;
    const checkTotal = (me?.checks ?? []).reduce((sum, value) => sum + value, 0);
    const offerHeading = displayGameState.phase === PHASES.BUYING
        ? isMyTurn ? t('offer.yourTurn') : t('offer.playerTurn', { name: currentPlayer?.name ?? t('rankings.player') })
        : !me ? t('offer.othersChoosing')
            : t(submittedProperty !== null ? 'offer.waitingForPlayers' : 'offer.chooseSecretly');

    const sendAction = (type, payload = {}) => {
        if (viewerRole !== 'participant' || pendingRef.current || presentationActiveRef.current) return;
        if (!previewMode) setActionPending(true);
        socket.emit(CLIENT_EVENTS.GAME_ACTION, { type, payload });
    };

    const closeRankings = () => {
        setRankingsOpen(false);
    };

    return (
        <div ref={boardRef} className="fs-shell" data-chrome="light">
            <GameErrorBanner errorEvent={errorEvent} />
            <div className="fs-main">
                <GameTopNav
                    boardFirst
                    gameDef={gameDef}
                    roomId={roomId}
                    isHost={isHost}
                    onEndGame={() => socket.emit(CLIENT_EVENTS.END_GAME)}
                    onRestartGame={() => socket.emit(CLIENT_EVENTS.RESTART_GAME)}
                    onBackToLobby={onBackToLobby}
                    onOpenHub={() => setMobileModalOpen(open => !open)}
                    keyBindings={<KeyBindingsContent />}
                />

                <main className="fs-table">
                    <div className="fs-table-inner">
                        <PlayerStrip
                            players={displayGameState.players}
                            meId={meId}
                            gameState={displayGameState}
                        />

                        {displayGameState.phase !== PHASES.GAME_OVER && (
                            <OfferArea
                                gameState={displayGameState}
                                heading={offerHeading}
                                hiddenPropertyValues={hiddenPropertyValues}
                                hiddenCheckIndexes={hiddenSaleCheckIndexes}
                            />
                        )}

                        {(displayGameState.phase === PHASES.SELLING || salePlayback) && (
                            <SellingPlayStrip
                                players={displayGameState.players}
                                meId={meId}
                                resolutionAwards={salePlayback}
                                activePlayerId={activeSalePlayerId}
                            />
                        )}

                        <section className="fs-dock" aria-label={t(me ? 'hand.handActions' : 'hand.spectatingRegion')}>
                            {me ? <>
                            <div className="fs-hand-heading">
                                <span className="fs-hand-label">{t('hand.yourHand')}</span>
                                <div className="fs-hand-meta">
                                    <strong className="fs-hand-value fs-hand-bills">{formatMoney(me.bills)}</strong>
                                    <span className="fs-hand-bills">{t('hand.billCount', { count: me.bills })}</span>
                                    <span className="fs-hand-separator" aria-hidden="true">·</span>
                                    <strong className="fs-hand-value fs-hand-checks">{formatMoney(checkTotal)}</strong>
                                    <span className="fs-hand-checks">{t('hand.checksLower')}</span>
                                </div>
                            </div>
                            <div className="fs-hand">
                                {(me.properties ?? []).map(property => (
                                    <PropertyCard
                                        key={property}
                                        value={property}
                                        selected={selectedProperty === property}
                                        disabled={displayGameState.phase !== PHASES.SELLING
                                            || pending
                                            || presentationActive
                                            || submittedProperty !== null}
                                        onClick={displayGameState.phase === PHASES.SELLING
                                            ? () => setSelectedProperty(property)
                                            : undefined}
                                    />
                                ))}
                                {displayGameState.phase === PHASES.SELLING && (me.checks ?? []).map((check, index) => (
                                    <CheckCard key={`${check}-${index}`} value={check} />
                                ))}
                                {(me.properties?.length ?? 0) === 0 && submittedProperty === null && (
                                    <p className="fs-empty-hand">{t('hand.emptyHand')}</p>
                                )}
                            </div>

                            </> : <p className={`fs-spectator-message${isGameOver ? ' is-game-over' : ''}`} role="status">{t('hand.spectating')}</p>}
                            {(me || isGameOver) && <div className="fs-controls">
                                {me && <div className="fs-play-heading">{t('controls.yourPlay')}</div>}
                                {displayGameState.phase === PHASES.BUYING && (
                                    <BuyingControls
                                        bidAmount={bidAmount}
                                        limits={bidLimits}
                                        disabled={pending || presentationActive || !isMyTurn}
                                        pending={pending}
                                        waitingFor={isMyTurn ? null : currentPlayer?.name ?? t('offer.currentBidder')}
                                        onChange={setBidAmount}
                                        onBid={() => sendAction(ACTIONS.BID, { amount: bidAmount })}
                                        onPass={() => sendAction(ACTIONS.PASS)}
                                    />
                                )}
                                {displayGameState.phase === PHASES.SELLING && (
                                    <SellingControls
                                        selectedProperty={selectedProperty}
                                        disabled={pending || presentationActive}
                                        pending={pending}
                                        submitted={submittedProperty}
                                        onPlay={() => sendAction(ACTIONS.PLAY_PROPERTY, { property: selectedProperty })}
                                    />
                                )}
                                {displayGameState.phase === PHASES.GAME_OVER && (
                                    <button
                                        ref={reopenRankingsRef}
                                        type="button"
                                        className="fs-action fs-action-primary fs-rankings-button"
                                        onClick={() => setRankingsOpen(true)}
                                    >
                                        {t('rankings.viewRankings')}
                                    </button>
                                )}
                            </div>}
                        </section>
                    </div>
                </main>
            </div>

            <div className={`fs-hub-wrap${isHubCollapsed ? ' is-collapsed' : ''}`}>
                <GameHub
                    boardFirst
                    showMobileTrigger={false}
                    chatLog={chatLog}
                    currentPlayerId={meId}
                    chatContainerRef={chatContainerRef}
                    onSendChat={sendChat}
                    rules={{
                        ...localizedRules,
                        rulebook: { ...localizedRules.rulebook, href: rulebookUrl },
                    }}
                    isMobileModalOpen={mobileModalOpen}
                    setMobileModalOpen={setMobileModalOpen}
                    isCollapsed={isHubCollapsed}
                    setIsCollapsed={setIsHubCollapsed}
                />
            </div>

            {rankingsOpen && (
                <RankingModal
                    finalScores={displayGameState.finalScores ?? []}
                    winnerIds={displayGameState.winnerIds ?? []}
                    onClose={closeRankings}
                />
            )}
            <ResolutionFlyLayer flyer={flyer} renderFlyer={renderFlyer} onDone={handleFlyerDone} />
        </div>
    );
}

function centerOf(element) {
    if (!element) return null;
    const { left, top, width, height } = element.getBoundingClientRect();
    return { x: left + width / 2, y: top + height / 2 };
}
