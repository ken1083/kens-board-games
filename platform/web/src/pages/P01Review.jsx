import { useSearchParams } from 'react-router';
import { ArrowLeft, Home, LogOut } from 'lucide-react';
import { p01Entries, formatP01 } from '../i18n/p01.js';
import ThemeToggle from '../components/ThemeToggle.jsx';
import { P01Provider } from '../i18n/P01Provider.jsx';
import './P01Review.css';
import './Room.css';

const locales = [['zh-CN', '简体中文'], ['zh-TW', '繁體中文'], ['en', 'English']];

export default function P01Review() {
    const [params, setParams] = useSearchParams();
    const index = Math.max(0, p01Entries.findIndex(entry => Number(entry.id) === Number(params.get('item') || 1)));
    const entry = p01Entries[index];
    const locale = locales.some(([id]) => id === params.get('p01locale')) ? params.get('p01locale') : 'zh-CN';
    const t = (key, values) => formatP01(key, locale, values);
    const update = (key, value) => { const next = new URLSearchParams(params); next.set(key, value); setParams(next); };
    return <main className="p01-review">
        <header>
            <p className="p01-eyebrow">P01 · COPY REVIEW</p>
            <h1>Check one item at a time / 逐项检查</h1>
            <p>These are the applied P01 translations. Other website copy is still awaiting review.</p>
        </header>
        <nav className="p01-toolbar" aria-label="Review navigation">
            <button disabled={index === 0} onClick={() => update('item', p01Entries[index - 1].id)}>← Previous</button>
            <label>Item / 编号 <select value={entry.id} onChange={event => update('item', event.target.value)}>
                {p01Entries.map(item => <option key={item.id} value={item.id}>{String(item.id).padStart(2, '0')} · {item.key}</option>)}
            </select></label>
            <button disabled={index === p01Entries.length - 1} onClick={() => update('item', p01Entries[index + 1].id)}>Next →</button>
        </nav>
        <section className="p01-item" aria-live="polite" aria-atomic="true">
            <p className="p01-eyebrow">{String(entry.id).padStart(2, '0')} / {p01Entries.length}</p>
            <h2>{entry.key}</h2>
            <div className="p01-translations">
                {locales.map(([id, name]) => <article key={id} lang={id}>
                    <h3>{name}</h3>
                    <p data-p01-translation={id}>{formatP01(entry.key, id, { roomCode: 'K7M4' })}</p>
                </article>)}
            </div>
            <p className="p01-note">Hover and screen-reader text is printed here too, so it can be checked on touch screens. K7M4 is a sample room code.</p>
        </section>
        <section className="p01-context">
            <h2>Navigation sample / 导航示例</h2>
            <label>Preview language <select value={locale} onChange={event => update('p01locale', event.target.value)}>
                {locales.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select></label>
            <p className="p01-note">Sample controls below do not leave or join rooms. Hover a button to inspect its tooltip.</p>
            <div className="room-nav p01-room-nav" lang={locale}>
                <button title={t('platform:navigation.backToGameMenu')} aria-label={t('platform:navigation.backToGameMenu')}>
                    <ArrowLeft size={16} aria-hidden="true" /><span className="room-back-label">{t('common:back')}</span>
                </button>
                <div className="room-nav-actions">
                    <button title={t('platform:room.leave')} aria-label={t('platform:room.leave')}><LogOut size={16} aria-hidden="true" /><span className="p01-short-label">{t('platform:room.leaveShort')}</span></button>
                    <button title={t('platform:navigation.backToLobby')} aria-label={t('platform:navigation.backToLobby')}><Home size={16} aria-hidden="true" /><span className="p01-short-label">{t('platform:navigation.lobbyShort')}</span></button>
                    <button title={t('platform:room.copyCode')} aria-label={t('platform:room.copyCodeNamed', { roomCode: 'K7M4' })}>K7M4</button>
                    <P01Provider locale={locale}><ThemeToggle /></P01Provider>
                </div>
            </div>
            <dl className="p01-attributes">
                <dt>Back · title / aria-label</dt><dd>{t('platform:navigation.backToGameMenu')}</dd>
                <dt>Lobby · title / aria-label</dt><dd>{t('platform:navigation.backToLobby')}</dd>
                <dt>Leave · title / aria-label</dt><dd>{t('platform:room.leave')}</dd>
                <dt>Room code · aria-label</dt><dd>{t('platform:room.copyCodeNamed', { roomCode: 'K7M4' })}</dd>
            </dl>
            <div className="p01-links"><a href={`/?p01locale=${locale}`}>Open actual lobby ↗</a><a href={`/for-sale?p01locale=${locale}`}>Open actual game menu ↗</a></div>
        </section>
        <footer>Send feedback using the item number, e.g. “23 English: …”. Viewing an item does not mark it approved.</footer>
    </main>;
}
