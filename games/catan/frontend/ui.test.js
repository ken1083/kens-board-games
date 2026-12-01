import { expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { HUD_PALETTE } from './components/theme.js';

/** Hold authoritative UI fixtures and local panel-open state between renders. */
const harness = vi.hoisted(() => ({
    mobileIntelOpen: false,
    buildMode: null,
    openActionPanels: false,
    useStateCall: 0,
    gameState: {
        bank: { WOOD: 19, BRICK: 19, SHEEP: 19, WHEAT: 19, ORE: 19 },
        settings: {},
        cities: [],
        currentPlayerIndex: 0,
        devDeckRemaining: 20,
        map: [],
        phase: 'MAIN_PHASE',
        players: [{
            id: 'player-1',
            name: 'Atlas',
            color: 'red',
            resources: { WOOD: 4, BRICK: 3, SHEEP: 2, WHEAT: 5, ORE: 1 },
            devCards: [],
            piecesLeft: { ROAD: 13, SETTLEMENT: 3, CITY: 4 },
        }],
        ports: [],
        roads: [],
        settlements: [],
    },
}));

/** Replace React scheduling for static Board output checks. */
vi.mock('react', () => ({
    default: { createRef: () => ({ current: null }) },
    useEffect: vi.fn(),
    useLayoutEffect: vi.fn(),
    useMemo: factory => factory(),
    useRef: initial => ({ current: initial }),
    /** Model stale open action panels without changing production components. */
    useState: initial => {
        const call = harness.useStateCall++;
        if (harness.openActionPanels && [5, 12, 13, 14].includes(call)) return [true, vi.fn()];
        if (harness.openActionPanels && call === 6) return [{ cardType: 'YEAR_OF_PLENTY' }, vi.fn()];
        const value = call === 2 && harness.mobileIntelOpen
            ? true
            : call === 4 ? harness.buildMode
                : (typeof initial === 'function' ? initial() : initial);
        return [value, call === 4 ? next => { harness.buildMode = next; } : vi.fn()];
    },
}));
vi.mock('react-router', () => ({ useParams: () => ({ roomId: 'ABCD' }) }));
vi.mock('@services/socket', /** Supply the live-mode contract used by the shared countdown. */ () => ({
    socket: { emit: vi.fn() },
    isPreviewMode: /** Keep static HUD assertions outside dev-preview mode. */ () => false,
}));
vi.mock('@hooks/useIdentity', () => ({ useIdentity: () => 'player-1' }));
vi.mock('../../../platform/web/src/core/contexts/LocaleContext', () => ({
    useLocale: () => ({ locale: 'zh-CN' }),
}));
vi.mock('../../../platform/web/src/core/contexts/DialogContext', () => ({
    useDialog: () => ({ showToast: vi.fn() }),
}));
vi.mock('@hooks/useGameState', () => ({
    useGameState: () => ({
        gameState: harness.gameState,
        errorMsg: '',
        setErrorMsg: vi.fn(),
        chatLog: [],
        chatContainerRef: { current: null },
        sendChat: vi.fn(),
    }),
}));
vi.mock('../../../platform/web/src/components/game/GameTopNav', () => ({ GameTopNav: 'game-top-nav' }));
vi.mock('../../../platform/web/src/components/game/GameHub', () => ({ GameHub: 'game-hub' }));
vi.mock('../../../platform/web/src/components/game/GameErrorBanner', () => ({ GameErrorBanner: 'game-error-banner' }));
vi.mock('./components/InteractiveBoard.jsx', () => ({ default: 'interactive-board' }));
vi.mock('./components/hud/IntelRail.jsx', async importOriginal => {
    const actual = await importOriginal();
    return {
        ...actual,
        default: 'intel-rail',
        BankCard: 'bank-card',
        ActualIntelRail: actual.default,
        ActualBankCard: actual.BankCard,
    };
});
vi.mock('./components/hud/TurnBanner.jsx', async importOriginal => ({
    default: 'turn-banner', ActualTurnBanner: (await importOriginal()).default,
}));
vi.mock('./components/hud/BottomDock.jsx', async importOriginal => {
    const actual = await importOriginal();
    return { ...actual, default: 'bottom-dock', ActualBottomDock: actual.default };
});
vi.mock('./components/hud/DiscardModal.jsx', () => ({ default: 'discard-modal' }));
vi.mock('./components/hud/StealPicker.jsx', () => ({ default: 'steal-picker' }));
vi.mock('./components/hud/TradeModal.jsx', () => ({ default: 'trade-modal' }));
vi.mock('./components/hud/ResourcePickerModal.jsx', () => ({ default: 'resource-picker-modal' }));
vi.mock('./components/hud/EndGameStats.jsx', () => ({ default: 'end-game-stats' }));
vi.mock('./components/RobberDragLayer.jsx', () => ({ default: 'robber-drag-layer' }));
vi.mock('./components/FlyingCards.jsx', () => ({
    FlyingCardsLayer: 'flying-cards-layer',
    buildFlyingCardsFromProduction: vi.fn(() => []),
}));

import Board from './Board.jsx';
import { socket } from '@services/socket';
import engine from '../backend/engine.js';
import { scenarios } from './devScenarios.js';
import { ActualBottomDock } from './components/hud/BottomDock.jsx';
import { ActualTurnBanner } from './components/hud/TurnBanner.jsx';
import { SettingsSummary, PlayerIntelCard, ActualIntelRail, ActualBankCard } from './components/hud/IntelRail.jsx';
import { GameTopNav } from '../../../platform/web/src/components/game/GameTopNav.jsx';
import { GameHub } from '../../../platform/web/src/components/game/GameHub.jsx';

function findAll(element, predicate, found = []) {
    if (Array.isArray(element)) {
        for (const child of element) findAll(child, predicate, found);
        return found;
    }
    if (element == null || typeof element !== 'object') return found;
    if (predicate(element)) found.push(element);
    const children = element.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) {
        findAll(child, predicate, found);
    }
    return found;
}

