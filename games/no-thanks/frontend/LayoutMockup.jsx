import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Eye, Trophy, RotateCcw, MessageSquare, X } from 'lucide-react';
import { getEnabledGames } from '@shared/game-registry';
import { useTheme } from '@core/contexts/ThemeContext';
import { useDialog } from '@core/contexts/DialogContext';
import { useLocale } from '@core/contexts/LocaleContext.jsx';
import { GameNavigationContext } from '@core/contexts/GameNavigationContext';
import ThemeToggle from '@/components/ThemeToggle';
import { GameTopNav } from '@/components/game/GameTopNav';
import { GameHub } from '@/components/game/GameHub';
import { localizeGameRules } from '@/i18n/gameCopy.js';
import { CardBack, NumberCard, PlayerHand, ChipIcon } from './assets.jsx';
import { createMockupState } from './LayoutMockupState.js';
import engine from '../backend/engine.js';
import { ACTIONS, GAME_PHASES } from '../shared/constants.js';
import { rules } from '../shared/rules.js';
import rulebookUrl from '../02455-GB-AmigoRule.pdf?url';
import './LayoutMockup.css';

const GAME_DEF = getEnabledGames().find(game => game.id === 'no-thanks');
const DEVICES = {
    desktop: { label: '桌面 · 1440 × 900', width: 1440, height: 900 },
    laptop: { label: '小桌面 · 1366 × 900', width: 1366, height: 900 },
    compact: { label: '小桌面 · 1024 × 768', width: 1024, height: 768 },
    tablet: { label: '平板 · 768 × 1024', width: 768, height: 1024 },
    phone: { label: '手机 · 390 × 844', width: 390, height: 844 },
    narrowLandscape: { label: '窄横屏 · 480 × 320', width: 480, height: 320 },
    phoneLandscape: { label: '矮横屏 · 568 × 320', width: 568, height: 320 },
    widePhone: { label: '手机横屏 · 844 × 390', width: 844, height: 390 },
    nearSquare: { label: '近方形 · 1024 × 960', width: 1024, height: 960 },
    hubSquare: { label: 'Hub 后近方形 · 1280 × 1024', width: 1280, height: 1024 },
    largeDesktop: { label: '大桌面 · 1920 × 1080', width: 1920, height: 1080 },
    ultrawide: { label: '大屏 · 2560 × 1440', width: 2560, height: 1440 },
};
const PHASES = { turn: '我的回合', waiting: '等待其他玩家', 'no-chips': '零筹码', 'game-over': '共同获胜 · 终局' };
const COLORS = ['#cfaa5e', '#77a6ad', '#b48dba', '#99b988', '#d69977', '#8a9eca', '#bf9b9b'];

function PlayerSeat({ player, active, cardWidth = 38 }) {
    return <article className={`ntm-seat${active ? ' is-active' : ''}`} data-mock-seat={player.id}>
        <header className="ntm-seat-head">
            <span className="ntm-avatar" style={{ '--seat-color': COLORS[player.seatIndex] }} aria-hidden="true">{Array.from(player.name)[0]}</span>
            <span className="ntm-name" title={player.name}>{player.name}</span>
            <span className={`ntm-tag${active ? ' is-active' : ''}`}>P{player.seatIndex + 1}</span>
            {active && <span className="ntm-active-label">决定中</span>}
        </header>
        <div className="ntm-seat-meta"><span><ChipIcon size={17} /> {player.chips}</span><span>牌分 <b>{player.cardScore}</b></span><span>总分 <b>{player.score}</b></span></div>
        <div className="ntm-hand" role="img" aria-label={`公开牌组：${player.cards.join('、')}`}>
            <PlayerHand cards={player.cards} cardWidth={cardWidth} />
        </div>
    </article>;
}

