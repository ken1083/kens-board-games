import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { GAME_REGISTRY } from '../../../../../shared/game-registry.js';
import { replayScenario } from '../../lib/dev/engineRunner.js';

const harness = vi.hoisted(() => ({ state: null }));
vi.mock('../../hooks/useIdentity', () => ({ useIdentity: () => 'spectator' }));
vi.mock('../../hooks/useGameState', () => ({ useGameState: () => ({
    gameState: harness.state, errorMsg: '', setErrorMsg: vi.fn(), chatLog: [],
    chatContainerRef: { current: null }, sendChat: vi.fn(),
}) }));
vi.mock('@services/socket', /** Provide the countdown's mode contract for static spectator frames. */ () => ({
    socket: { emit: vi.fn(), on: vi.fn(), off: vi.fn() },
    SOCKET_ACK_TIMEOUT_MS: 8_000,
    isPreviewMode: /** Keep the fixture in the normal client mode. */ () => false,
}));
vi.mock('react-router', () => ({ useParams: () => ({ roomId: 'DEV' }), useNavigate: () => vi.fn() }));
vi.mock('./GameTopNav', () => ({ GameTopNav: () => null }));
vi.mock('./GameHub', () => ({ GameHub: () => null }));
vi.mock('./GameErrorBanner', () => ({ GameErrorBanner: () => null }));
vi.mock('../../core/contexts/DialogContext', () => ({ useDialog: () => ({ showToast: vi.fn(), confirm: vi.fn() }) }));
vi.mock('../../core/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'light', setTheme: vi.fn() }) }));
vi.mock('lucide-react', () => {
    const icon = () => createElement('svg');
    return Object.fromEntries(['X', 'Eye', 'Users', 'ArrowLeftRight', 'Search', 'Swords', 'Trash', 'Layers', 'Trophy', 'MessageSquare', 'WifiOff', 'Diamond', 'Crown', 'Check', 'ArrowUpRight', 'Flag'].map(name => [name, icon]));
});

const render = (Board, def) => renderToStaticMarkup(createElement(Board, {
    gameDef: def, initialRoomData: { id: 'DEV', hostId: 'spectator' },
    initialGameState: harness.state, onBackToLobby: vi.fn(), onBackToRoom: vi.fn(),
}));

// One test per scenario, loaded up front: a shared time limit runs out as a game gains scenarios.
// All existing scenarios cover setup, active turns, simultaneous actions,
// resolution, and results with the engines' actual spectator projection.
const cases = [];
for (const def of GAME_REGISTRY.filter(game => game.enabled)) {
    const enginePath = new URL(def.backend.enginePath, new URL('../../../../../shared/game-registry.js', import.meta.url));
    const { default: engine } = await import(enginePath.href);
    const { default: Board } = await def.frontend.componentPath();
    const { scenarios } = await import(new URL('../../../../../games/' + def.id + '/frontend/devScenarios.js', import.meta.url).href);
    for (const scenario of scenarios) cases.push({ def, engine, Board, scenario });
}

it.each(cases)('$def.id $scenario.id renders real spectator frames without a private hand or participant prompt', ({ def, engine, Board, scenario }) => {
    const ids = scenario.seats.map((_, index) => `p${index}`);
    const { frames } = replayScenario(engine, scenario, { ids, viewerId: 'spectator' });
    for (const frame of frames) {
        harness.state = frame;
        const markup = render(Board, def);
        expect(markup, scenario.id).not.toMatch(/Setting the table|Loading game|未知玩家/);
        expect(markup.length, scenario.id).toBeGreaterThan(300);
        if (def.id === 'for-sale') {
            expect(markup, scenario.id).toContain('你正在观战。');
            expect(markup, scenario.id).not.toMatch(/你的资产|>加价<|>退出<|>提交房产</);
        }
        if (def.id === 'battle-line') {
            expect(/class="[^"]*\bhand-slot-inner\b/.test(markup), scenario.id).toBe(false);
            for (const player of Object.values(frame.players)) expect(markup, scenario.id).toContain(player.name);
        }
        if (def.id === 'catan') {
            expect(markup, scenario.id).not.toContain('data-dock-region="resources"');
            expect(markup, scenario.id).not.toContain('data-dock-region="owned-dev"');
        }
        if (def.id === 'no-thanks') {
            expect(markup, scenario.id).toContain('你正在观战');
            expect(/class="[^"]*\b(?:nt-own-hand|nt-btn|nt-speak)\b/.test(markup), scenario.id).toBe(false);
            for (const player of frame.players) {
                const nameMarkup = renderToStaticMarkup(createElement('span', null, player.name)).slice(6, -7);
                expect(markup, scenario.id).toContain(nameMarkup);
            }
        }
        if (def.id === 'high-society') {
            expect(markup, scenario.id).toContain('观战中');
            expect(markup, scenario.id).not.toContain('aria-label="自己的筹码"');
            expect(markup, scenario.id).not.toContain('hsm-button-pass');
        }
    }
});
