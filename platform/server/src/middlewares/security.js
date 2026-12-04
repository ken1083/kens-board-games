import { createHash } from 'node:crypto';

const CSP = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "connect-src 'self' ws: wss:",
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
].join('; ');

export function isAllowedOrigin(origin, env = process.env) {
    if (env.NODE_ENV !== 'production') return true;
    if (typeof env.RENDER_EXTERNAL_URL !== 'string' || !env.RENDER_EXTERNAL_URL.trim()) return false;
    return origin === undefined ||
        (typeof origin === 'string' && origin.trim().length > 0 && origin === env.RENDER_EXTERNAL_URL);
}

export function validateProductionConfig(env = process.env) {
    if (env.NODE_ENV !== 'production') return;
    try {
        const url = new URL(env.RENDER_EXTERNAL_URL);
        const loopbackHttp = url.protocol === 'http:' &&
            ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
        if (url.username || url.password || (url.protocol !== 'https:' && !loopbackHttp)) {
            throw new Error();
        }
    } catch {
        throw Object.assign(
            new Error('RENDER_EXTERNAL_URL must be a valid https URL or an http loopback URL in production'),
            { code: 'INVALID_CONFIGURATION' },
        );
    }
}

// Never trust X-Forwarded-For: Cloudflare and Render append to it, so its leftmost entry is
// whatever the client sent. On Render, Cloudflare sets CF-Connecting-IP and rejects public
// requests that bring their own (error 1000). Elsewhere (local, LAN, e2e) use the TCP peer.
export function clientAddress(request, env = process.env) {
    const connecting = request?.headers?.['cf-connecting-ip'];
    if (env.RENDER === 'true' && typeof connecting === 'string' && connecting.trim()) return connecting.trim();
    return request?.socket?.remoteAddress || 'unknown';
}

export function fingerprintClientAddress(request) {
    return createHash('sha256').update(clientAddress(request)).digest('hex').slice(0, 12);
}

export function securityHeaders(_req, res, next) {
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
}

export function createFixedWindowLimiter({ limit, windowMs, maxKeys = 10_000, now = Date.now }) {
    const entries = new Map();

    return {
        allow(key) {
            const time = now();
            let entry = entries.get(key);
            if (entry && entry.resetAt <= time) {
                entries.delete(key);
                entry = null;
            }
            if (!entry) {
                if (entries.size >= maxKeys) {
                    // This scan is bounded by maxKeys and only runs at capacity.
                    for (const [storedKey, storedEntry] of entries) {
                        if (storedEntry.resetAt <= time) entries.delete(storedKey);
                    }
                }
                if (entries.size >= maxKeys) return false;
                entries.set(key, { count: 1, resetAt: time + windowMs });
                return true;
            }
            if (entry.count >= limit) return false;
            entry.count += 1;
            return true;
        },
        clear() {
            entries.clear();
        },
    };
}
