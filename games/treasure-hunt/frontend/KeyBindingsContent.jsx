import { KeyBindingsList, KeyBindingsNotes } from '../../../platform/web/src/components/game/KeyBindingsList.jsx';

export function KeyBindingsContent() {
    return <div className="game-room-keybindings">
        <section aria-label="棋盘操作">
            <h3>棋盘操作</h3>
            <KeyBindingsList rows={[
                ['进入或离开棋盘', [['Tab'], ['Shift', 'Tab']], '移动到下一个或上一个可操作控件，包括当前能选择的棋盘格。'],
                ['移动棋盘焦点', [['↑'], ['↓'], ['←'], ['→']], '焦点在棋盘格时，沿该方向跳到下一个可选格。不选中、不移动棋子。边缘不循环。'],
                ['选择一个格子', [['Enter'], ['Space']], '焦点在尚未选中的格子时，选中该格。准备阶段选择字母格。回合内选择障碍位置或移动目的格。'],
                ['确认已选格子', [['Enter']], '焦点在已选格、确认按钮或页面空白处时，执行当前确认按钮。Space 在棋盘上只选择，不确认。'],
                ['取消预选', [['Esc']], '焦点在棋盘、确认按钮或页面空白处时，清除尚未确认的选择。已经确认的配置、障碍或移动不能撤回。'],
            ]} />
        </section>
        <section aria-label="界面导航">
            <h3>界面导航</h3>
            <KeyBindingsList rows={[
                ['查看排行榜', [['Enter']], '终局时，玩家和观众均可在游戏区域直接打开排行榜，无需先聚焦按钮。'],
                ['打开房间面板', [['O']], '打开房间面板，默认显示成员。'],
                ['切换面板标签', [['←'], ['→'], ['Home'], ['End']], '焦点在标签上时，切换相邻标签或跳到第一个／最后一个标签。'],
                ['关闭面板或菜单', [['Esc']], '先关闭当前面板、菜单或排名，不会同时取消棋盘预选。'],
            ]} />
        </section>
        <KeyBindingsNotes>
            <li>Shift 组合不触发棋盘快捷操作。Shift + Tab 保留向前导航。</li>
            <li>等待别人配置、等待回合、观战或游戏结束时，棋盘快捷操作暂停。O 和面板导航仍可使用。</li>
        </KeyBindingsNotes>
    </div>;
}
