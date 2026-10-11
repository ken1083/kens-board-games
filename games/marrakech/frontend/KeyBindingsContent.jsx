import { KeyBindingsList, KeyBindingsNotes } from '../../../platform/web/src/components/game/KeyBindingsList.jsx';

export function KeyBindingsContent() {
    return <div className="game-room-keybindings">
        <section aria-label="回合操作">
            <h3>回合操作</h3>
            <KeyBindingsList rows={[
                ['进入或离开控件', [['Tab'], ['Shift', 'Tab']], '在转向、行动按钮和可选棋盘格之间移动焦点。'],
                ['移动选择焦点', [['↑'], ['↓'], ['←'], ['→']], '焦点在转向按钮时移到相邻选项；在棋盘格时沿该方向跳到下一个可选格。只移动焦点，边缘不循环。'],
                ['选择方向或格子', [['Enter'], ['Space']], '在未选方向上选择方向；在棋盘格上选中或取消该格。Space 只选择；Enter 在地毯未选满两格时也可取消已选格。'],
                ['确认或执行当前行动', [['Enter']], '焦点在已选方向、已选满的地毯格、页面空白处或当前行动按钮时，确认方向、铺设地毯、掷骰或付款。按钮不可用时不提交。'],
                ['清除尚未提交的选择', [['Esc']], '焦点在棋盘、行动区或页面空白处时清除方向或地毯预选；已确认的方向、骰子、付款和地毯不能撤回。'],
            ]} />
            <p>例：方向键聚焦「向右」，按 Enter 选中，再按 Enter 确认方向。铺地毯时用 Space 选择两格，再按 Enter 确认铺设。</p>
        </section>
        <section aria-label="界面导航">
            <h3>界面导航</h3>
            <KeyBindingsList rows={[
                ['打开房间面板', [['O']], '打开房间面板，默认显示成员。'],
                ['切换面板标签', [['←'], ['→'], ['Home'], ['End']], '焦点在标签上时切换相邻标签，或跳到第一个／最后一个标签。'],
                ['关闭面板或菜单', [['Esc']], '先关闭当前面板、菜单或排名，不会同时清除棋盘预选。'],
            ]} />
        </section>
        <KeyBindingsNotes>
            <li>Shift 组合不触发游戏快捷操作；Shift + Tab 保留向前导航。</li>
            <li>掷骰动画、等待回合、破产、观战或终局时暂停游戏快捷操作；O 和面板导航仍可使用。</li>
        </KeyBindingsNotes>
    </div>;
}
