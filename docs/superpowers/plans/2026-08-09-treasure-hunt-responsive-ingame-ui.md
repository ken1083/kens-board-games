# Treasure Hunt Responsive In-Game UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a frontend-only, board-first Treasure Hunt layout that keeps basic Player Intel visible and remains stable from small phones through tablets and desktops.

**Architecture:** Extend the existing shared game chrome through one opt-in `compactIntelSlot`; its presence selects an `xl` desktop boundary and a scoped board-first stage without changing other games. Treasure Hunt supplies compact intel and keeps its existing desktop intel, board data, socket events, and coordinates. Native CSS Grid, `<details>`, and semantic buttons cover the responsive and accessibility work without new dependencies.

**Tech Stack:** React 19, JavaScript ES modules, Tailwind CSS 3, scoped CSS, Lucide React, Vitest, Vite, Playwright MCP.

## Global Constraints

- Frontend only: do not modify `games/treasure-hunt/backend/*`, the engine, authoritative rules, persistence, `shared/events.js`, or other shared contracts.
- Keep the current 11 x 11 board, labels, `gameState.board`, `{ r, c }` meanings, and action payloads unchanged.
- Keep Lobby, Menu, Room, and other games unchanged; shared chrome behavior must remain opt-in.
- Basic Player Intel must be visible on phone and tablet without opening a drawer.
- Portrait layouts prioritize board width and may scroll vertically; short landscape uses the available width for intel, board, and action regions.
- Use only the existing React, Tailwind, CSS, and Lucide stack. Add no dependency or speculative layout framework.
- Preserve the existing treasure-map theme; use motion only for short interaction feedback and honor `prefers-reduced-motion`.
- Use `apply_patch`, preserve UTF-8, and do not revert unrelated worktree changes.
- Follow red-green-refactor for behavior changes. Run the smallest focused test after each edit.
- Before the first frontend source edit, invoke `frontend-change-workflow` if it is available. This checkout currently has no discoverable skill or workflow file with that name; if it remains unavailable, report that fact and follow `.agents/rules/frontend-design.md` as the repository fallback.
- Use the worktree at `D:/OnlineGames/.worktrees/treasure-hunt-uiux` on branch `feat/treasure-hunt-uiux`.

---

## File Map

- Create `platform/web/src/components/game/GameLayout.test.js`: opt-in breakpoint, inline intel, and unchanged default-layout regression coverage.
- Create `platform/web/src/components/game/GameTopNav.test.js`: compact nav, native overflow menu, and legacy nav regression coverage.
- Modify `platform/web/src/components/game/GameLayout.jsx`: optional `compactIntelSlot`, board-first stage, fluid desktop columns, and compact chrome coordination.
- Modify `platform/web/src/components/game/GameTopNav.jsx`: board-first mobile actions and native host overflow menu.
- Modify `platform/web/src/components/game/GameHub.jsx`: opt-in `xl` desktop boundary and optional removal of the floating mobile trigger.
- Modify `platform/web/src/components/game/chromeTheme.css`: scoped Treasure Hunt stage grid and short-landscape sizing.
- Create `games/treasure-hunt/frontend/ui.test.js`: compact intel, unchanged coordinates and events, cell eligibility, and stable action regressions.
- Modify `games/treasure-hunt/frontend/Board.jsx`: opt into board-first chrome, pass compact intel, and wire selection cancel.
- Modify `games/treasure-hunt/frontend/components/PlayerIntel.jsx`: compact phone and tablet representation plus simplified desktop hierarchy.
- Modify `games/treasure-hunt/frontend/components/GridBoard.jsx`: add the scoped board hook without changing board mapping.
- Modify `games/treasure-hunt/frontend/components/PlayerAction.jsx`: stable action region, selected coordinate, cancel, and restrained feedback.
- Modify `games/treasure-hunt/frontend/Cell.jsx`: exact frontend eligibility, semantic button behavior, focus, and static occupant treatment.
- Modify `games/treasure-hunt/frontend/theme.js`: distinguish permanent and placed obstacles and remove exaggerated hover motion.

---

### Task 1: Opt-In Board-First Shared Chrome

**Files:**
- Create: `platform/web/src/components/game/GameLayout.test.js`
- Create: `platform/web/src/components/game/GameTopNav.test.js`
- Modify: `platform/web/src/components/game/GameLayout.jsx`
- Modify: `platform/web/src/components/game/GameTopNav.jsx`
- Modify: `platform/web/src/components/game/GameHub.jsx`
- Modify: `platform/web/src/components/game/chromeTheme.css`

