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
    { id: 'normal-auction', scenario: 'normal-win', keys: ['started', 'bid', 'passed', 'luxuryWon'] },
    { id: 'refund', scenario: 'passed-waiting', keys: ['passed'] },
    { id: 'reverse-auction', scenario: 'faux-pas-one', lastRecords: 5 },
    { id: 'faux-pas-pending', scenario: 'faux-pas-pending', keys: ['fauxPasTakenPending'] },
    { id: 'faux-pas-voided', scenario: 'faux-pas-voided', keys: ['luxuryWon', 'luxuryDiscardedByFauxPas'] },
    { id: 'passe', scenario: 'reverse-passe', lastRecords: 3, finishReverse: true },
    { id: 'scandal', scenario: 'reverse-scandale', keys: ['scandaleTaken'], finishReverse: true },
    { id: 'final-green', scenario: 'faux-pas-last-green', keys: ['prestigeWon', 'fourthGreen'] },
];
