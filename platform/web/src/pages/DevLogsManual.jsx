import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { GAME_REGISTRY } from '@shared/game-registry';
import { translate } from '../i18n/runtime.js';
import { LOG_TYPES } from '../lib/dev/serverLogs.js';
import { cn } from '../lib/utils';
import { categories, events, fields, meanings, reasonTopics, say, types, ui } from './devLogsCopy.js';
import { features, fieldGroups, gameErrorKeys, guide } from './devLogsManualCopy.js';

const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500';
const muted = 'text-slate-600 dark:text-slate-400';
const FOLD = 10;

/** Sections of groups of items: { code, name, note, values: [[code, text, more]] }. */
function guideSections(locale) {
    const text = value => say(locale, value);
    // The numbers and names that a line fills in are not known here.
    const open = value => text(value.map(part => part.replace(/\{(?!s\})\w+\}/g, '…')));
    const fromGames = {
        games: GAME_REGISTRY.map(({ id }) => [id, translate(`games:${id}.name`, locale)]),
        gameErrors: Object.entries(gameErrorKeys).map(([code, key]) => [code, translate(key, locale)]),
    };
    const valuesOf = values => (typeof values === 'string' ? fromGames[values] : Object.entries(values ?? {}).map(([code, value]) => [code, open(value)]));
    return {
        features: Object.values(features).map(([title, items]) => ({ title: text(title), items: items.map(([name, note]) => ({ name: text(name), note: text(note) })) })),
        types: Object.keys(categories).map(category => ({
            title: text(categories[category]),
            items: Object.keys(LOG_TYPES).filter(type => type.startsWith(`${category}/`)).map(type => ({
                name: text(types[type]), note: LOG_TYPES[type].length ? undefined : text(guide.plain), values: LOG_TYPES[type].map(event => [event, open(events[event].ok)]),
            })),
        })),
        fields: fieldGroups.map(([title, group]) => ({
            title: text(title), items: Object.entries(group).map(([code, [note, values]]) => ({ code, name: text(fields[code]), note: text(note), values: valuesOf(values) })),
        })),
        reasons: Object.entries(reasonTopics).map(([category, reasons]) => ({
            title: text(categories[category]), items: [{ values: Object.entries(reasons).map(([code, reason]) => [code, open(reason), meanings[code] && text(meanings[code])]) }],
        })),
    };
}

/** What is left of the groups: whole items, or the values of an item that match. */
const search = (groups, needle) => {
    const has = texts => texts.some(text => text?.toLowerCase().includes(needle));
    return groups.map(({ title, items }) => ({
        title,
        items: items.flatMap(item => {
            if (has([item.code, item.name, item.note])) return [item];
            const values = (item.values ?? []).filter(has);
            return values.length ? [{ ...item, values }] : [];
        }),
    })).filter(({ items }) => items.length);
};

