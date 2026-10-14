import { useState } from 'react';
import { useParams } from 'react-router';
import { socket } from '@services/socket';
import { CLIENT_EVENTS } from '@shared/events';
import { ACTIONS, PHASES, FAUX_PAS_DISCARD } from '../shared/constants.js';
import { useIdentity } from '../../../platform/web/src/hooks/useIdentity';
import { useGameState } from '../../../platform/web/src/hooks/useGameState';
import { GameLayout } from '../../../platform/web/src/components/game/GameLayout';
import './high-society.css';

// ─── helpers ────────────────────────────────────────────────────────────────

function sumBid(bidArr) {
    return Array.isArray(bidArr) ? bidArr.reduce((a, b) => a + b, 0) : 0;
}

function sumMoney(moneyArr) {
    return Array.isArray(moneyArr) ? moneyArr.reduce((a, b) => a + b, 0) : 0;
}

function cardIsGreen(card) {
    return card && card.green === true;
}

function cardIsDisgrace(card) {
    return card && card.type === 'DISGRACE';
}

/**
 * Returns { name, effect, tag } descriptors for a status card.
 * Mirrors the demo's cardInfo() helper.
 */
function cardInfo(card, fauxPasDiscard = FAUX_PAS_DISCARD.LOWEST) {
    if (!card) return { name: '—', effect: '', tag: '' };
    if (card.type === 'LUXURY') {
        return {
            name: `Luxury ${card.value}`,
            effect: `Adds ${card.value} to your status.`,
            tag: '',
        };
    }
    if (card.type === 'PRESTIGE') {
        return {
            name: 'Prestige ×2',
            effect: 'Doubles your final status score. Multiple copies multiply.',
            tag: 'GREEN',
        };
    }
    if (card.type === 'DISGRACE') {
        const map = {
            FAUX_PAS: {
                name: 'Faux Pas',
                effect: fauxPasDiscard === FAUX_PAS_DISCARD.CHOOSE
                    ? 'Choose one of your luxury cards to discard (or void the next one you gain).'
                    : 'Discard your lowest luxury card immediately (or void the next one you gain).',
            },
            PASSE: {
                name: 'Passé −5',
                effect: 'Subtracts 5 from your final status score.',
            },
            SCANDALE: {
                name: 'Scandale ×½',
                effect: 'Halves your final status score.',
            },
        };
        const d = map[card.disgrace] || { name: card.disgrace, effect: '' };
        return { ...d, tag: card.green ? 'GREEN' : '' };
    }
    return { name: card.id, effect: '', tag: '' };
}

// ─── subcomponents ──────────────────────────────────────────────────────────

/** Green-card pips tracker (4 pips; 4th is the danger/end pip). */
function PipsTracker({ greenCount }) {
    const count = greenCount || 0;
    return (
        <div className="green-tracker">
            <span>To the End</span>
            <div className="pips">
                {[0, 1, 2, 3].map(i => (
                    <div
                        key={i}
                        className={[
                            'pip',
                            i === 3 ? 'final' : '',
                            i < count ? 'lit' : '',
                        ].join(' ').trim()}
                    />
                ))}
            </div>
        </div>
    );
}

/** A single status card in the auction zone. */
function StatusCard({ card }) {
    if (!card) return null;
    const isGreen = cardIsGreen(card);
    const isDisgrace = cardIsDisgrace(card);
    const info = cardInfo(card);
    const cardClass = [
        'status-card',
        isGreen ? 'is-green' : '',
        isDisgrace ? 'is-disgrace' : '',
    ].join(' ').trim();

    const cornerLabel =
        card.type === 'LUXURY' ? card.value
        : card.type === 'PRESTIGE' ? '×2'
        : card.disgrace === 'FAUX_PAS' ? 'FP'
        : card.disgrace === 'PASSE' ? '−5'
        : card.disgrace === 'SCANDALE' ? '×½'
        : '?';

    return (
        <div className={cardClass}>
            {isGreen && <div className="ind-seal" />}
            <div className="sc-corner tl">{cornerLabel}</div>
            <div className="sc-corner br">{cornerLabel}</div>
            <div className="sc-value">
                {card.type === 'LUXURY' && card.value}
                {card.type === 'PRESTIGE' && '×2'}
                {card.type === 'DISGRACE' && (
                    card.disgrace === 'FAUX_PAS' ? '✗' :
                    card.disgrace === 'PASSE' ? '−5' : '×½'
                )}
            </div>
            <div className="sc-label">{info.name}</div>
            {info.tag && <div className="sc-sub">{info.tag}</div>}
        </div>
    );
}

