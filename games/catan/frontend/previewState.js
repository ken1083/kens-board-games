import { TERRAINS, PHASES, DEV_CARDS } from '../shared/constants.js';
import { PLAYER_COLOR_ORDER } from './components/theme.js';

const DEFAULT_MAP = [
    { q: 0,  r: -2, terrain: TERRAINS.MOUNTAINS, number: 10 },
    { q: 1,  r: -2, terrain: TERRAINS.PASTURE,   number: 2 },
    { q: 2,  r: -2, terrain: TERRAINS.FOREST,    number: 9 },
    { q: -1, r: -1, terrain: TERRAINS.FIELDS,    number: 12 },
    { q: 0,  r: -1, terrain: TERRAINS.HILLS,     number: 6 },
    { q: 1,  r: -1, terrain: TERRAINS.PASTURE,   number: 4 },
    { q: 2,  r: -1, terrain: TERRAINS.MOUNTAINS, number: 10 },
    { q: -2, r:  0, terrain: TERRAINS.FIELDS,    number: 9 },
    { q: -1, r:  0, terrain: TERRAINS.FOREST,    number: 11 },
    { q: 0,  r:  0, terrain: TERRAINS.DESERT,    number: null },
    { q: 1,  r:  0, terrain: TERRAINS.FOREST,    number: 3 },
    { q: 2,  r:  0, terrain: TERRAINS.HILLS,     number: 8 },
    { q: -2, r:  1, terrain: TERRAINS.FOREST,    number: 8 },
    { q: -1, r:  1, terrain: TERRAINS.MOUNTAINS, number: 3 },
    { q: 0,  r:  1, terrain: TERRAINS.FIELDS,    number: 4 },
    { q: 1,  r:  1, terrain: TERRAINS.PASTURE,   number: 5 },
    { q: -2, r:  2, terrain: TERRAINS.HILLS,     number: 5 },
    { q: -1, r:  2, terrain: TERRAINS.FIELDS,    number: 6 },
    { q: 0,  r:  2, terrain: TERRAINS.PASTURE,   number: 11 },
];

const DEFAULT_PORTS = [
    { q: 1,  r: -3, edge: 2, ratio: '3:1', resource: null },
    { q: 3,  r: -3, edge: 3, ratio: '2:1', resource: 'WHEAT' },
    { q: 3,  r: -1, edge: 4, ratio: '3:1', resource: null },
    { q: 3,  r:  0, edge: 4, ratio: '2:1', resource: 'ORE' },
    { q: 2,  r:  1, edge: 4, ratio: '3:1', resource: null },
    { q: 1,  r:  2, edge: 4, ratio: '2:1', resource: 'SHEEP' },
    { q: -1, r:  3, edge: 5, ratio: '2:1', resource: 'WOOD' },
    { q: -3, r:  2, edge: 0, ratio: '2:1', resource: 'BRICK' },
    { q: -3, r:  0, edge: 1, ratio: '3:1', resource: null },
];

export function getPreviewScenarios({ A, B }) {
    return [midGame({ A, B })];
}

function midGame({ A, B }) {
    const players = [
        { id: A, name: '玩家1', color: PLAYER_COLOR_ORDER[0], resources: { WOOD: 3, BRICK: 2, SHEEP: 1, WHEAT: 4, ORE: 1 }, devCards: [{ kind: DEV_CARDS.KNIGHT }, { kind: DEV_CARDS.YEAR_OF_PLENTY }], knightsPlayed: 0 },
        { id: B, name: '玩家2', color: PLAYER_COLOR_ORDER[1], resources: { WOOD: 1, BRICK: 3, SHEEP: 2, WHEAT: 0, ORE: 2 }, devCards: [], knightsPlayed: 2 },
        { id: 'preview-p3', name: '玩家3', color: PLAYER_COLOR_ORDER[2], resources: { WOOD: 2, BRICK: 1, SHEEP: 3, WHEAT: 1, ORE: 0 }, devCards: [{ kind: DEV_CARDS.ROAD_BUILDING }], knightsPlayed: 1 },
        { id: 'preview-p4', name: '玩家4', color: PLAYER_COLOR_ORDER[3], resources: { WOOD: 0, BRICK: 2, SHEEP: 0, WHEAT: 3, ORE: 3 }, devCards: [], knightsPlayed: 0 },
    ];

    return {
        id: 'mid-game',
        label: '中局 · 主阶段',
        description: '4人局，主阶段，有建筑/道路/骑士，骰子已掷',
        seats: { A: '蓝方 (P1)', B: '紫方 (P2)' },
        gameState: {
            phase: PHASES.MAIN_PHASE,
            currentPlayerIndex: 0,
            message: '',
            map: DEFAULT_MAP,
            ports: DEFAULT_PORTS,
            settlements: [
                { q: 0,  r: -1, vertex: 4, color: PLAYER_COLOR_ORDER[0] },
                { q: -1, r:  1, vertex: 0, color: PLAYER_COLOR_ORDER[1] },
                { q: 1,  r:  1, vertex: 2, color: PLAYER_COLOR_ORDER[2] },
                { q: 0,  r: -2, vertex: 5, color: PLAYER_COLOR_ORDER[3] },
            ],
            cities: [
                { q: 1,  r: -1, vertex: 1, color: PLAYER_COLOR_ORDER[3] },
                { q: -1, r:  0, vertex: 4, color: PLAYER_COLOR_ORDER[0] },
            ],
            roads: [
                { q: 0,  r: -1, edge: 4, color: PLAYER_COLOR_ORDER[0] },
                { q: 0,  r: -1, edge: 3, color: PLAYER_COLOR_ORDER[0] },
                { q: -1, r:  0, edge: 4, color: PLAYER_COLOR_ORDER[0] },
                { q: 1,  r: -1, edge: 1, color: PLAYER_COLOR_ORDER[3] },
                { q: 1,  r: -1, edge: 0, color: PLAYER_COLOR_ORDER[3] },
                { q: 0,  r: -2, edge: 4, color: PLAYER_COLOR_ORDER[3] },
                { q: -1, r:  1, edge: 0, color: PLAYER_COLOR_ORDER[1] },
                { q: -1, r:  1, edge: 1, color: PLAYER_COLOR_ORDER[1] },
                { q: 1,  r:  1, edge: 2, color: PLAYER_COLOR_ORDER[2] },
                { q: 1,  r:  1, edge: 3, color: PLAYER_COLOR_ORDER[2] },
            ],
            robberHex: { q: 0, r: 0 },
            players,
            diceRoll: { d1: 4, d2: 5, total: 9, rolling: false },
            devDeckRemaining: 22,
            bankRates: Object.fromEntries(players.map(p => [
                p.id,
                { WOOD: 4, BRICK: 4, SHEEP: 4, WHEAT: 4, ORE: 4 },
            ])),
        },
        room: {
            id: 'PREVIEW',
            hostId: A,
            gameId: 'catan',
            status: 'playing',
            settings: {},
            players: [
                { playerId: A, name: '玩家1', seated: true },
                { playerId: B, name: '玩家2', seated: true },
                { playerId: 'preview-p3', name: '玩家3', seated: true },
                { playerId: 'preview-p4', name: '玩家4', seated: true },
            ],
        },
    };
}