function textContent(element) {
    if (element == null || typeof element === 'boolean') return '';
    if (typeof element === 'string' || typeof element === 'number') return String(element);
    if (Array.isArray(element)) return element.map(textContent).join('');
    return textContent(element.props?.children);
}

function renderBoard() {
    harness.useStateCall = 0;
    return Board({
        gameDef: { id: 'catan', name_en: 'Catan' },
        initialRoomData: { hostId: 'player-1' },
        initialGameState: harness.gameState,
        onBackToLobby: vi.fn(),
        onBackToRoom: vi.fn(),
    });
}

/** Terminal state must suppress stale action dialogs while keeping the victory overlay. */
test.each(['MAIN_PHASE', 'END_GAME'])('renders actionable panels only before victory, phase=%s', phase => {
    const previousState = harness.gameState;
    harness.openActionPanels = true;
    harness.gameState = { ...previousState, phase, pendingGoldChoices: { 'player-1': 1 } };
    try {
        const tree = renderBoard();
        const actions = findAll(tree, /** Inspect actual Board output, not source text. */
            node => ['trade-modal', 'discard-modal', 'steal-picker', 'resource-picker-modal'].includes(node.type));
        expect(actions).toHaveLength(phase === 'END_GAME' ? 0 : 5);
        expect(findAll(tree, /** Victory stats remain available after suppressing actions. */ node => node.type === 'end-game-stats'))
            .toHaveLength(phase === 'END_GAME' ? 1 : 0);
    } finally {
        harness.openActionPanels = false;
        harness.gameState = previousState;
    }
});

test('a stale free-road map callback cannot spend resources in the main phase', () => {
    const previousState = harness.gameState;
    const state = scenarios.find(s => s.id === 'asset-gallery').seed.state({
        ids: ['player-1', 'player-2', 'player-3', 'player-4'],
    });
    harness.gameState = { ...state, phase: 'ROAD_BUILDING', pendingRoadBuilding: { roadsLeft: 1, roadsTotal: 2 } };
    const before = structuredClone(state);
    let result;
    socket.emit.mockImplementation((_event, action) => {
        result = engine.processAction(state, 'player-1', action);
    });
    try {
        const board = findAll(renderBoard(), node => node.type === 'interactive-board')[0];
        board.props.onPlaceRoad({ q: 1, r: -2, edge: 2 });
        expect(result.error).toBe('WRONG_PHASE');
        expect(state).toEqual(before);
    } finally {
        socket.emit.mockReset();
        harness.gameState = previousState;
    }
});

