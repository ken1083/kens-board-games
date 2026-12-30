import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const roster = vi.hoisted(() => ({ config: undefined }));
afterEach(() => { roster.config = undefined; });

const router = vi.hoisted(() => ({
    params: new URLSearchParams(), setParams: () => {}, locale: 'en',
    navigationType: 'PUSH', empty: false, draft: undefined, setDraft: () => {}, remember: () => {},
    layout: [], ref: undefined, pastFilters: false, setPastFilters: () => {}, filtersNode: undefined,
    closed: undefined, setClosed: () => {},
}));
afterEach(() => {
    router.params = new URLSearchParams(); router.locale = 'en';
    router.navigationType = 'PUSH'; router.empty = false; router.draft = undefined; router.setDraft = () => {}; router.remember = () => {};
    router.layout = []; router.ref = undefined;
    router.pastFilters = false; router.setPastFilters = () => {}; router.filtersNode = undefined;
    router.closed = undefined; router.setClosed = () => {};
});

const observed = {};
beforeEach(() => vi.stubGlobal('IntersectionObserver', class {
    constructor(callback, options) { Object.assign(observed, { callback, options }); }
    observe() {}
    disconnect() {}
}));

vi.mock('react', () => ({
    useMemo: fn => fn(),
    // Three states: collapsed games (initializer), whether the filters are above the screen (boolean) and the search draft.
    useState: initial => {
        if (typeof initial === 'function') return [router.closed ??= initial(), value => router.setClosed(value)];
        if (typeof initial === 'boolean') return [router.pastFilters, value => router.setPastFilters(value)];
        return [router.draft ?? initial, value => router.setDraft(value)];
    },
    useLayoutEffect: effect => { router.layout.push(effect); },
    useRef: initial => (initial === null ? { current: router.filtersNode } : (router.ref ??= { current: initial })),
    useEffect: effect => { effect(); },
}));
vi.mock('react-router', () => ({
    Link: 'a',
    useSearchParams: () => [router.params, router.setParams],
    useLocation: () => ({ search: router.params.size ? `?${router.params}` : '' }),
    useNavigationType: () => router.navigationType,
}));
vi.mock('../core/contexts/LocaleContext.jsx', () => ({
    useLocale: () => ({ locale: router.locale }),
}));
vi.mock('lucide-react', () => Object.fromEntries(
    ['ArrowUp', 'ChevronDown', 'Eye', 'Film', 'Radio', 'Search', 'Users']
        .map(name => [name, () => null]),
));
vi.mock('../components/DevHeader.jsx', () => ({ default: () => null }));
vi.mock('@shared/game-registry', () => ({
    GAME_REGISTRY: [
        { id: 'treasure-hunt', name_en: 'Treasure Hunt', name_ch: '寻宝游戏', icon: '🗺️', enabled: true },
        { id: 'marrakech', name_en: 'Marrakech', name_ch: '马拉喀什', icon: '🧞', enabled: true },
        { id: 'catan', name_en: 'Catan', name_ch: '卡坦岛', icon: '🏜️', enabled: true },
    ],
}));
vi.mock('../lib/dev/devRegistry.js', async importOriginal => {
    const scenarios = [{
        gameId: 'catan', gameName: { en: 'Catan', 'zh-CN': '卡坦岛', 'zh-TW': '卡坦島' },
        gameIcon: '🏜️', id: 'mid-game', description: 'State', stage: 'end', topics: ['layout'],
        label: { en: 'Mid game', 'zh-CN': '中局', 'zh-TW': '中局（繁）' },
        seats: ['You', 'Mira', 'Taro', 'Amina'].map(name => ({ name })), seed: { state: () => ({}) },
        get playerCount() { return roster.config; },
    }];
    return {
        ...await importOriginal(),
        listScenarios: () => scenarios,
        filterScenarios: values => (router.empty ? [] : values),
        getScenarioModes: () => ['view'],
        getScenarioPlayerLimits: scenario => scenario.playerCount ?? { min: scenario.seats.length, max: scenario.seats.length },
        // Test-local lookup; the real fallback order is covered in localizeScenarioText.test.mjs.
        localizeScenarioText: (value, locale) => (typeof value === 'string' ? value : value?.[locale] ?? ''),
        rememberWorkbenchSearch: search => router.remember(search),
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
    router.locale = 'zh-CN';
    const tree = DevWorkbench();
    const details = findAll(tree, node => node.type === 'details' && !('data-tag-guide' in node.props))[0];
    const summary = findAll(details, node => node.type === 'summary')[0];

    expect(details.props.open).toBe(true);
    expect(textOf(summary)).toContain('🏜️卡坦岛 · Catan1');
    expect(summary.props.className).toContain('min-h-11');
});

test('filters scroll away with the page', () => {
    const filters = findAll(DevWorkbench(), node => node.props?.['aria-label'] === 'Scenario filters')[0];
    expect(filters.props.className).not.toMatch(/sticky|fixed/);
});

test('the Filters button shows only once the filters are above the screen', () => {
    const states = [];
    router.setPastFilters = value => states.push(value);
    DevWorkbench();
    observed.callback([{ isIntersecting: true }]);
    observed.callback([{ isIntersecting: false }]);
    expect(states).toEqual([false, true]);
    // On a short screen the filters start below the fold; without this margin, jumping past them never fires.
    expect(observed.options.rootMargin).toBe('0px 0px 1000000px 0px');

    const button = () => findAll(DevWorkbench(), node => node.type === 'button' && textOf(node).includes('Back to filters'));
    expect(button()).toHaveLength(0);
    router.pastFilters = true;
    expect(button()).toHaveLength(1);
});

test('the Filters button scrolls to the filters and moves focus there', () => {
    const calls = [];
    router.filtersNode = { scrollIntoView: () => calls.push('scroll'), focus: options => calls.push(options) };
    router.pastFilters = true;
    findAll(DevWorkbench(), node => node.type === 'button' && textOf(node).includes('Back to filters'))[0].props.onClick();
    expect(calls).toEqual(['scroll', { preventScroll: true }]);
});

test('shows the allowed range and original default instead of template count', () => {
    roster.config = { min: 2, max: 4, default: 2 };
    expect(textOf(DevWorkbench())).toContain('2–4 seats · default 2');
});

const chip = (tree, text) => findAll(tree, node => node.type === 'button' && textOf(node) === text)[0];

test('chips reflect the URL filters', () => {
    router.params = new URLSearchParams('topic=layout&stage=end');
    const tree = DevWorkbench();
    expect(chip(tree, 'Layout').props['aria-pressed']).toBe(true);
    expect(chip(tree, 'End game').props['aria-pressed']).toBe(true);
    expect(chip(tree, 'Rules').props['aria-pressed']).toBe(false);
});

test('each tag type has its name in one column and all its tags in the other', () => {
    for (const [name, count] of [['Stage', 4], ['Topic', 6], ['Source', 2]]) {
        const row = findAll(DevWorkbench(), node => node.props?.role === 'group' && node.props['aria-label'] === name)[0];
        const [label, tags, ...rest] = row.props.children;
        expect(row.props.className, name).toContain('grid-cols-[3rem_minmax(0,1fr)]');
        expect([textOf(label), findAll(tags, node => node.type === 'button').length, rest.length]).toEqual([name, count, 0]);
    }
});

test('each tag type has its own colour and the mode badges keep theirs', () => {
    router.params = new URLSearchParams('topic=layout&stage=end&source=constructed');
    const tree = DevWorkbench();
    expect(chip(tree, 'End game').props.className).toContain('bg-violet-600');
    expect(chip(tree, 'Layout').props.className).toContain('bg-rose-600');
    expect(chip(tree, 'Constructed').props.className).toContain('bg-slate-700');
    const badge = name => findAll(tree, node => node.type === 'span' && node.props.title && textOf(node) === name)[0];
    expect(badge('End game').props.className).toContain('text-violet-700');
    expect(badge('Layout').props.className).toContain('text-rose-700');
    expect(badge('Constructed').props.className).toContain('text-slate-700');
    expect(textOf(findAll(tree, node => node.type === 'span' && String(node.props.className).includes('text-sky-700'))[0])).toContain('View');
});

test('chips and badges explain their tag on hover in the page language', () => {
    router.locale = 'zh-TW';
    const tree = DevWorkbench();
    expect(chip(tree, '版面').props.title).toBe('版面、長名字、窄螢幕與寬螢幕');
    expect(chip(tree, '其他').props.title).toMatch(/共用房間介面/);
    const badge = findAll(tree, node => node.type === 'span' && textOf(node) === '終局')[0];
    expect(badge.props.title).toBe('最後幾輪、計分與結果');
});

test('modes are named in the page language in badges, links and the filter', () => {
    router.locale = 'zh-CN';
    const tree = DevWorkbench();
    const options = findAll(tree, node => node.type === 'option' && ['view', 'animate', 'live'].includes(node.props.value));
    expect(options.map(textOf)).toEqual(['查看', '逐帧', '实战']);
    expect(textOf(findAll(tree, node => node.type === 'span' && String(node.props.className).includes('text-sky-700'))[0])).toContain('查看');
    expect(textOf(findAll(tree, node => String(node.props?.to).includes('mode=view'))[0])).toContain('查看');
});

test('the game filter names games in the page language', () => {
    router.locale = 'zh-TW';
    const option = findAll(DevWorkbench(), node => node.type === 'option' && node.props.value === 'catan')[0];
    expect(textOf(option)).toBe('卡坦島');
});

test('a tag guide lists every tag with its explanation for touch screens', () => {
    const guide = findAll(DevWorkbench(), node => node.type === 'details' && 'data-tag-guide' in node.props)[0];
    expect(textOf(findAll(guide, node => node.type === 'summary')[0])).toBe('Tag guide');
    expect(findAll(guide, node => node.type === 'dt')).toHaveLength(12);
    expect(textOf(guide)).toContain('Replays real actions through the engine');
    const lists = findAll(guide, node => node.type === 'dl');
    expect(lists).toHaveLength(3);
    for (const list of lists) {
        // Only dt/dd groups are valid inside a dl, so the group name sits outside and labels it.
        expect(findAll(list, node => node.type === 'p')).toHaveLength(0);
        expect(findAll(guide, node => node.props?.id === list.props['aria-labelledby'])).toHaveLength(1);
    }
});

test('pressing an active chip removes its filter from the URL', () => {
    router.params = new URLSearchParams('topic=layout&stage=end');
    router.setParams = vi.fn();
    chip(DevWorkbench(), 'Layout').props.onClick();
    const next = router.setParams.mock.calls[0][0];
    expect(next.has('topic')).toBe(false);
    expect(next.get('stage')).toBe('end');
});

test('cards and badges follow the selected locale', () => {
    router.locale = 'zh-TW';
    const text = textOf(DevWorkbench());
    expect(text).toContain('中局（繁）');
    expect(text).toContain('終局');
    expect(text).toContain('版面');
    expect(text).toContain('人工建構');
});

const searchInput = tree => findAll(tree, node => node.type === 'input' && node.props.type === 'search')[0];

test('the search box shows its local draft, not the URL value', () => {
    router.params = new URLSearchParams('q=ab');
    router.draft = 'aXb';
    expect(searchInput(DevWorkbench()).props.value).toBe('aXb');
});

test('typing updates the draft and replaces the URL query', () => {
    const drafts = []; const writes = [];
    router.setDraft = value => drafts.push(value);
    router.setParams = (next, options) => writes.push([`${next}`, options]);
    searchInput(DevWorkbench()).props.onChange({ target: { value: 'aXb' } });
    expect(drafts).toEqual(['aXb']);
    expect(writes).toEqual([['q=aXb', { replace: true }]]);
});

test('browser back or forward copies the URL query into the draft; typing does not', () => {
    const drafts = [];
    router.setDraft = value => drafts.push(value);
    router.params = new URLSearchParams('q=old');
    router.navigationType = 'REPLACE';
    DevWorkbench();
    expect(drafts).toEqual([]);
    router.navigationType = 'POP';
    DevWorkbench();
    expect(drafts).toEqual(['old']);
});

test('clear filters also empties the search draft', () => {
    const drafts = [];
    router.setDraft = value => drafts.push(value);
    router.setParams = () => {};
    router.empty = true;
    const clear = findAll(DevWorkbench(), node => node.type === 'button' && textOf(node) === 'Clear filters')[0];
    clear.props.onClick();
    expect(drafts).toEqual(['']);
});

test('opening a scenario remembers the current filters for the return links', () => {
    const remembered = [];
    router.remember = search => remembered.push(search);
    router.params = new URLSearchParams('topic=layout');
    vi.stubGlobal('window', { scrollY: 0, sessionStorage: { setItem: () => {} } });
    const link = findAll(DevWorkbench(), node => node.type === 'a' && String(node.props.to).startsWith('/dev/catan/'))[0];
    link.props.onClick();
    vi.unstubAllGlobals();
    expect(remembered).toEqual(['?topic=layout']);
});

test('restores the saved scroll once per visit, not on later filter changes', () => {
    const scrolls = [];
    vi.stubGlobal('window', { scrollTo: (x, y) => scrolls.push(y), sessionStorage: { getItem: () => '{"y":600,"closed":[]}' } });
    DevWorkbench();
    router.layout.at(-1)();
    router.params = new URLSearchParams('q=a');
    DevWorkbench();
    router.layout.at(-1)();
    vi.unstubAllGlobals();
    expect(scrolls).toEqual([600]);
});

test('collapsed games stay collapsed when you come back from a scenario', () => {
    const store = new Map();
    vi.stubGlobal('window', { scrollY: 900, sessionStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) } });
    const game = () => findAll(DevWorkbench(), node => node.type === 'details' && node.props.onToggle)[0];
    expect(game().props.open).toBe(true);
    router.setClosed = update => { router.closed = update(router.closed); };
    game().props.onToggle({ currentTarget: { open: false } });
    expect(game().props.open).toBe(false);
    findAll(DevWorkbench(), node => node.type === 'a' && String(node.props.to).startsWith('/dev/catan/'))[0].props.onClick();

    router.closed = undefined; // a new visit reads what the last one saved
    expect(game().props.open).toBe(false);
    game().props.onToggle({ currentTarget: { open: true } });
    expect(game().props.open).toBe(true);
    vi.unstubAllGlobals();
});

