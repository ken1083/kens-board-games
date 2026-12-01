import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ArrowUpRight, RotateCcw } from 'lucide-react';
import { getGameRegistry } from '@shared/game-registry';
import { PLAYER_COLORS } from '@shared/constants';
import { GameNavigationContext } from '@core/contexts/GameNavigationContext';
import { useTheme } from '@core/contexts/ThemeContext';
import { useDialog } from '@core/contexts/DialogContext';
import { RoomReconnectNotice } from '@/components/game/OfflinePlayersBanner';
import { HighSocietyTable } from './HighSocietyTable.jsx';
import ThemeToggle from '@/components/ThemeToggle';
import engine from '../backend/engine.js';
import { HIGH_SOCIETY_ERROR_KEYS, highSocietyPreviewLog } from '../shared/feedback.js';
import { presets } from './devScenarios.js';
import { createPageMockupState } from './PageMockupState.js';
import './PageMockup.css';

const gameDef = getGameRegistry('high-society');
const SCENES = { 'mixed-normal': '普通 · 四种公开状态', 'mixed-reverse': '逆向 · 四种公开状态', crowded: '拥挤 · 同人多牌与长出价', auction: '追加出价 · 公开牌组', bids: '公开出价 · 长组合', reverse: '逆向竞拍', lowest: '失礼 · 自动结算', waiting: '已退场 · 等待', empty: '空钱包 · 钱已花完', 'committed-empty': '空钱包 · 可退还已出筹码', ended: '终局 · 并列最穷', disconnected: '断线状态' };
const DESIGNS = { current: 'A · 原版参考', proposal: 'B · 已应用版本' };
const DEVICES = { phone: [390, 844], small: [320, 568], landscape: [568, 320], tablet: [768, 1024], laptop: [1024, 768], desktop: [1440, 900], large: [1920, 1080] };

export function MockupTable({ scene = 'auction', count = 5, role = 'player', design = 'proposal' }) {
    const { showToast } = useDialog();
    const [state, setState] = useState(() => createPageMockupState(scene, count));
    const [selected, setSelected] = useState([]);
    const [connected, setConnected] = useState(scene !== 'disconnected');
    const [chat, setChat] = useState([{ id: 'welcome', seq: 1, senderId: 'B', sender: 'Augustus', senderSeat: 1, senderColor: PLAYER_COLORS[1], text: '留下的钱，也是一种身份。', time: '20:40' }]);
    const chatRef = useRef(null);
    const spectator = role.startsWith('spectator');
    const viewerId = spectator ? 'observer' : role === 'guest' ? 'B' : 'A';
    const hostId = role === 'spectator-host' ? 'observer' : 'A';
    const view = engine.getStateForPlayer(state, viewerId);
    const me = view.players.find(player => player.id === viewerId);
    const ended = view.phase === 'ENDED';
    const active = view.players[view.active];
    const actionable = !ended && active.id === viewerId && connected;
    const session = { roomId: 'SALN', viewerId, mode: 'CLASSIC', members: [
        ...view.players.map(p => ({ id: p.id, name: p.name, seatIndex: p.seatIndex, role: 'participant', color: PLAYER_COLORS[p.seatIndex], online: true, isHost: p.id === hostId })),
        { id: 'observer', name: 'Luna · 观众', role: 'spectator', online: true, isHost: hostId === 'observer' },
    ] };
    const reset = () => { setState(createPageMockupState(scene, count)); setSelected([]); };
    const reportError = ({ error, code }) => {
        const key = HIGH_SOCIETY_ERROR_KEYS[code];
        showToast(key ? { key } : error, 'error');
    };
    const submit = (type, payload = {}) => {
        if (!actionable) return;
        const next = structuredClone(state);
        const result = engine.processAction(next, viewerId, { type, payload: { ...payload, actionSeq: next.actionSeq } });
        if (result.error) { reportError(result); return; }
        // Local preview opponents pass; production actions remain server-owned.
        for (let steps = 0; steps < 100 && next.phase !== 'ENDED' && next.players[next.active].id !== viewerId; steps++) {
            const botId = next.players[next.active].id;
            const action = presets.turn.minimal(engine.getStateForPlayer(next, botId), botId);
            const reply = engine.processAction(next, botId, action);
            if (reply.error) { reportError(reply); return; }
        }
        setState(next); setSelected([]);
    };
    const adminPreview = () => showToast('本地设计预览，不会更改真实房间', 'info');
    return <GameNavigationContext.Provider value={session}><>
        {!connected && <RoomReconnectNotice onReconnect={() => setConnected(true)} />}
        <HighSocietyTable gameDef={gameDef} view={view} viewerId={viewerId} roomId="SALN" isHost={hostId === viewerId} legacyLayout={design === 'current'}
            connected={connected} selected={selected}
            onToggleMoney={value => setSelected(previous => previous.includes(value) ? previous.filter(v => v !== value) : [...previous, value])}
            onClearSelection={() => setSelected([])}
            submit={submit}
            onRestartGame={reset} onEndGame={adminPreview} onBackToLobby={adminPreview}
            chatLog={[...highSocietyPreviewLog(view.log), ...chat]}
            chatContainerRef={chatRef} onSendChat={text => { setChat(previous => [...previous, { id: `local-${previous.length}`, seq: previous.length + 1, senderId: viewerId, sender: spectator ? 'Luna · 观众' : me.name, senderSeat: me?.seatIndex, text, time: '20:41' }]); return { success: true }; }} />
    </></GameNavigationContext.Provider>;
}