test('playing Road Building clears a previously selected paid road mode after the free roads finish', () => {
    const previousState = harness.gameState;
    const state = scenarios.find(s => s.id === 'asset-gallery').seed.state({
        ids: ['player-1', 'player-2', 'player-3', 'player-4'],
    });
    harness.gameState = state;
    harness.buildMode = 'road';
    socket.emit.mockImplementation((_event, action) => {
        expect(engine.processAction(state, 'player-1', action).success).toBe(true);
    });
    try {
        const dock = findAll(renderBoard(), node => node.type === 'bottom-dock')[0];
        dock.props.onPlayDevCard({ type: 'ROAD_BUILDING', boughtThisTurn: false }, 3);
        const resources = { ...state.players[0].resources };
        const freeBoard = findAll(renderBoard(), node => node.type === 'interactive-board')[0];
        expect(freeBoard.props.buildMode).toBe('road-free');
        freeBoard.props.onPlaceRoad({ q: 1, r: -2, edge: 2 });
        freeBoard.props.onPlaceRoad({ q: 1, r: -2, edge: 1 });
        expect(state.phase).toBe('MAIN_PHASE');
        expect(state.players[0].resources).toEqual(resources);
        expect(state.players[0].devCards.filter(c => c.type === 'ROAD_BUILDING')).toHaveLength(2);
        const board = findAll(renderBoard(), node => node.type === 'interactive-board')[0];
        expect(board.props.buildMode).toBeNull();
    } finally {
        socket.emit.mockReset();
        harness.buildMode = null;
        harness.gameState = previousState;
    }
});

test.each(['road', 'settlement', 'city', 'road-free'])('keeps %s placement active without text covering the map', mode => {
    const previousState = harness.gameState;
    harness.buildMode = mode === 'road-free' ? null : mode;
    if (mode === 'road-free') {
        harness.gameState = { ...previousState, phase: 'ROAD_BUILDING', pendingRoadBuilding: { roadsLeft: 2 } };
    }
    try {
        const tree = renderBoard();
        const map = findAll(tree, node => node.props?.className === 'catan-board-slot')[0];
        const board = findAll(map, node => node.type === 'interactive-board')[0];
        expect(board.props.buildMode).toBe(mode);
        expect(textContent(map)).toBe('');
    } finally {
        harness.buildMode = null;
        harness.gameState = previousState;
    }
});

test.each(['road', 'settlement', 'city'])('clicking the active %s dock card cancels placement', kind => {
    const onSelectBuild = vi.fn();
    const dock = ActualBottomDock({
        gameState: harness.gameState, currentPlayerId: 'player-1',
        buildMode: kind, onSelectBuild, sendAction: vi.fn(),
    });
    const card = findAll(dock, node => node.props?.kind === kind)[0];
    expect(card.props.active).toBe(true);
    card.props.onClick();
    expect(onSelectBuild).toHaveBeenCalledWith(null);
});

test('Catan opts its custom shell into board-first shared chrome', () => {
    const tree = renderBoard();
    const topNav = findAll(tree, node => node.type === GameTopNav)[0];
    const hub = findAll(tree, node => node.type === GameHub)[0];
    const hubSlot = findAll(tree, node => node.props?.className?.includes('catan-hub-slot'))[0];
    const intelAction = findAll(topNav.props.actionsBeforeHub, node => node.props?.['aria-label'] === 'Open player and bank information')[0];

    expect(tree.props).toMatchObject({ 'data-chrome': 'catan' });
    expect(tree.props.style).toMatchObject({ minHeight: '100dvh', display: 'flex' });
    expect(tree.props.style).not.toHaveProperty('height');
    expect(tree.props.style).not.toHaveProperty('overflow');
    expect(topNav.props.boardFirst).toBe(true);
    expect(intelAction).toBeDefined();
    expect(intelAction.props['aria-label']).toBe('Open player and bank information');
    expect(typeof intelAction.props.onClick).toBe('function');
    expect(topNav.props.roomSettings.type.name).toBe('RoomSettingsContent');
    expect(topNav.props.keyBindings.type.name).toBe('KeyBindingsContent');
    expect(findAll(tree, node => node.props?.id === 'catan-settings-panel')).toHaveLength(0);
    expect(topNav.props.showBoardFirstIntel).toBeUndefined();
    expect(topNav.props.onToggleIntel).toBeUndefined();
    expect(typeof topNav.props.onOpenHub).toBe('function');
    expect(hubSlot).toBeDefined();
    // The game header uses 60 and game modals use 65; the Hub must cover both.
    expect(hubSlot.props.style?.position).toBe('relative');
    expect(hubSlot.props.style?.zIndex).toBeGreaterThan(65);
    expect(findAll(hubSlot, node => node.type === GameHub)).toHaveLength(1);
    expect(hub.props.boardFirst).toBe(true);
    expect(hub.props.showMobileTrigger).toBe(false);
});

