# 2026-10-07 通用 Timer 新 reviewer 独立复审

用户要求新开一位 subagent 再独立审查。Reviewer 为新的 GPT-6.1 Sol、xhigh agent `timer_fresh_review_61`，没有继承会话历史，也没有读取此前审查报告。审查范围为 `codex/shared-game-timer` worktree 中相对基线 `5e05498f8d2ff729638880891242815873b96b23` 的全部未提交 timer 修改与新增文件，包括共享契约、平台调度、Catan、前端、测试和文档。

## 结论与发现

没有确认 P0/P1/P2 功能缺陷，整体可进入用户验收与合并决策。本轮只做 review，未实施下面的可选优化，也未提交、合并或部署。

**P3，可选性能优化：结束的 timer 对象仍保持订阅与刷新。**

- 位置：[useCountdown.js](../../../platform/web/src/hooks/useCountdown.js) 的 `enabled = Boolean(timer)`，以及 [serverClock.js](../../../platform/web/src/core/services/serverClock.js) 的 `subscribeServerClock`。
- 具体例子：游戏没有 timeout hook、状态保留 `status: 'expired'` 的 timer 对象时，hook 仍每秒刷新；在线且页面可见时，共享时钟仍每分钟发送三次时间 ACK。结果与计时正确性不受影响，但结束的 timer 不需要持续刷新。
- 最小建议：只在 running/paused 时启用订阅，reset 后重新启用；保留预算变化的立即刷新。本项依据代码路径确认，没有专门做长期网络计数测量。协调者核对了启用条件与采样循环，确认是非阻断建议。

## 已核实的设计与实现

- 共享运算在 deadline 边界拒绝加时，非法输入不修改原状态；暂停与恢复保留余额。
- 动作入口先结算超时，再拒绝旧动作；接受动作的同一个时间戳贯穿 dispatch 与预算刷新。例如截止前 1ms 的合法卡牌中断不会先耗卡、再因重新取时已到期而暂停失败。
- 调度同时检查 handle、room/state/timer 实例与 revision；替换、加时和取消使旧回调失效。无 hook 或 hook 抛错时停止活动计时，广播仍走投影与持久化。
- Catan setup 子步骤、多人等待、骑士来源阶段、修路/金矿嵌套、已过期修路继续、胜利清理和 legacy 已记录预算均有实现与对应回归覆盖。
- 出站状态经过玩家投影；内部预算栈不发给客户端，自动偷牌的具体资源只通知当事人。
- 通用计算不依赖 Catan 常量，没有新增依赖；[通用 Timer 文档](../../game-timer.md) 和 [Catan 规则](../../../games/catan/TIMER.md) 定义接入契约与未来游戏文档要求。

## 本次独立运行的验证

- Node 22.22.0；`npm test`：101 个文件、1433 项通过。
- 前端 lint `--max-warnings 0` 通过；生产 build 通过，保留 503.24 kB chunk 提示。
- `git diff --check HEAD` 通过；基线 HEAD 与分支保持不变。
- 额外 Node assert：加时/暂停/恢复算术、到期拒绝；正常 `PLAY_DEV_CARD → MOVE_ROBBER` 恢复掷骰前及主阶段预算。
- 隔离 Edge、[timer-main live](http://localhost:5177/dev/catan/timer-main?mode=live)：客户端墙钟偏移 ±8 秒不直接拨动倒数；断线显示“约”；重连保留同一 deadline；30 秒自然超时进入下一玩家的 15 秒掷骰阶段。
- [timer-interrupt live](http://localhost:5177/dev/catan/timer-interrupt?mode=live)：实际 Gold 按钮领取后恢复修路 110 秒，两次合法普通 socket 动作放路后恢复主阶段 80 秒。
- 300×650、320×568、568×320、1280×900：无横向溢出，timer 在视口内；无 pageerror 或 GAME_ERROR。

这些结果由新 reviewer 独立执行，没有引用上一轮通过数代替本轮运行。

## 明确保留的范围与限制

- 并行玩家 timer、棋钟、正计时、玩家/房主加时按钮在批准范围外。
- 真实系统前后台切换、物理设备、非对称网络未验证；可见性与迟到 ACK 只有自动测试证据。
- Live 局面使用明确的开发 fixture；免费道路通过普通 socket 动作，不等于自然整局或地图点击验收。
- Legacy 未记录的深层父余额无法精确重建；已记录余额保留，缺失部分使用配置预算。
- Hook 失败后的事务回滚、跨进程 exactly-once 与 Render 房间跨重启保留不在现有保证内。
- 地图标签删去格数的产品文案取舍与 timer 无关；未发现值映射变化，本轮不评判该文案。

Reviewer 没有修改源码、文档、索引、分支或运行中的开发服务。已确认销毁临时房间 RPU1、GZXL、T3E2；首次浏览器脚本因错误期待 `0:30` 显示格式而超时，其上下文已关闭，但未捕获 roomId，可能留下一个全离线临时房间，未删除无法唯一识别的房间。该脚本断言问题不是产品缺陷。
