// ─────────────────────────────────────────────────────────────────────────
// Shared modal dragging, originally used by Catan's HUD panels.
// ─────────────────────────────────────────────────────────────────────────
// Usage:
//   const { boxRef, transform, handleProps, handleStyle } = useDraggable();
//   <div ref={boxRef} style={{ ...modalBox(color), transform }}> // the modal box
//     <div {...handleProps} style={{ ...headerStyle, ...handleStyle }} />  // handle
//   </div>
//
// Pointer capture keeps move/up events flowing to the handle even when the
// cursor outruns it; the offset is applied as a transform so the modal's
// original (e.g. flex-centred) position stays the drag origin.
//
// MUST be called before any early `return` in the component (Rules of Hooks).

import { useEffect, useRef, useState } from 'react';

export function useDraggable() {
    const [drag, setDrag] = useState({ x: 0, y: 0 });
    const start = useRef(null);
    const boxRef = useRef(null);

    useEffect(() => {
        const reset = () => {
            start.current = null;
            setDrag({ x: 0, y: 0 });
        };
        window.addEventListener('resize', reset);
        return () => window.removeEventListener('resize', reset);
    }, []);

    const finishDrag = (e) => {
        if (start.current?.pointerId !== e.pointerId) return;
        start.current = null;
        try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* noop */ }
    };
    const handleProps = {
        onPointerDown: (e) => {
            if (e.button !== 0 || start.current) return;
            const rect = boxRef.current?.getBoundingClientRect();
            if (!rect) return;
            const bounds = boxRef.current.parentElement.getBoundingClientRect();
            start.current = { pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, bx: drag.x, by: drag.y, rect, bounds };
            e.currentTarget.setPointerCapture(e.pointerId);
        },
        onPointerMove: (e) => {
            const s = start.current;
            if (!s || s.pointerId !== e.pointerId) return;
            const x = s.bx + e.clientX - s.sx;
            const y = s.by + e.clientY - s.sy;
            setDrag({
                x: Math.max(s.bx + s.bounds.left + 8 - s.rect.left, Math.min(x, s.bx + s.bounds.right - 8 - s.rect.right)),
                y: Math.max(s.by + s.bounds.top + 8 - s.rect.top, Math.min(y, s.by + s.bounds.bottom - 8 - s.rect.bottom)),
            });
        },
        onPointerUp: finishDrag,
        onPointerCancel: finishDrag,
        onLostPointerCapture: (e) => {
            if (start.current?.pointerId === e.pointerId) start.current = null;
        },
    };

    const handleStyle = { cursor: 'move', touchAction: 'none', userSelect: 'none' };

    const resetDrag = () => {
        start.current = null;
        setDrag({ x: 0, y: 0 });
    };
    return { boxRef, transform: `translate(${drag.x}px, ${drag.y}px)`, handleProps, handleStyle, resetDrag };
}
