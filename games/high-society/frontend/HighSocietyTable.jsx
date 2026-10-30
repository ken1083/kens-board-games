import { useContext, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, Crown, Eye, WifiOff } from 'lucide-react';
import { getPlayerColor } from '@shared/player-colors';
import { GameNavigationContext } from '@core/contexts/GameNavigationContext';
import { useTheme } from '@core/contexts/ThemeContext';
import { GameTopNav } from '@/components/game/GameTopNav';
import { GameHub } from '@/components/game/GameHub';
import { useRankingShortcut } from '@hooks/useRankingShortcut';
import { formatAmount } from '../shared/money.js';
import { StatusFace, MoneyChip } from './CardAssets.jsx';
import RankingModal from './RankingModal.jsx';
import { KeyBindingsContent } from './KeyBindingsContent.jsx';
import { handleHighSocietyKeyDown } from './keyboard-controls.js';
import './high-society.css';
import './public-table.css';

const sum = values => (values || []).reduce((total, value) => total + value, 0);

function cardLabel(card) {
    if (!card) return { name: '拍卖结束', value: '—', effect: '' };
    if (card.type === 'LUXURY') return { name: '奢侈品', value: card.value, effect: `身价 +${card.value}` };
    if (card.type === 'PRESTIGE') return { name: '声望', value: '×2', effect: '最终身价翻倍' };
    return {
        FAUX_PAS: { name: '失礼', value: '!', effect: '弃掉一张奢侈品' },
        PASSE: { name: '过气', value: '−5', effect: '奢侈品总分减 5，再计算倍率' },
        SCANDALE: { name: '丑闻', value: '×½', effect: '最终身价减半' },
    }[card.disgrace];
}

function StatusCard({ card, small = false }) {
    if (!card) return <span className="hsm-no-card">—</span>;
    return <StatusFace card={card} compact={small} className={small ? 'hsm-status-small' : 'hsm-status'} />;
}

function PlayerRow({ player, active, viewerId, passed, ended, winner, legacyLayout }) {
    const session = useContext(GameNavigationContext);
    const member = session?.members?.find(candidate => candidate.id === player.id);
    return <article className={`hsm-player${active && !ended ? ' is-active' : ''}${passed ? ' is-passed' : ''}`}>
        <div className="hsm-player-head">
            <div className="hsm-player-identity"><span className="hsm-avatar" aria-hidden={!legacyLayout || undefined} style={{ '--seat-color': getPlayerColor('high-society', member?.color, player.seatIndex) }}>{legacyLayout ? player.seatIndex + 1 : Array.from(player.name || '?')[0]}</span><div><strong title={player.name} tabIndex={legacyLayout ? undefined : 0}>{player.name}</strong><span>{player.id === viewerId ? '你 · ' : ''}{ended ? (player.castOut ? '已逐出' : winner ? '胜者' : '幸存者') : active ? '正在决定' : passed ? '已退场' : '等待中'}</span></div></div>
            <div className="hsm-player-bid" aria-label={ended ? '剩余现金' : '本轮出价'}><span>{ended ? '现金' : '出价'}</span><strong>{passed && !ended ? '—' : `$${formatAmount(ended ? sum(player.money) : sum(player.bid))}`}</strong></div>
        </div>
        <div className="hsm-collection" aria-label={`${player.name} 的公开身份牌`}>{player.tableau.length ? player.tableau.map(card => <StatusCard key={card.id} card={card} small />) : <span className="hsm-empty">尚无身份牌</span>}
            {player.pendingFauxPas && <span className="hsm-pending">失礼 · 下一张奢侈品作废</span>}
        </div>
        {!ended && <div className="hsm-bid-cards" aria-label={`${player.name} 的公开出价筹码`}>{player.bid.length ? player.bid.map(value => <MoneyChip key={value} value={value} compact />) : <span className="hsm-empty">{passed ? '已退款' : '尚未出价'}</span>}</div>}
    </article>;
}

