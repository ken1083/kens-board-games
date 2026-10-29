import { useEffect, useRef } from 'react';
import { Crown, X } from 'lucide-react';
import { formatAmount } from '../shared/money.js';
import { getRankings } from './rankings.js';

export default function RankingModal({ view, onClose, returnFocusRef }) {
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
        <header><h2 id="hsm-ranking-title">本局排名</h2><button type="button" aria-label="关闭排名" onClick={onClose} autoFocus><X size={20} /></button></header>
        <div className="hsm-ranking-scroll" role="region" aria-label="本局排名详情" tabIndex={0}>
            <div className="hsm-ranking-summary"><strong>{view.allCastOut ? '所有人并列最穷，无胜者' : `${winners.length > 1 ? '并列胜者' : '胜者'}：${winners.map(row => row.name).join('、')}`}</strong><p>最低现金 ${formatAmount(Math.min(...rows.map(row => row.cash)))} 的玩家先被逐出。其余玩家按身价排名，同身价依次比较现金和最高单张奢侈品。</p></div>
            <table>
                <colgroup><col className="hsm-ranking-rank" /><col /><col className="hsm-ranking-score" /><col className="hsm-ranking-cash" /></colgroup>
                <thead><tr><th scope="col">排名</th><th scope="col">玩家</th><th scope="col">身价</th><th scope="col">现金</th></tr></thead>
                <tbody>{rows.map(row => {
                    const showHighest = !row.castOut && rows.some(other => !other.castOut && other.id !== row.id
                        && other.score === row.score && other.cash === row.cash && other.highestLuxury !== row.highestLuxury);
                    return <tr key={row.id} className={row.castOut ? 'is-cast-out' : view.winnerIds.includes(row.id) ? 'is-winner' : undefined}>
                        <td>{row.rank ?? '—'}</td><th scope="row"><span className="hsm-ranking-name" title={row.name} tabIndex={0}>{row.name}</span>{row.castOut ? <small>已逐出</small> : view.winnerIds.includes(row.id) ? <small><Crown size={13} aria-hidden="true" />胜者</small> : null}{showHighest && <small className="hsm-ranking-tiebreak">最高单张 · {row.highestLuxury}</small>}</th><td>{row.score}</td><td>${formatAmount(row.cash)}</td>
                    </tr>;
                })}</tbody>
            </table>
        </div>
    </dialog>;
}
