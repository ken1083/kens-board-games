import { readFileSync } from 'node:fs';
import { beforeEach, expect, test, vi } from 'vitest';

const reactHarness = vi.hoisted(() => ({ effectIndex: 0, effects: [], refIndex: 0, refs: [], stateIndex: 0, stateSetters: [], stateValues: [] }));
const socketHarness = vi.hoisted(() => ({ emit: vi.fn() }));

vi.mock('@utils/utils', () => ({ cn: (...classes) => classes.filter(Boolean).join(' ') }));
vi.mock('lucide-react', () => ({
    Layers: 'layers-icon',
    Trophy: 'trophy-icon',
}));
vi.mock('react', async importOriginal => ({
    ...await importOriginal(),
    default: { useId: () => 'dice' },
    useEffect: (effect, deps) => {
        const index = reactHarness.effectIndex++;
        const previous = reactHarness.effects[index];
        const changed = !previous || !deps || !previous.deps || deps.length !== previous.deps.length || deps.some((value, depIndex) => !Object.is(value, previous.deps[depIndex]));
        if (changed) {
            previous?.cleanup?.();
            reactHarness.effects[index] = { deps, cleanup: effect() };
        }
    },
    useRef: initial => {
        const index = reactHarness.refIndex++;
        reactHarness.refs[index] ??= { current: initial };
        return reactHarness.refs[index];
    },
    useState: initial => {
        const index = reactHarness.stateIndex++;
        if (!(index in reactHarness.stateValues)) reactHarness.stateValues[index] = initial;
        reactHarness.stateSetters[index] ??= vi.fn(value => {
            reactHarness.stateValues[index] = typeof value === 'function'
                ? value(reactHarness.stateValues[index])
                : value;
        });
        return [reactHarness.stateValues[index], reactHarness.stateSetters[index]];
    },
}));
vi.mock('@services/socket', () => ({ socket: { emit: socketHarness.emit } }));

import { PlayerIntel as renderIntel } from './components/PlayerIntel.jsx';
import { GridBoard, isRugCellSelectable } from './components/GridBoard.jsx';
import { PlayerAction } from './components/PlayerAction.jsx';
import { Dice } from './components/Dice.jsx';
import { scenarios } from './devScenarios.js';
import { normalizeScenarioOptions } from '../../../platform/web/src/lib/dev/devRegistry.js';
import { CLIENT_EVENTS } from '@shared/events';
import { DIRECTIONS } from '../shared/constants.js';
import { translate } from '../../../platform/web/src/i18n/runtime.js';

const marrakechCopy = locale => (key, options) => translate(key.includes(':') ? key : `marrakech:${key}`, locale, options);
const PlayerIntel = props => renderIntel({ t: marrakechCopy('en'), ...props });

