import { KeyBindingsList, KeyBindingsNotes } from '../../../platform/web/src/components/game/KeyBindingsList.jsx';

const groups = [
    ['买房 / Buying', [
        ['加价', [['='], ['+']], '增加 $1,000，最多到可出价上限。'],
        ['减价', [['-'], ['_']], '减少 $1,000，至少高于当前最高出价。'],
        ['提交 Bid', [['Enter']], '游戏区域提交当前 Bid。'],
        ['Pass', [['P']], '领取最低房产并按规则退款。'],
    ]],
    ['卖房 / Selling', [
        ['移动手牌焦点', [['←'], ['→']], '聚焦房产牌。'],
        ['选择房产', [['Space'], ['Enter']], '聚焦房产牌时选择该牌。'],
        ['Play Card', [['Enter']], '聚焦 Play Card 或普通游戏区域时提交已选房产。'],
        ['取消选牌', [['Esc']], '取消未提交的选牌。已提交的牌不能撤回。'],
    ]],
    ['导航与弹窗', [
        ['打开房间面板', [['O']], '游戏区域按 O 打开房间面板，默认显示成员。'],
        ['下一个控件', [['Tab']], '移动焦点，弹窗内循环。'],
        ['上一个控件', [['Shift', 'Tab']], '反向移动焦点，弹窗内循环。'],
        ['操作当前按钮', [['Enter'], ['Space']], '按 Tab 移到按钮后，按 Enter 或 Space，效果与点击相同。'],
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
                        <li>快捷键遵守阶段、回合、金额与按钮的禁用状态。等待服务器或结算动画、已提交房产时不能继续操作。</li>
                        <li>例：→ 找到 Property 18 → Space 选中 → Tab 到 Play Card → Enter 提交。</li>
                    </KeyBindingsNotes>
    </div>;
}
