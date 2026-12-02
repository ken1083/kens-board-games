import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useEffect } from 'react';
import BottomDock from './BottomDock.jsx';
import engine from '../../../backend/engine.js';
import { ACTIONS, PHASES } from '../../../shared/constants.js';

vi.mock('react', async importOriginal => ({
    ...await importOriginal(),
    useEffect: vi.fn(),
    useRef: initial => ({ current: initial }),
    useState: initial => [initial, vi.fn()],
}));

// Hook-free copy lookup: these tests replace React hooks and count useState calls.
vi.mock('@/i18n/useCopy.js', async () => {
    const { i18n } = await import('@/i18n/runtime.js');
    return { useCopy: (namespace = 'common') => i18n.getFixedT('zh-CN', namespace) };
});

let handlers, cleanups;
beforeEach(() => {
    handlers = new Map(); cleanups = [];
    vi.stubGlobal('document', {
        activeElement: null,
        querySelector: vi.fn(() => null),
        addEventListener: (event, handler) => handlers.set(event, handler),
        removeEventListener: (event, handler) => { if (handlers.get(event) === handler) handlers.delete(event); },
    });
    useEffect.mockImplementation(effect => { const cleanup = effect(); if (cleanup) cleanups.push(cleanup); });
});
afterEach(() => { cleanups.forEach(cleanup => cleanup()); vi.unstubAllGlobals(); });

function setup(changes = {}) {
    const state = engine.initializeGame([{ playerId: 'p0', name: 'A' }, { playerId: 'p1', name: 'B' }], { settings: {} });
    Object.assign(state, { phase: PHASES.MAIN_PHASE, currentPlayerIndex: 0 }, changes);
    state.players[0].resources = { WOOD: 6, BRICK: 6, SHEEP: 6, WHEAT: 6, ORE: 6 };
    const ui = { mode: null, tradeOpen: false, purchases: 0 };
    const props = {
        gameState: state, currentPlayerId: 'p0', buildMode: null,
        onSelectBuild: mode => { ui.mode = mode; },
        onOpenTrade: () => { ui.tradeOpen = true; },
        onBuyDevCard: () => {
            expect(engine.processAction(state, 'p0', { type: ACTIONS.BUY_DEV_CARD }).success).toBe(true);
            ui.purchases++;
        },
        sendAction: () => { throw new Error('Unexpected turn action'); },
    };
    const render = () => {
        cleanups.splice(0).forEach(cleanup => cleanup());
        BottomDock({ ...props, buildMode: ui.mode });
    };
    render();
    return { state, ui, props, render };
}
function press(key, extra = {}) {
    const event = { key, preventDefault: vi.fn(), ...extra };
    handlers.get('keydown')(event);
    return event;
}

test.each([['1', 'road'], ['2', 'settlement'], ['3', 'city']])('%s selects and cancels %s without spending resources', (key, kind) => {
    const { state, ui, render } = setup();
    const before = structuredClone(state);
    press(key); expect(ui.mode).toBe(kind);
    render(); press(key); expect(ui.mode).toBeNull();
    expect(state).toEqual(before);
});

test.each(['d', 'D'])('%s buys a development card with the normal resource cost', key => {
    const { state, ui } = setup();
    const before = state.players[0].devCards.length;
    press(key);
    expect(ui.purchases).toBe(1);
    expect(state.players[0].devCards).toHaveLength(before + 1);
    expect(state.players[0].resources).toEqual({ WOOD: 6, BRICK: 6, SHEEP: 5, WHEAT: 5, ORE: 5 });
});

test.each(['t', 'T'])('%s opens trade without submitting an offer', key => {
    const { state, ui } = setup();
    const before = structuredClone(state);
    press(key); expect(ui.tradeOpen).toBe(true); expect(state).toEqual(before);
});

test.each(['TURN_START', 'SETUP_ROUND_1', 'SETUP_ROUND_2', 'ROAD_BUILDING', 'MOVE_ROBBER', 'WAIT_DISCARD', 'END_GAME', 'other-turn', 'gold'])('new action keys stay disabled during %s', condition => {
    const changes = condition === 'other-turn' ? { currentPlayerIndex: 1 }
        : condition === 'gold' ? { pendingGoldChoices: { p1: 1 } } : { phase: condition };
    const { state, ui } = setup(changes);
    const before = structuredClone(state);
    for (const key of ['1', '2', '3', 'd', 't']) press(key);
    expect(ui).toEqual({ mode: null, tradeOpen: false, purchases: 0 });
    expect(state).toEqual(before);
});

test('T reopens an incoming offer outside your turn like the Trade button', () => {
    const { ui } = setup({ currentPlayerIndex: 1, pendingTrade: { proposerId: 'p1', targetIds: ['p0'] } });
    press('t'); expect(ui.tradeOpen).toBe(true);
});

test('spectator shortcuts cannot act even with a public trade offer', () => {
    const { state, ui } = setup({ pendingTrade: { proposerId: 'p1', targetIds: null } });
    const before = structuredClone(state);
    cleanups.forEach(cleanup => cleanup());
    cleanups = [];
    BottomDock({ gameState: engine.getStateForPlayer(state, 'spectator'), currentPlayerId: 'spectator',
        sendAction: () => { throw new Error('Spectator submitted an action'); },
        onSelectBuild: mode => { ui.mode = mode; }, onOpenTrade: () => { ui.tradeOpen = true; },
        onBuyDevCard: () => { ui.purchases++; },
    });
    for (const key of ['r', 'e', '1', '2', '3', 'd', 't']) press(key);
    expect(ui).toEqual({ mode: null, tradeOpen: false, purchases: 0 });
    expect(state).toEqual(before);
});

test.each(['resources', 'pieces', 'deck'])('new keys respect unavailable %s', condition => {
    const { state, ui, render } = setup();
    if (condition === 'resources') state.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
    if (condition === 'pieces') state.players[0].piecesLeft = { ROAD: 0, SETTLEMENT: 0, CITY: 0 };
    if (condition === 'deck') { state.devDeck = []; state.devDeckRemaining = 0; }
    render();
    for (const key of condition === 'deck' ? ['d'] : condition === 'pieces' ? ['1', '2', '3'] : ['1', '2', '3', 'd']) press(key);
    expect(ui).toEqual({ mode: null, tradeOpen: false, purchases: 0 });
});

test.each([
    { repeat: true }, { ctrlKey: true }, { altKey: true }, { metaKey: true },
    { isComposing: true }, { keyCode: 229 }, { defaultPrevented: true },
])('new keys ignore guarded keyboard events %j', guard => {
    const { state, ui } = setup();
    const before = structuredClone(state);
    for (const key of ['1', '2', '3', 'd', 't']) press(key, guard);
    expect(ui).toEqual({ mode: null, tradeOpen: false, purchases: 0 }); expect(state).toEqual(before);
});

test.each(['typing', 'modal'])('new keys do nothing while %s', guard => {
    const { state, ui } = setup();
    const before = structuredClone(state);
    if (guard === 'typing') document.activeElement = { closest: () => ({}) };
    else document.querySelector.mockReturnValue({});
    for (const key of ['1', '2', '3', 'd', 't']) press(key);
    expect(ui).toEqual({ mode: null, tradeOpen: false, purchases: 0 }); expect(state).toEqual(before);
});
