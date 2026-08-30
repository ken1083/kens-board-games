import { BOARD_SIZE, DIRECTIONS, GAME_PHASES, MARRAKECH_COLORS } from '../shared/constants.js';

export const presets = {};

const colors = MARRAKECH_COLORS.slice(0, 4);

function buildBoard(ids) {
    return Array.from({ length: BOARD_SIZE }, (_, r) =>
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
}

const player = (id, name, color, dirhams) => ({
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
                board: buildBoard(ids),
                players: [
                    player(ids[0], 'Amina (You)', colors[0], 25),
                    player(ids[1], 'Basil', colors[1], 20),
                    player(ids[2], 'Celine', colors[2], 18),
                    player(ids[3], 'Dario', colors[3], 30),
                ],
                assam: { r: 3, c: 3, direction: DIRECTIONS.RIGHT },
                phase: GAME_PHASES.GAME_OVER,
                turnIndex: 0,
                winner: 'Amina (You)',
                latestDiceRoll: 3,
                pendingTax: null,
                message: 'Game over.\nAmina (You) wins with 39 points.',
            }),
        },
    },
];
