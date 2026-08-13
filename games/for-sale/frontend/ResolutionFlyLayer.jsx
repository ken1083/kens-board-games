import { useEffect, useRef } from 'react';
import { RESOLUTION_FLIGHT_MS } from './resolution-motion.js';

const EASING = 'cubic-bezier(.38,.9,.55,1)';
const LIFT_PX = 36;
const OFFSET = 'translate(-50%, -50%)';

export function ResolutionFlyLayer({ flyer, renderFlyer, onDone }) {
    if (!flyer) return null;
    return (
        <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 80 }}>
            <ResolutionFlyer flyer={flyer} renderFlyer={renderFlyer} onDone={onDone} />
        </div>
    );
}

function ResolutionFlyer({ flyer, renderFlyer, onDone }) {
    const ref = useRef(null);

    useEffect(() => {
        const done = () => { onDone?.(flyer.id); };
        const el = ref.current;
        const { from, to } = flyer ?? {};
        if (
            !el
            || typeof Element === 'undefined'
            || !(el instanceof Element)
            || typeof el.animate !== 'function'
            || !isPoint(from)
            || !isPoint(to)
        ) {
            done();
            return undefined;
        }

        const midX = (from.x + to.x) / 2;
        const midY = Math.min(from.y, to.y) - LIFT_PX;
        const animation = el.animate([
            { transform: `translate(${from.x}px, ${from.y}px) ${OFFSET}`, opacity: 1 },
            { transform: `translate(${midX}px, ${midY}px) ${OFFSET}`, opacity: 1, offset: 0.5 },
            { transform: `translate(${to.x}px, ${to.y}px) ${OFFSET}`, opacity: 0 },
        ], {
            duration: RESOLUTION_FLIGHT_MS,
            easing: EASING,
            fill: 'forwards',
        });

        let cancelled = false;
        animation.finished
            .then(() => {
                if (!cancelled) done();
            })
            .catch(() => {});
        return () => {
            cancelled = true;
            try {
                animation.cancel();
            } catch {}
        };
    }, [flyer, onDone]);

    return (
        <div
            ref={ref}
            className="fs-resolution-flyer"
            style={{
                position: 'fixed',
                left: 0,
                top: 0,
                willChange: 'transform, opacity',
            }}
        >
            {renderFlyer(flyer)}
        </div>
    );
}

function isPoint(point) {
    return Number.isFinite(point?.x) && Number.isFinite(point?.y);
}
