// Run against a dev server with CATAN_DEV_URL; timers belong after status text.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const sizes = [
    [300, 650], [320, 568], [360, 800],
    [367, 812], [368, 812], [369, 812], [375, 812], [390, 844],
    [430, 932], [600, 900], [767, 1024], [768, 1024],
    [568, 320], [667, 375], [1280, 720], [1440, 900], [1920, 1080],
];
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
    const page = await browser.newPage();
    await page.goto(`${process.env.CATAN_DEV_URL || 'http://localhost:5173'}/dev/catan/timer-long-name?locale=zh-CN&mode=view&seat=0`);
    await page.locator('.catan-player-timer').waitFor();
    await page.waitForFunction(() => /\d+:\d{2}/.test(document.querySelector('.catan-player-timer')?.textContent || ''));
    await page.evaluate(() => document.fonts.ready);
    // Exercise a legal maximum-length name as well as the actual 15-minute timer.
    await page.locator('.catan-player-name').first().evaluate(element => {
        element.textContent = 'WWWWWWWWWWWWWWW';
    });
    const failures = [];
    for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await page.evaluate(async () => {
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            await Promise.all(document.getAnimations().filter(animation => animation instanceof CSSTransition)
                .map(animation => animation.finished.catch(() => {})));
        });
        const errors = await page.locator('.catan-player-slot').first().evaluate(slot => {
            const errors = [];
            const card = slot.querySelector('.catan-player-card');
            const entries = ['name', 'role', 'score'].map(key => {
                const element = card.querySelector(`.catan-player-${key}`);
                return { key, element, box: element?.getBoundingClientRect() };
            });
            const cardBox = card.getBoundingClientRect();
            for (const { key, element, box } of entries) {
                if (!element || !box.width || !box.height) {
                    errors.push(`${key} is missing or hidden`);
                } else if (box.left < cardBox.left - 1 || box.right > cardBox.right + 1
                    || box.top < cardBox.top - 1 || box.bottom > cardBox.bottom + 1) {
                    errors.push(`${key} extends outside the player card`);
                }
            }
            const status = slot.querySelector('.catan-player-status');
            const timer = status?.querySelector('[role="timer"]');
            const label = status?.querySelector('.catan-player-status-text');
            if (!timer || !label || label.nextElementSibling !== timer) {
                errors.push('timer must follow the status text');
            } else {
                const box = timer.getBoundingClientRect();
                const statusBox = status.getBoundingClientRect();
                if (box.top < label.getBoundingClientRect().bottom - 0.5) errors.push('timer must occupy a separate line below status text');
                if (!box.width || !box.height || box.left < statusBox.left - 1 || box.right > statusBox.right + 1
                    || box.top < cardBox.bottom - 1 || box.bottom > statusBox.bottom + 1) errors.push('timer is clipped or overlaps the player card');
                for (const textBox of label.getClientRects()) {
                    if (box.left < textBox.right - 0.5 && box.right > textBox.left + 0.5
                        && box.top < textBox.bottom - 0.5 && box.bottom > textBox.top + 0.5) errors.push('timer overlaps status text');
                }
            }
            for (let i = 0; i < entries.length; i++) for (let j = i + 1; j < entries.length; j++) {
                const a = entries[i], b = entries[j];
                if (a.box && b.box && a.box.left < b.box.right - 0.5 && a.box.right > b.box.left + 0.5
                    && a.box.top < b.box.bottom - 0.5 && a.box.bottom > b.box.top + 0.5) {
                    errors.push(`${a.key} overlaps ${b.key}`);
                }
            }
            const name = entries[0].element;
            name.scrollLeft = name.scrollWidth;
            if (name.scrollWidth > name.clientWidth && name.scrollLeft === 0) errors.push('long name cannot scroll');
            name.scrollLeft = 0;
            if (document.documentElement.scrollWidth > innerWidth + 1) errors.push('page overflows horizontally');
            const list = slot.parentElement;
            if (innerWidth > innerHeight && innerHeight >= 700 && list.scrollHeight > list.clientHeight + 1) {
                errors.push('desktop player list exceeds its height budget');
            }
            if (innerHeight >= innerWidth) {
                const lowest = Math.max(...[...list.children].map(player => player.getBoundingClientRect().bottom));
                if (lowest > list.getBoundingClientRect().bottom + 1) errors.push('portrait row does not contain its tallest player');
                const board = document.querySelector('.catan-board-slot').getBoundingClientRect();
                if (lowest > board.top + 1) errors.push('portrait intel overlaps the board');
            } else if (innerHeight < 700) {
                list.scrollTop = list.scrollHeight;
                if (list.lastElementChild.getBoundingClientRect().bottom > list.getBoundingClientRect().bottom + 1) {
                    errors.push('last player is unreachable in short landscape');
                }
                list.scrollTop = 0;
            }
            return errors;
        });
        if (errors.length) failures.push({ width, height, errors });
    }
    console.log(JSON.stringify({ checked: sizes.length, failures }, null, 2));
    assert.deepEqual(failures, [], 'timer must follow status text; name, role and VP must remain visible and separate');
} finally {
    await browser.close();
}
