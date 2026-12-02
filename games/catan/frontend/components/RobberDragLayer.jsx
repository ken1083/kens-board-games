// ─────────────────────────────────────────────────────────────────────────
// Catan · RobberDragLayer
// ─────────────────────────────────────────────────────────────────────────
// Active during phase === MOVE_ROBBER (and the active player is YOU).
// Renders a map-scaled handle, a screen-sized drag target, and a floating ghost.
// On pointerup over a different land hex, stages a pending destination.

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useCopy } from '@/i18n/useCopy.js';
import { hexToPx, SIZE } from './theme.js';
import { Robber } from './Pieces.jsx';
import { PHASES } from '../../shared/constants.js';
import { getCurrentPlayer } from './hud/playerHelpers.js';
import { isLegalRobberTarget } from '../../shared/robberRules.js';

export default function RobberDragLayer({ gameState, currentPlayerId, svgRef, pending, onPreview, onNotice, disabled }) {
    const t = useCopy('catan');
    const active = gameState?.phase === PHASES.MOVE_ROBBER
        && getCurrentPlayer(gameState)?.id === currentPlayerId
        && !gameState?.pendingSteal && !disabled;
    const [drag, setDrag] = useState(null);
    const [svgElement, setSvgElement] = useState(null);
    const [, refreshLayout] = useState(0);
    const handleRef = useRef(null);

    useEffect(() => {
        setSvgElement(active ? svgRef?.current?.querySelector?.('.catan-map-svg') || null : null);
    }, [active, svgRef]);

    // Keep the HTML drag handle aligned when the responsive board moves.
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
            setDrag(null);
        }
    }, [active]);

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
    });

    const onPointerDown = (event) => {
        if (!event.isPrimary || event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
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
            onPreview({ q: target.q, r: target.r });
        } else {
            onNotice(illegalDropMessage(gameState, target, t));
        }
        setDrag(null);
    };
    const onPointerCancel = (event) => {
        setDrag(current => current?.pointerId === event.pointerId ? null : current);
    };

    if (!active) return null;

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

function illegalDropMessage(gameState, target, t) {
    if (!target) return t('map.robberOffMap');
    if (target.q === gameState.robberHex?.q && target.r === gameState.robberHex?.r) return t('map.robberSameHex');
    if (target.terrain === 'FOG') return t('map.robberFog');
    return t('map.robberProtected');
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
