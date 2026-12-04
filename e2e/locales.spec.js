import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { getEnabledGames } from '../shared/game-registry.js';

// Every enabled game, lobby → game menu → room → game, in all three locales.
// Language switches happen inside the app (Settings → Language) so each player keeps one
// Socket.IO connection: production allows 30 connections per address per minute.

const LOCALES = ['en', 'zh-CN', 'zh-TW'];
const SITE = "Ken's Board Games";
const json = (locale, ns) => JSON.parse(readFileSync(`platform/web/src/i18n/locales/${locale}/${ns}.json`, 'utf8'));
const copy = Object.fromEntries(LOCALES.map(locale => {
    const [common, settings, room, games, lobby, menu] = ['common', 'settings', 'room', 'games', 'lobby', 'menu'].map(ns => json(locale, ns));
    return [locale, {
        more: common.navigation.more, back: common.navigation.backToLobby,
        settings: settings.panel.title, language: settings.panel.language, close: settings.panel.close,
        nickname: room.nickname, code: room.code, create: room.create, enter: room.enter,
        empty: room.seats.empty, start: room.actions.startGame, playerCount: room.configuration.playerCount,
        gameName: id => games[id].name,
        // Browser tab titles, most specific part first.
        lobbyTitle: `${lobby.title} · ${SITE}`,
        menuTitle: id => `${games[id].name} · ${SITE}`,
        roomTitle: (id, roomCode) => `${games[id].name} · ${menu.savedRooms.code.replace('{{roomCode}}', roomCode)}`,
    }];
}));
// i18next renders a missing "room:seats.empty" as the bare key "seats.empty": two or more
// dot-joined identifiers that start lowercase, not part of a URL, path or filename.
const RAW_KEY_ALL = /(?<![\w./:-])[a-z][a-zA-Z0-9]+(?:\.[a-z][a-zA-Z0-9]+)+(?![\w/(-]|\.\w)/g;
const NOT_A_KEY = /\.(com|org|net|io|dev|app|html|js|css|json|png|svg|pdf)$/;

// Contexts from the worker-scoped `browser` outlive the test unless closed: each keeps a page
// and a live Socket.IO connection, which slowed later tests until they timed out.
const openContexts = [];
test.afterEach(async () => { await Promise.all(openContexts.splice(0).map(context => context.close())); });

async function newPlayer(browser, locale) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    openContexts.push(context);
    await context.addInitScript(value => {
        if (!sessionStorage.getItem('e2e-locale-set')) {
            localStorage.setItem('boardgames.locale', value);
            sessionStorage.setItem('e2e-locale-set', '1');
        }
    }, locale);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    return { context, page, errors, locale };
}

/** `title(copy)` is the expected tab title in the player's current language. */
async function expectLocalized(player, where, title) {
    await expect(player.page.locator('html')).toHaveAttribute('lang', player.locale);
    if (title) await expect(player.page, `${where} (${player.locale}) tab title`).toHaveTitle(title(copy[player.locale]));
    const text = await player.page.locator('body').innerText();
    const rawKeys = (text.match(RAW_KEY_ALL) ?? []).filter(match => !NOT_A_KEY.test(match));
    expect(rawKeys, `${where} (${player.locale}) shows raw i18n keys`).toEqual([]);
}

/** Settings → Language → close, using the labels of the language currently shown. */
async function switchLanguage(player, locale) {
    const { page } = player;
    const from = copy[player.locale];
    const settings = page.getByRole('button', { name: from.settings, exact: true });
    if (!await settings.isVisible()) await page.getByRole('button', { name: from.more, exact: true }).click();
    await settings.click();
    await page.getByLabel(from.language, { exact: true }).selectOption(locale);
    player.locale = locale;
    await page.getByRole('button', { name: copy[locale].close, exact: true }).click();
}

test('lobby and every game menu render in all three languages', async ({ browser }) => {
    const player = await newPlayer(browser, 'en');
    await player.page.goto('/');
    for (const locale of LOCALES) {
        if (locale !== player.locale) await switchLanguage(player, locale);
        await expectLocalized(player, 'lobby', c => c.lobbyTitle);
        for (const game of getEnabledGames()) {
            await player.page.getByRole('button', { name: copy[locale].gameName(game.id) }).click();
            await expect(player.page).toHaveURL(new RegExp(`/${game.id}$`));
            await expectLocalized(player, `${game.id} menu`, c => c.menuTitle(game.id));
            await player.page.getByRole('button', { name: copy[locale].back, exact: true }).click();
            await expect(player.page).toHaveURL(/\/$/);
        }
    }
    expect(player.errors).toEqual([]);
});

getEnabledGames().forEach((game, index) => {
    // Rotate the starting locale so the room page is covered in every language across games.
    const startLocale = LOCALES[index % LOCALES.length];
    const { minPlayers, maxPlayers } = game.gamePlay;

    test(`${game.id}: room and game render in all three languages`, async ({ browser }) => {
        const players = [];
        for (let i = 0; i < minPlayers; i++) players.push(await newPlayer(browser, startLocale));
        const [host, ...guests] = players;
        const t = copy[startLocale];

        await host.page.goto(`/${game.id}`);
        await host.page.getByRole('textbox', { name: t.nickname }).fill('P1');
        await host.page.getByRole('button', { name: t.create }).click();
        await host.page.waitForURL(new RegExp(`/${game.id}/[A-Z0-9]{4}$`));
        const roomId = host.page.url().split('/').pop();
        if (minPlayers < maxPlayers) {
            await host.page.getByRole('combobox', { name: t.playerCount }).selectOption(String(minPlayers));
        }
        for (const [i, guest] of guests.entries()) {
            await guest.page.goto(`/${game.id}`);
            await guest.page.getByRole('textbox', { name: t.nickname }).fill(`P${i + 2}`);
            await guest.page.getByRole('textbox', { name: t.code }).fill(roomId);
            await guest.page.getByRole('button', { name: t.enter }).click();
            await guest.page.waitForURL(`**/${game.id}/${roomId}`);
        }
        for (const player of players) {
            await player.page.getByRole('button', { name: t.empty }).first().click();
        }
        await expect(host.page.getByRole('button', { name: t.empty })).toHaveCount(0);
        for (const player of players) await expectLocalized(player, `${game.id} room`, c => c.roomTitle(game.id, roomId));

        await host.page.getByRole('button', { name: t.start }).click();
        for (const player of players) await player.page.waitForURL(/\/play$/);
        await host.page.getByRole('button', { name: t.more, exact: true }).waitFor();

        for (const locale of [startLocale, ...LOCALES.filter(l => l !== startLocale)]) {
            for (const player of players) {
                if (player.locale !== locale) await switchLanguage(player, locale);
                await expectLocalized(player, `${game.id} game`, c => c.roomTitle(game.id, roomId));
            }
        }
        for (const player of players) expect(player.errors, `${game.id} console errors`).toEqual([]);
    });
});
