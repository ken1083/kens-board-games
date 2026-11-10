import { useRef, useLayoutEffect } from 'react';
import { useCopy } from '../../i18n/useCopy.js';
import { RulesContent } from './RulesContent.jsx';

export function RulesPanel({ rules, scrollStateRef, directoryOpen, onDirectoryToggle, selectedChapter, onChapterSelect }) {
    const t = useCopy();
    const containerRef = useRef(null);
    useLayoutEffect(() => {
        const node = containerRef.current;
        if (node && scrollStateRef) node.scrollTop = scrollStateRef.current;
    }, [scrollStateRef]);
    return (
        <div className="rp-root rules-reader flex-1 min-h-0 overflow-y-auto w-full p-4 pb-8" ref={containerRef}
            tabIndex={0} aria-label={t('rules.reader')}
            onScroll={event => { if (scrollStateRef) scrollStateRef.current = event.currentTarget.scrollTop; }}>
            <RulesContent rules={rules} directoryOpen={directoryOpen} onDirectoryToggle={onDirectoryToggle}
                selectedChapter={selectedChapter} onChapterSelect={onChapterSelect} />
        </div>
    );
}
