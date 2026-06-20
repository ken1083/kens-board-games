# High Society Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把用户的 High Society demo 移植成 OnlineGames 平台的标准游戏模块 `games/high-society/`，支持 3–5 名真人联网对战。

**Architecture:** 后端是一个无状态引擎（原地修改 `gameState` 并返回 `{success}`/`{error}`），按职责拆成 `deck` / `auction` / `scoring` / `visibility` 四个模块 + 一个薄壳 `engine.js`（仿 `games/no-thanks`）。隐私（每人剩余的钱、牌堆内容）由 `getStateForPlayer` per-viewer redaction 保证，取代 demo 的 handoff 幕布。翻牌由服务器自动完成：每次拍卖结算后引擎立即翻出下一张牌进入下一轮。前端用 React + `useGameState` 重写 demo 的 UI，复用素材表的样式。

**Tech Stack:** Node.js ESM 引擎 + Vitest；React（Vite）前端 + Socket.io；`@shared/rng` 注入式种子 RNG。

---

## 参考来源（实现前先读）

- **demo 引擎源码**：`C:\Users\User\Downloads\high-society.html` 第 606–767 行（纯函数引擎，本计划的代码就是从这里移植的）。
- **demo 素材/样式**：`C:\Users\User\Downloads\high-society-assets.html`（配色变量 + 组件样式，前端任务复用）。
- **设计文档**：`docs/superpowers/specs/2026-06-18-high-society-game-design.md`。
- **最接近的后端范例**：`games/no-thanks/backend/{engine,deck,scoring,visibility}.js`（模块拆分 + `processAction` 回合校验 + `getStateForPlayer` 模式）。
- **前端范例**：`games/marrakech/frontend/`（`useGameState`/`useIdentity` 接线）。
- **dev 场景范例**：`games/battle-line/frontend/devScenarios.js` + `platform/web/src/lib/dev/devScenarios.drift.test.mjs`。

## 关键契约（已核实，别搞错）

- 引擎 `initializeGame(players, roomData, { rng = Math.random } = {})` **返回原始 gameState 对象**（不是 `{ gameState }`）。`platform/server/src/handlers/gameHandlers.js:42` 直接 `room.gameState = dispatcher.initializeGame(...)`。
- `players` 入参形如 `[{ playerId, name }, ...]`。玩家对象内部用 `id: player.playerId`（稳定 UUID）。
- `processAction(gameState, playerId, action)` 原地改 `gameState`，返回 `{ success: true }` 或 `{ error: '原因' }`。
- 唯一的随机来源是初始洗牌（在 `initializeGame` 里），走注入的 `rng`。`processAction` 无随机。
- 事件名/动作名走常量（`shared/events.js` 是 socket 事件权威表）。**测试文件可以用原始字符串字面量**（项目惯例：测试作为契约的另一端）。

## 文件结构

```
games/high-society/
├── gameSpec.json                  # 元数据（id/人数/模式）
├── shared/
│   ├── constants.js               # MONEY_DECK、卡牌定义、PHASES/MODES/ACTIONS/ERRORS
│   └── rules.js                   # rules 导出（注册表 rules 字段 + 规则面板）
├── backend/
│   ├── deck.js                    # buildStatusDeck()、shuffle()、初始钱牌
│   ├── scoring.js                 # scorePlayer/moneyLeft/highestLuxury/endGame
│   ├── auction.js                 # revealNext/handleBid/handlePass/awardCard/resolve*
│   ├── visibility.js              # getPublicState（redact 钱 + 牌堆）
│   ├── engine.js                  # 薄壳：init/dispatch/getStateForPlayer
│   ├── deck.test.js
│   ├── scoring.test.js
│   ├── auction.test.js
│   └── engine.test.js             # 端到端：回合校验、自动翻牌、redaction
└── frontend/
    ├── index.js                   # 默认导出 → Board
    ├── Board.jsx                  # UI
    └── devScenarios.js            # dev 场景 + bot preset
```

修改的既有文件：
- `shared/game-registry.js`（新增注册条目）
- `platform/web/src/lib/dev/devScenarios.drift.test.mjs`（把 high-society 加进 GAMES）

## gameState 形状（贯穿所有任务，字段名以此为准）

```js
// gameState
{
  phase: 'AUCTION' | 'ENDED',
  players: [{
    id: string,            // playerId（UUID）
    name: string,
    seatIndex: number,
    money: number[],       // 剩余钱牌（隐藏信息）
    bid: number[],         // 本轮已摆出的钱（公开）
    tableau: object[],     // 已获得的身份牌（公开）
    pendingFauxPas: boolean,
    castOut: boolean,
  }],
  deck: object[],          // 未翻的身份牌（隐藏内容）
  discard: object[],
  current: object | null,  // 当前拍卖的身份牌（公开）
  mode: 'NORMAL' | 'REVERSE' | null,
  greenCount: number,
  starter: number,         // 起始玩家 seatIndex
  active: number,          // 当前出价玩家 seatIndex
  highBid: number,
  highBidder: number | null, // seatIndex
  passed: number[],        // 本轮已 pass 的 seatIndex
  winnerIds: string[] | null,
  allCastOut: boolean,
  log: string[],
}
// 身份牌 card 形状：
// Luxury:   { id:'lux5', type:'LUXURY', value:5, green:false }
// Prestige: { id:'prestige1', type:'PRESTIGE', green:true }
// Disgrace: { id:'fauxpas', type:'DISGRACE', disgrace:'FAUX_PAS', green:false }
//           { id:'passe',   type:'DISGRACE', disgrace:'PASSE',    green:false }
//           { id:'scandale',type:'DISGRACE', disgrace:'SCANDALE', green:true }
```

---

## Task 1: gameSpec + constants + rules + 注册（先 disabled）

**Files:**
- Create: `games/high-society/gameSpec.json`
- Create: `games/high-society/shared/constants.js`
- Create: `games/high-society/shared/rules.js`
- Modify: `shared/game-registry.js`
- Test: 复用既有 `shared/game-registry.test.mjs`（验证 id 与目录名一致、注册结构合法）

- [ ] **Step 1: 写 gameSpec.json**

```json
{
    "id": "high-society",
    "name_ch": "上流社会",
    "name_en": "High Society",
    "icon": "💎",
    "description": "3-5人竞拍身份与挥霍金钱的卡牌游戏",
    "version": "1.0.0",
    "author": "Reiner Knizia",
    "gamePlay": {
        "maxPlayers": 5,
        "minPlayers": 3,
        "isTeamBased": false,
        "gameModes": ["CLASSIC"],
        "defaultMode": "CLASSIC"
    },
    "tags": ["card-game", "auction", "economic", "turn-based", "bluffing"]
}
```

- [ ] **Step 2: 写 shared/constants.js**

```js
// 每名玩家起始的钱牌（11 张，合计 106）。
export const MONEY_DECK = [1, 2, 3, 4, 6, 8, 10, 12, 15, 20, 25];

export const PLAYER_LIMITS = { MIN: 3, MAX: 5 };

export const PHASES = { AUCTION: 'AUCTION', ENDED: 'ENDED' };

// 拍卖模式：奢侈/声望是 NORMAL（出价赢牌），耻辱牌是 REVERSE（出价避牌）。
export const MODES = { NORMAL: 'NORMAL', REVERSE: 'REVERSE' };

export const ACTIONS = { BID: 'BID', PASS: 'PASS' };

export const CARD_TYPES = { LUXURY: 'LUXURY', PRESTIGE: 'PRESTIGE', DISGRACE: 'DISGRACE' };

export const DISGRACES = { FAUX_PAS: 'FAUX_PAS', PASSE: 'PASSE', SCANDALE: 'SCANDALE' };

export const ERRORS = {
    INVALID_PLAYER_COUNT: 'High Society 需要 3-5 名玩家',
    GAME_OVER: '游戏已结束',
    INVALID_ACTION: '未知操作',
    NOT_YOUR_TURN: '不是你的回合',
    WRONG_PHASE: '当前阶段不能执行该操作',
    CARD_NOT_IN_HAND: '出价包含你手中没有的钱牌',
    BID_NOT_HIGHER: '新出价必须严格高于当前最高出价',
};
```

