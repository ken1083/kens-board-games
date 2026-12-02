import { defineConfig } from 'vitest/config';
import path from 'path';
import { createRequire } from 'module';

// Resolve web-only packages the way Node would from platform/web, so tests in
// games/* work whether npm nests them under platform/web or hoists them to the root.
const webRequire = createRequire(path.resolve(__dirname, 'platform/web/package.json'));
const webPackage = name => path.dirname(webRequire.resolve(`${name}/package.json`));

export default defineConfig({
    resolve: {
        alias: {
            '@shared': path.resolve(__dirname, 'shared'),
            '@games': path.resolve(__dirname, 'games'),
            '@services': path.resolve(__dirname, 'platform/web/src/core/services'),
            '@hooks': path.resolve(__dirname, 'platform/web/src/hooks'),
            '@core': path.resolve(__dirname, 'platform/web/src/core'),
            '@utils': path.resolve(__dirname, 'platform/web/src/lib'),
            'lucide-react': webPackage('lucide-react'),
            'react-router': webPackage('react-router'),
            'i18next': webPackage('i18next'),
            'react-i18next': webPackage('react-i18next'),
            '@':path.resolve(__dirname, 'platform/web/src'),
        },
    },
    test: {
        include: ['**/*.test.{js,mjs}'],
        exclude: ['**/node_modules/**', '**/dist/**', '**/.claude/**', '**/.worktrees/**', '**/worktrees/**', '**/.browser-check/**'],
        environment: 'node',
    }
});
