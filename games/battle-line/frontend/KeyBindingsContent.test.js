import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { LocaleProvider } from '../../../platform/web/src/core/contexts/LocaleContext.jsx';
import { KeyBindingsContent } from './KeyBindingsContent.jsx';

test.each([
    ['zh-CN', ['执行主按钮上的动作', '抽牌、夺旗或结束回合', '总览开关', '输入法组字', '打出「侦察」后分配抽牌张数', '普通补牌', '取消当前预选', '重新打开对局结果']],
    ['zh-TW', ['查看結果', '再次開啟對局結果']],
    ['en', ['Run the action shown on the main button', 'drawing, claiming a flag or ending your turn', 'overview toggle', 'use an input method', 'Set draw counts after playing Scout', 'Normal draw', 'Clear the current selection', 'reopen the result']],
])('the guide covers gameplay and navigation in %s', (locale, phrases) => {
    const html = renderToStaticMarkup(createElement(LocaleProvider, { initialLocale: locale }, createElement(KeyBindingsContent)));
    expect(html).toContain('<kbd class="game-keycap">Enter</kbd>');
    for (const phrase of phrases) expect(html).toContain(phrase);
    expect(html).not.toContain('选择仍需鼠标或触屏');
    expect(html).not.toContain('1–9');
});
