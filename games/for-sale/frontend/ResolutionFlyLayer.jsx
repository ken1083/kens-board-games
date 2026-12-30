import { useEffect, useRef } from 'react';
import { RESOLUTION_FLIGHT_MS } from './resolution-motion.js';

const EASING = 'ease-in-out';
const OFFSET = 'translate(-50%, -50%)';

export function buildFlightKeyframes(from, to) {
    const destination = `translate(${to.x}px, ${to.y}px) ${OFFSET}`;
    return [
        {
            transform: `translate(${from.x}px, ${from.y}px) ${OFFSET}`,
            opacity: 1,
            easing: EASING,
        },
        { transform: destination, opacity: 1, offset: 0.9, easing: 'linear' },
        { transform: destination, opacity: 0 },
    ];
}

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

        const animation = el.animate(buildFlightKeyframes(from, to), {
            duration: RESOLUTION_FLIGHT_MS,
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
                width: flyer.from?.width,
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
