# 通用 Timer：实现、变更清单与代码 Review

日期：2026-10-03。用户批准设计后在独立 worktree 实施，保留未提交 diff 供用户 review；未推送、合并或部署。

分支：`codex/shared-game-timer`。Worktree：`C:/Users/User/.codex/worktrees/shared-game-timer/OnlineGames`。原 `D:/OnlineGames` 的既有代码修改未动。

[设计](../specs/2026-10-03-shared-game-timer-design.md) · [实施计划](../plans/2026-10-03-shared-game-timer.md) · [共享接入契约](../../game-timer.md) · [Catan 玩法](../../../games/catan/TIMER.md)

## 已实现

共享 `gameTimer` 是不依赖游戏、Socket.IO 或 React 的同步时间运算：启动、暂停、恢复、重置、取消、加时与一次性到期转换。平台负责权威调度、迟到操作检查、安全广播和持久化通知；游戏的可选 `processTimeout` 决定具体自动操作。没有增加依赖，也没有增加加时按钮或客户端加时权限。

例如运行中剩 80 秒，加 30 秒后变为 110 秒；暂停预算剩 80 秒时加 30 秒，保持暂停，之后恢复 110 秒。已经到 deadline、expired 或 cancelled 的 timer 拒绝加时，需要明确 reset 才能重启。

Catan 用私有父预算栈处理骑士、修路、金矿嵌套；主阶段子动作、setup 村庄/道路、移动强盗/偷牌、多人部分弃牌/领取金矿分别共享对应预算。新共享时钟通过服务器 ACK 与单调时间校准，不拿客户端墙钟直接比较服务器 deadline。所有本次新增或修改的函数及回调均有功能注释，包括测试中的回调；保留既有未修改代码的注释范围。

## 全部文件

路径均相对于此 worktree；点击链接即可阅读。

