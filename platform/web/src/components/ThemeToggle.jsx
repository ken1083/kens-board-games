/**
 * ThemeToggle.jsx - 主题切换按钮（亮 / 暗）
 * 
 * 使用方法：
 *   <ThemeToggle />
 *   <ThemeToggle className="absolute top-4 right-4" />
 */

import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../core/contexts/ThemeContext';
import { cn } from '../lib/utils';

export default function ThemeToggle({ className }) {
    const { theme, toggle } = useTheme();
    const isDark = theme === 'dark';
    return (
        <button
            onClick={toggle}
            title={isDark ? '切换到亮色模式' : '切换到暗色模式'}
            aria-label="Toggle theme"
            className={cn(
                "inline-flex items-center justify-center shrink-0 p-2.5 rounded-xl border transition-all active:scale-95",
                "bg-white hover:bg-neutral-50 text-neutral-600 border-neutral-200 hover:shadow-sm",
                "dark:bg-neutral-900 dark:hover:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-800",
                className
            )}
        >
            {isDark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
    );
}
