// Battle Line · unified dev scenarios (replaces previewState.js).
// Discovered by platform/web/src/lib/dev/devRegistry.js. Reachable situations
// use `seed.replay` (valid-by-construction); contrived/terminal boards use a
// literal `seed.state` factory. Live fixtures use paused or one-step bots.
import { ACTION_TYPES, FLAG_STATUS, FLAG_ENVIRONMENT, TACTICS_CARDS } from '../shared/constants.js';
import { getAllCards } from '../shared/validators.js';

const troop = (suit, value) => ({ id: `${suit}-${value}`, suit, value });

// Conserved-card fixtures for individual keyboard steps, not match replays.
function keyboardState({ ids: [A, B] }, id) {
    const classic = id === 'keyboard-classic' || id === 'keyboard-discard';
    const troopDeck = getAllCards();
    const take = (suit, value) => troopDeck.splice(troopDeck.findIndex(card => card.suit === suit && card.value === value), 1)[0];
    const handA = classic ? Array.from({ length: 7 }, (_, i) => take('Purple', i + 1))
        : [take('Purple', 2), ...['SCOUT', 'REDEPLOY', 'DESERTER', 'TRAITOR', 'ALEXANDER', 'FOG'].map(name => TACTICS_CARDS[name])];
    const handB = Array.from({ length: 7 }, (_, i) => take('Teal', i + 1));
    const flags = Array.from({ length: 9 }, () => ({
        status: FLAG_STATUS.UNCLAIMED, environment: FLAG_ENVIRONMENT.NONE,
        claimedBy: null, completedOrder: [], cards: { [A]: [], [B]: [] },
    }));
    flags[0].cards[A] = [3, 4, 5].map(value => take('Black', value));
    flags[0].cards[B] = [8, 9].map(value => take('Green', value));
    flags[0].completedOrder = [A];
    flags[1].cards[A] = [take('Black', 1)];
    flags[1].cards[B] = [1, 2].map(value => take('Green', value));
    const state = {
        mode: classic ? 'CLASSIC' : 'TACTICS', phase: 'PLAYING',
        subPhase: id === 'keyboard-claiming' ? 'CLAIMING' : 'PLAYING', turn: A,
        troopDeck, tacticsDeck: classic ? [] : Object.values(TACTICS_CARDS).filter(card => !handA.includes(card)),
        flags, discardPile: [take('Green', 7), take('Green', 10)], winner: null,
        players: {
            [A]: { id: A, name: '红方 You', color: '#dc2626', hand: handA, claimedCount: 0, claimChances: 3, tacticsPlayed: 0, usedLeader: false },
            [B]: { id: B, name: '蓝方 Opp', color: '#2563eb', hand: handB, claimedCount: 0, claimChances: 3, tacticsPlayed: 0, usedLeader: false },
        },
        message: '键盘操作验证局面。',
    };
    if (id === 'keyboard-discard') {
        for (const flag of flags) {
            flag.cards[A].push(...troopDeck.splice(0, 3 - flag.cards[A].length));
            flag.completedOrder = [A];
        }
    }
    const guile = {
        'keyboard-redeploy': ['REDEPLOY', 'SELECT_SOURCE'],
        'keyboard-deserter': ['DESERTER', 'SELECT_TARGET'],
        'keyboard-traitor': ['TRAITOR', 'SELECT_SOURCE'],
        'keyboard-scout-drawing': ['SCOUT', 'DRAWING'],
    }[id];
    if (guile) {
        const [type, step] = guile;
        state.discardPile.push(handA.splice(handA.findIndex(card => card.id === type), 1)[0]);
        state.players[A].tacticsPlayed = 1;
        state.subPhase = 'RESOLVING_GUILE';
        state.guileAction = { type, step };
    }
    return state;
}

