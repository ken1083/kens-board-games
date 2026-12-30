import { afterEach, expect, test, vi } from 'vitest';

// `menu` is the pop-up that is open and `layout` the toolbar variant for the screen.
const start = vi.hoisted(() => () => ({ prefs: { corner: 'bl', bar: true }, menu: 'panel', layout: 'desk', saved: [], set: [], locale: 'en' }));
const dock = vi.hoisted(() => ({}));
Object.assign(dock, start());
afterEach(() => { Object.assign(dock, start()); });

vi.mock('react', () => ({
    useState: init => [typeof init === 'function' ? init() : dock.menu, value => dock.set.push(value)],
    useSyncExternalStore: () => dock.layout,
    useEffect: () => {},
    useRef: () => ({ current: null }),
}));

vi.mock('lucide-react', () => ({
    ChevronLeft: () => null,
    ChevronRight: () => null,
    Eye: () => null,
    LayoutGrid: () => null,
    Pause: () => null,
    Play: () => null,
    RotateCcw: () => null,
    Wrench: () => null,
}));

vi.mock('../core/contexts/LocaleContext.jsx', () => ({ useLocale: () => ({ locale: dock.locale }) }));
vi.mock('../lib/dev/devRegistry.js', async importOriginal => ({
    ...await importOriginal(),
    localizeScenarioText: (value, locale) => (typeof value === 'string' ? value : value?.[locale] ?? ''),
    workbenchReturnPath: () => '/dev?topic=layout',
    readDockPrefs: () => dock.prefs,
    saveDockPrefs: (gameId, prefs) => dock.saved.push([gameId, prefs]),
}));

import { DevScenarioControls } from './DevScenarioControls.jsx';

function findAll(element, predicate, found = []) {
    if (element == null || typeof element !== 'object') return found;
    if (predicate(element)) found.push(element);
    const children = element.props?.children;
    for (const child of [children].flat(Infinity)) {
        findAll(child, predicate, found);
    }
    return found;
}
const toggle = tree => findAll(tree, node => node.type === 'button' && 'aria-expanded' in node.props)[0];
const byId = (tree, id) => findAll(tree, node => node.props?.id === id)[0];
const buttonsIn = (tree, label) => findAll(byLabel(tree, label), node => node.type === 'button');
const byLabel = (tree, label) => findAll(tree, node => node.props?.['aria-label'] === label)[0];
const field = (tree, name) => findAll(tree, node => node.type === 'input' && node.props.name === name)[0];
const animateProps = {
    scenario: { gameId: 'catan', gameName: 'Catan', label: 'Roll', seats: [{ name: 'You' }], seedable: true },
    mode: 'animate', seat: 0, speed: 900, availableModes: ['view', 'animate'],
    frameIndex: 1, frameCount: 3, isPlaying: false,
    onOptionsChange: vi.fn(), onRestart: vi.fn(), onSeek: vi.fn(), onPlay: vi.fn(), onPause: vi.fn(),
};

test('the wrench names the active scenario', () => {
    const tree = DevScenarioControls({ ...animateProps, scenario: { ...animateProps.scenario, gameName: 'For Sale', label: 'Buying: your turn' } });
    expect(toggle(tree).props.title).toBe('DEV · For Sale · Buying: your turn · Animate');
});

test.each([['phone', 'min-h-11', 'min-w-11'], ['wide', 'min-h-11', 'min-w-11'], ['desk', 'min-h-8', 'min-w-8']])('every control on %s is at least %s', (layout, height, width) => {
    dock.layout = layout;
    for (const menu of ['panel', 'seats']) {
        dock.menu = menu;
        const targets = findAll(DevScenarioControls(animateProps), node => ['button', 'input'].includes(node.type) || node.props?.to);
        expect(targets.length).toBeGreaterThan(5);
        for (const { type, props } of targets) {
            expect(props.className).toContain(height);
            if (type === 'button') expect(props.className).toContain(width);
        }
    }
});

