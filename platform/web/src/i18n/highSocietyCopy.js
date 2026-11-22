import { HIGH_SOCIETY_RECORD_CODES } from '../../../../games/high-society/shared/feedback.js';
import { formatAmount } from '../../../../games/high-society/shared/money.js';

export function renderHighSocietyRecord({ code, params }, t) {
    if (!Object.hasOwn(HIGH_SOCIETY_RECORD_CODES, code)) return null;
    const key = HIGH_SOCIETY_RECORD_CODES[code];
    const variant = (key === 'passed' || key === 'tookDisgrace') && params.amount === 0 ? `${key}NoRefund` : key;
    return t(`high-society:records.${variant}`, {
        ...params,
        ...(Object.hasOwn(params, 'amount') && { money: `$${formatAmount(params.amount)}` }),
    });
}
