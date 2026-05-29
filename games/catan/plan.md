# Catan (卡坦岛) — 实施计划

> 本文件只列任务清单与每个任务的目标 / 范围 / 触达的文件。
> 具体设计细节（数据结构、算法、UI 交互）留到对应 phase 启动时再讨论。

---

## 0. 架构总则（贯穿所有任务）

- 纯后端驱动状态机；前端只渲染 `gameState` 并发 `sendAction`。
- 六边形坐标采用 axial `(q, r)`，顶点 / 边用 `(q, r, idx)` 三元组寻址。
- 隐藏信息（手牌、发展卡、发展卡牌堆）由 `GameDispatcher.getStateForPlayer` 在广播前过滤。
- 异步打断（弃牌 / 交易询盘）使用阶段栈机制 —— 老阶段挂起，处理完再返回。
- 美术资产全部使用 inline SVG，不引入 PNG / Emoji。

---

## 1. 当前进度盘点

- ✅ `gameSpec.json` —— 2-4 人，CLASSIC 模式
- ✅ `shared/constants.js` —— 资源 / 费用 / 发展卡 / phase 状态机（含 `PHASE_ACTIONS` 白名单 + `phaseStack` 打断帧模型）
- ✅ `shared/rules.js` —— 12 章节完整规则，含 2 人变体（15 VP）说明，并使用 inline-token `{{wood}}` 等图标
- ✅ `getVpToWin(playerCount)` —— 按玩家数返回胜利点目标（2 人 = 15 / 3-4 人 = 10）
- ✅ 跨游戏共用：`platform/web/src/components/game/InlineGlyph.jsx` + `RulesPanel.jsx` 内联 SVG token 解析器
- ✅ 前端 SVG 渲染层（地形 / 海面 / 港口 / 数字标记 / 4 种棋子 / 强盗 · Carved Wood 风格 · 紫色为第 4 玩家色）
- ✅ 共享几何 + 落子规则 (`games/catan/shared/hexGeometry.js` + `placementRules.js`) —— 顶点 / 边规范化、距离规则、道路连通、设置专用规则
- ✅ 前端交互层 + HUD（InteractiveBoard / IntelRail / TurnBanner / BottomDock / BuildMenu / DiscardModal / StealPicker / TradeModal / ResourcePickerModal / RobberDragLayer / Dice / DevCardChip / FlyingCards）
- ✅ 注册表中 `enabled: true`
- ✅ 后端引擎全规则（Phases 1-8）：地图 / 港口生成、开局摆放、回合主循环 + 强盗链、建造、最长路、发展卡 + 最大军团、交易
- ✅ 隐藏信息过滤（Phase 9）：`engine.getStateForPlayer` 脱敏对手手牌 / 发展卡 / 牌堆 / 询盘
- ✅ 后端集成 + 单元测试（`npm test` 全绿，361 用例）
- ✅ 美术资产（Phase 11）：资源卡 `ResourceCard.jsx`、发展卡 `DevCard.jsx`、骰子动画、落子 ghost/hover overlay。奖章已用边框颜色替代
- 📌 Phase 11.5（房间自定义设置）—— 未开始（当前已跳过，按需再做）

---

## 2. Phase 列表

每个 Phase 是一个独立可交付单元，按依赖顺序排列。
启动每个 Phase 前请单独开会确认细节再动手。

---

### Phase 1 · 坐标与几何工具层

**目标** 提供六边形坐标系下所有"邻接 / 包含 / 端点"查询的纯函数库，
后续所有规则校验都建立在此之上。

**范围**
- 顶点 / 边的规范化（同一顶点最多被 3 个 hex 引用，需要统一表示）。
- 顶点的相邻顶点、相邻边、所属 hex 集合。
- 边的两端点、相邻边、所属 hex 集合。
- 距离判定（"两个顶点之间至少隔一条边"用于建造距离规则）。

**触达文件**
- 新增 `games/catan/shared/hexGeometry.js`
- 单元测试 `games/catan/shared/hexGeometry.test.js`（可选）

**交付物** 一组纯函数 + 测试；不改 engine、不改前端。

---

### Phase 2 · 地图与港口生成器

**目标** 给 `initializeGame` 一个能产出合法、平衡的初始棋盘的生成器。

**范围**
- 19 个陆地 hex 随机洗牌（地形 + 数字标记）。
- 平衡约束：相邻 hex 不能同时是 6 / 8（红字）。
- 9 个港口在外圈海面 hex 上的位置 + 类型分配（4 个 3:1 + 5 个 2:1）。
- 强盗初始置于沙漠。

