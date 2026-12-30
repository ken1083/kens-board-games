import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router';
import {
    Activity, ArrowDown, ArrowUp, BookOpen, Braces, Bug, Check, ChevronDown, CircleCheck, Code, Columns3, Copy, DoorOpen, Download, EyeOff, FileSpreadsheet,
    FileText, Gamepad2, ListFilter, MessageSquare, Plug, Search, Server, ShieldAlert, Table2, TriangleAlert, Wrench, X,
} from 'lucide-react';
import DevHeader from '../components/DevHeader.jsx';
import { useLocale } from '../core/contexts/LocaleContext.jsx';
import { translate } from '../i18n/runtime.js';
import {
    EMPTY_LOG, LOG_LEVELS, LOG_TYPES, TYPE, addLogs, brief, collapse, columnsOf, compareValues, filterLogs, findIssues, flatten, groupLogs, inTime, minuteOf, nearby, parseLogs,
    roomLogs, sortLogs, timeBars, toCsv, valueOf,
} from '../lib/dev/serverLogs.js';
import { cn } from '../lib/utils';
import { categories, fields as fieldNames, levels, meanings, moves, reasonOf, samples, say, sentence, types, ui } from './devLogsCopy.js';
import { guide } from './devLogsManualCopy.js';
import DevLogsManual from './DevLogsManual.jsx';
import { workbenchText } from './devWorkbenchCopy.js';

const KEEP = 5000;
const PAGE = 200;
const GAP = 60_000;
// Names in `filters` that are not fields of a line. A pasted line can have fields with these names, so they get no filter.
const OWN = ['query', 'problems', 'heartbeats', 'fields', 'range'];
// More players than this do not fit side by side.
const MAX_LANES = 6;
const icons = { game: Gamepad2, room: DoorOpen, conn: Plug, chat: MessageSquare, security: ShieldAlert, server: Server, dev: Wrench, other: FileText };
const tagIcons = { bad: Bug, warn: ShieldAlert, no: X };

