import { KeyBindingsList, KeyBindingsNotes } from '../../../../../platform/web/src/components/game/KeyBindingsList.jsx';

const groups = [
    { title: '回合操作', rows: [
        ['掷骰', [['R']], '自己的回合，等待掷骰且动画结束。'],
        ['结束回合', [['E']], '自己的主阶段，按钮显示 End turn。'],
        ['道路', [['1']], '选择道路放置；再按一次取消，点击地图完成建造。'],
        ['村庄', [['2']], '选择村庄放置；再按一次取消，点击地图完成建造。'],
        ['城市', [['3']], '选择城市升级；再按一次取消，点击地图完成建造。'],
        ['购买发展卡', [['D']], '自己的主阶段，支付 1 羊 + 1 麦 + 1 矿购买一张。'],
        ['打开交易', [['T']], '与交易按钮相同；收到交易方案时也可重开回应。'],
    ] },
    { title: '面板操作', rows: [
        ['查看战绩', [['Enter']], '终局时，玩家和观众均可在游戏区域直接打开战绩，无需先聚焦按钮。'],
        ['打开房间面板', [['O']], '游戏区域按 O 打开房间面板，默认显示成员。'],
        ['下一个控件', [['Tab']], '在当前面板内循环，跳过禁用控件。'],
        ['上一个控件', [['Shift', 'Tab']], '反向循环面板内的可用控件。'],
        ['操作聚焦按钮', [['Enter'], ['Space']], '与点击相同；标题、名字或表格不会提交。'],
        ['关闭或取消', [['Esc']], '只关闭最上层；等待服务器确认时不可关闭。'],
        ['查看隐藏内容', [['←'], ['→']], '聚焦可滚动的姓名或表格后使用。'],
    ] },
];
const closeRules = [
    ['弃牌 · 偷牌 · 金矿', '暂时隐藏，任务仍保留；从回合区重开。'],
    ['丰收 · 垄断', '取消本次选择；未提交时不消耗卡牌。'],
    ['交易', '保留已发送方案和回应，清空未发送选择；从交易按钮重开。'],
    ['终局', '隐藏统计，保留结果；从「战绩」重开。'],
];

export default function KeyBindingsContent() {
    return <div className="game-room-keybindings">
                    {groups.map(group => <section key={group.title} aria-label={group.title}>
                        <h3>{group.title}</h3>
                        <KeyBindingsList rows={group.rows} />
                    </section>)}
                    <section aria-label="关闭规则">
                        <h3>关闭规则</h3>
                        <KeyBindingsList rows={closeRules.map(([panel, rule]) => [panel, [['Esc']], rule])} />
                    </section>
                <KeyBindingsNotes>
                        <li>建造与买卡快捷键遵守按钮的资源、库存及阶段限制；开局或免费修路时直接点击地图放置。</li>
                        <li>任何玩家仍待领取金矿时，其他游戏动作暂停；WAITING 不能跳过等待。</li>
                </KeyBindingsNotes>
                <section aria-label="地图操作">
                    <h3>地图操作</h3>
                    <ul className="game-keybindings-notes">
                        <li>地图触屏：单指拖动地图，双指缩放或平移。</li>
                        <li>地图外滚动页面，强盗手柄用单指拖动。</li>
                        <li>鼠标拖动平移，滚轮缩放，双击地图复位。</li>
                    </ul>
                </section>
    </div>;
}
