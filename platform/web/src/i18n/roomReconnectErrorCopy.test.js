import { expect, test } from 'vitest';
import { i18n } from './runtime.js';
import { renderRoomMessage, roomRequestFailure } from './roomCopy.js';

test('renders a known reconnect refusal in Traditional Chinese despite the legacy error', () => {
    const response = { code: 'game_unavailable', error: 'legacy error' };
    const message = roomRequestFailure(response, 'room:recovery.unavailable');
    const t = i18n.getFixedT('zh-TW');

    expect(renderRoomMessage(message, t, 'zh-TW')).toBe(t('room:feedback.gameUnavailable'));
});
