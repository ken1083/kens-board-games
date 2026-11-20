import { readFileSync } from 'node:fs';
import { beforeEach, expect, test, vi } from 'vitest';

const harness = vi.hoisted(() => ({ socket: { emit: vi.fn() } }));
vi.mock('@services/socket', () => ({ socket: harness.socket }));
vi.mock('@utils/utils', () => ({ cn: (...classes) => classes.filter(Boolean).join(' ') }));

import { PlayerIntel as renderIntel } from './components/PlayerIntel.jsx';
import { GridBoard } from './components/GridBoard.jsx';
import renderCell, { isCellSelectable } from './Cell.jsx';
import { PlayerAction as renderAction } from './components/PlayerAction.jsx';
import { THEME } from './theme';
import { socket } from '@services/socket';
import { CLIENT_EVENTS } from '@shared/events';
import { rankPlayers, stepsToTreasure } from './components/WinnerLeaderboard.jsx';
import engine from '../backend/engine.js';
import { translate } from '../../../platform/web/src/i18n/runtime.js';

const treasureCopy = locale => (key, options) => translate(`treasure-hunt:${key}`, locale, options);
const Cell = props => renderCell({ t: treasureCopy('zh-CN'), locale: 'zh-CN', ...props });
const PlayerAction = props => renderAction({ t: treasureCopy('zh-CN'), ...props });
const PlayerIntel = props => renderIntel({ t: treasureCopy('zh-CN'), ...props });

function findAll(element, predicate, found = []) {
    if (element == null || typeof element !== 'object') return found;
    if (predicate(element)) found.push(element);
    const children = element.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) {
        findAll(child, predicate, found);
    }
    return found;
}

function textContent(element) {
    if (element == null || typeof element === 'boolean') return '';
    if (typeof element === 'string' || typeof element === 'number') return String(element);
    return findAll(element, () => true).map(node => {
        const children = node.props?.children;
        return (Array.isArray(children) ? children : [children])
            .filter(child => typeof child === 'string' || typeof child === 'number')
            .join('');
    }).join('');
}

function directText(element) {
    const children = Array.isArray(element?.props?.children)
        ? element.props.children
        : [element?.props?.children];
    return children
        .filter(child => typeof child === 'string' || typeof child === 'number')
        .join('');
}

beforeEach(() => vi.clearAllMocks());

test.each(['A', 'B', 'spectator'])('setup phase stays separate from cell permissions for %s', playerId => {
    const tree = GridBoard({
        gameState: {
            phase: 'SETUP_POSITIONS', board: [['A']],
            players: [{ id: 'A' }, { id: 'B' }], playerConfigCount: { A: 2, B: 0 },
        },
        playerId, isSetupPhase: true, isMyTurn: false,
    });
    const cells = tree.props.children.props.children.flat();
    expect(cells).toHaveLength(1);
    expect(cells[0].props.isSetupPhase).toBe(true);
    expect(cells[0].props.canSelect).toBe(playerId === 'B');
});

test('read-only setup letter cells cannot be selected', () => {
    const tree = Cell({
        r: 1, c: 1, value: 'A', gameState: { players: [] },
        isSetupPhase: true, canSelect: false,
    });
    expect(tree.props.disabled).toBe(true);
    expect(tree.props.onClick).toBeUndefined();
});

test('completed setup keeps the confirmed next-player start visible in the waiting instruction', () => {
    const tree = PlayerAction({
        gameState: {
            phase: 'SETUP_POSITIONS',
            players: [{ id: 'A', name: 'Atlas' }, { id: 'B', name: 'Rook', startName: 'G' }],
            playerConfigCount: { A: 2, B: 0 },
        },
        playerId: 'A',
        isSetupPhase: true,
        isMyTurn: false,
    });
    expect(textContent(tree)).toContain('已为 Rook 确认出发点 G');
    expect(textContent(tree)).toContain('等待其他玩家完成准备');
    expect(findAll(tree, node => node.type === 'button')).toHaveLength(0);
});

