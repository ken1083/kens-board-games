import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import logger from '../utils/logger.js';
import { fingerprintClientAddress } from './security.js';

export const SESSION_COOKIE = 'kb_session';

const PLAYER_ID = /^[A-Za-z0-9_-]{1,64}$/;
const SESSION_MAX_AGE = 365 * 24 * 60 * 60 * 1000;
const DEVELOPMENT_SECRET = 'development-session-secret-not-for-production';

export function developmentSessionsEnabled(env = process.env, argv = process.argv) {
    return argv.includes('--enable-development-sessions')
        && env.NODE_ENV !== 'production'
        && typeof env.RENDER_EXTERNAL_URL !== 'string';
}

export function getSessionSecret(env = process.env) {
    if (env.NODE_ENV !== 'production') return DEVELOPMENT_SECRET;

    if (typeof env.SESSION_SECRET !== 'string' || env.SESSION_SECRET.length < 32) {
        throw Object.assign(
            new Error('SESSION_SECRET must be at least 32 characters in production'),
            { code: 'INVALID_CONFIGURATION' },
        );
    }

    return env.SESSION_SECRET;
}

function signature(payload, secret) {
    return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function signSession(playerId, secret, issuedAt = Date.now()) {
    if (!PLAYER_ID.test(playerId)) throw new Error('Invalid playerId');
    if (!Number.isSafeInteger(issuedAt) || issuedAt < 0) throw new Error('Invalid issuedAt');

    const payload = Buffer.from(`${playerId}.${issuedAt}`).toString('base64url');
    return `${payload}.${signature(payload, secret)}`;
}

export function verifySession(token, secret, now = Date.now()) {
    if (typeof token !== 'string') return null;

    const [payload, actualSignature, ...extra] = token.split('.');
    if (!payload || !actualSignature || extra.length) return null;

    const expectedSignature = signature(payload, secret);
    const actual = Buffer.from(actualSignature);
    const expected = Buffer.from(expectedSignature);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

    let decoded;
    try {
        decoded = Buffer.from(payload, 'base64url').toString();
    } catch {
        return null;
    }
    if (Buffer.from(decoded).toString('base64url') !== payload) return null;

    const separator = decoded.lastIndexOf('.');
    const playerId = decoded.slice(0, separator);
    const issuedAt = decoded.slice(separator + 1);
    if (!PLAYER_ID.test(playerId) || !/^\d+$/.test(issuedAt)) return null;

    const timestamp = Number(issuedAt);
    if (!Number.isSafeInteger(timestamp) || timestamp > now || now - timestamp > SESSION_MAX_AGE) return null;

    return playerId;
}

export function readCookie(cookieHeader, name) {
    if (typeof cookieHeader !== 'string') return null;

    for (const cookie of cookieHeader.split(';')) {
        const separator = cookie.indexOf('=');
        if (separator > 0 && cookie.slice(0, separator).trim() === name) {
            return cookie.slice(separator + 1).trim() || null;
        }
    }

    return null;
}

export function createSessionHandler(secret, secure) {
    return (req, res) => {
        const cookie = readCookie(req.headers.cookie, SESSION_COOKIE);
        const existing = verifySession(cookie, secret);
        const playerId = existing || randomUUID();
        const token = existing ? cookie : signSession(playerId, secret);

        res.setHeader(
            'Set-Cookie',
            `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure ? '; Secure' : ''}`,
        );
        res.json({ playerId });
    };
}

export function createDevelopmentSessionHandler(secret) {
    return (_req, res) => {
        const playerId = randomUUID();
        res.json({ playerId, session: signSession(playerId, secret) });
    };
}

export function authenticateSocket(secret, allowDevelopmentSession = false) {
    return (socket, next) => {
        const developmentSession = allowDevelopmentSession && socket.handshake?.auth?.developmentSession;
        const playerId = verifySession(
            developmentSession || readCookie(socket.request?.headers?.cookie, SESSION_COOKIE),
            secret,
        );
        if (!playerId) {
            logger.warn({
                event: 'socket.authentication_rejected', result: 'rejected',
                reason: 'invalid_session', clientKey: fingerprintClientAddress(socket.request),
            });
            next(new Error('unauthorized'));
            return;
        }

        socket.data.playerId = playerId;
        next();
    };
}
