import { useState } from 'react';
import { THEME } from './theme';

const LAYOUTS = {
    mobile: { label: 'Mobile', size: '390 × 844', width: 390, height: 844 },
    tablet: { label: 'Tablet', size: '768 × 1024', width: 768, height: 1024 },
    desktop: { label: 'Desktop', size: '1440 × 900', width: 1440, height: 900 }
};

const PHASES = {
    TURN_ASSAM: '转向 Assam',
    ROLL: '掷骰子',
    PAYMENT: '支付',
    PLACE_RUG: '铺地毯',
    GAME_OVER: '游戏结束'
};

const BUTTON_CLASS = 'min-h-11 rounded-xl border px-3 py-2 text-sm font-black transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-700/40 disabled:cursor-not-allowed disabled:border-stone-200 disabled:bg-stone-100 disabled:text-stone-400';

function RugPreview({ color }) {
    return (
        <div className="flex items-center" role="img" aria-label={`当前地毯：${color}`}>
            <div className="flex h-7 w-14 shrink-0 overflow-hidden rounded-md border border-black/10 shadow-sm" aria-hidden="true">
                {[0, 1].map((part) => (
                    <span
                        key={part}
                        className={`h-full w-1/2 ${part ? '-ml-[0.5px]' : ''}`}
                        style={{ backgroundImage: `url('${THEME.rugAssets[color]}')`, backgroundSize: '100% 100%', transform: `rotate(${part ? 90 : -90}deg)` }}
                    />
                ))}
            </div>
        </div>
    );
}

function Compass({ direction }) {
    const rotation = { left: -90, straight: 0, right: 90 }[direction] ?? 0;

    return (
        <div className="relative ml-auto grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-amber-600/30 bg-amber-800 shadow-md" data-assam-compass role="img" aria-label="Assam 方向">
            <svg viewBox="0 0 24 24" className="h-6 w-6 text-white transition-transform duration-500" fill="currentColor" style={{ transform: `rotate(${rotation}deg)` }} aria-hidden="true">
                <path d="M12 4L17 19L12 16L7 19L12 4Z" />
            </svg>
        </div>
    );
}

function PhaseText({ phase, isMyTurn, direction, selectionCount }) {
    const directionLabel = { left: '左转', straight: '直行', right: '右转' }[direction];
    const copy = {
        TURN_ASSAM: isMyTurn
            ? (directionLabel ? `已选择${directionLabel}。确认后进入掷骰子。` : '选择 Assam 的移动方向，再确认。')
            : '等待 Mira 选择 Assam 的移动方向。',
        ROLL: isMyTurn ? '方向已确认，掷骰子移动 Assam。' : '等待 Mira 掷骰子。',
        PAYMENT: isMyTurn ? '你落在 Noor 的地毯上，需要支付 4 枚迪拉姆。' : 'Mira 需要向 Noor 支付 4 枚迪拉姆。',
        PLACE_RUG: isMyTurn
            ? [
                '从 Assam 相邻格开始选择地毯。',
                '已选择 1/2 格，再选一个相邻空格；也可立即清除。',
                '已选择 2/2 格，确认铺设或清除重选。'
            ][selectionCount]
            : '等待 Mira 选择并铺设地毯。',
        GAME_OVER: 'Mira 获胜。最终得分 47，领先 8 分。'
    };

    return (
        <div className="min-w-0" aria-live="polite">
            <p className="text-[11px] font-black uppercase tracking-[0.16em] text-amber-700">{PHASES[phase]}</p>
            <p className="mt-1 text-sm font-bold leading-snug text-stone-800">{copy[phase]}</p>
        </div>
    );
}