test.each(['SETUP_POSITIONS', 'PLACE_X', 'MOVE', 'GAME_OVER'])('spectators get only an explicit status in the %s action area', phase => {
    const tree = PlayerAction({
        gameState: {
            phase,
            players: [{ id: 'A', name: 'Atlas' }, { id: 'B', name: 'Rook' }],
            winner: phase === 'GAME_OVER' ? 'Atlas' : null,
        },
        playerId: 'spectator',
        isSetupPhase: phase === 'SETUP_POSITIONS',
        isMyTurn: false,
        currentPlayer: { id: 'A', name: 'Atlas' },
    });
    expect(textContent(tree)).toBe('你正在观战。');
    expect(findAll(tree, node => node.props?.role === 'status')).toHaveLength(1);
    expect(findAll(tree, node => node.type === 'button')).toHaveLength(0);
});

test('compact setup intel shows every player progress without repeating the board instruction', () => {
    const tree = PlayerIntel({
        gameState: {
            players: [
                { id: 'A', name: 'Atlas', color: '#2563eb' },
                { id: 'B', name: 'Rook', color: '#dc2626' },
            ],
            playerConfigCount: { A: 2, B: 1 },
        },
        playerId: 'A',
        isSetupPhase: true,
        initialRoomData: { hostId: 'A' },
        compact: true,
    });

    const text = textContent(tree);
    expect(text).toContain('Atlas');
    expect(text).toContain('Rook');
    expect(text).toContain('2/2');
    expect(text).toContain('1/2');
    expect(text).not.toContain('请点击字母格');
});

test('compact play intel keeps redacted targets hidden and coordinates unchanged', () => {
    const tree = PlayerIntel({
        gameState: {
            turnIndex: 1,
            players: [
                { id: 'A', name: 'Atlas', color: '#2563eb', startName: 'F', currentPos: { r: 2, c: 4 }, targetName: '???' },
                { id: 'B', name: 'Rook', color: '#dc2626', startName: 'C', currentPos: { r: 6, c: 7 }, targetName: 'A' },
            ],
        },
        playerId: 'A',
        isSetupPhase: false,
        initialRoomData: { hostId: 'A' },
        compact: true,
    });

    const text = textContent(tree);
    expect(text).toContain('[2,4]');
    expect(text).toContain('[6,7]');
    expect(text).toContain('藏宝点：?');
});

test('compact three-player intel keeps every maximum-length player name on one scrollable line', () => {
    const names = ['ABCDEFGHIJKLMNO', 'PQRSTUVWXYZABCD', '123456789012345'];
    const tree = PlayerIntel({
        gameState: {
            turnIndex: 0,
            players: names.map((name, index) => ({
                id: String(index),
                name,
                color: '#2563eb',
                currentPos: { r: index + 1, c: index + 1 },
            })),
        },
        playerId: '0',
        isSetupPhase: false,
        compact: true,
    });

    const nameNodes = findAll(tree, node => node.type === 'strong');
    expect(nameNodes.map(node => node.props.children)).toEqual(names);
    for (const node of nameNodes) {
        expect(node.props.className).toContain('th-player-name');
        expect(node.props.className).not.toContain('break-all');
        expect(node.props.className).not.toContain('truncate');
    }
});

test('compact Intel uses a clean parent and a 2x2 setup details grid', () => {
    const tree = PlayerIntel({
        gameState: {
            players: [{ id: 'A', name: 'Atlas', color: '#2563eb', startName: 'F', targetName: 'H', currentPos: { r: 2, c: 4 } }],
            playerConfigCount: { A: 1 },
        },
        playerId: 'A',
        isSetupPhase: true,
        compact: true,
    });

    expect(tree.props.className).toContain('th-player-intel');
    expect(tree.props.className).not.toContain('bg-');
    expect(tree.props.className).not.toContain('border');
    const ring = findAll(tree, node => node.props?.className?.includes('th-player-ring'))[0];
    expect(ring.props.className).toContain('text-[#5D4037]');
    expect(ring.props.style.borderColor).toBe('#2563eb');
    expect(ring.props.style.backgroundColor).toBe('#2563eb22');
    const details = findAll(tree, node => node.props?.className?.includes('th-player-details'))[0];
    expect(details.props.className).toContain('justify-center');
    expect(details.props.className).toContain('text-center');
    expect(textContent(details)).toContain('准备：1/2');
});

