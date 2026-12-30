import { buildFinalScores, getWinnerIds } from '../backend/scoring.js';
import { ACTIONS, INITIAL_BILLS, PHASES, PLAYER_COLORS, REMOVED_CARD_COUNTS } from '../shared/constants.js';
import engine from '../backend/engine.js';
import { createRng } from '../../../shared/rng.js';

const seats = ['You', 'Mira', 'Jon', 'Lin', 'Sam', 'Nadia'].map(name => ({ name }));
const roster = (defaultCount = 3) => ({ min: 3, max: 6, default: defaultCount });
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
        label: { en: 'Shared UI · room members', 'zh-CN': '共享界面 · 房间成员', 'zh-TW': '共用介面 · 房間成員' },
        description: {
            en: 'Four participants, an unseated host and an offline observer. Open More → Members; spectator perspective is the host.',
            'zh-CN': '四名参与者、一名未入座的房主和一名离线观战者。打开「更多 → 成员」；观战视角是房主。',
            'zh-TW': '四名參與者、一名未入座的房主和一名離線觀戰者。打開「更多 → 成員」；觀戰視角是房主。',
        },
        stage: 'other',
        topics: ['shared'],
        seats: ['Mira', 'Jon', 'AlexandriaMontgo', 'Lin', 'Sam', 'Nadia'].map(name => ({ name })),
        playerCount: roster(4),
        observers: [{ name: 'Ken', isHost: true }, { name: 'Amy', online: false }],
        seed: { rngSeed: 7, replay: { settings: {}, actions: [] } },
    },
    {
        id: 'members-many',
        label: { en: 'Shared UI · maximum room members', 'zh-CN': '共享界面 · 房间成员上限', 'zh-TW': '共用介面 · 房間成員上限' },
        description: {
            en: '20 retained members, long names and offline observers. Check list scrolling and reachable header at short heights.',
            'zh-CN': '保留 20 名成员，含长姓名和离线观战者。检查列表滚动，以及矮屏幕下标题仍可触及。',
            'zh-TW': '保留 20 名成員，含長姓名和離線觀戰者。檢查清單捲動，以及矮螢幕下標題仍可觸及。',
        },
        stage: 'other',
        topics: ['shared', 'layout'],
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
        seedable: true,
        label: { en: 'Buying · opening bid', 'zh-CN': '购买 · 开局出价', 'zh-TW': '購買 · 開局出價' },
        description: {
            en: 'Legal passes bring the auction to your turn with your starting Bills. Bots pause for bid inspection.',
            'zh-CN': '合法的退出让竞拍轮到你，手上是起始现金。Bot 暂停，方便检查出价。',
            'zh-TW': '合法的退出讓競標輪到你，手上是起始現金。Bot 暫停，方便檢查出價。',
        },
        stage: 'opening',
        topics: ['rules'],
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
        seedable: true,
        label: { en: `Buying · ${count} players`, 'zh-CN': `购买 · ${count} 人`, 'zh-TW': `購買 · ${count} 人` },
        description: {
            en: 'Opening auction through the real engine; checks offer capacity and player-name layout.',
            'zh-CN': '通过真实引擎进行开局竞拍；检查出价区容量和玩家姓名布局。',
            'zh-TW': '透過真實引擎進行開局競標；檢查出價區容量和玩家姓名版面。',
        },
        stage: 'opening',
        topics: ['layout'],
        seats: Array.from({ length: count }, (_, index) => ({
            name: ['You', 'Alexandria Montgomery', 'Jon', '陈小明', 'Sam', 'Nadia'][index],
        })),
        playerCount: fixed(count),
        seed: { rngSeed: 7, replay: { settings: {}, actions: [] } },
        bots: Object.fromEntries(Array.from({ length: count - 1 }, (_, index) => [index + 1, { onMyTurn: 'pause' }])),
    })),
    {
        id: 'full-hand',
        seedable: true,
        label: { en: 'Selling · full hand', 'zh-CN': '出售 · 满手牌', 'zh-TW': '出售 · 滿手牌' },
        description: {
            en: 'Legal passes complete buying; everyone holds a full hand at the first sale.',
            'zh-CN': '合法的退出完成购买阶段；第一次出售时每人手牌已满。',
            'zh-TW': '合法的退出完成購買階段；第一次出售時每人手牌已滿。',
        },
        stage: 'mid',
        topics: ['layout'],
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
        label: { en: 'Selling · six players', 'zh-CN': '出售 · 六人', 'zh-TW': '出售 · 六人' },
        description: {
            en: 'Twenty-five legal passes complete buying; six checks, six submission slots and five cards per player.',
            'zh-CN': '25 次合法退出完成购买阶段；六张支票、六个提交位、每人五张牌。',
            'zh-TW': '25 次合法退出完成購買階段；六張支票、六個提交位、每人五張牌。',
        },
        stage: 'mid',
        topics: ['layout'],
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
        seedable: true,
        label: { en: 'Buying · penniless player must pass', 'zh-CN': '购买 · 没钱的玩家必须退出', 'zh-TW': '購買 · 沒錢的玩家必須退出' },
        description: {
            en: 'Legal replay of an all-in winner starting the next auction with no Bills. Bid is disabled; Pass waits for your click. Bots pause for inspection.',
            'zh-CN': '合法回放：押上全部现金的赢家开始下一轮竞拍时已没有现金。出价按钮禁用，退出等你点击。Bot 暂停以便检查。',
            'zh-TW': '合法重播：押上全部現金的贏家開始下一輪競標時已沒有現金。出價按鈕停用，退出等你點擊。Bot 暫停以便檢查。',
        },
        stage: 'mid',
        topics: ['rules'],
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
        seedable: true,
        label: { en: 'Resolution · motion', 'zh-CN': '结算 · 动画', 'zh-TW': '結算 · 動畫' },
        description: {
            en: 'A replay containing an ordinary property award, a final-pass double award, and one resolved sale.',
            'zh-CN': '回放包含一次普通房产分配、一次最后退出的双重分配，以及一次出售结算。',
            'zh-TW': '重播包含一次普通房產分配、一次最後退出的雙重分配，以及一次出售結算。',
        },
        stage: 'mid',
        topics: ['motion'],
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
        label: { en: 'Buying · your turn', 'zh-CN': '购买 · 轮到你', 'zh-TW': '購買 · 輪到你' },
        description: {
            en: 'The local player must raise or pass. Synthetic display; card inventory is incomplete.',
            'zh-CN': '本人必须加价或退出。合成展示，牌数不完整。',
            'zh-TW': '本人必須加價或退出。合成展示，牌數不完整。',
        },
        stage: 'mid',
        topics: ['layout'],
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
        label: { en: 'Selling · partial submission', 'zh-CN': '出售 · 部分已提交', 'zh-TW': '出售 · 部分已提交' },
        description: {
            en: 'One opponent has submitted a hidden property. Synthetic display; card inventory is incomplete.',
            'zh-CN': '一名对手已提交一张隐藏的房产。合成展示，牌数不完整。',
            'zh-TW': '一名對手已提交一張隱藏的房產。合成展示，牌數不完整。',
        },
        stage: 'mid',
        topics: ['rules'],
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
        label: { en: 'Game over · rankings', 'zh-CN': '终局 · 排名', 'zh-TW': '終局 · 排名' },
        description: {
            en: 'The ranking modal opens with a shared win resolved by total and remaining Bills. Synthetic display: additional players have no checks.',
            'zh-CN': '排名弹窗打开，按总财富和剩余现金判定共同获胜。合成展示：额外玩家没有支票。',
            'zh-TW': '排名彈窗開啟，依總財富和剩餘現金判定共同獲勝。合成展示：額外玩家沒有支票。',
        },
        stage: 'end',
        topics: ['layout'],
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
