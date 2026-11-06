import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { p01Entries, formatP01 } from './p01.js';
import { P01Provider, useP01Copy } from './P01Provider.jsx';

describe('approved P01 copy', () => {
    it('contains all 32 reviewed entries in all three languages', () => {
        expect(p01Entries).toHaveLength(32);
        expect(new Set(p01Entries.map(entry => entry.key)).size).toBe(32);
        for (const [index, entry] of p01Entries.entries()) {
            expect(entry.id).toBe(String(index + 1).padStart(2, '0'));
            for (const [locale, field] of [['zh-CN', 'zhCN'], ['zh-TW', 'zhTW'], ['en', 'en']]) {
                expect(entry[field]).toBeTruthy();
                expect(formatP01(entry.key, locale)).toBe(entry[field]);
            }
        }
        expect(formatP01('platform:lobby.subtitle', 'zh-TW')).toBe("Ken's Board Games · 和朋友一起玩遊戲吧");
        expect(formatP01('platform:room.codeFormatValid', 'zh-CN')).toBe('✓ 房间号格式正确');
    });

    it('falls back to simplified Chinese for an unsupported locale', () => {
        const key = 'platform:room.nickname';
        expect(formatP01(key, 'fr')).toBe(formatP01(key, 'zh-CN'));
    });

    it('keeps room codes and missing parameters unchanged', () => {
        expect(formatP01('platform:room.copyCodeNamed', 'en', { roomCode: 'Ab$&<1>' })).toBe('Copy room code Ab$&<1>');
        expect(formatP01('platform:room.copyCodeNamed', 'en')).toBe('Copy room code {roomCode}');
    });

    it('renders context copy and escapes parameters as normal React text', () => {
        function Copy() { return createElement('span', null, useP01Copy()('platform:room.copyCodeNamed', { roomCode: '<script>' })); }
        expect(renderToStaticMarkup(createElement(P01Provider, { locale: 'en' }, createElement(Copy))))
            .toBe('<span>Copy room code &lt;script&gt;</span>');
    });
});