test('the mobile player sheet keeps its backdrop out of the accessibility tree', () => {
    harness.mobileIntelOpen = true;
    const tree = renderBoard();
    harness.mobileIntelOpen = false;
    const backdrop = findAll(tree, node => node.props?.className === 'catan-mobile-intel-backdrop')[0];
    const namedCloseButtons = findAll(
        tree,
        node => node.type === 'button' && node.props?.['aria-label'] === 'Close player and bank information',
    );

    expect(backdrop.props).toMatchObject({ 'aria-hidden': 'true', tabIndex: -1 });
    expect(namedCloseButtons).toHaveLength(1);
    expect(findAll(tree, node => node.props?.className === 'catan-stage-shell')[0].props)
        .toMatchObject({ inert: true, 'aria-hidden': true });
});

test('player intel exposes current turn through state instead of a turn label', () => {
    const player = harness.gameState.players[0];
    const tree = PlayerIntelCard({
        gameState: harness.gameState,
        player,
        isCurrent: true,
        seatNumber: 1,
    });

    expect(tree.props['data-current-turn']).toBe('true');
    expect(tree.props.role).toBe('group');
    expect(tree.props['aria-current']).toBe('true');
    expect(tree.props['aria-label']).toContain('current turn');
    expect(textContent(tree).toLowerCase()).not.toContain('turn');
});

/** Keep all rules accessible and expose the current map label in the compact summary. */
test('intel settings disclose every rule while keeping only map, goal, and timer in the summary', () => {
    const tree = SettingsSummary({
        gameState: {
            ...harness.gameState,
            settings: {
                map: 'POND',
                redTokensNotAdjacent: true,
                friendlyRobber: false,
                balancedDice: true,
                hiddenBank: 'half-hidden',
                discardLimit: 8,
                goalVp: 12,
                turnLimitSec: 60,
            },
        },
        currentPlayerId: 'player-1',
        hideBank: true,
    });
    const disclosure = findAll(tree, node => node.type === 'details' && node.props?.className === 'catan-settings-disclosure')[0];
    const summary = findAll(disclosure, node => node.type === 'summary')[0];
    const summaryFacts = findAll(summary, node => node.props?.['data-setting-summary']);
    const settingRows = findAll(disclosure, node => node.props?.['data-setting-key']);

    expect(textContent(tree)).not.toContain('卡坦岛');
    expect(summaryFacts.map(node => node.props['data-setting-summary']))
        .toEqual(['map', 'goalVp', 'turnLimitSec']);
    expect(summaryFacts[0].props).toMatchObject({
        title: '池塘',
        'aria-label': '地图: 池塘',
    });
    expect(settingRows).toHaveLength(8);
    expect(settingRows.map(node => node.props['data-setting-key']))
        .toEqual([
            'map', 'redTokensNotAdjacent', 'friendlyRobber', 'balancedDice',
            'hiddenBank', 'discardLimit', 'goalVp', 'turnLimitSec',
        ]);
});

test('turn banner shows player and phase without redundant color text', () => {
    const banner = ActualTurnBanner({ gameState: harness.gameState, currentPlayerId: 'player-1' });
    expect(textContent(banner)).toContain('Atlas · 主回合');
    expect(textContent(banner)).not.toContain('(red)');
    expect(banner.props.style.background).toBeTruthy();
    expect(findAll(banner, node => node.props?.className === 'catan-turn-key-hint')).toHaveLength(1);
    const waiting = ActualTurnBanner({ gameState: harness.gameState, currentPlayerId: 'other-player' });
    expect(findAll(waiting, node => node.props?.className === 'catan-turn-key-hint')).toHaveLength(0);
    const robber = ActualTurnBanner({
        gameState: { ...harness.gameState, phase: 'MOVE_ROBBER' },
        currentPlayerId: 'player-1',
    });
    expect(findAll(robber, node => node.props?.['data-catan-robber-reminder'] !== undefined)).toHaveLength(1);
    expect(textContent(robber)).toContain('拖动强盗到新的位置');
});

