import { beforeEach, afterEach, expect, test, vi } from 'vitest';

const harness = vi.hoisted(() => ({ refs: [], index: 0, drag: null, resize: null }));
vi.mock('react', () => ({
    useState: initial => [harness.drag ?? initial, next => { harness.drag = next; }],
    useRef: initial => harness.refs[harness.index++] ??= { current: initial },
    useEffect: effect => effect(),
}));
// Hooks are mocked here; this harness calls the handler logic outside React.
import { useDraggable as runDragHook } from './useDraggable.js';

const target = { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() };
const event = (x, y, pointerId = 1) => ({ button: 0, clientX: x, clientY: y, pointerId, currentTarget: target });
function renderDrag() {
    harness.index = 0;
    const hook = runDragHook();
    hook.boxRef.current = {
        getBoundingClientRect: () => {
            const { x = 0, y = 0 } = harness.drag ?? {};
            return { left: 300 + x, top: 200 + y, right: 700 + x, bottom: 600 + y };
        },
        parentElement: { getBoundingClientRect: () => ({ left: 0, top: 0, right: 1000, bottom: 800 }) },
    };
    return hook;
}
beforeEach(() => {
    harness.refs = []; harness.drag = null;
    vi.stubGlobal('window', { addEventListener: (_event, callback) => { harness.resize = callback; }, removeEventListener: vi.fn() });
});
afterEach(() => vi.unstubAllGlobals());

test('dragging stays inside its overlay, resumes from the previous offset and resets on resize', () => {
    let hook = renderDrag();
    hook.handleProps.onPointerDown(event(300, 200));
    hook.handleProps.onPointerMove(event(5000, 5000));
    expect(renderDrag().transform).toBe('translate(292px, 192px)');
    hook.handleProps.onPointerUp(event(5000, 5000));
    hook = renderDrag();
    hook.handleProps.onPointerDown(event(592, 392));
    hook.handleProps.onPointerMove(event(-5000, -5000));
    expect(renderDrag().transform).toBe('translate(-292px, -192px)');
    harness.resize();
    expect(renderDrag().transform).toBe('translate(0px, 0px)');
});

test('explicit reset recenters after content changes and cancels the previous pointer', () => {
    const hook = renderDrag();
    hook.handleProps.onPointerDown(event(300, 200));
    hook.handleProps.onPointerMove(event(400, 300));
    expect(renderDrag().transform).toBe('translate(100px, 100px)');
    hook.resetDrag();
    hook.handleProps.onPointerMove(event(500, 400));
    expect(renderDrag().transform).toBe('translate(0px, 0px)');
});

test('other pointers and cancelled capture cannot continue dragging', () => {
    const hook = renderDrag();
    hook.handleProps.onPointerDown(event(300, 200));
    hook.handleProps.onPointerMove(event(400, 300, 2));
    expect(renderDrag().transform).toBe('translate(0px, 0px)');
    hook.handleProps.onPointerMove(event(400, 300));
    expect(renderDrag().transform).toBe('translate(100px, 100px)');
    hook.handleProps.onPointerCancel(event(400, 300));
    hook.handleProps.onPointerMove(event(500, 400));
    expect(renderDrag().transform).toBe('translate(100px, 100px)');
});
