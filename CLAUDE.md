# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

```bash
# Install dependencies (NPM Workspaces - runs install for all workspaces)
npm install

# Start both frontend (Vite on :5173) and backend (Express + Socket.io on :3000) in dev mode
npm run dev

# Run development with LAN access (frontend --host, backend binds to 0.0.0.0)
npm run dev:lan

# Build frontend for production and run server from dist
npm run start:lan

# Run all tests once (vitest)
npm test

# Watch mode for tests (useful for TDD)
npm run test:watch

# Lint frontend code (ESLint)
npm run lint --workspace platform/web
```

### Test Gate（测试门禁）

两层门禁，自动拦截失败的代码进入仓库：

- **本地 pre-push hook**（`.githooks/pre-push`）：`git push` 前自动跑 `npm test`，
  失败则中止 push。根 `package.json` 的 `"prepare"` 脚本在 `npm install` 时执行
  `git config core.hooksPath .githooks` 自动启用。紧急绕过：`git push --no-verify`。
- **CI**（`.github/workflows/test.yml`）：每次 push / PR 在 GitHub 上跑 `npm test` +
  前端 lint。本地 hook 可被绕过，CI 是不可绕过的最后一道闸（配合分支保护规则
  Require status checks 可阻止失败的 PR 合并）。

ESLint 是零容忍基线：`npm run lint --workspace platform/web` 必须 0 错误 0 警告。

## Project Architecture

### Plug-and-Play Framework

This is a **monorepo monolith** with two distinct layers:

- **Platform Layer** (`platform/`): Core WebSocket server, room management, lobby UI, game routing. Game-agnostic.
- **Game Modules** (`games/`): Each game is self-contained (backend engine + frontend UI). Added without touching platform code.

Games register once in `shared/game-registry.js` and are **lazily loaded** on both frontend (React) and backend (Node.js).

### Directory Structure

```
OnlineGames/
├── games/                           # Game modules (self-contained)
│   ├── treasure-hunt/
│   ├── battle-line/
│   ├── marrakech/
│   └── catan/
├── shared/                          # Frontend + backend shared constants
│   ├── game-registry.js             # Central game registration
│   ├── constants.js, events.js
│   └── validators.js, types.js
├── platform/
│   ├── server/
│   │   ├── src/
│   │   │   ├── index.js             # Express + Socket.io entrypoint (thin: setup + start/stop)
│   │   │   ├── core/                # RoomManager, GameDispatcher
│   │   │   ├── handlers/            # Socket event handlers: context.js (sessions/timers/
│   │   │   │                        #   broadcast helpers + safeOn/onWithSession wrappers),
│   │   │   │                        #   roomHandlers, gameHandlers, devHandlers
│   │   │   ├── middlewares/
│   │   │   └── utils/               # logger
│   │   └── package.json
│   └── web/
│       ├── src/
│       │   ├── pages/               # GameMenu, Room, etc
│       │   ├── core/                # services (socket client)
│       │   └── hooks/
│       ├── vite.config.js           # Path aliases (@shared, @games, etc)
│       └── package.json
└── package.json                     # NPM Workspaces root
```

## How Games Work

### Game Module Structure

Each game at `games/[game-id]/` must provide:

```
games/[game-id]/
├── gameSpec.json              # Metadata (id, name, icon, min/maxPlayers, etc)
├── shared/
│   ├── constants.js           # Game-specific events & constants (UPPER_SNAKE_CASE)
│   └── rules.js               # Rules export (optional but recommended)
├── backend/
│   └── engine.js              # Default export: class instance with initializeGame(players), processAction(gameState, socketId, action)
└── frontend/
    ├── index.js               # Default export: React component
    ├── Board.jsx              # Actual game UI
    └── devScenarios.js        # (optional) Dev scenarios + bot presets — see DEV_SCENARIOS.md
```

### Game Registration (shared/game-registry.js)

Games are registered with backend engine path (ESM import) and frontend component (dynamic import):

```javascript
{
    ...gameSpec,
    enabled: true,
    backend: { enginePath: '../games/[id]/backend/engine.js' },
    frontend: { componentPath: () => import('../games/[id]/frontend/index.js') },
    variants: MY_GAME_VARIANTS,   // optional — see "Game Variant Settings" below
}
```

### Game Variant Settings (declarative schema)

