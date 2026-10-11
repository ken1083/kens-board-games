import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { KeyBindingsContent } from './KeyBindingsContent.jsx';

test('the guide documents shipped Enter and native navigation without promising keyboard-only selection', () => {
    const html = renderToStaticMarkup(createElement(KeyBindingsContent));
    expect(html).toContain('<kbd class="game-keycap">Enter</kbd>');
    expect(html).toContain('当前可用的操作按钮');
    expect(html).toContain('确认抽牌');
    expect(html).toContain('确认申领');
    expect(html).toContain('按钮文字为准');
    expect(html).toContain('结束回合');
    expect(html).toContain('总览开关');
    expect(html).toContain('输入法组字');
    expect(html).toContain('观战或操作按钮禁用');
    expect(html).toContain('选择仍需鼠标或触屏');
    expect(html).not.toContain('1–9');
});
