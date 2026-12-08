# Catan 规则书双人审查

2026-12-04 补做。范围是提交 `c3ffeed`（规则书移入 `catan:rules` 三语目录、章节重排、
`RulesText` 按界面语言显示图标悬停文字、链接 CATAN GmbH 2025 规则书 PDF）和 `c5b42e5`
（聊天里的金条图标改为行内显示，开局记录改用 `catan.started` 描述）。
两位 Opus reviewer 只读审查：A 负责遗漏（medium），B 负责三语措辞并对照引擎（low）。

A 用 Playwright 检查了游戏菜单「游戏规则」页签（`/catan?locale=…`）和局内规则
（`/dev/catan/mid-game?mode=view&seat=0&locale=…`），三语各查 1440×900 和 390×844。
14 章全文逐条导出核对：英文没有中文残留，繁中没有简体字，没有未替换的 `{{…}}`。
12 种图标的 `aria-label` 和 `<title>` 都跟随界面语言。规则书链接、`target=_blank`
与 `rel="noopener noreferrer"` 正常，章节顺序 01–14 与 rules.js 一致，目录可跳转，
页面没有横向溢出。A 在本地新建了一局双人迷雾岛，三语开局记录都按观看者语言显示。
规则阅读器没有搜索功能，这一项不适用。

B 对照引擎核对了弃牌（`turnLoop.js:175-179`，超过 7 张弃一半向下取整）、
发展卡等待与每回合一张（`buildDev.js:146,158`）、友善强盗门槛
（`robberRules.js:15-18`，按公开分数，隐藏的 VP 卡不计入）和城市升级净加 1 分
（`buildDev.js:116`），都与规则相符。

## 审查发现

