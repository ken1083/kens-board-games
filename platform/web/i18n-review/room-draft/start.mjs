import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../../', import.meta.url)).replaceAll('\\', '/');
const draftPath = root + 'platform/web/i18n-review/room-draft/';
const plugin = {
    name: 'isolated-room-copy-review', enforce: 'pre',
    transform(code, id) {
        const path = id.replaceAll('\\', '/').split('?')[0];
        if (path.endsWith('/platform/web/src/core/services/socket.js')) return { code: code + `\nimport { installRoomFixtures } from '/@fs/${draftPath}fixtures.js';\ninstallRoomFixtures(socket, CLIENT_EVENTS, SERVER_EVENTS);`, map: null };
    },
    transformIndexHtml(html, context) {
        return context.path.startsWith('/@fs/') ? html : { html, tags: [{ tag: 'script', attrs: { type: 'module', src: '/@fs/' + draftPath + 'toolbar.js' }, injectTo: 'body' }] };
    },
    configureServer(server) {
        server.middlewares.use((request, response, next) => {
            if (request.url?.split('?')[0] === '/api/session') {
                response.setHeader('Content-Type', 'application/json');
                response.end(JSON.stringify({ playerId: 'room-draft-self' })); return;
            }
            if (request.url?.startsWith('/api/') || request.url?.startsWith('/socket.io')) {
                response.statusCode = 503; response.end('Room draft uses local fixtures only.'); return;
            }
            next();
        });
    },
};
const server = await createServer({ root: root + 'platform/web', configFile: root + 'platform/web/vite.config.js',
    cacheDir: root + '.browser-check/room-draft-vite-cache', plugins: [plugin], server: { host: '127.0.0.1', port: 5190, strictPort: true },
});
await server.listen(); server.printUrls();
console.log('Room draft: http://127.0.0.1:5190/for-sale/DRAF?locale=zh-CN&roomScene=host-open');
