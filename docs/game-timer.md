# 通用游戏 Timer：设计与接入

[文档导航](README.md) · [游戏开发指南](game-development.md) · [Catan Timer 规则](../games/catan/TIMER.md)

## 能力与职责

Timer 是服务器权威的共享倒计时，支持启动、暂停、继续、重置、取消、增加时间和到期通知。第一版每个房间同时运行一个 timer，游戏可以保存暂停的父预算；多人可共享一个截止时间。独立并行玩家 timer、棋钟和正计时尚未实现。

通用层只管理时间和可靠触发。游戏决定何时计时、时长、暂停/恢复策略，以及超时后自动操作、判负或仅提示。例如 Catan 掷骰超时自动掷骰；另一款游戏可在 hook 中选择跳过。没有 hook 时只将 timer 标记 expired，不自动结束回合。

## 状态与函数

`shared/gameTimer.js` 使用可 JSON 序列化的对象，所有时间单位为毫秒：

```js
{ status: 'running', deadlineAt: 81000, remainingMs: null, revision: 0 }
```

状态为 running、paused、expired、cancelled。running 保存服务器 epoch deadline；paused 保存 remainingMs。有效修改增加 revision，使旧调度回调失效。函数同步修改传入对象，create 返回新对象。

| 函数 | 用途 |
| --- | --- |
| `createTimer(durationMs, nowMs = Date.now())` | 启动新预算 |
| `getRemainingMs(timer, nowMs)` | 无副作用查询剩余时间 |
| `pauseTimer(timer, nowMs = Date.now())` | 保存尚未到期的剩余时间 |
| `resumeTimer(timer, nowMs = Date.now())` | 从保存值继续，不获得新预算 |
| `resetTimer(timer, durationMs, nowMs = Date.now())` | 明确替换为完整新预算，可重启已结束 timer |
| `cancelTimer(timer)` | 取消，不调用游戏超时操作 |
| `addTimerTime(timer, deltaMs, nowMs = Date.now())` | running 延后 deadline；paused 增加 remainingMs、保持 paused |
| `expireTimer(timer, nowMs = Date.now())` | 到期时转换一次并返回 true，其余返回 false |

时长和加时量必须为正安全整数，修改操作的 now 为非负安全整数；溢出、字符串、零、负数、NaN、Infinity 拒绝并保持状态。即使服务器回调还未运行，到 deadline 后也不能加时或暂停来绕过超时。expired/cancelled 必须显式 reset 才能重启。

例子：还剩 80 秒时加 30 秒，得到 110 秒；暂停中加 30 秒仍保持暂停，恢复时从增加后的余额开始。这是通用服务器函数，本版没有玩家/房主加时按钮，也没有开放任意客户端加时事件。

## 引擎接入

1. 将共享 timer 放在权威 `gameState.turnTimer`，在初始化时创建或设为 null。
2. 实现既有 `refreshTurnDeadline(gameState, opts)`：按游戏规则切换预算，更新 `turnDeadline` 为运行中 timer 的派生兼容字段，其余状态为 null。禁止分别维护两份权威时间。
3. 如需游戏自动操作，实现可选 `processTimeout(gameState, { rng, nowMs })`，复用正常合法动作处理器，转换后刷新下一份预算；不让客户端裁决超时。
4. 游戏的授权动作可以调用 addTimerTime；之后沿用正常动作的刷新、玩家视图广播、持久化和重新调度。不接受客户端提交完整 timer 或 deadline；谁能加时、何时能加时由该游戏服务端验证。
5. 在 `getStateForPlayer` 输出公开 timer 的副本，过滤游戏内部暂停栈/上下文，检查对手与观战视图。
6. UI 使用 `@hooks/useCountdown`，自行选择样式和位置。返回 `{ secondsLeft, status, isSynced }`；尚无时钟估计时 secondsLeft 为 null。暂停展示固定余额，不靠前端归零发送动作。