| 项目 | 来源 | 现有文案 | 建议文案 |
| --- | --- | --- | --- |
| 1. 数字与图标跨行（A） | [组件](../../../platform/web/src/components/game/InlineGlyph.jsx#L174) `parseInlineTokens` | 390px 下「4 {{wood}} → 1」后换行再显示 {{ore}}，英文 11 处、繁中 7 处、简中 3 处 | 图标与前面的数字或单词放在同一个 `white-space: nowrap` 片段里，不改文案 |
| 2. 出处段落（A+B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L409) `rules.source` | Catan (卡坦岛) 由 Klaus Teuber 于 1995 年发布，本作品获 1995 年德国年度游戏奖 (Spiel des Jahres) 与… | Catan（卡坦岛）由 Klaus Teuber 于 1995 年发行，同年获得德国年度游戏奖（Spiel des Jahres）与… |
| 3. 成就句（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L535) `rules.chapters.longest-road.body` | …获得最长道路成就并获得 2 VP。 | …获得最长道路成就与 2 VP。 |
| 3 | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L545) `rules.chapters.largest-army.body` | …获得最大军队成就并获得 2 VP。 | …获得最大军队成就与 2 VP。 |
| 4. 简中用词（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L433) `rules.chapters.turn.list[1]` | 骰出其它数字时… | 骰出其他数字时… |
| 4 | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L651) `rules.chapters.room-settings.list[4]` | 骰出点数 7 时… | 骰出 7 时… |
| 5. 简中空格（A+B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L416) `rules.chapters.victory.list[0]` `[1]` `[3]` | 城市{{city}}、村庄{{settlement}}、胜利点发展卡{{vp}} | 城市 {{city}}、村庄 {{settlement}}、胜利点发展卡 {{vp}} |
| 5 | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L470) `rules.chapters.production.examples[0]` | {{dice}} 骰出 5时，… | {{dice}} 骰出 5 时，… |
| 6. 胜利条件句末（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L416) `rules.chapters.victory.list[0]` `[1]` | 城市 {{city}} **2 VP** | 城市 {{city}} **2 VP**。（第 2、3 条已有句号，三语同改） |
| 6 | [繁中](../../../platform/web/src/i18n/locales/zh-TW/catan.json#L416) | 城市 {{city}} **2 VP** | 城市 {{city}} **2 VP**。 |
| 6 | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L429) | City {{city}}: **2 VP** | City {{city}}: **2 VP**. |
| 7. 简中顿号（B） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L638) `rules.chapters.fog-island.examples[1]` `[2]` | 1 {{wood}}，1 {{brick}} 和 1 {{sheep}} / （1 {{wood}}，1 {{brick}}，1 {{sheep}}） | 1 {{wood}}、1 {{brick}} 和 1 {{sheep}} / （1 {{wood}}、1 {{brick}}、1 {{sheep}}） |
| 8. 英文图标当名词（A+B） | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L567) `rules.chapters.setup.body` | places 2 {{settlement}} and 2 {{road}} roads for free | places 2 settlements {{settlement}} and 2 roads {{road}} for free |
| 8 | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L570) `rules.chapters.setup.list[1]` | places another {{settlement}} + {{road}}. | places 1 more {{settlement}} + 1 {{road}}. |
| 8 | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L462) `rules.chapters.building.examples[0]` | upgrade one of your {{settlement}}. | upgrade one of your settlements {{settlement}}. |
| 8 | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L650) `rules.chapters.fog-island.examples[0]` `[1]` | next to C’s two {{city}} | next to C’s two cities {{city}} |
| 8 | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L554) / [繁中](../../../platform/web/src/i18n/locales/zh-TW/catan.json#L554) `setup.body`（可选） | 2 个 {{settlement}} 与 2 条 {{road}} 道路 | 2 个村庄 {{settlement}} 与 2 条道路 {{road}} / 2 個村莊 {{settlement}} 與 2 條道路 {{road}} |
| 9. 英文双冒号（B） | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L517) `rules.chapters.player-trade.body` | **Accepting an offer doesn’t swap any cards yet**: the player who made the offer confirms it: | **Accepting an offer doesn’t swap any cards yet.** The player who made the offer must confirm it: |
| 10. 英文 VP 卡说明（B） | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L539) `rules.chapters.dev-cards.note` | Victory Point cards don’t wait (they’re never played) and count right away. | Victory Point cards aren’t played, so they have no waiting rule and count right away. |
| 11. 英文缺动词（B） | [英文](../../../platform/web/src/i18n/locales/en/catan.json#L665) `rules.chapters.room-settings.list[5]` | **Victory point target**: 5–20 VP, or the default for the player count. | **Victory point target**: Set it to 5–20 VP, or use the default for the player count. |
| 12. 开局记录句末（A、B 意见相反） | [简中](../../../platform/web/src/i18n/locales/zh-CN/catan.json#L325) / [繁中](../../../platform/web/src/i18n/locales/zh-TW/catan.json#L325) / [英文](../../../platform/web/src/i18n/locales/en/catan.json#L333) `records.started` | 游戏即将开始，先进行第 1 轮摆放 / 遊戲即將開始，先進行第 1 輪擺放 / The game is about to start. Setup round 1 comes first. | 见说明 12 |

说明：

1. `parseInlineTokens` 把图标前的文字和图标分成两个节点，浏览器可以在中间断行。
   截图：A 的 `en-390-banktrade-example.png`（会话临时目录）。改组件即可覆盖所有游戏的规则文字。
2. 繁中已是这种写法。commit 说出处段落原样搬过来，所以问题早于本批，但本批是它第一次审查。
6. 胜利条件四条，前两条没有句末标点，后两条有。
8. 规则里的 `{{settlement}}` 只显示图标，读屏读作 `Settlement`（单数）。英文写成
   `one of your Settlement`、`C’s two City` 不通，所以在图标前补上名词。
   中文「2 个 {{settlement}}」读起来通顺，只有「2 条 {{road}} 道路」名词放在图标后面，与其他行不一致，所以列为可选。
12. 规范要求完整的系统消息句用 `。` / `.` 收尾，B 据此建议给中文补句号。
    A 指出 Catan 其余 60 条英文记录和全部中文记录都没有句末标点，只有这条英文有，建议去掉英文句号。
    这是全部 Catan 记录的统一问题，属于「错误与记录」批次（另一会话审查）。
    建议本条先跟随那一批的决定。如果单独决定，可选：
    (a) 按规范给中文补 `。`，其余记录留给那一批；(b) 去掉英文句号，与现有记录一致。

## 未采纳

- B 建议繁中 `rules.chapters.turn.note` 的「占用」改为「佔用」。繁中所有词典
  （battle-line、catan、marrakech、treasure-hunt）都写「占」，这是台湾教育部的标准字，保持不变。

## 不在本批

- 开发场景的提示消息（如「主阶段 — 建造 / 交易 / 买卡 / 结束回合」「游戏结束！」）在英文下仍是中文。
  这是「替换过的消息按原文显示」的设计，只用于开发预览。
- 规则书链接的 ↗ 设为 `aria-hidden`（`RulesContent.jsx:70-73`），读屏不会提示在新标签页打开。链接组件早于本批。
- 页面 `<title>` 在三种语言下都是 `web`。
- 验证缺口：没有开发场景会产生金矿或迷雾岛的聊天记录，所以金条图标行内显示只核对了代码
  （`RecordGlyphs.jsx:7` 的 `display: inline-block`），没有在浏览器里看到。
- A 在本地开发服务器上留下了一个双人房间 QS49。

## 用户决定

2026-12-04 用户确认全部采用，第 12 项采纳 A 的建议。修订已接入：

- 第 1 项：`parseInlineTokens` 把图标与它前面的最后一个英文单词或数字（中文取一个字）、
  后面紧跟的标点放进同一个 `whitespace-nowrap` 片段。规则和聊天共用这个函数。
  新增渲染测试覆盖「4 {{wood}} → 1 {{ore}}.」和「相邻的{{settlement}}。」。
- 第 2–11 项按上表修改三语词典。第 8 项连同可选的中文「2 个村庄 {{settlement}} 与 2 条道路 {{road}}」一起改了。
- 第 12 项去掉英文 `records.started` 的句号，与其余 Catan 记录一致。中文不变。
  引擎里的旧格式简中文字没有改。
- `npm test`（3080 项）和零警告 lint 通过。
- 三语前后对照见 `.browser-check/catan-rules-review/index.html`，390px 下的 14 章与出处。
  修改前截图来自 HEAD `4a2ca8e` 的临时检出。