function Results({ view, onClose }) {
    const ref = useRef(null);
    useEffect(() => {
        const dialog = ref.current;
        const trigger = document.activeElement;
        dialog.showModal();
        return () => {
            dialog.close();
            if (trigger?.isConnected) trigger.focus({ preventScroll: true });
        };
    }, []);
    return <dialog ref={ref} className="ntm-results" aria-labelledby="ntm-results-title"
        onCancel={event => { event.preventDefault(); onClose(); }}
        onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
        <header><div><span className="ntm-eyebrow">FINAL SCORES</span><h2 id="ntm-results-title">本局排名</h2></div><button onClick={onClose} aria-label="关闭排名"><X size={20} /></button></header>
        <p className="ntm-result-note">最低分获胜 · 同分共同获胜</p>
        <div className="ntm-result-list">{view.finalScores.map(row => <div key={row.playerId} className={`ntm-result-row${view.winnerIds.includes(row.playerId) ? ' is-winner' : ''}`}>
            <span className="ntm-result-name">{view.winnerIds.includes(row.playerId) && <Trophy size={16} aria-label="共同赢家" />}{row.name}</span>
            <span className="ntm-result-formula">{row.cardScore} − {row.chips}</span><strong>{row.score}</strong>
        </div>)}</div>
        <button className="ntm-button" onClick={onClose}>返回牌桌</button>
    </dialog>;
}

