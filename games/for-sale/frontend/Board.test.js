import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup as renderMarkup } from 'react-dom/server';
import { LocaleProvider } from '../../../platform/web/src/core/contexts/LocaleContext.jsx';

function renderToStaticMarkup(element, locale = 'en') {
    return renderMarkup(createElement(LocaleProvider, { initialLocale: locale }, element));
}

// Render inside React so the real locale hook runs, while retaining callback checks.
function renderStepper(props) {
    let element;
    function StepperProbe() {
        element = BidStepper(props);
        return element;
    }
    renderToStaticMarkup(createElement(StepperProbe));
    return element;
}
import { beforeEach, expect, it, vi } from 'vitest';
import { PHASES } from '../shared/constants.js';

const harness = vi.hoisted(() => ({ gameState: null, viewerId: 'p1' }));

vi.mock('../../../platform/web/src/hooks/useIdentity', () => ({ useIdentity: () => harness.viewerId }));
vi.mock('../../../platform/web/src/hooks/useGameState', () => ({
    useGameState: () => ({
        gameState: harness.gameState,
        errorMsg: '',
        chatLog: [],
        chatContainerRef: { current: null },
        sendChat: vi.fn(),
    }),
}));
vi.mock('@services/socket', () => ({ socket: { emit: vi.fn(), on: vi.fn(), off: vi.fn() } }));
vi.mock('lucide-react', () => ({
    X: props => createElement('svg', { ...props, className: 'lucide lucide-x' }),
}));
vi.mock('react-router', () => ({ useParams: () => ({ roomId: 'DEV' }) }));
vi.mock('../../../platform/web/src/components/game/GameTopNav', () => ({ GameTopNav: () => null }));
vi.mock('../../../platform/web/src/components/game/GameHub', () => ({ GameHub: () => null }));
vi.mock('../../../platform/web/src/components/game/GameErrorBanner', () => ({ GameErrorBanner: () => null }));

import Board, { BidStepper, OfferArea, PropertyCard, SellingPlayStrip } from './Board.jsx';

const propertyCardStyles = readFileSync(new URL('./for-sale.css', import.meta.url), 'utf8');

it('labels a hidden Traditional Chinese property without exposing its value', () => {
    const html = renderToStaticMarkup(createElement(PropertyCard, {
        value: 18, hidden: true, onClick: vi.fn(),
    }), 'zh-TW');
    expect(html).toContain('aria-label="已蓋放的房產牌"');
    expect(html).not.toContain('fs-property-value');
    expect(html).not.toContain('房產 18');
    expect(html).not.toContain('<button');
});

function playerArticle(html, name) {
    return (html.match(/<article[^>]*>[\s\S]*?<\/article>/g) ?? [])
        .find(article => article.includes(`<strong class="fs-player-name">${name}</strong>`)) ?? '';
}

const props = {
    gameDef: { id: 'for-sale', rules: {} },
    initialRoomData: { hostId: 'p1' },
    initialGameState: {},
    onBackToLobby: vi.fn(),
    onBackToRoom: vi.fn(),
};

beforeEach(() => {
    harness.viewerId = 'p1';
    harness.gameState = {
        phase: PHASES.BUYING,
        players: [
            { id: 'p1', name: 'Ken', seatIndex: 0, bills: 21, bid: 0, properties: [], checks: [] },
            { id: 'p2', name: 'Mira', seatIndex: 1, propertyCount: 0, checkCount: 0, bid: 0 },
            { id: 'p3', name: 'Jon', seatIndex: 2, propertyCount: 0, checkCount: 0, bid: 0 },
        ],
        currentPlayerIndex: 0,
        highestBid: 0,
        passedSeatIndexes: [],
        propertiesInPlay: [3, 18, 30],
        propertyDeckRemaining: 27,
        checkDeckRemaining: 28,
        resolutionId: 0,
        lastResolution: null,
        lastSale: null,
    };
});

it.each([PHASES.BUYING, PHASES.SELLING, PHASES.GAME_OVER])('renders the public %s table for an unseated viewer', phase => {
    harness.viewerId = 'spectator';
    harness.gameState.phase = phase;
    delete harness.gameState.players[0].bills;
    delete harness.gameState.players[0].properties;
    delete harness.gameState.players[0].checks;
    harness.gameState.checksInPlay = [3, 9, 15];
    const html = renderToStaticMarkup(createElement(Board, props));
    expect(html).not.toContain('Setting the table');
    expect(html).toContain('Ken');
    const spectatorDock = html.match(/<section class="fs-dock"[^>]*>([\s\S]*?)<\/section>/)?.[1];
    expect(spectatorDock).toContain('role="status">You are spectating.</p>');
    if (phase !== PHASES.GAME_OVER) {
        expect(spectatorDock).toBe('<p class="fs-spectator-message" role="status">You are spectating.</p>');
    }
    expect(html).not.toContain('fs-spectator-status');
    expect(html).not.toContain('Your hand');
    expect(html).not.toMatch(/>Bid<|>Pass<|>Play Card</);
    if (phase === PHASES.SELLING) expect(html).toContain('fs-played-slot');
    if (phase === PHASES.GAME_OVER) {
        expect(spectatorDock).toMatch(/class="fs-controls"[\s\S]*>View Rankings<\/button>/);
        expect(spectatorDock).toContain('fs-spectator-message is-game-over');
        expect(html.match(/>View Rankings<\/button>/g)).toHaveLength(1);
    }
});

