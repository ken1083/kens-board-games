// Throwaway P2 design preview: local state only, no room or socket operations.
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Crown, Eye, Play, Settings2, WifiOff } from 'lucide-react';
import { PLAYER_COLORS } from '@shared/constants';
import { useTheme } from '../core/contexts/ThemeContext';

const DEVICES = { small: [320, 720], phone: [390, 844], landscape: [568, 320], desktop: [1440, 1000] };
const SCENES = { offline: 'P2-4 · 玩家离线', host: 'P2-5 · 房主未入座', shrink: 'P2-6 · 减少玩家人数' };
const PANEL = 'bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-zinc-500 rounded-2xl p-4 mb-4';
const BUTTON = 'min-h-11 px-4 py-2 rounded-xl font-semibold text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500';

function RoomCanvas({ scene, proposed, palette, Header, viewer }) {
    const { setTheme } = useTheme();
    useEffect(() => { setTheme(palette); }, [palette, setTheme]);
    const [capacity, setCapacity] = useState(scene === 'shrink' ? (viewer === 'affected' ? 4 : 6) : scene === 'host' ? 6 : 4);
    const [pending, setPending] = useState(null);
    const [notice, setNotice] = useState('');
    const [recovered, setRecovered] = useState(false);
    const dialog = useRef(null);
    const names = scene === 'shrink' ? ['Mira', 'Lee', 'Alex', 'Sam', 'June', 'Bo'] : scene === 'host' ? ['Mira', 'Lee'] : ['Ken', 'Mira', 'Lee', 'Sam'];
    const offline = scene === 'offline' && !recovered;
    const seated = names.slice(0, capacity);
    const affected = names.slice(capacity);
    const isAffected = viewer === 'affected' && scene === 'shrink';
    const myName = isAffected ? 'June' : 'Ken';
    const hostSeated = scene === 'offline';
    const amSpectator = !seated.includes(myName);
    const displaced = capacity < names.length;
    const spectators = [...(!hostSeated ? ['Ken'] : []), ...affected];
    useEffect(() => {
        if (pending) dialog.current.showModal();
        else dialog.current.close();
    }, [pending]);
    const changeCapacity = next => {
        if (proposed && next < capacity && names.length > next) setPending({ type: 'shrink', next });
        else { setCapacity(next); setNotice(''); }
    };
    const confirm = () => {
        if (pending.type === 'shrink') {
            setCapacity(pending.next);
            setNotice('人数已改为 ' + pending.next + ' 人；' + names.slice(pending.next).join('、') + ' 已转为观战，仍留在房间。');
        } else setNotice('模拟：已确认带离线玩家开始。此预览不会启动游戏。');
        setPending(null);
    };
    return <main className="min-h-screen bg-neutral-100 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100">
        <div className="max-w-xl mx-auto px-5 pb-8">
            <Header design="compact" onPreview={setNotice} />
            <div className="text-center pt-3 pb-7"><span className="text-5xl">🏠</span><h1 className="text-2xl font-bold mt-2">地产达人</h1><p className="text-sm text-neutral-500 dark:text-neutral-400">For Sale</p></div>
            {proposed && displaced && isAffected && <div role="status" className={`${PANEL} text-sm border-blue-300 dark:border-blue-700`}>
                房主已将人数改为 {capacity} 人，你已转为观战。你仍在房间内，可在有空位时重新入座。
            </div>}
            <div className="flex justify-center gap-5 flex-wrap mb-4" aria-label="座位">
                {Array.from({ length: capacity }, (_, i) => <div key={i} className="flex flex-col items-center gap-1.5">
                    <div className={`w-14 h-14 rounded-full flex items-center justify-center text-xl font-bold text-white ${offline && i === 2 ? 'opacity-60 grayscale' : ''}`}
                        style={{ backgroundColor: seated[i] ? PLAYER_COLORS[i] : '#737373' }}>{seated[i]?.[0] || '+'}</div>
                    <span className="text-xs font-semibold">{seated[i] || '空位'}{seated[i] === myName && ' (你)'}</span>
                    <div className="min-h-[18px] text-[10px] font-bold">
                        {i === 0 && hostSeated && <span className="text-amber-600 dark:text-amber-400">HOST</span>}
                        {proposed && offline && i === 2 && <span className="flex gap-1 items-center text-neutral-600 dark:text-neutral-300"><WifiOff size={11} />离线</span>}
                    </div>
                </div>)}
            </div>
            {amSpectator && <div className={`${PANEL} text-center border-2 border-blue-100 dark:border-zinc-500`}>
                <p className="text-xs text-blue-700 dark:text-blue-400 mb-3">你正在观战中 — 点击上方空位入座</p>
                <div className="flex gap-2 justify-center items-center flex-wrap"><span className="font-bold">{myName}</span>
                    {proposed && !isAffected && <span className="text-xs font-bold text-amber-700 dark:text-amber-400 flex gap-1 items-center"><Crown size={13} />房主</span>}
                </div>
            </div>}
            {spectators.length > 0 && (proposed || spectators.some(name => name !== myName)) && <div className={`${PANEL} bg-white/60 dark:bg-neutral-900/60`}>
                <p className="flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400 mb-2"><Eye size={13} />观战中 ({spectators.length})</p>
                <div className="flex gap-2 flex-wrap">{spectators.map(name => <span key={name} className="text-xs font-semibold px-2.5 py-1 rounded-md border border-neutral-300 dark:border-neutral-600 flex items-center gap-1.5">
                    {name}{name === myName && ' (你)'}{proposed && name === 'Ken' && <span className="text-amber-700 dark:text-amber-400">房主</span>}
                </span>)}</div>
            </div>}
            <div className={PANEL}>
                <div className="flex items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400 mb-4 flex-wrap">
                    <span className="flex gap-1.5 items-center"><Settings2 size={13} />房间设置</span>
                    <span>{seated.length}/{capacity} 就座{proposed && scene === 'offline' && ` · 在线 ${seated.length - (offline ? 1 : 0)} 人`}</span>
                </div>
                <label className="flex justify-between items-center gap-2 text-sm font-semibold">玩家人数
                    <select aria-label="玩家人数" value={capacity} disabled={isAffected}
                        onChange={event => changeCapacity(Number(event.target.value))}
                        className="min-h-11 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800">
                        {[3, 4, 5, 6].map(count => <option key={count} value={count}>{count} 人</option>)}
                    </select>
                </label>
            </div>
            {proposed && offline && <p className="text-xs text-amber-700 dark:text-amber-400 mb-3 flex items-start gap-2"><WifiOff size={15} className="shrink-0" />Lee 已离线，座位保留。开始前请确认是否等待重连。</p>}
            <button type="button" disabled={isAffected || seated.length !== capacity}
                className={`${BUTTON} rhm-waiting-start w-full bg-blue-600 text-white flex justify-center items-center gap-2`}
                onClick={() => proposed && offline ? setPending({ type: 'start' }) : setNotice('模拟：开始游戏。')}><Play size={18} />开始游戏</button>
            {seated.length !== capacity && <p className="text-xs text-center text-amber-700 dark:text-amber-400 mt-2">需要 {capacity} 人就座（当前 {seated.length} 人）</p>}
            {notice && <p role="status" className="text-sm text-blue-700 dark:text-blue-400 mt-4">{notice}</p>}
            <div className="mt-6 pt-4 border-t border-dashed border-neutral-300 dark:border-neutral-700 text-xs text-neutral-500 dark:text-neutral-400">
                <p>仅设计预览 · {proposed ? '提案' : '现状示意'} · 不影响真实房间</p>
                {scene === 'offline' && <button className={`${BUTTON} mt-2 border border-neutral-300 dark:border-neutral-700`} onClick={() => setRecovered(value => !value)}>{recovered ? '模拟 Lee 离线' : '模拟 Lee 恢复连接'}</button>}
                {scene === 'shrink' && <p className="mt-2">{isAffected ? '在顶部控制栏切换回房主视角，可操作人数。' : '将人数从 6 改为 4，可查看 June、Bo 转为观战的流程。'}</p>}
            </div>
            <dialog ref={dialog} aria-labelledby="waiting-confirm-title" onCancel={() => setPending(null)}
                className="rhm-waiting-dialog m-auto overflow-auto rounded-2xl p-5 bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700">
                <h2 id="waiting-confirm-title" className="font-bold text-lg">{pending?.type === 'shrink' ? `改为 ${pending.next} 人？` : '仍有玩家离线'}</h2>
                <p className="text-sm text-neutral-600 dark:text-neutral-300 my-4">{pending?.type === 'shrink'
                    ? `${names.slice(pending.next).join('、')} 的座位将被移除，并转为观战。他们仍会留在房间。`
                    : 'Lee 尚未恢复连接。继续开始后，Lee 仍是本局玩家；游戏可能需要等待其操作。'}</p>
                <div className="flex gap-2 justify-end flex-wrap">
                    <button type="button" className={`${BUTTON} bg-neutral-100 dark:bg-neutral-800`} onClick={() => setPending(null)}>{pending?.type === 'start' ? '继续等待' : '取消'}</button>
                    <button type="button" className={`${BUTTON} bg-blue-600 text-white`} onClick={confirm}>{pending?.type === 'shrink' ? '确认修改' : '仍然开始'}</button>
                </div>
            </dialog>
        </div>
    </main>;
}