| 文件 | 变更与 review 重点 |
| --- | --- |
| [shared/gameTimer.js](../../../shared/gameTimer.js) | 新增通用可序列化 timer 与加时；验证输入后才修改，revision 使旧回调失效 |
| [shared/gameTimer.test.mjs](../../../shared/gameTimer.test.mjs) | 生命周期、边界、重复调用、运行/暂停加时与溢出 |
| [shared/events.js](../../../shared/events.js) | 新增只读 SYNC_TIME ACK 事件 |
| [context.js](../../../platform/server/src/handlers/context.js) | 统一到期结算、旧回调守卫、长延迟分段、错误反馈、时间 ACK |
| [context.timer.test.mjs](../../../platform/server/src/handlers/context.timer.test.mjs) | 使用第二个极小游戏验证平台泛用性、加时重调度、迟到动作、reset/实例替换/删除、无进展及错误 hook |
| [context.time.test.mjs](../../../platform/server/src/handlers/context.time.test.mjs) | 时间 ACK 只读且使用安全注册 |
| [gameHandlers.js](../../../platform/server/src/handlers/gameHandlers.js) | 动作前先结算超时；一次接受时间贯穿引擎与刷新 |
| [GameDispatcher.js](../../../platform/server/src/core/GameDispatcher.js) | 为动作与 timer hooks 透传 opts；兼容未接入游戏 |
| [index.js](../../../platform/server/src/index.js) | 注册 ACK；恢复旧状态时先调用游戏迁移，再调度 |
| [catan.integration.test.mjs](../../../platform/server/src/catan.integration.test.mjs) | 真 Socket.IO 时间 ACK、加时后广播、规范字段与隐藏手牌投影 |
| [serverClock.js](../../../platform/web/src/core/services/serverClock.js) | 多订阅者共用三次 ACK 最低 RTT 校准、重连/可见/周期刷新与清理 |
| [serverClock.test.js](../../../platform/web/src/core/services/serverClock.test.js) | 客户端快慢 8 秒、墙钟突变、迟到/丢失 ACK、重连、可见、共享清理和 preview |
| [useCountdown.js](../../../platform/web/src/hooks/useCountdown.js) | 通用 React 展示 hook；秒数来自 deadline，不累减；暴露暂停与同步状态 |
| [Catan turnTimer.js](../../../games/catan/backend/turnTimer.js) | 上下文预算栈、旧快照按实际 ancestry 对齐、保留自动操作规则 |
| [Catan engine.js](../../../games/catan/backend/engine.js) | 初始化/动作/超时集成、隐私过滤、已过期修路的金矿后续处理 |
| [engine.timerContexts.test.js](../../../games/catan/backend/engine.timerContexts.test.js) | 嵌套与暂停加时、骑士来源、完成父阶段不复活、迁移、截止竞争与过期道路 |
| [engine.turnTimer.test.js](../../../games/catan/backend/engine.turnTimer.test.js) | 既有 timer 测试改为修改规范字段，并检查新暂停栈 |
| [IntelRail.jsx](../../../games/catan/frontend/components/hud/IntelRail.jsx) | 接入共享 countdown；正确待操作玩家显示同步中/约/暂停文字 |
| [devScenarios.js](../../../games/catan/frontend/devScenarios.js) | 新增 timer-main/timer-interrupt；waiting-discard 也使用规范 timer |
| [ui.test.js](../../../games/catan/frontend/ui.test.js) | 更新既有 Socket mock，保留 HUD 的角色、玩家数和动作归属测试 |
| [variants.js](../../../games/catan/shared/variants.js) | 设置描述解释共享阶段预算与中断恢复 |
| [rules.js](../../../games/catan/shared/rules.js) | 玩家规则说明同步到实际计时行为 |
| [TIMER.md](../../../games/catan/TIMER.md) | Catan 每个阶段时长、超时动作、嵌套、加时、断线与维护 |
| [Catan frontend README](../../../games/catan/frontend/README.md) | 链接游戏与共享 timer 文档 |
| [docs/game-timer.md](../../game-timer.md) | 通用 API、接入、时间同步与每个使用 timer 的游戏必须写文档的契约 |
| [docs/game-development.md](../../game-development.md) | 接入文档要求及共享契约入口 |
| [docs/README.md](../../README.md) | 文档导航 |
| [DEV_SCENARIOS.md](../../../DEV_SCENARIOS.md) | timer 场景入口、预算与 view/live 边界 |
| [设计记录](../specs/2026-10-03-shared-game-timer-design.md) | 更新批准与实现状态，历史诊断保留 |
| [实施计划](../plans/2026-10-03-shared-game-timer.md) | 实际验收勾选与验证边界 |
| [superpowers 导航](../README.md) | 链接本次实现记录 |
| 本文 | 完整变更、验证和 review 记录 |

## 独立代码 Review 与修复

只读 reviewer 检查完整 shared/server/game/UI/tests 链路，确认三个问题。每个问题先补失败回归，再修复；三项失败已转为通过。

1. **P1：超时修路揭金矿后停局。** 平台先把道路 timer 标为 expired；自动第一条路揭金矿后，旧代码恢复 expired 道路为活动 timer，却无可调度 deadline。修复为金矿完成后立即自动处理已到期的剩余免费道路，覆盖玩家手动领取与金矿自动领取两条路径。
2. **P2：旧中断 deadline 被重置。** 旧快照可能只记录 road/robber 或一层 paused，而新 ancestry 有 MAIN 父预算。迁移按上下文位置匹配已有预算，保存有效和已过期的 deadline；只为历史未记录的父预算建立默认值，不能伪造未知历史余额。
3. **P2：截止前接受、截止后刷新会先修改再抛错。** 比如 60999ms 接受修路卡，61000ms 才暂停父预算。现在平台 gate、dispatcher、引擎和刷新共用一次接受时间；直接引擎调用也在 dispatch 前捕获时间。

全量测试还发现旧 HUD mock 没提供共享 countdown 使用的 isPreviewMode；补齐 mock 后既有 UI 测试通过。最初 React lint 指出 render 中直接读取 Date.now 不纯；改为 effect/状态快照，revision 和状态变化触发刷新。

## 验证证据

使用 Node **22.22.0**；worktree 安装现有锁定依赖，没有修改 package 文件。基线 96 个已有文件 / 1385 项通过。

