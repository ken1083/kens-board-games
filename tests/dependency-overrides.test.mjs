import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

// Tripwires for the npm `overrides` and pins in the root package.json. Each override forces a
// version an upstream package does not accept yet. When an upgrade changes the upstream range,
// the matching test fails on purpose: check whether the override is still needed, then remove it
// from package.json, run `npm install`, and confirm `npm audit --omit=dev` and `npm test`.
const root = JSON.parse(readFileSync('package.json', 'utf8'));
const serverRequire = createRequire(new URL('../platform/server/package.json', import.meta.url));
const declared = (pkg, dep) => JSON.parse(readFileSync(serverRequire.resolve(`${pkg}/package.json`), 'utf8')).dependencies?.[dep];

describe('dependency override tripwires', () => {
    it.each(['socket.io-adapter', 'engine.io-client'])('%s still pins ws below the GHSA-37g9-w4hg-h9qr fix', pkg => {
        expect(root.overrides.ws, 'ws override missing').toBe('8.23.1');
        expect(declared(pkg, 'ws'),
            `${pkg} changed its ws range. If it now allows ws >= 8.23.0, remove "ws" from overrides in package.json.`)
            .toBe('~8.21.0');
    });

    it('nodemon still pins minimatch 10 (override added 2026-11-11 for dev advisories)', () => {
        expect(root.overrides['minimatch@10']).toBe('11.0.10');
        expect(declared('nodemon', 'minimatch'),
            'nodemon changed its minimatch range. If it now accepts v11, remove "minimatch@10" from overrides.')
            .toBe('^10.2.1');
    });

    it('pins playwright to the same version as @playwright/test', () => {
        // @playwright/mcp brings its own alpha playwright; the root pin keeps the e2e CLI and API in one copy.
        expect(root.devDependencies.playwright).toBe(root.devDependencies['@playwright/test']);
    });
});
