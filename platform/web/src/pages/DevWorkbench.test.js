import { afterEach, expect, test, vi } from 'vitest';

const roster = vi.hoisted(() => ({ config: undefined }));
afterEach(() => { roster.config = undefined; });

vi.mock('react', () => ({
    useMemo: fn => fn(),
    useState: initial => [initial, vi.fn()],
}));
vi.mock('lucide-react', () => Object.fromEntries(
    ['ArrowLeft', 'ChevronDown', 'Eye', 'Film', 'Radio', 'Search', 'Users', 'Wrench']
        .map(name => [name, () => null]),
));
vi.mock('../components/ThemeToggle', () => ({ default: () => null }));
vi.mock('@shared/game-registry', () => ({
    GAME_REGISTRY: [
        { id: 'treasure-hunt', name_en: 'Treasure Hunt', name_ch: '寻宝游戏', icon: '🗺️', enabled: true },
        { id: 'marrakech', name_en: 'Marrakech', name_ch: '马拉喀什', icon: '🧞', enabled: true },
        { id: 'catan', name_en: 'Catan', name_ch: '卡坦岛', icon: '🏜️', enabled: true },
    ],
}));
vi.mock('../lib/dev/devRegistry.js', () => {
    const scenarios = [{
        gameId: 'catan', gameName: '卡坦岛', gameNameEn: 'Catan', gameNameCh: '卡坦岛',
        gameIcon: '🏜️', id: 'mid-game', label: 'Mid game', description: 'State',
        seats: ['You', 'Mira', 'Taro', 'Amina'].map(name => ({ name })), seed: { state: () => ({}) },
        get playerCount() { return roster.config; },
    }];
    return {
        listScenarios: () => scenarios,
        filterScenarios: values => values,
        getScenarioModes: () => ['view'],
        getScenarioPlayerLimits: scenario => scenario.playerCount ?? { min: scenario.seats.length, max: scenario.seats.length },
    };
});

import DevWorkbench from './DevWorkbench.jsx';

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

function textOf(element) {
    if (Array.isArray(element)) return element.map(textOf).join('');
    if (element == null || typeof element === 'boolean') return '';
    if (typeof element === 'string' || typeof element === 'number') return String(element);
    const children = element.props?.children;
    return (Array.isArray(children) ? children : [children]).map(textOf).join('');
}

test('lists every registered game in English', () => {
    const tree = DevWorkbench();
    const gameLabel = findAll(tree, node => node.type === 'label' && textOf(node).includes('Game'))[0];
    const options = findAll(gameLabel, node => node.type === 'option').map(textOf);

    expect(options).toEqual(['All games', 'Treasure Hunt', 'Marrakech', 'Catan']);
});

test('shows both names in the game heading', () => {
    const tree = DevWorkbench();
    const details = findAll(tree, node => node.type === 'details')[0];
    const summary = findAll(details, node => node.type === 'summary')[0];

    expect(details.props.open).toBe(true);
    expect(textOf(summary)).toContain('🏜️卡坦岛 · Catan1');
    expect(summary.props.className).toContain('min-h-11');
});

test('keeps sticky filters flush with the viewport top', () => {
    const tree = DevWorkbench();
    const filters = findAll(tree, node => node.props?.['aria-label'] === 'Scenario filters')[0];

    expect(filters.props.className.split(' ')).toContain('top-0');
});

test('shows the allowed range and original default instead of template count', () => {
    roster.config = { min: 2, max: 4, default: 2 };
    expect(textOf(DevWorkbench())).toContain('2–4 seats · default 2');
});
