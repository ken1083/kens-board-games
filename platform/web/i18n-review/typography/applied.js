// Opens existing panels and explicit review states without replacing copy.
import { translate } from '../../src/i18n/runtime.js';

const query = new URLSearchParams(location.search);
const locale = query.get('locale') || 'en';
const visible = element => element?.getClientRects().length;
async function waitFor(find) {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
        const element = find();
        if (visible(element)) return element;
        await new Promise(resolve => setTimeout(resolve, 60));
    }
    throw new Error('Review scenario panel did not become available.');
}
async function openPanel() {
    const panel = query.get('typePanel');
    if (!panel) return;
    const t = key => translate(key, locale);
    const findButton = predicate => [...document.querySelectorAll('button')].find(button => visible(button) && predicate(button));
    if (panel === 'settings') {
        (await waitFor(() => findButton(button => button.matches('.settings-trigger')))).click();
    } else if (panel === 'members' || panel === 'keys') {
        (await waitFor(() => findButton(button => button.getAttribute('aria-label') === t('common:navigation.more')))).click();
        const target = await waitFor(() => findButton(button => button.closest('#game-more-menu') &&
            (panel === 'members' ? button.getAttribute('aria-keyshortcuts') === 'O' : button.textContent.trim() === t('common:help.keyboard'))));
        target.click();
    } else if (panel === 'chat') {
        await waitFor(() => document.querySelector('.fs-shell'));
        if (![...document.querySelectorAll('.cp-input')].some(visible)) {
            (await waitFor(() => findButton(button => button.hasAttribute('data-game-hub-trigger') ||
                button.getAttribute('aria-label') === t('game:gameHub.openChat')))).click();
        }
    }
    document.documentElement.dataset.typePanelReady = panel;
}
openPanel().catch(error => {
    document.documentElement.dataset.typePanelError = error.message;
    console.error(error);
});

async function openBoardState() {
    const state = query.get('boardReviewState');
    if (state === 'pending') {
        (await waitFor(() => document.querySelector('[data-fs-action="bid"]:not(:disabled)'))).click();
    } else if (state === 'loading') {
        await waitFor(() => document.querySelector('.fs-loading-card'));
    } else return;
    document.documentElement.dataset.boardReviewStateReady = state;
}
openBoardState().catch(error => console.error(error));

if (query.has('feedbackScene')) import('../for-sale-feedback/applied.js');
if (query.has('rulesChapter')) import('../for-sale-rules/open.js');
if (query.has('treasureBoardScene')) import('../treasure-hunt/open.js');
if (query.has('treasureFeedback')) import('../treasure-hunt/open-feedback.js');
if (query.has('treasureReview')) import('../treasure-hunt/open-review.js');
if (query.has('marrakechReview')) import('../marrakech/open.js');
if (query.has('marrakechFeedback')) import('../marrakech/open-feedback.js');
if (location.pathname.startsWith('/dev/no-thanks/') && (query.has('noThanksReview') || query.get('capture') === '1')) {
    import('../no-thanks/open.js');
}
if (location.pathname.startsWith('/dev/no-thanks/') && query.has('noThanksFeedback')) {
    import('../no-thanks/open-feedback.js');
}
if (location.pathname.startsWith('/dev/high-society/') && query.has('highSocietyFeedback')) {
    import('../high-society/open-feedback.js');
}
