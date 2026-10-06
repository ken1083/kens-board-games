// Marrakech dev scenarios for deterministic UI inspection.
import { BOARD_SIZE, DIRECTIONS, GAME_PHASES, MARRAKECH_COLORS } from '../shared/constants.js';

const colors = MARRAKECH_COLORS.slice(0, 4);
const makeBoard = () => Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));

const makePlayer = (id, name, seatIndex, extra = {}) => {
    const color = MARRAKECH_COLORS[seatIndex];
    return {
        id,
        name,
        color,
        assignedColors: [color],
        dirhams: 30,
        rugCountsRemaining: { [color]: 10 },
        currentRugColor: color,
        rugsRemaining: 11,
        isBankrupt: false,
        ...extra,
    };
};

const placeRug = (board, id, ownerId, color, cells) => {
    const rug = { id, ownerId, color, cells };
    for (const cell of cells) board[cell.r][cell.c] = rug;
};

const baseState = ({
    board = makeBoard(),
    players,
    phase,
    turnIndex = 0,
    assam = { r: 3, c: 3, direction: DIRECTIONS.UP },
    message,
    ...extra
}) => ({
    board,
    players,
    assam,
    phase,
    turnIndex,
    winner: null,
    latestDiceRoll: null,
    diceRollSeq: 0,
    message,
    ...extra,
});

const makePlayerIntelScenario = playerCount => ({
    id: `player-intel-${playerCount}p-bankrupt`,
    label: `Player Intel · ${playerCount}P + bankrupt`,
    description: `Responsive Player Intel with ${playerCount} players and a bankrupt final seat.`,
    seats: Array.from({ length: playerCount }, (_, index) => ({
        name: index === 0 ? 'You' : index === playerCount - 1 ? 'Bankrupt Player' : `Player ${index + 1}`,
    })),
    seed: {
        state: ({ ids }) => {
            const players = Array.from({ length: playerCount }, (_, index) => makePlayer(
                ids[index],
                index === 0 ? 'You' : index === playerCount - 1 ? 'Bankrupt Player' : `Player ${index + 1}`,
                index,
                index === playerCount - 1 ? { dirhams: 0, isBankrupt: true } : { dirhams: 30 - (index * 4) },
            ));

            if (playerCount === 2) {
                players[0] = makePlayer(ids[0], 'You', 0, {
                    assignedColors: MARRAKECH_COLORS.slice(0, 2),
                    rugCountsRemaining: { [MARRAKECH_COLORS[0]]: 6, [MARRAKECH_COLORS[1]]: 4 },
                    currentRugColor: MARRAKECH_COLORS[0],
                    rugsRemaining: 11,
                });
                players[1] = makePlayer(ids[1], 'Bankrupt Player', 1, {
                    color: MARRAKECH_COLORS[2],
                    assignedColors: MARRAKECH_COLORS.slice(2, 4),
                    dirhams: 0,
                    rugCountsRemaining: { [MARRAKECH_COLORS[2]]: 3, [MARRAKECH_COLORS[3]]: 6 },
                    currentRugColor: MARRAKECH_COLORS[3],
                    rugsRemaining: 10,
                    isBankrupt: true,
                });
            }

            return baseState({
                phase: GAME_PHASES.PLACE_RUG,
                players,
                message: 'Player Intel responsive layout inspection.',
            });
        },
    },
});

const makeFinishedBoard = ids => Array.from({ length: BOARD_SIZE }, (_, r) =>
    Array.from({ length: BOARD_SIZE }, (_, c) => {
        const isSingleCell = c === BOARD_SIZE - 1;
        const pairStart = isSingleCell ? c : c - (c % 2);
        const ownerIndex = isSingleCell ? 3 : Math.floor(c / 2);
        const cells = isSingleCell
            ? [{ r, c, pos: 'up' }]
            : [
                { r, c: pairStart, pos: 'left' },
                { r, c: pairStart + 1, pos: 'right' },
            ];

        return {
            id: `finished-rug-${r}-${pairStart}`,
            color: colors[ownerIndex],
            ownerId: ids[ownerIndex],
            cells,
        };
    })
);

const makeFinishedPlayer = (id, name, color, dirhams) => ({
    id,
    name,
    color,
    assignedColors: [color],
    dirhams,
    rugInventory: [],
    rugCountsRemaining: { [color]: 0 },
    currentRugColor: null,
    rugsRemaining: 0,
    isBankrupt: false,
});

