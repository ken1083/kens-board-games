/**
 * Timestamped logger.
 *
 * Output: `[YYYY-MM-DD HH:MM:SS UTC±N] [LEVEL] message`
 *   - Local time of the host process.
 *   - UTC offset suffix (e.g. UTC+8, UTC-5, UTC+5:30 for half-hour zones).
 *
 * Per-level dispatch:
 *   info  → console.log
 *   warn  → console.warn
 *   error → console.error
 *   debug → console.log  (only in dev: NODE_ENV !== 'production')
 */

const isDev = process.env.NODE_ENV !== 'production';

function formatTimestamp(d = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    const datePart = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const timePart = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

    // getTimezoneOffset() returns minutes WEST of UTC, so UTC+8 yields -480.
    const offsetMin = -d.getTimezoneOffset();
    const sign = offsetMin >= 0 ? '+' : '-';
    const absMin = Math.abs(offsetMin);
    const offH = Math.floor(absMin / 60);
    const offM = absMin % 60;
    const tz = offM === 0 ? `UTC${sign}${offH}` : `UTC${sign}${offH}:${pad(offM)}`;

    return `${datePart} ${timePart} ${tz}`;
}

// Look up the underlying console method lazily on each call. This matters for
// tests that use vi.spyOn(console, 'log' | 'warn' | 'error') — caching
// references at module load would bypass the spy.
function consoleFor(level) {
    if (level === 'warn') return console.warn;
    if (level === 'error') return console.error;
    return console.log; // info, debug
}

function log(level, message, data) {
    const prefix = `[${formatTimestamp()}] [${level.toUpperCase()}]`;
    const out = consoleFor(level);

    // Add ANSI color codes for warn (yellow) and error (red)
    let output;
    if (level === 'warn') {
        output = `\x1b[33m${prefix} ${message}\x1b[0m`;
    } else if (level === 'error') {
        output = `\x1b[31m${prefix} ${message}\x1b[0m`;
    } else {
        output = `${prefix} ${message}`;
    }

    if (data !== undefined) {
        out(output, data);
    } else {
        out(output);
    }
}

export default {
    info:  (msg, data) => log('info',  msg, data),
    warn:  (msg, data) => log('warn',  msg, data),
    error: (msg, data) => log('error', msg, data),
    debug: (msg, data) => { if (isDev) log('debug', msg, data); },
    formatTimestamp,
};

export { formatTimestamp };
