import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Check, Crown, Eye } from 'lucide-react';
import { Trans } from 'react-i18next';
import { getPlayerColor } from '@shared/player-colors';
import { GameNavigationContext } from '@core/contexts/GameNavigationContext';
import { useLocale } from '@core/contexts/LocaleContext.jsx';
import { useTheme } from '@core/contexts/ThemeContext';
import { GameTopNav } from '@/components/game/GameTopNav';
import { GameHub } from '@/components/game/GameHub';
import { localizeGameRules } from '@/i18n/gameCopy.js';
import { useCopy } from '@/i18n/useCopy.js';
import { formatRoomNames } from '@/i18n/roomCopy.js';
import { useRankingShortcut } from '@hooks/useRankingShortcut';
import { formatAmount } from '../shared/money.js';
import { StatusFace, MoneyChip } from './CardAssets.jsx';
import RankingModal from './RankingModal.jsx';
import { KeyBindingsContent } from './KeyBindingsContent.jsx';
import { handleHighSocietyKeyDown } from './keyboard-controls.js';
import './high-society.css';
import './public-table.css';

const sum = values => (values || []).reduce((total, value) => total + value, 0);

function StatusCard({ card, small = false }) {
    if (!card) return <span className="hsm-no-card">—</span>;
    return <StatusFace card={card} compact={small} className={small ? 'hsm-status-small' : 'hsm-status'} />;
}

function PlayerRow({ player, active, viewerId, passed, ended, winner, legacyLayout, t }) {
    const session = useContext(GameNavigationContext);
    const member = session?.members?.find(candidate => candidate.id === player.id);
    const status = ended ? (player.castOut ? 'castOut' : winner ? 'winner' : 'survived')
        : active ? 'acting' : passed ? 'passed' : 'waiting';
    return <article className={`hsm-player${active && !ended ? ' is-active' : ''}${passed ? ' is-passed' : ''}`}>
        <div className="hsm-player-head">
            <div className="hsm-player-identity">
                <span className="hsm-avatar" aria-hidden={!legacyLayout || undefined} style={{ '--seat-color': getPlayerColor('high-society', member?.color, player.seatIndex) }}>{legacyLayout ? player.seatIndex + 1 : Array.from(player.name || '?')[0]}</span>
                <div><strong title={player.name} tabIndex={legacyLayout ? undefined : 0}>{player.name}</strong><span>{player.id === viewerId ? `${t('common:you')} · ` : ''}{t(`player.${status}`)}</span></div>
            </div>
            <div className="hsm-player-bid" aria-label={t(ended ? 'player.cashLabel' : 'player.bidLabel')}>
                <span>{t(ended ? 'player.cash' : 'player.bid')}</span>
                <strong>{passed && !ended ? '—' : `$${formatAmount(ended ? sum(player.money) : sum(player.bid))}`}</strong>
            </div>
        </div>
        <div className="hsm-collection" aria-label={t('player.collection', { name: player.name })}>{player.tableau.length ? player.tableau.map(card => <StatusCard key={card.id} card={card} small />) : <span className="hsm-empty">{t('player.empty')}</span>}
            {player.pendingFauxPas && <span className="hsm-pending">{t('player.fauxPasPending')}</span>}
        </div>
        {!ended && <div className="hsm-bid-cards" aria-label={t('player.publicBid', { name: player.name })}>{player.bid.length ? player.bid.map(value => <MoneyChip key={value} value={value} compact />) : <span className="hsm-empty">{t(passed ? 'player.refunded' : 'player.noBid')}</span>}</div>}
    </article>;
}

