import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { KeyBindingsContent } from './KeyBindingsContent.jsx';

test('the guide includes selection, navigation, confirmation and cancellation', () => {
    const html = renderToStaticMarkup(createElement(KeyBindingsContent));
    expect(html).toContain('<kbd class="game-keycap">Enter</kbd>');
    expect(html).toContain('当前可用的操作按钮');
    expect(html).toContain('确认抽牌');
    expect(html).toContain('确认申领');
    expect(html).toContain('按钮文字为准');
    expect(html).toContain('结束回合');
    expect(html).toContain('总览开关');
    expect(html).toContain('输入法组字');
    expect(html).toContain('等待回合、观战或终局');
    expect(html).toContain('Scout 抽牌数量');
    expect(html).toContain('不同时确认提交');
    expect(html).not.toContain('选择仍需鼠标或触屏');
    expect(html).not.toContain('1–9');
});
