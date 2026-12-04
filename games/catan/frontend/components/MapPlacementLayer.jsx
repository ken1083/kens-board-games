import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useCopy } from '@/i18n/useCopy.js';
import { useLocale } from '@/core/contexts/LocaleContext.jsx';
import RobberDragLayer from './RobberDragLayer.jsx';
import { HUD_PALETTE } from './theme.js';
import { nextMapTarget } from './mapNavigation.js';
import { mapTargetPlace } from './mapTargetLabel.js';

export default function MapPlacementLayer({ targets, gameState, currentPlayerId, svgRef, onConfirm, errorMsg, onClearError, onHover }) {
    const t = useCopy('catan');
    const { locale } = useLocale();
    const rootRef = useRef(null);
    const promptRef = useRef(null);
    const confirmRef = useRef(null);
    const submittedRef = useRef(null);
    const [focusId, setFocusId] = useState(null);
    const [focused, setFocused] = useState(false);
    const [selection, setSelection] = useState(null);
    const [notice, setNotice] = useState('');
    const [submission, setSubmission] = useState(null);
    const [container, setContainer] = useState(null);
    const [, refreshLayout] = useState(0);
    const current = targets.find(target => target.id === focusId) || targets[0];
    const busy = submission?.state === gameState;
    const pending = selection?.state === gameState && targets.find(target => target.id === selection.id);
    const robberActive = targets[0]?.kind === 'robber';
    const focusTarget = target => {
        const element = rootRef.current?.querySelector(`[data-catan-map-target="${target?.id}"]`);
        element?.focus({ preventScroll: true });
    };
    const select = target => {
        if (submittedRef.current?.state === gameState || !target) return;
        submittedRef.current = null;
        setSubmission(null);
        onClearError?.();
        setNotice('');
        setSelection(previous => previous?.state === gameState && previous.id === target.id ? null : { state: gameState, id: target.id });
    };
    const cancel = () => {
        setSelection(null);
        setNotice('');
        focusTarget(pending || current);
    };
    const confirm = () => {
        if (!pending || submittedRef.current?.state === gameState) return;
        // Latch before dispatch so a double click cannot submit the same preview twice.
        submittedRef.current = { state: gameState };
        setSubmission(submittedRef.current);
        setSelection(null);
        container?.closest('[data-game-focus]')?.focus({ preventScroll: true });
        onConfirm(pending);
    };

    useEffect(() => {
        if (!errorMsg) return;
        submittedRef.current = null;
        setSubmission(null);
    }, [errorMsg]);

    useEffect(() => {
        const svg = rootRef.current?.ownerSVGElement;
        if (!svg) return undefined;
        setContainer(svgRef?.current || null);
        const refresh = () => refreshLayout(value => value + 1);
        const observer = new ResizeObserver(refresh);
        observer.observe(svg);
        window.addEventListener('resize', refresh);
        window.addEventListener('scroll', refresh, true);
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', refresh);
            window.removeEventListener('scroll', refresh, true);
        };
    }, [svgRef]);

    useEffect(() => {
        if (!notice) return undefined;
        const timeout = setTimeout(() => setNotice(''), 4000);
        return () => clearTimeout(timeout);
    }, [notice]);

    useLayoutEffect(() => {
        const canvas = container?.closest('[data-game-focus]');
        if (canvas && document.activeElement === canvas) focusTarget(current);
    });

    useEffect(() => {
        if (!targets.length) return undefined;
        const handleKeys = event => {
            const inMap = rootRef.current?.contains(event.target);
            const inPrompt = promptRef.current?.contains(event.target);
            const document = rootRef.current?.ownerDocument;
            if (!document || event.defaultPrevented) return;
            if (event.repeat || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) {
                if ((inMap || inPrompt) && ['Enter', ' ', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) event.preventDefault();
                return;
            }
            if (event.target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
            if ([...document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [popover]:popover-open')].some(node => node.getClientRects().length)) return;
            const canvas = container?.closest('[data-game-focus]');
            const background = event.target === document.body || event.target === document.documentElement || event.target === canvas;
            if (inMap && event.key.startsWith('Arrow')) {
                event.preventDefault();
                focusTarget(nextMapTarget(targets, current, event.key));
            } else if (inMap && event.key === ' ') {
                event.preventDefault();
                select(current);
            } else if (event.key === 'Escape' && (inMap || inPrompt || background)) {
                event.preventDefault();
                cancel();
            } else if (event.key === 'Enter' && (inMap || background)) {
                event.preventDefault();
                confirmRef.current?.click();
            }
        };
        document.addEventListener('keydown', handleKeys);
        return () => document.removeEventListener('keydown', handleKeys);
    });

    // Position HTML controls from the current SVG transform; zoom never shrinks buttons.
    useLayoutEffect(() => {
        const prompt = promptRef.current, svg = rootRef.current?.ownerSVGElement;
        const anchor = pending || targets[0];
        if (!prompt || !svg || !container || !anchor) return;
        const point = svg.createSVGPoint();
        point.x = anchor.x; point.y = anchor.y;
        const ctm = svg.getScreenCTM();
        if (!ctm) return;
        const screen = point.matrixTransform(ctm), rect = container.getBoundingClientRect();
        const left = Math.max(0, -rect.left) + 8;
        const right = Math.min(rect.width, window.innerWidth - rect.left) - 8;
        const top = Math.max(0, -rect.top) + 8;
        const bottom = Math.min(rect.height, window.innerHeight - rect.top) - 8;
        prompt.style.maxWidth = `${Math.max(0, right - left)}px`;
        const box = prompt.getBoundingClientRect();
        let x = Math.max(left, Math.min(screen.x - rect.left - box.width / 2, right - box.width));
        let y = screen.y - rect.top + 30;
        if (y + box.height > bottom) y = screen.y - rect.top - 30 - box.height;
        y = Math.max(top, Math.min(y, bottom - box.height));
        const turn = container.closest('.catan-canvas')?.querySelector('.catan-turn-controls')?.getBoundingClientRect();
        if (turn && x + rect.left < turn.right && x + rect.left + box.width > turn.left && y + rect.top < turn.bottom && y + rect.top + box.height > turn.top) {
            const above = turn.top - rect.top - box.height - 8;
            if (above >= top) y = above;
            else x = Math.max(left, Math.min(x, turn.left - rect.left - box.width - 8));
        }
        prompt.style.left = `${x}px`; prompt.style.top = `${y}px`;
    });

    return <>
        <g ref={rootRef} role="listbox" aria-label={t('map.targets')} data-catan-map-phase={gameState.phase}
            onFocus={() => setFocused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
            {targets.map((target, index) => <g key={target.id}
                data-catan-map-target={target.id} data-kind={target.kind}
                role="option" tabIndex={current?.id === target.id ? 0 : -1}
                aria-label={t('map.targetAria', { place: mapTargetPlace(target, gameState, currentPlayerId, t, locale),
                    label: t(`map.target.${target.kind}`), index: index + 1, total: targets.length })}
                aria-selected={pending?.id === target.id} aria-disabled={busy}
                transform={`translate(${target.x}, ${target.y}) rotate(${target.angle || 0})`}
                style={{ cursor: busy ? 'wait' : 'pointer', outline: 'none' }}
                onFocus={() => setFocusId(target.id)}
                onMouseEnter={() => onHover?.(target.id)} onMouseLeave={() => onHover?.(null)}
                onClick={event => { event.currentTarget.focus({ preventScroll: true }); select(target); }}>
                {target.kind === 'road'
                    ? <rect x="-29" y="-12" width="58" height="24" rx="4" fill="transparent" />
                    : <circle r={target.kind === 'robber' ? 29 : 20} fill="transparent" />}
                {(pending?.id === target.id || (focused && focusId === target.id)) && <circle
                    r={target.kind === 'robber' ? 28 : 19} fill="none" pointerEvents="none"
                    stroke={pending?.id === target.id ? '#fff' : '#142f46'} strokeWidth="3"
                    strokeDasharray={pending?.id === target.id ? undefined : '4 3'}
                    vectorEffect="non-scaling-stroke" />}
            </g>)}
        </g>
        {robberActive && <RobberDragLayer gameState={gameState} currentPlayerId={currentPlayerId}
            svgRef={svgRef} pending={pending || null} disabled={busy}
            onPreview={hex => { setSelection(null); select(targets.find(target => target.q === hex.q && target.r === hex.r)); }}
            onNotice={message => { setSelection(null); setNotice(message); }} />}
        {(pending || notice) && container && createPortal(<div ref={promptRef}
            className={`catan-placement-prompt${robberActive ? ' catan-robber-prompt' : ''}`}
            style={{ position: 'absolute', width: 'max-content', boxSizing: 'border-box', display: 'flex', flexWrap: 'wrap',
                justifyContent: 'center', gap: 8, pointerEvents: 'auto', zIndex: 15 }}>
            {pending ? <>
                <button ref={confirmRef} type="button" onClick={confirm} style={buttonStyle}>{t('map.confirm')}</button>
                <button type="button" onClick={cancel} style={{ ...buttonStyle, background: HUD_PALETTE.cream, color: HUD_PALETTE.ink }}>{t('common:cancel')}</button>
            </> : <div role="status" className="catan-robber-notice" style={{ padding: '8px 12px', borderRadius: 7, fontSize: 12,
                background: HUD_PALETTE.cream, color: HUD_PALETTE.ink }}>{notice}</div>}
        </div>, container)}
    </>;
}

const buttonStyle = {
    minWidth: 44, minHeight: 44, padding: '6px 12px', background: HUD_PALETTE.accent, color: HUD_PALETTE.cream,
    border: `1px solid ${HUD_PALETTE.rule}`, borderRadius: 7, fontSize: 12, fontWeight: 700,
    cursor: 'pointer', whiteSpace: 'nowrap', fontFamily: 'inherit',
};
