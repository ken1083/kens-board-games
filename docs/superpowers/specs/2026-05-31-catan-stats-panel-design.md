# Catan · 终局战绩面板 — 设计文档

> 状态：已批准结构，待评审实现细节。
> 日期：2026-05-31

## 1. 目标

把现有单页滚动的终局战绩面板（`EndGameStats.jsx`）改成 **3 标签** 的面板，并补齐若干新的统计项。结构沿用 brainstorm 中的「方案 C（粗主题）」，但第 1 个标签 `总览` 与当前已实现面板内容完全一致。

非目标（Out of scope）：
- 逐回合 / 时间序列统计、运气期望值（expected-vs-actual pip luck）。
- 直方图以外的新图表类型。
- 跨标签的「高亮单个玩家」联动（方案 B 的混合特性）。

## 2. 现状

`gameState.stats`（对局中累计，`getStateForPlayer` 广播前删除）：
- `diceRolls: [{ d1, d2, total }]` — 每次掷骰，`handleRollDice` 写入。
- `production: { pid → resourceBag }` — **仅骰子产出**，按资源，`produceResources` 写入（已扣银行短缺 / 强盗拦截后真正到手的牌）。

胜利时 `computeFinalStats` 快照成 `gameState.endGameStats`：
- `diceCounts` — 2–12 直方图
- `production` — 复制 `stats.production`
- `vpBreakdown` — 每位玩家 { settlements, cities, longestRoad, largestArmy, devCardVp, total }（按胜利时棋盘重算）

`EndGameStats.jsx` 渲染：胜者横幅 + VP 表 + 直方图 + 产出表（单页）。

## 3. 目标结构

**固定头部（标签栏之上，切换标签时常驻）：** 胜者横幅。
> 这是「总览 = 当前面板」的唯一区别：横幅上提为常驻头部；标签内容保持原样。

### Tab 1 · 总览（与当前面板逐项一致）
- 胜利点构成表（村庄 / 城市 / 最长路 / 最大军团 / 发展卡 VP / 总计）
- 骰子分布直方图（2–12）
- 资源产出统计表（每位玩家 × 5 资源）

不增不减，仅迁入标签。

### Tab 2 · 经济（新）
- **进账 · 卡牌来源**：骰子 / 开局 / 丰收 / 垄断 / 偷取 / 交易 + 合计
- **出账 · 卡牌去向**：道路 / 村庄 / 城市 / 发展卡 / 弃牌 / 被垄断 / 被偷 + 合计
- **交易**：玩家交易 / 银行·港口 次数

> 不重复产出表（在总览）。经济关注卡牌「流动」，与总览的「产出」区分。
> 进账 / 出账是**毛流量**，不构成收支平衡账（手上余牌、被偷等导致两者不相等）——这是预期行为。

### Tab 3 · 冲突（新）
- **强盗**：被挡产出（总数 + 该行展示各资源明细）/ 出骑士 / 偷取他人 / 被偷，最大军团持有者加徽标
- **发展卡**：购买 / 骑士 / 修路 / 丰收 / 垄断 / 胜利点

## 4. 数据模型

`gameState.stats` 新增字段（全部 per-player，键为 `pid`）：

```js
stats: {
  diceRolls: [...],                 // 既有
  production: { pid: bag },          // 既有（骰子产出，按资源）
  blocked:    { pid: bag },          // 新：被强盗挡掉的产出，按资源
  econ: {                            // 新：每位玩家经济计数器
    pid: {
      setupGained: 0,                // 开局第 2 轮发牌（张数）
      yopGained:   0,                // 丰收卡获得（张数）
      monoGained:  0,                // 自己出垄断掠取（张数）
      monoLost:    0,                // 被他人垄断夺走（张数）
      robberTook:  0,                // 偷取他人（张数）= 进账「偷取」& 冲突「偷取他人」
      robberLost:  0,                // 被他人偷走（张数）= 出账「被偷」& 冲突「被偷」
      tradeInCards:0,                // 经由交易换入的牌（张数）= 进账「交易」
      discarded:   0,                // 七点弃牌（张数）= 出账「弃牌」
      build: { road:0, settlement:0, city:0, devCard:0 },  // 建造/买卡支出（张数）
      tradeCount: { player:0, bank:0 },                    // 交易次数
    }
  }
}
```

**规范化原则**：每个事件只递增一个权威计数器；展示表在 `computeFinalStats` 里派生。
例如「偷取」事件只增 `robberTook` / `robberLost`，进账表的「偷取」列与冲突表的「偷取他人」列都读同一个数。

**完全可派生、无需新计数器**：
- 进账「骰子」= `sum(production[pid])`
- 发展卡（购买 / 各类已出 / VP 持有）：由现有 `playedDevCards[]`（出牌时 push 的 cardType）+ `devCards[]`（未出，含 type）+ `knightsPlayed` 派生。
  `bought = playedDevCards.length + devCards.length`；各类已出按 `playedDevCards` 计数；`vp = devCards.filter(VP).length`。

## 5. 引擎挂钩点（Step 1）