- [ ] **Step 3: 写 shared/rules.js**（规则面板用；按 marrakech `rules.js` 的 `{ brief, source, sections:[{emoji,label,title,body,list?}] }` 结构）

```js
export const rules = {
    brief: '3-5人的竞拍游戏。用有限的钱竞拍身份地位，但游戏结束时最穷的人会被逐出，无缘胜利。',
    source: 'High Society（上流社会）由 Reiner Knizia 设计，1995 年出版。',
    sections: [
        {
            emoji: '💰',
            label: '开始设置',
            title: '初始资源',
            body: '每位玩家拥有一套相同的钱牌：1, 2, 3, 4, 6, 8, 10, 12, 15, 20, 25（合计 106）。身份牌堆共 16 张：10 张奢侈品（面值 1-10）、3 张声望（计分翻倍）、以及 3 张耻辱牌（失礼、过气、丑闻）。',
        },
        {
            emoji: '🔨',
            label: '正常竞拍',
            title: '奢侈品 / 声望',
            body: '翻开一张好牌后轮流竞拍：',
            list: [
                '出价只能往前加钱，已摆出的钱在你退出前不能收回。',
                '新出价总额必须严格高于当前最高价。',
                '想退出就「鞠躬退场」，拿回自己摆出的钱。',
                '最后留在场上的人赢得该牌，并付出他出的钱（进弃牌堆）。',
            ],
        },
        {
            emoji: '🩸',
            label: '逆向竞拍',
            title: '耻辱牌',
            body: '翻开坏牌（失礼/过气/丑闻）时规则反转：',
            list: [
                '第一个「鞠躬退场」的人被迫拿走这张坏牌，但他出的钱全额拿回。',
                '其他还在场的玩家损失各自已经摆出的钱。',
            ],
        },
        {
            emoji: '🃏',
            label: '特殊牌',
            title: '声望与耻辱',
            body: '',
            list: [
                '声望（×2）：每持有一张，最终身份分翻倍。',
                '失礼：拿到时弃掉你面值最低的奢侈品；若手上没有奢侈品，则作废你下一张获得的奢侈品。',
                '过气（-5）：最终身份分减 5。',
                '丑闻（×½）：持有则最终身份分减半。',
                '声望和丑闻是绿牌；翻出第 4 张绿牌时游戏立即结束。',
            ],
        },
        {
            emoji: '🏆',
            label: '结算',
            title: '谁胜出',
            body: '游戏结束时：',
            list: [
                '先比钱：剩余钱最少的人被逐出，无缘胜利（可能并列多人）。',
                '剩下的人比身份分：奢侈品总和 −5×过气，×2 每张声望，有丑闻再减半。',
                '平局依次比：剩余钱更多 → 最高单张奢侈品。',
            ],
        },
    ],
};
```

- [ ] **Step 4: 注册到 shared/game-registry.js**（先不加 frontend，先 disabled，避免平台尝试加载尚不存在的模块）

在文件顶部 import 区加：
```js
import highSocietySpec from '../games/high-society/gameSpec.json' with { type: 'json' };
import { rules as highSocietyRules } from '../games/high-society/shared/rules.js';
```
在 `GAME_REGISTRY` 数组末尾加：
```js
    {
        ...highSocietySpec,
        // 元数据/规则先注册；引擎和前端就绪后再置 enabled:true（见 Task 8 / Task 9）。
        enabled: false,
        backend: {
            enginePath: '../games/high-society/backend/engine.js'
        },
        rules: highSocietyRules,
    },
```

- [ ] **Step 5: 跑注册表测试，确认绿**

Run: `npm test -- shared/game-registry.test.mjs`
Expected: PASS（id `high-society` 与目录名一致；结构合法）

- [ ] **Step 6: Commit**

```bash
git add games/high-society/gameSpec.json games/high-society/shared shared/game-registry.js
git commit -m "feat(high-society): gameSpec + constants + rules + 注册(disabled)"
```

---

## Task 2: deck.js（建牌堆 + 洗牌）

**Files:**
- Create: `games/high-society/backend/deck.js`
- Test: `games/high-society/backend/deck.test.js`

- [ ] **Step 1: 写失败测试 deck.test.js**

```js
import { describe, it, expect } from 'vitest';
import { createRng } from '../../../shared/rng.js';
import { buildStatusDeck, shuffle, makePlayer } from './deck.js';
import { MONEY_DECK } from '../shared/constants.js';

describe('buildStatusDeck', () => {
    it('builds 16 cards: 10 luxury + 3 prestige + 3 disgrace', () => {
        const d = buildStatusDeck();
        expect(d).toHaveLength(16);
        expect(d.filter(c => c.type === 'LUXURY')).toHaveLength(10);
        expect(d.filter(c => c.type === 'PRESTIGE')).toHaveLength(3);
        expect(d.filter(c => c.type === 'DISGRACE')).toHaveLength(3);
    });
    it('luxury values are 1..10', () => {
        const vals = buildStatusDeck().filter(c => c.type === 'LUXURY').map(c => c.value).sort((a, b) => a - b);
        expect(vals).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    });
    it('has exactly 4 green cards (3 prestige + scandale)', () => {
        expect(buildStatusDeck().filter(c => c.green)).toHaveLength(4);
    });
    it('disgrace ids are fauxpas/passe/scandale', () => {
        const ids = buildStatusDeck().filter(c => c.type === 'DISGRACE').map(c => c.disgrace).sort();
        expect(ids).toEqual(['FAUX_PAS', 'PASSE', 'SCANDALE']);
    });
});

describe('shuffle', () => {
    it('is deterministic for a given seed and preserves multiset', () => {
        const a = shuffle([1, 2, 3, 4, 5], createRng(7));
        const b = shuffle([1, 2, 3, 4, 5], createRng(7));
        expect(a).toEqual(b);
        expect([...a].sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5]);
    });
    it('does not mutate the input array', () => {
        const input = [1, 2, 3];
        shuffle(input, createRng(1));
        expect(input).toEqual([1, 2, 3]);
    });
});

describe('makePlayer', () => {
    it('gives a full money deck and empty zones', () => {
        const p = makePlayer('uuid-1', 'Vivienne', 0);
        expect(p.money).toEqual(MONEY_DECK);
        expect(p.money).not.toBe(MONEY_DECK); // copy, not reference
        expect(p).toMatchObject({ id: 'uuid-1', name: 'Vivienne', seatIndex: 0, bid: [], tableau: [], pendingFauxPas: false, castOut: false });
    });
});
```

- [ ] **Step 2: 跑测试确认 fail**

Run: `npm test -- games/high-society/backend/deck.test.js`
Expected: FAIL（`deck.js` 不存在 / 导出未定义）

- [ ] **Step 3: 写 deck.js**

```js
import { MONEY_DECK, CARD_TYPES, DISGRACES } from '../shared/constants.js';

// 16 张身份牌：10 奢侈(1-10) + 3 声望(绿) + 3 耻辱(其中丑闻为绿)。
export function buildStatusDeck() {
    const cards = [];
    for (let v = 1; v <= 10; v++) {
        cards.push({ id: `lux${v}`, type: CARD_TYPES.LUXURY, value: v, green: false });
    }
    for (let i = 1; i <= 3; i++) {
        cards.push({ id: `prestige${i}`, type: CARD_TYPES.PRESTIGE, green: true });
    }
    cards.push({ id: 'fauxpas', type: CARD_TYPES.DISGRACE, disgrace: DISGRACES.FAUX_PAS, green: false });
    cards.push({ id: 'passe', type: CARD_TYPES.DISGRACE, disgrace: DISGRACES.PASSE, green: false });
    cards.push({ id: 'scandale', type: CARD_TYPES.DISGRACE, disgrace: DISGRACES.SCANDALE, green: true });
    return cards;
}

// Fisher-Yates，走注入 rng；返回新数组，不改输入。
export function shuffle(arr, rng = Math.random) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

export function makePlayer(playerId, name, seatIndex) {
    return {
        id: playerId,
        name,
        seatIndex,
        money: MONEY_DECK.slice(),
        bid: [],
        tableau: [],
        pendingFauxPas: false,
        castOut: false,
    };
}
```

