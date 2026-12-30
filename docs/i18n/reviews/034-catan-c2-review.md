# Catan C2 操作弹窗双人审查

2026-12-04 补做。范围是提交 `f6e3fad`：弃牌、偷牌、资源选择（丰收、垄断、金矿）、玩家与银行交易面板，
以及金矿 toast。两位 Opus reviewer 只读审查：A 负责遗漏（medium），B 负责三语措辞（low）。

A 用 Playwright 驱动的 Edge 检查了 `discard`、`hud-steal`、`hud-monopoly`、`hud-bank-empty`、
`resource-shortage`、`hud-gold-last`、`plenty-last-card-hidden`、全部 `hud-trade-*`（含座位 1）
和 `mid-game` 的玩家与银行交易。三语 1440×900，en 与 zh-TW 另查 360×740 和 568×320。
四个组件和金矿 toast 没有残留的未翻译文字，英文复数正确，各尺寸没有溢出。
`bankRetry` 和 `picker.retry` 需要服务器拒绝才会出现，只在代码中核对。读屏结论来自 Chromium 无障碍树。

## 读屏与程序问题

| 项目 | 来源 | 现状 | 建议 |
| --- | --- | --- | --- |
| 1. 已选区标签用了标题（A，含上批线索） | [TradeModal.jsx](../../../games/catan/frontend/components/hud/TradeModal.jsx#L570)、[DiscardModal.jsx](../../../games/catan/frontend/components/hud/DiscardModal.jsx#L96)、[ResourcePickerModal.jsx](../../../games/catan/frontend/components/hud/ResourcePickerModal.jsx#L329)；`trade.selectedGroup`、`removeAria`、`trayAddAria`、`wantContext` | 读成「選擇要棄的牌已選資源」「把木材加入你出」「Add Wood to Choose cards to discard」「要換的資源已選資源」 | 改传专用名词：要弃的牌 / 你出的资源 / 你要的资源 / 金矿资源 / 丰收资源（繁中、英文对应）。`selectedGroup` 改为「已选：{{context}} / 已選：{{context}} / Selected {{context}}」 |
| 2. 方案行没有资源名（A） | `OfferLine`（[TradeModal.jsx](../../../games/catan/frontend/components/hud/TradeModal.jsx#L344)） | 读成「Give [图] 1 [图] 1 Get [图] 1」 | 图标加 `aria-hidden`，每个资源用 `dock.resourceCount` 作名称，例如「木材：1 张」 |
| 3. 玩家名标签无效（A） | [TradeModal.jsx](../../../games/catan/frontend/components/hud/TradeModal.jsx#L253) `trade.playerNameAria`、`proposerAria` | `aria-label` 在没有 role 的 `<span>` 上，读屏只读名字 | 加 `role="group"` 使标签生效 |
| 4. 成交按钮不分对象（A） | [TradeModal.jsx](../../../games/catan/frontend/components/hud/TradeModal.jsx#L259) `trade.confirm` | 两人接受时，两个按钮都叫「成交」 | 新增 `trade.confirmAria`：与{{name}}成交 / 與{{name}}成交 / Deal with {{name}} |
| 5. 银行空时没有说明（A） | `BankTradeBody`（[TradeModal.jsx](../../../games/catan/frontend/components/hud/TradeModal.jsx#L442)） | 换入格全部禁用，仍显示「最多 1」和「点多次可多选」 | 新增 `trade.bankEmpty`：银行已空，暂时无法交换。/ 銀行已空，暫時無法交換。/ The bank is empty, so you can’t trade with it right now. |
| 6. 选中状态（A） | `TabBtn`（[TradeModal.jsx](../../../games/catan/frontend/components/hud/TradeModal.jsx#L622)）、银行换出格（#L513） | 只有视觉上的选中 | 加 `aria-pressed` |
| 7. 状态不播报（A） | [StealPicker.jsx](../../../games/catan/frontend/components/hud/StealPicker.jsx#L148) 等待文字、[TradeModal.jsx](../../../games/catan/frontend/components/hud/TradeModal.jsx#L287) 回应提示 | 普通 `div`，点按钮后的结果不播报 | 与弃牌、交易一样用 `role="status"` |
| 8. 19 张上限（A） | [TradeModal.jsx](../../../games/catan/frontend/components/hud/TradeModal.jsx#L572) | 到 19 张后格子禁用，悬停仍说「点击加入」 | 悬停改为：最多 19 张 / 最多 19 張 / Up to 19 |
| 9. 头像字被读出（A） | 弃牌、偷牌面板的玩家头像 | 读成「玩 玩家2 8 cards」 | 头像首字加 `aria-hidden` |

## 文案

| 项目 | 来源 | 现有文案 | 建议文案 |
| --- | --- | --- | --- |
| 10. 英文补 Please（A+B） | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L237) `trade.playerTradeOpenHint` | Finish or withdraw it on the Players tab before using the bank or a port. | Please finish or withdraw it on the Players tab before using the bank or a port. |
| 10 | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L259) `trade.bankRetry` | {{error}}. Choose the remaining trades again based on your current hand. | {{error}}. Please choose the remaining trades again based on your current hand. |
| 11. 简中冒号（A+B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L199) `trade.summary` | 方案: {{give}} 换 {{want}} | 方案：{{give}} 换 {{want}} |
| 12. 句末标点（A+B） | `trade.hintAccepted`、`hintRejected`、`hintReconsider`、`picker.plentyOne`、`picker.monopolySub` | 英文两句带句号，中文都不带。`hintReconsider` 三语都不带 | 都是完整句子，中文补「。」。`hintReconsider` 改为：考虑中，想好了再选择接受或拒绝。/ 考慮中，想好後再選擇接受或拒絕。/ Thinking it over. Accept or decline when you’re ready. |
| 13. 偷牌读屏（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L167) `steal.targetAria` | {{name}}，{{count}} 张手牌，选择随机偷取一张 | {{name}}，{{count}} 张手牌，随机偷一张 |
| 14. 省略号（A+B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L205) / 繁中 `trade.waitingAccept` | 等待对手接受…… | 等待对手接受… / 等待對手接受… |
| 15. 多余空格（A） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L229) / 繁中 `trade.bankSummary` | 用 4 張 小麥 換 1 張牌 | 用 4 张小麦 换 1 张牌（张与资源名之间去掉空格） |
| 16. 银行空重复（A） | `picker.plentyEmpty` 与 `picker.bankEmpty` | 副标题「银行已空」下面紧接「银行已空，暂时无法领取资源。」 | 副标题改用 `plentyTwo`「从银行选择 2 种资源」，由状态句说明银行已空 |
| 17. 英文按钮（A） | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L243) `trade.exchange` | Trade | Exchange，与中文「交换」一致，也不与弹窗标题重复 |

说明：第 12 项 B 原本建议去掉英文句号。这些提示都是两句话，按[文案规范](../../copy-style.md#用词与标点)
完整句子要加句号，所以合并时采用 A 的方向，给中文补「。」。

## 不在本批

- 系统记录「主阶段 — 建造 / 交易 / 买卡 / 结束回合」在 en 和 zh-TW 显示简中，留给错误与记录批（036）。
- 开发场景的玩家名「玩家1 (你)」是场景数据，不是遗漏。

## 用户决定

2026-12-04 用户确认全部采用，修订已接入：

- 第 1 项：`ResourceTrayBlock` 和资源选择面板新增 `context`，分别传 `trade.giveContext`、`wantContext`、
  `discardContext`、`goldContext`、`plentyContext`。`selectedGroup` 改为「已选：{{context}}」。
  例如繁中弃牌读作「把木材加入要棄的牌」「已選：要棄的牌」。银行换入沿用「你要的资源」。
- 第 2–4 项：方案行资源读作「木材：1 张」，玩家名加 `role="group"`，成交按钮读作「与玩家2成交」。
- 第 5 项：银行能确认为空时，换入标题不再显示上限，底部显示 `trade.bankEmpty`。
- 第 6、7 项：页签和银行换出格加 `aria-pressed`。偷牌提示和回应提示改为 `role="status"`。
- 第 8 项：玩家交易「你要」加 19 张上限，到上限后格子禁用，悬停为 `trade.trayTitleMax`。
- 第 9 项：弃牌、偷牌头像首字加 `aria-hidden`。
- 第 16 项：丰收在银行为空时副标题改用 `plentyTwo`，删去不再使用的 `picker.plentyEmpty`。
- 其余文案按上表修改。`modal.browser-check.mjs` 里的按钮名同步为「添加砖块到你要的资源」。
- `npm test`（3080 项）和零警告 lint 通过。三语前后对照见 `.browser-check/catan-c2-review/index.html`。

## 后续修改（2026-12-18，用户批准）

`picker.retry` 和 `trade.bankRetry` 原本在 `{{error}}` 后再加标点，而所有错误文本本身已以 `。`／`.` 结尾，玩家会看到「银行没有这种资源了。，请重新选择。」和「…了。。请以当前手牌为准…」，英文为 `left.. Please`。三语模板改为直接接在错误后面：`{{error}}请重新选择。`、`{{error}}請重新選擇。`、`{{error}} Please choose again.`（`bankRetry` 同理），其余文字不变。`catanCopy.test.js` 检查两段提示的三语结果，并要求每条 Catan 与共享错误都以句末标点结尾，防止以后接出没有标点的句子。

补充（2026-12-19，用户批准）：上文「所有错误文本都以句末标点结尾」不含共享错误。服务器的 `GAME_ERROR` 会附带未翻译的中文原文，
`useGameState` 之前把原文直接交给 `onGameError`，例如英文界面显示「❌ 操作失败：服务端处理时出错 Please choose again.」。
现在共享错误码先换成 `common:gameFeedback.errors.*` 的当前语言译文再交给游戏，Catan 引擎错误码照旧原样传递。