function PreviewCanvas({ options }) {
    const { locale } = useLocale();
    const localizedRules = useMemo(() => localizeGameRules(GAME_DEF.id, {
        ...rules, rulebook: { ...rules.rulebook, href: rulebookUrl },
    }, locale), [locale]);
    const { theme } = useTheme();
    const { showToast } = useDialog();
    const [state, setState] = useState(() => createMockupState(options.count, options));
    const viewerId = options.spectator ? 'mock-observer' : 'mock-0';
    const view = engine.getStateForPlayer(state, viewerId);
    const me = view.players.find(player => player.id === viewerId);
    const over = view.phase === GAME_PHASES.GAME_OVER;
    const current = view.players[view.currentPlayerIndex];
    const myTurn = !over && current.id === viewerId;
    const [rankingsOpen, setRankingsOpen] = useState(over);
    const [hubOpen, setHubOpen] = useState(false);
    const [hubCollapsed, setHubCollapsed] = useState(false);
    const [chatLog, setChatLog] = useState([
        { id: 'mock-chat-1', seq: 1, sender: 'Mira', senderId: 'mock-1', senderSeat: 1, senderColor: COLORS[1], text: '这张可以接成一组 👀', time: '18:42', timestamp: 1791456120000 },
        { id: 'mock-chat-2', seq: 2, isSystem: true, text: 'Mira 拒绝了 14，放下 1 个筹码。', time: '18:43', timestamp: 1791456180000 },
    ]);
    const chatRef = useRef(null);
    const session = {
        roomId: 'DEMO', viewerId, mode: 'CLASSIC',
        members: [...view.players.map(player => ({ ...player, role: 'participant', online: true, isHost: player.id === 'mock-0', color: COLORS[player.seatIndex] })),
            { id: 'mock-observer', name: '观众', role: 'spectator', online: true, isHost: false }],
    };
    const sendAction = type => {
        const next = structuredClone(state);
        const result = engine.processAction(next, viewerId, { type, payload: { roundId: next.roundId, actionSeq: next.actionSeq } });
        if (result.success) {
            setState(next);
            if (next.phase === GAME_PHASES.GAME_OVER) setRankingsOpen(true);
        }
    };
    const notify = () => showToast('设计预览：不会更改线上房间', 'info');
    const players = view.players.filter(player => player.id !== viewerId);
    return <GameNavigationContext.Provider value={session}>
        <div className="ntm-canvas" data-chrome={theme === 'dark' ? 'petrol' : 'light'} data-ntm-theme={theme} data-layout={options.layout} data-player-count={options.count}>
            <div className="ntm-main">
                <GameTopNav boardFirst gameDef={GAME_DEF} roomId="DEMO" isHost={!options.spectator}
                    onEndGame={notify} onBackToLobby={notify}
                    onRestartGame={() => { setState(createMockupState(options.count, options)); setRankingsOpen(options.phase === 'game-over'); }}
                    onOpenHub={() => setHubOpen(open => !open)} />
                <div className="ntm-settings"><span>{options.count} 位玩家</span><span>筹码{options.publicInfo ? '公开' : '隐藏'}</span><span>牌分{options.publicInfo ? '公开' : '隐藏'}</span><span className="ntm-preview-label">LAYOUT {options.layout} · 本地预览</span></div>
                <main className="ntm-layout">
                    <section className="ntm-players" aria-label="公开玩家牌组">
                        <div className="ntm-section-heading"><span>公开牌组</span><span>{players.length} 位{me ? '对手' : '玩家'}</span></div>
                        <div className="ntm-player-list" style={{ '--ntm-top-cols': players.length <= 4 ? players.length : Math.ceil(players.length / 2) }}>{players.map(player => <PlayerSeat key={player.id} player={player} active={!over && current.id === player.id} cardWidth={options.count >= 6 ? 30 : 38} />)}</div>
                    </section>
                    <section className="ntm-table" aria-label="中央牌桌">
                        <div className="ntm-table-heading"><span className="ntm-eyebrow">{over ? 'ROUND COMPLETE' : myTurn ? 'YOUR TURN' : 'ON THE TABLE'}</span>
                            <h1>{over ? '本局结束' : myTurn ? '轮到你决定' : <><span title={current.name}>{current.name}</span> 决定中</>}</h1>
                            <p>{over ? `${view.players.filter(player => view.winnerIds.includes(player.id)).map(player => player.name).join(' 与 ')} 共同获胜` : view.message}</p></div>
                        {over ? <div className="ntm-trophy"><Trophy size={64} strokeWidth={1.2} /><span>最低分相同 · 共同获胜</span></div> : <div className="ntm-offer">
                            <div className="ntm-deck"><div role="img" aria-label="牌库背面"><CardBack width={120} /></div><span>牌库剩 {view.deckRemaining} 张</span></div>
                            <div className="ntm-current"><div role="img" aria-label={`中央牌 ${view.currentCard}`}><NumberCard value={view.currentCard} width={144} /></div>
                                <div className="ntm-pot"><span className="ntm-coins" aria-hidden="true">{Array.from({ length: Math.min(4, view.currentCardChips) }, (_, i) => <ChipIcon key={i} size={28} />)}</span><strong>{view.currentCardChips}</strong><span>枚筹码</span></div>
                            </div>
                        </div>}
                    </section>
                    <section className={`ntm-dock${me ? '' : ' is-spectator'}`} aria-label={me ? '我的牌组与操作' : '观战状态'}>
                        {me ? <>
                            <header className="ntm-own-heading"><span>你的牌组</span><span className="ntm-own-meta"><ChipIcon size={22} /><strong>{me.chips}</strong><span>筹码</span><span className="ntm-own-score">牌分 {me.cardScore} · 总分 {me.score}</span></span></header>
                            <div className="ntm-own-hand" role="img" aria-label={`我的公开牌组：${me.cards.join('、')}`}><PlayerHand cards={me.cards} cardWidth={52} /></div>
                        </> : <div className="ntm-spectating" role="status"><Eye size={22} /><span>You are spectating</span></div>}
                        {over ? <button className="ntm-button primary ntm-rankings-button" onClick={() => setRankingsOpen(true)}><Trophy size={18} />查看本局排名</button> : me ? <>
                            <div className="ntm-actions"><button className="ntm-button" disabled={!myTurn || me.chips === 0} onClick={() => sendAction(ACTIONS.PASS_CARD)}>不了，谢谢 <span>−1 <ChipIcon size={18} /></span></button>
                                <button className="ntm-button primary" disabled={!myTurn} onClick={() => sendAction(ACTIONS.TAKE_CARD)}>拿走 {view.currentCard}<span>+{view.currentCardChips} <ChipIcon size={18} /></span></button></div>
                            <p className="ntm-action-status" role="status">{myTurn ? me.chips === 0 ? '没有筹码了，只能拿牌。' : '拿牌后由你继续决定下一张牌。' : `等待 ${current.name} 决定。`}</p>
                        </> : <p className="ntm-action-status">公开牌组与中央筹码均可查看</p>}
                    </section>
                </main>
            </div>
            <aside className={`ntm-hub${hubCollapsed ? ' is-collapsed' : ''}`}>
                <GameHub boardFirst chatLog={chatLog} currentPlayerId={viewerId} chatContainerRef={chatRef}
                    onSendChat={async text => { setChatLog(log => [...log, { id: `mock-chat-${log.length + 1}`, seq: log.length + 1, sender: me?.name || '观众', senderId: viewerId, senderSeat: me?.seatIndex ?? null, senderColor: me ? COLORS[me.seatIndex] : '#8aa09c', text, time: '18:44', timestamp: 1791456240000 }]); return { success: true }; }}
                    rules={localizedRules}
                    isMobileModalOpen={hubOpen} setMobileModalOpen={setHubOpen} isCollapsed={hubCollapsed} setIsCollapsed={setHubCollapsed} showMobileTrigger={false} />
            </aside>
            {rankingsOpen && <Results view={view} onClose={() => setRankingsOpen(false)} />}
        </div>
    </GameNavigationContext.Provider>;
}

