import { beforeEach, expect, test, vi } from 'vitest';

const harness = vi.hoisted(() => ({
    effectDeps: [],
    effectIndex: 0,
    gameState: null,
    pendingEffects: [],
    stateIndex: 0,
    states: [],
    stateUpdates: [],
    socket: { emit: vi.fn() },
}));

vi.mock('react', async importOriginal => ({
    ...await importOriginal(),
    useEffect: (effect, deps) => {
        const index = harness.effectIndex++;
        const previous = harness.effectDeps[index];
        if (!previous || deps.some((value, depIndex) => !Object.is(value, previous[depIndex]))) {
            harness.pendingEffects.push(effect);
        }
        harness.effectDeps[index] = deps;
    },
    useState: initial => {
        const index = harness.stateIndex++;
        if (!(index in harness.states)) harness.states[index] = initial;
        return [harness.states[index], value => {
            const nextValue = typeof value === 'function' ? value(harness.states[index]) : value;
            harness.stateUpdates.push([index, nextValue]);
            harness.states[index] = nextValue;
        }];
    },
}));
vi.mock('react-router', () => ({ useParams: () => ({ roomId: 'ABCD' }) }));
vi.mock('../../../platform/web/src/core/contexts/LocaleContext.jsx', () => ({ useLocale: () => ({ locale: 'zh-CN' }) }));
vi.mock('../../../platform/web/src/i18n/useCopy.js', async () => {
    const { translate } = await import('../../../platform/web/src/i18n/runtime.js');
    return { useCopy: namespace => key => translate(key.includes(':') ? key : `${namespace}:${key}`, 'zh-CN') };
});
vi.mock('@services/socket', () => ({ socket: harness.socket }));
vi.mock('../../../platform/web/src/hooks/useIdentity', () => ({ useIdentity: () => 'A' }));
vi.mock('../../../platform/web/src/hooks/useGameState', () => ({
    useGameState: () => ({
        gameState: harness.gameState,
        errorMsg: '',
        chatLog: [],
        chatContainerRef: { current: null },
        sendChat: vi.fn(),
    }),
}));
vi.mock('../../../platform/web/src/components/game/GameLayout', () => ({ GameLayout: 'game-layout' }));
vi.mock('./components/PlayerIntel', () => ({ PlayerIntel: 'player-intel' }));
vi.mock('./components/GridBoard', () => ({ GridBoard: 'grid-board' }));
vi.mock('./components/PlayerAction', () => ({ PlayerAction: 'player-action' }));

import MarrakechBoard from './Board.jsx';
import { RankingModal } from './components/RankingModal.jsx';
import { RankingDialog } from '../../../platform/web/src/components/game/RankingDialog.jsx';

const board = Array.from({ length: 7 }, () => Array(7).fill(null));
const players = [{ id: 'A', name: 'Atlas' }, { id: 'B', name: 'Rook' }];

function renderBoard() {
    harness.effectIndex = 0;
    harness.pendingEffects = [];
    harness.stateIndex = 0;
    return MarrakechBoard({
        gameDef: { id: 'marrakech' },
        initialRoomData: { hostId: 'A' },
        initialGameState: harness.gameState,
        onBackToLobby: vi.fn(),
        onBackToRoom: vi.fn(),
    });
}

function flushEffects() {
    for (const effect of harness.pendingEffects) effect();
}

function findAll(element, predicate, found = []) {
    if (Array.isArray(element)) {
        for (const child of element) findAll(child, predicate, found);
        return found;
    }
    if (element == null || typeof element !== 'object') return found;
    if (predicate(element)) found.push(element);
    const children = element.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) findAll(child, predicate, found);
    return found;
}

function textContent(element) {
    return findAll(element, () => true).flatMap(node => {
        const children = Array.isArray(node.props?.children) ? node.props.children : [node.props?.children];
        return children.filter(child => typeof child === 'string' || typeof child === 'number');
    }).join('');
}

beforeEach(() => {
    harness.effectDeps = [];
    harness.gameState = { board, players, phase: 'PLACE_RUG', turnIndex: 0 };
    harness.pendingEffects = [];
    harness.states = [];
    harness.stateUpdates = [];
    vi.clearAllMocks();
    vi.unstubAllGlobals();
});

test('opts the board-first shell into Marrakech theme and compact Intel', () => {
    const tree = renderBoard();

    expect(tree.props).toMatchObject({ theme: 'marrakech' });
    expect(tree.props.intelSlot).not.toBeNull();
    expect(tree.props.compactIntelSlot).toMatchObject({ type: 'player-intel', props: { compact: true } });
    expect(tree.props.boardSlot).toMatchObject({ type: 'grid-board' });
    expect(tree.props.actionSlot).toMatchObject({ type: 'player-action' });
});

test.each([
    { turnIndex: 1 }, { players: [{ id: 'B' }, { id: 'C' }] },
    { winner: 'Atlas' }, { phase: 'GAME_OVER' },
    { players: [{ id: 'A', isBankrupt: true }, { id: 'B' }] },
])('keeps gameplay keys off, with only ranking navigation at game over: %j', state => {
    const document = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
    vi.stubGlobal('document', document);
    harness.gameState = { ...harness.gameState, ...state };
    renderBoard();
    flushEffects();
    expect(document.addEventListener).toHaveBeenCalledTimes(state.phase === 'GAME_OVER' ? 1 : 0);
});