test('player intel labels only the viewer; host identity stays in RoomPanel', () => {
    for (const [you, isHost, expected] of [
        [true, false, 'YOU'], [false, true, ''],
        [true, true, 'YOU'], [false, false, ''],
    ]) {
        const card = PlayerIntelCard({
            gameState: harness.gameState, player: harness.gameState.players[0],
            isCurrent: true, you, isHost,
        });
        const role = findAll(card, node => node.props?.className === 'catan-player-role')[0];
        expect(textContent(role)).toBe(expected);
        const meta = findAll(card, node => node.props?.className === 'catan-player-meta')[0];
        expect(findAll(meta, node => node.props?.className === 'catan-player-role')).toEqual(expected ? [role] : []);
        expect(textContent(card).match(/YOU/g) || []).toHaveLength(you ? 1 : 0);
        expect(textContent(card).match(/HOST/g) || []).toHaveLength(0);
        const name = findAll(card, node => node.props?.className === 'catan-player-name')[0];
        expect(name.props.title).toBe(harness.gameState.players[0].name);
        expect(name.props.tabIndex).toBe(0);
    }
});

test('each viewer sees their own YOU role without exposing a game-page host badge', () => {
    const players = ['p0', 'p1', 'p2'].map(id => ({ ...harness.gameState.players[0], id }));
    for (const [viewer, expected] of [
        ['p0', ['YOU', '', '']],
        ['p1', ['', 'YOU', '']],
        [null, ['', '', '']],
    ]) {
        const rail = ActualIntelRail({ gameState: { ...harness.gameState, players }, currentPlayerId: viewer, hostId: 'p1' });
        const roles = findAll(rail, node => node.type === PlayerIntelCard).map(node => {
            const card = PlayerIntelCard(node.props);
            return textContent(findAll(card, element => element.props?.className === 'catan-player-role')[0]);
        });
        expect(roles).toEqual(expected);
    }
});

test.each([
    ['MAIN_PHASE', {}, ['p0']],
    ['WAIT_DISCARD', { pendingDiscards: { p1: 2, p2: 3 } }, ['p1', 'p2']],
    ['MAIN_PHASE', { pendingGoldChoices: { p2: 1 } }, ['p2']],
])('places each waiting timer after its status text in %s', (phase, pending, waitingIds) => {
    const previousUseStateCall = harness.useStateCall;
    harness.useStateCall = 0;
    const ids = ['p0', 'p1', 'p2', 'p3'];
    const state = scenarios.find(s => s.id === 'timer-long-name').seed.state({ ids });
    Object.assign(state, pending, { phase, turnTimer: { status: 'paused', remainingMs: 900_000 } });
    const rail = ActualIntelRail({ gameState: state, currentPlayerId: 'p0', hideBank: true });
    harness.useStateCall = previousUseStateCall;
    const slots = findAll(rail, node => node.props?.className === 'catan-player-slot');
    for (const [index, slot] of slots.entries()) {
        const timers = findAll(slot, node => node.props?.role === 'timer');
        const expected = waitingIds.includes(ids[index]);
        expect(timers).toHaveLength(expected ? 1 : 0);
        if (expected) {
            const status = findAll(slot, node => node.props?.className?.includes('catan-player-status'))[0];
            expect(status.props.children[0].type).toBe('span');
            expect(status.props.children[1]).toBe(timers[0]);
            expect(textContent(timers[0])).toContain('15:00');
        }
        const card = findAll(slot, node => node.type === PlayerIntelCard)[0];
        expect(card.props.countdown).toBeUndefined();
    }
});

test('dock bank identifies its six stocks with a visible text heading without disclosure', () => {
    const bank = ActualBankCard({ bank: { ...harness.gameState.bank, DEV: 20 } });
    expect(textContent(bank)).toContain('Bank · 银行');
    expect(findAll(bank, node => node.type === 'details')).toHaveLength(0);
    expect(bank.props.children[1].props.children).toHaveLength(6);
});

