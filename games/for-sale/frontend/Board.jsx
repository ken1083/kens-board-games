import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { socket } from '@services/socket';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';
import { useIdentity } from '../../../platform/web/src/hooks/useIdentity';
import { useGameState } from '../../../platform/web/src/hooks/useGameState';
import { GameTopNav } from '../../../platform/web/src/components/game/GameTopNav';
import { GameHub } from '../../../platform/web/src/components/game/GameHub';
import { GameErrorBanner } from '../../../platform/web/src/components/game/GameErrorBanner';
import { ACTIONS, PHASES } from '../shared/constants.js';
import { formatCheckValue, getBidLimits, getPropertyTier, withRanks } from './model.js';
import lowPropertyArt from './assets/property-3.png';
import midPropertyArt from './assets/property-18.png';
import highPropertyArt from './assets/property-30.png';
import rulebookUrl from '../For-Sale_Rulebook_EN_IELLO_2020.pdf?url';
import './for-sale.css';

const PROPERTY_ART = {
    low: lowPropertyArt,
    mid: midPropertyArt,
    high: highPropertyArt,
};

function PropertyCard({ value, selected = false, disabled = false, hidden = false, onClick }) {
    if (hidden) {
        return <div className="fs-property fs-property-back" aria-label="Hidden submitted property" />;
    }

    const content = (
        <>
            <img src={PROPERTY_ART[getPropertyTier(value)]} alt="" draggable="false" />
            <strong className="fs-property-value">{value}</strong>
        </>
    );

    if (!onClick) {
        return <div className="fs-property" aria-label={`Property ${value}`}>{content}</div>;
    }

    return (
        <button
            type="button"
            className={`fs-property fs-property-button${selected ? ' is-selected' : ''}`}
            aria-label={`Property ${value}`}
            aria-pressed={selected}
            disabled={disabled}
            onClick={onClick}
        >
            {content}
        </button>
    );
}

function CheckCard({ value }) {
    return (
        <div className="fs-check" aria-label={formatCheckValue(value)}>
            <span className="fs-check-ornament" aria-hidden="true" />
            <span className="fs-check-medallion" aria-hidden="true">
                <span className="fs-check-currency">$</span>
                <strong>{value}</strong>
                {value !== 0 && <span className="fs-check-suffix">,000</span>}
            </span>
        </div>
    );
}

function playerStatus(player, gameState, isSelf) {
    if (gameState.phase === PHASES.BUYING) {
        if (gameState.passedSeatIndexes?.includes(player.seatIndex)) return 'Passed';
        if (gameState.currentPlayerIndex === player.seatIndex) return 'Current bidder';
        if (player.bid > 0) return `Bid ${player.bid}`;
        return 'Waiting';
    }
    if (gameState.phase === PHASES.SELLING) {
        const submitted = isSelf ? player.playedProperty !== null : player.hasPlayedProperty;
        return submitted ? 'Submitted' : 'Choosing';
    }
    return 'Finished';
}

function PlayerStrip({ players, meId, gameState }) {
    return (
        <section className="fs-players" aria-label="Players">
            {players.map(player => {
                const isSelf = player.id === meId;
                const isCurrent = gameState.phase === PHASES.BUYING
                    && gameState.currentPlayerIndex === player.seatIndex;
                const propertyCount = player.properties?.length ?? player.propertyCount ?? 0;
                const checkCount = player.checks?.length ?? player.checkCount ?? 0;
                return (
                    <article
                        className={`fs-player${isCurrent ? ' is-current' : ''}${isSelf ? ' is-self' : ''}`}
                        key={player.id}
                    >
                        <div className="fs-player-heading">
                            <strong>{player.name}</strong>
                            {isSelf && <span>You</span>}
                        </div>
                        <p>{playerStatus(player, gameState, isSelf)}</p>
                        <small>{propertyCount} Properties | {checkCount} Checks</small>
                    </article>
                );
            })}
        </section>
    );
}

function SaleRecap({ lastSale, players }) {
    if (!lastSale?.length) return null;
    const names = new Map(players.map(player => [player.id, player.name]));
    return (
        <section className="fs-sale-recap" aria-label="Previous sale results">
            <div className="fs-section-heading">
                <span>Previous sale</span>
                <strong>Property to check</strong>
            </div>
            <div className="fs-recap-list">
                {lastSale.map(result => (
                    <div className="fs-recap-item" key={result.playerId}>
                        <span>{names.get(result.playerId) ?? 'Player'}</span>
                        <strong>{result.property}</strong>
                        <span>to</span>
                        <strong>{formatCheckValue(result.check)}</strong>
                    </div>
                ))}
            </div>
        </section>
    );
}

