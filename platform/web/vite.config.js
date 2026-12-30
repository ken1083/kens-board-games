import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { webAliases } from './aliases.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The bundled libraries require their license notices to ship with the site; the lobby footer links to this file.
  build: { license: { fileName: 'licenses/open-source.txt' } },
  server: {
    host: true,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        // End a response the server dropped, or /dev/logs waits forever after a server restart.
        configure: proxy => proxy.on('proxyRes', (proxyRes, _req, res) => proxyRes.on('close', () => res.end())),
      },
      '/socket.io': {
        target: 'http://localhost:3000',
        ws: true,
      },
    },
  },
  resolve: {
    // Path aliases and packages games/* import from platform/web; shared with vitest.config.js.
    alias: webAliases,
  },
})
