# Catan 终局战绩面板（分标签 + 扩展统计）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把终局战绩面板改成 `总览 / 经济 / 冲突` 三标签，并新增按来源/去向的经济统计、强盗拦截、偷取、交易、发展卡使用等数据。

**Architecture:** 纯后端驱动。引擎在 `gameState.stats`（对局中累计，广播前整体删除）新增规范化的 per-player 计数器；胜利时 `computeFinalStats` 组装成 `endGameStats` 公开块；前端 `EndGameStats.jsx` 改为标签式渲染。Step 1（引擎+单测）先行，Step 2（前端）后做。

**Tech Stack:** Node ESM 引擎；Vitest 单测；React + inline-style HUD 组件；Vite dev preview 面板。

参考：
- 设计文档 `docs/superpowers/specs/2026-05-31-catan-stats-panel-design.md`
- 视觉稿 `docs/catan-stats-panel-mockup.html`

---

## File Structure

- **Modify** `games/catan/backend/engine.js` — 新增 `emptyEcon()` / `econOf()` 助手；`initializeGame` 增 `stats.blocked` + `stats.econ`；各 action handler 递增计数器；`computeFinalStats` 组装新块。
- **Modify** `games/catan/backend/engine.stats.test.js` — 各计数器单测 + `computeFinalStats` 组装断言 + 新字段脱敏断言。
- **Modify** `games/catan/frontend/components/hud/EndGameStats.jsx` — 改为常驻胜者头部 + 三标签；新增 5 个表组件，复用既有表样式与 `VpTable / DiceHistogram / ProductionTable`。
- **Modify** `games/catan/frontend/previewState.js` — `end-game` 场景的 `endGameStats` 补齐新块以便可视核对。

---

## STEP 1 — 引擎统计（后端 + 单测）

### Task 1: stats 脚手架（助手 + initializeGame）

**Files:**
- Modify: `games/catan/backend/engine.js`
- Test: `games/catan/backend/engine.stats.test.js`

- [ ] **Step 1: 写失败测试** — 追加到 `engine.stats.test.js` 的 `describe('stats · initial state', …)` 内（紧跟既有 `it` 之后）：

```js
    it('initializeGame seeds zeroed blocked + econ for each player', () => {
        const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        for (const p of FOUR_PLAYERS) {
            expect(s.stats.blocked[p.playerId])
                .toEqual({ WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 });
            expect(s.stats.econ[p.playerId]).toEqual({
                setupGained: 0, yopGained: 0, monoGained: 0, monoLost: 0,
                robberTook: 0, robberLost: 0, tradeInCards: 0, discarded: 0,
                build: { road: 0, settlement: 0, city: 0, devCard: 0 },
                tradeCount: { player: 0, bank: 0 },
            });
        }
    });
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test -- engine.stats`
Expected: FAIL（`s.stats.blocked` / `s.stats.econ` 为 undefined）

- [ ] **Step 3: 加助手函数** — 在 `engine.js` 中 `emptyResourceBag()` 函数之后插入：

```js
function emptyEcon() {
    return {
        setupGained: 0,   // 开局第 2 轮发牌（张数）
        yopGained: 0,     // 丰收卡获得
        monoGained: 0,    // 自己垄断掠取
        monoLost: 0,      // 被他人垄断夺走
        robberTook: 0,    // 偷取他人（张数）
        robberLost: 0,    // 被偷（张数）
        tradeInCards: 0,  // 交易换入的牌（张数）
        discarded: 0,     // 七点弃牌（张数）
        build: { road: 0, settlement: 0, city: 0, devCard: 0 },  // 建造/买卡支出
        tradeCount: { player: 0, bank: 0 },                      // 交易次数
    };
}

/** Safe per-player econ accessor — null if stats absent (e.g. preview state). */
function econOf(gameState, pid) {
    return gameState.stats?.econ?.[pid] || null;
}
```

- [ ] **Step 4: 扩展 initializeGame 的 stats 块** — 把现有：

```js
            stats: {
                diceRolls: [],                                    // [{ d1, d2, total }]
                production: Object.fromEntries(                   // pid → resource bag
                    players.map(p => [p.playerId, emptyResourceBag()])
                ),
            },
```

替换为：

```js
            stats: {
                diceRolls: [],                                    // [{ d1, d2, total }]
                production: Object.fromEntries(                   // pid → resource bag
                    players.map(p => [p.playerId, emptyResourceBag()])
                ),
                blocked: Object.fromEntries(                      // pid → robber-blocked production
                    players.map(p => [p.playerId, emptyResourceBag()])
                ),
                econ: Object.fromEntries(                         // pid → economy counters
                    players.map(p => [p.playerId, emptyEcon()])
                ),
            },
```

- [ ] **Step 5: 运行确认通过**

Run: `npm test -- engine.stats`
Expected: PASS

- [ ] **Step 6: 提交**

```bash
git add games/catan/backend/engine.js games/catan/backend/engine.stats.test.js
git commit -m "feat(catan): seed blocked + econ stat counters

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 2: 强盗拦截产出累计（produceResources）

**Files:**
- Modify: `games/catan/backend/engine.js`
- Test: `games/catan/backend/engine.stats.test.js`

- [ ] **Step 1: 写失败测试** — 追加到 `describe('stats · production tracking', …)` 内：

```js
    it('robber-blocked production accumulates into stats.blocked', () => {
        const s = turnStartState();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.robberHex = { q: 0, r: 0 };     // robber parked on the WOOD/6 hex
        engine.processAction(s, 'p0', { type: ACTIONS.ROLL_DICE },
            { rng: seqRng([0.34, 0.34]) });   // → 6
        expect(s.stats.blocked.p0.WOOD).toBe(1);
        expect(s.stats.production.p0.WOOD).toBe(0);
    });
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test -- engine.stats`
Expected: FAIL（`s.stats.blocked.p0.WOOD` 为 0）

- [ ] **Step 3: 在 produceResources 累计 blocked** — 找到 `produceResources` 中 hex 主循环结束后的：

```js
    const suppressed = new Set();
```

在其**之前**插入：

```js
    // Stats: accumulate robber-blocked production (per player, per resource).
    // Not subject to bank suppression — these cards never reached the bank.
    for (const [pid, bag] of Object.entries(blockedRaw)) {
        const dest = gameState.stats?.blocked?.[pid];
        if (!dest) continue;
        for (const [res, n] of Object.entries(bag)) dest[res] += n;
    }

    const suppressed = new Set();
