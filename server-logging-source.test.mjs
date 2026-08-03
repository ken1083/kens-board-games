import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const gameBackendRoots = fs.readdirSync('games', { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => path.join('games', entry.name, 'backend'))
    .filter(fs.existsSync);
const roots = ['platform/server/src', ...gameBackendRoots];
function runtimeFiles(root) {
    const result = [];
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        const full = path.join(root, entry.name);
        if (entry.isDirectory()) result.push(...runtimeFiles(full));
        else if (/\.(js|cjs)$/.test(entry.name) && !entry.name.includes('.test.')) result.push(full);
    }
    return result;
}

const files = roots.flatMap(runtimeFiles);
const sources = files.map(file => [file, fs.readFileSync(file, 'utf8')]);
describe('server logging source contract', () => {
    it('has no runtime console calls outside the logger package', () => {
        const offenders = sources
            .filter(([file]) => !file.endsWith(path.join('utils', 'logger.js')))
            .filter(([, source]) => /console\.(log|info|warn|error|debug|trace)\s*\(/.test(source))
            .map(([file]) => file);
        expect(offenders).toEqual([]);
    });
});
