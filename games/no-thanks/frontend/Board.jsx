import { useState, useRef, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { MessageSquare, ScrollText, X } from 'lucide-react';
import { socket } from '@services/socket';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';
import { useIdentity } from '@hooks/useIdentity';
import { useGameState } from '@hooks/useGameState';
import { GameLayout } from '@/components/game/GameLayout';
import { GameTopNav } from '@/components/game/GameTopNav';
import { ChatPanel } from '@/components/game/ChatPanel';
import { RulesPanel } from '@/components/game/RulesPanel';
import { NumberCard, CardBack, ChipIcon, PlayerHand } from './assets.jsx';
import { FlyLayer } from './FlyLayer.jsx';
import { ACTIONS, DISPLAY, GAME_PHASES } from '../shared/constants.js';
import { NO_THANKS_VARIANTS } from '../shared/variants.js';
import { rules } from '../shared/rules.js';

// Ported from the user's nothanks-game.html demo. The dark board content (seats,
// play area, run-hands) is shared; only the SHELL differs by width:
//   • mobile (< lg): a from-scratch single column (chat/rules in a FAB drawer)
//   • desktop (≥ lg): GameLayout's reused chrome (top nav + chat/rules sidebar)
//     with our custom dark intel rail (variants + seats) and centre stage.
// Styling lives in one scoped <style> (.nt-* classes) so it can faithfully
// reproduce the demo without fighting Tailwind.

const STYLE = `
.nt-root{ height:100dvh; display:flex; flex-direction:column; overflow:hidden;
  background:radial-gradient(140% 80% at 50% -5%, #102826 0%, #0c1a19 40%, #07100F 100%) fixed;
  color:#cdd8d6; font-family:'Archivo',sans-serif; -webkit-font-smoothing:antialiased; }
.nt-scroll{ flex:1; overflow-y:auto; }
.nt-col{ max-width:460px; margin:0 auto; padding:18px 16px 110px; }
.nt-turn{ font-family:'Fraunces',serif; font-size:20px; color:#eef4f2; }
.nt-turn b{ font-style:italic; color:#D9AE52; }
.nt-turn b.other{ color:#8fb3ad; }
.nt-status{ min-height:18px; font-size:12.5px; color:#7e918e; letter-spacing:.03em; margin:4px 0 14px; }
.nt-grid{ max-width:240px; margin:8px auto 20px; display:grid; grid-template-columns:1fr 1fr; column-gap:16px; row-gap:9px; }
.nt-cell{ display:flex; flex-direction:column; align-items:center; justify-content:center; }
.nt-deck svg{ box-shadow:2px 3px 0 -1px #13302d, 4px 6px 0 -2px #0e2624; }
.nt-empty{ width:100%; aspect-ratio:5/7; border:1.5px dashed rgba(217,174,82,.2); border-radius:11px; }
.nt-label{ min-height:30px; display:flex; align-items:center; font-size:10px; letter-spacing:.07em;
  text-transform:uppercase; color:#8aa09c; text-align:center; }
.nt-pot{ display:flex; align-items:center; justify-content:center; gap:6px; min-height:30px; }
.nt-pot .lbl{ font-size:13px; color:#D9AE52; font-weight:600; }
.nt-pot.zero .lbl{ color:#7a8a86; font-weight:400; font-size:10px; letter-spacing:.07em; text-transform:uppercase; }
.nt-controls{ display:flex; gap:12px; justify-content:center; margin-bottom:24px; flex-wrap:wrap; }
.nt-btn{ font-family:'Archivo'; font-size:14px; letter-spacing:.03em; color:#eef4f2;
  background:rgba(217,174,82,.10); border:1px solid rgba(217,174,82,.4); padding:13px 22px;
  border-radius:999px; cursor:pointer; transition:.16s; }
.nt-btn:hover:not(:disabled){ background:rgba(217,174,82,.2); border-color:#D9AE52; }
.nt-btn:disabled{ opacity:.32; cursor:default; }
.nt-btn.primary{ background:#D9AE52; color:#1a1207; border-color:#D9AE52; font-weight:600; }
.nt-btn.primary:hover:not(:disabled){ filter:brightness(1.08); }
.nt-hint{ width:100%; text-align:center; font-size:11.5px; color:#9a7b4a; margin-top:2px; }
.nt-seat{ position:relative; border:1px solid rgba(217,174,82,.2); border-radius:14px; padding:14px 16px; margin-bottom:12px; transition:.2s; }
.nt-seat.active{ border-color:rgba(217,174,82,.55); background:rgba(217,174,82,.05); }
.nt-seat.you{ background:rgba(217,174,82,.04); }
.nt-seathead{ display:flex; align-items:center; gap:10px; font-size:13px; color:#cdd8d6; margin-bottom:10px; flex-wrap:wrap; }
.nt-who{ font-family:'Fraunces',serif; font-style:italic; font-size:17px; color:#eef4f2; }
.nt-tag{ font-size:10px; letter-spacing:.04em; padding:2px 7px; border-radius:999px;
  border:1px solid rgba(217,174,82,.35); color:#D9AE52; }
.nt-chipline{ display:inline-flex; align-items:center; gap:5px; color:#D9AE52; font-size:13px; }
.nt-stats{ margin-left:auto; display:inline-flex; gap:12px; align-items:center; }
.nt-stat{ font-size:11px; letter-spacing:.05em; color:#8aa09c; }
.nt-stat b{ color:#eef4f2; font-size:14px; font-variant-numeric:tabular-nums; }
.nt-stat.dim b{ color:#5a6b68; }
.nt-speak{ font-size:15px; line-height:1; padding:4px 9px; border-radius:999px;
  border:1px solid rgba(217,174,82,.35); background:rgba(255,255,255,.03); cursor:pointer; transition:.16s; }
.nt-speak:hover:not(:disabled){ border-color:#D9AE52; background:rgba(217,174,82,.16); }
.nt-speak:disabled{ opacity:.3; cursor:default; }
.nt-handrow{ display:flex; align-items:flex-end; gap:10px; }
.nt-handrow .nt-speak{ margin-left:auto; flex-shrink:0; }
.nt-bubble{ position:absolute; left:20px; top:-2px; transform:translateY(-100%); z-index:6;
  background:linear-gradient(180deg,#fbeec6,#e7cd8a); color:#2a1d07;
  font-family:'Fraunces',serif; font-weight:500; font-size:15px; line-height:1;
  padding:8px 14px; border-radius:14px 14px 14px 4px; white-space:nowrap; pointer-events:none;
  box-shadow:0 8px 20px rgba(0,0,0,.45); animation:nt-bubble 1.4s ease forwards; }
@keyframes nt-bubble{ 0%{opacity:0; transform:translateY(-90%) scale(.82);}
  16%{opacity:1; transform:translateY(-112%) scale(1.04);}
  72%{opacity:1; transform:translateY(-120%) scale(1);}
  100%{opacity:0; transform:translateY(-150%) scale(.96);} }
.nt-variants{ border:1px solid rgba(217,174,82,.2); border-radius:12px; padding:11px 14px;
  margin-bottom:14px; background:rgba(255,255,255,.02); }
.nt-variants .vlabel{ font-size:10px; letter-spacing:.2em; text-transform:uppercase; color:#8aa09c; margin-bottom:7px; }
.nt-variants .vrow{ display:flex; justify-content:space-between; gap:12px; font-size:12.5px; color:#9fb0ad; padding:2.5px 0; }
.nt-variants .vrow b{ color:#D9AE52; font-weight:600; }
.nt-fab{ position:fixed; bottom:24px; right:24px; width:54px; height:54px; border-radius:999px;
  background:#D9AE52; color:#1a1207; border:3px solid #0c1a19; display:flex; align-items:center;
  justify-content:center; box-shadow:0 8px 24px rgba(0,0,0,.5); cursor:pointer; z-index:40; transition:transform .14s; }
.nt-fab:active{ transform:scale(.94); }
.nt-modal{ position:fixed; inset:0; z-index:60; display:flex; flex-direction:column;
  background:rgba(7,16,15,.97); backdrop-filter:blur(8px); }
.nt-modalbar{ height:60px; display:flex; align-items:center; justify-content:space-between;
  padding:0 14px; border-bottom:1px solid rgba(217,174,82,.2); background:#0a1614; flex-shrink:0; }
.nt-tabs{ display:flex; gap:6px; background:rgba(255,255,255,.05); padding:4px; border-radius:12px; }
.nt-tab{ display:flex; align-items:center; gap:6px; padding:6px 14px; border-radius:8px; border:none;
  background:transparent; font-size:14px; font-weight:600; color:#8aa09c; cursor:pointer; }
.nt-tab.on{ background:rgba(217,174,82,.16); color:#e7cd8a; }
.nt-tab.on.rules{ color:#e7cd8a; }
.nt-modalbody{ flex:1; overflow:hidden; display:flex; flex-direction:column; }
.nt-rail{ height:100%; overflow-y:auto;
  background:radial-gradient(140% 90% at 50% -10%, #102826 0%, #0c1a19 50%, #07100F 100%);
  border-radius:16px; padding:14px; }
.nt-stagewrap{ width:100%; min-height:100%; display:flex; align-items:center; justify-content:center; }
.nt-stage{ width:100%; max-width:600px; text-align:center;
  background:radial-gradient(140% 80% at 50% -5%, #102826 0%, #0c1a19 45%, #07100F 100%);
  border:1px solid rgba(217,174,82,.15); border-radius:22px; padding:34px 28px; }
.nt-stage .nt-turn{ font-size:26px; }
.nt-stage .nt-grid{ max-width:280px; }
.nt-overlay{ position:fixed; inset:0; z-index:70; display:flex; align-items:center; justify-content:center;
  background:rgba(5,11,10,.8); backdrop-filter:blur(6px); padding:20px; }
.nt-panel{ background:linear-gradient(180deg,#11201e,#0a1413); border:1px solid rgba(217,174,82,.3);
  border-radius:18px; padding:30px 30px 26px; text-align:center; width:100%; max-width:340px;
  box-shadow:0 30px 60px rgba(0,0,0,.6); }
.nt-gotitle{ font-family:'Fraunces',serif; font-weight:300; font-size:32px; color:#eef4f2; }
.nt-gosub{ font-size:11px; color:#7e918e; letter-spacing:.16em; text-transform:uppercase; margin:2px 0 20px; }
.nt-gorow{ display:flex; justify-content:space-between; gap:24px; padding:10px 14px; border-radius:10px;
  font-size:15px; color:#b9c6c3; }
.nt-gorow.win{ background:rgba(217,174,82,.14); color:#f2e9d4; border:1px solid rgba(217,174,82,.35); }
.nt-gorow .pts{ font-variant-numeric:tabular-nums; color:#eef4f2; }
`;

// Taunt phrases (demo set + a few extras). Sent as an index in a `taunt-<i>` token.
const TAUNTS = [
    '拿吧拿吧', '这张血赚', '别怂', '信我', '就你了', '机不可失', '怕了？', '不敢拿',
    '稳的', '犹豫就输了', '这波不亏', '快拿快拿', '别想了',
];

const isNum = (v) => typeof v === 'number';
const chipText = (c) => (c === DISPLAY.MASKED ? '?' : c);

function useIsDesktop() {
    const q = '(min-width: 1024px)';
    const [desktop, setDesktop] = useState(() => typeof matchMedia === 'function' && matchMedia(q).matches);
    useEffect(() => {
        if (typeof matchMedia !== 'function') return undefined;
        const mq = matchMedia(q);
        const on = () => setDesktop(mq.matches);
        mq.addEventListener('change', on);
        return () => mq.removeEventListener('change', on);
    }, []);
    return desktop;
}

// ─── Play area: deck | current card / cards-left | pot ──────────────────────
function PlayArea({ gameState, centerHidden }) {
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
                                  style={{ width: '100%', height: 'auto',
                                           visibility: centerHidden ? 'hidden' : 'visible',
                                           filter: 'drop-shadow(0 12px 20px rgba(0,0,0,.5))' }} />}
            </div>
            <div className="nt-cell nt-label">剩 {deckRemaining} 张</div>
            <div className="nt-cell">
                <div className={`nt-pot ${currentCardChips ? '' : 'zero'}`}>
                    {currentCardChips > 0 ? (
                        <>
                            <div style={{ display: 'flex' }}>
                                {Array.from({ length: potShow }, (_, i) => (
                                    <div key={i} style={{ marginLeft: i === 0 ? 0 : -15,
                                                          filter: 'drop-shadow(0 3px 6px rgba(0,0,0,.6))' }}>
                                        <ChipIcon size={26} />
                                    </div>
                                ))}
                            </div>
                            <span className="lbl">×{currentCardChips}</span>
                        </>
                    ) : <span className="lbl">无筹码</span>}
                </div>
            </div>
        </div>
    );
}