- [ ] **Step 4: 跑测试确认 pass**

Run: `npm test -- games/high-society/backend/deck.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add games/high-society/backend/deck.js games/high-society/backend/deck.test.js
git commit -m "feat(high-society): deck — 建牌堆 + 种子洗牌 + 玩家工厂"
```

---

## Task 3: scoring.js（计分 + 终局逐出）

**Files:**
- Create: `games/high-society/backend/scoring.js`
- Test: `games/high-society/backend/scoring.test.js`

- [ ] **Step 1: 写失败测试 scoring.test.js**

```js
import { describe, it, expect } from 'vitest';
import { scorePlayer, moneyLeft, highestLuxury, endGame } from './scoring.js';

const lux = (v) => ({ id: `lux${v}`, type: 'LUXURY', value: v, green: false });
const prestige = () => ({ id: 'p', type: 'PRESTIGE', green: true });
const passe = () => ({ id: 'passe', type: 'DISGRACE', disgrace: 'PASSE', green: false });
const scandale = () => ({ id: 'scandale', type: 'DISGRACE', disgrace: 'SCANDALE', green: true });

describe('scorePlayer', () => {
    it('sums luxury values', () => {
        expect(scorePlayer({ tableau: [lux(10), lux(8)] })).toBe(18);
    });
    it('prestige doubles per copy', () => {
        expect(scorePlayer({ tableau: [lux(10), lux(8), prestige()] })).toBe(36);       // (10+8)*2
        expect(scorePlayer({ tableau: [lux(10), prestige(), prestige()] })).toBe(40);   // 10*2*2
    });
    it('passe subtracts 5 each (before doubling)', () => {
        expect(scorePlayer({ tableau: [lux(10), passe()] })).toBe(5);                   // 10-5
        expect(scorePlayer({ tableau: [lux(10), passe(), prestige()] })).toBe(10);      // (10-5)*2
    });
    it('scandale halves the total', () => {
        expect(scorePlayer({ tableau: [lux(10), lux(8), scandale()] })).toBe(9);        // (18)*0.5
    });
    it('empty tableau scores 0', () => {
        expect(scorePlayer({ tableau: [] })).toBe(0);
    });
});

describe('moneyLeft / highestLuxury', () => {
    it('moneyLeft sums the money array', () => {
        expect(moneyLeft({ money: [1, 2, 25] })).toBe(28);
        expect(moneyLeft({ money: [] })).toBe(0);
    });
    it('highestLuxury returns the top luxury value (0 if none)', () => {
        expect(highestLuxury({ tableau: [lux(3), lux(9), prestige()] })).toBe(9);
        expect(highestLuxury({ tableau: [prestige()] })).toBe(0);
    });
});

describe('endGame', () => {
    it('casts out the single poorest player and they cannot win', () => {
        const s = {
            players: [
                { id: 'A', money: [1, 2], tableau: [lux(10)] },   // 3 left  -> poorest, cast out
                { id: 'B', money: [25], tableau: [lux(4)] },       // 25 left -> survives
                { id: 'C', money: [20], tableau: [lux(6)] },       // 20 left -> survives
            ],
        };
        endGame(s);
        expect(s.phase).toBe('ENDED');
        expect(s.players.find(p => p.id === 'A').castOut).toBe(true);
        expect(s.winnerIds).toEqual(['C']);  // among B(4) & C(6), C has higher status
    });
    it('casts out ALL players tied for poorest', () => {
        const s = {
            players: [
                { id: 'A', money: [5], tableau: [lux(10)] },
                { id: 'B', money: [5], tableau: [lux(2)] },
                { id: 'C', money: [25], tableau: [lux(1)] },
            ],
        };
        endGame(s);
        expect(s.players.find(p => p.id === 'A').castOut).toBe(true);
        expect(s.players.find(p => p.id === 'B').castOut).toBe(true);
        expect(s.winnerIds).toEqual(['C']);
    });
    it('tiebreak: equal status -> more money wins', () => {
        const s = {
            players: [
                { id: 'A', money: [1], tableau: [lux(8)] },   // poorest, out
                { id: 'B', money: [20], tableau: [lux(5)] },  // status 5, money 20
                { id: 'C', money: [25], tableau: [lux(5)] },  // status 5, money 25 -> wins
            ],
        };
        endGame(s);
        expect(s.winnerIds).toEqual(['C']);
    });
    it('degenerate: everyone tied as poorest -> nobody wins', () => {
        const s = {
            players: [
                { id: 'A', money: [10], tableau: [lux(8)] },
                { id: 'B', money: [10], tableau: [lux(2)] },
            ],
        };
        endGame(s);
        expect(s.allCastOut).toBe(true);
        expect(s.winnerIds).toEqual([]);
    });
});
```

- [ ] **Step 2: 跑测试确认 fail**

Run: `npm test -- games/high-society/backend/scoring.test.js`
Expected: FAIL（`scoring.js` 不存在）

- [ ] **Step 3: 写 scoring.js**

```js
import { CARD_TYPES, DISGRACES, PHASES } from '../shared/constants.js';

export function scorePlayer(p) {
    let base = 0;
    for (const c of p.tableau) if (c.type === CARD_TYPES.LUXURY) base += c.value;
    base -= 5 * p.tableau.filter(c => c.disgrace === DISGRACES.PASSE).length;
    base *= Math.pow(2, p.tableau.filter(c => c.type === CARD_TYPES.PRESTIGE).length);
    if (p.tableau.some(c => c.disgrace === DISGRACES.SCANDALE)) base *= 0.5;
    return base;
}

export function moneyLeft(p) {
    return p.money.reduce((a, b) => a + b, 0);
}

export function highestLuxury(p) {
    let m = 0;
    for (const c of p.tableau) if (c.type === CARD_TYPES.LUXURY && c.value > m) m = c.value;
    return m;
}

// 原地结算：标记逐出、定胜者。
export function endGame(s) {
    s.phase = PHASES.ENDED;
    const cash = s.players.map(moneyLeft);
    const minCash = Math.min(...cash);
    s.players.forEach(p => { p.castOut = (moneyLeft(p) === minCash); });

    const survivors = s.players.filter(p => !p.castOut);
    s.allCastOut = survivors.length === 0; // 退化：所有人并列最穷
    const pool = survivors.length ? survivors : s.players.slice();

    let best = null;
    for (const p of pool) {
        const e = { id: p.id, score: scorePlayer(p), money: moneyLeft(p), hiLux: highestLuxury(p) };
        if (!best
            || e.score > best.score
            || (e.score === best.score && e.money > best.money)
            || (e.score === best.score && e.money === best.money && e.hiLux > best.hiLux)) {
            best = e;
        }
    }
    s.winnerIds = s.allCastOut ? [] : pool
        .filter(p => scorePlayer(p) === best.score && moneyLeft(p) === best.money && highestLuxury(p) === best.hiLux)
        .map(p => p.id);
    return s;
}
```

- [ ] **Step 4: 跑测试确认 pass**

Run: `npm test -- games/high-society/backend/scoring.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add games/high-society/backend/scoring.js games/high-society/backend/scoring.test.js
git commit -m "feat(high-society): scoring — 计分公式 + 终局逐出 + tiebreak"
```

---

## Task 4: auction.js（翻牌 + NORMAL 竞拍）

**Files:**
- Create: `games/high-society/backend/auction.js`
- Test: `games/high-society/backend/auction.test.js`

> 注：`auction.js` 同时含 NORMAL 与 REVERSE 逻辑，但本任务只实现/测 NORMAL + reveal，Task 5 补 REVERSE + Faux Pas + 绿牌终局。两个任务共用一个 `auction.test.js`，分两批写测试。

- [ ] **Step 1: 写失败测试（NORMAL 部分）auction.test.js**

