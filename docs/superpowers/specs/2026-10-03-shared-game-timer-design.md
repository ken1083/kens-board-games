# 通用游戏 Timer 设计

日期：2026-10-03（Asia/Kuala_Lumpur）。状态：**用户已批准；代码已实现，待用户代码 review**。实际变更与验收见 [实现与 review 记录](../reviews/2026-10-03-shared-game-timer-review.md)。

[实施计划](../plans/2026-10-03-shared-game-timer.md) · [开发契约](../../game-development.md) · [文档导航](../../README.md)

## 1. 目标与范围

提供任意游戏可以使用、定制的服务器权威倒计时能力，Catan 为第一个接入者。支持启动、暂停、继续、重置、取消、增加时间和到期通知；修正 Catan 的时间同步与阶段预算管理。实现后交付代码 diff、验证证据和 review 记录，供用户审查代码。

本文件保留批准时的设计与诊断背景；当前已实现契约见 [通用 Timer](../../game-timer.md)，Catan 实际玩法见 [TIMER.md](../../../games/catan/TIMER.md)。用户已确认通用计时与游戏超时操作分工、增加时间和下文的阶段预算设计。

使用现有 React/Vite/Tailwind、Express、Socket.IO 和 Vitest，不新增依赖。不改地图、资源、胜负、动作权限或主题。不把通用 timer 绑定到 Catan phase 名称。

第一版保留每房间一个运行中的倒计时，可持有暂停的父预算，支持多人共用一个阶段截止时间。不同玩家同时使用不同截止时间、正计时、棋钟、房主加时按钮及加时权限规则不在本次范围；通用加时函数本次实现并测试，游戏以后可从获授权的服务器动作中调用。

## 2. 现状与诊断边界

已读代码的入口：

| 层 | 文件 | 当前行为 |
| --- | --- | --- |
| 平台 | `platform/server/src/handlers/context.js` | 按 `turnDeadline` 为每个房间安排一个 `setTimeout`，调用引擎超时 hook 后广播并重新调度 |
| 平台 | `platform/server/src/handlers/gameHandlers.js` | 正常动作后刷新 deadline、广播玩家视图、重新调度 |
| 调度 | `platform/server/src/core/GameDispatcher.js` | 已有可选 `refreshTurnDeadline` / `processTimeout` 引擎接口 |
| Catan | `games/catan/backend/turnTimer.js` | 阶段 token、15/30 秒固定时限、配置时限、金矿暂停、自动操作 |
| 前端 | `games/catan/frontend/components/hud/IntelRail.jsx` | 本地 countdown hook 用服务器 deadline 减客户端 `Date.now()` |
| 场景 | `games/catan/frontend/devScenarios.js` | 已有局面和 live bot，尚未找到针对 timer 的专门场景 |

已确认的同步缺口：前端直接比较两个机器的墙钟，没有时间偏差校准。例如客户端快 8 秒，会提前显示归零。

待复现的风险包括：中断丢失父预算、返回阶段获得新预算、多人部分完成重置时间、动作到达与超时回调竞争、加时后旧回调仍触发。这些是实施时的诊断与回归目标，**不声称每一项都已在运行中复现**。既有测试通过不等于这些问题不存在。

## 3. 职责与方案选择

选择现有平台调度 + 小型共享计时函数 + 游戏策略。直接搬出 Catan 文件会带出 phase 和自动选牌规则；前端 timer library 不能替代服务器裁决。两者均不采用。

| 通用能力负责 | 游戏负责 |
| --- | --- |
| 时间计算、暂停/恢复、增加时间、状态转换 | 哪个行为需要计时、时长、预算如何对应阶段 |
| 服务器到期判定、调度、防止过期回调与重复触发 | 到期后自动掷骰、弃牌、跳过、判负或仅提示 |
| 前端服务器时间估计、重连和可见性恢复 | 显示位置、玩家提示、颜色、阈值 |
| 广播与现有持久化路径 | 游戏专属中断的栈与返回规则 |

复用可选 `processTimeout(gameState, opts)`。没有 hook 的 timer 只进入已到期状态并广播；通用层没有默认结束回合规则。游戏 hook 仍复用正常的合法动作处理器，随机行为使用注入的 `rng`。