**触达文件**
- `games/catan/backend/engine.js`（替换现有 `generateMap`）
- 可能拆出 `games/catan/backend/mapGenerator.js`

**交付物** `initializeGame` 返回的 `gameState` 含完整的 `map / seaMap / ports / robberHex`，
前端默认 fallback 数据可被服务端真值替代。

---

### Phase 3 · 开局摆放阶段（Setup）

**目标** 实现 `SETUP_ROUND_1` / `SETUP_ROUND_2` 两阶段的摆放流程。

**范围**
- 蛇形顺序（正序 → 逆序）。
- 村庄距离规则（任意两个村庄之间至少隔一条边）。
- 道路必须连接到刚放的村庄。
- 第 2 个村庄相邻 hex 各发 1 张资源（沙漠除外）。
- 第二轮结束后 `phase` 切到 `TURN_START`。

**触达文件**
- `games/catan/backend/engine.js`：`processAction` 增加 `PLACE_SETTLEMENT` / `PLACE_ROAD` 在 setup 下的分支
- 共享：`ACTIONS` 已存在，必要时补充

**交付物** 三人 / 四人对局能完整跑完开局摆放，进入回合阶段。

---

### Phase 4 · 回合主循环（掷骰 + 产出 + 强盗链）

**目标** 实现 `TURN_START → ROLL → (产出 | 强盗链) → MAIN_PHASE → END_TURN` 的完整骨架。

**范围**
- `ROLL_DICE`：2d6，非 7 时按 hex 产出资源。
- 银行耗尽规则：若某资源不够分发给所有应得方，则该资源本轮都不发。
- 7 的强盗链：
  - `WAIT_DISCARD`：手牌 > 7 的玩家各自弃 ⌊一半⌋。
  - `ROBBER_MOVE`：当前玩家移动强盗 + 选择性偷牌（相邻有建筑的对手随机一张）。
- `END_TURN`：推进到下一玩家，清除回合内 flag。

**触达文件**
- `games/catan/backend/engine.js`：`processAction` 大幅扩张
- `games/catan/shared/constants.js`：可能补一些事件 / 错误码

**交付物** 跑得动一个不涉及建造、不涉及发展卡的"骰子 + 强盗"对局。

---

### Phase 5 · 建造（路 / 村 / 城）

**目标** 三种建造动作的校验、扣资源、改 `gameState`、更新分数。

**范围**
- 费用校验、库存校验。
- 道路的连通性 / 不可穿越敌村规则。
- 村庄的距离规则 + 必须挨着自己道路。
- 城市必须升级自己已有村庄；村庄归还库存。
- 计分实时刷新。

**触达文件**
- `games/catan/backend/engine.js`

**交付物** 能在 `MAIN_PHASE` 自由建造，胜利条件先用"村+城分数"判定（最长路 / 最大军团之后接入）。

---

### Phase 6 · 最长路（Longest Road）

**目标** 在每次道路 / 村庄变化后重算最长路归属。

**范围**
- DFS / BFS 求每位玩家最长连续路径长度。
- 敌方在你道路内部交点新建村庄会切断你的连续路 —— 计算时排除。
- 归属规则：首位 ≥ 5 的玩家拿牌；后续严格更长才能抢走，平手不动。
- 计 2 VP，触发胜利重检。

**触达文件**
- `games/catan/backend/engine.js`（接入到建造 / 摆放后的钩子）
- 可能拆出 `games/catan/backend/longestRoad.js`

**交付物** 含切断、转移、平手等 case 的稳定算法 + 测试。

---

### Phase 7 · 发展卡系统

**目标** 25 张发展卡的购买、抽取、出牌、限制。

**范围**
- 牌堆：14 骑士 + 5 VP + 2 修路 + 2 丰收 + 2 垄断；初始洗牌。
- `BUY_DEV_CARD`：扣资源、抽顶张、本回合不能出（VP 除外）。
- `PLAY_DEV_CARD`：一回合最多 1 张非 VP。
  - 骑士：等同强盗链。可以在掷骰前出。
  - 修路：免费 2 段路。
  - 丰收：选 2 张资源。
  - 垄断：指定资源，所有对手交出该种。
- 最大军团（≥ 3 张已出骑士）的归属与转移规则。
- VP 卡终局结算计入。

**触达文件**
- `games/catan/backend/engine.js`
- 可能拆出 `games/catan/backend/devCards.js`

**交付物** 全套发展卡可玩；最大军团能正确转移。

---

### Phase 8 · 交易系统

**目标** 玩家间交易 + 银行 / 港口交易。