test('playback buttons invoke the frame controls', () => {
    const onSeek = vi.fn();
    const onPlay = vi.fn();
    const tree = DevScenarioControls({
        scenario: { gameName: 'Catan', label: 'Roll', seats: [{ name: 'You' }] },
        mode: 'animate', seat: 0, speed: 900, availableModes: ['view', 'animate'],
        frameIndex: 1, frameCount: 3, isPlaying: false,
        onOptionsChange: vi.fn(), onRestart: vi.fn(), onSeek, onPlay, onPause: vi.fn(),
    });

    findAll(tree, node => node.props?.['aria-label'] === 'Previous frame')[0].props.onClick();
    findAll(tree, node => node.props?.['aria-label'] === 'Play')[0].props.onClick();
    findAll(tree, node => node.props?.['aria-label'] === 'Next frame')[0].props.onClick();

    expect(onSeek.mock.calls).toEqual([[0], [2]]);
    expect(onPlay).toHaveBeenCalledOnce();
});

const liveProps = {
    scenario: { gameName: 'Catan', label: 'Live', seats: [{ name: 'You' }, { name: 'Bot' }] },
    mode: 'live', seat: 0, speed: 700, availableModes: ['view', 'live'],
    frameIndex: 0, frameCount: 1, isPlaying: false,
    onOptionsChange: vi.fn(), onRestart: vi.fn(), onSeek: vi.fn(), onPlay: vi.fn(), onPause: vi.fn(),
};

test.each(['desk', 'wide'])('live mode fixes the perspective to the host and says why (%s)', layout => {
    dock.layout = layout;
    dock.menu = layout === 'desk' ? 'panel' : 'seats';
    const tree = DevScenarioControls(liveProps);
    expect(buttonsIn(tree, 'Perspective').map(node => [node.props['aria-pressed'], node.props.disabled])).toEqual([[true, false], [false, true], [false, true]]);
    expect(findAll(tree, node => node.props?.children === 'Live always plays as seat 1.')).toHaveLength(1);
});

test('pressed buttons look pressed: the state variant outranks the base colours', () => {
    const tree = DevScenarioControls(animateProps);
    expect(byLabel(tree, 'Dock bottom left').props.className).toContain('aria-pressed:border-emerald-400');
    for (const node of buttonsIn(tree, 'Perspective')) expect(node.props.className).toContain('aria-pressed:border-emerald-400');
});

const ranged = { ...animateProps, scenario: { ...animateProps.scenario, seats: [{ name: 'A' }, { name: 'B' }], playerCount: { min: 1, max: 2 }, description: 'Why' } };
const inBar = {
    desk: ['Previous frame', 'Play', 'Next frame', 'Frame', 'Perspective', 'Mode', 'Restart'],
    wide: ['Previous frame', 'Play', 'Next frame', 'Perspective: 1 A', 'Mode', 'Restart'],
    phone: ['Previous frame', 'Play', 'Next frame', 'Perspective: 1 A'],
};
const everything = ['Previous frame', 'Play', 'Next frame', 'Frame', 'Mode', 'Restart', 'Player count', 'Dock position'];

test.each(Object.keys(inBar))('the %s bar shows its own controls and one tap on the wrench brings the rest', layout => {
    Object.assign(dock, { layout, menu: '' });
    const bar = DevScenarioControls(ranged);
    for (const label of inBar[layout]) expect(byLabel(bar, label), label).toBeDefined();
    expect(byId(bar, 'dev-scenario-panel')).toBeUndefined();
    expect(byLabel(bar, 'Player count') ?? field(bar, 'seed') ?? field(bar, 'speed')).toBeUndefined();
    expect(toggle(bar).props).toMatchObject({ 'aria-expanded': false, 'aria-controls': 'dev-scenario-panel' });
    toggle(bar).props.onClick();
    expect(dock.set).toEqual(['panel']);

    dock.menu = 'panel';
    const open = DevScenarioControls(ranged);
    for (const label of everything) expect(findAll(open, node => node.props?.['aria-label'] === label), `${layout} offers ${label} once`).toHaveLength(1);
    expect(field(open, 'seed') && field(open, 'speed')).toBeDefined();
    expect(findAll(open, node => node.props?.['data-dev-description'] !== undefined)).toHaveLength(1);
});

