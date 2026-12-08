# Catan 错误提示与公开记录双人审查

2026-12-04 补做。范围是提交 `3b51482`（引擎错误码改为 `catan:errors`，聊天记录改为
`catan.<key>` 描述并按观看者语言渲染），以及 `c5b42e5` 的开局记录 `records.started`。
两位 Opus reviewer 只读审查：A 负责遗漏（medium），B 负责三语措辞并对照引擎（low）。

A 用 Playwright 在 1440×900 和 390×844 下检查了三语：`mid-game`（结束回合让机器人行动、
银行交易、提议并撤回交易、买发展卡）、`discard`（弃牌、移动强盗、偷牌）、`resource-shortage`
（领两次金矿、丰收卡）、`trade-confirm-insufficient`，以及 `end-game`、`timer-main`、
`road-building-blocked`、`city-upgrade`、`roll-production?mode=animate`。
A 还通过 socket 发送了十多种非法操作，每条错误提示都按语言显示，与 `errors.*` 一致，
没有原始错误码，也没有残留的 `{{…}}`。对局中切换语言后，之前的记录会按新语言重新显示，
图标读屏名称也跟着变。偷牌者能看到私密记录 `youStole`，公开的 `stole` 不含资源。

## 审查发现

行号指工作区当前的 `catan.json`（含另一会话尚未提交的 C2 面板修改，行号可能有几行偏移）。

### 整批决定

| 项目 | 来源 | 现状 | 建议 |
| --- | --- | --- | --- |
| 0. 句末标点（B，另查其他游戏） | 全部 `errors.*` 与 `records.*` | Catan 只有 `FRIENDLY_ROBBER_PROTECTED` 有句号。其他游戏英文错误提示 76/76、记录 66/76 以 `.` 收尾，中文同样以 `。` 收尾 | 见说明 0 |

### 错误提示