/** The guide of /dev/logs. `at` is a field to start from. */
export default function DevLogsManual({ locale, at, onClose }) {
    const dialog = useRef(null);
    const page = useRef(null);
    const [tab, setTab] = useState(at ? 'fields' : 'features');
    const [query, setQuery] = useState('');
    const t = (key, values) => say(locale, guide[key], values);
    const needle = query.trim().toLowerCase();
    const all = useMemo(() => guideSections(locale), [locale]);
    const sections = Object.entries(all)
        .map(([id, groups]) => ({ id, groups: needle ? search(groups, needle) : groups }))
        .filter(({ id, groups }) => (needle ? groups.length : id === tab));

    useLayoutEffect(() => {
        const element = dialog.current;
        element.showModal();
        element.querySelector('h2').focus({ preventScroll: true });
        element.querySelector('[data-at]')?.scrollIntoView({ block: 'center' });
        return () => element.close();
    }, []);
    const show = id => { setTab(id); setQuery(''); page.current.scrollTop = 0; };

    const valueList = values => (
        <dl className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
            {values.map(([code, text, more]) => (
                <div key={code} className="grid gap-x-4 py-1.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                    <dt><code className="break-all text-xs font-semibold">{code}</code></dt>
                    <dd className="break-words">{text}{more && <span className={cn('block text-xs leading-5', muted)}>{more}</span>}</dd>
                </div>
            ))}
        </dl>
    );
    const item = ({ code, name, note, values = [] }) => (
        <section key={code ?? name ?? ''} data-at={code && code === at ? '' : undefined}
            className={cn('px-4 py-3', code && code === at && 'bg-emerald-50 shadow-[inset_3px_0_theme(colors.emerald.600)] dark:bg-emerald-950')}>
            {name && <h4 className="flex flex-wrap items-baseline gap-x-2 font-semibold">{name}{code && <code className={cn('break-all text-xs font-normal', muted)}>{code}</code>}</h4>}
            {note && <p className="mt-0.5 text-sm leading-6">{note}</p>}
            {name && values.length > FOLD && !needle ? (
                <details><summary className={`cursor-pointer rounded py-2 text-sm font-semibold ${muted} ${focus}`}>{t('values', { n: values.length })}</summary>{valueList(values)}</details>
            ) : values.length > 0 && <div className={cn(name && 'mt-1')}>{valueList(values)}</div>}
        </section>
    );

    return (
        <dialog ref={dialog} aria-labelledby="logs-guide" onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === dialog.current) onClose(); }}
            className="m-0 ml-auto h-dvh max-h-none w-full max-w-none bg-slate-100 p-0 text-slate-950 shadow-2xl backdrop:bg-slate-950/50 dark:bg-slate-950 dark:text-slate-50 dark:[color-scheme:dark] sm:max-w-3xl">
            <div className="flex h-full flex-col">
                <header className="grid gap-2 border-b border-slate-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900 sm:px-5">
                    <div className="flex items-center justify-between gap-2">
                        <h2 id="logs-guide" tabIndex={-1} className="text-lg font-bold outline-none">{t('title')}</h2>
                        <button type="button" aria-label={say(locale, ui.close)} onClick={onClose} className={`grid size-11 place-items-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 ${focus}`}><X size={20} aria-hidden="true" /></button>
                    </div>
                    <label className="relative flex items-center">
                        <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 text-slate-500" />
                        <input type="search" aria-label={t('search')} placeholder={t('search')} value={query} onChange={event => { setQuery(event.target.value); page.current.scrollTop = 0; }}
                            className={`min-h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm placeholder:text-slate-500 dark:border-slate-600 dark:bg-slate-950 dark:placeholder:text-slate-400 ${focus}`} />
                    </label>
                    <nav className="flex gap-1 overflow-x-auto">
                        {['features', 'types', 'fields', 'reasons'].map(id => (
                            <button key={id} type="button" aria-pressed={!needle && tab === id} onClick={() => show(id)}
                                className={cn(`min-h-11 shrink-0 rounded-lg px-3 text-sm font-semibold focus-visible:ring-inset sm:min-h-10 ${focus}`, !needle && tab === id ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100' : muted)}>{t(id)}</button>
                        ))}
                    </nav>
                </header>
                <div ref={page} className="grid flex-1 content-start gap-4 overflow-y-auto overscroll-contain p-3 sm:p-5">
                    {sections.map(({ id, groups }) => groups.map(({ title, items }) => (
                        <section key={`${id}-${title}`}>
                            <h3 className="mb-1.5 px-1 text-sm font-bold">{needle && <span className={cn('font-normal', muted)}>{t(id)} · </span>}{title}</h3>
                            <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-300 bg-white dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900">{items.map(item)}</div>
                        </section>
                    )))}
                    {sections.length === 0 && <p role="status" className={cn('py-12 text-center text-sm', muted)}>{t('none')}</p>}
                </div>
            </div>
        </dialog>
    );
}
