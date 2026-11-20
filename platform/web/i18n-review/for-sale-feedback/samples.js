import engine from '../../../../games/for-sale/backend/engine.js';
import { ACTIONS, PHASES } from '../../../../games/for-sale/shared/constants.js';
import { FOR_SALE_ERROR_KEYS, FOR_SALE_RECORD_KEYS, readForSaleRecord } from '../../../../games/for-sale/shared/feedback.js';

const params = {
    'properties-revealed': { properties: [3, 18, 30] },
    'bid-placed': { name: 'Ken', amount: 3 },
    'player-passed': { name: 'Ken', property: 3, refund: 1, paid: 2 },
    'player-passed-free': { name: 'Ken', property: 3, refund: 0, paid: 0 },
    'player-passed-paid': { name: 'Ken', property: 3, refund: 0, paid: 1 },
    'property-won': { name: 'Mira', property: 30, paid: 5 },
    'checks-revealed': { checks: [2, 8, 15] },
    'sale-results': { rows: [
        { name: 'Mira', property: 3, amount: 2 },
        { name: 'Ken', property: 18, amount: 8 },
        { name: 'Jon', property: 30, amount: 15 },
    ] },
    'sale-zero-check': { rows: [{ name: 'Ken', property: 3, amount: 0 }] },
    winner: { name: 'Ken' },
    'tied-winners': { names: ['Lee、Jr', 'June'] },
};

export function feedbackSample(entry) {
    if (entry.kind === 'record') {
        const code = Object.keys(FOR_SALE_RECORD_KEYS).find(code => FOR_SALE_RECORD_KEYS[code] === entry.key);
        const message = readForSaleRecord({ code, params: params[entry.id] });
        if (!message) throw new Error('Invalid public record fixture: ' + entry.id);
        return { text: entry.before, message };
    }
    const state = engine.initializeGame(['Ken', 'Mira', 'Jon'].map((name, index) => ({ playerId: 'p' + index, name })), {}, { rng: () => .5 });
    state.currentPlayerIndex = 0;
    let action = { type: ACTIONS.BID, payload: { amount: 1 } };
    let playerId = 'p0';
    switch (entry.id) {
        case 'invalid-action': action = {}; break;
        case 'wrong-phase': action = { type: ACTIONS.PLAY_PROPERTY, payload: { property: 3 } }; break;
        case 'not-your-turn': playerId = 'p1'; break;
        case 'invalid-bid': action.payload.amount = 1.5; break;
        case 'bid-not-higher': state.highestBid = 1; break;
        case 'not-enough-bills': state.players[0].bills = 0; break;
        case 'already-played':
            state.phase = PHASES.SELLING;
            state.players[0].playedProperty = 18;
            action = { type: ACTIONS.PLAY_PROPERTY, payload: { property: 3 } };
            break;
        case 'property-not-owned':
            state.phase = PHASES.SELLING;
            state.players[0].properties = [3];
            action = { type: ACTIONS.PLAY_PROPERTY, payload: { property: 18 } };
            break;
        case 'game-over': state.phase = PHASES.GAME_OVER; break;
        default: throw new Error('Unknown error fixture: ' + entry.id);
    }
    const result = engine.processAction(state, playerId, action);
    if (FOR_SALE_ERROR_KEYS[result.code] !== entry.key) throw new Error('Unexpected engine rejection: ' + entry.id);
    return result;
}
