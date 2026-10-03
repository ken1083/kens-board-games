// ─────────────────────────────────────────────────────────────────────────
// Catan · RobberDragLayer
// ─────────────────────────────────────────────────────────────────────────
// Active during phase === MOVE_ROBBER (and the active player is YOU).
// Renders a map-scaled handle, a screen-sized drag target, and a floating ghost.
// On pointerup over a different land hex, stages a pending destination.

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HUD_PALETTE, hexToPx, SIZE } from './theme.js';
import { Robber } from './Pieces.jsx';
import { PHASES, ACTIONS } from '../../shared/constants.js';
import { getCurrentPlayer } from './hud/playerHelpers.js';
import { isLegalRobberTarget } from '../../shared/robberRules.js';

export default function RobberDragLayer({ gameState, currentPlayerId, sendAction, svgRef }) {
    const active = gameState?.phase === PHASES.MOVE_ROBBER
        && getCurrentPlayer(gameState)?.id === currentPlayerId
        && !gameState?.pendingSteal;
    const [drag, setDrag] = useState(null);
    const [svgElement, setSvgElement] = useState(null);
    const [, refreshLayout] = useState(0);
    // After pointerup, we stage a `pending` hex and wait for the user to click
    // "确认放置" before dispatching MOVE_ROBBER — prevents slip-drops.
    const [pending, setPending] = useState(null);
    const [notice, setNotice] = useState('');
    const promptRef = useRef(null);
    const handleRef = useRef(null);

    useEffect(() => {
        setSvgElement(active ? svgRef?.current?.querySelector?.('.catan-map-svg') || null : null);
    }, [active, svgRef]);

    // The confirmation controls are HTML for reliable, screen-sized buttons.
    // Refresh their SVG-derived position whenever responsive layout changes.
    useEffect(() => {
        if (!active || !svgElement) return undefined;
        const handleResize = () => refreshLayout(value => value + 1);
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(handleResize);
        observer?.observe(svgElement);
        window.addEventListener('resize', handleResize);
        window.addEventListener('scroll', handleResize, true);
        return () => {
            window.removeEventListener('resize', handleResize);
            window.removeEventListener('scroll', handleResize, true);
            observer?.disconnect();
        };
    }, [active, svgElement]);

    // Clear any stale pending state when phase changes away from MOVE_ROBBER.
    useEffect(() => {
        if (!active) {
            setPending(null);
            setDrag(null);
            setNotice('');
        }
    }, [active]);

    useEffect(() => {
        if (!notice) return undefined;
        const timeout = setTimeout(() => setNotice(''), 4000);
        return () => clearTimeout(timeout);
    }, [notice]);

    // Read the CTM after DOM transforms have committed, not during render.
    // Clamp to the visible portion of the map, including a scrolled phone page.
    useLayoutEffect(() => {
        const container = svgRef?.current;
        if (!active || !svgElement || !container) return;
        const rect = container.getBoundingClientRect();
        const robber = gameState.robberHex;
        const handlePoint = robber && toContainerPoint(hexToScreen(svgElement, robber.q, robber.r), rect);
        if (handleRef.current && handlePoint) {
            handleRef.current.style.left = `${handlePoint.x - 22}px`;
            handleRef.current.style.top = `${handlePoint.y - 26}px`;
        }
        const prompt = promptRef.current;
        const anchor = pending || robber;
        const point = anchor && toContainerPoint(hexToScreen(svgElement, anchor.q, anchor.r), rect);
        if (!prompt || !point) return;
        const left = Math.max(0, -rect.left) + 8;
        const right = Math.min(rect.width, window.innerWidth - rect.left) - 8;
        const top = Math.max(0, -rect.top) + 8;
        const bottom = Math.min(rect.height, window.innerHeight - rect.top) - 8;
        prompt.style.maxWidth = `${Math.max(0, right - left)}px`;
        const box = prompt.getBoundingClientRect();
        let x = Math.max(left, Math.min(point.x - box.width / 2, right - box.width));
        let y = point.y + 28;
        if (y + box.height > bottom) y = point.y - 28 - box.height;
        y = Math.max(top, Math.min(y, bottom - box.height));
        const turn = container.closest('.catan-canvas')?.querySelector('.catan-turn-controls')?.getBoundingClientRect();
        if (turn && x + rect.left < turn.right && x + rect.left + box.width > turn.left
            && y + rect.top < turn.bottom && y + rect.top + box.height > turn.top) {
            const above = turn.top - rect.top - box.height - 8;
            if (above >= top) y = above;
            else x = Math.max(left, Math.min(x, turn.left - rect.left - box.width - 8));
        }
        prompt.style.left = `${x}px`;
        prompt.style.top = `${y}px`;
    });

    const onPointerDown = (event) => {
        if (!event.isPrimary || event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        setNotice('');
        setDrag({ x: event.clientX, y: event.clientY, pointerId: event.pointerId });
    };
    const onPointerMove = (event) => {
        setDrag(current => current?.pointerId === event.pointerId
            ? { ...current, x: event.clientX, y: event.clientY }
            : current);
    };
    const onPointerUp = (event) => {
        if (drag?.pointerId !== event.pointerId) return;
        const target = findHexAtScreen(svgRef?.current, gameState.map || [], event.clientX, event.clientY);
        // Gate illegal drops client-side (different hex + strict friendly
        // robber). The server still validates as the source of truth.
        if (target && isLegalRobberTarget(gameState, currentPlayerId, target.q, target.r)) {
            setPending({ q: target.q, r: target.r });
        } else {
            setPending(null);
            setNotice(illegalDropMessage(gameState, target));
        }
        setDrag(null);
    };
    const onPointerCancel = (event) => {
        setDrag(current => current?.pointerId === event.pointerId ? null : current);
    };

    if (!active) return null;

    const confirmPlacement = () => {
        if (!pending) return;
        if (!isLegalRobberTarget(gameState, currentPlayerId, pending.q, pending.r)) {
            setNotice(illegalDropMessage(gameState, gameState.map.find(hex => hex.q === pending.q && hex.r === pending.r)));
            setPending(null);
            return;
        }
        sendAction(ACTIONS.MOVE_ROBBER, { q: pending.q, r: pending.r });
        setPending(null);
    };
    const cancelPlacement = () => setPending(null);

    const overlayContainer = svgRef?.current;
    const containerRect = overlayContainer?.getBoundingClientRect();
    const robberScreen = svgElement && gameState.robberHex && containerRect
        ? toContainerPoint(hexToScreen(svgElement, gameState.robberHex.q, gameState.robberHex.r), containerRect)
        : null;
    const dragPosition = drag && containerRect
        ? { x: drag.x - containerRect.left, y: drag.y - containerRect.top }
        : null;

    return (
        <>
            {!pending && (
                <RobberHandle
                    gameState={gameState}
                    screen={robberScreen}
                    hitRef={handleRef}
                    overlayContainer={overlayContainer}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerCancel}
                />
            )}
            {pending && <PendingRobberGhost hex={pending} />}
            {(pending || notice) && overlayContainer && (
                createPortal(
                    <div ref={promptRef} className="catan-robber-prompt" style={{
                        position: 'absolute', width: 'max-content', boxSizing: 'border-box',
                        display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, pointerEvents: 'auto', zIndex: 15,
                        fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
                    }}>
                        {pending ? <>
                            <button type="button" onClick={confirmPlacement} style={confirmBtnStyle}>确认放置</button>
                            <button type="button" onClick={cancelPlacement} style={cancelBtnStyle}>取消</button>
                        </> : <div role="status" className="catan-robber-notice" style={{
                            padding: '8px 12px', borderRadius: 7, fontSize: 12,
                            background: HUD_PALETTE.cream, color: HUD_PALETTE.ink, border: `1px solid ${HUD_PALETTE.rule}`,
                        }}>{notice}</div>}
                    </div>,
                    overlayContainer,
                )
            )}
            {dragPosition && (
                createPortal(
                    <div style={{
                        position: 'absolute', top: dragPosition.y, left: dragPosition.x,
                        marginLeft: -18, marginTop: -22,
                        pointerEvents: 'none', zIndex: 60,
                    }}>
                        <svg viewBox="-18 -22 36 44" width="36" height="44">
                            <Robber scale={0.85} />
                        </svg>
                    </div>,
                    overlayContainer,
                )
            )}
        </>
    );
}

