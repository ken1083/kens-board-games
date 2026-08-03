import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger } from './logger.js';

function capture(env = {}) {
    const chunks = [];
    const destination = new Writable({
        write(chunk, _encoding, done) {
            chunks.push(chunk.toString());
            done();
        },
    });
    const logger = createLogger({ env, destination });
    const records = () => chunks.join('').trim().split('\n').filter(Boolean).map(JSON.parse);
    return { logger, records };
}

describe('structured logger', () => {
    it('emits required Render context with string levels and ISO UTC time', () => {
        const { logger, records } = capture({
            NODE_ENV: 'production',
            RENDER_GIT_COMMIT: '83815e6a1b2c9999',
            RENDER_INSTANCE_ID: 'srv-instance',
        });
        logger.info({ event: 'game.action', result: 'success', roomId: 'A7K2' });

        expect(records()).toEqual([expect.objectContaining({
            level: 'info',
            service: 'onlinegames-server',
            environment: 'production',
            release: '83815e6a1b2c',
            instanceId: 'srv-instance',
            event: 'game.action',
            result: 'success',
            roomId: 'A7K2',
        })]);
        expect(new Date(records()[0].time).toISOString()).toBe(records()[0].time);
    });

    it('uses local context fallbacks', () => {
        const { logger, records } = capture();
        logger.info({ event: 'server.start', result: 'success' });

        expect(records()[0]).toMatchObject({
            environment: 'development',
            release: 'local',
            instanceId: `local-${process.pid}`,
        });
    });

    it('defaults production to info and honors a valid LOG_LEVEL', () => {
        const production = capture({ NODE_ENV: 'production' });
        production.logger.debug({ event: 'hidden.debug', result: 'success' });
        expect(production.records()).toEqual([]);

        const incident = capture({ NODE_ENV: 'production', LOG_LEVEL: 'debug' });
        incident.logger.debug({ event: 'visible.debug', result: 'success' });
        expect(incident.records()[0].event).toBe('visible.debug');
    });

    it('redacts forbidden fields and serializes Error under err', () => {
        const { logger, records } = capture({ NODE_ENV: 'test' });
        logger.error({
            event: 'test.redaction',
            result: 'failed',
            playerId: 'safe-player',
            headers: { cookie: 'kb_session=secret' },
            payload: { token: 'secret' },
            gameState: { hiddenCards: ['x'] },
            chatText: 'private words',
            err: new TypeError('safe internal failure'),
        });

        expect(records()[0]).toMatchObject({
            headers: '[REDACTED]',
            payload: '[REDACTED]',
            gameState: '[REDACTED]',
            chatText: '[REDACTED]',
            err: { type: 'TypeError', message: 'safe internal failure' },
        });
        expect(JSON.stringify(records()[0])).not.toContain('kb_session');
        expect(JSON.stringify(records()[0])).not.toContain('hiddenCards');
        expect(records()[0].err.stack).toContain('TypeError');
    });
});
