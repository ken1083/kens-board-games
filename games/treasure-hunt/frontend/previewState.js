/**
 * Treasure Hunt — UI Preview scenarios
 *
 * Auto-discovered by `platform/web/src/lib/previewRegistry.js`.
 * The viewer's playerId is bound to seat A (P1) or B (P2) by the panel toggle.
 */

const SIZE = 11;
const PERMANENT_X = [
    { r: 1, c: 4 }, { r: 1, c: 6 }, { r: 3, c: 3 }, { r: 3, c: 7 },
    { r: 4, c: 1 }, { r: 4, c: 9 }, { r: 6, c: 1 }, { r: 6, c: 9 },
    { r: 7, c: 3 }, { r: 7, c: 7 }, { r: 9, c: 4 }, { r: 9, c: 6 },
];
const LETTERS = [
    { r: 1, c: 1, n: 'A' }, { r: 1, c: 5, n: 'B' }, { r: 1, c: 9, n: 'C' },
    { r: 5, c: 1, n: 'D' }, { r: 5, c: 9, n: 'E' },
    { r: 9, c: 1, n: 'F' }, { r: 9, c: 5, n: 'G' }, { r: 9, c: 9, n: 'H' },
];

function makeBaseBoard() {
    const board = Array(SIZE).fill(null).map(() => Array(SIZE).fill(''));
    for (let i = 1; i <= 9; i++) {
        board[0][i] = i.toString();
        board[SIZE - 1][i] = i.toString();
        board[i][0] = i.toString();
        board[i][SIZE - 1] = i.toString();
    }
    PERMANENT_X.forEach(p => { board[p.r][p.c] = 'X'; });
    LETTERS.forEach(p => { board[p.r][p.c] = p.n; });
    return board;
}

function placeBlocks(board, positions) {
    positions.forEach(({ r, c }) => { board[r][c] = 'x'; });
    return board;
}

export function getPreviewScenarios({ A, B }) {
    return [
        midGamePlaceX({ A, B }),
        midGameMove({ A, B }),
        winnerScenario({ A, B }),
    ];
}

// ─── Scenario 1: mid-game PLACE_X phase, A's turn ────────────────────────────
function midGamePlaceX({ A, B }) {
    const board = placeBlocks(makeBaseBoard(), [
        { r: 2, c: 4 }, { r: 3, c: 5 }, { r: 4, c: 6 },
        { r: 5, c: 4 }, { r: 6, c: 5 }, { r: 7, c: 4 },
        { r: 8, c: 6 },
    ]);

    return {
        id: 'mid-place-x',
        label: '中局 · 放障碍 (A 回合)',
        description: '两名玩家已配置完毕，7 个障碍已放置，A 正在选择新障碍位置',
        seats: { A: '红方 (起点 D → 目标 C)', B: '蓝方 (起点 B → 目标 F)' },
        gameState: {
            board,
            phase: 'PLACE_X',
            turnIndex: 0,
            players: [
                {
                    id: A, name: '红方 You', color: '#dc2626',
                    startPos: { r: 5, c: 1 }, startName: 'D',
                    currentPos: { r: 5, c: 3 },
                    targetPos: { r: 1, c: 9 }, targetName: 'C',
                    configuredBy: '蓝方 Opp',
                },
                {
                    id: B, name: '蓝方 Opp', color: '#2563eb',
                    startPos: { r: 1, c: 5 }, startName: 'B',
                    currentPos: { r: 3, c: 4 },
                    targetPos: { r: 9, c: 1 }, targetName: 'F',
                    configuredBy: '红方 You',
                },
            ],
            playerConfigCount: { [A]: 2, [B]: 2 },
            setupTempSelection: {},
            latestBlock: { r: 7, c: 4, color: '#2563eb' },
            winner: null,
            message: '请红方 You 在空白格放置一个路障 X',
        },
        room: makeRoom(A, B),
    };
}