function OfferArea({ gameState }) {
    const isBuying = gameState.phase === PHASES.BUYING;
    const values = isBuying ? gameState.propertiesInPlay ?? [] : gameState.checksInPlay ?? [];
    const remaining = isBuying ? gameState.propertyDeckRemaining : gameState.checkDeckRemaining;
    return (
        <section className="fs-offer" aria-label={isBuying ? 'Properties for sale' : 'Checks in play'}>
            <div className="fs-section-heading">
                <span>{isBuying ? 'Buying phase' : 'Selling phase'}</span>
                <strong>{isBuying ? 'Properties for sale' : 'Checks in play'}</strong>
                <small>{remaining ?? 0} left in deck</small>
            </div>
            <div className="fs-cards">
                {values.map((value, index) => isBuying
                    ? <PropertyCard key={value} value={value} />
                    : <CheckCard key={`${value}-${index}`} value={value} />)}
            </div>
        </section>
    );
}

export function BidStepper({ value, min, max, disabled, onChange }) {
    return (
        <div className="fs-stepper" aria-label="Bid amount">
            <button
                type="button"
                className="fs-stepper-limit"
                aria-label="Minimum bid"
                disabled={disabled || value <= min}
                onClick={() => onChange(min)}
            >
                MIN
            </button>
            <button
                type="button"
                aria-label="Decrease bid"
                disabled={disabled || value <= min}
                onClick={() => onChange(value - 1)}
            >
                -
            </button>
            <output aria-live="polite">{value}</output>
            <button
                type="button"
                aria-label="Increase bid"
                disabled={disabled || value >= max}
                onClick={() => onChange(value + 1)}
            >
                +
            </button>
            <button
                type="button"
                className="fs-stepper-limit"
                aria-label="Maximum bid"
                disabled={disabled || value >= max}
                onClick={() => onChange(max)}
            >
                MAX
            </button>
        </div>
    );
}

function BuyingControls({ bidAmount, limits, disabled, pending, waitingFor, onChange, onBid, onPass }) {
    const canBid = !disabled && limits.max >= limits.min
        && bidAmount >= limits.min && bidAmount <= limits.max;
    return (
        <div className="fs-action-content">
            <BidStepper
                value={bidAmount}
                min={limits.min}
                max={limits.max}
                disabled={disabled}
                onChange={onChange}
            />
            <div className="fs-action-buttons">
                <button type="button" className="fs-action fs-action-primary" disabled={!canBid} onClick={onBid}>
                    Bid
                </button>
                <button type="button" className="fs-action fs-action-secondary" disabled={disabled} onClick={onPass}>
                    Pass
                </button>
            </div>
            <p className="fs-action-status" aria-live="polite">
                {pending ? 'Waiting for server...' : waitingFor ? `Waiting for ${waitingFor}...` : limits.max < limits.min
                    ? 'You cannot raise this bid. Pass to take the lowest property.'
                    : `Valid bid: ${limits.min} to ${limits.max}`}
            </p>
        </div>
    );
}

function SellingControls({ selectedProperty, disabled, pending, submitted, onPlay }) {
    if (submitted !== null) {
        return (
            <div className="fs-waiting" aria-live="polite">
                <strong>Property {submitted} submitted</strong>
                <span>Waiting for the other players.</span>
            </div>
        );
    }
    return (
        <div className="fs-action-content fs-selling-action">
            <button
                type="button"
                className="fs-action fs-action-primary"
                disabled={disabled || selectedProperty === null}
                onClick={onPlay}
            >
                Play Card
            </button>
            <p className="fs-action-status" aria-live="polite">
                {pending ? 'Waiting for server...' : selectedProperty === null
                    ? 'Select one property.'
                    : `Property ${selectedProperty} selected.`}
            </p>
        </div>
    );
}

