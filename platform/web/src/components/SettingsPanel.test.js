import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { LocaleProvider } from '../core/contexts/LocaleContext.jsx';
import SettingsButton from './SettingsButton.jsx';
import SettingsPanel from './SettingsPanel.jsx';

vi.mock('../core/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark', setTheme: vi.fn() }) }));

const render = (locale, component) => renderToStaticMarkup(createElement(LocaleProvider, { initialLocale: locale }, component));

it('renders theme first as an icon switch, then language as a labelled dropdown', () => {
    const markup = render('en', createElement(SettingsPanel, { onClose: vi.fn(), fixedGameTheme: true }));
    expect(markup).toContain('<dialog');
    expect(markup).toContain('aria-modal="true"');
    expect(markup).toContain('Theme');
    expect(markup).toContain('繁體中文');
    expect(markup).not.toContain('（台灣）');
    expect(markup).toContain('role="switch"');
    expect(markup).toContain('aria-checked="true"');
    expect(markup).toContain('data-theme-icon="sun"');
    expect(markup).toContain('data-theme-icon="moon"');
    expect(markup).toContain('This game uses a fixed appearance.');
    expect(markup).not.toContain('type="radio"');
    expect(markup).toContain('<select');
    expect(markup.match(/<option /g)).toHaveLength(3);
    expect(markup).toMatch(/<option\b[^>]*value="en"[^>]*selected=""/);
    expect(markup.indexOf('data-setting-row="theme"')).toBeLessThan(markup.indexOf('data-setting-row="language"'));
});

it('renders a localized settings trigger', () => {
    const markup = render('zh-TW', createElement(SettingsButton));
    expect(markup).toContain('aria-label="設定"');
    expect(markup).toContain('title="設定（S）"');
    expect(markup).toContain('aria-keyshortcuts="S"');
});
