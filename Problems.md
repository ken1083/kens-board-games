# Audit Log

This file tracks fixed issues (with the PR that closed each) and remaining work, organized by severity. Issue labels (C1, H4, M2, etc.) are local conventions from the 2026-05 code review.

---

# ✅ Recently Fixed

## PR #4 — Room/Lobby Hardening

1. **GameMenu Rules of Hooks violation** — Hooks were called after an early `return` and `navigate('/')` ran during render in `platform/web/src/pages/GameMenu.jsx`. Refactored: all hooks moved above the conditional, redirect moved into `useEffect`.

2. **Auto-create room toast** — When a user types a room code that doesn't exist, the server auto-creates it but the client never told the user. `JOIN_OR_CREATE_ROOM` callback now returns `isNew: true` and GameMenu shows: *"房间 XXXX 不存在，已为你创建一个新房间"*.

3. **[C2-of-PR#4] Settings whitelist validation** — `RoomManager.updateSettings` used to do `{...newSettings}` merge, letting a malicious client inject arbitrary fields or out-of-range values. Now strictly whitelists `maxPlayers` (range check against `gameSpec.gamePlay.[min,max]Players`) and `mode` (must be in `gameSpec.gamePlay.gameModes`). All-or-nothing: any invalid field rejects the entire update.

4. **[C5-of-PR#4] `RoomContext.socket.off` removed ALL listeners** — Cleanup used `socket.off('ROOM_UPDATED')` with no handler reference, killing every component's listener for that event (including `Room.jsx`'s). Switched to named function references with scoped `socket.off(event, handler)`.

5. **[H1-of-PR#4] Player name sanitize + collision loop** — `RoomManager` only did `name.substring(0, 15)`. Empty/whitespace/control-char names slipped through. Added `sanitizeName()` (strip 0x00-0x1F + 0x7F, trim, truncate to 15 chars) + `findUniqueName()` (loop suffixes `(2), (3), …` up to 999 cap). Wired through `createRoom`, `joinRoom`, `renamePlayer`.

6. **Spectator can join the game** — Previously a spectator-host couldn't join their own game; whole spectator UX was broken. Introduced explicit `seated`/`seatIndex` per player, `TAKE_SEAT` / `LEAVE_SEAT` events, `START_GAME` requires all seats filled. Joining defaults to spectator. *(Original "Critical 1".)*

7. **71-test RoomManager suite + vitest infrastructure** — Synthetic registry pattern to test validation paths without ESM/CJS interop pain. `npm test` + `npm run test:watch` scripts.

## PR #5 — Logger / Opponent Effect / Sweeper

8. **Timestamped logger with UTC offset + per-level dispatch** — `platform/server/src/utils/logger.js` now emits `[2026-05-17 19:30:42 UTC+8] [INFO] message` (local time with UTC-offset suffix; UTC+5:30 for half-hour zones). Per-level dispatch: `info`→`console.log`, `warn`→`console.warn` (yellow), `error`→`console.error` (red), `debug`→`console.log` (dev-only). Lazy `consoleFor()` lookup so `vi.spyOn` works in tests. All `console.*` call sites in `index.js`, `RoomManager.js`, `GameDispatcher.js` migrated. Treasure-hunt engine (ESM) uses an inline `formatTimestamp()` helper for its one call site. 7 logger tests. *(Closes "Add timestamp for console logs".)*

9. **Battle Line REDEPLOY/TRAITOR visual highlight leak** — When the turn player picked a REDEPLOY/TRAITOR target, two visual props (`isDestination`, `isSelectedSource`) in `Battlefield.jsx` lit up the OPPONENT's matching-index cards/lanes on the opponent's screen. Click handlers were already safe; visual-only. Gated both props on `isMyTurn`. *(Closes "Card effect for opponent player bug".)*

10. **[H5-of-PR#5] Room sweeper — abandoned rooms now expire** — Each player record gained `offlineSince: number | null` (set by `markPlayerOffline`, cleared by `rejoinRoom` / existing-player `joinRoom` path). New `RoomManager.sweepInactiveRooms(maxOfflineMs, now?)` destroys any room where every player has `online === false` AND the *most-recent* disconnect (newest, not oldest) is older than the threshold. Runs as `setInterval` in `start()` — defaults to 24h threshold / 1h cadence, env-overridable via `ROOM_OFFLINE_TIMEOUT_MS` / `ROOM_SWEEP_INTERVAL_MS`. `index.js` now exports `start()` / `stop()` lifecycle so tests can boot/teardown cleanly. 11 new tests.

## PR #6 — Per-Player State Redaction

11. **[C1] Battle Line hand & deck redaction** — Engine `getStateForPlayer(state, viewerPlayerId)` replaces opponents' hand cards and both decks' (troop, tactics) contents with `{hidden: true}` placeholders (lengths preserved). Before: DevTools → WS frames leaked opponent's hand contents and full deck order.

12. **[C5] Marrakech `rugInventory` redaction** — Engine maintains a public per-color counter `rugCountsRemaining` (sum invariant: equals `rugInventory.length`, kept in sync on init and every PLACE_RUG). `getStateForPlayer` strips `rugInventory` from every player record on the wire (own AND others'). Frontend `PlayerIntel.jsx` reads counts from `rugCountsRemaining` instead of filtering the array. Closes a cheat surface (opponent's next colors were visible in DevTools) and aligns with the "you don't know your future rugs" design intent.

13. **[C6] Treasure Hunt target / setup-preview redaction** — `getStateForPlayer`: each player's `targetPos`/`targetName` visible ONLY to the configurer (viewer at index `(i - 1 + N) % N`), NEVER to the target player themselves (that's the whole game). `setupTempSelection` filtered to viewer's own key only. Once `winner` is set, all targets become public for the final reveal. Spectators see no targets.

14. **Server-side redaction wiring** — `GameDispatcher.getStateForPlayer` delegates to the engine's method if present (backward compatible). New `viewRoomForPlayer` + `emitPerPlayer` helpers in `index.js`. Every emission site that carries `gameState` or room data converted to per-player redacted emit: `ACTIVE_ROOMS_INFO`, `ROOM_UPDATED`, `GAME_STARTED`, `GAME_STATE_UPDATED`. Chat (`NEW_CHAT_MESSAGE`) stays as plain composite-room broadcast (no private state).

15. **[H4] GAME_ACTION crash resilience** — Wrapped `gameDispatcher.processGameAction` in try/catch so a malformed payload (or engine bug) returns a `GAME_ERROR` event to the offending client instead of crashing the process or killing the socket. Logger records the underlying exception.

16. **[C2/C3-of-redaction-audit] `leaveRoom` arity bug + composite-key emit** — In `JOIN_OR_CREATE_ROOM`'s "one game per room" enforcement: (C2) `leaveRoom(sameTypeRoom.id, playerId)` was 2-arg; signature is `(gameType, roomId, playerId)`. The enforcement silently no-op'd. (C3) `io.to(sameTypeRoom.id).emit(...)` used bare room ID; sockets joined under `${gameType}:${roomId}`. Both fixed via the new `emitPerPlayer` helper.

## PR #7 — H2 + H5

17. **[H2] Battle Line `canPlayerPlay` validates Guile targets** — Previously `canPlayerPlay` returned true for any Guile in hand without checking target availability. A player holding only an orphan REDEPLOY/DESERTER/TRAITOR would deadlock: UI said "you can act" but `handlePlayGuile` rejected all attempts. New `canPlayGuileCard()` helper validates: SCOUT always playable; REDEPLOY needs ≥1 own card on unclaimed flag; DESERTER needs ≥1 opponent card; TRAITOR needs ≥1 opponent TROOP (not morale). 3 negative + 2 positive + 1 SCOUT test.

18. **[H5] `JOIN_OR_CREATE_ROOM` validates gameType against registry** — A client could create rooms with arbitrary gameType strings. Downstream code either fell back to defaults silently (createRoom → `maxPlayers=2`) or crashed (START_GAME → null engine). After redaction layer landed, unknown gameType also bypassed redaction (security hole). Now: validate non-empty string AND present in `gameRegistry` at the top of the handler — before any side effects. 4 integration tests.

## 2026-05-18 — M3 / M4 + dev-experience

19. **[M3] Rename `socketId` → `playerId` in Battle Line engine** — All 80 references in `games/battle-line/backend/engine.js` renamed. The dispatcher passes `playerId` (stable UUID, survives reconnect); the engine's parameter name now reflects reality. Removes a recurring reader trap that could lead future fixes to assume the identifier refreshes per connection. Pure rename — zero behavior change, all 170 tests still pass.

20. **[M4] `tryAutoClaim` ties are explicit** — `engine.js:849` previously did `result > 0 ? p1 : p2`, silently awarding the flag to p2 on `result === 0`. Now: `if (result === 0) return false` before the winner ternary. Tie path is unreachable in normal play (both players sit in `completedOrder` once both formations are full), but the explicit guard turns any future regression in `compareFormations` or completedOrder tracking from a silent mis-award into a no-op. New unit test in `engine.test.js` builds two identical BATTALION formations with empty `completedOrder` and asserts the flag stays unclaimed.

21. **`MODULE_NOT_FOUND` startup hint** — After commit `52272cb` untracked `node_modules`, pulling fresh and running `npm run dev` produces an `ERR_CONNECTION_REFUSED` because the server crashes silently while Vite stays up. Added a top-of-file `process.on('uncaughtException')` in `platform/server/src/index.js` that catches `MODULE_NOT_FOUND`, prints `❌ Missing server dependency: ...` plus a `Run 'npm install'` hint, then exits cleanly.

22. **Add `socket.io-client` to server devDependencies** — The integration test (`platform/server/src/index.integration.test.mjs`) imports `socket.io-client`, but the package was only declared in `platform/web/package.json`. Node's `node_modules` walk from the server couldn't find it, so the whole integration suite was silently skipping every session. Added to `platform/server/package.json` devDeps; suite now runs (test count 170 → 182).

24. **[M7] Server migrated to ESM** — `platform/server/package.json` now has `"type": "module"`. All server `.js` files use `import`/`export`. `shared/game-registry.js` is loaded as a static import (no more `await import()` in `RoomManager.initialize` and `GameDispatcher.initialize`). `__dirname` is reconstructed from `import.meta.url` where needed; the self-start branch at the bottom of `index.js` switched from `require.main === module` to `import.meta.url === pathToFileURL(process.argv[1]).href`. New CJS bootstrap `platform/server/src/start.cjs` is the entry point for `npm start` / `npm run dev` / `npm run start:lan` — it registers the `MODULE_NOT_FOUND` hint *before* dynamically importing `index.js`, because ESM static imports are hoisted above any in-file top-level code (an in-file `process.on` would register too late to catch import-time failures). Engine dynamic imports now use `pathToFileURL(...)` so Windows drive letters produce valid `file:///D:/...` URLs. All 182 tests still pass.

---

# 🟠 High Priority — Remaining

1. **[H1] No authentication — `playerId` is client-controlled** — `useIdentity.js` generates a UUID in `localStorage` and sends it as `socket.handshake.auth.playerId`. The server trusts it (`platform/server/src/index.js`). Because `playerId` is observable in `ROOM_UPDATED` payloads, anyone in the same room can copy a peer's ID, reconnect under it, and impersonate them — including the host (with `RESTART_GAME` / `END_GAME` powers). Acceptable for trusted-friend LAN play; not acceptable for any internet exposure. **Fix:** server-issued session token per join, kept server-side, validated on every event.

2. **[H6] CORS wide-open + no rate limiting** — `origin: '*'` in the Socket.io config + no chat throttle + no `GAME_ACTION` rate limit means a trivially abusable surface if the server is internet-facing. For LAN only this is fine. Before any public exposure: tighten CORS to known origins, add token-bucket throttle per socket for chat and game actions.

---

# 🟡 Medium Priority — Remaining

1. **Flag claiming timing** — In Battle Line, a player can currently only claim a flag at the end of their turn (after placing and drawing). Consider allowing claim at any time during the turn, especially during tactical card play. *(Original "Medium 1".)*

2. **Room password option** — 让房主在创建房间的时候选择是否需要密码加入房间。If yes, set password before creation; other players prompted on join. *(Original "Medium 2".)*

3. **[M1] Stale-socket cleanup on rejoin** *(reopened — initial fix reverted 2026-05-18)*
   When the same `playerId` rebinds to a new socket (refresh, duplicate tab, mobile resume), the old socket can become orphaned. Two failure modes observed:
   - **Duplicate-tab**: old tab keeps its socket, but the player's `socketId` in the room is now the new tab's. Any action from the old tab fails the `socketToSession` lookup and returns `"❌ 未连接到房间"`. When old tab's user navigates away, only "leave + rejoin" recovers it (because Room.jsx's mount-time `REJOIN_ROOM` is the only thing that re-establishes the session — there is no `connect`-event hook re-firing it).
   - **Refresh**: old socket's disconnect runs before/around the new socket's REJOIN_ROOM. Even after `rejoinRoom` flips `online=true`, the player appears stuck offline in the UI.

   **First attempt (reverted)**: added `cleanupStaleSocket(prev, new)` that wiped the old session and `socket.disconnect(true)`d the old socket; added a `player.socketId !== socket.id` guard in the disconnect handler. Server-side integration tests passed (both timing orderings), but real-browser reproduction still showed the bug. Two reasons it didn't help and a hint at the real root cause:
   - **Socket.io client auto-reconnects** by default. When the server force-disconnected the old tab, that tab's client opened a fresh socket *with the same `playerId`* but **no React-side `REJOIN_ROOM` re-emit**, so it ended up session-less in `socketToSession` — same zombie state, slightly different shape.
   - The actual fix likely needs to live on the **client**: register a `socket.on('connect', ...)` handler that re-fires `REJOIN_ROOM` on every (re-)connection, not only on Room.jsx mount. Game pages use `useGameState.js` which also fires REJOIN_ROOM once on mount; same gap.
   - StrictMode in `main.jsx` doubles the useEffect on mount, which may also be involved in the refresh symptom (double-emit + cleanup-between window). Worth confirming with the dev tools panel before pinning blame.

   **Server-side context preserved** for the next attempt: `RoomManager.rejoinRoom` *does* correctly set `online=true` / `offlineSince=null` (`RoomManager.js:170-176`). `markPlayerOffline` (`RoomManager.js:180-190`) looks up by `playerId` not `socketId` — that's part of why a late old-socket disconnect can flip the LIVE player offline. Any future fix needs to address both halves (orphan socket can't act + late-disconnect-flips-live-player-offline) AND survive Socket.io's auto-reconnect.

4. **[M6] No `express.json()` body-size limit** — Non-issue today (no REST endpoints accept bodies) but worth setting before adding any REST API.

---

# 🔵 Low Priority — Remaining

1. **Mobile/responsive design** — Frontend was originally desktop-only. Partial progress: theme toggle and lobby/menu/room layouts updated for different screen sizes in the room/lobby refactor (PR before #4). Still needs full mobile-first audit for actual game boards. *(Original "Low 1".)*

2. **Persistence layer** — Server is fully in-memory. A restart drops all rooms including active games. For "friends only" usage this is acceptable; for any "session must survive a restart" guarantee, add Redis or a flat-file snapshot of `RoomManager.rooms`.

3. **Horizontal scaling not possible** — Single-process. With in-memory state and no shared Socket.io adapter (Redis pub/sub), you can't run multiple server instances. Only matters at much higher concurrency than realistic for the stated use case.

4. **No Dockerfile / CI / health endpoint / `.env.example`** — Deployment is ad-hoc. Hardcoded port 3000. Only `PORT` env var is honored. Add a `GET /healthz` endpoint and a sample env file at least.

5. **No XSS sanitization for chat text (defensive)** — React escapes on render so this is not a live bug, but the server should strip control characters / null bytes from chat `text` defensively (player names already are — see Fixed #5). Apply the same `sanitizeName`-style strip to `CHAT_MESSAGE` payloads.
