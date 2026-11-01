// Isolated component combinations inside the existing Catan scenario layout.
// Run with the worktree dev server on localhost:5173.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await page.goto(`${process.env.CATAN_DEV_URL || 'http://localhost:5173'}/dev/catan/asset-gallery?mode=view&seat=0`);
    await page.locator('.catan-intel-slot .catan-player-card').first().waitFor();
    await page.evaluate(async (frontendPath) => {
        const { default: React } = await import('/node_modules/.vite/deps/react.js');
        const { default: ReactDOM } = await import('/node_modules/.vite/deps/react-dom_client.js');
        const { default: IntelRail } = await import(`${frontendPath}components/hud/IntelRail.jsx`);
        const { scenarios } = await import(`${frontendPath}devScenarios.js`);
        const host = document.querySelector('.catan-intel-slot');
        // Only this isolated browser page is changed, not the app or fixture files.
        host.replaceChildren();
        const root = ReactDOM.createRoot(host);
        window.renderIntelCombination = (count, sameHost, allDiscarding = false, timed = false) => {
            const ids = ['seat-0', 'seat-1', 'seat-2', 'seat-3'];
            const state = scenarios.find(s => s.id === 'asset-gallery').seed.state({ ids });
            state.players = state.players.slice(0, count);
            state.players[0].name = 'WWWWWWWWWWWWWWW';
            state.players[0].score = 12;
            if (allDiscarding) {
                state.phase = 'WAIT_DISCARD';
                state.pendingDiscards = Object.fromEntries(ids.slice(0, count).map(id => [id, 1]));
            }
            if (timed) state.turnTimer = { status: 'running', deadlineAt: Date.now() + 30000, remainingMs: null, revision: 0 };
            root.render(React.createElement(IntelRail, {
                gameState: state, currentPlayerId: ids[0], hostId: ids[sameHost ? 0 : 1], hideBank: true,
            }));
        };
    }, `/@fs/${fileURLToPath(new URL('./', import.meta.url)).replaceAll('\\', '/')}`);
    let checked = 0;
    let budgetChecked = 0;
    const readableScrollCases = [];
    const roleOverflows = [];
    for (const [width, height] of [[320, 568], [360, 800], [390, 844], [430, 932], [600, 800], [600, 600], [767, 768], [1024, 1024], [1280, 1400], [1440, 1920], [1180, 1000], [1440, 1080], [1800, 1200], [1280, 1000], [1440, 1000], [1440, 1035], [1440, 1070], [1920, 1000], [1920, 1280], [1440, 700], [1440, 768], [1440, 900], [1440, 999], [1100, 700], [767, 700], [1920, 900], [701, 700], [768, 700]]) {
        await page.setViewportSize({ width, height });
        for (const count of [2, 3, 4]) for (const sameHost of [false, true]) {
            await page.evaluate(([n, same]) => window.renderIntelCombination(n, same), [count, sameHost]);
            await page.waitForFunction(([n]) => {
                const list = document.querySelector('.catan-intel-slot .catan-player-list');
                return list?.children.length === n && list.querySelector('.catan-player-role')?.textContent.trim() === 'YOU';
            }, [count, sameHost]);
            const result = await page.locator('.catan-intel-slot').evaluate(el => {
                const cards = [...el.querySelectorAll('.catan-player-card')];
                const rows = cards.map(card => {
                    const box = card.getBoundingClientRect();
                    const head = card.querySelector('.catan-player-card-head').getBoundingClientRect();
                    const role = card.querySelector('.catan-player-role');
                    if (role) role.scrollLeft = role.scrollWidth;
                    const score = card.querySelector('.catan-player-score').getBoundingClientRect();
                    return { x: box.x, right: box.right, y: box.y, headHeight: head.height,
                        headContentsFit: [...card.querySelectorAll('.catan-player-name, .catan-player-role, .catan-player-score')].every(element => {
                            const rect = element.getBoundingClientRect();
                            return rect.top >= head.top - 1 && rect.bottom <= head.bottom + 1;
                        }),
                        role: role?.textContent || '', overflow: !!role && role.scrollWidth > role.clientWidth,
                        roleReachable: !role || role.scrollWidth <= role.clientWidth || role.scrollLeft > 0,
                        overlap: !!role && role.getBoundingClientRect().right > score.x + 1,
                        statsFit: [...card.querySelectorAll('.catan-intel-stat')].every(stat => {
                            const face = stat.firstElementChild.getBoundingClientRect();
                            const cell = stat.getBoundingClientRect();
                            return face.left >= cell.left - 1 && face.right <= cell.right + 1 && cell.right <= box.right;
                        }) };
                });
                const name = cards[0].querySelector('.catan-player-name');
                name.scrollLeft = name.scrollWidth;
                return { rows, nameReachable: name.scrollWidth <= name.clientWidth || name.scrollLeft > 0,
                    stageHeight: document.querySelector('.catan-canvas').getBoundingClientRect().height };
            });
            assert.equal(result.rows.length, count);
            assert.deepEqual(result.rows.map(r => r.role.trim()), ['YOU', ...Array(count - 1).fill('')]);
            assert.ok(result.rows.every(r => r.x >= 0 && r.right <= width && (height < width || Math.abs(r.y - result.rows[0].y) < 1)
                && r.headContentsFit && !r.overlap && r.roleReachable && r.statsFit));
            assert.ok(result.nameReachable);
            if (width < 768) assert.ok(Math.abs(result.stageHeight - height) < 1);
            if (result.rows.some(r => r.overflow)) roleOverflows.push({ width, count, sameHost });
            if (width === 320) await page.screenshot({ path: join(tmpdir(), `catan-intel-${count}p-${sameHost ? 'you-host' : 'split'}.png`), fullPage: true });
            checked++;
        }
        if (height >= 700 && width > height) {
            for (const timed of [false, true]) {
                await page.evaluate(timed => window.renderIntelCombination(4, true, true, timed), timed);
                await page.waitForFunction(timed => document.querySelectorAll('.catan-intel-slot .catan-player-status').length === 4
                    && document.querySelectorAll('.catan-intel-slot [role="timer"]').length === (timed ? 4 : 0), timed);
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                const result = await page.locator('.catan-player-list').evaluate(list => {
                    const fits = list.scrollHeight <= list.clientHeight + 1;
                    list.scrollTop = list.scrollHeight;
                    const reachable = list.lastElementChild.getBoundingClientRect().bottom <= list.getBoundingClientRect().bottom + 1;
                    list.scrollTop = 0;
                    const statusHeight = [...list.querySelectorAll('.catan-player-status')].reduce((sum, status) => {
                        const style = getComputedStyle(status);
                        return sum + status.getBoundingClientRect().height + parseFloat(style.marginTop) + parseFloat(style.marginBottom);
                    }, 0);
                    const reserved = parseFloat(list.closest('.catan-intel-rail').style.getPropertyValue('--catan-status-total-height'));
                    const contentsFit = [...list.querySelectorAll('.catan-player-card')].every(card => {
                        const pieces = card.querySelector('.catan-player-piece-column').getBoundingClientRect();
                        return pieces.bottom <= card.getBoundingClientRect().bottom
                            && [...card.querySelectorAll('.catan-intel-stat')].every(stat => {
                                const face = stat.firstElementChild.getBoundingClientRect();
                                const count = stat.querySelector('.catan-intel-count').getBoundingClientRect();
                                return face.width >= 11 && face.height >= 15 && face.top >= card.querySelector('.catan-player-card-head').getBoundingClientRect().bottom - 1
                                    && count.bottom <= pieces.top + 1 && stat.getBoundingClientRect().bottom <= pieces.top + 1;
                            });
                    });
                    return { fits, reachable, contentsFit, budgetMatches: Math.abs(statusHeight - reserved) <= 1 };
                });
                assert.ok(result.contentsFit && result.reachable && result.budgetMatches,
                    `${width}×${height}, timed=${timed}: actual status budget, readable statistics and reachable players: ${JSON.stringify(result)}`);
                if (!result.fits) readableScrollCases.push({ width, height, timed });
                budgetChecked++;
            }
        }
    }
    console.log(JSON.stringify({ checked, budgetChecked, readableScrollCases, roleOverflows }));
} finally {
    await browser.close();
}
