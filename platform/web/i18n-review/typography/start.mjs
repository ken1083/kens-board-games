import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../../', import.meta.url)).replaceAll('\\', '/');
const directory = root + 'platform/web/i18n-review/typography/';
const plugin = {
    name: 'applied-typography-scenarios', enforce: 'pre',
    transform(code, id) {
        if (id.replaceAll('\\', '/').split('?')[0].endsWith('/platform/web/src/core/services/socket.js')) {
            return code + `\nif (new URLSearchParams(location.search).has('roomScene')) {
                const { installRoomFixtures } = await import('/@fs/${root}platform/web/i18n-review/room-draft/fixtures.js');
                installRoomFixtures(socket, CLIENT_EVENTS, SERVER_EVENTS);
            }`;
        }
    },
    transformIndexHtml(html, context) {
        if (context.path.startsWith('/@fs/')) return html;
        return { html, tags: [
            { tag: 'script', attrs: { type: 'module', src: '/@fs/' + directory + 'applied.js' }, injectTo: 'head' },
        ] };
    },
};
const server = await createServer({
    root: root + 'platform/web', configFile: root + 'platform/web/vite.config.js',
    cacheDir: root + '.browser-check/typography-applied-vite-cache', plugins: [plugin],
    server: { host: '127.0.0.1', port: 5194, strictPort: true,
        fs: { allow: [root] }, proxy: { '/api': 'http://127.0.0.1:3192', '/socket.io': { target: 'http://127.0.0.1:3192', ws: true } } },
});
await server.listen();
server.printUrls();
