import { FORMATIONS, GAME_CONFIG, TACTICS_CARDS, TACTICS_TYPES, TROOP_SUITS, TROOP_VALUES } from './constants.js';

const legacyErrors = {
    invalidAction: "无效操作参数",
    gameOver: "游戏已结束",
    notYourTurn: "不是你的回合",
    cannotPlayNow: "本回合已出牌",
    cannotDrawNow: "现不可补牌",
    cannotClaimNow: "请先出牌后再申领旗帜",
    cannotEndTurn: "请先出牌后再结束回合",
    invalidCard: "无效卡牌",
    invalidFlag: "无效旗帜",
    claimedFlag: "旗帜已申领",
    fullLane: "该旗帜已满",
    tacticsLimit: "你打出的技能卡数量不能超过对手 1 张以上。",
    leaderUsed: "你本局游戏已使用过名将。",
    environmentActive: "该战场已存在环境效果，无法叠加。",
    deckUnavailable: "选择的牌库已空或无效",
    scoutEmpty: "牌库已空，无法使用侦察。",
    noRedeploySource: "战场上没有你可以重新部署的卡牌。",
    noDeserterTarget: "对手在未完成旗帜上没有可以弃置的卡牌。",
    noTraitorSource: "对手在未完成旗帜上没有可以策反的部队牌。",
    noTraitorDestination: "你的每面未完成旗帜都已满，无法放置被策反的部队牌。",
    cannotResolveTactic: "目前还不支持该诡计卡。",
    chooseOpponentCard: "请选择对手场上未完成旗帜上的卡牌。",
    chooseOpponentTroop: "请选择对手场上未完成旗帜上的部队牌。",
    chooseOwnCard: "请选择未完成旗帜上的卡牌。",
    sameLane: "目标旗帜不能与源旗帜相同。",
    invalidScoutDraw: "抽牌方案无效",
    canStillPlay: "你还有合法的战场可以放牌，不能丢弃。",
    noClaimAttempts: "你的申领机会已用完",
    incompleteFormation: "未完成阵型，无法申领",
};
const errorCode = key => 'battle_line_' + key.replace(/[A-Z]/g, letter => '_' + letter.toLowerCase());
export const BATTLE_LINE_ERROR_KEYS = Object.freeze(Object.fromEntries(
    Object.keys(legacyErrors).map(key => [errorCode(key), `battle-line:errors.${key}`]),
));

export function rejectBattleLineAction(key) {
    return { error: legacyErrors[key], code: errorCode(key) };
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const asName = value => typeof value === 'string' && value.trim() ? value : undefined;
const intIn = (min, max) => value => Number.isInteger(value) && value >= min && value <= max ? value : undefined;
const asLane = intIn(1, GAME_CONFIG.NUM_FLAGS);
const asSize = intIn(0, GAME_CONFIG.CARDS_PER_FLAG_MUD);
const asDeck = value => value === 'TROOP' || value === 'TACTICS' ? value : undefined;
const asBoolean = value => typeof value === 'boolean' ? value : undefined;

export function battleLinePublicCard(card) {
    if (Object.hasOwn(TACTICS_CARDS, card.id)) {
        return { id: card.id, ...(card.value === undefined ? {} : { value: card.value }), ...(card.suit ? { suit: card.suit } : {}) };
    }
    return { suit: card.suit, value: card.value };
}

function readCard(value) {
    if (!isObject(value)) return;
    const isTroop = TROOP_SUITS.includes(value.suit) && TROOP_VALUES.includes(value.value);
    if (Object.hasOwn(TACTICS_CARDS, value.id)) {
        if (value.value === undefined) return { id: value.id };
        if (TACTICS_CARDS[value.id].type === TACTICS_TYPES.MORALE && TROOP_VALUES.includes(value.value) && (isTroop || value.suit === undefined)) {
            return battleLinePublicCard(value);
        }
        return;
    }
    if (isTroop) return { suit: value.suit, value: value.value };
}

export function battleLinePublicFormation(formation) {
    return {
        rank: formation.isFog ? 'FOG' : formation.type.id,
        sum: formation.sum,
        cards: (formation.cards || []).map(battleLinePublicCard),
    };
}

export function readBattleLineFormation(value) {
    if (!isObject(value) || !(value.rank === 'FOG' || Object.hasOwn(FORMATIONS, value.rank))
        || intIn(0, 40)(value.sum) === undefined || !Array.isArray(value.cards) || asSize(value.cards.length) === undefined) return;
    const cards = Array.from(value.cards, readCard);
    if (cards.some(card => !card)) return;
    return { rank: value.rank, sum: value.sum, cards };
}

const name = asName;
const lane = asLane;
const card = readCard;
const deck = asDeck;
const comparison = { name, lane, opponent: name, own: readBattleLineFormation, other: readBattleLineFormation, proof: asBoolean };
const schemas = {
    started: { name },
    turnStarted: { name },
    deployed: { name, lane, card },
    tacticAtLane: { name, lane, card },
    tacticPlayed: { name, card },
    discarded: { name, card },
    drew: { name, deck },
    drewAutomatically: { name, deck },
    scoutDrew: { name, troop: intIn(0, 3), tactics: intIn(0, 3) },
    scoutReturned: { name, deck },
    scoutFinished: { name, deck },
    redeployed: { name, card, from: lane, lane },
    redeployDiscarded: { name, card, lane },
    deserterDiscarded: { name, card, lane, opponent: name },
    traitorMoved: { name, card, from: lane, lane, opponent: name },
    claimWon: comparison,
    claimFailed: { ...comparison, attempts: intIn(0, GAME_CONFIG.CLAIM_CHANCES - 1) },
    autoClaimed: comparison,
    exhaustion: {},
    exhaustedPartial: { name, lane, opponent: name, full: asSize, partial: asSize },
    exhaustedNeitherFull: { lane },
    exhaustedTied: { lane },
    won: { name },
    draw: {},
    emptyHand: {},
};

const prefix = 'battleLine.';
export const BATTLE_LINE_PRIVATE_RECORD = prefix + 'emptyHand';

export function battleLineLogEntry(key, params, text) {
    return { text, message: { code: prefix + key, params } };
}

export function readBattleLineRecord(value) {
    if (typeof value?.code !== 'string' || !value.code.startsWith(prefix) || !isObject(value.params)) return null;
    const key = value.code.slice(prefix.length);
    if (!Object.hasOwn(schemas, key)) return null;
    const params = {};
    for (const [field, read] of Object.entries(schemas[key])) {
        if (!Object.hasOwn(value.params, field)) return null;
        const result = read(value.params[field]);
        if (result === undefined) return null;
        params[field] = result;
    }
    return { code: value.code, params };
}

export function readPublicBattleLineRecord(value) {
    return value?.code === BATTLE_LINE_PRIVATE_RECORD ? null : readBattleLineRecord(value);
}