// ─── A seat (self or opponent) — hands are always face-up (public table) ────
function Seat({ player, seatIndex, isSelf, isCurrentTurn, bubble, canTaunt, tauntDisabled, onTaunt }) {
    const klass = `nt-seat${isCurrentTurn ? ' active' : ''}${isSelf ? ' you' : ''}`;
    return (
        <div className={klass}>
            {bubble && <div className="nt-bubble" key={bubble.token}>{bubble.text}</div>}
            <div className="nt-seathead">
                <span className="nt-who">{player.name}</span>
                {isSelf && <span className="nt-tag">我</span>}
                <span className="nt-chipline" id={`nt-chips-${seatIndex}`}><ChipIcon size={18} /> ×{chipText(player.chips)}</span>
                <span className="nt-stats">
                    <span className={`nt-stat${isNum(player.cardScore) ? '' : ' dim'}`}>牌 <b>{player.cardScore}</b></span>
                    <span className={`nt-stat${isNum(player.score) ? '' : ' dim'}`}>分 <b>{player.score}</b></span>
                </span>
            </div>
            <div className="nt-handrow">
                <div id={`nt-hand-${seatIndex}`}>
                    <PlayerHand cards={player.cards} cardWidth={40} />
                </div>
                {isSelf && (
                    <button className="nt-speak" disabled={!canTaunt || tauntDisabled}
                            onClick={onTaunt} title="起哄当前玩家" aria-label="起哄">📣</button>
                )}
            </div>
        </div>
    );
}