/** Card back — used for the deck slot. */
function CardBack() {
    return (
        <div className="card-back-deck">
            ◈
        </div>
    );
}

/** Mode banner: "For Auction / Bid to Win" or "Disgrace / Bid to Avoid". */
function ModeBanner({ mode }) {
    if (mode === 'REVERSE') {
        return (
            <div className="mode-banner">
                Disgrace
                <span className="big">Bid to Avoid</span>
            </div>
        );
    }
    return (
        <div className="mode-banner">
            For Auction
            <span className="big">Bid to Win</span>
        </div>
    );
}

/** High bid readout in the auction zone. */
function HighBidReadout({ highBid, highBidder, players, mode }) {
    const bidderName = highBidder != null && players[highBidder]
        ? players[highBidder].name
        : '';
    const label = mode === 'REVERSE' ? 'Highest to avoid' : 'Leading bid';
    return (
        <div className="highbid">
            <span className="lbl">{label}</span>
            <span className="amt">
                {highBid > 0 ? `£${highBid}` : '—'}
            </span>
            <div className="who" style={highBid <= 0 ? { opacity: 0.5 } : {}}>
                {highBid > 0 ? bidderName : 'no bids yet'}
            </div>
        </div>
    );
}

/** Minicard token for a player's tableau. */
function MiniCard({ card }) {
    const isSpecial = card.type === 'PRESTIGE' || (card.type === 'DISGRACE' && card.disgrace === 'SCANDALE');
    const isGreen = cardIsGreen(card);
    const label =
        card.type === 'LUXURY' ? card.value
        : card.type === 'PRESTIGE' ? '×2'
        : card.disgrace === 'FAUX_PAS' ? 'FP'
        : card.disgrace === 'PASSE' ? '−5'
        : '×½';
    return (
        <div className={`minicard${isSpecial ? ' special' : ''}`}>
            <span className="mc-v">{label}</span>
            {isGreen && <div className="mc-gem" />}
        </div>
    );
}

/** One player row in the opponents strip. */
function PlayerRow({ player, isActive, isPassed, meSeat }) {
    const isSelf = meSeat != null && player.seatIndex === meSeat;
    const bidTotal = sumBid(player.bid);
    const isPassing = isPassed;

    let bidCell;
    if (isPassing) {
        bidCell = <span className="pc-bid pass">bowed out</span>;
    } else if (player.bid && player.bid.length > 0) {
        bidCell = <span className="pc-bid">£{bidTotal}</span>;
    } else {
        bidCell = <span className="pc-bid pass">—</span>;
    }

    const cardClass = [
        'pcard',
        isActive ? 'active' : '',
        isPassing ? 'passed' : '',
        player.castOut ? 'castout' : '',
    ].join(' ').trim();

    return (
        <div className={cardClass}>
            <div className="pc-name">
                {player.name}
                {isSelf && <span style={{ fontSize: 10, color: 'var(--sapphire-bright)', marginLeft: 4 }}>（你）</span>}
                {isActive && <span className="turn-mark">◆</span>}
                {player.pendingFauxPas && (
                    <span
                        className="fauxpas-flag"
                        title="拿到失礼且手上没有奢侈品 —— 下一张获得的奢侈品会被作废"
                    >
                        ⚠ FAUX PAS PENDING
                    </span>
                )}
            </div>
            <div className="pc-tableau">
                {player.tableau && player.tableau.length > 0
                    ? player.tableau.map((card, i) => <MiniCard key={card.id || i} card={card} />)
                    : <span className="no-status">no status yet</span>
                }
            </div>
            {bidCell}
            {/* show cash count for opponents, cash sum for self */}
            {!isSelf && typeof player.moneyCount === 'number' && (
                <span className="pc-cash-count">{player.moneyCount} 张</span>
            )}
        </div>
    );
}

/** A single money chip. `committed` chips are locked-in bids. */
function Bill({ value, selected, committed, onClick, disabled }) {
    const cls = [
        'bill',
        selected ? 'selected' : '',
        committed ? 'committed' : '',
    ].join(' ').trim();
    return (
        <button type="button" className={cls} onClick={!committed ? onClick : undefined}
            disabled={committed || disabled} aria-label={`钱牌 ${value}${committed ? '，已提交' : ''}`}
            aria-pressed={committed ? undefined : Boolean(selected)}>
            <span className="chip-face">
                <span className="cv">{value}</span>
                <span className="cu">k</span>
            </span>
        </button>
    );
}

