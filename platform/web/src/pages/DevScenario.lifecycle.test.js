import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const harness = vi.hoisted(() => ({
    states: [], refs: [], index: 0, refIndex: 0, layout: [], passive: [], deps: [],
    params: new URLSearchParams('mode=view&seat=0'), preview: false,
    navigate: vi.fn(), setParams: vi.fn(), showToast: vi.fn(),
    scenario: { id: 'sample', seats: [{ name: 'A' }, { name: 'B' }] },
    game: { id: 'for-sale' },
    frames: [{ players: [] }],
    runKickoff: false,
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
    useEffectEvent: callback => callback,
    useEffect: (effect, deps) => { harness.passive.push(effect); harness.deps.push(deps); },
    useLayoutEffect: effect => harness.layout.push(effect),
}));
vi.mock('react-router', () => ({
    Link: () => null,
    useNavigate: () => harness.navigate,
    useParams: () => ({ gameId: 'for-sale', scenarioId: 'sample' }),
    useSearchParams: () => [harness.params, harness.setParams],
}));
vi.mock('lucide-react', () => ({ AlertTriangle: () => null }));
vi.mock('@shared/game-registry', () => ({ getEnabledGames: () => [harness.game] }));
vi.mock('../core/contexts/LocaleContext.jsx', () => ({ useLocale: () => ({ locale: 'zh-CN' }) }));
vi.mock('../core/contexts/DialogContext', () => ({ useDialog: () => ({ showToast: harness.showToast }) }));
vi.mock('@hooks/useIdentity', () => ({ useIdentity: () => 'viewer' }));
vi.mock('../core/services/socket', () => ({ setPreviewMode: value => { harness.preview = value; } }));
vi.mock('../lib/dev/devRegistry.js', async importOriginal => ({
    ...await importOriginal(),
    findCanonicalGame: () => harness.game,
    getScenario: () => harness.scenario,
    getScenarioModes: () => ['view', 'animate', 'live'],
    workbenchReturnPath: () => '/dev?topic=layout',
}));
vi.mock('../lib/dev/engineRunner.js', () => ({ runScenario: async () => ({ frames: harness.frames }) }));
vi.mock('../lib/dev/devChannel.js', () => ({ injectInbound: vi.fn() }));
vi.mock('../lib/dev/liveSession.js', () => ({
    scheduleLiveStart: start => { if (harness.runKickoff) start(); return vi.fn(); }, startLiveSession: vi.fn(),
}));
vi.mock('../lib/lazyGameComponent', () => ({ getLazyGameComponent: () => 'board' }));
vi.mock('../components/GameMount', () => ({ default: 'game-mount' }));
vi.mock('../components/DevScenarioControls.jsx', () => ({ DevScenarioControls: 'scenario-controls' }));

import DevScenario from './DevScenario.jsx';

function render() {
    harness.index = harness.refIndex = 0;
    harness.layout = []; harness.passive = []; harness.deps = [];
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
    harness.frames = [{ players: [] }];
    harness.runKickoff = false;
    harness.scenario = {
        id: 'sample', seats: [{ name: 'A' }, { name: 'B' }],
        seed: { state: () => ({}) }, bots: { 1: {} },
    };
    vi.stubGlobal('window', { get location() { return { search: `?${harness.params}` }; } });
    vi.clearAllMocks();
});

afterEach(() => vi.unstubAllGlobals());

test('an unknown scenario is reported in the page language', () => {
    harness.scenario = null;
    render();
    harness.passive[0]();
    expect(render().props.message).toBe('找不到场景 for-sale/sample');
});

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
    scenarioCleanup();
});

test('animate waits at the first frame until played', async () => {
    vi.useFakeTimers();
    harness.params = new URLSearchParams('mode=animate&seat=0');
    harness.scenario = { id: 'sample', seats: [{ name: 'A' }, { name: 'B' }], seed: { replay: { actions: [{ type: 'X' }] } } };
    harness.frames = [{ players: [], step: 0 }, { players: [], step: 1 }];
    harness.runKickoff = true;
    await loadPreview();
    expect(window.__dev.index).toBe(0);
    vi.advanceTimersByTime(5000);
    expect(window.__dev.index).toBe(0);
    window.__dev.play(0);
    expect(window.__dev.index).toBe(1);
    vi.useRealTimers();
});

const controlsOf = tree => tree.props.children.find(child => child.type === 'scenario-controls');
const threeFrames = params => {
    harness.params = new URLSearchParams(params);
    harness.scenario = { id: 'sample', seats: [{ name: 'A' }, { name: 'B' }], seed: { replay: { actions: [{ type: 'X' }] } } };
    harness.frames = [0, 1, 2].map(step => ({ players: [], step }));
};
// The load effect runs first; the second passive effect keeps the URL in step with the frame.
const syncFrame = () => { render(); harness.passive[1](); };
const lastParams = () => String(harness.setParams.mock.lastCall[0]);

test('animate opens on the frame in the URL and a frame change never reloads the scenario', async () => {
    threeFrames('mode=animate&seat=0&frame=1');
    const { tree } = await loadPreview();
    expect(window.__dev.index).toBe(1);
    expect(controlsOf(tree).props.frameIndex).toBe(1); // the dock shows the frame on screen
    syncFrame();
    expect(harness.setParams).not.toHaveBeenCalled();
    window.__dev.seek(2);
    syncFrame();
    expect(lastParams()).toBe('mode=animate&seat=0&frame=2');
    expect(harness.setParams.mock.lastCall[1]).toEqual({ replace: true });
    harness.params = new URLSearchParams(lastParams());
    expect(gameMount(render())).toBeDefined(); // still mounted: no "Running scenario..."
    window.__dev.seek(0);
    syncFrame();
    expect(lastParams()).toBe('mode=animate&seat=0');
});