```

- [ ] **Step 4: 运行确认通过**

Run: `npm test -- engine.stats`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add games/catan/backend/engine.js games/catan/backend/engine.stats.test.js
git commit -m "feat(catan): track robber-blocked production in stats.blocked

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 3: 进账来源（开局发牌 / 丰收 / 垄断）

**Files:**
- Modify: `games/catan/backend/engine.js`
- Test: `games/catan/backend/engine.stats.test.js`

- [ ] **Step 1: 写失败测试** — 在文件末尾追加一个新 describe：

```js
describe('stats · income sources', () => {
    function mainPhase() {
        const s = turnStartState();
        s.phase = PHASES.MAIN_PHASE;
        s.turnFlags = { hasRolled: true, devCardPlayed: false };
        return s;
    }

    it('round-2 setup settlement records setupGained = cards granted', () => {
        const s = turnStartState();
        s.phase = PHASES.SETUP_ROUND_2;
        s.pendingSetupRoad = null;
        // vertex 0 of (0,0) touches FOREST(0,0) + FIELDS(0,-1) + MOUNTAINS(1,-1)
        engine.processAction(s, 'p0', {
            type: ACTIONS.PLACE_SETTLEMENT, payload: { q: 0, r: 0, vertex: 0 },
        });
        expect(s.stats.econ.p0.setupGained).toBe(3);
    });

    it('year of plenty records yopGained = 2', () => {
        const s = mainPhase();
        s.players[0].devCards = [{ type: DEV_CARDS.YEAR_OF_PLENTY, boughtThisTurn: false }];
        engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD,
            payload: { cardType: 'YEAR_OF_PLENTY', resources: ['WOOD', 'ORE'] },
        });
        expect(s.stats.econ.p0.yopGained).toBe(2);
    });

    it('monopoly records monoGained for caster and monoLost for victims', () => {
        const s = mainPhase();
        s.players[0].devCards = [{ type: DEV_CARDS.MONOPOLY, boughtThisTurn: false }];
        s.players[1].resources = { WOOD: 3, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[2].resources = { WOOD: 2, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        engine.processAction(s, 'p0', {
            type: ACTIONS.PLAY_DEV_CARD, payload: { cardType: 'MONOPOLY', resource: 'WOOD' },
        });
        expect(s.stats.econ.p0.monoGained).toBe(5);
        expect(s.stats.econ.p1.monoLost).toBe(3);
        expect(s.stats.econ.p2.monoLost).toBe(2);
    });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test -- engine.stats`
Expected: FAIL（三个计数器均为 0）

- [ ] **Step 3a: grantBootstrapResources 记 setupGained** — 把：

```js
    return Object.entries(gained);
}
```

（即 `grantBootstrapResources` 的结尾）替换为：

```js
    const e = econOf(gameState, current.id);
    if (e) {
        for (const n of Object.values(gained)) e.setupGained += n;
    }
    return Object.entries(gained);
}
```

- [ ] **Step 3b: playYearOfPlenty 记 yopGained** — 找到：

```js
    for (const r of picks) {
        gameState.bank[r] -= 1;
        current.resources[r] += 1;
    }
    const parts = picks.map(r => `{{${r.toLowerCase()}}}`);
```

在 `const parts` 之前插入：

```js
    const e = econOf(gameState, current.id);
    if (e) e.yopGained += picks.length;