## 4. 通用状态与函数契约

新增 `shared/gameTimer.js`，使用可 JSON 序列化的普通对象。函数同步修改传入 timer，遵循现有引擎修改 state 的方式，不创建 timer manager 类。

```js
// CountdownTimer：这里只包含时间，不包含游戏阶段或玩家权限。
{
  status: 'running', // running | paused | expired | cancelled
  deadlineAt: 100000, // running 时为服务器 epoch 毫秒，其余状态为 null
  remainingMs: null, // paused 时为非负整数；expired/cancelled 时为 0
  revision: 0       // 每次有效修改递增；相同操作的无效重复不递增
}
```

| 函数 | 结果与语义 |
| --- | --- |
| `createTimer(durationMs, nowMs = Date.now())` | 返回新的 running timer，deadline 为 now + duration |
| `getRemainingMs(timer, nowMs)` | running 返回 `max(0, deadlineAt - now)`；paused 返回保存值；结束返回 0 |
| `pauseTimer(timer, nowMs = Date.now())` | 未到期的 running 保存剩余时间、置 paused；已 paused 不变 |
| `resumeTimer(timer, nowMs = Date.now())` | paused 变 running，deadline 为 now + 保存值；已 running 不变 |
| `resetTimer(timer, durationMs, nowMs = Date.now())` | 明确开始新预算，置 running、覆盖剩余时间、递增 revision |
| `cancelTimer(timer)` | 置 cancelled 并清除时间；重复取消不变 |
| `addTimerTime(timer, deltaMs, nowMs = Date.now())` | running 延后 deadline；paused 增加 remainingMs；不改变 paused 状态 |
| `expireTimer(timer, nowMs = Date.now())` | 仅 running 且 now >= deadline 时置 expired、递增 revision 并返回 true；否则返回 false |

除查询与 `expireTimer` 外，修改函数返回同一 timer 对象。时长和加时量要求正安全整数毫秒，now 要求非负安全整数；结果也必须保持安全整数。非法参数抛 `RangeError`，非法状态操作抛 `Error`，所有检查必须在修改前完成。

取消/到期 timer 不能 pause/resume/addTime；已到 deadline 但回调尚未运行的 running timer 也不能加时或暂停。重新启用必须显式 reset。加时量不接受负数、零、字符串、NaN、Infinity 或溢出。

例子：now=1000，duration=80000，deadline=81000；now=11000 时 +30000，deadline=111000，剩余 100000。暂停时剩 80000，+30000 后仍 paused、剩 110000；继续后才重新产生 deadline。

## 5. 平台调度与动作竞争

规范状态放在 `gameState.turnTimer`。保留 `turnDeadline` 作为运行中 timer 的派生兼容字段，暂停/结束时为 null；**不得分别修改两份权威时间**。Catan 的刷新 hook 负责同步派生字段，平台调度优先读取 timer。未接入新状态的引擎继续沿用既有 legacy deadline 路径。

`armTurnTimer(room)` 仍是每房间一个原生 timeout。回调捕获房间对象、游戏 state 对象、timer 对象与 revision；执行前重新确认房间仍存在且是同一对象、游戏仍 playing、state 与 timer 未替换、revision 未变，并重新判定是否到期。reset、加时、取消、restart、dev seed 或销毁之后的旧回调不得改变新状态。

新增 `settleExpiredTimer(room, nowMs = Date.now()) -> boolean`，供调度回调与正常动作入口共用。处理前先将对应 timer 标记 expired；同一实例和 revision 的 hook 最多调用一次。超时处理同步执行，不承诺跨进程 exactly-once。

正常 `GAME_ACTION` 在交给引擎前检查到期：若本次先结算了超时，广播结果并拒绝原动作，返回清晰游戏错误“操作计时已结束，请重试”；不得把原动作应用到自动切换后的阶段。例如 deadline=10000，操作在服务器 now=10001 到达，即使 timeout 尚未运行，也先结算超时。客户端提交的时间不能覆盖此判定。

