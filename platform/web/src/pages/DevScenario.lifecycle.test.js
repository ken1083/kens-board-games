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
vi.mock('../lib/dev/devRegistry.js', () => ({
    assignIds: () => ['viewer', 'other'],
    findCanonicalGame: () => harness.game,
    getScenario: () => harness.scenario,
    getScenarioModes: () => ['view', 'animate', 'live'],
    getInitialScenarioFrameIndex: () => 0,
    normalizeScenarioSearchParams: (_scenario, params) => ({ params, options: {
        mode: params.get('mode'), seat: params.get('seat'), speed: 700,
    } }),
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
