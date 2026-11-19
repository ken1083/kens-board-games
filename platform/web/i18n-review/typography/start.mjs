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
const boardStates = {
    name: 'for-sale-review-states', enforce: 'post',
    transform(code, id) {
        if (!id.replaceAll('\\', '/').split('?')[0].endsWith('/games/for-sale/frontend/Board.jsx')) return;
        const pending = /if \(!previewMode\)\s*setActionPending\(true\);/;
        const missing = /if\s*\(!displayGameState\s*\|\|\s*viewerRole\s*===\s*["']pending["']\)\s*\{/;
        if (!pending.test(code) || !missing.test(code)) throw new Error('For Sale review-state guards need updating');
        return { code: 'const __forSaleReviewState = new URLSearchParams(location.search).get("boardReviewState");\n' + code
            .replace(pending, 'if (!previewMode || __forSaleReviewState === "pending") setActionPending(true);')
            .replace(missing, 'if (__forSaleReviewState === "loading" || !displayGameState || viewerRole === "pending") {'), map: null };
    },
};
const server = await createServer({
    root: root + 'platform/web', configFile: root + 'platform/web/vite.config.js',
    cacheDir: root + '.browser-check/typography-applied-vite-cache', plugins: [plugin, boardStates],
    server: { host: '127.0.0.1', port: 5194, strictPort: true,
        fs: { allow: [root] }, proxy: { '/api': 'http://127.0.0.1:3192', '/socket.io': { target: 'http://127.0.0.1:3192', ws: true } } },
});
await server.listen();
server.printUrls();
