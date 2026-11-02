const seats = [{ name: 'You' }, { name: 'Mira' }, { name: 'Theo' }];
const playerCount = { min: 2, max: 3, default: 2 };
const configure = (seat, target, start) => [
    { seat, type: 'SETUP_TARGET', payload: target },
    { seat, type: 'CONFIRM_SETUP_SELECTION' },
    { seat, type: 'SETUP_START', payload: start },
    { seat, type: 'CONFIRM_SETUP_SELECTION' },
];
const setup = [
    ...configure(0, { r: 9, c: 9 }, { r: 9, c: 5 }),
    ...configure(1, { r: 1, c: 1 }, { r: 1, c: 5 }),
];
const setupForRoster = ({ seats }) => [
    ...setup,
    ...(seats.length === 3 ? configure(2, { r: 1, c: 9 }, { r: 5, c: 9 }) : []),
];
const turns = [
    [0, { r: 5, c: 5 }, { r: 2, c: 4 }],
    [1, { r: 5, c: 4 }, { r: 8, c: 5 }],
    [0, { r: 5, c: 6 }, { r: 1, c: 3 }],
    [1, { r: 4, c: 5 }, { r: 7, c: 5 }],
    [0, { r: 4, c: 4 }, { r: 1, c: 2 }],
    [1, { r: 4, c: 6 }, { r: 6, c: 5 }],
    [0, { r: 6, c: 4 }, { r: 1, c: 1 }],
].flatMap(([seat, block, move]) => [
    { seat, type: 'PLACE_X', payload: block },
    { seat, type: 'MOVE', payload: move },
]);

export const scenarios = [{
    id: 'opening',
    label: 'Opening setup',
    description: 'A two- or three-player setup for checking the board, player status, and setup instructions.',
    seats, playerCount,
    seed: { replay: { settings: {}, actions: [] } },
}, ...[
    ['partial-setup', 'One player has finished setup', () => setup.slice(0, 4)],
    ['playing', 'Place an obstacle', setupForRoster],
    ['moving', 'Move after placing an obstacle', roster => [...setupForRoster(roster), turns[0]]],
].map(([id, label, actions]) => ({
    id, label, seats, playerCount,
    seed: { replay: { settings: {}, actions } },
})), {
    id: 'game-over',
    label: 'Public treasure reveal and rankings',
    seats: seats.slice(0, 2),
    playerCount: {
        min: 2, max: 2,
        reason: 'This exact two-player winning path reaches You’s treasure and reveals the final rankings.',
    },
    seed: { replay: { settings: {}, actions: [...setup, ...turns] } },
}];
