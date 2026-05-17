import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { default: logger } = await import('./logger.js');

describe('logger — formatTimestamp', () => {
    it('matches "YYYY-MM-DD HH:MM:SS UTC±N" pattern', () => {
        const out = logger.formatTimestamp();
        expect(out).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} UTC[+\-]\d{1,2}(:\d{2})?$/);
    });

    it('honors a passed-in Date instance', () => {
        // Use a fixed UTC moment; the rendered time-of-day depends on host TZ,
        // but the structure should still match.
        const d = new Date('2026-05-17T12:30:45Z');
        const out = logger.formatTimestamp(d);
        expect(out).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} UTC[+\-]\d{1,2}(:\d{2})?$/);
    });

    it("the UTC offset in the timestamp matches the host's timezone offset", () => {
        const d = new Date();
        const expectedMin = -d.getTimezoneOffset();
        const expectedSign = expectedMin >= 0 ? '+' : '-';
        const absMin = Math.abs(expectedMin);
        const expectedH = Math.floor(absMin / 60);
        const expectedM = absMin % 60;
        const expectedTz = expectedM === 0
            ? `UTC${expectedSign}${expectedH}`
            : `UTC${expectedSign}${expectedH}:${String(expectedM).padStart(2, '0')}`;
        const out = logger.formatTimestamp(d);
        expect(out.endsWith(' ' + expectedTz)).toBe(true);
    });
});

describe('logger — per-level dispatch', () => {
    let logSpy, warnSpy, errorSpy;

    beforeEach(() => {
        logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
        warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
        logSpy.mockRestore();
        warnSpy.mockRestore();
        errorSpy.mockRestore();
    });

    it('logger.info routes to console.log', () => {
        logger.info('hello');
        expect(logSpy).toHaveBeenCalledOnce();
        expect(warnSpy).not.toHaveBeenCalled();
        expect(errorSpy).not.toHaveBeenCalled();
        const arg = logSpy.mock.calls[0][0];
        expect(arg).toContain('[INFO]');
        expect(arg).toContain('hello');
    });

    it('logger.warn routes to console.warn', () => {
        logger.warn('careful');
        expect(warnSpy).toHaveBeenCalledOnce();
        expect(logSpy).not.toHaveBeenCalled();
        expect(errorSpy).not.toHaveBeenCalled();
        const arg = warnSpy.mock.calls[0][0];
        expect(arg).toContain('[WARN]');
    });

    it('logger.error routes to console.error', () => {
        logger.error('boom');
        expect(errorSpy).toHaveBeenCalledOnce();
        expect(logSpy).not.toHaveBeenCalled();
        expect(warnSpy).not.toHaveBeenCalled();
        const arg = errorSpy.mock.calls[0][0];
        expect(arg).toContain('[ERROR]');
    });

    it('passes an optional data argument through to the console.* call', () => {
        const data = { foo: 'bar' };
        logger.info('with data', data);
        expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('with data'), data);
    });
});