**Interfaces:**
- Consumes: existing `intelSlot`, `boardSlot`, `actionSlot`, host callbacks, Hub state, and `theme` props.
- Produces: optional `compactIntelSlot: ReactNode`; internal `boardFirst: boolean`; `GameHub.showMobileTrigger: boolean`.
- Preserves: every current `GameLayout` call without `compactIntelSlot` uses the existing `lg` layout and mobile intel drawer.

- [ ] **Step 1: Add the failing `GameLayout` opt-in tests**

Create `GameLayout.test.js` with the repository's direct-element test style and this setup:

```js
import { expect, test, vi } from 'vitest';

vi.mock('react', () => ({
    useState: initial => [typeof initial === 'function' ? initial() : initial, vi.fn()],
}));
vi.mock('./GameTopNav', () => ({ GameTopNav: () => null }));
vi.mock('./GameHub', () => ({ GameHub: () => null }));
vi.mock('./GameErrorBanner', () => ({ GameErrorBanner: () => null }));
vi.mock('lucide-react', () => ({ Users: () => null, X: () => null }));

import { GameLayout } from './GameLayout.jsx';

const baseProps = {
    gameDef: { name_ch: 'Game', name_en: 'Game' },
    roomId: 'ABCD',
    chatLog: [],
    rules: {},
};
```

Add these assertions:

```js
test('uses the xl board-first shell only when compact intel is supplied', () => {
    const tree = GameLayout({
        ...baseProps,
        intelSlot: 'desktop intel',
        compactIntelSlot: 'compact intel',
        boardSlot: 'board',
        actionSlot: 'action',
    });

    expect(tree.props['data-layout']).toBe('board-first');
    expect(tree.props.className.split(/\s+/)).toContain('xl:grid');
    expect(tree.props.className.split(/\s+/)).not.toContain('lg:grid');
    expect(findAll(tree, node => node.props?.className?.includes('gl-compact-intel')))
        .toHaveLength(1);
    expect(findAll(tree, node => node.props?.className?.includes('gl-board-slot')))
        .toHaveLength(1);
    expect(findAll(tree, node => node.props?.className?.includes('gl-action-slot')))
        .toHaveLength(1);
});

test('keeps the existing lg shell when compact intel is absent', () => {
    const tree = GameLayout({
        ...baseProps,
        intelSlot: 'desktop intel',
        boardSlot: 'board',
        actionSlot: 'action',
    });

    expect(tree.props['data-layout']).toBeUndefined();
    expect(tree.props.className).toContain('lg:grid');
    expect(findAll(tree, node => node.props?.className?.includes('gl-compact-intel')))
        .toHaveLength(0);
});
```

Use the `findAll` helper already established in `platform/web/src/pages/Room.test.js`.

- [ ] **Step 2: Run the layout test and verify RED**

```powershell
npx.cmd vitest run platform/web/src/components/game/GameLayout.test.js --reporter=verbose
```

Expected: FAIL because `compactIntelSlot`, `data-layout`, and stage hooks do not exist.

- [ ] **Step 3: Add the minimal board-first interface to `GameLayout`**

Add `compactIntelSlot` to the existing props and derive the mode without another public configuration prop:

```js
const boardFirst = Boolean(compactIntelSlot);
const [isHubCollapsed, setIsHubCollapsed] = useState(boardFirst);
```

Keep the current `lg` column strings unchanged for the default path. Add only the Treasure Hunt path:

```js
const boardFirstGridCols = isHubCollapsed
    ? 'xl:grid-cols-[clamp(260px,22vw,320px)_minmax(0,1fr)_80px]'
    : 'xl:grid-cols-[clamp(260px,22vw,320px)_minmax(0,1fr)_clamp(300px,22vw,340px)]';
```

On the root, set `data-layout={boardFirst ? 'board-first' : undefined}` and select `xl:grid` only for this path. Change the left intel breakpoint to `xl` only when `boardFirst` is true.

For the center content, retain the current markup verbatim when `boardFirst` is false. When it is true, render:

```jsx
<div className="gl-game-stage flex-1 min-h-0 overflow-y-auto">
    <div className="gl-compact-intel xl:hidden">{compactIntelSlot}</div>
    <div className="gl-board-slot">{boardSlot}</div>
    <div className="gl-action-slot">{actionSlot}</div>
</div>
```

Pass `boardFirst`, `onOpenHub={() => setMobileModalOpen(true)}`, and the existing callbacks to `GameTopNav`. Pass `boardFirst` and `showMobileTrigger={!boardFirst}` to `GameHub`. Do not render the mobile intel drawer in board-first mode.

- [ ] **Step 4: Run the layout test and verify GREEN**

Run the Step 2 command.

Expected: both layout tests PASS.

- [ ] **Step 5: Add failing compact-nav tests**

Create `GameTopNav.test.js` with these mocks, then test both paths:

