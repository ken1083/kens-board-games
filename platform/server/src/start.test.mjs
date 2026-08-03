import { createRequire } from 'node:module';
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
