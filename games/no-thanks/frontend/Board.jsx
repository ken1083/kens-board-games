import { useState, useRef, useEffect, useCallback, useContext, useMemo } from 'react';
import { useParams } from 'react-router';
import { Trophy, X } from 'lucide-react';
import { Trans } from 'react-i18next';
import { socket, isPreviewMode, SOCKET_ACK_TIMEOUT_MS } from '@services/socket';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';
import { useIdentity } from '@hooks/useIdentity';
import { useGameState } from '@hooks/useGameState';
import { useTheme } from '@core/contexts/ThemeContext';
import { useLocale } from '@core/contexts/LocaleContext.jsx';
import { GameNavigationContext } from '@core/contexts/GameNavigationContext';
import { getPlayerColor } from '@shared/player-colors';
import { GameTopNav } from '@/components/game/GameTopNav';
import { GameErrorBanner } from '@/components/game/GameErrorBanner';
import { RoomSettingsList } from '@/components/game/RoomSettingsList';
import { useCopy } from '@/i18n/useCopy.js';
import { localizeGameRules } from '@/i18n/gameCopy.js';
import { formatRoomNames, localizeRoomVariant } from '@/i18n/roomCopy.js';
import { GameHub } from '@/components/game/GameHub';
import { NumberCard, CardBack, ChipIcon, PlayerHand } from './assets.jsx';
import { FlyLayer } from './FlyLayer.jsx';
import { ACTIONS, DISPLAY, GAME_PHASES } from '../shared/constants.js';
import { NO_THANKS_VARIANTS } from '../shared/variants.js';
import { rules } from '../shared/rules.js';
import { getResponsiveLayout } from './responsiveLayout.js';
import { handleNoThanksKeyDown } from './keyboard-controls.js';
import { KeyBindingsContent } from './KeyBindingsContent.jsx';
import { RankingDialog } from '../../../platform/web/src/components/game/RankingDialog.jsx';
import { useRankingShortcut } from '../../../platform/web/src/hooks/useRankingShortcut.js';
import rulebookUrl from '../02455-GB-AmigoRule.pdf?url';

import './Board.css';

const isNum = (v) => typeof v === 'number';
const chipText = (c) => (c === DISPLAY.MASKED ? '?' : c);

// ─── Chip pool (desktop): a faux-physics pile of coins for the pot ──────────
// Positions are a pure function of the chip index (deterministic scatter), so
// the pile is stable across re-renders and only grows; the newest chip drops in.
const POOL_CAP = 24;            // pots rarely exceed ~15; label still shows true N
const hash01 = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

