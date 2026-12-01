import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
    resolve: {
        alias: {
            '@shared': path.resolve(__dirname, 'shared'),
            '@games': path.resolve(__dirname, 'games'),
            '@services': path.resolve(__dirname, 'platform/web/src/core/services'),
            '@hooks': path.resolve(__dirname, 'platform/web/src/hooks'),
            '@core': path.resolve(__dirname, 'platform/web/src/core'),
            '@utils': path.resolve(__dirname, 'platform/web/src/lib'),
            'lucide-react': path.resolve(__dirname, 'platform/web/node_modules/lucide-react'),
            'react-router': path.resolve(__dirname, 'platform/web/node_modules/react-router'),
            '@': path.resolve(__dirname, 'platform/web/src'),
        },
    },
    test: {
        include: ['**/*.test.{js,mjs}'],
        exclude: ['**/node_modules/**', '**/dist/**', '**/.claude/**', '**/.worktrees/**', '**/worktrees/**', '**/.browser-check/**'],
        environment: 'node',
    }
});