beforeEach(() => {
    reactHarness.effectIndex = 0;
    reactHarness.effects = [];
    reactHarness.refIndex = 0;
    reactHarness.refs = [];
    reactHarness.stateIndex = 0;
    reactHarness.stateSetters = [];
    reactHarness.stateValues = [];
    socketHarness.emit.mockReset();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

function findAll(element, predicate, found = []) {
    if (Array.isArray(element)) {
        for (const child of element) findAll(child, predicate, found);
        return found;
    }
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

test('Marrakech compact CSS keeps names inspectable and limits 4P to four-up or 2+2', () => {
    const css = readFileSync(new URL('../../../platform/web/src/components/game/chromeTheme.css', import.meta.url), 'utf8');

    expect(css).toContain('[data-chrome="marrakech"] .marrakech-player-name');
    expect(css).toMatch(/\.marrakech-player-intel\s*\{[^}]*container-type: inline-size;/s);
    expect(css).toContain('white-space: nowrap');
    expect(css).toContain('overflow-x: auto');
    expect(css).toMatch(/\[data-chrome="marrakech"\] \[data-player-count="2"\] \.marrakech-intel-list\s*\{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/s);
    expect(css).toMatch(/\[data-chrome="marrakech"\] \[data-player-count="3"\] \.marrakech-intel-list\s*\{\s*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/s);
    expect(css).toMatch(/\[data-chrome="marrakech"\] \[data-player-count="4"\] \.marrakech-intel-list\s*\{[^}]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);[^}]*gap: 0\.25rem;/s);
    expect(css).toMatch(/@container \(max-width: 16\.75rem\)\s*\{\s*\[data-chrome="marrakech"\] \[data-player-count="4"\] \.marrakech-intel-list\s*\{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/s);
    expect(css).not.toMatch(/\[data-player-count="4"\][^{]*\{[^}]*grid-template-columns: repeat\(3,/s);
});

test('Marrakech compact Intel slots are unboxed and the detail rows have no divider', () => {
    const css = readFileSync(new URL('../../../platform/web/src/components/game/chromeTheme.css', import.meta.url), 'utf8');
    const playerRule = css.match(/\[data-chrome="marrakech"\] \.marrakech-intel-player\s*\{[^}]*\}/s)?.[0] ?? '';
    const resourcesRule = css.match(/\[data-chrome="marrakech"\] \.marrakech-intel-resources\s*\{[^}]*\}/s)?.[0] ?? '';

    expect(playerRule).toContain('border: 0;');
    expect(playerRule).toContain('background: transparent;');
    expect(playerRule).toContain('box-shadow: none;');
    expect(css).not.toMatch(/\[data-chrome="marrakech"\] \.marrakech-intel-player\[data-current-turn="true"\]\s*\{/);
    expect(resourcesRule).not.toContain('border-top');
});

test('Marrakech compact CSS uses Treasure Hunt badge colors and fixed 3P/4P resource alignment', () => {
    const css = readFileSync(new URL('../../../platform/web/src/components/game/chromeTheme.css', import.meta.url), 'utf8');

    expect(css).toMatch(/\.marrakech-badge-you\s*\{[^}]*border-color: #bfdbfe;[^}]*color: #2563eb;[^}]*background: #dbeafe;/s);
    expect(css).toMatch(/\[data-player-count="3"\][^}]*\.marrakech-rug-resource,[\s\S]*\[data-player-count="4"\][^}]*\.marrakech-rug-resource\s*\{[^}]*width: 4rem;/s);
    expect(css).toMatch(/\.marrakech-rug-surface\s*\{[^}]*margin-left: -0\.35rem;/s);
    expect(css).toMatch(/\.marrakech-rug-icon\s*\{[^}]*justify-self: end;/s);
    expect(css).toMatch(/\.marrakech-rug-count\s*\{[^}]*align-items: flex-start;/s);
    expect(css).toMatch(/\.marrakech-dirham-icon\s*\{[^}]*justify-self: center;/s);
});

test('Marrakech compact resource numbers share typography and current rug uses a padded surface', () => {
    const css = readFileSync(new URL('../../../platform/web/src/components/game/chromeTheme.css', import.meta.url), 'utf8');
    const numberRule = css.match(/\.marrakech-dirhams strong,\s*\[data-chrome="marrakech"\] \.marrakech-rug-resource strong\s*\{[^}]*\}/s)?.[0] ?? '';
    const rugSurfaceRule = css.match(/\.marrakech-rug-resource\[data-current-rug="true"\] \.marrakech-rug-surface\s*\{[^}]*\}/s)?.[0] ?? '';
    const surfaceRule = css.match(/\.marrakech-rug-surface\s*\{[^}]*\}/s)?.[0] ?? '';

    expect(numberRule).toContain('font-family: Arial, sans-serif;');
    expect(numberRule).toContain('font-size: 0.8125rem;');
    expect(numberRule).toContain('font-weight: 700;');
    expect(numberRule).toContain('font-synthesis: none;');
    expect(numberRule).toContain('font-variant-numeric: tabular-nums;');
    expect(numberRule).toContain('line-height: 1;');
    expect(surfaceRule).toContain('width: max-content;');
    expect(surfaceRule).toContain('padding: 0.25rem 0.35rem;');
    expect(rugSurfaceRule).toContain('background: #fef3c7;');
    expect(rugSurfaceRule).not.toContain('border');
    expect(rugSurfaceRule).not.toContain('box-shadow');
});

test('Marrakech places compact bankrupt status at the lower ring edge and desktop status across the card', () => {
    const css = readFileSync(new URL('../../../platform/web/src/components/game/chromeTheme.css', import.meta.url), 'utf8');
    const compactRule = css.match(/\.marrakech-bankrupt-badge\s*\{[^}]*\}/s)?.[0] ?? '';
    const desktopRule = css.match(/\.marrakech-desktop-bankrupt-badge\s*\{[^}]*\}/s)?.[0] ?? '';

    expect(compactRule).toContain('bottom: 0;');
    expect(compactRule).toContain('left: 50%;');
    expect(compactRule).toContain('transform: translateX(-50%);');
    expect(compactRule).not.toContain('top: 50%;');
    expect(desktopRule).toContain('top: 50%;');
    expect(desktopRule).toContain('left: 0;');
    expect(desktopRule).toContain('right: 0;');
    expect(desktopRule).toContain('z-index: 2;');
    expect(desktopRule).toContain('padding-block: 0.5rem;');
    expect(desktopRule).toContain('border-inline: 0;');
    expect(desktopRule).toContain('border-block-color: #7c2d12;');
    expect(desktopRule).toContain('border-radius: 0.5rem;');
    expect(desktopRule).toContain('color: #fff7ed;');
    expect(desktopRule).toContain('background: #9f2f22;');
    expect(desktopRule).toContain('box-shadow: 0 0.25rem 0.75rem rgb(92 37 24 / 0.28);');
    expect(desktopRule).toContain('font-size: 0.6875rem;');
    expect(desktopRule).toContain('letter-spacing: 0.12em;');
    expect(desktopRule).toContain('text-align: center;');
    expect(desktopRule).toContain('transform: translateY(-50%);');
});

test('Marrakech keeps two-player dual rugs grouped at the center of each slot', () => {
    const css = readFileSync(new URL('../../../platform/web/src/components/game/chromeTheme.css', import.meta.url), 'utf8');
    const rule = css.match(/\[data-player-count="2"\] \.marrakech-rug-list\[data-rug-count="2"\]\s*\{[^}]*\}/s)?.[0] ?? '';

    expect(rule).toContain('grid-template-columns: repeat(2, 4rem);');
    expect(rule).toContain('gap: 0.1rem;');
});

test('Marrakech keeps the action slot transparent and scrolls the board and dock together', () => {
    const css = readFileSync(new URL('../../../platform/web/src/components/game/chromeTheme.css', import.meta.url), 'utf8');

    expect(css).toMatch(/\[data-chrome="marrakech"\] \.gl-action-slot\s*\{\s*background: transparent !important;/s);
    expect(css).not.toMatch(
        /\[data-chrome="marrakech"\][^{}]*\{[^{}]*grid-template-rows:\s*auto\s+minmax\(0, 1fr\)\s+auto;/s,
    );
    expect(css).not.toMatch(/\[data-chrome="marrakech"\]\[data-layout="board-first"\] \.gl-board-slot\s*\{[^}]*overflow: auto;/s);
});

test('Marrakech chrome pairs the pale wood page with walnut navigation and a light column wash', () => {
    const css = readFileSync(new URL('../../../platform/web/src/components/game/chromeTheme.css', import.meta.url), 'utf8');
    const barRule = css.match(/\[data-chrome="marrakech"\] \.gl-bar\s*\{[^}]*\}/s)?.[0] ?? '';
    const columnRule = css.match(/\[data-chrome="marrakech"\] \.gl-col\s*\{[^}]*\}/s)?.[0] ?? '';

    expect(barRule).toContain('background: rgb(118 93 72 / 0.94) !important;');
    expect(columnRule).toContain('background: rgb(243 228 194 / 0.27) !important;');
});

