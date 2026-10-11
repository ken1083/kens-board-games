import { KeyBindingsList, KeyBindingsNotes } from '../../../platform/web/src/components/game/KeyBindingsList.jsx';

export function KeyBindingsContent() {
    return <div className="game-room-keybindings">
        <section aria-label="回合操作">
            <h3>回合操作</h3>
            <KeyBindingsList rows={[
                ['确认当前操作', [['Enter']], '执行当前可用的操作按钮，如确认部署、确认抽牌、确认申领、结束回合等，具体效果以按钮文字为准。']
            ]} />
        </section>
        <section aria-label="界面导航">
            <h3>界面导航</h3>
            <KeyBindingsList rows={[
                ['打开房间面板', [['O']], '游戏区域按 O 打开房间面板，默认显示成员。'],
                ['移动到下一项', [['Tab']], '把焦点移到下一个可操作位置。房间面板打开时，焦点只在面板内移动。'],
                ['移动到上一项', [['Shift', 'Tab']], '按相反方向移动焦点。房间面板打开时，焦点只在面板内移动。'],
                ['操作聚焦的按钮', [['Enter'], ['Space']], '操作当前聚焦的按钮。例如焦点在总览开关上时，只切换总览，不会同时出牌。'],
                ['切换面板标签', [['←'], ['→'], ['Home'], ['End']], '焦点在成员、设置或快捷键标签上时，← / → 切换相邻标签，Home / End 跳到首个 / 最后一个标签。'],
                ['关闭面板或菜单', [['Esc']], '关闭房间面板或 More 菜单。已经提交的游戏动作不能撤回。'],
            ]} />
        </section>
        <KeyBindingsNotes>
            <li>按住 Shift 时，游戏区域的 Enter 快捷操作也暂时停用。</li>
            <li>等待回合、观战或操作按钮禁用时，Enter 不发送游戏操作。手牌、旗帜、牌库和战术目标的选择仍需鼠标或触屏。</li>
        </KeyBindingsNotes>
    </div>;
}
