// Legacy review/learning adapter. Production components use semantic keys through useCopy.
import { translate } from './runtime.js';
import { p01Keys } from '../../i18n-review/review-keys.js';

const languages = ['en', 'zh-TW', 'zh-CN'];
const legacyPlaceholders = text => text.replace(/\{\{(\w+)\}\}/g, '{$1}');

export const p01Entries = Object.entries(p01Keys).map(([key, semanticKey], index) => ({
    id: String(index + 1).padStart(2, '0'),
    key,
    ...Object.fromEntries(languages.map((locale, languageIndex) => [
        ['en', 'zhTW', 'zhCN'][languageIndex],
        legacyPlaceholders(translate(semanticKey, locale, { skipInterpolation: true })),
    ])),
}));

export function formatP01(key, locale = 'zh-CN', params = {}) {
    if (!p01Keys[key]) return key;
    const language = languages.includes(locale) ? locale : 'zh-CN';
    return legacyPlaceholders(translate(p01Keys[key], language, params));
}
