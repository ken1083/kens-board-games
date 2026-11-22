import { useEffect, useRef } from 'react';
import { Crown, X } from 'lucide-react';
import { useLocale } from '@core/contexts/LocaleContext.jsx';
import { useCopy } from '@/i18n/useCopy.js';
import { formatRoomNames } from '@/i18n/roomCopy.js';
import { formatAmount } from '../shared/money.js';
import { getRankings } from './rankings.js';

export default function RankingModal({ view, onClose, returnFocusRef }) {
    const { locale } = useLocale();
    const t = useCopy('high-society');
    const ref = useRef(null);
    useEffect(() => {
        const dialog = ref.current;
        const trigger = returnFocusRef.current;
        dialog.showModal();
        return () => {
            dialog.close();
            if (trigger?.isConnected) trigger.focus({ preventScroll: true });
        };
    }, [returnFocusRef]);
    const rows = getRankings(view);
    const winners = rows.filter(row => view.winnerIds.includes(row.id));
    return <dialog ref={ref} className="hsm-ranking" aria-labelledby="hsm-ranking-title" aria-modal="true"
        onCancel={event => { event.preventDefault(); onClose(); }}
        onClick={event => { if (event.target === event.currentTarget) onClose(); }}
        onKeyDown={event => {
            if (event.key === 'Escape' && event.nativeEvent.isComposing) event.preventDefault();
            if (event.key !== 'Tab') return;
            const controls = [...event.currentTarget.querySelectorAll('button, [tabindex="0"]')];
            const first = controls[0], last = controls.at(-1);
            if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
            }
        }}>
        <header><h2 id="hsm-ranking-title">{t('ranking.title')}</h2><button type="button" aria-label={t('ranking.close')} onClick={onClose} autoFocus><X size={20} /></button></header>
        <div className="hsm-ranking-scroll" role="region" aria-label={t('ranking.details')} tabIndex={0}>
            <div className="hsm-ranking-summary">
                <strong>{view.allCastOut ? t('ranking.noWinner') : t(winners.length > 1 ? 'ranking.winners' : 'ranking.winner', { names: formatRoomNames(winners.map(row => row.name), locale) })}</strong>
                <p>{t('ranking.summary', { cash: formatAmount(Math.min(...rows.map(row => row.cash))) })}</p>
            </div>
            <table>
                <colgroup><col className="hsm-ranking-rank" /><col /><col className="hsm-ranking-score" /><col className="hsm-ranking-cash" /></colgroup>
                <thead><tr><th scope="col">{t('ranking.rank')}</th><th scope="col">{t('ranking.player')}</th><th scope="col">{t('ranking.score')}</th><th scope="col">{t('ranking.cash')}</th></tr></thead>
                <tbody>{rows.map(row => {
                    const showHighest = !row.castOut && rows.some(other => !other.castOut && other.id !== row.id
                        && other.score === row.score && other.cash === row.cash && other.highestLuxury !== row.highestLuxury);
                    return <tr key={row.id} className={row.castOut ? 'is-cast-out' : view.winnerIds.includes(row.id) ? 'is-winner' : undefined}>
                        <td>{row.rank ?? '—'}</td>
                        <th scope="row">
                            <span className="hsm-ranking-name" title={row.name} tabIndex={0}>{row.name}</span>
                            {row.castOut ? <small>{t('player.castOut')}</small> : view.winnerIds.includes(row.id) ? <small><Crown size={13} aria-hidden="true" />{t('player.winner')}</small> : null}
                            {showHighest && <small className="hsm-ranking-tiebreak">{row.highestLuxury === 0
                                ? t('ranking.noLuxury')
                                : t('ranking.highest', { value: row.highestLuxury })}</small>}
                        </th>
                        <td>{row.score}</td><td>${formatAmount(row.cash)}</td>
                    </tr>;
                })}</tbody>
            </table>
        </div>
    </dialog>;
}
