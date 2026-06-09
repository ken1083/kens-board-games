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
│   │   │   ├── index.js             # Express + Socket.io entrypoint
│   │   │   ├── core/                # RoomManager, GameDispatcher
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

**Stale-socket guard in `disconnect` and `LEAVE_ROOM`.** Both handlers compare `session.socketId !== socket.id` and skip if they don't match. A late `disconnect` from a superseded socket (refresh race, duplicate-tab takeover) must never clobber a live session. Any new handler that *removes* a session must apply the same guard.

**Client re-emits `REJOIN_ROOM` on every (re)connect.** `platform/web/src/core/services/socket.js` registers a `socket.on('connect', ...)` listener that re-emits REJOIN_ROOM using `lastRoomContext`. Mount-time emit alone misses the Socket.io auto-reconnect path. Any new page that holds an active session must call `setLastRoomContext({ roomId, gameId })` on mount and `clearLastRoomContext()` on unmount.

**Duplicate-tab takeover (`SESSION_TAKEOVER`).** `notifyTakeover(playerId, socket)` in `index.js` emits `SESSION_TAKEOVER` to a superseded socket *only if that socket is still connected* (refresh path: old socket already gone → no-op). It's called from all three session-write sites: both branches of `JOIN_OR_CREATE_ROOM` and the `REJOIN_ROOM` success branch, immediately before `playerSessions.set`. On the client, the TAKEOVER listener sets `isInactiveTab = true`, which gates the `connect` listener so the inactive tab cannot ping-pong the session back. `InactiveTabOverlay` is mounted on Room and Game pages and rendered when `useTabActive()` returns false. New session-bearing pages must mount the overlay too.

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

`platform/server/src/utils/logger.js` emits timestamped logs with UTC offset:

```
[2026-05-18 14:30:42 UTC+8] [INFO] message
```

Use `logger.info()`, `logger.warn()`, `logger.error()`, `logger.debug()`.

## Key Codebase Patterns

- **Immutable room updates**: `RoomManager.updateSettings()` whitelists fields and validates ranges
- **Game mode validation**: Server enforces that mode is in `gameSpec.gamePlay.gameModes`
- **ESM everywhere**: Entire codebase uses ESM (`import`/`export`). `platform/server/package.json` has `"type": "module"`. The CJS bootstrap `platform/server/src/start.cjs` exists only to register a `MODULE_NOT_FOUND` hint before the ESM imports load (ESM imports are hoisted, so an in-file `process.on` would register too late).
- **Room status flow**: `'lobby'` (players joining) → `'playing'` (game active) → `'closed'`
- **Spectators**: Join as `seated: false`, can call `TAKE_SEAT` if seat available; `START_GAME` requires all seats filled
- **Dev Scenarios**: A dev-only (`import.meta.env.DEV`) system. Each game optionally ships `games/[id]/frontend/devScenarios.js` (`scenarios` + bot `presets`), auto-discovered by `platform/web/src/lib/dev/devRegistry.js` and listed in the Lobby's `DevPanel`. One scenario feeds three modes via `/dev/:gameId/:scenarioId?mode=view|animate|live`: **view**/**animate** replay the real engine in-browser with a seeded RNG (no server; states fed to the component via `devChannel.injectInbound`; `window.__dev` stepper for agents), **live** spawns scripted bots and seeds a real room via `DEV_SEED_STATE`. An anti-drift test replays every scenario through the real engine. See `DEV_SCENARIOS.md` for full details.
- **Seedable-RNG invariant (battle-line + catan)**: these engines accept an optional final `{ rng = Math.random }` arg on `initializeGame`/`processAction` and route all shuffles/dice/draws through it (`shared/rng.js#createRng`). Dev-scenario `replay` determinism depends on this — any *new* randomness added to those engines MUST use the injected `rng`, never `Math.random` directly. The default (no-rng) path is unchanged, so server/tests are unaffected.

## Common Workflows

### Add a New Game

1. Create `games/my-game/` with the structure above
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

Check `platform/server/src/index.js` for event handlers. Common events:
- `CONNECTION` / `DISCONNECT` — Session lifecycle
- `CREATE_ROOM`, `JOIN_ROOM` — Room formation
- `GAME_ACTION` — In-game moves
- `ROOM_UPDATED` — Broadcast to all players in room

## Known Issues & Workarounds

- **Vite proxy for Socket.io**: Configured in `vite.config.js`; dev server proxies `/socket.io` to `localhost:3000`
- **Games can't have their own node_modules**: Path aliases in Vite force shared React/DOM from `platform/web/node_modules`
- **Synthetic registry pattern in tests**: Tests inject a `TEST_REGISTRY` directly onto `roomManager.gameRegistry` rather than relying on the real `shared/game-registry.js` import — keeps test setup explicit and independent of game-list churn.

## Testing / Verification section.\n\n## Verification Before Claiming Done
Do not claim a UI/animation feature is complete until it has been visually verified. If browser/debug-panel verification is unavailable, explicitly state the feature is unverified and list exactly what the user should manually check.

**Use Playwright MCP for visual/UI verification.** The `playwright` MCP server is configured in `.mcp.json` (project scope; uses the installed Chrome). It is the project's go-to for confirming rendered UI — drive the browser to a route or a Dev Preview scenario, screenshot it, and inspect the DOM before claiming a UI change works. Prefer this over punting to manual checks. Most live-app tests need the dev server running (`npm run dev`); pure Dev Preview scenarios need only the frontend. Tools appear as `browser_*` after a Claude Code restart + approving the project server.

## Tooling / Environment section.\n\n## Windows Shell Edits
Never use PowerShell sed-style stream commands to edit source files (corrupts UTF-8). Always use the Edit tool for file modifications.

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
