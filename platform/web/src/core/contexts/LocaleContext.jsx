import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { LOCALE_STORAGE_KEY, normalizeLocale, resolveLocale } from './locale.js';

const LocaleContext = createContext({ locale: 'zh-CN', setLocale: () => {} });

function readInitialLocale(initialLocale) {
    const override = normalizeLocale(initialLocale);
    if (override) return override;
    if (typeof window === 'undefined') return 'en';
    let saved;
    try { saved = window.localStorage.getItem(LOCALE_STORAGE_KEY); } catch { /* Storage can be blocked. */ }
    return resolveLocale(saved, window.navigator.languages ?? [window.navigator.language]);
}

export function LocaleProvider({ children, initialLocale }) {
    const [locale, setLocaleState] = useState(() => readInitialLocale(initialLocale));
    const setLocale = useCallback(value => {
        const normalized = normalizeLocale(value);
        if (normalized) setLocaleState(normalized);
    }, []);

    useEffect(() => {
        document.documentElement.lang = locale;
        try { window.localStorage.setItem(LOCALE_STORAGE_KEY, locale); } catch { /* Keep the in-memory preference. */ }
    }, [locale]);

    useEffect(() => {
        function onStorage(event) {
            if (event.key !== LOCALE_STORAGE_KEY && event.key !== null) return;
            const next = resolveLocale(event.newValue, window.navigator.languages ?? [window.navigator.language]);
            setLocaleState(next);
        }
        window.addEventListener('storage', onStorage);
        return () => window.removeEventListener('storage', onStorage);
    }, []);

    const value = useMemo(() => ({ locale, setLocale }), [locale, setLocale]);
    return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() { return useContext(LocaleContext); }
