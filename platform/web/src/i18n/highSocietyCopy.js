import { HIGH_SOCIETY_RECORD_CODES } from '../../../../games/high-society/shared/feedback.js';
import { formatAmount } from '../../../../games/high-society/shared/money.js';

const zeroAmountVariants = {
    passed: 'passedNoRefund',
    tookDisgrace: 'tookDisgraceNoRefund',
    paid: 'paidZero',
    luxuryWon: 'luxuryWonFree',
    prestigeWon: 'prestigeWonFree',
    luxuryDiscarded: 'luxuryDiscardedFree',
    passeTaken: 'passeTakenNoRefund',
    scandaleTaken: 'scandaleTakenNoRefund',
    fauxPasTakenDiscarded: 'fauxPasTakenDiscardedNoRefund',
    fauxPasTakenPending: 'fauxPasTakenPendingNoRefund',
};

export function renderHighSocietyRecord({ code, params }, t) {
    if (!Object.hasOwn(HIGH_SOCIETY_RECORD_CODES, code)) return null;
    const key = HIGH_SOCIETY_RECORD_CODES[code];
    const variant = params.amount === 0 ? zeroAmountVariants[key] ?? key : key;
    return t(`high-society:records.${variant}`, {
        ...params,
        ...(Object.hasOwn(params, 'amount') && { money: `$${formatAmount(params.amount)}` }),
    });
}
