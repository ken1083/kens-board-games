import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { ThemeProvider } from '../../core/contexts/ThemeContext.jsx';
import { GameTopNav } from './GameTopNav.jsx';
import { getEnabledGames } from '@shared/game-registry';

vi.mock('@core/contexts/DialogContext', () => ({ useDialog: () => ({ confirm: vi.fn() }) }));

test('every game exposes settings in More and removes inline theme toggles', () => {
    for (const gameDef of getEnabledGames()) {
        const html = renderToStaticMarkup(createElement(ThemeProvider, null,
            createElement(GameTopNav, { gameDef, roomId: 'TEST', roomSettings: 'Room settings' })));
        expect(html).toContain('data-open-settings=""');
        expect(html).toContain('>设置</span>');
        expect(html).toContain('房间设置');
        expect(html).not.toContain('切换到深色模式');
        expect(html).not.toContain('切换到浅色模式');
    }
});
