import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { closeDevLogs, devLogsHandler, keepDevLogs } from './devLogs.js';
import { createLogger } from './logger.js';

let server;
let url;
const printed = [];
const logger = createLogger({ env: {}, destination: { write: line => printed.push(line) } });
keepDevLogs(logger);
const numbers = messages => messages.map(message => JSON.parse(message.data).n);

beforeEach(async () => {
    const app = express();
    app.get('/logs', devLogsHandler);
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    url = `http://127.0.0.1:${server.address().port}/logs`;
});
afterEach(async () => {
    closeDevLogs();
    await new Promise(resolve => server.close(resolve));
});

/** Open the stream and return a function that waits for the next `count` messages. */
async function open(after = '') {
    const response = await fetch(`${url}?after=${after}`);
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let text = '';
    const next = async count => {
        while (text.split('\n\n').length <= count) {
            const { value, done } = await reader.read();
            if (done) break;
            text += value;
        }
        const messages = text.split('\n\n').slice(0, count).map(message => {
            const [, id, data] = message.match(/^id: (.+)\ndata: (.+)$/);
            return { id, data };
        });
        text = text.split('\n\n').slice(count).join('\n\n');
        return messages;
    };
    return { response, reader, next };
}

it('still prints every line, then sends the kept lines and each new one', async () => {
    logger.info({ n: 1 });
    expect(JSON.parse(printed[0]).n).toBe(1);
    const { response, next } = await open();
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    expect(numbers(await next(1))).toEqual([1]);
    logger.info({ n: 2 });
    expect(numbers(await next(1))).toEqual([2]);
});

it('continues after the last line a page has, and starts over for a page from an earlier run', async () => {
    logger.info({ n: 3 });
    const all = await (await open()).next(3);
    logger.info({ n: 4 });
    expect(numbers(await (await open(all[2].id)).next(1))).toEqual([4]);
    expect(numbers(await (await open('earlier-3')).next(1))).toEqual([1]);
});

it('keeps only the newest 2000 lines', async () => {
    for (let n = 5; n <= 2010; n++) logger.info({ n });
    expect(numbers(await (await open()).next(1))).toEqual([11]);
});

it('ends open pages, so the server can stop at once', async () => {
    await open();
    const closed = new Promise(resolve => server.close(resolve));
    closeDevLogs();
    const waited = new Promise(resolve => setTimeout(resolve, 1000, 'still open'));
    expect(await Promise.race([closed, waited])).not.toBe('still open');
});

it('sends the line that says why the server crashed', async () => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', `
        import express from 'express';
        import { devLogsHandler, keepDevLogs } from './devLogs.js';
        import logger from './logger.js';
        keepDevLogs(logger);
        process.on('uncaughtExceptionMonitor', () => logger.fatal({ n: 'crash' }));
        const app = express();
        app.get('/logs', devLogsHandler);
        app.get('/crash', () => setImmediate(() => { throw new Error('boom'); }));
        const server = app.listen(0, '127.0.0.1', () => console.error(server.address().port));
    `], { cwd: fileURLToPath(new URL('.', import.meta.url)), stdio: ['ignore', 'ignore', 'pipe'] });
    try {
        const [port] = await once(child.stderr, 'data');
        const crashing = `http://127.0.0.1:${Number(port)}`;
        url = `${crashing}/logs`;
        const { next } = await open();
        fetch(`${crashing}/crash`).catch(() => {});
        expect(numbers(await next(1))).toEqual(['crash']);
    } finally {
        child.kill();
    }
});
