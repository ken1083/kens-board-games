// Marrakech dev scenarios for deterministic UI inspection.
import { DIRECTIONS, GAME_PHASES, MARRAKECH_COLORS } from '../shared/constants.js';

const makeBoard = () => Array.from({ length: 7 }, () => Array(7).fill(null));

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

const baseState = ({ board = makeBoard(), players, phase, turnIndex = 0, assam = { r: 3, c: 3, direction: DIRECTIONS.UP }, message, ...extra }) => ({
    board,
    players,
    assam,
    phase,
    turnIndex,
    winner: null,
    latestDiceRoll: null,
    message,
    ...extra,
});

export const presets = {};

export const scenarios = [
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
