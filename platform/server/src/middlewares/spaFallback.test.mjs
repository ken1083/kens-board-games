import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { spaFallback } from './spaFallback.js';

describe('spaFallback', () => {
    let tmp;
    let server;
    let baseURL;

    beforeAll(async () => {
        // A dot directory in the path, like a checkout under .claude/worktrees/.
        tmp = mkdtempSync(path.join(os.tmpdir(), 'spa-'));
        const distPath = path.join(tmp, '.worktree', 'dist');
        mkdirSync(distPath, { recursive: true });
        writeFileSync(path.join(distPath, 'index.html'), '<div id="root"></div>');
        const app = express();
        app.use(spaFallback(distPath));
        server = app.listen(0, '127.0.0.1');
        await new Promise(resolve => server.once('listening', resolve));
        baseURL = `http://127.0.0.1:${server.address().port}`;
    });

    afterAll(async () => {
        await new Promise(resolve => server.close(resolve));
        rmSync(tmp, { recursive: true, force: true });
    });

    it('serves the app page for GET and HEAD even when the build path contains a dot directory', async () => {
        const get = await fetch(`${baseURL}/battle-line/ABCD/play`);
        expect(get.status).toBe(200);
        expect(await get.text()).toContain('<div id="root"');
        expect((await fetch(`${baseURL}/battle-line/ABCD/play`, { method: 'HEAD' })).status).toBe(200);
    });

    it('answers every GET, including asset paths, so index.js must mount express.static first', async () => {
        const asset = await fetch(`${baseURL}/assets/app.js`);
        expect(asset.headers.get('content-type')).toContain('text/html');
        expect(await asset.text()).toContain('<div id="root"');
    });

    it('passes other methods on', async () => {
        expect((await fetch(`${baseURL}/battle-line/ABCD/play`, { method: 'POST' })).status).toBe(404);
    });
});