export const presets = {};

export const scenarios = [
    {
        id: 'opening',
        label: 'Opening board',
        description: 'A deterministic two-player opening for checking the board, rugs, and turn status.',
        seats: [{ name: 'You' }, { name: 'Mira' }],
        seed: { rngSeed: 42, replay: { settings: {}, actions: [] } },
    },
    {
        id: 'game-over',
        label: 'Game over · final scores',
        description: 'A completed four-player board with the winner banner and final score totals visible.',
        seats: [
            { name: 'Amina (You)' },
            { name: 'Basil' },
            { name: 'Celine' },
            { name: 'Dario' },
        ],
        seed: {
            state: ({ ids }) => ({
                board: makeFinishedBoard(ids),
                players: [
                    makeFinishedPlayer(ids[0], 'Amina (You)', colors[0], 25),
                    makeFinishedPlayer(ids[1], 'Basil', colors[1], 20),
                    makeFinishedPlayer(ids[2], 'Celine', colors[2], 18),
                    makeFinishedPlayer(ids[3], 'Dario', colors[3], 30),
                ],
                assam: { r: 3, c: 3, direction: DIRECTIONS.RIGHT },
                phase: GAME_PHASES.GAME_OVER,
                turnIndex: 0,
                winner: 'Amina (You)',
                finalScores: [
                    { playerId: ids[0], name: 'Amina (You)', color: colors[0], rank: 1, dirhams: 25, rugCells: 14, points: 39, isWinner: true, isBankrupt: false },
                    { playerId: ids[3], name: 'Dario', color: colors[3], rank: 2, dirhams: 30, rugCells: 7, points: 37, isWinner: false, isBankrupt: false },
                    { playerId: ids[1], name: 'Basil', color: colors[1], rank: 3, dirhams: 20, rugCells: 14, points: 34, isWinner: false, isBankrupt: false },
                    { playerId: ids[2], name: 'Celine', color: colors[2], rank: 4, dirhams: 18, rugCells: 14, points: 32, isWinner: false, isBankrupt: false },
                ],
                latestDiceRoll: 3,
                pendingTax: null,
                message: 'Game over.\nAmina (You) wins with 39 points.',
            }),
        },
    },
    ...[2, 3, 4].map(makePlayerIntelScenario),
    {
        id: 'ready-to-roll',
        label: 'Ready to roll',
        description: 'The direction is confirmed; check participant and spectator views before rolling.',
        seats: [{ name: 'You' }, { name: 'Other Player' }],
        seed: { rngSeed: 7, replay: { actions: [
            { seat: 0, type: 'TURN_ASSAM', payload: { direction: DIRECTIONS.UP } },
        ] } },
    },
    {
        id: 'dice-roll-animation',
        label: 'Dice · all-player roll animation',
        description: 'Replay the authoritative roll, then switch viewer seats to verify the same animation for every player.',
        seats: [{ name: 'You' }, { name: 'Other Player' }],
        seed: {
            rngSeed: 7,
            replay: {
                actions: [
                    { seat: 0, type: 'TURN_ASSAM', payload: { direction: DIRECTIONS.UP } },
                    { seat: 0, type: 'ROLL_DICE' },
                ],
            },
        },
    },
    {
        id: 'game-over-winner-bankrupt',
        label: 'Game over · winner + bankrupt player',
        description: 'End-game action panel with a winner, a normal player, and a bankrupt player in Compact Intel.',
        seats: [{ name: 'You · Winner' }, { name: 'Normal Player' }, { name: 'Bankrupt Player' }],
        seed: {
            state: ({ ids }) => {
                const board = makeBoard();
                placeRug(board, 'winner-rug', ids[0], MARRAKECH_COLORS[0], [
                    { r: 2, c: 1, pos: 'left' },
                    { r: 2, c: 2, pos: 'right' },
                ]);
                placeRug(board, 'normal-rug', ids[1], MARRAKECH_COLORS[1], [
                    { r: 4, c: 4, pos: 'left' },
                    { r: 4, c: 5, pos: 'right' },
                ]);
                placeRug(board, 'bankrupt-rug', ids[2], MARRAKECH_COLORS[2], [
                    { r: 6, c: 0, pos: 'left' },
                    { r: 6, c: 1, pos: 'right' },
                ]);

                return baseState({
                    board,
                    phase: GAME_PHASES.GAME_OVER,
                    players: [
                        makePlayer(ids[0], 'You · Winner', 0, { dirhams: 54, rugsRemaining: 0, rugCountsRemaining: { [MARRAKECH_COLORS[0]]: 0 }, currentRugColor: null }),
                        makePlayer(ids[1], 'Normal Player', 1, { dirhams: 21, rugsRemaining: 0, rugCountsRemaining: { [MARRAKECH_COLORS[1]]: 0 }, currentRugColor: null }),
                        makePlayer(ids[2], 'Bankrupt Player', 2, { dirhams: 0, isBankrupt: true, rugsRemaining: 4 }),
                    ],
                    message: '🏆 You · Winner wins!\nFinal scores: Winner 56 · Normal Player 23',
                    winner: 'You · Winner',
                    finalScores: [
                        { playerId: ids[0], name: 'You · Winner', color: MARRAKECH_COLORS[0], rank: 1, dirhams: 54, rugCells: 2, points: 56, isWinner: true, isBankrupt: false },
                        { playerId: ids[1], name: 'Normal Player', color: MARRAKECH_COLORS[1], rank: 2, dirhams: 21, rugCells: 2, points: 23, isWinner: false, isBankrupt: false },
                        { playerId: ids[2], name: 'Bankrupt Player', color: MARRAKECH_COLORS[2], rank: null, dirhams: 0, rugCells: 2, points: 0, isWinner: false, isBankrupt: true },
                    ],
                });
            },
        },
    },
    {
        id: 'mid-game-bankrupt',
        label: 'Mid-game · bankrupt player',
        description: 'An active rug-placement turn while one opponent is already bankrupt.',
        seats: [{ name: 'You' }, { name: 'Normal Player' }, { name: 'Bankrupt Player' }],
        seed: {
            state: ({ ids }) => {
                const board = makeBoard();
                placeRug(board, 'normal-rug', ids[1], MARRAKECH_COLORS[1], [
                    { r: 1, c: 1, pos: 'left' },
                    { r: 1, c: 2, pos: 'right' },
                ]);
                placeRug(board, 'you-rug', ids[0], MARRAKECH_COLORS[0], [
                    { r: 5, c: 4, pos: 'up' },
                    { r: 6, c: 4, pos: 'down' },
                ]);

                return baseState({
                    board,
                    phase: GAME_PHASES.PLACE_RUG,
                    players: [
                        makePlayer(ids[0], 'You', 0, { dirhams: 24, rugsRemaining: 8, rugCountsRemaining: { [MARRAKECH_COLORS[0]]: 7 } }),
                        makePlayer(ids[1], 'Normal Player', 1, { dirhams: 36, rugsRemaining: 7, rugCountsRemaining: { [MARRAKECH_COLORS[1]]: 6 } }),
                        makePlayer(ids[2], 'Bankrupt Player', 2, { dirhams: 0, isBankrupt: true, rugsRemaining: 5 }),
                    ],
                    message: 'Your turn: choose two adjacent cells for a rug.',
                });
            },
        },
    },
    {
        id: 'payment-phase',
        label: 'Payment phase · pay button',
        description: 'The active player has landed on an opponent rug and must confirm tax payment.',
        seats: [{ name: 'You' }, { name: 'Normal Player' }],
        seed: {
            state: ({ ids }) => {
                const board = makeBoard();
                placeRug(board, 'tax-rug', ids[1], MARRAKECH_COLORS[1], [
                    { r: 2, c: 2, pos: 'left' },
                    { r: 2, c: 3, pos: 'right' },
                ]);

                return baseState({
                    board,
                    phase: GAME_PHASES.PAY_TAX,
                    assam: { r: 2, c: 2, direction: DIRECTIONS.RIGHT },
                    players: [
                        makePlayer(ids[0], 'You', 0, { dirhams: 6, rugsRemaining: 8, rugCountsRemaining: { [MARRAKECH_COLORS[0]]: 7 } }),
                        makePlayer(ids[1], 'Normal Player', 1, { dirhams: 38, rugsRemaining: 8, rugCountsRemaining: { [MARRAKECH_COLORS[1]]: 7 } }),
                    ],
                    latestDiceRoll: 3,
                    pendingTax: { amount: 4, receiverId: ids[1] },
                    message: "You landed on Normal Player's rug.\nPay 4 Dirhams.",
                });
            },
        },
    },
];
