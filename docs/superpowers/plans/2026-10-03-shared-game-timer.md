# 通用游戏 Timer Implementation Plan

> **For agentic workers:** 使用 `superpowers:executing-plans` 按任务实施；步骤用 checkbox 记录。默认由当前代理贯穿实现，完成后做代码 review 并向用户交付 diff；不为每个小步骤派发子代理。

**Goal:** 交付可复用、可定制、支持加时的服务器权威 timer，并接入 Catan。

**Architecture:** 共享纯时间函数管理可序列化 timer；现有平台统一调度到期与广播；游戏引擎管理预算策略及超时动作。共享前端时钟估计与 countdown hook 修正跨机器显示。

**Tech Stack:** Node `>=22.22.0 <23`、JavaScript ESM、React/Vite/Tailwind、Express、Socket.IO、现有 Vitest；不新增依赖。

**Spec:** [设计说明](../specs/2026-10-03-shared-game-timer-design.md)。

**Status:** 2026-10-03，**用户已批准并执行；代码保留在独立 worktree，待用户 review**。实际结果、文件清单和浏览器验证边界见 [实现与 review 记录](../reviews/2026-10-03-shared-game-timer-review.md)。

## Global Constraints

- 使用 Node `>=22.22.0 <23`，从仓库根目录运行命令。
- 保留 React/Vite/Tailwind、Express、Socket.IO、服务器权威、现有路由和 Catan 主题；不新增依赖。
- 每房间一个运行中倒计时；独立并行玩家 timer、正计时、棋钟、加时按钮与客户端加时权限不在本次范围。
- 增加时间本次必须实现：running 延后 deadline，paused 增加保存值，expired/cancelled/已到 deadline 拒绝。
- 所有新状态广播通过 `getStateForPlayer` / `viewRoomForPlayer`，状态变化触发现有持久化路径。
- 使用 `shared/events.js` 常量与 `safeOn` / `onWithSession`，监听按同一个命名 callback 清理。
- 使用 `apply_patch`，保留 UTF-8 和已有工作区修改；不混入无关配置调整。
- 实施前确认书面设计与计划；默认当前会话完成实现，用户在实现后 review 代码。提交、推送或部署另按用户授权处理。

## Review Focus

1. 到 deadline 但 timeout 尚未执行的动作/加时，不能抢先改变本轮结果：Task 2/3 的时间边界测试。
2. 前一轮、restart、dev seed、加时的旧 callback，不能修改新 state：Task 3 的实例与 revision 测试。
3. 嵌套中断期间来源 phase 已完成，不能恢复错误父预算：Task 4 的第二条路揭金矿与 setup 换玩家测试。
4. 客户端墙钟变化和迟到 ACK，不能把已同步倒数拨快/拨慢：Task 5 的单调时钟与连接代次测试。
5. 暂停状态加时、输入溢出及无 hook，到期后不得复活、修改部分状态或忙循环：Task 2/3 的非法输入及无 hook 测试。

## 文件与职责

| 文件 | 操作 | 职责 |
| --- | --- | --- |
| `shared/gameTimer.js` / `shared/gameTimer.test.mjs` | 新增 | 通用 timer 状态函数与确定性测试 |
| `platform/server/src/handlers/context.js` / `context.test.mjs` | 修改 | 调度、统一到期结算、旧回调校验、只读时钟 ACK |
| `platform/server/src/handlers/gameHandlers.js` | 修改 | 动作前到期判定 |
| `platform/server/src/core/GameDispatcher.js` | 按需修改 | 给既有 timer hooks 传递注入的 now，不改变其他引擎规则 |
| `platform/server/src/index.js` | 修改 | 注册时钟 handler、校验恢复/关闭生命周期 |
| `platform/server/src/index.integration.test.mjs` / `catan.integration.test.mjs` | 修改 | ACK、跨客户端、动作/加时/超时实际链路 |
| `shared/events.js` | 修改 | `CLIENT_EVENTS.SYNC_TIME` |
| `games/catan/backend/turnTimer.js` / `engine.js` | 修改 | 时间 helper 接入、Catan 上下文和父预算管理、projection |
| `games/catan/backend/engine.turnTimer.test.js` / `engine.getStateForPlayer.test.js` | 修改 | 阶段、嵌套、旧状态与隐私回归 |
| `games/catan/backend/buildDev.js` / `turnLoop.js` / `setupPhase.js` / `fogGold.js` / `engineHelpers.js` | 按根因需要修改 | 只补无法在 timer 刷新处可靠识别的生命周期；不改牌或资源规则 |
| `platform/web/src/core/services/serverClock.js` / `serverClock.test.js` | 新增 | socket 连接共享的服务器时间估计与订阅清理 |
| `platform/web/src/hooks/useCountdown.js` | 新增 | 通用显示 hook，live 与 preview 路径 |
| `games/catan/frontend/components/hud/IntelRail.jsx` | 修改 | 替换本地 hook，保留 HUD 样式、玩家归属 |
| `games/catan/frontend/devScenarios.js` | 修改 | timer 专属局面与 live 验证入口 |
| `docs/game-development.md` / `games/catan/shared/variants.js` / `games/catan/frontend/README.md` / `DEV_SCENARIOS.md` | 修改 | 实际接入契约、时限规则、场景与验收说明 |

