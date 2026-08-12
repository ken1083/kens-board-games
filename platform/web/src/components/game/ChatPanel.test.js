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
