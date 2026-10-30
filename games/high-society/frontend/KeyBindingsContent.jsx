import { KeyBindingsList, KeyBindingsNotes } from '@/components/game/KeyBindingsList.jsx';

const groups = [
    ['竞拍', [
        ['移动筹码焦点', [['←'], ['→']], '按面值顺序移动焦点，不选筹码。'],
        ['选择筹码', [['Space']], '选中或取消焦点筹码，不提交出价。'],
        ['出价', [['Enter']], '提交已选筹码追加出价。焦点在筹码或退场按钮上时也一样；无法出价时不执行。'],
        ['退场', [['P']], '拿回本轮出价并退出；逆向竞拍则拿走坏牌，立即结束本轮。'],
        ['取消筹码选择', [['Esc']], '清除未提交的筹码选择，已提交的出价不能收回。'],
    ]],
    ['终局', [
        ['查看本局排名', [['Enter']], '玩家和观众均可直接打开排名，无需先聚焦按钮。'],
    ]],
    ['导航与弹窗', [
        ['打开房间面板', [['O']], '打开房间面板，默认显示成员。'],
        ['导航控件', [['Tab'], ['Shift', 'Tab']], '下一个／上一个控件；弹窗内循环。'],
        ['操作界面按钮', [['Enter'], ['Space']], '导航和弹窗保留原生操作。游戏按钮用 Space 激活，Enter 确认出价。'],
        ['关闭弹窗或菜单', [['Esc']], '关闭当前弹窗或菜单，返回入口。'],
    ]],
];

export function KeyBindingsContent() {
    return <div className="game-room-keybindings">
        {groups.map(([title, rows]) => <section key={title} aria-label={title}>
            <h3>{title}</h3><KeyBindingsList rows={rows} />
        </section>)}
        <KeyBindingsNotes>
            <li>Shift 组合不触发游戏动作。等待回合、观战、断线和提交中暂停竞拍快捷键；终局查看排名不受这些限制。</li>
        </KeyBindingsNotes>
    </div>;
}