it('renders property art and value in separate printed-deed rows', () => {
    const html = renderToStaticMarkup(createElement(Board, props));

    for (const value of [3, 18, 30]) {
        expect(html).toMatch(new RegExp(
            `aria-label="Property ${value}"(?: id="fs-offer-property-${value}")?><span class="fs-property-art"><img[^>]+></span>`
            + `<strong class="fs-property-value">${value}</strong></div>`,
        ));
    }
    expect(html).toContain('id="fs-offer-property-18"');
});

it('uses semantic tier artwork names instead of example property numbers', () => {
    const html = renderToStaticMarkup(createElement(Board, props));

    expect(html).toContain('property-low-512.webp');
    expect(html).toContain('property-mid-512.webp');
    expect(html).toContain('property-high-512.webp');
});

it('keeps property artwork contained and the value footer readable at hand size', () => {
    expect(propertyCardStyles).toContain('grid-template-rows: minmax(0, 1fr) clamp(24px, 22%, 34px);');
    expect(propertyCardStyles).toContain('object-fit: contain;');
    expect(propertyCardStyles).toContain('white-space: nowrap;');
});

it('preserves custom played slots and scrolls long names', () => {
    const slotRule = propertyCardStyles.match(/\.fs-played-slot\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(slotRule).not.toContain('border:');
    expect(slotRule).toContain('border-radius: 16px;');
    expect(slotRule).toContain('background: var(--fs-wood-dark);');
    expect(slotRule).toContain('box-shadow:');
    expect(propertyCardStyles).toMatch(/\.fs-player-name,\s*\.fs-played-player\s*\{[^}]*overflow-x: auto;[^}]*text-align: center;/s);
    // Every name keeps room for the 3px scrollbar, so a long one cannot push its card down.
    expect(propertyCardStyles).toMatch(/\.fs-player-name,\s*\.fs-played-player\s*\{[^}]*height: calc\(1lh \+ 5px\);/s);
    expect(propertyCardStyles).toMatch(/\.fs-player-name::-webkit-scrollbar,\s*\.fs-played-player::-webkit-scrollbar\s*\{\s*height: 3px;/s);
    expect(propertyCardStyles).toMatch(/\.fs-played-player\s*\{[^}]*color: var\(--fs-player-name\);/s);
    expect(propertyCardStyles).not.toMatch(/\.fs-offer,\s*\.fs-played,\s*\.fs-dock\s*\{/s);
    expect(propertyCardStyles).not.toMatch(/(?:^|\n)\.fs-played\s*\{/s);

    const holderRule = propertyCardStyles.match(/\.fs-played-holder\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(holderRule).not.toContain('border:');
    expect(holderRule).not.toContain('background:');
});

it('sizes cards without steps above the phone layout', () => {
    const wide = propertyCardStyles.match(/@media \(width > 767px\) \{[\s\S]*?\n\}/)?.[0] ?? '';

    // Ten columns fit the largest hand (3 players), so it is always one row.
    expect(wide).toContain('grid-template-columns: repeat(10, minmax(0, 1fr));');
    // Public cards never go below today's size; they grow with spare height, and only as fast as the width allows.
    expect(wide).toContain('flex: 1 0 var(--fs-card);');
    expect(wide).toContain('calc(var(--fs-card) + clamp(0px, min((100dvh - 1000px) * 0.17, (100vw - 768px) * 0.25), 60px))');
});

it('keeps the public cards the same size when one is taken', () => {
    const offer = propertiesInPlay => renderToStaticMarkup(createElement(OfferArea, {
        gameState: { phase: PHASES.BUYING, propertiesInPlay, propertyDeckRemaining: 24, highestBid: 0, players: Array.from({ length: 6 }, (_, index) => ({ id: `p${index}`, name: `P${index}`, bid: 0 })) },
        heading: 'Your turn',
    }));

    // The room is shared by the seats, not by the cards that are left.
    expect(offer([1, 2, 3, 4, 5, 6])).toContain('--fs-seats:6');
    expect(offer([4, 5, 6])).toContain('--fs-seats:6');
    expect(propertyCardStyles).toContain('--fs-share: calc((100% - (var(--fs-seats) - 1) * var(--fs-gap)) / var(--fs-seats));');
    expect(propertyCardStyles).toContain('max-width: max(var(--fs-card), min(var(--fs-share),');
});

it('shares spare height between the areas at every width', () => {
    // Without this the rows stretch, and the card slots stick to the top of theirs.
    expect(propertyCardStyles.match(/^\.fs-table-inner\s*\{[^}]*\}/m)?.[0] ?? '').toContain('align-content: space-between;');
});

it('uses smaller value type for Property cards in hand', () => {
    expect(propertyCardStyles).toMatch(/\.fs-hand\s*>\s*\.fs-property\s+\.fs-property-value/);
    expect(propertyCardStyles).toContain('font-size: clamp(0.78rem, 1.5vw, 1.05rem);');
});

it('uses compact value type for Property cards in played slots', () => {
    const playedValueRule = propertyCardStyles.match(/\.fs-played-slot\s*>\s*\.fs-property\s+\.fs-property-value\s*\{[^}]*\}/)?.[0] ?? '';

    expect(playedValueRule).toContain('font-size: clamp(0.78rem, 1.5vw, 0.9rem);');
});

it('uses parchment board chrome and stacks the current bid metadata', () => {
    const headingSmallRule = (propertyCardStyles.match(/\.fs-section-heading small\s*\{[^}]*\}/g) ?? []).at(-1) ?? '';
    const currentBidRule = (propertyCardStyles.match(/\.fs-current-bid\s*\{[^}]*\}/g) ?? []).at(-1) ?? '';

    expect(propertyCardStyles).toContain('.fs-offer::before {');
    expect(propertyCardStyles).not.toContain('.fs-offer::after {');
    expect(propertyCardStyles).toContain('background: linear-gradient(180deg, #fffaf0 0%, #f8edd9 55%, #f2e3c8 100%);');
    expect(propertyCardStyles).not.toContain('.fs-section-heading::before {');
    expect(headingSmallRule).toContain('border: 1px solid #d2b682;');
    expect(headingSmallRule).toContain('border-radius: 999px;');
    expect(headingSmallRule).toContain('background: rgb(255 249 237 / 0.88);');
    expect(currentBidRule).not.toContain('border-top:');
    expect(propertyCardStyles).toContain('.fs-cards {');
    expect(propertyCardStyles).toContain('background: linear-gradient(180deg, #f9eed9 0%, #eedbbb 100%);');
    expect(propertyCardStyles).toMatch(/\.fs-current-bid-label\s*\{\s*flex-basis:\s*100%;/);
    expect(propertyCardStyles).toContain('flex-shrink: 0;');
    expect(propertyCardStyles).toContain('padding-bottom: 12px;');
    expect(propertyCardStyles).toMatch(/\.fs-current-bid-amount,\s*\.fs-current-bidder\s*\{/);
    expect(propertyCardStyles).toContain('font-size: 1rem;');
    expect(propertyCardStyles).toContain('padding: 12px 12px 2px;');
    expect(propertyCardStyles).not.toContain('justify-content: space-around;');
    expect(propertyCardStyles).toContain('justify-content: space-evenly;');
});

it('uses the approved sage player-intel palette', () => {
    expect(propertyCardStyles).toContain('--fs-player-ring: #7f9a83;');
    expect(propertyCardStyles).toContain('--fs-player-ring-ink: #365947;');
    expect(propertyCardStyles).toContain('--fs-player-name: #2b352f;');
    expect(propertyCardStyles).toContain('--fs-player-counts: #617063;');
    expect(propertyCardStyles).toContain('--fs-player-status: #365947;');
    expect(propertyCardStyles).toContain('--fs-player-active: #244a3a;');
    expect(propertyCardStyles).toContain('--fs-player-active-glow: rgb(36 74 58 / 0.2);');
    expect(propertyCardStyles).toContain('--fs-player-badge: #365947;');
});

it('keeps Check artwork at its source ratio without a wrapper crop', () => {
    const checkRule = propertyCardStyles.match(/\r?\n\.fs-check\s*\{[^}]*container-type[^}]*\}/)?.[0] ?? '';
    const checkArtRule = propertyCardStyles.match(/\.fs-check-art\s*\{[^}]*\}/)?.[0] ?? '';
    const checkValueRule = propertyCardStyles.match(/\.fs-check-value\s*\{[^}]*\}/)?.[0] ?? '';

    expect(propertyCardStyles).toContain('.fs-check-art');
    expect(checkRule).toContain('aspect-ratio: 512 / 718;');
    expect(checkRule).toContain('border: 0;');
    expect(checkArtRule).toContain('object-fit: contain;');
    expect(propertyCardStyles).toContain('.fs-check-value');
    expect(checkValueRule).not.toContain('background');
    expect(checkValueRule).not.toContain('border');
    expect(propertyCardStyles).toContain('top: 32%;');
    expect(propertyCardStyles).toContain('white-space: nowrap;');
    expect(propertyCardStyles).not.toContain('.fs-check-medallion');
    expect(propertyCardStyles).not.toContain('.fs-check-ornament');
});

