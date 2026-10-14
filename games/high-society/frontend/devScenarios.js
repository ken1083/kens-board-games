import { ACTIONS, PHASES, CARD_TYPES, MONEY_DECK } from '../shared/constants.js';

// Every frame comes from accepted engine actions, including the concurrency token.
const seats = [{ name: 'Vivienne' }, { name: 'Augustus' }, { name: 'Cordelia' }];
const pass = seat => ({ seat, type: ACTIONS.PASS, payload: {} });
const bid = (seat, cards) => ({ seat, type: ACTIONS.BID, payload: { cards } });
const win = (seat, cards) => [bid(seat, cards), pass((seat + 1) % 3), pass((seat + 2) % 3)];
const ownTwo = [...win(0, [1]), ...win(0, [2])]; // seed 132: lux2, lux8, fauxpas, passe
const choose = { 'high-society': { fauxPasDiscard: 'CHOOSE' } };
const openingBots = { 1: { onMyTurn: 'minimal' }, 2: { onMyTurn: 'minimal' } };

function scenario(id, label, rngSeed, actions = [], settings = {}, extra = {}) {
    return {
        id, label, description: label, seats,
        seed: { rngSeed, replay: { settings, actions: actions.map((action, actionSeq) => ({
            ...action, payload: { ...action.payload, actionSeq },
        })) } },
        ...extra,
    };
}

// Passive bots let the human exercise bids and both discard variants.
// The public projection supplies currentPlayerIndex for the shared live reactor.
export const presets = {
    turn: {
        minimal(state, playerId) {
            const player = state.players[state.active];
            if (player?.id !== playerId || state.phase === PHASES.ENDED) return null;
            if (state.phase === PHASES.DISCARD_LUXURY) {
                const lowest = player.tableau.filter(card => card.type === CARD_TYPES.LUXURY)
                    .sort((a, b) => a.value - b.value)[0];
                return lowest ? { type: ACTIONS.DISCARD_LUXURY, payload: {
                    cardId: lowest.id, actionSeq: state.actionSeq,
                } } : null;
            }
            return { type: ACTIONS.PASS, payload: { actionSeq: state.actionSeq } };
        },
    },
};

export const scenarios = [
    scenario('opening', '开局 · 奢侈品 5 · Live 可操作', 1, [], {}, { bots: openingBots }),
    scenario('normal-win', '正常结算 · 以 8 金获得奢侈品 8', 2, win(0, [8])),
    scenario('committed-bid', '已出价 · 追加金额不能收回原筹码', 1,
        [bid(0, [1, 2]), bid(1, [4]), bid(2, [6])]),
    scenario('passed-waiting', '已退场 · 退款后等待其他玩家', 1,
        [bid(0, [8]), bid(1, [10]), pass(2), pass(0)]),
    scenario('reverse-faux-pas', '逆向 · 失礼开局', 17),
    scenario('reverse-passe', '逆向 · 过气 -5 · 已出价', 10,
        [bid(0, [4]), bid(1, [6]), bid(2, [8])]),
    scenario('reverse-scandale', '逆向 · 丑闻 ×½ · 第一张绿牌', 3),
    scenario('faux-pas-pending', '失礼 · 无奢侈品时作废下一张', 17, [pass(0)]),
    scenario('faux-pas-voided', '失礼 · 下一张奢侈品已作废', 17,
        [pass(0), ...win(0, [1])]),
    scenario('faux-pas-lowest', '默认变体 · 自动弃 2，保留 8', 132, [...ownTwo, pass(0)]),
    scenario('faux-pas-choose', '选择变体 · 从 2 / 8 中弃一张 · Live 可操作', 132,
        [...ownTwo, pass(0)], choose, { bots: openingBots }),
    scenario('faux-pas-chosen', '选择已结算 · 主动弃 8，保留 2', 132,
        [...ownTwo, pass(0), { seat: 0, type: ACTIONS.DISCARD_LUXURY, payload: { cardId: 'lux8' } }], choose),
    scenario('five-player-bidding', '五人局 · 全员已出价 · 长名字', 1,
        [bid(0, [8]), bid(1, [10]), bid(2, [12]), bid(3, [15]), bid(4, [20])], {}, {
            seats: [...seats, { name: 'Alexandria Rose' }, { name: '上流社会第五位参与者' }],
        }),
    scenario('empty-wallet', '钱已用尽 · 仍能退场', 2, win(0, MONEY_DECK)),
    scenario('three-green', '三张绿牌 · 下一张绿牌立即结束', 18,
        [pass(0), ...win(0, [1]), ...win(0, [2]), ...win(0, [3])]),
    scenario('ended-winner', '终局 · 有分数者被逐出，幸存者胜出', 18,
        [pass(0), ...win(0, [1]), pass(0), bid(1, [1]), pass(2), ...win(1, [2]), ...win(1, [3])]),
    scenario('ended-poorest-tie', '终局 · 两位最穷玩家同时逐出', 18,
        [pass(0), ...win(0, [1]), pass(0), bid(1, [1]), pass(2), ...win(1, [2]), pass(1), bid(2, [3]), pass(0)]),
    scenario('ended-tied-winners', '终局 · 两位幸存者并列胜出', 18,
        [pass(0), ...win(0, [1]), ...win(0, [2]), ...win(0, [3]), ...win(0, [4])]),
    scenario('ended-all-cast-out', '终局 · 所有人现金相同，全部逐出', 18,
        [0, 0, 1, 2, 0, 1, 2, 0, 1].map(pass)),
];
