import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { beforeAll, expect, test } from 'vitest';

let productionChunks;
let productionModuleIds;

beforeAll(async () => {
    // A separate process keeps Vitest's NODE_ENV=test out of the production build.
    const { stdout } = await promisify(execFile)(process.execPath, ['--input-type=module', '-e', `
        import { build } from 'vite';
        const result = await build({ root: 'platform/web', logLevel: 'silent', build: { write: false } });
        const chunks = result.output.filter(output => output.type === 'chunk');
        console.log(JSON.stringify(chunks.map(chunk => ({
            fileName: chunk.fileName,
            isEntry: chunk.isEntry,
            facadeModuleId: chunk.facadeModuleId?.replaceAll('\\\\', '/'),
            dynamicImports: chunk.dynamicImports,
            modules: Object.keys(chunk.modules).map(id => id.replaceAll('\\\\', '/')),
        }))));
    `], {
        cwd: fileURLToPath(new URL('../../', import.meta.url)),
        env: { ...process.env, NODE_ENV: 'production' },
    });
    productionChunks = JSON.parse(stdout);
    productionModuleIds = productionChunks.flatMap(chunk => chunk.modules);
}, 30_000);

test('production excludes development tools and server engines', () => {
    const unwanted = productionModuleIds.filter(id =>
        id.includes('/platform/web/src/lib/dev/')
        || id.endsWith('/components/DevPanel.jsx')
        || id.includes('/platform/server/')
        || (id.includes('/backend/') && !id.endsWith('/games/catan/backend/longestRoad.js')));
    expect(unwanted).toEqual([]);
});

test('all seven game boards remain separate dynamic imports', () => {
    const entry = productionChunks.find(chunk => chunk.isEntry);
    const games = productionChunks.filter(chunk => /\/games\/[^/]+\/frontend\/index\.js$/.test(chunk.facadeModuleId));
    expect(games).toHaveLength(7);
    for (const game of games) expect(entry.dynamicImports).toContain(game.fileName);
    expect(entry.modules.filter(id => id.endsWith('/Board.jsx'))).toEqual([]);
});

test('production excludes every game development scenario', () => {
    expect(productionModuleIds.filter(id => id.endsWith('/frontend/devScenarios.js'))).toEqual([]);
});
