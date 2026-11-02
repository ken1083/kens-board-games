import { buildFinalScores, getWinnerIds } from '../backend/scoring.js';
import { ACTIONS, INITIAL_BILLS, PHASES, PLAYER_COLORS, REMOVED_CARD_COUNTS } from '../shared/constants.js';
import engine from '../backend/engine.js';
import { createRng } from '../../../shared/rng.js';

const seats = ['You', 'Mira', 'Jon', 'Lin', 'Sam', 'Nadia'].map(name => ({ name }));
const roster = (defaultCount = 3) => ({ min: 3, max: 6, default: defaultCount, reason: 'For Sale supports three to six players.' });
const fixed = count => ({ min: count, max: count, default: count, reason: 'This layout scenario specifically tests this roster size.' });
const bots = Object.fromEntries(seats.slice(1).map((_, index) => [index + 1, { onMyTurn: 'pause' }]));
const initialized = ({ ids, seats, seed }) => engine.initializeGame(
    seats.map((seat, index) => ({ playerId: ids[index], name: seat.name })), {}, { rng: createRng(seed) },
);
const passes = (context, length) => {
    const start = initialized(context).currentPlayerIndex;
    return Array.from({ length }, (_, index) => ({ seat: (start + index) % context.seats.length, type: ACTIONS.PASS }));
};
const openingPasses = context => {
    const state = initialized(context);
    const actions = [];
    const minimum = context.seats.length === 6 && context.seed === 7 ? 10 : 0;
    while (state.currentPlayerIndex !== 0 || actions.length < minimum) {
        const seat = state.currentPlayerIndex;
        const action = { seat, type: ACTIONS.PASS };
        const result = engine.processAction(state, context.ids[seat], action);
        if (result?.error || state.phase !== PHASES.BUYING) throw new Error('Cannot prepare opening auction');
        actions.push(action);
    }
    return actions;
};
const manualPassActions = context => {
    const actions = openingPasses(context);
    const state = initialized(context);
    for (const action of actions) engine.processAction(state, context.ids[action.seat], action);
    const bid = { seat: 0, type: ACTIONS.BID, payload: { amount: INITIAL_BILLS[context.seats.length] } };
    actions.push(bid);
    engine.processAction(state, context.ids[0], bid);
    while (state.currentPlayerIndex !== 0) {
        const seat = state.currentPlayerIndex;
        const action = { seat, type: ACTIONS.PASS };
        const result = engine.processAction(state, context.ids[seat], action);
        if (result?.error || state.phase !== PHASES.BUYING) throw new Error('Cannot prepare manual pass');
        actions.push(action);
    }
    return actions;
};

const player = (id, name, seatIndex, extra = {}) => ({
    id,
    name,
    seatIndex,
    color: PLAYER_COLORS[seatIndex],
    bills: 20,
    bid: 0,
    properties: [],
    playedProperty: null,
    checks: [],
    ...extra,
});

const base = (phase, players) => ({
    phase,
    players,
    propertyDeck: [],
    checkDeck: [],
    propertiesInPlay: [],
    checksInPlay: [],
    starterIndex: 0,
    currentPlayerIndex: null,
    highestBid: 0,
    passedSeatIndexes: [],
    resolutionId: 0,
    lastResolution: null,
    lastSale: null,
    finalScores: null,
    winnerIds: [],
    log: [],
});

export const presets = {
    turn: { pause: () => null },
};