test('the wrench cycles from minimised to one row to full and back', () => {
    const click = (bar, menu) => {
        Object.assign(dock, { prefs: { corner: 'bl', bar }, menu, saved: [], set: [] });
        const tree = DevScenarioControls(animateProps);
        const { 'aria-expanded': expanded, onClick } = toggle(tree).props;
        onClick();
        return { controls: findAll(tree, node => ['button', 'input'].includes(node.type)).length, expanded, set: dock.set, saved: dock.saved };
    };
    const [row, minimised] = [{ corner: 'bl', bar: true }, { corner: 'bl', bar: false }];
    expect(click(false, '')).toEqual({ controls: 1, expanded: false, set: ['', row], saved: [['catan', row]] });
    expect(click(true, '')).toMatchObject({ expanded: false, set: ['panel'], saved: [] });
    expect(click(true, 'panel')).toMatchObject({ expanded: true, set: ['', minimised], saved: [['catan', minimised]] });
    expect(click(true, 'seats')).toMatchObject({ expanded: false, set: ['panel'], saved: [] });
});

test.each(['wide', 'phone'])('on %s the seat button opens a list with full names, and choosing closes it', layout => {
    const onOptionsChange = vi.fn();
    Object.assign(dock, { layout, menu: '' });
    const seatButton = byLabel(DevScenarioControls(ranged), 'Perspective: 1 A');
    expect(seatButton.props).toMatchObject({ 'aria-expanded': false, 'aria-controls': 'dev-scenario-seats' });
    seatButton.props.onClick();
    expect(dock.set).toEqual(['seats']);
    dock.menu = 'seats';
    const open = DevScenarioControls({ ...ranged, onOptionsChange });
    expect(byId(open, 'dev-scenario-panel')).toBeUndefined();
    const seats = buttonsIn(open, 'Perspective');
    expect(seats.map(node => node.props['aria-label'])).toEqual(['1 A', '2 B', 'Spectator']);
    seats[1].props.onClick();
    expect(onOptionsChange).toHaveBeenCalledWith({ seat: 1 });
    expect(dock.set.at(-1)).toBe('');
});

test('a list left open while the window widens to desktop does not stay behind', () => {
    Object.assign(dock, { layout: 'desk', menu: 'seats' });
    expect(byId(DevScenarioControls(ranged), 'dev-scenario-seats')).toBeUndefined();
});

test('Escape closes an open pop-up without reaching the game', () => {
    const event = { key: 'Escape', stopPropagation: vi.fn() };
    DevScenarioControls(animateProps).props.onKeyDown(event);
    expect(dock.set).toEqual(['']);
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    dock.menu = '';
    DevScenarioControls(animateProps).props.onKeyDown(event);
    expect(dock.set).toEqual(['']);
    expect(event.stopPropagation).toHaveBeenCalledOnce();
});

test('controls that would do nothing stay hidden', () => {
    const plain = { ...animateProps.scenario, seedable: undefined };
    expect(field(DevScenarioControls({ ...animateProps, scenario: plain }), 'seed')).toBeUndefined();
    expect(field(DevScenarioControls({ ...animateProps, scenario: plain, seed: 42 }), 'seed')).toBeDefined(); // clearable when a link carries one
    expect(field(DevScenarioControls({ ...animateProps, frameCount: 1, mode: 'view' }), 'speed')).toBeUndefined();
    expect(field(DevScenarioControls({ ...animateProps, frameCount: 1, mode: 'live' }), 'speed')).toBeDefined(); // bots use it
    expect(byLabel(DevScenarioControls({ ...animateProps, availableModes: ['view'] }), 'Mode')).toBeUndefined();
});

test('the panel speaks the page language', () => {
    dock.locale = 'zh-TW';
    const tree = DevScenarioControls({ ...animateProps, scenario: { ...animateProps.scenario, seats: [{ name: 'A' }, { name: 'B' }],
        playerCount: { min: 1, max: 2, reason: { en: 'why', 'zh-CN': '原因', 'zh-TW': '理由' } } } });
    for (const label of ['視角', '玩家人數', '面板位置', '下一格', '播放', '模式', '重新開始']) expect(byLabel(tree, label), label).toBeDefined();
    expect(buttonsIn(tree, '模式').map(node => node.props.children)).toEqual(['檢視', '逐格']);
    expect(toggle(tree).props.title).toMatch(/· 逐格$/);
    expect(buttonsIn(tree, '視角').at(-1).props['aria-label']).toBe('觀戰者');
    expect(findAll(tree, node => node.props?.id === 'dev-player-count-reason')[0].props.children).toBe('理由');
});

