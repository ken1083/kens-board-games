// Throwaway P1-2 preview. No room membership or game actions are sent here.
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ArrowLeft, Check, Copy, Eye, Home, LogOut, MoreVertical, Pencil, Play, Settings2, UserPlus, WifiOff } from 'lucide-react';
import ThemeToggle from '../components/ThemeToggle';
import { useTheme } from '../core/contexts/ThemeContext';
import { copyText } from '../lib/copyText';
import { PLAYER_COLORS } from '@shared/constants';
import './RoomHeaderMockup.css';
import RoomWaitingMockup from './RoomWaitingMockup';

const ROOM_CODE = 'K7M4';
const DESIGN_NAMES = { current: '原版', compact: '紧凑提案', proposal: 'More 提案' };
const DEVICES = {
    minimum: [300, 650, '最小宽度'], small: [320, 568, '小手机'],
    phone: [390, 844, '手机'], landscape: [568, 320, '矮横屏'],
    tablet: [820, 1180, '平板'], desktop: [1440, 900, '桌面'],
};

function Header({ design, onPreview }) {
    const [copied, setCopied] = useState(false);
    const menuRef = useRef(null);
    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), 1500);
        return () => clearTimeout(timer);
    }, [copied]);
    const copy = async () => {
        try {
            await copyText(ROOM_CODE);
            setCopied(true);
        } catch {
            onPreview(`复制失败，请手动复制 ${ROOM_CODE}`);
        }
    };
    const copyIcon = copied ? <Check size={15} /> : <Copy size={15} />;
    if (design !== 'proposal') return <div className={`py-4 flex items-center justify-between gap-2 ${design === 'compact' ? 'rhm-compact' : ''}`} data-room-header={design}>
        <button type="button" onClick={() => onPreview('返回游戏菜单；保留房间身份和座位。')} title="返回游戏菜单" aria-label="返回游戏菜单"
            className="flex items-center gap-1.5 text-sm font-medium text-neutral-500 dark:text-neutral-400">
            <ArrowLeft size={15} /><span className="rhm-back-label">返回</span>
        </button>
        <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => onPreview('离开房间；移除房间身份和座位。')} title="离开房间"
                className="h-9 flex items-center gap-1.5 px-3 rounded-xl border border-red-200 dark:border-red-950/60 bg-white dark:bg-neutral-900 text-red-500 dark:text-red-400 text-xs font-bold">
                <LogOut size={13} /><span className={design === 'compact' ? 'hidden min-[400px]:inline' : 'hidden sm:inline'}>离开</span>
            </button>
            <button type="button" onClick={() => onPreview('回到游戏大厅；保留房间身份和座位。')} title="回到大厅"
                className="h-9 flex items-center gap-1.5 px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 text-xs font-bold">
                <Home size={13} /><span className={design === 'compact' ? 'hidden min-[400px]:inline' : 'hidden sm:inline'}>大厅</span>
            </button>
            <button type="button" onClick={copy} title="复制房间号" aria-label={`复制房间号 ${ROOM_CODE}`}
                className="rhm-inline-code h-9 flex items-center gap-1.5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 px-3 rounded-xl shadow-sm">
                <span className="rhm-room-label text-[10px] font-bold text-neutral-400 uppercase tracking-widest">ROOM</span>
                <span className="rhm-room-id text-base font-black text-blue-600 dark:text-blue-400 tracking-widest">{ROOM_CODE}</span>
                <span className="text-neutral-400">{copyIcon}</span>
            </button>
            <ThemeToggle />
        </div>
    </div>;

    const positionMenu = event => {
        const rect = event.currentTarget.getBoundingClientRect();
        menuRef.current.style.top = `${rect.bottom + 8}px`;
        menuRef.current.style.right = `${window.innerWidth - rect.right}px`;
    };
    return <>
        <nav className="rhm-header" aria-label="房间导航" data-room-header="proposal">
            <button type="button" onClick={() => onPreview('返回游戏菜单；保留房间身份和座位。')}
                className="rhm-back" aria-label="返回游戏菜单">
                <ArrowLeft size={16} aria-hidden="true" /><span>返回</span>
            </button>
            <button type="button" onClick={copy} className="rhm-code" aria-label={`复制房间号 ${ROOM_CODE}`}>
                <span className="text-xs text-neutral-500 dark:text-neutral-400">房间</span>
                <span className="font-black tracking-widest text-blue-600 dark:text-blue-400">{ROOM_CODE}</span>
                <span className={copied ? 'text-emerald-600' : 'text-neutral-400'} aria-hidden="true">{copyIcon}</span>
            </button>
            <button type="button" className="rhm-more" popoverTarget="room-header-preview-more" aria-label="更多操作"
                aria-controls="room-header-preview-more" onClick={positionMenu}>
                <MoreVertical size={20} aria-hidden="true" />
            </button>
            <span className="sr-only" role="status">{copied ? '房间号已复制' : ''}</span>
        </nav>
        <div id="room-header-preview-more" ref={menuRef} popover="auto" className="rhm-menu" aria-label="房间更多操作">
            <button type="button" popoverTarget="room-header-preview-more" popoverTargetAction="hide"
                onClick={() => onPreview('回到游戏大厅；保留房间身份和座位。')}>
                <Home size={17} aria-hidden="true" /><span>回到大厅</span>
            </button>
            <div className="rhm-theme-row"><span>外观</span><ThemeToggle className="min-h-11 min-w-11" /></div>
            <hr />
            <button type="button" popoverTarget="room-header-preview-more" popoverTargetAction="hide"
                className="rhm-leave" onClick={() => onPreview('离开房间；移除房间身份和座位。')}>
                <LogOut size={17} aria-hidden="true" /><span>离开房间</span>
            </button>
        </div>
    </>;
}