it('preserves clickable Property card semantics and hides submitted values', () => {
    const card = renderToStaticMarkup(createElement(PropertyCard, { value: 3, selected: true, disabled: true, onClick: vi.fn() }));
    const hidden = renderToStaticMarkup(createElement(PropertyCard, { value: 30, hidden: true }));

    expect(card).toContain('aria-pressed="true"');
    expect(card).toContain('disabled=""');
    expect(hidden).toContain('aria-label="Hidden submitted property"');
    expect(hidden).not.toContain('fs-property-value');
    expect(hidden).not.toContain('30');
});

it('renders the selected watercolor artwork on hidden Property cards', () => {
    const hidden = renderToStaticMarkup(createElement(PropertyCard, { value: 30, hidden: true }));

    expect(hidden).toContain('property-back.webp');
    expect(hidden).toContain('class="fs-property-back-art"');
});

it('shows Passed without disclosing the reason, including older resolution metadata', () => {
    harness.gameState.passedSeatIndexes = [1];
    harness.gameState.lastResolution = {
        id: 1,
        kind: 'PROPERTY_AWARDS',
        awards: [{ playerId: 'p2', property: 3, automatic: true }],
    };
    const html = renderToStaticMarkup(createElement(Board, props));
    const mira = playerArticle(html, 'Mira');
    expect(mira).toContain('>Passed<');
    expect(mira).not.toContain('Cannot raise');
    expect(mira).not.toContain('bills');
});