test('view opens on the last frame and keeps another one across seats', async () => {
    threeFrames('mode=view&seat=0');
    const { tree } = await loadPreview();
    expect(controlsOf(tree).props.frameIndex).toBe(2);
    syncFrame();
    expect(harness.setParams).not.toHaveBeenCalled(); // the default frame stays out of the URL
    window.__dev.seek(0);
    syncFrame();
    expect(lastParams()).toBe('mode=view&seat=0&frame=0');
    harness.params = new URLSearchParams(lastParams());
    controlsOf(render()).props.onOptionsChange({ seat: 1 });
    expect(lastParams()).toBe('mode=view&seat=1&frame=0');
});

test('a speed change keeps the loaded replay, and playback uses it at once', async () => {
    vi.useFakeTimers();
    threeFrames('mode=animate&seat=0');
    const { tree } = await loadPreview();
    controlsOf(tree).props.onPlay();
    controlsOf(render()).props.onOptionsChange({ speed: '100' });
    harness.params = new URLSearchParams(lastParams());
    expect(harness.params.get('speed')).toBe('100');
    expect(gameMount(render())).toBeDefined(); // no reload
    harness.passive[2](); // the speed effect
    vi.advanceTimersByTime(100);
    expect(window.__dev.index).toBe(1);
    harness.params = new URLSearchParams('mode=live&seat=0&speed=100');
    expect(gameMount(render())).toBeUndefined();
    vi.useRealTimers();
});

test('the URL waits for playback to pause', async () => {
    vi.useFakeTimers();
    threeFrames('mode=animate&seat=0');
    await loadPreview();
    window.__dev.play(100);
    vi.advanceTimersByTime(100);
    syncFrame();
    expect(harness.setParams).not.toHaveBeenCalled();
    window.__dev.pause();
    syncFrame();
    expect(lastParams()).toBe('mode=animate&seat=0&frame=1');
    vi.useRealTimers();
});

test('changing seats keeps the current frame; options that change the replay start over', async () => {
    threeFrames('mode=animate&seat=0&frame=2');
    await loadPreview();
    const { onOptionsChange } = controlsOf(render()).props;
    onOptionsChange({ seat: 1 });
    expect(lastParams()).toBe('mode=animate&seat=1&frame=2');
    onOptionsChange({ speed: '1500' });
    expect(lastParams()).toBe('mode=animate&seat=0&frame=2&speed=1500');
    for (const updates of [{ players: 3 }, { seed: '7' }, { mode: 'view' }]) {
        controlsOf(render()).props.onOptionsChange(updates);
        expect(harness.setParams.mock.lastCall[0].has('frame')).toBe(false);
    }
});

test('two changes in one click both reach the URL', async () => {
    threeFrames('mode=animate&seat=0&frame=2');
    await loadPreview();
    const { onOptionsChange } = controlsOf(render()).props; // one render: leaving the Speed field, then the click
    onOptionsChange({ speed: '55' });
    harness.params = new URLSearchParams(lastParams());
    onOptionsChange({ seat: 1 });
    expect(lastParams()).toBe('mode=animate&seat=1&frame=2&speed=55');
});

test('changing seats during playback keeps the frame on screen', async () => {
    vi.useFakeTimers();
    threeFrames('mode=animate&seat=0');
    await loadPreview();
    window.__dev.play(100);
    vi.advanceTimersByTime(100);
    controlsOf(render()).props.onOptionsChange({ seat: 1 });
    expect(lastParams()).toBe('mode=animate&seat=1&frame=1');
    vi.useRealTimers();
});

test('the controls stay mounted while another seat loads', async () => {
    threeFrames('mode=animate&seat=0');
    await loadPreview();
    harness.params = new URLSearchParams('mode=animate&seat=1');
    const tree = render();
    expect(gameMount(tree)).toBeUndefined();
    expect(controlsOf(tree).props).toMatchObject({ seat: 1, frameCount: 3 });
});

test('correcting a bad speed runs the load effect again; a plain speed change does not', () => {
    const loadDeps = params => { threeFrames(params); render(); return harness.deps[0]; };
    const corrected = loadDeps('mode=animate&seat=0&speed=900');
    expect(loadDeps('mode=animate&seat=0&speed=-5')).not.toEqual(corrected);
    const strip = deps => deps.filter(value => typeof value === 'string');
    expect(strip(loadDeps('mode=animate&seat=0&speed=1500'))).toEqual(strip(corrected));
});

test('restart goes back to the first frame even when the URL names a later one', async () => {
    threeFrames('mode=animate&seat=0&frame=2');
    const { scenarioCleanup, tree } = await loadPreview();
    expect(window.__dev.index).toBe(2);
    controlsOf(tree).props.onRestart();
    scenarioCleanup();
    await loadPreview();
    expect(window.__dev.index).toBe(0);
});

test('leaving a finished game returns to the remembered workbench filters', async () => {
    const { tree } = await loadPreview();
    gameMount(tree).props.onBackToLobby();
    gameMount(tree).props.onBackToRoom({ id: 'AAAA' }); // the host ended the game
    expect(harness.navigate.mock.calls).toEqual([['/dev?topic=layout'], ['/dev?topic=layout']]);
    expect(harness.showToast).not.toHaveBeenCalled();
});

test('a dropped connection says why the test room is gone', async () => {
    const { tree } = await loadPreview();
    gameMount(tree).props.onBackToRoom(); // REJOIN_FAILED carries no room
    expect(harness.navigate).toHaveBeenCalledWith('/dev?topic=layout');
    expect(harness.showToast).toHaveBeenCalledExactlyOnceWith('连接中断，测试房间已关闭', 'error');
    expect(gameMount(render())).toBeUndefined(); // a mounted board would add its own "room not found"
});