**范围**
- `PROPOSE_TRADE`：当前玩家发起 give / want；可定向单人或广播。
- `RESPOND_TRADE`：被询盘方接受 / 拒绝；先接受先成交（或可设计成允许还价）。
- `TRADE_WITH_BANK`：4:1 默认；3:1 / 2:1 需检查港口归属（顶点上有自己的村 / 城）。
- 7 点骰后的强盗链中禁用交易。

**触达文件**
- `games/catan/backend/engine.js`
- 视情况拆出 `games/catan/backend/trade.js`

**交付物** 三人 / 四人能用所有合法手段换牌。

---

### Phase 9 · 隐藏信息过滤

**目标** 把所有应私密的字段挡在广播之外。

**范围**
- `players[*].resources` → 对手只见 `cardCount`。
- `players[*].devCards` → 对手只见未出 / 已出骑士数。
- `devDeck` → 对手只见 `length`。
- `pendingTrade` → 仅参与方可见。
- 集成测试覆盖：从对手视角抓 `gameState`，断言敏感字段被脱敏。

**触达文件**
- `platform/server/src/core/GameDispatcher.js`（`getStateForPlayer` 增加 catan 分支）
- 或者在 `games/catan/backend/engine.js` 暴露一个 `filterStateForPlayer(state, viewerId)` 钩子

**交付物** 在 `index.integration.test.mjs` 中加一组泄漏断言并全绿。

---

### Phase 10 · 前端交互层 ✅ 已完成

**目标** 让 `Board.jsx` 可点 + 提供完整操作面板。

**范围**
- ✅ 落子提示层：根据 `phase` 与当前玩家合法位置高亮顶点 / 边。
- ✅ 操作面板：掷骰按钮、建造选择、买 / 出发展卡、结束回合（BottomDock）。
- ✅ 手牌区：自己看具体牌，他人看张数（IntelRail + BottomDock）。
- ✅ 交易弹窗：发起 / 应答 / 银行兑换（TradeModal）。
- ✅ 弃牌弹窗：手牌 > 7 时强制弹出（DiscardModal）。
- ✅ 强盗移动 + 偷牌目标选择 UI（RobberDragLayer + StealPicker）。
- ✅ 顶部 HUD：当前阶段 / 当前玩家 / 比分 / 胜者结算（TurnBanner + EndGameStats）。
- ✅ **A1 资源飞行动画**：掷骰产出后资源卡从产出 hex 飞向对应玩家的 IntelRail
  卡片。引擎 `handleRollDice` 广播 `gameState.lastProduction = { seq, distributions }`
  （已扣除银行短缺 / 强盗拦截的权威结果），前端 `FlyingCardsLayer` 据此渲染。

**触达文件**
- `games/catan/frontend/Board.jsx`（点击层 + FlyingCards 触发）
- `games/catan/backend/engine.js`（`lastProduction` 字段）
- HUD 组件：`BottomDock / IntelRail / TradeModal / DiscardModal / StealPicker /
  ResourcePickerModal / EndGameStats / RobberDragLayer / FlyingCards / Dice`

**交付物** 完整跑得动一局 3-4 人对局，UI 可达成所有合法操作。✅

---

### Phase 11 · 缺失美术资产 ✅ 基本完成

**目标** 补齐尚未画的 SVG 资产。

**范围**
- ✅ **B1** 5 种资源卡正面 + 卡背（`ResourceCard.jsx`，亮色"实体卡"风格）。
  接入 `ResChip`（手牌）、`FlyingCards`（飞行中卡面）、`ResourcePickerModal`
  （丰收 / 垄断选卡）。TradeModal 的紧凑步进格仍用小图标 `ResGlyph`（卡面在
  22-26px 下不可读）。
- ✅ **B2** 5 种发展卡正面 + 卡背（`DevCard.jsx`）。接入 `DevCardChip`
  （`DevChip` / `DevCardRow`）与 `BottomDock` 的发展卡列。
- ✅ 2 颗骰子的 1-6 面 + 投掷动画（`Dice.jsx` / `AnimatedDie`，早已就位）。
- ✅ **B4(1+2)** 落子提示 ghost 棋子 + hover / 选中态（`InteractiveBoard.jsx`）：
  合法点改为渲染对应棋子（村庄 / 城市 / 道路）的半透明虚影，hover 时实体化 +
  放大 + 白色选中环。城市升级与新建村庄因此一眼可分。
- ❌→ **奖章图标（最长路 / 最大军团）已取消**。改为：持有者的 IntelRail 卡片
  外边框直接用该玩家颜色（见 `PlayerIntelCard` 的 `borderColor`），无需额外徽章。