```js
import { describe, it, expect } from 'vitest';
import { revealNext, handleBid, handlePass, bidTotal } from './auction.js';
import { makePlayer } from './deck.js';
import { PHASES, MODES } from '../shared/constants.js';

const lux = (v) => ({ id: `lux${v}`, type: 'LUXURY', value: v, green: false });

// 最小可用状态构造：3 名玩家、可控牌堆。
function baseState(deck) {
    return {
        phase: PHASES.AUCTION,
        players: [makePlayer('A', 'A', 0), makePlayer('B', 'B', 1), makePlayer('C', 'C', 2)],
        deck: deck.slice(),
        discard: [],
        current: null, mode: null, greenCount: 0,
        starter: 0, active: 0, highBid: 0, highBidder: null, passed: [],
        winnerIds: null, allCastOut: false, log: [],
    };
}

describe('revealNext', () => {
    it('reveals a luxury into AUCTION/NORMAL and resets the round', () => {
        const s = baseState([lux(5), lux(7)]);
        revealNext(s);
        expect(s.current).toMatchObject({ value: 5 });
        expect(s.mode).toBe(MODES.NORMAL);
        expect(s.phase).toBe(PHASES.AUCTION);
        expect(s.highBid).toBe(0);
        expect(s.active).toBe(s.starter);
        expect(s.deck).toHaveLength(1);
    });
    it('empty deck ends the game', () => {
        const s = baseState([]);
        revealNext(s);
        expect(s.phase).toBe(PHASES.ENDED);
    });
});

describe('handleBid (NORMAL)', () => {
    it('accepts a higher bid, moves money from hand to bid, advances turn', () => {
        const s = baseState([lux(5)]); revealNext(s);
        const res = handleBid(s, s.players[0], [10]);
        expect(res).toEqual({ success: true });
        expect(bidTotal(s.players[0])).toBe(10);
        expect(s.players[0].money).not.toContain(10);
        expect(s.highBid).toBe(10);
        expect(s.highBidder).toBe(0);
        expect(s.active).toBe(1); // 轮到下家
    });
    it('rejects a bid not strictly higher than highBid', () => {
        const s = baseState([lux(5)]); revealNext(s);
        handleBid(s, s.players[0], [10]);            // high=10, active->1
        const res = handleBid(s, s.players[1], [8]); // 8 <= 10
        expect(res).toEqual({ error: expect.any(String) });
        expect(s.highBid).toBe(10);
    });
    it('rejects bidding money not in hand', () => {
        const s = baseState([lux(5)]); revealNext(s);
        const res = handleBid(s, s.players[0], [5, 5]); // 只有一张 5... 实际 money 无重复，第二张 5 不在手
        expect(res).toEqual({ error: expect.any(String) });
    });
});

describe('handlePass (NORMAL)', () => {
    it('passing returns committed money and removes the player from the round', () => {
        const s = baseState([lux(5)]); revealNext(s);
        handleBid(s, s.players[0], [10]); // A bids 10, active->B
        const before = s.players[1].money.slice();
        handlePass(s, s.players[1]);       // B passes (had no bid)
        expect(s.passed).toContain(1);
        expect(s.players[1].money).toEqual(before);
    });
    it('last player standing wins the card, pays their bid, auto-reveals next', () => {
        const s = baseState([lux(5), lux(9)]); revealNext(s);
        handleBid(s, s.players[0], [12]);  // A=12, active->B
        handlePass(s, s.players[1]);        // B out, active->C
        handlePass(s, s.players[2]);        // C out -> A wins lux5
        const A = s.players[0];
        expect(A.tableau.map(c => c.value)).toEqual([5]);
        expect(A.bid).toEqual([]);                  // 出价已支付
        expect(s.discard.length).toBeGreaterThan(0);
        expect(s.starter).toBe(0);                  // 赢家成为下轮起始
        // 自动翻牌：已进入下一轮 lux9 的 AUCTION
        expect(s.current).toMatchObject({ value: 9 });
        expect(s.phase).toBe(PHASES.AUCTION);
    });
});
```

- [ ] **Step 2: 跑测试确认 fail**

Run: `npm test -- games/high-society/backend/auction.test.js`
Expected: FAIL（`auction.js` 不存在）

- [ ] **Step 3: 写 auction.js（本任务先写 NORMAL + reveal + 占位的 REVERSE 调用）**

```js
import { PHASES, MODES, CARD_TYPES, DISGRACES, ERRORS } from '../shared/constants.js';
import { endGame } from './scoring.js';

export function bidTotal(p) {
    return p.bid.reduce((a, b) => a + b, 0);
}

function activePlayersInRound(s) {
    return s.players.filter(p => !s.passed.includes(p.seatIndex));
}

function nextActiveIndex(s, fromIdx) {
    const n = s.players.length;
    let i = fromIdx;
    for (let st = 0; st < n; st++) {
        i = (i + 1) % n;
        if (!s.passed.includes(i)) return i;
    }
    return fromIdx;
}

export function describeCard(card) {
    if (!card) return '';
    if (card.type === CARD_TYPES.LUXURY) return `奢侈品 ${card.value}`;
    if (card.type === CARD_TYPES.PRESTIGE) return '声望 ×2';
    if (card.disgrace === DISGRACES.FAUX_PAS) return '失礼';
    if (card.disgrace === DISGRACES.PASSE) return '过气';
    if (card.disgrace === DISGRACES.SCANDALE) return '丑闻';
    return '?';
}

// 翻下一张牌；空堆或第 4 张绿牌 -> 结束。
export function revealNext(s) {
    if (s.deck.length === 0) return endGame(s);
    const card = s.deck.shift();
    if (card.green) {
        s.greenCount += 1;
        if (s.greenCount === 4) {
            s.current = card;
            s.log.push('翻出第 4 张绿牌 —— 游戏结束。');
            return endGame(s);
        }
    }
    s.current = card;
    s.mode = (card.type === CARD_TYPES.DISGRACE) ? MODES.REVERSE : MODES.NORMAL;
    s.highBid = 0; s.highBidder = null; s.passed = []; s.active = s.starter; s.phase = PHASES.AUCTION;
    s.players.forEach(p => { p.bid = []; });
    return s;
}

// Faux Pas / 普通获得牌。Task 5 完整实现；此处给出最终版本。
export function awardCard(s, player, card) {
    if (card.type === CARD_TYPES.DISGRACE && card.disgrace === DISGRACES.FAUX_PAS) {
        const hasLux = player.tableau.some(c => c.type === CARD_TYPES.LUXURY);
        if (hasLux) {
            let lowIdx = -1, low = Infinity;
            player.tableau.forEach((c, i) => { if (c.type === CARD_TYPES.LUXURY && c.value < low) { low = c.value; lowIdx = i; } });
            const removed = player.tableau.splice(lowIdx, 1)[0];
            s.discard.push({ status: removed.id });
            s.log.push(`${player.name} 拿到失礼，弃掉奢侈品 ${removed.value}。`);
        } else {
            player.pendingFauxPas = true;
            s.log.push(`${player.name} 拿到失礼 —— 下一张奢侈品将作废。`);
        }
        return;
    }
    if (card.type === CARD_TYPES.LUXURY && player.pendingFauxPas) {
        player.pendingFauxPas = false;
        s.discard.push({ status: card.id });
        s.log.push(`${player.name} 获得奢侈品 ${card.value}，但被失礼作废。`);
        return;
    }
    player.tableau.push(card);
    s.log.push(`${player.name} 获得${describeCard(card)}。`);
}

function resolveNormalWin(s, winnerId) {
    const w = s.players[winnerId];
    s.discard.push(...w.bid.map(v => ({ owner: winnerId, v })));
    w.bid = [];
    awardCard(s, w, s.current);
    s.starter = winnerId; s.current = null; s.mode = null;
    return revealNext(s); // 自动翻下一张
}

function resolveReverseTake(s, takerId) {
    const t = s.players[takerId];
    t.money.push(...t.bid); t.bid = [];
    s.players.forEach(p => {
        if (p.seatIndex !== takerId && p.bid.length) {
            s.discard.push(...p.bid.map(v => ({ owner: p.seatIndex, v })));
            p.bid = [];
        }
    });
    awardCard(s, t, s.current);
    s.starter = takerId; s.current = null; s.mode = null;
    return revealNext(s); // 自动翻下一张
}

// 出价：把 cards 从手牌移到 bid，要求总额严格高于 highBid。
export function handleBid(s, player, cards) {
    const adding = cards.slice();
    const hand = player.money.slice();
    for (const v of adding) {
        const i = hand.indexOf(v);
        if (i < 0) return { error: ERRORS.CARD_NOT_IN_HAND };
        hand.splice(i, 1);
    }
    const newTotal = bidTotal(player) + adding.reduce((a, b) => a + b, 0);
    if (newTotal <= s.highBid) return { error: ERRORS.BID_NOT_HIGHER };
    player.money = hand;
    player.bid.push(...adding);
    s.highBid = newTotal; s.highBidder = player.seatIndex;
    s.active = (s.mode === MODES.NORMAL) ? nextActiveIndex(s, s.active) : (s.active + 1) % s.players.length;
    return { success: true };
}

// 鞠躬退场 / 拿坏牌。
export function handlePass(s, player) {
    if (s.mode === MODES.NORMAL) {
        player.money.push(...player.bid); player.bid = [];
        s.passed.push(player.seatIndex);
        const remaining = activePlayersInRound(s);
        if (remaining.length === 1) { resolveNormalWin(s, remaining[0].seatIndex); return { success: true }; }
        if (remaining.length === 0) { resolveNormalWin(s, player.seatIndex); return { success: true }; }
        s.active = nextActiveIndex(s, s.active);
        return { success: true };
    }
    resolveReverseTake(s, player.seatIndex);
    return { success: true };
}
```

