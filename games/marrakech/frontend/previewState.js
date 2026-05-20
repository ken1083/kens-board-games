/**
 * Marrakech — UI Preview scenarios
 *
 * Auto-discovered by `platform/web/src/lib/previewRegistry.js`.
 * 2-player mode: each player owns 2 of the 4 colors.
 *   A → red (#ff3b30) + blue (#007aff)
 *   B → purple (#8d30ff) + green (#34c759)
 */

const SIZE = 7;
const DIRECTIONS = { UP: 0, RIGHT: 1, DOWN: 2, LEFT: 3 };

const A_COLORS = ['#ff3b30', '#007aff'];
const B_COLORS = ['#8d30ff', '#34c759'];

function emptyBoard() {
    return Array(SIZE).fill(null).map(() => Array(SIZE).fill(null));
}

let nextRugId = 1;
function makeRug(color, ownerId, c1, c2) {
    // c1, c2 are {r, c}. Compute orientation from them.
    let pos1, pos2;
    if (c1.r === c2.r) {
        // horizontal
        if (c1.c < c2.c) { pos1 = 'left'; pos2 = 'right'; }
        else { pos1 = 'right'; pos2 = 'left'; }
    } else {
        if (c1.r < c2.r) { pos1 = 'up'; pos2 = 'down'; }
        else { pos1 = 'down'; pos2 = 'up'; }
    }
    return {
        id: `rug-${nextRugId++}`,
        color,
        ownerId,
        cells: [
            { r: c1.r, c: c1.c, pos: pos1 },
            { r: c2.r, c: c2.c, pos: pos2 },
        ],
    };
}

function placeRug(board, rug) {
    rug.cells.forEach(({ r, c }) => { board[r][c] = rug; });
}

function buildMidBoard(A, B) {
    // Reset rug-id counter for deterministic preview rendering.
    nextRugId = 1;
    const board = emptyBoard();
    // A's rugs (red + blue)
    placeRug(board, makeRug('#ff3b30', A, { r: 1, c: 1 }, { r: 1, c: 2 }));
    placeRug(board, makeRug('#007aff', A, { r: 2, c: 3 }, { r: 3, c: 3 }));
    placeRug(board, makeRug('#ff3b30', A, { r: 4, c: 1 }, { r: 4, c: 2 }));
    placeRug(board, makeRug('#007aff', A, { r: 5, c: 5 }, { r: 5, c: 6 }));

    // B's rugs (purple + green)
    placeRug(board, makeRug('#8d30ff', B, { r: 1, c: 4 }, { r: 1, c: 5 }));
    placeRug(board, makeRug('#34c759', B, { r: 3, c: 5 }, { r: 4, c: 5 }));
    placeRug(board, makeRug('#8d30ff', B, { r: 5, c: 2 }, { r: 5, c: 3 }));
    placeRug(board, makeRug('#34c759', B, { r: 2, c: 0 }, { r: 3, c: 0 }));

    return board;
}

export function getPreviewScenarios({ A, B }) {
    return [
        midGameTurnAssam({ A, B }),
        midGamePayTax({ A, B }),
        endGameWinner({ A, B }),
    ];
}

// ─── Scenario 1: A 's turn, choosing Assam direction ─────────────────────────
function midGameTurnAssam({ A, B }) {
    return {
        id: 'mid-turn-assam',
        label: '中局 · 选阿萨姆方向 (A)',
        description: '8 张地毯铺设、阿萨姆在 (3,3)、A 正在选择转向',
        seats: { A: '红蓝方 (P1)', B: '紫绿方 (P2)' },
        gameState: {
            board: buildMidBoard(A, B),
            assam: { r: 3, c: 3, direction: DIRECTIONS.UP },
            phase: 'MOVE_ASSAM_TURN',
            turnIndex: 0,
            winner: null,
            latestDiceRoll: null,
            message: '请红蓝方 You 选择阿萨姆的转向',
            players: [
                makePlayer(A, '红蓝方 You', A_COLORS, 22, 8),
                makePlayer(B, '紫绿方 Opp', B_COLORS, 18, 8),
            ],
        },
        room: makeRoom(A, B),
    };
}

// ─── Scenario 2: Pay tax — Assam stopped on opp's rug ────────────────────────
function midGamePayTax({ A, B }) {
    const board = buildMidBoard(A, B);
    // Move Assam onto a B-owned rug (e.g. (3,5) green)
    return {
        id: 'mid-pay-tax',
        label: '中局 · 付过路费 (A)',
        description: '阿萨姆停在了对方 (绿色) 地毯上 — 红蓝方需要付 1 元过路费',
        seats: { A: '红蓝方 (P1)', B: '紫绿方 (P2)' },
        gameState: {
            board,
            assam: { r: 3, c: 5, direction: DIRECTIONS.DOWN },
            phase: 'PAY_TAX',
            turnIndex: 0,
            winner: null,
            latestDiceRoll: 2,
            message: '阿萨姆停在了对方地毯上，请支付 1 元过路费',
            players: [
                makePlayer(A, '红蓝方 You', A_COLORS, 22, 8),
                makePlayer(B, '紫绿方 Opp', B_COLORS, 19, 8),
            ],
        },
        room: makeRoom(A, B),
    };
}

// ─── Scenario 3: Endgame — A wins on points ──────────────────────────────────
function endGameWinner({ A, B }) {
    return {
        id: 'endgame-winner',
        label: 'Endgame · 红蓝方 wins',
        description: '所有地毯铺完，红蓝方点数 + 现金占优',
        seats: { A: '红蓝方 (胜)', B: '紫绿方' },
        gameState: {
            board: buildMidBoard(A, B),
            assam: { r: 3, c: 3, direction: DIRECTIONS.UP },
            phase: 'GAME_OVER',
            turnIndex: 0,
            winner: '红蓝方 You',
            latestDiceRoll: null,
            message: '🏆 红蓝方 You 赢得了集市！',
            players: [
                makePlayer(A, '红蓝方 You', A_COLORS, 45, 0),
                makePlayer(B, '紫绿方 Opp', B_COLORS, 32, 0),
            ],
        },
        room: makeRoom(A, B),
    };
}

function makePlayer(id, name, colors, dirhams, rugsRemaining) {
    const rugCountsRemaining = {};
    colors.forEach(c => { rugCountsRemaining[c] = Math.floor(rugsRemaining / colors.length); });
    return {
        id,
        name,
        color: colors[0],
        assignedColors: colors,
        dirhams,
        rugInventory: [],          // private — empty in preview
        rugCountsRemaining,
        currentRugColor: colors[0],
        rugsRemaining,
        isBankrupt: false,
    };
}

function makeRoom(A, B) {
    return {
        id: 'PREVIEW',
        hostId: A,
        gameId: 'marrakech',
        status: 'playing',
        settings: {},
        players: [
            { playerId: A, name: '红蓝方 You', seated: true },
            { playerId: B, name: '紫绿方 Opp', seated: true },
        ],
    };
}
