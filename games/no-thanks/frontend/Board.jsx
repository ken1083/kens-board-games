import { useState, useRef, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { MessageSquare, ScrollText, X } from 'lucide-react';
import { socket } from '@services/socket';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';
import { useIdentity } from '@hooks/useIdentity';
import { useGameState } from '@hooks/useGameState';
import { useTheme } from '@core/contexts/ThemeContext';
import { GameTopNav } from '@/components/game/GameTopNav';
import { GameHub } from '@/components/game/GameHub';
import { GameErrorBanner } from '@/components/game/GameErrorBanner';
import { ChatPanel } from '@/components/game/ChatPanel';
import { RulesPanel } from '@/components/game/RulesPanel';
// Per-game chrome theming (data-chrome="petrol"). GameLayout imports this too,
// but No Thanks builds its own shell and uses GameTopNav/GameHub directly — so
// without this import the petrol dark overrides for .gl-bar (top nav) and
// .gl-hub (sidebar) never load and the chrome falls back to its light Tailwind look.
import '@/components/game/chromeTheme.css';
import { NumberCard, CardBack, ChipIcon, PlayerHand } from './assets.jsx';
import { FlyLayer } from './FlyLayer.jsx';
import { ACTIONS, DISPLAY, GAME_PHASES } from '../shared/constants.js';
import { NO_THANKS_VARIANTS } from '../shared/variants.js';
import { rules } from '../shared/rules.js';

// Ported from the user's nothanks-game.html demo. The dark board content (seats,
// play area, run-hands) is shared; only the SHELL differs by width:
//   • mobile (< lg): a from-scratch single column (chat/rules in a FAB drawer)
//   • desktop (≥ lg): a custom Catan-style shell — GameTopNav spans intel+board,
//     below it a [intel | board] grid on one continuous petrol surface (no stage
//     card, no per-column header), with the reused GameHub as the right column.
// Styling lives in one scoped <style> (.nt-* classes) so it can faithfully
// reproduce the demo without fighting Tailwind.

const STYLE = `
/* Themeable palette. Dark (petrol/gold) is the default; [data-nt-theme="light"]
   swaps in a warm parchment/cream set. Cards, chips and the gold-bubble taunts
   stay literal (objects on the table, identical across themes). */
.nt-root, .nt-shell{
  --nt-bg: radial-gradient(140% 80% at 50% -5%, #102826 0%, #0c1a19 40%, #07100F 100%);
  --nt-ink:#eef4f2; --nt-ink-base:#cdd8d6; --nt-muted:#8aa09c; --nt-faint:#7e918e; --nt-dim:#5a6b68;
  --nt-cool:#8fb3ad; --nt-gold:#D9AE52; --nt-gold-soft:#e7cd8a; --nt-hint:#9a7b4a;
  --nt-line:rgba(217,174,82,.2); --nt-line-strong:rgba(217,174,82,.4); --nt-active-border:rgba(217,174,82,.55);
  --nt-surface:rgba(255,255,255,.03); --nt-surface-2:rgba(255,255,255,.05);
  --nt-chip-bg:rgba(217,174,82,.14); --nt-active-bg:rgba(217,174,82,.05);
  --nt-btn-bg:rgba(217,174,82,.10); --nt-btn-bg-hover:rgba(217,174,82,.2);
  --nt-modal-bg:rgba(7,16,15,.97); --nt-bar-bg:#0a1614;
  --nt-deck-sh1:#13302d; --nt-deck-sh2:#0e2624;
  --nt-me-bg:#D9AE52; --nt-me-fg:#1a1207;
  --nt-win-band:linear-gradient(90deg, rgba(245,236,214,0) 0%, rgba(245,236,214,.92) 35%, rgba(245,236,214,.92) 65%, rgba(245,236,214,0) 100%);
}
[data-nt-theme="light"]{
  --nt-bg: radial-gradient(140% 80% at 50% -5%, #fbf7ec 0%, #f4ecd8 45%, #ead9b8 100%);
  --nt-ink:#2c2a21; --nt-ink-base:#4a4236; --nt-muted:#8a7d62; --nt-faint:#a0957a; --nt-dim:#b6a98d;
  --nt-cool:#5f817a; --nt-gold:#a8761a; --nt-gold-soft:#7d5f16; --nt-hint:#9a7b4a;
  --nt-line:rgba(168,118,26,.30); --nt-line-strong:rgba(168,118,26,.5); --nt-active-border:rgba(168,118,26,.6);
  --nt-surface:rgba(120,90,20,.06); --nt-surface-2:rgba(120,90,20,.10);
  --nt-chip-bg:rgba(217,174,82,.26); --nt-active-bg:rgba(217,174,82,.16);
  --nt-btn-bg:rgba(168,118,26,.12); --nt-btn-bg-hover:rgba(168,118,26,.22);
  --nt-modal-bg:rgba(250,246,236,.98); --nt-bar-bg:#f3ead4;
  --nt-deck-sh1:#13302d; --nt-deck-sh2:#0e2624;
  --nt-me-bg:#2c2a21; --nt-me-fg:#fbf7ec;
  --nt-win-band:linear-gradient(90deg, rgba(217,174,82,0) 0%, rgba(217,174,82,.92) 35%, rgba(217,174,82,.92) 65%, rgba(217,174,82,0) 100%);
}
.nt-root{ height:100dvh; display:flex; flex-direction:column; overflow:hidden;
  background:var(--nt-bg) fixed;
  color:var(--nt-ink-base); font-family:'Archivo',sans-serif; -webkit-font-smoothing:antialiased; }
.nt-scroll{ flex:1; overflow-y:auto; }
.nt-col{ max-width:460px; margin:0 auto; padding:18px 16px 110px; }
.nt-turn{ font-family:'Fraunces',serif; font-size:20px; color:var(--nt-ink); }
.nt-turn b{ font-style:italic; color:var(--nt-gold); }
.nt-turn b.other{ color:var(--nt-cool); }
.nt-status{ min-height:18px; font-size:12.5px; color:var(--nt-faint); letter-spacing:.03em; margin:4px 0 14px; }
.nt-grid{ max-width:240px; margin:8px auto 20px; display:grid; grid-template-columns:1fr 1fr; column-gap:16px; row-gap:9px; }
.nt-cell{ display:flex; flex-direction:column; align-items:center; justify-content:center; }
.nt-deck svg{ box-shadow:2px 3px 0 -1px var(--nt-deck-sh1), 4px 6px 0 -2px var(--nt-deck-sh2); }
.nt-empty{ width:100%; aspect-ratio:5/7; border:1.5px dashed var(--nt-line); border-radius:11px; }
.nt-label{ min-height:30px; display:flex; align-items:center; font-size:10px; letter-spacing:.07em;
  text-transform:uppercase; color:var(--nt-muted); text-align:center; }
.nt-pot{ display:flex; align-items:center; justify-content:center; gap:6px; min-height:30px; }
.nt-pot .lbl{ font-size:13px; color:var(--nt-gold); font-weight:600; }
.nt-pot.zero .lbl{ color:var(--nt-faint); font-weight:400; font-size:10px; letter-spacing:.07em; text-transform:uppercase; }
/* Desktop chip pool — a faux-physics pile of coins; newest drops in. */
.nt-pot.pool{ flex-direction:column; gap:3px; }
.nt-pool{ position:relative; width:96px; height:58px; }
.nt-poolchip{ position:absolute; transform:translate(-50%,-50%); filter:drop-shadow(0 2px 3px rgba(0,0,0,.5)); }
.nt-poolchip.drop{ animation:nt-pooldrop .34s cubic-bezier(.34,1.56,.64,1); }
@keyframes nt-pooldrop{
  0%{ transform:translate(-50%, calc(-50% - 18px)); opacity:0; }
  55%{ opacity:1; }
  100%{ transform:translate(-50%,-50%); } }
@media (prefers-reduced-motion: reduce){ .nt-poolchip.drop{ animation:none; } }
.nt-controls{ display:flex; gap:12px; justify-content:center; margin-bottom:24px; flex-wrap:wrap; }
.nt-btn{ font-family:'Archivo'; font-size:14px; letter-spacing:.03em; color:var(--nt-ink);
  background:var(--nt-btn-bg); border:1px solid var(--nt-line-strong); padding:13px 22px;
  border-radius:999px; cursor:pointer; transition:.16s;
  display:inline-flex; align-items:center; gap:6px; }
.nt-btn-chips{ display:inline-flex; align-items:center; gap:3px; }
.nt-btn:hover:not(:disabled){ background:var(--nt-btn-bg-hover); border-color:var(--nt-gold); }
.nt-btn:disabled{ opacity:.32; cursor:default; }
.nt-btn.primary{ background:#D9AE52; color:#1a1207; border-color:#D9AE52; font-weight:600; }
.nt-btn.primary:hover:not(:disabled){ filter:brightness(1.08); }
.nt-hint{ width:100%; text-align:center; font-size:11.5px; color:var(--nt-hint); margin-top:2px; }
.nt-seat{ position:relative; border:1px solid var(--nt-line); border-radius:14px; padding:14px 16px; margin-bottom:12px; transition:.2s; }
.nt-seat.active{ border-color:var(--nt-active-border); background:var(--nt-active-bg); }
.nt-seathead{ display:flex; align-items:center; gap:10px; font-size:13px; color:var(--nt-ink-base); margin-bottom:10px; flex-wrap:wrap; }
.nt-who{ font-family:'Fraunces',serif; font-style:italic; font-size:17px; color:var(--nt-ink); }
.nt-tag{ font-size:10px; letter-spacing:.04em; padding:2px 7px; border-radius:999px;
  border:1px solid var(--nt-line-strong); color:var(--nt-gold); }
/* "我" gets a solid high-contrast pill (own indicator), distinct from the
   active-turn seat's border+bg so the two never read as the same effect. */
.nt-tag.me{ background:var(--nt-me-bg); color:var(--nt-me-fg); border:none; font-weight:700; }
.nt-chipline{ display:inline-flex; align-items:center; gap:5px; color:var(--nt-gold); font-size:13px; }
.nt-stats{ margin-left:auto; display:inline-flex; gap:12px; align-items:center; }
.nt-stat{ font-size:11px; letter-spacing:.05em; color:var(--nt-muted); }
.nt-stat b{ color:var(--nt-ink); font-size:14px; font-variant-numeric:tabular-nums; }
.nt-stat.dim b{ color:var(--nt-dim); }
.nt-speak{ font-size:15px; line-height:1; padding:4px 9px; border-radius:999px;
  border:1px solid var(--nt-line-strong); background:var(--nt-surface); cursor:pointer; transition:.16s; }
.nt-speak:hover:not(:disabled){ border-color:var(--nt-gold); background:var(--nt-chip-bg); }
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
.nt-vchips{ display:flex; flex-wrap:wrap; gap:6px; margin-bottom:16px; }
.nt-vchip{ font-size:10.5px; font-weight:700; letter-spacing:.04em; padding:3px 9px; border-radius:8px;
  background:var(--nt-chip-bg); color:var(--nt-gold-soft); white-space:nowrap; font-variant-numeric:tabular-nums; }
.nt-vchip.dim{ background:var(--nt-surface-2); color:var(--nt-faint); }
.nt-fab{ position:fixed; bottom:24px; right:24px; width:54px; height:54px; border-radius:999px;
  background:#D9AE52; color:#1a1207; border:3px solid #0c1a19; display:flex; align-items:center;
  justify-content:center; box-shadow:0 8px 24px rgba(0,0,0,.5); cursor:pointer; z-index:40; transition:transform .14s; }
.nt-fab:active{ transform:scale(.94); }
.nt-modal{ position:fixed; inset:0; z-index:60; display:flex; flex-direction:column;
  background:var(--nt-modal-bg); backdrop-filter:blur(8px); }
.nt-modalbar{ height:60px; display:flex; align-items:center; justify-content:space-between;
  padding:0 14px; border-bottom:1px solid var(--nt-line); background:var(--nt-bar-bg); flex-shrink:0; }
.nt-tabs{ display:flex; gap:6px; background:var(--nt-surface-2); padding:4px; border-radius:12px; }
.nt-tab{ display:flex; align-items:center; gap:6px; padding:6px 14px; border-radius:8px; border:none;
  background:transparent; font-size:14px; font-weight:600; color:var(--nt-muted); cursor:pointer; }
.nt-tab.on{ background:var(--nt-chip-bg); color:var(--nt-gold-soft); }
.nt-tab.on.rules{ color:var(--nt-gold-soft); }
.nt-modalbody{ flex:1; overflow:hidden; display:flex; flex-direction:column; }
/* ── Desktop shell (custom, Catan-style): top nav spans intel+board; one
   continuous surface (intel rail + board share the shell background,
   no seam, no stage card). ── */
.nt-shell{ height:100dvh; display:flex; overflow:hidden; color:var(--nt-ink-base);
  font-family:'Archivo',sans-serif; -webkit-font-smoothing:antialiased;
  background:var(--nt-bg) fixed; }
.nt-shell-main{ flex:1; min-width:0; display:flex; flex-direction:column; }
.nt-shell-grid{ flex:1; min-height:0; display:grid;
  grid-template-columns:minmax(400px, 40%) 1fr; overflow:hidden; }
.nt-rail{ min-height:0; overflow-y:auto; padding:16px 18px 28px; background:transparent; }
.nt-boardcol{ min-width:0; min-height:0; overflow-y:auto;
  display:flex; align-items:center; justify-content:center; padding:24px; }
.nt-stage{ width:100%; max-width:600px; text-align:center; }
.nt-stage .nt-turn{ font-size:26px; }
.nt-stage .nt-winbanner{ font-size:27px; }
.nt-stage .nt-grid{ max-width:280px; }
/* Winner banner (all sizes) + inline final ranking (no modal). */
/* Full-width (1fr) centered banner: a band that's solid behind the text and
   fades to transparent toward both ends. Colour is theme-set via --nt-win-band
   (gold in light, champagne in dark). */
.nt-winbanner{ width:100%; box-sizing:border-box; text-align:center;
  font-family:'Fraunces',serif; font-style:italic; font-weight:500; font-size:23px;
  letter-spacing:.02em; color:#1a1207; padding:14px 16px; margin-bottom:2px;
  background:var(--nt-win-band); }
.nt-results{ display:flex; flex-direction:column; gap:8px; max-width:340px; margin:6px auto 24px; }
.nt-gosub{ font-size:11px; color:var(--nt-faint); letter-spacing:.16em; text-transform:uppercase; margin:2px 0 8px; }
.nt-gorow{ display:flex; justify-content:space-between; gap:24px; padding:10px 14px; border-radius:10px;
  font-size:15px; color:var(--nt-ink-base); }
.nt-gorow.win{ background:var(--nt-chip-bg); color:var(--nt-ink); border:1px solid var(--nt-line-strong); }
.nt-gorow .pts{ font-variant-numeric:tabular-nums; color:var(--nt-ink); }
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

// ─── A seat (self or opponent) — hands are always face-up (public table) ────
function Seat({ player, seatIndex, isSelf, isCurrentTurn, bubble, canTaunt, tauntDisabled, onTaunt, handCardWidth = 40 }) {
    const klass = `nt-seat${isCurrentTurn ? ' active' : ''}`;
    return (
        <div className={klass}>
            {bubble && <div className="nt-bubble" key={bubble.token}>{bubble.text}</div>}
            <div className="nt-seathead">
                <span className="nt-who">{player.name}</span>
                {isSelf && <span className="nt-tag me">我</span>}
                <span className="nt-chipline" id={`nt-chips-${seatIndex}`}><ChipIcon size={18} /> ×{chipText(player.chips)}</span>
                <span className="nt-stats">
                    <span className={`nt-stat${isNum(player.cardScore) ? '' : ' dim'}`}>牌 <b>{player.cardScore}</b></span>
                    <span className={`nt-stat${isNum(player.score) ? '' : ' dim'}`}>分 <b>{player.score}</b></span>
                </span>
            </div>
            <div className="nt-handrow">
                <div id={`nt-hand-${seatIndex}`}>
                    <PlayerHand cards={player.cards} cardWidth={handCardWidth} />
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
// Catan-style: a horizontal strip of `label · value` chips (an OFF boolean is
// dimmed so enabled rules stand out), mirroring catan's IntelRail settings chips.
function VariantsSummary({ settings }) {
    if (!settings) return null;
    return (
        <div className="nt-vchips">
            {NO_THANKS_VARIANTS.map((v) => {
                const value = settings[v.key];
                const isOffBool = v.type === 'boolean' && !value;
                const shown = v.type === 'boolean'
                    ? (value ? '开' : '关')
                    : (v.options.find(o => o.value === value)?.label ?? String(value ?? '—'));
                return (
                    <span className={`nt-vchip${isOffBool ? ' dim' : ''}`} key={v.key}>
                        {v.label} · {shown}
                    </span>
                );
            })}
        </div>
    );
}

// ─── Final results — inline ranking shown in the board area at game over ─────
// No modal: the winner banner sits atop the stage and this list replaces the
// action controls below the cards. Rematch is on the top nav (host).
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

// ─── Main export ─────────────────────────────────────────────────────────────
export default function NoThanksBoard({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
    const { roomId } = useParams();
    const playerId = useIdentity();
    const isHost = initialRoomData?.hostId === playerId;
    const isDesktop = useIsDesktop();
    // Global theme (light/dark). In light mode we drop data-chrome="petrol" so the
    // reused chrome (nav/hub/chat/rules) reverts to its native light styling, and
    // flip the board's own nt-* palette via data-nt-theme.
    const { theme } = useTheme();
    const isLight = theme === 'light';
    const chromeAttr = isLight ? undefined : 'petrol';
    const ntTheme = isLight ? 'light' : 'dark';
    const seatsRef = useRef(null);
    const [hubOpen, setHubOpen] = useState(false);
    const [hubTab, setHubTab] = useState('chat');
    const [isHubCollapsed, setIsHubCollapsed] = useState(false);  // desktop hub (③)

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

    const winnerIds = gameState.winnerIds ?? [];
    const winnerNames = (gameState.finalScores ?? [])
        .filter(r => winnerIds.includes(r.playerId)).map(r => r.name).join('、');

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
            bubble={bubbles[p.id] || null} handCardWidth={isDesktop ? 70 : 40}
            canTaunt={canTaunt} tauntDisabled={tauntCd} onTaunt={sendTaunt} />
    ));

    const stage = (
        <>
            {isGameOver ? (
                <div className="nt-winbanner">🏆 {winnerNames} {winnerIds.length > 1 ? '并列获胜' : '获胜'}</div>
            ) : (
                <div className="nt-turn">轮到 <b className={isMyTurn ? '' : 'other'}>{cur?.name}</b></div>
            )}
            <div className="nt-status">{gameState.message}</div>
            <PlayArea gameState={gameState} centerHidden={centerHidden} pool={isDesktop} />
            {isGameOver && gameState.finalScores ? (
                <FinalResults finalScores={gameState.finalScores} winnerIds={winnerIds} />
            ) : (
                <div className="nt-controls">
                    {isMyTurn ? (
                        <>
                            <button className="nt-btn" onClick={() => sendAction(ACTIONS.PASS_CARD)} disabled={!canPass}>
                                <span>🙅 不了谢谢 · 付 1</span><ChipIcon size={15} />
                            </button>
                            <button className="nt-btn primary" onClick={() => sendAction(ACTIONS.TAKE_CARD)}>
                                <span>🫳 拿走 · {gameState.currentCard ?? ''}</span>
                                {gameState.currentCardChips > 0 && (
                                    <span className="nt-btn-chips">+{gameState.currentCardChips}<ChipIcon size={15} /></span>
                                )}
                            </button>
                            {!canPass && <div className="nt-hint">没有筹码了 — 只能拿牌。</div>}
                        </>
                    ) : (
                        <div className="nt-hint">轮到 {cur?.name} 决定…</div>
                    )}
                </div>
            )}
        </>
    );

    const overlays = <FlyLayer flyers={flyers} onDone={removeFlyer} />;

    // ── Desktop (≥ lg): custom Catan-style shell. Top nav spans intel+board
    //    (no per-column header), a single continuous petrol surface (no stage
    //    card), wider intel rail. GameHub stays the reused right column. ──
    if (isDesktop) {
        return (
            <>
                <style>{STYLE}</style>
                <div className="nt-shell" data-chrome={chromeAttr} data-nt-theme={ntTheme}>
                    <GameErrorBanner errorMsg={errorMsg} />
                    <div className="nt-shell-main">
                        <GameTopNav
                            gameDef={gameDef}
                            roomId={roomId}
                            isHost={isHost}
                            onEndGame={() => socket.emit(CLIENT_EVENTS.END_GAME)}
                            onRestartGame={restart}
                            onBackToLobby={onBackToLobby}
                        />
                        <div className="nt-shell-grid">
                            <div className="nt-rail">
                                <VariantsSummary settings={gameState.settings} />
                                {seats}
                            </div>
                            <div className="nt-boardcol"><div className="nt-stage">{stage}</div></div>
                        </div>
                    </div>
                    <div className={`flex-shrink-0 transition-[width] duration-300 ease-in-out w-0 ${isHubCollapsed ? 'lg:w-20' : 'lg:w-[370px]'}`}>
                        <GameHub
                            chatLog={chatLog}
                            chatContainerRef={chatContainerRef}
                            onSendChat={sendChat}
                            rules={rules}
                            isMobileModalOpen={false}
                            setMobileModalOpen={() => { }}
                            isCollapsed={isHubCollapsed}
                            setIsCollapsed={setIsHubCollapsed}
                        />
                    </div>
                </div>
                {overlays}
            </>
        );
    }

    // ── Mobile (< lg): from-scratch single column + FAB chat/rules drawer ───────
    return (
        <>
            <style>{STYLE}</style>
            <div className="nt-root" data-chrome={chromeAttr} data-nt-theme={ntTheme}>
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
                    <div style={{
                        position: 'fixed', top: 70, left: '50%', transform: 'translateX(-50%)', zIndex: 65,
                        background: '#7f1d1d', color: '#fee2e2', padding: '8px 16px', borderRadius: 10, fontSize: 13
                    }}>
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
