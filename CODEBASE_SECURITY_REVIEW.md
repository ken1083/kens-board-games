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

### 7. Solved (formerly Medium): failed join or rejoin preserves the current room

**Status: Solved on 2026-07-31.** JOIN and REJOIN validate and join the
destination before removing other Socket.IO room subscriptions. A rejected
destination therefore preserves both RoomManager membership and the current
transport subscription. Integration tests prove failed JOIN and REJOIN still
receive chat in the original room.

Before the fix, JOIN/REJOIN left existing Socket.IO rooms before validating the
destination. A player who mistyped a room code could still receive direct state
updates but no longer receive room chat, reactions, or system messages.

### 7. 已解决（原中危）：加入或重连失败会保留当前房间

**状态：已于 2026-07-31 解决。** JOIN 和 REJOIN 会先验证并加入目标房间，再移除其他
Socket.IO 房间订阅。因此，被拒绝的目标不会改变 RoomManager 成员关系或当前传输订阅。
集成测试证明，失败的 JOIN 和 REJOIN 后仍能收到原房间的聊天消息。

修复前，JOIN/REJOIN 会在验证目标房间前离开现有 Socket.IO 房间。玩家误输房间号后
仍可能收到直接状态更新，却不再收到房间聊天、反应或系统消息。

---

### 8. Solved (formerly Medium): enabled engines must be ready before service

**Status: Solved on 2026-07-31.** `GameDispatcher.initialize()` fails startup
when any enabled engine cannot load. START_GAME initializes game state before
changing `room.status` to `playing`, so an initialization error leaves the room
in the lobby. Tests cover a missing enabled engine and a throwing initializer.

Before the fix, an engine import failure was logged while the health check
remained green, and START_GAME could mark a room `playing` before initialization
failed. For example, an engine-path typo produced an unusable deployment and a
room stuck in `playing`.

### 8. 已解决（原中危）：已启用引擎必须在服务启动前就绪

**状态：已于 2026-07-31 解决。** 任一已启用引擎无法加载时，
`GameDispatcher.initialize()` 会让启动失败。START_GAME 会先初始化游戏状态，再把
`room.status` 改为 `playing`，因此初始化错误会让房间保持在大厅。测试覆盖缺失的已启用
引擎和抛出异常的初始化器。

修复前，引擎导入失败只会被记录，健康检查仍显示正常；START_GAME 还可能在初始化失败前
把房间标为 `playing`。例如，引擎路径拼写错误会产生不可用的部署，并让房间卡在
`playing`。

---

### 9. Solved (formerly Medium): initial active-room listeners precede connect

**Status: Solved on 2026-07-31.** RoomProvider installs global room listeners
before it calls `socket.connect()`, so the first `ACTIVE_ROOMS_INFO` cannot be
missed. A unit test asserts listener registration precedes connection; browser
verification confirmed an active Battle Line resume card after a hard refresh.

Before the fix, a fast server response could arrive before RoomProvider
subscribed, leaving the lobby without a room to resume.

### 9. 已解决（原中危）：初始活动房间监听器先于连接注册

**状态：已于 2026-07-31 解决。** RoomProvider 会先安装全局房间监听器，再调用
`socket.connect()`，因此不会错过第一条 `ACTIVE_ROOMS_INFO`。单元测试断言监听器先于
连接注册；浏览器验证确认 Battle Line 活动房间硬刷新后会显示继续进入卡片。

修复前，快速的服务端响应可能在 RoomProvider 订阅前到达，使大厅不显示可继续进入的房间。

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

### 12. Solved (formerly Medium reliability): connection failures are bounded

**Status: Solved on 2026-07-31.** Socket.IO's default polling fallback is
restored. Initial join and rejoin operations use the eight-second
`SOCKET_ACK_TIMEOUT_MS` acknowledgement deadline, while automatic reconnect
continues to use `REJOIN_FAILED`. No global retry system was added. Unit tests
cover the default transports, timeout UI, and `REJOIN_FAILED`; browser failure
verification confirmed the button recovers and direct room URLs show retry and
menu controls.