function ActionButtons({ phase, isMyTurn, direction, selectionCount, onDirectionChange, onSelectionChange, onRoll }) {
    if (phase === 'TURN_ASSAM') {
        const directions = [
            { value: 'left', label: '左转', icon: '←' },
            { value: 'straight', label: '直行', icon: '↑' },
            { value: 'right', label: '右转', icon: '→' }
        ];

        return (
            <div className="grid gap-2">
                <div className="grid grid-cols-3 gap-2" data-action-row="directions">
                    {directions.map(({ value, label, icon }) => (
                        <button
                            key={value}
                            type="button"
                            data-direction-action
                            aria-pressed={direction === value}
                            disabled={!isMyTurn}
                            onClick={() => onDirectionChange?.(value)}
                            className={`${BUTTON_CLASS} flex items-center justify-center gap-1.5 ${direction === value ? 'border-amber-600 bg-amber-100 text-amber-900' : 'border-amber-200 bg-white text-amber-800 hover:bg-amber-50'}`}
                        >
                            <span aria-hidden="true">{icon}</span>
                            {label}
                        </button>
                    ))}
                </div>
                <div data-action-row="confirm">
                    <button
                        type="button"
                        disabled={!isMyTurn || !direction}
                        className={`${BUTTON_CLASS} flex w-full items-center justify-center gap-2 border-amber-700 bg-amber-600 text-white hover:bg-amber-700`}
                    >
                        <span aria-hidden="true">✓</span>
                        确认方向
                    </button>
                </div>
            </div>
        );
    }

    if (phase === 'ROLL') {
        return <button type="button" disabled={!isMyTurn} onClick={onRoll} className={`${BUTTON_CLASS} w-full border-amber-700 bg-amber-600 text-white hover:bg-amber-700`}>掷骰子</button>;
    }

    if (phase === 'PAYMENT') {
        return <button type="button" disabled={!isMyTurn} className={`${BUTTON_CLASS} w-full border-red-700 bg-red-600 text-white hover:bg-red-700`}>支付 4</button>;
    }

    if (phase === 'PLACE_RUG') {
        return (
            <div className="grid grid-cols-2 gap-2">
                <button
                    type="button"
                    disabled={!isMyTurn || selectionCount === 0}
                    onClick={() => onSelectionChange?.(0)}
                    className={`${BUTTON_CLASS} flex items-center justify-center gap-1.5 border-stone-300 bg-white text-stone-700 hover:bg-stone-50`}
                >
                    <span aria-hidden="true">↺</span>
                    清除选择
                </button>
                <button
                    type="button"
                    disabled={!isMyTurn || selectionCount !== 2}
                    className={`${BUTTON_CLASS} border-amber-700 bg-amber-600 text-white hover:bg-amber-700`}
                >
                    确认铺设
                </button>
            </div>
        );
    }

    return <span className="block text-center text-sm font-bold text-stone-500">本局已结束</span>;
}

function TurnRow({ isMyTurn, direction }) {
    const rugColor = isMyTurn ? '#ff3b30' : '#007aff';
    return (
        <div className="flex min-w-0 items-center gap-3 border-b border-amber-900/10 pb-3" data-dock-row="turn">
            <span className="truncate text-sm font-black text-stone-900">{isMyTurn ? 'Ken 的回合' : 'Mira 的回合'}</span>
            <span className="text-stone-300" aria-hidden="true">|</span>
            <RugPreview color={rugColor} />
            <Compass direction={direction} />
        </div>
    );
}

function DiePreview({ value }) {
    const faces = { 1: '●', 2: '●  ●', 3: '●\n ●\n  ●', 4: '● ●\n● ●' };
    return (
        <div className="grid h-11 w-11 place-items-center whitespace-pre rounded-lg border border-[#6f3617] bg-gradient-to-br from-[#b87333] to-[#78350f] text-center text-[10px] font-black leading-[10px] text-[#211006] shadow-md" aria-hidden="true">
            {faces[value] ?? faces[1]}
        </div>
    );
}

function DieColumn({ latestRoll }) {
    return (
        <div className="flex flex-col items-center gap-1" data-dock-column="die" aria-label={`最近点数 ${latestRoll}`}>
            <DiePreview value={latestRoll} />
            <span className="whitespace-nowrap text-[10px] font-bold uppercase tracking-wide text-stone-500">最近点数</span>
        </div>
    );
}

function DockMainRow(props) {
    const actionWidth = props.layout === 'tablet' ? 'grid-cols-[58px_minmax(0,1fr)_300px]' : 'grid-cols-[64px_minmax(0,1fr)_330px]';
    return (
        <div className={`grid items-center gap-3 ${actionWidth}`} data-dock-row="main">
            <DieColumn latestRoll={props.latestRoll} />
            <div className="flex min-w-0 items-center justify-center text-center" data-dock-column="text">
                <PhaseText {...props} />
            </div>
            <div className="min-w-0" data-dock-column="buttons">
                <ActionButtons {...props} />
            </div>
        </div>
    );
}