function ChipPool({ count }) {
    const n = Math.min(count, POOL_CAP);
    return (
        <div className="nt-pool">
            {Array.from({ length: n }, (_, i) => {
                const x = (hash01(i * 2 + 1) - 0.5) * 46;   // scatter ±23px
                const y = (hash01(i * 2 + 2) - 0.5) * 30;   // scatter ±15px
                const rot = (hash01(i * 7 + 3) - 0.5) * 80; // ±40deg
                return (
                    <div key={i} className={`nt-poolchip${i === n - 1 ? ' drop' : ''}`}
                        style={{ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)`, zIndex: i }}>
                        <div className="nt-poolchip-rot" style={{ transform: `rotate(${rot}deg)` }}>
                            <ChipIcon size={24} />
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

// ─── Play area: deck | current card / cards-left | pot ──────────────────────
function PlayArea({ gameState, centerHidden, pool = false, t }) {
    const { currentCard, currentCardChips, deckRemaining } = gameState;
    const potShow = Math.min(currentCardChips, 4);
    return (
        <div className="nt-grid">
            <div className="nt-cell nt-deck" id="nt-deck" aria-hidden="true">
                <CardBack width={112} style={{ width: '100%', height: 'auto', borderRadius: 9 }} />
            </div>
            <div className="nt-cell" id="nt-center-card" role="img" aria-hidden={centerHidden || undefined}
                aria-label={currentCard == null ? t('table.emptyCard') : t('table.currentCard', { card: currentCard })}>
                {currentCard == null
                    ? <div className="nt-empty" />
                    : <NumberCard value={currentCard} width={112}
                        style={{
                            width: '100%', height: 'auto',
                            visibility: centerHidden ? 'hidden' : 'visible',
                            filter: 'drop-shadow(0 12px 20px rgba(0,0,0,.5))'
                        }} />}
            </div>
            <div className="nt-cell nt-label">
                <span aria-hidden="true">{t('table.deck', { count: deckRemaining })}</span>
                <span className="sr-only">{t('table.deckLabel', { count: deckRemaining })}</span>
            </div>
            <div className="nt-cell" aria-hidden={currentCardChips > 0 || undefined}>
                {currentCardChips <= 0 ? (
                    <div className="nt-pot zero"><span className="lbl">{t('table.noTokens')}</span></div>
                ) : pool ? (
                    <div className="nt-pot pool">
                        <ChipPool count={currentCardChips} />
                        <span className="lbl">×{currentCardChips}</span>
                    </div>
                ) : (
                    <div className="nt-pot">
                        <div style={{ display: 'flex' }}>
                            {Array.from({ length: potShow }, (_, i) => (
                                <div key={i} style={{
                                    marginLeft: i === 0 ? 0 : -15,
                                    filter: 'drop-shadow(0 3px 6px rgba(0,0,0,.6))'
                                }}>
                                    <ChipIcon size={26} />
                                </div>
                            ))}
                        </div>
                        <span className="lbl">×{currentCardChips}</span>
                    </div>
                )}
            </div>
            {currentCardChips > 0 && <span className="sr-only">{t('table.tokens', { count: currentCardChips })}</span>}
        </div>
    );
}

// Opponents' collected cards are always public.
function PlayerHeader({ player, seatIndex, isSelf = false, t }) {
    const session = useContext(GameNavigationContext);
    const member = session?.members?.find(member => member.id === player.id);
    return <div className="nt-playerhead">
        <span className="nt-avatar" aria-hidden="true" style={{ '--nt-avatar-color': getPlayerColor('no-thanks', member?.color, seatIndex) }}>{Array.from(player.name || '?')[0]}</span>
        <div className="nt-identity">
            <span className="nt-who" title={player.name} tabIndex={0}>{player.name}</span>
            {isSelf && <span className="nt-roles">{t('common:you')}</span>}
        </div>
        <div className="nt-numbers">
            <span className="nt-chipline" id={`nt-chips-${seatIndex}`} aria-hidden="true">
                <ChipIcon size={18} /><span>{chipText(player.chips)}</span>
            </span>
            <span className="sr-only">{isNum(player.chips) ? t('player.tokensLabel', { count: player.chips }) : t('player.tokensHidden')}</span>
            <span className="nt-stats">
                <span className={`nt-stat${isNum(player.cardScore) ? '' : ' dim'}`} aria-hidden="true">{t('player.cardScore')} <b>{player.cardScore}</b></span>
                <span className="sr-only">{isNum(player.cardScore) ? t('player.cardScoreLabel', { score: player.cardScore }) : t('player.cardScoreHidden')}</span>
                <span className={`nt-stat${isNum(player.score) ? '' : ' dim'}`} aria-hidden="true">{t('player.totalScore')} <b>{player.score}</b></span>
                <span className="sr-only">{isNum(player.score) ? t('player.totalScoreLabel', { score: player.score }) : t('player.totalScoreUnavailable')}</span>
            </span>
        </div>
    </div>;
}

function Seat({ player, seatIndex, isSelf = false, isCurrentTurn, handCardWidth = 40, t }) {
    const klass = `nt-seat${isCurrentTurn ? ' active' : ''}`;
    return (
        <div className={klass} aria-current={isCurrentTurn ? 'true' : undefined}>
            <PlayerHeader player={player} seatIndex={seatIndex} isSelf={isSelf} t={t} />
            <div className="nt-handrow">
                <div id={`nt-hand-${seatIndex}`} tabIndex={0} role="group" aria-label={isSelf ? t('player.yourCards') : t('player.cards', { name: player.name })}>
                    <PlayerHand cards={player.cards} cardWidth={handCardWidth} emptyLabel={t('player.empty')} />
                </div>
            </div>
        </div>
    );
}

function RoomSettings({ settings }) {
    const t = useCopy();
    if (!settings) return null;
    const variants = NO_THANKS_VARIANTS.map(variant => localizeRoomVariant(variant, 'no-thanks', t));
    return <div className="nt-room-settings"><RoomSettingsList rows={variants.map(v => {
        const value = settings[v.key];
        const shown = v.type === 'boolean'
            ? t(value ? 'roomPanel.on' : 'roomPanel.off')
            : (v.options.find(o => o.value === value)?.label ?? String(value ?? '—'));
        return { key: v.key, label: v.label, value: shown, description: v.description };
    })} /></div>;
}

// Equal minimum scores share the win; list order is not a tiebreaker.
function FinalResults({ finalScores, winnerIds, t }) {
    return (
        <div className="nt-results">
            <div className="nt-gosub">{t('results.subtitle')}</div>
            {finalScores.map(row => {
                const win = winnerIds.includes(row.playerId);
                return (
                    <div key={row.playerId} className={`nt-gorow${win ? ' win' : ''}`}>
                        <span>{win ? '🏆' : `${finalScores.findIndex(other => other.score === row.score) + 1}.`} {row.name}</span>
                        <span className="pts">{t('results.points', { count: row.score })}</span>
                    </div>
                );
            })}
        </div>
    );
}

function RankingModal({ finalScores, winnerIds, onClose, t }) {
    return (
        <RankingDialog className="nt-ranking-overlay" titleId="nt-ranking-title" descriptionId="nt-ranking-description"
            returnFocusSelector=".nt-results-trigger"
            onClose={onClose}>
            <div className="nt-ranking">
                <header><h2 id="nt-ranking-title">{t('results.title')}</h2><button onClick={onClose} aria-label={t('results.close')} autoFocus><X size={20} /></button></header>
                <p id="nt-ranking-description">{t('results.note')}</p>
                <FinalResults finalScores={finalScores} winnerIds={winnerIds} t={t} />
            </div>
        </RankingDialog>
    );
}

function turnHint(state, playerId, t, pending = false) {
    const current = state?.players?.[state.currentPlayerIndex];
    if (!current) return '';
    if (current.id !== playerId) return t('turn.other', { name: current.name });

    const turn = t('turn.yours');
    if (pending) return t('turn.pending', { turn });
    return current.chips === 0 ? t('turn.noTokens', { turn }) : turn;
}

function winnerText(state, t, locale) {
    const winnerIds = state.winnerIds ?? [];
    const names = (state.finalScores ?? []).filter(row => winnerIds.includes(row.playerId)).map(row => row.name);
    if (names.length === 0) return t('results.gameOver');
    const key = names.length > 1 ? 'results.sharedWinner' : 'results.winner';
    return '🏆 ' + t(key, { names: formatRoomNames(names, locale) });
}

function layoutOptions(state, playerId, override, t, locale) {
    const players = state?.players || [];
    const current = players[state?.currentPlayerIndex];
    const gameOver = state?.phase === GAME_PHASES.GAME_OVER;
    return {
        players, spectator: !players.some(player => player.id === playerId),
        gameOver, override,
        turnText: turnHint(state, playerId, t),
        pendingTurnText: current?.id === playerId ? turnHint(state, playerId, t, true) : undefined,
        winnerText: gameOver ? winnerText(state, t, locale) : undefined,
    };
}

// ─── Main export ─────────────────────────────────────────────────────────────
export default function NoThanksBoard({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
    const { roomId } = useParams();
    const playerId = useIdentity();
    const t = useCopy('no-thanks');
    const { locale } = useLocale();
    const localizedRules = useMemo(() => localizeGameRules(gameDef.id, {
        ...rules, rulebook: { ...rules.rulebook, href: rulebookUrl },
    }, locale), [gameDef.id, locale]);
    const isHost = initialRoomData?.hostId === playerId;
    const mainRef = useRef(null);
    const previewLayout = import.meta.env.DEV && typeof window !== 'undefined' && isPreviewMode()
        ? new URLSearchParams(window.location.search).get('ntLayout') : undefined;
    const [layout, setLayout] = useState(() => {
        if (typeof window === 'undefined') return getResponsiveLayout(390, 780, 390);
        return getResponsiveLayout(window.innerWidth - (window.innerWidth >= 1280 ? 340 : 0),
            window.innerHeight - (window.innerWidth >= 1280 ? 80 : 64), window.innerWidth,
            layoutOptions(initialGameState, playerId, previewLayout, t, locale));
    });
    // Global theme (light/dark). In light mode we drop data-chrome="petrol" so the
    // reused chrome (nav/hub/chat/rules) reverts to its native light styling, and
    // flip the board's own nt-* palette via data-nt-theme.
    const { theme } = useTheme();
    const isLight = theme === 'light';
    const chromeAttr = isLight ? 'default' : 'petrol';
    const ntTheme = isLight ? 'light' : 'dark';
    const [hubOpen, setHubOpen] = useState(false);
    const [isHubCollapsed, setIsHubCollapsed] = useState(false);
    const [actionPending, setActionPending] = useState(false);
    const pendingRef = useRef(false);
    const actionTimerRef = useRef(null);

    const { gameState, errorEvent, setErrorMsg, chatLog, chatContainerRef, sendChat } = useGameState({
        roomId, gameId: gameDef.id, initialGameState, onBackToLobby, onBackToRoom,
    });
    const hasGameState = Boolean(gameState);
    const playerCount = gameState?.players?.length ?? 0;
    const layoutRoundId = gameState?.roundId;
    const spectatorView = hasGameState && !gameState.players.some(player => player.id === playerId);
    const isGameOver = gameState?.phase === GAME_PHASES.GAME_OVER;
    useRankingShortcut(isGameOver, '.nt-results-trigger');
    const layoutStateRef = useRef(gameState);
    useEffect(() => { layoutStateRef.current = gameState; }, [gameState]);
    useEffect(() => {
        if (!mainRef.current) return undefined;
        let measuredSize, measuredWidth, measuredHeight;
        let mounted = true;
        const measure = () => {
            const main = mainRef.current;
            if (!mounted || !main) return;
            const width = main.clientWidth;
            const navHeight = main.querySelector(':scope > .gl-bar')?.offsetHeight || (window.innerWidth >= 1280 ? 80 : 64);
            const safeBottom = parseFloat(getComputedStyle(main).getPropertyValue('--nt-safe-bottom')) || 0;
            const height = window.innerHeight - navHeight - safeBottom;
            const editing = document.activeElement?.matches('input, textarea, [contenteditable="true"]');
            // Keep the pre-edit geometry through gradual keyboard-height changes, until blur.
            if (editing && width === measuredWidth && height < measuredHeight) return;
            const size = `${width}:${height}:${window.innerWidth}`;
            // A new hand may grow the page, but must not move controls mid-action.
            if (size === measuredSize) return;
            measuredSize = size;
            measuredWidth = width;
            measuredHeight = height;
            const next = getResponsiveLayout(width, height, window.innerWidth,
                layoutOptions(layoutStateRef.current, playerId, previewLayout, t, locale));
            setLayout(next);
        };
        const afterFocusOut = () => queueMicrotask(measure);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(mainRef.current);
        window.addEventListener('resize', measure);
        document.addEventListener('focusout', afterFocusOut);
        return () => {
            mounted = false;
            observer.disconnect();
            window.removeEventListener('resize', measure);
            document.removeEventListener('focusout', afterFocusOut);
        };
    }, [hasGameState, playerCount, layoutRoundId, spectatorView, isGameOver, previewLayout, playerId, t, locale]);

    const [rankingsOpen, setRankingsOpen] = useState(isGameOver);
    useEffect(() => {
        setRankingsOpen(isGameOver);
        if (isGameOver) setHubOpen(false);
    }, [isGameOver]);

    useEffect(() => {
        const releaseAction = () => {
            pendingRef.current = false;
            setActionPending(false);
            clearTimeout(actionTimerRef.current);
        };
        const events = [SERVER_EVENTS.GAME_STATE_UPDATED, SERVER_EVENTS.GAME_STARTED, SERVER_EVENTS.GAME_ERROR, 'disconnect'];
        events.forEach(event => socket.on(event, releaseAction));
        return () => {
            events.forEach(event => socket.off(event, releaseAction));
            clearTimeout(actionTimerRef.current);
        };
    }, []);

    // ── Animations: react to the engine's authoritative lastAction (seq-based) ──
    const [flyers, setFlyers] = useState([]);
    const [centerHidden, setCenterHidden] = useState(false);
    const prevSeqRef = useRef(0);
    const flyIdRef = useRef(0);
    const dealTokenRef = useRef(0);
    const removeFlyer = useCallback((id) => setFlyers(list => list.filter(x => x.id !== id)), []);

    useEffect(() => {
        const la = gameState?.lastAction;
        if (!la) return;
        const prev = prevSeqRef.current;
        if (la.seq === prev) return;
        const firstObs = prev === 0;
        prevSeqRef.current = la.seq;
        if (firstObs) return;  // don't replay history on mount / reconnect
        const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduce) return;

        const rect = (id) => { const e = document.getElementById(id); return e ? e.getBoundingClientRect() : null; };
        const ctr = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
        const ai = (gameState.players ?? []).findIndex(p => p.id === la.actor);
        const push = (fl) => setFlyers(list => [...list, { id: `f${++flyIdRef.current}`, ...fl }]);
        const revealAt = (token) => () => { if (dealTokenRef.current === token) setCenterHidden(false); };
        const dealIn = (value, delay) => {
            const d = rect('nt-deck'); const c = rect('nt-center-card');
            if (!d || !c || value == null) return;
            const token = ++dealTokenRef.current;
            const w = Math.round(c.width) || 112;
            setCenterHidden(true);
            const reveal = revealAt(token);
            const fire = () => push({ kind: 'deal', value, width: w, from: ctr(d), to: ctr(c), arc: 34, onFinish: reveal });
            if (delay) setTimeout(fire, delay); else fire();
            setTimeout(reveal, 1300);  // safety reveal if the flyer never settles
        };

        if (la.kind === 'pass' && ai >= 0) {
            const from = rect(`nt-chips-${ai}`); const to = rect('nt-center-card');
            if (from && to) push({ kind: 'chip', size: 28, from: ctr(from), to: ctr(to), arc: 62 });
        } else if (la.kind === 'take' && ai >= 0) {
            const cFrom = rect('nt-center-card'); const hTo = rect(`nt-hand-${ai}`);
            if (cFrom && hTo) {
                push({
                    kind: 'card', value: la.card, width: Math.round(cFrom.width) || 112,
                    from: ctr(cFrom), to: ctr(hTo), scaleTo: 0.36, arc: 26
                });
            }
            if (la.nextCard != null) dealIn(la.nextCard, 200);
        } else if (la.kind === 'deal') {
            dealIn(gameState.currentCard, 0);
        }
    }, [gameState]);

    const actionsBusy = actionPending || centerHidden || flyers.length > 0;
    useEffect(() => {
        const handleKeyDown = event => handleNoThanksKeyDown(event, {
            root: mainRef.current,
            locked: !hasGameState || spectatorView || isGameOver || actionsBusy || isPreviewMode(),
        });
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [hasGameState, spectatorView, isGameOver, actionsBusy]);

    if (!gameState) return null;

    const players = gameState.players ?? [];
    const cur = players[gameState.currentPlayerIndex];
    const selfPlayer = players.find(p => p.id === playerId);
    const isMyTurn = !isGameOver && cur?.id === playerId;
    const canPass = isMyTurn && isNum(selfPlayer?.chips) && selfPlayer.chips > 0;

    const winnerIds = gameState.winnerIds ?? [];
    const { currentCard, currentCardChips } = gameState;

    const sendAction = (type) => {
        if (!isMyTurn || pendingRef.current || isPreviewMode()) return;
        if (!socket.connected) {
            setErrorMsg({ key: 'no-thanks:feedback.offline' });
            return;
        }
        pendingRef.current = true;
        setActionPending(true);
        actionTimerRef.current = setTimeout(() => {
            pendingRef.current = false;
            setActionPending(false);
            setErrorMsg({ key: 'no-thanks:feedback.timeout' });
        }, SOCKET_ACK_TIMEOUT_MS);
        socket.volatile.emit(CLIENT_EVENTS.GAME_ACTION, {
            type, payload: { roundId: gameState.roundId ?? null, actionSeq: gameState.actionSeq ?? 0 },
        });
    };
    const restart = () => socket.emit(CLIENT_EVENTS.RESTART_GAME);
    const seats = players.map((p, i) => (
        <Seat key={p.id} player={p} seatIndex={i} isSelf={p.id === playerId}
            isCurrentTurn={!isGameOver && i === gameState.currentPlayerIndex}
            handCardWidth={layout.handWidth} t={t} />
    ));

    return (
        <>
            <GameErrorBanner errorEvent={errorEvent} />
            <div className="nt-shell" data-chrome={chromeAttr} data-nt-theme={ntTheme} data-player-count={players.length}
                data-nt-stack-height={layout.stackHeight} data-nt-stack-fits={layout.stackFits}
                data-nt-players-and-dock-fits={layout.playersAndDockFits}
                data-nt-layout={layout.mode} data-nt-density={layout.density}
                data-nt-spacing={layout.spacing} data-nt-size={layout.tokens.size} data-nt-narrow={layout.tokens.narrow}
                data-nt-seats-stacked={layout.mode === 'stack' && layout.seatsStacked}
                style={layout.css}>
                <div className="nt-main" ref={mainRef}>
                    <GameTopNav
                        boardFirst gameDef={gameDef} roomId={roomId} isHost={isHost}
                        onEndGame={() => socket.emit(CLIENT_EVENTS.END_GAME)}
                        onRestartGame={restart} onBackToLobby={onBackToLobby}
                        onOpenHub={() => setHubOpen(true)}
                        roomSettings={gameState.settings ? <RoomSettings settings={gameState.settings} /> : null}
                        keyBindings={<KeyBindingsContent />}
                    />
                    <main className="nt-layout">
                        <section className="nt-rail" aria-label={t('common:gameNav.intel')}>
                            <div className="nt-seats">{seats}</div>
                        </section>
                        <div className="nt-public">
                            <section className="nt-stage" aria-label={t('table.label')}>
                                {isGameOver && (
                                    <div className="nt-winbanner">{winnerText(gameState, t, locale)}</div>
                                )}
                                <PlayArea gameState={gameState} centerHidden={centerHidden} pool={layout.mode === 'split' && layout.density !== 'compact'} t={t} />
                            </section>
                            <div className="nt-personal">
                                {isGameOver && <section className="nt-dock" aria-label={t(selfPlayer ? 'results.title' : 'turn.spectatorLabel')}>
                                    {!selfPlayer && <div className="nt-spectator" role="status"><span>{t('turn.spectating')}</span></div>}
                                    <button className="nt-results-trigger" onClick={() => setRankingsOpen(true)}><Trophy size={18} />{t('results.view')}</button>
                                </section>}
                                {!isGameOver && <section className="nt-controls" aria-label={t(selfPlayer ? 'turn.label' : 'turn.spectatorLabel')}>
                                    {selfPlayer ? <>
                                    <button data-nt-action="pass" aria-keyshortcuts="N" className="nt-btn" aria-label={t('turn.passLabel')} onClick={() => sendAction(ACTIONS.PASS_CARD)} disabled={!canPass || actionsBusy}>
                                        <span>
                                            <Trans ns="no-thanks" t={t} i18nKey="turn.pass"
                                                components={{ cost: <span className="nt-btn-chips" />, token: <ChipIcon size={18} /> }} />
                                        </span>
                                    </button>
                                    <button data-nt-action="take" aria-keyshortcuts="T" className="nt-btn primary" aria-label={t(currentCardChips > 0 ? 'turn.takeWithTokens' : 'turn.takeLabel', { card: currentCard, count: currentCardChips })} onClick={() => sendAction(ACTIONS.TAKE_CARD)} disabled={!isMyTurn || actionsBusy}>
                                        <span>{t('turn.take', { card: currentCard })}</span>
                                        {currentCardChips > 0 && <span className="nt-btn-chips">+ {currentCardChips}<ChipIcon size={18} /></span>}
                                    </button>
                                    </> : <div className="nt-spectator" role="status"><span>{t('turn.spectating')}</span></div>}
                                    <div className={`nt-hint${selfPlayer ? '' : ' nt-spectator-turn'}`} role="status">
                                        {turnHint(gameState, playerId, t, actionPending)}
                                    </div>
                                </section>}
                            </div>
                        </div>
                    </main>
                </div>
                <div className={`nt-hub ${isHubCollapsed ? 'collapsed' : ''}`}>
                    <GameHub boardFirst
                        chatLog={chatLog} currentPlayerId={playerId} chatContainerRef={chatContainerRef} onSendChat={sendChat}
                        rules={localizedRules}
                        isMobileModalOpen={hubOpen} setMobileModalOpen={setHubOpen}
                        isCollapsed={isHubCollapsed} setIsCollapsed={setIsHubCollapsed} showMobileTrigger={false} />
                </div>
                {rankingsOpen && gameState.finalScores && <RankingModal finalScores={gameState.finalScores} winnerIds={winnerIds} onClose={() => setRankingsOpen(false)} t={t} />}
            </div>
            <FlyLayer flyers={flyers} onDone={removeFlyer} />
        </>
    );
}
