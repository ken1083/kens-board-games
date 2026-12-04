import { useLayoutEffect, useRef, useState } from 'react';
import { Flag, X } from 'lucide-react';
import { RankingDialog } from '@/components/game/RankingDialog.jsx';
import { useCopy } from '@/i18n/useCopy.js';
import { useDraggable } from '@hooks/useDraggable.js';
import { Card } from './Card';
import { getBattleLineCardName } from '../cardCopy.js';
import { getFlagDetails, getVictory } from '../endgameResult.js';
import './endgame-result.css';

const views = ['overview', 'analysis'];
const proofSideId = 'bl-result-proof-side';
export const resultTriggerSelector = '.bl-result-trigger';

function FlagStrip({ gameState, victory, selected, onSelect, describedBy, t }) {
    return <div className="bl-result-flags" aria-label={t('result.flagMap')} aria-describedby={describedBy} role="group">
        {gameState.flags.map(({ claimedBy }, index) => {
            const number = index + 1;
            const owner = gameState.players[claimedBy];
            const decisive = victory.decidingFlag === number;
            const winning = victory.winningFlags.includes(number);
            const label = t('result.flagSummary', { flag: t('battlefield.flag', { number }), owner: owner?.name ?? t('battlefield.unclaimed') });
            return <button key={number} type="button" onClick={() => onSelect(index)} title={label}
                aria-controls={selected === undefined ? 'bl-result-panel-analysis' : undefined}
                aria-pressed={selected === undefined ? undefined : selected === index}
                data-result-flag={number} data-winning={winning} data-deciding={decisive}
                aria-label={decisive ? t('result.decidingFlagSummary', { label }) : label}
                style={{ '--bl-result-player': owner?.color ?? '#766856' }}>
                <Flag size={14} aria-hidden="true" /> <span>{number}</span>
            </button>;
        })}
    </div>;
}

function rankName(rankId, required, t) {
    return rankId === 'PHALANX'
        ? t(required === 4 ? 'formations.fourOfAKind' : 'formations.threeOfAKind')
        : t(`formations.${rankId}`);
}

function formationSummary(rankId, sum, required, t) {
    if (rankId === 'FOG') return t('formations.sum', { sum });
    return t('formations.summary', { rank: rankName(rankId, required, t), sum });
}

function ResultSide({ id, player, cards, formation, required, proof, claimant, t }) {
    const summary = proof
        ? proof.cards.length ? formationSummary(proof.rank, proof.sum, required, t) : t('formations.impossible')
        : formation
            ? formationSummary(formation.isFog ? 'FOG' : formation.type.id, formation.sum, required, t)
            : t('result.formationProgress', { count: cards.length, required });
    const items = proof ? proof.cards.map(candidate => {
        const played = cards.find(card => candidate.id
            ? card.id === candidate.id
            : !card.type && card.suit === candidate.suit && card.value === candidate.value);
        const assignment = candidate.id && candidate.value !== undefined ? t('formations.moraleAssignment', {
            tactic: getBattleLineCardName(candidate, t),
            troop: candidate.suit ? getBattleLineCardName({ suit: candidate.suit, value: candidate.value }, t) : candidate.value,
        }) : null;
        return {
            card: played ?? { ...candidate, id: `${candidate.suit}_${candidate.value}` },
            inferred: !played,
            assignment,
        };
    }) : cards.map(card => ({ card }));

    return <section id={id} className="bl-result-side" data-claimant={claimant || undefined}>
        <h4>
            <span className="bl-result-swatch" style={{ background: player.color }} aria-hidden="true" />
            <span>{player.name}</span>
        </h4>
        <p>{summary}</p>
        {items.length > 0 && <div className="bl-result-cards">
            {items.map(({ card, inferred }, index) => <div key={`${card.id}-${index}`}
                data-result-projected={inferred || undefined}
                role={inferred ? 'group' : undefined}
                aria-label={inferred ? t('result.claimProof.projectedCard') : undefined}>
                <Card card={card} />
            </div>)}
        </div>}
        {proof && items.map(({ card, assignment }) => assignment && <p key={card.id}>{assignment}</p>)}
    </section>;
}

