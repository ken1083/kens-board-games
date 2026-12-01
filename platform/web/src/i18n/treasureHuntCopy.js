import { TREASURE_HUNT_RECORD_CODES, TREASURE_HUNT_RECORD_KEYS } from '../../../../games/treasure-hunt/shared/feedback.js';

export function renderTreasureHuntRecord(descriptor, t) {
    const key = TREASURE_HUNT_RECORD_KEYS[descriptor.code];
    if (!key) return null;
    if (descriptor.code !== TREASURE_HUNT_RECORD_CODES.deadlock) return t(key, descriptor.params);

    const { name, distances } = descriptor.params;
    const rows = distances.map(row => t('treasure-hunt:records.distance', { name: row.name, count: row.steps }));
    return t(key, { name, distances: rows.join('\n') });
}