> 注意：demo 原版用整数 `id` 既当 seat 又当玩家标识，并以 `p.id`/`s.players[id]` 互用。这里玩家用 `seatIndex` 当座位，`passed`/`active`/`highBidder`/`starter` 全部存 seatIndex，`s.players[seatIndex]` 因初始化按座位顺序入数组而成立（见 Task 6 init）。

- [ ] **Step 4: 跑测试确认 pass**

Run: `npm test -- games/high-society/backend/auction.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add games/high-society/backend/auction.js games/high-society/backend/auction.test.js
git commit -m "feat(high-society): auction — 翻牌 + NORMAL 竞拍 + 自动翻牌"
```

---

## Task 5: auction.js — REVERSE + Faux Pas + 绿牌终局（补测试）

**Files:**
- Modify: `games/high-society/backend/auction.test.js`（追加测试；`auction.js` 已在 Task 4 写全，本任务验证 REVERSE/Faux Pas 分支）

- [ ] **Step 1: 追加失败测试到 auction.test.js**

```js
describe('REVERSE mode (disgrace cards)', () => {
    const fauxpas = () => ({ id: 'fauxpas', type: 'DISGRACE', disgrace: 'FAUX_PAS', green: false });
    const passe = () => ({ id: 'passe', type: 'DISGRACE', disgrace: 'PASSE', green: false });
    const lux = (v) => ({ id: `lux${v}`, type: 'LUXURY', value: v, green: false });

    function baseState(deck) {
        const { makePlayer } = requireDeck();
        return {
            phase: 'AUCTION',
            players: [makePlayer('A', 'A', 0), makePlayer('B', 'B', 1), makePlayer('C', 'C', 2)],
            deck: deck.slice(), discard: [], current: null, mode: null, greenCount: 0,
            starter: 0, active: 0, highBid: 0, highBidder: null, passed: [],
            winnerIds: null, allCastOut: false, log: [],
        };
    }
    function requireDeck() { return require('./deck.js'); }

    it('reveals a disgrace into REVERSE mode', () => {
        const s = baseState([passe(), lux(3)]); revealNext(s);
        expect(s.mode).toBe('REVERSE');
    });
    it('first to pass takes the card, gets bid money back; others lose their bids', () => {
        const s = baseState([passe(), lux(3)]); revealNext(s);
        handleBid(s, s.players[0], [4]);  // A bids 4 to avoid, active->B
        const bMoneyBefore = s.players[1].money.slice();
        handlePass(s, s.players[1]);       // B passes first -> B takes passe
        const B = s.players[1];
        expect(B.tableau.some(c => c.disgrace === 'PASSE')).toBe(true);
        expect(B.money).toEqual(bMoneyBefore); // B 没出钱，原样
        // A 仍在场但出了 4 —— 逆向规则：未拿牌者损失已出的钱
        expect(s.players[0].bid).toEqual([]);
        expect(s.discard.length).toBeGreaterThan(0);
        expect(s.starter).toBe(1);             // 拿牌者成为下轮起始
        expect(s.current).toMatchObject({ value: 3 }); // 自动翻下一张
    });
    it('taker who DID bid gets their own bid refunded', () => {
        const s = baseState([passe(), lux(3)]); revealNext(s);
        handleBid(s, s.players[0], [4]);   // A=4, active->B
        handleBid(s, s.players[1], [6]);   // B=6, active->C
        const cBefore = s.players[2].money.slice();
        handlePass(s, s.players[2]);        // C passes (no bid) -> C takes passe
        expect(s.players[2].money).toEqual(cBefore);
        // A、B 损失各自出的钱
        expect(s.players[0].bid).toEqual([]);
        expect(s.players[1].bid).toEqual([]);
    });
});

describe('Faux Pas award', () => {
    const fauxpas = () => ({ id: 'fauxpas', type: 'DISGRACE', disgrace: 'FAUX_PAS', green: false });
    const lux = (v) => ({ id: `lux${v}`, type: 'LUXURY', value: v, green: false });
    const { awardCard } = await import('./auction.js');

    it('discards the lowest luxury when the taker has luxuries', () => {
        const s = { discard: [], log: [] };
        const p = { name: 'A', tableau: [lux(3), lux(8)], pendingFauxPas: false };
        awardCard(s, p, fauxpas());
        expect(p.tableau.map(c => c.value)).toEqual([8]); // 弃掉最低的 3
    });
    it('sets pendingFauxPas when taker has no luxuries', () => {
        const s = { discard: [], log: [] };
        const p = { name: 'A', tableau: [], pendingFauxPas: false };
        awardCard(s, p, fauxpas());
        expect(p.pendingFauxPas).toBe(true);
    });
    it('a pending faux pas voids the next luxury gained', () => {
        const s = { discard: [], log: [] };
        const p = { name: 'A', tableau: [], pendingFauxPas: true };
        awardCard(s, p, lux(9));
        expect(p.tableau).toEqual([]);      // 被作废
        expect(p.pendingFauxPas).toBe(false);
    });
});

describe('4th green card ends the game', () => {
    const prestige = (i) => ({ id: `prestige${i}`, type: 'PRESTIGE', green: true });
    const scandale = () => ({ id: 'scandale', type: 'DISGRACE', disgrace: 'SCANDALE', green: true });
    const lux = (v) => ({ id: `lux${v}`, type: 'LUXURY', value: v, green: false });

    it('revealing the 4th green immediately ends', () => {
        const { makePlayer } = require('./deck.js');
        const s = {
            phase: 'AUCTION',
            players: [makePlayer('A', 'A', 0), makePlayer('B', 'B', 1), makePlayer('C', 'C', 2)],
            deck: [scandale(), lux(5)], discard: [], current: null, mode: null,
            greenCount: 3, // 已经翻过 3 张绿牌
            starter: 0, active: 0, highBid: 0, highBidder: null, passed: [],
            winnerIds: null, allCastOut: false, log: [],
        };
        revealNext(s);
        expect(s.phase).toBe('ENDED');
        expect(s.greenCount).toBe(4);
    });
});
```

> 注：上面用到 `require`/`await import` 混用是为了在同一测试文件里按需取模块；执行时若 vitest 配置为 ESM，统一改成顶部 `import { awardCard } from './auction.js'` 与 `import { makePlayer } from './deck.js'`（推荐），删掉 `requireDeck`/内联 import。实现者按本仓库 vitest 现有写法（参考 `games/no-thanks/backend/*.test.js`）统一为顶部 import。

