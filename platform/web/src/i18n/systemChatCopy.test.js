import { expect, it } from 'vitest';
import { translate } from './runtime.js';

it('treats the player name as a plain value in the return message', () => {
    expect(translate('chat:systemMessages.playerReentered', 'en', {
        playerName: 'Lee {{wood}} <Alex> $t(system)',
    })).toBe('Lee {{wood}} <Alex> $t(system) rejoined the game.');
});

it.each([['zh-CN', '。'], ['zh-TW', '。'], ['en', '.']])(
    'uses the sentence-ending period in %s', (locale, period) => {
        const restart = translate('chat:systemMessages.restart', locale);
        const returned = translate('chat:systemMessages.playerReentered', locale, { playerName: 'Alex' });
        expect(restart.endsWith(period)).toBe(true);
        expect(returned.endsWith(period)).toBe(true);
    },
);
