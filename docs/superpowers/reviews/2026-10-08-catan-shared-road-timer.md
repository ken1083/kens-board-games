# 2026-10-08 修路共享主预算与终止订阅清理

用户批准仅将 Road Building 改为共享主阶段预算，并落实前一位 reviewer 的 P3 订阅优化。骑士保持独立强盗预算；掷骰 15 秒、弃牌/金矿 30 秒、全部房间时长档位不变。实现位于原 `codex/shared-game-timer` worktree。

## 当前行为

修路仍有自己的操作阶段，但打卡、第一条路和修路完成均使用同一个 main timer 与 deadline。例：主阶段剩 80 秒，修路耗 10 秒后揭金矿；领取期间暂停，领取后剩 70 秒，再修路耗 15 秒，回到主阶段剩 55 秒。

共享主预算在修路中到期，自动处理剩余合法道路，然后结束回合。途中金矿先领取，再继续到期处理；第一条或最后一条路触发金矿、手动或自动领取、空银行与直接获胜均不会重新发放主预算。错误返回交给平台失败路径，避免重复结算循环。

旧版独立 road 帧若有 main 父余额，丢弃 road 并继续已记录的 main，金矿帧和 deadline 保留；仅有 road 记录时，将该唯一余额映射为 main。未记录的历史消耗不反推或追扣。

`useCountdown` 仅为 running/paused timer 保持刷新和时钟订阅。expired/cancelled 仍显示状态与 0 秒，但释放自己的订阅；reset 恢复 running 后重新启用。其他活动使用者继续共用时钟。

## 本轮代码文件

| 文件 | 修改 |
| --- | --- |
| [turnTimer.js](../../../games/catan/backend/turnTimer.js) | ROAD 映射 main、去重预算、兼容旧 road 帧；自动结束回合保留普通处理器错误 |
| [engine.js](../../../games/catan/backend/engine.js) | 到期后完成免费路/金矿/结束回合的连续结算，失败上抛 |
| [useCountdown.js](../../../platform/web/src/hooks/useCountdown.js) | 结束状态停止刷新和自己的采样订阅，reset 恢复 |
| [engine.timerContexts.test.js](../../../games/catan/backend/engine.timerContexts.test.js) | 普通打卡/两路共享、到期、首末道路金矿、旧帧迁移、错误退出、骑士时间边界与暂停加时 |
| [serverClock.test.js](../../../platform/web/src/core/services/serverClock.test.js) | expired/cancelled 无刷新或采样，reset 恢复 |
| [devScenarios.js](../../../games/catan/frontend/devScenarios.js) | timer-interrupt 改为主/修路共享 70 秒，被金矿 30 秒暂停 |
| [variants.js](../../../games/catan/shared/variants.js) | 阶段时限说明明确修路共享和到期处理 |
| [rules.js](../../../games/catan/shared/rules.js) | 修路卡、回合流程与设置说明同步 |

同时更新 [Catan TIMER.md](../../../games/catan/TIMER.md)、[共享接入文档](../../game-timer.md) 与 [Dev Scenarios](../../../DEV_SCENARIOS.md)。本轮新增/修改函数与回调均有功能注释。

## 验证与复审

- 新回归先观察 4 项失败：修路另建预算、共享源预算未到期、expired/cancelled 仍保留订阅；修复后通过。旧嵌套帧迁移另复现了金矿 deadline 被重置，修复后保留同一金矿 timer。
- Node 22.22.0，完整 `npm test`：101 文件 / **1442 项通过**。前端 lint `--max-warnings 0` 通过，生产 build 通过，保留既有大 chunk 提示。
- 新测试组件命名修正后，clock 7 项回归再次通过。函数注释检查、文档 UTF-8/链接与 `git diff --check` 通过。
- 父级隔离 Edge live：金矿真实按钮恢复共享约 70 秒，两次合法普通放路不改 deadline、不额外采样；真实 PLAY_DEV_CARD 在 5 秒主预算下保持 deadline，平台自然到期完成两路并切到下一玩家。
- Live 终止状态通过现有 dev seed 验证：expired/cancelled 释放真实 sampleClock 监听器，reset/running 恢复。无 pageerror/GAME_ERROR，三个测试房间均经 DEV_DESTROY_ROOM ACK 销毁，隔离浏览器已关闭。
- 余额使用直接服务器时间 ACK 校验，诊断 ACK 不计入预算切换采样断言；客户端估计曾有约 240ms 偏差，因此没有将估计时间当作精确服务器时间。

同一 GPT-6.1 Sol、xhigh reviewer `timer_fresh_review_61` 完成只读增量复审：**没有新增 P0/P1/P2/P3 缺陷，原 P3 已解决。** 他独立运行 5 文件 / 66 项目标回归，并额外断言截止前 1ms 的首/末道路金矿、空银行连续结算、不限时及多个活动订阅者的清理/reset。父级 live 结果单独归属父级，他没有重复全套测试、lint/build 或操作开发服务。

真实系统前后台切换、物理设备与跨进程恢复未新增验收。Render 快照仍关闭，不承诺房间跨重启保留。测试入口：[主阶段](http://localhost:5177/dev/catan/timer-main?mode=live) · [修路/金矿共享预算](http://localhost:5177/dev/catan/timer-interrupt?mode=live)；5177/3007 服务保留。

## 与最新 main 整合的验证

Timer 提交为 `cfbe52d`，随后整合 main `bb0ddc7`。操作入口先拒绝观战者，再结算参与者的到期预算；例如观战者发送 BID 不触发结算，已超时参与者发送 MOVE 则先结算并拒绝该操作。前端保留 main 的免费道路防误操作测试，以及 timer 的终局弹窗清理测试。测试夹具同步声明真实参与者和 countdown 使用的 socket mode 契约。

整合结果完整 `npm test`：112 文件 / **1637 项通过**；lint 与 build 通过。重启开发服务后，隔离 Edge 再次通过金矿恢复 70 秒、两条免费路保持 deadline、5 秒真实超时结束回合、结束订阅释放与 reset 恢复，无 pageerror。热更新期间旧诊断脚本导入了独立 socket 模块而观察不到事件；刷新 Vite 模块图后同一检查通过，未修改产品计时行为。

随后本地 main 快进至 `d5cd85c`，包含 timer 主提交 `cfbe52d` 与整合提交 `0c47f0b`。main 原有聊天/其他未提交改动保留；重叠私密通知通过同一 chat pipeline 保存并按原接收者发送，timer 测试不再限制聊天额外的持久化通知次数。恢复这些改动后的完整测试 **115 文件 / 1680 项通过**，lint/build 通过。上述结果区分了已提交 timer 树与保留其他改动后的工作区；未 push 或部署。

会话收尾：设计、实现计划、通用接入、Catan 规则、review 和 dev 场景已存于仓库。剩余多设备原报告与真实前后台验收保留在 [PROBLEMS.md 的 REL-01](../../../PROBLEMS.md#rel-01--catan-多客户端计时不一致)；小于 1 秒显示差异暂不追加优化。并行玩家 timer、棋钟、正计时及玩家/房主加时按钮未包含在本次交付，也未新增为承诺待办。
