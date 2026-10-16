// Development fixtures use the production shared room panel.
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { getEnabledGames } from '@shared/game-registry';
import { RoomPanel } from '../components/game/RoomPanel.jsx';
import { RoomSettingsList } from '../components/game/RoomSettingsList.jsx';
import CatanKeys from '@games/catan/frontend/components/hud/KeyBindingsContent.jsx';
import { KeyBindingsContent as ForSaleKeys } from '@games/for-sale/frontend/KeyBindingsContent.jsx';
import { KeyBindingsContent as BattleLineKeys } from '@games/battle-line/frontend/KeyBindingsContent.jsx';
import { KeyBindingsContent as NoThanksKeys } from '@games/no-thanks/frontend/KeyBindingsContent.jsx';
import { describeVariants } from '@games/catan/shared/variants.js';
import './RoomPanelMockup.css';

const GAMES = getEnabledGames();
const DEVICES = {
    phone: [390, 844, '手机竖屏'], small: [320, 568, '小手机'],
    landscape: [568, 320, '矮横屏'], tablet: [768, 1024, '平板'], desktop: [1440, 900, '桌面'],
};
const COLORS = ['#b67f36', '#487f89', '#946cb0', '#527e43', '#bc6856', '#5971ab', '#967366'];
const PALETTES = {
    light: ['#fbfcfd', '#25313b', '#5b6875', '#dce2e8', '#356e94'],
    dark: ['#202931', '#f1f4f7', '#b3c0ca', '#45535f', '#8ebce0'],
    'no-thanks': ['#fffaf0', '#3b3328', '#746a5a', '#e9dfce', '#92622f'],
    catan: ['#f6f1e6', '#5d4037', '#6e5d4b', '#ded3bf', '#92622f'],
    'for-sale': ['#faf5e9', '#314940', '#67726a', '#ded8c9', '#477a6b'],
    'battle-line': ['#f5e6d0', '#3d0f0f', '#5d4a3a', '#c6ab87', '#8a6238'],
    marrakech: ['#fff8e7', '#4f3021', '#765d48', '#d6ae7b', '#a84a32'],
    'treasure-hunt': ['#f4ebd8', '#5d4037', '#6e5d4b', '#e3d7c1', '#8f6b43'],
    'high-society': ['#fcf7ed', '#433829', '#77694f', '#e5dccb', '#93703d'],
    petrol: ['#102826', '#eef4f2', '#a1b4ae', '#43534a', '#d9ae52'],
};

function mockMembers(game, density, observer) {
    if (density === 'loading') return null;
    if (density === 'empty') return [];
    const count = density === 'full' ? 20 : game.gamePlay.maxPlayers + (observer ? 1 : 0);
    return Array.from({ length: count }, (_, index) => ({
        id: `member-${index}`, role: index < game.gamePlay.maxPlayers ? 'participant' : 'spectator',
        name: index === 0 ? 'Ken' : index === 1 ? '很长的玩家名字 · Alexandra Chen' : index === 2 ? 'WWWWWWWWWWWWWWW' : ['Mira', '小林', 'João', 'Luna', 'Ari'][index % 5] + (index > 6 ? ` ${index + 1}` : ''),
        online: index % 5 !== 2, isHost: index === 0, color: COLORS[index % COLORS.length],
    }));
}

function Settings({ game }) {
    const variants = game.variants || [];
    const variantRows = game.id === 'catan' ? describeVariants({}, game.gamePlay.maxPlayers)
        : variants.map(variant => ({
            key: variant.key, label: variant.label,
            value: variant.type === 'boolean' ? (variant.default ? '开' : '关') : variant.options.find(option => option.value === variant.default).label
        }));
    const { minPlayers, maxPlayers, gameModes, defaultMode } = game.gamePlay;
    const rows = [{
        key: 'players', label: '玩家人数', value: `${maxPlayers} 人`,
        description: `${minPlayers === maxPlayers ? `固定 ${maxPlayers}` : `支持 ${minPlayers}–${maxPlayers}`} 位玩家。观众不计入玩家人数。`
    },
    ...(gameModes.length > 1 ? [{ key: 'mode', label: '游戏模式', value: defaultMode, description: game.gamePlay.modeDescriptions?.[defaultMode] || '当前对局使用的规则模式。' }] : []),
    ...variantRows.map(row => ({ ...row, description: variants.find(variant => variant.key === row.key).description }))];
    return <RoomSettingsList rows={rows} />;
}