export default function LayoutMockup() {
    const [params, setParams] = useSearchParams();
    const { theme } = useTheme();
    const containerRef = useRef(null);
    const [availableWidth, setAvailableWidth] = useState(1440);
    const [reset, setReset] = useState(0);
    const count = Number(params.get('players'));
    const options = {
        layout: ['B', 'play'].includes(params.get('layout')) ? params.get('layout') : 'A',
        count: [3, 4, 5, 6, 7].includes(count) ? count : 5,
        phase: Object.hasOwn(PHASES, params.get('state')) ? params.get('state') : 'turn',
        spectator: params.get('role') === 'spectator',
        publicInfo: params.get('info') === 'public', longNames: params.get('names') === 'long',
    };
    const canvas = params.has('canvas');
    useEffect(() => {
        if (canvas) return undefined;
        const observer = new ResizeObserver(entries => setAvailableWidth(entries[0].contentRect.width));
        observer.observe(containerRef.current);
        return () => observer.disconnect();
    }, [canvas]);
    if (canvas) return <PreviewCanvas options={options} />;
    const device = Object.hasOwn(DEVICES, params.get('device')) ? params.get('device') : 'desktop';
    const size = DEVICES[device];
    const production = options.layout === 'play';
    const desktopLayout = ['stack', 'split'].includes(params.get('ntLayout')) ? params.get('ntLayout') : 'auto';
    const scenario = params.get('scenario') || 'layout';
    const productionCount = scenario === 'layout' ? options.count : scenario === 'layout-7-long' ? 7 : 3;
    const seat = Math.max(0, Math.min(productionCount - 1, Number(params.get('seat') ?? 2)));
    const productionSrc = `/dev/no-thanks/${scenario === 'layout' ? `layout-${productionCount}` : scenario}?mode=view&seat=${options.spectator ? 'spectator' : seat}&ntLayout=${desktopLayout}`;
    const scale = Math.min(1, availableWidth / size.width);
    const childParams = new URLSearchParams(params);
    childParams.set('canvas', '1');
    const update = (key, value) => setParams(previous => { const next = new URLSearchParams(previous); next.set(key, value); return next; });
    return <div className="ntm-lab">
        <header className="ntm-lab-header"><div><span className="ntm-lab-eyebrow">NO THANKS! / PLAY REDESIGN</span><h1>布局与屏幕预览</h1></div><ThemeToggle className="min-h-11 min-w-11 rounded-xl" /></header>
        <div className="ntm-lab-controls">
            <fieldset><legend>布局</legend><div className="ntm-choice">{['play', 'A', 'B'].map(layout => <button key={layout} aria-pressed={options.layout === layout} onClick={() => update('layout', layout)}>{layout === 'play' ? '正式页面' : layout === 'A' ? 'A · 左侧玩家' : 'B · 上方玩家'}</button>)}</div></fieldset>
            <label>人数<select aria-label="人数" value={production ? productionCount : options.count} disabled={production && scenario !== 'layout'} onChange={event => update('players', event.target.value)}>{[3, 4, 5, 6, 7].map(n => <option key={n} value={n}>{n} 人</option>)}</select></label>
            <label>屏幕<select aria-label="屏幕" value={device} onChange={event => update('device', event.target.value)}>{Object.entries(DEVICES).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}</select></label>
            <label>视角<select aria-label="视角" value={options.spectator ? 'spectator' : 'player'} onChange={event => update('role', event.target.value)}><option value="player">{production ? '玩家' : '玩家 · Ken'}</option><option value="spectator">观战</option></select></label>
            {production ? <>
                <label>布局策略<select aria-label="布局策略" value={desktopLayout} onChange={event => update('ntLayout', event.target.value)}><option value="auto">自动 · 优先上下</option><option value="stack">上下</option><option value="split">左右 · 玩家居中</option></select></label>
                {!options.spectator && <label>座位<select aria-label="座位" value={seat} onChange={event => update('seat', event.target.value)}>{Array.from({ length: productionCount }, (_, i) => <option key={i} value={i}>P{i + 1}</option>)}</select></label>}
                <label>局面<select aria-label="局面" value={scenario} onChange={event => update('scenario', event.target.value)}><option value="layout">多牌 · 3–7 人</option><option value="layout-7-long">七人长名字／公开数值</option><option value="layout-many-runs">11 组独立牌</option><option value="layout-long-hand">23 张长牌组</option><option value="no-chips">零筹码</option><option value="tied-game-over">并列终局</option></select></label>
            </> : <>
                <label>状态<select aria-label="状态" value={options.phase} onChange={event => update('state', event.target.value)}>{Object.entries(PHASES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
                <label>信息<select aria-label="信息" value={options.publicInfo ? 'public' : 'hidden'} onChange={event => update('info', event.target.value)}><option value="hidden">默认隐藏</option><option value="public">全部公开</option></select></label>
                <label className="ntm-checkbox"><input type="checkbox" checked={options.longNames} onChange={event => update('names', event.target.checked ? 'long' : 'short')} />长姓名</label>
            </>}
            <button className="ntm-reset" onClick={() => setReset(value => value + 1)}><RotateCcw size={16} />重置预览</button>
        </div>
        <div className="ntm-preview-meta"><span>{production ? '正式 Board · 根据游戏可用宽高切换布局' : options.layout === 'A' ? '左侧比较公开牌组，中央牌桌，下方本人操作区' : '上方浏览全桌牌组，中央牌桌，下方本人操作区'}</span><span>{size.width} × {size.height}{scale < 1 ? ` · ${Math.round(scale * 100)}% 显示` : ''}</span></div>
        <div ref={containerRef} className="ntm-preview-container"><div className="ntm-preview-frame" style={{ width: size.width * scale, height: size.height * scale }}>
            <iframe key={`${theme}-${reset}-${childParams}`} title={`No Thanks 布局 ${options.layout}，${production ? productionCount : options.count} 人预览`} src={production ? productionSrc : `/dev-ui/no-thanks/layouts?${childParams}`} width={size.width} height={size.height} style={{ transform: `scale(${scale})` }} />
        </div></div>
        <p className="ntm-lab-note"><MessageSquare size={16} />{production ? '正式页面使用冻结的 View 场景；可滚动玩家牌组、切换主题、打开 More／Hub。预览画布按所选 viewport 排版，再缩放显示。' : '可打开 More、聊天与规则；拿牌／拒绝仅改变本地预览。切换选项或重置即可恢复对照牌局。'}</p>
    </div>;
}
