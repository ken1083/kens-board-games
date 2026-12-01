import { ACTIONS, PHASES, MONEY_DECK } from '../shared/constants.js';

// Every frame comes from accepted engine actions, including the concurrency token.
const seats = [{ name: 'Vivienne' }, { name: 'Augustus' }, { name: 'Cordelia' }];
const pass = seat => ({ seat, type: ACTIONS.PASS, payload: {} });
const bid = (seat, cards) => ({ seat, type: ACTIONS.BID, payload: { cards } });
const win = (seat, cards) => [bid(seat, cards), pass((seat + 1) % 3), pass((seat + 2) % 3)];
const ownTwo = [...win(0, [1]), ...win(0, [2])]; // seed 132: lux2, lux8, fauxpas, passe
const openingBots = { 1: { onMyTurn: 'minimal' }, 2: { onMyTurn: 'minimal' } };
const fiveSeats = [...seats, { name: 'Alexandria Rose' }, { name: '上流社会第五位参与者' }];
const allBots = { ...openingBots, 3: { onMyTurn: 'minimal' }, 4: { onMyTurn: 'minimal' } };
const variableIds = new Set(['opening', 'normal-win', 'committed-bid', 'long-bid-combinations', 'passed-waiting', 'reverse-faux-pas', 'reverse-passe', 'reverse-scandale']);
const winForCount = (seat, cards, count) => [bid(seat, cards), ...Array.from({ length: count - 1 }, (_, i) => pass((seat + i + 1) % count))];
const winFive = (seat, cards) => [bid(seat, cards), ...[1, 2, 3, 4].map(offset => pass((seat + offset) % 5))];
// Seeds 7/241 put Passé and prestige in different rounds; both reach the same four public states.
const showcaseStart = [...winFive(0, [1]), pass(0), pass(1), bid(2, [1]), pass(3), pass(4)];
const showcaseEnd = [pass(2), bid(3, [1]), pass(4), pass(0), pass(1), bid(3, [2, 4]), bid(4, [8, 10])];
const mixedNormalActions = [...showcaseStart, ...winFive(2, [2]), ...winFive(2, [3]), pass(2), ...showcaseEnd];

function scenario(id, label, rngSeed, actions = [], settings = {}, extra = {}) {
    const variable = variableIds.has(id);
    const count = extra.seats?.length ?? seats.length;
    const withSeq = list => list.map((action, actionSeq) => ({
        ...action, payload: { ...action.payload, actionSeq },
    }));
    return {
        id, label, description: label, seats: variable ? fiveSeats : seats,
        playerCount: variable
            ? { min: 3, max: 5, default: 3, reason: '普通竞拍状态支持三至五人。' }
            : { min: count, max: count, default: count, reason: count === 5 ? '五人牌桌或精确回放展示。' : '精确牌序、特殊状态或终局结果回放。' },
        seed: { rngSeed, replay: { settings,
            // Fix only the fixture starter; production games choose one randomly.
            prepare: state => { state.starter = 0; state.active = 0; },
            actions: typeof actions === 'function' ? ctx => withSeq(actions(ctx)) : withSeq(actions),
        } },
        ...extra,
    };
}

// Passive bots let the human exercise bids and automatic resolution.
// The public projection supplies currentPlayerIndex for the shared live reactor.
export const presets = {
    turn: {
        minimal(state, playerId) {
            const player = state.players[state.active];
            if (player?.id !== playerId || state.phase === PHASES.ENDED) return null;
            return { type: ACTIONS.PASS, payload: { actionSeq: state.actionSeq } };
        },
    },
};

