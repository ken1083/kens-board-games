// ─────────────────────────────────────────────────────────────────────────
// Catan · RobberDragLayer
// ─────────────────────────────────────────────────────────────────────────
// Active during phase === MOVE_ROBBER (and the active player is YOU).
// Renders a pulsing grab-handle over the robber's current screen position,
// a banner instructing the player, and a floating ghost piece while dragging.
// On mouseup over a different land hex, dispatches MOVE_ROBBER.

import React, { useEffect, useState } from 'react';
import { HUD_PALETTE } from './theme.js';
import { hexToPx, SIZE } from './theme.js';
import { Robber } from './Pieces.jsx';
import { PHASES, ACTIONS } from '../../shared/constants.js';
import { getCurrentPlayer } from './hud/playerHelpers.js';
import { isLegalRobberTarget } from '../../shared/robberRules.js';

export default function RobberDragLayer({ gameState, currentPlayerId, sendAction, svgRef }) {
    const active = gameState?.phase === PHASES.MOVE_ROBBER
        && getCurrentPlayer(gameState)?.id === currentPlayerId
        && !gameState?.pendingSteal;
    const [drag, setDrag] = useState(null);
    // After mouseup, we stage a `pending` hex and wait for the user to click
    // "确认放置" before dispatching MOVE_ROBBER — prevents slip-drops.
    const [pending, setPending] = useState(null);

    // Clear any stale pending state when phase changes away from MOVE_ROBBER.
    useEffect(() => {
        if (!active) setPending(null);
    }, [active]);

    useEffect(() => {
        if (!active) return undefined;
        const onMove = (e) => {
            if (!drag) return;
            setDrag({ x: e.clientX, y: e.clientY });
        };
        const onUp = (e) => {
            if (!drag) {
                setDrag(null);
                return;
            }
            const target = findHexAtScreen(svgRef?.current, gameState.map || [], e.clientX, e.clientY);
            // Gate illegal drops client-side (different hex + strict friendly
            // robber). The server still validates as the source of truth.
            if (target && isLegalRobberTarget(gameState, currentPlayerId, target.q, target.r)) {
                setPending({ q: target.q, r: target.r });
            }
            setDrag(null);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
        return () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
        };
    }, [active, drag, gameState?.robberHex, gameState?.map, svgRef]);

    if (!active) return null;

    const confirmPlacement = () => {
        if (!pending) return;
        sendAction(ACTIONS.MOVE_ROBBER, { q: pending.q, r: pending.r });
        setPending(null);
    };
    const cancelPlacement = () => setPending(null);

    return (
        <div style={{
            position: 'absolute', inset: 0,
            zIndex: 12, pointerEvents: 'none',
        }}>
            <div style={{
                position: 'absolute', top: 110, left: '50%', transform: 'translateX(-50%)',
                padding: '8px 14px',
                background: 'oklch(0.30 0.13 30 / 0.95)', color: HUD_PALETTE.cream,
                borderRadius: 24, fontSize: 12, fontWeight: 700, letterSpacing: 0.6,
                textTransform: 'uppercase', pointerEvents: 'none',
                boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
                fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
            }}>
                {pending ? '确认强盗的新位置？' : '拖动强盗到新的位置'}
            </div>

            {!pending && (
                <RobberHandle
                    gameState={gameState}
                    svgRef={svgRef}
                    onPick={pt => setDrag(pt)}
                />
            )}

            {pending && (
                <PendingRobberPreview
                    hex={pending}
                    svgRef={svgRef}
                    onConfirm={confirmPlacement}
                    onCancel={cancelPlacement}
                />
            )}

            {drag && (
                <div style={{
                    position: 'fixed', top: drag.y, left: drag.x,
                    marginLeft: -18, marginTop: -22,
                    pointerEvents: 'none', zIndex: 60,
                }}>
                    <svg viewBox="-18 -22 36 44" width="36" height="44">
                        <Robber scale={0.85} />
                    </svg>
                </div>
            )}
        </div>
    );
}