function ActionDock(props) {
    return (
        <section
            className={`grid gap-3 border border-amber-900/15 bg-[#fffaf2] shadow-[0_-12px_35px_rgba(70,35,10,0.10)] ${props.layout === 'mobile' ? 'rounded-t-3xl px-3 pb-4 pt-3' : 'rounded-2xl p-4'}`}
            aria-label="玩家行动区"
        >
            <TurnRow isMyTurn={props.isMyTurn} direction={props.direction} />
            {props.layout === 'mobile' ? (
                <>
                    <div className="flex min-w-0 items-center justify-center text-center" data-dock-row="mobile-text">
                        <PhaseText {...props} />
                    </div>
                    <div className="grid grid-cols-[58px_minmax(0,1fr)] items-center gap-3" data-dock-row="mobile-controls">
                        <DieColumn latestRoll={props.latestRoll} />
                        <div className="min-w-0" data-dock-column="buttons">
                            <ActionButtons {...props} />
                        </div>
                    </div>
                </>
            ) : <DockMainRow {...props} />}
        </section>
    );
}

function BoardPreview({ compact = false }) {
    return (
        <div className={`relative grid aspect-square w-full max-w-[580px] grid-cols-7 overflow-hidden rounded-xl border-[5px] border-[#5A3114] bg-[#5A3114] shadow-2xl ${compact ? 'max-h-[560px]' : ''}`} aria-label="棋盘占位预览">
            {Array.from({ length: 49 }, (_, index) => {
                const rug = [9, 10, 17, 24, 25, 32].includes(index);
                return (
                    <div key={index} className="relative border border-[#b68b63]/50 bg-[#d8b58b]">
                        {rug && <span className="absolute inset-0.5 rounded-sm opacity-90" style={{ backgroundImage: `url('${THEME.rugAssets[index % 2 ? '#ff3b30' : '#007aff']}')`, backgroundSize: 'cover' }} />}
                        {index === 24 && <span className="absolute inset-[18%] z-10 grid place-items-center rounded-full bg-stone-900 text-[9px] font-black text-white shadow-lg">A</span>}
                    </div>
                );
            })}
        </div>
    );
}

function CompactPlayerBar() {
    return (
        <div className="flex items-center justify-between border-b border-black/10 bg-[#78401f] px-4 py-2 text-xs font-bold text-amber-50">
            <span>Ken · 26 ◈ · 7 rugs</span>
            <span>Mira · 31 ◈ · 6 rugs</span>
        </div>
    );
}

export function ActionDockPreview(props) {
    const config = LAYOUTS[props.layout] ?? LAYOUTS.desktop;
    const isDesktop = props.layout === 'desktop';

    return (
        <div
            className="flex shrink-0 flex-col overflow-hidden bg-[#e8bb72] text-stone-900 shadow-[0_25px_80px_rgba(45,22,7,0.28)] ring-1 ring-black/10"
            style={{ width: config.width, height: config.height }}
        >
            <header className="flex h-12 shrink-0 items-center justify-between bg-[#47220e] px-4 text-amber-50">
                <span className="text-sm font-black tracking-[0.14em]">MARRAKECH</span>
                <span className="text-xs font-bold text-amber-100/70">Round 5 · {config.label}</span>
            </header>
            {!isDesktop && <CompactPlayerBar />}

            {isDesktop ? (
                <main className="grid min-h-0 flex-1 grid-cols-[220px_minmax(480px,1fr)_220px] gap-5 p-5">
                    <aside className="rounded-2xl border border-white/30 bg-white/35 p-4 text-sm font-bold text-stone-700">玩家信息<br /><span className="text-xs font-medium text-stone-500">保持左右栏位置</span></aside>
                    <div className="flex min-h-0 flex-col items-center gap-4 overflow-y-auto">
                        <div className="flex w-full shrink-0 items-center justify-center"><BoardPreview /></div>
                        <div className="w-full"><ActionDock {...props} /></div>
                    </div>
                    <aside className="rounded-2xl border border-white/30 bg-white/35 p-4 text-sm font-bold text-stone-700">房间 / 聊天<br /><span className="text-xs font-medium text-stone-500">不挤压行动区</span></aside>
                </main>
            ) : (
                <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                    <div className="flex shrink-0 items-center justify-center p-4"><BoardPreview compact /></div>
                    <ActionDock {...props} />
                </main>
            )}
        </div>
    );
}

