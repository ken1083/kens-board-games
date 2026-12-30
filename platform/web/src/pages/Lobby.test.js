import { existsSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GAME_REGISTRY } from '@shared/game-registry';

const harness = vi.hoisted(() => ({ ids: null }));
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }));
vi.mock('../core/contexts/RoomContext', () => ({ useRoom: () => ({ availableGameIds: harness.ids }) }));
vi.mock('../components/SettingsButton.jsx', () => ({ default: () => null }));
vi.mock('../components/DevPanel', () => ({ DevPanel: () => null }));
import Lobby from './Lobby.jsx';
import { LocaleProvider } from '../core/contexts/LocaleContext.jsx';
import viteConfig from '../../vite.config.js';

it('renders the reviewed lobby title and subtitle in the selected locale', () => {
    const markup = renderToStaticMarkup(createElement(LocaleProvider, { initialLocale: 'en' }, createElement(Lobby)));
    expect(markup).toContain('Game lobby');
    expect(markup).toContain('Play with your friends');
});

it('disables games until server availability arrives', () => {
    harness.ids = null;
    const markup = renderToStaticMarkup(createElement(Lobby));
    expect(markup.match(/disabled=""/g)).toHaveLength(GAME_REGISTRY.length);
    expect(markup).toContain('正在连接');
});

it('keeps rejected games visible as unavailable while healthy games remain selectable', () => {
    harness.ids = ['catan'];
    const markup = renderToStaticMarkup(createElement(Lobby));
    expect(markup.match(/disabled=""/g)).toHaveLength(GAME_REGISTRY.length - 1);
    expect(markup).toContain('暂不可用');
    expect(markup).toContain('Catan');
});

it('shows each English game name once and keeps English subtitles in Chinese', () => {
    harness.ids = ['catan'];
    for (const locale of ['en', 'zh-CN', 'zh-TW']) {
        const markup = renderToStaticMarkup(createElement(LocaleProvider, { initialLocale: locale }, createElement(Lobby)));
        expect(markup.match(/>For Sale</g)).toHaveLength(1);
        expect(markup).toContain(locale === 'en' ? 'An auction strategy game for 3–6 players' : locale === 'zh-TW' ? '地產達人' : '地产达人');
        expect(markup).toContain(locale === 'en' ? '>Unavailable<' : locale === 'zh-TW' ? '暫時無法使用' : '暂不可用');
    }
});

it('shows the disclaimer and links to license files that ship with the build', () => {
    for (const [locale, text] of [['en', 'unofficial, non-commercial'], ['zh-CN', '非官方、非商业'], ['zh-TW', '非官方、非商業']]) {
        const markup = renderToStaticMarkup(createElement(LocaleProvider, { initialLocale: locale }, createElement(Lobby)));
        expect(markup).toContain(text);
        expect([...markup.matchAll(/href="(\/licenses\/[^"]+)"/g)].map(match => match[1]))
            .toEqual(['/licenses/image-credits.txt', `/${viteConfig.build.license.fileName}`]);
    }
    expect(existsSync(new URL('../../public/licenses/image-credits.txt', import.meta.url))).toBe(true);
});
