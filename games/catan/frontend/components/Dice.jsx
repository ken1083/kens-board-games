// ─────────────────────────────────────────────────────────────────────────
// Catan · dice components
// ─────────────────────────────────────────────────────────────────────────
// Die         — static face renderer (1–6 dots, accent variant tinted red).
// AnimatedDie — wraps Die with a tumble animation while `rolling` is true.

import React, { useEffect, useState } from 'react';
import { HUD_PALETTE } from './theme.js';

const DOTS = {
    1: [[0, 0]],
    2: [[-1, -1], [1, 1]],
    3: [[-1, -1], [0, 0], [1, 1]],
    4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

export function Die({ value, size = 38, accent = false }) {
    const dots = DOTS[value] || [];
    const faceColor = accent ? HUD_PALETTE.accent : HUD_PALETTE.cream;
    const dotColor = accent ? HUD_PALETTE.cream : HUD_PALETTE.ink;
    return (
        <svg viewBox="-20 -20 40 40" width={size} height={size}>
            <rect
                x="-16" y="-16" width="32" height="32" rx="6"
                fill={faceColor} stroke={HUD_PALETTE.ink} strokeWidth="1.6"
            />
            {dots.map((d, i) => (
                <circle key={i} cx={d[0] * 8} cy={d[1] * 8} r="2.4" fill={dotColor} />
            ))}
        </svg>
    );
}

// AnimatedDie tumbles while `rolling` is true, then snaps to `value`. The
// parent (BottomDock) owns the rolling signal so both dice animate together
// — independent self-detection on value-change would miss the case where one
// die lands on the same face as last roll.
export function AnimatedDie({ value, rolling = false, reducedMotion = false, size = 42, accent = false }) {
    const [face, setFace] = useState(value);
    const [tilt, setTilt] = useState({ x: 0, y: 0, scale: 1 });

    useEffect(() => {
        if (!rolling || reducedMotion) {
            setFace(value);
            setTilt({ x: 0, y: 0, scale: 1 });
            return undefined;
        }
        const id = setInterval(() => {
            setFace(1 + Math.floor(Math.random() * 6));
            setTilt({
                x: (Math.random() - 0.5) * 30,
                y: (Math.random() - 0.5) * 30,
                scale: 0.92 + Math.random() * 0.18,
            });
        }, 70);
        return () => clearInterval(id);
    }, [rolling, value, reducedMotion]);

    return (
        <div style={{
            transform: reducedMotion ? 'none' : `translate(${tilt.x}px, ${tilt.y}px) scale(${tilt.scale}) rotate(${tilt.x * 1.2}deg)`,
            transition: rolling || reducedMotion ? 'none' : 'transform 0.25s cubic-bezier(0.18, 1.6, 0.4, 1)',
        }}>
            <Die value={reducedMotion ? value : face} size={size} accent={accent} />
        </div>
    );
}