test('compact Intel anchors the localized self badge to the ring', () => {
    const tree = PlayerIntel({
        gameState: { players: [{ id: 'A', name: 'Atlas', color: '#2563eb' }], playerConfigCount: { A: 0 } },
        playerId: 'A',
        initialRoomData: { hostId: 'A' },
        isSetupPhase: true,
        compact: true,
    });

    const ring = findAll(tree, node => node.props?.className?.includes('th-player-ring'))[0];
    const you = findAll(ring, node => node.props?.className?.includes('th-ring-badge-you'))[0];
    expect(you.props.className).toContain('-top-1');
    expect(you.props.className).toContain('left-0');
    expect(you.props.className).toContain('-translate-x-1/2');
    expect(you.props.className).not.toContain('-bottom-1');
    expect(textContent(ring)).toContain('你');
    expect(textContent(ring)).not.toContain('HOST');
});

test('compact game Intel uses a split destination row and full-width current row', () => {
    const tree = PlayerIntel({
        gameState: {
            players: [{ id: 'A', name: 'Atlas', color: '#2563eb', startName: 'F', currentPos: { r: 2, c: 4 }, targetName: 'H' }],
            turnIndex: 0,
        },
        playerId: 'A',
        isSetupPhase: false,
        compact: true,
    });

    const details = findAll(tree, node => node.props?.className?.includes('th-player-details'))[0];
    const spans = findAll(details, node => node.type === 'span');
    expect(spans[0].props.className).toContain('justify-self-start');
    expect(spans[1].props.className).toContain('justify-self-end');
    expect(spans[2].props.className).toContain('col-span-2');
    expect(spans[2].props.className).toContain('justify-self-start');
    expect(textContent(details)).toContain('起点：F');
    expect(textContent(details)).toContain('藏宝点：H');
    expect(textContent(details)).toContain('当前：[2,4]');
});

test('compact Intel keeps the card-free shape and uses a single-character hidden target', () => {
    const tree = PlayerIntel({
        gameState: {
            players: [{ id: 'A', name: 'Atlas', color: '#2563eb', startName: 'F', currentPos: { r: 2, c: 4 }, targetName: '???' }],
            turnIndex: 0,
        },
        playerId: 'A',
        isSetupPhase: false,
        compact: true,
    });

    const player = findAll(tree, node => node.props?.className?.includes('th-intel-player'))[0];
    expect(player.props.className).not.toContain('border');
    expect(player.props.className).not.toContain('bg-');
    expect(textContent(tree)).toContain('藏宝点：?');
    expect(textContent(tree)).not.toContain('藏宝点：???');
});

test('full setup intel keeps every maximum-length player name on one scrollable line', () => {
    const names = ['ABCDEFGHIJKLMNO', 'PQRSTUVWXYZABCD', '123456789012345'];
    const tree = PlayerIntel({
        gameState: {
            players: names.map((name, index) => ({ id: String(index), name })),
            playerConfigCount: { 0: 2, 1: 1, 2: 0 },
        },
        playerId: '0',
        isSetupPhase: true,
    });

    const nameNodes = findAll(tree, node => node.type === 'span' && names.includes(node.props.children));
    expect(nameNodes).toHaveLength(names.length);
    for (const node of nameNodes) {
        expect(node.props.className).toContain('th-player-name');
        expect(node.props.className).not.toContain('break-all');
        expect(node.props.className).not.toContain('truncate');
    }
});

test('full play intel keeps every maximum-length player name on one scrollable line', () => {
    const names = ['ABCDEFGHIJKLMNO', 'PQRSTUVWXYZABCD', '123456789012345'];
    const tree = PlayerIntel({
        gameState: {
            turnIndex: 0,
            players: names.map((name, index) => ({
                id: String(index),
                name,
                color: '#2563eb',
                currentPos: { r: index + 1, c: index + 1 },
            })),
        },
        playerId: '0',
        isSetupPhase: false,
    });

    const nameNodes = findAll(tree, node => node.type === 'span' && names.includes(node.props.children));
    expect(nameNodes).toHaveLength(names.length);
    for (const node of nameNodes) {
        expect(node.props.className).toContain('th-player-name');
        expect(node.props.className).not.toContain('break-all');
        expect(node.props.className).not.toContain('truncate');
    }
});

