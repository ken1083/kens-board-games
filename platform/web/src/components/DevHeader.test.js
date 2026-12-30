import { expect, test, vi } from 'vitest';

const page = vi.hoisted(() => ({ locale: 'zh-CN', setLocale: () => {} }));
vi.mock('react-router', () => ({ Link: 'a' }));
vi.mock('lucide-react', () => ({ ArrowLeft: () => null, Languages: () => null }));
vi.mock('./ThemeToggle', () => ({ default: () => null }));
vi.mock('../core/contexts/LocaleContext.jsx', () => ({ useLocale: () => page }));

import DevHeader from './DevHeader.jsx';

function findAll(element, predicate, found = []) {
    if (Array.isArray(element)) element.forEach(child => findAll(child, predicate, found));
    if (!element?.props) return found;
    if (predicate(element)) found.push(element);
    return findAll([element.props.children].flat(), predicate, found);
}

test('shows scenarios and logs as equal tools and marks the open one', () => {
    const tools = current => findAll(findAll(DevHeader({ current }), node => node.type === 'nav')[0], node => node.type === 'a')
        .map(({ props }) => [props.to, props.children, props['aria-current']]);
    expect(tools('/dev')).toEqual([['/dev', '场景', 'page'], ['/dev/logs', '服务器日志', undefined]]);
    expect(tools('/dev/logs')).toEqual([['/dev', '场景', undefined], ['/dev/logs', '服务器日志', 'page']]);
});

test('goes back to the lobby from every tool', () => {
    const back = findAll(DevHeader({ current: '/dev/logs' }), node => node.type === 'a')[0];
    expect([back.props.to, back.props['aria-label']]).toEqual(['/', '返回大厅']);
});

test('switches between the three locales', () => {
    page.setLocale = vi.fn();
    const select = findAll(DevHeader({ current: '/dev' }), node => node.type === 'select')[0];
    expect(findAll(select, node => node.type === 'option').map(option => option.props.value)).toEqual(['en', 'zh-CN', 'zh-TW']);
    select.props.onChange({ target: { value: 'zh-TW' } });
    expect(page.setLocale).toHaveBeenCalledWith('zh-TW');
});
