import { useEffect } from 'react';

export const SITE_NAME = "Ken's Board Games";

/** Set the browser tab title from the most specific part to the least, e.g. 「卡坦岛 · 房间 A0B8」. */
export function useDocumentTitle(...parts) {
    const title = parts.filter(Boolean).join(' · ') || SITE_NAME;
    useEffect(() => {
        if (typeof document !== 'undefined') document.title = title;   // no document during server render or node tests
    }, [title]);
}