/** Robber ghost at the staged hex + 确认/取消 floating buttons. */
function PendingRobberPreview({ hex, svgRef, onConfirm, onCancel }) {
    const svg = svgRef?.current?.querySelector?.('svg') || svgRef?.current;
    if (!svg) return null;

    const { x, y } = hexToPx(hex.q, hex.r);
    const pt = svg.createSVGPoint();
    pt.x = x;
    pt.y = y;
    let screen;
    try {
        const ctm = svg.getScreenCTM();
        if (!ctm) return null;
        screen = pt.matrixTransform(ctm);
    } catch {
        return null;
    }
    if (!screen) return null;

    return (
        <>
            {/* Ghost robber at the staged hex */}
            <div style={{
                position: 'fixed',
                left: screen.x - 18, top: screen.y - 22,
                pointerEvents: 'none', zIndex: 14,
                filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.45))',
            }}>
                <svg viewBox="-18 -22 36 44" width="36" height="44">
                    <Robber scale={0.85} />
                </svg>
            </div>

            {/* Confirm / cancel buttons just below the ghost */}
            <div style={{
                position: 'fixed',
                left: screen.x, top: screen.y + 28,
                transform: 'translateX(-50%)',
                display: 'flex', gap: 6,
                pointerEvents: 'auto', zIndex: 15,
                fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
            }}>
                <button
                    type="button"
                    onClick={onConfirm}
                    style={confirmBtnStyle}
                >确认放置</button>
                <button
                    type="button"
                    onClick={onCancel}
                    style={cancelBtnStyle}
                >取消</button>
            </div>
        </>
    );
}

const confirmBtnStyle = {
    padding: '6px 12px',
    background: HUD_PALETTE.accent, color: HUD_PALETTE.cream,
    border: 'none', borderRadius: 7,
    fontSize: 11, fontWeight: 700, letterSpacing: 0.4,
    textTransform: 'uppercase', cursor: 'pointer',
    boxShadow: '0 2px 0 rgba(0,0,0,0.22)',
    fontFamily: 'inherit', whiteSpace: 'nowrap',
};

const cancelBtnStyle = {
    padding: '6px 12px',
    background: HUD_PALETTE.cream, color: HUD_PALETTE.ink,
    border: `1.5px solid ${HUD_PALETTE.rule}`, borderRadius: 7,
    fontSize: 11, fontWeight: 700, letterSpacing: 0.4,
    textTransform: 'uppercase', cursor: 'pointer',
    fontFamily: 'inherit', whiteSpace: 'nowrap',
};

function RobberHandle({ gameState, svgRef, onPick }) {
    const svg = svgRef?.current?.querySelector?.('svg') || svgRef?.current;
    if (!svg || !gameState?.robberHex) return null;

    const { x, y } = hexToPx(gameState.robberHex.q, gameState.robberHex.r);
    const pt = svg.createSVGPoint();
    pt.x = x;
    pt.y = y;
    let screen;
    try {
        const ctm = svg.getScreenCTM();
        if (!ctm) return null;
        screen = pt.matrixTransform(ctm);
    } catch {
        return null;
    }
    if (!screen) return null;

    return (
        <>
            <style>{`
                @keyframes catan-pulse {
                    0%   { box-shadow: 0 0 0 0   rgba(255,255,255,0.45); }
                    70%  { box-shadow: 0 0 0 14px rgba(255,255,255,0); }
                    100% { box-shadow: 0 0 0 0   rgba(255,255,255,0); }
                }
            `}</style>
            <div
                onMouseDown={e => { e.preventDefault(); onPick({ x: e.clientX, y: e.clientY }); }}
                style={{
                    position: 'fixed',
                    left: screen.x - 22, top: screen.y - 26,
                    width: 44, height: 52,
                    cursor: 'grab', pointerEvents: 'auto',
                    zIndex: 14,
                    border: '2px dashed #fff',
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.10)',
                    animation: 'catan-pulse 1.4s infinite',
                }}
            />
        </>
    );
}

// Find the closest land hex (within ~SIZE px) to a screen-space point.
function findHexAtScreen(svgWrapperOrSvg, landMap, sx, sy) {
    const svg = svgWrapperOrSvg?.querySelector?.('svg') || svgWrapperOrSvg;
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