| 检查 | 实际结果 |
| --- | --- |
| npm test | 最终 101 个文件、1420 项通过 |
| npm run lint --workspace platform/web -- --max-warnings 0 | 通过，0 error / 0 warning |
| npm run build | 通过；现有大 chunk 的 Vite 提示保留，没有新 lint warning |
| 函数注释 AST 检查 | 所有新增/修改函数和回调有功能注释 |
| git diff --check | 按仓库正常 CRLF 配置通过 |
| Markdown / UTF-8 检查 | 新改文档严格解码、相对文件链接通过 |

本次证据保存在 worktree 的 `.superpowers/sdd/2026-10-03-shared-game-timer/`（ignored，不属于产品 diff）：red/green 日志、最终 test/lint/build 日志、注释检查脚本与截图。

### 浏览器

独立前后端端口 5177/3007，真实 live Socket.IO 场景。Browser 技能工具两次在启动前报 `failed to write kernel assets`，尚未选定浏览器；随后使用已配置的 Playwright 工具完成本地验证。

- timer-main live：30s → 29s，发送交易方案后不重置；等待到期，聊天显示“超时 · 玩家1 自动结束回合”，真实回合推进。
- timer-interrupt live：金矿 27s → 修路恢复 1:50；修路等待后 1:29，第一条路仍 1:29，第二条路完成恢复主预算 **1:20**。
- 实际断网后 HUD 为“约 0s”；恢复网络后为已同步 14s，并取得新游戏状态。离线期间服务器继续处理。
- 390×844、844×390、1440×900：timer 可见且无页面横向溢出；查看手机竖屏和横屏截图，计时文字不覆盖棋盘。原页面的纵向滚动与紧凑玩家卡布局保留。
- view 模式仅验证显示：注入延长 30s 的公开 state 后 1s → 31s；注入 paused 80000ms 后显示“暂停 1:20”。这不代表生产加时授权或多人同步测试。
- **真实前后台切换仍待手工复查：** 无头浏览器切换标签后 document.hidden 仍为 false，无法声称验证了真实隐藏/恢复；可见事件的重采样与单调时间计算已通过 unit tests。

本次验收 URL 为 `http://localhost:5177/dev/catan/timer-main?mode=live` 与 `http://localhost:5177/dev/catan/timer-interrupt?mode=live`。验收后已关闭本次临时服务。在此 worktree 用 Node 22.22.0 运行 `npm run dev`，按终端打印的前端端口访问相同路径即可复查。

## 实施决策与限制

- 一个房间一次只有一个活动 timer；多人可共用一个 deadline。独立并行玩家时钟、棋钟、正计时尚未实现。
- 通用函数支持服务器加时；本次不提供玩家/房主按钮或新的权限事件。
- Catan 内部保存暂停栈，其他游戏可选择自己的暂停策略。每个未来接入游戏须按共享契约补 TIMER.md 或等价文档。
- 引擎仍原地修改状态，不新增事务框架；hook 抛错时消费本次 expiry、停止活动 timer、广播安全错误，避免 0ms 死循环。
- 旧状态无法还原历史未保存的深层父余额；已记录余额与 deadline 保留。跨进程 exactly-once 不在保证范围。
- Render 关闭快照，不承诺生产房间跨 sleep、重启或部署存活。
- 文档/函数注释适用于本次新增或修改代码；未为整个仓库补写历史注释。

未提交代码和 worktree 保留，供用户审查；Codex Review 面板已请求打开本 worktree 的 unstaged diff。

## 2026-10-07 独立复审后的修复

用户要求 GPT-6.1 Sol、xhigh 独立检查全部 timer 设计与实现，并批准修复所有发现和优化。仍在同一 worktree，保留未提交代码。上面的 2026-10-03 结果为历史验收；本节记录当前结果。

### 本轮代码文件

