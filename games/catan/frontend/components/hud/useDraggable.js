// ─────────────────────────────────────────────────────────────────────────
// useDraggable — drag a modal by a handle (e.g. its header)
// ─────────────────────────────────────────────────────────────────────────
// Usage:
//   const { transform, handleProps, handleStyle } = useDraggable();
//   <div style={{ ...modalBox(color), transform }}>          // the modal box
//     <div {...handleProps} style={{ ...headerStyle, ...handleStyle }} />  // handle
//   </div>
//
// Pointer capture keeps move/up events flowing to the handle even when the
// cursor outruns it; the offset is applied as a transform so the modal's
// original (e.g. flex-centred) position stays the drag origin.
//
// MUST be called before any early `return` in the component (Rules of Hooks).

import { useRef, useState } from 'react';

export function useDraggable() {
    const [drag, setDrag] = useState({ x: 0, y: 0 });
    const start = useRef(null);

    const handleProps = {
        onPointerDown: (e) => {
            if (e.button !== 0) return;
            start.current = { sx: e.clientX, sy: e.clientY, bx: drag.x, by: drag.y };
            e.currentTarget.setPointerCapture(e.pointerId);
        },
        onPointerMove: (e) => {
            const s = start.current;
            if (!s) return;
            setDrag({ x: s.bx + e.clientX - s.sx, y: s.by + e.clientY - s.sy });
        },
        onPointerUp: (e) => {
            start.current = null;
            try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* noop */ }
        },
    };

    const handleStyle = { cursor: 'move', touchAction: 'none', userSelect: 'none' };

    return { transform: `translate(${drag.x}px, ${drag.y}px)`, handleProps, handleStyle };
}
