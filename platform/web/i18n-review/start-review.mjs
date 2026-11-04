import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const repository = fileURLToPath(new URL('../../../', import.meta.url));
// Serve the actual application for copy review.
const server = await createServer({
    root: repository + 'platform/web',
    configFile: repository + 'platform/web/vite.config.js',
    cacheDir: repository + '.browser-check/i18n-review-vite-cache',
    server: { host: '127.0.0.1', port: 5183, strictPort: true, proxy: {
        '/api': { target: 'http://127.0.0.1:3180' },
        '/socket.io': { target: 'http://127.0.0.1:3180', ws: true },
    } },
});
await server.listen();
server.printUrls();
