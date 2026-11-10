import { expect, test } from 'vitest';
import { GAME_REGISTRY } from '../../../../shared/game-registry.js';
import { i18n } from '../../src/i18n/runtime.js';
import { localizeRoomVariant, renderRoomMessage, roomRequestFailure } from '../../src/i18n/roomCopy.js';
import { entries, locales, localeFields, productionKey } from './catalog.mjs';

test('production Room catalogs contain each approved value directly in all three locales', () => {
    for (const entry of entries) {
        const fullKey = productionKey(entry);
        if (!fullKey) continue;
        const [namespace, key] = fullKey.split(':');
        for (const locale of locales) {
            expect(i18n.getResource(locale, namespace, key), `${locale} ${fullKey}`).toBe(entry[localeFields[locale]]);
        }
        if (entry.en_one) {
            expect(i18n.getResource('en', namespace, key + '_one')).toBe(entry.en_one);
            expect(i18n.getResource('en', namespace, key + '_other')).toBe(entry.en_other);
        }
    }
});

test('variant copy keeps enum values and picks the warning from the shared thresholds', () => {
    const variants = GAME_REGISTRY.find(game => game.id === 'catan').variants;
    const map = variants.find(variant => variant.key === 'map');
    const target = variants.find(variant => variant.key === 'goalVp');
    const en = i18n.getFixedT('en');
    expect(localizeRoomVariant(map, 'catan', en).options[0]).toEqual({ value: 'CLASSIC', label: 'Classic' });
    expect(map.options[0]).toEqual({ value: 'CLASSIC', label: '经典' });
    const localized = localizeRoomVariant(target, 'catan', en);
    expect(localized.warn(5)).toBe(en('games:catan.roomSettings.goalVp.lowWarning'));
    expect(localized.warn(20)).toBe(en('games:catan.roomSettings.goalVp.highWarning'));
    expect(localized.warn(10)).toBeNull();
});

test('Room errors retain numeric parameters and translate at render time', () => {
    const fallback = 'room:actions.startFailed';
    const message = roomRequestFailure({ code: 'seats_required', params: { required: 4, count: 2 }, error: 'legacy' }, fallback);
    expect(renderRoomMessage(message, i18n.getFixedT('en'), 'en')).toBe('4 seats must be filled (currently 2 seated).');
    expect(renderRoomMessage(message, i18n.getFixedT('zh-TW'), 'zh-TW')).toBe('需要 4 人入座（目前 2 人）');
    expect(roomRequestFailure({ code: 'unknown', error: 'Legacy refusal' }, fallback)).toBe('Legacy refusal');
    expect(roomRequestFailure(undefined, fallback)).toEqual({ key: fallback });
});