/** The action log shown in the intel column. */
function ActionLog({ log }) {
    if (!log || log.length === 0) return null;
    const visible = log.slice(-12).reverse();
    return (
        <div className="action-log">
            <div className="log-title">Action Log</div>
            <div className="log-entries">
                {visible.map((entry, i) => (
                    <div key={i} className="log-entry">{entry}</div>
                ))}
            </div>
        </div>
    );
}

/** Game-over results screen. */
function GameOver({ gameState, onBackToLobby }) {
    const { players, winnerIds, allCastOut } = gameState;

    // compute scores inline (mirrors engine's scorePlayer)
    function score(p) {
        let base = 0;
        for (const c of (p.tableau || [])) if (c.type === 'LUXURY') base += c.value;
        base -= 5 * (p.tableau || []).filter(c => c.disgrace === 'PASSE').length;
        base *= Math.pow(2, (p.tableau || []).filter(c => c.type === 'PRESTIGE').length);
        if ((p.tableau || []).some(c => c.disgrace === 'SCANDALE')) base *= 0.5;
        return base;
    }

    const subHeading = allCastOut
        ? 'All guests were cast out — no winner!'
        : winnerIds && winnerIds.length > 0
        ? 'The season concludes.'
        : 'The season concludes.';

    return (
        <div className="hs-gameover">
            <h2>The Season Ends</h2>
            <div className="h2sub">{subHeading}</div>
            <div className="results">
                {(players || []).map((p) => {
                    const isWinner = winnerIds && winnerIds.includes(p.id);
                    const isCastOut = p.castOut;
                    const moneySum = Array.isArray(p.money) ? sumMoney(p.money) : (p.moneyCount != null ? `${p.moneyCount} 张` : '?');
                    const pts = score(p);
                    return (
                        <div
                            key={p.id}
                            className={`res-row${isWinner ? ' winner' : ''}${isCastOut ? ' castout' : ''}`}
                        >
                            <div className="res-rank">{isWinner ? '◆' : isCastOut ? '✗' : '·'}</div>
                            <div className="res-name">
                                {p.name}
                                {isWinner && <span className="crown">♛</span>}
                                {isCastOut && <span className="tagout">cast out</span>}
                            </div>
                            <div className="res-score">
                                <span className="pts">{pts}</span>
                                <span className="cash">£{typeof moneySum === 'number' ? moneySum : moneySum}</span>
                            </div>
                        </div>
                    );
                })}
            </div>
            <button className="act primary" style={{ width: '100%' }} onClick={onBackToLobby}>
                Back to Lobby
            </button>
        </div>
    );
}

// ─── main Board component ────────────────────────────────────────────────────