```js
const harness = vi.hoisted(() => ({ confirm: vi.fn(async () => true) }));

vi.mock('@core/contexts/DialogContext', () => ({
    useDialog: () => ({ confirm: harness.confirm }),
}));
vi.mock('../ThemeToggle', () => ({ default: () => null }));
vi.mock('lucide-react', () => ({
    Home: () => null,
    MessageSquare: () => null,
    MoreVertical: () => null,
    RotateCcw: () => null,
    Users: () => null,
    XCircle: () => null,
}));
```

```js
test('board-first mobile nav exposes chat and puts host actions in details', () => {
    const tree = GameTopNav({
        gameDef: { name_ch: '寻宝之战', name_en: 'Treasure Hunt' },
        roomId: '4HFY',
        isHost: true,
        boardFirst: true,
        onOpenHub: vi.fn(),
    });

    expect(findAll(tree, node => node.type === 'details')).toHaveLength(1);
    expect(findAll(tree, node => node.props?.['aria-label'] === '打开聊天和规则'))
        .toHaveLength(1);
    expect(findAll(tree, node => node.props?.title === '玩家信息')).toHaveLength(0);
});

test('default mobile nav keeps the existing player intel action', () => {
    const tree = GameTopNav({
        gameDef: { name_ch: 'Game', name_en: 'Game' },
        roomId: 'ABCD',
        onToggleIntel: vi.fn(),
    });

    expect(findAll(tree, node => node.props?.title === '玩家信息')).toHaveLength(1);
});
```

- [ ] **Step 6: Run the nav test and verify RED**

```powershell
npx.cmd vitest run platform/web/src/components/game/GameTopNav.test.js --reporter=verbose
```

Expected: FAIL because board-first nav and its overflow menu do not exist.

- [ ] **Step 7: Implement the board-first nav with native controls**

Add `boardFirst` and `onOpenHub` props. Select `xl:hidden` and `hidden xl:flex` for board-first mobile and desktop bars; retain the existing `lg` classes otherwise.

In board-first mobile mode:

- omit the Player Intel button;
- render one chat/rules button calling `onOpenHub`;
- retain Home as a direct action;
- for hosts, use native `<details className="relative">` with a `<summary>` and an absolutely positioned menu containing Restart and End;
- reuse `handleRestartGame`, `handleEndGame`, and their existing confirmation dialogs;
- give icon-only controls explicit Chinese `aria-label` values.

Use the existing Lucide family, adding `MessageSquare` and `MoreVertical`. Do not add menu state or a menu dependency.

- [ ] **Step 8: Make `GameHub` honor the opt-in breakpoint**

Add `boardFirst` and `showMobileTrigger = true` props. Select these static classes so Tailwind emits both paths:

```js
const desktopVisibility = boardFirst ? 'hidden xl:flex' : 'hidden lg:flex';
const mobileVisibility = boardFirst ? 'xl:hidden' : 'lg:hidden';
```

Use `desktopVisibility` for the desktop Hub and `mobileVisibility` for the modal. Render the floating trigger only when `showMobileTrigger` is true. This removes the Treasure Hunt FAB overlap while preserving every other game's current trigger.

- [ ] **Step 9: Add the scoped stage grid**

Append only `[data-chrome="treasure-hunt"][data-layout="board-first"]` rules to `chromeTheme.css`:

```css
[data-chrome="treasure-hunt"][data-layout="board-first"] .gl-game-stage {
    display: grid;
    grid-template-areas: "intel" "board" "action";
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: 0.75rem;
    padding: 0.75rem 1rem 1.5rem;
}

[data-chrome="treasure-hunt"] .gl-compact-intel { grid-area: intel; min-width: 0; }
[data-chrome="treasure-hunt"] .gl-board-slot { grid-area: board; min-width: 0; display: flex; justify-content: center; }
[data-chrome="treasure-hunt"] .gl-action-slot { grid-area: action; min-width: 0; display: flex; justify-content: center; }

@media (min-width: 768px) and (max-width: 1279px) and (orientation: landscape) and (min-height: 601px) {
    [data-chrome="treasure-hunt"] .gl-game-stage {
        grid-template-areas: "intel board" "intel action";
        grid-template-columns: minmax(200px, 240px) minmax(0, 1fr);
        grid-template-rows: auto auto;
    }
}

@media (max-width: 1279px) and (max-height: 600px) and (orientation: landscape) {
    [data-chrome="treasure-hunt"] .gl-game-stage {
        grid-template-areas: "intel board action";
        grid-template-columns: minmax(150px, 200px) minmax(0, 1fr) minmax(180px, 220px);
        align-items: start;
        overflow: auto;
        padding: 0.5rem;
    }

    [data-chrome="treasure-hunt"] .th-board {
        width: min(100%, calc(100dvh - 5rem));
        margin-block: 0;
    }
}
```