it('lets a penniless current player choose Pass while disabling Bid', () => {
    harness.gameState.players[0].bills = 0;
    const html = renderToStaticMarkup(createElement(Board, props));
    expect(html).toContain('You cannot raise this bid. Pass to take the lowest property.');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Bid<\/button>/);
    expect(html).toMatch(/<button(?=[^>]*fs-action-secondary)(?![^>]*disabled)[^>]*>Pass<\/button>/);
});

it('renders Bid and Pass only during Buying', () => {
    const html = renderToStaticMarkup(createElement(Board, props));
    expect(html).toContain('>Bid<');
    expect(html).toContain('>Pass<');
    expect(html).not.toContain('Play Card');
});

it('shows remaining Bills and Check total in dollar units', () => {
    harness.gameState.players[0] = {
        ...harness.gameState.players[0],
        bills: 21,
        properties: [3],
        checks: [2, 8],
    };

    const html = renderToStaticMarkup(createElement(Board, props));
    const handHeading = html.slice(
        html.indexOf('<div class="fs-hand-heading">'),
        html.indexOf('<div class="fs-hand">'),
    );

    expect(handHeading).toContain('class="fs-hand-value fs-hand-bills">$21,000</strong><span class="fs-hand-bills">bills</span>');
    expect(handHeading).toContain('class="fs-hand-value fs-hand-checks">$10,000</strong><span class="fs-hand-checks">checks</span>');
    expect(handHeading).not.toContain('property');
});

it('renders one live full-value Check face in the offer and hand', () => {
    harness.gameState = {
        ...harness.gameState,
        phase: PHASES.SELLING,
        currentPlayerIndex: null,
        checksInPlay: [2, 8, 15],
        players: harness.gameState.players.map((player, index) => index === 0
            ? { ...player, properties: [3], checks: [0, 15] }
            : player),
    };

    const html = renderToStaticMarkup(createElement(Board, props));
    const expectedValues = ['$2,000', '$8,000', '$15,000', '$0', '$15,000'];

    expect(html.match(/class="fs-check"/g)).toHaveLength(5);
    expect(html.match(/class="fs-check-art"/g)).toHaveLength(5);
    expect([...html.matchAll(/class="fs-check" aria-label="([^"]+)"/g)]
        .map(([, value]) => value)).toEqual(expectedValues);
    expect(html.match(/class="fs-check-value" aria-hidden="true"/g)).toHaveLength(5);
    expect([...html.matchAll(/class="fs-check-value" aria-hidden="true">([^<]+)<\/span>/g)]
        .map(([, value]) => value)).toEqual(expectedValues);
    expect(html).toContain('check-face.webp');
    expect(html).not.toContain('fs-check-medallion');
    expect(html).not.toContain('fs-check-ornament');
});

it('removes the Phase Banner and Previous Sale section', () => {
    harness.gameState.lastSale = [
        { playerId: 'p1', property: 3, check: 2 },
        { playerId: 'p2', property: 18, check: 8 },
    ];

    const html = renderToStaticMarkup(createElement(Board, props));

    expect(html).not.toContain('fs-phase-banner');
    expect(html).not.toContain('fs-sale-recap');
    expect(html).not.toContain('Previous sale');
});

it('renders contextual phase guidance in the Offer Area', () => {
    const myTurn = renderToStaticMarkup(createElement(Board, props));
    expect(myTurn).toContain('>Your turn</strong>');
    expect(myTurn).not.toContain('>Properties for sale</strong>');

    harness.gameState.currentPlayerIndex = 1;
    const otherTurn = renderToStaticMarkup(createElement(Board, props));
    expect(otherTurn).toContain('>Mira’s turn</strong>');

    harness.gameState = {
        ...harness.gameState,
        phase: PHASES.SELLING,
        currentPlayerIndex: null,
        checksInPlay: [2, 8, 15],
    };
    const selling = renderToStaticMarkup(createElement(Board, props));
    expect(selling).toContain('>Choose a property in secret</strong>');
    expect(selling).not.toContain('>Checks in play</strong>');
    expect(selling).toContain('aria-label="Checks in play"');
});