- [ ] **Step 2: 跑测试确认（REVERSE/FauxPas/绿牌分支）pass**

Run: `npm test -- games/high-society/backend/auction.test.js`
Expected: PASS（`auction.js` 已含全部分支；如失败则修 `auction.js`）

- [ ] **Step 3: Commit**

```bash
git add games/high-society/backend/auction.test.js games/high-society/backend/auction.js
git commit -m "test(high-society): 覆盖 REVERSE + Faux Pas + 绿牌终局"
```

---

## Task 6: engine.js（薄壳：init + processAction 校验 + dispatch）

**Files:**
- Create: `games/high-society/backend/engine.js`
- Test: `games/high-society/backend/engine.test.js`

- [ ] **Step 1: 写失败测试 engine.test.js（init + 回合校验 + 自动翻牌）**

```js
import { describe, it, expect } from 'vitest';
import { createRng } from '../../../shared/rng.js';
import engine from './engine.js';

const players = [
    { playerId: 'A', name: 'Vivienne' },
    { playerId: 'B', name: 'Augustus' },
    { playerId: 'C', name: 'Cordelia' },
];

describe('initializeGame', () => {
    it('seats players in order with full money and a revealed first card', () => {
        const s = engine.initializeGame(players, {}, { rng: createRng(1) });
        expect(s.players.map(p => p.id)).toEqual(['A', 'B', 'C']);
        expect(s.players[0].seatIndex).toBe(0);
        expect(s.players[0].money).toHaveLength(11);
        expect(s.phase).toBe('AUCTION');
        expect(s.current).toBeTruthy();        // 已自动翻第一张
        expect(s.deck).toHaveLength(15);
    });
    it('is deterministic for a fixed seed', () => {
        const a = engine.initializeGame(players, {}, { rng: createRng(42) });
        const b = engine.initializeGame(players, {}, { rng: createRng(42) });
        expect(a.deck.map(c => c.id)).toEqual(b.deck.map(c => c.id));
        expect(a.current.id).toBe(b.current.id);
    });
    it('rejects <3 or >5 players', () => {
        expect(() => engine.initializeGame([{ playerId: 'A', name: 'A' }], {}, {})).toThrow();
    });
});

describe('processAction turn enforcement', () => {
    it('rejects an action from a non-active player', () => {
        const s = engine.initializeGame(players, {}, { rng: createRng(1) });
        const notActive = s.players[(s.active + 1) % 3].id;
        const res = engine.processAction(s, notActive, { type: 'PASS', payload: {} });
        expect(res).toHaveProperty('error');
    });
    it('rejects an unknown action type from the active player', () => {
        const s = engine.initializeGame(players, {}, { rng: createRng(1) });
        const active = s.players[s.active].id;
        const res = engine.processAction(s, active, { type: 'FLIP_TABLE', payload: {} });
        expect(res).toHaveProperty('error');
    });
    it('rejects any action once phase is ENDED', () => {
        const s = engine.initializeGame(players, {}, { rng: createRng(1) });
        s.phase = 'ENDED';
        const res = engine.processAction(s, s.players[s.active].id, { type: 'PASS', payload: {} });
        expect(res).toEqual({ error: expect.any(String) });
    });
});

describe('processAction BID/PASS flow with auto-reveal', () => {
    it('a full NORMAL round resolves and auto-reveals the next card', () => {
        const s = engine.initializeGame(players, {}, { rng: createRng(3) });
        // 找到当前是 NORMAL 的局面才测；若第一张是 disgrace，先跳过到 normal。
        // 简化：直接驱动一轮——active 出价，其余 pass。
        const firstCardId = s.current.id;
        const a0 = s.players[s.active].id;
        engine.processAction(s, a0, { type: 'BID', payload: { cards: [s.players[s.active].money[0]] } });
        // 其余玩家依次 pass，直到该牌结算
        let guard = 0;
        while (s.current && s.current.id === firstCardId && guard++ < 10) {
            const act = s.players[s.active].id;
            engine.processAction(s, act, { type: 'PASS', payload: {} });
        }
        // 该牌已结算，且（除非游戏结束）已自动翻到新牌
        expect(s.current === null || s.current.id !== firstCardId || s.phase === 'ENDED').toBe(true);
    });
});
```

- [ ] **Step 2: 跑测试确认 fail**

Run: `npm test -- games/high-society/backend/engine.test.js`
Expected: FAIL（`engine.js` 不存在）

- [ ] **Step 3: 写 engine.js**

```js
import { PHASES, ACTIONS, ERRORS, PLAYER_LIMITS } from '../shared/constants.js';
import { buildStatusDeck, shuffle, makePlayer } from './deck.js';
import { revealNext, handleBid, handlePass } from './auction.js';
import { getPublicState } from './visibility.js';

class HighSocietyEngine {
    initializeGame(players, _roomData = {}, { rng = Math.random } = {}) {
        if (!Array.isArray(players) || players.length < PLAYER_LIMITS.MIN || players.length > PLAYER_LIMITS.MAX) {
            throw new Error(ERRORS.INVALID_PLAYER_COUNT);
        }
        const gameState = {
            phase: PHASES.AUCTION,
            players: players.map((p, i) => makePlayer(p.playerId, p.name, i)),
            deck: shuffle(buildStatusDeck(), rng),
            discard: [],
            current: null, mode: null, greenCount: 0,
            starter: 0, active: 0, highBid: 0, highBidder: null, passed: [],
            winnerIds: null, allCastOut: false, log: ['牌局开始。'],
        };
        revealNext(gameState); // 服务器自动翻第一张
        return gameState;
    }

    processAction(gameState, playerId, action) {
        if (gameState.phase === PHASES.ENDED) return { error: ERRORS.GAME_OVER };
        if (!action || typeof action.type !== 'string') return { error: ERRORS.INVALID_ACTION };
        if (gameState.phase !== PHASES.AUCTION) return { error: ERRORS.WRONG_PHASE };

        const player = gameState.players[gameState.active];
        if (!player || player.id !== playerId) return { error: ERRORS.NOT_YOUR_TURN };

        const payload = action.payload ?? {};
        switch (action.type) {
            case ACTIONS.BID:
                return handleBid(gameState, player, Array.isArray(payload.cards) ? payload.cards : []);
            case ACTIONS.PASS:
                return handlePass(gameState, player);
            default:
                return { error: ERRORS.INVALID_ACTION };
        }
    }

    getStateForPlayer(gameState, viewerPlayerId) {
        return getPublicState(gameState, viewerPlayerId);
    }
}

export { HighSocietyEngine };
export default new HighSocietyEngine();
```

> 注：此任务依赖 `visibility.js`（Task 7）。先写一个最小占位让测试通过：在 Task 7 前，可临时让 `getStateForPlayer` 直接 `return gameState`。**推荐调换顺序**：先做 Task 7 的 `visibility.js`，再做本任务。若先做本任务，先建一个临时 `visibility.js`：`export function getPublicState(s){ return s; }`，Task 7 再补全 + 测试。

- [ ] **Step 4: 跑测试确认 pass**

Run: `npm test -- games/high-society/backend/engine.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add games/high-society/backend/engine.js games/high-society/backend/engine.test.js
git commit -m "feat(high-society): engine 薄壳 — init + 回合校验 + dispatch"
```

---

## Task 7: visibility.js（per-viewer redaction）

**Files:**
- Create/Replace: `games/high-society/backend/visibility.js`
- Test: `games/high-society/backend/visibility.test.js`

- [ ] **Step 1: 写失败测试 visibility.test.js**

