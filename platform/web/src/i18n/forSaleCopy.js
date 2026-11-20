import { FOR_SALE_RECORD_CODES, FOR_SALE_RECORD_KEYS, readForSaleRecord } from '../../../../games/for-sale/shared/feedback.js';
import { formatRoomNames } from './roomCopy.js';

const money = amount => '$' + (amount * 1000).toLocaleString('en-US');

export function renderForSaleRecord(message, t, locale) {
    const record = readForSaleRecord(message);
    if (!record) return null;
    const params = { ...record.params };
    if (record.code === FOR_SALE_RECORD_CODES.PLAYER_PASSED && params.paid === 0 && params.refund === 0) {
        return t('records.playerPassedFree', params);
    }
    for (const key of ['amount', 'refund', 'paid']) {
        if (typeof params[key] === 'number') params[key] = money(params[key]);
    }
    if (params.properties) params.properties = params.properties.join(locale.startsWith('zh') ? '、' : ', ');
    if (params.checks) params.checks = params.checks.map(money).join(locale.startsWith('zh') ? '、' : ', ');
    if (params.names) params.names = formatRoomNames(params.names, locale);
    if (params.rows) params.rows = params.rows.map(row => t('records.saleResult', {
        ...row, amount: money(row.amount),
    })).join('\n');
    return t(FOR_SALE_RECORD_KEYS[record.code], params);
}
