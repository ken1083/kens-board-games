import { BOARD_SIZE, DIRECTIONS } from './constants.js';
import { MARRAKECH_ERROR_CODES as E } from './feedback.js';

/**
 * 判断两个方向是否完全相反 (180度转弯)
 * DIRECTIONS.UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3
 */
export function isOppositeDirection(dir1, dir2) {
    return Math.abs(dir1 - dir2) === 2;
}

/**
 * 检查阿萨姆转向是否合法
 */
export function isValidAssamTurn(currentDir, newDir) {
    // 只能在这个四个常量里取值
    if (!Object.values(DIRECTIONS).includes(newDir)) return false;
    // 不能 180 度翻转
    return !isOppositeDirection(currentDir, newDir);
}

/**
 * 检查坐标是否出界
 */
export function isOutOfBounds(r, c) {
    return r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE;
}

/**
 * 检查两个坐标是否相邻 (曼哈顿距离为1)
 */
export function isAdjacent(r1, c1, r2, c2) {
    return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
}

/**
 * 检查地毯铺设是否合法
 * 1. 两个格子都在棋盘内且相邻
 * 2. 必须贴着阿萨姆
 * 3. 两个格子不能压在阿萨姆脚下
 * 4. 不能完全覆盖另一张完整的地毯 (判断 rugIndex 是否完全重叠)
 */
export function isValidRugPlacement(board, assamCoords, rugC1, rugC2) {
    const { r: r1, c: c1 } = rugC1;
    const { r: r2, c: c2 } = rugC2;

    // 1. 出界检查
    if (isOutOfBounds(r1, c1) || isOutOfBounds(r2, c2)) return { valid: false, error: '地毯出界了', code: E.rugOutOfBounds };

    // 2. 自身必须是一个 1x2，相连
    if (!isAdjacent(r1, c1, r2, c2)) return { valid: false, error: '地毯的两半必须相邻', code: E.rugNotAdjacent };

    // 3. 不能压在阿萨姆脚下
    if ((r1 === assamCoords.r && c1 === assamCoords.c) || (r2 === assamCoords.r && c2 === assamCoords.c)) {
        return { valid: false, error: '地毯不能放在阿萨姆当前站立的格子上', code: E.rugOnAssam };
    }

    // 4. 必须有一半和阿萨姆相邻
    const isC1AdjacentToAssam = isAdjacent(r1, c1, assamCoords.r, assamCoords.c);
    const isC2AdjacentToAssam = isAdjacent(r2, c2, assamCoords.r, assamCoords.c);
    if (!isC1AdjacentToAssam && !isC2AdjacentToAssam) {
        return { valid: false, error: '必须至少有一半紧挨着阿萨姆', code: E.rugNotNearAssam };
    }

    // 5. 检查是否完全覆盖了一整张别人的（或自己的）地毯
    // 不能让铺设的地毯的两边对应底下的地毯是相同的 ID 且不是 null
    const baseCell1 = board[r1][c1];
    const baseCell2 = board[r2][c2];

    if (baseCell1 !== null && baseCell2 !== null) {
        // 如果底下的两块属于同一张旧地毯（拥有相同的 rugIndex 唯一标识符）
        if (baseCell1.id === baseCell2.id) {
            return { valid: false, error: '禁止完全覆盖一整张已有的地毯', code: E.rugFullyCovers };
        }
    }

    return { valid: true };
}
