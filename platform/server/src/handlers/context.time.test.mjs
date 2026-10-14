import { it, expect, vi } from 'vitest';
import { registerTimeHandlers } from './context.js';
import { CLIENT_EVENTS } from '../../../../shared/events.js';

/** A clock query is read-only and works before joining a game room. */
it('answers a safe server-time ACK without a room session', () => {
    const handlers = {};
    const socket = { data: { log: { error: vi.fn() } },
        /** Store application listeners without starting a socket server. */
        on(event, callback) { handlers[event] = callback; },
    };
    registerTimeHandlers({}, socket, 'player');
    const ack = vi.fn();
    const before = Date.now();
    handlers[CLIENT_EVENTS.SYNC_TIME]({}, ack);
    expect(ack).toHaveBeenCalledWith({ serverNow: expect.any(Number) });
    expect(ack.mock.calls[0][0].serverNow).toBeGreaterThanOrEqual(before);
    expect(/** Ignore invalid callbacks instead of raising an uncaught error. */ () => handlers[CLIENT_EVENTS.SYNC_TIME]({}, 'invalid')).not.toThrow();
});
