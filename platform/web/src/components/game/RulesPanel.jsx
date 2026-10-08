import { useRef, useLayoutEffect } from 'react';
import { parseInlineTokens } from './InlineGlyph.jsx';

function renderRuleList(items, ordered = true, depth = 0) {
    const Tag = ordered ? 'ol' : 'ul';
    const paddingClass = depth === 0 ? 'pl-5' : depth === 1 ? 'pl-8' : 'pl-10';
    const listClass = ordered ? 'list-decimal' : 'list-disc';
    const className = `mt-2.5 ${paddingClass} ${listClass} space-y-1.5 marker:text-[#a89574] marker:font-bold`;

    return (
        <Tag className={className}>
            {items.map((item, index) => {
                if (typeof item === 'string') {
                    return <li key={index}>{parseInlineTokens(item)}</li>;
                }

                return (
                    <li key={index}>
                        {item.text && <span>{parseInlineTokens(item.text)}</span>}
                        {item.list && renderRuleList(item.list, true, depth + 1)}
                    </li>
                );
            })}
        </Tag>
    );
}

export function RulesPanel({ rules, scrollStateRef }) {
    const containerRef = useRef(null);
    useLayoutEffect(() => {
        const node = containerRef.current;
        if (node && scrollStateRef) node.scrollTop = scrollStateRef.current;
    }, [scrollStateRef]);
    if (!rules) return <div className="p-4 text-center text-neutral-500">No rules available.</div>;

    return (
        <div className="rp-root flex-1 min-h-0 overflow-y-auto w-full p-4 space-y-4 pb-8" ref={containerRef} tabIndex={0} aria-label="游戏规则正文" onScroll={event => { if (scrollStateRef) scrollStateRef.current = event.currentTarget.scrollTop; }}>
            <div className="text-xs text-[#7d6b55] leading-relaxed bg-[#f4ebd8] p-3 rounded-xl border border-[#e3d7c1] shadow-sm tracking-wide font-medium">
                {parseInlineTokens(rules.brief)}
            </div>
            {rules.rulebook?.href && (
                <a
                    href={rules.rulebook.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block min-h-[44px] rounded-xl border border-[#d7c5a5] bg-white/80 px-3 py-2 text-xs font-bold text-[#5D4037] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5D4037]"
                >
                    Click here to read the {rules.rulebook.label}
                </a>
            )}
            {rules.sections?.map((sec, idx) => (
                <div key={idx} className="bg-white/80 backdrop-blur-sm p-4 rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.02)] border border-neutral-200/60 flex flex-col gap-2 transition-transform hover:-translate-y-0.5">
                    <div className="flex items-center gap-3">
                        <span className="text-xl bg-white w-10 h-10 rounded-xl flex items-center justify-center shadow-sm border border-neutral-100">{sec.emoji}</span>
                        <div>
                            <div className="text-[10px] font-black tracking-widest text-[#a89574] uppercase mb-0.5">{sec.label}</div>
                            <div className="text-sm font-bold text-[#5D4037]">{sec.title}</div>
                        </div>
                    </div>
                    <div className="flex-1 text-xs text-neutral-600 leading-relaxed mt-2 p-1">
                        {parseInlineTokens(sec.body)}
                        {sec.list && renderRuleList(sec.list)}
                    </div>
                </div>
            ))}

            {rules.source && (
                <div className="mt-8 pt-6 border-t border-[#e3d7c1]/50 text-center pb-4">
                    <div className="text-[10px] font-black tracking-[0.2em] text-[#a89574] uppercase mb-2">游戏来源说明</div>
                    <div className="text-[11px] italic text-[#7d6b55] leading-relaxed px-4 font-medium">
                        {rules.source}
                    </div>
                </div>
            )}
        </div>
    );
}