// Conserved ending fixtures, not complete-match replays.
function endingState({ ids: [A, B] }, situation) {
    const pool = getAllCards();
    const take = (suit, values) => values.map(value => pool.splice(
        pool.findIndex(card => card.suit === suit && card.value === value), 1)[0]);
    const privateTurn = situation === 'private';
    const winningPlay = situation === 'winning-play';
    const drawn = situation === 'draw';
    const last = {
        status: FLAG_STATUS.UNCLAIMED, claimedBy: null,
        environment: privateTurn ? FLAG_ENVIRONMENT.NONE : FLAG_ENVIRONMENT.MUD,
        completedOrder: privateTurn || drawn ? [] : winningPlay ? [B] : [A],
        cards: {
            [A]: take('Black', privateTurn ? [1, 2] : winningPlay || drawn ? [3, 4, 5] : [3, 4, 5, 6]),
            [B]: take('Green', privateTurn ? [1, 2] : winningPlay ? [1, 2, 3, 4] : [1, 2, 3]),
        },
    };
    const handA = privateTurn ? [] : winningPlay ? take('Black', [6]) : [TACTICS_CARDS.SCOUT];
    const handB = privateTurn ? take('Purple', [9, 10]) : [];
    const owners = [A, B, B, A, B, A, A, B];
    const claimed = (owner, own, opponent) => ({
        status: owner === A ? FLAG_STATUS.P1_CLAIMED : FLAG_STATUS.P2_CLAIMED,
        claimedBy: owner, environment: FLAG_ENVIRONMENT.NONE, completedOrder: [owner, owner === A ? B : A],
        cards: { [A]: own, [B]: opponent },
    });
    // Several flag explanations fit in the same terminal fixture.
    const examples = privateTurn ? [] : [
        claimed(A, take('Orange', [7, 8, 9]), take('Pink', [1, 2, 4])),
        { ...claimed(B, take('Orange', [1, 2, 3]), take('Purple', [7, 8, 9])), environment: FLAG_ENVIRONMENT.FOG },
        claimed(B, take('Teal', [5, 6, 7]), take('Pink', [5, 6, 7])),
        {
            ...claimed(A, [...take('Purple', [4, 5]), TACTICS_CARDS.ALEXANDER], take('Green', [7])), claimMethod: 'proof', completedOrder: [A],
            // Blue's best formation projected when the claim was made; those 7s were still unseen then.
            claimProof: { rank: 'PHALANX', sum: 21, cards: [{ suit: 'Green', value: 7 }, { suit: 'Orange', value: 7 }, { suit: 'Pink', value: 7 }] },
        },
        claimed(B, take('Green', [5, 6, 8]), take('Pink', [8, 9, 10])),
        claimed(A, take('Black', [7, 8, 9]), [...take('Pink', [3]), ...take('Orange', [4]), ...take('Green', [9])]),
        claimed(A, take('Purple', [1, 2, 3]), [...take('Green', [10]), ...take('Black', [10]), ...take('Purple', [10])]),
        claimed(B, [...take('Teal', [4]), ...take('Orange', [5]), ...take('Purple', [6])], take('Teal', [1, 2, 3])),
    ];
    const flags = owners.map((owner, index) => examples[index] ?? claimed(owner, pool.splice(0, 3), pool.splice(0, 3)));
    const heldOrDeployedTactics = new Set([...handA, ...flags.flatMap(flag => Object.values(flag.cards).flat())]
        .filter(card => card.type).map(card => card.id));
    return {
        mode: 'TACTICS', phase: 'PLAYING', subPhase: privateTurn ? 'CLAIMING' : 'PLAYING', turn: A,
        winner: null, troopDeck: [], tacticsDeck: [], flags: [...flags, last],
        discardPile: [...pool, ...Object.values(TACTICS_CARDS).filter(card => !heldOrDeployedTactics.has(card.id))],
        players: {
            [A]: { id: A, name: '红方 You', color: '#dc2626', hand: handA, claimedCount: 4, claimChances: 0, tacticsPlayed: privateTurn ? 0 : 1, usedLeader: !privateTurn },
            [B]: { id: B, name: '蓝方 Opp', color: '#2563eb', hand: handB, claimedCount: 4, claimChances: 0, tacticsPlayed: 0, usedLeader: false },
        },
        message: privateTurn ? '结束回合，蓝方出牌并结束回合后，可检查自己的空手申领提示。'
            : winningPlay ? '打出最后一张手牌，完成泥泞战场的阵型并夺得第五面旗。'
                : drawn ? '双方各有四旗，第 9 面旗双方都未满员。弃掉最后一张手牌，即可查看平局。'
                    : '双方各有四旗，只有红方在第 9 面旗满员。弃掉最后一张手牌，即可查看牌耗尽结算。',
    };
}

// Seed 25 starts with seat 0 and Scout on top of the tactics deck.
const scoutDrawActions = [
    { seat: 0, type: ACTION_TYPES.PLAY_CARD, payload: { cardIndex: 0, flagIndex: 0 } },
    { seat: 0, type: ACTION_TYPES.DRAW_CARD, payload: { deckType: 'TACTICS' } },
    { seat: 0, type: ACTION_TYPES.END_TURN },
    { seat: 1, type: ACTION_TYPES.PLAY_CARD, payload: { cardIndex: 0, flagIndex: 0 } },
    { seat: 1, type: ACTION_TYPES.DRAW_CARD, payload: { deckType: 'TROOP' } },
    { seat: 1, type: ACTION_TYPES.END_TURN },
    { seat: 0, type: ACTION_TYPES.PLAY_GUILE, payload: { cardIndex: 6 } },
    { seat: 0, type: ACTION_TYPES.RESOLVE_GUILE, payload: { drawSet: { troop: 2, tactics: 1 } } },
];

export const presets = {
    turn: {
        'empty-turn-demo': (state, playerId) => {
            if (state.phase !== 'PLAYING') return null;
            if (state.subPhase === 'CLAIMING') return { type: ACTION_TYPES.END_TURN };
            if (state.subPhase !== 'PLAYING') return null;
            const cardIndex = state.players[playerId].hand.findIndex(card => !card.type);
            const flagIndex = state.flags.findIndex(flag => flag.status === FLAG_STATUS.UNCLAIMED && flag.cards[playerId].length < 3);
            return cardIndex >= 0 && flagIndex >= 0 ? { type: ACTION_TYPES.PLAY_CARD, payload: { cardIndex, flagIndex } } : null;
        },
    },
};