hook 成功后经过玩家视角投影广播、触发已有 persistence，再安排新的 timer。没有 hook 或 hook 返回 null，保持 expired，不反复调度 0ms 回调。hook 抛错或返回 error 时记录失败，停止该 timer，广播安全视图及失败反馈；本次不重构引擎为事务，review 要检查超时处理器是否会在失败前部分修改状态。

原生 timeout 延时限制为 2,147,483,647ms；更远的 deadline 分段唤醒并重新检查，不因 Node 的延时截断提前结算。服务器关闭仍清理现有 roomTimers，不替换其存储结构。

未来游戏在授权动作中调用加时函数后，必须沿用刷新、玩家视图广播、持久化、重新调度链路；不允许任意客户端上传 deadline 或完整 timer 来加时。

## 6. 通用前端时间与显示

新增 `CLIENT_EVENTS.SYNC_TIME`。服务器用 `safeOn` 注册只读 ACK，返回 `{ serverNow: Date.now() }`；不接受客户端时间作为权威状态，不改变会话或游戏。复用现有全连接事件限流。

新增共享 `platform/web/src/core/services/serverClock.js`：每个 socket 连接共享一个时钟估计，首个订阅者启动，最后一个退出清理。连接、重连、页面重新可见时采样三次 ACK，使用有效样本中 RTT 最低的一次；有订阅者且在线可见时每 60 秒重采样。采样超时使用现有 `SOCKET_ACK_TIMEOUT_MS`，丢弃上一轮或旧连接的迟到 ACK。

用 `performance.now()` 记录往返耗时，在接收时锚定 `serverNow + RTT / 2`，以后按本地单调时钟推进。服务器 epoch deadline 减该估计得到剩余时间；避免客户端修改系统时间直接改变倒数。网络非对称仍可能造成显示误差，服务器始终裁决。

新增 `platform/web/src/hooks/useCountdown.js`，`useCountdown(timer) -> { secondsLeft, status, isSynced }`。正常模式使用共享 serverClock；未同步时显示同步状态，不把本机墙钟当作准确服务器时间。断线后可以继续估计但 isSynced=false；重连重新取状态和校准。

秒数取 `ceil(max(0, remainingMs) / 1000)`；interval 只触发重新渲染，不累计减秒。暂停展示固定剩余秒数；显示归零不发游戏动作。tab 回到前台立即重算，避免显示滞后。Catan 保留既有 HUD 与主题，仅提取 hook；不为了复用新增带游戏规则的 UI 组件。

dev view/animate 明确使用本地预览时钟，不调用 SYNC_TIME；预览倒数不能冒充多人同步验证。live 使用真实时间同步链路。

## 7. Catan 阶段策略（本次提案，待 review）

时限仍沿用设置：无限制关闭全部 timer；掷骰 15 秒；弃牌/金矿 30 秒；其他待操作阶段为 `turnLimitSec`。设置取值仍为 30、60、120、300、600、900 秒或 null。

| 场景 | 预算策略 | 超时操作 |
| --- | --- | --- |
| 开局第一/第二轮：村庄 → 道路 | 同一玩家同一轮共用预算；两轮独立，即使同一玩家连续行动 | 完成当前轮尚未完成的合法摆放 |
| TURN_START → 普通掷骰完成 | 结束掷骰预算，按掷骰结果进入新的阶段预算 | 自动掷骰 |
| WAIT_DISCARD 多人弃牌 | 一份 30 秒预算；部分玩家完成不重置；全部完成才切换 | 只替仍待弃牌玩家操作 |
| 强盗移动 → 选择偷牌对象 | 共用一份配置预算；子步骤不重置 | 完成剩余合法移动/偷牌 |
| MAIN_PHASE 建造、交易、购买 | 同一份主操作预算，不随合法子动作重置 | 结束回合 |
| 骑士卡/修路卡引入独立阶段 | 暂停来源预算，插入配置时限的阶段；返回时恢复来源剩余时间 | 完成剩余强盗操作或免费道路，无法放置则沿用原规则放弃 |
| 金矿选择 | 暂停当前有效父预算，插入一份 30 秒多人选择预算；部分完成不重置 | 自动选择可取得资源，银行空则沿用放弃规则 |
| 终局/无限制/离开游戏 | 取消运行中与暂停的预算 | 无操作 |

