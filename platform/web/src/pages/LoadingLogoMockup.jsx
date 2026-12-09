// Dev-only comparison: the shipped loading logo next to a draft, on light and dark pages.
import { useState } from 'react';
import draftUrl from './loading-logo-draft.svg?no-inline';

const LOGOS = [['现用 /loading-logo.svg', '/loading-logo.svg'], ['草稿：眨眼前先看向前方', draftUrl]];
// Same colours and filter as the real page body and `html.dark .boot img` in index.html.
const THEMES = [['浅色', '#f5f5f7', 'none'], ['深色', '#0a0a0a', 'brightness(0) invert(0.9)']];

export default function LoadingLogoMockup() {
    const [run, setRun] = useState(0);
    return (
        <main className="min-h-screen bg-white p-6 text-neutral-900">
            <div className="mb-4 flex items-center gap-3">
                <h1 className="text-lg font-bold">加载 logo 草稿对比</h1>
                <button type="button" className="rounded border px-3 py-1" onClick={() => setRun(n => n + 1)}>重新播放</button>
                <span className="text-sm text-neutral-500">前 4.4 秒瞳孔绕圈，之后张望和眨眼</span>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
                {THEMES.flatMap(([theme, background, filter]) => LOGOS.map(([label, src]) => (
                    <figure key={theme + src} className="rounded-lg border p-3" style={{ background }}>
                        <div className="flex h-48 items-center justify-center">
                            {/* the query restarts the SVG's own animation clock on replay */}
                            <img key={run} src={`${src}${src.includes("?") ? "&" : "?"}run=${run}`} alt="" className="w-32" style={{ filter }} />
                        </div>
                        <figcaption className="text-sm" style={{ color: filter === 'none' ? '#525252' : '#d4d4d4' }}>{theme} · {label}</figcaption>
                    </figure>
                )))}
            </div>
        </main>
    );
}