## Task 1：诊断与基线

**Files:** 读取上表全部实际链路；重点 `turnTimer.js`、`engine.turnTimer.test.js`、`context.js`、`gameHandlers.js`、`IntelRail.jsx`、`devScenarios.js`。

**Interfaces:** 输入为现有状态和已报告问题；输出为最小复现与对应 regression，不先把所有风险写成已证实 bug。

- [x] 核对 Node 版本与 `git status`，保留无关 dirty files；不自动建立隔离 checkout 丢失用户当前未提交规范。
- [x] 执行现有相关测试并保存基线：`npx --no-install vitest run games/catan/backend/engine.turnTimer.test.js platform/server/src/handlers/context.test.mjs platform/server/src/catan.integration.test.mjs`。
- [x] 用固定 now/假时钟复现客户端快慢 8 秒与阶段转换问题；记录进入/退出 phase、pending 状态、deadline 和父预算，不记录隐藏手牌。
- [x] 把能复现的问题写成先失败的回归测试，按 Task 2–5 归属推进；无法复现的保留为测试目标，不能假报根因。

## Task 2：通用 timer 与加时

**Files:** 新增 `shared/gameTimer.js`、`shared/gameTimer.test.mjs`。

**Interfaces:** 严格实现设计 §4 的 `createTimer`、`getRemainingMs`、`pauseTimer`、`resumeTimer`、`resetTimer`、`cancelTimer`、`addTimerTime`、`expireTimer`；状态与参数单位均为毫秒。函数不知道 Catan、Socket 或房间。

- [x] 写先失败测试，覆盖运行/暂停、重复 pause/resume/cancel、显式 reset、到期仅转换一次。
- [x] 钉住加时例子：`createTimer(80000, 1000)` → 在 11000 加 30000 → deadline=111000、remaining=100000；暂停剩 80000 加 30000 → paused、remaining=110000。
- [x] 验证 `[-1, 0, '30000', NaN, Infinity, Number.MAX_SAFE_INTEGER]` 的非法或溢出加时不修改状态；now==deadline 时加时拒绝；expired/cancelled 必须 reset 才可重启。
- [x] 运行 `npx --no-install vitest run shared/gameTimer.test.mjs`，先确认回归失败，再实现最小同步函数，复跑通过。

## Task 3：平台统一到期结算

**Files:** 修改 `context.js`、`context.test.mjs`、`gameHandlers.js`，按需修改 `GameDispatcher.js` 与现有 integration tests；检查 `devHandlers.js`、`roomHandlers.js`、`index.js` 生命周期。

**Interfaces:** 消费 Task 2 timer；产生 `ctx.settleExpiredTimer(room, nowMs = Date.now()) -> boolean`。保留 `armTurnTimer(room)`、`clearTurnTimer(roomKey)`、`roomTimers` handle Map 和既有游戏 hooks。