export function HighSocietyTable({
    gameDef, view, viewerId, roomId, isHost, connected = true, pending = false,
    selected, error, onToggleMoney, onClearSelection, submit, onReconnect,
    onRestartGame, onEndGame, onBackToLobby, chatLog, chatContainerRef, onSendChat, legacyLayout = false,
}) {
    const { theme } = useTheme();
    const [hubOpen, setHubOpen] = useState(false);
    const [hubCollapsed, setHubCollapsed] = useState(true);
    const me = view.players.find(player => player.id === viewerId);
    const spectator = !me;
    const ended = view.phase === 'ENDED';
    const [rankingsOpen, setRankingsOpen] = useState(ended);
    const rankingsTriggerRef = useRef(null);
    const rootRef = useRef(null);
    useRankingShortcut(ended, '.hsm-rankings-trigger');
    useEffect(() => {
        setRankingsOpen(ended);
        if (ended) setHubOpen(false);
    }, [ended]);
    const reverse = view.mode === 'REVERSE';
    const active = view.players[view.active];
    const myTurn = !ended && active.id === viewerId;
    const actionable = myTurn && connected && !pending;
    useEffect(() => {
        const handleKeyDown = event => handleHighSocietyKeyDown(event, {
            root: rootRef.current, locked: !actionable, clearSelection: onClearSelection,
        });
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [actionable, onClearSelection]);
    const committed = sum(me?.bid);
    const draft = sum(selected);
    const bidTotal = committed + draft;
    const canBid = actionable && selected.length > 0 && bidTotal > view.highBid;
    const info = cardLabel(view.current);
    return (
        <div ref={rootRef} className={`hsm-shell hsa-theme${legacyLayout ? '' : ' hsm-current-layout'}`} data-theme={theme} data-chrome="high-society" data-hub={hubCollapsed ? 'collapsed' : 'expanded'}>
            <div className="hsm-game">
                <GameTopNav boardFirst gameDef={gameDef} roomId={roomId} isHost={isHost}
                    onRestartGame={onRestartGame} onEndGame={onEndGame} onBackToLobby={onBackToLobby} onOpenHub={() => setHubOpen(open => !open)}
                    keyBindings={<KeyBindingsContent />}
                    />
                <main className="hsm-stage">
                    {!connected && <div className="hsm-offline" role="alert"><WifiOff size={18} />连接已断开，暂不能操作。{onReconnect && <button onClick={onReconnect}>重新连接</button>}</div>}
                    <div className="hsm-table-layout">
                        <section className="hsm-public" aria-label="公开拍卖区">
                            <div className="hsm-auction">
                                <div className="hsm-auction-head"><span>牌库剩余 {view.deckRemaining} 张</span><span className={`hsm-green-count${view.greenCount === 3 ? ' is-danger' : ''}`} title={view.greenCount === 3 ? '再翻一张绿牌，游戏立即结束' : '第四张绿牌翻开时立即结束'}>绿牌 {view.greenCount} / 4{view.greenCount === 3 && !ended ? ' · 再出绿牌即结束' : ''}</span></div>
                                <div className="hsm-lot"><StatusCard card={view.current} /><div className="hsm-lot-info"><h3>{info.name}{view.current?.type === 'LUXURY' ? ` ${info.value}` : ''}</h3><p>{ended ? '第四张绿牌已翻开，不再竞拍。' : view.current?.disgrace === 'FAUX_PAS' ? '自动弃掉最低价值奢侈品' : info.effect}</p>
                                    {!ended && <div className="hsm-leading"><div className="hsm-price-line"><span>当前最高出价</span><strong>${formatAmount(view.highBid)}</strong></div><span title={view.highBidder == null ? undefined : view.players[view.highBidder].name}>{view.highBidder == null ? '尚无人出价' : `${legacyLayout ? '' : '出价者 · '}${view.players[view.highBidder].name}`}</span></div>}
                                    <div className="hsm-table-turn" role="status"><span className="hsm-turn-dot" />{ended ? '先比较现金，再比较身价' : myTurn ? '轮到你了' : `等待 ${active.name}`}</div>
                                </div></div>
                            </div>
                            <section className="hsm-roster" aria-label="公开玩家信息">
                                {view.players.map(p => <PlayerRow key={p.id} player={p} viewerId={viewerId} active={p.id === active.id} passed={view.passed.includes(p.seatIndex)} ended={ended} winner={view.winnerIds?.includes(p.id)} legacyLayout={legacyLayout} />)}
                            </section>
                        </section>
                        <aside className="hsm-private" aria-label={spectator ? '观战区' : '你的操作区'}>
                            {spectator ? <div className="hsm-spectating"><Eye size={20} /><strong>观战中</strong>{legacyLayout && <span>{ended ? '本局已经结束' : `等待 ${active.name}`}</span>}</div> : ended ? null : <>
                                <div className="hsm-wallet">
                                <header className="hsm-wallet-head"><span>你还有 <strong>${formatAmount(sum(me.money))}</strong> · {me.money.length} 枚可用筹码</span><span>已出 ${formatAmount(committed)}</span></header>
                                <div className="hsm-money" aria-label="自己的筹码">{me.money.length ? me.money.toSorted((a, b) => a - b).map(value => <button key={value} disabled={!actionable} aria-label={`选择筹码 ${value}`} aria-pressed={selected.includes(value)} onClick={() => onToggleMoney(value)}><MoneyChip value={value} />{selected.includes(value) && <Check size={12} aria-hidden="true" />}</button>) : <span className="hsm-money-empty">暂无可用筹码</span>}</div>
                                {!legacyLayout && reverse && <div className="hsm-action-help hsm-wallet-help-space" aria-hidden="true" />}
                                </div><div className="hsm-play" aria-busy={pending}>
                                {myTurn || !legacyLayout ? <>
                                    <div className="hsm-bid-summary"><span role="status">{pending ? '等待服务器确认…' : selected.length ? `$${formatAmount(committed)} + $${formatAmount(draft)} = $${formatAmount(bidTotal)}` : `出价须高于 $${formatAmount(view.highBid)}`}</span><span>{selected.length ? `若支付，余 $${formatAmount(sum(me.money) - draft)}` : '点选筹码 · 不找零'}</span></div>
                                    <div className="hsm-actions"><button className="hsm-button hsm-button-primary" disabled={!canBid} data-hs-action="bid" onClick={() => submit('BID', { cards: selected })}>{selected.length ? `出价 · $${formatAmount(bidTotal)}` : '请选择筹码'}<ArrowUpRight size={18} /></button>
                                    <button className="hsm-button hsm-button-pass" disabled={!actionable} data-hs-action="pass" onClick={() => submit('PASS')}>退场 · 拿回 ${formatAmount(committed)}</button>
                                    </div>
                                    {reverse && <p className="hsm-action-help">先退场拿坏牌，其他人付款。</p>}
                                </> : <div className="hsm-waiting"><span className="hsm-turn-dot" /><h3>{view.passed.includes(me.seatIndex) ? '你已退场' : '等待其他玩家'}</h3><p>{active.name} 正在决定。</p></div>}
                                </div>
                            </>}
                            {ended && <div className="hsm-results"><h3><Crown size={19} />{view.allCastOut ? '所有人并列最穷，无胜者' : `胜者：${view.players.filter(p => view.winnerIds.includes(p.id)).map(p => p.name).join('、')}`}</h3><button ref={rankingsTriggerRef} type="button" className="hsm-button hsm-button-primary hsm-rankings-trigger" onClick={() => setRankingsOpen(true)}>查看本局排名</button></div>}
                            {error && <p className="hsm-error" role="alert">{error}</p>}
                        </aside>
                    </div>
                </main>
            </div>
            <div className="hsm-hub"><GameHub boardFirst showMobileTrigger={false} chatLog={chatLog} currentPlayerId={viewerId} chatContainerRef={chatContainerRef} onSendChat={onSendChat} rules={gameDef.rules} isMobileModalOpen={hubOpen} setMobileModalOpen={setHubOpen} isCollapsed={hubCollapsed} setIsCollapsed={setHubCollapsed} /></div>
            {ended && rankingsOpen && <RankingModal view={view} onClose={() => setRankingsOpen(false)} returnFocusRef={rankingsTriggerRef} />}
        </div>
    );
}