// ─── Variants summary — read-only active house rules (desktop intel rail) ────
function VariantsSummary({ settings }) {
    if (!settings) return null;
    return (
        <div className="nt-variants">
            <div className="vlabel">本局规则</div>
            {NO_THANKS_VARIANTS.map((v) => {
                const value = settings[v.key];
                const shown = v.type === 'boolean'
                    ? (value ? '开' : '关')
                    : (v.options.find(o => o.value === value)?.label ?? String(value ?? '—'));
                return (
                    <div className="vrow" key={v.key}>
                        <span>{v.label}</span><b>{shown}</b>
                    </div>
                );
            })}
        </div>
    );
}

// ─── Game over overlay ──────────────────────────────────────────────────────
function GameOverOverlay({ finalScores, winnerIds, isHost, onRestart }) {
    return (
        <div className="nt-overlay">
            <div className="nt-panel">
                <div className="nt-gotitle">游戏结束</div>
                <div className="nt-gosub">分数最低者胜</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 24 }}>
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
                {isHost && (
                    <button className="nt-btn primary" onClick={onRestart} style={{ width: '100%' }}>
                        再来一局
                    </button>
                )}
            </div>
        </div>
    );
}

// ─── Main export ─────────────────────────────────────────────────────────────
export default function NoThanksBoard({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
    const { roomId } = useParams();
    const playerId = useIdentity();
    const isHost = initialRoomData?.hostId === playerId;
    const isDesktop = useIsDesktop();
    const seatsRef = useRef(null);
    const [hubOpen, setHubOpen] = useState(false);
    const [hubTab, setHubTab] = useState('chat');

    const { gameState, errorMsg, chatLog, chatContainerRef, sendChat } = useGameState({
        roomId, gameId: gameDef.id, initialGameState, onBackToLobby, onBackToRoom,
    });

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
                push({ kind: 'card', value: la.card, width: Math.round(cFrom.width) || 112,
                       from: ctr(cFrom), to: ctr(hTo), scaleTo: 0.36, arc: 26 });
            }
            if (la.nextCard != null) dealIn(la.nextCard, 200);
        } else if (la.kind === 'deal') {
            dealIn(gameState.currentCard, 0);
        }
    }, [gameState]);

    // ── Taunts: ephemeral speech bubbles broadcast between real players ─────────
    const [bubbles, setBubbles] = useState({});       // playerId -> { text, token }
    const [tauntCd, setTauntCd] = useState(false);    // client-side cooldown
    const bubbleTokenRef = useRef(0);

    useEffect(() => {
        const onReaction = ({ playerId: from, key } = {}) => {
            const m = /^taunt-(\d+)$/.exec(key || '');
            if (!m) return;
            const text = TAUNTS[Number(m[1])];
            if (!text) return;
            const token = ++bubbleTokenRef.current;
            setBubbles(b => ({ ...b, [from]: { text, token } }));
            setTimeout(() => setBubbles(b => (b[from]?.token === token
                ? Object.fromEntries(Object.entries(b).filter(([k]) => k !== from)) : b)), 1400);
        };
        socket.on(SERVER_EVENTS.PLAYER_REACTION, onReaction);
        return () => socket.off(SERVER_EVENTS.PLAYER_REACTION, onReaction);
    }, []);

    if (!gameState) return null;

    const isGameOver = gameState.phase === GAME_PHASES.GAME_OVER;
    const players = gameState.players ?? [];
    const cur = players[gameState.currentPlayerIndex];
    const selfPlayer = players.find(p => p.id === playerId);
    const isMyTurn = !isGameOver && cur?.id === playerId;
    const canPass = isMyTurn && isNum(selfPlayer?.chips) && selfPlayer.chips > 0;
    const canTaunt = !isGameOver && !isMyTurn && !!selfPlayer;

    const sendAction = (type) => socket.emit(CLIENT_EVENTS.GAME_ACTION, { type });
    const restart = () => socket.emit(CLIENT_EVENTS.RESTART_GAME);
    const sendTaunt = () => {
        if (!canTaunt || tauntCd) return;
        const i = Math.floor(Math.random() * TAUNTS.length);
        socket.emit(CLIENT_EVENTS.SEND_REACTION, { key: `taunt-${i}` });
        setTauntCd(true);
        setTimeout(() => setTauntCd(false), 1600);
    };

    const seats = players.map((p, i) => (
        <Seat key={p.id} player={p} seatIndex={i} isSelf={p.id === playerId}
              isCurrentTurn={!isGameOver && i === gameState.currentPlayerIndex}
              bubble={bubbles[p.id] || null}
              canTaunt={canTaunt} tauntDisabled={tauntCd} onTaunt={sendTaunt} />
    ));

    const stage = (
        <>
            <div className="nt-turn">
                {isGameOver ? '本局结束' : <>轮到 <b className={isMyTurn ? '' : 'other'}>{cur?.name}</b></>}
            </div>
            <div className="nt-status">{gameState.message}</div>
            <PlayArea gameState={gameState} centerHidden={centerHidden} />
            <div className="nt-controls">
                {isMyTurn ? (
                    <>
                        <button className="nt-btn" onClick={() => sendAction(ACTIONS.PASS_CARD)} disabled={!canPass}>
                            🙅 不了谢谢 · 付 1
                        </button>
                        <button className="nt-btn primary" onClick={() => sendAction(ACTIONS.TAKE_CARD)}>
                            🫳 拿走 · {gameState.currentCard ?? ''}{gameState.currentCardChips ? ` (+${gameState.currentCardChips})` : ''}
                        </button>
                        {!canPass && <div className="nt-hint">没有筹码了 — 只能拿牌。</div>}
                    </>
                ) : !isGameOver ? (
                    <div className="nt-hint">轮到 {cur?.name} 决定…</div>
                ) : null}
            </div>
        </>
    );

    const overlays = (
        <>
            <FlyLayer flyers={flyers} onDone={removeFlyer} />
            {isGameOver && gameState.finalScores && (
                <GameOverOverlay finalScores={gameState.finalScores} winnerIds={gameState.winnerIds ?? []}
                                 isHost={isHost} onRestart={restart} />
            )}
        </>
    );

    // ── Desktop (≥ lg): reuse GameLayout chrome (top nav + chat/rules sidebar) ──
    if (isDesktop) {
        return (
            <>
                <style>{STYLE}</style>
                <GameLayout
                    gameDef={gameDef}
                    roomId={roomId}
                    isHost={isHost}
                    onEndGame={() => socket.emit(CLIENT_EVENTS.END_GAME)}
                    onRestartGame={restart}
                    onBackToLobby={onBackToLobby}
                    errorMsg={errorMsg}
                    chatLog={chatLog}
                    chatContainerRef={chatContainerRef}
                    onSendChat={sendChat}
                    rules={rules}
                    intelTitle="玩家"
                    theme="petrol"
                    intelSlot={(
                        <div className="nt-rail">
                            <VariantsSummary settings={gameState.settings} />
                            {seats}
                        </div>
                    )}
                    boardSlot={<div className="nt-stagewrap"><div className="nt-stage">{stage}</div></div>}
                />
                {overlays}
            </>
        );
    }

    // ── Mobile (< lg): from-scratch single column + FAB chat/rules drawer ───────
    return (
        <>
            <style>{STYLE}</style>
            <div className="nt-root" data-chrome="petrol">
                <GameTopNav
                    gameDef={gameDef}
                    roomId={roomId}
                    isHost={isHost}
                    onEndGame={() => socket.emit(CLIENT_EVENTS.END_GAME)}
                    onRestartGame={restart}
                    onBackToLobby={onBackToLobby}
                    onToggleIntel={() => seatsRef.current?.scrollIntoView({ behavior: 'smooth' })}
                />

                <div className="nt-scroll">
                    <div className="nt-col">
                        {stage}
                        <div ref={seatsRef}>{seats}</div>
                    </div>
                </div>

                {errorMsg && (
                    <div style={{ position: 'fixed', top: 70, left: '50%', transform: 'translateX(-50%)', zIndex: 65,
                                  background: '#7f1d1d', color: '#fee2e2', padding: '8px 16px', borderRadius: 10, fontSize: 13 }}>
                        {errorMsg}
                    </div>
                )}

                <button className="nt-fab" onClick={() => setHubOpen(true)} title="通讯 / 规则">
                    <MessageSquare size={22} />
                </button>
                {hubOpen && (
                    <div className="nt-modal">
                        <div className="nt-modalbar">
                            <div className="nt-tabs">
                                <button className={`nt-tab${hubTab === 'chat' ? ' on' : ''}`} onClick={() => setHubTab('chat')}>
                                    <MessageSquare size={14} /> 通讯
                                </button>
                                <button className={`nt-tab rules${hubTab === 'rules' ? ' on' : ''}`} onClick={() => setHubTab('rules')}>
                                    <ScrollText size={14} /> 规则
                                </button>
                            </div>
                            <button onClick={() => setHubOpen(false)}
                                    style={{ padding: 8, background: 'rgba(255,255,255,.06)', color: '#cdd8d6', borderRadius: 999, border: 'none', cursor: 'pointer' }}>
                                <X size={20} />
                            </button>
                        </div>
                        <div className="nt-modalbody">
                            {hubTab === 'chat'
                                ? <ChatPanel chatLog={chatLog} chatContainerRef={chatContainerRef} onSendChat={sendChat} />
                                : <RulesPanel rules={rules} />}
                        </div>
                    </div>
                )}
            </div>
            {overlays}
        </>
    );
}