it('shows the current bid below the Buying offer and omits it during Selling', () => {
    let html = renderToStaticMarkup(createElement(Board, props));
    expect(html).toContain('class="fs-current-bid" aria-live="polite" aria-label="No bids yet">');

    harness.gameState.players[1].bid = 1;
    harness.gameState.highestBid = 1;
    html = renderToStaticMarkup(createElement(Board, props));
    expect(html).toContain('class="fs-current-bid-label">Highest bid</span>');
    expect(html).toContain('class="fs-current-bid-amount">$1,000</strong>');
    expect(html).toContain('class="fs-current-bidder">Mira</span>');

    harness.gameState.players[1].bid = 5;
    harness.gameState.highestBid = 5;
    html = renderToStaticMarkup(createElement(Board, props));
    expect(html).toContain('class="fs-current-bid-amount">$5,000</strong>');

    harness.gameState = {
        ...harness.gameState,
        phase: PHASES.SELLING,
        currentPlayerIndex: null,
        checksInPlay: [2, 8, 15],
    };
    html = renderToStaticMarkup(createElement(Board, props));
    expect(html).not.toContain('fs-current-bid');
});

it('renders buying player rings with every active bid and passed precedence', () => {
    harness.gameState = {
        ...harness.gameState,
        players: [
            { id: 'p1', name: 'Alexandria Montgomery', seatIndex: 0, bills: 21, bid: 3, properties: [3], checks: [] },
            { id: 'p2', name: 'Mira', seatIndex: 1, bid: 5, propertyCount: 2, checkCount: 1 },
            { id: 'p3', name: 'Jon', seatIndex: 2, bid: 7, propertyCount: 1, checkCount: 2 },
        ],
        currentPlayerIndex: 0,
        highestBid: 7,
    };

    let html = renderToStaticMarkup(createElement(Board, props));
    const alexandria = playerArticle(html, 'Alexandria Montgomery');
    const mira = playerArticle(html, 'Mira');
    const jon = playerArticle(html, 'Jon');

    expect(alexandria).toContain('class="fs-player-ring"');
    expect(alexandria).toContain('aria-hidden="true">A</span>');
    expect(alexandria).toContain('class="fs-player-you">YOU</span>');
    expect(alexandria).toContain('Alexandria Montgomery');
    expect(alexandria).toContain('>Bid $3,000<');
    expect(mira).toContain('>Bid $5,000<');
    expect(jon).toContain('>Bid $7,000<');

    harness.gameState.passedSeatIndexes = [1];
    html = renderToStaticMarkup(createElement(Board, props));
    const passedMira = playerArticle(html, 'Mira');
    expect(passedMira).toContain('>Passed<');
    expect(passedMira).not.toContain('>Bid $5,000<');
});

it('keeps selling player identity without submission checkmarks', () => {
    harness.gameState = {
        ...harness.gameState,
        phase: PHASES.SELLING,
        currentPlayerIndex: null,
        players: [
            { id: 'p1', name: 'Ken', seatIndex: 0, bills: 21, properties: [3], checks: [], playedProperty: 18 },
            { id: 'p2', name: 'Mira', seatIndex: 1, propertyCount: 2, checkCount: 1, hasPlayedProperty: true },
            { id: 'p3', name: 'Jon', seatIndex: 2, propertyCount: 1, checkCount: 2, hasPlayedProperty: false },
        ],
    };

    const html = renderToStaticMarkup(createElement(Board, props));
    const ken = playerArticle(html, 'Ken');
    const mira = playerArticle(html, 'Mira');
    const jon = playerArticle(html, 'Jon');

    expect(ken).toContain('class="fs-player is-self is-submitted"');
    expect(ken).toContain('class="fs-player-you">YOU</span>');
    expect(ken).toContain('class="fs-player-ring"');
    expect(html).not.toContain('fs-player-submitted');
    expect(html).not.toContain('✓');
    expect(ken).toContain('>Submitted<');
    expect(mira).toContain('class="fs-player is-submitted"');
    expect(mira).toContain('>Submitted<');
    expect(jon).not.toContain('fs-player-submitted');
    expect(jon).toContain('>Choosing<');
});