test('the desktop bar switches between every seat and a spectator', () => {
    const onOptionsChange = vi.fn();
    const longName = 'Alexandria Montgomery-Featherstone';
    const tree = DevScenarioControls({
        scenario: { seats: [{ name: 'You' }, { name: longName }] },
        mode: 'view', seat: 1, availableModes: ['view'], onOptionsChange,
    });
    const buttons = buttonsIn(tree, 'Perspective');
    expect(buttons.map(node => node.props['aria-pressed'])).toEqual([false, true, false]);
    expect(buttons[1].props.title).toBe(`2 ${longName}`);
    buttons[0].props.onClick();
    buttons[2].props.onClick();
    expect(onOptionsChange.mock.calls).toEqual([[{ seat: 0 }], [{ seat: 'spectator' }]]);
});

test('player count buttons cover the range and mark the current count', () => {
    const onOptionsChange = vi.fn();
    const tree = DevScenarioControls({
        scenario: { seats: [{ name: 'A' }, { name: 'B' }], playerCount: { min: 2, max: 4 } },
        mode: 'view', seat: 0, players: 2, availableModes: ['view'], onOptionsChange,
    });
    const buttons = findAll(byLabel(tree, 'Player count'), node => node.type === 'button');
    expect(buttons.map(node => [node.props.children, node.props['aria-pressed']])).toEqual([[2, true], [3, false], [4, false]]);
    buttons[1].props.onClick();
    expect(onOptionsChange).toHaveBeenCalledWith({ players: 3 });
});

test('a fixed player count needs no control', () => {
    const tree = DevScenarioControls({
        scenario: { seats: [{ name: 'A' }, { name: 'B' }] },
        mode: 'view', seat: 0, availableModes: ['view'],
    });
    expect(byLabel(tree, 'Player count')).toBeUndefined();
});

test.each(['seed', 'speed'])('%s applies a whole number on Enter or blur, not on every key', key => {
    const onOptionsChange = vi.fn();
    const input = field(DevScenarioControls({ ...animateProps, seed: 900, onOptionsChange }), key);
    expect(input.props.onChange).toBeUndefined();
    const typed = value => ({ value, get validity() { return { valid: Number(this.value) >= 0 }; } });
    const leave = value => { const target = typed(value); input.props.onBlur({ currentTarget: target }); return String(target.value); };
    input.props.onKeyDown({ key: '1', currentTarget: typed('1') });
    leave('900'); // unchanged
    expect(leave('-5')).toBe('900'); // rejected: the field shows the value in use
    expect(onOptionsChange).not.toHaveBeenCalled();
    leave('1500');
    input.props.onKeyDown({ key: 'Enter', currentTarget: typed('0700') }); // no blur, so focus stays; the URL gets a plain number
    leave('');
    expect(onOptionsChange.mock.calls).toEqual([[{ [key]: '1500' }], [{ [key]: '700' }], [{ [key]: '' }]]);
});

test('a number field follows its value without losing what is being typed', () => {
    const attach = (node, seed) => field(DevScenarioControls({ ...animateProps, seed }), 'seed').props.ref(node);
    const node = { dataset: {}, value: '' };
    attach(node, 7);
    expect(node.value).toBe('7');
    node.value = '12'; // typing while playback re-renders the panel
    attach(node, 7);
    expect(node.value).toBe('12');
    attach(node, undefined);
    expect(node.value).toBe('');
});

test('the slider seeks and shows only when there are frames', () => {
    const onSeek = vi.fn();
    const slider = byLabel(DevScenarioControls({ ...animateProps, onSeek }), 'Frame');
    expect(slider.props).toMatchObject({ type: 'range', min: 0, max: 2, value: 1, 'aria-valuetext': '2 / 3' });
    slider.props.onChange({ target: { value: '2' } });
    expect(onSeek).toHaveBeenCalledWith(2);
    expect(byLabel(DevScenarioControls({ ...animateProps, frameCount: 1 }), 'Frame')).toBeUndefined();
});

test('the panel says what the scenario is for, when it has a description', () => {
    const described = { ...animateProps, scenario: { ...animateProps.scenario, description: { en: 'Roll and check production.' } } };
    const text = tree => findAll(tree, node => node.props?.['data-dev-description'] !== undefined).map(node => node.props.children);
    expect(text(DevScenarioControls(described))).toEqual(['Roll and check production.']);
    expect(text(DevScenarioControls(animateProps))).toEqual([]);
});