```js
/** Derive the public deadline after a game-authorized timer operation. */
function refreshTurnDeadline(state) {
    state.turnDeadline = state.turnTimer?.status === 'running'
        ? state.turnTimer.deadlineAt : null;
}
```

游戏可以用普通数组保存暂停预算；通用层不认识 phase、subphase 或 Catan 常量。Catan 的 stack 实现是游戏策略的例子，不是其他游戏必须复制的框架。

动作和超时 hook 均可返回 `chatMessages: string[]` 与 `privateMessages: { playerIds: string[], text: string }[]`。平台复用同一个私密发送函数，仅发送到指定房间成员的当前 socket，并标记 `isPrivate`。例如自动偷到 WOOD：公开聊天只写“偷取 1 张资源”，具体 WOOD 只通知偷牌者与受害者，不向其他玩家或观战者公开。

## 调度与同步

平台每房间安排一个 `setTimeout`，执行前校验当前房间/state/timer 实例与 revision。加时、重置、restart、dev seed 或销毁后，旧回调不能修改新局。长于 Node timeout 上限的时间分段检查。

正常动作入口先检查 deadline。若本次先结算超时，则拒绝原动作并提示“操作计时已结束，请重试”，避免把旧阶段的操作应用到下一阶段。到期先标记 expired，再调用游戏 hook，单进程内同一次到期最多调用一次。

动作入口取得一次服务器时间，并通过 dispatcher 的 opts.nowMs 传给动作与预算刷新。例如截止为 61000ms、操作在 60999ms 接受，即使处理完成时已经 61000ms，暂停来源预算仍按接受时刻保存 1ms，避免先消耗卡牌后又因时间边界抛错。

无 hook、无下一阶段或失败时不循环安排 0ms timeout。失败提示不暴露引擎私有细节；仍通过玩家投影广播并触发持久化。现有引擎为直接修改状态，不提供事务回滚，因此游戏超时处理器必须先验证再修改。

客户端通过 `CLIENT_EVENTS.SYNC_TIME` 的只读 ACK 取服务器时间，每轮三次采样选最低 RTT，以 `serverNow + RTT / 2` 和 `performance.now()` 建立锚点。多个 countdown 共用采样；连接/重连/回到前台重新取样，在线可见时每 60 秒刷新，最后一个订阅者退出后清理。断线保留估计并标记未同步；网络非对称造成的误差由服务器裁决兜底。

预算的加时、暂停、恢复或阶段切换立即刷新显示，保留既有时钟订阅，不为每次 revision 变化重新采样。新阶段即使 revision 同为 0，也按新 deadline 刷新；关闭 timer 或卸载最后一个使用者仍清理订阅。

只有 running/paused timer 订阅时钟并每秒刷新。expired/cancelled 对象仍可渲染状态与 0 秒，但不继续刷新或采样；显式 reset 为 running 后重新订阅。多个使用者中仅一个 timer 结束时，只清理它自己的订阅，其他使用者继续共用时钟。

dev view/animate 使用明确的本地预览时钟，不能证明多人同步；live 才经过真实服务器 ACK、动作与超时。

## 每个使用 Timer 的游戏必须提供的文档

在该游戏目录提供 `TIMER.md`（已有等价文档可复用），并从该游戏入口及文档导航链接。必须写清：

- 哪些阶段/子步骤计时、默认时长、无限制设置。
- 哪些操作共享预算，何时新建、暂停、继续或取消；至少一个中断例子。
- 每个阶段的超时行为、多人等待和无合法操作的处理。
- 若启用加时：调用者权限、可加的时间、作用于运行还是暂停预算、到期边界。
- 断线、重连、终局与显示同步语义。
- 对应的测试文件与 dev 场景，以及未验证或未支持的行为。

这既是玩家规则说明，也是维护者的游戏策略说明。共享实现由本页负责，具体游戏不能仅链接本页来替代自己的规则文档。首个实例见 [Catan TIMER.md](../games/catan/TIMER.md)。

快照保存沿用部署配置。Render 目前关闭 room snapshots，不承诺房间跨 sleep、restart 或 redeploy 存活。