- [x] 写先失败测试：deadline=10000，now=9999 不调用 hook；now=10000 调一次；重复 settle 调用不重复执行。
- [x] 测试 room/state/timer 对象替换和 revision 变化使旧回调失效；房间删除、restart、dev seed 后旧回调不得动作或广播。
- [x] 测试运行中加时更新 revision、重新调度；旧 deadline 时 hook 未执行，新 deadline 时执行一次。用极小测试引擎验证无 Catan 依赖。
- [x] 测试没有 hook、返回 null、返回 error、throw 都不无限重新安排 0ms timer；失败走安全日志/反馈/投影与持久化通知。
- [x] 测试远于 2,147,483,647ms 的 deadline 分段调度，不立即到期；保留 legacy deadline 引擎行为。
- [x] 在 `GAME_ACTION` 入口调用 settle；本次结算到期后拒绝原操作，错误文案“操作计时已结束，请重试”。测试 now=10001 到达的合法旧阶段动作不能应用到新阶段。
- [x] 完成最小实现；运行 `npx --no-install vitest run platform/server/src/handlers/context.test.mjs platform/server/src/index.integration.test.mjs platform/server/src/persistence.integration.test.mjs`，必须通过。

## Task 4：Catan 预算与嵌套中断

**Files:** 修改 `turnTimer.js`、`engine.js`、`engine.turnTimer.test.js`、`engine.getStateForPlayer.test.js`；来源状态无法可靠判断时才修改对应 phase 文件。

**Interfaces:** `gameState.turnTimer` 为权威时间；`turnDeadline` 为派生兼容字段；`turnTimerStack` 为 Catan 内部父预算。沿用 `refreshTurnDeadline(gameState, opts)` / `processTimeout(gameState, opts)`，opts 可传 `{ nowMs, rng }`，缺省服务器当前时间与原随机源。

- [x] 为设计 §7 每一行写确定性行为测试：setup 村庄/道路共用、蛇形两轮独立、弃牌部分完成不重置、移动/偷牌共用、主阶段子动作不重置。
- [x] 验证预算原值：roll=15000ms；discard/gold=30000ms；其余按配置；无限制和终局清理全部计时。
- [x] 验证主剩 80000 → 修路 → 金矿 → 修路 → 主，恢复同一父预算；暂停期间 +30000 后返回为 110000，而非重开完整预算。
- [x] 验证第二条路完成并揭金矿时不恢复已完成修路；setup 金矿完成且换玩家时不恢复旧玩家预算；掷骰产金矿时保存 MAIN_PHASE，非旧 TURN_START。
- [x] 验证骑士来源为 TURN_START 和 MAIN_PHASE 均恢复对应预算；强制七点弃牌/强盗链路不伪造父阶段。
- [x] 保留合法 auto resolver、无合法落点、空银行、随机源与隐藏状态测试；过期 hook 无进展时不能重新死循环。
- [x] 对旧字段恢复写测试：有效 deadline 与暂停剩余值保留；过期快照只结算当前等待；projection 不发内部暂停栈。
- [x] 用 Task 2 helpers 实现游戏策略，删除重复时间运算；运行 `npx --no-install vitest run games/catan/backend platform/server/src/catan.integration.test.mjs`，必须通过。

## Task 5：共享时间同步与 countdown

**Files:** 修改 `shared/events.js`、`context.js`、`index.js`、`index.integration.test.mjs`；新增 `serverClock.js`、`serverClock.test.js`、`useCountdown.js`；修改 `IntelRail.jsx`。

**Interfaces:** `CLIENT_EVENTS.SYNC_TIME` ACK `{ serverNow }`；`serverClock.js` 导出 `subscribeServerClock(callback) -> unsubscribe`、`getServerClockSnapshot() -> { nowMs, isSynced }`；共享服务内部复用当前 socket。`useCountdown(timer) -> { secondsLeft, status, isSynced }`。

- [x] 先失败测试：三次有效 ACK 选最低 RTT；接收时估计为 serverNow + RTT/2；客户端墙钟 ±8000ms 和运行中突变不改变剩余秒数。
- [x] 测试 ACK 超时、断线、旧连接/旧采样迟到 ACK、首次连接与重连采样；多订阅者共用一套采样，最后 unsubscribe 清理定时器与命名监听。
- [x] 测试重新可见立即重采样，在线可见时 60000ms 周期；预览模式不发送同步事件。使用现有 Vitest mock，不安装 hook 测试库。
- [x] 服务器用 `safeOn` 注册只读 ACK；复用连接限流，非法 callback/输入不能抛出未捕获异常，不能影响 gameState。
- [x] 实现基于 `performance.now()` 的时间锚点与 hook；timer revision/状态改变即时重算、每秒刷新而非累减；未同步/断线状态在 Catan HUD 可辨识，保留现有主题与归属逻辑。
- [x] 运行 `npx --no-install vitest run platform/web/src/core/services/serverClock.test.js platform/web/src/core/services/socket.test.js platform/server/src/index.integration.test.mjs`；运行 `npm run lint --workspace platform/web -- --max-warnings 0`。

