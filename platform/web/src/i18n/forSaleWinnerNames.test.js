import { expect, it } from 'vitest';
import { renderForSaleRecord } from './forSaleCopy.js';
import { translate } from './runtime.js';

it('keeps a comma inside a nickname and spaces the Traditional Chinese conjunction', () => {
    const text = renderForSaleRecord({
        code: 'forSaleTiedWinners', params: { names: ['Lee、Jr', 'June'] },
    }, (key, params) => translate('for-sale:' + key, 'zh-TW', params), 'zh-TW');
    expect(text).toBe('對局結束，Lee、Jr 和 June 並列獲勝。');
});
