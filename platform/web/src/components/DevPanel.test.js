import { expect, test, vi } from 'vitest';

vi.mock('react', () => ({
    useMemo: fn => fn(),
    useState: initial => [initial, vi.fn()],
}));
vi.mock('lucide-react', () => ({ ArrowRight: () => null, Wrench: () => null }));
vi.mock('../lib/dev/devRegistry.js', () => ({
    listScenarios: () => [{
        gameId: 'for-sale', id: 'buying-turn', gameName: 'For Sale', gameIcon: 'house',
        label: 'Buying turn', seats: [{ name: 'You' }], seed: { state: () => ({}) },
    }],
}));

const page = vi.hoisted(() => ({ locale: 'en' }));
vi.mock('../core/contexts/LocaleContext.jsx', () => ({ useLocale: () => page }));

import { DevPanel } from './DevPanel.jsx';

function findAll(element, predicate, found = []) {
    if (element == null || typeof element !== 'object') return found;
    if (predicate(element)) found.push(element);
    const children = element.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) {
        findAll(child, predicate, found);
    }
    return found;
}

test('the lobby has one compact entry to all development tools', () => {
    const tree = DevPanel();
    const links = findAll(tree, node => typeof node.props?.to === 'string');

    expect(links.map(link => link.props.to)).toEqual(['/dev']);
    expect(links[0].props.className).toContain('min-h-11');
});

test('the launcher follows the page language', () => {
    page.locale = 'zh-CN';
    const text = JSON.stringify(DevPanel().props.children);
    expect(text).toContain('开发工具');
    expect(text).toContain('1 个可复现的场景，和服务器日志');
    expect(text).not.toMatch(/tools|scenario/);
});
