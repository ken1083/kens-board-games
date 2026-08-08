import { beforeEach, expect, test, vi } from 'vitest';

const harness = vi.hoisted(() => ({ socket: { emit: vi.fn() } }));
vi.mock('@services/socket', () => ({ socket: harness.socket }));
vi.mock('@utils/utils', () => ({ cn: (...classes) => classes.filter(Boolean).join(' ') }));

import { PlayerIntel } from './components/PlayerIntel.jsx';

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

beforeEach(() => vi.clearAllMocks());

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
    expect(text).toContain('???');
});
