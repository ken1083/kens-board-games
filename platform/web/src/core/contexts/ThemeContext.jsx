/**
 * ThemeContext.jsx - 主题（明暗模式）全局上下文
 * 
 * 职责：
 * 1. 管理全局主题状态 (light / dark)
 * 2. 持久化到 localStorage
 * 3. 在 document.documentElement 上切换 .dark class，配合 Tailwind darkMode: 'class'
 * 
 * 使用方法：
 *   const { theme, toggle, setTheme } = useTheme();
 *   <button onClick={toggle}>...</button>
 */

import { createContext, useContext, useEffect, useState } from 'react';

const ThemeContext = createContext(null);

const STORAGE_KEY = 'onlinegames.theme';

function readInitialTheme() {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored === 'light' || stored === 'dark') return stored;
    } catch (e) { /* ignore */ }
    return 'light'; // 默认 light，按用户要求
}

export function ThemeProvider({ children }) {
    const [theme, setThemeState] = useState(readInitialTheme);

    // 主题变化时：写入 localStorage + 切换 html.dark class
    useEffect(() => {
        const root = document.documentElement;
        if (theme === 'dark') root.classList.add('dark');
        else root.classList.remove('dark');
        try {
            localStorage.setItem(STORAGE_KEY, theme);
        } catch (e) { /* ignore */ }
    }, [theme]);

    const setTheme = (t) => {
        if (t === 'light' || t === 'dark') setThemeState(t);
    };

    const toggle = () => setThemeState(prev => (prev === 'dark' ? 'light' : 'dark'));

    return (
        <ThemeContext.Provider value={{ theme, setTheme, toggle }}>
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    const ctx = useContext(ThemeContext);
    if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
    return ctx;
}
