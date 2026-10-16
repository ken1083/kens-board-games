import { KeyBindingsList, KeyBindingsNotes } from '../../../platform/web/src/components/game/KeyBindingsList.jsx';

const groups = [
    ['买房 / Buying', [
        ['加价', [['='], ['+']], '增加 $1,000，最多到可出价上限。'],
        ['减价', [['-'], ['_']], '减少 $1,000，至少高于当前最高出价。'],
        ['提交 Bid', [['Enter']], '提交当前出价。焦点在加减价或 Pass 按钮上时也一样执行 Bid。Bid 不可用时不执行。'],
        ['Pass', [['P']], '退出本轮竞拍，取得目前价值最低的房产，并按规则退款。'],
    ]],
    ['卖房 / Selling', [
        ['移动手牌焦点', [['←'], ['→']], '左右移动房产牌焦点，不会选牌或提交。'],
        ['选择房产', [['Space']], '选中焦点所在的房产，不会提交。'],
        ['Play Card', [['Enter']], '提交已选房产，焦点移到其他房产牌也不会改选。未选牌时不执行。'],
        ['取消选牌', [['Esc']], '取消未提交的选牌。已提交的牌不能撤回。'],
    ]],
    ['终局', [
        ['查看排行榜', [['Enter']], '玩家和观众均可在游戏区域直接打开排行榜，无需先聚焦按钮。'],
    ]],
    ['导航与弹窗', [
        ['打开房间面板', [['O']], '游戏区域按 O 打开房间面板，默认显示成员。'],
        ['下一个控件', [['Tab']], '移动焦点，弹窗内循环。'],
        ['上一个控件', [['Shift', 'Tab']], '反向移动焦点，弹窗内循环。'],
        ['操作界面按钮', [['Enter'], ['Space']], '导航按钮、菜单和弹窗保留原生 Enter／Space。游戏操作控件用 Space 激活，Enter 确认主操作。'],
        ['关闭弹窗或菜单', [['Esc']], '关闭当前弹窗或菜单，恢复到入口。'],
    ]],
];

export function KeyBindingsContent() {
    return <div className="game-room-keybindings">
        {groups.map(([title, rows]) => (
            <section key={title} aria-label={title}>
                <h3>{title}</h3>
                <KeyBindingsList rows={rows} />
            </section>
        ))}
        <KeyBindingsNotes>
            <li>除输入 + / _ 所需的 Shift 外，Shift 组合也不触发游戏动作。</li>
            <li>快捷键遵守阶段、回合、金额与按钮的禁用状态。等待服务器或结算动画时暂停游戏操作；已提交房产后，本轮不能再选牌或提交。</li>
            <li>例：→ 找到 Property 18 → Space 选中 → Enter 提交。不必先移到 Play Card 按钮。</li>
        </KeyBindingsNotes>
    </div>;
}