test('bonus ownership is shown on its stat without borrowing the current-turn card border', () => {
    const player = harness.gameState.players[0];
    const baseState = { ...harness.gameState, longestRoad: null, largestArmy: null };
    const normal = PlayerIntelCard({ gameState: baseState, player, isCurrent: false, seatNumber: 1 });
    const holder = PlayerIntelCard({
        gameState: { ...baseState, longestRoad: { holderId: player.id } },
        player,
        isCurrent: false,
        seatNumber: 1,
    });

    expect(holder.props.style.border).toBe(normal.props.style.border);
    const bonusStat = findAll(holder, node => node.props?.bonusKey === 'longest-road')[0];
    expect(bonusStat.type(bonusStat.props).props['data-player-bonus']).toBe('longest-road');
    for (const props of [
        { alert: true },
        { holderColor: '#2468ac', bonusLabel: '最长道路', bonusKey: 'longest-road' },
        { holderColor: '#2468ac', bonusLabel: '最大军队', bonusKey: 'largest-army' },
        {},
    ]) {
        const stat = bonusStat.type({ label: 'test', value: 8, ...props });
        const count = findAll(stat, node => node.props?.className === 'catan-intel-count')[0];
        const tone = props.alert ? HUD_PALETTE.accent : props.holderColor;
        expect(stat.props.style.border).toBeUndefined();
        expect(stat.props.style.outline).toBeUndefined();
        expect(stat.props.style.boxShadow).toBeUndefined();
        expect(findAll(stat, node => node.props?.className === 'catan-stat-bonus')).toHaveLength(0);
        expect(count.props.style.color).toBe(tone || HUD_PALETTE.ink);
        expect(count.props.style.top).toBe(-2);
        expect(count.props.style.right).toBe(-2);
        expect(count.props.style.border).toBe(`1px solid ${HUD_PALETTE.rule}`);
        expect(findAll(count, node => node.props?.className === 'catan-stat-crown')).toHaveLength(props.bonusKey ? 1 : 0);
    }
});

test('player building counters reflect current board ownership after a city upgrade', () => {
    const state = {
        ...harness.gameState,
        roads: [{ q: 0, r: 0, edge: 0, color: 'red' }, { q: 0, r: 0, edge: 1, color: 'red' }, { q: 3, r: 0, edge: 0, color: 'blue' }],
        settlements: [{ q: 0, r: 0, vertex: 0, color: 'red' }, { q: 0, r: 0, vertex: 2, color: 'red' }, { q: 3, r: 0, vertex: 0, color: 'blue' }],
        cities: [{ q: 0, r: 0, vertex: 4, color: 'red' }, { q: 3, r: 0, vertex: 2, color: 'blue' }],
    };
    const readCounts = gameState => findAll(
        PlayerIntelCard({ gameState, player: gameState.players[0], isCurrent: false }),
        node => node.props?.className === 'catan-player-buildings',
    )[0].props.children.map(node => node.props['aria-label']);
    expect(readCounts(state)).toEqual(['已建道路：2', '已建村庄：2', '已建城市：1']);
    expect(readCounts({
        ...state,
        settlements: state.settlements.slice(1),
        cities: [...state.cities, { ...state.settlements[0] }],
    })).toEqual(['已建道路：2', '已建村庄：1', '已建城市：2']);
});

test('intel sizes from the actual player count without redundant detail dialogs', () => {
    for (const count of [2, 3, 4]) {
        const players = Array.from({ length: count }, (_, i) => ({ ...harness.gameState.players[0], id: `p${i}` }));
        const rail = ActualIntelRail({ gameState: { ...harness.gameState, players }, currentPlayerId: 'p0' });
        expect(rail.props.style['--catan-player-count']).toBe(count);
        expect(findAll(rail, node => node.props?.className === 'catan-player-slot')).toHaveLength(count);
        const card = PlayerIntelCard({ gameState: { ...harness.gameState, players }, player: players[0] });
        expect(findAll(card, node => node.type === 'dialog')).toHaveLength(0);
        expect(findAll(card, node => node.type === 'button')).toHaveLength(0);
    }
});

test('player piece column shows placed roads separately from longest road', () => {
    const card = PlayerIntelCard({ gameState: harness.gameState, player: harness.gameState.players[0] });
    const column = findAll(card, node => node.props?.className === 'catan-player-piece-column')[0];
    expect(column).toBeDefined();
    expect(findAll(column, node => node.props?.['aria-label']?.startsWith('已建'))).toHaveLength(3);
    expect(findAll(column, node => node.props?.rotation === -45)).toHaveLength(1);
    expect(findAll(card, node => node.props?.label === '资源牌')).toHaveLength(1);
});