export default function HighSocietyBoard({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
    const { roomId } = useParams();
    const meId = useIdentity();
    const isHost = initialRoomData?.hostId === meId;

    const { gameState, errorMsg, chatLog, chatContainerRef, sendChat } = useGameState({
        roomId,
        gameId: gameDef.id,
        initialGameState,
        onBackToLobby,
        onBackToRoom,
    });

    // local selection state: array of indices into me.money
    const [selectedIdx, setSelectedIdx] = useState([]);

    if (!gameState) {
        return (
            <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <p style={{ color: '#cdbf9f', fontFamily: 'Cormorant Garamond, serif', fontSize: 18, fontStyle: 'italic' }}>
                    Loading game…
                </p>
            </div>
        );
    }

    const sendAction = (type, payload = {}) => socket.emit(CLIENT_EVENTS.GAME_ACTION, {
        type, payload: { ...payload, actionSeq: gameState.actionSeq },
    });

    const { players, phase, mode, greenCount, deckRemaining, current, highBid, highBidder, passed, active, log } = gameState;

    const mePlayer = players ? players.find(p => p.id === meId) : null;
    const meSeat = mePlayer ? mePlayer.seatIndex : null;
    const isMyTurn = mePlayer && players[active] && players[active].id === meId;

    const modeClass = mode === 'REVERSE' ? 'mode-reverse' : 'mode-normal';
    const isAuction = phase === PHASES.AUCTION;
    const isDiscard = phase === PHASES.DISCARD_LUXURY;
    const fauxPasDiscard = gameState.settings?.fauxPasDiscard ?? FAUX_PAS_DISCARD.LOWEST;
    const variantLabel = fauxPasDiscard === FAUX_PAS_DISCARD.CHOOSE ? '失礼：玩家选择' : '失礼：自动弃最低';

    // ── selection helpers ──
    function toggleBill(idx) {
        setSelectedIdx(prev => {
            const pos = prev.indexOf(idx);
            if (pos >= 0) return prev.filter(i => i !== idx);
            return [...prev, idx];
        });
    }

    function doBid() {
        if (!mePlayer || !isMyTurn || !isAuction) return;
        const cards = selectedIdx.map(i => mePlayer.money[i]);
        sendAction(ACTIONS.BID, { cards });
        setSelectedIdx([]);
    }

    function doPass() {
        if (!isMyTurn || !isAuction) return;
        sendAction(ACTIONS.PASS);
        setSelectedIdx([]);
    }

    // ── bid validation ──
    const committedTotal = sumBid(mePlayer?.bid);
    const selValues = selectedIdx.map(i => mePlayer?.money?.[i]).filter(v => v != null);
    const selTotal = selValues.reduce((a, b) => a + b, 0);
    const projected = committedTotal + selTotal;
    const canBid = projected > (highBid || 0) && selValues.length > 0;

    let selInfo;
    let selWarn = false;
    if (mode === 'REVERSE') {
        if (selValues.length === 0) selInfo = <>Add money to raise, or <b>bow out</b> to take the card</>;
        else if (projected > (highBid || 0)) selInfo = <>Raise to <b>£{projected}</b> to stay clean</>;
        else { selInfo = <>Must exceed £{highBid}</>; selWarn = true; }
    } else {
        if (selValues.length === 0) selInfo = <>Select money to bid, or <b>bow out</b></>;
        else if (projected > (highBid || 0)) selInfo = <>Bid <b>£{projected}</b></>;
        else { selInfo = <>Must exceed £{highBid}</>; selWarn = true; }
    }

    const passLabel = mode === 'REVERSE' ? 'Bow Out & Take It' : 'Bow Out';
    const bidLabel = mode === 'REVERSE' ? 'Raise Bid' : 'Place Bid';
    const hint = mode === 'REVERSE'
        ? 'If you bow out now, you take this card but keep all your money.'
        : 'Bow out to reclaim any money you\'ve committed.';

    // passed seat indices this round
    const passedSet = new Set(passed || []);

    // ── Intel slot (log) ──
    const intelSlot = (
        <div className="hs-root" style={{ background: 'transparent', padding: 0, margin: 0 }}>
            <ActionLog log={log} />
        </div>
    );

    // ── Board slot ──
    const boardSlot = (
        <div className="hs-root" style={{ width: '100%', maxWidth: 680, margin: '0 auto' }}>
            <div className="hs-frame">
                <div className="hs-header">
                    <div className="hs-eyebrow">Knizia · 1995</div>
                    <h1 className="hs-h1">High Society</h1>
                    <div className="hs-rule-deco"><span className="dot" /></div>
                </div>

                <div className="topbar">
                    <PipsTracker greenCount={greenCount} />
                    <span className="hs-variant">{variantLabel}</span>
                </div>

                <main className="hs-main">
                    {phase === 'ENDED' ? (
                        <GameOver gameState={gameState} onBackToLobby={onBackToLobby} />
                    ) : (
                        <>
                            {/* Auction zone */}
                            <div className={`auction-zone ${modeClass}`}>
                                {isDiscard ? <div className="mode-banner">失礼结算<span className="big">选择弃掉一张奢侈品</span></div>
                                    : <ModeBanner mode={mode} />}
                                <div className="auction-grid">
                                    <div className="ag-cell">
                                        <CardBack />
                                    </div>
                                    <div className="ag-cell">
                                        {current && <StatusCard card={current} />}
                                    </div>
                                    <div className="ag-cell ag-text">
                                        <div className="ag-num">{deckRemaining ?? '?'}</div>
                                        <div className="ag-cap">cards left</div>
                                    </div>
                                    <div className="ag-cell ag-text">
                                        {current && (() => {
                                            const info = cardInfo(current, fauxPasDiscard);
                                            return (
                                                <>
                                                    <div className="ag-eyebrow">This card</div>
                                                    <div className="ag-name">{info.name}</div>
                                                    <div className="ag-effect">{info.effect}</div>
                                                    {info.tag && <div className="ag-tag">{info.tag}</div>}
                                                </>
                                            );
                                        })()}
                                    </div>
                                </div>
                                {isAuction && <HighBidReadout
                                    highBid={highBid}
                                    highBidder={highBidder}
                                    players={players}
                                    mode={mode}
                                />}
                            </div>

                            {/* Opponents/all-players strip */}
                            <div className="players-strip">
                                {(players || []).map((p) => {
                                    const isActive = players[active] && players[active].id === p.id;
                                    const isPassed = passedSet.has(p.seatIndex) && mode !== 'REVERSE';
                                    return (
                                        <PlayerRow
                                            key={p.id}
                                            player={p}
                                            isActive={isActive}
                                            isPassed={isPassed}
                                            meSeat={meSeat}
                                        />
                                    );
                                })}
                            </div>
                        </>
                    )}
                </main>
            </div>
        </div>
    );

    // ── Action slot (my money tray) ──
    const actionSlot = phase !== 'ENDED' && mePlayer && (
        <div className="hs-root" style={{ width: '100%', maxWidth: 680, margin: '0 auto', padding: '0 14px 18px' }}>
            <div className={`tray ${modeClass}`}>
                <div className="tray-head">
                    <span className="who">{mePlayer.name}</span>
                    <span className="cash">
                        In hand · <b>£{sumMoney(mePlayer.money)}</b>
                    </span>
                </div>

                {/* Selectable hand */}
                <div className="money-grid">
                    {(mePlayer.money || []).map((v, i) => (
                        <Bill
                            key={i}
                            value={v}
                            selected={selectedIdx.includes(i)}
                            committed={false}
                            disabled={!isMyTurn || !isAuction}
                            onClick={() => isMyTurn && isAuction && toggleBill(i)}
                        />
                    ))}
                </div>

                {/* Already committed chips */}
                {mePlayer.bid && mePlayer.bid.length > 0 && (
                    <div className="committed-row">
                        <div className="lbl">
                            Already committed — cannot take back · £{committedTotal}
                        </div>
                        <div className="money-grid">
                            {mePlayer.bid.map((v, i) => (
                                <Bill key={i} value={v} committed />
                            ))}
                        </div>
                    </div>
                )}

                {isDiscard && isMyTurn ? (
                    <div className="hs-discard-choice">
                        <p>选择弃掉一张奢侈品。完成后才会翻开下一张身份牌。</p>
                        <div className="hs-discard-options">
                            {mePlayer.tableau.filter(card => card.type === 'LUXURY').map(card => (
                                <button key={card.id} type="button" className="act ghost"
                                    onClick={() => sendAction(ACTIONS.DISCARD_LUXURY, { cardId: card.id })}>
                                    弃掉奢侈品 {card.value}
                                </button>
                            ))}
                        </div>
                    </div>
                ) : isMyTurn ? (
                    <>
                        <div className={`sel-info${selWarn ? ' warn' : ''}`}>{selInfo}</div>
                        <div className={`actions ${modeClass}`}>
                            <button className="act ghost" onClick={doPass}>{passLabel}</button>
                            <button className="act primary" onClick={doBid} disabled={!canBid}>{bidLabel}</button>
                        </div>
                        <div className="act-hint">{hint}</div>
                    </>
                ) : (
                    <div className="waiting-notice">
                        {isDiscard ? '等待选择弃牌：' : 'Waiting for '}{players[active] ? players[active].name : '…'}…
                    </div>
                )}
            </div>
        </div>
    );

    return (
        <GameLayout
            gameDef={gameDef}
            roomId={roomId}
            isHost={isHost}
            onEndGame={() => socket.emit(CLIENT_EVENTS.END_GAME)}
            onRestartGame={() => socket.emit(CLIENT_EVENTS.RESTART_GAME)}
            onBackToLobby={onBackToLobby}
            errorMsg={errorMsg}
            chatLog={chatLog}
            chatContainerRef={chatContainerRef}
            onSendChat={sendChat}
            rules={gameDef.rules}
            gameModeLabel={`Classic · ${variantLabel}`}
            intelTitle="Action Log"
            intelSlot={intelSlot}
            boardSlot={boardSlot}
            actionSlot={actionSlot}
        />
    );
}
