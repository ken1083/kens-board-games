import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const source = readFileSync(
    new URL('./platform/web/src/pages/Room.jsx', import.meta.url),
    'utf8'
);

test('Room subscribes before connect or REJOIN_ROOM can produce responses', () => {
    const listenerIndexes = [
        'ROOM_UPDATED',
        'ACTIVE_ROOMS_INFO',
        'GAME_STARTED',
        'REJOIN_FAILED',
    ].map(event => source.indexOf(`socket.on(SERVER_EVENTS.${event}`));
    const responseBoundaryIndexes = [
        source.indexOf('socket.connect()'),
        source.indexOf('socket.emit(CLIENT_EVENTS.REJOIN_ROOM'),
    ];

    expect(listenerIndexes).not.toContain(-1);
    expect(responseBoundaryIndexes).not.toContain(-1);
    expect(Math.min(...responseBoundaryIndexes)).toBeGreaterThan(Math.max(...listenerIndexes));
});