function FlagAnalysis({ flag, index, players, t }) {
    const [possible, setPossible] = useState(false);
    const { environment, required, formations, reason, claimProof } = getFlagDetails(flag, Object.keys(players));
    const owner = players[flag.claimedBy];
    const ownFormation = formations.find(side => side.playerId === flag.claimedBy)?.formation;
    // Outside Fog a higher total only matters between formations of the same rank, so name that rank.
    const ruling = reason === 'higherTotal' && ownFormation && !ownFormation.isFog ? 'higherSameRank' : reason;
    const explanation = owner && reason && reason !== 'formation' ? t(`result.ruling.${ruling}`, {
        name: owner.name, rank: ownFormation && rankName(ownFormation.type.id, required, t),
    }) : null;
    return <section className="bl-result-flag-detail" aria-labelledby="bl-result-flag-title">
        <header className="bl-result-detail-header">
            <h3 id="bl-result-flag-title">
                {t('battlefield.flag', { number: index + 1 })}
                {environment && <span className="bl-result-environment"> · {t(`result.environment.${environment}`)}</span>}
            </h3>
            <p className="bl-result-owner">{owner ? t('result.claimedBy', { name: owner.name }) : t('battlefield.unclaimed')}</p>
            {explanation && <p className="bl-result-ruling" data-result-ruling={reason}>{explanation}</p>}
        </header>
        <div className="bl-result-sides">
            {formations.map(({ playerId, cards, formation }) => {
                const isProofSide = claimProof && playerId !== flag.claimedBy;
                return <ResultSide key={playerId} id={isProofSide ? proofSideId : undefined} player={players[playerId]}
                    cards={cards} formation={formation} required={required} proof={isProofSide && possible ? claimProof : undefined}
                    claimant={playerId === flag.claimedBy} t={t} />;
            })}
        </div>
        {claimProof && <button type="button" className="bl-result-proof-toggle" role="switch" aria-checked={possible}
            aria-controls={proofSideId} title={t(possible ? 'result.claimProof.played' : 'result.claimProof.possible')}
            onClick={() => setPossible(current => !current)}>
            <span>{t('result.claimProof.possible')}</span>
            <span className="bl-result-proof-track" aria-hidden="true" />
        </button>}
    </section>;
}

export function EndGameResult({ gameState, onClose }) {
    const t = useCopy('battle-line');
    const { boxRef, transform, handleProps, handleStyle } = useDraggable();
    const victory = getVictory(gameState);
    const [view, setView] = useState('overview');
    const [selected, setSelected] = useState((victory.decidingFlag ?? victory.winningFlags[0] ?? 1) - 1);
    const analysisPanel = useRef(null);
    const focusSelectedFlag = useRef(false);
    const winner = gameState.players[gameState.winner];
    const drawn = victory.reason === 'draw';
    const hasClaimReview = gameState.flags.some(flag => flag.claimMethod === 'proof' && flag.claimProof);
    const headline = drawn ? t('result.draw') : winner ? t('result.winner', { name: winner.name }) : t('status.finished');

    useLayoutEffect(() => {
        if (view !== 'analysis' || !focusSelectedFlag.current) return;
        focusSelectedFlag.current = false;
        analysisPanel.current?.querySelector(`button[data-result-flag="${selected + 1}"]`)?.focus();
    }, [view, selected]);

    function openFlagAnalysis(index) {
        focusSelectedFlag.current = true;
        setSelected(index);
        setView('analysis');
    }

    function changeTab(event) {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? views[0] : event.key === 'End' ? views.at(-1) : views.find(option => option !== view);
        setView(next);
        event.currentTarget.querySelector(`[data-result-view="${next}"]`)?.focus();
    }

    return <RankingDialog className="bl-result-dialog" titleId="bl-result-title" returnFocusSelector={resultTriggerSelector} onClose={onClose}>
        <div className="bl-result-shell" ref={boxRef} style={{ transform }} data-claim-review={hasClaimReview || undefined}>
            <header className="bl-result-header">
                <div {...handleProps} className="bl-result-drag-handle" style={handleStyle} title={t('common:roomPanel.drag')}>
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
                ref={option === 'analysis' ? analysisPanel : undefined}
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
                    <div className="bl-result-map-heading">
                        <h3>{t('result.flagMap')}</h3> <span id="bl-result-flag-map-hint">{t('result.flagMapHint')}</span>
                    </div>
                    <FlagStrip gameState={gameState} victory={victory} onSelect={openFlagAnalysis} describedBy="bl-result-flag-map-hint" t={t} />
                    {victory.decidingFlag && <p className="bl-result-deciding">{t('result.decidingFlag', { flag: victory.decidingFlag })}</p>}
                </> : <>
                    <FlagStrip gameState={gameState} victory={victory} selected={selected} onSelect={setSelected} t={t} />
                    <FlagAnalysis flag={gameState.flags[selected]} index={selected} players={gameState.players} t={t} key={selected} />
                </>)}
            </div>)}
        </div>
    </RankingDialog>;
}