A game may expose host-configurable rule variants by declaring a `variants` array on
its registry entry (e.g. `games/catan/shared/variants.js` → `CATAN_VARIANTS`). Each entry
is `{ key, type: 'boolean'|'enum', default, options?, label, hint, description }`. This one
table is the single source of truth across three layers — **add a variant = one entry**:

- **`RoomManager.updateSettings`** validates the namespaced sub-bag (`newSettings[gameType]`)
  generically against the schema (boolean must be boolean, enum must match an option value;
  any illegal value rejects the whole update) and deep-merges it into `room.settings[gameType]`.
  The platform stays game-agnostic — no per-game code.
- **`Room.jsx`** auto-renders one `SettingRow` per entry (enum → `<select>`, boolean →
  开启/关闭), each with a `?` `HelpHint` popover showing `description`.
- **Engine `initializeGame`** seeds defaults with `{ ...defaultVariants(), ...settings.catan }`
  and stores the resolved bag in `gameState.settings` (sent to clients, so frontend rule
  helpers like `shared/robberRules.js` can read it).

### Backend Game Engine Contract

Every engine **must** export a default instance with:

- `initializeGame(players)` → `{ gameState: {...} }`
- `processAction(gameState, playerId, action)` → `{ success: true }` or `{ error: "reason" }`

The engine is stateless; it mutates the `gameState` object passed to `processAction` and returns success/error. **`playerId` is the stable per-user UUID (survives reconnects), not a Socket.io socket ID.** The dispatcher passes `playerId` from `socket.handshake.auth.playerId`.

### Frontend Component Contract

The game component (default export of `frontend/index.js`) is mounted by `platform/web/src/pages/Game.jsx` and receives **these props** — no live `gameState`, no `sendAction`, no `currentPlayerId`:

- `gameDef` — Registry entry for this game (id, gamePlay, rules, etc.)
- `initialRoomData` — Snapshot of room state at game start (host, player list, settings)
- `initialGameState` — Initial `gameState` from `engine.initializeGame()`
- `onBackToLobby()` — Navigate back to the lobby
- `onBackToRoom()` — Navigate back to the room page

The game component is responsible for wiring its own socket subscriptions:

```jsx
import { useParams } from 'react-router-dom';
import { socket } from '@services/socket';
import { useIdentity } from '@hooks/useIdentity';
import { useGameState } from '@hooks/useGameState';

export default function MyGameBoard({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
    const { roomId } = useParams();
    const currentPlayerId = useIdentity();

    // useGameState subscribes to GAME_STATE_UPDATED / GAME_STARTED / GAME_ERROR
    // / NEW_CHAT_MESSAGE / FORCE_BACK_TO_ROOM and gives you the LIVE gameState.
    const { gameState, errorMsg, chatLog, chatContainerRef, sendChat } = useGameState({
        roomId, gameId: gameDef.id, initialGameState, onBackToLobby, onBackToRoom,
    });

    // Actions: flat { type, payload } emitted on the shared socket.
    const sendAction = (type, payload = {}) => {
        socket.emit('GAME_ACTION', { type, payload });
    };

    // ... render based on gameState, dispatch via sendAction ...
}
```

`useGameState` and `useIdentity` live in `platform/web/src/hooks/`. The `@services/socket` and `@hooks/*` aliases are configured in `platform/web/vite.config.js`. See `games/marrakech/frontend/Board.jsx` for a canonical example, optionally wrapped in `GameLayout` for the standard 3-column chrome (intel rail / board / action panel + chat hub + back button).

## Critical Architecture Decisions

### Per-Player State Filtering (C1-C6 Fix)

**Hidden information must be redacted before sending to clients.** The server runs `GameDispatcher.getStateForPlayer(gameState, viewerPlayerId)` before broadcasting, stripping opponent hands, deck contents, secret targets, etc.

Failure to filter = information leak. Every game state sent over WebSocket is already filtered; backend engines should assume they work with the full state and not worry about filtering.

### Name Sanitization & Collision Loop

Player names are:
1. Stripped of control characters (0x00–0x1F, 0x7F)
2. Trimmed and truncated to 15 chars
3. Collision-checked with `findUniqueName()` (appends `(2)`, `(3)`, … up to 999)

Used in `createRoom`, `joinRoom`, `renamePlayer`. Do not bypass this.

### Socket Event Listeners Must Use Named References

