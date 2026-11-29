import { useState } from 'react';
import { Flag, X } from 'lucide-react';
import { RankingDialog } from '@/components/game/RankingDialog.jsx';
import { useCopy } from '@/i18n/useCopy.js';
import { Card } from './Card';
import { getFlagDetails, getVictory } from '../endgameResult.js';
import './endgame-result.css';

const views = ['overview', 'analysis'];
export const resultTriggerSelector = '.bl-result-trigger';

function FlagStrip({ gameState, victory, selected, onSelect, t }) {
    return <div className={onSelect ? 'bl-result-flags is-interactive' : 'bl-result-flags'} aria-label={t('result.flagMap')} role="group">
        {gameState.flags.map(({ claimedBy }, index) => {
            const number = index + 1;
            const owner = gameState.players[claimedBy];
            const decisive = victory.decidingFlag === number;
            const winning = victory.winningFlags.includes(number);
            const label = t('result.flagSummary', { flag: t('battlefield.flag', { number }), owner: owner?.name ?? t('battlefield.unclaimed') });
            const Root = onSelect ? 'button' : 'span';
            const selectProps = onSelect ? { type: 'button', onClick: () => onSelect(index), 'aria-pressed': selected === index } : {};
            return <Root key={number} {...selectProps} role={onSelect ? undefined : 'img'} title={label}
                data-result-flag={number} data-winning={winning} data-deciding={decisive}
                aria-label={decisive ? t('result.decidingFlagSummary', { label }) : label}
                style={{ '--bl-result-player': owner?.color ?? '#766856' }}>
                <Flag size={14} aria-hidden="true" /> <span>{number}</span>
            </Root>;
        })}
    </div>;
}

function FlagAnalysis({ flag, index, players, t }) {
    const { environment, required, formations, reason } = getFlagDetails(flag, Object.keys(players));
    const owner = players[flag.claimedBy];
    const explanation = owner && reason && reason !== 'formation' ? t(`result.ruling.${reason}`, { name: owner.name }) : null;
    return <section className="bl-result-flag-detail" aria-labelledby="bl-result-flag-title">
        <div className="bl-result-detail-header">
            <h3 id="bl-result-flag-title">{t('battlefield.flag', { number: index + 1 })}</h3>
            <p>{owner ? t('result.claimedBy', { name: owner.name }) : t('battlefield.unclaimed')}</p>
        </div>
        {explanation && <p className="bl-result-ruling" data-result-ruling={reason}>{explanation}</p>}
        {environment && <p className="bl-result-environment">{t(`result.environment.${environment}`)}</p>}
        <div className="bl-result-sides">
            {formations.map(({ playerId, cards, formation }) => <section key={playerId} className="bl-result-side">
                <h4><span className="bl-result-swatch" style={{ background: players[playerId].color }} aria-hidden="true" />{players[playerId].name}</h4>
                <p>{formation ? formation.isFog ? t('formations.sum', { sum: formation.sum }) : t('formations.summary', {
                    rank: t(`formations.${formation.type.id}`), sum: formation.sum,
                }) : t('result.formationProgress', { count: cards.length, required })}</p>
                {cards.length > 0 && <div className="bl-result-cards">
                    {cards.map((card, cardIndex) => <Card card={card} key={`${card.id}-${cardIndex}`} />)}
                </div>}
            </section>)}
        </div>
    </section>;
}

export function EndGameResult({ gameState, onClose }) {
    const t = useCopy('battle-line');
    const victory = getVictory(gameState);
    const [view, setView] = useState('overview');
    const [selected, setSelected] = useState((victory.decidingFlag ?? victory.winningFlags[0] ?? 1) - 1);
    const winner = gameState.players[gameState.winner];
    const drawn = victory.reason === 'draw';
    const headline = drawn ? t('result.draw') : winner ? t('result.winner', { name: winner.name }) : t('status.finished');

    function changeTab(event) {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? views[0] : event.key === 'End' ? views.at(-1) : views.find(option => option !== view);
        setView(next);
        event.currentTarget.querySelector(`[data-result-view="${next}"]`)?.focus();
    }

    return <RankingDialog className="bl-result-dialog" titleId="bl-result-title" returnFocusSelector={resultTriggerSelector} onClose={onClose}>
        <div className="bl-result-shell">
            <header className="bl-result-header">
                <div>
                    <p>{t('result.title')}</p>
                    <h2 id="bl-result-title" data-dialog-title tabIndex={-1}>{headline}</h2>
                </div>
                <button type="button" className="bl-result-close" onClick={onClose} aria-label={t('result.close')} title={t('result.close')}>
                    <X size={21} aria-hidden="true" />
                </button>
            </header>
            <div className="bl-result-tabs" role="tablist" aria-label={t('result.title')} onKeyDown={changeTab}>
                {views.map(option => <button type="button" role="tab" key={option} id={`bl-result-tab-${option}`} data-result-view={option}
                    aria-selected={view === option} aria-controls={`bl-result-panel-${option}`} tabIndex={view === option ? 0 : -1}
                    onClick={() => setView(option)}>{t(`result.${option}`)}</button>)}
            </div>
            {views.map(option => <div key={option} className="bl-result-body" role="tabpanel" id={`bl-result-panel-${option}`}
                aria-labelledby={`bl-result-tab-${option}`} tabIndex={0} hidden={view !== option}>
                {view === option && (option === 'overview' ? <>
                    {victory.reason && <p className="bl-result-explanation">{t(drawn ? 'result.drawDescription' : `result.${victory.reason}`)}</p>}
                    <div className="bl-result-player-list">
                        {Object.entries(gameState.players).map(([id, player]) => <div key={id} data-winner={id === gameState.winner}>
                            <span className="bl-result-swatch" style={{ background: player.color }} aria-hidden="true" />
                            <span className="bl-result-name" title={player.name} tabIndex={0}>{player.name}</span>
                            <strong>{t('result.flags', { count: gameState.flags.filter(flag => flag.claimedBy === id).length })}</strong>
                        </div>)}
                    </div>
                    <h3 className="bl-result-map-heading">{t('result.flagMap')}</h3>
                    <FlagStrip gameState={gameState} victory={victory} t={t} />
                    {victory.decidingFlag && <p className="bl-result-deciding">{t('result.decidingFlag', { flag: victory.decidingFlag })}</p>}
                </> : <>
                    <FlagStrip gameState={gameState} victory={victory} selected={selected} onSelect={setSelected} t={t} />
                    <FlagAnalysis flag={gameState.flags[selected]} index={selected} players={gameState.players} t={t} />
                </>)}
            </div>)}
        </div>
    </RankingDialog>;
}
