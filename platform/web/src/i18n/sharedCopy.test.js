import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { LocaleProvider } from '../core/contexts/LocaleContext.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import Dialog from '../components/Dialog.jsx';
import { GameTopNav } from '../components/game/GameTopNav.jsx';
import { RoomPanel } from '../components/game/RoomPanel.jsx';

const theme = vi.hoisted(() => ({ value: 'dark' }));
vi.mock('../core/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: theme.value, toggle: vi.fn() }) }));
vi.mock('../core/contexts/DialogContext', () => ({ useDialog: () => ({ confirm: vi.fn(), showToast: vi.fn() }) }));

const render = (Component, props, locale = 'en') => renderToStaticMarkup(createElement(LocaleProvider, { initialLocale: locale }, createElement(Component, props)));

it('uses the same explicit theme destination for hover and screen readers', () => {
    for (const [value, destination] of [['dark', 'light'], ['light', 'dark']]) {
        theme.value = value;
        const markup = render(ThemeToggle);
        expect(markup).toContain(`title="Switch to ${destination} mode"`);
        expect(markup).toContain(`aria-label="Switch to ${destination} mode"`);
    }
});

it('renders reviewed common dialog actions', () => {
    const markup = render(Dialog, { confirmState: { message: 'unchanged message' } }, 'zh-TW');
    expect(markup).toContain('確定');
    expect(markup).toContain('取消');
    expect(markup).toContain('unchanged message');
});

it('renders game navigation title, aria and copy parameters in English', () => {
    const markup = render(GameTopNav, { roomId: 'ABCD', roomSettings: 'unreviewed settings', keyBindings: 'keys' });
    expect(markup).toContain('aria-label="More actions"');
    expect(markup).toContain('title="Copy room code"');
    expect(markup).toContain('aria-label="Copy room code ABCD"');
    expect(markup).toContain('Room settings');
    expect(markup).toContain('Keyboard shortcuts');
    expect(markup).toContain('Back to lobby');
});

it('renders independent member roles and identity without translating names or code', () => {
    const markup = render(RoomPanel, { roomId: 'ABCD', viewerId: 'ken', members: [{ id: 'ken', name: '<Ken>', role: 'spectator', online: true }] }, 'zh-TW');
    expect(markup).toContain('房間成員');
    expect(markup).toContain('觀戰者');
    expect(markup).toContain('&lt;Ken&gt;');
    expect(markup).toContain('aria-label="複製房間代碼 ABCD"');
});