**明确的策略变化：** 当前代码只为金矿保存一层暂停记录；本提案把有独立时限的骑士/修路中断也保存并恢复父预算，避免返回主阶段获得完整新预算。这是 timer 规则调整，不是已经证实的原游戏规则。

Catan 自己持有 `turnTimerStack`，记录上下文与暂停 timer，通用函数不认识 phaseStack。用当前玩家、setup 轮次、实际阶段来源及本次计时实例区分上下文；不能只靠“阶段字符串相同”认定是同一次等待。换玩家、换轮、终局清理失效父预算。

嵌套例子：主操作剩 80 秒 → 修路卡独立预算 → 第一条路揭开金矿 → 暂停修路、金矿 30 秒 → 完成后恢复修路剩余时间 → 两路完成恢复主操作 80 秒。若第二条路揭开金矿时修路阶段已结束，则丢弃已完成的修路预算，金矿完成后恢复主阶段，不能复活修路。

同一动作既改变 phase 又产生金矿时，先识别动作后的有效来源预算，再插入金矿。例如掷骰产出金矿且 phase 已是 MAIN_PHASE，应保存新主阶段预算，不能保存已结束的掷骰预算。setup 金矿结束后若轮到下一个玩家，不能恢复前一个玩家的 setup timer。

## 8. 迁移、安全与文档

- 将旧 Catan `turnDeadline` / `turnTimerContext` / `turnTimerPaused` 转成新 timer 时保留有效截止时间和剩余预算，不因恢复或重连发放完整新预算。只有初始化新局或明确 reset 可以开新预算。
- 恢复快照时再调度，过期预算只结算当前等待，不按停机时长连续补算多轮。Render 当前关闭快照，不承诺房间跨 sleep、restart 或 redeploy 存活。
- timer 的公开时间可随玩家视图发送；暂停栈等内部上下文不直接出站，Catan `getStateForPlayer` 明确过滤。玩家/观战者不能因此看到隐藏资源、发展牌或迷雾信息。
- 游戏设置、动作、超时、初始化、restart、rejoin、dev seed、销毁、快照恢复和关闭都检查 timer 生命周期；其他游戏不新增计时规则。
- 实现后更新 `docs/game-development.md` 的接入契约、Catan 变体说明与前端 README、`DEV_SCENARIOS.md`。本设计文件保留提案与实际交付的差异及日期。

## 9. 验收与代码 review

| 验收组 | 必须证明 |
| --- | --- |
| 通用函数 | 暂停/继续/reset/cancel；运行中和暂停中加时；非法和溢出输入不修改状态；到期后不能用加时复活 |
| 平台 | 到期前后边界；旧回调；动作与到期竞争；加时重新调度；无 hook/错误 hook 不死循环；删除、restart、seed、关闭不泄漏 |
| Catan | 上述阶段表及嵌套中断；多人部分完成；无合法落点；空银行；不限时/终局；legacy 恢复 |
| 时间同步 | 客户端快/慢 8 秒、墙钟突变、ACK 丢失/迟到、重连、前后台切换、加时后更新 |
| 泛用性 | 用测试中的第二个极小引擎接入计时和加时，无需 Catan 常量；没有 hook 也可仅计时 |
| 安全 | 所有新增广播通过现有投影；观战与对手隐藏信息不泄漏；客户端不能指定 deadline |

检查使用 Node `>=22.22.0 <23`；必须执行 `npm test`、零 warning 的前端 lint、`npm run build`，并通过 dev scenario 验证实际浏览器链路。现有普通局面不能证明 timer 正确，应先补 timer 专属场景再验证，不把 view/animate 验证当作 live 同步验证。

实现完成后整理 review 记录：改动文件与原因、已复现问题及根因、每项验证的实际结果、发现的问题及修正、剩余限制。提供可在 Codex Review 面板审查的未提交 diff，并保留测试和场景 URL 供用户复查。未经实际执行，不标注已通过。
