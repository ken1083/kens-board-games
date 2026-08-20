import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';

vi.mock('@utils/utils', () => ({ cn: (...classes) => classes.filter(Boolean).join(' ') }));
vi.mock('lucide-react', () => ({
    Layers: 'layers-icon',
    Trophy: 'trophy-icon',
}));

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

const players = Array.from({ length: 4 }, (_, index) => ({
    id: String(index + 1),
    name: `Player ${index + 1}`,
    color: ['#ff3b30', '#007aff', '#8d30ff', '#34c759'][index],
    currentRugColor: ['#ff3b30', '#007aff', '#8d30ff', '#34c759'][index],
    dirhams: 20 + index,
    rugsRemaining: 12 - index,
    rugCountsRemaining: {},
}));

function compactTree(playerCount, overrides = {}) {
    return PlayerIntel({
        compact: true,
        gameState: {
            board: [],
            phase: 'PLACE_RUG',
            players: players.slice(0, playerCount),
            turnIndex: 0,
            ...overrides,
        },
        playerId: '1',
        initialRoomData: { hostId: '1' },
    });
}

test.each([
    [2, '2'],
    [3, '3'],
    [4, '4'],
])('compact Intel marks the approved %i-player layout', (playerCount, layout) => {
    const tree = compactTree(playerCount);

    expect(tree.props.className).toContain('marrakech-player-intel');
    expect(tree.props['data-player-count']).toBe(layout);
});

test('compact Intel keeps long names on one scrollable line', () => {
    const name = 'A deliberately long Marrakech player name that must remain inspectable';
    const tree = compactTree(2, { players: [{ ...players[0], name }, players[1]] });
    const nameNode = findAll(tree, node => node.type === 'strong' && node.props.children === name)[0];

    expect(nameNode.props.className).toContain('marrakech-player-name');
    expect(nameNode.props.className).not.toContain('truncate');
    expect(nameNode.props.className).not.toContain('break-all');
});

test('Marrakech compact CSS keeps names inspectable and matches phone/tablet grid blocks', () => {
    const css = readFileSync(new URL('../../../platform/web/src/components/game/chromeTheme.css', import.meta.url), 'utf8');

    expect(css).toContain('[data-chrome="marrakech"] .marrakech-player-name');
    expect(css).toContain('white-space: nowrap');
    expect(css).toContain('overflow-x: auto');
    expect(css).toMatch(/\[data-chrome="marrakech"\] \[data-player-count="2"\] \.marrakech-intel-list,\s*\[data-chrome="marrakech"\] \[data-player-count="4"\] \.marrakech-intel-list\s*\{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/s);
    expect(css).toMatch(/\[data-chrome="marrakech"\] \[data-player-count="3"\] \.marrakech-intel-list\s*\{\s*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/s);
    expect(css).toMatch(/@media \(min-width: 640px\)\s*\{\s*\[data-chrome="marrakech"\] \[data-player-count="4"\] \.marrakech-intel-list\s*\{\s*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/s);
});

test('compact Intel exposes turn, ownership, public rug state, and bankrupt status', () => {
    const tree = compactTree(2, {
        players: [
            { ...players[0], rugCountsRemaining: { '#ff3b30': 4, '#007aff': 2 } },
            { ...players[1], isBankrupt: true },
        ],
    });
    const text = textContent(tree);
    const current = findAll(tree, node => node.props?.['data-current-turn'] === 'true')[0];
    const bankrupt = findAll(tree, node => node.props?.['data-bankrupt'] === 'true')[0];
    const rug = findAll(tree, node => node.props?.['aria-label'] === 'Current rug: #ff3b30')[0];

    expect(text).toContain('YOU');
    expect(text).toContain('HOST');
    expect(text).toContain('CURRENT TURN');
    expect(text).toContain('Dirhams: 20');
    expect(text).toContain('Rugs: 12');
    expect(text).toContain('Rug pile: 6');
    expect(text).toContain('BANKRUPT');
    expect(current).toBeDefined();
    expect(bankrupt).toBeDefined();
    expect(rug.props.style.backgroundImage).toContain('rug-crimson');
});

test('full Intel keeps per-color counts derived from public counts and the current rug', () => {
    const tree = PlayerIntel({
        gameState: {
            board: [],
            phase: 'PLACE_RUG',
            turnIndex: 0,
            players: [{
                ...players[0],
                assignedColors: ['#ff3b30', '#007aff'],
                currentRugColor: '#ff3b30',
                rugCountsRemaining: { '#ff3b30': 4, '#007aff': 2 },
            }],
        },
        playerId: '1',
    });
    const counts = findAll(tree, node => node.props?.className?.includes('text-[13px] font-black'))
        .map(node => node.props.children);

    expect(counts).toEqual([5, 2]);
});

test('compact Intel displays a final score only after game over', () => {
    const board = [[{ ownerId: '1' }, { ownerId: '1' }, null]];
    const playing = compactTree(2, { board });
    const complete = compactTree(2, { board, phase: 'GAME_OVER' });

    expect(textContent(playing)).not.toContain('Final score:');
    expect(textContent(complete)).toContain('Final score: 22');
});

test('compact Intel never reads private rug inventory', () => {
    const source = readFileSync(new URL('./components/PlayerIntel.jsx', import.meta.url), 'utf8');
    const privateInventory = Object.defineProperty({ ...players[0] }, 'rugInventory', {
        get() { throw new Error('compact Intel read private rugInventory'); },
    });

    expect(() => compactTree(2, { players: [privateInventory, players[1]] })).not.toThrow();
    expect(source).not.toContain('rugInventory');
});
