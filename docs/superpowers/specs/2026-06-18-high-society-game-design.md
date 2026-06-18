# High Society — 新游戏移植设计

**日期:** 2026-06-18
**状态:** 已批准，待写实现计划
**来源:** 用户提供的本地 demo（`high-society.html` 引擎+UI，`high-society-assets.html` 素材表）

## 1. 背景与目标

把用户做的 High Society（Reiner Knizia 的拍卖/经济卡牌游戏）demo 移植进
OnlineGames 平台，成为 `games/high-society/` 下一个标准游戏模块。

demo 是**纯本地"传递设备"（pass-and-play）游戏，没有 AI/bot**：靠一块 handoff 幕布
（"Keep your remaining money hidden"）在玩家间切换时遮屏，因为**每个玩家剩余的钱是隐藏
信息**。移植的核心是把这个隐私模型从"幕布"换成服务器端 per-viewer redaction，把本地
轮流换成联网真人对真人。

demo 引擎已经很干净：纯函数、clone 后返回新 state、已用可注入种子 RNG（`makeRng`/
`shuffle`）。引擎逻辑可近乎 1:1 搬运，主要工作量在 (a) 服务器端回合/redaction 加固，
(b) React 重写前端。

## 2. 已确认的决策

- **翻牌（REVEAL）= 服务器自动翻牌。** 上一张牌结算后，引擎在同一次 `processAction`
  内紧接着翻出下一张进入下一轮 AUCTION（或 ENDED）。前端永不发 REVEAL 动作。理由：翻牌
  本身没有任何玩家决策，联网下省掉一次无意义往返。
- **不加回合计时器**（第一版）。掉线玩家按项目惯例标记 offline，不阻塞。后续可加。
- **3–5 人，无规则变体（variants）。** 忠实还原 High Society 官方标准规则。注册表条目
  不带 `variants`，房间设置无额外开关。

## 3. 游戏规则（移植自 demo 引擎，第 606–767 行）

- **钱牌（每人一份）:** `MONEY_DECK = [1,2,3,4,6,8,10,12,15,20,25]`（11 张，合计 106）
- **身份牌堆（16 张）:**
  - 10 张 Luxury，面值 1–10
  - 3 张 Prestige（计分 ×2，**绿牌**）
  - Faux Pas（耻辱牌）、Passé（耻辱牌，−5）、Scandale（耻辱牌，计分 ×0.5，**绿牌**）
- **阶段机:** `REVEAL → AUCTION → 结算 → REVEAL → … → ENDED`
- **两种拍卖模式:**
  - **NORMAL**（Luxury / Prestige）：轮流加价或 pass 退出（退出即把已出的钱拿回）。
    最后留在场上的人赢得该牌并支付其出价（钱进弃牌堆）。
  - **REVERSE**（耻辱牌）：第一个 pass 的人**被迫拿走这张坏牌，但其出的钱全额拿回**；
    其他仍在场的玩家**损失各自已出的钱**。拿牌者成为下一轮起始玩家。
- **结算细节:**
  - **Faux Pas:** 拿到时弃掉自己 tableau 里**面值最低的 Luxury**；若当前没有 Luxury，
    则标记 `pendingFauxPas`，作废下一张获得的 Luxury。
  - **第 4 张绿牌**翻出立即结束游戏（3 Prestige + Scandale 共 4 张绿牌）。
- **终局判定（`endGame`）:**
  1. **剩余钱最少的玩家被逐出（cast out），不能获胜**（可能并列多人被逐出）。
  2. 在剩余玩家中比身份分：`Σ Luxury − 5×(Passé 数)`，再 `×2^(Prestige 数)`，
     若持有 Scandale 再 `×0.5`。
  3. 平局依次比：剩余钱多者 → 最高单张 Luxury。
  4. 退化情况：所有人并列最穷 → 无人获胜（`allCastOut`）。

## 4. 模块结构

目录名必须等于 gameSpec `id`（kebab-case），由 `shared/game-registry.test.mjs` 强制。

```
games/high-society/
├── gameSpec.json          # id:"high-society", minPlayers:3, maxPlayers:5,
│                          #   gameModes:["CLASSIC"], defaultMode:"CLASSIC"
├── shared/
│   ├── constants.js       # MONEY_DECK、动作类型、卡牌定义、（事件名若需要）
│   └── rules.js           # rules 导出（注册表 rules 字段）
├── backend/
│   ├── engine.js          # 默认导出实例
│   └── engine.test.js     # 移植 demo 39 单测 + 新增 redaction/回合/自动翻牌
└── frontend/
    ├── index.js           # 默认导出 React 组件
    ├── Board.jsx          # UI（重写素材表 DOM → React）
    └── devScenarios.js    # dev 场景 + 脚本 bot preset
```

## 5. 后端引擎契约

