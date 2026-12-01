import { useLayoutEffect, useRef, useState } from 'react';
import { useCopy } from '../../i18n/useCopy.js';
import { getLocalizedGameName } from '../../i18n/gameCopy.js';
import { Check, Copy, Eye, Keyboard, Users, X } from 'lucide-react';
import { useDraggable } from '@hooks/useDraggable.js';
import { copyText } from '../../lib/copyText.js';
import './members.css';

export function RoomSettingsIcon({ size = 16 }) {
    return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
        <path d="M4 7h16M4 17h16" /><circle cx="9" cy="7" r="3" fill="currentColor" /><circle cx="15" cy="17" r="3" fill="currentColor" />
    </svg>;
}

export function RoomPanel({ gameDef, roomId, members, viewerId, roomSettings, keyBindings, initialTab = 'members', onClose }) {
    const t = useCopy();
    const tabs = [
        members !== undefined && { id: 'members', label: t('room:members'), Icon: Users },
        roomSettings && { id: 'settings', label: t('room:settings'), Icon: RoomSettingsIcon },
        keyBindings && { id: 'keys', label: t('common:help.keyboard'), Icon: Keyboard },
    ].filter(Boolean);
    const [selectedTab, setSelectedTab] = useState(initialTab);
    const activeTab = tabs.find(tab => tab.id === selectedTab) || tabs[0];
    const ref = useRef(null);
    const bodyRef = useRef(null), scrollPositions = useRef({}), copyTimer = useRef(null);
    const [copyStatus, setCopyStatus] = useState('');
    const { boxRef, transform, handleProps, handleStyle } = useDraggable();
    const selectTab = id => {
        scrollPositions.current[activeTab?.id] = bodyRef.current.scrollTop;
        setSelectedTab(id);
    };
    useLayoutEffect(() => { bodyRef.current.scrollTop = scrollPositions.current[activeTab?.id] || 0; }, [activeTab?.id]);
    const copy = async () => {
        clearTimeout(copyTimer.current);
        try { await copyText(roomId, ref.current); setCopyStatus('success'); }
        catch { setCopyStatus('error'); }
        copyTimer.current = setTimeout(() => setCopyStatus(''), 4000);
    };
    useLayoutEffect(() => {
        const dialog = ref.current;
        const trigger = document.activeElement;
        dialog.showModal();
        dialog.querySelector('h2').focus({ preventScroll: true });
        return () => {
            dialog.close();
            clearTimeout(copyTimer.current);
            requestAnimationFrame(() => {
                if (document.querySelector('dialog[open]')) return;
                const target = [trigger, ...document.querySelectorAll('.gl-bar button[popoverTarget="game-more-menu"]')]
                    .find(element => element !== document.body && element !== document.documentElement
                        && element?.isConnected && element.getClientRects().length && !element.closest('[inert]'));
                target?.focus({ preventScroll: true });
            });
        };
    }, []);

    const online = members?.filter(member => member.online).length ?? 0;
    const viewer = members?.find(member => member.id === viewerId);
    const context = [
        viewer && t(viewer.role === 'spectator' ? 'room:spectator' : 'room:player'),
        members && t('roomPanel.onlineCount', { online, total: members.length }),
    ].filter(Boolean).join(' · ');
    return <dialog ref={ref} className="game-members-dialog" aria-labelledby="game-members-title" aria-modal="true"
        onCancel={event => { event.preventDefault(); onClose(); }}
        onClick={event => { if (event.target === event.currentTarget) onClose(); }}
        onKeyDownCapture={event => {
            if ((event.isComposing || event.nativeEvent.isComposing) && event.key === 'Escape') event.preventDefault();
            if (event.key !== 'Tab') return;
            const controls = [...event.currentTarget.querySelectorAll('button, a[href], input, select, textarea, summary, [tabindex]')]
                .filter(element => element.tabIndex >= 0 && !element.disabled && element.getClientRects().length);
            const active = document.activeElement;
            if (active.tabIndex < 0 || (event.shiftKey ? active === controls[0] : active === controls.at(-1))) {
                event.preventDefault();
                (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
            }
        }}>
        <section ref={boxRef} className="game-members-panel" style={{ transform }}>
            <header className="game-members-header">
                <div {...handleProps} className="game-members-drag-handle" style={handleStyle} title={t('roomPanel.drag')}><h2 id="game-members-title" data-dialog-title tabIndex={-1}>{getLocalizedGameName(gameDef, t) || t('roomPanel.room')}</h2></div>
                {roomId && <button className="game-room-code" type="button" aria-label={t('room:copyCodeNamed', { roomCode: roomId })} onClick={copy}>
                    <span>{roomId}</span>{copyStatus === 'success' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                </button>}
                <button className="game-room-close" type="button" aria-label={t('roomPanel.close')} onClick={onClose}><X size={20} aria-hidden="true" /></button>
                {context && <p className="game-room-context">{context}</p>}
                <span className="game-room-copy-status" role="status">{copyStatus === 'success' ? t('common:copied') : copyStatus === 'error' ? t('room:copyFailedNamed', { roomCode: roomId }) : ''}</span>
            </header>
            <div className="game-room-tabs" role="tablist" aria-label={t('roomPanel.tabs')} onKeyDown={event => {
                const index = tabs.findIndex(tab => tab.id === activeTab?.id);
                const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length
                    : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length
                    : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : null;
                if (next === null) return;
                event.preventDefault();
                selectTab(tabs[next].id);
                event.currentTarget.querySelectorAll('[role="tab"]')[next].focus();
            }}>
                {tabs.map(({ id, label, Icon }) => <button key={id} type="button" role="tab" id={`room-tab-${id}`}
                    aria-selected={activeTab.id === id} aria-controls="room-tab-content"
                    tabIndex={activeTab.id === id ? 0 : -1} onClick={() => selectTab(id)}><Icon size={16} aria-hidden="true" />{label}</button>)}
            </div>
            <div ref={bodyRef} id="room-tab-content" className="game-members-body" tabIndex={0} role="tabpanel" aria-labelledby={`room-tab-${activeTab?.id}`}>
                {roomSettings && <div hidden={activeTab?.id !== 'settings'}>{roomSettings}</div>}
                {keyBindings && <div hidden={activeTab?.id !== 'keys'}>{keyBindings}</div>}
                {activeTab?.id === 'members' && <>
                {!members ? <p role="status">{t('roomPanel.loading')}</p> : [
                    ['participant', t('roomPanel.players'), Users], ['spectator', t('roomPanel.spectators'), Eye],
                ].map(([role, label, Icon]) => {
                    const group = members.filter(member => member.role === role);
                    return <section key={role}>
                        <h3><Icon size={15} aria-hidden="true" />{label}<span>{group.length}</span></h3>
                        {group.length ? <ul>{group.map(member => <li key={member.id} className={`game-member-row${member.online ? '' : ' is-offline'}`}>
                            <span className="game-member-avatar" style={{ '--member-color': member.color || 'var(--members-muted)' }} aria-hidden="true">{Array.from(member.name || '?')[0]}</span>
                            <div className="game-member-identity"><span className="game-member-name">{member.name}</span>
                                {(member.id === viewerId || member.isHost) && <span className="game-member-tags">
                                    {member.id === viewerId && <span className="game-member-tag">{t('common:you')}</span>}
                                    {member.isHost && <span className="game-member-tag is-host">{t('room:identity.host')}</span>}
                                </span>}
                            </div>
                            {!member.online && <span className="game-member-offline">{t('room:connection.offline')}</span>}
                        </li>)}</ul> : <p className="game-members-empty">{t(role === 'spectator' ? 'roomPanel.noSpectators' : 'roomPanel.noPlayers')}</p>}
                    </section>;
                })}
                </>}
            </div>
        </section>
    </dialog>;
}