test('the design pages are plain links below the filters, in the selected locale', () => {
    router.locale = 'zh-TW';
    const tree = DevWorkbench();
    const section = findAll(tree, node => node.type === 'nav' && 'data-design-pages' in node.props)[0];
    expect(textOf(section)).toContain('設計頁面');
    const order = findAll(tree, node => node === section || node.props?.['aria-label'] === '場景篩選');
    expect(order.at(-1)).toBe(section);
    const links = findAll(section, node => node.type === 'a');
    expect(links.map(link => link.props.to)).toContain('/dev-ui/rules/formats');
    expect(links.map(textOf).join(' ')).toContain('規則 · 文字格式');
});

test('the game heading follows the locale and adds the English name only for Chinese', () => {
    const heading = () => {
        const details = findAll(DevWorkbench(), node => node.type === 'details' && !('data-tag-guide' in node.props))[0];
        return textOf(findAll(details, node => node.type === 'summary')[0]);
    };
    router.locale = 'zh-TW';
    expect(heading()).toContain('卡坦島 · Catan');
    router.locale = 'en';
    expect(heading()).toContain('Catan1');
    expect(heading()).not.toMatch(/卡坦|Catan · Catan/);
});

test('the page chrome follows the locale', () => {
    router.locale = 'zh-TW';
    const tree = DevWorkbench();
    expect(textOf(findAll(tree, node => node.type === 'h1')[0])).toBe('場景工作台');
    expect(findAll(tree, node => node.type === 'option').map(textOf)).toContain('全部遊戲');
});
