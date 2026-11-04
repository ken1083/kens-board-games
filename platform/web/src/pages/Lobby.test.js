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
import { P01Provider } from '../i18n/P01Provider.jsx';

it('renders the reviewed lobby title and subtitle in the selected locale', () => {
    const markup = renderToStaticMarkup(createElement(P01Provider, { locale: 'en' }, createElement(Lobby)));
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
