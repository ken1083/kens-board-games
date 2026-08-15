import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { ChatPanel } from './ChatPanel.jsx';

it('preserves line breaks in system log messages', () => {
    const html = renderToStaticMarkup(createElement(ChatPanel, {
        chatLog: [{
            sender: 'System',
            text: 'Selling round results\nAlice — House 1 → $0 Check',
            time: 0,
            isSystem: true,
        }],
        chatContainerRef: { current: null },
        onSendChat: () => {},
    }));

    expect(html).toContain('whitespace-pre-wrap');
    expect(html).toContain('Selling round results\nAlice — House 1 → $0 Check');
});

it('chat send action exposes an accessible 44px target', () => {
    const html = renderToStaticMarkup(createElement(ChatPanel, {
        chatLog: [],
        chatContainerRef: { current: null },
        onSendChat: () => {},
    }));

    expect(html).toContain('aria-label="发送消息"');
    expect(html).toContain('min-h-11');
    expect(html).toContain('min-w-11');
    expect(html).toContain('items-center');
    expect(html).toContain('justify-center');
});
