import { rejectHighSocietyAction } from '../../../../games/high-society/shared/feedback.js';

export const errors = [
    'GAME_OVER', 'INVALID_ACTION', 'WRONG_PHASE', 'NOT_YOUR_TURN',
    'STALE_ACTION', 'CARD_NOT_IN_HAND', 'BID_NOT_HIGHER',
];

export const scenes = [
    ...errors.map(error => ({
        id: error.toLowerCase().replaceAll('_', '-'),
        scenario: error === 'GAME_OVER' ? 'faux-pas-last-green' : 'opening',
        error: rejectHighSocietyAction(error),
    })),
    { id: 'timeout', scenario: 'opening', timeout: true },
    { id: 'offline', scenario: 'opening', offline: 'manual' },
    { id: 'reconnecting', scenario: 'opening', offline: 'automatic' },
    { id: 'normal-auction', scenario: 'normal-win', keys: ['started', 'bid', 'passed', 'paid', 'wonLuxury'] },
    { id: 'refund', scenario: 'passed-waiting', keys: ['passed'] },
    { id: 'reverse-auction', scenario: 'faux-pas-one', lastRecords: 6 },
    { id: 'faux-pas-pending', scenario: 'faux-pas-pending', keys: ['tookDisgrace', 'fauxPasPending'] },
    { id: 'faux-pas-voided', scenario: 'faux-pas-voided', keys: ['fauxPasVoided'] },
    { id: 'passe', scenario: 'reverse-passe', keys: ['tookDisgrace', 'tookPasse'], finishReverse: true },
    { id: 'scandal', scenario: 'reverse-scandale', keys: ['tookScandale'], finishReverse: true },
    { id: 'final-green', scenario: 'faux-pas-last-green', keys: ['wonPrestige', 'fourthGreen'] },
];
