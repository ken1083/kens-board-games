import { Link } from 'react-router';
import { ArrowLeft, Languages } from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import { useLocale } from '../core/contexts/LocaleContext.jsx';
import { workbenchText } from '../pages/devWorkbenchCopy.js';

const localeOptions = [['en', 'English'], ['zh-CN', '简体中文'], ['zh-TW', '繁體中文']];
const tools = [['/dev', 'scenarios'], ['/dev/logs', 'logs']];
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500';
const box = `min-h-11 rounded-xl border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900 ${focus}`;

/**
 * The top of every development tool: back to the lobby, the tools, language and theme.
 * `current` is the path of the open tool; `children` are its own controls, in the same row on a wide screen.
 */
export default function DevHeader({ current, children }) {
    const { locale, setLocale } = useLocale();
    const t = key => workbenchText(locale, key);
    return (
        <header className="flex flex-wrap items-center gap-2">
            <Link to="/" aria-label={t('backToLobby')} className={`${box} inline-flex min-w-11 items-center justify-center transition-colors hover:border-emerald-500`}>
                <ArrowLeft size={20} aria-hidden="true" />
            </Link>
            <nav aria-label={t('devTools')} className="order-last flex w-full gap-1 rounded-xl border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900 sm:order-none sm:w-auto">
                {tools.map(([path, name]) => (
                    <Link key={path} to={path} aria-current={path === current ? 'page' : undefined}
                        className={`inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-lg px-5 sm:min-h-10 text-sm font-semibold transition-colors ${focus} ${path === current ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{t(name)}</Link>
                ))}
            </nav>
            {children && <div className="order-last flex w-full flex-wrap items-center gap-2 lg:order-none lg:w-auto lg:flex-1">{children}</div>}
            <label className="relative ml-auto inline-flex items-center">
                <Languages size={16} aria-hidden="true" className="pointer-events-none absolute left-3 text-slate-500" />
                <select aria-label={t('language')} value={locale} onChange={event => setLocale(event.target.value)} className={`${box} pl-9 pr-3 text-sm`}>
                    {localeOptions.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                </select>
            </label>
            <ThemeToggle className="min-h-11 min-w-11" />
        </header>
    );
}
