// Open an existing reader/chapter for resizable review links, without replacing content.
import { rules as forSaleRules } from '../../../../games/for-sale/shared/rules.js';
import { rules as treasureHuntRules } from '../../../../games/treasure-hunt/shared/rules.js';
import { rules as marrakechRules } from '../../../../games/marrakech/shared/rules.js';
import { rules as noThanksRules } from '../../../../games/no-thanks/shared/rules.js';
import { rules as highSocietyRules } from '../../../../games/high-society/shared/rules.js';
import { rules as battleLineRules } from '../../../../games/battle-line/shared/rules.js';
import { translate } from '../../src/i18n/runtime.js';

const query = new URLSearchParams(location.search);
const locale = query.get('locale') || 'en';
const visible = node => node?.getClientRects().length;
const button = key => [...document.querySelectorAll('button')].find(node => visible(node)
    && (node.textContent.trim() === translate(key, locale) || node.getAttribute('aria-label') === translate(key, locale)));
async function waitFor(find) {
    const until = Date.now() + 15000;
    while (Date.now() < until) {
        const result = find();
        if (result) return result;
        await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('Rule chapter review link did not become ready.');
}
async function open() {
    const game = location.pathname.startsWith('/dev/');
    const treasure = location.pathname === '/treasure-hunt' || location.pathname.startsWith('/dev/treasure-hunt/');
    const marrakech = location.pathname === '/marrakech' || location.pathname.startsWith('/dev/marrakech/');
    const noThanks = location.pathname === '/no-thanks' || location.pathname.startsWith('/dev/no-thanks/');
    const highSociety = location.pathname === '/high-society' || location.pathname.startsWith('/dev/high-society/');
    const battleLine = location.pathname === '/battle-line' || location.pathname.startsWith('/dev/battle-line/');
    const rules = battleLine ? battleLineRules : highSociety ? highSocietyRules : noThanks ? noThanksRules : marrakech ? marrakechRules : treasure ? treasureHuntRules : forSaleRules;
    if (!game) {
        await waitFor(() => document.querySelector('.gm-rules') || button('menu:tabs.rules'));
        button('menu:tabs.rules')?.click();
    } else {
        await waitFor(() => document.querySelector(battleLine ? '.bl-board-scroll' : highSociety ? '.hsm-shell' : noThanks ? '.nt-shell' : marrakech ? '[data-board="marrakech"]' : treasure ? '.th-board' : '.fs-shell'));
        const desktop = button('common:gameHub.switchRules') || button('common:gameHub.openRules');
        if (desktop) desktop.click();
        else {
            (await waitFor(() => [...document.querySelectorAll('[data-game-hub-trigger]')].find(visible))).click();
            (await waitFor(() => button('common:gameHub.rulesTab'))).click();
        }
    }
    const reader = await waitFor(() => [...document.querySelectorAll(game ? '.rp-root' : '.gm-rules')].find(visible));
    const index = rules.sections.findIndex(section => section.id === query.get('rulesChapter'));
    if (index >= 0) {
        const directory = reader.querySelector('.rr-directory');
        directory.open = true;
        await new Promise(requestAnimationFrame);
        directory.querySelectorAll('nav button')[index].click();
    } else if (query.get('rulesChapter') === 'source') reader.querySelector('.rr-source').scrollIntoView({ block: 'end' });
    document.documentElement.dataset.rulesChapterReady = query.get('rulesChapter');
}
open().catch(error => {
    document.documentElement.dataset.rulesChapterError = error.message;
    console.error(error);
});
