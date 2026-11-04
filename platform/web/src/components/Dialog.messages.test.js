import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import Dialog from './Dialog.jsx';
import { LocaleProvider } from '../core/contexts/LocaleContext.jsx';

test('a stored translation-key notification renders in the current language and escapes its room code', () => {
    const toast = { id: 4, type: 'info', message: { key: 'menu:room.createdMissing', params: { roomCode: '<A$&>' } } };
    for (const [locale, expected] of [['en', 'A new room has been created for you.'], ['zh-TW', '已為你建立新房間'], ['zh-CN', '已为你创建一个新房间']]) {
        const html = renderToStaticMarkup(createElement(LocaleProvider, { initialLocale: locale },
            createElement(Dialog, { toasts: [toast], onDismissToast: () => {} })));
        expect(html).toContain(expected);
        expect(html).toContain('&lt;A$&amp;&gt;');
        expect(html).not.toContain('[object Object]');
    }
});
