import { expect, it } from 'vitest';
import { readSystemChatMessage } from '@shared/system-chat-message.js';
import { HIGH_SOCIETY_ERROR_KEYS } from '@games/high-society/shared/feedback.js';
import { renderHighSocietyRecord } from './highSocietyCopy.js';
import { resources } from './resources.js';
import { translate } from './runtime.js';

it('formats a validated bid with a literal nickname and the same currency amount across locales', () => {
    const record = readSystemChatMessage({
        code: 'highSociety.bid',
        params: { name: 'Lee、Jr {{wood}}', amount: 3, moneyCards: [1, 2] },
    });
    expect(record.params).toEqual({ name: 'Lee、Jr {{wood}}', amount: 3 });
    for (const locale of Object.keys(resources)) {
        const render = (key, params) => translate(key, locale, params);
        const bid = renderHighSocietyRecord(record, render);
        expect(bid).toContain('Lee、Jr {{wood}}');
        expect(bid).toContain('$3,000');
        const zeroRefund = readSystemChatMessage({ code: 'highSociety.passed', params: { name: 'Lee', amount: 0 } });
        expect(renderHighSocietyRecord(zeroRefund, render)).not.toContain('$0');
        for (const key of Object.values(HIGH_SOCIETY_ERROR_KEYS)) {
            expect(resources[locale]['high-society'].errors[key.split('.').at(-1)]).toBeTruthy();
        }
    }
});