Before the fix, networks blocking WebSocket upgrades could leave Join loading
forever because polling was disabled and no acknowledgement deadline existed.

### 12. 已解决（原中危可靠性问题）：连接失败现在有明确边界

**状态：已于 2026-07-31 解决。** 已恢复 Socket.IO 默认的 polling 回退。初始加入和
重连使用八秒 `SOCKET_ACK_TIMEOUT_MS` 确认期限；自动重连仍使用 `REJOIN_FAILED`。未添加
全局重试系统。单元测试覆盖默认传输、超时界面和 `REJOIN_FAILED`；浏览器失败验证确认按钮
会恢复，直接房间地址会显示重试和返回菜单控件。

修复前，阻止 WebSocket 升级的网络会让“加入房间”永久加载，因为 polling 被禁用且没有
确认期限。

---

### 13. Solved (formerly Low): only valid integer seat indexes are accepted

**Status: Solved on 2026-07-31.** RoomManager accepts only integer seat indexes
within the configured seat range. Regression tests reject fractional indexes
and `NaN` without mutating the player.

Before the fix, `0.25` and `0.5` were accepted as two seated players although
neither corresponds to a visible UI seat.

### 13. 已解决（原低危）：只接受有效的整数座位编号

**状态：已于 2026-07-31 解决。** RoomManager 只接受配置座位范围内的整数编号。回归测试
拒绝小数编号和 `NaN`，且不会修改玩家状态。

修复前，`0.25` 和 `0.5` 都会被视为已入座玩家，尽管它们不对应任何可见座位。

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

- `npm test`: 56 test files and 852 tests passed.
- `npm test`：56 个测试文件、852 个测试全部通过。
- `npm run lint --workspace platform/web`: passed with no warnings.
- 前端 lint：通过，没有警告。
- `npm run build`: production build passed.
- 生产构建：通过。
- Browser verification: active-room delivery survived a hard refresh; a second
  signed session joined and refreshed normally; blocked polling and WebSocket
  attempts produced the bounded eight-second timeout and recovery controls.
- 浏览器验证：活动房间信息可在硬刷新后送达；第二个已签名会话可正常加入和刷新；阻止
  polling 与 WebSocket 后，会出现八秒超时和恢复控件。
- `npm audit`: zero known vulnerabilities.
- 完整依赖审计：0 个已知漏洞。
- `npm audit --omit=dev`: zero known production vulnerabilities.
- 生产依赖审计：0 个已知漏洞。
- `git diff --check`: passed with no whitespace errors.
- `git diff --check`：通过，未发现空白错误。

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

### Step 5: Completed - make room switching transactional

Completed on 2026-07-31. JOIN/REJOIN joins the validated destination before
leaving other Socket.IO rooms; failed requests retain the current subscription.

已于 2026-07-31 完成。JOIN/REJOIN 会在离开其他 Socket.IO 房间前加入已验证的目标；
失败请求保留当前订阅。

### Step 6: Completed - fail startup when an enabled engine cannot load

Completed on 2026-07-31. Enabled-engine loading fails closed, and START_GAME
initializes state before changing a room to `playing`.

已于 2026-07-31 完成。已启用引擎加载采用失败即停止；START_GAME 会在把房间改为
`playing` 前初始化状态。

### Step 7: Completed - remove the initial socket-listener race

Completed on 2026-07-31. RoomProvider installs global room listeners before
calling `socket.connect()`.

已于 2026-07-31 完成。RoomProvider 会在调用 `socket.connect()` 前安装全局房间监听器。

### Step 8: Completed - restore connection fallback and timeouts

Completed on 2026-07-31. Default polling fallback is enabled and initial
join/rejoin acknowledgements time out after eight seconds with recovery UI.

已于 2026-07-31 完成。默认 polling 回退已启用，初始加入/重连确认会在八秒后超时并显示恢复界面。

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

### Step 11: Completed - complete the lower-risk corrections

Completed on 2026-07-31. Seat indexes are constrained to configured integers;
the remaining listed lower-risk corrections have their regression coverage.

已于 2026-07-31 完成。座位编号被限制为配置范围内的整数；其余列出的低风险修正均有回归覆盖。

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
