import { KeyBindingsList, KeyBindingsNotes } from '../../../platform/web/src/components/game/KeyBindingsList.jsx';

const groups = [
    ['回合操作', [
        ['不了，谢谢 / No Thanks', [['N']], '拒绝拿牌并支付 1 枚筹码、轮到下一位玩家。零筹码时无法执行。'],
        ['拿走 / Take it', [['T']], '拿走中央牌及牌上的全部筹码，然后翻开下一张牌，继续决定要拒绝还是拿牌。'],
    ]],
    ['终局', [
        ['查看本局排名', [['Enter']], '终局时，玩家和观众均可直接打开排名，无需先聚焦按钮。'],
    ]],
    ['导航与弹窗', [
        ['下一个控件', [['Tab']], '移动到下一个控件。'],
        ['上一个控件', [['Shift', 'Tab']], '返回上一个控件。'],
        ['操作焦点按钮', [['Enter'], ['Space']], '效果与点击当前焦点按钮相同。焦点在拒绝按钮时，就执行拒绝。'],
        ['打开房间面板', [['O']], '打开房间面板，默认显示成员。'],
        ['关闭弹窗或菜单', [['Esc']], '关闭当前弹窗或菜单。已经提交的拿牌或拒绝不能撤销。'],
    ]],
];

export function KeyBindingsContent() {
    return <div className="game-room-keybindings">
        {groups.map(([title, rows]) => <section key={title} aria-label={title}>
            <h3>{title}</h3>
            <KeyBindingsList rows={rows} />
        </section>)}
        <KeyBindingsNotes>
            <li>N / T 仅在轮到自己、按钮可用时触发。观战、终局、提交中和动作动画期间暂停。</li>
            <li>Shift 组合不触发 N / T。Caps Lock 输入的 N / T 仍可使用。</li>
        </KeyBindingsNotes>
    </div>;
}
