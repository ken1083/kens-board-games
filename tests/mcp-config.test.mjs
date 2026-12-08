import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const config = JSON.parse(readFileSync(path.join(root, '.mcp.json'), 'utf8'));

test('repo MCP config starts codegraph and pinned playwright without package lookup', () => {
    expect(config.mcpServers.codegraph).toEqual({
        command: 'codegraph.cmd',
        args: ['serve', '--mcp'],
    });

    expect(config.mcpServers.playwright).toEqual({
        command: 'node',
        args: ['./node_modules/@playwright/mcp/cli.js'],
    });
});