Add this reduced-motion block:

```css
@media (prefers-reduced-motion: reduce) {
    [data-chrome="treasure-hunt"][data-layout="board-first"] *,
    [data-chrome="treasure-hunt"][data-layout="board-first"] *::before,
    [data-chrome="treasure-hunt"][data-layout="board-first"] *::after {
        animation: none !important;
        scroll-behavior: auto !important;
        transition-duration: 0.01ms !important;
    }
}
```

- [ ] **Step 10: Run focused tests, lint the touched shared files, and commit**

```powershell
npx.cmd vitest run platform/web/src/components/game/GameLayout.test.js platform/web/src/components/game/GameTopNav.test.js --reporter=verbose
npm.cmd run lint --workspace platform/web
git -c safe.directory=D:/OnlineGames/.worktrees/treasure-hunt-uiux add platform/web/src/components/game/GameLayout.jsx platform/web/src/components/game/GameLayout.test.js platform/web/src/components/game/GameTopNav.jsx platform/web/src/components/game/GameTopNav.test.js platform/web/src/components/game/GameHub.jsx platform/web/src/components/game/chromeTheme.css
git -c safe.directory=D:/OnlineGames/.worktrees/treasure-hunt-uiux commit -m "feat(treasure-hunt): add opt-in board-first game chrome"
```

Expected: focused tests PASS and lint exits with zero warnings.

---

### Task 2: Compact Player Intel and Treasure Hunt Layout Integration

**Files:**
- Create: `games/treasure-hunt/frontend/ui.test.js`
- Modify: `games/treasure-hunt/frontend/components/PlayerIntel.jsx`
- Modify: `games/treasure-hunt/frontend/components/GridBoard.jsx`
- Modify: `games/treasure-hunt/frontend/Board.jsx`

**Interfaces:**
- Consumes: player-redacted `gameState`, `playerId`, `initialRoomData`, and `playerConfigCount`.
- Produces: `PlayerIntel({ ..., compact?: boolean })` and `.th-intel-list` / `.th-board` scoped hooks.
- Preserves: the existing full desktop intel slot and direct `gameState.board.map` rendering.

- [ ] **Step 1: Add failing compact-intel tests**

Create `ui.test.js` with this setup plus recursive `findAll` and `textContent` helpers copied from the small direct-element tests in `platform/web/src/pages`:

```js
import { beforeEach, expect, test, vi } from 'vitest';
import { CLIENT_EVENTS } from '@shared/events';

const harness = vi.hoisted(() => ({ socket: { emit: vi.fn() } }));
vi.mock('@services/socket', () => ({ socket: harness.socket }));

import Cell, { isCellSelectable } from './Cell.jsx';
import { PlayerAction } from './components/PlayerAction.jsx';
import { PlayerIntel } from './components/PlayerIntel.jsx';

beforeEach(() => vi.clearAllMocks());
```

Add:

```js
test('compact setup intel shows every player progress without repeating the board instruction', () => {
    const tree = PlayerIntel({
        gameState: {
            players: [
                { id: 'A', name: 'Atlas', color: '#2563eb' },
                { id: 'B', name: 'Rook', color: '#dc2626' },
            ],
            playerConfigCount: { A: 2, B: 1 },
        },
        playerId: 'A',
        isSetupPhase: true,
        initialRoomData: { hostId: 'A' },
        compact: true,
    });

    const text = textContent(tree);
    expect(text).toContain('Atlas');
    expect(text).toContain('Rook');
    expect(text).toContain('2/2');
    expect(text).toContain('1/2');
    expect(text).not.toContain('请点击字母格');
});

test('compact play intel keeps redacted targets hidden and coordinates unchanged', () => {
    const tree = PlayerIntel({
        gameState: {
            turnIndex: 1,
            players: [
                { id: 'A', name: 'Atlas', color: '#2563eb', startName: 'F', currentPos: { r: 2, c: 4 }, targetName: '???' },
                { id: 'B', name: 'Rook', color: '#dc2626', startName: 'C', currentPos: { r: 6, c: 7 }, targetName: 'A' },
            ],
        },
        playerId: 'A',
        isSetupPhase: false,
        initialRoomData: { hostId: 'A' },
        compact: true,
    });

    const text = textContent(tree);
    expect(text).toContain('[2,4]');
    expect(text).toContain('[6,7]');
    expect(text).toContain('???');
});
```

- [ ] **Step 2: Run the compact-intel tests and verify RED**

```powershell
npx.cmd vitest run games/treasure-hunt/frontend/ui.test.js --reporter=verbose
```

Expected: FAIL because `compact` has no special rendering and setup repeats the instruction instead of per-player progress.

