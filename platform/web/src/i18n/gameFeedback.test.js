import { expect, it } from 'vitest';
import { translate } from './runtime.js';

it('looks up the shared game loading status in all three languages', () => {
    expect(['zh-CN', 'zh-TW', 'en'].map(locale => translate('common:gameFeedback.loading', locale)))
        .toEqual(['正在加载游戏…', '正在載入遊戲…', 'Loading game…']);
});

it('uses English singular or plural for the number of offline players', () => {
    const key = 'common:gameFeedback.offlinePlayers';
    expect(translate(key, 'en', { names: 'Alex', count: 1 }))
        .toBe('Alex is offline. Waiting for them to reconnect…');
    expect(translate(key, 'en', { names: 'Alex and June', count: 2 }))
        .toBe('Alex and June are offline. Waiting for them to reconnect…');
});
