# Codebase Security Future Work / 代码库安全后续工作

Last updated / 最后更新: 2026-10-03

## Completed: Engine.IO dependency security patch / 已完成：Engine.IO 安全补丁

The lockfile upgrades Engine.IO from 6.6.9 to 6.6.10, the first patched version for
[GHSA-2gc4-cqfq-p2gv](https://github.com/advisories/GHSA-2gc4-cqfq-p2gv)
(protocol revision mismatch denial of service). This stays within Socket.IO's
existing dependency range; application configuration and game behavior are unchanged.
For example, a malformed transport handshake is handled by the patched upstream
dependency rather than by a new application-level workaround.

锁文件将 Engine.IO 从 6.6.9 升级到该漏洞的首个修复版本 6.6.10；不更改 Socket.IO
声明、应用配置或游戏行为。验证命令：`npm ci`、`npm audit --omit=dev`、`npm test`、
`npm run lint --workspace platform/web`、`npm run build`。

## Priority 1: Measure and tune server capacity

## 优先级 1：测量并调整服务器容量

The current limits are conservative fixed safeguards, not values derived from a
production load test:

- 500 concurrent live sockets per server process.
- 50 rooms per game.
- 20 retained members per room, including players, spectators, and offline identities.

当前限制是保守的固定保护值，并非通过生产负载测试得出：

- 每个服务进程最多 500 个并发存活 socket。
- 每种游戏最多 50 个房间。
- 每个房间最多保留 20 个成员，包括玩家、观战者和离线身份。

Not performed / 尚未完成：

- Measure memory and CPU consumption per idle socket, active player, spectator,
  room, and running game.
- Run representative load tests against production-equivalent Render resources,
  including connection bursts and reconnection storms.
- Record heap usage, RSS, event-loop delay, network throughput, and rejection rates
  at increasing socket and room counts.
- Use those measurements to confirm or adjust the fixed limits. Move limits to
  deployment configuration only if different environments genuinely require
  different values.
- Do not add automatic limit tuning until fixed limits are shown to be insufficient.

- 测量每个空闲 socket、活跃玩家、观战者、房间和进行中游戏消耗的内存与 CPU。
- 使用与生产 Render 实例等价的资源执行负载测试，包括连接突发和大规模重连。
- 随 socket 与房间数量增长，记录堆内存、RSS、事件循环延迟、网络吞吐量和拒绝率。
- 根据测量结果确认或调整固定上限。只有不同部署环境确实需要不同数值时，才将
  上限移入部署配置。
- 在固定限制被证明不足前，不实现自动调节上限。

## Priority 1: Make hidden-state projection default-deny

## 优先级 1：将隐藏状态投影视为默认拒绝

[`platform/server/src/core/GameDispatcher.js`](platform/server/src/core/GameDispatcher.js)
currently returns raw authoritative state when a game engine does not implement
`getStateForPlayer`. All enabled games currently provide player-facing projection,
but a future game could leak hidden information by omitting it.

当游戏引擎没有实现 `getStateForPlayer` 时，
[`platform/server/src/core/GameDispatcher.js`](platform/server/src/core/GameDispatcher.js)
目前会返回完整权威状态。现有启用游戏都有玩家视角投影，但未来新增游戏如果遗漏该
函数，可能泄漏隐藏信息。

Future work / 后续工作：

- Reject registration or startup for an enabled engine that lacks
  `getStateForPlayer`; do not fall back to raw state.
- Add a registry-level test covering every enabled game.
- Keep all outbound room and game state routed through the per-player view.

- 已启用引擎缺少 `getStateForPlayer` 时，应拒绝注册或启动，不再回退到完整状态。
- 增加注册表级测试，覆盖每个已启用游戏。
- 所有对外房间和游戏状态继续统一经过玩家视角过滤。

## Conditional future work

## 条件性后续工作

Implement these only when production evidence or product requirements justify
them:

仅在生产数据或产品需求证明有必要时实施：

- **Capacity admission UX:** add a waitlist or queue if the 500-socket limit is
  reached frequently. Until then, automatic Socket.IO retry plus the explicit
  capacity alert is sufficient.
- **Direct-room recovery:** automatically retry an expired `/catan/AAAA` rejoin
  after capacity becomes available if manual retry becomes a recurring user
  problem.
- **Durable persistence:** use durable storage or a database if rooms must survive
  free-tier sleep, restart, or redeploy. The current deployment intentionally
  does not guarantee this.
- **Horizontal scaling:** add a shared Socket.IO adapter, shared room/session
  state, distributed locking where required, and deployment routing support only
  when one server process is measurably insufficient.
- **Room access controls:** add accounts, invitations, room passwords, or CAPTCHA
  only if public room-code discovery or automated abuse becomes a demonstrated
  problem. Four-character room codes are identifiers, not secrets.

- **容量准入体验：** 如果 500-socket 上限经常被触发，再增加等候名单或排队机制。
  在此之前，Socket.IO 自动重试和明确的容量提示已经足够。
- **直接房间恢复：** 如果手动重试成为常见问题，在容量释放后自动重试已经过期的
  `/catan/AAAA` 重连请求。
- **持久化存储：** 如果房间必须跨免费层休眠、重启或重新部署保留，再使用持久磁盘
  或数据库。当前部署有意不提供此保证。
- **横向扩展：** 只有单进程被测量证明不足时，才增加共享 Socket.IO adapter、共享
  房间/会话状态、必要的分布式锁和部署路由支持。
- **房间访问控制：** 只有公开房间号发现或自动化滥用被证明确实存在时，才增加账号、
  邀请、房间密码或 CAPTCHA。四字符房间号只是标识符，不是秘密。