- [ ] **Step 3: Add the compact `PlayerIntel` branch**

Before the existing full layout branches, calculate the viewer's configured player exactly as the current component does:

```js
const viewerIndex = gameState.players.findIndex(player => player.id === playerId);
const configuredPlayerIndex = viewerIndex === -1
    ? -1
    : (viewerIndex + 1) % gameState.players.length;
```

When `compact` is true, render one section and one grid:

```jsx
<section className="th-player-intel" aria-label="玩家信息">
    <div className={cn(
        'th-intel-list grid gap-2',
        gameState.players.length === 3 ? 'grid-cols-3' : 'grid-cols-2',
    )}>
        {gameState.players.map((player, index) => {
            const count = gameState.playerConfigCount?.[player.id] ?? 0;
            const isCurrent = gameState.turnIndex === index;
            const canSeeTarget = index === configuredPlayerIndex || Boolean(gameState.winner);
            const currentPosition = player.currentPos
                ? `[${player.currentPos.r},${player.currentPos.c}]`
                : '?';
            const targetName = canSeeTarget ? player.targetName : '???';
            return (
                <article
                    key={player.id}
                    data-current-turn={isCurrent || undefined}
                    className="min-w-0 rounded-xl border border-[#d7c9b4] bg-white/70 p-2"
                >
                    <div className="flex min-w-0 items-center gap-1.5">
                        <span
                            className="h-3 w-3 shrink-0 rounded-full"
                            style={{ backgroundColor: player.color }}
                        />
                        <strong className="truncate text-sm text-neutral-800">{player.name}</strong>
                    </div>
                    {isSetupPhase ? (
                        <span className="mt-1 block text-xs text-neutral-600">配置 {count}/2</span>
                    ) : (
                        <div className="mt-1 grid gap-0.5 text-xs text-neutral-600">
                            <span>当前位置：{currentPosition}</span>
                            <span>出发点：{player.startName || '?'}</span>
                            <span>藏宝点：{targetName || '???'}</span>
                        </div>
                    )}
                </article>
            );
        })}
    </div>
</section>
```

Use `[${player.currentPos.r},${player.currentPos.c}]` verbatim. Never convert coordinates to `D4` or another notation. Show `???` unless `canSeeTarget` is true, even though the server view is already redacted. Use a static border for `data-current-turn`; do not add pulse.

Replace the full desktop setup instruction with the same per-player `count/2` progress list so it no longer duplicates `PlayerAction`. Simplify the full play layout only where the same computed values can be reused. Do not rewrite copy unrelated to the approved hierarchy.

- [ ] **Step 4: Opt Treasure Hunt into the board-first shell**

In `Board.jsx`, keep the existing `intelSlot` and add:

```jsx
theme="treasure-hunt"
compactIntelSlot={
    <PlayerIntel
        gameState={gameState}
        playerId={playerId}
        isSetupPhase={isSetupPhase}
        initialRoomData={initialRoomData}
        compact
    />
}
```

Do not change socket handlers or action payloads. In `GridBoard.jsx`, add only the `th-board` class to the existing outer board wrapper; preserve `gameState.board.map`, every `r` and `c`, and all 121 rendered positions.

- [ ] **Step 5: Add compact-intel layout styling and verify GREEN**

In the scoped Treasure Hunt section of `chromeTheme.css`, add:

```css
[data-chrome="treasure-hunt"] .th-player-intel {
    width: 100%;
    border: 1px solid rgb(215 201 180 / 0.8);
    border-radius: 16px;
    background: rgb(255 255 255 / 0.55);
    padding: 0.5rem;
}

[data-chrome="treasure-hunt"] .th-intel-list > [data-current-turn="true"] {
    border-color: #8f6b43;
    box-shadow: inset 3px 0 0 #8f6b43;
}

@media (min-width: 768px) and (max-width: 1279px) and (orientation: landscape),
       (max-width: 1279px) and (max-height: 600px) and (orientation: landscape) {
    [data-chrome="treasure-hunt"] .th-intel-list {
        grid-template-columns: minmax(0, 1fr);
    }
}
```

Keep critical player name, current-turn state, and current coordinates readable at 320px. Do not add nested card shadows.

Run:

```powershell
npx.cmd vitest run games/treasure-hunt/frontend/ui.test.js --reporter=verbose
npm.cmd run lint --workspace platform/web
```

Expected: compact-intel tests PASS and lint has zero warnings.

- [ ] **Step 6: Commit compact intel and integration**

```powershell
git -c safe.directory=D:/OnlineGames/.worktrees/treasure-hunt-uiux add games/treasure-hunt/frontend/Board.jsx games/treasure-hunt/frontend/components/PlayerIntel.jsx games/treasure-hunt/frontend/components/GridBoard.jsx games/treasure-hunt/frontend/ui.test.js platform/web/src/components/game/chromeTheme.css
git -c safe.directory=D:/OnlineGames/.worktrees/treasure-hunt-uiux commit -m "feat(treasure-hunt): keep player intel visible on small screens"
```

