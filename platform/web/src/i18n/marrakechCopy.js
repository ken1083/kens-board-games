import { MARRAKECH_RECORD_CODES as R, MARRAKECH_RECORD_KEYS } from '../../../../games/marrakech/shared/feedback.js';
import { formatRoomNames } from './roomCopy.js';

export function renderMarrakechRecord(descriptor, t, locale) {
    if (!Object.hasOwn(MARRAKECH_RECORD_KEYS, descriptor.code)) return null;
    const key = MARRAKECH_RECORD_KEYS[descriptor.code];
    const params = { ...descriptor.params };
    const copy = (id, values) => t(`marrakech:${id}`, values);
    const dirhams = count => copy('intel.dirhamCount', { count });

    if (descriptor.code === R.gameEnded) {
        const { winners, scores, lastAction, lastPlayerStanding } = params;
        const outcome = winners.length > 1
            ? copy('records.sharedWin', { names: formatRoomNames(winners, locale) })
            : t(key, { name: winners[0] });
        const scoreRows = scores.map(row => copy('rankings.scoreRow', {
            ...row, dirhams: dirhams(row.dirhams), rugCells: copy('rankings.rugCellCount', { count: row.rugCells }),
        }));
        return [
            lastAction && renderMarrakechRecord(lastAction, t, locale),
            lastPlayerStanding ? `${outcome} ${copy('records.allOthersBankrupt')}` : outcome,
            copy('records.scoreTitle'),
            ...scoreRows,
        ].filter(Boolean).join('\n');
    }

    if (params.direction !== undefined) params.direction = copy(`action.${['north', 'east', 'south', 'west'][params.direction]}`);
    if (params.fee !== undefined) params.fee = dirhams(params.fee);
    const unpaid = descriptor.code === R.bankrupt && params.amount === 0;
    if (params.amount !== undefined) params.amount = dirhams(params.amount);
    const text = unpaid ? copy('records.bankruptUnpaid', params) : t(key, params);
    return params.next ? `${text} ${copy('records.nextTurn', params)}` : text;
}