function Canvas({ design, palette, offline }) {
    const { setTheme } = useTheme();
    const appliedPalette = useRef(null);
    const [notice, setNotice] = useState('');
    const [players, setPlayers] = useState(6);
    const [name, setName] = useState('Ken');
    const [renaming, setRenaming] = useState(false);
    useEffect(() => {
        if (appliedPalette.current === palette) return;
        appliedPalette.current = palette;
        setTheme(palette);
    }, [palette, setTheme]);
    return <main className="min-h-screen bg-neutral-100 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 font-sans">
        <div className="max-w-xl mx-auto px-5 pb-12">
            {offline && <div className="pt-3" data-disconnect-preview>
                <div role="status" className="flex min-h-11 items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                    <WifiOff size={16} className="shrink-0" aria-hidden="true" />
                    <span>连接已断开，正在重连…</span>
                </div>
            </div>}
            <Header design={design} onPreview={setNotice} />
            <div className="text-center pt-3 pb-7">
                <span className="text-5xl">🏠</span><h1 className="text-2xl font-bold mt-2">地产达人</h1>
                <p className="text-sm text-neutral-500 dark:text-neutral-400 font-medium">For Sale</p>
            </div>
            <div className="flex justify-center gap-5 flex-wrap mb-4">
                {Array.from({ length: players }, (_, i) => <div key={i} className="flex flex-col items-center gap-1.5">
                    {i < 2 ? <>
                        <div className="w-14 h-14 rounded-full flex items-center justify-center text-xl font-bold text-white ring-2 ring-offset-2 ring-offset-neutral-100 dark:ring-offset-neutral-950"
                            style={{ backgroundColor: PLAYER_COLORS[i], '--tw-ring-color': PLAYER_COLORS[i] }}>{i === 0 ? 'M' : 'L'}</div>
                        <span className="text-xs font-semibold">{i === 0 ? 'Mira' : 'Lee'}</span>
                        <div className="h-[18px]" />
                    </> : <button type="button" className="flex flex-col items-center gap-1.5" onClick={() => setNotice('预览：这里将入座。')} title="点击入座">
                        <span className="w-14 h-14 rounded-full border-2 border-dashed border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 flex items-center justify-center text-neutral-400"><UserPlus size={20} /></span>
                        <span className="text-[11px] font-medium text-neutral-500">空位</span><span className="h-[18px]" />
                    </button>}
                </div>)}
            </div>
            <div className="bg-white dark:bg-neutral-900 rounded-2xl p-4 border-2 border-blue-100 dark:border-zinc-500 mb-4 text-center">
                <div className="flex items-center justify-center gap-1.5 mb-3 text-blue-700 dark:text-blue-400">
                    <Eye size={14} /><span className="text-xs font-semibold">你正在观战中 — 点击上方空位入座</span>
                </div>
                <div className="flex items-center justify-center gap-2">
                    {renaming ? <label className="text-sm">昵称<input aria-label="昵称" maxLength={15} value={name} onChange={event => setName(event.target.value)}
                        className="ml-2 w-24 min-h-11 rounded-lg border border-neutral-300 dark:border-neutral-600 bg-transparent px-2"
                        onKeyDown={event => { if (!event.nativeEvent.isComposing && event.key === 'Enter') setRenaming(false); }} /></label>
                        : <span className="text-base font-bold">{name}</span>}
                    <button type="button" onClick={() => setRenaming(value => !value)} title={renaming ? '保存昵称' : '修改昵称'}
                        className={design !== 'current' ? 'rhm-rename' : 'p-1.5 text-neutral-400 rounded-md'}>
                        {renaming ? <Check size={15} /> : <Pencil size={15} />}
                    </button>
                </div>
            </div>
            <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-zinc-500 rounded-2xl mb-4">
                <div className="px-4 py-3 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between text-[10px] font-bold text-neutral-400 dark:text-neutral-300">
                    <span className="flex items-center gap-1.5"><Settings2 size={13} />房间设置</span><span>2/{players} 就座</span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <div><p className="text-sm font-semibold">玩家人数</p><p className="text-[10px] text-neutral-400 tracking-wider">PLAYERS</p></div>
                    <select aria-label="玩家人数" value={players} onChange={event => setPlayers(Number(event.target.value))}
                        className="bg-neutral-50 dark:bg-neutral-800 text-sm font-semibold px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700">
                        {[3, 4, 5, 6].map(count => <option key={count} value={count}>{count} 人</option>)}
                    </select>
                </div>
            </div>
            <button type="button" disabled className="w-full py-3.5 rounded-2xl font-black bg-neutral-200 text-neutral-400 dark:bg-neutral-800 dark:text-neutral-600 flex items-center justify-center gap-2"><Play size={18} /> START GAME</button>
            <p className="text-center text-xs font-semibold text-amber-600 dark:text-amber-400 mt-2">需要 {players} 人就座 (当前 2 人)</p>
            <p className="rhm-preview-status" role="status">{notice && `预览：${notice}`}</p>
            <p className="text-center text-[10px] text-neutral-500 mt-6">设计预览 · 示例房间 {ROOM_CODE} · 操作不影响真实房间</p>
        </div>
    </main>;
}