---

### Task 3: Stable Actions and Accessible Cell Feedback

**Files:**
- Modify: `games/treasure-hunt/frontend/ui.test.js`
- Modify: `games/treasure-hunt/frontend/Cell.jsx`
- Modify: `games/treasure-hunt/frontend/components/PlayerAction.jsx`
- Modify: `games/treasure-hunt/frontend/Board.jsx`
- Modify: `games/treasure-hunt/frontend/theme.js`

**Interfaces:**
- Produces: `isCellSelectable({ r, c, value, gameState, isSetupPhase, isMyTurn, isGameOver }): boolean`.
- Produces: `PlayerAction` callback `onCancelInGameAction(): void`.
- Preserves: `CLIENT_EVENTS.GAME_ACTION`, `CONFIRM_SETUP_SELECTION`, phase action types, and `{ r, c }` payloads.

- [ ] **Step 1: Add failing eligibility and semantic-cell tests**

Append to `ui.test.js`:

```js
test('MOVE enables only unblocked cells in the current eight-cell neighborhood', () => {
    const gameState = {
        phase: 'MOVE',
        turnIndex: 0,
        players: [{ id: 'A', currentPos: { r: 5, c: 5 } }],
    };
    const props = { gameState, isSetupPhase: false, isMyTurn: true, isGameOver: false };

    expect(isCellSelectable({ ...props, r: 4, c: 4, value: '' })).toBe(true);
    expect(isCellSelectable({ ...props, r: 4, c: 5, value: 'X' })).toBe(false);
    expect(isCellSelectable({ ...props, r: 3, c: 5, value: '' })).toBe(false);
});

test('PLACE_X enables only empty cells without an occupant', () => {
    const gameState = {
        phase: 'PLACE_X',
        turnIndex: 0,
        players: [
            { id: 'A', currentPos: { r: 5, c: 5 } },
            { id: 'B', currentPos: { r: 4, c: 4 } },
        ],
    };
    const props = { gameState, isSetupPhase: false, isMyTurn: true, isGameOver: false };

    expect(isCellSelectable({ ...props, r: 3, c: 3, value: '' })).toBe(true);
    expect(isCellSelectable({ ...props, r: 4, c: 4, value: '' })).toBe(false);
    expect(isCellSelectable({ ...props, r: 3, c: 4, value: 'A' })).toBe(false);
});

test('an interactive board cell is a button and emits its unchanged coordinates', () => {
    const onClick = vi.fn();
    const tree = Cell({
        r: 4,
        c: 4,
        value: '',
        gameState: { phase: 'PLACE_X', turnIndex: 0, players: [{ id: 'A', currentPos: { r: 5, c: 5 } }] },
        isSetupPhase: false,
        isMyTurn: true,
        isGameOver: false,
        onClick,
    });

    expect(tree.type).toBe('button');
    expect(tree.props.disabled).toBe(false);
    tree.props.onClick();
    expect(onClick).toHaveBeenCalledWith(4, 4);
});
```

- [ ] **Step 2: Run the focused tests and verify RED**

```powershell
npx.cmd vitest run games/treasure-hunt/frontend/ui.test.js --reporter=verbose
```

Expected: FAIL because the exported eligibility function and semantic cell button do not exist.

- [ ] **Step 3: Implement exact frontend eligibility in `Cell.jsx`**

Export this focused helper from the existing component file:

```js
export function isCellSelectable({ r, c, value, gameState, isSetupPhase, isMyTurn, isGameOver }) {
    if (isGameOver || r === 0 || c === 0 || r === 10 || c === 10) return false;
    if (isSetupPhase) return value.length === 1 && value !== 'X' && value !== 'x' && value !== '';
    if (!isMyTurn) return false;

    const occupied = gameState.players.some(
        player => player.currentPos?.r === r && player.currentPos?.c === c,
    );
    if (gameState.phase === 'PLACE_X') return value === '' && !occupied;
    if (gameState.phase !== 'MOVE') return false;

    const current = gameState.players[gameState.turnIndex]?.currentPos;
    if (!current || value === 'X' || value === 'x') return false;
    const dr = Math.abs(r - current.r);
    const dc = Math.abs(c - current.c);
    return dr <= 1 && dc <= 1 && (dr !== 0 || dc !== 0);
}
```

This mirrors frontend-visible rules only. It does not copy the backend pathfinder. A `PLACE_X` move that triggers the existing dead-path penalty remains an allowed server action.

