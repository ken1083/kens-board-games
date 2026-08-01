# Codebase Security and Deployment Review

# 代码库安全与部署审查

Review date / 审查日期: 2026-07-30
Reviewed HEAD / 审查版本: `022ee8a79b32c9d428d8fa130a47920b90565d3d`

## Findings / 审查发现

### 6. [Resolved] Medium: Battle Line Scout can soft-lock a game with only one card available

**Resolution (2026-07-31):** Scout now completes after the first return when
the player's hand is empty; otherwise the second return remains required.
Regression coverage is in
[`games/battle-line/backend/engine.test.js`](games/battle-line/backend/engine.test.js).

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

### 10. [Resolved] Medium: sustained resource creation is not bounded

**Resolution (2026-08-02):** The server now caps live sockets at 500, rooms
at 50 per game, and retained members at 20 per room. The same room/member
limits apply during snapshot restore, existing identities may still reconnect
to a full room, and the historical reaction timestamp map was replaced with a
500-key fixed-window limiter. Capacity rejection is covered in
[`platform/server/src/core/RoomManager.test.mjs`](platform/server/src/core/RoomManager.test.mjs),
[`platform/server/src/core/RoomPersistence.test.mjs`](platform/server/src/core/RoomPersistence.test.mjs),
[`platform/server/src/handlers/context.test.mjs`](platform/server/src/handlers/context.test.mjs),
and [`platform/server/src/index.integration.test.mjs`](platform/server/src/index.integration.test.mjs).

The server has no maximum live socket or room count. New anonymous identities
can continuously create rooms. The sweeper only removes a room when all of its
players are offline at
[`platform/server/src/core/RoomManager.js:217`](platform/server/src/core/RoomManager.js#L217).

Example: a client can remain below the 30-connections-per-minute limit while
accumulating about 1,800 connected rooms per hour. Because those bot players
remain online, the sweeper does not reclaim their rooms.

### 10. [已解决] 中危：持续创建连接和房间没有总量上限

**解决方案（2026-08-02）：** 服务端现在限制全局存活 socket 为 500、每种游戏房间为
50、每个房间保留成员（含玩家、观战者和离线身份）为 20。快照恢复遵守相同的房间和成员
上限；满房中的已有身份仍可重连。原本无界的 reaction 时间戳 Map 已替换为最多保留
500 个身份键的固定窗口限流器。达到容量时拒绝新资源，不驱逐现有连接、房间或成员。

服务端没有设置存活 socket 或房间的最大数量。新的匿名身份可以持续创建
房间。清理器只会在房间内所有玩家都离线时删除房间，相关代码位于
[`platform/server/src/core/RoomManager.js:217`](platform/server/src/core/RoomManager.js#L217)。

例子：攻击者可以一直保持在每分钟 30 个新连接的限制以下，但每小时仍能累积
约 1,800 个在线房间。由于这些机器人玩家一直保持在线，清理器不会回收这些
房间，最终可能耗尽免费实例的内存。

---

### 11. [Resolved] Medium: Battle Line preserves obsolete formation-completion priority

**Resolution (2026-07-31):** Deserter, Traitor, and Redeploy now invalidate a
player's stale `completedOrder` entry when removing a formation card.
Regression coverage is in
[`games/battle-line/backend/engine.test.js`](games/battle-line/backend/engine.test.js).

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

### 14. [Resolved] Conditional: one snapshot failure poisons all later persistence writes

**Resolution (2026-08-01):** Each save still returns its own rejecting promise,
but the internal queue now stores a recovered tail so the next write executes.
Regression coverage is in
[`platform/server/src/core/RoomPersistence.test.mjs`](platform/server/src/core/RoomPersistence.test.mjs).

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

- `npm test`: 56 test files and 856 tests passed.
- `npm test`：56 个测试文件、856 个测试全部通过。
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

### Step 11: Complete the remaining lower-risk corrections

Repair Battle Line completion order when formations are broken, recover the
persistence write chain after failures, and require every enabled engine to
implement `getStateForPlayer`.

阵型被破坏时修正 Battle Line 的完成顺序；持久化失败后恢复写入链；并要求所有
已启用游戏引擎实现 `getStateForPlayer`。

## Future observability design: server action logging

Design a whole-server action logging policy in a separate change. It should
define structured fields and severity for room lifecycle actions, game actions,
session takeover/disconnect, capacity rejection, persistence failure/recovery,
and server start/stop, while redacting cookies, signed session tokens, hidden
game state, and other secrets.

Issue 14 continues to use the existing persistence error logs. Do not add a
success log for every snapshot write: debounced writes can be frequent, and
per-write success logging would add noise without an operational requirement.
The future logging design should decide whether recovery is represented by one
transition event (`failed` -> `healthy`) rather than one event per successful
write.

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
