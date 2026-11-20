import { expect, it } from 'vitest';
import { translate } from './runtime.js';
import { renderForSaleRecord } from './forSaleCopy.js';

const render = (message, locale = 'en') => renderForSaleRecord(message, (key, params) => translate('for-sale:' + key, locale, params), locale);

it('formats engine money units and keeps interpolated names literal', () => {
    expect(render({ code: 'forSaleBidPlaced', params: { name: 'Lee {{amount}} <Ken>', amount: 3 } }))
        .toBe('Lee {{amount}} <Ken> bid $3,000.');
});

it('distinguishes a free property from a paid property with no refund', () => {
    const passRecord = paid => ({
        code: 'forSalePlayerPassed',
        params: { name: 'Ken', property: 3, refund: 0, paid },
    });

    expect(render(passRecord(0))).toBe('Ken passed and took Property 3 for free.');
    expect(render(passRecord(1)))
        .toBe('Ken passed and took Property 3, receiving a refund of $0 and paying $1,000 to the bank.');
});

it('renders one sale record with every public row in the current locale', () => {
    const message = { code: 'forSaleSaleResults', params: { rows: [
        { name: 'Mira', property: 3, amount: 2 },
        { name: 'Ken', property: 18, amount: 8 },
        { name: 'Jon', property: 30, amount: 15 },
    ] } };
    expect(render(message, 'zh-TW')).toBe('本輪出售結果\nMira 賣出 3 號房產，收到一張面額為 $2,000 的支票。\nKen 賣出 18 號房產，收到一張面額為 $8,000 的支票。\nJon 賣出 30 號房產，收到一張面額為 $15,000 的支票。');
});

it('leaves unknown or malformed records to the legacy text fallback', () => {
    expect(render({ code: 'futureRecord' })).toBeNull();
    expect(render({ code: 'forSaleBidPlaced', params: { name: 'Ken', amount: 'secret' } })).toBeNull();
});
