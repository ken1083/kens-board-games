# Audit Log

This file tracks fixed issues (with the PR that closed each) and remaining work, organized by severity. Issue labels (C1, H4, M2, etc.) are local conventions from the 2026-05 code review.

---

# ✅ Recently Fixed

---

# Critical Priority

1. **Timer not same for catan** - The timer should be same for all player, but I played a 3 player game with 2 minutes timer. The timer for player A setup phase t, Player A and player B see the t start from 2 minutes, but player C see t start from 3:30. Also, t of player A and player B has a few seconds different.

2. The map in the game may overflow in y, make the map itself zoomable.

---

# 🟠 High Priority — Remaining

1. **No authentication — `playerId` is client-controlled** — `useIdentity.js` generates a UUID in `localStorage` and sends it as `socket.handshake.auth.playerId`. The server trusts it (`platform/server/src/index.js`). Because `playerId` is observable in `ROOM_UPDATED` payloads, anyone in the same room can copy a peer's ID, reconnect under it, and impersonate them — including the host (with `RESTART_GAME` / `END_GAME` powers). Acceptable for trusted-friend LAN play; not acceptable for any internet exposure. **Fix:** server-issued session token per join, kept server-side, validated on every event.

2. **CORS wide-open + no rate limiting** — `origin: '*'` in the Socket.io config + no chat throttle + no `GAME_ACTION` rate limit means a trivially abusable surface if the server is internet-facing. For LAN only this is fine. Before any public exposure: tighten CORS to known origins, add token-bucket throttle per socket for chat and game actions.

3. **Balanced map for catan** - currently, catan token distribution is random (only make sure 6 and 8 do not side-to-side when setting is on), may lead to unbalanced resource distribution (a vertex with 8+9+5 while another with 2+12+3). A new variant will score the vertex and make sure the map is balanced.

4. **CATAN: 从 settlement 到 city 的虚影重叠问题** - road/city/settlement will show a 虚影 when player try to build it, but city 是从 settlement upgrade 而来的，which means its 虚影会重叠 with settlement 导致看不清。

5. **Robber validation for catan** - In friendly robber mode, robber cannot place on a tile that next to a player with <=2 VP. Does the validation counts the player VP card?

---

# 🟡 Medium Priority — Remaining

1. **Flag claiming timing** — In Battle Line, a player can currently only claim a flag at the end of their turn (after placing and drawing). Consider allowing claim at any time during the turn, especially during tactical card play.

2. **Room password option** — 让房主在创建房间的时候选择是否需要密码加入房间。If yes, set password before creation; other players prompted on join. 

3. **No `express.json()` body-size limit** — Non-issue today (no REST endpoints accept bodies) but worth setting before adding any REST API.

---

# 🔵 Low Priority — Remaining

1. **Mobile/responsive design** — Frontend was originally desktop-only. Partial progress: theme toggle and lobby/menu/room layouts updated for different screen sizes in the room/lobby refactor (PR before #4). Still needs full mobile-first audit for actual game boards. *(Original "Low 1".)*

2. **Persistence layer** — Server is fully in-memory. A restart drops all rooms including active games. For "friends only" usage this is acceptable; for any "session must survive a restart" guarantee, add Redis or a flat-file snapshot of `RoomManager.rooms`.

3. **Horizontal scaling not possible** — Single-process. With in-memory state and no shared Socket.io adapter (Redis pub/sub), you can't run multiple server instances. Only matters at much higher concurrency than realistic for the stated use case.

4. **No Dockerfile / CI / health endpoint / `.env.example`** — Deployment is ad-hoc. Hardcoded port 3000. Only `PORT` env var is honored. Add a `GET /healthz` endpoint and a sample env file at least.

5. **No XSS sanitization for chat text (defensive)** — React escapes on render so this is not a live bug, but the server should strip control characters / null bytes from chat `text` defensively (player names already are — see Fixed #5). Apply the same `sanitizeName`-style strip to `CHAT_MESSAGE` payloads.
