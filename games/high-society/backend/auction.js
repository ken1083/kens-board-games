import { PHASES, MODES, CARD_TYPES, DISGRACES } from '../shared/constants.js';
import { endGame } from './scoring.js';
import { formatAmount } from '../shared/money.js';
import { highSocietyLogEntry, rejectHighSocietyAction } from '../shared/feedback.js';

export function bidTotal(p) {
    return p.bid.reduce((a, b) => a + b, 0);
}

function activePlayersInRound(s) {
    return s.players.filter(p => !s.passed.includes(p.seatIndex));
}

function nextActiveIndex(s, fromIdx) {
    const n = s.players.length;
    let i = fromIdx;
    for (let st = 0; st < n; st++) {
        i = (i + 1) % n;
        if (!s.passed.includes(i)) return i;
    }
    return fromIdx;
}

// 翻下一张牌；空堆或第 4 张绿牌 -> 结束。
export function revealNext(s) {
    if (s.deck.length === 0) return endGame(s);
    const card = s.deck.shift();
    if (card.green) {
        s.greenCount += 1;
        if (s.greenCount === 4) {
            s.current = card;
            s.log.push(highSocietyLogEntry('翻出第 4 张绿牌 —— 游戏结束。', 'fourthGreen'));
            return endGame(s);
        }
    }
    s.current = card;
    s.mode = (card.type === CARD_TYPES.DISGRACE) ? MODES.REVERSE : MODES.NORMAL;
    s.highBid = 0; s.highBidder = null; s.passed = []; s.active = s.starter; s.phase = PHASES.AUCTION;
    s.players.forEach(p => { p.bid = []; });
    return s;
}

// amount 是正常竞拍赢家的付款，或逆向竞拍退场者的退款，单位为千元。
export function awardCard(s, player, card, amount = 0) {
    const money = `$${formatAmount(amount)}`;
    const isReverse = card.type === CARD_TYPES.DISGRACE;
    const lead = isReverse
        ? amount === 0 ? '退场，' : `退场，拿回 ${money} 并`
        : amount === 0 ? '免费' : `支付 ${money}，`;
    const record = (key, result, details) => {
        s.log.push(highSocietyLogEntry(`${player.name} ${lead}${result}`, key, { name: player.name, amount, ...details }));
    };
    if (card.type === CARD_TYPES.DISGRACE && card.disgrace === DISGRACES.FAUX_PAS) {
        const hasLux = player.tableau.some(c => c.type === CARD_TYPES.LUXURY);
        if (hasLux) {
            let lowIdx = -1, low = Infinity;
            player.tableau.forEach((c, i) => { if (c.type === CARD_TYPES.LUXURY && c.value < low) { low = c.value; lowIdx = i; } });
            const removed = player.tableau.splice(lowIdx, 1)[0];
            s.discard.push({ status: removed.id });
            s.discard.push({ status: card.id });
            record('fauxPasTakenDiscarded', `拿到失礼牌。面值为 ${removed.value} 的奢侈品被自动弃掉。`, { value: removed.value });
        } else {
            player.pendingFauxPas = true;
            record('fauxPasTakenPending', '拿到失礼牌。下一张拿到的奢侈品会被弃掉。');
        }
        return;
    }
    if (card.type === CARD_TYPES.LUXURY && player.pendingFauxPas) {
        player.pendingFauxPas = false;
        s.discard.push({ status: card.id });
        s.discard.push({ status: 'fauxpas' });
        if (amount === 0) {
            record('luxuryDiscarded', `赢得面值为 ${card.value} 的奢侈品。这张牌因失礼被弃掉。`, { value: card.value });
        } else {
            record('luxuryWon', `赢得面值为 ${card.value} 的奢侈品。`, { value: card.value });
            s.log.push(highSocietyLogEntry(`${player.name} 刚赢得的奢侈品（面值 ${card.value}）因失礼被弃掉。`,
                'luxuryDiscardedByFauxPas', { name: player.name, value: card.value }));
        }
        return;
    }
    player.tableau.push(card);
    if (card.type === CARD_TYPES.LUXURY) {
        record('luxuryWon', `赢得面值为 ${card.value} 的奢侈品。`, { value: card.value });
    } else if (card.type === CARD_TYPES.PRESTIGE) {
        record('prestigeWon', '赢得一张声望牌（×2）。');
    } else if (card.disgrace === DISGRACES.PASSE) {
        record('passeTaken', '拿到过气牌。');
    } else {
        record('scandaleTaken', '拿到丑闻牌。');
    }
}

function resolveNormalWin(s, winnerId) {
    const w = s.players[winnerId];
    const amount = bidTotal(w);
    s.discard.push(...w.bid.map(v => ({ owner: winnerId, v })));
    w.bid = [];
    awardCard(s, w, s.current, amount);
    s.starter = winnerId; s.current = null; s.mode = null;
    return revealNext(s);
}

function resolveReverseTake(s, takerId) {
    const t = s.players[takerId];
    const refund = bidTotal(t);
    const payments = [];
    t.money.push(...t.bid); t.bid = [];
    s.players.forEach(p => {
        if (p.seatIndex !== takerId && p.bid.length) {
            const amount = bidTotal(p);
            payments.push(highSocietyLogEntry(`${p.name} 支付 $${formatAmount(amount)}。`, 'paid', { name: p.name, amount }));
            s.discard.push(...p.bid.map(v => ({ owner: p.seatIndex, v })));
            p.bid = [];
        }
    });
    awardCard(s, t, s.current, refund);
    s.log.push(...payments);
    s.starter = takerId; s.current = null; s.mode = null;
    return revealNext(s);
}

// 出价：把 cards 从手牌移到 bid，要求总额严格高于 highBid。
export function handleBid(s, player, cards) {
    const adding = cards.slice();
    const hand = player.money.slice();
    for (const v of adding) {
        const i = hand.indexOf(v);
        if (i < 0) return rejectHighSocietyAction('CARD_NOT_IN_HAND');
        hand.splice(i, 1);
    }
    const newTotal = bidTotal(player) + adding.reduce((a, b) => a + b, 0);
    if (newTotal <= s.highBid) return rejectHighSocietyAction('BID_NOT_HIGHER');
    player.money = hand;
    player.bid.push(...adding);
    s.highBid = newTotal; s.highBidder = player.seatIndex;
    s.log.push(highSocietyLogEntry(`${player.name} 出价至 $${formatAmount(newTotal)}。`, 'bid',
        { name: player.name, amount: newTotal }));
    s.active = (s.mode === MODES.NORMAL) ? nextActiveIndex(s, s.active) : (s.active + 1) % s.players.length;
    return { success: true };
}

// 鞠躬退场 / 拿坏牌。
export function handlePass(s, player) {
    if (s.mode === MODES.NORMAL) {
        const amount = bidTotal(player);
        s.log.push(highSocietyLogEntry(`${player.name} 退场，拿回 $${formatAmount(amount)}。`, 'passed', { name: player.name, amount }));
        player.money.push(...player.bid); player.bid = [];
        s.passed.push(player.seatIndex);
        const remaining = activePlayersInRound(s);
        if (remaining.length === 1) { resolveNormalWin(s, remaining[0].seatIndex); return { success: true }; }
        if (remaining.length === 0) { resolveNormalWin(s, player.seatIndex); return { success: true }; }
        s.active = nextActiveIndex(s, s.active);
        return { success: true };
    }
    resolveReverseTake(s, player.seatIndex);
    return { success: true };
}