function RankingModal({ finalScores, winnerIds, onClose }) {
    const winners = new Set(winnerIds ?? []);
    return (
        <div className="fs-modal-backdrop">
            <section
                className="fs-ranking"
                role="dialog"
                aria-modal="true"
                aria-labelledby="fs-ranking-title"
            >
                <header>
                    <div>
                        <span>Game over</span>
                        <h2 id="fs-ranking-title">Final Rankings</h2>
                    </div>
                    <button type="button" autoFocus onClick={onClose} aria-label="Close rankings">Close</button>
                </header>
                <div className="fs-ranking-scroll">
                    <table>
                        <thead>
                            <tr>
                                <th>Rank</th>
                                <th>Player</th>
                                <th>Checks</th>
                                <th>Bills</th>
                                <th>Total Points</th>
                            </tr>
                        </thead>
                        <tbody>
                            {withRanks(finalScores).map(row => (
                                <tr className={winners.has(row.playerId) ? 'is-winner' : ''} key={row.playerId}>
                                    <td>{row.rank}</td>
                                    <th scope="row">
                                        {row.name}
                                        {winners.has(row.playerId) && <span className="fs-winner">Winner</span>}
                                    </th>
                                    <td>{formatCheckValue(row.checkTotal)}</td>
                                    <td>{row.bills}</td>
                                    <td><strong>{row.total}</strong></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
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
    const { roomId } = useParams();
    const meId = useIdentity();
    const isHost = initialRoomData?.hostId === meId;
    const [isHubCollapsed, setIsHubCollapsed] = useState(false);
    const [mobileModalOpen, setMobileModalOpen] = useState(false);
    const [pending, setPending] = useState(false);
    const pendingRef = useRef(false);
    const [selectedProperty, setSelectedProperty] = useState(null);
    const reopenRankingsRef = useRef(null);

    const { gameState, errorMsg, chatLog, chatContainerRef, sendChat } = useGameState({
        roomId,
        gameId: gameDef.id,
        initialGameState,
        onBackToLobby,
        onBackToRoom,
    });

    const me = gameState?.players?.find(player => player.id === meId) ?? null;
    const bidLimits = getBidLimits(gameState, me);
    const [bidAmount, setBidAmount] = useState(bidLimits.min);
    const isGameOver = gameState?.phase === PHASES.GAME_OVER;
    const [rankingsOpen, setRankingsOpen] = useState(isGameOver);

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
        if (gameState?.phase !== PHASES.SELLING
            || (selectedProperty !== null && !me?.properties?.includes(selectedProperty))) {
            setSelectedProperty(null);
        }
    }, [gameState?.phase, me?.properties, selectedProperty]);

    useEffect(() => {
        if (isGameOver) setRankingsOpen(true);
    }, [isGameOver]);

    useEffect(() => {
        if (!rankingsOpen) return undefined;
        const closeOnEscape = event => {
            if (event.key === 'Escape') {
                setRankingsOpen(false);
                requestAnimationFrame(() => reopenRankingsRef.current?.focus());
            }
        };
        window.addEventListener('keydown', closeOnEscape);
        return () => window.removeEventListener('keydown', closeOnEscape);
    }, [rankingsOpen]);

    if (!gameState || !me) {
        return (
            <div className="fs-loading" aria-live="polite">
                <div className="fs-loading-card" />
                <p>Setting the table...</p>
            </div>
        );
    }

    const currentPlayer = gameState.players[gameState.currentPlayerIndex];
    const isMyTurn = gameState.phase === PHASES.BUYING && currentPlayer?.id === meId;
    const submittedProperty = me.playedProperty ?? null;

    const sendAction = (type, payload = {}) => {
        if (pendingRef.current) return;
        if (!previewMode) setActionPending(true);
        socket.emit(CLIENT_EVENTS.GAME_ACTION, { type, payload });
    };

    const closeRankings = () => {
        setRankingsOpen(false);
        requestAnimationFrame(() => reopenRankingsRef.current?.focus());
    };

    return (
        <div className="fs-shell" data-chrome="light">
            <GameErrorBanner errorMsg={errorMsg} />
            <div className="fs-main">
                <GameTopNav
                    gameDef={gameDef}
                    roomId={roomId}
                    isHost={isHost}
                    onEndGame={() => socket.emit(CLIENT_EVENTS.END_GAME)}
                    onRestartGame={() => socket.emit(CLIENT_EVENTS.RESTART_GAME)}
                    onBackToLobby={onBackToLobby}
                    gameModeLabel="CLASSIC"
                />

                <main className="fs-table">
                    <div className="fs-table-inner">
                        <header className="fs-phase-banner">
                            <div>
                                <span>{gameState.phase === PHASES.BUYING ? 'Buying phase'
                                    : gameState.phase === PHASES.SELLING ? 'Selling phase' : 'Game over'}</span>
                                <strong>{gameState.phase === PHASES.BUYING
                                    ? isMyTurn ? 'Your turn to bid' : `${currentPlayer?.name ?? 'Player'} is bidding`
                                    : gameState.phase === PHASES.SELLING ? 'Choose a property in secret' : 'The final sale is complete'}</strong>
                            </div>
                            <div className="fs-bank-summary">
                                <span>Bills</span><strong>{me.bills}</strong>
                                <span>Checks</span><strong>{formatCheckValue((me.checks ?? []).reduce((sum, value) => sum + value, 0))}</strong>
                            </div>
                        </header>

                        <PlayerStrip players={gameState.players} meId={meId} gameState={gameState} />

                        {gameState.phase !== PHASES.GAME_OVER && <OfferArea gameState={gameState} />}
                        <SaleRecap lastSale={gameState.lastSale} players={gameState.players} />

                        <section className="fs-dock" aria-label="Your properties and actions">
                            <div className="fs-hand-heading">
                                <div className="fs-hand-summary">
                                    <span className="fs-hand-label">Your hand</span>
                                    <span className="fs-hand-separator" aria-hidden="true">·</span>
                                    <strong className="fs-hand-count fs-hand-properties">{me.properties?.length ?? 0}</strong>
                                    <span className="fs-hand-properties">{(me.properties?.length ?? 0) === 1 ? 'property' : 'properties'}</span>
                                    <span className="fs-hand-separator" aria-hidden="true">·</span>
                                    <strong className="fs-hand-count fs-hand-checks">{me.checks?.length ?? 0}</strong>
                                    <span className="fs-hand-checks">{(me.checks?.length ?? 0) === 1 ? 'check' : 'checks'}</span>
                                </div>
                                {submittedProperty !== null && (
                                    <div className="fs-submitted-card">
                                        <span>Submitted</span>
                                        <PropertyCard value={submittedProperty} />
                                    </div>
                                )}
                            </div>
                            <div className="fs-hand">
                                {(me.properties ?? []).map(property => (
                                    <PropertyCard
                                        key={property}
                                        value={property}
                                        selected={selectedProperty === property}
                                        disabled={gameState.phase !== PHASES.SELLING || pending || submittedProperty !== null}
                                        onClick={gameState.phase === PHASES.SELLING
                                            ? () => setSelectedProperty(property)
                                            : undefined}
                                    />
                                ))}
                                {(me.properties?.length ?? 0) === 0 && submittedProperty === null && (
                                    <p className="fs-empty-hand">No properties in hand.</p>
                                )}
                            </div>

                            <div className="fs-controls">
                                <div className="fs-play-heading">Your play</div>
                                {gameState.phase === PHASES.BUYING && (
                                    <BuyingControls
                                        bidAmount={bidAmount}
                                        limits={bidLimits}
                                        disabled={pending || !isMyTurn}
                                        pending={pending}
                                        waitingFor={isMyTurn ? null : currentPlayer?.name ?? 'the current bidder'}
                                        onChange={setBidAmount}
                                        onBid={() => sendAction(ACTIONS.BID, { amount: bidAmount })}
                                        onPass={() => sendAction(ACTIONS.PASS)}
                                    />
                                )}
                                {gameState.phase === PHASES.SELLING && (
                                    <SellingControls
                                        selectedProperty={selectedProperty}
                                        disabled={pending}
                                        pending={pending}
                                        submitted={submittedProperty}
                                        onPlay={() => sendAction(ACTIONS.PLAY_PROPERTY, { property: selectedProperty })}
                                    />
                                )}
                                {gameState.phase === PHASES.GAME_OVER && (
                                    <button
                                        ref={reopenRankingsRef}
                                        type="button"
                                        className="fs-action fs-action-primary fs-rankings-button"
                                        onClick={() => setRankingsOpen(true)}
                                    >
                                        View Rankings
                                    </button>
                                )}
                            </div>
                        </section>
                    </div>
                </main>
            </div>

            <div className={`fs-hub-wrap${isHubCollapsed ? ' is-collapsed' : ''}`}>
                <GameHub
                    chatLog={chatLog}
                    chatContainerRef={chatContainerRef}
                    onSendChat={sendChat}
                    rules={{
                        ...gameDef.rules,
                        rulebook: { ...gameDef.rules.rulebook, href: rulebookUrl },
                    }}
                    isMobileModalOpen={mobileModalOpen}
                    setMobileModalOpen={setMobileModalOpen}
                    isCollapsed={isHubCollapsed}
                    setIsCollapsed={setIsHubCollapsed}
                />
            </div>

            {rankingsOpen && (
                <RankingModal
                    finalScores={gameState.finalScores ?? []}
                    winnerIds={gameState.winnerIds ?? []}
                    onClose={closeRankings}
                />
            )}
        </div>
    );
}
