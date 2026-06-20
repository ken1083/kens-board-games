// No Thanks! — animation layer. Renders short-lived "flyers" driven by
// descriptors the Board builds from the engine's authoritative lastAction
// record (seq-based, like Catan's FlyingCards), so it carries no gameState
// knowledge. Three kinds:
//   chip — pay: a chip arcs from a seat's chip-line into the centre pot
//   card — take: the taken card arcs from centre into the taker's hand
//   deal — a new card flips (back→face) from the deck into the centre slot
import { useEffect, useRef } from 'react';
import { NumberCard, CardBack, ChipIcon } from './assets.jsx';

const ARC = 'cubic-bezier(.38,.9,.55,1)';
const FLIP = 'cubic-bezier(.4,.7,.3,1)';
const RATIO = 1.4; // card height / width

export function FlyLayer({ flyers, onDone }) {
    return (
        <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 80 }}>
            {flyers.map(f => <Flyer key={f.id} f={f} onDone={onDone} />)}
        </div>
    );
}

function runFly(el, inner, f) {
    const { from, to } = f;
    const midX = (from.x + to.x) / 2;
    const peakY = Math.min(from.y, to.y) - (f.arc ?? 40);

    if (f.kind === 'chip') {
        return [el.animate([
            { transform: `translate(${from.x}px,${from.y}px) scale(1) rotate(0deg)`, opacity: 1 },
            { transform: `translate(${midX}px,${peakY}px) scale(1.1) rotate(180deg)`, opacity: 1, offset: 0.5 },
            { transform: `translate(${to.x}px,${to.y}px) scale(.85) rotate(360deg)`, opacity: 0 },
        ], { duration: f.dur ?? 480, easing: ARC, fill: 'forwards' })];
    }
    if (f.kind === 'card') {
        const s = f.scaleTo ?? 0.4;
        return [el.animate([
            { transform: `translate(${from.x}px,${from.y}px) scale(1)`, opacity: 1 },
            { transform: `translate(${midX}px,${peakY}px) scale(${(1 + s) / 2}) rotate(4deg)`, opacity: 1, offset: 0.5 },
            { transform: `translate(${to.x}px,${to.y}px) scale(${s})`, opacity: 0 },
        ], { duration: f.dur ?? 450, easing: ARC, fill: 'forwards' })];
    }
    // deal: root travels deck→centre with a small arc; inner flips back→face.
    const rootA = el.animate([
        { transform: `translate(${from.x}px,${from.y}px) scale(.96)` },
        { transform: `translate(${midX}px,${peakY}px) scale(1.06)`, offset: 0.5 },
        { transform: `translate(${to.x}px,${to.y}px) scale(1)` },
    ], { duration: f.dur ?? 540, easing: FLIP, fill: 'forwards' });
    const innerA = inner.animate(
        [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }],
        { duration: f.dur ?? 540, easing: FLIP, fill: 'forwards' },
    );
    return [rootA, innerA];
}

function Flyer({ f, onDone }) {
    const ref = useRef(null);
    const innerRef = useRef(null);

    useEffect(() => {
        const el = ref.current;
        const finish = () => { f.onFinish?.(); onDone(f.id); };
        if (!el) { finish(); return undefined; }
        let anims = [];
        try { anims = runFly(el, innerRef.current, f); } catch { finish(); return undefined; }
        if (!anims.length) { finish(); return undefined; }
        // Only the genuine finish removes the flyer. A rejected `finished` means the
        // animation was cancelled — by our own cleanup on unmount or by React
        // StrictMode's mount→cleanup→mount double-invoke — and must NOT remove it,
        // or the flyer would vanish a frame after appearing in dev.
        let cancelled = false;
        Promise.all(anims.map(a => a.finished))
            .then(() => { if (!cancelled) finish(); })
            .catch(() => { /* cancelled — re-run (StrictMode) or unmount will handle it */ });
        return () => { cancelled = true; anims.forEach(a => { try { a.cancel(); } catch { /* already gone */ } }); };
    }, [f, onDone]);

    const w = f.kind === 'chip' ? f.size : f.width;
    const h = f.kind === 'chip' ? f.size : f.width * RATIO;
    const base = {
        position: 'fixed', left: 0, top: 0, width: w, height: h,
        marginLeft: -w / 2, marginTop: -h / 2, willChange: 'transform, opacity',
    };

    if (f.kind === 'deal') {
        const face = { position: 'absolute', inset: 0, backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' };
        return (
            <div ref={ref} style={{ ...base, transformStyle: 'preserve-3d' }}>
                <div ref={innerRef} style={{ position: 'absolute', inset: 0, transformStyle: 'preserve-3d' }}>
                    <div style={face}><CardBack width={f.width} style={{ width: '100%', height: 'auto' }} /></div>
                    <div style={{ ...face, transform: 'rotateY(180deg)' }}>
                        <NumberCard value={f.value} width={f.width} style={{ width: '100%', height: 'auto' }} />
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div ref={ref} style={base}>
            {f.kind === 'chip'
                ? <ChipIcon size={f.size} style={{ filter: 'drop-shadow(0 4px 8px rgba(0,0,0,.5))' }} />
                : <NumberCard value={f.value} width={f.width} style={{ width: '100%', height: 'auto' }} />}
        </div>
    );
}
