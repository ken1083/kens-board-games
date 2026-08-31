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
        if (!(index in harness.states)) harness.states[index] = initial;
        return [harness.states[index], value => {
            const nextValue = typeof value === 'function' ? value(harness.states[index]) : value;
            harness.stateUpdates.push([index, nextValue]);
            harness.states[index] = nextValue;
        }];
    },
}));
vi.mock('react-router', () => ({ useParams: () => ({ roomId: 'ABCD' }) }));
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

beforeEach(() => {
    harness.effectDeps = [];
    harness.gameState = { board, players, phase: 'PLACE_RUG', turnIndex: 0 };
    harness.pendingEffects = [];
    harness.states = [];
    harness.stateUpdates = [];
    vi.clearAllMocks();
});

test('opts the board-first shell into Marrakech theme and compact Intel', () => {
    const tree = renderBoard();

    expect(tree.props).toMatchObject({ theme: 'marrakech' });
    expect(tree.props.intelSlot).not.toBeNull();
    expect(tree.props.compactIntelSlot).toMatchObject({ type: 'player-intel', props: { compact: true } });
    expect(tree.props.boardSlot).toMatchObject({ type: 'grid-board' });
    expect(tree.props.actionSlot).toMatchObject({ type: 'player-action' });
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
