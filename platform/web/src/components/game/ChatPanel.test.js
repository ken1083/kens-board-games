import { expect, test, vi } from 'vitest';

vi.mock('react', () => ({ useState: initial => [initial, vi.fn()] }));
vi.mock('lucide-react', () => ({ Send: () => null }));
vi.mock('./InlineGlyph.jsx', () => ({ parseInlineTokens: text => text }));

import { ChatPanel } from './ChatPanel.jsx';

function find(element, predicate) {
    if (element == null || typeof element !== 'object') return undefined;
    if (predicate(element)) return element;
    const children = element.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) {
        const match = find(child, predicate);
        if (match) return match;
    }
}

test('chat send action exposes an accessible 44px target', () => {
    const tree = ChatPanel({ chatLog: [], onSendChat: vi.fn() });
    const button = find(tree, node => node.type === 'button');

    expect(button.props['aria-label']).toBe('发送消息');
    expect(button.props.className).toContain('min-h-11');
    expect(button.props.className).toContain('min-w-11');
    expect(button.props.className).toContain('items-center');
    expect(button.props.className).toContain('justify-center');
});
