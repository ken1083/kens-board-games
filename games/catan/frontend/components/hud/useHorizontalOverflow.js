import { useLayoutEffect, useRef, useState } from 'react';

// True while the node's content is wider than its box. Re-checks after every
// render (the text may change) and when the box resizes.
export function useHorizontalOverflow() {
    const ref = useRef(null);
    const [overflow, setOverflow] = useState(false);
    useLayoutEffect(() => {
        const node = ref.current;
        if (!node) return undefined;
        const update = () => setOverflow(node.scrollWidth > node.clientWidth + 1);
        update();
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
        observer?.observe(node);
        return () => observer?.disconnect();
    });
    return [ref, overflow];
}