| 项目 | 来源 | 现有文案 | 建议文案 |
| --- | --- | --- | --- |
| 1. 等待金矿（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L335) / [繁中](../../../platform/web/src/i18n/locales/zh-TW/catan.json#L335) / [英文](../../../platform/web/src/i18n/locales/en/catan.json#L348) `errors.GOLD_PICK_PENDING` | 等待所有玩家领完金矿 / 等待所有玩家領完金礦 / Wait until every player has taken gold | 还有玩家没领完金矿 / 還有玩家沒領完金礦 / Some players haven’t taken their gold yet |
| 2. 交易进行中（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L332) / [繁中](../../../platform/web/src/i18n/locales/zh-TW/catan.json#L332) / [英文](../../../platform/web/src/i18n/locales/en/catan.json#L345) `errors.TRADE_IN_PROGRESS` | 已有一笔交易进行中，请先完成或撤销 / …，請先完成或撤回 / A trade is already in progress. Finish or withdraw it first | 已有一笔交易进行中。请先完成或撤回 / 已有一筆交易進行中。請先完成或撤回 / A trade is already in progress. Please finish or withdraw it first |
| 3. 英文补 Please（B） | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L327) `errors.MUST_PLACE_ROAD` `MUST_PLACE_SETTLEMENT` | Place a road first / Place a settlement first | Please place a road first / Please place a settlement first |
| 4. 简中措辞（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L320) `errors.INVALID_STEAL_TARGET` | 该玩家不是有效偷牌目标 | 该玩家不是有效的偷牌目标 |
| 4 | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L330) `errors.NOT_A_TRADE_TARGET` `TRADE_PARTNER_NOT_READY` | 你不是该交易的目标 / 对方尚未接受该交易 | 你不是这笔交易的对象 / 对方尚未接受这笔交易 |
| 5. 发展卡用词（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L325) / [繁中](../../../platform/web/src/i18n/locales/zh-TW/catan.json#L325) `errors.CANT_PLAY_DEV_CARD` | 当前不能出该发展卡 / 目前不能出該發展卡 | 现在不能使用这张发展卡 / 現在不能使用這張發展卡 |
| 6. 银行缺货（A） | `errors.INSUFFICIENT_RESOURCES`，由 [fogGold.js:86](../../../games/catan/backend/fogGold.js#L86) 和 [buildDev.js:257](../../../games/catan/backend/buildDev.js#L257) 在银行缺货时发出 | 资源不足 / 資源不足 / Not enough resources | 新增错误码 `BANK_OUT_OF_RESOURCE`：银行没有这种资源了 / 銀行沒有這種資源了 / The bank has none of that resource left |

### 公开记录

| 项目 | 来源 | 现有文案 | 建议文案 |
| --- | --- | --- | --- |
| 7. 城市升级（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L357) / [繁中](../../../platform/web/src/i18n/locales/zh-TW/catan.json#L357) / [英文](../../../platform/web/src/i18n/locales/en/catan.json#L370) `records.cityBuilt` | {{name}} 升级到城市 / {{name}} 升級為城市 / {{name}} upgraded to a city | {{name}} 把村庄升级为城市 / {{name}} 把村莊升級為城市 / {{name}} upgraded a settlement to a city |
| 8. 垄断没拿到牌（B） | `records.monopolyPlayed`，[buildDev.js:280](../../../games/catan/backend/buildDev.js#L280) 无人持有时 `count` 为 0 | {{name}} 出了垄断卡，独占 矿石×0 | 新增 `monopolyNone`：{{name}} 出了垄断卡，但没有人有 {{resource}} / {{name}} 出了壟斷卡，但沒有人有 {{resource}} / {{name}} played Monopoly, but nobody had {{resource}} |
| 9. 银行缺货（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L368) / [繁中](../../../platform/web/src/i18n/locales/zh-TW/catan.json#L368) / [英文](../../../platform/web/src/i18n/locales/en/catan.json#L382) `records.bankShort` | 银行的 {{resources}} 不足，本轮跳过该资源 / …so nobody gets it this roll | 银行的 {{resources}} 不足，本轮无人获得 / 銀行的 {{resources}} 不足，本輪無人獲得 / The bank is short of {{resources}}, so nobody gets them this roll |
| 10. 免费道路作废（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L398) `records.freeRoadsForfeited`，[turnTimer.js:304](../../../games/catan/backend/turnTimer.js#L304) 不传玩家名 | 没有可放置的位置，放弃剩余免费道路 / No spot left, so the remaining free roads are lost | 记录加上 `name`：{{name}} 没有合法的道路位置，剩余免费道路作废 / {{name}} 沒有合法的道路位置，剩餘免費道路作廢 / {{name}} has no legal road spot, so the remaining free roads are lost |
| 10 | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L355) `records.freeRoadsStopped` | …，结束剩余免费修路 / 結束剩餘免費修路 | …，剩余免费道路作废 / 剩餘免費道路作廢（英文不变） |
| 10 | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L361) / [英文](../../../platform/web/src/i18n/locales/en/catan.json#L374) `records.roadBuildingNoSpot` | …，结束免费修路 / …played Road Building but has no legal road spot | …，免费道路作废 / …，免費道路作廢 / …played Road Building but has no legal road spot, so the free roads are lost |
| 11. 金矿产出（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L369) / [英文](../../../platform/web/src/i18n/locales/en/catan.json#L383) `records.goldProduced` | {{name}} 的金矿产出：任选 {{count}} 张资源 / {{name}}’s gold field: choose {{count}} resource(s) | {{name}} 的金矿产出 {{count}} 张资源，由其任选 / {{name}} 的金礦產出 {{count}} 張資源，由其任選 / {{name}}’s gold field yields {{count}} resource(s) of their choice |
| 11 | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L383) / [英文](../../../platform/web/src/i18n/locales/en/catan.json#L399) `records.fogGold` | {{name}} 揭开了{{terrain}}，任选 1 张资源 / …: choose 1 resource | {{name}} 揭开了{{terrain}}，可任选 1 张资源 / …可任選 1 張資源 / {{name}} revealed {{terrain}} and may choose 1 resource |
| 12. 金矿减少（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L388) / [繁中](../../../platform/web/src/i18n/locales/zh-TW/catan.json#L388) `records.goldCapped` | …收益减为剩下的 {{count}} 张 | …收益减为 {{count}} 张 / …收益減為 {{count}} 張 |
| 13. 金矿取消（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L390) / [繁中](../../../platform/web/src/i18n/locales/zh-TW/catan.json#L390) `records.goldCancelled` | 银行总库存不足，取消 {{name}} 这次的金矿领取 | 银行总库存不足，{{name}} 本次的金矿领取取消 / 銀行總庫存不足，{{name}} 本次的金礦領取取消 |
| 14. 产出被挡（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L367) / [繁中](../../../platform/web/src/i18n/locales/zh-TW/catan.json#L367) `records.blocked` | {{name}} 被强盗挡住 {{lost}} | {{name}} 的 {{lost}} 被强盗挡住 / {{name}} 的 {{lost}} 被強盜擋住 |
| 15. 英文超时（B） | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L413) `records.timeout` 与 `records.timeoutActions` | ⏱ Time’s up · {{name}}: {{action}}，动作混用 gold picked automatically / stole automatically，robberStuck 为 no legal hex, the robber stays put | ⏱ Time’s up · {{name}} {{action}}，动作统一为过去式：took gold automatically、placed pieces automatically、turn → ended the turn automatically，robberStuck → found no legal hex, so the robber stays put |
| 16. 全体交易（A） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L380) / [繁中](../../../platform/web/src/i18n/locales/zh-TW/catan.json#L380) `records.tradeProposed` | {{name}} 向 所有玩家 提议交易：… | 新增 `tradeProposedAll`，没有指定对象时使用：{{name}} 向所有玩家提议交易：… / {{name}} 向所有玩家提議交易：…（英文不变） |
| 17. 买卡图标名称（A） | [catanCopy.jsx:46](../../../platform/web/src/i18n/catanCopy.jsx#L46) `devBack` 用 `dock.devCards` | Dev cards / 发展卡 / 發展卡 | 新增 `records.glyphDevCard`：Development card / 发展卡 / 發展卡 |
| 18. 预览开局记录（A） | [useGameState.js:23](../../../platform/web/src/hooks/useGameState.js#L23) `previewStateMessage` | view/animate 模式下开局记录显示旧简中「游戏即将开始 — 第 1 轮摆放」 | 补上 `gameId === 'catan' ? readCatanStateRecord(state)`，与服务器的 `ChatHistory.recordStateMessage` 相同 |

说明：

0. `docs/copy-style.md` 要求完整的系统消息句用 `。` / `.` 收尾，其他五款游戏都这样做。
   Catan 是唯一的例外，037 第 12 项也是按 Catan 现状去掉了英文开局记录的句号。可选：
   (a) 三语的 Catan 错误提示和记录凡是完整句都补上句末标点，与规范和其他游戏一致，
   同时恢复 `records.started` 的英文句号。`⏱ 超时 · …` 这类标签式记录不加。
   (b) Catan 保持不加句末标点，把这个例外写进 `copy-style.md`，并去掉 `FRIENDLY_ROBBER_PROTECTED` 的句号。
   建议 (a)。第 1–17 项的建议文案先按不加句号列出，选 (a) 时一并补上。
6. 玩家手里有牌，但银行缺货时也会显示「资源不足」，容易让人以为是自己的牌不够。按钮平时已禁用，很少见到。
8. 引擎在无人持有时仍发 `monopolyPlayed`，需要在 [buildDev.js](../../../games/catan/backend/buildDev.js#L298) 改为发 `monopolyNone`，并在 `feedback.js` 加 schema。
10. 超时记录前面已有「⏱ 超时 · 玩家名 …」，但公开记录应能单独看懂。需要在 `feedback.js:91` 的 schema 和 `turnTimer.js:304` 加 `name`。
11. 原文像是对读者下指令。英文保留 `_one` / `_other`。
15. 中文「自动选取金矿资源」等写法不变。
16. 中文的姓名列表两侧留空格，但「所有玩家」不是姓名。英文 `offered all players a trade` 读起来通顺。
17. 读屏名称用复数的面板标题。A 另外注意到卡背 SVG 里的「?」会出现在复制的文字里，影响小，暂不处理。
18. 只影响开发预览，实际房间走服务器路径，已正确显示。

## 未采纳

- B 建议「最长道路（+2 VP）」改为「+2 胜利点」。规则书和界面一直用 VP，保持不变。
- B 建议 `records.started` 改为「游戏开始」。这条记录在建房开局时生成，此时确实是「即将开始」，保持不变。
- B 认为英文 `robberDiscard` 用现在时可以接受，不改。

## 不在本批

- 开发场景的状态消息和座位名是写死的简中（[devScenarios.js](../../../games/catan/frontend/devScenarios.js#L598) 等 7 处，以及「玩家1 (你)」），英文和繁中截图里会出现中文。
  它们是开发测试数据，不属于任何语言批次。
- 强盗落点的读屏名称（「Robber hex 1 of 18」）没有地形和可偷对象。这是棋盘读屏文字，属于 C1（`be0db01`，
  `catan.json` 的棋盘区），033 没有涉及。
- 更正：`robberMoveStarted` 与 `robberMoved` 每次连续出现两条，这两条记录属于本批。A 认为它们已正确翻译，只是内容重复。
  前一条是进入移动强盗阶段的提示（`turnLoop.js:393`），后一条是结果（`turnLoop.js:338`），按 copy-style 保留阶段切换是合理的。
  但「{{name}} 移动强盗。」读起来像已经移动完毕。用户决定改为「{{name}} 需要移动强盗。」/「{{name}} 需要移動強盜。」/
  `{{name}} must move the robber.`，已随本批接入。

## 未验证

- 第三名玩家或观战者看不到偷牌内容：开发场景只能操作座位 0。已确认公开的 `stole` 不含资源，代码只把私密记录发给偷牌双方。
- 被偷者的 `stolenFromYou`、迷雾岛记录、`bankShort`、金矿减少或取消、`blocked`、垄断、骑士、修路、成就、胜利、超时等记录没有在浏览器里触发，只核对了三语文案。
- 真实大厅房间的开局记录、刷新或重连后的记录，以及超长姓名的记录布局。

## 用户决定

2026-12-04 用户选择第 0 项 (a)，其余 18 项全部采用。修订已接入：

- 第 0 项：三语 `errors.*` 和 `records.*` 里的完整句补上 `。` / `.`（简中、繁中各 73 条，英文 77 条），
  `records.started` 的英文句号随之恢复。不加的是标签和片段：图标名称、分隔符、`victim`、
  `turnStarted`（「某某 的回合」）、`timeout` / `timeoutDiscard`（「⏱ 超时 · …」）、`timeoutActions` 和 `terrain`。
  `monopolyPlayed` 的句号放在 `monopolyVictims` 后面，因为两者拼在一起显示。
- 第 6 项：新增错误码 `BANK_OUT_OF_RESOURCE`，用于金矿领取、丰收卡和银行交易时银行缺货
  （`fogGold.js`、`buildDev.js` 三处、`trading.js`）。玩家自己的牌不够时仍是 `INSUFFICIENT_RESOURCES`。
- 第 8 项：没有改引擎，由渲染器在 `count` 为 0 时改用 `records.monopolyNone`。
- 第 10 项：`freeRoadsForfeited` 的 schema 和超时发出处加上 `name`。
- 第 16、17 项：新增 `records.tradeProposedAll` 和 `records.glyphDevCard`，删除不再使用的 `records.allPlayers`。
- 第 18 项：`previewStateMessage` 补上 Catan 分支。
- 其余各项按上表修改三语词典。相关引擎测试、开发场景回放测试和 `resource-shortage` 浏览器检查改为断言新错误码，
  渲染测试补了全体交易、指定对象交易、垄断无人持有和免费道路作废。
- `npm test`（3080 项）和零警告 lint 通过。
- 前后对照见 `.browser-check/catan-errors-records-review/index.html`：88 个词条的三语修改前后文字，
  以及修改后 390px 下 `mid-game` 结束回合、机器人行动后的实际聊天截图。
  修改前没有拍同一局面的聊天截图，因为机器人行动是随机的。
