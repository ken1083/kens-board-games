import { beforeEach, expect, test, vi } from 'vitest';

const harness = vi.hoisted(() => ({
    effectDeps: [],
    effectIndex: 0,
    gameState: null,
    pendingEffects: [],
    stateIndex: 0,
    states: [],
    socket: { emit: vi.fn() },
}));

vi.mock('react', () => ({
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
        if (!(index in harness.states)) {
            harness.states[index] = typeof initial === 'function' ? initial() : initial;
        }
        return [harness.states[index], value => {
            harness.states[index] = typeof value === 'function'
                ? value(harness.states[index])
                : value;
        }];
    },
}));
vi.mock('react-router', () => ({ useParams: () => ({ roomId: 'ABCD' }) }));
vi.mock('../../../platform/web/src/i18n/useCopy.js', () => ({ useCopy: () => key => key }));
vi.mock('../../../platform/web/src/core/contexts/LocaleContext.jsx', () => ({ useLocale: () => ({ locale: 'zh-CN' }) }));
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
vi.mock('../../../platform/web/src/components/game/GameLayout', () => ({
    GameLayout: 'game-layout',
}));
vi.mock('../../../platform/web/src/components/game/GameLoadFeedback', () => ({ GameLoading: 'game-loading' }));
vi.mock('./components/PlayerIntel', () => ({ PlayerIntel: 'player-intel' }));
vi.mock('./components/GridBoard', () => ({ GridBoard: 'grid-board' }));
vi.mock('./components/PlayerAction', () => ({ PlayerAction: 'player-action' }));

import TreasureHuntBoard from './Board.jsx';
import { GameLoading } from '../../../platform/web/src/components/game/GameLoadFeedback';

const board = Array.from({ length: 11 }, () => Array(11).fill(''));
const players = [
    { id: 'A', name: 'Atlas', currentPos: { r: 5, c: 5 } },
    { id: 'B', name: 'Rook', currentPos: { r: 7, c: 7 } },
];

function renderBoard() {
    harness.effectIndex = 0;
    harness.pendingEffects = [];
    harness.stateIndex = 0;
    return TreasureHuntBoard({
        gameDef: { id: 'treasure-hunt' },
        initialRoomData: { hostId: 'A' },
        initialGameState: harness.gameState,
        onBackToLobby: vi.fn(),
        onBackToRoom: vi.fn(),
    });
}

function flushEffects() {
    for (const effect of harness.pendingEffects) effect();
}

function selectCell(tree) {
    const gridBoard = tree.props.boardSlot.props.children.find(child => child?.props?.onCellClick);
    gridBoard.props.onCellClick(4, 4);
}

beforeEach(() => {
    harness.effectDeps = [];
    harness.gameState = { board, players, phase: 'MOVE', turnIndex: 0 };
    harness.pendingEffects = [];
    harness.states = [];
    vi.clearAllMocks();
});

test('clears a pending selection when the authoritative turn changes', () => {
    let tree = renderBoard();
    flushEffects();
    tree = renderBoard();
    selectCell(tree);
    expect(renderBoard().props.actionSlot.props.inGameSelection).toEqual({ r: 4, c: 4 });

    harness.gameState = { board, players, phase: 'MOVE', turnIndex: 1 };
    renderBoard();
    flushEffects();

    expect(renderBoard().props.actionSlot.props.inGameSelection).toBeNull();
});

test('loading and incomplete board data render feedback before the play surface mounts', () => {
    harness.gameState = null;
    const loading = renderBoard();
    expect(loading.type).toBe(GameLoading);

    harness.gameState = { players };
    const invalid = renderBoard();
    const [, reason, back] = invalid.props.children.props.children;
    expect(reason.props.role).toBe('alert');
    expect(reason.props.children).toBe('board.invalidState');
    expect(back.props.children).toBe('common:navigation.backToLobby');
});

test('clears a pending selection when restart replaces the authoritative phase', () => {
    let tree = renderBoard();
    flushEffects();
    tree = renderBoard();
    selectCell(tree);
    expect(renderBoard().props.actionSlot.props.inGameSelection).toEqual({ r: 4, c: 4 });

    harness.gameState = { board, players, phase: 'SETUP_POSITIONS', turnIndex: 0 };
    renderBoard();
    flushEffects();

    expect(renderBoard().props.actionSlot.props.inGameSelection).toBeNull();
});

test('does not wire an obsolete cancel callback into the play action', () => {
    const tree = renderBoard();

    expect(tree.props.actionSlot.props).not.toHaveProperty('onCancelInGameAction');
});

test.each([
    { phase: 'SETUP_POSITIONS', playerConfigCount: { A: 2 } },
    { phase: 'PLACE_X', turnIndex: 1 },
    { phase: 'MOVE', players: [{ id: 'B' }, { id: 'C' }] },
    { phase: 'MOVE', winner: 'Atlas' },
])('keeps gameplay keys off, with only ranking navigation after a winner: %j', state => {
    const document = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
    vi.stubGlobal('document', document);
    try {
        harness.gameState = { ...harness.gameState, ...state };
        renderBoard();
        flushEffects();
        expect(document.addEventListener).toHaveBeenCalledTimes(state.winner ? 1 : 0);
    } finally {
        vi.unstubAllGlobals();
    }
});

test.each(['SETUP_POSITIONS', 'PLACE_X', 'MOVE'])('removes the same keyboard callback registered for %s', phase => {
    const document = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
    vi.stubGlobal('document', document);
    try {
        harness.gameState.phase = phase;
        renderBoard();
        const cleanups = harness.pendingEffects.map(effect => effect()).filter(value => typeof value === 'function');
        expect(document.addEventListener).toHaveBeenCalledOnce();
        const callback = document.addEventListener.mock.calls[0][1];
        cleanups.forEach(cleanup => cleanup());
        expect(document.removeEventListener).toHaveBeenCalledWith('keydown', callback);
    } finally {
        vi.unstubAllGlobals();
    }
});