test('player status follows the required actor and uses short phase instructions', () => {
    for (const [extra, expected] of [
        [{ phase: 'SETUP_ROUND_1' }, '放置村庄'],
        [{ phase: 'SETUP_ROUND_2', pendingSetupRoad: {} }, '放置道路'],
        [{ phase: 'TURN_START' }, '等待掷骰'],
        [{ phase: 'MAIN_PHASE' }, '行动中'],
        [{ phase: 'ROAD_BUILDING', pendingRoadBuilding: { roadsLeft: 2 } }, '免费道路 (0/2)'],
        [{ phase: 'ROAD_BUILDING', pendingRoadBuilding: { roadsLeft: 1 } }, '免费道路 (1/2)'],
        [{ phase: 'ROAD_BUILDING', pendingRoadBuilding: { roadsLeft: 1, roadsTotal: 1 } }, '免费道路 (0/1)'],
        [{ phase: 'WAIT_DISCARD', currentPlayerIndex: 1, pendingDiscards: { 'player-1': 5 } }, '需弃 5 张'],
        [{ phase: 'WAIT_DISCARD', pendingDiscards: { other: 4 } }, ''],
        [{ phase: 'MOVE_ROBBER' }, '拖动强盗到新的位置'],
        [{ phase: 'MOVE_ROBBER', pendingSteal: { candidates: ['other'] } }, '选择偷取对象'],
        [{ pendingGoldChoices: { 'player-1': 2 }, currentPlayerIndex: 1 }, '选择资源 ×2'],
        [{ phase: 'MAIN_PHASE', currentPlayerIndex: 1 }, ''],
        [{ phase: 'END_GAME', winnerId: 'player-1' }, '获胜'],
        [{ phase: 'END_GAME', winnerId: null, winnerIds: ['player-1', 'other'] }, '共同获胜'],
    ]) {
        const state = { ...harness.gameState, ...extra };
        const rail = ActualIntelRail({ gameState: state, currentPlayerId: 'player-1' });
        const status = findAll(rail, node => node.props?.className === 'catan-player-status');
        const card = PlayerIntelCard({ gameState: state, player: state.players[0] });
        expect(findAll(card, node => node.props?.className === 'catan-player-status')).toHaveLength(0);
        expect(status.length).toBe(expected ? 1 : 0);
        if (expected) expect(textContent(status[0])).toBe(expected);
    }
});

test('the dock integrates resources, owned dev cards, direct actions, and turn controls', () => {
    const tree = ActualBottomDock({
        gameState: {
            ...harness.gameState,
            players: [{
                ...harness.gameState.players[0],
                devCards: [{ type: 'KNIGHT', boughtThisTurn: false }],
            }],
        },
        currentPlayerId: 'player-1',
        sendAction: vi.fn(),
        onSelectBuild: vi.fn(),
        onBuyDevCard: vi.fn(),
        onOpenTrade: vi.fn(),
        onPlayDevCard: vi.fn(),
        onInvalidAction: vi.fn(),
    });

    for (const region of ['resources', 'owned-dev', 'actions', 'turn']) {
        expect(findAll(tree, node => node.props?.['data-dock-region'] === region)).toHaveLength(1);
    }
    const mobileDev = findAll(tree, node => node.type === 'details' && node.props?.className === 'catan-mobile-dev')[0];
    expect(mobileDev).toBeDefined();
    expect(findAll(mobileDev, node => node.props?.className?.includes('catan-dev-list'))).toHaveLength(1);
});

test('owned dev cards expose an inline row and a fixed-height disclosure fallback', () => {
    const devCards = ['KNIGHT', 'VP', 'ROAD_BUILDING', 'YEAR_OF_PLENTY', 'MONOPOLY']
        .map(type => ({ type, boughtThisTurn: false }));
    const tree = ActualBottomDock({
        gameState: {
            ...harness.gameState,
            players: [{ ...harness.gameState.players[0], devCards }],
        },
        currentPlayerId: 'player-1',
        sendAction: vi.fn(),
        onSelectBuild: vi.fn(),
        onBuyDevCard: vi.fn(),
        onOpenTrade: vi.fn(),
        onPlayDevCard: vi.fn(),
        onInvalidAction: vi.fn(),
    });
    const disclosure = findAll(tree, node => node.type === 'details' && node.props?.className?.includes('catan-mobile-dev'))[0];
    const summary = findAll(disclosure, node => node.props?.['data-dev-summary'] === true)[0];
    const lists = findAll(tree, node => node.props?.className?.includes('catan-dev-list'));
    const inlineList = lists[1];

    expect(summary.props['aria-label']).toBe('Owned development cards: 5');
    expect(findAll(summary, node => node.props?.className === 'catan-dev-summary-face')).toHaveLength(1);
    expect(textContent(summary)).toContain('5');
    expect(lists).toHaveLength(2);
    expect(lists.every(node => node.props['data-dev-type-count'] === 5)).toBe(true);
    expect(tree.props['data-dev-type-count']).toBe(5);
    expect(inlineList.props.style.gridTemplateColumns).toBe('repeat(5, minmax(0, 1fr))');
    expect(inlineList.props.style).not.toHaveProperty('gridTemplateRows');
    expect(findAll(inlineList, node => node.props?.className === 'catan-owned-dev-card')).toHaveLength(5);
});

