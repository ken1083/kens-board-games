// Dev-only comparison: the shipped loading logo (light and dark files) plus the colour
// pairings explored before shipping, each on the real light and dark page backgrounds.
import { useId, useState } from 'react';
import logoSvg from '../../public/loading-logo.svg?raw';

// Same colours as the real page body in light and dark mode.
const LIGHT_BG = '#f5f5f7';
const DARK_BG = '#0a0a0a';
const SHIPPED = [['浅色页面 · /loading-logo.svg', LIGHT_BG, '/loading-logo.svg'], ['深色页面 · /loading-logo-dark.svg', DARK_BG, '/loading-logo-dark.svg']];

// [name, note, light [body, pupils, arm effect, right pupil?], dark [...]]
const PALETTES = [
    ['现用海军蓝', '单色', ['#08275b', '#08275b', '#08275b'], ['#e6e6e6', '#e6e6e6', '#e6e6e6']],
    ['海军蓝 · 浅色特效', '> 用淡一档的蓝', ['#08275b', '#08275b', '#5b7fbf'], ['#dbe6f5', '#dbe6f5', '#7f9fd6']],
    ['海军蓝 · 琥珀瞳孔', '暖色点睛', ['#08275b', '#e8a33d', '#08275b'], ['#dbe6f5', '#f0b44c', '#dbe6f5']],
    ['海军蓝 · 琥珀瞳孔 · 浅特效', '', ['#08275b', '#e8a33d', '#5b7fbf'], ['#dbe6f5', '#f0b44c', '#7f9fd6']],
    ['海军蓝 · 珊瑚瞳孔', '', ['#08275b', '#e0603a', '#08275b'], ['#dbe6f5', '#ff7a52', '#dbe6f5']],
    ['海军蓝 · 珊瑚特效', '> 当表情符号', ['#08275b', '#08275b', '#e0603a'], ['#dbe6f5', '#dbe6f5', '#ff7a52']],
    ['海军蓝 · 双色瞳孔', '两只眼不同色', ['#08275b', '#e0603a', '#08275b', '#1d9e75'], ['#dbe6f5', '#ff7a52', '#dbe6f5', '#5dcaa5']],
    ['站内蓝', '大厅按钮的 blue-600', ['#2563eb', '#1e3a8a', '#93c5fd'], ['#93c5fd', '#dbeafe', '#3b82f6']],
    ['午夜靛蓝 · 金', '', ['#1e1b4b', '#f59e0b', '#6366f1'], ['#c7d2fe', '#fbbf24', '#818cf8']],
    ['紫罗兰 · 黄', '', ['#534ab7', '#f5b400', '#afa9ec'], ['#cecbf6', '#ffcf4a', '#7f77dd']],
    ['石油绿 · 金', '取自房间面板 petrol', ['#102826', '#d9ae52', '#43534a'], ['#eef4f2', '#d9ae52', '#a1b4ae']],
    ['森林绿 · 琥珀', '取自 For Sale', ['#314940', '#e0a43a', '#477a6b'], ['#cfe3da', '#f0b44c', '#7fb3a1']],
    ['青绿 · 橙黄', '', ['#0f6e56', '#f5b942', '#5dcaa5'], ['#9fe1cb', '#f5b942', '#1d9e75']],
    ['薄荷 · 海军蓝瞳孔', '主体浅、瞳孔深', ['#1d9e75', '#08275b', '#9fe1cb'], ['#5dcaa5', '#e1f5ee', '#0f6e56']],
    ['木桌棕 · 金', '取自 Catan / Treasure Hunt', ['#5d4037', '#d9a441', '#a1887f'], ['#e8d5c4', '#f0c060', '#bfa597']],
    ['No Thanks 棕', '取自 No Thanks', ['#3b3328', '#92622f', '#92622f'], ['#f0e6d6', '#d9a066', '#c4a47c']],
    ['High Society 金棕', '取自 High Society', ['#433829', '#93703d', '#b89a64'], ['#f1e8d6', '#d6b06e', '#a8916b']],
    ['Battle Line 酒红', '取自 Battle Line', ['#3d0f0f', '#c6ab87', '#8a6238'], ['#f2d9d9', '#e0c49e', '#c49a6c']],
    ['Marrakech 赭红 · 蓝瞳孔', '取自 Marrakech', ['#a84a32', '#2f6f8f', '#d6ae7b'], ['#f3c9b8', '#7ec3e0', '#e8c99c']],
    ['樱桃红 · 墨黑', '', ['#c0392b', '#1d1d1f', '#e8857a'], ['#f4a29a', '#fafafa', '#c0392b']],
    ['珊瑚主体 · 墨黑', '', ['#e0603a', '#1d1d1f', '#f0997b'], ['#f0997b', '#fafafa', '#d85a30']],
    ['芥末黄 · 墨黑', '', ['#c99a06', '#1d1d1f', '#e6c45a'], ['#f0c84a', '#fafafa', '#a07a00']],
    ['莓粉 · 深莓', '', ['#993556', '#4b1528', '#ed93b1'], ['#f4c0d1', '#fbeaf0', '#d4537e']],
    ['炭灰 · 亮橙', '', ['#262626', '#f97316', '#737373'], ['#e5e5e5', '#fb923c', '#a3a3a3']],
    ['墨黑', '最高对比', ['#111111', '#111111', '#111111'], ['#f5f5f5', '#f5f5f5', '#f5f5f5']],
    ['墨黑 · 红瞳孔', '', ['#111111', '#e24b4a', '#111111'], ['#f5f5f5', '#ff6b6a', '#f5f5f5']],
    ['灰阶 · 淡特效', '', ['#3f3f46', '#3f3f46', '#a1a1aa'], ['#e4e4e7', '#e4e4e7', '#71717a']],
    ['天蓝 · 海军蓝', '主体浅、瞳孔深', ['#378add', '#0c447c', '#b5d4f4'], ['#85b7eb', '#e6f1fb', '#185fa5']],
    // 2026-12-09: five more like the picks 1, 2, 6, 25 and 27 (one body colour, accent only on the > effect)
    ['海军蓝 · 青绿特效', '类似 6', ['#08275b', '#08275b', '#1d9e75'], ['#dbe6f5', '#dbe6f5', '#5dcaa5']],
    ['海军蓝 · 琥珀特效', '类似 6', ['#08275b', '#08275b', '#e8a33d'], ['#dbe6f5', '#dbe6f5', '#f0b44c']],
    ['墨黑 · 珊瑚特效', '类似 6、25', ['#111111', '#111111', '#e0603a'], ['#f5f5f5', '#f5f5f5', '#ff7a52']],
    ['墨黑 · 淡灰特效', '类似 27', ['#111111', '#111111', '#a1a1aa'], ['#f5f5f5', '#f5f5f5', '#71717a']],
    ['石板蓝 · 淡特效', '类似 2、27', ['#1e293b', '#1e293b', '#94a3b8'], ['#e2e8f0', '#e2e8f0', '#64748b']],
];
// Palettes (1-based) also shown animated: the user's picks, then the five above.
const ANIMATED = [1, 2, 6, 25, 27, 29, 30, 31, 32, 33];