## Task 6：浏览器场景与接入文档

**Files:** 修改 `devScenarios.js`、`DEV_SCENARIOS.md`、`docs/game-development.md`、`games/catan/shared/variants.js`、`games/catan/frontend/README.md`。

**Interfaces:** 复用现有 scenario seed、live bots、`DEV_SEED_STATE` 和真实引擎；不增加生产用调试事件或加时权限入口。

- [x] 补 `timer-main`、`timer-interrupt` 专属场景，记录 view/live 支持和实际可验证路径；中断场景含修路揭金矿，bot 不抢先完成用户待验证动作。
- [x] 若加时没有生产按钮，以服务端集成测试证明实际调度/广播；浏览器用 dev seed 展示延长后的规范 state，仅证明显示更新，不把它声称为生产加时授权测试。
- [x] 启动独立 worktree 服务（前端 5177 / 后端 3007），用 timer-main live 验证倒数、交易不 reset、真实超时与断网/重连；timer-interrupt live 验证嵌套恢复。真实前后台切换列为下方手工复查，unit tests 已覆盖可见事件。
- [x] 检查至少 390×844、844×390、1440×900 的计时文字/暂停/同步状态不遮棋盘、不溢出；保留文字提示，不能只用颜色表示状态。
- [x] 运行现有 scenario drift tests；更新拥有契约的文档与 Catan 设置描述，写清实际实现、限制与验收结果。若新增场景无法满足 live 验证，报告具体缺口，不用 view 截图替代。

## Task 7：全量验证、实现记录与用户代码 review

**Files:** 检查完整产品 diff 与测试；新增 `docs/superpowers/reviews/2026-10-03-shared-game-timer-review.md` 作为实现后的实际记录。该记录此时不预建、不填通过结论。

- [x] 使用 `superpowers:verification-before-completion` 执行 `npm test`、`npm run lint --workspace platform/web -- --max-warnings 0`、`npm run build`，保存实际结果；失败先诊断，修正后运行相应检查。
- [x] 使用 `superpowers:requesting-code-review` review 完整链路：shared helper、前后端契约、Catan 策略、隐私、持久化、测试与 dev 场景；重点逐项检查 Review Focus，不只看 timer 文件。
- [x] 修复发现的问题并补对应回归；如果使用独立 reviewer，仅授予只读 scope，不让其并行修改实现文件。默认当前代理实现，不另建用户 sidebar chat。
- [x] 写实际实现记录：真实变更、已复现根因、加时与暂停例子、测试/浏览器证据、review findings 及修正、已知限制。对照设计标出任何批准后的偏差。
- [x] 用 Codex Review 面板展示本次 diff，排除既有无关修改；向用户提供文件链接、场景 URL 与验证结果，等待用户 review 代码。没有用户要求不 push、部署或合并。

## 文档自检与交付状态

- [ ] 补充手工复查真实浏览器的前后台切换；无头浏览器切换标签时 document.hidden 未变化，不把该尝试标作通过。这是浏览器验证缺口，自动测试已覆盖重采样逻辑。

本计划的任务覆盖设计中的 timer、加时、平台竞争、Catan 中断、时间同步、旧状态、安全、场景与代码 review；接口名称及单位以设计 §4 为准。五项 Review Focus 都分配到实际测试步骤。

实施已完成。验收以本次 review 记录和实际测试为准：worktree 基线为 96 个已有测试文件 / 1385 项通过，不能用下方旧文档阶段基线代替本次结果。真实前后台切换保留手工复查项；无头浏览器不产生 hidden 状态，相关同步逻辑已通过自动测试。

文档阶段检查（2026-10-03，Node 22.22.0）：两份文档和目录入口的严格 UTF-8 解码、相对链接、占位符检查通过；`git diff --check -- docs/superpowers` 通过。

此前文档阶段的原 checkout 基线（非本次 worktree）：`npm test` 为 90 个文件中 89 通过、1 失败，1,228 项中 1,227 通过；`platform/server/src/start.test.mjs` 的 `classifies invalid production configuration before startup` 超过 5,000ms。单独执行该文件时 2 项通过。彼时未修改产品或测试代码、未确认全量超时根因；历史结果不能替代本次 101 个文件 / 1420 项通过的验收。