```js
import { describe, it, expect } from 'vitest';
import { getPublicState } from './visibility.js';

function state(phase = 'AUCTION') {
    return {
        phase,
        players: [
            { id: 'A', name: 'A', seatIndex: 0, money: [1, 2, 25], bid: [10], tableau: [{ id: 'lux5', type: 'LUXURY', value: 5 }], pendingFauxPas: false, castOut: false },
            { id: 'B', name: 'B', seatIndex: 1, money: [3, 4], bid: [], tableau: [], pendingFauxPas: false, castOut: false },
        ],
        deck: [{ id: 'lux9' }, { id: 'prestige1' }],
        discard: [], current: { id: 'lux5' }, mode: 'NORMAL', greenCount: 0,
        starter: 0, active: 0, highBid: 10, highBidder: 0, passed: [],
        winnerIds: null, allCastOut: false, log: [],
    };
}

describe('getPublicState', () => {
    it('hides opponents remaining money during play', () => {
        const view = getPublicState(state(), 'A');
        const self = view.players.find(p => p.id === 'A');
        const opp = view.players.find(p => p.id === 'B');
        expect(self.money).toEqual([1, 2, 25]);    // 自己可见
        expect(opp.money).toBeUndefined();          // 对手被抹掉
        expect(opp.moneyCount).toBe(2);             // 给个数量占位用于 UI
    });
    it('keeps bids and tableau public for everyone', () => {
        const view = getPublicState(state(), 'A');
        const opp = view.players.find(p => p.id === 'B');
        const self = view.players.find(p => p.id === 'A');
        expect(self.bid).toEqual([10]);
        expect(self.tableau).toHaveLength(1);
        expect(opp.bid).toEqual([]); // 公开（虽然为空）
    });
    it('replaces deck contents with a count', () => {
        const view = getPublicState(state(), 'A');
        expect(view.deck).toBeUndefined();
        expect(view.deckRemaining).toBe(2);
    });
    it('reveals ALL money once the game has ENDED (cast-out is public)', () => {
        const view = getPublicState(state('ENDED'), 'A');
        const opp = view.players.find(p => p.id === 'B');
        expect(opp.money).toEqual([3, 4]);
    });
    it('is shape-symmetric: A and B see the same set of keys', () => {
        const va = getPublicState(state(), 'A');
        const vb = getPublicState(state(), 'B');
        const keysA = Object.keys(va.players.find(p => p.id === 'B')).sort();
        const keysB = Object.keys(vb.players.find(p => p.id === 'A')).sort();
        expect(keysA).toEqual(keysB);
    });
    it('handles null / empty state gracefully', () => {
        expect(getPublicState(null, 'A')).toBeNull();
        expect(getPublicState({ players: [] }, 'A')).toMatchObject({ players: [] });
    });
});
```

- [ ] **Step 2: 跑测试确认 fail**

Run: `npm test -- games/high-society/backend/visibility.test.js`
Expected: FAIL

- [ ] **Step 3: 写 visibility.js**

```js
import { PHASES } from '../shared/constants.js';

export function getPublicState(gameState, viewerPlayerId) {
    if (!gameState) return gameState;
    const { deck, players, ...rest } = gameState;
    const isEnded = gameState.phase === PHASES.ENDED;

    const viewPlayers = Array.isArray(players)
        ? players.map(p => redactPlayer(p, viewerPlayerId, isEnded))
        : players;

    return {
        ...rest,
        players: viewPlayers,
        deckRemaining: Array.isArray(deck) ? deck.length : 0,
    };
}

function redactPlayer(p, viewerPlayerId, isEnded) {
    const isSelf = p.id === viewerPlayerId;
    const out = { ...p };
    // 终局亮牌：判定逐出需要公开所有人剩余的钱。
    if (isSelf || isEnded) return out;
    // 对手游戏中：抹掉剩余手牌，只留数量供 UI 显示。
    const moneyCount = Array.isArray(p.money) ? p.money.length : 0;
    delete out.money;
    out.moneyCount = moneyCount;
    return out;
}
```

- [ ] **Step 4: 跑测试确认 pass**

Run: `npm test -- games/high-society/backend/visibility.test.js`
Expected: PASS

- [ ] **Step 5: 跑整个游戏的后端测试，确认全绿**

Run: `npm test -- games/high-society/backend`
Expected: PASS（deck / scoring / auction / engine / visibility 全绿）

- [ ] **Step 6: Commit**

```bash
git add games/high-society/backend/visibility.js games/high-society/backend/visibility.test.js
git commit -m "feat(high-society): visibility — 抹钱/抹牌堆 + 终局亮牌 + 形状对称"
```

---

## Task 8: 启用游戏 + 全量测试门禁

**Files:**
- Modify: `shared/game-registry.js`（`enabled: false` → `true`）

- [ ] **Step 1: 置 enabled:true**

把 Task 1 加的 high-society 注册条目里 `enabled: false` 改成 `enabled: true`。

- [ ] **Step 2: 跑全量测试**

Run: `npm test`
Expected: PASS（含注册表、后端集成、drift 等所有测试）

- [ ] **Step 3: Commit**

```bash
git add shared/game-registry.js
git commit -m "feat(high-society): 启用游戏（enabled:true）"
```

---

## Task 9: 前端 Board + index + useGameState 接线

> **强制：动手前先调用 `frontend-change-workflow` skill**（先 `npm test` 绿 → 再写前端 → 计划浏览器验证前问用户）。

**Files:**
- Create: `games/high-society/frontend/index.js`
- Create: `games/high-society/frontend/Board.jsx`
- Modify: `shared/game-registry.js`（给注册条目补 `frontend.componentPath`）

参考：`games/marrakech/frontend/`（`useGameState`/`useIdentity` 用法）；样式取自 `C:\Users\User\Downloads\high-society-assets.html`（配色变量、status-card、bill 筹码、minicard、绿牌宝石、pips、mode-banner、pcard）。

- [ ] **Step 1: 写 frontend/index.js**

```js
export { default as Board } from './Board.jsx';
export { default } from './Board.jsx';
```

- [ ] **Step 2: 写 frontend/Board.jsx（骨架 + 接线）**

按 CLAUDE.md「Frontend Component Contract」：组件 props 为 `{ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }`，自己用 `useGameState`/`useIdentity` 订阅。最小骨架：

```jsx
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { socket } from '@services/socket';
import { useIdentity } from '@hooks/useIdentity';
import { useGameState } from '@hooks/useGameState';

export default function HighSocietyBoard({ gameDef, initialGameState, onBackToLobby, onBackToRoom }) {
    const { roomId } = useParams();
    const me = useIdentity();
    const { gameState, errorMsg, chatLog, chatContainerRef, sendChat } = useGameState({
        roomId, gameId: gameDef.id, initialGameState, onBackToLobby, onBackToRoom,
    });

    const [selected, setSelected] = useState([]); // 本回合选中的钱牌面值

    const sendAction = (type, payload = {}) => socket.emit('GAME_ACTION', { type, payload });

    if (!gameState) return <div className="hs-loading">加载中…</div>;

    const meSeat = gameState.players.find(p => p.id === me)?.seatIndex;
    const isMyTurn = gameState.players[gameState.active]?.id === me;

    const onBid = () => { if (selected.length) { sendAction('BID', { cards: selected }); setSelected([]); } };
    const onPass = () => { sendAction('PASS'); setSelected([]); };

    return (
        <div className="hs-root">
            {/* TODO 渲染：mode-banner、当前 current 卡、对手 pcard 列表(含 tableau minicard)、
                自己的钱牌 tray（点选 → selected）、highBid 读数、BID/PASS 按钮、聊天。
                复用 high-society-assets.html 的 class 名与 CSS 变量。 */}
            <div className="hs-mode">{gameState.mode === 'REVERSE' ? '逆向竞拍' : '正常竞拍'}</div>
            {errorMsg && <div className="hs-error">{errorMsg}</div>}
            <div className="hs-actions">
                <button className="act primary" disabled={!isMyTurn || !selected.length} onClick={onBid}>出价</button>
                <button className="act" disabled={!isMyTurn} onClick={onPass}>鞠躬退场</button>
            </div>
        </div>
    );
}
```

> 实现者负责把 demo (`high-society.html` 的 `render()`) 的 DOM 翻成 React 子组件并搬运 CSS（建议放 `Board.jsx` 同目录的 `Board.css` 或 styled）；**删除 handoff 幕布**（redaction 已保证隐私）。对手 `money` 在 redacted state 里是 `moneyCount`，UI 显示「N 张」即可。每个动作发 system 聊天（见下方 Task 注）。