export const scenarios = [
    scenario('mixed-normal', '普通竞拍 · 四种牌组/出价状态 · Live 可操作', 7,
        mixedNormalActions, {}, {
            seats: fiveSeats, bots: { ...openingBots, 3: { onMyTurn: 'minimal' }, 4: { onMyTurn: 'minimal' } },
        }),
    scenario('mixed-reverse', '逆向竞拍 · 四种牌组/出价状态 · Live 可操作', 241,
        [...showcaseStart, pass(2), ...winFive(2, [2]), ...winFive(2, [3]), ...showcaseEnd], {}, {
            seats: fiveSeats, bots: { ...openingBots, 3: { onMyTurn: 'minimal' }, 4: { onMyTurn: 'minimal' } },
        }),
    scenario('crowded-tableau', '拥挤牌桌 · 同人 5 张身份牌与 7 枚出价筹码', 7,
        [...mixedNormalActions, pass(0), pass(1), bid(2, [25]), pass(3), pass(4), bid(2, [4, 6, 8, 10, 12, 15, 20])], {}, { seats: fiveSeats }),
    scenario('opening', '开局 · 奢侈品 5 · Live 可操作', 1, [], {}, { bots: allBots }),
    scenario('normal-win', '正常结算 · 以 $8,000 获得奢侈品 8', 2, ({ seats }) => winForCount(0, [8], seats.length)),
    scenario('committed-bid', '已出价 · 追加金额不能收回原筹码', 1,
        [bid(0, [1, 2]), bid(1, [4]), bid(2, [6])], {}, { bots: allBots }),
    scenario('long-bid-combinations', '公开出价 · 多张钱牌组合', 1,
        [bid(0, [1, 2, 3, 4, 6, 8]), bid(1, [10, 12, 15]), bid(2, [20, 25])]),
    scenario('passed-waiting', '已退场 · 退款后等待其他玩家', 1,
        ({ seats }) => [bid(0, [8]), bid(1, [10]), bid(2, [12]), ...[15, 20].slice(0, seats.length - 3).map((value, i) => bid(i + 3, [value])), pass(0)]),
    scenario('reverse-faux-pas', '逆向 · 失礼开局', 17, [], {}, { bots: allBots }),
    scenario('reverse-passe', '逆向 · 过气 -5 · 已出价', 10,
        [bid(0, [4]), bid(1, [6]), bid(2, [8])]),
    scenario('reverse-scandale', '逆向 · 丑闻 ×½ · 第一张绿牌', 3),
    scenario('faux-pas-pending', '失礼 · 无奢侈品时作废下一张', 17, [pass(0)]),
    scenario('faux-pas-voided', '失礼 · 下一张奢侈品已作废', 17,
        [pass(0), ...win(0, [1])]),
    scenario('faux-pas-lowest', '失礼 · 自动弃 2，保留 8', 132, [...ownTwo, pass(0)]),
    scenario('faux-pas-one', '失礼 · 唯一奢侈品已弃掉 · 已结算他人付款', 132,
        [...win(0, [1]), pass(0), bid(1, [1]), pass(2), bid(1, [2]), bid(2, [3]), pass(0)], {}, { bots: openingBots }),
    scenario('faux-pas-many', '失礼 · 六张奢侈品自动弃最低 · 保留两张其他牌 · 五人', 27,
        [...winFive(0, [1]), ...winFive(0, [2]), pass(0), ...winFive(0, [3]), ...winFive(0, [4]), ...winFive(0, [6]), ...winFive(0, [8]), ...winFive(0, [10]), pass(0)],
        {}, { seats: fiveSeats, bots: { ...openingBots, 3: { onMyTurn: 'minimal' }, 4: { onMyTurn: 'minimal' } } }),
    scenario('faux-pas-last-green', '失礼 · 自动弃最低后第四张绿牌立即终局', 29,
        [...win(0, [1]), ...win(0, [2]), ...win(0, [3]), ...win(0, [4]), ...win(0, [6]), ...win(0, [8]), ...win(0, [10]), ...win(0, [12]), pass(0), ...win(0, [15]), ...win(0, [20]), pass(0)],
        {}, { bots: openingBots }),
    scenario('five-player-bidding', '五人局 · 全员已出价 · 长名字', 1,
        [bid(0, [8]), bid(1, [10]), bid(2, [12]), bid(3, [15]), bid(4, [20])], {}, {
            seats: fiveSeats,
        }),
    scenario('five-player-tableau', '五人完整牌桌 · 身份牌与追加出价 · Live 可操作', 45, [
        bid(0, [1]), pass(1), pass(2), pass(3), pass(4),
        pass(0), bid(1, [1]), pass(2), pass(3), pass(4),
        pass(1), bid(2, [1]), pass(3), pass(4), pass(0),
        pass(2), bid(3, [1]), pass(4), pass(0), pass(1),
        pass(3), bid(4, [1]), pass(0), pass(1), pass(2),
        pass(4), bid(0, [2]), pass(1), pass(2), pass(3),
        bid(0, [4]), bid(1, [2, 4]), bid(2, [8]), bid(3, [10]), bid(4, [12]),
    ], {}, {
        seats: fiveSeats,
        bots: { ...openingBots, 3: { onMyTurn: 'minimal' }, 4: { onMyTurn: 'minimal' } },
    }),
    scenario('empty-wallet', '钱已用尽 · 仍能退场', 2, win(0, MONEY_DECK)),
    scenario('committed-empty-wallet', '无可用筹码 · 已出 $3,000 可退还', 1,
        [...win(0, MONEY_DECK.filter(value => value !== 3)), bid(0, [3]), bid(1, [4]), bid(2, [6])], {}, { bots: openingBots }),
    scenario('three-green', '三张绿牌 · 下一张绿牌立即结束', 18,
        [pass(0), ...win(0, [1]), ...win(0, [2]), ...win(0, [3])], {}, { bots: openingBots }),
    scenario('ended-winner', '终局 · 有分数者被逐出，幸存者胜出', 18,
        [pass(0), ...win(0, [1]), pass(0), bid(1, [1]), pass(2), ...win(1, [2]), ...win(1, [3])]),
    scenario('ended-poorest-tie', '终局 · 两位最穷玩家同时逐出', 18,
        [pass(0), ...win(0, [1]), pass(0), bid(1, [1]), pass(2), ...win(1, [2]), pass(1), bid(2, [3]), pass(0)]),
    scenario('ended-tied-winners', '终局 · 两位幸存者并列胜出', 18,
        [pass(0), ...win(0, [1]), ...win(0, [2]), ...win(0, [3]), ...win(0, [4])]),
    scenario('ended-five-player', '终局 · 五人长姓名 · 四位幸存者并列胜出', 18,
        [pass(0), ...winFive(0, [1]), ...winFive(0, [2]), ...winFive(0, [3]), ...winFive(0, [4])], {}, { seats: fiveSeats }),
    scenario('ended-tie-cash', '终局 · 身价同为 1 · $81,000 胜过 $58,000', 1174, [
        bid(0, [12]), pass(1), bid(2, [25]), pass(0), ...win(2, [6]), pass(2),
        bid(0, [3]), bid(1, [15]), pass(0), bid(1, [10]), bid(2, [20]), pass(0),
        pass(0), pass(1), pass(2), bid(0, [8]), bid(1, [20]), bid(0, [25]), bid(1, [25]), bid(0, [15]), pass(1),
    ]),
    scenario('ended-tie-highest-luxury', '终局 · 身价 6 / 现金 $74,000 相同 · 单张 3 胜过 2', 2163, [
        ...win(0, [4]), pass(0), ...win(0, [20]), pass(0), bid(1, [6]), pass(2), pass(1),
        bid(2, [20]), bid(0, [25]), bid(2, [12]), pass(0), bid(2, [1]), pass(0),
        bid(1, [20]), pass(2), pass(1), pass(2), pass(0), bid(1, [8]), pass(2), pass(1),
        bid(1, [4]), pass(2), bid(0, [8]), pass(1), pass(0), pass(1), pass(2), pass(0), pass(1),
    ]),
    scenario('ended-all-cast-out', '终局 · 所有人现金相同，全部逐出', 18,
        [0, 0, 1, 2, 0, 1, 2, 0, 1].map(pass)),
    scenario('ended-tie-no-luxury', '终局 · 身价和现金相同 · 奢侈品 5 胜过无奢侈品', 15121, [
        pass(0), pass(1), pass(2), pass(2), pass(0), pass(1), pass(2),
        bid(0, [1]), pass(1), pass(2), pass(0), pass(1),
    ]),
];