// ─── Scenario 2: mid-game MOVE phase, A just placed an X ────────────────────
function midGameMove({ A, B }) {
    const board = placeBlocks(makeBaseBoard(), [
        { r: 2, c: 4 }, { r: 3, c: 5 }, { r: 4, c: 6 },
        { r: 5, c: 4 }, { r: 6, c: 5 }, { r: 7, c: 4 },
        { r: 8, c: 6 }, { r: 4, c: 5 },  // last one placed by A this turn
    ]);

    return {
        id: 'mid-move',
        label: '中局 · 移动 (A 回合)',
        description: '红方刚放置了 (4,5) 障碍，现在准备移动一格',
        seats: { A: '红方 (起点 D → 目标 C)', B: '蓝方 (起点 B → 目标 F)' },
        gameState: {
            board,
            phase: 'MOVE',
            turnIndex: 0,
            players: [
                {
                    id: A, name: '红方 You', color: '#dc2626',
                    startPos: { r: 5, c: 1 }, startName: 'D',
                    currentPos: { r: 5, c: 3 },
                    targetPos: { r: 1, c: 9 }, targetName: 'C',
                    configuredBy: '蓝方 Opp',
                },
                {
                    id: B, name: '蓝方 Opp', color: '#2563eb',
                    startPos: { r: 1, c: 5 }, startName: 'B',
                    currentPos: { r: 3, c: 4 },
                    targetPos: { r: 9, c: 1 }, targetName: 'F',
                    configuredBy: '红方 You',
                },
            ],
            playerConfigCount: { [A]: 2, [B]: 2 },
            setupTempSelection: {},
            latestBlock: { r: 4, c: 5, color: '#dc2626' },
            winner: null,
            message: '红方 You 放置了障碍 (4,5)，请前进一格',
        },
        room: makeRoom(A, B),
    };
}

// ─── Scenario 3: endgame, A wins ─────────────────────────────────────────────
function winnerScenario({ A, B }) {
    const board = placeBlocks(makeBaseBoard(), [
        { r: 2, c: 4 }, { r: 3, c: 5 }, { r: 4, c: 6 },
        { r: 5, c: 4 }, { r: 6, c: 5 }, { r: 7, c: 4 },
        { r: 8, c: 6 }, { r: 4, c: 5 }, { r: 2, c: 8 },
        { r: 1, c: 8 }, { r: 2, c: 9 },
    ]);

    return {
        id: 'endgame-winner',
        label: 'Endgame · 红方 wins',
        description: '红方抵达目标 C — 胜利 banner 弹出',
        seats: { A: '红方 (胜)', B: '蓝方' },
        gameState: {
            board,
            phase: 'MOVE',
            turnIndex: 0,
            players: [
                {
                    id: A, name: '红方 You', color: '#dc2626',
                    startPos: { r: 5, c: 1 }, startName: 'D',
                    currentPos: { r: 1, c: 9 },     // reached target!
                    targetPos: { r: 1, c: 9 }, targetName: 'C',
                    configuredBy: '蓝方 Opp',
                },
                {
                    id: B, name: '蓝方 Opp', color: '#2563eb',
                    startPos: { r: 1, c: 5 }, startName: 'B',
                    currentPos: { r: 6, c: 3 },
                    targetPos: { r: 9, c: 1 }, targetName: 'F',
                    configuredBy: '红方 You',
                },
            ],
            playerConfigCount: { [A]: 2, [B]: 2 },
            setupTempSelection: {},
            latestBlock: { r: 2, c: 9, color: '#dc2626' },
            winner: '红方 You',
            message: '红方 You 抵达 C，赢得了海贼王！',
        },
        room: makeRoom(A, B),
    };
}

function makeRoom(A, B) {
    return {
        id: 'PREVIEW',
        hostId: A,
        gameId: 'treasure_hunt',
        status: 'playing',
        settings: {},
        players: [
            { playerId: A, name: '红方 You', seated: true },
            { playerId: B, name: '蓝方 Opp', seated: true },
        ],
    };
}
