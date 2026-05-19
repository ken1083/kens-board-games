# Audit Log

This file tracks fixed issues (with the PR that closed each) and remaining work, organized by severity. Issue labels (C1, H4, M2, etc.) are local conventions from the 2026-05 code review.

---

# ✅ Recently Fixed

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

5. **Marrakech current rug color statement in play area during choosing assam direction**
---

# 🔵 Low Priority — Remaining

1. **Mobile/responsive design** — Frontend was originally desktop-only. Partial progress: theme toggle and lobby/menu/room layouts updated for different screen sizes in the room/lobby refactor (PR before #4). Still needs full mobile-first audit for actual game boards. *(Original "Low 1".)*

2. **Persistence layer** — Server is fully in-memory. A restart drops all rooms including active games. For "friends only" usage this is acceptable; for any "session must survive a restart" guarantee, add Redis or a flat-file snapshot of `RoomManager.rooms`.

3. **Horizontal scaling not possible** — Single-process. With in-memory state and no shared Socket.io adapter (Redis pub/sub), you can't run multiple server instances. Only matters at much higher concurrency than realistic for the stated use case.

4. **No Dockerfile / CI / health endpoint / `.env.example`** — Deployment is ad-hoc. Hardcoded port 3000. Only `PORT` env var is honored. Add a `GET /healthz` endpoint and a sample env file at least.

5. **No XSS sanitization for chat text (defensive)** — React escapes on render so this is not a live bug, but the server should strip control characters / null bytes from chat `text` defensively (player names already are — see Fixed #5). Apply the same `sanitizeName`-style strip to `CHAT_MESSAGE` payloads.
