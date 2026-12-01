import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { ChatPanel } from './ChatPanel.jsx';
import { LocaleProvider } from '../../core/contexts/LocaleContext.jsx';

it.each([
    ['en', 'Lee {{amount}} &lt;Ken&gt; bid $3,000.'],
    ['zh-CN', 'Lee {{amount}} &lt;Ken&gt; 出价 $3,000。'],
    ['zh-TW', 'Lee {{amount}} &lt;Ken&gt; 出價 $3,000。'],
])('renders a typed public record in %s while leaving old history unchanged', (locale, expected) => {
    const html = renderToStaticMarkup(createElement(LocaleProvider, { initialLocale: locale },
        createElement(ChatPanel, { chatLog: [
            { id: 'legacy', isSystem: true, text: 'Old string history' },
            { id: 'typed', isSystem: true, text: 'English compatibility fallback', message: {
                code: 'forSaleBidPlaced', params: { name: 'Lee {{amount}} <Ken>', amount: 3 },
            } },
        ] })));
    expect(html).toContain(expected);
    expect(html).toContain('Old string history');
    expect(html).not.toContain('English compatibility fallback');
});

it('limits the editable draft to 1000 UTF-16 code units', () => {
    const html = renderToStaticMarkup(createElement(ChatPanel, { chatLog: [] }));
    expect(html).toMatch(/<textarea[^>]+maxlength="1000"/i);
});

it('keeps For Sale fallback names literal while still rendering Catan resource glyphs', () => {
    const html = renderToStaticMarkup(createElement(ChatPanel, { chatLog: [
        { id: 'legacy', gameId: 'for-sale', isSystem: true, text: 'Lee{{wood}} bid $3,000.' },
        { id: 'unknown', gameId: 'for-sale', isSystem: true, text: 'June{{wood}} bid $4,000.', message: { code: 'futureRecord' } },
        { id: 'catan', gameId: 'catan', isSystem: true, text: 'Catan resource: {{wood}}' },
    ] }));
    expect(html).toContain('Lee{{wood}} bid $3,000.');
    expect(html).toContain('June{{wood}} bid $4,000.');
    expect(html).not.toContain('Catan resource: {{wood}}');
});

it('labels spectator groups explicitly, including self, without treating legacy missing seats as spectators', () => {
    const html = renderToStaticMarkup(createElement(ChatPanel, {
        currentPlayerId: 'me', onSendChat: () => {},
        chatLog: [
            { senderId: 'peer', sender: 'Alex', senderSeat: 1, text: '玩家消息', time: 0 },
            { senderId: 'peer', sender: 'Alex', senderSeat: null, senderColor: '#64748b', text: '观战消息', time: 1 },
            { senderId: 'peer', sender: 'Alex', senderSeat: null, text: '连续观战消息', time: 2 },
            { senderId: 'me', sender: 'Me', senderSeat: null, text: '本人观战', time: 3 },
            { sender: 'Legacy', text: '旧消息没有身份数据', time: 4 },
        ],
    }));
    expect(html.match(/· 观战者/g)).toHaveLength(2);
    expect(html).toContain('· P2');
    expect(html).toContain('Alex<span class="ml-1">· 观战者');
    expect(html).toContain('你<span class="ml-1">· 观战者');
    expect(html).toContain('Legacy<time');
});

it('uses stable sender identities, groups adjacent messages and preserves standalone system/private/restart records', () => {
    const time = new Date(2026, 9, 6, 12).getTime();
    const html = renderToStaticMarkup(createElement(ChatPanel, {
        currentPlayerId: 'me', onSendChat: () => {},
        chatLog: [
            { senderId: 'me', sender: '同名', senderColor: '#007aff', text: '我的消息', time },
            { senderId: 'me', sender: '同名', text: '连续消息', time: time + 300000 },
            { senderId: 'other', sender: '同名', text: '<script>alert(1)</script>', time: time + 301000 },
            { isSystem: true, sender: '系统', text: '游戏记录', time: time + 302000 },
            { senderId: 'other', sender: '同名', text: '系统消息之后', time: time + 303000 },
            { isSystem: true, isPrivate: true, text: '私密结果', time: time + 304000 },
            { isSystem: true, systemType: 'restart', text: '房主重开了游戏', time: time + 305000 },
            { senderId: 'other', sender: '系统', text: '昵称不代表系统身份', time: time + 306000 },
        ],
    }));
    expect(html.match(/data-chat-message="self"/g)).toHaveLength(2);
    expect(html.match(/data-chat-message="peer"/g)).toHaveLength(3);
    expect(html.match(/data-chat-avatar=""/g)).toHaveLength(4);
    expect(html).toContain('border-color:#007aff');
    expect(html).toContain('仅你可见');
    expect(html).toContain('data-chat-message="restart"');
    expect(html).toContain('data-chat-message="system"');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
});

it('inserts date/time dividers on first message, a gap of at least 15 minutes or midnight, including system messages', () => {
    const time = new Date(2026, 9, 6, 23, 30).getTime();
    const count = times => {
        const html = renderToStaticMarkup(createElement(ChatPanel, {
            onSendChat: () => {},
            chatLog: times.map((time, i) => ({ time, text: '记录', isSystem: i % 2 === 0 })),
        }));
        return (html.match(/data-chat-divider=""/g) || []).length;
    };
    expect(count([0, 1])).toBe(1);
    expect(count([time, time + 899999])).toBe(1);
    expect(count([time, time + 900000])).toBe(2);
    expect(count([time, time + 1800000 - 1, time + 1800000])).toBe(3);
});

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

it('renders the retained draft supplied by its Hub after reopening', () => {
    const html = renderToStaticMarkup(createElement(ChatPanel, {
        chatLog: [], chatContainerRef: { current: null }, onSendChat: () => {},
        draft: '查完规则再继续写', onDraftChange: () => {},
    }));
    expect(html).toContain('查完规则再继续写</textarea>');
});

it('shows the character limit only near the limit and blocks overlong messages without cutting the draft', () => {
    const markup = draft => renderToStaticMarkup(createElement(ChatPanel, { chatLog: [], draft, onSendChat: () => {} }));
    expect(markup('hello')).not.toContain('100 字符');
    expect(markup('😀'.repeat(90))).toContain('90 / 100 字符');
    const tooLong = markup('中'.repeat(101));
    expect(tooLong).toContain('请删减 1 个字符后再发送。');
    expect(tooLong).toContain(`${'中'.repeat(101)}</textarea>`);
    expect(tooLong).toMatch(/<button[^>]*disabled=""[^>]*aria-label="发送消息"/);
});

it('shows sending and retry states next to the composer', () => {
    const markup = sendState => renderToStaticMarkup(createElement(ChatPanel, { chatLog: [], draft: '草稿', sendState, onSendChat: () => {} }));
    expect(markup({ status: 'sending' })).toContain('正在发送…');
    const failure = markup({ status: 'error', error: '网络断开，请重试' });
    expect(failure).toContain('网络断开，请重试');
    expect(failure).toContain('aria-label="重试发送消息"');
    expect(markup({ status: 'error', code: 'message_too_long' })).toContain('消息最多 100 个字符');
});
