import { useState } from 'react';
import { Settings } from 'lucide-react';
import { useLocale } from '../core/contexts/LocaleContext.jsx';
import { cn } from '../lib/utils';
import SettingsPanel from './SettingsPanel.jsx';
import { useCopy } from '../i18n/useCopy.js';
import './settings.css';

export default function SettingsButton({ className }) {
    const { locale } = useLocale();
    const [open, setOpen] = useState(false);
    const t = useCopy('settings');
    const label = t('panel.title');
    return <>
        <button type="button" onClick={() => setOpen(true)} title={locale === 'en' ? `${label} (S)` : `${label}（S）`} aria-label={label}
            aria-haspopup="dialog" aria-keyshortcuts="S" className={cn('settings-trigger', className)}>
            <Settings size={18} aria-hidden="true" />
        </button>
        {open && <SettingsPanel onClose={() => setOpen(false)} />}
    </>;
}
