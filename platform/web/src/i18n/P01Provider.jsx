import { createContext, useContext, useMemo } from 'react';
import { formatP01 } from './p01.js';
import { useLocale } from '../core/contexts/LocaleContext.jsx';

const P01Context = createContext(formatP01Default);

function formatP01Default(key, params) { return formatP01(key, 'zh-CN', params); }

export function P01Provider({ locale: override, children }) {
    const { locale: globalLocale } = useLocale();
    const locale = override ?? globalLocale;
    const t = useMemo(() => (key, params) => formatP01(key, locale, params), [locale]);
    return <P01Context.Provider value={t}>{children}</P01Context.Provider>;
}

// Match the existing context modules' provider-and-hook API.
// eslint-disable-next-line react-refresh/only-export-components
export function useP01Copy() { return useContext(P01Context); }