function hexToScreen(svg, q, r) {
    const { x, y } = hexToPx(q, r);
    const pt = svg.createSVGPoint();
    pt.x = x;
    pt.y = y;
    try {
        const ctm = svg.getScreenCTM();
        if (!ctm) return null;
        return pt.matrixTransform(ctm);
    } catch {
        return null;
    }
}

function toContainerPoint(point, rect) {
    return point ? { x: point.x - rect.left, y: point.y - rect.top } : null;
}

function PendingRobberGhost({ hex }) {
    const { x, y } = hexToPx(hex.q, hex.r);
    return (
        <g
            data-catan-robber-preview
            transform={`translate(${x}, ${y})`}
            pointerEvents="none"
            style={{ filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.45))' }}
        >
            <Robber scale={0.85} />
        </g>
    );
}

const confirmBtnStyle = {
    minWidth: 44, minHeight: 44,
    padding: '6px 12px',
    background: HUD_PALETTE.accent, color: HUD_PALETTE.cream,
    border: 'none', borderRadius: 7,
    fontSize: 11, fontWeight: 700, letterSpacing: 0.4,
    textTransform: 'uppercase', cursor: 'pointer',
    boxShadow: '0 2px 0 rgba(0,0,0,0.22)',
    fontFamily: 'inherit', whiteSpace: 'nowrap',
};

