import { describe, it, expect, vi } from 'vitest';
import {
    isAllowedOrigin, validateProductionConfig, clientAddress, fingerprintClientAddress, securityHeaders,
    createFixedWindowLimiter,
} from './security.js';

describe('transport security', () => {
    it('allows a missing or exact Render origin in production', () => {
        const env = { NODE_ENV: 'production', RENDER_EXTERNAL_URL: 'https://kens.onrender.com' };
        expect(isAllowedOrigin(undefined, env)).toBe(true);
        expect(isAllowedOrigin('https://kens.onrender.com', env)).toBe(true);
        expect(isAllowedOrigin('https://evil.example', env)).toBe(false);
        expect(isAllowedOrigin('', env)).toBe(false);
        expect(isAllowedOrigin('null', env)).toBe(false);
        expect(isAllowedOrigin(null, env)).toBe(false);
    });

    it('rejects missing production origins or configuration', () => {
        const origin = 'https://kens.onrender.com';
        expect(isAllowedOrigin(undefined, { NODE_ENV: 'production' })).toBe(false);
        expect(isAllowedOrigin(origin, { NODE_ENV: 'production' })).toBe(false);
        expect(isAllowedOrigin('', { NODE_ENV: 'production', RENDER_EXTERNAL_URL: origin })).toBe(false);
        expect(isAllowedOrigin(origin, { NODE_ENV: 'production', RENDER_EXTERNAL_URL: '' })).toBe(false);
        expect(isAllowedOrigin(' ', { NODE_ENV: 'production', RENDER_EXTERNAL_URL: ' ' })).toBe(false);
    });

    it('rejects production startup without a Render URL', () => {
        expect(() => validateProductionConfig({ NODE_ENV: 'production' }))
            .toThrow(/RENDER_EXTERNAL_URL/);
    });

    it.each([
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'http://[::1]:3000',
    ])('allows production HTTP on the loopback host %s', (renderUrl) => {
        expect(() => validateProductionConfig({
            NODE_ENV: 'production',
            RENDER_EXTERNAL_URL: renderUrl,
        })).not.toThrow();
    });

    it.each([
        'http://example.com',
        'http://localhost.example.com:3000',
        'http://evil.example@localhost:3000',
        'http://localhost@evil.example:3000',
        'https://user:pass@kens.onrender.com',
    ])('rejects a public HTTP or credential-bearing production URL %s', (renderUrl) => {
        expect(() => validateProductionConfig({
            NODE_ENV: 'production',
            RENDER_EXTERNAL_URL: renderUrl,
        })).toThrow(/RENDER_EXTERNAL_URL/);
    });

    it.each([
        '',
        'not-a-url',
        'http://',
        'http://localhost:bad-port',
    ])('rejects malformed production URL %j', (renderUrl) => {
        expect(() => validateProductionConfig({
            NODE_ENV: 'production',
            RENDER_EXTERNAL_URL: renderUrl,
        })).toThrow(/RENDER_EXTERNAL_URL/);
    });

    it('uses the first forwarded source address', () => {
        expect(clientAddress({ headers: { 'x-forwarded-for': '203.0.113.4, 10.0.0.1' } }))
            .toBe('203.0.113.4');
    });

    it('fingerprints the normalized address without exposing it', () => {
        const request = { headers: { 'x-forwarded-for': '203.0.113.9, 10.0.0.1' } };
        expect(fingerprintClientAddress(request)).toMatch(/^[a-f0-9]{12}$/);
        expect(fingerprintClientAddress(request)).toBe(fingerprintClientAddress(request));
        expect(fingerprintClientAddress(request)).not.toContain('203.0.113.9');
    });

    it('sets the required browser headers', () => {
        const setHeader = vi.fn();
        securityHeaders({}, { setHeader }, () => {});
        expect(setHeader).toHaveBeenCalledWith('Content-Security-Policy', expect.stringContaining("default-src 'self'"));
        expect(setHeader).toHaveBeenCalledWith('X-Content-Type-Options', 'nosniff');
        expect(setHeader).toHaveBeenCalledWith('Referrer-Policy', 'no-referrer');
        expect(setHeader).toHaveBeenCalledWith('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    });

    it('blocks a key after the fixed-window budget is spent', () => {
        let now = 0;
        const limiter = createFixedWindowLimiter({ limit: 2, windowMs: 1000, now: () => now });
        expect(limiter.allow('a')).toBe(true);
        expect(limiter.allow('a')).toBe(true);
        expect(limiter.allow('a')).toBe(false);
        now = 1001;
        expect(limiter.allow('a')).toBe(true);
    });

    it('rejects an unseen key while the key capacity is active', () => {
        const limiter = createFixedWindowLimiter({ limit: 1, windowMs: 1000, maxKeys: 2 });
        expect(limiter.allow('a')).toBe(true);
        expect(limiter.allow('b')).toBe(true);
        expect(limiter.allow('c')).toBe(false);
    });

    it('reclaims expired key capacity for an unseen key', () => {
        let now = 0;
        const limiter = createFixedWindowLimiter({
            limit: 1, windowMs: 1000, maxKeys: 2, now: () => now,
        });
        expect(limiter.allow('a')).toBe(true);
        expect(limiter.allow('b')).toBe(true);

        now = 1000;
        expect(limiter.allow('c')).toBe(true);
    });
});
