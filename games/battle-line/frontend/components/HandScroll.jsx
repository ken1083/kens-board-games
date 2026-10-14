import { useLayoutEffect, useRef } from 'react';

export function hiddenHandEdges(element, vertical) {
    const start = vertical ? element.scrollTop : element.scrollLeft;
    const extent = vertical ? element.scrollHeight - element.clientHeight : element.scrollWidth - element.clientWidth;
    return [start > 1 ? (vertical ? 'top' : 'left') : '', extent - start > 1 ? (vertical ? 'bottom' : 'right') : ''].filter(Boolean).join(' ');
}

export function HandScroll({ children }) {
    const scrollRef = useRef(null);
    const hintRef = useRef(null);

    useLayoutEffect(() => {
        const element = scrollRef.current;
        const update = () => {
            const vertical = getComputedStyle(element).overflowY === 'auto';
            hintRef.current.dataset.edges = hiddenHandEdges(element, vertical);
        };
        const observer = new ResizeObserver(update);
        observer.observe(element);
        for (const card of element.children) observer.observe(card);
        element.addEventListener('scroll', update, { passive: true });
        update();
        return () => {
            observer.disconnect();
            element.removeEventListener('scroll', update);
        };
    }, [children]);

    return <>
        <div className="hand-slot-scroll" data-bl-scroll ref={scrollRef}>{children}</div>
        <span className="bl-hand-edges" ref={hintRef} aria-hidden="true">
            <span className="bl-hand-edge-left" /><span className="bl-hand-edge-right" />
            <span className="bl-hand-edge-top" /><span className="bl-hand-edge-bottom" />
        </span>
    </>;
}