test('base dock controls keep 44px targets', () => {
    const css = readFileSync(new URL('../../../platform/web/src/components/game/chromeTheme.css', import.meta.url), 'utf8');

    expect(css).toMatch(/\.catan-dev-list button,[\s\S]*?\.catan-action-card,[\s\S]*?\.catan-dice-button,[\s\S]*?\.catan-end-turn \{\s*min-height: 2\.75rem;/);
});

test('desktop and tablet landscape pin bank above a full-width dock', () => {
    const css = readFileSync(new URL('../../../platform/web/src/components/game/chromeTheme.css', import.meta.url), 'utf8')
        .replaceAll('\r\n', '\n');
    const desktopStart = css.indexOf('/* Catan desktop and tablet landscape share the full HUD. */');
    const tabletStart = css.indexOf('@media (min-width: 768px) and (width < 1280px)', desktopStart);
    const desktopRules = css.slice(desktopStart, tabletStart);

    expect(desktopStart).toBeGreaterThan(-1);
    expect(desktopRules).toContain('(min-width: 768px) and (width < 1280px) and (height > 500px) and (orientation: landscape)');
    expect(desktopRules).toContain('grid-template-columns: clamp(15rem, 20vw, 18rem) minmax(0, 1fr)');
    expect(desktopRules).toContain('grid-template-rows: minmax(0, 1fr) auto auto');
    expect(desktopRules).toMatch(/\.catan-board-slot \{\s*grid-area: 1 \/ 2 \/ 3 \/ 3;/);
    expect(desktopRules).toMatch(/\.catan-bank-slot \{\s*grid-area: 2 \/ 1;/);
    expect(desktopRules).toMatch(/\.catan-dock-slot \{\s*grid-area: 3 \/ 1 \/ 4 \/ 3;/);
    expect(desktopRules).toMatch(/\.catan-stage-shell,[\s\S]*?\.catan-canvas \{[^}]*min-height: 0;/);
    expect(desktopRules).toMatch(/\.catan-intel-spacer \{\s*display: none;/);
    expect(desktopRules).toMatch(/\.catan-player-list \{[^}]*flex: 1 1 auto !important;/);
});

test('desktop settings and dock share balanced, height-responsive geometry', () => {
    const css = readFileSync(new URL('../../../platform/web/src/components/game/chromeTheme.css', import.meta.url), 'utf8')
        .replaceAll('\r\n', '\n');
    const desktopStart = css.indexOf('/* Catan desktop and tablet landscape share the full HUD. */');
    const tabletStart = css.indexOf('@media (min-width: 768px) and (width < 1280px)', desktopStart);
    const desktopRules = css.slice(desktopStart, tabletStart);

    expect(css).toMatch(/\.catan-setting-summary \{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/);
    expect(desktopRules).toMatch(/\.catan-resource-chip,[\s\S]*?\.catan-action-card \{[^}]*height: var\(--catan-dock-card-height\);[^}]*grid-template-rows: var\(--catan-dock-face-height\) 18px;/);
    expect(desktopRules).toMatch(/\.catan-resource-count,[\s\S]*?\.catan-action-meta \{[^}]*min-height: 18px;[^}]*justify-content: center;/);
    expect(desktopRules).toMatch(/\.catan-bottom-dock \{[^}]*minmax\(15rem, 1fr\)[^}]*var\(--catan-dev-track\)[^}]*minmax\(15rem, 1fr\);/);
    expect(desktopRules).toContain('.catan-bottom-dock[data-dev-type-count="4"]');
    expect(desktopRules).toContain('@container catan-dock (min-width: 50rem)');
    expect(desktopRules).toMatch(/@container catan-dock[^]*?\.catan-bottom-dock\[data-dev-type-count="5"\] \{[^}]*repeat\(3, minmax\(15rem, 1fr\)\)/);
    expect(desktopRules).toContain('container: catan-dev / inline-size');
    expect(desktopRules).toContain('@container catan-dev (min-width: 6rem)');
    expect(desktopRules).toContain('@container catan-dev (min-width: 9.1875rem)');
    expect(desktopRules).toContain('@container catan-dev (min-width: 12.375rem)');
    expect(desktopRules).toContain('@container catan-dev (min-width: 15.5625rem)');
});