test('full desktop play intel gives current position the full row', () => {
    const tree = PlayerIntel({
        gameState: {
            turnIndex: 0,
            players: [{ id: 'A', name: 'Atlas', startName: 'F', targetName: 'H', currentPos: { r: 2, c: 4 } }],
        },
        playerId: 'A',
        isSetupPhase: false,
    });

    const currentRow = findAll(tree, node => node.props?.className?.includes('text-orange-600 pt-1 pb-1'))[0];
    expect(currentRow.props.className).toContain('col-span-2');
    expect(currentRow.props.className).toContain('justify-start');
});

test('MOVE enables only unblocked cells in the current eight-cell neighborhood', () => {
    const gameState = {
        phase: 'MOVE',
        turnIndex: 0,
        players: [{ id: 'A', currentPos: { r: 5, c: 5 } }],
    };
    const props = { gameState, isSetupPhase: false, isMyTurn: true, isGameOver: false };

    expect(isCellSelectable({ ...props, r: 4, c: 4, value: '' })).toBe(true);
    expect(isCellSelectable({ ...props, r: 4, c: 5, value: 'X' })).toBe(false);
    expect(isCellSelectable({ ...props, r: 3, c: 5, value: '' })).toBe(false);
});

test('PLACE_X enables only empty cells without an occupant', () => {
    const gameState = {
        phase: 'PLACE_X',
        turnIndex: 0,
        players: [
            { id: 'A', currentPos: { r: 5, c: 5 } },
            { id: 'B', currentPos: { r: 4, c: 4 } },
        ],
    };
    const props = { gameState, isSetupPhase: false, isMyTurn: true, isGameOver: false };

    expect(isCellSelectable({ ...props, r: 3, c: 3, value: '' })).toBe(true);
    expect(isCellSelectable({ ...props, r: 4, c: 4, value: '' })).toBe(false);
    expect(isCellSelectable({ ...props, r: 3, c: 4, value: 'A' })).toBe(false);
});

test('an interactive board cell is a button and emits its unchanged coordinates', () => {
    const onClick = vi.fn();
    const tree = Cell({
        r: 4,
        c: 4,
        value: '',
        gameState: { phase: 'PLACE_X', turnIndex: 0, players: [{ id: 'A', currentPos: { r: 5, c: 5 } }] },
        isSetupPhase: false,
        isMyTurn: true,
        isGameOver: false,
        onClick,
    });

    expect(tree.type).toBe('button');
    expect(tree.props.disabled).toBe(false);
    tree.props.onClick();
    expect(onClick).toHaveBeenCalledWith(4, 4);
});

test('a letter cell accessible name includes its unchanged coordinate and visible letter', () => {
    const tree = Cell({
        r: 1,
        c: 3,
        value: 'C',
        gameState: { phase: 'SETUP_POSITIONS', players: [] },
        isSetupPhase: true,
        isMyTurn: false,
        isGameOver: false,
    });

    expect(tree.props['aria-label']).toContain('[1,3]');
    expect(tree.props['aria-label']).toContain('字母 C');
});