const cancelBtnStyle = {
    minWidth: 44, minHeight: 44,
    padding: '6px 12px',
    background: HUD_PALETTE.cream, color: HUD_PALETTE.ink,
    border: `1.5px solid ${HUD_PALETTE.rule}`, borderRadius: 7,
    fontSize: 11, fontWeight: 700, letterSpacing: 0.4,
    textTransform: 'uppercase', cursor: 'pointer',
    fontFamily: 'inherit', whiteSpace: 'nowrap',
};

function RobberHandle({ gameState, screen, hitRef, overlayContainer, onPointerDown, onPointerMove, onPointerUp, onPointerCancel }) {
    if (!gameState?.robberHex) return null;
    const { x, y } = hexToPx(gameState.robberHex.q, gameState.robberHex.r);
    return (
        <>
            <style>{`
                @keyframes catan-pulse {
                    0%, 100% { stroke-opacity: 1; }
                    70% { stroke-opacity: 0.35; }
                }
            `}</style>
            <g className="catan-robber-handle-frame-group">
                <rect
                    x={x - 22} y={y - 26} width="44" height="52" rx="12"
                    fill="rgba(255,255,255,0.10)" stroke="#fff" strokeWidth="2"
                    strokeDasharray="6 4" vectorEffect="non-scaling-stroke"
                    className="catan-robber-handle-frame"
                    style={{ pointerEvents: 'none', animation: 'catan-pulse 1.4s infinite' }}
                />
            </g>
            {screen && createPortal(
                <div
                    ref={hitRef}
                    className="catan-robber-handle catan-robber-handle-hit"
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerCancel}
                    onLostPointerCapture={onPointerCancel}
                    style={{
                        position: 'absolute', left: screen.x - 22, top: screen.y - 26,
                        width: 44, height: 52, zIndex: 14,
                        border: 0, padding: 0, boxSizing: 'border-box',
                        cursor: 'grab', pointerEvents: 'auto', touchAction: 'none', userSelect: 'none',
                        background: 'transparent',
                    }}
                />,
                overlayContainer,
            )}
        </>
    );
}

function illegalDropMessage(gameState, target) {
    if (!target) return '请放到地图上的陆地。';
    if (target.q === gameState.robberHex?.q && target.r === gameState.robberHex?.r) return '强盗必须移动到另一块地形。';
    if (target.terrain === 'FOG') return '迷雾未揭开，不能放置强盗。';
    return '友善强盗：这里有受保护玩家的建筑。';
}

// Find the closest land hex (within ~SIZE px) to a screen-space point.
function findHexAtScreen(svgWrapperOrSvg, landMap, sx, sy) {
    const svg = svgWrapperOrSvg?.querySelector?.('.catan-map-svg');
    if (!svg) return null;
    const pt = svg.createSVGPoint();
    pt.x = sx; pt.y = sy;
    let local;
    try {
        const ctm = svg.getScreenCTM();
        if (!ctm) return null;
        local = pt.matrixTransform(ctm.inverse());
    } catch {
        return null;
    }
    let best = null, bestD = Infinity;
    for (const h of landMap) {
        const c = hexToPx(h.q, h.r);
        const d = Math.hypot(local.x - c.x, local.y - c.y);
        if (d < bestD) { bestD = d; best = h; }
    }
    if (best && bestD < SIZE) return best;
    return null;
}