it('renders the selling played strip with redaction-safe labels and stable ids', () => {
    harness.gameState = {
        ...harness.gameState,
        phase: PHASES.SELLING,
        currentPlayerIndex: null,
        checksInPlay: [2, 8, 15],
        players: [
            { id: 'p1', name: 'Ken', seatIndex: 0, bills: 21, properties: [3], checks: [], playedProperty: 18 },
            { id: 'p2', name: 'Mira', seatIndex: 1, propertyCount: 2, checkCount: 1, hasPlayedProperty: true },
            { id: 'p3', name: 'Jon', seatIndex: 2, propertyCount: 1, checkCount: 2, hasPlayedProperty: false },
        ],
    };

    const html = renderToStaticMarkup(createElement(Board, props));

    expect(html).toContain('aria-label="Properties played"');
    expect(html).toContain('aria-label="Ken played Property 18."');
    expect(html).toContain('aria-label="Mira submitted a hidden property."');
    expect(html).toContain('aria-label="Jon has not submitted a property."');
    expect(html).not.toContain('class="fs-submitted-card"');
    expect(html.match(/aria-label="Property 18"/g)).toHaveLength(1);
    expect(html).toContain('Property 18 submitted');
    expect(html).toContain('id="fs-player-p1"');
    expect(html).toContain('id="fs-offer-check-0"');
    expect(html).toContain('id="fs-offer-check-1"');
    expect(html).toContain('id="fs-offer-check-2"');
    expect(html).not.toContain('Property 24');
    expect(html).not.toContain('class="fs-played-heading"');
    expect(html).not.toContain('>Waiting<');
    expect(html).toContain('class="fs-played-slot"></div>');

    const offerIndex = html.indexOf('id="fs-offer-check-0"');
    const stripIndex = html.indexOf('aria-label="Properties played"');
    const dockIndex = html.indexOf('class="fs-dock"');
    expect(offerIndex).toBeGreaterThan(-1);
    expect(stripIndex).toBeGreaterThan(offerIndex);
    expect(dockIndex).toBeGreaterThan(stripIndex);
});

it('renders resolved sale properties in the played strip', () => {
    const html = renderToStaticMarkup(createElement(SellingPlayStrip, {
        players: [
            { id: 'p1', name: 'Ken', playedProperty: null },
            { id: 'p2', name: 'Mira', hasPlayedProperty: false },
            { id: 'p3', name: 'Jon', hasPlayedProperty: false },
        ],
        meId: 'p1',
        resolutionAwards: [
            { playerId: 'p2', property: 3, check: 2 },
            { playerId: 'p1', property: 18, check: 8 },
            { playerId: 'p3', property: 30, check: 15 },
        ],
    }));

    expect(html).toContain('aria-label="Mira played Property 3."');
    expect(html).toContain('aria-label="Ken played Property 18."');
    expect(html).toContain('aria-label="Jon played Property 30."');
});