- [ ] **Step 3: 注册 frontend.componentPath**

把 high-society 注册条目补成：
```js
        frontend: {
            componentPath: () => import('../games/high-society/frontend/index.js')
        },
```

- [ ] **Step 4: 跑测试 + lint，确认不破坏**

Run: `npm test && npm run lint --workspace platform/web`
Expected: PASS / 0 error 0 warning

- [ ] **Step 5: Commit**

```bash
git add games/high-society/frontend shared/game-registry.js
git commit -m "feat(high-society): 前端 Board + index + useGameState 接线"
```

---

## Task 10: devScenarios.js + 接入 drift 测试

**Files:**
- Create: `games/high-society/frontend/devScenarios.js`
- Modify: `platform/web/src/lib/dev/devScenarios.drift.test.mjs`

参考 `games/battle-line/frontend/devScenarios.js` 与 `engineRunner.js` 的 replay 协议：`seed.replay = { settings, actions:[{ seat, type, payload }] }`，动作按 **seat index** 引用玩家（平台按模式映射 index→真实 id）。

- [ ] **Step 1: 写 devScenarios.js**

```js
// High Society dev 场景。reachable 局面用 seed.replay（可重放、防漂移）。
// 无 bots 字段 → 面板提供 View + Animate（如需 live 再加 presets/bots）。
export const presets = {};

export const scenarios = [
    {
        id: 'opening-normal',
        label: '开局 · 正常竞拍',
        description: '固定 seed 开局，自动翻出第一张牌进入 AUCTION（replay，0 动作）。',
        seats: [{ name: 'Vivienne' }, { name: 'Augustus' }, { name: 'Cordelia' }],
        seed: { rngSeed: 7, replay: { settings: {}, actions: [] } },
    },
    {
        id: 'normal-win',
        label: '正常竞拍 · 一人赢牌',
        description: '一名玩家出价，其余两人 pass，赢家拿牌并自动翻下一张。',
        seats: [{ name: 'Vivienne' }, { name: 'Augustus' }, { name: 'Cordelia' }],
        // 注：seat 顺序固定，但起始 active=starter=0。下面动作按当时的 active 推进。
        // 实现者跑一次 view 模式确认 seed=7 下首张是否 NORMAL；若首张是 disgrace，
        // 换一个 rngSeed 使首张为奢侈/声望，保证 BID/PASS 合法。
        seats_note: '占位说明见 description',
        seed: {
            rngSeed: 7,
            replay: {
                settings: {},
                actions: [
                    { seat: 0, type: 'BID', payload: { cards: [10] } },
                    { seat: 1, type: 'PASS' },
                    { seat: 2, type: 'PASS' },
                ],
            },
        },
    },
];
```

> 实现者必须先在 `/dev/high-society/opening-normal?mode=view` 跑一遍，确认 `rngSeed` 下首张牌的模式，再据此调整 `normal-win` 的动作脚本（出价金额必须在该玩家手牌内、且每步的 `seat` 等于当时的 `active`）。`seats_note` 仅为说明，可删。drift 测试会替你抓非法脚本（动作抛错即 fail）。

- [ ] **Step 2: 接入 drift 测试**

在 `platform/web/src/lib/dev/devScenarios.drift.test.mjs` 顶部 import 区加：
```js
import highSocietyEngine from '@games/high-society/backend/engine.js';
import { scenarios as highSocietyScenarios } from '@games/high-society/frontend/devScenarios.js';
```
在 `GAMES` 数组加：
```js
    { name: 'high-society', engine: highSocietyEngine, scenarios: highSocietyScenarios },
```

- [ ] **Step 3: 跑 drift 测试，确认绿**

Run: `npm test -- platform/web/src/lib/dev/devScenarios.drift.test.mjs`
Expected: PASS（每个场景结构合法 + 经真实引擎 replay 不抛错）

> 若 `normal-win` 报 `action #N ...: 不是你的回合` 或 `出价包含你手中没有的钱牌`，按 Step 1 的注修正 seat/cards，直到绿。

- [ ] **Step 4: Commit**

```bash
git add games/high-society/frontend/devScenarios.js platform/web/src/lib/dev/devScenarios.drift.test.mjs
git commit -m "feat(high-society): dev 场景 + 接入 anti-drift 测试"
```

---

## Task 11: 浏览器视觉验证（需先问用户）

> 按 `frontend-change-workflow` skill：**先向用户说明要验证哪个场景 + 哪个模式，得到许可后**再用 Playwright MCP 驱动浏览器。

- [ ] **Step 1: 启动前端**（Dev Preview 场景只需前端）

Run: `npm run dev`

- [ ] **Step 2: 向用户报告验证计划并请求许可**

说明将访问 `/dev/high-society/opening-normal?mode=view` 与 `normal-win?mode=animate`，截图核对：mode-banner、当前牌、对手 pcard/tableau、自己的钱牌 tray、highBid 读数、BID/PASS 按钮。**等用户同意。**

- [ ] **Step 3: 用 Playwright MCP 截图核对**

驱动浏览器到上述 URL，截图，检查 DOM；确认无报错、布局与 demo 一致、对手剩余钱显示为「N 张」而非具体面值（验证 redaction 在 view 模式生效）。

- [ ] **Step 4: 把发现写回报告**

若一切正常，明确说明已视觉验证通过；若有 MCP 不可用，明确声明「未验证」并列出用户需手动核对的清单（CLAUDE.md「Verification Before Claiming Done」要求）。

---

## Self-Review（写计划者已自检）

**Spec coverage（逐条对照 design 文档）：**
- §2 自动翻牌 → Task 4（resolve 后调 `revealNext`）+ Task 6（init 自动翻第一张）✅
- §2 无计时器 → 全程未引入 turnTimer ✅
- §2 3–5 人无变体 → Task 1 gameSpec + 无 `variants` ✅
- §3 规则（钱牌/牌堆/两模式/Faux Pas/绿牌终局/计分/逐出） → Task 2/3/4/5 ✅
- §5 引擎契约（playerId、原地修改、回合校验、严格高于、自动翻牌） → Task 6 ✅
- §5 getStateForPlayer 抹钱+抹牌堆+ENDED 例外+对称 → Task 7 ✅
- §6 前端 useGameState + 删幕布 + system 聊天 → Task 9（system 聊天在 Step 2 注中要求实现者接入）✅
- §7 注册（无 variants）+ 测试 + drift → Task 1/8/10 ✅
- §8 实现顺序（先后端后前端，每步过 npm test） → Task 顺序 ✅

**Placeholder 扫描：** Task 9 Board.jsx 含 `TODO 渲染` 注释——这是**有意**的实现指引（demo 的完整 render 在 `high-society.html`，搬运是机械工作，不在本计划逐像素展开），已点明来源与 class 名。Task 10 的 `seats_note` 已标注可删。其余步骤均含完整可运行代码。

**类型/命名一致性：** `seatIndex`/`active`/`passed`/`highBidder`/`starter` 全用 seat index；`player.id` = playerId；`money`/`bid`/`tableau`/`pendingFauxPas`/`castOut` 字段名跨 Task 一致；`getPublicState` 在 Task 6/7 同名；`ACTIONS.BID/PASS`、`MODES.NORMAL/REVERSE`、`PHASES.AUCTION/ENDED` 全程统一。

**已知风险（实现时注意）：**
- Task 6 依赖 Task 7 的 `visibility.js` —— 建议实现顺序 Task 7 先于 Task 6，或先放占位 `getPublicState(s){return s;}`（已在 Task 6 注中说明）。
- Task 4/5 `auction.test.js` 里临时混用 `require`/`await import` —— 实现者统一改为顶部 ESM `import`（已在 Task 5 注说明，参考 no-thanks 测试写法）。
- demo 的「39 个单测含官方 Rahul=14」不在提供的 HTML 内（外部文件），本计划用从规则推导、可自行验证的等价测试覆盖；若用户持有 rulebook 的 Rahul 实例，可作为额外 fixture 补入 `scoring.test.js`。
