import { expect, test, vi } from 'vitest';

vi.mock('lucide-react', () => ({
    ChevronLeft: () => null,
    ChevronRight: () => null,
    Pause: () => null,
    Play: () => null,
    RotateCcw: () => null,
    Wrench: () => null,
}));

import { DevScenarioControls } from './DevScenarioControls.jsx';

function findAll(element, predicate, found = []) {
    if (element == null || typeof element !== 'object') return found;
    if (predicate(element)) found.push(element);
    const children = element.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) {
        findAll(child, predicate, found);
    }
    return found;
}

test('the collapsed dock identifies the active scenario and keeps controls touch sized', () => {
    const tree = DevScenarioControls({
        scenario: {
            gameName: 'For Sale', label: 'Buying: your turn', seats: [{ name: 'You' }, { name: 'Mira' }],
        },
        mode: 'animate', seat: 0, seed: 7, speed: 900, availableModes: ['view', 'animate'],
        frameIndex: 1, frameCount: 4, isPlaying: false,
        onOptionsChange: vi.fn(), onRestart: vi.fn(), onSeek: vi.fn(), onPlay: vi.fn(), onPause: vi.fn(),
    });

    expect(findAll(tree, node => node.type === 'summary')[0].props.title).toContain('Buying: your turn');
    const targets = findAll(tree, node => ['a', 'button', 'input', 'select', 'summary'].includes(node.type));
    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) expect(target.props.className).toContain('min-h-11');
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
    findAll(tree, node => node.props?.['aria-label'] === 'Play scenario')[0].props.onClick();
    findAll(tree, node => node.props?.['aria-label'] === 'Next frame')[0].props.onClick();

    expect(onSeek.mock.calls).toEqual([[0], [2]]);
    expect(onPlay).toHaveBeenCalledOnce();
});

test('live mode fixes the perspective to the host and reserves the mobile hub corner', () => {
    const tree = DevScenarioControls({
        scenario: { gameName: 'Catan', label: 'Live', seats: [{ name: 'You' }, { name: 'Bot' }] },
        mode: 'live', seat: 0, speed: 700, availableModes: ['view', 'live'],
        frameIndex: 0, frameCount: 1, isPlaying: false,
        onOptionsChange: vi.fn(), onRestart: vi.fn(), onSeek: vi.fn(), onPlay: vi.fn(), onPause: vi.fn(),
    });

    const perspective = findAll(tree, node => node.props?.['aria-label'] === 'Perspective seat')[0];
    expect(perspective.props.disabled).toBe(true);
    expect(tree.props.className).toContain('max-w-[calc(100vw-6rem)]');
});

test('count controls expose limits and send URL updates', () => {
    const onOptionsChange = vi.fn();
    const tree = DevScenarioControls({
        scenario: { seats: [{ name: 'A' }, { name: 'B' }], playerCount: { min: 2, max: 4 } },
        mode: 'view', seat: 'spectator', players: 2, observers: 3,
        availableModes: ['view'], onOptionsChange,
    });
    const players = findAll(tree, node => node.props?.['aria-label'] === 'Player count')[0];
    const observers = findAll(tree, node => node.props?.['aria-label'] === 'Spectator count')[0];
    expect(players).toBeDefined();
    expect(observers).toBeDefined();
    expect(players.props.disabled).toBe(false);
    const options = findAll(observers, node => node.type === 'option').map(node => node.props.value);
    expect(options).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
    players.props.onChange({ target: { value: '3' } });
    observers.props.onChange({ target: { value: '5' } });
    expect(onOptionsChange.mock.calls).toEqual([[{ players: 3 }], [{ observers: 5 }]]);
});

test('fixed fixtures expose their fixed player count', () => {
    const tree = DevScenarioControls({
        scenario: { seats: [{ name: 'A' }, { name: 'B' }] },
        mode: 'view', seat: 0, availableModes: ['view'],
    });
    expect(findAll(tree, node => node.props?.['aria-label'] === 'Player count')[0]?.props.disabled).toBe(true);
});

test.each([{ min: 2, max: 2 }, { min: 2, max: 3 }])('explains constrained fixture player counts %j', limits => {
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
