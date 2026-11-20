/**
 * games/treasure-hunt/Cell.jsx - 单个棋盘格子组件
 * 
 * 职责：
 * 1. 渲染一个棋盘格子（9×9棋盘中的1/81）
 * 2. 根据格子内容显示不同的样式：
 *    - 字母格（A-H）：宝藏位置
 *    - X：永久障碍（地图固定）
 *    - x：临时障碍（玩家放置）
 *    - 玩家棋子：显示玩家颜色的圆圈
 * 3. 处理格子点击事件
 * 4. 显示静态棋子中心高光
 * 
 * Props说明（来自父组件Board.jsx）：
 * - r, c：格子的行列坐标（1-9）
 * - value：格子的内容（字母、X/x或空字符串）
 * - gameState：整个游戏状态对象
 * - isSetupPhase：是否在战前准备阶段
 * - isMyTurn：是否是我的回合
 * - isGameOver：游戏是否已结束
 * - onClick：格子点击回调函数
 * 
 * React概念：
 * - Props透传：从Board.jsx接收所有必要的信息
 * - 条件渲染：根据value和gameState显示不同内容
 * - 动态类名：cn()合并多个条件类名
 * - 内联样式：style={{ backgroundColor }}动态设置背景色
 */

import { cn } from '@utils/utils';
import { formatRoomNames } from '../../../platform/web/src/i18n/roomCopy.js';
import { THEME } from './theme';

export function isCellSelectable({ r, c, value, gameState, isSetupPhase, isMyTurn, isGameOver }) {
    if (isGameOver || r === 0 || c === 0 || r === 10 || c === 10) return false;
    if (isSetupPhase) return value.length === 1 && value !== 'X' && value !== 'x' && value !== '';
    if (!isMyTurn) return false;

    const occupied = gameState.players.some(
        player => player.currentPos?.r === r && player.currentPos?.c === c,
    );
    if (gameState.phase === 'PLACE_X') return value === '' && !occupied;
    if (gameState.phase !== 'MOVE') return false;

    const current = gameState.players[gameState.turnIndex]?.currentPos;
    if (!current || value === 'X' || value === 'x') return false;
    const dr = Math.abs(r - current.r);
    const dc = Math.abs(c - current.c);
    return dr <= 1 && dc <= 1 && (dr !== 0 || dc !== 0);
}

