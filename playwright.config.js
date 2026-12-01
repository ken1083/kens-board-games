import { defineConfig, devices } from '@playwright/test';

// End-to-end tests run against the production build, configured like Render
// (NODE_ENV=production, same-origin Socket.IO, snapshots off).
const PORT = 3100;
const baseURL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
    testDir: 'e2e',
    timeout: 60_000,
    fullyParallel: false,
    workers: 1, // shared server; the production connection limit is per address
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
    use: {
        baseURL,
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    projects: [{
        name: 'chromium',
        // shortcut: local runs reuse the installed Edge (like the existing browser-check scripts)
        // instead of downloading Playwright's Chromium; CI installs Chromium.
        use: { ...devices['Desktop Chrome'], ...(process.env.CI ? {} : { channel: 'msedge' }) },
    }],
    webServer: {
        command: 'npm run build && node platform/server/src/start.cjs',
        url: `${baseURL}/healthz`,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
        env: {
            NODE_ENV: 'production',
            PORT: String(PORT),
            RENDER_EXTERNAL_URL: baseURL,
            SESSION_SECRET: 'e2e-test-only-session-secret-not-for-production',
            ROOM_SNAPSHOT_PATH: '',
            LOG_LEVEL: 'warn',
        },
    },
});
