import { NO_THANKS_RECORD_CODES as R } from '../../../../games/no-thanks/shared/feedback.js';
import { formatRoomNames } from './roomCopy.js';

export function readLegacyNoThanksReveal(text) {
    if (typeof text !== 'string') return null;
    return /^\{\{card\}\} (翻开新牌 \d{1,2}。)$/.exec(text)?.[1] ?? null;
}

export function renderNoThanksRecord(descriptor, t, locale) {
    const { code, params } = descriptor;
    switch (code) {
        case R.started:
            return t('no-thanks:records.started', params);
        case R.passed:
            return t('no-thanks:records.passed', params);
        case R.took:
            return t(params.count ? 'no-thanks:records.tookWithTokens' : 'no-thanks:records.took', params);
        case R.revealed:
            return t('no-thanks:records.revealed', params);
        case R.ended: {
            const { names, score } = params;
            const points = t('no-thanks:results.points', { count: score });
            return t(names.length > 1 ? 'no-thanks:records.tied' : 'no-thanks:records.won', {
                names: formatRoomNames(names, locale), points,
            });
        }
        default:
            return null;
    }
}
