// Catan public/private chat records: `{ code: 'catan.<key>', params }` descriptors validated here,
// rendered per viewer by platform/web/src/i18n/catanCopy.js. `text` keeps the legacy Chinese line for older clients.
import { PLAYER_COLOR_ORDER, RESOURCES, TERRAINS } from './constants.js';

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const name = value => typeof value === 'string' && value.trim() ? value : undefined;
const color = value => PLAYER_COLOR_ORDER.includes(value) ? value : undefined;
const res = value => Object.hasOwn(RESOURCES, value) ? value : undefined;
const terrain = value => Object.hasOwn(TERRAINS, value) ? value : undefined;
const count = value => Number.isSafeInteger(value) && value >= 0 && value <= 1000 ? value : undefined;
const flag = value => typeof value === 'boolean' ? value : undefined;
const die = value => Number.isInteger(value) && value >= 1 && value <= 6 ? value : undefined;
const nullable = read => value => value === null ? null : read(value);
const list = read => value => {
    if (!Array.isArray(value) || value.length > 8) return undefined;
    const items = value.map(read);
    return items.some(item => item === undefined) ? undefined : items;
};
/** Resource bag `{ WOOD: 2 }`: known resources with positive counts, in a fixed order. */
const bag = value => {
    if (!isObject(value)) return undefined;
    const out = {};
    for (const [key, n] of Object.entries(value)) {
        if (!res(key) || !count(n)) return undefined;
        out[key] = n;
    }
    return Object.fromEntries(Object.keys(RESOURCES).filter(key => out[key]).map(key => [key, out[key]]));
};
const victim = value => isObject(value) && name(value.name) && count(value.count) ? { name: value.name, count: value.count } : undefined;
const TIMEOUT_ACTIONS = ['goldPick', 'setup', 'roll', 'steal', 'robberStuck', 'robber', 'freeRoads', 'endTurn'];
const timeoutAction = value => TIMEOUT_ACTIONS.includes(value) ? value : undefined;

const actor = { name, color };
const schemas = {
    // Setup and turns
    started: {},
    setupSettlement: { ...actor, gained: bag },
    setupRoad: actor,
    setupDone: { name },
    turnStarted: { name },
    rolled: { name, d1: die, d2: die },
    // Building and development cards
    roadBuilt: { ...actor, free: flag },
    freeRoadsStopped: actor,
    settlementBuilt: actor,
    cityBuilt: actor,
    devBought: { name },
    knightPlayed: actor,
    roadBuildingNoPieces: actor,
    roadBuildingNoSpot: actor,
    roadBuildingPlayed: { ...actor, count },
    plentyPlayed: { name, gained: bag },
    monopolyPlayed: { name, resource: res, count, victims: list(victim) },
    // Production and the robber
    produced: { name, gained: bag },
    blocked: { name, lost: bag, gold: count },
    bankShort: { resources: list(res) },
    goldProduced: { name, count },
    robberDiscard: { limit: count },
    robber: {},
    discarded: { name, count, cards: bag },
    robberMoved: { name, terrain },
    robberMoveStarted: { name },
    robberStuck: {},
    stole: { name, victim: name },
    // Private: only thief and victim learn which card moved.
    youStole: { victim: name, resource: res },
    stolenFromYou: { name, resource: res },
    // Trading
    bankTrade: { name, give: res, rate: count, want: res },
    tradeProposed: { name, targets: nullable(list(name)), give: bag, want: bag },
    tradeDone: { name, partner: name, give: bag, want: bag },
    tradeWithdrawn: { name },
    // Fog Island and gold
    fogGold: { ...actor, terrain },
    fogRevealed: { ...actor, terrain },
    fogReward: { ...actor, terrain, resource: res },
    fogNoStock: { ...actor, terrain, resource: nullable(res) },
    goldTaken: { name, resource: res },
    goldCapped: { name, count },
    goldForfeitEmpty: { name },
    goldCancelled: { name },
    // Bonuses and the end
    longestRoad: { ...actor, vp: count },
    longestRoadLost: { name: nullable(name), color: nullable(color) },
    largestArmy: { ...actor, vp: count },
    won: { names: list(name), target: count },
    // Turn timer
    timeout: { name, action: timeoutAction },
    timeoutDiscard: { name, count, cards: bag },
    freeRoadsForfeited: { name },
};

const prefix = 'catan.';
export const CATAN_RECORD_KEYS = Object.freeze(Object.keys(schemas));
export const CATAN_PRIVATE_RECORDS = Object.freeze([prefix + 'youStole', prefix + 'stolenFromYou']);

/** A chat entry: legacy text plus the descriptor (validated again before it is stored or rendered). */
export function catanEntry(key, params, text) {
    const message = { code: prefix + key, params };
    // Under the test runner every emitted record must match its schema; elsewhere an invalid one falls back to text.
    if (globalThis.process?.env?.VITEST && !readCatanRecord(message)) throw new Error(`Invalid Catan record: ${JSON.stringify(message)}`);
    return { text, message };
}

export function readCatanRecord(value) {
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

/**
 * The chat record for state.message, or null. The descriptor carries the text it was made for, so a state whose
 * message was replaced later (for example by a dev scenario) shows that text instead of a stale record.
 */
export function readCatanStateRecord(state) {
    const descriptor = state?.messageDescriptor;
    return descriptor && descriptor.text === state.message ? readPublicCatanRecord(descriptor) : null;
}

export function readPublicCatanRecord(value) {
    return CATAN_PRIVATE_RECORDS.includes(value?.code) ? null : readCatanRecord(value);
}