export const scenarios = [
    ...[
        ['mud-claim-blocked', { en: 'Mud claim · flush 23 fails (Live)', 'zh-CN': 'Mud 申领 · 同花 23 应失败（实战）', 'zh-TW': 'Mud 申領 · 同花 23 應失敗（實戰）' }, [2, 5, 7, 9]],
        ['mud-claim-valid', { en: 'Mud claim · flush 26 succeeds (Live)', 'zh-CN': 'Mud 申领 · 同花 26 应成功（实战）', 'zh-TW': 'Mud 申領 · 同花 26 應成功（實戰）' }, [2, 5, 9, 10]],
        ['morale-claim-proof', { en: 'Claim proof · Morale name in brackets (Live)', 'zh-CN': '申领证明 · 士气牌括号名称（实战）', 'zh-TW': '申領證明 · 士氣牌括號名稱（實戰）' }, [2, 5, 7, 9], 'ALEXANDER'],
    ].map(([id, label, values, morale]) => ({
        id, label,
        stage: 'mid',
        topics: ['rules'],
        description: morale ? {
            en: 'Select flag 1 and press Enter. The opponent has deployed Alexander and Black 5 is publicly discarded; Black 2/3/4 plus Black 5 (ALEXANDER) can still form a straight flush, blocking Red\'s flush-23 claim. Check the chat system note: only the Morale card name appears in brackets. Live opponent is paused; refresh to reset. Conserved static position, not a full match replay.',
            'zh-CN': '选中第 1 面旗并按 Enter。对手已部署 Alexander，黑 5 已公开弃置；仍可用黑 2/3/4 配 Black 5（ALEXANDER）组成同花顺，阻止红方同花 23 的申领。查看聊天系统说明，括号内只显示士气牌名字。实战模式中对手暂停；刷新重置。守恒静态局面，非完整对局回放。',
            'zh-TW': '選中第 1 面旗並按 Enter。對手已部署 Alexander，黑 5 已公開棄置；仍可用黑 2/3/4 配 Black 5（ALEXANDER）組成同花順，阻止紅方同花 23 的申領。查看聊天系統說明，括號內只顯示士氣牌名字。實戰模式中對手暫停；重新整理即重置。守恆靜態局面，非完整對局回放。',
        } : {
            en: 'Enter the claim phase, select flag 1 and confirm the claim. The opponent has Black 1 and the unseen cards include Black 4/6/8/10, which can complete a Black 1/6/8/10 flush of 25. Red flush 23 should fail and cost one chance; 26 should succeed. Live opponent is paused; refresh to reset. Conserved static position, not a full match replay.',
            'zh-CN': '进入申领阶段，选中第 1 面旗并确认申领。对手已有黑 1，未公开牌包含黑 4/6/8/10，可补成黑 1/6/8/10 的同花 25。红方同花 23 应失败并扣一次机会，26 应成功。实战模式中对手暂停；刷新重置。守恒静态局面，非完整对局回放。',
            'zh-TW': '進入申領階段，選中第 1 面旗並確認申領。對手已有黑 1，未公開牌包含黑 4/6/8/10，可補成黑 1/6/8/10 的同花 25。紅方同花 23 應失敗並扣一次機會，26 應成功。實戰模式中對手暫停；重新整理即重置。守恆靜態局面，非完整對局回放。',
        },
        seats: [{ name: '红方 You' }, { name: '蓝方（暂停）' }],
        bots: { 1: { onMyTurn: 'pause' } },
        seed: { state: ({ ids: [A, B] }) => {
            const pool = getAllCards();
            const take = (suit, value) => pool.splice(pool.findIndex(card => card.suit === suit && card.value === value), 1)[0];
            const own = values.map(value => take('Green', value));
            const opponent = morale ? [TACTICS_CARDS[morale]] : [take('Black', 1)];
            const unseen = morale
                ? [take('Black', 2), take('Black', 3), take('Black', 4), take('Orange', 1), take('Pink', 10), take('Teal', 8)]
                : [take('Black', 4), take('Black', 6), take('Black', 8), take('Black', 10), take('Orange', 1), take('Orange', 4), take('Orange', 9)];
            const handA = [unseen.pop()];
            const handB = unseen;
            const flags = Array.from({ length: 9 }, () => ({
                status: FLAG_STATUS.UNCLAIMED, environment: FLAG_ENVIRONMENT.NONE,
                claimedBy: null, completedOrder: [], cards: { [A]: [], [B]: [] },
            }));
            Object.assign(flags[0], { environment: FLAG_ENVIRONMENT.MUD, completedOrder: [A], cards: { [A]: own, [B]: opponent } });
            return {
                mode: 'TACTICS', phase: 'PLAYING', subPhase: 'CLAIMING', turn: A,
                troopDeck: [], tacticsDeck: [], flags, discardPile: [...pool, ...Object.values(TACTICS_CARDS).filter(card => card.id !== morale)], winner: null,
                players: {
                    [A]: { id: A, name: '红方 You', color: '#dc2626', hand: handA, claimedCount: 0, claimChances: 3, tacticsPlayed: 1, usedLeader: false },
                    [B]: { id: B, name: '蓝方（暂停）', color: '#2563eb', hand: handB, claimedCount: 0, claimChances: 3, tacticsPlayed: morale ? 1 : 0, usedLeader: Boolean(morale) },
                },
                message: morale ? '选中第 1 面旗并按 Enter，查看 Alexander 的取值如何显示在申领证明中。'
                    : `选中第 1 面旗并确认申领：红方同花 ${values.reduce((a, b) => a + b, 0)}，对手可能补成同花 25。`,
            };
        } },
    })),
    ...[
        ['empty-hand-claim', { en: 'Empty hand · private claim hint (Live)', 'zh-CN': '空手 · 私人申领提示（实战）', 'zh-TW': '空手 · 私人申領提示（實戰）' }, 'private'],
        ['exhaustion-win', { en: 'Decks exhausted · win on settlement (Live)', 'zh-CN': '牌已耗尽 · 结算获胜（实战）', 'zh-TW': '牌已耗盡 · 結算獲勝（實戰）' }, 'win'],
        ['exhaustion-draw', { en: 'Decks exhausted · draw (Live)', 'zh-CN': '牌已耗尽 · 和局（实战）', 'zh-TW': '牌已耗盡 · 和局（實戰）' }, 'draw'],
    ].map(([id, label, outcome]) => ({
        id, label,
        stage: 'end',
        topics: ['rules'],
        description: {
            private: {
                en: 'End the turn first; Blue plays a card and ends its turn automatically. Red has an empty hand and an empty deck, enters the claim phase and receives a private system hint.',
                'zh-CN': '先点结束回合；蓝方自动出一张牌并结束回合，红方空手且牌库已空，进入申领阶段并收到私人系统提示。',
                'zh-TW': '先點結束回合；藍方自動出一張牌並結束回合，紅方空手且牌庫已空，進入申領階段並收到私人系統提示。',
            },
            win: {
                en: 'Discard the last card in hand. Red has a full lane on the Mud flag 9 while Blue has only three cards and cannot draw, so settlement gives Red the fifth flag. Refresh to reset.',
                'zh-CN': '弃掉最后一张手牌。红方在第 9 面泥泞旗满员、蓝方只有三张且无法补牌，自动结算后红方夺得第五面旗。刷新可重置。',
                'zh-TW': '棄掉最後一張手牌。紅方在第 9 面泥濘旗陣型已滿、藍方只有三張且無法補牌，自動結算後紅方奪得第五面旗。重新整理即可重置。',
            },
            draw: {
                en: 'Discard the last card in hand. Neither side fills flag 9, so it stays undecided and the result dialog shows a draw. Refresh to reset.',
                'zh-CN': '弃掉最后一张手牌。第 9 面旗双方都未满员，旗帜保持未决，结果弹窗显示平局。刷新可重置。',
                'zh-TW': '棄掉最後一張手牌。第 9 面旗雙方陣型都未滿，旗幟保持未決，結果彈窗顯示和局。重新整理即可重置。',
            },
        }[outcome],
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        bots: { 1: { onMyTurn: outcome === 'private' ? 'empty-turn-demo' : 'pause' } },
        seed: { state: context => endingState(context, outcome) },
    })),
    {
        id: 'endgame-draw',
        label: { en: 'Endgame · draw', 'zh-CN': '终局 · 平局', 'zh-TW': '終局 · 和局' },
        description: {
            en: 'Static draw fixture matching the real engine settlement, for players and spectators to check the result and flag analysis.',
            'zh-CN': '与真实引擎结算结果一致的静态和局夹具，供双方与观众检查结果和旗帜分析。',
            'zh-TW': '與真實引擎結算結果一致的靜態和局夾具，供雙方與觀眾檢查結果和旗幟分析。',
        },
        stage: 'end',
        topics: ['rules', 'shared'],
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        seed: { state: context => {
            const state = endingState(context, 'draw');
            state.discardPile.push(state.players[context.ids[0]].hand.pop());
            state.subPhase = 'CLAIMING';
            state.phase = 'FINISHED';
            state.isDraw = true;
            state.result = { reason: 'draw' };
            state.message = '没有旗帜能再结算，也无人达成胜利条件，本局为平局。';
            state.messageDescriptor = { code: 'battleLine.draw', params: {} };
            return state;
        } },
    },
    {
        id: 'endgame-fifth-flag',
        label: { en: 'Endgame · fifth flag', 'zh-CN': '终局 · 第五面旗', 'zh-TW': '終局 · 第五面旗' },
        description: {
            en: 'The final play completes the formation on the Mud battlefield and flag 9 gives Red the win. Flag analysis also covers formation rank, Fog sums, completion order and Morale-card claims.',
            'zh-CN': '最后一次出牌完成泥泞战场的阵型，第 9 面旗让红方获胜。旗帜分析也覆盖阵型等级、迷雾点数、完成顺序和士气牌申领。',
            'zh-TW': '最後一次出牌完成泥濘戰場的陣型，第 9 面旗讓紅方獲勝。旗幟分析也涵蓋陣型等級、迷霧點數、完成順序和士氣牌申領。',
        },
        stage: 'end',
        topics: ['rules'],
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        seed: { replay: {
            settings: { mode: 'TACTICS' },
            prepare: state => Object.assign(state, endingState({ ids: Object.keys(state.players) }, 'winning-play')),
            actions: [{ seat: 0, type: ACTION_TYPES.PLAY_CARD, payload: { cardIndex: 0, flagIndex: 8 } }],
        } },
    },
    {
        id: 'endgame-claim-proof',
        label: { en: 'Endgame · early-claim projection', 'zh-CN': '终局 · 提前申领的推算牌面', 'zh-TW': '終局 · 提前申領的推算牌面' },
        description: {
            en: 'Red claims the Mud flag 9 early and wins. Blue has played three cards; the endgame view can switch to the four cards projected when the claim was made.',
            'zh-CN': '红方提前申领第 9 面泥泞旗获胜。蓝方已打三张牌，终局可切换到申领当时推算的四张牌。',
            'zh-TW': '紅方提前申領第 9 面泥濘旗獲勝。藍方已打三張牌，終局可切換到申領當時推算的四張牌。',
        },
        stage: 'end',
        topics: ['rules'],
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        seed: { replay: {
            settings: { mode: 'TACTICS' },
            prepare: state => {
                const ids = Object.keys(state.players);
                const [red, blue] = ids;
                const ending = endingState({ ids }, 'winning-play');
                const flag = ending.flags[8];
                flag.cards[red].push(ending.players[red].hand.pop());
                ending.players[blue].hand.push(flag.cards[blue].pop());
                flag.completedOrder = [red];
                ending.players[red].claimChances = 1;
                ending.subPhase = 'CLAIMING';
                Object.assign(state, ending);
            },
            actions: [{ seat: 0, type: ACTION_TYPES.CLAIM_FLAG, payload: { flagIndex: 8 } }],
        } },
    },
    {
        id: 'tactics-lab',
        label: { en: 'Tactics lab · midgame (Live)', 'zh-CN': '战术实验室 · 中局（实战）', 'zh-TW': '戰術實驗室 · 中局（實戰）' },
        description: {
            en: 'Hand holds one each of Alexander, Fog, Mud, Scout, Redeploy, Deserter and Traitor; each side owns one flag, keeping tactic targets and empty lanes. Live opponent is paused; refresh to reset, then test any one card. Static construction, not a full match replay.',
            'zh-CN': '手里各一张 Alexander、Fog、Mud、Scout、Redeploy、Deserter、Traitor，双方各占一旗，保留战术目标和空战场。实战模式中对手暂停；刷新重置后任选一张测试。静态构造，非完整对局回放。',
            'zh-TW': '手裡各一張 Alexander、Fog、Mud、Scout、Redeploy、Deserter、Traitor，雙方各佔一旗，保留戰術目標和空戰場。實戰模式中對手暫停；重新整理重置後任選一張測試。靜態構造，非完整對局回放。',
        },
        stage: 'mid',
        topics: ['rules'],
        seats: [{ name: '红方 You' }, { name: '蓝方（暂停）' }],
        bots: { 1: { onMyTurn: 'pause' } },
        seed: {
            state: context => {
                const state = keyboardState(context, 'keyboard-tactics');
                const [A, B] = context.ids;
                const mudIndex = state.tacticsDeck.findIndex(card => card.id === 'MUD');
                state.troopDeck.push(state.players[A].hand[0]);
                state.players[A].hand[0] = state.tacticsDeck.splice(mudIndex, 1)[0];
                const take = (suit, values) => values.map(value => state.troopDeck.splice(
                    state.troopDeck.findIndex(card => card.suit === suit && card.value === value), 1,
                )[0]);
                const lane = (index, a, b, completedOrder = []) => {
                    state.flags[index].cards = { [A]: a, [B]: b };
                    state.flags[index].completedOrder = completedOrder;
                };
                state.flags[0].status = FLAG_STATUS.P1_CLAIMED;
                state.flags[0].claimedBy = A;
                lane(2, take('Pink', [1, 2, 3]), take('Black', [7, 8, 9]), [B, A]);
                state.flags[2].status = FLAG_STATUS.P2_CLAIMED;
                state.flags[2].claimedBy = B;
                lane(3, take('Orange', [4, 5, 6]), take('Pink', [8, 9]), [A]);
                lane(4, take('Green', [3, 4]), take('Purple', [1, 9]));
                lane(5, take('Teal', [8, 9]), take('Orange', [7, 8, 9]), [B]);
                lane(6, take('Purple', [4]), take('Black', [2]));
                state.players[A].claimedCount = state.players[B].claimedCount = 1;
                state.players[B].name = '蓝方（暂停）';
                state.message = '七张代表性战术牌均可使用；每次刷新后选择另一张测试。';
                return state;
            },
        },
    },
    ...[
        ['keyboard-tactics', 'mid', 'Keyboard · tactics play and draw', '键盘 · 战术出牌与补牌', '鍵盤 · 戰術出牌與補牌'],
        ['keyboard-classic', 'mid', 'Keyboard · classic play', '键盘 · 经典出牌', '鍵盤 · 經典出牌'],
        ['keyboard-claiming', 'mid', 'Keyboard · active claim', '键盘 · 主动申领', '鍵盤 · 主動申領'],
        ['keyboard-discard', 'mid', 'Keyboard · discard with no legal play', '键盘 · 无合法出牌时弃牌', '鍵盤 · 無合法出牌時棄牌'],
        ['keyboard-redeploy', 'mid', 'Keyboard · Redeploy source', '键盘 · Redeploy 来源', '鍵盤 · Redeploy 來源'],
        ['keyboard-deserter', 'mid', 'Keyboard · Deserter target', '键盘 · Deserter 目标', '鍵盤 · Deserter 目標'],
        ['keyboard-traitor', 'mid', 'Keyboard · Traitor source', '键盘 · Traitor 来源', '鍵盤 · Traitor 來源'],
        ['keyboard-scout-drawing', 'mid', 'Keyboard · Scout draw combination', '键盘 · Scout 抽牌组合', '鍵盤 · Scout 抽牌組合'],
    ].map(([id, stage, en, zhCN, zhTW]) => ({
        id,
        label: { en, 'zh-CN': zhCN, 'zh-TW': zhTW },
        description: {
            en: 'Step-by-step keyboard verification position that keeps the full card count and unique cards; static construction, not a full match replay.',
            'zh-CN': '键盘分步验证局面，保留完整牌数与唯一卡牌；静态构造，非完整对局回放。',
            'zh-TW': '鍵盤分步驗證局面，保留完整牌數與唯一卡牌；靜態構造，非完整對局回放。',
        },
        stage,
        topics: ['rules'],
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        seed: { state: context => keyboardState(context, id) },
    })),
    {
        id: 'redeploy-long-status',
        label: { en: 'Redeploy · long status text', 'zh-CN': '重新部署 · 长状态文案', 'zh-TW': '重新部署 · 長狀態文字' },
        description: {
            en: 'Reuses the dense layout and stops at the target-selection step of redeploying Orange 9; check wrapping of the persistent long hint and both side panels. Static layout scenario, not a full replay.',
            'zh-CN': '复用密集布局，停在重新部署 Orange 9 的目标选择阶段；检查常驻长提示换行及左右侧栏。静态布局场景，非完整回放。',
            'zh-TW': '重用密集版面，停在重新部署 Orange 9 的目標選擇階段；檢查常駐長提示換行及左右側欄。靜態版面場景，非完整回放。',
        },
        stage: 'mid',
        topics: ['layout'],
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        seed: {
            state: (context) => {
                const state = scenarios.find(scenario => scenario.id === 'dense-battlefield').seed.state(context);
                const playerId = context.ids[0];
                state.subPhase = 'RESOLVING_GUILE';
                state.guileAction = {
                    type: 'REDEPLOY', step: 'SELECT_DESTINATION',
                    source: { flagIndex: 3, cardIndex: 0, card: state.flags[3].cards[playerId][0] },
                };
                return state;
            },
        },
    },
    {
        id: 'dense-battlefield',
        label: { en: 'Dense layout · Mud / Fog / full lanes / discards', 'zh-CN': '综合布局 · Mud / Fog / 满阵型 / 弃牌', 'zh-TW': '綜合佈局 · Mud / Fog / 滿陣型 / 棄牌' },
        description: {
            en: 'Layout stress test (static construction, not a full match replay): Mud on battlefield 7 with 4 cards each side, Fog, claimed flags for both sides, one or both sides at 3 cards, and 18 discards triggering independent scrolling.',
            'zh-CN': '布局压力测试（静态构造，非完整对局回放）：战场 7 Mud 双方 4 张、Fog、双方已申领旗帜、单方/双方 3 张、18 张弃牌触发独立滚动。',
            'zh-TW': '版面壓力測試（靜態構造，非完整對局回放）：戰場 7 Mud 雙方 4 張、Fog、雙方已申領旗幟、單方/雙方 3 張、18 張棄牌觸發獨立捲動。',
        },
        stage: 'mid',
        topics: ['layout'],
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        seed: {
            state: ({ ids: [A, B] }) => {
                const troopDeck = getAllCards();
                const take = (suit, values) => values.map(value => {
                    const index = troopDeck.findIndex(card => card.suit === suit && card.value === value);
                    return troopDeck.splice(index, 1)[0];
                });
                const lane = (a, b, environment = FLAG_ENVIRONMENT.NONE) => ({
                    status: FLAG_STATUS.UNCLAIMED, environment, claimedBy: null,
                    completedOrder: [
                        ...(a.length === (environment === FLAG_ENVIRONMENT.MUD ? 4 : 3) ? [A] : []),
                        ...(b.length === (environment === FLAG_ENVIRONMENT.MUD ? 4 : 3) ? [B] : []),
                    ],
                    cards: { [A]: a, [B]: b },
                });
                const flags = [
                    lane(take('Black', [10, 9, 8, 7]), take('Green', [10, 9, 8, 7]), FLAG_ENVIRONMENT.MUD),
                    lane(take('Orange', [10, 6, 2]), take('Pink', [9, 5, 1]), FLAG_ENVIRONMENT.FOG),
                    lane(take('Purple', [10, 9, 8]), take('Teal', [10, 9, 8])),
                    lane(take('Orange', [9, 8, 7]), take('Black', [6])),
                    lane(take('Pink', [8]), take('Green', [6, 5, 4])),
                    lane(take('Purple', [7, 6]), take('Teal', [7, 6])),
                    lane(take('Orange', [5]), []),
                    lane([], take('Pink', [7, 6])),
                    lane([], []),
                ];
                [flags[0], flags[6]] = [flags[6], flags[0]];
                flags[1].status = FLAG_STATUS.P1_CLAIMED;
                flags[1].claimedBy = A;
                flags[2].status = FLAG_STATUS.P2_CLAIMED;
                flags[2].claimedBy = B;
                // Equal straight flushes: seat B completed this lane first.
                flags[2].completedOrder = [B, A];
                const discardPile = [...take('Black', [5]), TACTICS_CARDS.MUD, TACTICS_CARDS.FOG, TACTICS_CARDS.SCOUT,
                    TACTICS_CARDS.DESERTER, TACTICS_CARDS.REDEPLOY];
                const handA = [...take('Purple', [5, 4, 3, 2, 1]), TACTICS_CARDS.ALEXANDER, TACTICS_CARDS.TRAITOR];
                const handB = [...take('Teal', [5, 4, 3, 2, 1]), TACTICS_CARDS.DARIUS, TACTICS_CARDS.SHIELD_BEARERS];
                discardPile.push(...troopDeck.splice(0, 12));
                return {
                    mode: 'TACTICS', phase: 'PLAYING', subPhase: 'PLAYING', turn: A, winner: null,
                    flags, troopDeck, tacticsDeck: [TACTICS_CARDS.COMPANION_CAVALRY], discardPile,
                    players: {
                        [A]: { id: A, name: '红方 You', color: '#dc2626', hand: handA, claimedCount: 1, claimChances: 3, tacticsPlayed: 3, usedLeader: false },
                        [B]: { id: B, name: '蓝方 Opp', color: '#2563eb', hand: handB, claimedCount: 1, claimChances: 2, tacticsPlayed: 2, usedLeader: false },
                    },
                    message: '布局压力测试：战场 7 为 Mud 双方四张，战场 2（Fog）红方已申领，战场 3 蓝方已申领，弃牌堆共 18 张。',
                };
            },
        },
    },
    {
        id: 'scout-nine-cards',
        label: { en: 'Scout · 9-card hand · return 1st', 'zh-CN': 'Scout · 9 张手牌 · 放回第 1 张', 'zh-TW': 'Scout · 9 張手牌 · 放回第 1 張' },
        description: {
            en: 'Real replay: Scout is played and 3 cards drawn; the 9-card hand awaits choosing the 1st card to return.',
            'zh-CN': '真实回放：打出 Scout 并抽取 3 张，9 张手牌等待选择第 1 张放回。',
            'zh-TW': '真實回放：打出 Scout 並抽取 3 張，9 張手牌等待選擇第 1 張放回。',
        },
        stage: 'mid',
        topics: ['rules'],
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        seed: { rngSeed: 25, replay: { settings: { mode: 'TACTICS' }, actions: scoutDrawActions } },
    },
    {
        id: 'scout-eight-cards',
        label: { en: 'Scout · 8-card hand · return 2nd', 'zh-CN': 'Scout · 8 张手牌 · 放回第 2 张', 'zh-TW': 'Scout · 8 張手牌 · 放回第 2 張' },
        description: {
            en: 'Real replay: the 1st card is already returned; the 8-card hand awaits choosing the 2nd card to return.',
            'zh-CN': '真实回放：已放回第 1 张，8 张手牌等待选择第 2 张放回。',
            'zh-TW': '真實回放：已放回第 1 張，8 張手牌等待選擇第 2 張放回。',
        },
        stage: 'mid',
        topics: ['rules'],
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        seed: {
            rngSeed: 25,
            replay: {
                settings: { mode: 'TACTICS' },
                actions: [...scoutDrawActions, { seat: 0, type: ACTION_TYPES.RESOLVE_GUILE, payload: { handIndex: 0 } }],
            },
        },
    },
    {
        id: 'fresh-tactics',
        seedable: true,
        label: { en: 'Opening · TACTICS', 'zh-CN': '开局 · TACTICS', 'zh-TW': '開局 · TACTICS' },
        description: {
            en: 'A freshly dealt tactics game: seven cards in hand, no cards at any flag yet.',
            'zh-CN': '刚发完牌的战术模式开局：手上 7 张牌，所有旗帜都还没有牌。',
            'zh-TW': '剛發完牌的戰術模式開局：手上 7 張牌，所有旗幟都還沒有牌。',
        },
        stage: 'opening',
        topics: ['layout'],
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        seed: { rngSeed: 42, replay: { settings: { mode: 'TACTICS' }, actions: [] } },
    },
    {
        id: 'endgame-winner',
        label: { en: 'Endgame · three in a row · legacy save', 'zh-CN': '终局 · 连续三旗 · 旧存档', 'zh-TW': '終局 · 連續三旗 · 舊存檔' },
        description: {
            en: 'Static endgame in the early save format. Blue holds three adjacent flags and the result dialog shows the win condition from the final board.',
            'zh-CN': '早期存档形态的静态终局。蓝方占据三面相邻旗帜，结果弹窗根据最终棋盘显示胜利条件。',
            'zh-TW': '早期存檔型態的靜態終局。藍方佔據三面相鄰旗幟，結果彈窗根據最終棋盤顯示勝利條件。',
        },
        stage: 'end',
        topics: ['rules'],
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        seed: {
            state: ({ ids: [A, B] }) => ({
                mode: 'CLASSIC', phase: 'FINISHED', subPhase: 'PLAYING', turn: A, winner: B,
                troopDeck: new Array(20).fill({ id: 'back', suit: '?', value: 0 }),
                tacticsDeck: [],
                discardPile: [troop('Black', 1), troop('Green', 2)],
                flags: [
                    { status: FLAG_STATUS.P2_CLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: B, completedOrder: [B], cards: { [A]: [troop('Pink', 1)], [B]: [troop('Black', 9), troop('Black', 8), troop('Black', 7)] } },
                    { status: FLAG_STATUS.P2_CLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: B, completedOrder: [B], cards: { [A]: [troop('Orange', 2)], [B]: [troop('Green', 6), troop('Green', 5), troop('Green', 4)] } },
                    { status: FLAG_STATUS.P2_CLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: B, completedOrder: [B], cards: { [A]: [troop('Black', 3)], [B]: [troop('Orange', 10), troop('Pink', 10), troop('Teal', 10)] } },
                    ...Array.from({ length: 6 }, () => ({ status: FLAG_STATUS.UNCLAIMED, environment: FLAG_ENVIRONMENT.NONE, claimedBy: null, completedOrder: [], cards: { [A]: [], [B]: [] } })),
                ],
                players: {
                    [A]: { id: A, name: '红方 You', color: '#dc2626', hand: [troop('Purple', 4)], claimedCount: 0, claimChances: 3, tacticsPlayed: 0, usedLeader: false },
                    [B]: { id: B, name: '蓝方 Opp', color: '#2563eb', hand: [], claimedCount: 3, claimChances: 3, tacticsPlayed: 0, usedLeader: false },
                },
                message: '蓝方 Opp 赢得了战争！',
            }),
        },
    },
    {
        id: 'scout-two-cards-left',
        label: { en: 'Scout · only 2 cards left', 'zh-CN': 'Scout · 仅剩 2 张', 'zh-TW': 'Scout · 僅剩 2 張' },
        description: {
            en: 'Scout draw step with only 1 troop card and 1 tactics card left, to verify the confirm button\'s enabled state matches its visual style.',
            'zh-CN': 'Scout 抽牌阶段仅剩 1 张部队牌与 1 张战术牌，用于验证确认按钮的启用状态与视觉样式一致。',
            'zh-TW': 'Scout 抽牌階段僅剩 1 張部隊牌與 1 張戰術牌，用於驗證確認按鈕的啟用狀態與視覺樣式一致。',
        },
        stage: 'mid',
        topics: ['rules', 'layout'],
        seats: [{ name: '红方 You' }, { name: '蓝方 Opp' }],
        seed: {
            state: ({ ids: [A, B] }) => ({
                mode: 'TACTICS', phase: 'PLAYING', subPhase: 'RESOLVING_GUILE', turn: A, winner: null,
                troopDeck: [troop('Black', 1)],
                tacticsDeck: [TACTICS_CARDS.REDEPLOY],
                discardPile: [TACTICS_CARDS.SCOUT],
                guileAction: { type: 'SCOUT', step: 'DRAWING' },
                flags: Array.from({ length: 9 }, () => ({
                    status: FLAG_STATUS.UNCLAIMED,
                    environment: FLAG_ENVIRONMENT.NONE,
                    claimedBy: null,
                    completedOrder: [],
                    cards: { [A]: [], [B]: [] },
                })),
                players: {
                    [A]: { id: A, name: '红方 You', color: '#dc2626', hand: [troop('Purple', 4)], claimedCount: 0, claimChances: 3, tacticsPlayed: 1, usedLeader: false },
                    [B]: { id: B, name: '蓝方 Opp', color: '#2563eb', hand: [troop('Teal', 6)], claimedCount: 0, claimChances: 3, tacticsPlayed: 1, usedLeader: false },
                },
                message: '请选择剩余的 2 张牌完成侦察抽牌。',
            }),
        },
    },
].map(scenario => ({
    ...scenario,
    playerCount: { min: 2, max: 2, default: 2, reason: 'Battle Line 固定为两人对战。' },
}));
