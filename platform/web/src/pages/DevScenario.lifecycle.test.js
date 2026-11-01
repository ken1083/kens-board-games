import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const harness = vi.hoisted(() => ({
    states: [], refs: [], index: 0, refIndex: 0, layout: [], passive: [],
    params: new URLSearchParams('mode=view&seat=0'), preview: false,
    navigate: vi.fn(),
    scenario: { id: 'sample', seats: [{ name: 'A' }, { name: 'B' }] },
    game: { id: 'for-sale' },
}));

vi.mock('react', () => ({
    useState: initial => {
        const index = harness.index++;
        if (!(index in harness.states)) harness.states[index] = initial;
        return [harness.states[index], value => {
            harness.states[index] = typeof value === 'function' ? value(harness.states[index]) : value;
        }];
    },
    useRef: initial => {
        const index = harness.refIndex++;
        return harness.refs[index] ??= { current: initial };
    },
    useMemo: factory => factory(),
    useEffect: effect => harness.passive.push(effect),
    useLayoutEffect: effect => harness.layout.push(effect),
}));
vi.mock('react-router', () => ({
    Link: () => null,
    useNavigate: () => harness.navigate,
    useParams: () => ({ gameId: 'for-sale', scenarioId: 'sample' }),
    useSearchParams: () => [harness.params, vi.fn()],
}));
vi.mock('lucide-react', () => ({ AlertTriangle: () => null }));
vi.mock('@shared/game-registry', () => ({ getEnabledGames: () => [harness.game] }));
vi.mock('@hooks/useIdentity', () => ({ useIdentity: () => 'viewer' }));
vi.mock('../core/services/socket', () => ({ setPreviewMode: value => { harness.preview = value; } }));
vi.mock('../lib/dev/devRegistry.js', async importOriginal => ({
    ...await importOriginal(),
    findCanonicalGame: () => harness.game,
    getScenario: () => harness.scenario,
    getScenarioModes: () => ['view', 'animate', 'live'],
    getInitialScenarioFrameIndex: () => 0,
}));
vi.mock('../lib/dev/engineRunner.js', () => ({ runScenario: async () => ({ frames: [{ players: [] }] }) }));
vi.mock('../lib/dev/devChannel.js', () => ({ injectInbound: vi.fn() }));
vi.mock('../lib/dev/liveSession.js', () => ({
    scheduleLiveStart: () => vi.fn(), startLiveSession: vi.fn(),
}));
vi.mock('../lib/lazyGameComponent', () => ({ getLazyGameComponent: () => 'board' }));
vi.mock('../components/GameMount', () => ({ default: 'game-mount' }));
vi.mock('../components/DevScenarioControls.jsx', () => ({ DevScenarioControls: 'scenario-controls' }));

import DevScenario from './DevScenario.jsx';

function render() {
    harness.index = harness.refIndex = 0;
    harness.layout = []; harness.passive = [];
    return DevScenario();
}
const gameMount = tree => tree.props.children?.find?.(child => child.type === 'game-mount');

async function loadPreview() {
    render();
    const layoutCleanup = harness.layout[0]?.();
    const scenarioCleanup = harness.passive[0]();
    await Promise.resolve();
    await Promise.resolve();
    return { layoutCleanup, scenarioCleanup, tree: render() };
}

beforeEach(() => {
    harness.states = []; harness.refs = [];
    harness.params = new URLSearchParams('mode=view&seat=0');
    harness.preview = false;
    harness.scenario = {
        id: 'sample', seats: [{ name: 'A' }, { name: 'B' }],
        seed: { state: () => ({}) }, bots: { 1: {} },
    };
    vi.stubGlobal('window', {});
    vi.clearAllMocks();
});

afterEach(() => vi.unstubAllGlobals());

test('preview protection is enabled before child subscriptions mount', () => {
    render();
    harness.layout.forEach(effect => effect());
    // Child passive effects run before the parent scenario-loading effect.
    expect(harness.preview).toBe(true);
});

test('changing seats does not reopen real socket traffic during replay cleanup', async () => {
    const { scenarioCleanup, layoutCleanup, tree } = await loadPreview();
    expect(gameMount(tree)).toBeDefined();
    harness.params = new URLSearchParams('mode=view&seat=spectator');
    expect(gameMount(render())).toBeUndefined();
    scenarioCleanup();
    expect(harness.preview).toBe(true);
    layoutCleanup?.();
    expect(harness.preview).toBe(false);
});

test('changing mode never mounts the old room with the new transport mode', async () => {
    const { tree, scenarioCleanup, layoutCleanup } = await loadPreview();
    expect(gameMount(tree)).toBeDefined();
    harness.params = new URLSearchParams('mode=live&seat=0');
    expect(gameMount(render())).toBeUndefined();
    scenarioCleanup();
    layoutCleanup?.();
    harness.layout.forEach(effect => effect());
    expect(harness.preview).toBe(false);
});

test('preview roster uses actual engine identities and includes the spectator viewer', async () => {
    harness.params = new URLSearchParams('mode=view&seat=spectator');
    harness.scenario.observers = [{ name: 'Ken', isHost: true }, { name: 'Amy', online: false }];
    const { tree, scenarioCleanup } = await loadPreview();
    const room = gameMount(tree).props.initialRoomData;
    expect(room.gameType).toBe('for-sale');
    expect(room.hostId).toBe('viewer');
    expect(room.players.map(member => member.playerId)).toEqual(['dev-seat-0', 'dev-seat-1', 'viewer', 'dev-observer-1']);
    expect(room.players[3].online).toBe(false);
    scenarioCleanup();
});

test.each([undefined, []])('spectator preview includes the viewer with an empty observer fixture: %j', async observers => {
    harness.params = new URLSearchParams('mode=view&seat=spectator');
    harness.scenario.observers = observers;
    const { tree, scenarioCleanup } = await loadPreview();
    const room = gameMount(tree).props.initialRoomData;
    expect(room.players.map(member => member.playerId)).toEqual(['dev-seat-0', 'dev-seat-1', 'viewer']);
    expect(room.hostId).toBe('dev-seat-0');
    scenarioCleanup();
});

test('requested counts build matching engine seats and room members', async () => {
    harness.scenario.seats.push({ name: 'C' }, { name: 'D' });
    harness.scenario.playerCount = { min: 2, max: 4 };
    harness.params = new URLSearchParams('mode=view&seat=0&players=2&observers=3');
    const { tree, scenarioCleanup } = await loadPreview();
    const room = gameMount(tree).props.initialRoomData;
    expect(room.players.filter(p => p.seated).map(p => p.name)).toEqual(['A', 'B']);
    expect(room.players.filter(p => !p.seated)).toHaveLength(3);
    const controls = tree.props.children.find(child => child.type === 'scenario-controls');
    expect(controls.props.scenario.seats).toHaveLength(2);
    expect(controls.props.players).toBe(2);
    expect(controls.props.observers).toBe(3);
    scenarioCleanup();
});