Keep label cells as their current `div` elements. Render playable cells as `<button type="button">`, set `disabled={!interactive}`, call `onClick(r, c)` only when enabled, and use the unchanged `[r,c]` notation in `aria-label`. Add visible `focus-visible` styles. Remove the occupant `animate-ping` child and use a static center highlight.

- [ ] **Step 4: Add failing stable-action tests**

Mock `@services/socket` in `ui.test.js`, then add:

```js
test('selected play action shows unchanged coordinates and supports cancel', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    const tree = PlayerAction({
        gameState: { phase: 'MOVE', players: [{ id: 'A', name: 'Atlas' }] },
        playerId: 'A',
        isSetupPhase: false,
        isMyTurn: true,
        currentPlayer: { id: 'A', name: 'Atlas' },
        inGameSelection: { r: 4, c: 4 },
        onConfirmInGameAction: onConfirm,
        onCancelInGameAction: onCancel,
    });

    expect(textContent(tree)).toContain('[4,4]');
    findAll(tree, node => node.type === 'button' && node.props.children === '取消')[0]
        .props.onClick();
    expect(onCancel).toHaveBeenCalledOnce();
});

test('setup confirmation keeps the existing event and empty payload', () => {
    const tree = PlayerAction({
        gameState: {
            phase: 'SETUP_POSITIONS',
            players: [{ id: 'A', name: 'Atlas' }, { id: 'B', name: 'Rook' }],
            playerConfigCount: { A: 0 },
            setupTempSelection: { A: { r: 1, c: 1 } },
        },
        playerId: 'A',
        isSetupPhase: true,
    });

    findAll(tree, node => node.type === 'button')[0].props.onClick();
    expect(socket.emit).toHaveBeenCalledWith(
        CLIENT_EVENTS.GAME_ACTION,
        { type: 'CONFIRM_SETUP_SELECTION', payload: {} },
    );
});

test('winner state removes actions and allows compact intel to reveal existing targets', () => {
    expect(PlayerAction({ gameState: { winner: 'Atlas' } })).toBeNull();

    const tree = PlayerIntel({
        gameState: {
            winner: 'Atlas',
            turnIndex: 0,
            players: [
                { id: 'A', name: 'Atlas', color: '#2563eb', currentPos: { r: 1, c: 1 }, targetName: 'H' },
                { id: 'B', name: 'Rook', color: '#dc2626', currentPos: { r: 9, c: 9 }, targetName: 'A' },
            ],
        },
        playerId: 'A',
        isSetupPhase: false,
        compact: true,
    });

    expect(textContent(tree)).toContain('H');
    expect(textContent(tree)).toContain('A');
});
```

- [ ] **Step 5: Run the action tests and verify RED**

Run the Step 2 command.

Expected: eligibility tests now PASS; stable-action test FAILS because cancel and selected coordinate are absent.

- [ ] **Step 6: Make the action region stable and wire cancel**

Add `onCancelInGameAction` to `PlayerAction`. Keep one wrapper mounted with `aria-live="polite"`, a stable `min-height`, current task text, and a reserved control row. For play selection, display `[${r},${c}]`, Cancel, and the existing Confirm action. Keep setup confirmation's current socket emit exactly unchanged.

Remove `animate-pulse`, `animate-bounce`, heavy colored glow shadows, and large mobile-only bottom padding. Use one-line CTA labels, visible focus rings, and `active:scale-[0.98]` only under reduced-motion-safe CSS.

In `Board.jsx`, pass:

```jsx
onCancelInGameAction={() => setInGameSelection(null)}
```

Do not change `handleCellClick` or `handleConfirmInGameAction` payload construction.

- [ ] **Step 7: Distinguish board states without changing values**

In `theme.js`:

- keep `THEME.perm` mapped only from uppercase `X` and give it a solid stone treatment;
- keep `THEME.obst` mapped only from lowercase `x` and give it a dashed or inset barricade treatment;
- replace the current `hover:-translate-y-1` and `hover:shadow-xl` with restrained border and inset feedback;
- keep treasure, cell, and board colors within the existing palette.

Do not change `value === 'X'` or `value === 'x'` branches in `Cell.jsx`.

- [ ] **Step 8: Run focused tests and frontend lint, then commit**

```powershell
npx.cmd vitest run games/treasure-hunt/frontend/ui.test.js platform/web/src/components/game/GameLayout.test.js platform/web/src/components/game/GameTopNav.test.js --reporter=verbose
npm.cmd run lint --workspace platform/web
git -c safe.directory=D:/OnlineGames/.worktrees/treasure-hunt-uiux add games/treasure-hunt/frontend/Board.jsx games/treasure-hunt/frontend/Cell.jsx games/treasure-hunt/frontend/components/PlayerAction.jsx games/treasure-hunt/frontend/theme.js games/treasure-hunt/frontend/ui.test.js
git -c safe.directory=D:/OnlineGames/.worktrees/treasure-hunt-uiux commit -m "feat(treasure-hunt): improve board action feedback"
```