// Dark-page candidates for palette 6 (light: navy #08275b with a coral > effect); C shipped 2026-12-09. [name, note, colors]
const DARK_6 = [
    ['A 蓝白 · 亮珊瑚', '现在 6 的深色版', ['#dbe6f5', '#dbe6f5', '#ff7a52']],
    ['B 纯白 · 原珊瑚', '珊瑚与浅色页面同色', ['#ffffff', '#ffffff', '#e0603a']],
    ['C 中性浅灰 · 亮珊瑚', '已选为正式深色版', ['#e6e6e6', '#e6e6e6', '#ff7a52']],
    ['D 暖白 · 亮珊瑚', '偏纸张色', ['#f5efe6', '#f5efe6', '#ff7a52']],
    ['E 浅海军蓝 · 亮珊瑚', '保留蓝色身份', ['#a9c1e8', '#a9c1e8', '#ff7a52']],
    ['F 中海军蓝 · 亮珊瑚', '蓝色更明显', ['#7f9fd6', '#7f9fd6', '#ff8a66']],
    ['G 灰蓝 · 亮珊瑚', '低饱和', ['#b8c7dd', '#b8c7dd', '#ff7a52']],
    ['H 蓝白 · 柔珊瑚', '特效更柔和', ['#dbe6f5', '#dbe6f5', '#f0997b']],
    ['I 蓝白 · 珊瑚瞳孔与特效', '瞳孔也点色', ['#dbe6f5', '#ff7a52', '#ff7a52']],
    ['J 浅海军蓝 · 白瞳孔 · 亮珊瑚', '主体与瞳孔分开', ['#a9c1e8', '#ffffff', '#ff7a52']],
    ['K 珊瑚主体 · 蓝白特效', '角色互换', ['#ff7a52', '#ff7a52', '#dbe6f5']],
    ['L 珊瑚主体 · 白瞳孔 · 蓝白特效', '', ['#ff7a52', '#ffffff', '#dbe6f5']],
];
const DARK_SURFACES = [['页面 #0a0a0a', DARK_BG], ['卡片 #18181b', '#18181b']];