| 计数器 | 位置 | 说明 |
|---|---|---|
| `blocked[pid][res] += n` | `produceResources` | 已算出 `blockedRaw[pid][res]`，循环累加即可 |
| `econ[pid].setupGained += 张数` | `grantBootstrapResources` | 第 2 轮发牌总张数 |
| `econ[pid].yopGained += picks.length` | `playYearOfPlenty` | |
| `econ[cur].monoGained += taken`；各受害者 `econ[v].monoLost += n` | `playMonopoly` | |
| `econ[thief].robberTook += 1`；`econ[victim].robberLost += 1` | `handleMoveRobber`（单一目标自动偷）与 `handleStealFrom` 调用 `stealOneCard` 处 | `stealOneCard` 保持纯函数，在调用处计数 |
| `econ[pid].build.{road/settlement/city} += costSum` | `handleBuildRoad/Settlement/City`，`payCost` 之后 | 仅在**付费**分支；`ROAD_BUILDING` 免费路不走 `payCost`，不计支出（正确） |
| `econ[pid].build.devCard += costSum` | `handleBuyDevCard` | |
| `econ[pid].discarded += total` | `handleDiscardCards` | 七点弃牌张数 |
| 交易（接受）：`econ[proposer].tradeInCards += sum(want)`；`econ[responder].tradeInCards += sum(give)`；双方 `tradeCount.player += 1` | `handleRespondTrade` 成交分支 | |
| 银行/港口：`econ[cur].tradeInCards += 1`；`econ[cur].tradeCount.bank += 1` | `handleTradeWithBank` | want 恒为 1 |

> `costSum` = 该费用的资源卡总张数（道路 2 / 村庄 4 / 城市 5 / 发展卡 3）。
> `discarded` 与其它经济计数器同住 `econ`（§4 数据模型已含）。
> `payCost` 本身不计数（它也被银行交易复用）；建造支出在各建造 handler 内、确认走付费路径后递增。

## 6. computeFinalStats 产物（追加）

在既有 `{ diceCounts, production, vpBreakdown }` 基础上追加：

```js
income:  { pid: { dice, setup, yop, mono, steal, trade, total } },
expense: { pid: { road, settlement, city, devCard, discard, mono, stolen, total } },
trade:   { pid: { player, bank } },
robber:  { pid: { blocked: bag, blockedTotal, knights, took, lost } },
dev:     { pid: { bought, knight, road, yop, mono, vp } },
```

派生映射：
- `income.dice = sum(production[pid])`，`income.steal = econ.robberTook`，`income.trade = econ.tradeInCards`，其余取对应 `econ` 字段；`total` 求和。
- `expense.{road,settlement,city,devCard} = econ.build.*`，`expense.discard = econ.discarded`，`expense.mono = econ.monoLost`，`expense.stolen = econ.robberLost`；`total` 求和。
- `robber.knights = player.knightsPlayed`，`took = econ.robberTook`，`lost = econ.robberLost`，`blocked = stats.blocked[pid]`。
- `dev` 由 `playedDevCards + devCards + knightsPlayed` 派生（无 `econ` 依赖）。

## 7. 隐藏信息

`getStateForPlayer` 继续整体删除 `out.stats`（含新字段），对局中不泄漏。所有统计仅在 `END_GAME` 经 `endGameStats` 公开。无新泄漏面。

## 8. UI（Step 2）

`EndGameStats.jsx` 改造：
- 抽出常驻 **胜者头部**（现有横幅逻辑）。
- 标签栏 `总览 / 经济 / 冲突` + 本地 `useState` 选中态。
- `总览` 复用现有 `VpTable / DiceHistogram / ProductionTable`。
- 新增 `经济` 表组件（进账 / 出账 / 交易）与 `冲突` 表组件（强盗 / 发展卡），复用文件内既有 `tableStyle / thStyle / tdStyle / PlayerPill / ResHeaderCell`。
- 视觉对照 `docs/catan-stats-panel-mockup.html`。

数据全部来自 `gameState.endGameStats`，无客户端推导（与现状一致）。

## 9. 测试

**Step 1（引擎，可单测）** — 扩充 `games/catan/backend/engine.stats.test.js`：
- 各计数器在对应 action 后正确递增：开局发牌、丰收、垄断（双方）、偷取（双方）、建造按类支出、弃牌、`blocked` 累加、交易次数与换入张数。
- `getStateForPlayer` 仍删除 `stats`（含新字段）。
- `computeFinalStats` 组装：income/expense 合计正确，dev 派生正确（含 VP 持有、bought = 出 + 留手）。

**Step 2（UI）** — 通过 `previewState.js` 增补一个 `END_GAME` 预览场景手动核对三个标签的渲染（无现成 React 组件测试框架）。

## 10. 交付顺序

1. **Step 1（后端）**：新增 `stats` 字段 + 挂钩 + `computeFinalStats` 追加 + 单测。`endGameStats` 携带更多数据，UI 暂不变。
2. **Step 2（前端）**：`EndGameStats.jsx` 改为标签式并消费新数据 + 预览核对。
