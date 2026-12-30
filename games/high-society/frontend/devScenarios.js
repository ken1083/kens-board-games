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
// The other scenarios need their exact deck: another seed would break the replay or the state in the label.
const seedableIds = new Set(['committed-bid', 'long-bid-combinations', 'five-player-bidding']);
const winForCount = (seat, cards, count) => [bid(seat, cards), ...Array.from({ length: count - 1 }, (_, i) => pass((seat + i + 1) % count))];
const winFive = (seat, cards) => [bid(seat, cards), ...[1, 2, 3, 4].map(offset => pass((seat + offset) % 5))];
// Seeds 7/241 put Passé and prestige in different rounds; both reach the same four public states.
const showcaseStart = [...winFive(0, [1]), pass(0), pass(1), bid(2, [1]), pass(3), pass(4)];
const showcaseEnd = [pass(2), bid(3, [1]), pass(4), pass(0), pass(1), bid(3, [2, 4]), bid(4, [8, 10])];
const mixedNormalActions = [...showcaseStart, ...winFive(2, [2]), ...winFive(2, [3]), pass(2), ...showcaseEnd];

const meta = {
    'mixed-normal': {
        stage: 'mid', topics: ['layout', 'rules'],
        description: {
            en: 'Five players in four table states: status cards with a bid, status cards only, a bid only, and nothing yet. Luxury 6 is up for auction, the highest bid is $18,000 and seat 1 acts next.',
            'zh-CN': '五名玩家，四种桌面状态：有身份牌也有出价、只有身份牌、只有出价、两样都没有。正在竞拍奢侈品 6，最高出价 $18,000，轮到 1 号座位。',
            'zh-TW': '五名玩家，四種桌面狀態：有身分牌也有出價、只有身分牌、只有出價、兩樣都沒有。正在競標奢侈品 6，最高出價 $18,000，輪到 1 號座位。',
        },
    },
    'mixed-reverse': {
        stage: 'mid', topics: ['layout', 'rules'],
        description: {
            en: 'The same four table states in a reverse auction for Scandale. The highest bid is $18,000 and seat 1 acts next. Three green cards are out, so the next one ends the game.',
            'zh-CN': '同样四种桌面状态，换成丑闻牌的逆向竞拍。最高出价 $18,000，轮到 1 号座位。绿牌已翻开三张，再翻一张就结束。',
            'zh-TW': '同樣四種桌面狀態，換成醜聞牌的逆向競標。最高出價 $18,000，輪到 1 號座位。綠牌已翻開三張，再翻一張就結束。',
        },
    },
    'crowded-tableau': {
        stage: 'mid', topics: ['layout'],
        description: {
            en: 'Seat 3 owns five status cards and has bid its last seven chips, $75,000. Check that the cards and chips wrap without overlapping.',
            'zh-CN': '3 号座位有五张身份牌，并把最后七枚筹码共 $75,000 全部出价。检查牌和筹码换行后不会重叠。',
            'zh-TW': '3 號座位有五張身分牌，並把最後七枚籌碼共 $75,000 全部出價。檢查牌和籌碼換行後不會重疊。',
        },
    },
    opening: {
        stage: 'opening', topics: ['layout'],
        description: {
            en: 'The first auction of a new game. Luxury 5 is up, nobody has bid, and every player holds all 11 chips, $106,000.',
            'zh-CN': '新一局的第一轮竞拍。翻开的是奢侈品 5，还没有人出价，每人都持有全部 11 枚筹码，共 $106,000。',
            'zh-TW': '新一局的第一輪競標。翻開的是奢侈品 5，還沒有人出價，每人都持有全部 11 枚籌碼，共 $106,000。',
        },
    },
    'normal-win': {
        stage: 'opening', topics: ['rules'],
        description: {
            en: 'Seat 1 bids $8,000, everyone else passes, and seat 1 wins Luxury 8. Step through the frames to check the payment and the next card.',
            'zh-CN': '1 号座位出价 $8,000，其他人全部退场，1 号赢得奢侈品 8。逐帧检查付款和翻开下一张牌。',
            'zh-TW': '1 號座位出價 $8,000，其他人全部退場，1 號贏得奢侈品 8。逐格檢查付款和翻開下一張牌。',
        },
    },
    'committed-bid': {
        stage: 'opening', topics: ['rules'],
        description: {
            en: 'Seats 1 to 3 have bid $3,000, $4,000 and $6,000. Seat 1 can only add chips or pass, because chips already bid cannot be taken back or swapped. With four or five players, seat 4 acts first.',
            'zh-CN': '1 至 3 号座位分别出价 $3,000、$4,000 和 $6,000。1 号只能追加筹码或退场，已出的筹码不能收回或替换。四人或五人局会先轮到 4 号。',
            'zh-TW': '1 至 3 號座位分別出價 $3,000、$4,000 和 $6,000。1 號只能追加籌碼或退場，已出的籌碼不能收回或替換。四人或五人局會先輪到 4 號。',
        },
    },
    'long-bid-combinations': {
        stage: 'opening', topics: ['layout'],
        description: {
            en: 'Seats 1 to 3 have bid six, three and two chips: $24,000, $37,000 and $45,000. Check that rows with many chips wrap cleanly.',
            'zh-CN': '1 至 3 号座位分别用六枚、三枚和两枚筹码出价：$24,000、$37,000 和 $45,000。检查筹码较多时换行是否整齐。',
            'zh-TW': '1 至 3 號座位分別用六枚、三枚和兩枚籌碼出價：$24,000、$37,000 和 $45,000。檢查籌碼較多時換行是否整齊。',
        },
    },
    'passed-waiting': {
        stage: 'opening', topics: ['rules'],
        description: {
            en: 'Seat 1 bid $8,000, then passed and got it back. The others are still bidding for Luxury 5, so seat 1 waits with its buttons disabled.',
            'zh-CN': '1 号座位出价 $8,000 后退场，筹码已退回。其他人还在竞拍奢侈品 5，1 号只能等待，按钮保持禁用。',
            'zh-TW': '1 號座位出價 $8,000 後退場，籌碼已退回。其他人還在競標奢侈品 5，1 號只能等待，按鈕維持停用。',
        },
    },
    'reverse-faux-pas': {
        stage: 'opening', topics: ['rules'],
        description: {
            en: 'A new game that opens with a reverse auction for Faux Pas. The first player to pass takes the card, and everyone else pays their bid.',
            'zh-CN': '新一局以失礼牌的逆向竞拍开始。最先退场的人拿走这张牌，其他人支付自己的出价。',
            'zh-TW': '新一局以失禮牌的逆向競標開始。最先退場的人拿走這張牌，其他人支付自己的出價。',
        },
    },
    'reverse-passe': {
        stage: 'opening', topics: ['rules'],
        description: {
            en: 'A reverse auction for Passé, which subtracts 5 from Luxury points. Seats 1 to 3 have bid $4,000, $6,000 and $8,000. Whoever passes first takes the card and gets their own bid back.',
            'zh-CN': '过气牌的逆向竞拍，拿到的人奢侈品总分减 5。1 至 3 号座位分别出价 $4,000、$6,000 和 $8,000。最先退场的人拿走这张牌，并取回自己的出价。',
            'zh-TW': '過氣牌的逆向競標，拿到的人奢侈品總分減 5。1 至 3 號座位分別出價 $4,000、$6,000 和 $8,000。最先退場的人拿走這張牌，並取回自己的出價。',
        },
    },
    'reverse-scandale': {
        stage: 'opening', topics: ['rules'],
        description: {
            en: 'A reverse auction for Scandale, which halves the final status. It is also the first of the four green cards. Nobody has bid yet.',
            'zh-CN': '丑闻牌的逆向竞拍，拿到的人最终身价减半。它也是四张绿牌中的第一张。还没有人出价。',
            'zh-TW': '醜聞牌的逆向競標，拿到的人最終身價減半。它也是四張綠牌中的第一張。還沒有人出價。',
        },
    },
    'faux-pas-pending': {
        stage: 'mid', topics: ['rules'],
        description: {
            en: 'Seat 1 passed first and took Faux Pas while owning no Luxury card, so its next Luxury card will be discarded. Luxury 6 is now up for auction.',
            'zh-CN': '1 号座位最先退场拿到失礼牌，但手上没有奢侈品，所以下一张拿到的奢侈品会作废。现在竞拍的是奢侈品 6。',
            'zh-TW': '1 號座位最先退場拿到失禮牌，但手上沒有奢侈品，所以下一張拿到的奢侈品會作廢。現在競標的是奢侈品 6。',
        },
    },
    'faux-pas-voided': {
        stage: 'mid', topics: ['rules'],
        description: {
            en: 'Seat 1 took Faux Pas, then paid $1,000 for Luxury 6. That card was discarded, so seat 1 owns nothing and the penalty is used up.',
            'zh-CN': '1 号座位拿到失礼牌后，用 $1,000 赢得奢侈品 6。这张牌随即作废，所以 1 号没有任何身份牌，失礼的效果也已用掉。',
            'zh-TW': '1 號座位拿到失禮牌後，用 $1,000 贏得奢侈品 6。這張牌隨即作廢，所以 1 號沒有任何身分牌，失禮的效果也已用掉。',
        },
    },
    'faux-pas-lowest': {
        stage: 'mid', topics: ['rules'],
        description: {
            en: 'Seat 1 owned Luxury 2 and Luxury 8 when it took Faux Pas. The 2 was discarded automatically and the 8 stayed.',
            'zh-CN': '1 号座位持有奢侈品 2 和 8 时拿到失礼牌。面值 2 的自动弃掉，8 保留。',
            'zh-TW': '1 號座位持有奢侈品 2 和 8 時拿到失禮牌。面額 2 的自動棄掉，8 保留。',
        },
    },
    'faux-pas-one': {
        stage: 'mid', topics: ['rules'],
        description: {
            en: 'Seat 1 passed first on Faux Pas and lost its only Luxury card, the 2. Seats 2 and 3 paid their bids of $2,000 and $3,000.',
            'zh-CN': '1 号座位最先退场拿到失礼牌，失去唯一的奢侈品 2。2 号和 3 号各付出价 $2,000 和 $3,000。',
            'zh-TW': '1 號座位最先退場拿到失禮牌，失去唯一的奢侈品 2。2 號和 3 號各付出價 $2,000 和 $3,000。',
        },
    },
    'faux-pas-many': {
        stage: 'mid', topics: ['rules', 'layout'],
        description: {
            en: 'Seat 1 owned six Luxury cards, a Prestige card and Scandale when it took Faux Pas. Only the lowest Luxury card was discarded, and the other seven cards stayed.',
            'zh-CN': '1 号座位持有六张奢侈品、一张声望牌和丑闻牌时拿到失礼牌。只弃掉面值最低的奢侈品，其余七张保留。',
            'zh-TW': '1 號座位持有六張奢侈品、一張聲望牌和醜聞牌時拿到失禮牌。只棄掉面額最低的奢侈品，其餘七張保留。',
        },
    },
    'faux-pas-last-green': {
        stage: 'end', topics: ['rules'],
        description: {
            en: 'Seat 1 takes Faux Pas and loses its lowest Luxury card, then the fourth green card ends the game at once. Seat 1 has the highest status but the least cash, so it is eliminated.',
            'zh-CN': '1 号座位拿到失礼牌，弃掉最低的奢侈品，接着翻开第四张绿牌，游戏立即结束。1 号身价最高，但现金最少，因此被逐出。',
            'zh-TW': '1 號座位拿到失禮牌，棄掉最低的奢侈品，接著翻開第四張綠牌，遊戲立即結束。1 號身價最高，但現金最少，因此被淘汰。',
        },
    },
    'five-player-bidding': {
        stage: 'opening', topics: ['layout'],
        description: {
            en: 'All five players have bid, from $8,000 to $20,000, and seat 1 acts next. Check that the long names of seats 4 and 5 leave room for the chips.',
            'zh-CN': '五名玩家都已出价，从 $8,000 到 $20,000，轮到 1 号座位。检查 4 号和 5 号的长名字不会挤掉筹码。',
            'zh-TW': '五名玩家都已出價，從 $8,000 到 $20,000，輪到 1 號座位。檢查 4 號和 5 號的長名字不會擠掉籌碼。',
        },
    },
    'five-player-tableau': {
        stage: 'mid', topics: ['layout'],
        description: {
            en: 'Every player owns at least one Luxury card and has bid for a Prestige card. The highest bid is $12,000 and seat 1 acts next.',
            'zh-CN': '每名玩家都至少有一张奢侈品，并已为声望牌出价。最高出价 $12,000，轮到 1 号座位。',
            'zh-TW': '每名玩家都至少有一張奢侈品，並已為聲望牌出價。最高出價 $12,000，輪到 1 號座位。',
        },
    },
    'empty-wallet': {
        stage: 'mid', topics: ['rules'],
        description: {
            en: 'Seat 1 spent all 11 chips, $106,000, on Luxury 8. It cannot bid for Luxury 9, but can still pass.',
            'zh-CN': '1 号座位用全部 11 枚筹码共 $106,000 买下奢侈品 8。它无法竞拍奢侈品 9，但仍可退场。',
            'zh-TW': '1 號座位用全部 11 枚籌碼共 $106,000 買下奢侈品 8。它無法競標奢侈品 9，但仍可退場。',
        },
    },
    'committed-empty-wallet': {
        stage: 'mid', topics: ['rules'],
        description: {
            en: 'A reverse auction for Faux Pas. Seat 1 has bid its last chip, $3,000, so it cannot raise. Passing takes the card and returns the $3,000.',
            'zh-CN': '失礼牌的逆向竞拍。1 号座位已出最后一枚筹码 $3,000，无法再加价。退场会拿走这张牌，并取回 $3,000。',
            'zh-TW': '失禮牌的逆向競標。1 號座位已出最後一枚籌碼 $3,000，無法再加價。退場會拿走這張牌，並取回 $3,000。',
        },
    },
    'three-green': {
        stage: 'mid', topics: ['rules'],
        description: {
            en: 'Three green cards are out and a Prestige card is up for auction, with seat 1 to act. In Live, finish this auction to reveal the fourth green card and end the game.',
            'zh-CN': '绿牌已翻开三张，正在竞拍声望牌，轮到 1 号座位。在实战模式完成这轮竞拍，就会翻开第四张绿牌并结束游戏。',
            'zh-TW': '綠牌已翻開三張，正在競標聲望牌，輪到 1 號座位。在實戰模式完成這輪競標，就會翻開第四張綠牌並結束遊戲。',
        },
    },
    'ended-winner': {
        stage: 'end', topics: ['rules'],
        description: {
            en: 'Seat 2 has the highest status, 4, but the least cash, so it is eliminated. Seat 1 wins with a status of 2.5.',
            'zh-CN': '2 号座位身价最高，为 4，但现金最少，因此被逐出。1 号以身价 2.5 获胜。',
            'zh-TW': '2 號座位身價最高，為 4，但現金最少，因此被淘汰。1 號以身價 2.5 獲勝。',
        },
    },
    'ended-poorest-tie': {
        stage: 'end', topics: ['rules'],
        description: {
            en: 'Seats 2 and 3 tie for the least cash, $103,000, so both are eliminated. Seat 1 is the only one left and wins.',
            'zh-CN': '2 号和 3 号座位的现金同为最少的 $103,000，两人一起被逐出。只剩 1 号，直接获胜。',
            'zh-TW': '2 號和 3 號座位的現金同為最少的 $103,000，兩人一起被淘汰。只剩 1 號，直接獲勝。',
        },
    },
    'ended-tied-winners': {
        stage: 'end', topics: ['rules'],
        description: {
            en: 'Seat 1 has the least cash and is eliminated. Seats 2 and 3 have equal status and cash and own no Luxury cards, so they share the win.',
            'zh-CN': '1 号座位现金最少，被逐出。2 号和 3 号身价、现金都相同，也都没有奢侈品，因此并列胜出。',
            'zh-TW': '1 號座位現金最少，被淘汰。2 號和 3 號身價、現金都相同，也都沒有奢侈品，因此共同獲勝。',
        },
    },
    'ended-five-player': {
        stage: 'end', topics: ['rules', 'layout'],
        description: {
            en: 'Seat 1 has the least cash and is eliminated. Seats 2 to 5 tie on everything and share the win. Check that long names fit in the rankings.',
            'zh-CN': '1 号座位现金最少，被逐出。2 至 5 号各项都相同，四人并列胜出。检查排名里能放下长名字。',
            'zh-TW': '1 號座位現金最少，被淘汰。2 至 5 號各項都相同，四人共同獲勝。檢查排名裡能放下長名字。',
        },
    },
    'ended-tie-cash': {
        stage: 'end', topics: ['rules'],
        description: {
            en: 'Seat 3 has the least cash and is eliminated. Seats 1 and 2 both have a status of 1, so cash decides and seat 2 wins with $81,000 against $58,000.',
            'zh-CN': '3 号座位现金最少，被逐出。1 号和 2 号身价同为 1，改比现金，2 号以 $81,000 胜过 $58,000。',
            'zh-TW': '3 號座位現金最少，被淘汰。1 號和 2 號身價同為 1，改比現金，2 號以 $81,000 勝過 $58,000。',
        },
    },
    'ended-tie-highest-luxury': {
        stage: 'end', topics: ['rules'],
        description: {
            en: 'Seat 2 has the least cash and is eliminated. Seats 1 and 3 tie on status, 6, and cash, $74,000. The highest single Luxury card decides, so seat 3 wins with a 3 against a 2.',
            'zh-CN': '2 号座位现金最少，被逐出。1 号和 3 号身价同为 6，现金同为 $74,000。改比最高单张奢侈品，3 号以 3 胜过 2。',
            'zh-TW': '2 號座位現金最少，被淘汰。1 號和 3 號身價同為 6，現金同為 $74,000。改比最高單張奢侈品，3 號以 3 勝過 2。',
        },
    },
    'ended-all-cast-out': {
        stage: 'end', topics: ['rules'],
        description: {
            en: 'Nobody ever bid, so all three players still hold $106,000. They tie for the least cash, everyone is eliminated and nobody wins.',
            'zh-CN': '全程没有人出价，三人都还有 $106,000。大家并列现金最少，全部被逐出，没有胜者。',
            'zh-TW': '全程沒有人出價，三人都還有 $106,000。大家並列現金最少，全部被淘汰，沒有勝者。',
        },
    },
    'ended-tie-no-luxury': {
        stage: 'end', topics: ['rules'],
        description: {
            en: 'Seat 1 has the least cash and is eliminated. Seats 2 and 3 tie on status, 0, and cash, $106,000. Seat 3 wins because it owns Luxury 5 and seat 2 owns no Luxury card.',
            'zh-CN': '1 号座位现金最少，被逐出。2 号和 3 号身价同为 0，现金同为 $106,000。3 号有奢侈品 5，2 号没有奢侈品，因此 3 号获胜。',
            'zh-TW': '1 號座位現金最少，被淘汰。2 號和 3 號身價同為 0，現金同為 $106,000。3 號有奢侈品 5，2 號沒有奢侈品，因此 3 號獲勝。',
        },
    },
};

