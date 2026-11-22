import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { translate } from '../../src/i18n/runtime.js';

const base = process.env.NO_THANKS_DEV_URL || 'http://127.0.0.1:5197';
const directory = '.browser-check/no-thanks-board-applied';
const locales = ['zh-CN', 'zh-TW', 'en'];
const cases = [
    { id: 'fresh', scenario: 'fresh', title: '开局 · 暂无收集的牌' },
    { id: 'hidden', scenario: 'mid-runs', title: '中局 · 隐藏筹码和牌分' },
    { id: 'public', scenario: 'mid-runs-public', title: '中局 · 公开筹码和分数' },
    { id: 'pot', scenario: 'big-pot', title: '牌上有筹码 · 拿牌按钮' },
    { id: 'no-chips', scenario: 'no-chips', title: '零筹码 · 必须拿牌', viewport: [300, 650] },
    { id: 'waiting', scenario: 'layout-7-long', title: '七人横屏 · 等待长昵称玩家', seat: 0, viewport: [844, 390] },
    { id: 'spectator', scenario: 'layout-7', title: '观战中 · 当前回合', seat: 'spectator' },
    { id: 'winner', scenario: 'game-over', title: '终局 · 单独获胜', state: 'summary', viewport: [1440, 900] },
    { id: 'tie', scenario: 'tied-game-over', title: '终局 · 并列获胜', state: 'summary' },
    { id: 'ranking', scenario: 'tied-game-over', title: '排名弹窗 · 并列与负分' },
    { id: 'pending', scenario: 'decision-guard', title: '提交中 · 等待服务器', state: 'pending' },
    { id: 'timeout', scenario: 'decision-guard', title: '提交超时 · 恢复操作', state: 'timeout' },
    { id: 'disconnected', scenario: 'decision-guard', title: '断线 · 操作未发出', state: 'disconnected' },
];

function urlFor(scene, locale) {
    const mode = scene.scenario === 'decision-guard' ? 'live' : 'view';
    const query = new URLSearchParams({ mode, seat: scene.seat ?? 0, locale, capture: '1' });
    if (scene.state) query.set('noThanksReview', scene.state);
    return `${base}/dev/no-thanks/${scene.scenario}?${query}`;
}

const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];

async function checkGeometry(page, description) {
    const overflow = await page.evaluate(() => {
        if (document.documentElement.scrollWidth > innerWidth + 1) return 'page';
        for (const element of document.querySelectorAll('.nt-numbers, .nt-btn, .nt-hint')) {
            if (element.scrollWidth > element.clientWidth + 1) return element.className;
        }
        const hint = document.querySelector('.nt-hint');
        if (hint?.getBoundingClientRect().bottom > innerHeight + 1) return 'offscreen turn hint';
        return null;
    });
    assert.equal(overflow, null, description);
}

async function checkCopy(page, scene, locale) {
    const t = (key, params) => translate(`no-thanks:${key}`, locale, params);
    const pass = page.locator('[data-nt-action="pass"]');
    const take = page.locator('[data-nt-action="take"]');
    const hint = page.locator('.nt-hint');
    if (scene.id === 'fresh') {
        assert.equal(await page.locator('.nt-handrow').first().innerText(), t('player.empty'));
        assert.equal(await pass.getAttribute('aria-label'), t('turn.passLabel'));
    }
    if (scene.id === 'pot') {
        const hand = page.locator('.nt-handrow').first();
        assert.equal(await hand.getByRole('img').count(), 4);
        for (const value of [7, 8, 9, 20]) {
            assert.equal(await hand.getByRole('img', { name: String(value), exact: true }).count(), 1,
                'each collected card has one accessible name');
        }
    }
    if (scene.id === 'waiting') {
        const name = await page.locator('.nt-seat[aria-current="true"] .nt-who').innerText();
        assert.equal(await hint.innerText(), t('turn.other', { name }));
        assert.ok(await pass.isDisabled() && await take.isDisabled());
    }
    if (scene.id === 'waiting' && locale === 'en') {
        const edges = await page.locator('.nt-handrow').evaluateAll(hands =>
            hands.map(hand => hand.getBoundingClientRect().left));
        assert.ok(edges.every(edge => Math.abs(edge - edges[0]) <= 1),
            'all seven card groups share a left edge at 844×390');
        const fields = await page.locator('.nt-numbers').evaluateAll(rows => rows.map(row =>
            Array.from(row.querySelectorAll('.nt-chipline, .nt-stat'), field => field.getBoundingClientRect().left)));
        assert.ok(fields.every(row => row.every((left, i) => Math.abs(left - fields[0][i]) <= 1)),
            'tokens, card score and total each start at the same position across seats');
    }
    if (scene.id === 'hidden' || scene.id === 'public') {
        const opponent = page.locator('.nt-seat').nth(1);
        assert.equal(await opponent.locator('.nt-chipline').innerText(), scene.id === 'hidden' ? '?' : '8');
        if (scene.id === 'hidden') {
            assert.equal(await opponent.locator('.nt-stat b').first().innerText(), '?');
            assert.equal(await opponent.locator('.nt-stat b').last().innerText(), '-');
            assert.equal(await opponent.locator('.nt-numbers > .sr-only').textContent(), t('player.tokensHidden'));
        }
    }
    if (scene.id === 'no-chips') {
        assert.equal(await pass.isDisabled(), true);
        assert.equal(await take.isEnabled(), true);
        assert.equal(await hint.innerText(), t('turn.noTokens', { turn: t('turn.yours') }));
        assert.equal(await pass.locator(':scope > span').evaluate(label =>
            Math.round(label.getBoundingClientRect().height / parseFloat(getComputedStyle(label).lineHeight))), 1);
    }
    if (scene.id === 'spectator') {
        assert.equal(await take.count(), 0);
        assert.equal(await page.locator('.nt-spectator').innerText(), t('turn.spectating'));
    }
    if (scene.id === 'winner' || scene.id === 'tie') {
        assert.equal(await page.locator('dialog[open]').count(), 0);
        assert.equal(await page.getByRole('button', { name: t('results.view') }).count(), 1);
        assert.equal(await page.getByRole('img', { name: t('table.emptyCard') }).count(), 1);
    }
    if (scene.id === 'winner') {
        const names = await page.locator('.nt-seat').nth(2).locator('.nt-who').innerText();
        const points = t('results.points', { count: 19 });
        assert.ok((await page.locator('[data-chat-message="system"]:visible').innerText())
            .includes(t('records.won', { names, points })));
    }
    if (scene.id === 'ranking') {
        const dialog = page.getByRole('dialog', { name: t('results.title') });
        assert.equal(await dialog.isVisible(), true);
        assert.equal(await dialog.locator('.nt-gorow.win').count(), 2);
    }
    if (scene.id === 'pending') {
        assert.equal(await take.isDisabled(), true);
        assert.equal(await hint.innerText(), t('turn.pending', { turn: t('turn.yours') }));
    }
    if (scene.id === 'timeout' || scene.id === 'disconnected') {
        assert.equal(await take.isEnabled(), true);
        assert.equal(await page.locator('[data-toast-type="error"] p').innerText(), t(scene.id === 'timeout' ? 'feedback.timeout' : 'feedback.offline'));
    }
}

