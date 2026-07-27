import { describe, it, expect, vi } from 'vitest';
import {
    isAllowedOrigin, validateProductionConfig, clientAddress, securityHeaders,
    createFixedWindowLimiter,
} from './security.js';

describe('transport security', () => {
    it('allows only the Render URL in production', () => {
        const env = { NODE_ENV: 'production', RENDER_EXTERNAL_URL: 'https://kens.onrender.com' };
        expect(isAllowedOrigin('https://kens.onrender.com', env)).toBe(true);
        expect(isAllowedOrigin('https://evil.example', env)).toBe(false);
        expect(isAllowedOrigin(undefined, env)).toBe(false);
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

    it('uses the first forwarded source address', () => {
        expect(clientAddress({ headers: { 'x-forwarded-for': '203.0.113.4, 10.0.0.1' } }))
            .toBe('203.0.113.4');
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
});