test.each([{ min: 2, max: 3 }])('explains constrained fixture player counts %j', limits => {
    const reason = 'This fixture compares the two original roles.';
    const tree = DevScenarioControls({
        scenario: { seats: [{ name: 'A' }, { name: 'B' }], playerCount: { ...limits, reason } },
        mode: 'view', seat: 0, availableModes: ['view'],
    });
    const explanation = findAll(tree, node => node.props?.children === reason)[0];
    expect(explanation).toBeDefined();
    const players = findAll(tree, node => node.props?.['aria-label'] === 'Player count')[0];
    expect(players.props['aria-describedby']).toBe(explanation.props.id);
});

test('the dock title uses the localized scenario label', () => {
    const tree = DevScenarioControls({
        scenario: { gameName: 'Catan', label: { en: 'Roll', 'zh-CN': '掷骰', 'zh-TW': '擲骰' }, seats: [{ name: 'You' }] },
        mode: 'view', seat: 0, speed: 700, availableModes: ['view'], frameIndex: 0, frameCount: 1, isPlaying: false,
        onOptionsChange: vi.fn(), onRestart: vi.fn(), onSeek: vi.fn(), onPlay: vi.fn(), onPause: vi.fn(),
    });
    expect(toggle(tree).props.title).toContain('Roll');
});

test('the dock title names the game in the page language', () => {
    const tree = DevScenarioControls({
        scenario: { gameName: { en: 'Catan', 'zh-CN': '卡坦岛', 'zh-TW': '卡坦島' }, label: 'Roll', seats: [{ name: 'You' }] },
        mode: 'view', seat: 0, speed: 700, availableModes: ['view'], frameIndex: 0, frameCount: 1, isPlaying: false,
        onOptionsChange: vi.fn(), onRestart: vi.fn(), onSeek: vi.fn(), onPlay: vi.fn(), onPause: vi.fn(),
    });
    expect(toggle(tree).props.title).toBe('DEV · Catan · Roll · View');
});

test('the Workbench link returns to the remembered filters', () => {
    const tree = DevScenarioControls({
        scenario: { gameName: 'For Sale', label: 'x', seats: [{ name: 'You' }, { name: 'Mira' }] },
        mode: 'view', seat: 0, seed: 7, speed: 900, availableModes: ['view'],
        frameIndex: 0, frameCount: 1, isPlaying: false,
        onOptionsChange: vi.fn(), onRestart: vi.fn(), onSeek: vi.fn(), onPlay: vi.fn(), onPause: vi.fn(),
    });
    const link = findAll(tree, node => node.props?.to)[0];
    expect(link.props.to).toBe('/dev?topic=layout');
});

test('the dock moves to the chosen corner and remembers it', () => {
    dock.prefs = { corner: 'tr', bar: true };
    const tree = DevScenarioControls(animateProps);
    expect(tree.props.className).toContain('top-3 right-3');
    const corner = byLabel(tree, 'Dock bottom left');
    expect(corner.props['aria-pressed']).toBe(false);
    expect(byLabel(tree, 'Dock top right').props['aria-pressed']).toBe(true);
    corner.props.onClick();
    expect(dock.saved).toEqual([['catan', { corner: 'bl', bar: true }]]);
});

test('a bottom-right dock clears the mobile game hub button and keeps its menu on short screens', () => {
    dock.prefs = { corner: 'br', bar: true };
    const tree = DevScenarioControls(animateProps);
    expect(tree.props.className).toContain('bottom-24');
    // 96px offset + 54px bar + 4px gap + 12px margin ≈ 10.5rem must stay on screen below xl.
    expect(byId(tree, 'dev-scenario-panel').props.className).toContain('max-h-[calc(100dvh-10.5rem)]');
});

test('the dock clears game side panels (z-70) and steps aside while the GameHub dialog is open', () => {
    const root = findAll(DevScenarioControls(animateProps), node => node.props?.['data-dev-dock'] !== undefined)[0];
    expect(root.props.className).toContain('z-[80]');
    expect(root.props.className).toContain('[body:has(.gamehub-modal)_&]:hidden');
});
