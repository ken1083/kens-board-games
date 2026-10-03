import { expect, test } from 'vitest';
import { ACTIONS } from '../shared/constants.js';
import { recordPanelSubmission, panelSubmissionSettled } from './panelSubmission.js';

const state = () => ({ players: [{ id: 'p0', resources: { WOOD: 8, ORE: 1, SHEEP: 0 } }], pendingDiscards: { p0: 5 }, pendingSteal: { candidates: ['p1'] } });
test('discard/steal only settle when their authoritative pending task clears', () => {
    for (const [type, field] of [[ACTIONS.DISCARD_CARDS, 'pendingDiscards'], [ACTIONS.STEAL_FROM, 'pendingSteal']]) {
        const game = state();
        const submission = recordPanelSubmission(null, type, {}, game, 'p0');
        expect(panelSubmissionSettled(submission, { ...game }, 'p0')).toBe(false);
        delete game[field];
        expect(panelSubmissionSettled(submission, game, 'p0')).toBe(true);
    }
});
test('trade response ignores other players responding; own response or resolved offer settles', () => {
    const submission = recordPanelSubmission(null, ACTIONS.RESPOND_TRADE, { response: 'accept' }, state(), 'p0');
    expect(panelSubmissionSettled(submission, { pendingTrade: { responses: { p1: 'accept' } } }, 'p0')).toBe(false);
    expect(panelSubmissionSettled(submission, { pendingTrade: { responses: { p0: 'accept' } } }, 'p0')).toBe(true);
    expect(panelSubmissionSettled(submission, {}, 'p0')).toBe(true);
});
test('propose waits for our matching offer; cancellation and confirmation wait for resolution', () => {
    const payload = { give: { WOOD: 1 }, want: { ORE: 1 } };
    const proposal = recordPanelSubmission(null, ACTIONS.PROPOSE_TRADE, payload, state(), 'p0');
    for (const proposerId of ['p0', 'p1']) {
        expect(panelSubmissionSettled(proposal, { pendingTrade: { proposerId, ...payload } }, 'p0')).toBe(proposerId === 'p0');
    }
    expect(panelSubmissionSettled(proposal, { pendingTrade: { proposerId: 'p0', give: { WOOD: 2 }, want: { ORE: 1 } } }, 'p0')).toBe(false);
    for (const type of [ACTIONS.CANCEL_TRADE, ACTIONS.CONFIRM_TRADE]) {
        const submission = recordPanelSubmission(null, type, {}, state(), 'p0');
        expect(panelSubmissionSettled(submission, { pendingTrade: payload }, 'p0')).toBe(false);
        expect(panelSubmissionSettled(submission, {}, 'p0')).toBe(true);
    }
});
test('bank batch remains busy through partial broadcasts and confirms all requested cards', () => {
    const game = state();
    let submission = null;
    for (const want of ['ORE', 'SHEEP']) submission = recordPanelSubmission(submission, ACTIONS.TRADE_WITH_BANK, { give: 'WOOD', want }, game, 'p0');
    expect(panelSubmissionSettled(submission, game, 'p0')).toBe(false);
    game.players[0].resources.ORE++;
    expect(panelSubmissionSettled(submission, game, 'p0')).toBe(false);
    game.players[0].resources.SHEEP++;
    expect(panelSubmissionSettled(submission, game, 'p0')).toBe(true);
});