function Canvas({ game, palette, density, observer }) {
    const [open, setOpen] = useState(true);
    const members = mockMembers(game, density, observer);
    const tokens = PALETTES[game.id];
    const style = Object.fromEntries(['bg', 'ink', 'muted', 'line', 'focus'].map((key, index) => [`--members-${key}`, tokens[index]]));
    const panelTokens = PALETTES[palette === 'game' ? game.id : palette];
    const panelStyle = Object.fromEntries(['bg', 'ink', 'muted', 'line', 'focus'].map((key, index) => [`--members-${key}`, panelTokens[index]]));
    return <main className="rpm-canvas" style={style}>
        <nav><strong>{game.icon} {game.name_en}</strong><button type="button" onClick={() => setOpen(true)}>更多 · 房间</button></nav>
        <div className="rpm-table"><span>{game.icon}</span><h1>{game.name_ch}</h1><p>公共游戏区域</p><p>{observer ? '你正在观战' : '等待其他玩家'}</p></div>
        <footer>设计预览 · 虚构房间 K7M4 · 不连接游戏会话</footer>
        {open && <div className="rpm-theme" style={panelStyle}><RoomPanel gameDef={game} roomId="K7M4" members={members}
            viewerId={`member-${observer ? game.gamePlay.maxPlayers : 0}`} roomSettings={<Settings game={game} />}
            keyBindings={game.id === 'catan' ? <CatanKeys /> : game.id === 'for-sale' ? <ForSaleKeys /> : game.id === 'battle-line' ? <BattleLineKeys /> : game.id === 'no-thanks' ? <NoThanksKeys /> : null}
            onClose={() => setOpen(false)} /></div>}
    </main>;
}

export default function RoomPanelMockup() {
    const [params, setParams] = useSearchParams();
    const game = GAMES.find(item => item.id === params.get('game')) || GAMES.find(item => item.id === 'no-thanks');
    const device = Object.hasOwn(DEVICES, params.get('device')) ? params.get('device') : 'phone';
    const palette = ['game', 'light', 'dark', 'petrol'].includes(params.get('palette')) ? params.get('palette') : 'game';
    const density = ['normal', 'full', 'loading', 'empty'].includes(params.get('density')) ? params.get('density') : 'full';
    const observer = params.get('observer') === '1';
    const frameRef = useRef(null);
    const [availableWidth, setAvailableWidth] = useState(390);
    useEffect(() => {
        if (!frameRef.current) return;
        const resize = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width));
        resize.observe(frameRef.current); return () => resize.disconnect();
    }, []);
    if (params.get('canvas') === '1') return <Canvas game={game} palette={palette} density={density} observer={observer} />;
    const [width, height, label] = DEVICES[device], scale = Math.min(1, availableWidth / width);
    const change = (key, value) => setParams(previous => { const next = new URLSearchParams(previous); next.set(key, value); return next; });
    const childParams = new URLSearchParams(params); childParams.set('canvas', '1');
    return <main className="rpm-workbench">
        <header><p>共享组件 / 设计预览</p><h1>房间面板</h1><p>固定外壳，让游戏主题与不同内容共用同一套交互。</p></header>
        <div className="rpm-controls">
            <label>游戏<select value={game.id} onChange={event => change('game', event.target.value)}>{GAMES.map(item => <option key={item.id} value={item.id}>{item.name_en}</option>)}</select></label>
            <label>面板配色<select value={palette} onChange={event => change('palette', event.target.value)}><option value="game">跟随游戏主题</option><option value="light">通用 · 明色</option><option value="dark">通用 · 暗色</option><option value="petrol">No Thanks · 暗色</option></select></label>
            <label>视口<select value={device} onChange={event => change('device', event.target.value)}>{Object.entries(DEVICES).map(([key, [w, h, name]]) => <option key={key} value={key}>{name} · {w} × {h}</option>)}</select></label>
            <label>内容状态<select value={density} onChange={event => change('density', event.target.value)}><option value="normal">满座 · 仅当前成员</option><option value="full">20 人 · 玩家＋观众</option><option value="loading">加载中</option><option value="empty">空名单</option></select></label>
            <label>身份<select value={observer ? '1' : '0'} onChange={event => change('observer', event.target.value)}><option value="0">参赛者 · 房主</option><option value="1">观众</option></select></label>
        </div>
        <div className="rpm-preview-label">{label} {width} × {height} · 面板 {Math.min(560, width - 32)} × {Math.min(640, height - 32)} · 显示比例 {Math.round(scale * 100)}%</div>
        <div className="rpm-preview" ref={frameRef}><div style={{ width: width * scale, height: height * scale }}>
            <iframe key={childParams.toString()} title="共享房间面板预览" src={`?${childParams}`} style={{ width, height, transform: `scale(${scale})`, transformOrigin: 'top left' }} />
        </div></div>
        <p className="rpm-notes">可点击房间号复制，切换 tab、滚动正文、拖动标题；Esc / 点击遮罩关闭，再从「更多 · 房间」重开。每款游戏都有成员和设置，快捷键按已有内容显示；设置保持只读。复用正式共享面板；这里的房间与成员是示例数据，配色选项仅供预览。</p>
    </main>;
}