const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500';
const sampleFiles = import.meta.glob('../lib/dev/logSamples/*.txt', { query: '?raw', import: 'default' });
const card = 'rounded-2xl border border-slate-300 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900';
const button = `inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold transition-colors hover:border-emerald-500 dark:border-slate-600 dark:bg-slate-950 ${focus}`;
const pressed = 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900';
const muted = 'text-slate-600 dark:text-slate-400';
const link = `min-h-11 min-w-11 rounded font-semibold text-emerald-700 underline underline-offset-4 dark:text-emerald-400 sm:min-h-8 ${focus}`;
const summary = `cursor-pointer rounded py-3 text-sm font-semibold ${muted} ${focus}`;
const pre = 'overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-slate-100 p-3 font-mono text-xs leading-5 dark:bg-slate-950';
const tagTone = {
    bad: 'bg-rose-700 text-white dark:bg-rose-300 dark:text-rose-950',
    warn: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
    no: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600',
};
const meaningTone = { bad: 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-100', warn: tagTone.warn, no: 'bg-slate-100 dark:bg-slate-800' };
const playerTones = [
    'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200', 'bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200',
    'bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200', 'bg-teal-100 text-teal-900 dark:bg-teal-950 dark:text-teal-200',
    'bg-pink-100 text-pink-900 dark:bg-pink-950 dark:text-pink-200', 'bg-lime-100 text-lime-900 dark:bg-lime-950 dark:text-lime-200',
];
const playerDots = ['bg-sky-500', 'bg-violet-500', 'bg-orange-500', 'bg-teal-500', 'bg-pink-500', 'bg-lime-600'];
const toneOf = (tones, player) => tones[(player.charCodeAt(0) - 65) % tones.length];
const neutral = 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
const bubbleTone = { bad: tagTone.bad, warn: tagTone.warn, no: 'border-dashed border-slate-500 bg-white dark:border-slate-400 dark:bg-slate-900' };
const bubble = `min-h-11 min-w-0 break-words rounded-lg border border-transparent px-3 py-1.5 text-left text-sm hover:border-current sm:min-h-9 ${focus}`;
// Phones show one column with names. Wide screens give every player a column with a line on its left.
const lane = 'grid grid-cols-[4rem_minmax(0,1fr)] items-start';
const lanes = 'lg:grid-cols-[4.5rem_repeat(var(--lanes),minmax(0,1fr))]';
const laneLines = '[--line:theme(colors.slate.200)] dark:[--line:theme(colors.slate.800)] lg:[background:repeating-linear-gradient(90deg,var(--line)_0_1px,transparent_1px_calc(100%/var(--lanes)))_4.5rem_0/calc(100%-4.5rem)_100%_no-repeat]';
// With the detail panel open, a wide screen shows the type as an icon only.
const rowGrid = 'grid w-full grid-cols-[3.75rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-3 sm:grid-cols-[4.5rem_8rem_minmax(0,1fr)_3rem_auto] sm:px-4';

const typesIn = category => Object.keys(LOG_TYPES).filter(type => type.startsWith(`${category}/`));
const date = ms => new Date(ms).toLocaleDateString('sv-SE');
const day = ms => date(ms).slice(5);
const clock = ms => new Date(ms).toLocaleTimeString('en-GB');
const span = (locale, ms) => {
    const [unit, size] = ms >= 3_600_000 ? ['hour', 3_600_000] : ms >= 60_000 ? ['minute', 60_000] : ['second', 1000];
    return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(Math.floor(ms / size));
};
const gameName = (locale, id) => id && translate(`games:${id}.name`, locale, { defaultValue: id });
const lineText = (locale, entry) => sentence(locale, entry, gameName(locale, entry.record.gameType));
const plainText = (locale, entry) => [entry.player && `${say(locale, ui.player)} ${entry.player}`, lineText(locale, entry), reasonOf(locale, entry.record)].filter(Boolean).join(' ');

function download(name, type, text) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** What the local server logs, live (platform/server/src/utils/devLogs.js). */
function useServerLogs() {
    const [log, setLog] = useState(EMPTY_LOG);
    const [online, setOnline] = useState(true);
    const last = useRef('');
    useEffect(() => {
        let source, retry, timer;
        let waiting = [];
        const show = () => {
            const lines = waiting.map(message => message.data).join('\n');
            last.current = waiting.at(-1).lastEventId;
            waiting = [];
            timer = undefined;
            setLog(current => addLogs(current, parseLogs(lines), KEEP));
        };
        const connect = () => {
            source = new EventSource(`/api/dev/logs?after=${last.current}`);
            source.onopen = () => setOnline(true);
            source.onmessage = message => { waiting.push(message); timer ??= setTimeout(show, 100); };
            // While the server restarts, Vite's proxy answers 500 and EventSource stops trying by itself.
            source.onerror = () => { source.close(); setOnline(false); retry = setTimeout(connect, 1000); };
        };
        connect();
        return () => { source.close(); clearTimeout(retry); clearTimeout(timer); };
    }, []);
    return { log, online };
}

/** A button that opens a menu below all of it. Arrow keys move through the menu. */
function Dropdown({ label, value, on, Icon, look, end, disabled, children }) {
    const id = useId();
    // The table has a menu in every column, so a menu has content only while it is open.
    const [filled, setFilled] = useState(false);
    const menu = useRef(null);
    const onKeyDown = event => {
        // Escape closes the menu only, not the line details as well.
        if (event.key === 'Escape' && menu.current.matches(':popover-open')) event.stopPropagation();
        // In a date the arrow keys change the number.
        if ((event.key !== 'ArrowDown' && event.key !== 'ArrowUp') || event.target.type === 'datetime-local') return;
        event.preventDefault();
        menu.current.showPopover();
        const items = [...menu.current.querySelectorAll('input, button:not(:disabled)')];
        const at = items.indexOf(document.activeElement);
        (event.key === 'ArrowDown' ? items[(at + 1) % items.length] : items.at(Math.max(at, 0) - 1)).focus();
    };
    return (
        <div onKeyDown={onKeyDown} className="shrink-0">
            <button type="button" popoverTarget={id} disabled={disabled} style={{ anchorName: `--${id}` }}
                className={cn(look ? `flex min-h-12 w-full items-center gap-2 whitespace-nowrap px-3 text-left hover:bg-slate-100 focus-visible:ring-inset dark:hover:bg-slate-800 ${focus}` : button, 'disabled:opacity-50', on && 'border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950')}>
                {Icon && <Icon size={16} aria-hidden="true" />}
                {look ?? (value === undefined ? label : <><span className={cn('font-normal', muted)}>{label}</span><span className="max-w-52 truncate">{value}</span></>)}
                <ChevronDown size={16} aria-hidden="true" className="-mr-1 shrink-0" />
            </button>
            {/* It shrinks to the space below and opens upwards only when that is very small. Without anchor positioning it is in the middle of the screen.
                The last two places are for a menu that is too wide to line up with either side of its button. */}
            <div ref={menu} id={id} popover="auto" role="group" aria-label={label} onBeforeToggle={event => event.newState === 'open' && flushSync(() => setFilled(true))} onToggle={event => setFilled(event.newState === 'open')} style={{ positionAnchor: `--${id}` }}
                className={cn('max-h-[max(min(15rem,40dvh),min(26rem,calc(100%-1rem)))] w-max min-w-[max(14rem,anchor-size(width))] max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-xl border border-slate-300 bg-white p-1.5 text-sm text-slate-950 shadow-xl [position-try-fallbacks:flip-block,flip-inline,flip-block_flip-inline,bottom,top] dark:border-slate-600 dark:bg-slate-900 dark:text-slate-50 dark:[color-scheme:dark] supports-[position-area:bottom]:mx-0 supports-[position-area:bottom]:my-1',
                    end ? '[position-area:bottom_span-left]' : '[position-area:bottom_span-right]')}>{filled && (typeof children === 'function' ? children() : children)}</div>
        </div>
    );
}

const option = 'flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 sm:min-h-9';

/** Checkboxes for any number of values. `options`: { values, name, count, look, sub }, where one box can stand for several values. */
function Choices({ options, chosen, onChange, t }) {
    const [query, setQuery] = useState('');
    const long = options.length > 12;
    const found = options.filter(({ name }) => !long || name.toLowerCase().includes(query.trim().toLowerCase()));
    const box = (key, { name, count, look = name, sub }, checked, mixed, toggle) => (
        <label key={key} className={cn(option, sub && 'pl-8', checked && 'font-semibold')}>
            <input type="checkbox" checked={checked} ref={input => { if (input) input.indeterminate = mixed; }} onChange={toggle} className={`size-4 shrink-0 accent-emerald-700 dark:accent-emerald-400 ${focus}`} />
            <span className="min-w-0 flex-1 truncate">{look}</span>
            <span className={cn('pl-3 text-xs font-normal tabular-nums', muted)}>{count}</span>
        </label>
    );
    return <>
        {long && <input type="search" aria-label={t('find')} placeholder={t('find')} value={query} onChange={event => setQuery(event.target.value)}
            className={`mb-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 placeholder:text-slate-500 dark:border-slate-600 dark:bg-slate-950 dark:placeholder:text-slate-400 sm:min-h-9 ${focus}`} />}
        {box('', { name: t('all') }, chosen.length === 0, false, () => onChange([]))}
        <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
        {found.slice(0, PAGE).map(choice => {
            const { values } = choice;
            const have = values.filter(value => chosen.includes(value)).length;
            const rest = chosen.filter(value => !values.includes(value));
            return box(values.join(), choice, have === values.length, have > 0 && have < values.length, () => onChange(have === values.length ? rest : [...rest, ...values]));
        })}
        {found.length > PAGE && <p className={cn('px-2.5 py-2 text-xs', muted)}>{t('moreValues', { n: found.length - PAGE })}</p>}
    </>;
}

/** One entry of a menu that closes after a click. */
function MenuItem({ onClick, className, children, ...props }) {
    return <button type="button" {...props} onClick={event => { event.currentTarget.closest('[popover]').hidePopover(); onClick(); }} className={cn(option, 'disabled:opacity-50', focus, className)}>{children}</button>;
}

function Toggle({ Icon, on, count, onClick, children }) {
    return (
        <button type="button" aria-pressed={Boolean(on)} onClick={onClick} className={cn(button, on && pressed)}>
            <Icon size={16} aria-hidden="true" />{children}{count !== undefined && <span className="font-normal tabular-nums">{count}</span>}
        </button>
    );
}

function Segments({ label, options, value, onChange }) {
    return (
        <div role="group" aria-label={label} className="inline-flex max-w-full gap-1 justify-self-start rounded-xl border border-slate-300 bg-white p-0.5 dark:border-slate-600 dark:bg-slate-950">
            {options.map(([id, name]) => (
                <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
                    className={cn(`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold sm:px-4 ${focus}`, value === id ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100' : muted)}>{name}</button>
            ))}
        </div>
    );
}

export default function DevLogs() {
    const { locale } = useLocale();
    const t = (key, values) => say(locale, ui[key], values);
    const live = useServerLogs();
    const [source, setSource] = useState('local');
    const [pasted, setPasted] = useState('');
    const [tab, setTab] = useState('all');
    const [roomId, setRoomId] = useState();
    const [filters, setFilters] = useState({});
    const [group, setGroup] = useState('');
    const [table, setTable] = useState(false);
    const [sort, setSort] = useState(null);
    // The table columns to show; none chosen shows every column that is not empty.
    const [columns, setColumns] = useState([]);
    const [codes, setCodes] = useState(false);
    const [open, setOpen] = useState(new Set());
    const [picked, setPicked] = useState(null);
    const [limit, setLimit] = useState(PAGE);
    const [note, setNote] = useState('');
    // The field the guide opens at; '' is its first page, undefined is closed.
    const [manual, setManual] = useState();

    const local = source === 'local';
    const pastedLog = useMemo(() => addLogs(EMPTY_LOG, parseLogs(pasted)), [pasted]);
    const { entries, players } = local ? live.log : pastedLog;

    // Lines after `hold.id` wait behind the "new" button while paused or scrolled down, so the list stays still.
    const [hold, setHold] = useState(null);
    const newest = live.log.lastId;
    useEffect(() => {
        const onScroll = () => {
            // The table scrolls by itself.
            const box = document.getElementById('log-table');
            const away = box ? box.scrollTop > 0 : window.scrollY > 300;
            setHold(current => (current?.paused ? current : away ? current ?? { id: newest } : null));
        };
        window.addEventListener('scroll', onScroll, { passive: true, capture: true });
        return () => window.removeEventListener('scroll', onScroll, { capture: true });
    }, [newest]);
    // A room reads downwards, so new lines at its end move nothing.
    const still = local && hold && (hold.paused || tab !== 'rooms') ? hold.id : Infinity;
    const visible = useMemo(() => entries.filter(({ id }) => id <= still), [entries, still]);
    const issues = useMemo(() => findIssues(visible, entry => `${lineText(locale, entry)} ${reasonOf(locale, entry.record)}`), [visible, locale]);
    const errors = issues.filter(({ kind }) => kind === 'bad').length;
    const { rooms, outside } = useMemo(() => roomLogs(visible), [visible]);
    const room = roomId === '' ? undefined : rooms.find(({ id }) => id === roomId) ?? rooms.at(-1);

    const { range } = filters;
    const matching = useMemo(() => {
        const { range: _, ...values } = filters;
        return filterLogs(entries, values, entry => plainText(locale, entry));
    }, [entries, filters, locale]);
    const chosenOf = key => (Object.hasOwn(filters, key) ? filters[key] : []);
    const inRange = inTime(matching, range);
    const shown = inRange.filter(({ id }) => id <= still);
    const watched = { all: inRange, issues: entries.filter(({ severity }) => severity), rooms: entries.filter(({ record }) => record.roomId === room?.id) }[tab];
    const waiting = watched.filter(({ id }) => id > still).length;
    const bars = timeBars(entries, matching);
    const tallest = Math.max(1, ...bars.map(bar => bar.total));
    const timed = entries.filter(entry => entry.ms);
    // Not the first and last line: a terminal prints no date, so a log over midnight seems to go back.
    const [first, last] = timed.reduce(([least, most], { ms }) => [Math.min(least, ms), Math.max(most, ms)], [Infinity, -Infinity]);
    const manyDays = timed.length > 0 && date(first) !== date(last);
    // With the date when the log has several days or this is another day, and with the year when that differs too.
    const moment = ms => {
        const sameYear = date(ms).slice(0, 4) === date(first).slice(0, 4);
        return `${manyDays || date(ms) !== date(first) ? `${sameYear ? day(ms) : date(ms)} ` : ''}${clock(ms).slice(0, 5)}`;
    };
    const beats = entries.filter(entry => entry.type === 'server/beat').length;
    const filtering = Object.entries(filters).some(([key, value]) => key !== 'heartbeats' && (Array.isArray(value) ? value.length : value));
    const pickedEntry = entries.find(entry => entry.id === picked);
    const aside = tab === 'all' && pickedEntry;

    const setFilter = (key, value) => setFilters(current => ({ ...current, [key]: value }));
    const setFields = change => setFilters(current => ({ ...current, fields: change(current.fields ?? []) }));
    const showOnly = field => {
        const { key, value } = field;
        if (tab === 'all') setFields(current => [...current.filter(other => other.key !== key || other.value !== value), field]);
        else { openTab('all'); setFilters({ fields: [field] }); }
        window.scrollTo(0, 0);
    };
    const typeName = type => `${say(locale, categories[type.split('/')[0]])} · ${say(locale, types[type])}`;
    const names = {
        __proto__: null,
        roomId: value => value,
        playerId: value => `${t('player')} ${players.get(value)} · ${value.slice(0, 8)}`,
        gameType: value => gameName(locale, value),
        [TYPE]: typeName,
        level: value => (levels[value] ? say(locale, levels[value]) : value),
    };
    const valueName = (key, value) => (value ? names[key]?.(value) ?? value : t('blank'));
    const fieldName = key => { const name = fieldNames[key] ?? fieldNames[key.split('.')[0]]; return name && say(locale, name); };
    // A filter button has its own label, so this leaves out what the label says.
    const chosenText = key => {
        const chosen = chosenOf(key);
        const parts = key === TYPE
            ? Object.keys(categories).flatMap(category => (typesIn(category).every(type => chosen.includes(type)) ? [say(locale, categories[category])]
                : typesIn(category).filter(type => chosen.includes(type)).map(type => say(locale, types[type]))))
            : chosen.map(value => (key === 'playerId' && value ? players.get(value) : valueName(key, value)));
        if (!parts.length) return t('all');
        return parts.length > 3 ? t('chosen', { n: parts.length }) : parts.join(locale === 'en' ? ', ' : '、');
    };
    const setTime = change => {
        const { from = '', to = '' } = { ...range, ...change };
        setFilter('range', from || to ? { from, to } : undefined);
    };
    const timeText = () => {
        if (!range) return t('all');
        const [from, to] = [range.from, range.to].map(value => value && moment(Date.parse(value)));
        if (!from || !to) return from ? t('after', { time: from }) : t('before', { time: to });
        return from === to ? from : `${from} – ${to}`;
    };
    const labels = { roomId: t('room'), playerId: t('player'), gameType: t('game'), [TYPE]: t('type'), level: t('level') };
    const showsBeats = filters.heartbeats || chosenOf(TYPE).includes('server/beat');
    const meaningOf = ({ record, severity }) => severity && say(locale, meanings[record.reason] ?? meanings[record.event] ?? meanings[severity]);

    const toggleOpen = key => setOpen(current => {
        const next = new Set(current);
        if (!next.delete(key)) next.add(key);
        return next;
    });
    const reset = () => { setFilters({}); setSort(null); setColumns([]); setPicked(null); setOpen(new Set()); setLimit(PAGE); setRoomId(); };
    function openTab(id) {
        setTab(id);
        setPicked(null);
        setLimit(PAGE);
        // Stay in this room when a newer one opens.
        if (id === 'rooms') setRoomId(current => current ?? rooms[0]?.id);
    }
    const openRoom = id => {
        flushSync(() => { openTab('rooms'); setRoomId(id); });
        window.scrollTo(0, 0);
        document.getElementById('room-title').focus({ preventScroll: true });
    };
    const closeDetails = () => {
        document.querySelector(`[data-log="${picked}"] button`)?.focus({ preventScroll: true });
        setPicked(null);
    };
    const showNew = () => {
        setHold(hold.paused ? { ...hold, id: newest } : null);
        const box = document.getElementById('log-table');
        if (box) box.scrollTop = 0;
        else if (tab !== 'rooms') window.scrollTo(0, 0);
    };
    const flash = text => { setNote(text); setTimeout(() => setNote(''), 2000); };
    const copyText = async text => {
        // Without HTTPS or localhost (npm run dev:lan) the browser has no clipboard.
        try { await navigator.clipboard.writeText(text); flash(t('copied')); } catch { flash(t('copyFailed')); }
    };
    const exportAs = kind => {
        const name = `kbg-logs-${new Date().toLocaleString('sv-SE').replace(/\D+/g, '-')}`;
        if (kind === 'copy') return copyText(shown.map(entry => [entry.ms && clock(entry.ms), entry.record.roomId, plainText(locale, entry)].filter(Boolean).join(' ')).join('\n'));
        if (kind === 'csv') download(`${name}.csv`, 'text/csv', inTable ? toCsv(tableRows, tableColumns) : toCsv(shown));
        else download(`${name}.jsonl`, 'application/x-ndjson', shown.map(entry => JSON.stringify(entry.record)).join('\n'));
        flash(t('saved'));
    };
    // Chrome's own paste takes over 20 s for 5000 lines, so the text goes in directly. The cost: Ctrl+Z cannot undo it.
    const pasteFast = event => {
        event.preventDefault();
        const box = event.target;
        box.setRangeText(event.clipboardData.getData('text').replace(/\r\n/g, '\n'), box.selectionStart, box.selectionEnd, 'end');
        setPasted(box.value);
        reset();
    };
    const showAround = entry => {
        const heartbeats = entry.type === 'server/beat';
        const lines = filterLogs(entries, { heartbeats }).reverse();
        const rows = table ? lines.map(one => [one]) : collapse(lines);
        const index = rows.findIndex(row => row.includes(entry));
        flushSync(() => {
            setTab('all');
            setPicked(entry.id);
            setHold(current => current && { ...current, id: Math.max(current.id, entry.id) });
            setFilters({ heartbeats });
            setGroup('');
            setSort(null);
            setLimit(current => Math.max(current, index + 50));
            if (rows[index].length > 1) setOpen(current => new Set(current).add(`row-${rows[index].at(-1).id}`));
        });
        // The clicked button is gone now, so the focus moves to the line.
        const row = document.querySelector(`[data-log="${entry.id}"] button`);
        row?.scrollIntoView({ block: 'center' });
        row?.focus({ preventScroll: true });
    };

    const chip = ({ player, record }) => player && <span key={player} title={record.playerId} className={cn('whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold', toneOf(playerTones, player))}>{t('player')} {player}</span>;
    const tag = (severity, content = t(severity)) => {
        const Icon = tagIcons[severity];
        return <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold', tagTone[severity])}><Icon size={13} aria-hidden="true" />{content}</span>;
    };
    const code = ({ record }) => codes && record.event && <code className="break-all rounded bg-slate-500/10 px-1.5 text-xs">{[record.event, record.result, record.actionType].filter(Boolean).join(' · ')}</code>;
    const text = entry => <>
        {chip(entry)}
        <span className="min-w-0 break-words">{lineText(locale, entry)}</span>
        {reasonOf(locale, entry.record) && <span className={muted}>· {reasonOf(locale, entry.record)}</span>}
        {code(entry)}
    </>;
    const time = (entry, className) => (
        <time dateTime={entry.record.time} className={cn('font-mono text-xs tabular-nums', muted, className)}>
            {entry.ms && <>{manyDays && <span className="block">{day(entry.ms)}</span>}{clock(entry.ms)}</>}
        </time>
    );
    const chevron = on => <ChevronDown size={16} aria-hidden="true" className={cn('shrink-0 transition-transform', on && 'rotate-180')} />;
    // The columns every row has: time, type, sentence, room and what is on the right.
    const cells = (entry, sentenceCell, right) => {
        const Icon = icons[entry.type.split('/')[0]];
        return <>
            {time(entry)}
            <span title={typeName(entry.type)} className={cn('hidden min-w-0 items-center gap-2 text-xs sm:flex', muted)}>
                <Icon size={16} aria-hidden="true" className="shrink-0" /><span className={aside ? 'lg:sr-only' : undefined}>{say(locale, types[entry.type])}</span>
            </span>
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm">{sentenceCell}</span>
            <span className={cn('hidden font-mono text-xs sm:block', muted)}>{entry.record.roomId}</span>
            <span className="flex items-center justify-end gap-1 sm:min-w-20">{right}</span>
        </>;
    };
    const rowClass = (severity, extra) => cn(rowGrid, 'min-h-11 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800', focus, 'focus-visible:ring-inset',
        aside && 'lg:grid-cols-[4.5rem_1rem_minmax(0,1fr)_3rem_auto]', severity === 'bad' && 'bg-rose-50 dark:bg-rose-950/60', extra);
    const line = entry => (
        <li key={entry.id} data-log={entry.id}>
            <button type="button" aria-expanded={picked === entry.id} onClick={() => setPicked(picked === entry.id ? null : entry.id)}
                className={rowClass(entry.severity, picked === entry.id && 'bg-emerald-50 shadow-[inset_3px_0_theme(colors.emerald.600)] dark:bg-emerald-950')}>
                {cells(entry, text(entry), entry.severity && tag(entry.severity))}
            </button>
            {!aside && picked === entry.id && <div className="border-t border-slate-200 p-4 dark:border-slate-800">{meaning(entry)}{facts(entry)}</div>}
        </li>
    );
    const repeated = row => {
        const oldest = row.at(-1);
        const key = `row-${oldest.id}`;
        const people = [...new Map(row.map(entry => [entry.player, entry])).values()].sort((a, b) => (a.player > b.player ? 1 : -1));
        return (
            <li key={key}>
                <button type="button" aria-expanded={open.has(key)} onClick={() => toggleOpen(key)} className={rowClass(oldest.severity)}>
                    {cells(oldest, oldest.severity ? <>{text(oldest)}<b>×{row.length}</b></> : <>{people.map(chip)}<span className={muted}>{t('steps', { n: row.length })}</span></>,
                        <>{oldest.severity && tag(oldest.severity)}{chevron(open.has(key))}</>)}
                </button>
                {open.has(key) && <ul className="divide-y divide-slate-200 border-t border-slate-200 bg-slate-50 pl-3 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/50">{row.map(line)}</ul>}
            </li>
        );
    };
    // `lines` are newest first.
    const list = lines => {
        const rows = collapse(lines);
        return <>
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">{rows.slice(0, limit).map(row => (row.length > 1 ? repeated(row) : line(row[0])))}</ul>
            {rows.length > limit && <button type="button" onClick={() => setLimit(limit + PAGE)} className={cn(link, 'w-full border-t border-slate-200 dark:border-slate-800')}>{t('more')}</button>}
        </>;
    };
    const newestFirst = shown.toReversed();
    const groups = group && (
        <ul className="grid gap-2">
            {groupLogs(newestFirst, group).map(([value, lines]) => {
                const key = `${group}-${value}`;
                const bad = lines.filter(entry => entry.severity === 'bad').length;
                const no = lines.filter(entry => entry.severity).length - bad;
                return (
                    <li key={key} className={`${card} overflow-hidden`}>
                        <button type="button" aria-expanded={open.has(key)} onClick={() => toggleOpen(key)} className={`flex min-h-12 w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-left text-sm hover:bg-slate-100 focus-visible:ring-inset dark:hover:bg-slate-800 ${focus}`}>
                            <span className="font-semibold">{value ? names[group](value) : t('without')}</span>
                            <span className={muted}>{t('lines', { n: lines.length })}{lines[0].ms && ` · ${t('last', { time: clock(lines[0].ms) })}`}</span>
                            <span className="ml-auto flex items-center gap-1">
                                {bad > 0 && tag('bad', bad)}{no > 0 && tag('no', no)}
                                {chevron(open.has(key))}
                            </span>
                        </button>
                        {open.has(key) && <div className="border-t border-slate-200 dark:border-slate-800">{list(lines)}</div>}
                    </li>
                );
            })}
        </ul>
    );

    const meaning = entry => entry.severity && <p className={cn('mb-3 rounded-lg px-3 py-2 text-sm leading-6', meaningTone[entry.severity])}>{meaningOf(entry)}</p>;
    // A function, so `line` above can use it.
    function facts(entry) {
        const { record } = entry;
        const some = [
            [t('time'), entry.ms && new Date(entry.ms).toLocaleString('sv-SE')], [t('type'), typeName(entry.type)], [t('room'), record.roomId],
            [t('game'), gameName(locale, record.gameType)], [t('action'), record.actionType && `${moves[record.actionType] ? say(locale, moves[record.actionType]) : ''} (${record.actionType})`],
            [t('reason'), [reasonOf(locale, record), record.errorCode && `(${record.errorCode})`].filter(Boolean).join(' ')],
            [t('took'), record.durationMs !== undefined && `${record.durationMs} ms`], [t('event'), [record.event, record.result].filter(Boolean).join(' · ')],
        ].filter(([, value]) => value);
        const all = flatten(record);
        return <>
            <dl className="mb-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
                {some.map(([name, value]) => <div key={name} className="contents"><dt className={muted}>{name}</dt><dd className="break-words">{value}</dd></div>)}
            </dl>
            {record.err?.stack && <><h3 className="mb-1 text-sm font-semibold">{t('stack')}</h3><pre className={`mb-4 ${pre}`}>{record.err.stack}</pre></>}
            <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => copyText(brief(entry, entries, meaningOf(entry)))} className={cn(button, 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-slate-950')}><Copy size={16} aria-hidden="true" />{t('copy')}</button>
                {tab !== 'rooms' && rooms.some(({ lines }) => lines.includes(entry)) && <button type="button" onClick={() => openRoom(record.roomId)} className={button}><DoorOpen size={16} aria-hidden="true" />{t('openRoom')}</button>}
                {tab === 'all' && record.roomId && <button type="button" onClick={() => setFilter('roomId', [record.roomId])} className={button}>{t('onlyRoom')}</button>}
                {tab === 'all' && record.playerId && <button type="button" onClick={() => setFilter('playerId', [record.playerId])} className={button}>{t('onlyPlayer')}</button>}
                {(tab !== 'all' || filtering || group || sort) && <button type="button" onClick={() => showAround(entry)} className={button}>{t('around')}</button>}
            </div>
            <details className="mt-3">
                <summary className={summary}>{t('fields', { n: all.length })}</summary>
                <p className={cn('mb-1 text-xs', muted)}>{t('fieldHint')}</p>
                <table className="w-full text-sm">
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {all.map(([key, value]) => {
                            const name = fieldName(key);
                            return (
                                <tr key={key}>
                                    <th scope="row" className={cn('w-2/5 pr-2 text-left align-top font-normal', muted)}>
                                        {name ? <button type="button" title={say(locale, guide.about)} onClick={() => setManual(key.split('.')[0])} className={`min-h-11 w-full rounded py-1.5 text-left hover:text-emerald-700 dark:hover:text-emerald-400 ${focus}`}>{name}<code className="block break-all text-xs underline decoration-dotted underline-offset-4">{key}</code></button> : <code className="block break-all py-1.5 text-xs">{key}</code>}
                                    </th>
                                    <td className="align-top"><button type="button" onClick={() => showOnly({ key, value })}
                                        className={`min-h-11 w-full whitespace-pre-wrap break-all rounded px-2 py-1.5 text-left hover:bg-emerald-50 dark:hover:bg-emerald-950 ${focus}`}>{value}</button></td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </details>
            <details><summary className={summary}>{t('raw')}</summary><pre className={pre}>{JSON.stringify(record, null, 2)}</pre></details>
        </>;
    }
    const details = entry => (
        <aside aria-label={t('details')} className={`${card} fixed inset-x-0 bottom-0 z-20 max-h-[78dvh] overflow-y-auto rounded-b-none p-4 shadow-2xl lg:sticky lg:inset-auto lg:top-3 lg:max-h-[calc(100dvh-1.5rem)] lg:rounded-b-2xl lg:shadow-sm`}>
            <div className="mb-3 flex items-start justify-between gap-2">
                <h2 className="flex min-w-0 flex-wrap items-center gap-2 pt-2 font-semibold">{chip(entry)}<span className="min-w-0 break-words">{lineText(locale, entry)}</span></h2>
                <button type="button" aria-label={t('close')} onClick={closeDetails} className={cn(button, 'min-w-11 justify-center px-0')}><X size={18} aria-hidden="true" /></button>
            </div>
            {meaning(entry)}{facts(entry)}
        </aside>
    );

    const issueCard = ({ kind, lines }) => {
        const last = lines.at(-1);
        const key = `issue-${lines[0].id}`;
        const Icon = tagIcons[kind];
        return (
            <li key={key} className={cn(card, 'overflow-hidden', kind === 'bad' && 'border-rose-700 dark:border-rose-400')}>
                <button type="button" aria-expanded={open.has(key)} onClick={() => toggleOpen(key)} className={`flex w-full items-center gap-3 p-4 text-left hover:bg-slate-100 focus-visible:ring-inset dark:hover:bg-slate-800 ${focus}`}>
                    <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', meaningTone[kind])}><Icon size={18} aria-hidden="true" /></span>
                    <span className="grid min-w-0 flex-1 gap-0.5">
                        <span className="break-words"><b className={cn('inline-block', last.player && 'first-letter:uppercase')}>{lineText(locale, last)}</b>{reasonOf(locale, last.record) && <span className={muted}> · {reasonOf(locale, last.record)}</span>} {code(last)}</span>
                        <span className="text-sm">{meaningOf(last)}</span>
                        <span className={cn('text-xs', muted)}>{[t('times', { n: lines.length }), last.ms && t('last', { time: clock(last.ms) }), last.record.roomId, gameName(locale, last.record.gameType)].filter(Boolean).join(' · ')}</span>
                    </span>
                    {chevron(open.has(key))}
                </button>
                {open.has(key) && (
                    <div className="border-t border-slate-200 p-4 dark:border-slate-800">
                        {facts(last)}
                        <h3 className="mb-2 mt-4 text-sm font-semibold">{t('happened')}</h3>
                        <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">{nearby(visible, last).map(line)}</ul>
                    </div>
                )}
            </li>
        );
    };
    const issueList = () => {
        const beat = visible.findLast(({ type }) => type === 'server/beat');
        const Icon = errors ? Bug : CircleCheck;
        const cards = kind => <ul className="grid gap-2">{issues.filter(issue => issue.kind === kind).map(issueCard)}</ul>;
        const title = (kind, name) => <>{name} <span className="font-normal">{issues.filter(issue => issue.kind === kind).length}</span></>;
        const has = kind => issues.some(issue => issue.kind === kind);
        return (
            <div className="grid gap-4">
                <div className={cn('flex items-center gap-3 rounded-2xl px-4 py-3', errors ? meaningTone.bad : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100')}>
                    <Icon size={24} aria-hidden="true" className="shrink-0" />
                    <div><p className="font-semibold">{errors ? t('errors', { n: errors }) : t('noErrors')}</p>{beat && <p className="text-sm">{beat.ms && clock(beat.ms)} {lineText(locale, beat)}</p>}</div>
                </div>
                {[['bad', t('needsFix')], ['warn', t('worthLook')]].map(([kind, name]) => has(kind) && <section key={kind}><h2 className="mb-2 text-sm font-semibold">{title(kind, name)}</h2>{cards(kind)}</section>)}
                {has('no') && <details><summary className={summary}>{title('no', t('normal'))}</summary>{cards('no')}</details>}
            </div>
        );
    };

    const timeline = ({ lines, people }) => {
        const wide = people.length > 0 && people.length <= MAX_LANES;
        const row = wide ? `${lane} ${lanes}` : lane;
        const across = wide && 'lg:col-[2/-1]';
        const event = (entry, repeat) => {
            const { id, player, severity, record } = entry;
            const reason = reasonOf(locale, record);
            return (
                <li key={id} data-log={id} className={cn(row, 'py-1')}>
                    {time(entry, 'pt-2.5')}
                    <div className={cn('flex min-w-0 flex-wrap items-center gap-1 px-1.5', wide && player ? 'lg:col-start-[var(--at)]' : across)} style={{ '--at': people.indexOf(player) + 2 }}>
                        <button type="button" aria-expanded={picked === id} onClick={() => setPicked(picked === id ? null : id)}
                            className={cn(bubble, bubbleTone[severity] ?? (player ? toneOf(playerTones, player) : neutral), picked === id && 'border-current')}>
                            {player && <b className={cn('mr-1.5', wide && 'lg:hidden')}>{t('player')} {player}</b>}{lineText(locale, entry)} {code(entry)}
                            {reason && <small className="block text-xs">{reason}</small>}
                        </button>
                        {repeat}
                    </div>
                    {picked === id && <div className="col-span-full my-2 rounded-xl border border-slate-300 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">{meaning(entry)}{facts(entry)}</div>}
                </li>
            );
        };
        const rows = collapse(lines);
        const latest = rows.slice(-limit);
        return (
            <div className="px-3 pb-4 sm:px-4" style={{ '--lanes': people.length }}>
                {rows.length > limit && <button type="button" onClick={() => setLimit(limit + PAGE)} className={cn(link, 'w-full')}>{t('more')}</button>}
                {wide && <div aria-hidden="true" className={cn('sticky top-0 z-[1] hidden border-b border-slate-200 bg-white py-2 dark:border-slate-800 dark:bg-slate-900 lg:grid', lanes)}><span />{people.map(player => <span key={player} className="px-1.5">{chip(lines.find(entry => entry.player === player))}</span>)}</div>}
                <ol className={cn('pt-2', wide && laneLines)}>
                    {latest.map((run, index) => {
                        const [first] = run;
                        const quiet = index > 0 && first.ms - latest[index - 1].at(-1).ms;
                        const key = `run-${first.id}`;
                        const on = open.has(key);
                        return (
                            <Fragment key={key}>
                                {quiet > GAP && <li className={cn('flex items-center gap-3 bg-white py-2 text-xs before:h-px before:flex-1 before:bg-slate-300 after:h-px after:flex-1 after:bg-slate-300 dark:bg-slate-900 dark:before:bg-slate-700 dark:after:bg-slate-700', muted)}>{t('gap', { time: span(locale, quiet) })}</li>}
                                {first.severity || run.length === 1
                                    ? event(first, run.length > 1 && <button type="button" aria-expanded={on} onClick={() => toggleOpen(key)} className={cn(link, 'text-sm')}>×{run.length}</button>)
                                    : (
                                        <li className={cn(row, 'py-1')}>
                                            {time(first, 'pt-2.5')}
                                            <div className={cn('px-1.5', across)}>
                                                <button type="button" aria-expanded={on} onClick={() => toggleOpen(key)} className={cn(bubble, neutral, 'inline-flex max-w-full items-center gap-2 border-slate-300 dark:border-slate-600')}>
                                                    <Gamepad2 size={16} aria-hidden="true" className="shrink-0" /><span className="shrink-0">{t('steps', { n: run.length })}</span>
                                                    <span aria-hidden="true" className="flex min-w-0 flex-wrap gap-1">{run.map(({ id, player }) => <span key={id} className={cn('size-2 rounded-sm', player && toneOf(playerDots, player))} />)}</span>
                                                    {chevron(on)}
                                                </button>
                                            </div>
                                        </li>
                                    )}
                                {on && run.slice(first.severity ? 1 : 0).map(entry => event(entry))}
                            </Fragment>
                        );
                    })}
                </ol>
            </div>
        );
    };
    const roomButton = (id, content) => (
        <button key={id} type="button" aria-current={(room?.id ?? '') === id} onClick={() => { setRoomId(id); setPicked(null); setLimit(PAGE); }}
            className={cn(`grid w-56 shrink-0 content-start gap-1 rounded-xl p-3 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 lg:w-auto ${focus}`, (room?.id ?? '') === id && 'bg-emerald-50 shadow-[inset_3px_0_theme(colors.emerald.600)] dark:bg-emerald-950')}>{content}</button>
    );
    const roomView = () => (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 lg:grid-cols-[16rem_minmax(0,1fr)]">
            <nav aria-label={t('rooms')} className={`${card} flex gap-1 overflow-x-auto p-1.5 lg:sticky lg:top-3 lg:grid lg:max-h-[calc(100dvh-1.5rem)] lg:overflow-y-auto`}>
                {rooms.map(({ id, lines, people, closed }) => {
                    const bad = lines.filter(({ severity }) => severity === 'bad').length;
                    const { ms } = lines.at(-1);
                    return roomButton(id, <>
                        <span className="flex items-center gap-2"><b className="font-mono">{id}</b>{bad > 0 && tag('bad', bad)}<span className={cn('ml-auto text-xs', muted)}>{closed ? t('closed') : ms && t('last', { time: clock(ms).slice(0, 5) })}</span></span>
                        <span className={muted}>{[gameName(locale, lines.find(({ record }) => record.gameType)?.record.gameType), ms && lines[0].ms && span(locale, ms - lines[0].ms)].filter(Boolean).join(' · ')}</span>
                        <span className="flex flex-wrap gap-1">{people.map(player => chip(lines.find(entry => entry.player === player)))}</span>
                    </>);
                })}
                {roomButton('', <><b>{t('outside')}</b><span className={muted}>{t('outsideHint')}</span></>)}
            </nav>
            <section className={card}>
                <h2 id="room-title" tabIndex={-1} className="border-b border-slate-200 px-4 py-3 font-bold outline-none dark:border-slate-800">
                    {room ? <><span className="font-mono">{room.id}</span> <span className={cn('ml-1 text-sm font-normal', muted)}>{[gameName(locale, room.lines.find(({ record }) => record.gameType)?.record.gameType), room.lines[0].ms && `${moment(room.lines[0].ms)}–${moment(room.lines.at(-1).ms)}`].filter(Boolean).join(' · ')}</span></> : t('outside')}
                </h2>
                {room ? timeline(room) : list(outside.toReversed())}
            </section>
        </div>
    );

    const choice = (key, value, count) => ({
        values: [value], name: valueName(key, value), count,
        look: key === 'playerId' && value ? <>{chip({ player: players.get(value), record: { playerId: value } })} <span className={cn('ml-1 font-mono text-xs font-normal', muted)}>{value.slice(0, 8)}</span></> : undefined,
    });
    const optionsOf = key => {
        const found = groupLogs(entries, key).filter(([value]) => value);
        if (key !== TYPE) return found.map(([value, lines]) => choice(key, value, lines.length));
        const counts = new Map(found.map(([type, lines]) => [type, lines.length]));
        return Object.keys(categories).flatMap(category => {
            const inside = typesIn(category);
            const seen = inside.filter(type => counts.has(type));
            const whole = { values: inside, name: say(locale, categories[category]), count: seen.reduce((sum, type) => sum + counts.get(type), 0) };
            return seen.length === 0 ? [] : [whole, ...(inside.length > 1 ? seen.map(type => ({ values: [type], name: say(locale, types[type]), count: counts.get(type), sub: true })) : [])];
        });
    };

    const timeMenu = () => <>
        <Choices options={[]} chosen={range ? [range] : []} onChange={() => setFilter('range')} t={t} />
        {/* Filled in with the first and last line, so one part can be changed without typing a whole date. */}
        {[['from', first], ['to', last]].map(([edge, whole]) => (
            <label key={edge} className="flex min-h-11 items-center gap-2.5 px-2.5 py-1">
                <span className="w-9 shrink-0">{t(edge)}</span>
                <input type="datetime-local" value={range?.[edge] || minuteOf(whole)} min={`${minuteOf(first).slice(0, 10)}T00:00`} max={`${minuteOf(last).slice(0, 10)}T23:59`} onChange={event => setTime({ [edge]: event.target.value })}
                    className={`min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 dark:border-slate-600 dark:bg-slate-950 sm:min-h-9 ${focus}`} />
            </label>
        ))}
    </>;

    const inTable = table && tab === 'all';
    const tableLines = !inTable ? [] : showsBeats ? entries : entries.filter(({ type }) => type !== 'server/beat');
    const allColumns = columnsOf(tableLines);
    const used = columnsOf(tableLines, shown);
    const tableColumns = allColumns.filter(key => (columns.length ? columns.includes(key) : used.includes(key) || chosenOf(key).length > 0));
    const tableRows = !inTable ? [] : sort ? sortLogs(shown, sort.key, sort.down) : newestFirst;
    const columnName = key => <><span>{fieldName(key) ?? key}</span>{fieldName(key) && <code className={cn('text-xs font-normal', muted)}>{key}</code>}</>;
    // As in Excel: the values that are left after the filters of all other columns.
    const valuesOf = key => {
        const { range: _, ...rest } = filters;
        const left = inTime(filterLogs(entries, { ...rest, [key]: [] }, entry => plainText(locale, entry)), range);
        const found = new Map(groupLogs(left, key));
        return [...new Set([...found.keys(), ...chosenOf(key)])].sort((a, b) => !a - !b || compareValues(a, b)).map(value => choice(key, value, found.get(value)?.length ?? 0));
    };
    const hideColumn = key => {
        flushSync(() => setColumns(tableColumns.filter(other => other !== key)));
        // Its title is gone, so the focus moves to the column that took its place.
        const titles = document.querySelectorAll('#log-table th [popovertarget]');
        titles[Math.min(tableColumns.indexOf(key), titles.length - 1)].focus();
    };
    const columnMenu = key => <>
        {[[false, 'sortUp', ArrowUp], [true, 'sortDown', ArrowDown]].map(([down, name, Icon]) => {
            const on = sort?.key === key && sort.down === down;
            return <MenuItem key={name} aria-pressed={on} onClick={() => setSort(on ? null : { key, down })} className={cn(on && 'font-semibold')}><Icon size={16} aria-hidden="true" />{t(name)}{on && <Check size={16} aria-hidden="true" className="ml-auto" />}</MenuItem>;
        })}
        <MenuItem disabled={tableColumns.length === 1} onClick={() => hideColumn(key)}><EyeOff size={16} aria-hidden="true" />{t('hide')}</MenuItem>
        {fieldName(key) && <MenuItem onClick={() => setManual(key.split('.')[0])}><BookOpen size={16} aria-hidden="true" />{say(locale, guide.about)}</MenuItem>}
        <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
        {key === 'time' ? timed.length > 0 && timeMenu() : !OWN.includes(key) && <Choices options={valuesOf(key)} chosen={chosenOf(key)} onChange={values => setFilter(key, values)} t={t} />}
    </>;
    const cell = (entry, key) => {
        const value = valueOf(entry, key);
        if (key === 'time' && entry.ms) return `${manyDays ? `${day(entry.ms)} ` : ''}${clock(entry.ms)}`;
        if (key === 'playerId' && entry.player) return chip(entry);
        return value && (key === 'level' || key === 'gameType') ? names[key](value) : value;
    };
    const tableView = () => {
        const head = 'sticky top-0 z-[2] border-b border-slate-300 bg-white p-0 text-left dark:border-slate-700 dark:bg-slate-900';
        const body = 'max-w-80 truncate border-b border-slate-200 bg-inherit px-3 py-2 dark:border-slate-800';
        // The time stays on the left while the other columns scroll.
        const stay = key => key === 'time' && 'left-0 border-r';
        const what = <th key="what" scope="col" className={cn(head, 'px-3 font-semibold')}>{t('what')}</th>;
        const titles = tableColumns.map(key => {
            const Arrow = sort?.key === key && (sort.down ? ArrowDown : ArrowUp);
            const on = key === 'time' ? range : chosenOf(key).length > 0;
            return (
                <th key={`field-${key}`} scope="col" aria-sort={Arrow ? (sort.down ? 'descending' : 'ascending') : undefined} className={cn(head, stay(key), stay(key) && 'z-[3]')}>
                    <Dropdown label={fieldName(key) ?? key} on={on} look={<><span className="mr-auto grid">{columnName(key)}</span>{Arrow && <Arrow size={16} aria-hidden="true" className="shrink-0" />}{on && <><ListFilter size={16} aria-hidden="true" className="shrink-0" /><span className="sr-only">{t('filtered')}</span></>}</>}>{() => columnMenu(key)}</Dropdown>
                </th>
            );
        });
        const at = tableColumns.includes('time') ? 1 : 0;
        return (
            // On a wide screen the table is wider than the page.
            <div className={cn(card, 'overflow-hidden', !aside && 'min-[1400px]:relative min-[1400px]:left-1/2 min-[1400px]:w-[calc(100vw-6rem)] min-[1400px]:-translate-x-1/2')}>
                <div id="log-table" role="region" aria-label={t('table')} tabIndex={0} className={`max-h-[85dvh] overflow-auto focus-visible:ring-inset ${focus}`}>
                    <table className="min-w-full border-separate border-spacing-0 text-sm">
                        <thead><tr>{titles.toSpliced(at, 0, what)}</tr></thead>
                        <tbody>
                            {tableRows.slice(0, limit).map(entry => {
                                const { id, severity } = entry;
                                const cells = tableColumns.map(key => <td key={`field-${key}`} title={valueOf(entry, key)} className={cn(body, !names[key] && 'font-mono text-xs', stay(key), stay(key) && 'sticky z-[1]')}>{cell(entry, key)}</td>);
                                return (
                                    // A click at the end of selecting text to copy opens nothing. A click on the button leaves an old selection, so there it does not count.
                                    <tr key={id} data-log={id} onClick={event => (event.target.closest('button') || getSelection().isCollapsed) && setPicked(picked === id ? null : id)}
                                        className={cn('cursor-pointer bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800', severity === 'bad' && 'bg-rose-50 dark:bg-rose-950', picked === id && 'bg-emerald-50 dark:bg-emerald-950')}>
                                        {cells.toSpliced(at, 0, (
                                            <td key="what" className={cn(body, 'max-w-[26rem] py-0')}>
                                                <button type="button" aria-expanded={picked === id} title={plainText(locale, entry)} className={`flex min-h-11 w-full items-center gap-2 text-left focus-visible:ring-inset sm:min-h-9 ${focus}`}>{severity && <span className="shrink-0">{tag(severity)}</span>}<span className="truncate">{plainText(locale, entry)}</span></button>
                                            </td>
                                        ))}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                    {tableRows.length === 0 && <p className={cn('sticky left-0 px-6 py-12 text-center text-sm', muted)}>{t('none')}</p>}
                </div>
                {tableRows.length > limit && <button type="button" onClick={() => setLimit(limit + PAGE)} className={cn(link, 'w-full border-t border-slate-200 dark:border-slate-800')}>{t('moreRows', { n: Math.min(PAGE, tableRows.length - limit) })}</button>}
            </div>
        );
    };

    return <>
        <main onKeyDown={event => { if (event.key === 'Escape' && pickedEntry) closeDetails(); }}
            className="min-h-[100dvh] bg-slate-100 px-3 pb-20 pt-4 text-slate-950 dark:bg-slate-950 dark:text-slate-50 sm:px-8 sm:pt-8">
            <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-3">
                <h1 className="sr-only">{workbenchText(locale, 'logs')}</h1>
                <DevHeader current="/dev/logs">
                    <Segments label={t('source')} value={source} onChange={id => { setSource(id); reset(); }} options={['local', 'paste'].map(id => [id, t(id)])} />
                    {local && (
                        <button type="button" aria-pressed={!hold?.paused} onClick={() => setHold(hold?.paused ? null : { id: hold?.id ?? newest, paused: true })} className={button}>
                            <span aria-hidden="true" className={cn('size-2 rounded-full', !live.online ? 'bg-rose-600' : hold?.paused ? 'bg-slate-400' : 'bg-emerald-500 motion-safe:animate-pulse')} />
                            {t(!live.online ? 'offline' : hold?.paused ? 'paused' : 'live')}
                        </button>
                    )}
                    <div className="flex gap-2 sm:ml-auto">
                        <button type="button" onClick={() => setManual('')} className={button}><BookOpen size={16} aria-hidden="true" />{say(locale, guide.open)}</button>
                        <Toggle Icon={Code} on={codes} onClick={() => setCodes(!codes)}>{t('codes')}</Toggle>
                    </div>
                </DevHeader>

                {!local && (
                    <label className={cn('grid gap-2 text-sm', muted)}>
                        {t('pasteHint')}
                        <textarea value={pasted} onChange={event => { setPasted(event.target.value); reset(); }} onPaste={pasteFast} rows={3} spellCheck={false} wrap="off"
                            className={`rounded-xl border border-slate-300 bg-white p-3 font-mono text-xs text-slate-950 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-50 ${focus}`} />
                    </label>
                )}
                {!local && (
                    <div role="group" aria-label={t('samples')} className="flex flex-wrap items-center gap-2">
                        <span className={cn('text-sm', muted)}>{t('samples')}</span>
                        {Object.entries(samples).map(([name, text]) => (
                            <button key={name} type="button" className={button}
                                onClick={async () => { setPasted(await sampleFiles[`../lib/dev/logSamples/${name}.txt`]()); reset(); }}>{say(locale, text)}</button>
                        ))}
                    </div>
                )}

                {entries.length > 0 && <Segments label={t('view')} value={tab} onChange={openTab} options={[
                    ['all', t('allTab')],
                    ['issues', <>{t('issuesTab')}{errors > 0 && tag('bad', errors)}</>],
                    ['rooms', <>{t('rooms')}<span className="font-normal tabular-nums">{rooms.length}</span></>],
                ]} />}

                {tab === 'all' && entries.length > 0 && (
                    <section className={`${card} grid gap-3 p-3 sm:p-4`}>
                        {bars.length > 0 && (
                            <div>
                                <div role="group" aria-label={t('chart')} className="flex h-16 items-end gap-0.5">
                                    {bars.map(bar => {
                                        const label = `${moment(bar.from)} · ${t('lines', { n: bar.total })}${bar.bad + bar.no ? ` · ${t('problems')} ${bar.bad + bar.no}` : ''}`;
                                        const [from, to] = [minuteOf(bar.from), minuteOf(bar.to - 1)];
                                        const on = Boolean(range) && (!range.from || to >= range.from) && (!range.to || from <= range.to);
                                        const only = range?.from === from && range.to === to;
                                        return (
                                            <button key={bar.from} type="button" aria-pressed={on} aria-label={label} title={label} disabled={!bar.total && !only} onClick={() => setFilter('range', only ? undefined : { from, to })}
                                                className={cn(`flex h-full min-w-0 flex-1 items-end rounded enabled:hover:bg-slate-200 dark:enabled:hover:bg-slate-700 ${focus}`, on && 'bg-emerald-100 ring-1 ring-emerald-600 dark:bg-emerald-950')}>
                                                <span className="flex min-h-0.5 w-full flex-col overflow-hidden rounded-sm" style={{ height: `${bar.total / tallest * 100}%` }}>
                                                    <span className="bg-rose-600" style={{ flex: bar.bad }} />
                                                    <span className="bg-amber-400" style={{ flex: bar.no }} />
                                                    <span className="bg-slate-400 dark:bg-slate-600" style={{ flex: bar.total ? bar.total - bar.bad - bar.no : 1 }} />
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                                <div className={cn('mt-1 flex justify-between font-mono text-xs', muted)}><span>{moment(bars[0].from)}</span><span>{moment(bars.at(-1).from)}</span></div>
                            </div>
                        )}
                        <div className="-mx-3 flex gap-2 overflow-x-auto px-3 py-0.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
                            <label className="relative flex w-52 shrink-0 items-center sm:w-auto sm:min-w-48 sm:flex-1">
                                <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 text-slate-500" />
                                <input type="search" aria-label={t('search')} placeholder={t('search')} value={filters.query ?? ''} onChange={event => setFilter('query', event.target.value)}
                                    className={`min-h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm placeholder:text-slate-500 dark:border-slate-600 dark:bg-slate-950 dark:placeholder:text-slate-400 ${focus}`} />
                            </label>
                            <Toggle Icon={TriangleAlert} on={filters.problems} count={entries.filter(entry => entry.severity).length} onClick={() => setFilter('problems', !filters.problems)}>{t('problems')}</Toggle>
                            {timed.length > 0 && (
                                <Dropdown label={t('time')} value={timeText()} on={range}>{timeMenu}</Dropdown>
                            )}
                            {[TYPE, 'level', 'roomId', 'playerId', 'gameType'].map(key => (
                                <Dropdown key={key} label={labels[key]} value={chosenText(key)} on={chosenOf(key).length > 0}>
                                    {() => <Choices options={optionsOf(key)} chosen={chosenOf(key)} onChange={values => setFilter(key, values)} t={t} />}
                                </Dropdown>
                            ))}
                            {beats > 0 && <Toggle Icon={Activity} on={filters.heartbeats} count={beats} onClick={() => setFilter('heartbeats', !filters.heartbeats)}>{t('heartbeats')}</Toggle>}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                            <span role="status" className={muted}>{t('shown', { n: shown.length, total: showsBeats ? entries.length : entries.length - beats })}</span>
                            {filters.fields?.map(({ key, value, not }, index) => (
                                <span key={`${key}=${value}`} className="inline-flex max-w-full items-center rounded-xl bg-emerald-100 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100">
                                    <button type="button" title={t('flip')} onClick={() => setFields(current => current.map((field, at) => (at === index ? { ...field, not: !not } : field)))} className={`min-h-11 min-w-0 truncate rounded-l-xl pl-3 pr-1 font-semibold sm:min-h-8 ${focus}`}>
                                        {fieldName(key) ?? key} {not ? '≠' : '='} {value.length > 30 ? `${value.slice(0, 30)}…` : value}
                                    </button>
                                    <button type="button" aria-label={t('remove')} onClick={() => setFields(current => current.filter((_, at) => at !== index))} className={`grid min-h-11 min-w-11 place-items-center rounded-r-xl sm:min-h-8 sm:min-w-8 ${focus}`}><X size={14} aria-hidden="true" /></button>
                                </span>
                            ))}
                            {/* Filters from the table that have no button above. */}
                            {Object.keys(filters).filter(key => !OWN.includes(key) && !Object.hasOwn(labels, key) && filters[key].length > 0).map(key => (
                                <button key={key} type="button" title={t('remove')} onClick={() => setFilter(key, [])} className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl bg-emerald-100 px-3 font-semibold text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100 sm:min-h-8 ${focus}`}>
                                    <span className="truncate">{fieldName(key) ?? key} = {chosenText(key)}</span><X size={14} aria-hidden="true" className="shrink-0" />
                                </button>
                            ))}
                            {filtering && <button type="button" onClick={() => setFilters({ heartbeats: filters.heartbeats })} className={link}>{t('clear')}</button>}
                            <span className="flex-1" />
                            <Toggle Icon={Table2} on={table} onClick={() => { setTable(!table); setHold(current => (current?.paused ? current : null)); }}>{t('table')}</Toggle>
                            {table && (
                                <Dropdown label={t('columns')} Icon={Columns3} value={columns.length ? `${tableColumns.length} / ${allColumns.length}` : t('all')} on={columns.length > 0}>
                                    {() => <Choices options={allColumns.map(key => ({ values: [key], name: `${fieldName(key) ?? ''} ${key}`, count: shown.filter(entry => valueOf(entry, key)).length, look: <span className="flex flex-wrap items-baseline gap-x-2">{columnName(key)}</span> }))} chosen={columns} onChange={setColumns} t={t} />}
                                </Dropdown>
                            )}
                            {!table && <Dropdown label={t('group')} value={group ? labels[group] : t('noGroup')} on={group}>
                                {Object.entries({ '': t('noGroup'), ...labels }).map(([key, name]) => (
                                    <MenuItem key={key} aria-pressed={group === key} onClick={() => setGroup(key)} className={cn(group === key && 'font-semibold')}>
                                        <Check size={16} aria-hidden="true" className={cn('shrink-0', group !== key && 'invisible')} />{name}
                                    </MenuItem>
                                ))}
                            </Dropdown>}
                            <Dropdown label={t('export')} Icon={Download} end disabled={!shown.length}>
                                <p className={cn('px-2.5 pb-1.5 pt-1 text-xs', muted)}>{t('exportOnly', { n: shown.length })}</p>
                                {[['json', 'JSON', Braces], ['csv', 'CSV', FileSpreadsheet], ['copy', t('copy'), Copy]].map(([kind, name, Icon]) => (
                                    <MenuItem key={kind} onClick={() => exportAs(kind)} className="gap-3 py-2 sm:min-h-14">
                                        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"><Icon size={18} aria-hidden="true" /></span>
                                        <span><b className="block font-semibold">{name}</b><span className={cn('text-xs', muted)}>{t(kind === 'csv' && inTable ? 'csvTableHint' : `${kind}Hint`)}</span></span>
                                    </MenuItem>
                                ))}
                            </Dropdown>
                        </div>
                    </section>
                )}

                {waiting > 0 && <button type="button" onClick={showNew} className={cn(button, 'fixed left-1/2 top-3 z-10 -translate-x-1/2 rounded-full border-emerald-700 bg-emerald-700 px-5 text-white shadow-lg dark:border-emerald-400 dark:bg-emerald-400 dark:text-slate-950')}>{tab === 'rooms' ? <ArrowDown size={16} aria-hidden="true" /> : <ArrowUp size={16} aria-hidden="true" />}{t('newer', { n: waiting })}</button>}

                <div className={cn('grid grid-cols-[minmax(0,1fr)] items-start gap-3', aside && 'lg:grid-cols-[minmax(0,1fr)_23rem]')}>
                    {(tab === 'all' ? shown : visible).length > 0 || (inTable && entries.length > 0) ? { all: () => (table ? tableView() : groups) || <div className={`${card} overflow-hidden`}>{list(newestFirst)}</div>, issues: issueList, rooms: roomView }[tab]() : (
                        <p className={cn('rounded-2xl border border-dashed border-slate-400 px-6 py-12 text-center text-sm dark:border-slate-700', muted)}>
                            {t(entries.length ? 'none' : local && !live.online ? 'offlineHint' : 'empty')}
                        </p>
                    )}
                    {aside && details(aside)}
                </div>
                {note && <p role="status" className="fixed bottom-4 left-1/2 z-30 -translate-x-1/2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">{note}</p>}
            </div>
        </main>
        {manual !== undefined && <DevLogsManual locale={locale} at={manual} onClose={() => setManual()} />}
    </>;
}
