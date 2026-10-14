import { useState, useRef, useEffect, useCallback, useContext } from 'react';
import { useParams } from 'react-router';
import { Eye, Trophy, X } from 'lucide-react';
import { socket, isPreviewMode, SOCKET_ACK_TIMEOUT_MS } from '@services/socket';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';
import { useIdentity } from '@hooks/useIdentity';
import { useGameState } from '@hooks/useGameState';
import { useTheme } from '@core/contexts/ThemeContext';
import { GameNavigationContext } from '@core/contexts/GameNavigationContext';
import { getPlayerColor } from '@shared/player-colors';
import { GameTopNav } from '@/components/game/GameTopNav';
import { RoomSettingsList } from '@/components/game/RoomSettingsList';
import { GameHub } from '@/components/game/GameHub';
import { NumberCard, CardBack, ChipIcon, PlayerHand } from './assets.jsx';
import { FlyLayer } from './FlyLayer.jsx';
import { ACTIONS, DISPLAY, GAME_PHASES } from '../shared/constants.js';
import { NO_THANKS_VARIANTS } from '../shared/variants.js';
import { rules } from '../shared/rules.js';
import rulebookUrl from '../02455-GB-AmigoRule.pdf?url';

import './Board.css';

const isNum = (v) => typeof v === 'number';
const chipText = (c) => (c === DISPLAY.MASKED ? '?' : c);

