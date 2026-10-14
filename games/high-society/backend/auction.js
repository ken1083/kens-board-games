import { PHASES, MODES, CARD_TYPES, DISGRACES, ERRORS, FAUX_PAS_DISCARD } from '../shared/constants.js';
import { endGame } from './scoring.js';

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

export function describeCard(card) {
    if (!card) return '';
    if (card.type === CARD_TYPES.LUXURY) return `奢侈品 ${card.value}`;
    if (card.type === CARD_TYPES.PRESTIGE) return '声望 ×2';
    if (card.disgrace === DISGRACES.FAUX_PAS) return '失礼';
    if (card.disgrace === DISGRACES.PASSE) return '过气';
    if (card.disgrace === DISGRACES.SCANDALE) return '丑闻';
    return '?';
}

// 翻下一张牌；空堆或第 4 张绿牌 -> 结束。
export function revealNext(s) {
    if (s.deck.length === 0) return endGame(s);
    const card = s.deck.shift();
    if (card.green) {
        s.greenCount += 1;
        if (s.greenCount === 4) {
            s.current = card;
            s.log.push('翻出第 4 张绿牌 —— 游戏结束。');
            return endGame(s);
        }
    }
    s.current = card;
    s.pendingDiscard = null;
    s.mode = (card.type === CARD_TYPES.DISGRACE) ? MODES.REVERSE : MODES.NORMAL;
    s.highBid = 0; s.highBidder = null; s.passed = []; s.active = s.starter; s.phase = PHASES.AUCTION;
    s.players.forEach(p => { p.bid = []; });
    return s;
}

// Faux Pas / 普通获得牌。
export function awardCard(s, player, card) {
    if (card.type === CARD_TYPES.DISGRACE && card.disgrace === DISGRACES.FAUX_PAS) {
        const hasLux = player.tableau.some(c => c.type === CARD_TYPES.LUXURY);
        if (hasLux) {
            if (s.settings?.fauxPasDiscard === FAUX_PAS_DISCARD.CHOOSE) {
                s.phase = PHASES.DISCARD_LUXURY;
                s.pendingDiscard = { playerId: player.id };
                s.log.push(`${player.name} 拿到失礼，请选择弃掉一张奢侈品。`);
                return;
            }
            let lowIdx = -1, low = Infinity;
            player.tableau.forEach((c, i) => { if (c.type === CARD_TYPES.LUXURY && c.value < low) { low = c.value; lowIdx = i; } });
            const removed = player.tableau.splice(lowIdx, 1)[0];
            s.discard.push({ status: removed.id });
            s.discard.push({ status: card.id });
            s.log.push(`${player.name} 拿到失礼，弃掉奢侈品 ${removed.value}。`);
        } else {
            player.pendingFauxPas = true;
            s.log.push(`${player.name} 拿到失礼 —— 下一张奢侈品将作废。`);
        }
        return;
    }
    if (card.type === CARD_TYPES.LUXURY && player.pendingFauxPas) {
        player.pendingFauxPas = false;
        s.discard.push({ status: card.id });
        s.discard.push({ status: 'fauxpas' });
        s.log.push(`${player.name} 获得奢侈品 ${card.value}，但被失礼作废。`);
        return;
    }
    player.tableau.push(card);
    s.log.push(`${player.name} 获得${describeCard(card)}。`);
}

function resolveNormalWin(s, winnerId) {
    const w = s.players[winnerId];
    s.discard.push(...w.bid.map(v => ({ owner: winnerId, v })));
    w.bid = [];
    awardCard(s, w, s.current);
    s.starter = winnerId; s.current = null; s.mode = null;
    return revealNext(s);
}

function resolveReverseTake(s, takerId) {
    const t = s.players[takerId];
    t.money.push(...t.bid); t.bid = [];
    s.players.forEach(p => {
        if (p.seatIndex !== takerId && p.bid.length) {
            s.discard.push(...p.bid.map(v => ({ owner: p.seatIndex, v })));
            p.bid = [];
        }
    });
    awardCard(s, t, s.current);
    if (s.phase === PHASES.DISCARD_LUXURY) {
        s.starter = takerId;
        s.active = takerId;
        s.highBid = 0;
        s.highBidder = null;
        return s;
    }
    s.starter = takerId; s.current = null; s.mode = null;
    return revealNext(s);
}

export function handleDiscardLuxury(s, player, cardId) {
    const index = player.tableau.findIndex(card => card.id === cardId && card.type === CARD_TYPES.LUXURY);
    if (s.pendingDiscard?.playerId !== player.id || typeof cardId !== 'string' || index < 0) {
        return { error: ERRORS.INVALID_LUXURY };
    }
    const [removed] = player.tableau.splice(index, 1);
    s.discard.push({ status: removed.id }, { status: s.current.id });
    s.log.push(`${player.name} 因失礼弃掉奢侈品 ${removed.value}。`);
    s.pendingDiscard = null;
    s.current = null;
    s.mode = null;
    revealNext(s);
    return { success: true };
}

// 出价：把 cards 从手牌移到 bid，要求总额严格高于 highBid。
export function handleBid(s, player, cards) {
    const adding = cards.slice();
    const hand = player.money.slice();
    for (const v of adding) {
        const i = hand.indexOf(v);
        if (i < 0) return { error: ERRORS.CARD_NOT_IN_HAND };
        hand.splice(i, 1);
    }
    const newTotal = bidTotal(player) + adding.reduce((a, b) => a + b, 0);
    if (newTotal <= s.highBid) return { error: ERRORS.BID_NOT_HIGHER };
    player.money = hand;
    player.bid.push(...adding);
    s.highBid = newTotal; s.highBidder = player.seatIndex;
    s.active = (s.mode === MODES.NORMAL) ? nextActiveIndex(s, s.active) : (s.active + 1) % s.players.length;
    return { success: true };
}

// 鞠躬退场 / 拿坏牌。
export function handlePass(s, player) {
    if (s.mode === MODES.NORMAL) {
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