// WCAG contrast ratio between two #rrggbb colours.
function contrast(a, b) {
    const lum = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return ((hi + 0.05) / (lo + 0.05)).toFixed(1);
}

// Recolours the shipped SVG itself, so the animated previews run exactly the shipped animation.
// The run number makes each replay a new image, which restarts the SVG's clock.
function animatedSrc([body, pupil, arm], run) {
    const svg = logoSvg
        .replace(/<g fill="#[0-9a-f]{6}">/, `<g fill="${body}">`)
        .replace(/stroke="#[0-9a-f]{6}"/, `stroke="${arm}"`)
        .replace(/<g class="look" fill="#[0-9a-f]{6}">/, `<g class="look" fill="${pupil}">`)
        .replace('</svg>', `<!-- run ${run} --></svg>`);
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

// The logo's own paths (public/loading-logo.svg), static, with three colour slots.
function LogoMark({ colors: [body, pupil, arm, pupilRight = pupil], size }) {
    const mask = `kbg${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
    return (
        <svg viewBox="-20 -15 700 490" width={size} aria-hidden="true">
            <defs>
                <mask id={mask}>
                    <rect x="-20" y="-15" width="700" height="490" fill="white" />
                    <path fill="black" d="M367 100 L399 100 L399 137 Q383 150 383 177 Q383 150 367 137Z" />
                    <path fill="black" d="M367 340 L399 340 L399 303 Q383 290 383 263 Q383 290 367 303Z" />
                    <circle fill="black" cx="256" cy="220" r="83" />
                    <circle fill="black" cx="510" cy="220" r="83" />
                </mask>
            </defs>
            <g fill={body} mask={`url(#${mask})`}>
                <path d="M117 220V49A44 44 0 0 1 205 49V220Z" />
                <circle cx="256" cy="220" r="139" />
                <circle cx="510" cy="220" r="139" />
                <path d="M561 220H649V308C649 397 598 455 513 455C479 455 445 444 419 425C400 411 397 386 411 367C424 349 447 347 465 359C481 370 496 375 515 375C552 375 573 351 573 312Z" />
            </g>
            <path d="M20 135L64 168M20 273L64 240" fill="none" stroke={arm} strokeWidth="40" strokeLinecap="round" />
            <circle cx="275" cy="220" r="26" fill={pupil} />
            <circle cx="529" cy="220" r="26" fill={pupilRight} />
        </svg>
    );
}

// Favicon candidates (2026-12-10). Crops of the same geometry, fitted into a square.
const CROPS = { full: '-20 -15 700 490', b: '-5 0 405 365', bg: '110 0 545 460' };
const NAVY = '#08275b';
const FAVICONS = [
    ['A 完整 logo · 透明底', 'full', null, true],
    ['B 完整 logo · 海军蓝底', 'full', NAVY, true],
    ['C 「> b」单眼 · 透明底', 'b', null, true],
    ['D 「> b」单眼 · 海军蓝底', 'b', NAVY, true],
    ['E 「bg」无 > · 海军蓝底', 'bg', NAVY, false],
];
// Chrome-like tab strips; transparent icons use the dark palette there (SVG prefers-color-scheme).
const TABS = [['浅色标签栏', '#dee1e6', '#ffffff', '#1f1f1f', false], ['深色标签栏', '#202124', '#35363a', '#e8eaed', true]];

function FaviconMark({ crop, tile, arm, dark, size }) {
    const mask = `fav${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
    const body = tile ? '#ffffff' : dark ? '#e6e6e6' : NAVY;
    const armColor = tile || dark ? '#ff7a52' : '#e0603a';
    const pad = tile ? 14 : 0;
    const oneEye = crop === 'b';
    return (
        <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
            {tile && <rect width="100" height="100" rx="22" fill={tile} />}
            <svg x={pad} y={pad} width={100 - 2 * pad} height={100 - 2 * pad} viewBox={CROPS[crop]}>
                <defs>
                    <mask id={mask}>
                        <rect x="-20" y="-15" width="700" height="490" fill="white" />
                        <path fill="black" d="M367 100 L399 100 L399 137 Q383 150 383 177 Q383 150 367 137Z" />
                        <path fill="black" d="M367 340 L399 340 L399 303 Q383 290 383 263 Q383 290 367 303Z" />
                        <circle fill="black" cx="256" cy="220" r="83" />
                        <circle fill="black" cx="510" cy="220" r="83" />
                    </mask>
                </defs>
                <g fill={body} mask={`url(#${mask})`}>
                    <path d="M117 220V49A44 44 0 0 1 205 49V220Z" />
                    <circle cx="256" cy="220" r="139" />
                    {!oneEye && <circle cx="510" cy="220" r="139" />}
                    {!oneEye && <path d="M561 220H649V308C649 397 598 455 513 455C479 455 445 444 419 425C400 411 397 386 411 367C424 349 447 347 465 359C481 370 496 375 515 375C552 375 573 351 573 312Z" />}
                </g>
                {arm && <path d="M20 135L64 168M20 273L64 240" fill="none" stroke={armColor} strokeWidth="40" strokeLinecap="round" />}
                <circle cx="275" cy="220" r="26" fill={body} />
                {!oneEye && <circle cx="529" cy="220" r="26" fill={body} />}
            </svg>
        </svg>
    );
}

function FaviconRow({ label, icon }) {
    return (
        <div className="rounded-lg border p-3">
            <p className="mb-2 text-sm font-semibold">{label}</p>
            <div className="grid gap-2 sm:grid-cols-2">
                {TABS.map(([name, bar, tab, ink, dark]) => (
                    <div key={name} className="rounded-md p-2" style={{ background: bar }}>
                        <div className="flex w-56 items-center gap-2 rounded-t-lg px-3 py-2 text-xs" style={{ background: tab, color: ink }}>
                            {icon(dark, 16)}<span className="truncate">Ken&apos;s Board Games</span>
                        </div>
                        <div className="mt-2 flex items-end gap-3" style={{ color: ink }}>
                            {[16, 32, 48].map(size => <span key={size} className="flex flex-col items-center text-[10px]">{icon(dark, size)}{size}px</span>)}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function Tile({ background, colors }) {
    return (
        <div className="flex items-center justify-center gap-4 rounded-md py-4" style={{ background }}>
            <LogoMark colors={colors} size={96} />
            <LogoMark colors={colors} size={32} />
            <LogoMark colors={colors} size={16} />
        </div>
    );
}

export default function LoadingLogoMockup() {
    const [run, setRun] = useState(0);
    return (
        <main className="min-h-screen bg-white p-6 text-neutral-900">
            <div className="mb-4 flex items-center gap-3">
                <h1 className="text-lg font-bold">加载 logo 与配色</h1>
                <button type="button" className="rounded border px-3 py-1" onClick={() => setRun(n => n + 1)}>重新播放</button>
                <span className="text-sm text-neutral-500">前 4.4 秒瞳孔绕圈，之后张望和眨眼</span>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
                {SHIPPED.map(([label, background, src]) => (
                    <figure key={src} className="rounded-lg border p-3" style={{ background }}>
                        <div className="flex h-48 items-center justify-center">
                            {/* the query restarts the SVG's own animation clock on replay */}
                            <img key={run} src={`${src}?run=${run}`} alt="" className="w-32" />
                        </div>
                        <figcaption className="text-sm" style={{ color: background === LIGHT_BG ? '#525252' : '#d4d4d4' }}>正式版 · {label}</figcaption>
                    </figure>
                ))}
            </div>

            <h2 className="mb-1 mt-8 text-lg font-bold">网站图标候选（favicon）</h2>
            <p className="mb-4 text-sm text-neutral-500">
                每组放在模拟的浏览器标签里，并列出 16 / 32 / 48px 实际大小。透明底的版本在深色标签栏用深色配色 C（正式文件里用 SVG 的 prefers-color-scheme 切换）。第一行是现在的图标作对照。
            </p>
            <div className="grid gap-3">
                <FaviconRow label="现在 · Vite 默认闪电 /favicon.svg" icon={(dark, size) => <img src="/favicon.svg" alt="" width={size} height={size} />} />
                {FAVICONS.map(([label, crop, tile, arm]) => (
                    <FaviconRow key={label} label={label} icon={(dark, size) => <FaviconMark crop={crop} tile={tile} arm={arm} dark={dark} size={size} />} />
                ))}
            </div>

            <h2 className="mb-1 mt-8 text-lg font-bold">配色 6 的深色版候选（{DARK_6.length} 组，动画）</h2>
            <p className="mb-4 text-sm text-neutral-500">
                左上是浅色版 6 作参照；每组放在深色页面和深色卡片上。数字是主体、瞳孔、&gt; 特效在页面 #0a0a0a 上的对比度（图形一般要求至少 3:1）。
            </p>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <figure className="rounded-lg border p-3">
                    <figcaption className="mb-2 text-sm"><b>参照：6 浅色</b><span className="text-neutral-500"> · 已选</span></figcaption>
                    <div className="flex items-center justify-center gap-6 rounded-md py-5" style={{ background: LIGHT_BG }}>
                        <img key={run} src={animatedSrc(PALETTES[5][2], run)} alt="" width={128} />
                        <img key={`s${run}`} src={animatedSrc(PALETTES[5][2], run)} alt="" width={32} />
                    </div>
                </figure>
                {DARK_6.map(([name, note, colors]) => (
                    <figure key={name} className="rounded-lg border p-3">
                        <figcaption className="mb-2 text-sm">
                            <b>{name}</b>{note && <span className="text-neutral-500"> · {note}</span>}
                        </figcaption>
                        {DARK_SURFACES.map(([label, background]) => (
                            <div key={background} className="relative mb-2 flex items-center justify-center gap-6 rounded-md py-5" style={{ background }}>
                                <img key={run} src={animatedSrc(colors, run)} alt="" width={128} />
                                <img key={`s${run}`} src={animatedSrc(colors, run)} alt="" width={32} />
                                <span className="absolute bottom-1 left-2 text-[11px] text-neutral-400">{label}</span>
                            </div>
                        ))}
                        <p className="font-mono text-xs text-neutral-500">
                            {colors.join(' ')} · {colors.map(color => contrast(color, DARK_BG)).join(' / ')}
                        </p>
                    </figure>
                ))}
            </div>

            <h2 className="mb-1 mt-8 text-lg font-bold">动画版（{ANIMATED.length} 组，用上方「重新播放」从头看）</h2>
            <p className="mb-4 text-sm text-neutral-500">直接给正式版动画换色；编号与下方静态配色相同。</p>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {ANIMATED.map(number => {
                    const [name, note, light, dark] = PALETTES[number - 1];
                    return (
                        <figure key={name} className="rounded-lg border p-3">
                            <figcaption className="mb-2 text-sm">
                                <b>{number}. {name}</b>{note && <span className="text-neutral-500"> · {note}</span>}
                            </figcaption>
                            {[[LIGHT_BG, light], [DARK_BG, dark]].map(([background, colors]) => (
                                <div key={background} className="mb-2 flex items-center justify-center gap-6 rounded-md py-5" style={{ background }}>
                                    <img key={run} src={animatedSrc(colors, run)} alt="" width={128} />
                                    <img key={`s${run}`} src={animatedSrc(colors, run)} alt="" width={32} />
                                </div>
                            ))}
                        </figure>
                    );
                })}
            </div>

            <h2 className="mb-1 mt-8 text-lg font-bold">配色对比（静态，{PALETTES.length} 组）</h2>
            <p className="mb-4 text-sm text-neutral-500">
                每组：主体 · 瞳孔 · &gt; 特效。上排浅色页面、下排深色页面；每排 96 / 32 / 16px，后两个看缩小后（如标签页图标）是否还认得出。
            </p>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {PALETTES.map(([name, note, light, dark], index) => (
                    <figure key={name} className="rounded-lg border p-3">
                        <figcaption className="mb-2 text-sm">
                            <b>{index + 1}. {name}</b>{note && <span className="text-neutral-500"> · {note}</span>}
                        </figcaption>
                        <div className="grid gap-2">
                            <Tile background={LIGHT_BG} colors={light} />
                            <Tile background={DARK_BG} colors={dark} />
                        </div>
                        <p className="mt-2 font-mono text-xs text-neutral-500">{light.join(' ')} / {dark.join(' ')}</p>
                    </figure>
                ))}
            </div>
        </main>
    );
}
