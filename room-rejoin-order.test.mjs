import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const source = readFileSync(
    new URL('./platform/web/src/pages/Room.jsx', import.meta.url),
    'utf8'
);

test('Room subscribes to reconnect responses before emitting REJOIN_ROOM', () => {
    const listenerIndexes = [
        'ROOM_UPDATED',
        'ACTIVE_ROOMS_INFO',
        'GAME_STARTED',
        'REJOIN_FAILED',
    ].map(event => source.indexOf(`socket.on(SERVER_EVENTS.${event}`));
    const emitIndex = source.indexOf('socket.emit(CLIENT_EVENTS.REJOIN_ROOM');

    expect(listenerIndexes).not.toContain(-1);
    expect(emitIndex).toBeGreaterThan(Math.max(...listenerIndexes));
});
