import { getBattleLineCardName } from '../../../../games/battle-line/frontend/cardCopy.js';
import { readBattleLineRecord } from '../../../../games/battle-line/shared/feedback.js';

function formatFormation(formation, t, list) {
    if (!formation.cards.length) return t('formations.impossible');
    const sum = t('formations.sum', { sum: formation.sum });
    const summary = formation.rank === 'FOG' ? sum : t('formations.summary', { rank: t(`formations.${formation.rank}`), sum });
    const cards = formation.cards.map(card => {
        if (!card.id || card.value === undefined) return getBattleLineCardName(card, t);
        const troop = card.suit ? getBattleLineCardName({ suit: card.suit, value: card.value }, t) : card.value;
        return t('formations.moraleAssignment', { troop, tactic: getBattleLineCardName(card, t) });
    });
    return t('formations.withCards', { summary, cards: list.format(cards) });
}

export function renderBattleLineRecord(descriptor, translate, locale) {
    const record = readBattleLineRecord(descriptor);
    if (!record) return null;
    const key = record.code.slice('battleLine.'.length);
    const t = (path, params) => translate('battle-line:' + path, params);
    const params = { ...record.params };
    if (params.card) params.card = getBattleLineCardName(params.card, t);
    if (params.deck) params.deck = t(params.deck === 'TROOP' ? 'decks.troop' : 'decks.tactics');
    if (key === 'scoutDrew') {
        const parts = [];
        if (params.troop) parts.push(t('records.scoutTroopCount', { count: params.troop }));
        if (params.tactics) parts.push(t('records.scoutTacticsCount', { count: params.tactics }));
        params.cards = new Intl.ListFormat(locale).format(parts);
        params.scout = t('tactics.SCOUT');
    }
    if (key === 'scoutFinished') params.scout = t('tactics.SCOUT');
    if (key === 'claimFailed') params.count = params.attempts;
    if (key === 'exhaustedPartial') params.count = params.partial;

    const summary = t(`records.${key}`, params);
    if (!params.own) return summary;
    const list = new Intl.ListFormat(locale);
    const own = t('formations.actual', { name: params.name, formation: formatFormation(params.own, t, list) });
    const other = t(params.proof ? 'formations.possible' : 'formations.actual', {
        name: params.opponent, formation: formatFormation(params.other, t, list),
    });
    return [summary, own, other].join('\n');
}
