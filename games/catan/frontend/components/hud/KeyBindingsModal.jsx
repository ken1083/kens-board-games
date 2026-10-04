import React from 'react';
import CatanModal from './CatanModal.jsx';
import { modalBox } from './modalStyles.js';

const groups = [
    { title: '回合操作', rows: [
        ['掷骰', ['R'], '自己的回合，等待掷骰且动画结束。'],
        ['结束回合', ['E'], '自己的主阶段，按钮显示 End turn。'],
        ['道路', ['1'], '选择道路放置；再按一次取消，点击地图完成建造。'],
        ['村庄', ['2'], '选择村庄放置；再按一次取消，点击地图完成建造。'],
        ['城市', ['3'], '选择城市升级；再按一次取消，点击地图完成建造。'],
        ['购买发展卡', ['D'], '自己的主阶段，支付 1 羊 + 1 麦 + 1 矿购买一张。'],
        ['打开交易', ['T'], '与交易按钮相同；收到交易方案时也可重开回应。'],
    ] },
    { title: '面板操作', rows: [
        ['下一个控件', ['Tab'], '在当前面板内循环，跳过禁用控件。'],
        ['上一个控件', ['Shift', 'Tab'], '反向循环面板内的可用控件。'],
        ['操作聚焦按钮', ['Enter', 'Space'], '与点击相同；标题、名字或表格不会提交。'],
        ['关闭或取消', ['Esc'], '只关闭最上层；等待服务器确认时不可关闭。'],
        ['查看隐藏内容', ['←', '→'], '聚焦可滚动的姓名或表格后使用。'],
    ] },
];
const closeRules = [
    ['弃牌 · 偷牌 · 金矿', '暂时隐藏，任务仍保留；从回合区重开。'],
    ['丰收 · Monopoly', '取消本次选择；未提交时不消耗卡牌。'],
    ['交易', '保留已发送方案和回应，清空未发送选择；从交易按钮重开。'],
    ['终局', '隐藏统计，保留结果；从「战绩」重开。'],
];

export default function KeyBindingsModal({ onClose }) {
    return (
        <CatanModal title="快捷键 / Key bindings" onClose={onClose} returnFocusSelector={'button[popovertarget="game-more-menu"]'}>
            <div className="catan-keybindings-modal" style={{ ...modalBox(), width: 640, padding: 0, overflow: 'hidden' }}>
                <header className="catan-keybindings-header">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                        <rect x="2" y="4" width="20" height="16" rx="2" />
                        <path d="M6 8h1m3 0h1m3 0h1m3 0h1M6 12h1m3 0h1m3 0h1m3 0h1M7 16h10" />
                    </svg>
                    <div>
                        <h2 data-dialog-title tabIndex={-1}>快捷键 <span>Key bindings</span></h2>
                    </div>
                    <button type="button" onClick={onClose} aria-label="关闭快捷键说明" className="catan-keybindings-close"><span aria-hidden="true">×</span></button>
                </header>
                <div className="catan-keybindings-content" tabIndex={0} role="region" aria-label="快捷键说明内容">
                    {groups.map((group, index) => <section key={group.title} aria-label={group.title}>
                        <h3><span aria-hidden="true">0{index + 1}</span>{group.title}</h3>
                        <dl className="catan-keybindings-list">
                            {group.rows.map(([action, keys, condition]) => <div className="catan-keybindings-row" key={action}>
                                <dt><strong>{action}</strong><p>{condition}</p></dt>
                                <dd>{keys.map((key, i) => <React.Fragment key={key}>
                                    {i > 0 && <span className="catan-keybindings-join">{action === '上一个控件' ? '+' : '/'}</span>}
                                    <kbd>{key}</kbd>
                                </React.Fragment>)}</dd>
                            </div>)}
                        </dl>
                    </section>)}
                    <section aria-label="关闭规则">
                        <h3><span aria-hidden="true">03</span>关闭规则 <kbd>Esc</kbd></h3>
                        <dl className="catan-keybindings-rules">
                            {closeRules.map(([panel, rule]) => <div key={panel}><dt>{panel}</dt><dd>{rule}</dd></div>)}
                        </dl>
                    </section>
                <footer className="catan-keybindings-footer">
                    <strong>快捷键何时暂停</strong>
                    <p>面板或菜单打开、正在输入、输入法组字或按住 Ctrl / Alt / Meta 时，R / E / 1 / 2 / 3 / D / T 不生效。长按不会重复发送动作。</p>
                    <p>建造与买卡快捷键遵守按钮的资源、库存及阶段限制；开局或免费修路时直接点击地图放置。</p>
                    <p>任何玩家仍待领取金矿时，其他游戏动作暂停；WAITING 不能跳过等待。</p>
                    <p>地图触屏：单指拖动地图，双指缩放或平移；地图外滚动页面，强盗手柄用单指拖动。鼠标拖动平移，滚轮缩放，双击地图复位。</p>
                </footer>
                </div>
            </div>
        </CatanModal>
    );
}