| 文件 | 本轮变化 |
| --- | --- |
| [engineHelpers.js](../../../games/catan/backend/engineHelpers.js) | 在共用 popPhaseOrMain 入口保护 END_GAME；checkVictory 清理终局金矿待选，防止覆盖胜利或阻塞战绩 |
| [Board.jsx](../../../games/catan/frontend/Board.jsx) | 终局不挂载残留的操作面板；金矿待领与当前回合状态排除终局 |
| [turnTimer.js](../../../games/catan/backend/turnTimer.js) | 自动移动/选择受害者保留并合并普通处理器的 privateMessages |
| [engine.js](../../../games/catan/backend/engine.js) | 修正 timeout hook 的返回契约注释，包含私密通知 |
| [context.js](../../../platform/server/src/handlers/context.js) | 提取原私密发送逻辑为 sendPrivateSystemMessages，超时路径也调用 |
| [gameHandlers.js](../../../platform/server/src/handlers/gameHandlers.js) | 正常动作复用同一私密发送函数，保留投影与持久化路径 |
| [useCountdown.js](../../../platform/web/src/hooks/useCountdown.js) | 分离订阅生命周期与预算刷新，revision/阶段变化不重建同步订阅 |
| [engine.timerContexts.test.js](../../../games/catan/backend/engine.timerContexts.test.js) | 手动/自动最后一条路获胜、获胜同时揭金矿；三种自动强盗路径的资源与私密结果 |
| [context.timer.test.mjs](../../../platform/server/src/handlers/context.timer.test.mjs) | 正常/超时私密发送只到指定玩家，其他玩家与观战者仅收到自己的投影 |
| [serverClock.test.js](../../../platform/web/src/core/services/serverClock.test.js) | 用实际 hook 与 clock 验证加时、暂停、恢复、新阶段的立即刷新与稳定采样、清理 |
| [variants.test.js](../../../games/catan/shared/variants.test.js) | 保留现有地图标签，更新经典/迷雾岛断言 |
| [ui.test.js](../../../games/catan/frontend/ui.test.js) | 更新池塘的可访问标签断言；终局不渲染残留操作面板 |

没有改回此前已有的地图标签变更。另更新 [共享 Timer 文档](../../game-timer.md) 与 [Catan TIMER.md](../../../games/catan/TIMER.md)，明确终局、私密通知和订阅规则。所有本轮新增/修改函数及回调已有功能注释。

### 验证

- **先失败再修复：** 七项回归先观察到实际失败：手动/自动路后 phase 为 MAIN_PHASE；三种自动强盗结果缺少 privateMessages；平台超时未投递私密通知；预算变化产生 15 次 ACK 而非保持最初 3 次。修复后目标文件的 85 项测试通过。
- **全量：** Node 22.22.0，`npm test` 101 个文件、1428 项通过。此前的三项地图标签失败已按当前标签消除。
- **Lint / build：** `npm run lint --workspace platform/web -- --max-warnings 0` 零错误、零警告；`npm run build` 通过，保留既有大 chunk 提示。函数注释 AST 检查与 `git diff --check` 通过。
- **真实 live 链路：** 在 timer-interrupt 中点击木材领取金矿，30s → 修路 1:50 → 两条合法 BUILD_ROAD → 主阶段 1:20。SYNC_TIME 计数始终为 6，包含开发模式 StrictMode 初始挂载的采样，没有随两次预算恢复增加。
- **浏览器边界：** 通过现有 dev-only seed，在同一 live 房间构造 8 分、四连路、最后一条免费路的短预算；实际服务器超时后为 END_GAME / 10 分，timer 与 deadline 为 null，HUD timer 消失，战绩弹窗可见。另构造单受害者自动强盗，实际超时后木材增加 1，偷牌者收到一条木材私密通知，公开聊天不含资源类型。该定向 seed 不是新生产权限，也不冒充自然 replay。
- **视口：** 300×650、390×844、844×390、1280×720，timer 可见且页面无横向溢出；控制台无 error / warning。模拟视口不等于实机验收。此前真实前后台切换与生产重启存活的验证限制继续适用。