function WaitingFrame({ width, height, variant, query }) {
    const container = useRef(null);
    const [available, setAvailable] = useState(width);
    useEffect(() => {
        const observer = new ResizeObserver(([entry]) => setAvailable(entry.contentRect.width));
        observer.observe(container.current);
        return () => observer.disconnect();
    }, []);
    const scale = Math.min(1, available / width);
    return <section className="rhm-preview" ref={container}><h2>{variant === 'current' ? '现状示意' : '提案'} <span>{width} × {height}</span></h2>
        <div className="rhm-frame" style={{ width: width * scale, height: height * scale }}>
            <iframe title={`${variant === 'current' ? '现状' : '提案'} Room 成员预览`} src={`?${query}`}
                style={{ width, height, transform: `scale(${scale})`, transformOrigin: 'top left' }} />
        </div>
    </section>;
}

export default function RoomWaitingMockup({ Header }) {
    const [params, setParams] = useSearchParams();
    const device = Object.hasOwn(DEVICES, params.get('device')) ? params.get('device') : 'phone';
    const scene = Object.hasOwn(SCENES, params.get('scene')) ? params.get('scene') : 'offline';
    const palette = params.get('theme') === 'dark' ? 'dark' : 'light';
    const viewer = params.get('viewer') === 'affected' ? 'affected' : 'host';
    const change = (key, value) => setParams(previous => { const next = new URLSearchParams(previous); next.set(key, value); return next; });
    if (params.get('canvas') === '1') return <RoomCanvas key={`${scene}-${viewer}`} scene={scene} proposed={params.get('variant') !== 'current'} palette={palette} Header={Header} viewer={viewer} />;
    const [width, height] = DEVICES[device];
    return <main className="rhm-workbench">
        <header><p className="rhm-eyebrow">ROOM · P2-4 / 5 / 6 · MOCKUP ONLY</p><h1>房间成员与人数变更</h1><p>保留现有布局，对比离线提示、旁观房主标记，以及减少人数的确认与通知。此处所有操作仅修改模拟数据。</p></header>
        <div className="rhm-controls">
            <label>场景<select value={scene} onChange={event => change('scene', event.target.value)}>{Object.entries(SCENES).map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select></label>
            <label>视口<select value={device} onChange={event => change('device', event.target.value)}>{Object.entries(DEVICES).map(([id, [w, h]]) => <option key={id} value={id}>{w} × {h}</option>)}</select></label>
            <label>外观<select value={palette} onChange={event => change('theme', event.target.value)}><option value="light">明色</option><option value="dark">暗色</option></select></label>
            {scene === 'shrink' && <label>视角<select value={viewer} onChange={event => change('viewer', event.target.value)}><option value="host">房主 Ken</option><option value="affected">受影响玩家 June（变更后）</option></select></label>}
        </div>
        <p className="rhm-notes">{scene === 'offline' ? 'Lee 离线但保留座位。提案增加文字状态、在线人数，并在开始前确认；不会强制禁止开始。' : scene === 'host' ? 'Ken 是未入座的房主。提案在自己的观战卡和观战名单中标明房主。' : '房主把 6 人改成 4 人时，先告知 June、Bo 将转为观战；取消不修改，确认后通知。切换受影响玩家视角可查看其提示。'}</p>
        <div className="rhm-previews rhm-compare">{['current', 'proposal'].map(variant => {
            const query = new URLSearchParams({ scope: 'waiting', canvas: '1', scene, variant, theme: palette, viewer });
            return <WaitingFrame key={`${variant}-${scene}-${device}-${viewer}-${palette}`} width={width} height={height} variant={variant} query={query} />;
        })}</div>
    </main>;
}
