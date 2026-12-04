import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { webAliases } from './aliases.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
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
