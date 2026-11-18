export const LOCALE_STORAGE_KEY = 'boardgames.locale';

export function normalizeLocale(value) {
    if (typeof value !== 'string') return null;
    const parts = value.trim().replaceAll('_', '-').toLowerCase().split('-');
    if (parts[0] === 'en') return 'en';
    if (parts[0] !== 'zh') return null;
    if (parts.includes('hant')) return 'zh-TW';
    if (parts.includes('hans')) return 'zh-CN';
    if (parts.some(part => ['tw', 'hk', 'mo'].includes(part))) return 'zh-TW';
    return 'zh-CN';
}

export function resolveLocale(saved, browserLanguages = []) {
    const preference = normalizeLocale(saved);
    if (preference) return preference;
    for (const language of browserLanguages ?? []) {
        const supported = normalizeLocale(language);
        if (supported) return supported;
    }
    return 'en';
}

export function getPreviewLocale(search) {
    const params = new URLSearchParams(search);
    return params.get('locale') || params.get('p01locale') || undefined;
}

export function readBrowserLocale(initialLocale) {
    const override = normalizeLocale(initialLocale);
    if (override) return override;
    if (typeof window === 'undefined') return 'en';
    let saved;
    try { saved = window.localStorage.getItem(LOCALE_STORAGE_KEY); } catch { /* Storage can be blocked. */ }
    return resolveLocale(saved, window.navigator.languages ?? [window.navigator.language]);
}
