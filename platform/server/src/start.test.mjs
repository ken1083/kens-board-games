import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { writeBootstrapFatal } = require('./start.cjs');

it('writes one structured fatal bootstrap record', () => {
    let output = '';
    const err = Object.assign(new Error("Cannot find package 'socket.io'"), {
        code: 'ERR_MODULE_NOT_FOUND',
    });
    writeBootstrapFatal(err, 'module_not_found', value => { output += value; });
    const record = JSON.parse(output);
    expect(record).toMatchObject({
        level: 'fatal', service: 'onlinegames-server', event: 'server.fatal',
        result: 'failed', reason: 'module_not_found',
        errorCode: 'ERR_MODULE_NOT_FOUND',
        err: { type: 'Error', message: "Cannot find package 'socket.io'" },
    });
});

it('classifies invalid production configuration before startup', () => {
    const result = spawnSync(
        process.execPath,
        [fileURLToPath(new URL('./start.cjs', import.meta.url))],
        {
            encoding: 'utf8',
            env: {
                ...process.env,
                NODE_ENV: 'production',
                RENDER_EXTERNAL_URL: 'https://example.onrender.com',
                ROOM_SNAPSHOT_PATH: '',
                SESSION_SECRET: 'CONFIG_SECRET_SENTINEL',
            },
        },
    );
    const output = `${result.stdout}${result.stderr}`;
    const records = output.trim().split('\n').filter(Boolean).map(JSON.parse);

    expect(result.status).not.toBe(0);
    expect(records).toEqual([expect.objectContaining({
        event: 'server.fatal', result: 'failed', reason: 'invalid_configuration',
        err: expect.objectContaining({ type: 'Error' }),
    })]);
    expect(output).not.toContain('CONFIG_SECRET_SENTINEL');
}, 30_000); // spawns a cold Node process that loads the whole server: ~1s alone, >5s under full-suite CPU load
