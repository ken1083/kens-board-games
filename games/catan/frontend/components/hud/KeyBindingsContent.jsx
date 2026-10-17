import { KeyBindingsList, KeyBindingsNotes } from '../../../../../platform/web/src/components/game/KeyBindingsList.jsx';

const groups = [
    {
        title: '回合操作', rows: [
            ['掷骰', [['R']], '投掷骰子。'],
            ['结束回合', [['E']], '结束当前回合。'],
            ['道路', [['1']], '开启道路放置，再按一次取消。'],
            ['村庄', [['2']], '开启村庄放置，再按一次取消。'],
            ['城市', [['3']], '开启城市升级，再按一次取消。'],
            ['购买发展卡', [['D']], '支付 1 {{sheep}} + 1 {{wheat}} + 1 {{ore}} 购买一张发展卡。'],
            ['使用发展卡', [['Enter'], ['Space']], '先用 Tab 聚焦可用的发展卡，再使用。'],
            ['打开交易', [['T']], '打开交易面板。收到交易方案时也可打开回应。'],
        ]
    },
    {
        title: '面板操作', rows: [
            ['查看战绩', [['Enter']], '终局时，玩家和观众均可在游戏区域直接按 Enter 打开战绩面板，无需先聚焦按钮。'],
            ['打开房间面板', [['O']], '游戏区域按 O 打开房间面板，默认显示成员。'],
            ['下一个控件', [['Tab']], '按顺序移动焦点，弹窗内循环。部分灰色按钮仍可聚焦，查看不可用原因。'],
            ['上一个控件', [['Shift', 'Tab']], '按相反顺序移动焦点，弹窗内循环。'],
            ['操作聚焦按钮', [['Enter'], ['Space']], '与点击相同。标题、名字或表格不会提交。'],
            ['关闭当前弹窗', [['Esc']], '只关闭最上层。等待服务器确认时不可关闭。'],
            ['查看隐藏内容', [['←'], ['→']], '聚焦可滚动的姓名或表格后使用。'],
        ]
    },
];
const closeRules = [
    ['弃牌 · 偷牌 · 金矿', '暂时隐藏，任务仍保留。从回合区重新打开。'],
    ['丰收 · 垄断', '取消本次选择。未提交时不消耗卡牌。'],
    ['交易', '保留已发送方案和回应，清空未发送选择。从交易按钮重新打开。'],
    ['终局', '隐藏统计，保留结果。从「战绩」重新打开。'],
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
            <li>建造与买卡快捷键遵守按钮的资源、库存及阶段限制。开局摆放与免费修路也需确认。</li>
            <li>任何玩家仍待领取金矿时，其他游戏动作暂停。WAITING 不能跳过等待。</li>
        </KeyBindingsNotes>
        <section aria-label="地图操作">
            <h3>地图操作</h3>
            <ul className="game-keybindings-notes">
                <li>地图键盘：Tab 进入地图，方向键移动焦点，Space 预选或取消，Enter 确认。</li>
                <li>摆放与建造：点击合法位置预选，再点「确认放置」。Esc 清除预选，保留建造模式。</li>
                <li>移动强盗：用地图键盘或拖动预选，再确认放置。取消不会跳过强盗阶段。</li>
                <li>地图触屏：单指拖动地图，双指缩放或平移。</li>
                <li>地图外滚动页面，强盗手柄用单指拖动。</li>
                <li>鼠标拖动平移，滚轮缩放，双击地图复位。</li>
            </ul>
        </section>
    </div>;
}
