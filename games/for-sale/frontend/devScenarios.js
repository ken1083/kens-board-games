import { buildFinalScores, getWinnerIds } from '../backend/scoring.js';
import { ACTIONS, PHASES, PLAYER_COLORS } from '../shared/constants.js';

const seats = [{ name: 'You' }, { name: 'Mira' }, { name: 'Jon' }];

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
        seats: [{ name: 'Mira' }, { name: 'Jon' }, { name: 'AlexandriaMontgo' }, { name: 'Lin' }],
        observers: [{ name: 'Ken', isHost: true }, { name: 'Amy', online: false }],
        seed: { rngSeed: 7, replay: { settings: {}, actions: [] } },
    },
    {
        id: 'members-many',
        label: 'Shared More: maximum room members',
        description: '20 retained members, long names and offline observers. Check list scrolling and reachable header at short heights.',
        seats: [{ name: 'Mira' }, { name: 'Jon' }, { name: 'Lin' }, { name: 'Sam' }, { name: 'Kai' }, { name: 'Zoe' }],
        observers: Array.from({ length: 14 }, (_, index) => ({
            name: index === 0 ? 'AlexandriaMontgo' : `Observer ${index + 1}`,
            isHost: index === 0, online: index % 3 !== 2,
        })),
        seed: { rngSeed: 7, replay: { settings: {}, actions: [] } },
    },
    {
        id: 'opening-bid',
        label: 'Buying: opening bid',
        description: 'Two legal passes award the first auction; you start the second with $28,000. Bots pause for bid inspection.',
        seats,
        seed: {
            rngSeed: 7,
            replay: {
                settings: {},
                actions: [{ seat: 1, type: ACTIONS.PASS }, { seat: 2, type: ACTIONS.PASS }],
            },
        },
        bots: { 1: { onMyTurn: 'pause' }, 2: { onMyTurn: 'pause' } },
    },
    ...[4, 5, 6].map(count => ({
        id: `${count}-player-buying`,
        label: `Buying: ${count} players`,
        description: 'Opening auction through the real engine; checks offer capacity and player-name layout.',
        seats: Array.from({ length: count }, (_, index) => ({
            name: ['You', 'Alexandria Montgomery', 'Jon', '陈小明', 'Sam', 'Nadia'][index],
        })),
        seed: { rngSeed: 7, replay: { settings: {}, actions: [] } },
        bots: Object.fromEntries(Array.from({ length: count - 1 }, (_, index) => [index + 1, { onMyTurn: 'pause' }])),
    })),
    {
        id: 'full-hand',
        label: 'Selling: ten-card hand',
        description: 'Twenty legal passes complete all ten buying rounds; everyone holds ten properties at the first sale.',
        seats,
        seed: {
            rngSeed: 7,
            replay: {
                settings: {},
                actions: Array.from({ length: 20 }, (_, index) => ({ seat: (1 + index) % 3, type: ACTIONS.PASS })),
            },
        },
        bots: { 1: { onMyTurn: 'pause' }, 2: { onMyTurn: 'pause' } },
    },
    {
        id: 'six-player-selling',
        label: 'Selling: six players',
        description: 'Twenty-five legal passes complete buying; six checks, six submission slots and five cards per player.',
        seats: Array.from({ length: 6 }, (_, index) => ({
            name: ['You', 'Alexandria Montgomery', 'Jon', '陈小明', 'Sam', 'Nadia'][index],
        })),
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
        seed: {
            rngSeed: 7,
            replay: {
                settings: {},
                actions: [
                    { seat: 1, type: ACTIONS.PASS },
                    { seat: 2, type: ACTIONS.PASS },
                    { seat: 0, type: ACTIONS.BID, payload: { amount: 28 } },
                    { seat: 1, type: ACTIONS.PASS },
                    { seat: 2, type: ACTIONS.PASS },
                ],
            },
        },
        bots: { 1: { onMyTurn: 'pause' }, 2: { onMyTurn: 'pause' } },
    },
    {
        id: 'resolution-motion',
        label: 'Resolution motion',
        description: 'A replay containing an ordinary property award, a final-pass double award, and one resolved sale.',
        animateSpeed: 1100,
        seats,
        seed: {
            rngSeed: 7,
            replay: {
                settings: {},
                actions: [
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
                ],
            },
        },
    },
    {
        id: 'buying-turn',
        label: 'Buying: your turn',
        description: 'Three properties are open and the local player must raise or pass.',
        seats,
        seed: {
            state: ({ ids }) => ({
                ...base(PHASES.BUYING, [
                    player(ids[0], 'You', 0, { bills: 18, bid: 3, properties: [8, 24] }),
                    player(ids[1], 'Mira', 1, { bid: 5, properties: [4, 19] }),
                    player(ids[2], 'Jon', 2, { properties: [10, 27] }),
                ]),
                propertyDeck: [1, 2, 6],
                checkDeck: [0, 2, 3, 8, 10, 15],
                propertiesInPlay: [3, 18, 30],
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
        description: 'One opponent has submitted a hidden property while the local player chooses.',
        seats,
        seed: {
            state: ({ ids }) => ({
                ...base(PHASES.SELLING, [
                    player(ids[0], 'You', 0, { bills: 8, properties: [3, 12, 27], checks: [0] }),
                    player(ids[1], 'Mira', 1, { bills: 6, properties: [7, 24], playedProperty: 18, checks: [5] }),
                    player(ids[2], 'Jon', 2, { bills: 4, properties: [5, 14, 30], checks: [14] }),
                ]),
                checkDeck: [3, 6, 7, 10, 12, 13],
                checksInPlay: [2, 8, 15],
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
        description: 'The ranking modal opens with a shared win resolved by total and remaining Bills.',
        seats,
        seed: {
            state: ({ ids }) => {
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
