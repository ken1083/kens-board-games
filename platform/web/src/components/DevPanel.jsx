import { Link } from 'react-router';
import { ArrowRight, Wrench } from 'lucide-react';
import { useLocale } from '../core/contexts/LocaleContext.jsx';
import { listScenarios } from '../lib/dev/devRegistry.js';
import { workbenchText } from '../pages/devWorkbenchCopy.js';

export function DevPanel() {
    const { locale } = useLocale();
    const t = (key, vars) => workbenchText(locale, key, vars);
    const scenarios = listScenarios();
    if (!import.meta.env.DEV || scenarios.length === 0) return null;

    return (
        <Link
            to="/dev"
            className="mt-8 min-h-11 rounded-xl border border-dashed border-amber-400/60 bg-amber-50/70 px-4 py-3 text-amber-900 transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-amber-500/40 dark:bg-amber-950/20 dark:text-amber-200 dark:hover:bg-amber-950/40 flex items-center gap-3"
        >
            <Wrench size={18} aria-hidden="true" />
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">{t('devTools')}</span>
                <span className="block text-xs opacity-70">{t('launcher', { count: scenarios.length })}</span>
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider">{t('devOnly')}</span>
            <ArrowRight size={18} aria-hidden="true" />
        </Link>
    );
}