test('letter cells scale their font from the board size at every viewport', () => {
    const tree = Cell({
        r: 1,
        c: 3,
        value: 'C',
        gameState: { phase: 'SETUP_POSITIONS', players: [] },
        isSetupPhase: true,
        isMyTurn: false,
        isGameOver: false,
    });
    const labelTree = Cell({ r: 0, c: 1, value: '' });
    const css = readFileSync(new URL('../../../platform/web/src/components/game/chromeTheme.css', import.meta.url), 'utf8');

    expect(tree.props.className).toContain('th-cell');
    expect(tree.props.className).not.toContain('sm:text-2xl');
    expect(labelTree.props.className).toContain('th-label');
    expect(labelTree.props.className).not.toContain('sm:text-base');
    expect(css).toMatch(/\[data-chrome="treasure-hunt"\] \.th-cell \{[^}]*container-type: inline-size;/);
    expect(css).toMatch(/\[data-chrome="treasure-hunt"\]\s+\.th-cell\s*>\s*span\s*\{/);
    expect(css).toContain('font-size: clamp(0.625rem, 75cqw, 1.5rem);');
    expect(css).toContain('@media (max-height: 600px) {');
    expect(css).toContain('font-size: clamp(0.1875rem, 75cqw, 1.25rem);');
    expect(css).toMatch(/\[data-chrome="treasure-hunt"\]\s+\.th-label\s*>\s*span\s*\{/);
    expect(css).toContain('font-size: clamp(0.1875rem, 75cqw, 1rem);');
    expect(css).toContain('width: min(100%, calc(100dvh - 10.5rem));');
    expect(css).toContain('width: min(100%, calc(100dvh - 7rem));');
});

test('a cell accessible name includes visible occupants and visible treasure', () => {
    const tree = Cell({
        r: 4,
        c: 4,
        value: '',
        gameState: {
            phase: 'MOVE',
            turnIndex: 0,
            players: [
                { id: 'A', name: 'Atlas', currentPos: { r: 4, c: 4 } },
                { id: 'B', name: 'Rook', currentPos: { r: 4, c: 4 }, targetPos: { r: 4, c: 4 } },
            ],
        },
        isSetupPhase: false,
        isMyTurn: true,
        isGameOver: false,
        visibleTargetId: 'B',
    });

    expect(tree.props['aria-label']).toContain('玩家 Atlas 和 Rook');
    expect(tree.props['aria-label']).toContain('Rook 的藏宝点');
});

test.each([
    ['zh-CN', '棋盘格 [4,4]，已选中'],
    ['zh-TW', '棋盤格 [4,4]，已選取'],
])('a selected interactive cell preserves its coordinates and names the selection in %s', (locale, accessibleName) => {
    const tree = Cell({
        t: treasureCopy(locale),
        locale,
        r: 4,
        c: 4,
        value: '',
        gameState: { phase: 'PLACE_X', turnIndex: 0, players: [] },
        isSetupPhase: false,
        isMyTurn: true,
        isGameOver: false,
        myTempSelection: { r: 4, c: 4 },
    });

    expect(tree.props['aria-pressed']).toBe(true);
    expect(tree.props['data-r']).toBe(4);
    expect(tree.props['data-c']).toBe(4);
    expect(tree.props['aria-label']).toBe(accessibleName);
});

test('a redacted empty cell accessible name does not infer hidden opponent treasure', () => {
    const tree = Cell({
        r: 3,
        c: 3,
        value: '',
        gameState: {
            phase: 'PLACE_X',
            turnIndex: 0,
            players: [
                { id: 'A', name: 'Atlas', targetPos: null },
                { id: 'B', name: 'Rook', targetName: 'H', targetPos: { r: 3, c: 3 } },
            ],
        },
        isSetupPhase: false,
        isMyTurn: true,
        isGameOver: false,
        visibleTargetId: 'A',
    });

    expect(tree.props['aria-label']).toBe('棋盘格 [3,3]');
    expect(tree.props['aria-label']).not.toContain('Rook');
    expect(tree.props['aria-label']).not.toContain('H');
    expect(tree.props['aria-label']).not.toContain('藏宝点');
});

test('setup temporary selection uses the deep brown treatment without a gold ring', () => {
    const tree = Cell({
        r: 1,
        c: 3,
        value: 'C',
        gameState: { phase: 'SETUP_POSITIONS', players: [] },
        isSetupPhase: true,
        isMyTurn: false,
        isGameOver: false,
        myTempSelection: { r: 1, c: 3 },
    });

    expect(tree.props.className).toContain('border-[#5D4037]');
    expect(tree.props.className).not.toContain('ring-[#e8c070]');
    expect(tree.props.className).not.toContain('hover:border-[#8f6b43]');
    expect(tree.props.className).not.toContain('hover:shadow-[inset_0_0_0_1px_#8f6b43]');
});

test('setup target preview shows the configured player dot before the game starts', () => {
    const tree = Cell({
        r: 1,
        c: 3,
        value: 'C',
        gameState: { phase: 'SETUP_POSITIONS', players: [] },
        isSetupPhase: true,
        isMyTurn: false,
        isGameOver: false,
        setupTargetPos: { r: 1, c: 3 },
        setupTargetColor: '#2563eb',
    });

    const marker = findAll(tree, node => node.type === 'div' && node.props.className?.includes('top-0.5'))[0];
    expect(marker).toBeDefined();
    expect(marker.props.style.backgroundColor).toBe('#2563eb');
});

test('play temporary selection uses the deep brown treatment without a gold ring', () => {
    const tree = Cell({
        r: 4,
        c: 4,
        value: '',
        gameState: { phase: 'PLACE_X', turnIndex: 0, players: [] },
        isSetupPhase: false,
        isMyTurn: true,
        isGameOver: false,
        myTempSelection: { r: 4, c: 4 },
    });

    expect(tree.props.className).toContain('border-[#5D4037]');
    expect(tree.props.className).not.toContain('ring-[#e8c070]');
    expect(tree.props.className).not.toContain('hover:border-[#8f6b43]');
    expect(tree.props.className).not.toContain('hover:shadow-[inset_0_0_0_1px_#8f6b43]');
});

test('player tokens keep rounded outer shapes without a center dot', () => {
    const tree = Cell({
        r: 4,
        c: 4,
        value: '',
        gameState: {
            phase: 'MOVE',
            turnIndex: 0,
            players: [{ id: 'A', name: 'Atlas', color: '#2563eb', currentPos: { r: 4, c: 4 } }],
        },
        isSetupPhase: false,
        isMyTurn: true,
        isGameOver: false,
    });

    const token = findAll(tree, node => node.type === 'div' && node.props.className?.includes('inset-[8px]'))[0];
    expect(token).toBeDefined();
    expect(token.props.className).toContain('rounded-full');
    expect(findAll(token, node => node.type === 'div' && node.props.className?.includes('bg-white'))).toHaveLength(0);
});

test('player obstacles reuse the solid permanent-obstacle treatment', () => {
    expect(THEME.obst).toBe(THEME.perm);

    const tree = Cell({
        r: 4,
        c: 4,
        value: 'x',
        gameState: {
            phase: 'MOVE',
            turnIndex: 0,
            latestBlock: { r: 4, c: 4, color: '#2563eb' },
            players: [],
        },
        isSetupPhase: false,
        isMyTurn: false,
        isGameOver: false,
    });

    expect(tree.props.className).not.toContain('border-dashed');
    expect(tree.props.className).toContain('border-[#4E342E]');
});

test('selected play action names its action and target without a separate cancel control', () => {
    const onConfirm = vi.fn();
    const tree = PlayerAction({
        gameState: { phase: 'MOVE', players: [{ id: 'A', name: 'Atlas' }] },
        playerId: 'A',
        isSetupPhase: false,
        isMyTurn: true,
        currentPlayer: { id: 'A', name: 'Atlas' },
        inGameSelection: { r: 4, c: 4 },
        onConfirmInGameAction: onConfirm,
    });

    const buttons = findAll(tree, node => node.type === 'button');
    expect(buttons).toHaveLength(1);
    expect(textContent(buttons[0])).toContain('确认移动至 [4,4]');
    expect(textContent(tree)).not.toContain('取消');
    expect(findAll(tree, node => directText(node).includes('[4,4]'))).toEqual([buttons[0]]);
    buttons[0].props.onClick();
    expect(onConfirm).toHaveBeenCalledOnce();
});

test('setup confirmation keeps the existing event and empty payload', () => {
    const board = Array.from({ length: 11 }, () => Array(11).fill(''));
    board[1][3] = 'C';
    board[9][9] = 'H';
    const tree = PlayerAction({
        gameState: {
            phase: 'SETUP_POSITIONS',
            players: [{ id: 'A', name: 'Atlas' }, { id: 'B', name: 'Rook' }],
            playerConfigCount: { A: 0 },
            setupTempSelection: { A: { r: 1, c: 3 } },
            board,
        },
        playerId: 'A',
        isSetupPhase: true,
    });

    const button = findAll(tree, node => node.type === 'button')[0];
    expect(textContent(button)).toContain('确认选择 C 为藏宝点');
    expect(button.props.className).toContain('bg-emerald-500');
    expect(button.props.className).toContain('text-white');
    expect(button.props.className).toContain('min-h-11');
    button.props.onClick();
    expect(socket.emit).toHaveBeenCalledWith(
        CLIENT_EVENTS.GAME_ACTION,
        { type: 'CONFIRM_SETUP_SELECTION', payload: {} },
    );
});

test('setup departure confirmation includes the selected board letter', () => {
    const board = Array.from({ length: 11 }, () => Array(11).fill(''));
    board[1][3] = 'C';
    board[9][9] = 'H';
    const tree = PlayerAction({
        gameState: {
            phase: 'SETUP_POSITIONS',
            players: [{ id: 'A', name: 'Atlas' }, { id: 'B', name: 'Rook' }],
            playerConfigCount: { A: 1 },
            setupTempSelection: { A: { r: 9, c: 9 } },
            board,
        },
        playerId: 'A',
        isSetupPhase: true,
    });

    expect(textContent(findAll(tree, node => node.type === 'button')[0])).toContain('确认选择 H 为出发点');
});

test('winner state removes actions and allows compact intel to reveal existing targets', () => {
    expect(PlayerAction({ gameState: { winner: 'Atlas' } })).toBeNull();

    const tree = PlayerIntel({
        gameState: {
            winner: 'Atlas',
            turnIndex: 0,
            players: [
                { id: 'A', name: 'Atlas', color: '#2563eb', currentPos: { r: 1, c: 1 }, targetName: 'H' },
                { id: 'B', name: 'Rook', color: '#dc2626', currentPos: { r: 9, c: 9 }, targetName: 'A' },
            ],
        },
        playerId: 'A',
        isSetupPhase: false,
        compact: true,
    });

    expect(textContent(tree)).toContain('H');
    expect(textContent(tree)).toContain('A');
});

test('leaderboard paths stay inside the playable grid and match engine ranking', () => {
    const { board } = engine.initializeGame([
        { playerId: 'A', name: 'Atlas' }, { playerId: 'B', name: 'Rook' },
    ]);
    for (let r = 2; r <= 7; r++) board[r][4] = 'x';
    const players = [
        { id: 'A', name: 'Atlas', currentPos: { r: 1, c: 1 }, targetPos: { r: 1, c: 9 } },
        { id: 'B', name: 'Rook', currentPos: { r: 1, c: 9 }, targetPos: { r: 9, c: 9 } },
    ];
    expect(engine.getShortestPathLength(board, players[0].currentPos, players[0].targetPos)).toBe(15);
    expect(stepsToTreasure(board, players[0].currentPos, players[0].targetPos)).toBe(15);
    expect(rankPlayers(players, board).map(player => [player.name, player.rankSteps]))
        .toEqual([['Rook', 8], ['Atlas', 15]]);
});

test('winner leaderboard ranks players by shortest available path to treasure', () => {
    const board = Array.from({ length: 5 }, () => Array(5).fill('.'));
    board[2][2] = 'X';
    expect(stepsToTreasure(board, { r: 1, c: 1 }, { r: 3, c: 3 })).toBe(3);
    const ranking = rankPlayers([
        { id: 'A', name: 'Atlas', currentPos: { r: 1, c: 1 }, targetPos: { r: 3, c: 3 } },
        { id: 'B', name: 'Rook', currentPos: { r: 3, c: 3 }, targetPos: { r: 3, c: 3 } },
    ], board);
    expect(ranking.map(player => player.name)).toEqual(['Rook', 'Atlas']);
    expect(ranking[0].rankSteps).toBe(0);

    const tied = rankPlayers([
        { id: 'A', name: 'Atlas', currentPos: { r: 1, c: 1 }, targetPos: { r: 3, c: 3 } },
        { id: 'B', name: 'Rook', currentPos: { r: 1, c: 3 }, targetPos: { r: 3, c: 1 } },
    ], board, 1);
    expect(tied.map(player => player.name)).toEqual(['Rook', 'Atlas']);
});


test('setup and play confirmations use the bright emerald palette', () => {
    const setupTree = PlayerAction({
        gameState: {
            phase: 'SETUP_POSITIONS',
            players: [{ id: 'A', name: 'Atlas' }, { id: 'B', name: 'Rook' }],
            playerConfigCount: { A: 0 },
            setupTempSelection: { A: { r: 1, c: 1 } },
        },
        playerId: 'A',
        isSetupPhase: true,
    });
    const playTree = PlayerAction({
        gameState: { phase: 'MOVE', players: [{ id: 'A', name: 'Atlas' }] },
        playerId: 'A',
        isSetupPhase: false,
        isMyTurn: true,
        currentPlayer: { id: 'A', name: 'Atlas' },
        inGameSelection: { r: 4, c: 4 },
    });

    const setupButton = findAll(setupTree, node => node.type === 'button')[0];
    const playButton = findAll(playTree, node => node.type === 'button' && node.props.className?.includes('text-white'))[0];
    for (const button of [setupButton, playButton]) {
        expect(button.props.className).toContain('bg-emerald-500');
        expect(button.props.className).toContain('text-white');
        expect(button.props.className).toContain('hover:bg-emerald-600');
    }
});