Cleanup must call `socket.off(event, namedFunction)` with the same handler reference. Calling `socket.off(event)` with no handler **kills all listeners** for that event across all components (critical bug in PR #4).

### Session Lifecycle (Refresh / Auto-Reconnect / Duplicate-Tab)

**`playerSessions` is keyed by `playerId` (stable), not `socket.id` (ephemeral).** In `platform/server/src/index.js`, the map is `playerId → { gameType, roomId, socketId }`. Every action handler resolves the session via `playerSessions.get(playerId)`. The stored `socketId` exists only for the stale-socket guard — never use it as a lookup key.

**Common current-socket guard in `onWithSession`.** The shared binder requires `session.socketId === socket.id` before every session-bound event reaches its handler. `disconnect` and `LEAVE_ROOM` both use this binder, preserving the removal guard so a late event from a superseded socket cannot clobber a live session. Any new session-bound event, especially one that removes a session, must register through `onWithSession`.

**Client re-emits `REJOIN_ROOM` on every (re)connect.** `platform/web/src/core/services/socket.js` registers a `socket.on('connect', ...)` listener that re-emits REJOIN_ROOM using `lastRoomContext`. Mount-time emit alone misses the Socket.io auto-reconnect path. Any new page that holds an active session must call `setLastRoomContext({ roomId, gameId })` after a successful initial join/rejoin acknowledgement and `clearLastRoomContext()` on unmount.

**Transactional room switching.** JOIN/REJOIN must join and validate the destination before leaving old Socket.IO rooms. A failed destination must preserve both RoomManager membership and the current transport subscription.

**Initial socket ownership.** RoomProvider installs global room listeners before calling `socket.connect()`. Initial join/rejoin UI operations use `SOCKET_ACK_TIMEOUT_MS`; automatic reconnect continues using `REJOIN_FAILED`.

**Duplicate-tab takeover (`SESSION_TAKEOVER`).** `notifyTakeover(playerId, socket)` in `handlers/context.js` emits `SESSION_TAKEOVER` to a superseded socket *only if that socket is still connected* (refresh path: old socket already gone → no-op). It's called from all three session-write sites: both branches of `JOIN_OR_CREATE_ROOM` and the `REJOIN_ROOM` success branch, immediately before `playerSessions.set`. On the client, the TAKEOVER listener sets `isInactiveTab = true`, which gates the `connect` listener so the inactive tab cannot ping-pong the session back. `InactiveTabOverlay` is mounted once in `App`, inside `RoomProvider` and above `Routes`, so every current and new route is covered without route-local mounting.

### Vite Path Aliases

The frontend `vite.config.js` aliases games and shared code:
- `@shared` → `../../shared` (constants, validators, registry)
- `@games` → `../../games` (game components)
- `react`, `react-dom`, `lucide-react` → Resolved from `platform/web/node_modules` so games don't need their own `node_modules`

Games are never bundled; they're imported on-demand and must use these aliases or relative imports.

## Testing

- **Backend tests**: `vitest` in `platform/server/src/index.integration.test.mjs`
- **Synthetic registry pattern**: Mock games registered in tests without ESM/CJS interop issues
- Use `npm test` (once) or `npm run test:watch` (watch mode)

## Logging

`platform/server/src/utils/logger.js` emits structured JSON to stdout. Pass one
safe object as the first argument, with no message string:

```js
logger.info({
    event: 'game.action',
    result: 'success',
    gameType,
    roomId,
    playerId,
    socketId: socket.id,
    actionType,
    durationMs,
});
```

Never log a payload, room, state, chat, headers, cookies, names, or credentials.
Use `LOG_LEVEL=debug` only as temporary incident configuration, then restore
`LOG_LEVEL=info`.

## Key Codebase Patterns

- **Socket 事件名必须用常量**: `shared/events.js` 是事件名的唯一权威表
  （`CLIENT_EVENTS` / `SERVER_EVENTS`）。所有 src 代码的 `socket.emit/on` 必须引用常量
  （如 `socket.emit(CLIENT_EVENTS.GAME_ACTION, ...)`），禁止字符串字面量。
  **测试文件是唯一例外**：测试刻意用原始字符串（`emit('GAME_ACTION', ...)`），作为线上
  契约的"另一端"兜底捕捉常量表自身的 typo。Socket.io 保留事件（`connect`/`disconnect`）
  保持字面量。
- **游戏目录命名约定**: 新游戏的 gameSpec `id` 必须与 `games/<目录名>` 完全一致
  （小写 kebab-case，如 `seven-wonders`）。`treasure_hunt`/`battle_line` 是约定确立前的
  历史豁免，豁免表禁止增长 —— 由 `shared/game-registry.test.mjs` 强制执行。
- **Immutable room updates**: `RoomManager.updateSettings()` whitelists fields and validates ranges
- **Game mode validation**: Server enforces that mode is in `gameSpec.gamePlay.gameModes`
- **ESM everywhere**: Entire codebase uses ESM (`import`/`export`). `platform/server/package.json` has `"type": "module"`. The CJS bootstrap `platform/server/src/start.cjs` exists only to register a `MODULE_NOT_FOUND` hint before the ESM imports load (ESM imports are hoisted, so an in-file `process.on` would register too late).
- **Room status flow**: `'lobby'` (players joining) → `'playing'` (game active) → `'closed'`
- **Spectators**: Join as `seated: false`, can call `TAKE_SEAT` if seat available; `START_GAME` requires all seats filled
- **Engine readiness**: Every enabled registry entry must load before the HTTP server listens. START_GAME initializes state before changing room status.
- **Seat indexes**: RoomManager accepts only integer seat indexes in the configured range.
- **Dev Scenarios**: A dev-only (`import.meta.env.DEV`) system. Each game optionally ships `games/[id]/frontend/devScenarios.js` (`scenarios` + bot `presets`), auto-discovered by `platform/web/src/lib/dev/devRegistry.js` and listed in the Lobby's `DevPanel`. One scenario feeds three modes via `/dev/:gameId/:scenarioId?mode=view|animate|live`: **view**/**animate** replay the real engine in-browser with a seeded RNG (no server; states fed to the component via `devChannel.injectInbound`; `window.__dev` stepper for agents), **live** spawns scripted bots and seeds a real room via `DEV_SEED_STATE`. An anti-drift test replays every scenario through the real engine. See `DEV_SCENARIOS.md` for full details.
- **Seedable-RNG invariant (battle-line + catan + marrakech)**: these engines accept an optional final `{ rng = Math.random }` arg on `initializeGame`/`processAction` and route all shuffles/dice/draws through it (`shared/rng.js#createRng`). Dev-scenario `replay` determinism depends on this — any *new* randomness added to those engines MUST use the injected `rng`, never `Math.random` directly. The default (no-rng) path is unchanged, so server/tests are unaffected. (treasure-hunt has no randomness.)
- **Catan engine is modular**: `games/catan/backend/engine.js` is a thin shell (init / dispatch / redaction / timer hooks); phase logic lives in sibling modules `engineHelpers.js`, `setupPhase.js`, `turnLoop.js`, `buildDev.js`, `trading.js`, `fogGold.js`, `turnTimer.js`.
- **Mid-game leave = mark offline**: `RoomManager.leaveRoom` does NOT remove a seated player while `room.status === 'playing'` — it marks them offline (gameState still references their playerId; removal would soft-lock the game). Spectators are removed normally.
- **Per-game chrome theming & in-game light/dark toggle**: The reused game chrome (`GameTopNav` / `GameHub` / `ChatPanel` / `RulesPanel`) is themed per-game via a `data-chrome="<name>"` attribute on the game's shell root — `platform/web/src/components/game/chromeTheme.css` scopes dark overrides under `[data-chrome="…"]`; **no attribute = the platform's native light look** (so other games are unaffected). A game opts into an **in-game theme toggle** by setting `"supportsTheme": true` in its `gameSpec.json`: `GameTopNav` then renders the shared `<ThemeToggle>` (global `ThemeContext` — light/dark, persisted to localStorage), gated so non-theme games never show it. The game self-themes by reading `useTheme()` and (a) **dropping `data-chrome` in light mode** so the shared chrome reverts to native light, (b) flipping its own surface palette via a `data-nt-theme`-style attribute driving CSS variables. Canonical example: No Thanks (`games/no-thanks/frontend/Board.jsx`, palette vars in its scoped `<style>`). Cards/chips/icons stay literal across themes (objects on the table). Inline chat/rules glyphs (incl. a value-keyable `{{card:N}}`) live in the shared `InlineGlyph.jsx` registry.
- **房间快照持久化（重启不丢局）**: `core/RoomPersistence.js` 把整个 `rooms` Map
  （含 gameState）防抖快照到 `platform/server/data/rooms.snapshot.json`（gitignored，
  原子写：tmp+rename）。触发点是 `handlers/context.js` 的 `emitPerPlayer`（所有状态变更
  的广播咽喉点）；不广播的路径（建房回调、房间销毁）手动调 `notifyRoomsMutated()` ——
  **新增这类路径时必须记得调它**。启动时 `start()` 恢复快照：全员标记 offline
  （等客户端 REJOIN_ROOM 激活），playing 房间重新武装回合计时器（过期 deadline 会立即
  触发一次超时自动操作，属预期）。快照是内存的镜像而非历史日志 —— 房间销毁/被 24h
  sweep 后自然从快照消失。`playerSessions` 不持久化（REJOIN_ROOM 重建）。测试环境
  （NODE_ENV=test）默认禁用，用 `ROOM_SNAPSHOT_PATH` 显式指向临时文件可启用（空串=禁用）。
  引擎 gameState 结构发生不兼容变化时，把 `RoomPersistence.js` 的 `SNAPSHOT_VERSION` +1。

## Common Workflows

### Add a New Game

1. Create `games/my-game/` with the structure above — **目录名必须与 gameSpec `id`
   完全一致**（小写 kebab-case；`shared/game-registry.test.mjs` 会拦截不一致的命名）
2. Implement `backend/engine.js` (class with `initializeGame`, `processAction`)
3. Implement `frontend/index.js` (React component)
4. Add to `shared/game-registry.js` with `enabled: true`
5. Restart dev server

### Fix a State Leak (Hidden Info)

If opponent's hidden data appears on their screen:
1. Check if `gameState` filtering is happening in `GameDispatcher.getStateForPlayer()`
2. Add the field to the redaction logic before broadcast
3. Write a test in `index.integration.test.mjs` to prevent regression

### Add Dev Scenarios to a Game

Create `games/[game-id]/frontend/devScenarios.js` exporting `scenarios` (and `presets` for live bots). Use `seed.replay` (action script, drift-proof, animatable) where the state is legally reachable; `seed.state` (literal factory) for contrived boards. Reference players by **seat index** (the platform maps index→real id per mode). Add the game to `platform/web/src/lib/dev/devScenarios.drift.test.mjs`. See `DEV_SCENARIOS.md` for the full contract, the `/dev/...` URLs, the `window.__dev` stepper, and the seedable-RNG requirement.

### Debug Socket Events

Event handlers live in `platform/server/src/handlers/` (roomHandlers / gameHandlers / devHandlers; shared sessions, turn timers and broadcast helpers in `handlers/context.js`). Every handler registers via `safeOn` (try/catch backstop — malformed payloads can't crash the process) or `onWithSession` (resolves the playerId-keyed session first). Common events:
- `CONNECTION` / `DISCONNECT` — Session lifecycle
- `CREATE_ROOM`, `JOIN_ROOM` — Room formation
- `GAME_ACTION` — In-game moves
- `ROOM_UPDATED` — Broadcast to all players in room

## Running Dev in a Git Worktree (Port Isolation)

多个 worktree 同时跑 `npm run dev` 会端口冲突（后端默认 3000，前端 Vite 默认 5173）。
用 `.env.local`（gitignored）给每个 worktree 分配独立端口。

### 两处需要端口配置

| 进程 | 环境变量 | 默认值 | 配置文件 |
|------|---------|--------|---------|
| Express/Socket.io 后端 | `PORT` | 3000 | `platform/server/.env.local` |
| Vite proxy target | `VITE_API_PORT` | 3000 | `platform/web/.env.local` |

后端已在 `index.js:84` 读取 `process.env.PORT`，直接支持。Vite proxy 需要一次性代码改动：

**`platform/web/vite.config.js`（改一行）：**
```js
// Before:
target: 'http://localhost:3000',
// After:
target: `http://localhost:${process.env.VITE_API_PORT || 3000}`,
```

Vite 会自动加载 `.env.local`。后端用 nodemon，需要在 `platform/server/package.json` 的 dev script 加 `--env-file`：
```json
"dev": "nodemon --env-file .env.local src/start.cjs"
```
注意：`.env.local` 不存在时 nodemon 会报错，所以该文件必须存在（哪怕是空文件）。主 worktree 留空即可，端口保持 3000 默认。

### 每个新 Worktree 的初始化步骤

**在新 worktree 开始工作前执行一次：**

1. 确认 `vite.config.js` proxy target 已改为读 `VITE_API_PORT`（如未改则改之）
2. 确认 `platform/server/package.json` dev script 已加 `--env-file .env.local`（如未改则改之）
3. 选一个未被占用的端口（如 3001、3002……避开主 worktree 的 3000）
4. 创建 `platform/server/.env.local`：
   ```
   PORT=3001
   ```
5. 创建 `platform/web/.env.local`：
   ```
   VITE_API_PORT=3001
   ```

两个文件均已在 `.gitignore` 覆盖范围内（`*.local` 模式）。
步骤 1-2 是 tracked 文件的改动，只需做一次后合入主分支，后续 worktree 不必重复。

## Known Issues & Workarounds

- **Vite proxy for Socket.io**: Configured in `vite.config.js`; dev server proxies `/socket.io` to `localhost:3000`
- **Games can't have their own node_modules**: Path aliases in Vite force shared React/DOM from `platform/web/node_modules`
- **Synthetic registry pattern in tests**: Tests inject a `TEST_REGISTRY` directly onto `roomManager.gameRegistry` rather than relying on the real `shared/game-registry.js` import — keeps test setup explicit and independent of game-list churn.

## Frontend Change Workflow (MANDATORY)

**When making any frontend change** (component edits, style updates, new UI features, animation changes) — invoke the `frontend-change-workflow` skill BEFORE writing any code. No exceptions, even for "small" changes.

```
Skill: frontend-change-workflow
```

The skill enforces three steps in order:
1. `npm test` — run first, confirm backend is green
2. Update `devScenarios.js` — cover the changed state in the affected game
3. Plan browser verification — state which scenario + mode, then **ask the user** before running Playwright

## Testing / Verification section.\n\n## Verification Before Claiming Done
Do not claim a UI/animation feature is complete until it has been visually verified. If browser/debug-panel verification is unavailable, explicitly state the feature is unverified and list exactly what the user should manually check.

**Use Playwright MCP for visual/UI verification.** The `playwright` MCP server is configured in `.mcp.json` (project scope; uses the installed Chrome). It is the project's go-to for confirming rendered UI — drive the browser to a route or a Dev Preview scenario, screenshot it, and inspect the DOM before claiming a UI change works. Prefer this over punting to manual checks. Most live-app tests need the dev server running (`npm run dev`); pure Dev Preview scenarios need only the frontend. Tools appear as `browser_*` after a Claude Code restart + approving the project server.

## Tooling / Environment section.\n\n## Windows Shell Edits
Never use PowerShell sed-style stream commands to edit source files (corrupts UTF-8). Always use the Edit tool for file modifications.

## Communication Style（向用户解释的要求）

**解释任何变动 / 概念 / 设计决策时，必须附带具体例子，且例子是"补充"而非"替代"** ——
先给常规的文字解释（是什么、为什么、影响什么），再用例子把抽象的解释落地。只给例子不给
解释、或只给解释不给例子，都不合格。

例（解释"事件名改用常量"时）：
- ✅ 正确：先解释 "所有 socket 事件名集中到 shared/events.js，typo 从静默失效变成
  立即报错"，再补例子 "比如以前写 `socket.emit('GAME_ACTOIN', ...)` 拼错了只会没反应，
  现在写 `CLIENT_EVENTS.GAME_ACTOIN` 会直接抛 undefined 错误"。
- ❌ 不合格：只丢一段 before/after 代码不解释为什么；或只讲原理不给一个具体场景。

## Maintaining CLAUDE.md

This file is **not automatically updated**. When should you refresh it?

**Update when:**
- **Architecture changes** — New layers, renamed directories, or reorganized modules
- **Development commands change** — Added, removed, or modified npm scripts
- **Workflow patterns change** — How games are registered, how state flows, how tests are structured
- **New critical decisions** — Safety practices, validation rules, redaction requirements
- **You resolve a bug involving misconception** — If a future Claude instance gets confused about something you had to clarify, add it here

**Don't update for:**
- Bug fixes that don't change the architecture
- New games added (these follow the existing pattern)
- Minor refactoring that doesn't affect workflows

**Good signs it's stale:**
- A future Claude asks the same question twice
- Documented commands fail or have changed
- The "Game Module Structure" no longer matches reality

**Keep it in sync with:** `ADD_NEW_GAME.md`, `DEV_SCENARIOS.md` (if those change, CLAUDE.md likely needs updating too)