### `initializeGame(players, _roomData = {}, { rng = Math.random } = {})`
- 搬运 demo `initGame`，但：
  - 每个玩家带稳定 `playerId`（UUID），不再用整数 `id`。座位顺序仍用数组下标；
    `active` / `starter` / `highBidder` 内部可用座位下标，但动作边界按 `playerId` 解析。
  - 所有洗牌走注入的 `rng`（seedable-RNG 不变量），默认 `Math.random` 行为不变。
- 返回 `{ gameState }`。`gameState` 字段沿用 demo：`players`(money/bid/tableau/
  pendingFauxPas/castOut)、`deck`、`discard`、`current`、`mode`、`greenCount`、
  `starter`、`active`、`highBid`、`highBidder`、`passed`、`phase`、`log`、`winnerIds`。

### `processAction(gameState, playerId, action)`
- 把 demo `applyAction` 改为**原地修改 `gameState`**（去掉 clone），返回
  `{ success: true }` 或 `{ error: 'reason' }`。
- **服务器端校验（demo 信任 UI，服务器不能信）:**
  - 非 `active` 玩家发 BID/PASS → `{ error: 'NOT_YOUR_TURN' }`。
  - BID：所出的钱必须确实在该玩家 `money` 中；新出价总额必须**严格大于** `highBid`，
    否则 reject。
  - 非法 phase 的动作 → reject。
- **自动翻牌:** `resolveNormalWin` / `resolveReverseTake` 结算后，在同一次
  `processAction` 内调用 `revealNext` 直接进入下一轮 AUCTION 或 ENDED。

### `getStateForPlayer(state, viewerPlayerId)`
- **抹掉**：每个非 viewer 玩家的 `money`（剩余手牌）、牌堆 `deck` 的内容。
- **公开**：`current`、各玩家 `bid`（已摆出的钱）、`tableau`、`highBid`、`highBidder`、
  `passed`、`greenCount`、`mode`、`phase`。
- **例外**：`phase === 'ENDED'` 时不再抹钱——终局要亮牌判定逐出（cast out）。
- 边界：`null`/空 state 原样返回；redaction 对各玩家**形状对称**。

## 6. 前端

- 走项目标准：`useGameState({ roomId, gameId, initialGameState, onBackToLobby,
  onBackToRoom })` 拿实时 state；`useIdentity()` 拿自己的 playerId。
- 动作：`socket.emit('GAME_ACTION', { type:'BID', payload:{ cards:[...] } })`、
  `{ type:'PASS' }`。
- 复用 `high-society-assets.html` 的配色变量与组件样式（status-card、bill 筹码、
  minicard、绿牌宝石标记、pips 进度条、mode-banner、pcard）重写成 React 组件。
- **删除 handoff 幕布**：联网每人一块屏，隐私由服务器 redaction 保证。
- 每个状态变更动作发一条 system 聊天消息（项目 "chat as action log" 约定，
  例："Vivienne 以 27 赢得 Luxury 8"）。
- 可选用 `GameLayout` 三栏外壳（intel rail / board / action panel + chat hub）。

## 7. 注册与测试

- `shared/game-registry.js` 新增条目：`{ ...highSocietySpec, enabled:true,
  backend:{enginePath}, frontend:{componentPath}, rules }`（**无 `variants`**）。
  先以 disabled 注册元数据，引擎+前端就绪后置 `enabled:true`。
- `backend/engine.test.js`：
  - 移植 demo 注释提到的 39 个单测（含官方 Rahul=14 校验）。
  - 新增：redaction 对称性与 ENDED 例外；回合越权（非 active）被拒；BID 非法（钱不在手/
    未严格高过 highBid）被拒；自动翻牌串联正确；REVERSE 模式下钱的归属（拿牌者退款、
    其余人损失）；Faux Pas 两条分支；第 4 张绿牌终局；逐出与平局 tiebreak。
- `devScenarios.js`：用 `seed.replay`（动作脚本，可重放、防漂移）覆盖典型局面：一次
  NORMAL 竞价、一次 REVERSE、一次 Faux Pas、终局逐出。提供 bot `presets` 供 live 模式。
- 把 `high-society` 加入 `platform/web/src/lib/dev/devScenarios.drift.test.mjs`。

## 8. 实现顺序（每步过 `npm test`）

1. gameSpec + constants + rules + 注册表条目（先 disabled）。
2. engine + 全套单测绿 → 置 `enabled:true`。
3. 前端 Board + index + useGameState 接线（遵循 `frontend-change-workflow` skill）。
4. devScenarios + 加入 drift 测试。
5. Playwright 视觉验证（动手前先问用户，按 skill 要求）。

## 9. 非目标（YAGNI）

- 不做 AI/bot 对手（dev 脚本 bot 除外）。
- 不做回合计时器。
- 不做规则变体 / 房间额外开关。
- 不支持非官方人数（仅 3–5 人）。