证据：ignored `.superpowers/sdd/2026-10-03-shared-game-timer/2026-10-07-*.log` 和本轮浏览器工具结果。开发服务仍在 `http://localhost:5177`，后端 3007；可用 [主阶段](http://localhost:5177/dev/catan/timer-main?mode=live) 与 [嵌套中断](http://localhost:5177/dev/catan/timer-interrupt?mode=live) 复查。

### 同一 reviewer 复审

原 GPT-6.1 Sol、xhigh reviewer 独立确认两项缺陷和订阅优化闭环，目标 8 文件 / 107 项、完整 101 文件 / 1428 项及零警告 lint 通过；没有确认新的共享 timer 运算、调度或同步缺陷。但发现并复现了下面的相邻终局问题。

### 复审新增边界：获胜与金矿同时发生

**P2：** 最后道路获胜并揭 GOLD 后仍残留 pendingGoldChoices，Board 同时打开金矿和战绩；金矿 dialog 拦截战绩 Close，选资源又被终局引擎拒绝。这是既有相邻问题，timer 终局修复必须一并闭环。

使用实际 Fog Island 地图和普通 BUILD_ROAD 处理器，从红村庄 `(-3,1,v0)` 建 `(-3,1,e0/e1/e5)` 与 `(-3,2,e0)`，每步确认没有金矿待领；8 分玩家最后建 `(-2,1,e2)` 才首次揭开 `(-1,1)` GOLD，并获得最长路达到 10 分。回归涵盖手动免费路、自动免费路和付费道路，以及残留操作面板的前端输出；先观察 4 项失败，再修复。

修复在所有胜利处理器共用的 checkVictory 中清理 pendingGoldChoices。Board 的操作面板统一排除 END_GAME；金矿待领与当前回合状态也排除终局，完成原有面板关闭逻辑，避免旧快照或尚未处理的本地状态盖住战绩。正常金矿选择继续可用，没有修改布局或计时规则。

最新验证：目标 2 文件 / 48 项、完整 **101 文件 / 1433 项通过**，零警告 lint、生产 build、函数注释检查通过。证据为 ignored `2026-10-07-gold-victory-red/green.log` 和 `2026-10-07-*-final.log`。后台已重载本次修复，仍使用 5177 / 3007。

父级最后的 live 浏览器检查使用仓库已有 Playwright / Edge 方式，在独立 headless context 执行：手动与服务器 timeout 获胜并揭金矿后，10 分、pendingGold 清空、timer/deadline 为 null，仅一个战绩 dialog，关闭与重新打开成功。再次 seed 残留金矿的旧 END_GAME 投影，仍只显示战绩且可关闭；正常 timer-interrupt 点木材仍恢复 ROAD_BUILDING。pageerror 为 0。自动路径为确定平台实际 Math.random 的结果，在 dev fixture 中用蓝路占用其他合法扩展，仅留获胜边；四步接近金矿的红路仍经普通处理器 replay，不声称蓝路由完整自然历史推导。脚本和结果为 ignored `2026-10-07-gold-victory.browser-check.mjs` 与 `2026-10-07-gold-victory-browser.json`。

**最终复审通过。** 同一 GPT-6.1 Sol、xhigh reviewer 独立确认三项 correctness findings 与订阅优化全部闭环，没有新增 P0/P1/P2/P3 问题或必要优化建议；未修改源码、文档或 Git，也未新增 reviewer。

Reviewer 独立运行目标 2 文件 / 48 项回归，并在 live 中分别点击获胜道路、等待平台真实超时自动放路，确认 10 分、END_GAME、GOLD 已揭、pendingGold/timer/deadline 清空，战绩关闭与重开成功。残留金矿的旧终局快照也只显示战绩；再恢复正常金矿并领取木材，增加 1 张资源、恢复修路预算且不增加同步 ACK。浏览器控制台 0 error / 0 warning，`git diff --check` 通过。他核对了最新完整 101 文件 / 1433 项、零警告 lint 和生产 build 的自验日志，本次最终复审没有重复全套执行。

真实前后台切换、实机与跨进程恢复仍未验收；Render 快照关闭，不承诺重启存活。临时测试房间和浏览器已清理，5177 / 3007 开发服务与未提交 worktree 保留，供用户查看代码和场景。