it('keeps a flying check source in place while hiding it', () => {
    const html = renderToStaticMarkup(createElement(OfferArea, {
        gameState: {
            phase: PHASES.SELLING,
            checksInPlay: [2, 8, 15],
            checkDeckRemaining: 12,
            players: [],
        },
        heading: 'Checks in play',
        hiddenCheckIndexes: [1],
    }));

    expect(html).toContain('id="fs-offer-check-0"');
    expect(html).toContain('class="fs-check is-flight-source" aria-label="$8,000" id="fs-offer-check-1" aria-hidden="true"');
    expect(html).toContain('id="fs-offer-check-2"');
    expect(html.match(/id="fs-offer-check-/g)).toHaveLength(3);
});

it('keeps a flying property source in place while hiding it', () => {
    const html = renderToStaticMarkup(createElement(OfferArea, {
        gameState: {
            phase: PHASES.BUYING,
            propertiesInPlay: [15, 18, 24],
            propertyDeckRemaining: 27,
            highestBid: 0,
            players: [],
        },
        heading: 'Properties for sale',
        hiddenPropertyValues: [18],
    }));

    expect(html).toContain('id="fs-offer-property-15"');
    expect(html).toContain('class="fs-property is-flight-source" aria-label="Property 18" id="fs-offer-property-18" aria-hidden="true"');
    expect(html).toContain('id="fs-offer-property-24"');
    expect(html.match(/id="fs-offer-property-/g)).toHaveLength(3);
});

it('steps the bid down and up without MIN or MAX controls', () => {
    const changes = [];
    const stepper = renderStepper({
        value: 6,
        min: 4,
        max: 18,
        disabled: false,
        onChange: value => changes.push(value),
    });
    const buttons = stepper.props.children.filter(child => child.type === 'button');

    expect(stepper.props.children.find(child => child.type === 'output').props.children).toBe('$6,000');
    expect(buttons.map(button => button.props['aria-label']))
        .toEqual(['Decrease bid', 'Increase bid']);
    buttons[0].props.onClick();
    buttons[1].props.onClick();
    expect(changes).toEqual([5, 7]);
});

it('disables BidStepper boundary controls', () => {
    const atMinimum = renderStepper({ value: 4, min: 4, max: 18, disabled: false, onChange: vi.fn() });
    const atMaximum = renderStepper({ value: 18, min: 4, max: 18, disabled: false, onChange: vi.fn() });

    expect(atMinimum.props.children[0].props.disabled).toBe(true);
    expect(atMaximum.props.children[2].props.disabled).toBe(true);
});

it('keeps four disabled buying controls visible while waiting', () => {
    harness.gameState.currentPlayerIndex = 1;
    harness.gameState.players[0] = {
        ...harness.gameState.players[0],
        properties: [3],
        checks: [2, 8],
    };

    const html = renderToStaticMarkup(createElement(Board, props));

    expect(html).not.toContain('Minimum bid');
    expect(html).not.toContain('Maximum bid');
    expect(html).toContain('aria-label="Decrease bid"');
    expect(html).toContain('aria-label="Increase bid"');
    expect(html).toContain('>Bid<');
    expect(html).toContain('>Pass<');
    expect(html.match(/disabled=""/g)).toHaveLength(4);
    expect(html).toContain('class="fs-play-status"');
    expect(html).toContain('Waiting for Mira');
    expect(html).toContain('Your hand');
    expect(html).toContain('fs-hand-bills');
    expect(html).toContain('fs-hand-checks');
});

it('keeps submitted Selling controls visible and renders checks after properties', () => {
    harness.gameState = {
        ...harness.gameState,
        phase: PHASES.SELLING,
        currentPlayerIndex: null,
        checksInPlay: [3, 10, 15],
        players: harness.gameState.players.map((player, index) => index === 0
            ? { ...player, properties: [3, 18], checks: [2, 8], playedProperty: 30 }
            : { ...player, hasPlayedProperty: true }),
    };
    const html = renderToStaticMarkup(createElement(Board, props));

    expect(html).toContain('Property 30 submitted');
    expect(html).not.toContain('Waiting for the other players.');
    expect(html).toMatch(/disabled="">Play Card<\/button>/);
    expect(html.match(/class="fs-check"/g)).toHaveLength(5);
    const handMarkup = html.slice(html.indexOf('<div class="fs-hand">'), html.indexOf('<div class="fs-controls">'));
    expect(handMarkup).toContain('class="fs-property');
    expect(handMarkup).toContain('class="fs-check"');
    expect(handMarkup.indexOf('class="fs-property')).toBeLessThan(handMarkup.indexOf('class="fs-check"'));
});

it('renders Play Card only during Selling', () => {
    harness.gameState = {
        ...harness.gameState,
        phase: PHASES.SELLING,
        currentPlayerIndex: null,
        checksInPlay: [2, 8, 15],
        players: harness.gameState.players.map((player, index) => index === 0
            ? { ...player, properties: [3, 18, 30], playedProperty: null }
            : { ...player, hasPlayedProperty: index === 1 }),
    };
    const html = renderToStaticMarkup(createElement(Board, props));
    expect(html).toContain('Play Card');
    expect(html).not.toContain('>Bid<');
});

it('opens an authoritative ranking dialog at Game Over', () => {
    harness.gameState = {
        ...harness.gameState,
        phase: PHASES.GAME_OVER,
        winnerIds: ['p1'],
        finalScores: [
            { playerId: 'p1', name: 'Ken', checkTotal: 52, bills: 6, total: 58 },
            { playerId: 'p2', name: 'Mira', checkTotal: 50, bills: 4, total: 54 },
        ],
    };
    const html = renderToStaticMarkup(createElement(Board, props));
    expect(html).toContain('role="dialog"');
    expect(html).toContain('$52,000');
    expect(html).toContain('>Total<');
    const closeButton = html.match(/<button[^>]*aria-label="Close rankings"[\s\S]*?<\/button>/)?.[0] ?? '';
    expect(closeButton).toContain('lucide-x');
    expect(closeButton).not.toContain('>Close<');
    expect(html).toContain('$6,000');
    expect(html).toContain('$58,000');
    expect(html).toContain('class="fs-ranking-center">Rank</th>');
    expect(html).toContain('class="fs-ranking-center">Checks</th>');
    expect(html).toContain('class="fs-ranking-center">Bills</th>');
    expect(html).toContain('class="fs-ranking-center">Total</th>');
    expect(propertyCardStyles).toMatch(/\.fs-ranking-center\s*\{[^}]*text-align:\s*center;/);
});


it.each([
    ['en', 'Your turn', 'Deck · 27', 'Bid', 'Your hand'],
    ['zh-CN', '轮到你了', '牌库 · 27', '加价', '你的资产'],
    ['zh-TW', '輪到你了', '牌庫 · 27', '加價', '你的資產'],
])('renders approved buying copy in %s', (locale, heading, deck, bid, hand) => {
    const html = renderToStaticMarkup(createElement(Board, props), locale);
    expect(html).toContain(heading);
    expect(html).toContain(deck);
    expect(html).toContain(`>${bid}</button>`);
    expect(html).toContain(hand);
    expect(html).not.toContain('>Bidding<');
});

it('uses English singular and plural asset labels', () => {
    harness.gameState.players[0].bills = 1;
    harness.gameState.players[0].properties = [18];
    harness.gameState.players[0].checks = [3];
    harness.gameState.players[1].propertyCount = 2;
    harness.gameState.players[1].checkCount = 0;
    let html = renderToStaticMarkup(createElement(Board, props));
    expect(playerArticle(html, 'Ken')).toContain('1 Property · 1 Check');
    expect(playerArticle(html, 'Mira')).toContain('2 Properties · 0 Checks');
    expect(html).toContain('class="fs-hand-bills">bill</span>');
    harness.gameState.players[0].bills = 2;
    html = renderToStaticMarkup(createElement(Board, props));
    expect(html).toContain('class="fs-hand-bills">bills</span>');
});

it.each([
    ['en', 'Your turn'],
    ['zh-CN', '轮到你了'],
    ['zh-TW', '輪到你了'],
])('keeps turn guidance valid when only passing is legal in %s', (locale, heading) => {
    harness.gameState.players[0].bills = 0;
    const html = renderToStaticMarkup(createElement(Board, props), locale);
    expect(html).toContain(`>${heading}</strong>`);
    expect(html).toMatch(/data-fs-action="bid"[^>]*disabled=""/);
    expect(html).not.toMatch(/data-fs-action="pass"[^>]*disabled/);
});

it.each([
    ['en', 'Waiting for the other players'],
    ['zh-CN', '等待其他玩家'],
    ['zh-TW', '等待其他玩家'],
])('waits after submitting instead of requesting another choice in %s', (locale, heading) => {
    harness.gameState.phase = PHASES.SELLING;
    harness.gameState.currentPlayerIndex = null;
    harness.gameState.checksInPlay = [2, 8, 15];
    harness.gameState.players[0].properties = [3];
    harness.gameState.players[0].playedProperty = 18;
    const html = renderToStaticMarkup(createElement(Board, props), locale);
    expect(html).toContain(`>${heading}</strong>`);
    expect(html).toMatch(/data-fs-action="play"[^>]*disabled=""/);
});

it.each(['en', 'zh-CN', 'zh-TW'])('keeps interpolated player names literal in %s', locale => {
    harness.gameState.currentPlayerIndex = 1;
    harness.gameState.highestBid = 3;
    harness.gameState.players[1].bid = 3;
    harness.gameState.players[1].name = '{{name}} <Mira> & $t(controls.bid)';
    const html = renderToStaticMarkup(createElement(Board, props), locale);
    expect(html).toContain('{{name}} &lt;Mira&gt; &amp; $t(controls.bid)');
    expect(html).not.toContain('>by {{name}}');
    expect(html).toContain('aria-label="' + ({en: 'Highest bid $3,000 by ', 'zh-CN': '最高出价 $3,000，出价者 ', 'zh-TW': '最高出價 $3,000，出價者 '})[locale] + '{{name}}');
});

it.each([
    ['en', 'Choose a property in secret', 'Select one property.', 'Play Card', 'Submitted'],
    ['zh-CN', '秘密选择一张房产', '请选择一张房产。', '提交房产', '已提交'],
    ['zh-TW', '秘密選擇一張房產', '請選擇一張房產。', '提交房產', '已提交'],
])('renders secret selling controls in %s', (locale, heading, instruction, action, submitted) => {
    harness.gameState.phase = PHASES.SELLING;
    harness.gameState.players[0].properties = [18];
    harness.gameState.players[0].playedProperty = null;
    harness.gameState.players[1].hasPlayedProperty = true;
    const html = renderToStaticMarkup(createElement(Board, props), locale);
    expect(html).toContain(heading);
    expect(html).toContain(instruction);
    expect(html).toContain(`>${action}</button>`);
    expect(playerArticle(html, 'Mira')).toContain(`>${submitted}</p>`);
    const hiddenSlot = (html.match(/<article class="fs-played-holder"[\s\S]*?<\/article>/g) ?? [])
        .find(article => article.includes('Mira'));
    expect(hiddenSlot).toContain('fs-property-back');
    expect(hiddenSlot).not.toContain('fs-property-value');
});

it.each([
    ['en', 'Final Rankings', 'Winner', 'You are spectating', 'Setting the table...'],
    ['zh-CN', '最终排名', '获胜者', '你正在观战。', '正在准备牌桌…'],
    ['zh-TW', '最終排名', '贏家', '你正在觀戰。', '正在準備牌桌…'],
])('renders tied rankings, spectator and loading copy in %s', (locale, title, winner, spectator, loading) => {
    harness.viewerId = 'spectator';
    harness.gameState.phase = PHASES.GAME_OVER;
    harness.gameState.winnerIds = ['p1', 'p2'];
    harness.gameState.finalScores = ['p1', 'p2'].map((playerId, index) => ({
        playerId, name: index === 0 ? 'Ken' : 'Mira', checkTotal: 52, bills: 6, total: 58,
    }));
    let html = renderToStaticMarkup(createElement(Board, props), locale);
    expect(html).toContain(title);
    expect(html.match(new RegExp(`class="fs-winner">${winner}`, 'g'))).toHaveLength(2);
    expect(html.match(/class="fs-ranking-center">1<\/td>/g)).toHaveLength(2);
    expect(html).toContain(spectator);
    harness.gameState = null;
    html = renderToStaticMarkup(createElement(Board, props), locale);
    expect(html).toContain(loading);
});