function useMediaQuery(query) {
    const [matches, setMatches] = useState(() => typeof matchMedia === 'function' && matchMedia(query).matches);
    useEffect(() => {
        if (typeof matchMedia !== 'function') return undefined;
        const mq = matchMedia(query);
        const on = () => setMatches(mq.matches);
        mq.addEventListener('change', on);
        return () => mq.removeEventListener('change', on);
    }, [query]);
    return matches;
}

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
function PlayArea({ gameState, centerHidden, pool = false }) {
    const { currentCard, currentCardChips, deckRemaining } = gameState;
    const potShow = Math.min(currentCardChips, 4);
    return (
        <div className="nt-grid">
            <div className="nt-cell nt-deck" id="nt-deck">
                <CardBack width={112} style={{ width: '100%', height: 'auto', borderRadius: 9 }} />
            </div>
            <div className="nt-cell" id="nt-center-card">
                {currentCard == null
                    ? <div className="nt-empty" />
                    : <NumberCard value={currentCard} width={112}
                        style={{
                            width: '100%', height: 'auto',
                            visibility: centerHidden ? 'hidden' : 'visible',
                            filter: 'drop-shadow(0 12px 20px rgba(0,0,0,.5))'
                        }} />}
            </div>
            <div className="nt-cell nt-label">剩 {deckRemaining} 张</div>
            <div className="nt-cell">
                {currentCardChips <= 0 ? (
                    <div className="nt-pot zero"><span className="lbl">无筹码</span></div>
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
        </div>
    );
}

// Opponents' collected cards are always public.
function PlayerHeader({ player, seatIndex, isSelf = false }) {
    const session = useContext(GameNavigationContext);
    const member = session?.members?.find(member => member.id === player.id);
    return <div className="nt-playerhead">
        <span className="nt-avatar" aria-hidden="true" style={{ '--nt-avatar-color': getPlayerColor('no-thanks', member?.color, seatIndex) }}>{Array.from(player.name || '?')[0]}</span>
        <div className="nt-identity">
            <span className="nt-who" title={player.name} tabIndex={0}>{player.name}</span>
            {isSelf && <span className="nt-roles">YOU</span>}
        </div>
        <div className="nt-numbers">
            <span className="nt-chipline" id={`nt-chips-${seatIndex}`}><ChipIcon size={18} /> ×{chipText(player.chips)}</span>
            <span className="nt-stats">
                <span className={`nt-stat${isNum(player.cardScore) ? '' : ' dim'}`}>牌 <b>{player.cardScore}</b></span>
                <span className={`nt-stat${isNum(player.score) ? '' : ' dim'}`}>分 <b>{player.score}</b></span>
            </span>
        </div>
    </div>;
}

function Seat({ player, seatIndex, isSelf = false, isCurrentTurn, handCardWidth = 40 }) {
    const klass = `nt-seat${isCurrentTurn ? ' active' : ''}`;
    return (
        <div className={klass} aria-current={isCurrentTurn ? 'true' : undefined}>
            <PlayerHeader player={player} seatIndex={seatIndex} isSelf={isSelf} />
            <div className="nt-handrow">
                <div id={`nt-hand-${seatIndex}`} tabIndex={0} aria-label={isSelf ? '我的收集牌' : `${player.name}的收集牌`}>
                    <PlayerHand cards={player.cards} cardWidth={handCardWidth} />
                </div>
            </div>
        </div>
    );
}

function RoomSettings({ settings }) {
    if (!settings) return null;
    return <div className="nt-room-settings"><RoomSettingsList rows={NO_THANKS_VARIANTS.map(v => {
        const value = settings[v.key];
        const shown = v.type === 'boolean'
            ? (value ? '开' : '关')
            : (v.options.find(o => o.value === value)?.label ?? String(value ?? '—'));
        return { key: v.key, label: v.label, value: shown, description: v.description };
    })} /></div>;
}

// Equal minimum scores share the win; list order is not a tiebreaker.
function FinalResults({ finalScores, winnerIds }) {
    return (
        <div className="nt-results">
            <div className="nt-gosub">最终排名 · 分数最低者胜</div>
            {finalScores.map((row, i) => {
                const win = winnerIds.includes(row.playerId);
                return (
                    <div key={row.playerId} className={`nt-gorow${win ? ' win' : ''}`}>
                        <span>{win ? '🏆' : `${i + 1}.`} {row.name}</span>
                        <span className="pts">{row.score} 分</span>
                    </div>
                );
            })}
        </div>
    );
}

function RankingModal({ finalScores, winnerIds, onClose }) {
    const dialogRef = useRef(null);
    useEffect(() => {
        const dialog = dialogRef.current;
        const previousFocus = document.activeElement;
        dialog.showModal();
        return () => {
            dialog.close();
            const target = [previousFocus, document.querySelector('.nt-results-trigger')]
                .find(element => element?.isConnected && element.getClientRects().length
                    && !element.matches(':disabled') && !element.closest('[inert]'));
            target?.focus({ preventScroll: true });
        };
    }, []);
    return (
        <dialog ref={dialogRef} className="nt-ranking" aria-labelledby="nt-ranking-title"
            onCancel={event => { event.preventDefault(); onClose(); }}
            onKeyDown={event => {
                if (event.key === 'Tab') {
                    event.preventDefault();
                    event.currentTarget.querySelector('button').focus();
                }
            }}
            onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
            <header><h2 id="nt-ranking-title">本局排名</h2><button onClick={onClose} aria-label="关闭排名" autoFocus><X size={20} /></button></header>
            <p>牌分 − 筹码 = 最终得分。最低分相同的玩家并列获胜。</p>
            <FinalResults finalScores={finalScores} winnerIds={winnerIds} />
        </dialog>
    );
}

// ─── Main export ─────────────────────────────────────────────────────────────
export default function NoThanksBoard({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
    const { roomId } = useParams();
    const playerId = useIdentity();
    const isHost = initialRoomData?.hostId === playerId;
    const isDesktop = useMediaQuery('(min-width: 960px)');
    const isPhonePortrait = useMediaQuery('(max-width: 599px) and (orientation: portrait)');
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

    const { gameState, errorMsg, setErrorMsg, chatLog, chatContainerRef, sendChat } = useGameState({
        roomId, gameId: gameDef.id, initialGameState, onBackToLobby, onBackToRoom,
    });

    const isGameOver = gameState?.phase === GAME_PHASES.GAME_OVER;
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

    if (!gameState) return null;

    const players = gameState.players ?? [];
    const cur = players[gameState.currentPlayerIndex];
    const selfPlayer = players.find(p => p.id === playerId);
    const isMyTurn = !isGameOver && cur?.id === playerId;
    const canPass = isMyTurn && isNum(selfPlayer?.chips) && selfPlayer.chips > 0;

    const winnerIds = gameState.winnerIds ?? [];
    const winnerNames = (gameState.finalScores ?? [])
        .filter(r => winnerIds.includes(r.playerId)).map(r => r.name).join('、');

    const sendAction = (type) => {
        if (!isMyTurn || pendingRef.current || isPreviewMode()) return;
        if (!socket.connected) {
            setErrorMsg('连接已断开，操作未发送；恢复连接后请重新选择');
            return;
        }
        pendingRef.current = true;
        setActionPending(true);
        setErrorMsg('');
        actionTimerRef.current = setTimeout(() => {
            pendingRef.current = false;
            setActionPending(false);
            setErrorMsg('未能确认操作，请根据当前牌桌重试');
        }, SOCKET_ACK_TIMEOUT_MS);
        socket.volatile.emit(CLIENT_EVENTS.GAME_ACTION, {
            type, payload: { roundId: gameState.roundId ?? null, actionSeq: gameState.actionSeq ?? 0 },
        });
    };
    const restart = () => socket.emit(CLIENT_EVENTS.RESTART_GAME);
    const selfIndex = players.findIndex(p => p.id === playerId);
    const seats = players.flatMap((p, i) => !isPhonePortrait && p.id === playerId ? [] : [
        <Seat key={p.id} player={p} seatIndex={i} isSelf={p.id === playerId}
            isCurrentTurn={!isGameOver && i === gameState.currentPlayerIndex}
            handCardWidth={!isPhonePortrait && players.length >= 6 ? 30 : 40} />
    ]);

    return (
        <>
            <div className="nt-shell" data-chrome={chromeAttr} data-nt-theme={ntTheme} data-player-count={players.length}>
                <div className="nt-main">
                    <GameTopNav
                        boardFirst gameDef={gameDef} roomId={roomId} isHost={isHost}
                        onEndGame={() => socket.emit(CLIENT_EVENTS.END_GAME)}
                        onRestartGame={restart} onBackToLobby={onBackToLobby}
                        onOpenHub={() => setHubOpen(true)}
                        roomSettings={gameState.settings ? <RoomSettings settings={gameState.settings} /> : null}
                    />
                    <main className="nt-layout">
                        <section className="nt-rail" aria-label="玩家情报">
                            <div className="nt-seats">{seats}</div>
                        </section>
                        <section className="nt-stage" aria-label="公共牌桌">
                            {isGameOver && (
                                <div className="nt-winbanner">🏆 {winnerNames} {winnerIds.length > 1 ? '并列获胜' : '获胜'}</div>
                            )}
                            <div className="nt-status">{gameState.message}</div>
                            <PlayArea gameState={gameState} centerHidden={centerHidden} pool={isDesktop} />
                            <p className="nt-table-note">连续牌只计最小值 · 筹码每枚减 1 分</p>
                        </section>
                        <div className="nt-personal">
                            {(!isPhonePortrait || !selfPlayer || isGameOver) && <section className={`nt-dock${isMyTurn ? ' active' : ''}`} aria-current={isMyTurn ? 'true' : undefined} aria-label={selfPlayer ? (isPhonePortrait ? '本局结果' : '我的收集牌') : '观战状态'}>
                                {selfPlayer ? !isPhonePortrait && <>
                                    <div className="nt-dock-head">
                                        <PlayerHeader player={selfPlayer} seatIndex={selfIndex} isSelf />
                                    </div>
                                    <div className="nt-own-hand" id={`nt-hand-${selfIndex}`} tabIndex={0} aria-label="我的收集牌">
                                        <PlayerHand cards={selfPlayer.cards} cardWidth={52} />
                                    </div>
                                </> : <div className="nt-spectator"><Eye size={22} /><div><strong>You are spectating</strong><p>观战中 · 可查看公开牌桌、聊天与规则</p>{!isGameOver && <p className="nt-spectator-turn" role="status">{cur?.name} 的回合</p>}</div></div>}
                                {(!selfPlayer || isGameOver) && errorMsg && <div className="nt-error" role="alert">{errorMsg}</div>}
                                {isGameOver && <button className="nt-results-trigger" onClick={() => setRankingsOpen(true)}><Trophy size={18} />查看本局排名</button>}
                            </section>}
                            {selfPlayer && !isGameOver && <section className="nt-controls" aria-label="本回合操作">
                                <button className="nt-btn" onClick={() => sendAction(ACTIONS.PASS_CARD)} disabled={!canPass || actionPending || centerHidden}>
                                    <span>不了谢谢 · 付 1</span><ChipIcon size={18} />
                                </button>
                                <button className="nt-btn primary" aria-label={`拿走 ${gameState.currentCard ?? ''} 和 ${gameState.currentCardChips} 枚筹码`} onClick={() => sendAction(ACTIONS.TAKE_CARD)} disabled={!isMyTurn || actionPending || centerHidden}>
                                    <span>拿走 {gameState.currentCard}</span>
                                    {gameState.currentCardChips > 0 && <span className="nt-btn-chips">+ {gameState.currentCardChips}<ChipIcon size={18} /></span>}
                                </button>
                                <div className="nt-hint" role="status">
                                    {cur?.name} 的回合{actionPending ? ' · 提交中…' : isMyTurn && !canPass ? ' · 没有筹码，只能拿牌' : ''}
                                </div>
                                {errorMsg && <div className="nt-error" role="alert">{errorMsg}</div>}
                            </section>}
                        </div>
                    </main>
                </div>
                <div className={`nt-hub ${isHubCollapsed ? 'collapsed' : ''}`}>
                    <GameHub boardFirst chatLog={chatLog} currentPlayerId={playerId} chatContainerRef={chatContainerRef} onSendChat={sendChat}
                        rules={{ ...rules, rulebook: { ...rules.rulebook, href: rulebookUrl } }}
                        isMobileModalOpen={hubOpen} setMobileModalOpen={setHubOpen}
                        isCollapsed={isHubCollapsed} setIsCollapsed={setIsHubCollapsed} showMobileTrigger={false} />
                </div>
                {rankingsOpen && gameState.finalScores && <RankingModal finalScores={gameState.finalScores} winnerIds={winnerIds} onClose={() => setRankingsOpen(false)} />}
            </div>
            <FlyLayer flyers={flyers} onDone={removeFlyer} />
        </>
    );
}