async function capture(scene, locale) {
    const [width, height] = scene.viewport ?? [390, 844];
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    page.on('pageerror', error => errors.push(error.message));
    try {
        const url = urlFor(scene, locale);
        await page.goto(url);
        await page.locator('.nt-shell').waitFor();
        await page.waitForFunction(language => document.documentElement.lang === language, locale);
        if (scene.state) {
            await page.waitForFunction(state => document.documentElement.dataset.noThanksReviewReady === state, scene.state);
        }
        await page.evaluate(() => document.fonts.ready);
        await checkCopy(page, scene, locale);
        await checkGeometry(page, `${scene.id} ${locale} ${width}×${height}`);
        await page.screenshot({
            path: `${directory}/${scene.id}-${locale}.png`, animations: 'disabled',
            style: 'details[class~="group/dev"] { visibility: hidden }',
        });

        if (scene.id === 'ranking' && locale === 'en') {
            await page.setViewportSize({ width: 320, height: 568 });
            const close = page.getByRole('button', { name: translate('no-thanks:results.close', locale) });
            const target = await close.boundingBox();
            assert.ok(target.width >= 44 && target.height >= 44, 'compact rankings keep a 44px close target');
        }
        if (scene.id === 'waiting' && locale === 'zh-CN') {
            const hint = page.locator('.nt-hint');
            const before = await hint.innerText();
            const card = await page.locator('#nt-center-card svg text').first().textContent();
            await page.keyboard.press('s');
            await page.locator('.settings-panel select').selectOption('en');
            await page.keyboard.press('Escape');
            await page.waitForFunction(previous => document.querySelector('.nt-hint')?.textContent !== previous, before);
            await checkCopy(page, scene, 'en');
            assert.equal(await page.locator('#nt-center-card svg text').first().textContent(), card);
            await checkGeometry(page, 'same-viewport switch');
        }
        if (scene.id === 'waiting' || scene.id === 'no-chips') {
            const [width, height] = scene.id === 'waiting' ? [568, 320] : [320, 568];
            await page.setViewportSize({ width, height });
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            await checkGeometry(page, `${scene.id} ${locale} at ${width}×${height}`);
            if (scene.id === 'waiting') {
                const cost = page.locator('[data-nt-action="pass"] .nt-btn-chips');
                assert.equal(await cost.count(), 1, 'the pass button groups the payment and token icon');
                const bounds = await cost.boundingBox();
                const icon = await cost.locator('svg').boundingBox();
                assert.ok(Math.abs(bounds.y + bounds.height / 2 - icon.y - icon.height / 2) <= 1,
                    'the token icon stays on the same line as the payment');
            }
        }
        return url;
    } finally {
        await page.close();
    }
}

try {
    await mkdir(directory, { recursive: true });
    const manifest = [];
    for (const scene of cases) {
        const checks = await Promise.allSettled(locales.map(locale => capture(scene, locale)));
        const failures = checks.filter(result => result.status === 'rejected');
        if (failures.length) throw new AggregateError(failures.map(result => result.reason), scene.id);
        manifest.push({ ...scene, urls: Object.fromEntries(locales.map((locale, index) => [locale, checks[index].value])) });
        console.log(`${scene.id}: ${locales.join(', ')}`);
    }
    assert.deepEqual(errors, [], 'no browser runtime errors');
    await writeFile(`${directory}/scenarios.json`, JSON.stringify(manifest, null, 2));
    console.log(`${cases.length * locales.length} localized browser captures verified`);
} finally {
    await browser.close();
}