function scenario(id, label, rngSeed, actions = [], settings = {}, extra = {}) {
    const variable = variableIds.has(id);
    const count = extra.seats?.length ?? seats.length;
    const withSeq = list => list.map((action, actionSeq) => ({
        ...action, payload: { ...action.payload, actionSeq },
    }));
    return {
        id, label, ...meta[id], ...(seedableIds.has(id) && { seedable: true }), seats: variable ? fiveSeats : seats,
        playerCount: variable
            ? { min: 3, max: 5, default: 3 }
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
    scenario('mixed-normal', { en: 'Normal bidding · four card/bid states · live', 'zh-CN': '普通竞拍 · 四种牌组/出价状态 · 实战可操作', 'zh-TW': '普通競標 · 四種牌組/出價狀態 · 實戰可操作' }, 7,
        mixedNormalActions, {}, {
            seats: fiveSeats, bots: { ...openingBots, 3: { onMyTurn: 'minimal' }, 4: { onMyTurn: 'minimal' } },
        }),
    scenario('mixed-reverse', { en: 'Reverse bidding · four card/bid states · live', 'zh-CN': '逆向竞拍 · 四种牌组/出价状态 · 实战可操作', 'zh-TW': '逆向競標 · 四種牌組/出價狀態 · 實戰可操作' }, 241,
        [...showcaseStart, pass(2), ...winFive(2, [2]), ...winFive(2, [3]), ...showcaseEnd], {}, {
            seats: fiveSeats, bots: { ...openingBots, 3: { onMyTurn: 'minimal' }, 4: { onMyTurn: 'minimal' } },
        }),
    scenario('crowded-tableau', { en: 'Crowded tableau · 5 status cards, 7 bid chips', 'zh-CN': '拥挤牌桌 · 同人 5 张身份牌与 7 枚出价筹码', 'zh-TW': '擁擠牌桌 · 同一玩家 5 張身分牌與 7 枚出價籌碼' }, 7,
        [...mixedNormalActions, pass(0), pass(1), bid(2, [25]), pass(3), pass(4), bid(2, [4, 6, 8, 10, 12, 15, 20])], {}, { seats: fiveSeats }),
    scenario('opening', { en: 'Opening · luxury 5 · live', 'zh-CN': '开局 · 奢侈品 5 · 实战可操作', 'zh-TW': '開局 · 奢侈品 5 · 實戰可操作' }, 1, [], {}, { bots: allBots }),
    scenario('normal-win', { en: 'Normal scoring · luxury 8 for $8,000', 'zh-CN': '正常结算 · 以 $8,000 获得奢侈品 8', 'zh-TW': '正常結算 · 以 $8,000 獲得奢侈品 8' }, 2, ({ seats }) => winForCount(0, [8], seats.length)),
    scenario('committed-bid', { en: 'Committed bid · added chips cannot be taken back', 'zh-CN': '已出价 · 追加金额不能收回原筹码', 'zh-TW': '已出價 · 追加金額不能收回原籌碼' }, 1,
        [bid(0, [1, 2]), bid(1, [4]), bid(2, [6])], {}, { bots: allBots }),
    scenario('long-bid-combinations', { en: 'Public bids · bids of several chips', 'zh-CN': '公开出价 · 多枚筹码组合', 'zh-TW': '公開出價 · 多枚籌碼組合' }, 1,
        [bid(0, [1, 2, 3, 4, 6, 8]), bid(1, [10, 12, 15]), bid(2, [20, 25])]),
    scenario('passed-waiting', { en: 'Passed · refunded, waiting for others', 'zh-CN': '已退场 · 退款后等待其他玩家', 'zh-TW': '已退場 · 退款後等待其他玩家' }, 1,
        ({ seats }) => [bid(0, [8]), bid(1, [10]), bid(2, [12]), ...[15, 20].slice(0, seats.length - 3).map((value, i) => bid(i + 3, [value])), pass(0)]),
    scenario('reverse-faux-pas', { en: 'Reverse · Faux Pas opening', 'zh-CN': '逆向 · 失礼开局', 'zh-TW': '逆向 · 失禮開局' }, 17, [], {}, { bots: allBots }),
    scenario('reverse-passe', { en: 'Reverse · Passé -5 · bid placed', 'zh-CN': '逆向 · 过气 -5 · 已出价', 'zh-TW': '逆向 · 過氣 -5 · 已出價' }, 10,
        [bid(0, [4]), bid(1, [6]), bid(2, [8])]),
    scenario('reverse-scandale', { en: 'Reverse · Scandale ×½ · first green card', 'zh-CN': '逆向 · 丑闻 ×½ · 第一张绿牌', 'zh-TW': '逆向 · 醜聞 ×½ · 第一張綠牌' }, 3),
    scenario('faux-pas-pending', { en: 'Faux Pas · voids next card if no luxury', 'zh-CN': '失礼 · 无奢侈品时作废下一张', 'zh-TW': '失禮 · 無奢侈品時作廢下一張' }, 17, [pass(0)]),
    scenario('faux-pas-voided', { en: 'Faux Pas · next luxury voided', 'zh-CN': '失礼 · 下一张奢侈品已作废', 'zh-TW': '失禮 · 下一張奢侈品已作廢' }, 17,
        [pass(0), ...win(0, [1])]),
    scenario('faux-pas-lowest', { en: 'Faux Pas · auto-discard 2, keep 8', 'zh-CN': '失礼 · 自动弃 2，保留 8', 'zh-TW': '失禮 · 自動棄 2，保留 8' }, 132, [...ownTwo, pass(0)]),
    scenario('faux-pas-one', { en: 'Faux Pas · only luxury discarded · others paid', 'zh-CN': '失礼 · 唯一奢侈品已弃掉 · 已结算他人付款', 'zh-TW': '失禮 · 唯一奢侈品已棄掉 · 已結算他人付款' }, 132,
        [...win(0, [1]), pass(0), bid(1, [1]), pass(2), bid(1, [2]), bid(2, [3]), pass(0)], {}, { bots: openingBots }),
    scenario('faux-pas-many', { en: 'Faux Pas · six luxuries, lowest discarded · 5 players', 'zh-CN': '失礼 · 六张奢侈品自动弃最低 · 保留两张其他牌 · 五人', 'zh-TW': '失禮 · 六張奢侈品自動棄最低 · 保留兩張其他牌 · 五人' }, 27,
        [...winFive(0, [1]), ...winFive(0, [2]), pass(0), ...winFive(0, [3]), ...winFive(0, [4]), ...winFive(0, [6]), ...winFive(0, [8]), ...winFive(0, [10]), pass(0)],
        {}, { seats: fiveSeats, bots: { ...openingBots, 3: { onMyTurn: 'minimal' }, 4: { onMyTurn: 'minimal' } } }),
    scenario('faux-pas-last-green', { en: 'Faux Pas · discard lowest, 4th green ends game', 'zh-CN': '失礼 · 自动弃最低后第四张绿牌立即终局', 'zh-TW': '失禮 · 自動棄最低後第四張綠牌立即終局' }, 29,
        [...win(0, [1]), ...win(0, [2]), ...win(0, [3]), ...win(0, [4]), ...win(0, [6]), ...win(0, [8]), ...win(0, [10]), ...win(0, [12]), pass(0), ...win(0, [15]), ...win(0, [20]), pass(0)],
        {}, { bots: openingBots }),
    scenario('five-player-bidding', { en: 'Five players · all bid · long names', 'zh-CN': '五人局 · 全员已出价 · 长名字', 'zh-TW': '五人局 · 全員已出價 · 長名字' }, 1,
        [bid(0, [8]), bid(1, [10]), bid(2, [12]), bid(3, [15]), bid(4, [20])], {}, {
            seats: fiveSeats,
        }),
    scenario('five-player-tableau', { en: 'Five-player full tableau · status cards, added bids · live', 'zh-CN': '五人完整牌桌 · 身份牌与追加出价 · 实战可操作', 'zh-TW': '五人完整牌桌 · 身分牌與追加出價 · 實戰可操作' }, 45, [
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
    scenario('empty-wallet', { en: 'Wallet empty · can still pass', 'zh-CN': '钱已用尽 · 仍能退场', 'zh-TW': '錢已用盡 · 仍能退場' }, 2, win(0, MONEY_DECK)),
    scenario('committed-empty-wallet', { en: 'No chips left · $3,000 bid can be refunded', 'zh-CN': '无可用筹码 · 已出 $3,000 可退还', 'zh-TW': '無可用籌碼 · 已出 $3,000 可退還' }, 1,
        [...win(0, MONEY_DECK.filter(value => value !== 3)), bid(0, [3]), bid(1, [4]), bid(2, [6])], {}, { bots: openingBots }),
    scenario('three-green', { en: 'Three green cards · next green ends game', 'zh-CN': '三张绿牌 · 下一张绿牌立即结束', 'zh-TW': '三張綠牌 · 下一張綠牌立即結束' }, 18,
        [pass(0), ...win(0, [1]), ...win(0, [2]), ...win(0, [3])], {}, { bots: openingBots }),
    scenario('ended-winner', { en: 'Game over · highest status eliminated, seat 1 wins', 'zh-CN': '终局 · 身价最高者被逐出，1 号胜出', 'zh-TW': '終局 · 身價最高者被淘汰，1 號勝出' }, 18,
        [pass(0), ...win(0, [1]), pass(0), bid(1, [1]), pass(2), ...win(1, [2]), ...win(1, [3])]),
    scenario('ended-poorest-tie', { en: 'Game over · two poorest eliminated together', 'zh-CN': '终局 · 两位最穷玩家同时逐出', 'zh-TW': '終局 · 兩位最窮玩家同時淘汰' }, 18,
        [pass(0), ...win(0, [1]), pass(0), bid(1, [1]), pass(2), ...win(1, [2]), pass(1), bid(2, [3]), pass(0)]),
    scenario('ended-tied-winners', { en: 'Game over · two survivors tie for the win', 'zh-CN': '终局 · 两位幸存者并列胜出', 'zh-TW': '終局 · 兩位未淘汰玩家共同獲勝' }, 18,
        [pass(0), ...win(0, [1]), ...win(0, [2]), ...win(0, [3]), ...win(0, [4])]),
    scenario('ended-five-player', { en: 'Game over · five players, long names · four tie', 'zh-CN': '终局 · 五人长姓名 · 四位幸存者并列胜出', 'zh-TW': '終局 · 五人長姓名 · 四位未淘汰玩家共同獲勝' }, 18,
        [pass(0), ...winFive(0, [1]), ...winFive(0, [2]), ...winFive(0, [3]), ...winFive(0, [4])], {}, { seats: fiveSeats }),
    scenario('ended-tie-cash', { en: 'Game over · status 1 tie · $81,000 beats $58,000', 'zh-CN': '终局 · 身价同为 1 · $81,000 胜过 $58,000', 'zh-TW': '終局 · 身價同為 1 · $81,000 勝過 $58,000' }, 1174, [
        bid(0, [12]), pass(1), bid(2, [25]), pass(0), ...win(2, [6]), pass(2),
        bid(0, [3]), bid(1, [15]), pass(0), bid(1, [10]), bid(2, [20]), pass(0),
        pass(0), pass(1), pass(2), bid(0, [8]), bid(1, [20]), bid(0, [25]), bid(1, [25]), bid(0, [15]), pass(1),
    ]),
    scenario('ended-tie-highest-luxury', { en: 'Game over · status 6 / $74,000 tie · single 3 beats 2', 'zh-CN': '终局 · 身价 6 / 现金 $74,000 相同 · 单张 3 胜过 2', 'zh-TW': '終局 · 身價 6 / 現金 $74,000 相同 · 單張 3 勝過 2' }, 2163, [
        ...win(0, [4]), pass(0), ...win(0, [20]), pass(0), bid(1, [6]), pass(2), pass(1),
        bid(2, [20]), bid(0, [25]), bid(2, [12]), pass(0), bid(2, [1]), pass(0),
        bid(1, [20]), pass(2), pass(1), pass(2), pass(0), bid(1, [8]), pass(2), pass(1),
        bid(1, [4]), pass(2), bid(0, [8]), pass(1), pass(0), pass(1), pass(2), pass(0), pass(1),
    ]),
    scenario('ended-all-cast-out', { en: 'Game over · equal cash, everyone eliminated', 'zh-CN': '终局 · 所有人现金相同，全部逐出', 'zh-TW': '終局 · 所有人現金相同，全部淘汰' }, 18,
        [0, 0, 1, 2, 0, 1, 2, 0, 1].map(pass)),
    scenario('ended-tie-no-luxury', { en: 'Game over · tie · luxury 5 beats none', 'zh-CN': '终局 · 身价和现金相同 · 奢侈品 5 胜过无奢侈品', 'zh-TW': '終局 · 身價和現金相同 · 奢侈品 5 勝過無奢侈品' }, 15121, [
        pass(0), pass(1), pass(2), pass(2), pass(0), pass(1), pass(2),
        bid(0, [1]), pass(1), pass(2), pass(0), pass(1),
    ]),
];
