import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// One alias list for Vite (platform/web/vite.config.js) and Vitest (root vitest.config.js).
// games/* live outside platform/web and have no node_modules of their own, so the packages they
// import must resolve from platform/web, whether npm nests them there or hoists them to the root.
// When a game imports another package that only platform/web declares, add it to WEB_PACKAGES.
const webDir = path.dirname(fileURLToPath(import.meta.url));
const webRequire = createRequire(path.join(webDir, 'package.json'));
const packageDir = name => path.dirname(webRequire.resolve(`${name}/package.json`));

const WEB_PACKAGES = ['react', 'react-dom', 'react-router', 'lucide-react', 'i18next', 'react-i18next'];

export const webAliases = {
    '@': path.join(webDir, 'src'),
    '@services': path.join(webDir, 'src/core/services'),
    '@hooks': path.join(webDir, 'src/hooks'),
    '@utils': path.join(webDir, 'src/lib'),
    '@constants': path.join(webDir, 'src/constants'),
    '@core': path.join(webDir, 'src/core'),
    '@shared': path.resolve(webDir, '../../shared'),
    '@games': path.resolve(webDir, '../../games'),
    'react/jsx-runtime': webRequire.resolve('react/jsx-runtime'),
    ...Object.fromEntries(WEB_PACKAGES.map(name => [name, packageDir(name)])),
};
