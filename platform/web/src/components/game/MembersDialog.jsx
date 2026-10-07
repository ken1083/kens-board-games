import { useLayoutEffect, useRef } from 'react';
import { Eye, Users, X } from 'lucide-react';
import { useDraggable } from '@hooks/useDraggable.js';
import './members.css';

export function MembersDialog({ members, viewerId, onClose }) {
    const ref = useRef(null);
    const { boxRef, transform, handleProps, handleStyle } = useDraggable();
    useLayoutEffect(() => {
        const dialog = ref.current;
        const trigger = document.activeElement;
        dialog.showModal();
        dialog.querySelector('h2').focus({ preventScroll: true });
        return () => {
            dialog.close();
            requestAnimationFrame(() => {
                if (document.querySelector('dialog[open]')) return;
                const target = [trigger, ...document.querySelectorAll('.gl-bar button[popoverTarget="game-more-menu"]')]
                    .find(element => element?.isConnected && element.getClientRects().length && !element.closest('[inert]'));
                target?.focus({ preventScroll: true });
            });
        };
    }, []);

    const online = members?.filter(member => member.online).length ?? 0;
    return <dialog ref={ref} className="game-members-dialog" aria-labelledby="game-members-title" aria-modal="true"
        onCancel={event => { event.preventDefault(); onClose(); }}
        onClick={event => { if (event.target === event.currentTarget) onClose(); }}
        onKeyDownCapture={event => {
            if ((event.isComposing || event.nativeEvent.isComposing) && event.key === 'Escape') event.preventDefault();
            if (event.key !== 'Tab') return;
            const controls = [...event.currentTarget.querySelectorAll('button, [tabindex]')].filter(element => element.tabIndex >= 0);
            const active = document.activeElement;
            if (active.tabIndex < 0 || (event.shiftKey ? active === controls[0] : active === controls.at(-1))) {
                event.preventDefault();
                (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
            }
        }}>
        <section ref={boxRef} className="game-members-panel" style={{ transform }}>
            <header className="game-members-header">
                <div {...handleProps} className="game-members-drag-handle" style={handleStyle} title="拖拽移动"><h2 id="game-members-title" tabIndex={-1}>成员{members && <span> · {members.length}</span>}</h2>
                    {members && <p>{online} 在线 · {members.length - online} 离线</p>}</div>
                <button type="button" aria-label="关闭成员名单" onClick={onClose}><X size={20} aria-hidden="true" /></button>
            </header>
            <div className="game-members-body" tabIndex={0} role="region" aria-label="成员名单">
                {!members ? <p role="status">正在获取房间成员…</p> : [
                    ['participant', '玩家', Users], ['spectator', '观众', Eye],
                ].map(([role, label, Icon]) => {
                    const group = members.filter(member => member.role === role);
                    return <section key={role}>
                        <h3><Icon size={15} aria-hidden="true" />{label}<span>{group.length}</span></h3>
                        {group.length ? <ul>{group.map(member => <li key={member.id} className={`game-member-row${member.online ? '' : ' is-offline'}`}>
                            <span className="game-member-avatar" style={{ '--member-color': member.color || 'var(--members-muted)' }} aria-hidden="true">{Array.from(member.name || '?')[0]}</span>
                            <div className="game-member-identity"><span className="game-member-name">{member.name}</span>
                                {(member.id === viewerId || member.isHost) && <span className="game-member-tags">
                                    {member.id === viewerId && <span className="game-member-tag">你</span>}
                                    {member.isHost && <span className="game-member-tag is-host">房主</span>}
                                </span>}
                            </div>
                            {!member.online && <span className="game-member-offline">离线</span>}
                        </li>)}</ul> : <p className="game-members-empty">{role === 'spectator' ? '暂无观众' : '暂无玩家'}</p>}
                    </section>;
                })}
            </div>
        </section>
    </dialog>;
}