export default function PageMockup() {
    const [params, setParams] = useSearchParams();
    const { theme } = useTheme();
    const [reset, setReset] = useState(0);
    const ref = useRef(null);
    const [width, setWidth] = useState(1440);
    const scene = Object.hasOwn(SCENES, params.get('scene')) ? params.get('scene') : 'auction';
    const role = ['player', 'guest', 'spectator', 'spectator-host'].includes(params.get('role')) ? params.get('role') : 'player';
    const count = ['auction', 'disconnected'].includes(scene) ? params.get('players') === '3' ? 3 : 5
        : scene.startsWith('mixed-') || scene === 'crowded' ? 5 : 3;
    const design = Object.hasOwn(DESIGNS, params.get('design')) ? params.get('design') : 'proposal';
    const compare = params.get('compare') === '1';
    const canvas = params.has('canvas');
    useEffect(() => {
        if (canvas) return undefined;
        const observer = new ResizeObserver(entries => setWidth(entries[0].contentRect.width));
        observer.observe(ref.current);
        return () => observer.disconnect();
    }, [canvas]);
    if (canvas) return <MockupTable key={`${scene}-${role}-${count}-${design}`} scene={scene} count={count} role={role} design={design} />;
    const device = Object.hasOwn(DEVICES, params.get('device')) ? params.get('device') : 'desktop';
    const [w, h] = DEVICES[device];
    const columns = compare && width >= 840 ? 2 : 1;
    const scale = Math.min(1, (width - (columns - 1) * 24) / columns / w);
    const child = new URLSearchParams(params); child.set('canvas', '1'); child.delete('compare');
    const update = (key, value) => setParams(previous => { const next = new URLSearchParams(previous); next.set(key, value); return next; });
    return <div className="hsm-lab"><header><div><span className="hsm-eyebrow">HIGH SOCIETY / GAME PAGE</span><h1>拍卖沙龙 · 交互预览</h1><p>本地 engine 演示，不连接真实对局。</p></div><ThemeToggle className="min-h-11 min-w-11 rounded-xl" /></header>
        <div className="hsm-controls">
            <label>屏幕<select aria-label="屏幕" value={device} onChange={e => update('device', e.target.value)}>{Object.entries(DEVICES).map(([key, [dw, dh]]) => <option key={key} value={key}>{dw} × {dh}</option>)}</select></label>
            <label>视角<select aria-label="视角" value={role} onChange={e => update('role', e.target.value)}><option value="player">玩家 · 房主</option><option value="guest">普通玩家</option><option value="spectator">观众</option><option value="spectator-host">观战房主</option></select></label>
            <label>局面<select aria-label="局面" value={scene} onChange={e => update('scene', e.target.value)}>{Object.entries(SCENES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
            <label>人数<select aria-label="人数" value={count} disabled={!['auction', 'disconnected'].includes(scene)} onChange={e => update('players', e.target.value)}><option value="3">3 人</option><option value="5">5 人</option></select></label>
            <label>布局<select aria-label="布局" value={design} onChange={e => update('design', e.target.value)}>{Object.entries(DESIGNS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
            <button aria-pressed={compare} onClick={() => update('compare', compare ? '0' : '1')}>并排比较</button>
            <button onClick={() => setReset(n => n + 1)}><RotateCcw size={16} />重置</button><a href={`?${child}`} target="_blank" rel="noreferrer">打开完整页面 <ArrowUpRight size={16} /></a>
        </div><p className="hsm-preview-meta">{w} × {h} · {Math.round(scale * 100)}% 显示 · 相同初始局面，两边可独立操作；重置恢复。支持 RoomPanel、聊天与规则。</p>
        <div ref={ref} className="hsm-preview-container" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>{(compare ? ['current', 'proposal'] : [design]).map(version => {
            const frameParams = new URLSearchParams(child); frameParams.set('design', version);
            return <figure key={version}><figcaption>{DESIGNS[version]}<a href={`?${frameParams}`} target="_blank" rel="noreferrer">原尺寸打开 <ArrowUpRight size={14} /></a></figcaption><div style={{ width: w * scale, height: h * scale }}><iframe key={`${params}-${reset}-${theme}`} title={`High Society ${DESIGNS[version]}游戏页预览`} src={`?${frameParams}`} style={{ width: w, height: h, transform: `scale(${scale})`, transformOrigin: 'top left' }} /></div></figure>;
        })}</div>
    </div>;
}
