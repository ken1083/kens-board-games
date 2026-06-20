import { parseInlineTokens } from './InlineGlyph.jsx';

export function RulesPanel({ rules }) {
    if (!rules) return <div className="p-4 text-center text-neutral-500">No rules available.</div>;

    return (
        <div className="rp-root flex-1 overflow-y-auto w-full p-4 space-y-4 pb-8">
            <div className="text-xs text-[#7d6b55] leading-relaxed bg-[#f4ebd8] p-3 rounded-xl border border-[#e3d7c1] shadow-sm tracking-wide font-medium">
                {parseInlineTokens(rules.brief)}
            </div>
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
                        {sec.list && (
                            <ul className="mt-2.5 pl-5 list-decimal space-y-1.5 marker:text-[#a89574] marker:font-bold">
                                {sec.list.map((li, i) => <li key={i}>{parseInlineTokens(li)}</li>)}
                            </ul>
                        )}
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