export default function Cell({
    t,
    locale,
    // 坐标
    r,
    c,

    // 格子内容：单个字符（字母、X、x或空字符串）
    value,

    // 完整游戏状态对象
    gameState,

    // 阶段和玩家状态标志
    isSetupPhase,
    isMyTurn,
    isGameOver,
    canSelect = true,

    // 预选坐标（本玩家的选中格子）
    myTempSelection,

    // 点击回调
    onClick,

    // 允许该格子显示为目标的拥有者ID
    visibleTargetId,
    setupTargetPos,
    setupTargetColor,
    setupTargetName,
}) {
    // ═══════════════════════════════════════════════════════════════════════════════
    // 根据格子content确定样式和显示内容
    // ═══════════════════════════════════════════════════════════════════════════════

    const isLabel = (r === 0 || c === 0 || r === 10 || c === 10);

    let content = '';          // 格子内显示的文本（如字母A）
    let cellStyle = THEME.cell;  // 格子的CSS类名
    let obstacleLabel;

    if (isLabel) {
        // 坐标轴标签区 (Row 0 or Col 0)
        if ((r === 0 && c === 0) || r === 10 || c === 10) {
            // 四个角落：保持空白
            return <div className="aspect-square w-full" />;
        }

        // 渲染 1-9 的数字标签（从对面拉过来，两边一致）
        content = (r === 0 || r === 10) ? c : r;
        const labelColor = (r === 0 || r === 10) ? "text-amber-900" : "text-emerald-900";

        return (
            <div className={cn(
                "th-label aspect-square w-full flex items-center justify-center font-black cursor-default leading-none",
                labelColor
            )}>
                <span>{content}</span>
            </div>
        );
    }

    const interactive = canSelect && isCellSelectable({ r, c, value, gameState, isSetupPhase, isMyTurn, isGameOver });

    /**
     * 条件判断：根据value确定格子样式
     * value是一个字符串：
     *   - 单个字母（A-H）：宝藏位置，显示字母，用treasure样式
     *   - 'X'：永久障碍，用perm样式
     *   - 'x'：临时障碍（玩家放置），用obst样式
     *   - ''：空格子，用普通cell样式
     */
    if (value.length === 1 && value !== 'X' && value !== 'x') {
        // 字母格：显示字母内容，用宝藏样式渲染
        content = value;
        cellStyle = cn(THEME.cell, THEME.treasure);
    } else if (value === 'X') {
        // 永久障碍
        cellStyle = THEME.perm;
        obstacleLabel = t('cell.permanentObstacle');
    } else if (value === 'x') {
        // 临时障碍
        cellStyle = THEME.obst;
        obstacleLabel = t('cell.placedObstacle');
    }

    // ═══════════════════════════════════════════════════════════════════════════════
    // 检测格子上是否有玩家棋子
    // ═══════════════════════════════════════════════════════════════════════════════

    /**
     * filter()：获取所有位于此格子的玩家
     */
    const occupants = !isSetupPhase
        ? gameState.players.filter(p => p.currentPos && p.currentPos.r === r && p.currentPos.c === c)
        : [];

    // ═══════════════════════════════════════════════════════════════════════════════
    // 检测这个格子是否是某个玩家的目标（宝藏位置）
    // ═══════════════════════════════════════════════════════════════════════════════

    // Collect ALL treasures pointing to this cell that are visible to current player
    // visibleTargetId是我配置的下一个玩家的ID，只有该玩家的藏宝点才对我可见
    const visibleTreasures = !isSetupPhase && gameState.phase && visibleTargetId
        ? gameState.players.filter(p => p.targetPos && p.targetPos.r === r && p.targetPos.c === c && p.id === visibleTargetId)
        : [];

    // Check if this cell is currently the one pre-selected by the player
    const isTempSelected = myTempSelection && myTempSelection.r === r && myTempSelection.c === c;
    const isSetupTarget = setupTargetPos && setupTargetPos.r === r && setupTargetPos.c === c;
    const confirmedTreasureLabel = isSetupTarget && setupTargetName ? t('cell.confirmedTreasure', { name: setupTargetName }) : null;

    // 检测是否为最新放置的障碍
    const isLatestBlock = gameState.latestBlock
        && gameState.latestBlock.r === r
        && gameState.latestBlock.c === c;

    // 检测是否为最新移动到的格子
    const isLatestMove = gameState.latestMove
        && gameState.latestMove.r === r
        && gameState.latestMove.c === c;

    // 获取最新高亮的玩家颜色（用于inline style）
    const latestHighlightColor = isLatestBlock ? gameState.latestBlock.color
        : isLatestMove ? gameState.latestMove.color
            : null;

    const accessibleName = [
        t('cell.coordinate', { row: r, column: c }),
        content ? t('cell.letter', { letter: content }) : null,
        obstacleLabel,
        occupants.length ? t('cell.occupants', { names: formatRoomNames(occupants.map(player => player.name), locale) }) : null,
        ...visibleTreasures.map(player => t('cell.treasure', { name: player.name })),
        confirmedTreasureLabel,
        isTempSelected ? t('cell.selected') : null,
    ].filter(Boolean).join(t('cell.separator'));

    // ═══════════════════════════════════════════════════════════════════════════════
    // JSX渲染
    // ═══════════════════════════════════════════════════════════════════════════════

    return (
        <button
            type="button"
            data-treasure-cell=""
            data-r={r}
            data-c={c}
            disabled={!interactive}
            onClick={interactive ? () => onClick(r, c) : undefined}
            aria-label={accessibleName}
            aria-pressed={interactive ? Boolean(isTempSelected) : undefined}
            // cn()函数合并多个类名，处理冲突
            className={
                cn(
                    "th-cell aspect-square w-full rounded-md flex items-center justify-center font-bold relative box-border overflow-hidden leading-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#705020] focus-visible:ring-offset-1 disabled:cursor-default",
                    cellStyle,  // 基础样式（THEME.cell/THEME.perm/THEME.obst）
                    interactive && !isTempSelected ? THEME.activeCell : "",  // Selected cells keep their selection treatment while hovered
                    (isLatestBlock || isLatestMove) ? "border-[2px] sm:border-[3px]" : "",
                    isTempSelected ? (isSetupPhase
                        ? "border-[3px] sm:border-4 border-[#5D4037]"
                        : "border-[2px] sm:border-4 border-[#5D4037]") : "",
                )
            }
            style={latestHighlightColor && !isTempSelected ? {
                borderColor: latestHighlightColor,
                boxShadow: `0 0 10px ${latestHighlightColor}66`
            } : undefined}
        >
            {/* 背景内容：字母（A-H） */}
            {/* 如果格子里有字母内容且没有玩家棋子，则显示字母 */}
            {content && occupants.length === 0 && <span>{content}</span>}

            {/* 宝藏标记（多个彩色点，防止重叠） */}
            {
                (visibleTreasures.length > 0 || isSetupTarget) && (
                    <div
                        className="absolute top-0.5 right-0.5 w-1.5 h-1.5 sm:top-1 sm:right-1 sm:w-2.5 sm:h-2.5 z-10 rounded-full border-[1.5px] sm:border-2 border-white shadow-[0_0_8px_rgba(0,0,0,0.5)]"
                        style={{ backgroundColor: visibleTreasures[0]?.color || setupTargetColor }}
                        title={visibleTreasures[0] ? t('cell.treasure', { name: visibleTreasures[0].name }) : confirmedTreasureLabel ?? t('cell.previewTreasure')}
                    ></div>
                )
            }

            {/* 玩家棋子（如果此格子有玩家） */}
            {
                occupants.length > 0 && (
                    <div className="absolute inset-[8px] sm:inset-[10px] rounded-full overflow-hidden flex shadow-md ring-2 ring-white/10">
                        {occupants.map(occ => (
                            <div
                                key={occ.id}
                                className="flex-1 h-full flex justify-center items-center relative"
                                style={{ backgroundColor: occ.color }}
                                title={occ.name}
                            >
                            </div>
                        ))}
                    </div>
                )
            }
        </button>
    );
}
