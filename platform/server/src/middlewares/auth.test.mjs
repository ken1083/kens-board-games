import { describe, expect, it, vi } from 'vitest';
import logger from '../utils/logger.js';
import {
    SESSION_COOKIE,
    authenticateSocket,
    createSessionHandler,
    developmentSessionsEnabled,
    getSessionSecret,
    readCookie,
    signSession,
    verifySession,
} from './auth.js';

const secret = 'test-secret-that-is-at-least-32-bytes';

describe('signed anonymous sessions', () => {
    it('disables development sessions by default without NODE_ENV', () => {
        expect(developmentSessionsEnabled({}, ['node', 'start.cjs'])).toBe(false);
    });

    it('enables development sessions only with the local opt-in', () => {
        expect(developmentSessionsEnabled({}, ['node', 'start.cjs', '--enable-development-sessions']))
            .toBe(true);
    });

    it('disables development sessions in production despite the opt-in', () => {
        expect(developmentSessionsEnabled(
            { NODE_ENV: 'production' },
            ['node', 'start.cjs', '--enable-development-sessions'],
        )).toBe(false);
    });

    it('disables development sessions when Render is configured despite the opt-in', () => {
        expect(developmentSessionsEnabled(
            { RENDER_EXTERNAL_URL: 'https://example.onrender.com' },
            ['node', 'start.cjs', '--enable-development-sessions'],
        )).toBe(false);
    });

    it('round-trips a signed player id', () => {
        const token = signSession('player_A', secret, 1_000);

        expect(verifySession(token, secret, 1_001)).toBe('player_A');
    });

    it('rejects a modified token', () => {
        const token = signSession('player_A', secret, 1_000);

        expect(verifySession(`${token}x`, secret, 1_001)).toBeNull();
    });

    it('rejects an equal-length signature mutation', () => {
        const [payload, signature] = signSession('player_A', secret, 1_000).split('.');
        const mutated = `${signature[0] === 'a' ? 'b' : 'a'}${signature.slice(1)}`;

        expect(verifySession(`${payload}.${mutated}`, secret, 1_001)).toBeNull();
    });

    it('rejects a token older than 365 days', () => {
        const token = signSession('player_A', secret, 1_000);

        expect(verifySession(token, secret, 1_000 + 366 * 86_400_000)).toBeNull();
    });

    it('rejects invalid player ids before signing', () => {
        expect(() => signSession('player id', secret, 1_000)).toThrow(/playerId/);
    });

    it('reads only the named cookie', () => {
        expect(readCookie(`other=x; ${SESSION_COOKIE}=signed.value`, SESSION_COOKIE))
            .toBe('signed.value');
    });

    it('requires a strong production secret', () => {
        expect(() => getSessionSecret({ NODE_ENV: 'production', SESSION_SECRET: 'short' }))
            .toThrow(/SESSION_SECRET/);
    });

    it('rejects a production secret shorter than 32 characters', () => {
        expect(() => getSessionSecret({ NODE_ENV: 'production', SESSION_SECRET: 'a'.repeat(31) }))
            .toThrow(/SESSION_SECRET/);
    });

    it('issues an HttpOnly SameSite cookie and returns only playerId', () => {
        const headers = {};
        const res = {
            setHeader: (key, value) => { headers[key] = value; },
            json: value => { res.body = value; },
        };

        createSessionHandler(secret, true)({ headers: {} }, res);

        expect(headers['Set-Cookie']).toContain('HttpOnly');
        expect(headers['Set-Cookie']).toContain('Secure');
        expect(headers['Set-Cookie']).toContain('SameSite=Lax');
        expect(res.body).toEqual({ playerId: expect.any(String) });
    });

    it('accepts a socket with a valid signed session cookie', () => {
        const socket = { request: { headers: { cookie: `${SESSION_COOKIE}=${signSession('player_A', secret)}` } }, data: {} };
        const next = error => { expect(error).toBeUndefined(); };

        authenticateSocket(secret)(socket, next);

        expect(socket.data.playerId).toBe('player_A');
    });

    it('rejects a socket without a signed session cookie', () => {
        const socket = {
            request: { headers: { 'x-forwarded-for': '203.0.113.9, 10.0.0.1' } },
            data: {},
        };
        const next = error => { expect(error).toMatchObject({ message: 'unauthorized' }); };
        const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});

        try {
            authenticateSocket(secret)(socket, next);

            expect(socket.data.playerId).toBeUndefined();
            expect(warn).toHaveBeenCalledWith(expect.objectContaining({
                event: 'socket.authentication_rejected', result: 'rejected',
                reason: 'invalid_session', clientKey: expect.stringMatching(/^[a-f0-9]{12}$/),
            }));
        } finally {
            warn.mockRestore();
        }
    });

    it('accepts a signed development session only when enabled', () => {
        const socket = { request: { headers: {} }, handshake: { auth: { developmentSession: signSession('dev_bot', secret) } }, data: {} };
        const next = error => { expect(error).toBeUndefined(); };

        authenticateSocket(secret, true)(socket, next);

        expect(socket.data.playerId).toBe('dev_bot');
    });

    it('rejects a signed development session when disabled', () => {
        const socket = { request: { headers: {} }, handshake: { auth: { developmentSession: signSession('dev_bot', secret) } }, data: {} };
        const next = error => { expect(error).toMatchObject({ message: 'unauthorized' }); };

        authenticateSocket(secret)(socket, next);

        expect(socket.data.playerId).toBeUndefined();
    });
});