test('Marrakech shows the Hub toggle in the same cream as the bar titles', () => {
    const css = readFileSync(new URL('../../../platform/web/src/components/game/chromeTheme.css', import.meta.url), 'utf8');

    expect(css).toMatch(/\[data-chrome="marrakech"\] \.gl-hub \.gl-bar > button\s*\{[^}]*color: #fff8e7;/);
    expect(css).toMatch(/\[data-chrome="marrakech"\] \.gl-hub \.gl-bar > button:focus-visible\s*\{\s*outline-color: #fff8e7;/);
});

test('Marrakech shows Chat/Rules as brown icons on cream, with the selected one inverted', () => {
    const css = readFileSync(new URL('../../../platform/web/src/components/game/chromeTheme.css', import.meta.url), 'utf8');
    const hub = readFileSync(new URL('../../../platform/web/src/components/game/GameHub.jsx', import.meta.url), 'utf8');
    const tabs = String.raw`\[data-chrome="marrakech"\] \.gl-hub \.gl-bar-title \+ div`;

    expect(css).toMatch(new RegExp(String.raw`${tabs}\s*\{\s*background: #fff8e7;`));
    expect(css).toMatch(new RegExp(String.raw`${tabs} > button\s*\{\s*color: #5b3a29;`));
    expect(css).toMatch(new RegExp(String.raw`${tabs} > button\.bg-white\s*\{\s*background: #765d48;\s*color: #fff8e7;`));
    // The selected rule relies on GameHub marking the active tab with bg-white.
    expect(hub.match(/activeTab === '(?:chat|rules)' \? "bg-white shadow-sm/g)).toHaveLength(2);
});

test('compact Intel reuses desktop resource icons, paired rug SVGs, and the NEXT indicator', () => {
    const tree = compactTree(2, {
        players: [
            {
                ...players[0],
                assignedColors: ['#ff3b30', '#007aff'],
                rugCountsRemaining: { '#ff3b30': 4, '#007aff': 2 },
            },
            { ...players[1], isBankrupt: true },
        ],
    });
    const text = textContent(tree);
    const current = findAll(tree, node => node.props?.['data-current-turn'] === 'true')[0];
    const currentRing = findAll(current, node => node.props?.className === 'marrakech-player-ring')[0];
    const bankrupt = findAll(tree, node => node.props?.['data-bankrupt'] === 'true')[0];
    const bankruptBadge = findAll(bankrupt, node => node.props?.['data-bankrupt-badge'] === true)[0];
    const dirhams = findAll(tree, node => node.props?.['aria-label'] === '20 dirhams')[0];
    const rugs = findAll(current, node => node.props?.['data-rug-color']);
    const rugCounts = rugs.map(rug => findAll(rug, node => node.type === 'strong')[0]?.props.children);
    const rugSurfaces = rugs.map(rug => findAll(rug, node => node.props?.className === 'marrakech-rug-surface')[0]);
    const rugHalves = rugs.map(rug => findAll(rug, node => node.props?.style?.backgroundImage));
    const next = findAll(current, node => node.props?.['data-rug-next'] === true)[0];

    expect(text).toContain('You');
    expect(text).not.toContain('HOST');
    expect(text).toContain('Current turn');
    expect(text).toContain('Bankrupt');
    expect(text).not.toContain('Dirhams:');
    expect(text).not.toContain('Rugs:');
    expect(text).not.toContain('Rug pile:');
    expect(current).toBeDefined();
    expect(currentRing.props.style.backgroundColor).toBe('#ff3b3040');
    expect(bankrupt).toBeDefined();
    expect(bankruptBadge.props.className).toContain('marrakech-intel-badge');
    expect(bankruptBadge.props['aria-label']).toBe('Player 2 is bankrupt');
    expect(dirhams.props.title).toBe('Dirhams');
    expect(textContent(dirhams)).toContain('🪙');
    expect(rugs).toHaveLength(2);
    expect(rugs.map(rug => rug.props['aria-label'])).toEqual(['5 red rugs left', '2 blue rugs left']);
    expect(rugSurfaces.every(Boolean)).toBe(true);
    expect(rugCounts).toEqual([5, 2]);
    expect(rugHalves.map(halves => halves.map(half => half.props.style.transform)))
        .toEqual([
            ['rotate(-90deg)', 'rotate(90deg)'],
            ['rotate(-90deg)', 'rotate(90deg)'],
        ]);
    expect(rugHalves.map(halves => halves[0].props.style.backgroundImage))
        .toEqual([expect.stringContaining('rug-crimson'), expect.stringContaining('rug-navy')]);
    expect(next.props.children).toBe('Next');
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

test('full Intel keeps long player names on one scrollable line', () => {
    const name = 'A deliberately long Marrakech desktop player name';
    const tree = PlayerIntel({
        gameState: {
            board: [],
            phase: 'PLACE_RUG',
            turnIndex: 0,
            players: [{ ...players[0], name }],
        },
        playerId: '1',
        initialRoomData: { hostId: '1' },
    });
    const nameNode = findAll(tree, node => node.type === 'span' && node.props.children === name)[0];

    expect(nameNode.props.className).toContain('overflow-x-auto');
    expect(nameNode.props.className).toContain('whitespace-nowrap');
    expect(nameNode.props.className).toContain('marrakech-desktop-player-name');
    expect(nameNode.props.className).not.toContain('truncate');
    expect(nameNode.props).toMatchObject({ tabIndex: 0, title: name });

    const css = readFileSync(new URL('../../../platform/web/src/components/game/chromeTheme.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.marrakech-desktop-player-name::\-webkit-scrollbar\s*\{[^}]*height:\s*3px;/s);
});

test('full Intel keeps bankrupt player details readable and overlays one centered status badge', () => {
    const tree = PlayerIntel({
        gameState: {
            board: [],
            phase: 'PLACE_RUG',
            turnIndex: 0,
            players: [{ ...players[0], isBankrupt: true }],
        },
        playerId: '1',
        initialRoomData: { hostId: '1' },
    });
    const card = findAll(tree, node => node.props?.['data-desktop-player-intel'] === true)[0];
    const name = findAll(card, node => node.type === 'span' && node.props.children === 'Player 1')[0];
    const badge = findAll(card, node => node.props?.['data-desktop-bankrupt-badge'] === true)[0];

    expect(card.props.className).not.toContain('opacity-50');
    expect(card.props.className).not.toContain('grayscale');
    expect(name.props.className).not.toContain('line-through');
    expect(badge.props.className).toContain('marrakech-intel-badge');
    expect(badge.props.className).toContain('marrakech-desktop-bankrupt-badge');
    expect(badge.props.children).toBe('Bankrupt');
});

test('compact Intel displays a final score only after game over', () => {
    const board = [[{ ownerId: '1' }, { ownerId: '1' }, null]];
    const playing = compactTree(2, { board });
    const complete = compactTree(2, { board, phase: 'GAME_OVER' });

    expect(textContent(playing)).not.toContain('Final score:');
    expect(textContent(complete)).toContain('Final score: 22');
    expect(textContent(complete)).not.toContain('Current turn');
    expect(findAll(complete, node => node.props?.['data-current-turn'] === 'true')).toHaveLength(0);
});

test('compact Intel never reads private rug inventory', () => {
    const source = readFileSync(new URL('./components/PlayerIntel.jsx', import.meta.url), 'utf8');
    const privateInventory = Object.defineProperty({ ...players[0] }, 'rugInventory', {
        get() { throw new Error('compact Intel read private rugInventory'); },
    });

    expect(() => compactTree(2, { players: [privateInventory, players[1]] })).not.toThrow();
    expect(source).not.toContain('rugInventory');
});

test('compact Intel dev scenarios cover 2, 3, and 4 players with one bankrupt seat each', () => {
    const ids = ['dev-1', 'dev-2', 'dev-3', 'dev-4'];
    const scenarioIds = [
        'player-intel-2p-bankrupt',
        'player-intel-3p-bankrupt',
        'player-intel-4p-bankrupt',
    ];
    const variants = scenarioIds.map(id => scenarios.find(scenario => scenario.id === id));

    expect(variants.every(Boolean)).toBe(true);

    const states = variants.map(scenario => scenario.seed.state({ ids }));
    expect(states.map(state => state.players.length)).toEqual([2, 3, 4]);
    expect(states.map(state => state.players.filter(player => player.isBankrupt).length)).toEqual([1, 1, 1]);
    expect(states[0].players.map(player => player.assignedColors.length)).toEqual([2, 2]);
});

test('Marrakech dev scenarios include a shared dice-roll animation replay', () => {
    const scenario = scenarios.find(candidate => candidate.id === 'dice-roll-animation');

    expect(scenario).toBeDefined();
    expect(scenario.seats).toHaveLength(4);
    expect(normalizeScenarioOptions(scenario).players).toBe(2);
    expect(scenario.seed.replay.actions).toEqual([
        { seat: 0, type: 'TURN_ASSAM', payload: { direction: DIRECTIONS.UP } },
        { seat: 0, type: 'ROLL_DICE' },
    ]);
});

function rugGameState(overrides = {}) {
    return {
        board: Array.from({ length: 7 }, () => Array(7).fill(null)),
        assam: { r: 3, c: 3, direction: 0 },
        phase: 'PLACE_RUG',
        ...overrides,
    };
}

test.each([
    ['wrong player', { isMyTurn: false }, { r: 3, c: 2 }, false],
    ['wrong phase', { gameState: rugGameState({ phase: 'MOVE_ASSAM_ROLL' }) }, { r: 3, c: 2 }, false],
    ['missing Assam', { gameState: rugGameState({ assam: null }) }, { r: 3, c: 2 }, false],
    ['Assam cell', {}, { r: 3, c: 3 }, false],
    ['out-of-range cell', {}, { r: -1, c: 0 }, false],
    ['isolated cell', {}, { r: 0, c: 0 }, false],
    ['valid no-selection candidate', {}, { r: 3, c: 2 }, true],
    ['valid candidate after one selection', { selection: [{ r: 3, c: 2 }] }, { r: 3, c: 1 }, true],
    ['non-adjacent second candidate', { selection: [{ r: 3, c: 2 }] }, { r: 5, c: 5 }, false],
])('rug-cell affordance rejects or accepts a %s', (_name, overrides, candidate, expected) => {
    const { gameState = rugGameState(), isMyTurn = true, selection = [] } = overrides;

    expect(isRugCellSelectable({ gameState, isMyTurn, selection, ...candidate })).toBe(expected);
});

test('selected first rug cell remains selectable so it can be unselected', () => {
    const gameState = rugGameState();

    expect(isRugCellSelectable({
        gameState,
        isMyTurn: true,
        selection: [{ r: 3, c: 2 }],
        r: 3,
        c: 2,
    })).toBe(true);
});

test('rug-cell affordance rejects fully covering one existing rug', () => {
    const gameState = rugGameState();
    gameState.board[3][1] = { id: 'existing-rug' };
    gameState.board[3][2] = { id: 'existing-rug' };

    expect(isRugCellSelectable({
        gameState,
        isMyTurn: true,
        selection: [{ r: 3, c: 1 }],
        r: 3,
        c: 2,
    })).toBe(false);
});

function gridTree(overrides = {}) {
    return GridBoard({
        t: marrakechCopy('en'),
        gameState: rugGameState(),
        playerId: '1',
        isMyTurn: true,
        inGameSelection: [],
        onCellClick: vi.fn(),
        tempAssamDir: null,
        onSelectDir: vi.fn(),
        ...overrides,
    });
}

function rerenderGrid(overrides = {}) {
    reactHarness.effectIndex = 0;
    reactHarness.refIndex = 0;
    reactHarness.stateIndex = 0;
    return gridTree(overrides);
}

test('Marrakech Assam does not replay a persisted path on first hydration', () => {
    vi.useFakeTimers();
    const assam = {
        r: 2,
        c: 3,
        direction: 0,
        moveSeq: 4,
        lastPath: [{ r: 4, c: 3, direction: 0 }, { r: 3, c: 3, direction: 0 }, { r: 2, c: 3, direction: 0 }],
    };

    rerenderGrid({ gameState: rugGameState({ assam }) });

    expect(reactHarness.stateSetters[0]).not.toHaveBeenCalledWith(assam.lastPath[0]);
    vi.advanceTimersByTime(1800);
    expect(reactHarness.stateSetters[0]).not.toHaveBeenCalledWith(assam.lastPath[1]);
});

test('Marrakech Assam animation survives an equivalent rejoin snapshot', () => {
    vi.useFakeTimers();
    rerenderGrid({ gameState: rugGameState({ assam: { r: 3, c: 3, direction: 0, moveSeq: 4 } }) });
    reactHarness.stateSetters[0].mockClear();

    const movedAssam = {
        r: 1,
        c: 3,
        direction: 0,
        moveSeq: 5,
        lastPath: [{ r: 3, c: 3, direction: 0 }, { r: 2, c: 3, direction: 0 }, { r: 1, c: 3, direction: 0 }],
    };
    rerenderGrid({ gameState: rugGameState({ assam: movedAssam }) });
    expect(reactHarness.stateSetters[0]).toHaveBeenCalledWith(movedAssam.lastPath[0]);

    reactHarness.stateSetters[0].mockClear();
    rerenderGrid({ gameState: rugGameState({ assam: { ...movedAssam, lastPath: [...movedAssam.lastPath] } }) });
    vi.advanceTimersByTime(1200);

    expect(reactHarness.stateSetters[0]).toHaveBeenLastCalledWith(expect.objectContaining(movedAssam.lastPath[2]));
});

test('Marrakech grid exposes legal cells as semantic, focused buttons', () => {
    const tree = gridTree();
    const validCell = findAll(tree, node => node.props?.['data-marrakech-cell'] === '3-2')[0];
    const isolatedCell = findAll(tree, node => node.props?.['data-marrakech-cell'] === '0-0')[0];

    expect(tree.props['data-board']).toBe('marrakech');
    expect(validCell).toMatchObject({ type: 'button', props: { type: 'button', disabled: false, 'aria-pressed': false } });
    expect(validCell.props['aria-label']).toBe('Row 4, column 3, Empty, Adjacent to Assam, Not selected');
    expect(validCell.props.className).toContain('focus-visible:ring');
    expect(validCell.props.className).toContain('cursor-pointer');
    expect(isolatedCell.props.disabled).toBe(true);
    expect(isolatedCell.props.className).not.toContain('cursor-pointer');
});

test('Marrakech grid keeps selected cells pressed and labels covered ownership', () => {
    const gameState = rugGameState({ players: [{ id: 'B', name: 'Rook' }] });
    gameState.board[3][1] = { id: 'opponent-rug', ownerId: 'B', color: '#007aff' };
    const tree = gridTree({ gameState, inGameSelection: [{ r: 3, c: 2 }, { r: 3, c: 1 }] });
    const selectedCell = findAll(tree, node => node.props?.['data-marrakech-cell'] === '3-1')[0];
    const otherCell = findAll(tree, node => node.props?.['data-marrakech-cell'] === '5-5')[0];

    expect(selectedCell.props).toMatchObject({ disabled: false, 'aria-pressed': true });
    expect(selectedCell.props['aria-label']).toContain('Rook’s rug');
    expect(selectedCell.props['aria-label']).toContain('Selected');
    expect(otherCell.props.disabled).toBe(true);
});

test('Marrakech cell announcements count from one without changing board indices', () => {
    const tree = gridTree();
    const firstCell = findAll(tree, node => node.props?.['data-marrakech-cell'] === '0-0')[0];
    expect(firstCell.props['aria-label']).toMatch(/^Row 1, column 1,/);
});

test('Marrakech grid has only the 49 board-cell buttons, including during Assam turns', () => {
    const tree = gridTree({ gameState: rugGameState({ phase: 'MOVE_ASSAM_TURN' }) });
    const buttons = findAll(tree, node => node.type === 'button');
    const cells = buttons.filter(node => node.props['data-marrakech-cell']);

    expect(buttons).toHaveLength(49);
    expect(cells).toHaveLength(49);
    expect(textContent(tree)).not.toContain('当前面向');
});

test('Marrakech grid remains renderable while Assam state is unavailable', () => {
    const tree = gridTree({ gameState: rugGameState({ assam: null }) });
    const cell = findAll(tree, node => node.props?.['data-marrakech-cell'] === '3-2')[0];

    expect(cell.props['aria-label']).toContain('Assam’s position is unavailable');
});

function actionTree(overrides = {}) {
    const setInGameSelection = vi.fn();
    const setTempAssamDir = vi.fn();
    const { gameState: gameStateOverrides = {}, ...propOverrides } = overrides;
    reactHarness.effectIndex = 0;
    reactHarness.refIndex = 0;
    reactHarness.stateIndex = 0;
    const props = {
        t: marrakechCopy('zh-CN'),
        gameState: {
            assam: { direction: 0 },
            diceRollSeq: 0,
            latestDiceRoll: null,
            message: 'Server message',
            phase: 'MOVE_ASSAM_TURN',
            turnIndex: 0,
            players,
        },
        playerId: '1',
        isMyTurn: true,
        currentPlayer: players[0],
        inGameSelection: [],
        setInGameSelection,
        tempAssamDir: 3,
        setTempAssamDir,
        errorMsg: '',
        ...propOverrides,
    };
    props.gameState = { ...props.gameState, ...gameStateOverrides };
    return { tree: PlayerAction(props), props };
}

test('Marrakech action dock keeps the turn, phase, die, and action regions visible in one stable layout', () => {
    const { tree } = actionTree({ gameState: { latestDiceRoll: 3 } });
    const turnRow = findAll(tree, node => node.props?.['data-dock-row'] === 'turn')[0];
    const phaseRegion = findAll(tree, node => node.props?.['data-dock-region'] === 'phase')[0];
    const dieRegion = findAll(tree, node => node.props?.['data-dock-region'] === 'die')[0];
    const actionRegion = findAll(tree, node => node.props?.['data-dock-region'] === 'actions')[0];
    const rug = findAll(turnRow, node => node.props?.role === 'img')[0];
    const rugHalves = findAll(rug, node => node.props?.style?.backgroundImage);
    const compass = findAll(turnRow, node => node.props?.['data-assam-compass'])[0];

    expect(tree.props).toMatchObject({ 'aria-live': 'polite', 'data-action-dock': 'marrakech' });
    expect(tree.props.className).toContain('bg-[#fffaf2]');
    expect(textContent(turnRow)).toContain('你的回合');
    expect(textContent(turnRow)).not.toContain('当前地毯');
    expect(rug.props['aria-label']).toBe('当前地毯：红色');
    expect(rugHalves.map(half => half.props.style.transform)).toEqual(['rotate(-90deg)', 'rotate(90deg)']);
    expect(compass.props['aria-label']).toBe('预览：阿萨姆面向西方');
    expect(findAll(compass, node => node.type === 'svg')[0].props.style.transform).toBe('rotate(270deg)');
    expect(turnRow.props.children.at(-1)).toBe(compass);
    expect(phaseRegion).toBeDefined();
    expect(textContent(dieRegion)).toContain('上次点数');
    expect(findAll(actionRegion, node => node.type === 'button')).toHaveLength(4);
});

test('Marrakech action dock keeps the current player and disabled phase action visible to waiting participants', () => {
    const { tree } = actionTree({
        gameState: { phase: 'PAY_TAX', latestDiceRoll: 4, pendingTax: { amount: 4, receiverId: '1' } },
        currentPlayer: players[1],
        isMyTurn: false,
    });
    const buttons = findAll(tree, node => node.type === 'button');

    expect(textContent(tree)).toContain('Player 2 的回合');
    expect(textContent(tree)).toContain('Player 2 需要向 Player 1 支付 4 迪拉姆。');
    expect(textContent(tree)).toContain('上次点数');
    expect(buttons).toHaveLength(1);
    expect(buttons[0].props.disabled).toBe(true);
});

test.each(['MOVE_ASSAM_TURN', 'MOVE_ASSAM_ROLL', 'PAY_TAX', 'PLACE_RUG'])('Marrakech spectators get only a status in the %s action dock', phase => {
    const { tree } = actionTree({ playerId: 'spectator', isMyTurn: false, gameState: { phase } });
    expect(textContent(tree)).toBe('你正在观战。');
    expect(findAll(tree, node => node.props?.role === 'status')).toHaveLength(1);
    expect(findAll(tree, node => node.type === 'button')).toHaveLength(0);
    expect(findAll(tree, node => node.props?.['data-dock-row'] === 'turn')).toHaveLength(0);
});

test('Marrakech spectators keep the ranking trigger inside the finished action dock', () => {
    const onOpenRankings = vi.fn();
    const { tree } = actionTree({
        playerId: 'spectator', isMyTurn: false, onOpenRankings,
        gameState: { phase: 'GAME_OVER' },
    });
    expect(textContent(tree)).toContain('你正在观战。');
    const buttons = findAll(tree, node => node.type === 'button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0].props.id).toBe('marrakech-ranking-trigger');
    buttons[0].props.onClick();
    expect(onOpenRankings).toHaveBeenCalledOnce();
    expect(socketHarness.emit).not.toHaveBeenCalled();
});

test('Marrakech action panel keeps directions selectable and confirms the selected direction payload', () => {
    const { tree, props } = actionTree();
    const buttons = findAll(tree, node => node.type === 'button');

    expect(tree.props).toMatchObject({ 'aria-live': 'polite' });
    expect(buttons).toHaveLength(4);
    expect(buttons.slice(0, 3).map(button => button.props['aria-pressed'])).toEqual([true, false, false]);
    for (const button of buttons) {
        expect(button.props.className).toContain('focus-visible:ring');
        expect(button.props.className).toContain('min-h-11');
    }

    buttons[3].props.onClick();
    expect(socketHarness.emit).toHaveBeenCalledWith(CLIENT_EVENTS.GAME_ACTION, {
        type: 'TURN_ASSAM',
        payload: { direction: 3 },
    });
    expect(props.setTempAssamDir).toHaveBeenCalledWith(null);
});

test('Marrakech direction confirmation stays visible but disabled before a choice', () => {
    const { tree } = actionTree({ tempAssamDir: null });
    const buttons = findAll(tree, node => node.type === 'button');
    const confirm = buttons[3];

    expect(confirm.props.disabled).toBe(true);
    expect(textContent(confirm)).toContain('确认方向');
});

test('Marrakech confirms the selected direction before moving to the next step', () => {
    const { tree } = actionTree({ t: marrakechCopy('en'), tempAssamDir: 3 });
    expect(textContent(tree)).toContain('Direction selected. Confirm to continue.');
});

test('Marrakech payment action uses the server amount and emits no payload', () => {
    const { tree } = actionTree({
        gameState: { phase: 'PAY_TAX', pendingTax: { amount: 5, receiverId: '2' } },
    });
    const button = findAll(tree, node => node.type === 'button')[0];

    expect(textContent(button)).toBe('支付 5');
    expect(textContent(tree)).toContain('你需要向 Player 2 支付 5 迪拉姆。');
    expect(button.props.className).toContain('min-h-11');
    button.props.onClick();
    expect(socketHarness.emit).toHaveBeenCalledWith(CLIENT_EVENTS.GAME_ACTION, { type: 'CONFIRM_PAYMENT' });
});

test('Marrakech payment keeps the same amount and action across languages', () => {
    const gameState = { phase: 'PAY_TAX', pendingTax: { amount: 5, receiverId: '2' } };
    for (const [locale, label] of [['zh-TW', '支付 5'], ['en', 'Pay 5']]) {
        const { tree } = actionTree({ gameState, t: marrakechCopy(locale) });
        const button = findAll(tree, node => node.type === 'button')[0];
        expect(textContent(button)).toBe(label);
        expect(button.props.disabled).toBe(false);
        button.props.onClick();
    }

    expect(socketHarness.emit.mock.calls).toEqual([
        [CLIENT_EVENTS.GAME_ACTION, { type: 'CONFIRM_PAYMENT' }],
        [CLIENT_EVENTS.GAME_ACTION, { type: 'CONFIRM_PAYMENT' }],
    ]);
});

test('Marrakech rug action retains zero, one, and two-cell states before confirming the selected order', () => {
    const empty = actionTree({ gameState: { phase: 'PLACE_RUG' }, inGameSelection: [] }).tree;
    const oneCellSelection = [{ r: 3, c: 2 }];
    const { tree: oneCell, props: oneCellProps } = actionTree({ gameState: { phase: 'PLACE_RUG' }, inGameSelection: oneCellSelection });
    const selection = [{ r: 3, c: 2 }, { r: 3, c: 1 }];
    const { tree, props } = actionTree({ gameState: { phase: 'PLACE_RUG' }, inGameSelection: selection });
    const emptyButtons = findAll(empty, node => node.type === 'button');
    const oneCellButtons = findAll(oneCell, node => node.type === 'button');
    const buttons = findAll(tree, node => node.type === 'button');

    expect(emptyButtons).toHaveLength(2);
    expect(emptyButtons.every(button => button.props.disabled)).toBe(true);
    expect(oneCellButtons).toHaveLength(2);
    expect(oneCellButtons[0].props.disabled).toBe(false);
    expect(oneCellButtons[1].props.disabled).toBe(true);
    oneCellButtons[0].props.onClick();
    expect(oneCellProps.setInGameSelection).toHaveBeenCalledWith(null);
    expect(buttons).toHaveLength(2);
    expect(buttons[0].props.className).toContain('min-h-11');
    expect(buttons[1].props.className).toContain('min-h-11');
    buttons[1].props.onClick();
    expect(socketHarness.emit).toHaveBeenCalledWith(CLIENT_EVENTS.GAME_ACTION, {
        type: 'PLACE_RUG',
        payload: { rugC1: selection[0], rugC2: selection[1] },
    });
    expect(props.setInGameSelection).toHaveBeenCalledWith(null);
});

test('Marrakech action panel shows one final-score row per player', () => {
    const onOpenRankings = vi.fn();
    const { tree } = actionTree({
        gameState: {
            phase: 'GAME_OVER',
            winner: 'Player 2',
            message: '🏆 恭喜 Player 2 获得了胜利！',
            finalScores: [
                { playerId: 'A', name: 'Player 1', points: 21, dirhams: 13, rugCells: 8, isWinner: false, isBankrupt: false },
                { playerId: 'B', name: 'Player 2', points: 28, dirhams: 20, rugCells: 8, isWinner: true, isBankrupt: false },
            ],
        },
        isMyTurn: false,
        onOpenRankings,
    });
    const turnRow = findAll(tree, node => node.props?.['data-dock-row'] === 'turn')[0];
    const phase = findAll(tree, node => node.props?.['data-dock-region'] === 'phase')[0];
    const scoreHeading = findAll(tree, node => node.props?.['data-final-score-heading'])[0];
    const scoreList = findAll(tree, node => node.props?.['data-final-score-list'])[0];
    const scoreRows = findAll(tree, node => node.props?.['data-final-score-row']);
    const rankingButton = findAll(tree, node => node.type === 'button')[0];

    expect(textContent(turnRow)).toContain('游戏结束');
    expect(textContent(turnRow)).not.toContain('Player 2');
    expect(textContent(phase)).toContain('最终得分');
    expect(textContent(phase)).not.toContain('恭喜');
    expect(scoreHeading.props.className).toContain('text-center');
    expect(scoreList.props.className).toContain('text-left');
    expect(scoreRows.map(textContent)).toEqual([
        'Player 1：21 分（13 迪拉姆 + 8 格地毯）',
        'Player 2：28 分（20 迪拉姆 + 8 格地毯）',
    ]);
    expect(scoreRows[0].props.className).not.toContain('text-amber-900');
    expect(scoreRows[1].props.className).toContain('font-black');
    expect(scoreRows[1].props.className).toContain('text-amber-900');
    expect(textContent(rankingButton)).toContain('查看排名');
    rankingButton.props.onClick();
    expect(onOpenRankings).toHaveBeenCalledOnce();
});

test('Marrakech action dock always shows a default face of one before the first roll', () => {
    const { tree } = actionTree({ gameState: { phase: 'MOVE_ASSAM_ROLL' } });
    const die = findAll(tree, node => node.type === Dice)[0];
    const dieRegion = findAll(tree, node => node.props?.['data-dock-region'] === 'die')[0];

    expect(die.props).toMatchObject({ value: 1, isRolling: false, size: 'small' });
    expect(textContent(dieRegion)).toContain('尚未掷骰');
});

test('Marrakech roll action emits immediately and suppresses duplicate clicks', () => {
    const { tree } = actionTree({ gameState: { phase: 'MOVE_ASSAM_ROLL' } });
    const rollButton = findAll(tree, node => node.type === 'button')[0];

    rollButton.props.onClick();
    rollButton.props.onClick();
    expect(socketHarness.emit).toHaveBeenCalledTimes(1);
    expect(socketHarness.emit).toHaveBeenCalledWith(CLIENT_EVENTS.GAME_ACTION, { type: 'ROLL_DICE' });
    expect(reactHarness.stateSetters[0]).toHaveBeenCalledWith(true);

    const rollingTree = actionTree({ gameState: { phase: 'MOVE_ASSAM_ROLL' } }).tree;
    expect(findAll(rollingTree, node => node.type === Dice)[0].props.isRolling).toBe(true);
    expect(findAll(rollingTree, node => node.type === 'button')[0].props['aria-busy']).toBe(true);
});

test('Marrakech animates an authoritative roll for every viewer and repeated face', () => {
    vi.useFakeTimers();
    const state = { phase: 'PLACE_RUG', latestDiceRoll: 2, diceRollSeq: 0 };
    actionTree({ gameState: state, isMyTurn: false });
    reactHarness.stateSetters[0].mockClear();

    actionTree({ gameState: { ...state, diceRollSeq: 1 }, isMyTurn: false });
    expect(reactHarness.stateSetters[0]).toHaveBeenCalledWith(true);

    const rollingTree = actionTree({ gameState: { ...state, diceRollSeq: 1 }, isMyTurn: false }).tree;
    expect(findAll(rollingTree, node => node.type === Dice)[0].props.isRolling).toBe(true);
    expect(textContent(rollingTree)).toContain('正在掷骰');
    expect(findAll(rollingTree, node => node.type === 'button')).toHaveLength(1);

    vi.advanceTimersByTime(850);
    const settledTree = actionTree({ gameState: { ...state, diceRollSeq: 1 }, isMyTurn: false }).tree;
    expect(findAll(settledTree, node => node.type === Dice)[0].props.isRolling).toBe(false);

    reactHarness.stateSetters[0].mockClear();
    actionTree({ gameState: { ...state, diceRollSeq: 2 }, isMyTurn: false });
    expect(reactHarness.stateSetters[0]).toHaveBeenCalledWith(true);
});

test('Marrakech does not replay an old roll animation on initial mount', () => {
    const { tree } = actionTree({
        gameState: { phase: 'PLACE_RUG', latestDiceRoll: 3, diceRollSeq: 7 },
        isMyTurn: false,
    });

    expect(reactHarness.stateSetters[0]).not.toHaveBeenCalledWith(true);
    expect(findAll(tree, node => node.type === Dice)[0].props.isRolling).toBe(false);
});

test('Marrakech roll can retry after a server error', () => {
    const { tree } = actionTree({ gameState: { phase: 'MOVE_ASSAM_ROLL' } });

    findAll(tree, node => node.type === 'button')[0].props.onClick();
    expect(socketHarness.emit).toHaveBeenCalledTimes(1);

    actionTree({ gameState: { phase: 'MOVE_ASSAM_ROLL' }, errorMsg: 'Roll rejected' });
    expect(reactHarness.stateSetters[0]).toHaveBeenCalledWith(false);

    const retryButton = findAll(actionTree({ gameState: { phase: 'MOVE_ASSAM_ROLL' }, errorMsg: 'Roll rejected' }).tree, node => node.type === 'button')[0];
    retryButton.props.onClick();
    expect(socketHarness.emit).toHaveBeenCalledTimes(2);
});

test('Marrakech reduced-motion CSS removes the dice tumble without hiding roll feedback', () => {
    const css = readFileSync(new URL('../../../platform/web/src/components/game/chromeTheme.css', import.meta.url), 'utf8');

    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?\[data-chrome="marrakech"\][\s\S]*?animation: none !important;/);
});

test('interactive Dice is an accessible disabled button while display Dice remains inert', () => {
    const interactive = Dice({ t: marrakechCopy('en'), value: 4, isRolling: true, onClick: vi.fn() });
    const displayOnly = Dice({ value: 2, isRolling: false });

    expect(interactive).toMatchObject({ type: 'button', props: { type: 'button', disabled: true } });
    expect(interactive.props['aria-label']).toContain('Rolling');
    expect(interactive.props.className).toContain('bg-transparent');
    expect(displayOnly.type).toBe('div');
    expect(displayOnly.props.onClick).toBeUndefined();
    expect(displayOnly.props.type).toBeUndefined();
});

test('Marrakech dice and tax layouts keep their previous-roll slots in normal flow', () => {
    const tax = actionTree({ gameState: { phase: 'PAY_TAX', latestDiceRoll: 3 } }).tree;
    const rug = actionTree({ gameState: { phase: 'PLACE_RUG', latestDiceRoll: 3 } }).tree;
    const classes = [tax, rug].flatMap(tree => findAll(tree, node => typeof node.props?.className === 'string')
        .map(node => node.props.className));

    expect(classes.some(className => className.includes('-mt-[65px]') || className.includes('-mt-[25px]'))).toBe(false);
});
