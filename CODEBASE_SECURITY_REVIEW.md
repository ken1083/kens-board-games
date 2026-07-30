# Codebase Security and Deployment Review

# 代码库安全与部署审查

Review date / 审查日期: 2026-07-30
Reviewed HEAD / 审查版本: `022ee8a79b32c9d428d8fa130a47920b90565d3d`

## Findings / 审查发现

### 1. Solved (formerly High): Battle Line Scout allowed arbitrary card draw counts

**Status: Solved on 2026-07-30.** The server now requires non-negative integer
counts whose sum is `min(3, cards remaining)`, and each count may not exceed its
selected deck. Invalid requests are rejected before cards or resolution state
are changed. Scout also cannot be played when both decks are empty. Regression
tests cover excessive totals, depleted decks, the two-card late-game case, and
the zero-card deadlock.

Before the fix, Battle Line's Scout resolution only checked that the client
supplied draw counts and that their sum was not zero. It then used those
untrusted values as loop limits. See
[`games/battle-line/backend/engine.js:641`](games/battle-line/backend/engine.js#L641)
and
[`games/battle-line/backend/engine.js:652`](games/battle-line/backend/engine.js#L652).

Example: `{ troop: 999, tactics: 0 }` returned success, moved all 10 available
cards into the player's hand, and still required only two cards to be returned.
This is a direct cheating path.

### 1. 已解决（原高危）：Battle Line 的 Scout 曾可任意指定抽牌数量

**状态：已于 2026-07-30 解决。** 服务端现在要求两种抽牌数量都是非负整数，
总数必须等于 `min(3, 剩余牌数)`，而且每种数量不能超过对应牌库的实际剩余
数量。非法请求会在手牌、牌库或结算状态发生变化前被拒绝；两个牌库都为空时
也不能打出 Scout。回归测试覆盖了超大数量、指定空牌库、牌库总共只剩两张的
残局情况，以及零张牌时的结算死锁。

修复前，Battle Line 的 Scout 结算只检查客户端是否提交了抽牌数量，以及两种
牌的数量之和是否不为零。之后，服务端直接把这些不可信的数值作为循环次数
使用。相关代码位于
[`games/battle-line/backend/engine.js:641`](games/battle-line/backend/engine.js#L641)
和
[`games/battle-line/backend/engine.js:652`](games/battle-line/backend/engine.js#L652)。

例子：恶意玩家发送 `{ troop: 999, tactics: 0 }` 后，服务端返回成功，并把
牌库中剩余的 10 张牌全部放进该玩家手中，但玩家仍然只需要放回两张牌。这是
可以直接用于作弊的漏洞。

---

### 2. Solved (formerly High): Treasure Hunt accepted illegal setup and movement coordinates

**Status: Solved on 2026-07-30.** The shared bounds validator now accepts only
integer coordinates inside the playable `1..9` grid. Setup reuses the shared
letter-cell validator, and movement checks playable bounds and the shared
blocked-cell validator before changing player state. Regression tests prove
that `(0,1)` is rejected for both setup and movement without state mutation.

Setup accepts any one-character board cell at
[`games/treasure-hunt/backend/engine.js:404`](games/treasure-hunt/backend/engine.js#L404),
including numeric coordinate labels outside the playable area. Movement checks
adjacency and barriers but does not check playable bounds at
[`games/treasure-hunt/backend/engine.js:605`](games/treasure-hunt/backend/engine.js#L605).
The intended shared bounds validator exists at
[`games/treasure-hunt/shared/validator.js:17`](games/treasure-hunt/shared/validator.js#L17)
but is not used consistently.

Example: selecting `(0,1)`, whose cell value is `"1"`, succeeded as a treasure
point. Moving from `(1,1)` to `(0,1)` also succeeded, allowing a player to move
around the un-blockable coordinate-label perimeter.

### 2. 已解决（原高危）：Treasure Hunt 曾接受非法的设置与移动坐标

**状态：已于 2026-07-30 解决。** 共享边界验证器现在只接受可玩区域 `1..9`
内的整数坐标。设置阶段复用共享字母格验证器；移动阶段在改变玩家状态前检查
可玩边界并复用阻挡格验证器。回归测试证明 `(0,1)` 在设置和移动阶段都会被
拒绝，而且不会改变游戏状态。

设置阶段会接受任何只有一个字符的棋盘格，包括可玩区域以外的数字坐标标签。
相关代码位于
[`games/treasure-hunt/backend/engine.js:404`](games/treasure-hunt/backend/engine.js#L404)。
移动阶段只检查相邻关系和障碍，却没有检查坐标是否位于可玩区域内，相关代码
位于
[`games/treasure-hunt/backend/engine.js:605`](games/treasure-hunt/backend/engine.js#L605)。
项目其实已经有共享的边界验证器：
[`games/treasure-hunt/shared/validator.js:17`](games/treasure-hunt/shared/validator.js#L17)，
但目前没有被一致使用。

例子：坐标 `(0,1)` 的棋盘内容是数字 `"1"`，但它可以被成功设置为藏宝点。
玩家也可以从 `(1,1)` 成功移动到 `(0,1)`，之后便能沿着无法放置障碍的坐标
边框移动，再从靠近目标的位置重新进入正常区域。

---

### 3. Solved (formerly High): superseded Socket.IO connections remained authorized

**Status: Solved on 2026-07-31.** `onWithSession()` now requires the incoming
socket to match the session's current `socketId`, so every session-bound room
and game event rejects a superseded connection at one common authorization
point. The takeover overlay is mounted above all frontend routes. An integration
test proves that the old socket cannot rename or take a seat after takeover,
while the current socket can still rename normally.

Before the fix, session takeover only sent a notification from
[`platform/server/src/handlers/context.js:40`](platform/server/src/handlers/context.js#L40).
The shared `onWithSession()` handler did not verify
`session.socketId === socket.id` at
[`platform/server/src/handlers/context.js:195`](platform/server/src/handlers/context.js#L195).
The old socket could therefore continue sending game actions, renames, chat,
settings changes, seat changes, restart requests, and end-game requests.

Before-fix example: after socket B took over the session, socket A remained
connected and successfully renamed the player. During a live game, both tabs
could act as the same player.

### 3. 已解决（原高危）：被新连接取代的旧 Socket.IO 连接仍然拥有操作权限

**状态：已于 2026-07-31 解决。** `onWithSession()` 现在会检查传入 socket 是否
匹配会话当前的 `socketId`，因此所有基于会话的房间和游戏事件都会在同一个授权
点拒绝被取代的连接。接管遮罩现已覆盖所有前端路由。集成测试证明旧 socket 在
接管后无法改名或占座，而当前 socket 仍可正常改名。

修复前，会话接管只会在
[`platform/server/src/handlers/context.js:40`](platform/server/src/handlers/context.js#L40)
向旧连接发送通知。共享的 `onWithSession()` 处理器没有在
[`platform/server/src/handlers/context.js:195`](platform/server/src/handlers/context.js#L195)
验证 `session.socketId === socket.id`。因此，旧连接仍然可以发送游戏动作、
改名、聊天、修改设置、换座、重新开始和结束游戏等请求。

修复前的例子：socket B 接管会话后，socket A 仍保持连接，并成功修改了玩家
名称。在游戏进行中，两个标签页可以同时以同一个玩家身份进行操作。

---

### 4. Solved (formerly High): join and chat rate limits are now per session

**Status: Solved on 2026-07-31.** Join and chat limiters now live in the shared
server handler context and use the signed `playerId` as their key. Concurrent
or replacement sockets therefore consume one 20-join-per-minute budget and one
10-chat-per-ten-seconds budget. Integration tests cover concurrent join
attempts, chat after takeover, and independent-player budgets.

Before the fix, the join limiter was created separately for every socket at
[`platform/server/src/handlers/roomHandlers.js:39`](platform/server/src/handlers/roomHandlers.js#L39).
Chat used the same per-socket design at
[`platform/server/src/handlers/gameHandlers.js:32`](platform/server/src/handlers/gameHandlers.js#L32).
Reconnecting or opening another socket reset both limits.

Before-fix example: three sockets using the same signed session received 60
join attempts instead of 20. Thirty concurrent sockets could send 300 chat
messages per ten seconds instead of the documented 10.

### 4. 已解决（原高危）：加入和聊天限流现已按会话生效

**状态：已于 2026-07-31 解决。** 加入和聊天限流器现在位于共享的服务端
context 中，并以签名的 `playerId` 为键。并发或替换 socket 因此共享每分钟
20 次加入和每 10 秒 10 条聊天的限额；集成测试也覆盖了独立玩家各自的限额。

修复前，加入房间的限流器会在每个 socket 注册时单独创建，相关代码位于
[`platform/server/src/handlers/roomHandlers.js:39`](platform/server/src/handlers/roomHandlers.js#L39)。
聊天限流器也采用相同设计，相关代码位于
[`platform/server/src/handlers/gameHandlers.js:32`](platform/server/src/handlers/gameHandlers.js#L32)。
重新连接或建立另一个 socket 就会得到一套新的限流计数。

修复前的例子：同一个签名会话建立三个 socket 后，可以进行 60 次加入尝试，
而不是文档中的 20 次。建立 30 个并发 socket 后，每十秒最多可以发送 300 条
聊天消息，而不是文档中的 10 条。

---

### 5. Solved (formerly High operational risk): Render now waits for CI

**Status: Solved on 2026-07-31.** `render.yaml` now uses
`autoDeployTrigger: checksPass`. Automatic deployments wait for the existing
GitHub Actions job, which runs the full tests, frontend lint, production build,
and production dependency audit. Manual operator-triggered deployments remain
an explicit administrative override.

Before the fix, [`render.yaml:9`](render.yaml#L9) used
`autoDeployTrigger: commit`, while the Render build command at
[`render.yaml:6`](render.yaml#L6) only installed dependencies and built the
frontend. Tests, lint, and audit ran separately in GitHub Actions and were not
deployment gates.

Before-fix example: a commit that built successfully but failed every server
test could still deploy before CI finished. Render supports
`autoDeployTrigger: checksPass` for this workflow.

Reference:
[Render Blueprint specification](https://render.com/docs/blueprint-spec)

### 5. 已解决（原高危运维风险）：Render 现会等待 CI

**状态：已于 2026-07-31 解决。** `render.yaml` 现在使用
`autoDeployTrigger: checksPass`。自动部署会等待现有 GitHub Actions 任务中的
完整测试、前端 lint、生产构建和生产依赖审计通过。运维人员手动触发部署仍是
明确的管理覆盖。

修复前，[`render.yaml:9`](render.yaml#L9) 使用 `autoDeployTrigger: commit`，而
[`render.yaml:6`](render.yaml#L6) 的 Render 构建命令只会安装依赖并构建
前端。测试、lint 和 audit 在 GitHub Actions 中独立运行，但不是部署的前置
条件。

修复前的例子：某个提交可以成功完成前端构建，但同时让所有服务端测试失败。
Render 仍可能在 CI 完成之前把这个提交部署到线上。Render 已经提供
`autoDeployTrigger: checksPass` 来解决这一问题。

参考资料：
[Render Blueprint specification](https://render.com/docs/blueprint-spec)

---

### 6. Medium: Battle Line Scout can soft-lock a game with only one card available

Scout is playable when at least one draw card remains at
[`games/battle-line/backend/engine.js:253`](games/battle-line/backend/engine.js#L253),
but its resolution always requires the player to return two cards. If the
player cannot supply the second card, the game remains in
`RESOLVING_GUILE / RETURNING_SECOND` and cannot advance. This is a gameplay
state-machine deadlock; it does not block the server process or other rooms.

Example: Scout is the player's only hand card and one troop card remains in the
decks. Playing Scout discards it, draws the final troop, and lets the player
return that troop once. The hand is then empty, but the engine still requires a
second return.

### 6. 中危：Battle Line 的 Scout 在仅剩一张可用牌时可能让对局软锁

[`games/battle-line/backend/engine.js:253`](games/battle-line/backend/engine.js#L253)
允许玩家在任一牌库还剩至少一张牌时使用 Scout，但结算流程始终要求玩家放回
两张牌。如果玩家无法提供第二张牌，对局会永久停留在
`RESOLVING_GUILE / RETURNING_SECOND`，无法继续。这是游戏状态机层面的死锁，
不会阻塞服务器进程或其他房间。

例子：Scout 是玩家唯一的手牌，同时两个牌库合计只剩一张部队牌。玩家打出
Scout 后，它先进入弃牌堆；玩家抽取最后一张部队牌并第一次放回该牌后，手牌
已经为空，但引擎仍要求第二次放回，因此该对局无法继续。

---

### 7. Medium: failed join or rejoin attempts detach the socket from its current room

JOIN leaves existing Socket.IO rooms at
[`platform/server/src/handlers/roomHandlers.js:75`](platform/server/src/handlers/roomHandlers.js#L75)
before validating the target room. REJOIN does the same at
[`platform/server/src/handlers/roomHandlers.js:126`](platform/server/src/handlers/roomHandlers.js#L126).
After failure, RoomManager and `playerSessions` still point to the original
room, but the socket is no longer subscribed to that Socket.IO room.

Example: a player mistypes a three-character room code and receives an error.
They continue receiving direct game-state updates but stop receiving room chat,
reactions, and system messages.

### 7. 中危：加入或重连失败会让 socket 脱离当前房间

JOIN 会在验证目标房间之前，于
[`platform/server/src/handlers/roomHandlers.js:75`](platform/server/src/handlers/roomHandlers.js#L75)
先离开现有的 Socket.IO 房间。REJOIN 在
[`platform/server/src/handlers/roomHandlers.js:126`](platform/server/src/handlers/roomHandlers.js#L126)
也有同样的问题。失败后，RoomManager 和 `playerSessions` 仍然指向原房间，
但 socket 已经不再订阅该 Socket.IO 房间。

例子：玩家把房间号误输入成三个字符后会收到错误提示。玩家仍然会收到直接
发送的游戏状态更新，但之后不会再收到房间聊天、反应和系统消息。

---

### 8. Medium: a missing or broken engine can produce a green but unusable deployment

Engine import failures are logged and ignored at
[`platform/server/src/core/GameDispatcher.js:40`](platform/server/src/core/GameDispatcher.js#L40).
The health endpoint always returns success at
[`platform/server/src/index.js:32`](platform/server/src/index.js#L32).
Starting a game also changes `room.status` to `playing` before engine
initialization at
[`platform/server/src/handlers/gameHandlers.js:59`](platform/server/src/handlers/gameHandlers.js#L59).

Example: a typo in an engine path still passes Render's health check. Starting
that game then throws an error and leaves the room permanently marked as
playing.

### 8. 中危：游戏引擎缺失或损坏时，部署仍可能显示为健康

游戏引擎导入失败时，系统只会记录日志并继续启动，相关代码位于
[`platform/server/src/core/GameDispatcher.js:40`](platform/server/src/core/GameDispatcher.js#L40)。
健康检查接口在
[`platform/server/src/index.js:32`](platform/server/src/index.js#L32)
始终返回成功。开始游戏时，系统还会在初始化引擎之前先把房间状态设置为
`playing`，相关代码位于
[`platform/server/src/handlers/gameHandlers.js:59`](platform/server/src/handlers/gameHandlers.js#L59)。

例子：游戏引擎路径拼写错误时，Render 健康检查仍然通过。玩家尝试开始该
游戏后会发生异常，同时房间会永久停留在 `playing` 状态。

---

### 9. Medium: initial active-room information has a listener race

The client calls `socket.connect()` at
[`platform/web/src/main.jsx:29`](platform/web/src/main.jsx#L29) before React
mounts `RoomProvider`. The server immediately emits `ACTIVE_ROOMS_INFO` at
[`platform/server/src/index.js:94`](platform/server/src/index.js#L94), while the
provider subscribes later at
[`platform/web/src/core/contexts/RoomContext.jsx:49`](platform/web/src/core/contexts/RoomContext.jsx#L49).

Example: after refreshing the lobby on a fast connection, the server response
can arrive before the listener exists, so the UI shows no room to resume.

### 9. 中危：初始活动房间信息存在监听器注册竞态

客户端在
[`platform/web/src/main.jsx:29`](platform/web/src/main.jsx#L29)
调用 `socket.connect()`，之后 React 才会挂载 `RoomProvider`。服务端会在
连接建立后立刻于
[`platform/server/src/index.js:94`](platform/server/src/index.js#L94)
发送 `ACTIVE_ROOMS_INFO`，但 Provider 要到
[`platform/web/src/core/contexts/RoomContext.jsx:49`](platform/web/src/core/contexts/RoomContext.jsx#L49)
才注册监听器。

例子：玩家在网络响应很快时刷新大厅，服务端的活动房间信息可能在监听器注册
之前到达。结果是界面没有显示可以继续进入的房间。

---

### 10. Medium: sustained resource creation is not bounded

The server has no maximum live socket or room count. New anonymous identities
can continuously create rooms. The sweeper only removes a room when all of its
players are offline at
[`platform/server/src/core/RoomManager.js:217`](platform/server/src/core/RoomManager.js#L217).

Example: a client can remain below the 30-connections-per-minute limit while
accumulating about 1,800 connected rooms per hour. Because those bot players
remain online, the sweeper does not reclaim their rooms.

### 10. 中危：持续创建连接和房间没有总量上限

服务端没有设置存活 socket 或房间的最大数量。新的匿名身份可以持续创建
房间。清理器只会在房间内所有玩家都离线时删除房间，相关代码位于
[`platform/server/src/core/RoomManager.js:217`](platform/server/src/core/RoomManager.js#L217)。

例子：攻击者可以一直保持在每分钟 30 个新连接的限制以下，但每小时仍能累积
约 1,800 个在线房间。由于这些机器人玩家一直保持在线，清理器不会回收这些
房间，最终可能耗尽免费实例的内存。

---

### 11. Medium: Battle Line preserves obsolete formation-completion priority

Formation completion order is stored at
[`games/battle-line/backend/engine.js:167`](games/battle-line/backend/engine.js#L167).
Deserter, Traitor, and Redeploy can remove a card from a completed formation
without removing that player from `completedOrder`.

Example: a player completes a formation first, loses one card to a tactic, and
rebuilds the formation later. An exact tie still treats that player as having
completed first, even though the original formation was broken.

### 11. 中危：Battle Line 会保留已经失效的阵型完成顺序

阵型完成顺序会记录在
[`games/battle-line/backend/engine.js:167`](games/battle-line/backend/engine.js#L167)。
Deserter、Traitor 和 Redeploy 可以从已完成的阵型中移除卡牌，但不会把该
玩家从 `completedOrder` 中删除。

例子：玩家最先完成阵型，之后因策略牌失去其中一张牌，然后在更晚的回合重新
完成阵型。双方最终完全平手时，系统仍会把该玩家当作最早完成者，即使原来的
阵型早已被破坏。

---

### 12. Medium reliability: websocket-only connections can leave the UI stuck

[`platform/web/src/core/services/socket.js:23`](platform/web/src/core/services/socket.js#L23)
disables Socket.IO's polling fallback. Join operations also have no
acknowledgement timeout or connection-error state.

Example: on a corporate or school network that blocks WebSocket upgrades, the
site loads over HTTPS but the Join button remains in a loading state
indefinitely.

### 12. 中危可靠性问题：只允许 WebSocket 可能让界面永久卡住

[`platform/web/src/core/services/socket.js:23`](platform/web/src/core/services/socket.js#L23)
禁用了 Socket.IO 默认的 polling 回退机制。加入房间操作也没有确认超时或
连接错误状态。

例子：某些公司或学校网络会阻止 WebSocket 升级。此时网页可以通过 HTTPS
正常打开，但“加入房间”按钮会一直停留在加载状态。

---

### 13. Low: fractional seat indexes are accepted

[`platform/server/src/core/RoomManager.js:389`](platform/server/src/core/RoomManager.js#L389)
checks that `seatIndex` is a number but does not require an integer.

Example: seat indexes `0.25` and `0.5` were both accepted and counted as two
seated players, even though neither value corresponds to a visible UI seat.

### 13. 低危：服务端接受小数座位编号

[`platform/server/src/core/RoomManager.js:389`](platform/server/src/core/RoomManager.js#L389)
只检查 `seatIndex` 是否为数字，没有要求它必须是整数。

例子：`0.25` 和 `0.5` 都能成功入座，并被服务端计算为两个已入座玩家，但
这两个编号都不对应界面上的真实座位。

---

### 14. Conditional: one snapshot failure poisons all later persistence writes

[`platform/server/src/core/RoomPersistence.js:125`](platform/server/src/core/RoomPersistence.js#L125)
chains writes without recovering a rejected promise. After one disk or rename
failure, later saves never execute, even if storage becomes healthy again.

This does not affect the current Render deployment because
`ROOM_SNAPSHOT_PATH` is empty and persistence is intentionally disabled.

### 14. 条件性风险：一次快照写入失败会导致之后所有持久化写入失效

[`platform/server/src/core/RoomPersistence.js:125`](platform/server/src/core/RoomPersistence.js#L125)
使用 Promise 链串行执行写入，但没有在 Promise 被拒绝后恢复链条。只要发生
一次磁盘或重命名错误，即使存储之后恢复正常，后续保存操作也不会再真正执行。

当前 Render 部署不受这个问题影响，因为 `ROOM_SNAPSHOT_PATH` 为空，持久化
功能被明确禁用。

## Hidden-State Leakage Result / 隐藏信息泄漏结论

No current opponent hidden-state leakage was confirmed across the six enabled
games.

目前没有在六个已启用游戏中确认到对手隐藏状态直接泄漏的问题。

| Game | English result | 中文结论 |
| --- | --- | --- |
| Battle Line | Opponent hands and decks are hidden. | 对手手牌和牌库内容已隐藏。 |
| Catan | Resources, development cards, fog contents, and targeted trades are filtered. | 资源、发展卡、迷雾内容和定向交易均经过过滤。 |
| High Society | Opponents' uncommitted money is hidden. | 对手尚未使用的金钱已隐藏。 |
| No Thanks | Deck, removed cards, and configured token totals are filtered. | 牌库、移除的牌和需要隐藏的筹码数量均经过过滤。 |
| Marrakech | Hidden rug order is removed from player-facing state. | 隐藏的地毯顺序不会发送给玩家。 |
| Treasure Hunt | Targets are visible only to the intended configurer until game end. | 游戏结束前，目标只对负责设置目标的玩家可见。 |

All reviewed outbound room and game state passes through a per-player view.
Session cookies are HMAC-signed, `HttpOnly`, `Secure` on Render, and restricted
by exact production origin checks. Chat and player names are rendered as React
text, so no stored-XSS path was confirmed.

所有已审查的房间和游戏状态都会经过按玩家过滤的视图。会话 Cookie 使用 HMAC
签名，并在 Render 上启用 `HttpOnly` 和 `Secure`，生产环境还会执行精确的
Origin 检查。聊天和玩家名称通过 React 文本节点渲染，因此目前没有确认到
存储型 XSS 路径。

### Future leakage hazard / 未来泄漏风险

[`platform/server/src/core/GameDispatcher.js:103`](platform/server/src/core/GameDispatcher.js#L103)
returns raw authoritative state when a game engine does not implement
`getStateForPlayer`. A future game could therefore leak hidden information by
forgetting to implement the projector.

如果游戏引擎没有实现 `getStateForPlayer`，
[`platform/server/src/core/GameDispatcher.js:103`](platform/server/src/core/GameDispatcher.js#L103)
会直接返回完整的权威状态。因此，未来新增游戏时如果忘记实现过滤函数，就
可能把隐藏信息直接发送给客户端。

## Verification / 验证结果

- `npm test`: 51 test files and 840 tests passed.
- `npm test`：51 个测试文件、840 个测试全部通过。
- `npm run lint --workspace platform/web`: passed with no warnings.
- 前端 lint：通过，没有警告。
- `npm run build`: production build passed.
- 生产构建：通过。
- Battle Line's `scout-two-cards-left` dev scenario was visually verified by
  the project owner; an additional automated browser check was intentionally
  skipped.
- Battle Line 的 `scout-two-cards-left` 开发场景已由项目负责人完成视觉验证；
  本次按要求不再重复执行自动化浏览器检查。
- `npm audit`: zero known vulnerabilities.
- 完整依赖审计：0 个已知漏洞。
- `npm audit --omit=dev`: zero known production vulnerabilities.
- 生产依赖审计：0 个已知漏洞。
- Live `/`, `/healthz`, and `/api/session` returned HTTP 200 with the expected
  security headers.
- 线上 `/`、`/healthz` 和 `/api/session` 均返回 HTTP 200，并包含预期的安全
  响应头。
- Targeted reproductions confirmed the Scout, Treasure Hunt coordinate,
  stale-socket, and fractional-seat findings.
- 定向复现已确认 Scout、Treasure Hunt 坐标、旧 socket 授权和小数座位问题。

Render's current free-tier behavior matches the deployment handoff: the
filesystem is ephemeral, and the service can spin down after 15 minutes
without inbound HTTP requests or WebSocket messages.

Render 当前免费层行为与部署交接文档一致：文件系统是临时的；如果连续
15 分钟没有收到 HTTP 请求或 WebSocket 消息，服务可能休眠。

Reference / 参考资料:
[Render free-tier documentation](https://render.com/docs/free)

## Remediation Plan / 修复计划

### Step 1: Completed - gate production deployment on CI

Completed on 2026-07-31. Change `autoDeployTrigger` from `commit` to
`checksPass`.

把 `autoDeployTrigger` 从 `commit` 改为 `checksPass`，确保测试、lint 和依赖
审计通过后才部署。

### Step 2: Completed - fix the confirmed game-integrity exploits

Completed on 2026-07-30. Scout draw counts are non-negative integers totaling
`min(3, cards remaining)` and cannot exceed either selected deck. Treasure
Hunt's shared bounds validator requires integer coordinates, and setup and
movement reuse the shared letter-cell and blocked-cell helpers.

已于 2026-07-30 完成。Scout 的两种抽牌数量必须是非负整数，总数必须等于
`min(3, 剩余牌数)`，并且不能超过对应牌库的实际数量。Treasure Hunt 的共享
边界验证器要求整数坐标，设置和移动流程会复用共享的字母格与阻挡格验证函数。

### Step 3: Completed - enforce one active socket per player

Completed on 2026-07-31. Add the stale-socket check once inside `onWithSession()` so every
session-bound event is protected. Add an integration test proving that an old
socket cannot mutate state after takeover.

在 `onWithSession()` 中统一检查旧 socket，这样所有依赖会话的事件都会受到
保护。添加集成测试，证明旧 socket 在会话被接管后无法继续修改状态。

### Step 4: Completed - make join and chat limits truly session-scoped

Completed on 2026-07-31. Move the join and chat limiters into shared server context and key them by
`playerId`. Add reconnect and concurrent-socket tests.

把加入和聊天限流器移动到共享的服务端 context，并使用 `playerId` 作为限流
键。添加重新连接和多 socket 并发测试。

### Step 5: Make room switching transactional

Validate and join the destination first. Leave previous Socket.IO rooms only
after the new join or rejoin succeeds.

先验证并成功加入目标房间，之后才离开旧的 Socket.IO 房间。加入或重连失败时
必须保持原房间订阅不变。

### Step 6: Fail startup when an enabled engine cannot load

Make `GameDispatcher.initialize()` fail closed. During game start, initialize
the new state first and only then change the room status to `playing`.

如果任何已启用游戏引擎加载失败，`GameDispatcher.initialize()` 应直接让
服务启动失败。开始游戏时，应先成功创建新游戏状态，再把房间状态改为
`playing`。

### Step 7: Remove the initial socket-listener race

Register global room listeners before calling `socket.connect()`, or move the
initial connection into `RoomProvider` after its listeners are installed.

在调用 `socket.connect()` 之前注册全局房间监听器，或者把初始连接移动到
`RoomProvider`，并确保监听器已经注册完成。

### Step 8: Restore connection fallback and timeouts

Allow Socket.IO's default polling fallback and add acknowledgement timeouts
with a visible reconnect or connection-error state.

恢复 Socket.IO 默认的 polling 回退机制，并为请求确认增加超时，同时在界面
显示重连或连接错误状态。

### Step 9: Bound active resources

Add maximum live-room and live-socket limits, plus cleanup for reaction and
session-related maps. Keep the limits configurable only if production
measurements show that fixed values are insufficient.

为在线房间和在线 socket 设置最大数量，并清理 reaction 与会话相关 Map 中的
过期记录。只有在生产数据证明固定值不足时，才需要增加额外配置。

### Step 10: Prevent the Battle Line Scout late-game soft lock

Before allowing Scout, require that the player's hand after discarding Scout
and drawing the available cards will still contain at least two cards to
return. Add a regression test for the one-card-deck, Scout-only-hand case.

在允许打出 Scout 之前，必须确保玩家弃掉 Scout 并抽取剩余牌后，手牌中仍至少
有两张牌可以放回。为“牌库仅剩一张牌且 Scout 是唯一手牌”的情况添加回归测试。

### Step 11: Complete the lower-risk corrections

Require integer seat indexes, repair Battle Line completion order when
formations are broken, recover the persistence write chain after failures, and
add a registry test requiring every enabled engine to implement
`getStateForPlayer`.

要求座位编号必须是整数；阵型被破坏时修正 Battle Line 的完成顺序；持久化
失败后恢复写入链；添加注册表测试，要求所有已启用游戏必须实现
`getStateForPlayer`。

## Accepted Deployment Constraints / 已接受的部署限制

The following are accepted release-one constraints rather than newly discovered
bugs:

以下内容属于第一版已经接受的限制，不是本次新发现的问题：

- Four-character room codes are guessable and are not treated as secrets.
- 四字符房间号可以被猜到，并且不被视为秘密。
- Rooms are intentionally lost on free-tier sleep, restart, or redeploy.
- 免费层休眠、重启或重新部署时，房间会被有意清除。
- The service uses one process and is not horizontally scalable.
- 服务只使用一个进程，目前不支持横向扩展。
- Release one intentionally has no accounts, database, room passwords,
  CAPTCHA, or analytics.
- 第一版明确不加入账号、数据库、房间密码、验证码或分析系统。