function SegmentedControl({ label, value, options, onChange }) {
    return (
        <fieldset className="min-w-0">
            <legend className="mb-1.5 text-[11px] font-black uppercase tracking-[0.15em] text-stone-500">{label}</legend>
            <div className="flex flex-wrap gap-1.5">
                {Object.entries(options).map(([key, option]) => {
                    const optionLabel = typeof option === 'string' ? option : option.label;
                    return (
                        <button
                            key={key}
                            type="button"
                            aria-pressed={value === key}
                            onClick={() => onChange(key)}
                            className={`min-h-11 rounded-lg border px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-500/40 ${value === key ? 'border-amber-500 bg-amber-100 text-amber-950' : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300'}`}
                        >
                            {optionLabel}{typeof option === 'object' && <span className="ml-1 text-[10px] font-medium opacity-60">{option.size}</span>}
                        </button>
                    );
                })}
            </div>
        </fieldset>
    );
}

export default function ActionDockMockup() {
    const [layout, setLayout] = useState('desktop');
    const [phase, setPhase] = useState('TURN_ASSAM');
    const [isMyTurn, setIsMyTurn] = useState(true);
    const [direction, setDirection] = useState(null);
    const [selectionCount, setSelectionCount] = useState(0);
    const [latestRoll, setLatestRoll] = useState(3);

    return (
        <div className="min-h-screen bg-stone-100 px-4 py-5 text-stone-900 sm:px-6">
            <div className="mx-auto max-w-[1600px]">
                <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <p className="text-xs font-black uppercase tracking-[0.18em] text-amber-700">DEV UI MOCKUP</p>
                        <h1 className="mt-1 text-2xl font-black">Marrakech · Action Dock</h1>
                        <p className="mt-1 text-sm text-stone-600">切换尺寸和回合状态；Dock 内按钮也可以直接操作。</p>
                    </div>
                    <a href="/" className="min-h-11 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-bold text-stone-700 hover:bg-stone-50">返回首页</a>
                </div>

                <div className="mb-5 grid gap-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm xl:grid-cols-[1.4fr_1.5fr_0.7fr_0.7fr]">
                    <SegmentedControl label="Layout" value={layout} options={LAYOUTS} onChange={setLayout} />
                    <SegmentedControl label="Phase" value={phase} options={PHASES} onChange={setPhase} />
                    <SegmentedControl label="Viewer" value={isMyTurn ? 'mine' : 'other'} options={{ mine: '我的回合', other: '其他玩家' }} onChange={(value) => setIsMyTurn(value === 'mine')} />
                    <SegmentedControl label="Latest die" value={String(latestRoll)} options={{ 1: '1', 2: '2', 3: '3', 4: '4' }} onChange={(value) => setLatestRoll(Number(value))} />

                    {phase === 'TURN_ASSAM' && <SegmentedControl label="Direction state" value={direction ?? 'none'} options={{ none: '未选择', left: '左转', straight: '直行', right: '右转' }} onChange={(value) => setDirection(value === 'none' ? null : value)} />}
                    {phase === 'PLACE_RUG' && <SegmentedControl label="Rug selection" value={String(selectionCount)} options={{ 0: '0 格', 1: '1 格', 2: '2 格' }} onChange={(value) => setSelectionCount(Number(value))} />}
                </div>

                <div className="overflow-auto rounded-2xl border border-stone-200 bg-[linear-gradient(135deg,#f5f5f4_25%,#e7e5e4_25%,#e7e5e4_50%,#f5f5f4_50%,#f5f5f4_75%,#e7e5e4_75%)] bg-[length:24px_24px] p-4 sm:p-6">
                    <div className="mx-auto w-fit">
                        <ActionDockPreview
                            layout={layout}
                            phase={phase}
                            isMyTurn={isMyTurn}
                            direction={direction}
                            selectionCount={selectionCount}
                            latestRoll={latestRoll}
                            onDirectionChange={setDirection}
                            onSelectionChange={setSelectionCount}
                            onRoll={() => setLatestRoll((value) => value % 4 + 1)}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