export function HighSocietyTable({
    gameDef, view, viewerId, roomId, isHost, connected = true, pending = false,
    selected, onToggleMoney, onClearSelection, submit,
    onRestartGame, onEndGame, onBackToLobby, chatLog, chatContainerRef, onSendChat, legacyLayout = false,
}) {
    const { theme } = useTheme();
    const { locale } = useLocale();
    const t = useCopy('high-society');
    const rules = useMemo(() => localizeGameRules(gameDef.id, gameDef.rules, locale), [gameDef.id, gameDef.rules, locale]);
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
    const card = view.current;
    const cardKind = card?.disgrace ?? card?.type;
    const bidder = view.players[view.highBidder]?.name;
    const nextGreenEnds = view.greenCount === 3 && !ended;
    const waitForTurn = t('turn.other', { name: active.name });
    const winners = ended ? view.players.filter(player => view.winnerIds.includes(player.id)) : [];
    return (
        <div ref={rootRef} className={`hsm-shell hsa-theme${legacyLayout ? '' : ' hsm-current-layout'}`} data-theme={theme} data-chrome="high-society" data-hub={hubCollapsed ? 'collapsed' : 'expanded'}>
            <div className="hsm-game">
                <GameTopNav boardFirst gameDef={gameDef} roomId={roomId} isHost={isHost}
                    onRestartGame={onRestartGame} onEndGame={onEndGame} onBackToLobby={onBackToLobby} onOpenHub={() => setHubOpen(open => !open)}
                    keyBindings={<KeyBindingsContent />}
                    />
                <main className="hsm-stage">
                    <div className="hsm-table-layout">
                        <section className="hsm-public" aria-label={t('table.public')}>
                            <div className="hsm-auction">
                                <div className="hsm-auction-head">
                                    <span>{t('table.deck', { count: view.deckRemaining })}</span>
                                    <span className={`hsm-green-count${view.greenCount === 3 ? ' is-danger' : ''}`} title={t(nextGreenEnds ? 'table.nextGreenTitle' : 'table.greenEnd')}>
                                        {t('table.greens', { count: view.greenCount })}{nextGreenEnds && ` · ${t('table.nextGreen')}`}
                                    </span>
                                </div>
                                <div className="hsm-lot">
                                    <StatusCard card={card} />
                                    <div className="hsm-lot-info">
                                        <h3>{t(cardKind ? `cards.${cardKind}.name` : 'cards.none')}{cardKind === 'LUXURY' && ` ${card.value}`}</h3>
                                        <p>{ended ? t('table.ended') : cardKind && t(`cards.${cardKind}.effect`, { value: card.value })}</p>
                                        {!ended && <div className="hsm-leading">
                                            <div className="hsm-price-line"><span>{t('table.highest')}</span><strong>${formatAmount(view.highBid)}</strong></div>
                                            <span title={bidder}>{bidder == null ? t('table.noBid') : legacyLayout ? bidder : t('table.bidder', { name: bidder })}</span>
                                        </div>}
                                        <div className="hsm-table-turn" role="status"><span className="hsm-turn-dot" />{ended ? t('table.finalOrder') : myTurn ? t('turn.yours') : waitForTurn}</div>
                                    </div>
                                </div>
                            </div>
                            <section className="hsm-roster" aria-label={t('table.players')}>
                                {view.players.map(p => <PlayerRow key={p.id} player={p} viewerId={viewerId} active={p.id === active.id} passed={view.passed.includes(p.seatIndex)} ended={ended} winner={view.winnerIds?.includes(p.id)} legacyLayout={legacyLayout} t={t} />)}
                            </section>
                        </section>
                        <aside className="hsm-private" aria-label={t(spectator ? 'table.spectator' : 'table.private')}>
                            {spectator ? <div className="hsm-spectating"><Eye size={20} /><strong>{t('turn.spectating')}</strong>{legacyLayout && <span>{ended ? t('turn.ended') : waitForTurn}</span>}</div> : ended ? null : <>
                                <div className="hsm-wallet">
                                <header className="hsm-wallet-head">
                                    <span><Trans t={t} i18nKey="wallet.balance" count={me.money.length} values={{ cash: formatAmount(sum(me.money)) }} components={{ amount: <strong /> }} /></span>
                                    <span>{t('wallet.committed', { amount: formatAmount(committed) })}</span>
                                </header>
                                <div className="hsm-money" aria-label={t('wallet.label')}>{me.money.length ? me.money.toSorted((a, b) => a - b).map(value => <button key={value} disabled={!actionable} aria-label={t('wallet.select', { value })} aria-pressed={selected.includes(value)} onClick={() => onToggleMoney(value)}><MoneyChip value={value} />{selected.includes(value) && <Check size={12} aria-hidden="true" />}</button>) : <span className="hsm-money-empty">{t('wallet.empty')}</span>}</div>
                                {!legacyLayout && reverse && <div className="hsm-action-help hsm-wallet-help-space" aria-hidden="true" />}
                                </div><div className="hsm-play" aria-busy={pending}>
                                {myTurn || !legacyLayout ? <>
                                    <div className="hsm-bid-summary"><span role="status">{pending ? t('turn.pending') : selected.length ? `$${formatAmount(committed)} + $${formatAmount(draft)} = $${formatAmount(bidTotal)}` : t('wallet.minimum', { amount: formatAmount(view.highBid) })}</span><span>{selected.length ? t('wallet.remaining', { amount: formatAmount(sum(me.money) - draft) }) : t('wallet.help')}</span></div>
                                    <div className="hsm-actions"><button className="hsm-button hsm-button-primary" disabled={!canBid} data-hs-action="bid" onClick={() => submit('BID', { cards: selected })}>{selected.length ? t('wallet.bid', { amount: formatAmount(bidTotal) }) : t('wallet.pick')}<ArrowUpRight size={18} /></button>
                                    <button className="hsm-button hsm-button-pass" disabled={!actionable} data-hs-action="pass" onClick={() => submit('PASS')}>{t('wallet.pass', { amount: formatAmount(committed) })}</button>
                                    </div>
                                    {reverse && <p className="hsm-action-help">{t('turn.reverse')}</p>}
                                </> : <div className="hsm-waiting"><span className="hsm-turn-dot" /><h3>{t(view.passed.includes(me.seatIndex) ? 'turn.passed' : 'turn.waiting')}</h3><p>{t('turn.deciding', { name: active.name })}</p></div>}
                                </div>
                            </>}
                            {ended && <div className="hsm-results"><h3><Crown size={19} />{view.allCastOut ? t('ranking.noWinner') : t(winners.length > 1 ? 'ranking.winners' : 'ranking.winner', { names: formatRoomNames(winners.map(player => player.name), locale) })}</h3><button ref={rankingsTriggerRef} type="button" className="hsm-button hsm-button-primary hsm-rankings-trigger" onClick={() => setRankingsOpen(true)}>{t('ranking.open')}</button></div>}
                        </aside>
                    </div>
                </main>
            </div>
            <div className="hsm-hub"><GameHub boardFirst showMobileTrigger={false} chatLog={chatLog} currentPlayerId={viewerId} chatContainerRef={chatContainerRef} onSendChat={onSendChat} rules={rules} isMobileModalOpen={hubOpen} setMobileModalOpen={setHubOpen} isCollapsed={hubCollapsed} setIsCollapsed={setHubCollapsed} /></div>
            {ended && rankingsOpen && <RankingModal view={view} onClose={() => setRankingsOpen(false)} returnFocusRef={rankingsTriggerRef} />}
        </div>
    );
}
