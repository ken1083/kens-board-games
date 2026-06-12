# Audit Log

This file tracks fixed issues (with the PR that closed each) and remaining work, organized by severity. Issue labels (C1, H4, M2, etc.) are local conventions from the 2026-05 code review.

---

# ✅ Recently Fixed

- **CATAN: 城市虚影与定居点重叠** — In city build-mode the upgrade targets ARE the player's own settlements, so the ghost `City` rendered on the exact vertex of the placed `Settlement` and the two pieces smeared together. Fixed in `InteractiveBoard.jsx`: a `cityUpgradeKeys` set hides the underlying settlement at each upgrade-target vertex while city build-mode is active, so the city ghost reads cleanly on an empty spot (already-built cities and opponents' settlements stay visible). New `city-upgrade` dev scenario covers the state.

---

# Critical Priority

1. **Timer not same for catan** - The timer should be same for all player, but I played a 3 player game with 2 minutes timer. The timer for player A setup phase t, Player A and player B see the t start from 2 minutes, but player C see t start from 3:30. Also, t of player A and player B has a few seconds different.

---

# 🟠 High Priority — Remaining

1. **No authentication — `playerId` is client-controlled** — `useIdentity.js` generates a UUID in `localStorage` and sends it as `socket.handshake.auth.playerId`. The server trusts it (`platform/server/src/index.js`). Because `playerId` is observable in `ROOM_UPDATED` payloads, anyone in the same room can copy a peer's ID, reconnect under it, and impersonate them — including the host (with `RESTART_GAME` / `END_GAME` powers). Acceptable for trusted-friend LAN play; not acceptable for any internet exposure. **Fix:** server-issued session token per join, kept server-side, validated on every event.

2. **CORS wide-open + no rate limiting** — `origin: '*'` in the Socket.io config + no chat throttle + no `GAME_ACTION` rate limit means a trivially abusable surface if the server is internet-facing. For LAN only this is fine. Before any public exposure: tighten CORS to known origins, add token-bucket throttle per socket for chat and game actions.

---

# 🟡 Medium Priority — Remaining

1. **Flag claiming timing** — In Battle Line, a player can currently only claim a flag at the end of their turn (after placing and drawing). Consider allowing claim at any time during the turn, especially during tactical card play.

2. **Room password option** — 让房主在创建房间的时候选择是否需要密码加入房间。If yes, set password before creation; other players prompted on join. 

3. **No `express.json()` body-size limit** — Non-issue today (no REST endpoints accept bodies) but worth setting before adding any REST API.

4. **"一游一房"约束对进行中的房间失效 —— 幽灵成员累积** — `evictFromSameTypeRooms`（`platform/server/src/handlers/roomHandlers.js`）靠 `RoomManager.leaveRoom` 踢人，但后者对"playing + 已入座"的玩家**只标记 offline、不移除**（`RoomManager.js:348`，刻意为之以防软锁）。所以一游一房只对 lobby 房间生效；玩家在进行中的对局里中途去开/进同类型新房，就会作为离线"幽灵"留在旧房，`findRoomsByPlayerId` 持续把它数进去（commit 65496ca 观察到的"一人 3 个 Catan 房"即此）。**后果（均非致命）：** (a) `ACTIVE_ROOMS_INFO` 列出被遗弃的房，前端 `getActiveRoomByGame` 用 `.find()` 取任意第一个（`RoomContext.jsx:53`），"继续游戏"可能跳进死局；(b) 被遗弃的 playing 房回合计时器持续空转 + 快照写放大，直到 24h `sweepInactiveRooms` 清扫；(c) 快照/内存缓慢增长。**天然限流：** START_GAME 要求满座，单人无法刷出大量 playing 房，累积量级现实中很小。不软锁（计时器兜底），不串台（session 永远跟最近一次 join）。**提议的修法（cap 设计，需 N=1）：** 每玩家每游戏限 N 个房，开第 N+1 个时清掉 oldest；oldest 是 playing 则强制移除=认输。落地前提：①房间/加入需加时间戳定义 oldest（+ `SNAPSHOT_VERSION +1`）；②N 必须=1，否则重新踩中"单 session 服务多房会串台"（见 `playerSessions` 单条结构）；③强制移除需新走 `forceRemove(forfeit)` 绕过标记-offline 铁律，并发系统聊天通知留守玩家；④仅在主动 JOIN_OR_CREATE 上做，REJOIN 绝不弃 playing 局（否则一次重连断送对局）；⑤evict 必须在 join 成功之后（同已修的 #2/#3 orphan 类 bug）；⑥观战席不应占 N。**最小缓解（已部分落地）：** 前端已把 GameMenu 的单房提醒改成"本游戏全部房间"的可展开列表，按本人 `lastJoinedAt` 最近在最上（`RoomContext.getActiveRoomsByGame` + `GameMenu.jsx`，依赖新加的 `room.createdAt`/玩家 `firstJoinedAt`/`lastJoinedAt` 时间戳）——"继续游戏"不再跳进被遗弃的死局。**后端累积本身仍未修**（cap 方案见上）。

---

# 🔵 Low Priority — Remaining

1. **Mobile/responsive design** — Frontend was originally desktop-only. Partial progress: theme toggle and lobby/menu/room layouts updated for different screen sizes in the room/lobby refactor (PR before #4). Still needs full mobile-first audit for actual game boards. *(Original "Low 1".)*

2. **Persistence layer** — Server is fully in-memory. A restart drops all rooms including active games. For "friends only" usage this is acceptable; for any "session must survive a restart" guarantee, add Redis or a flat-file snapshot of `RoomManager.rooms`.

3. **Horizontal scaling not possible** — Single-process. With in-memory state and no shared Socket.io adapter (Redis pub/sub), you can't run multiple server instances. Only matters at much higher concurrency than realistic for the stated use case.

4. **No Dockerfile / CI / health endpoint / `.env.example`** — Deployment is ad-hoc. Hardcoded port 3000. Only `PORT` env var is honored. Add a `GET /healthz` endpoint and a sample env file at least.

5. **No XSS sanitization for chat text (defensive)** — React escapes on render so this is not a live bug, but the server should strip control characters / null bytes from chat `text` defensively (player names already are — see Fixed #5). Apply the same `sanitizeName`-style strip to `CHAT_MESSAGE` payloads.
