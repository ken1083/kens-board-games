import { CARD_TYPES, PHASES } from '../shared/constants.js';
import { scorePlayer } from '../shared/scoring.js';
export { scorePlayer } from '../shared/scoring.js';

export function moneyLeft(p) {
    return p.money.reduce((a, b) => a + b, 0);
}

export function highestLuxury(p) {
    let m = 0;
    for (const c of p.tableau) if (c.type === CARD_TYPES.LUXURY && c.value > m) m = c.value;
    return m;
}

// 原地结算：标记逐出、定胜者。
export function endGame(s) {
    s.phase = PHASES.ENDED;
    const cash = s.players.map(moneyLeft);
    const minCash = Math.min(...cash);
    s.players.forEach(p => { p.castOut = (moneyLeft(p) === minCash); });

    const survivors = s.players.filter(p => !p.castOut);
    s.allCastOut = survivors.length === 0; // 退化：所有人并列最穷
    const pool = survivors.length ? survivors : s.players.slice();

    let best = null;
    for (const p of pool) {
        const e = { id: p.id, score: scorePlayer(p), money: moneyLeft(p), hiLux: highestLuxury(p) };
        if (!best
            || e.score > best.score
            || (e.score === best.score && e.money > best.money)
            || (e.score === best.score && e.money === best.money && e.hiLux > best.hiLux)) {
            best = e;
        }
    }
    s.winnerIds = s.allCastOut ? [] : pool
        .filter(p => scorePlayer(p) === best.score && moneyLeft(p) === best.money && highestLuxury(p) === best.hiLux)
        .map(p => p.id);
    return s;
}