test('cleans up the same gameplay callback and Escape clears only local previews', () => {
    const document = {
        body: {}, documentElement: {}, activeElement: null, querySelectorAll: () => [],
        addEventListener: vi.fn(), removeEventListener: vi.fn(),
    };
    const board = { ownerDocument: document };
    const actions = { contains: () => false, querySelector: () => null };
    document.querySelector = selector => selector.includes('data-board') ? board : actions;
    vi.stubGlobal('document', document);
    const tree = renderBoard();
    tree.props.actionSlot.props.setTempAssamDir(1);
    tree.props.actionSlot.props.setInGameSelection([{ r: 2, c: 3 }]);
    const cleanups = harness.pendingEffects.map(effect => effect()).filter(value => typeof value === 'function');
    expect(document.addEventListener).toHaveBeenCalledOnce();
    const callback = document.addEventListener.mock.calls[0][1];
    callback({ key: 'Escape', target: document.body, preventDefault: vi.fn() });
    expect(harness.states.slice(0, 2)).toEqual([null, null]);
    expect(harness.socket.emit).not.toHaveBeenCalled();
    cleanups.forEach(cleanup => cleanup());
    expect(document.removeEventListener).toHaveBeenCalledWith('keydown', callback);
});

test('clears rug selection when the authoritative phase changes', () => {
    let tree = renderBoard();
    flushEffects();
    tree.props.actionSlot.props.setInGameSelection([{ r: 2, c: 3 }]);
    harness.stateUpdates = [];

    harness.gameState = { board, players, phase: 'MOVE_ASSAM_TURN', turnIndex: 0 };
    renderBoard();
    flushEffects();

    expect(harness.stateUpdates).toEqual([[0, null], [1, null]]);
});

test('clears rug and direction selections when the authoritative turn changes', () => {
    let tree = renderBoard();
    flushEffects();
    tree.props.actionSlot.props.setInGameSelection([{ r: 2, c: 3 }]);
    tree.props.actionSlot.props.setTempAssamDir(1);
    harness.stateUpdates = [];

    harness.gameState = { board, players, phase: 'PLACE_RUG', turnIndex: 1 };
    renderBoard();
    flushEffects();

    expect(harness.stateUpdates).toEqual([[0, null], [1, null]]);
});

test('opens an authoritative Marrakech ranking dialog at game over', () => {
    harness.gameState = {
        board,
        players,
        phase: 'GAME_OVER',
        turnIndex: 0,
        winner: 'Atlas',
        finalScores: [
            { playerId: 'A', name: 'A very long Marrakech player name', color: '#ff3b30', rank: 1, dirhams: 5, rugCells: 2, points: 7, isWinner: true, isBankrupt: false },
            { playerId: 'B', name: 'Rook', color: '#007aff', rank: null, dirhams: 0, rugCells: 1, points: 0, isWinner: false, isBankrupt: true },
        ],
    };

    const tree = renderBoard();
    const rankingModal = findAll(tree, node => node.type === RankingModal)[0];
    const dialog = findAll(RankingModal(rankingModal.props), node => node.type === RankingDialog)[0];
    const description = findAll(dialog, node => node.props?.id === 'marrakech-ranking-description')[0];
    const closeButton = findAll(dialog, node => node.props?.['aria-label'] === '关闭排名')[0];
    const columnHeaders = findAll(dialog, node => node.type === 'th' && node.props?.scope === 'col');
    const playerName = findAll(dialog, node => node.props?.children === 'A very long Marrakech player name')[0];
    const winnerRow = findAll(dialog, node => node.props?.['data-winner'] === 'true')[0];
    const bankruptRow = findAll(dialog, node => node.props?.['data-bankrupt'] === 'true')[0];
    const rugHalves = findAll(winnerRow, node => node.props?.style?.backgroundImage);
    const winnerBadge = findAll(winnerRow, node => node.props?.children === '胜者')[0];
    const bankruptBadge = findAll(bankruptRow, node => node.props?.children === '破产')[0];
    const bankruptCells = findAll(bankruptRow, node => node.type === 'td');

    expect(dialog.props).toMatchObject({
        titleId: 'marrakech-ranking-title',
        descriptionId: 'marrakech-ranking-description',
        returnFocusSelector: '#marrakech-ranking-trigger',
    });
    expect(textContent(dialog)).toContain('终局排名');
    expect(findAll(description, node => node.type === 'p').map(textContent)).toEqual([
        '最终得分 = 迪拉姆 + 可见地毯格数。',
        '破产玩家得 0 分，不参与排名。',
    ]);
    expect(columnHeaders.map(textContent)).toEqual(['排名', '玩家', '总分', '迪拉姆', '地毯格']);
    expect(findAll(closeButton, node => node.type === 'svg')).toHaveLength(1);
    expect(playerName.props.className).toContain('overflow-x-auto');
    expect(playerName.props.className).toContain('whitespace-nowrap');
    expect(playerName.props.className).not.toContain('truncate');
    expect(rugHalves).toHaveLength(2);
    expect(textContent(dialog)).toContain('Rook');
    expect(textContent(dialog)).toContain('破产');
    for (const badgeClass of ['rounded-md', 'sm:px-2', 'sm:py-1', 'text-[10px]', 'text-white']) {
        expect(winnerBadge.props.className).toContain(badgeClass);
        expect(bankruptBadge.props.className).toContain(badgeClass);
    }
    expect(bankruptCells.map(textContent)).toEqual(['—', '0', '0', '1']);
    expect(findAll(dialog, node => node.props?.['data-winner'] === 'true')).toHaveLength(1);
});

test('the native ranking dialog close callback updates the board state', () => {
    harness.gameState = { board, players, phase: 'GAME_OVER', turnIndex: 0, winner: 'Atlas', finalScores: [] };
    const tree = renderBoard();
    const rankingModal = findAll(tree, node => node.type === RankingModal)[0];
    const dialog = RankingModal(rankingModal.props);
    dialog.props.onClose();
    expect(harness.stateUpdates).toContainEqual([2, false]);
});