```

- [ ] **Step 3c: playMonopoly 记 monoGained / monoLost** — 把：

```js
    let taken = 0;
    for (const p of gameState.players) {
        if (p.id === current.id) continue;
        const n = p.resources[res] || 0;
        if (n > 0) {
            p.resources[res] -= n;
            current.resources[res] += n;
            taken += n;
        }
    }
    return {
```

替换为：

```js
    let taken = 0;
    for (const p of gameState.players) {
        if (p.id === current.id) continue;
        const n = p.resources[res] || 0;
        if (n > 0) {
            p.resources[res] -= n;
            current.resources[res] += n;
            taken += n;
            const ve = econOf(gameState, p.id);
            if (ve) ve.monoLost += n;
        }
    }
    const me = econOf(gameState, current.id);
    if (me) me.monoGained += taken;
    return {
```

- [ ] **Step 4: 运行确认通过**

Run: `npm test -- engine.stats`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add games/catan/backend/engine.js games/catan/backend/engine.stats.test.js
git commit -m "feat(catan): track setup / year-of-plenty / monopoly income

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 4: 偷取计数（recordSteal）

**Files:**
- Modify: `games/catan/backend/engine.js`
- Test: `games/catan/backend/engine.stats.test.js`

- [ ] **Step 1: 写失败测试** — 末尾追加：

```js
describe('stats · steals', () => {
    it('single-candidate auto-steal records took/lost', () => {
        const s = turnStartState();
        s.phase = PHASES.MOVE_ROBBER;
        s.robberHex = { q: 1, r: -1 };                 // away from (0,0)
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'blue' });  // p1
        s.players[1].resources = { WOOD: 1, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        engine.processAction(s, 'p0',
            { type: ACTIONS.MOVE_ROBBER, payload: { q: 0, r: 0 } }, { rng: () => 0 });
        expect(s.stats.econ.p0.robberTook).toBe(1);
        expect(s.stats.econ.p1.robberLost).toBe(1);
    });

    it('STEAL_FROM records took/lost', () => {
        const s = turnStartState();
        s.phase = PHASES.MOVE_ROBBER;
        s.pendingSteal = { candidates: ['p1', 'p2'] };
        s.players[1].resources = { WOOD: 2, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        engine.processAction(s, 'p0',
            { type: ACTIONS.STEAL_FROM, payload: { targetId: 'p1' } }, { rng: () => 0 });
        expect(s.stats.econ.p0.robberTook).toBe(1);
        expect(s.stats.econ.p1.robberLost).toBe(1);
    });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test -- engine.stats`
Expected: FAIL（`robberTook` / `robberLost` 为 0）

- [ ] **Step 3a: 加 recordSteal 助手** — 在 `stealOneCard` 函数之后插入：

```js
/** Stats: record a 1-card steal (thief took, victim lost). */
function recordSteal(gameState, thiefId, victimId) {
    const t = econOf(gameState, thiefId);
    if (t) t.robberTook += 1;
    const v = econOf(gameState, victimId);
    if (v) v.robberLost += 1;
}
```

- [ ] **Step 3b: handleMoveRobber 单候选分支** — 把：

```js
    if (candidates.length === 1) {
        stealOneCard(current, candidates[0], rng);
        popPhaseOrMain(gameState);
```

替换为：

```js
    if (candidates.length === 1) {
        stealOneCard(current, candidates[0], rng);
        recordSteal(gameState, current.id, candidates[0].id);
        popPhaseOrMain(gameState);
```

- [ ] **Step 3c: handleStealFrom** — 把：

```js
    stealOneCard(current, victim, rng);
    delete gameState.pendingSteal;
```

替换为：

```js
    stealOneCard(current, victim, rng);
    recordSteal(gameState, current.id, victim.id);
    delete gameState.pendingSteal;
```

- [ ] **Step 4: 运行确认通过**

Run: `npm test -- engine.stats`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add games/catan/backend/engine.js games/catan/backend/engine.stats.test.js
git commit -m "feat(catan): track robber steal counts (took / lost)

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 5: 支出（建造 / 买卡 / 弃牌）

**Files:**
- Modify: `games/catan/backend/engine.js`
- Test: `games/catan/backend/engine.stats.test.js`

> `totalCards(bag)` 已在引擎中定义且函数声明会被提升 —— 直接用它求费用张数（道路 2 / 村庄 4 / 城市 5 / 发展卡 3）。

- [ ] **Step 1: 写失败测试** — 末尾追加：

```js
describe('stats · spending', () => {
    function mainPhase() {
        const s = turnStartState();
        s.phase = PHASES.MAIN_PHASE;
        s.turnFlags = { hasRolled: true, devCardPlayed: false };
        return s;
    }

    it('road build records build.road = 2', () => {
        const s = mainPhase();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });   // connectivity
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 0, WHEAT: 0, ORE: 0 };
        engine.processAction(s, 'p0', { type: ACTIONS.BUILD_ROAD, payload: { q: 0, r: 0, edge: 0 } });
        expect(s.stats.econ.p0.build.road).toBe(2);
    });

    it('settlement build records build.settlement = 4', () => {
        const s = mainPhase();
        s.roads.push({ q: 0, r: 0, edge: 2, color: 'red' });           // ends at vertex 2
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 0 };
        engine.processAction(s, 'p0', { type: ACTIONS.BUILD_SETTLEMENT, payload: { q: 0, r: 0, vertex: 2 } });
        expect(s.stats.econ.p0.build.settlement).toBe(4);
    });

    it('city build records build.city = 5', () => {
        const s = mainPhase();
        s.settlements.push({ q: 0, r: 0, vertex: 0, color: 'red' });
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 2, ORE: 3 };
        engine.processAction(s, 'p0', { type: ACTIONS.BUILD_CITY, payload: { q: 0, r: 0, vertex: 0 } });
        expect(s.stats.econ.p0.build.city).toBe(5);
    });

    it('dev card buy records build.devCard = 3', () => {
        const s = mainPhase();
        s.players[0].resources = { WOOD: 0, BRICK: 0, SHEEP: 1, WHEAT: 1, ORE: 1 };
        engine.processAction(s, 'p0', { type: ACTIONS.BUY_DEV_CARD });
        expect(s.stats.econ.p0.build.devCard).toBe(3);
    });

    it('seven-discard records discarded count', () => {
        const s = turnStartState();
        s.phase = PHASES.WAIT_DISCARD;
        s.pendingDiscards = { p0: 2 };
        s.players[0].resources = { WOOD: 2, BRICK: 1, SHEEP: 0, WHEAT: 0, ORE: 0 };
        engine.processAction(s, 'p0', { type: ACTIONS.DISCARD_CARDS, payload: { discards: { WOOD: 2 } } });
        expect(s.stats.econ.p0.discarded).toBe(2);
    });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test -- engine.stats`
Expected: FAIL（各支出计数器为 0）

- [ ] **Step 3a: handleBuildRoad** — 把：

```js
    if (!isFree) payCost(gameState, current, BUILD_COSTS.ROAD);
    gameState.roads.push({ q, r, edge, color: current.color });
```

替换为：

```js
    if (!isFree) {
        payCost(gameState, current, BUILD_COSTS.ROAD);
        const e = econOf(gameState, current.id);
        if (e) e.build.road += totalCards(BUILD_COSTS.ROAD);
    }
    gameState.roads.push({ q, r, edge, color: current.color });
```

- [ ] **Step 3b: handleBuildSettlement** — 把：

```js
    payCost(gameState, current, BUILD_COSTS.SETTLEMENT);
    gameState.settlements.push({ q, r, vertex, color: current.color });
```

替换为：

```js
    payCost(gameState, current, BUILD_COSTS.SETTLEMENT);
    const e = econOf(gameState, current.id);
    if (e) e.build.settlement += totalCards(BUILD_COSTS.SETTLEMENT);
    gameState.settlements.push({ q, r, vertex, color: current.color });
```

- [ ] **Step 3c: handleBuildCity** — 把：

```js
    payCost(gameState, current, BUILD_COSTS.CITY);
    // Remove the existing settlement (returns to player's stock) and add city.
```

替换为：

```js
    payCost(gameState, current, BUILD_COSTS.CITY);
    const e = econOf(gameState, current.id);
    if (e) e.build.city += totalCards(BUILD_COSTS.CITY);
    // Remove the existing settlement (returns to player's stock) and add city.
```

- [ ] **Step 3d: handleBuyDevCard** — 把：

```js
    payCost(gameState, current, BUILD_COSTS.DEV_CARD);
    const type = gameState.devDeck.shift();
```

替换为：

```js
    payCost(gameState, current, BUILD_COSTS.DEV_CARD);
    const e = econOf(gameState, current.id);
    if (e) e.build.devCard += totalCards(BUILD_COSTS.DEV_CARD);
    const type = gameState.devDeck.shift();
```

- [ ] **Step 3e: handleDiscardCards** — 把：

```js
    delete gameState.pendingDiscards[player.id];

    const messages = [`{{robber}} ${player.name} 弃了 ${required} 张牌`];
```

替换为：

```js
    const e = econOf(gameState, player.id);
    if (e) e.discarded += required;
    delete gameState.pendingDiscards[player.id];

    const messages = [`{{robber}} ${player.name} 弃了 ${required} 张牌`];
```

- [ ] **Step 4: 运行确认通过**

Run: `npm test -- engine.stats`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add games/catan/backend/engine.js games/catan/backend/engine.stats.test.js
git commit -m "feat(catan): track build / dev-buy / discard spending

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 6: 交易计数（银行 / 玩家）

**Files:**
- Modify: `games/catan/backend/engine.js`
- Test: `games/catan/backend/engine.stats.test.js`

- [ ] **Step 1: 写失败测试** — 末尾追加：

```js
describe('stats · trades', () => {
    function mainPhase() {
        const s = turnStartState();
        s.phase = PHASES.MAIN_PHASE;
        s.turnFlags = { hasRolled: true, devCardPlayed: false };
        return s;
    }

    it('bank trade records tradeInCards + tradeCount.bank', () => {
        const s = mainPhase();
        s.players[0].resources = { WOOD: 4, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        engine.processAction(s, 'p0', { type: ACTIONS.TRADE_WITH_BANK, payload: { give: 'WOOD', want: 'ORE' } });
        expect(s.stats.econ.p0.tradeInCards).toBe(1);
        expect(s.stats.econ.p0.tradeCount.bank).toBe(1);
    });

    it('accepted player trade records cards-in + player count for both sides', () => {
        const s = mainPhase();
        s.players[0].resources = { WOOD: 2, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 0 };
        s.players[1].resources = { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 3 };
        s.pendingTrade = { proposerId: 'p0', give: { WOOD: 2 }, want: { ORE: 3 }, targetIds: ['p1'] };
        engine.processAction(s, 'p1', { type: ACTIONS.RESPOND_TRADE, payload: { response: 'accept' } });
        expect(s.stats.econ.p0.tradeInCards).toBe(3);   // proposer received want (ORE×3)
        expect(s.stats.econ.p1.tradeInCards).toBe(2);   // responder received give (WOOD×2)
        expect(s.stats.econ.p0.tradeCount.player).toBe(1);
        expect(s.stats.econ.p1.tradeCount.player).toBe(1);
    });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test -- engine.stats`
Expected: FAIL（交易计数器为 0）

- [ ] **Step 3a: handleTradeWithBank** — 把：

```js
    current.resources[give] -= ratio;
    gameState.bank[give] += ratio;
    current.resources[want] += 1;
    gameState.bank[want] -= 1;

    return {
        success: true,
        chatMessages: [
            `{{dice}} ${current.name} 与银行换牌：{{${give.toLowerCase()}}}×${ratio} → {{${want.toLowerCase()}}}×1 (${ratio}:1)`,
        ],
    };
```

替换为：

```js
    current.resources[give] -= ratio;
    gameState.bank[give] += ratio;
    current.resources[want] += 1;
    gameState.bank[want] -= 1;

    const e = econOf(gameState, current.id);
    if (e) { e.tradeInCards += 1; e.tradeCount.bank += 1; }

    return {
        success: true,
        chatMessages: [
            `{{dice}} ${current.name} 与银行换牌：{{${give.toLowerCase()}}}×${ratio} → {{${want.toLowerCase()}}}×1 (${ratio}:1)`,
        ],
    };
```

- [ ] **Step 3b: handleRespondTrade（成交分支）** — 把：

```js
    transferBag(proposer, responder, trade.give);
    transferBag(responder, proposer, trade.want);
    delete gameState.pendingTrade;
```

替换为：

```js
    transferBag(proposer, responder, trade.give);
    transferBag(responder, proposer, trade.want);
    const pe = econOf(gameState, proposer.id);
    if (pe) { pe.tradeInCards += totalCards(trade.want); pe.tradeCount.player += 1; }
    const re = econOf(gameState, responder.id);
    if (re) { re.tradeInCards += totalCards(trade.give); re.tradeCount.player += 1; }
    delete gameState.pendingTrade;
```

- [ ] **Step 4: 运行确认通过**

Run: `npm test -- engine.stats`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add games/catan/backend/engine.js games/catan/backend/engine.stats.test.js
git commit -m "feat(catan): track bank + player trade counts and cards-in

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

### Task 7: computeFinalStats 组装 + 脱敏断言

**Files:**
- Modify: `games/catan/backend/engine.js`
- Test: `games/catan/backend/engine.stats.test.js`

- [ ] **Step 1: 写失败测试** — 末尾追加：

```js
describe('stats · endGameStats assembly', () => {
    it('assembles income/expense/trade/robber/dev from econ + blocked', () => {
        const s = turnStartState();
        s.phase = PHASES.MAIN_PHASE;
        s.turnFlags = { hasRolled: true, devCardPlayed: false };

        // Seed p1's stats — must survive untouched into endGameStats.
        s.stats.econ.p1 = {
            setupGained: 3, yopGained: 2, monoGained: 5, monoLost: 1,
            robberTook: 4, robberLost: 2, tradeInCards: 7, discarded: 6,
            build: { road: 8, settlement: 12, city: 10, devCard: 9 },
            tradeCount: { player: 5, bank: 3 },
        };
        s.stats.blocked.p1 = { WOOD: 2, BRICK: 0, SHEEP: 0, WHEAT: 1, ORE: 0 };
        s.stats.production.p1 = { WOOD: 10, BRICK: 5, SHEEP: 0, WHEAT: 8, ORE: 0 };  // dice = 23
        s.players[1].knightsPlayed = 4;
        s.players[1].playedDevCards = ['KNIGHT', 'KNIGHT', 'KNIGHT', 'KNIGHT', 'MONOPOLY'];
        s.players[1].devCards = [{ type: 'VP', boughtThisTurn: false }];

        // p0 wins by building a settlement (score 9 → 10) — doesn't touch p1's stats.
        s.players[0].score = 9;
        s.players[0].resources = { WOOD: 1, BRICK: 1, SHEEP: 1, WHEAT: 1, ORE: 0 };
        s.roads.push({ q: 0, r: 0, edge: 2, color: 'red' });
        engine.processAction(s, 'p0', {
            type: ACTIONS.BUILD_SETTLEMENT, payload: { q: 0, r: 0, vertex: 2 },
        });

        expect(s.phase).toBe(PHASES.END_GAME);
        const st = s.endGameStats;
        expect(st.income.p1).toEqual({ dice: 23, setup: 3, yop: 2, mono: 5, steal: 4, trade: 7, total: 44 });
        expect(st.expense.p1).toEqual({ road: 8, settlement: 12, city: 10, devCard: 9, discard: 6, mono: 1, stolen: 2, total: 48 });
        expect(st.trade.p1).toEqual({ player: 5, bank: 3 });
        expect(st.robber.p1).toEqual({
            blocked: { WOOD: 2, BRICK: 0, SHEEP: 0, WHEAT: 1, ORE: 0 },
            blockedTotal: 3, knights: 4, took: 4, lost: 2,
        });
        expect(st.dev.p1).toEqual({ bought: 6, knight: 4, road: 0, yop: 0, mono: 1, vp: 1 });
    });

    it('getStateForPlayer still drops the (now larger) stats object', () => {
        const s = engine.initializeGame(FOUR_PLAYERS, {}, { rng: () => 0 });
        s.stats.econ.p0.robberTook = 3;
        s.stats.blocked.p0.WOOD = 2;
        const view = engine.getStateForPlayer(s, 'p0');
        expect(view.stats).toBeUndefined();
    });
});
```

- [ ] **Step 2: 运行确认失败**

Run: `npm test -- engine.stats`
Expected: FAIL（`st.income` 等为 undefined）

- [ ] **Step 3: 扩展 computeFinalStats** — 把函数结尾：

```js
    return { diceCounts, production, vpBreakdown };
}
```

替换为：

```js
    const econ = gameState.stats?.econ || {};
    const blocked = gameState.stats?.blocked || {};
    const income = {};
    const expense = {};
    const trade = {};
    const robber = {};
    const dev = {};
    const countType = (arr, t) => arr.filter(c => (c?.type || c) === t).length;

    for (const p of gameState.players) {
        const e = econ[p.id] || emptyEcon();
        const dice = Object.values(production[p.id] || emptyResourceBag())
            .reduce((a, b) => a + b, 0);

        const inc = {
            dice, setup: e.setupGained, yop: e.yopGained,
            mono: e.monoGained, steal: e.robberTook, trade: e.tradeInCards,
        };
        inc.total = inc.dice + inc.setup + inc.yop + inc.mono + inc.steal + inc.trade;
        income[p.id] = inc;

        const exp = {
            road: e.build.road, settlement: e.build.settlement,
            city: e.build.city, devCard: e.build.devCard,
            discard: e.discarded, mono: e.monoLost, stolen: e.robberLost,
        };
        exp.total = exp.road + exp.settlement + exp.city + exp.devCard
            + exp.discard + exp.mono + exp.stolen;
        expense[p.id] = exp;

        trade[p.id] = { player: e.tradeCount.player, bank: e.tradeCount.bank };

        const blk = blocked[p.id] || emptyResourceBag();
        robber[p.id] = {
            blocked: { ...blk },
            blockedTotal: Object.values(blk).reduce((a, b) => a + b, 0),
            knights: p.knightsPlayed || 0,
            took: e.robberTook,
            lost: e.robberLost,
        };

        const played = p.playedDevCards || [];
        const hand = p.devCards || [];
        dev[p.id] = {
            bought: played.length + hand.length,
            knight: countType(played, DEV_CARDS.KNIGHT),
            road: countType(played, DEV_CARDS.ROAD_BUILDING),
            yop: countType(played, DEV_CARDS.YEAR_OF_PLENTY),
            mono: countType(played, DEV_CARDS.MONOPOLY),
            vp: countType(hand, DEV_CARDS.VP),
        };
    }

    return { diceCounts, production, vpBreakdown, income, expense, trade, robber, dev };
}
```

- [ ] **Step 4: 运行确认通过 + 跑全套**

Run: `npm test -- engine.stats`
Expected: PASS

Run: `npm test`
Expected: 全绿（既有用例 + 新增用例）

- [ ] **Step 5: 提交**

```bash
git add games/catan/backend/engine.js games/catan/backend/engine.stats.test.js
git commit -m "feat(catan): assemble income/expense/trade/robber/dev in endGameStats

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## STEP 2 — 前端标签面板

### Task 8: EndGameStats 改为三标签 + 预览核对

**Files:**
- Modify: `games/catan/frontend/components/hud/EndGameStats.jsx`
- Modify: `games/catan/frontend/previewState.js`

- [ ] **Step 1: 重写 EndGameStats.jsx** — 用以下完整内容替换整个文件：

```jsx
// ─────────────────────────────────────────────────────────────────────────
// Catan · EndGameStats overlay (tabbed)
// ─────────────────────────────────────────────────────────────────────────
// Persistent winner header + 3 tabs:
//   总览 — VP breakdown / dice histogram / production-by-resource (unchanged)
//   经济 — income by source / expense by sink / trade counts
//   冲突 — robber (blocked / knights / steals) / dev-card usage
//
// All values come from gameState.endGameStats (engine-computed at victory).
// New blocks (income/expense/trade/robber/dev) default to {} so older
// snapshots without them still render the 总览 tab cleanly.

import React, { useState } from 'react';
import { HUD_PALETTE, PLAYER_COLORS } from '../theme.js';
import { RES_LIST, RES_COLORS, ResGlyph, RES_LABEL_CH } from '../resources.jsx';
import { PHASES } from '../../../shared/constants.js';
import { overlay, modalBox } from './modalStyles.js';

const TABS = [
    { key: 'overview', label: '总览' },
    { key: 'economy',  label: '经济' },
    { key: 'conflict', label: '冲突' },
];

export default function EndGameStats({ gameState, onClose }) {
    const [tab, setTab] = useState('overview');
    if (gameState?.phase !== PHASES.END_GAME) return null;
    const stats = gameState.endGameStats;
    if (!stats) return null;

    const winner = gameState.players.find(p => p.id === gameState.winnerId);
    const wColor = winner ? PLAYER_COLORS[winner.color] : PLAYER_COLORS.red;

    return (
        <div style={overlay}>
            <div style={{
                ...modalBox(winner?.color),
                minWidth: 560, maxWidth: 760, maxHeight: '88vh',
                display: 'flex', flexDirection: 'column',
            }}>
                <WinnerHeader winner={winner} wColor={wColor} onClose={onClose} />

                <div style={tabBarStyle}>
                    {TABS.map(t => (
                        <button key={t.key} type="button" onClick={() => setTab(t.key)} style={tabBtn(t.key === tab)}>
                            {t.label}
                        </button>
                    ))}
                </div>

                <div style={{ overflowY: 'auto', paddingTop: 16 }}>
                    {tab === 'overview' && <OverviewTab gameState={gameState} stats={stats} />}
                    {tab === 'economy'  && <EconomyTab  gameState={gameState} stats={stats} />}
                    {tab === 'conflict' && <ConflictTab gameState={gameState} stats={stats} />}
                </div>
            </div>
        </div>
    );
}

// ─── Header + tabs ───────────────────────────────────────────────────────

function WinnerHeader({ winner, wColor, onClose }) {
    return (
        <div style={{
            display: 'flex', alignItems: 'center', gap: 14,
            paddingBottom: 14, borderBottom: `2px solid ${HUD_PALETTE.rule}`,
        }}>
            <div style={{
                width: 48, height: 48, borderRadius: '50%',
                background: wColor.soft, border: `3px solid ${wColor.fill}`, color: wColor.ink,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 800, fontSize: 18,
            }}>{(winner?.name || '?')[0]}</div>
            <div>
                <div style={{
                    fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase',
                    color: HUD_PALETTE.inkSoft, fontWeight: 700,
                }}>游戏结束</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: wColor.fill }}>
                    {winner?.name} 获胜
                </div>
            </div>
            {onClose && (
                <button type="button" onClick={onClose} aria-label="Close" style={{
                    marginLeft: 'auto', background: 'transparent', border: 'none',
                    fontSize: 22, color: HUD_PALETTE.inkSoft, cursor: 'pointer',
                    lineHeight: 1, padding: 4,
                }}>×</button>
            )}
        </div>
    );
}

// ─── Tabs ──────────────────────────────────────────────────────────────────

function OverviewTab({ gameState, stats }) {
    const diceCounts = stats.diceCounts || {};
    const totalRolls = Object.values(diceCounts).reduce((a, b) => a + b, 0);
    const maxRollCount = Math.max(1, ...Object.values(diceCounts));
    return (
        <>
            <SectionHeader>胜利点构成</SectionHeader>
            <VpTable gameState={gameState} stats={stats} />
            <SectionHeader style={{ marginTop: 18 }}>
                骰子分布 <Faint>(共 {totalRolls} 次)</Faint>
            </SectionHeader>
            <DiceHistogram diceCounts={diceCounts} max={maxRollCount} />
            <SectionHeader style={{ marginTop: 18 }}>资源产出统计</SectionHeader>
            <ProductionTable gameState={gameState} stats={stats} />
        </>
    );
}

function EconomyTab({ gameState, stats }) {
    return (
        <>
            <SectionHeader>进账 · 卡牌来源</SectionHeader>
            <CountTable gameState={gameState} data={stats.income || {}}
                cols={[['dice', '骰子'], ['setup', '开局'], ['yop', '丰收'], ['mono', '垄断'], ['steal', '偷取'], ['trade', '交易']]}
                totalKey="total" />
            <SectionHeader style={{ marginTop: 18 }}>出账 · 卡牌去向</SectionHeader>
            <CountTable gameState={gameState} data={stats.expense || {}}
                cols={[['road', '道路'], ['settlement', '村庄'], ['city', '城市'], ['devCard', '发展卡'], ['discard', '弃牌'], ['mono', '被垄断'], ['stolen', '被偷']]}
                totalKey="total" />
            <SectionHeader style={{ marginTop: 18 }}>交易</SectionHeader>
            <CountTable gameState={gameState} data={stats.trade || {}}
                cols={[['player', '玩家交易'], ['bank', '银行·港口']]}
                computedTotal={row => (row.player || 0) + (row.bank || 0)} />
        </>
    );
}

function ConflictTab({ gameState, stats }) {
    return (
        <>
            <SectionHeader>强盗与军团</SectionHeader>
            <RobberTable gameState={gameState} robber={stats.robber || {}}
                largestArmyId={gameState.largestArmy?.holderId} />
            <SectionHeader style={{ marginTop: 18 }}>发展卡</SectionHeader>
            <CountTable gameState={gameState} data={stats.dev || {}}
                cols={[['bought', '购买'], ['knight', '骑士'], ['road', '修路'], ['yop', '丰收'], ['mono', '垄断'], ['vp', '胜利点']]}
                strongFirst />
        </>
    );
}

// ─── Generic count table ─────────────────────────────────────────────────
// cols: [key, label][]. Optional total via totalKey (read from row) or
// computedTotal(row). strongFirst bolds the first numeric column (e.g. 购买).

function CountTable({ gameState, data, cols, totalKey, computedTotal, strongFirst }) {
    const showTotal = !!totalKey || !!computedTotal;
    return (
        <table style={tableStyle}>
            <thead>
                <tr>
                    <th style={thStyle}>玩家</th>
                    {cols.map(([k, label]) => (
                        <th key={k} style={{ ...thStyle, textAlign: 'right' }}>{label}</th>
                    ))}
                    {showTotal && <th style={{ ...thStyle, textAlign: 'right' }}>合计</th>}
                </tr>
            </thead>
            <tbody>
                {gameState.players.map(p => {
                    const row = data[p.id] || {};
                    const total = computedTotal ? computedTotal(row) : row[totalKey];
                    return (
                        <tr key={p.id}>
                            <td style={tdStyle}><PlayerPill player={p} /></td>
                            {cols.map(([k], i) => (
                                <td key={k} style={{ ...numTd, fontWeight: (strongFirst && i === 0) ? 800 : 500 }}>
                                    {row[k] || 0}
                                </td>
                            ))}
                            {showTotal && <td style={{ ...numTd, fontWeight: 800 }}>{total || 0}</td>}
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

function RobberTable({ gameState, robber, largestArmyId }) {
    return (
        <table style={tableStyle}>
            <thead>
                <tr>
                    <th style={thStyle}>玩家</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>被挡产出</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>出骑士</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>偷取他人</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>被偷</th>
                </tr>
            </thead>
            <tbody>
                {gameState.players.map(p => {
                    const b = robber[p.id] || {};
                    const blk = b.blocked || {};
                    const detail = RES_LIST.filter(r => (blk[r] || 0) > 0)
                        .map(r => `${RES_LABEL_CH[r]}${blk[r]}`).join(' ');
                    return (
                        <tr key={p.id}>
                            <td style={tdStyle}><PlayerPill player={p} /></td>
                            <td style={numTd}>
                                {b.blockedTotal || 0}
                                {detail && <span style={{ color: HUD_PALETTE.inkSoft, fontWeight: 500 }}> ({detail})</span>}
                            </td>
                            <td style={numTd}>
                                {b.knights || 0}
                                {largestArmyId === p.id && <span style={chipStyle}>最大军团</span>}
                            </td>
                            <td style={numTd}>{b.took || 0}</td>
                            <td style={numTd}>{b.lost || 0}</td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

// ─── Overview sub-components (unchanged behaviour) ─────────────────────────

function SectionHeader({ children, style }) {
    return (
        <div style={{
            fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase',
            color: HUD_PALETTE.inkSoft, fontWeight: 700,
            borderBottom: `1.5px solid ${HUD_PALETTE.rule}`,
            paddingBottom: 4, marginBottom: 8,
            ...style,
        }}>{children}</div>
    );
}

function Faint({ children }) {
    return (
        <span style={{ color: HUD_PALETTE.inkSoft, fontWeight: 500, textTransform: 'none' }}>
            {children}
        </span>
    );
}

function PlayerPill({ player }) {
    const p = PLAYER_COLORS[player.color] || PLAYER_COLORS.red;
    return (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <div style={{
                width: 14, height: 14, borderRadius: '50%',
                background: p.fill, border: `1.5px solid ${p.ink}`,
            }} />
            <span style={{ fontWeight: 700, color: HUD_PALETTE.ink }}>{player.name}</span>
        </div>
    );
}

function VpTable({ gameState, stats }) {
    const cols = [
        { key: 'settlements', label: '村庄' },
        { key: 'cities',      label: '城市' },
        { key: 'longestRoad', label: '最长路' },
        { key: 'largestArmy', label: '最大军团' },
        { key: 'devCardVp',   label: '发展卡 VP' },
        { key: 'total',       label: '总计', strong: true },
    ];
    return (
        <table style={tableStyle}>
            <thead>
                <tr>
                    <th style={thStyle}>玩家</th>
                    {cols.map(c => (
                        <th key={c.key} style={{ ...thStyle, textAlign: 'right' }}>{c.label}</th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {gameState.players.map(p => {
                    const b = stats.vpBreakdown[p.id] || {};
                    const isWinner = p.id === gameState.winnerId;
                    return (
                        <tr key={p.id} style={isWinner ? winnerRowStyle : null}>
                            <td style={tdStyle}><PlayerPill player={p} /></td>
                            {cols.map(c => (
                                <td key={c.key} style={{
                                    ...tdStyle, textAlign: 'right',
                                    fontWeight: c.strong ? 800 : 500,
                                    fontVariantNumeric: 'tabular-nums',
                                }}>
                                    {b[c.key] || 0}
                                </td>
                            ))}
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

function DiceHistogram({ diceCounts, max }) {
    const values = [];
    for (let n = 2; n <= 12; n++) values.push(n);
    return (
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 100, marginTop: 6 }}>
            {values.map(n => {
                const count = diceCounts[n] || 0;
                const height = max > 0 ? Math.max(2, (count / max) * 80) : 2;
                const isCommon = n === 6 || n === 8;
                return (
                    <div key={n} style={{
                        flex: 1, display: 'flex', flexDirection: 'column',
                        alignItems: 'center', gap: 4,
                    }}>
                        <div style={{
                            fontSize: 11, fontWeight: 700,
                            color: isCommon ? HUD_PALETTE.accent : HUD_PALETTE.ink,
                            fontVariantNumeric: 'tabular-nums',
                        }}>{count}</div>
                        <div style={{
                            width: '100%', height,
                            background: isCommon ? HUD_PALETTE.accent : HUD_PALETTE.ink,
                            borderRadius: '3px 3px 0 0', transition: 'height 0.3s',
                        }} />
                        <div style={{
                            fontSize: 11, fontWeight: 700,
                            color: isCommon ? HUD_PALETTE.accent : HUD_PALETTE.inkSoft,
                            fontVariantNumeric: 'tabular-nums',
                        }}>{n}</div>
                    </div>
                );
            })}
        </div>
    );
}

function ProductionTable({ gameState, stats }) {
    return (
        <table style={tableStyle}>
            <thead>
                <tr>
                    <th style={thStyle}>玩家</th>
                    {RES_LIST.map(r => (
                        <th key={r} style={{ ...thStyle, textAlign: 'center' }}>
                            <ResHeaderCell resource={r} />
                        </th>
                    ))}
                    <th style={{ ...thStyle, textAlign: 'right' }}>总计</th>
                </tr>
            </thead>
            <tbody>
                {gameState.players.map(p => {
                    const bag = stats.production[p.id] || {};
                    const total = RES_LIST.reduce((a, r) => a + (bag[r] || 0), 0);
                    return (
                        <tr key={p.id}>
                            <td style={tdStyle}><PlayerPill player={p} /></td>
                            {RES_LIST.map(r => (
                                <td key={r} style={{ ...tdStyle, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>
                                    {bag[r] || 0}
                                </td>
                            ))}
                            <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                                {total}
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

function ResHeaderCell({ resource }) {
    const c = RES_COLORS[resource];
    return (
        <div title={RES_LABEL_CH[resource]} style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 24, height: 24, borderRadius: 5,
            background: HUD_PALETTE.cream, border: `1.5px solid ${HUD_PALETTE.rule}`,
        }}>
            <svg viewBox="-7 -7 14 14" width="16" height="16">
                <ResGlyph resource={resource} color={c} size={1.1} />
            </svg>
        </div>
    );
}

// ─── Shared styles ─────────────────────────────────────────────────────────

const tabBarStyle = {
    display: 'flex', gap: 4,
    borderBottom: `2px solid ${HUD_PALETTE.rule}`, marginTop: 4,
};
function tabBtn(active) {
    return {
        cursor: 'pointer', border: 'none', background: 'transparent', fontFamily: 'inherit',
        padding: '8px 16px', fontSize: 13, fontWeight: 700,
        color: active ? HUD_PALETTE.ink : HUD_PALETTE.inkSoft,
        borderBottom: active ? `2px solid ${HUD_PALETTE.accent}` : '2px solid transparent',
        marginBottom: -2,
    };
}

const tableStyle = { width: '100%', borderCollapse: 'collapse', fontSize: 13, color: HUD_PALETTE.ink };
const thStyle = {
    padding: '6px 8px', fontSize: 10, fontWeight: 700, letterSpacing: 0.5, textTransform: 'uppercase',
    color: HUD_PALETTE.inkSoft, borderBottom: `1px solid ${HUD_PALETTE.rule}`, textAlign: 'left',
};
const tdStyle = { padding: '6px 8px', borderBottom: `1px solid ${HUD_PALETTE.paperDeep}` };
const numTd = { ...tdStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums' };
const winnerRowStyle = { background: 'rgba(255, 220, 130, 0.18)' };
const chipStyle = {
    display: 'inline-block', marginLeft: 6, padding: '1px 6px', borderRadius: 5,
    background: HUD_PALETTE.cream, border: `1px solid ${HUD_PALETTE.rule}`,
    fontSize: 10, fontWeight: 700,
};
```

- [ ] **Step 2: 给 end-game 预览补新统计块** — 在 `games/catan/frontend/previewState.js` 的 `endGame(...)` 函数里，把：

```js
    const vpBreakdown = {
        [A]:          { settlements: 2, cities: 4, longestRoad: 0, largestArmy: 2, devCardVp: 1, total: 9 },
        [B]:          { settlements: 3, cities: 2, longestRoad: 2, largestArmy: 0, devCardVp: 0, total: 7 },
        'preview-p3': { settlements: 3, cities: 2, longestRoad: 0, largestArmy: 0, devCardVp: 0, total: 5 },
        'preview-p4': { settlements: 2, cities: 4, longestRoad: 0, largestArmy: 0, devCardVp: 0, total: 6 },
    };
```

之后（在 `// p0: 2 settlements …` 注释之前）插入：

```js
    const income = {
        [A]:          { dice: 46, setup: 3, yop: 0, mono: 0, steal: 5, trade: 8, total: 62 },
        [B]:          { dice: 33, setup: 4, yop: 0, mono: 6, steal: 3, trade: 6, total: 52 },
        'preview-p3': { dice: 28, setup: 4, yop: 0, mono: 0, steal: 2, trade: 4, total: 38 },
        'preview-p4': { dice: 27, setup: 3, yop: 0, mono: 0, steal: 1, trade: 5, total: 36 },
    };
    const expense = {
        [A]:          { road: 12, settlement: 8,  city: 10, devCard: 9, discard: 5, mono: 0, stolen: 3, total: 47 },
        [B]:          { road: 10, settlement: 12, city: 5,  devCard: 6, discard: 4, mono: 0, stolen: 4, total: 41 },
        'preview-p3': { road: 14, settlement: 12, city: 5,  devCard: 3, discard: 6, mono: 5, stolen: 2, total: 47 },
        'preview-p4': { road: 8,  settlement: 8,  city: 10, devCard: 3, discard: 3, mono: 1, stolen: 2, total: 35 },
    };
    const trade = {
        [A]:          { player: 5, bank: 3 },
        [B]:          { player: 4, bank: 4 },
        'preview-p3': { player: 3, bank: 5 },
        'preview-p4': { player: 2, bank: 2 },
    };
    const robber = {
        [A]:          { blocked: { WOOD: 2, BRICK: 0, SHEEP: 0, WHEAT: 1, ORE: 0 }, blockedTotal: 3, knights: 3, took: 5, lost: 3 },
        [B]:          { blocked: { WOOD: 0, BRICK: 1, SHEEP: 2, WHEAT: 0, ORE: 0 }, blockedTotal: 3, knights: 0, took: 3, lost: 4 },
        'preview-p3': { blocked: { WOOD: 0, BRICK: 0, SHEEP: 0, WHEAT: 0, ORE: 2 }, blockedTotal: 2, knights: 1, took: 2, lost: 2 },
        'preview-p4': { blocked: { WOOD: 1, BRICK: 0, SHEEP: 1, WHEAT: 0, ORE: 0 }, blockedTotal: 2, knights: 0, took: 1, lost: 2 },
    };
    const dev = {
        [A]:          { bought: 4, knight: 3, road: 0, yop: 0, mono: 0, vp: 1 },
        [B]:          { bought: 1, knight: 0, road: 0, yop: 0, mono: 1, vp: 0 },
        'preview-p3': { bought: 0, knight: 0, road: 0, yop: 0, mono: 0, vp: 0 },
        'preview-p4': { bought: 0, knight: 0, road: 0, yop: 0, mono: 0, vp: 0 },
    };
```

- [ ] **Step 3: 把新块挂进 endGameStats** — 把：

```js
            endGameStats: { diceCounts, production, vpBreakdown },
```

替换为：

```js
            endGameStats: { diceCounts, production, vpBreakdown, income, expense, trade, robber, dev },
```

- [ ] **Step 4: 视觉核对（dev preview）**

Run: `npm run dev`
然后在浏览器打开 Lobby → 开发预览面板 → 选择 catan 的「终局 · 战绩」场景。
Expected:
- 顶部胜者横幅常驻，下方出现 `总览 / 经济 / 冲突` 三个标签。
- `总览`：VP 构成 / 骰子分布 / 资源产出，与改造前一致。
- `经济`：进账（骰子 46/33/28/27…）、出账、交易三张表数据正确。
- `冲突`：强盗表（玩家1 被挡 3 (木2 麦1)、最大军团徽标在玩家1）、发展卡表（玩家1 购买 4 / 骑士 3 / VP 1）。
- 切换标签时横幅不消失；面板可滚动；右上角 × 关闭正常。

- [ ] **Step 5: 跑一遍既有测试确保未回归**

Run: `npm test`
Expected: 全绿。

- [ ] **Step 6: 提交**

```bash
git add games/catan/frontend/components/hud/EndGameStats.jsx games/catan/frontend/previewState.js
git commit -m "feat(catan): tabbed end-game stats panel (总览/经济/冲突)

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Self-Review 记录

- **Spec coverage**：§3 三标签 → Task 8；§4 数据模型 → Task 1；§5 挂钩点 → Tasks 2–6；§6 computeFinalStats → Task 7；§7 脱敏 → Task 7 第二个测试；§8 UI → Task 8；§9 测试 → 每个引擎 Task 的 TDD + Task 8 预览核对。无遗漏。
- **Placeholder scan**：无 TBD/TODO；每个代码步骤含完整代码与精确锚点。
- **Type consistency**：`econOf` / `emptyEcon` / `recordSteal` / `totalCards` 命名跨任务一致；`econ` 字段名（setupGained/yopGained/monoGained/monoLost/robberTook/robberLost/tradeInCards/discarded/build/tradeCount）与 `computeFinalStats` 读取处、UI `cols` key 全部对齐；`endGameStats` 新块（income/expense/trade/robber/dev）键名在引擎产出、预览数据、UI 消费三处一致。
