import { expect, test, vi } from 'vitest';

vi.mock('lucide-react', () => ({ AlertTriangle: () => null }));

import { DevScenarioError } from './DevScenario.jsx';
import { getInitialScenarioFrameIndex } from '../lib/dev/devRegistry.js';
import { workbenchText } from './devWorkbenchCopy.js';
import { scheduleLiveStart } from '../lib/dev/liveSession.js';

function findAll(element, predicate, found = []) {
    if (element == null || typeof element !== 'object') return found;
    if (predicate(element)) found.push(element);
    const children = element.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) {
        findAll(child, predicate, found);
    }
    return found;
}

test('scenario errors return to the workbench instead of the public lobby', () => {
    const tree = DevScenarioError({ message: 'Unknown scenario', onRetry: vi.fn(), t: key => workbenchText('zh-TW', key) });
    const links = findAll(tree, node => typeof node.props?.to === 'string');
    const buttons = findAll(tree, node => node.type === 'button');

    expect(links.map(link => link.props.to)).toEqual(['/dev']);
    expect(links[0].props.className).toContain('min-h-11');
    expect([links[0].props.children, buttons[0].props.children]).toEqual(['返回工作台', '重試']);
    expect(buttons[0].props.className).toContain('min-h-11');
});

test('a cancelled StrictMode probe never starts a live transaction', () => {
    vi.useFakeTimers();
    const start = vi.fn();

    const cancelProbe = scheduleLiveStart(start);
    cancelProbe();
    scheduleLiveStart(start);
    vi.runAllTimers();

    expect(start).toHaveBeenCalledOnce();
    vi.useRealTimers();
});

test('view starts from the final replay frame', () => {
    expect(getInitialScenarioFrameIndex('view', 3)).toBe(2);
});

test('animate starts from the first replay frame', () => {
    expect(getInitialScenarioFrameIndex('animate', 3)).toBe(0);
});

test.each([['1', 1, 1], ['99', 2, 2], ['-4', 0, 0], ['x', 0, 2], [null, 0, 2]])('a replay opens on the frame in the URL: %s', (requested, animate, view) => {
    expect(getInitialScenarioFrameIndex('animate', 3, requested)).toBe(animate);
    expect(getInitialScenarioFrameIndex('view', 3, requested)).toBe(view);
});
