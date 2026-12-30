import { finished } from 'node:stream';
import pino from 'pino';

// The latest log lines for the local /dev/logs page. index.js uses this only in local development.
const KEEP = 2000;
const run = Date.now().toString(36); // A restarted server counts from 1 again.
const kept = [];
const pages = new Set();
let count = 0;

/** Keep a copy of every line this logger prints and send it to the open pages. */
export function keepDevLogs(logger) {
    const stream = logger[pino.symbols.streamSym];
    const print = stream.write;
    stream.write = line => {
        const message = `id: ${run}-${++count}\ndata: ${line.trimEnd()}\n\n`;
        kept.push(message);
        if (kept.length > KEEP) kept.shift();
        for (const page of pages) {
            page.write(message);
            page.socket?.uncork(); // Node sends on the next tick, and a crash has none.
        }
        return print.call(stream, line);
    };
}

/** Server-sent events: the kept lines after `?after=<id>`, then each new line. */
export function devLogsHandler(req, res) {
    // Connection: close, or the finished stream keeps the server open until its keep-alive timeout.
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'close' });
    res.flushHeaders();
    const [seenRun, seen] = String(req.query.after).split('-');
    const skip = seenRun === run ? Math.max(0, seen - (count - kept.length)) : 0;
    res.write(kept.slice(skip).join(''));
    pages.add(res);
    finished(res, () => pages.delete(res));
}

/** End the open pages: a server cannot stop while one is connected. */
export function closeDevLogs() {
    for (const page of pages) page.end();
}