export const scenarios = [
    {
        id: 'members',
        label: 'Shared More: room members',
        description: 'Four participants, an unseated host and an offline observer. Open More → 成员; spectator perspective is the host.',
        seats: ['Mira', 'Jon', 'AlexandriaMontgo', 'Lin', 'Sam', 'Nadia'].map(name => ({ name })),
        playerCount: roster(4),
        observers: [{ name: 'Ken', isHost: true }, { name: 'Amy', online: false }],
        seed: { rngSeed: 7, replay: { settings: {}, actions: [] } },
    },
    {
        id: 'members-many',
        label: 'Shared More: maximum room members',
        description: '20 retained members, long names and offline observers. Check list scrolling and reachable header at short heights.',
        seats: [{ name: 'Mira' }, { name: 'Jon' }, { name: 'Lin' }, { name: 'Sam' }, { name: 'Kai' }, { name: 'Zoe' }],
        playerCount: fixed(6),
        observers: Array.from({ length: 14 }, (_, index) => ({
            name: index === 0 ? 'AlexandriaMontgo' : `Observer ${index + 1}`,
            isHost: index === 0, online: index % 3 !== 2,
        })),
        seed: { rngSeed: 7, replay: { settings: {}, actions: [] } },
    },
    {
        id: 'opening-bid',
        label: 'Buying: opening bid',
        description: 'Legal passes bring the auction to your turn with your starting Bills. Bots pause for bid inspection.',
        seats,
        playerCount: roster(),
        seed: {
            rngSeed: 7,
            replay: {
                settings: {},
                actions: openingPasses,
            },
        },
        bots,
    },
    ...[4, 5, 6].map(count => ({
        id: `${count}-player-buying`,
        label: `Buying: ${count} players`,
        description: 'Opening auction through the real engine; checks offer capacity and player-name layout.',
        seats: Array.from({ length: count }, (_, index) => ({
            name: ['You', 'Alexandria Montgomery', 'Jon', '陈小明', 'Sam', 'Nadia'][index],
        })),
        playerCount: fixed(count),
        seed: { rngSeed: 7, replay: { settings: {}, actions: [] } },
        bots: Object.fromEntries(Array.from({ length: count - 1 }, (_, index) => [index + 1, { onMyTurn: 'pause' }])),
    })),
    {
        id: 'full-hand',
        label: 'Selling: full hand',
        description: 'Legal passes complete buying; everyone holds a full hand at the first sale.',
        seats,
        playerCount: roster(),
        seed: {
            rngSeed: 7,
            replay: {
                settings: {},
                actions: context => passes(context, (30 - REMOVED_CARD_COUNTS[context.seats.length]) / context.seats.length * (context.seats.length - 1)),
            },
        },
        bots,
    },
    {
        id: 'six-player-selling',
        label: 'Selling: six players',
        description: 'Twenty-five legal passes complete buying; six checks, six submission slots and five cards per player.',
        seats: Array.from({ length: 6 }, (_, index) => ({
            name: ['You', 'Alexandria Montgomery', 'Jon', '陈小明', 'Sam', 'Nadia'][index],
        })),
        playerCount: fixed(6),
        seed: {
            rngSeed: 7,
            replay: {
                settings: {},
                actions: Array.from({ length: 25 }, (_, index) => ({ seat: (2 + index) % 6, type: ACTIONS.PASS })),
            },
        },
        bots: Object.fromEntries(Array.from({ length: 5 }, (_, index) => [index + 1, { onMyTurn: 'pause' }])),
    },
    {
        id: 'manual-pass',
        label: 'Buying: penniless player must pass',
        description: 'Legal replay of an all-in winner starting the next auction with no Bills. Bid is disabled; Pass waits for your click. Bots pause for inspection.',
        animateSpeed: 4000,
        seats,
        playerCount: roster(),
        seed: {
            rngSeed: 7,
            replay: {
                settings: {},
                actions: manualPassActions,
            },
        },
        bots,
    },
    {
        id: 'resolution-motion',
        label: 'Resolution motion',
        description: 'A replay containing an ordinary property award, a final-pass double award, and one resolved sale.',
        animateSpeed: 1100,
        seats,
        playerCount: roster(),
        seed: {
            rngSeed: 7,
            replay: {
                settings: {},
                actions: context => context.seats.length === 3 && context.seed === 7 ? [
                    { seat: 1, type: ACTIONS.PASS }, { seat: 2, type: ACTIONS.PASS },
                    { seat: 0, type: ACTIONS.PASS }, { seat: 1, type: ACTIONS.PASS },
                    { seat: 2, type: ACTIONS.PASS }, { seat: 0, type: ACTIONS.PASS },
                    { seat: 1, type: ACTIONS.PASS }, { seat: 2, type: ACTIONS.PASS },
                    { seat: 0, type: ACTIONS.PASS }, { seat: 1, type: ACTIONS.PASS },
                    { seat: 2, type: ACTIONS.PASS }, { seat: 0, type: ACTIONS.PASS },
                    { seat: 1, type: ACTIONS.PASS }, { seat: 2, type: ACTIONS.PASS },
                    { seat: 0, type: ACTIONS.PASS }, { seat: 1, type: ACTIONS.PASS },
                    { seat: 2, type: ACTIONS.PASS }, { seat: 0, type: ACTIONS.PASS },
                    { seat: 1, type: ACTIONS.PASS }, { seat: 2, type: ACTIONS.PASS },
                    { seat: 0, type: ACTIONS.PLAY_PROPERTY, payload: { property: 5 } },
                    { seat: 1, type: ACTIONS.PLAY_PROPERTY, payload: { property: 1 } },
                    { seat: 2, type: ACTIONS.PLAY_PROPERTY, payload: { property: 2 } },
                ] : [
                    ...passes(context, (30 - REMOVED_CARD_COUNTS[context.seats.length]) / context.seats.length * (context.seats.length - 1)),
                    ...context.seats.map((_, seat) => ({ seat, type: ACTIONS.PLAY_PROPERTY, payload: state => ({ property: state.players[seat].properties[0] }) })),
                ],
            },
        },
    },
    {
        id: 'buying-turn',
        label: 'Buying: your turn',
        description: 'The local player must raise or pass. Synthetic display; card inventory is incomplete.',
        seats,
        playerCount: roster(),
        seed: {
            state: ({ ids, seats: selected }) => ({
                ...base(PHASES.BUYING, [
                    player(ids[0], 'You', 0, { bills: 18, bid: 3, properties: [8, 24] }),
                    player(ids[1], 'Mira', 1, { bid: 5, properties: [4, 19] }),
                    player(ids[2], 'Jon', 2, { properties: [10, 27] }),
                    ...selected.slice(3).map((seat, offset) => player(ids[offset + 3], seat.name, offset + 3)),
                ]),
                propertyDeck: [1, 2, 6],
                checkDeck: [0, 2, 3, 8, 10, 15],
                propertiesInPlay: [3, 18, 30, 5, 7, 9].slice(0, selected.length).sort((a, b) => a - b),
                currentPlayerIndex: 0,
                highestBid: 5,
                log: ['Mira bid $5,000.'],
                message: 'Your turn to bid.',
            }),
        },
    },
    {
        id: 'selling-partial',
        label: 'Selling: partial submission',
        description: 'One opponent has submitted a hidden property. Synthetic display; card inventory is incomplete.',
        seats,
        playerCount: roster(),
        seed: {
            state: ({ ids, seats: selected }) => ({
                ...base(PHASES.SELLING, [
                    player(ids[0], 'You', 0, { bills: 8, properties: [3, 12, 27], checks: [0] }),
                    player(ids[1], 'Mira', 1, { bills: 6, properties: [7, 24], playedProperty: 18, checks: [5] }),
                    player(ids[2], 'Jon', 2, { bills: 4, properties: [5, 14, 30], checks: [14] }),
                    ...selected.slice(3).map((seat, offset) => player(ids[offset + 3], seat.name, offset + 3, { properties: [[1, 4, 9], [2, 11, 13], [16, 17, 19]][offset] })),
                ]),
                checkDeck: [3, 6, 7, 10, 12, 13],
                checksInPlay: [2, 8, 15, 4, 9, 11].slice(0, selected.length).sort((a, b) => a - b),
                lastSale: [
                    { playerId: ids[0], property: 6, check: 0 },
                    { playerId: ids[1], property: 20, check: 5 },
                    { playerId: ids[2], property: 29, check: 14 },
                ],
                log: ['Mira submitted a property.'],
                message: 'Choose one property in secret.',
            }),
        },
    },
    {
        id: 'game-over',
        label: 'Game over rankings',
        description: 'The ranking modal opens with a shared win resolved by total and remaining Bills. Synthetic display: additional players have no checks.',
        seats,
        playerCount: roster(),
        seed: {
            state: ({ ids, seats: selected }) => {
                const players = [
                    player(ids[0], 'You', 0, {
                        bills: 5,
                        checks: [0, 15, 2, 14, 3, 13, 4, 12, 5, 11],
                    }),
                    player(ids[1], 'Mira', 1, {
                        bills: 5,
                        checks: [0, 15, 2, 14, 3, 13, 4, 12, 5, 11],
                    }),
                    player(ids[2], 'Jon', 2, {
                        bills: 4,
                        checks: [6, 6, 7, 7, 8, 8, 9, 9, 10, 10],
                    }),
                    ...selected.slice(3).map((seat, offset) => player(ids[offset + 3], seat.name, offset + 3, { bills: 0 })),
                ];
                const finalScores = buildFinalScores(players);
                return {
                    ...base(PHASES.GAME_OVER, players),
                    lastSale: [
                        { playerId: ids[0], property: 22, check: 11 },
                        { playerId: ids[1], property: 25, check: 11 },
                        { playerId: ids[2], property: 30, check: 10 },
                    ],
                    finalScores,
                    winnerIds: getWinnerIds(finalScores),
                    log: ['Game over.'],
                    message: 'Final rankings are ready.',
                };
            },
        },
    },
];