Expected: all focused tests PASS and lint exits with zero warnings.

---

### Task 4: Browser Matrix and Final Frontend Verification

**Files:**
- Review: every file changed after design commit `bc01e3c`
- Verify only: `games/treasure-hunt/backend/*`, `shared/events.js`, and shared contracts remain unchanged

**Interfaces:**
- Consumes: completed Tasks 1-3 and the same real-room browser scenario used during design audit.
- Produces: viewport evidence, automated verification output, and a frontend-only final diff.

- [ ] **Step 1: Start the isolated worktree and create real two-player and three-player rooms**

```powershell
npm.cmd run dev
```

Use `localhost` and `127.0.0.1` tabs for separate cookies. Exercise setup, own turn, waiting, selected but unconfirmed, host overflow, Chat, and Rules. Create a three-player room for compact-intel density, and continue the two-player room through normal actions until a winner is reached for the game-over view. Do not add a backend fixture or dev-only game-state mutation.

- [ ] **Step 2: Verify the required viewport matrix with Playwright MCP**

Check these exact CSS viewport sizes:

```text
320x568, 390x844, 430x932,
667x375, 844x390,
768x1024, 820x1180,
1024x768, 1180x820,
1366x768, 1440x900
```

At every size inspect element boxes and confirm:

- document width does not exceed viewport width;
- basic Player Intel is present below 1280px without opening a drawer;
- 1024px and 1180px do not render two 370px sidebars;
- tablet board width is not the previous 236px failure;
- Top Nav is one line and no taller than 80px;
- compact host actions remain reachable through the overflow menu;
- Chat and Rules open without covering confirmation controls;
- short landscape uses left intel, center board, and right action;
- portrait keeps the board large and permits intentional vertical scroll;
- 2-player and 3-player compact intel show every name and current position;
- keyboard Tab reaches enabled board cells and Enter activates the unchanged coordinate.

- [ ] **Step 3: Add a regression before any browser-driven correction**

If browser verification finds a code defect, add the smallest failing assertion to one of the three new frontend test files, run it RED, apply the smallest CSS or component correction, then run it GREEN. Do not perform an untested layout rewrite.

Commit only if a correction was needed:

```powershell
git -c safe.directory=D:/OnlineGames/.worktrees/treasure-hunt-uiux add games/treasure-hunt/frontend platform/web/src/components/game
git -c safe.directory=D:/OnlineGames/.worktrees/treasure-hunt-uiux commit -m "fix(treasure-hunt): correct responsive viewport regression"
```

- [ ] **Step 4: Run all automated frontend checks**

```powershell
npx.cmd vitest run games/treasure-hunt/frontend/ui.test.js platform/web/src/components/game/GameLayout.test.js platform/web/src/components/game/GameTopNav.test.js games/frontend-parse.test.mjs --reporter=verbose
npm.cmd run lint --workspace platform/web
npm.cmd run build
```

Expected: all focused tests PASS, frontend lint exits with zero warnings, and Vite production build exits 0.

- [ ] **Step 5: Run the full repository suite and classify the known baseline**

```powershell
npm.cmd test
```

Expected: no Treasure Hunt or frontend regression. The worktree baseline previously had one unrelated timeout in `platform/server/src/start.test.mjs` while 943 tests passed. If that single timeout recurs, rerun only that file once:

```powershell
npx.cmd vitest run platform/server/src/start.test.mjs --reporter=verbose
```

Report the exact result. Do not describe the full suite as passing if the timeout remains.

- [ ] **Step 6: Enforce the frontend-only scope and inspect the final diff**

```powershell
$changed = git -c safe.directory=D:/OnlineGames/.worktrees/treasure-hunt-uiux diff --name-only bc01e3c..HEAD
$forbidden = $changed | Select-String '^(games/treasure-hunt/backend/|shared/)'
if ($forbidden) { $forbidden; exit 1 }
git -c safe.directory=D:/OnlineGames/.worktrees/treasure-hunt-uiux diff --check bc01e3c..HEAD
git -c safe.directory=D:/OnlineGames/.worktrees/treasure-hunt-uiux status --short
```

Expected: the forbidden-path check prints nothing, `diff --check` prints nothing, and status contains no uncommitted implementation files.

- [ ] **Step 7: Run completion review**

Invoke `superpowers:verification-before-completion`, then `superpowers:requesting-code-review`. Review the final behavior against the approved spec and report viewport evidence, test results, the known baseline status, and confirmation that coordinates and backend files are unchanged.
