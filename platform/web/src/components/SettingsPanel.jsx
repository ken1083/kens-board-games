import { useId, useLayoutEffect, useRef } from 'react';
import { Languages, Moon, Palette, Settings, Sun, X } from 'lucide-react';
import { useLocale } from '../core/contexts/LocaleContext.jsx';
import { useTheme } from '../core/contexts/ThemeContext';
import { useCopy } from '../i18n/useCopy.js';
import './settings.css';
import chinaFlag from '../assets/flags/cn.svg';
import taiwanFlag from '../assets/flags/tw.svg';
import ukFlag from '../assets/flags/gb.svg';

const languageChoices = ['en', 'zh-TW', 'zh-CN'];
const languageFlags = { 'zh-CN': chinaFlag, 'zh-TW': taiwanFlag, 'en': ukFlag };

function canFocus(node) {
    return node?.isConnected && node.getClientRects().length && !node.matches(':disabled') && !node.closest('[inert]');
}

function isOutside(event) {
    if (event.target !== event.currentTarget) return false;
    const bounds = event.currentTarget.getBoundingClientRect();
    return event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom;
}

export function SettingsPanel({ onClose, fixedGameTheme = false }) {
    const { locale, setLocale } = useLocale();
    const { theme, setTheme } = useTheme();
    const t = useCopy('settings');
    const copy = t('panel', { returnObjects: true });
    const id = useId();
    const ref = useRef(null);
    const backdropPress = useRef(false);
    const composing = useRef(false);

    useLayoutEffect(() => {
        const dialog = ref.current;
        const trigger = document.activeElement;
        dialog.showModal();
        dialog.querySelector('[data-settings-title]')?.focus({ preventScroll: true });
        return () => {
            dialog.close();
            requestAnimationFrame(() => {
                if (document.querySelector('dialog[open]')) return;
                const target = canFocus(trigger) ? trigger : [...document.querySelectorAll('button[popovertarget="game-more-menu"]')].find(canFocus);
                target?.focus({ preventScroll: true });
            });
        };
    }, []);

    return <dialog ref={ref} className="settings-panel" aria-modal="true" aria-labelledby={`${id}-title`}
        onCancel={event => { event.preventDefault(); if (!composing.current) onClose(); }}
        onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
        onKeyDownCapture={event => {
            if (event.key === 'Escape' && (composing.current || event.isComposing || event.nativeEvent.isComposing)) event.preventDefault();
            if (event.key !== 'Tab') return;
            const active = document.activeElement;
            // An open customizable select focuses its options. Let the browser close the picker before wrapping dialog focus.
            if (active?.tagName === 'OPTION' && event.currentTarget.contains(active)) return;
            const controls = [...event.currentTarget.querySelectorAll('button, a[href], input, select, textarea, summary, [tabindex]')]
                .filter(node => node.tabIndex >= 0 && canFocus(node));
            if (!controls.includes(active) || (event.shiftKey ? active === controls[0] : active === controls.at(-1))) {
                event.preventDefault();
                (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
            }
        }}
        onPointerDown={event => { backdropPress.current = isOutside(event); }}
        onPointerUp={event => { backdropPress.current &&= isOutside(event); }}
        onPointerCancel={() => { backdropPress.current = false; }}
        onClick={event => {
            const dismiss = backdropPress.current && isOutside(event);
            backdropPress.current = false;
            if (dismiss) onClose();
        }}>
        <header className="settings-panel__header">
            <div className="settings-panel__heading">
                <span className="settings-panel__badge" aria-hidden="true"><Settings size={20} /></span>
                <h2 id={`${id}-title`} tabIndex={-1} data-settings-title>{copy.title}</h2>
            </div>
            <button type="button" className="settings-panel__close" onClick={onClose} aria-label={copy.close} title={copy.close}><X size={20} aria-hidden="true" /></button>
        </header>
        <div className="settings-panel__body"><div className="settings-panel__group">
            <div className="settings-panel__row" data-setting-row="theme">
                <span id={`${id}-theme-label`} className="settings-panel__label"><Palette size={18} aria-hidden="true" />{copy.appearance}</span>
                <button type="button" role="switch" className="settings-theme" aria-checked={theme === 'dark'}
                    aria-labelledby={`${id}-theme-label`} aria-describedby={`${id}-theme-value`}
                    title={theme === 'dark' ? copy.light : copy.dark}
                    onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                    <span className="settings-theme__track" aria-hidden="true">
                        <span className="settings-theme__thumb" />
                        <Sun size={18} data-theme-icon="sun" />
                        <Moon size={18} data-theme-icon="moon" />
                    </span>
                </button>
                <span id={`${id}-theme-value`} className="sr-only">{copy[theme]}</span>
                {fixedGameTheme && <p className="settings-panel__note">{copy.fixedTheme}</p>}
            </div>
            <div className="settings-panel__row" data-setting-row="language">
                <label htmlFor={`${id}-language`} className="settings-panel__label"><Languages size={18} aria-hidden="true" />{copy.language}</label>
                <select id={`${id}-language`} className="settings-panel__select" value={locale} onChange={event => setLocale(event.target.value)}
                    style={{ '--language-flag': `url("${languageFlags[locale]}")` }}>
                    {languageChoices.map(value => <option key={value} value={value} lang={value}
                        style={{ '--language-flag': `url("${languageFlags[value]}")` }}>
                        {t(`languageNames.${value}`)}
                    </option>)}
                </select>
            </div>
        </div>
            <footer className="settings-panel__footer">{copy.shortcut}</footer>
        </div>
    </dialog>;
}

export default SettingsPanel;
