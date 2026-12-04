import { defineConfig } from 'vitest/config';
import { webAliases } from './platform/web/aliases.js';

export default defineConfig({
    resolve: {
        // Same aliases as platform/web/vite.config.js, so tests resolve modules like the build.
        alias: webAliases,
    },
    test: {
        include: ['**/*.test.{js,mjs}'],
        exclude: ['**/node_modules/**', '**/dist/**', '**/.claude/**', '**/.worktrees/**', '**/worktrees/**', '**/.browser-check/**'],
        environment: 'node',
    }
});
