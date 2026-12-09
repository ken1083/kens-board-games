import { expect, it } from 'vitest';
import { translate } from './runtime.js';

it('looks up the shared game loading status in all three languages', () => {
    expect(['zh-CN', 'zh-TW', 'en'].map(locale => translate('common:gameFeedback.loading', locale)))
        .toEqual(['加载游戏中…', '載入遊戲中…', 'Loading game…']);
    expect(['zh-CN', 'zh-TW', 'en'].map(locale => translate('common:gameFeedback.loadingPage', locale)))
        .toEqual(['加载中…', '載入中…', 'Loading…']);
});

it('uses English singular or plural for the number of offline players', () => {
    const key = 'common:gameFeedback.offlinePlayers';
    expect(translate(key, 'en', { names: 'Alex', count: 1 }))
        .toBe('Alex is offline. Waiting for them to reconnect…');
    expect(translate(key, 'en', { names: 'Alex and June', count: 2 }))
        .toBe('Alex and June are offline. Waiting for them to reconnect…');
});
