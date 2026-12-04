import { beforeEach, expect, test, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import Game from './Game.jsx';

const harness = vi.hoisted(() => ({
    ids: ['battle-line'],
    location: { state: { gameState: { turn: 'alice' }, room: { id: 'AB01' } } },
    navigate: vi.fn(),
    memo: [],
    memoIndex: 0,
}));
vi.mock('react', async original => ({
    ...await original(), useEffect: vi.fn(),
    useCallback: callback => {
        const index = harness.memoIndex++;
        return harness.memo[index] ??= callback;
    },
}));
vi.mock('react-router', () => ({
    useParams: () => ({ gameId: 'battle-line', roomId: 'AB01' }),
    useLocation: () => harness.location,
    useNavigate: () => harness.navigate,
}));
vi.mock('@shared/game-registry', () => ({ getEnabledGames: () => [{ id: 'battle-line' }] }));
vi.mock('../core/contexts/RoomContext', () => ({ useRoom: () => ({ availableGameIds: harness.ids }) }));
vi.mock('../core/services/socket', () => ({ setPreviewMode: vi.fn() }));
vi.mock('../i18n/useCopy.js', async () => {
    const { translate } = await import('../i18n/runtime.js');
    return { useCopy: namespace => (key, options) => translate(key.includes(':') ? key : (namespace ?? 'common') + ':' + key, 'zh-CN', options) };
});
vi.mock('../lib/lazyGameComponent', () => ({ getLazyGameComponent: () => 'test-board' }));
vi.mock('../components/GameMount', () => ({
    default: () => createElement('div', { 'data-testid': 'mounted-board' }, '棋盘'),
}));

beforeEach(() => {
    harness.ids = ['battle-line'];
    harness.location = { state: { gameState: { turn: 'alice' }, room: { id: 'AB01' } } };
    harness.memo = [];
    vi.clearAllMocks();
});

function renderGame() {
    harness.memoIndex = 0;
    return Game();
}

test('withholds the cached board when the server rejects its engine', () => {
    harness.ids = [];
    const markup = renderToStaticMarkup(renderGame());
    expect(markup).not.toContain('mounted-board');
    expect(markup).toContain('游戏暂不可用');
    expect(markup).toContain('请返回大厅选择其他游戏。');
    expect(markup).toContain('返回大厅');
});

test('replaces an open board when availability changes from pending to unavailable', () => {
    harness.ids = null;
    expect(renderToStaticMarkup(renderGame())).toContain('mounted-board');
    harness.ids = [];
    expect(renderToStaticMarkup(renderGame())).not.toContain('mounted-board');
});

test('still mounts healthy games and frozen previews', () => {
    expect(renderToStaticMarkup(renderGame())).toContain('mounted-board');
    harness.ids = [];
    harness.location.state.preview = true;
    expect(renderToStaticMarkup(renderGame())).toContain('mounted-board');
});

test('keeps navigation callbacks stable across room-provider updates', () => {
    const first = renderGame();
    const next = renderGame();
    expect(next.props.onBackToLobby).toBe(first.props.onBackToLobby);
    expect(next.props.onBackToRoom).toBe(first.props.onBackToRoom);
});
