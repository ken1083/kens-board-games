import { describe, expect, it } from 'vitest';
import engine from '../backend/engine.js';
import { scenarios } from './devScenarios.js';
import { replayScenario } from '../../../platform/web/src/lib/dev/engineRunner.js';
import { getRankings } from './rankings.js';

const ended = id => engine.getStateForPlayer(replayScenario(engine, scenarios.find(s => s.id === id), {
    ids: ['A', 'B', 'C', 'D', 'E'], viewerId: null, redact: false,
}).finalState, null);

describe('High Society public rankings', () => {
    it.each(['ended-winner', 'ended-poorest-tie', 'ended-tied-winners', 'ended-five-player', 'ended-all-cast-out'])(
        'orders %s without promoting eliminated players or changing state', id => {
            const view = ended(id), before = structuredClone(view);
            const rows = getRankings(view);
            expect(rows).toHaveLength(view.players.length);
            expect(rows.filter(row => row.rank === 1).map(row => row.id).sort()).toEqual(view.winnerIds.toSorted());
            expect(rows.filter(row => row.castOut).every(row => row.rank === null)).toBe(true);
            const firstCastOut = rows.findIndex(row => row.castOut);
            expect(rows.slice(firstCastOut).every(row => row.castOut)).toBe(true);
            expect(view).toEqual(before);
        },
    );

    it('breaks equal values by cash, then highest luxury, and preserves full ties', () => {
        const player = (id, cash, cards) => ({ id, name: id, seatIndex: id.charCodeAt(0), castOut: false,
            money: [cash], tableau: cards.map(value => ({ type: 'LUXURY', value })),
        });
        const rows = getRankings({ phase: 'ENDED', players: [
            player('A', 10, [4, 6]), player('B', 12, [3, 7]),
            player('C', 12, [2, 8]), player('D', 12, [2, 8]),
        ] });
        expect(rows.map(row => [row.id, row.rank])).toEqual([['C', 1], ['D', 1], ['B', 3], ['A', 4]]);
    });

    it('does not create a cash ranking for an unfinished public view', () => {
        expect(getRankings({ phase: 'AUCTION', players: [{ id: 'B', tableau: [] }] })).toEqual([]);
    });
});