**说明（卡面 ID 唯一性）**
- `ResourceCardFace` / `DevCardFace` 用 `useId()` 生成每实例唯一的 gradient /
  clipPath id —— 同类卡同时渲染（如城市产 2 张同色卡飞行、手上多张骑士）时避免
  `url(#...)` 引用因首个实例卸载而错乱。

**触达文件**
- 新增 `games/catan/frontend/components/ResourceCard.jsx`、`DevCard.jsx`
- 改 `ResChip / FlyingCards / ResourcePickerModal / DevCardChip / BottomDock /
  InteractiveBoard / IntelRail`

**已完成（前置）**
- `platform/web/src/components/game/InlineGlyph.jsx` 已有 11 个 token：5 种资源 + `road / settlement / city / robber / knight / vp / dice`。规则面板内的小图标已就位。

**交付物** 全游戏视觉自洽，无占位符。✅

---

### Phase 11.5 · 房间自定义设置 (Room Settings)

**目标** 把所有"规则可选项"做成开局前在 Room 页可勾选的设置，由 host 决定，写进 `roomData.settings.catan`，引擎 `initializeGame(players, roomSettings)` 接收。

**范围（候选项清单）**
- 棋盘生成模式：
  - `boardLayout`: `'random'` / `'fixed-beginner'`（默认 `random`）。`fixed-beginner` 使用官方推荐摆法（地形+数字位置印好的图）。
- 随机棋盘的平衡约束（仅当 `boardLayout = random` 生效，可独立勾选）：
  - `redTokensNotAdjacent`: 6/8 不相邻（**官方第 5 版默认开**，默认 `true`）。
  - `redYellowNotAdjacent`: 6/8 + 5/9 也不相邻（民间约束，默认 `false`）。
  - `sameTerrainNotAdjacent`: 同地形 hex 不相邻（民间约束，默认 `false`）。
- 胜利分数覆盖：
  - `vpToWin`: 数字覆盖，默认按玩家数（`getVpToWin`）—— 2 人 = 15，3-4 人 = 10。
- 强盗 / 7 点变体：
  - `robberOnRollOfSeven`: `'standard'` / `'friendly'`（friendly：开局前 N 圈出 7 不动强盗、只跳过）/ `'no-discard'`（永不弃牌）。默认 standard。

**触达文件**
- `games/catan/gameSpec.json`：增加 `settingsSchema` 字段，platform Room 页通用渲染（如已支持），否则在 `platform/web/src/pages/Room.jsx` 加 catan 专用面板（参考其他游戏）。
- `games/catan/backend/engine.js`：`initializeGame(players, settings)` 接收并应用；地图生成器按约束循环重洗。
- `shared/game-registry.js`：暴露默认设置到 Room 页。
- 集成测试加一组覆盖各开关。

**交付物** Host 在 Room 页能勾选并 lock 设置；开局后服务端按勾选行为生效；非 host 只读看到当前设置。

---

### Phase 12 · 集成测试 + 上线

**目标** 在 `platform/server/src/index.integration.test.mjs` 加入 catan 用例，
并把游戏在注册表中开启。

**范围**
- 合成 registry 模式注入 catan 引擎。
- 覆盖：开局摆放、骰子产出、强盗链、建造、最长路转移、发展卡、胜利。
- 隐藏信息脱敏断言。
- 修正 `gameSpec.json` 的 `minPlayers`（设 3 或额外设计 2 人变体）。
- 在 `shared/game-registry.js` 把 `enabled` 改为 `true`。
- 把 `shared/rules.js` 写满规则文案。

**触达文件**
- `platform/server/src/index.integration.test.mjs`
- `games/catan/gameSpec.json`
- `games/catan/shared/rules.js`
- `shared/game-registry.js`

**交付物** `npm test` 全绿，从大厅能看到 Catan 并能完整开局。

---

## 3. 依赖图

```
P1 几何
 ↓
P2 地图  →  P3 摆放
              ↓
            P4 主循环  →  P5 建造  →  P6 最长路
                            ↓             ↓
                         P7 发展卡   ←────┘
                            ↓
                         P8 交易
                            ↓
                         P9 过滤  →  P10 前端  →  P11 美术  →  P11.5 设置  →  P12 上线
```

P1 / P2 可并行起步；P10 / P11 可与后端 phase 部分并行；其他基本串行。

---

## 4. 启动单个 Phase 时再讨论的事

- 数据结构细节（顶点 / 边怎么 key）。
- 算法实现选择（最长路用 DFS 还是迭代）。
- UI 交互细节（点哪里高亮什么）。
- 错误码和 message 文案。
- 是否拆子文件 / 子目录。

每个 Phase 启动前先用一句话确认目标，再讨论上述细节。
