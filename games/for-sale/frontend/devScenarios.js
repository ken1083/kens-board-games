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

export const scenarios = [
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
                log: ['Mira bid 5 Bills.'],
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
