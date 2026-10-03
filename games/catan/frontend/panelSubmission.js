import { ACTIONS } from '../shared/constants.js';

export function recordPanelSubmission(previous, type, payload, state, playerId) {
    if (type !== ACTIONS.TRADE_WITH_BANK) return { type, payload };
    const resources = state.players.find(player => player.id === playerId)?.resources || {};
    const bank = previous?.type === type ? previous : { type, resources: { ...resources }, wanted: {} };
    return { ...bank, wanted: { ...bank.wanted, [payload.want]: (bank.wanted[payload.want] || 0) + 1 } };
}

export function panelSubmissionSettled(submission, state, playerId) {
    const { type, payload } = submission;
    const trade = state.pendingTrade;
    switch (type) {
        case ACTIONS.DISCARD_CARDS: return !state.pendingDiscards?.[playerId];
        case ACTIONS.STEAL_FROM: return !state.pendingSteal;
        case ACTIONS.PROPOSE_TRADE:
            return trade?.proposerId === playerId && ['give', 'want'].every(side =>
                Object.keys({ ...trade[side], ...payload[side] }).every(resource =>
                    (trade[side]?.[resource] || 0) === (payload[side][resource] || 0)));
        case ACTIONS.RESPOND_TRADE: return !trade || trade.responses?.[playerId] === payload.response;
        case ACTIONS.CANCEL_TRADE:
        case ACTIONS.CONFIRM_TRADE: return !trade;
        case ACTIONS.TRADE_WITH_BANK: {
            const resources = state.players.find(player => player.id === playerId)?.resources || {};
            return Object.entries(submission.wanted).every(([resource, count]) =>
                (resources[resource] || 0) >= (submission.resources[resource] || 0) + count);
        }
        default: return false;
    }
}