function Preview({ width, height, design, palette, offline }) {
    const containerRef = useRef(null);
    const [available, setAvailable] = useState(width);
    useEffect(() => {
        const observer = new ResizeObserver(([entry]) => setAvailable(entry.contentRect.width));
        observer.observe(containerRef.current);
        return () => observer.disconnect();
    }, []);
    const scale = Math.min(1, available / width);
    return <section className="rhm-preview" ref={containerRef}>
        <h2>{DESIGN_NAMES[design]} <span>{width} × {height}</span></h2>
        <div className="rhm-frame" style={{ width: width * scale, height: height * scale }}>
            <iframe title={`${DESIGN_NAMES[design]} Room`} src={`?canvas=1&design=${design}&theme=${palette}&connection=${offline ? 'offline' : 'online'}`}
                style={{ width, height, transform: `scale(${scale})`, transformOrigin: 'top left' }} />
        </div>
    </section>;
}

export default function RoomHeaderMockup() {
    const [params, setParams] = useSearchParams();
    if (params.get('scope') === 'waiting') return <RoomWaitingMockup Header={Header} />;
    return <HeaderWorkbench params={params} setParams={setParams} />;
}

function HeaderWorkbench({ params, setParams }) {
    const device = Object.hasOwn(DEVICES, params.get('device')) ? params.get('device') : 'minimum';
    const design = Object.hasOwn(DESIGN_NAMES, params.get('design')) ? params.get('design') : 'compact';
    const palette = params.get('theme') === 'dark' ? 'dark' : 'light';
    const offline = params.get('connection') === 'offline';
    const compare = params.get('compare') !== '0';
    if (params.get('canvas') === '1') return <Canvas design={design} palette={palette} offline={offline} />;
    const [width, height] = DEVICES[device];
    const change = (key, value) => setParams(previous => { const next = new URLSearchParams(previous); next.set(key, value); return next; });
    return <main className="rhm-workbench">
        <header><p className="rhm-eyebrow">ROOM · P1 · DESIGN PREVIEW</p><h1>房间导航与连接提示</h1>
            <p>紧凑提案保留所有顶栏入口：精简房号标签，窄屏隐藏返回文字并收紧间距，点击区域仍至少 44px。也可对比此前的 More 提案。</p></header>
        <div className="rhm-controls">
            <label>视口<select value={device} onChange={event => change('device', event.target.value)}>{Object.entries(DEVICES).map(([id, [w, h, title]]) => <option key={id} value={id}>{title} · {w} × {h}</option>)}</select></label>
            <label>外观<select value={palette} onChange={event => change('theme', event.target.value)}><option value="light">明色</option><option value="dark">暗色</option></select></label>
            <label>连接状态<select value={offline ? 'offline' : 'online'} onChange={event => change('connection', event.target.value)}><option value="online">正常连接</option><option value="offline">模拟断线</option></select></label>
            <label>显示<select value={compare ? `compare-${design === 'current' ? 'compact' : design}` : design} onChange={event => {
                const next = new URLSearchParams(params); const value = event.target.value;
                next.set('compare', value.startsWith('compare-') ? '1' : '0');
                next.set('design', value.replace('compare-', '')); setParams(next);
            }}><option value="compare-compact">原版 / 紧凑提案</option><option value="compare-proposal">原版 / More 提案</option><option value="compact">仅紧凑提案</option><option value="proposal">仅 More 提案</option><option value="current">仅原版</option></select></label>
        </div>
        <p className="rhm-notes">紧凑提案在 360px 以下保留箭头与悬停说明，顶栏左右留白从 20px 改为 12px；房号使用等宽字。断线提示持续显示，切回「正常连接」模拟恢复后消失，不覆盖导航。这里的断线是模拟状态。</p>
        <div className={`rhm-previews ${compare ? 'rhm-compare' : ''}`}>
            {(compare ? ['current', design === 'current' ? 'compact' : design] : [design]).map(item => <Preview key={`${item}-${device}-${palette}-${offline}`} width={width} height={height} design={item} palette={palette} offline={offline} />)}
        </div>
    </main>;
}
