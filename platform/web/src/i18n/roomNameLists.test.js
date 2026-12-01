import { expect, test } from 'vitest';
import { formatRoomNames } from './roomCopy.js';

test('spaces the Traditional Chinese conjunction and preserves punctuation in nicknames', () => {
    const names = ['Lee、Jr', 'June'];

    expect(formatRoomNames(names, 'zh-TW')).toBe('Lee、Jr 和 June');
});
