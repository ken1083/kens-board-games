# 规则面板格式与示例

GameMenu 和局内规则共用 `RulesContent`，正文由 `RulesText` 处理。未迁移游戏的数据来自
各游戏的 `shared/rules.js`。For Sale 和寻宝之战在这里保留稳定章节 ID、图标和
对应的 PDF 或编号列表设置。三语正文分别位于 `for-sale.json` 和 `treasure-hunt.json`
的 `rules` 下，由 `localizeGameRules` 组合后交给同一渲染器。

打开开发预览 [/dev-ui/rules/formats](http://localhost:5185/dev-ui/rules/formats)，可逐项查看下面 14 种格式的代码和**实际渲染效果**。也可从规则原型的「格式示例」进入。端口以当前开发服务器为准；此页不进入生产构建。

默认：连续规则卡片、顶部折叠目录、15px 正文、舒适间距、局部加粗。目录显示「规则目录 N」，N = `rules.sections.length`，即正文规则卡片数；简介、PDF 和来源不计入 N。N 的字号与视觉权重低于目录名称。

下面的 `brief`、`rulebook`、`source` 位于规则对象顶层；其余片段是 `sections` 数组里的一个对象。

## 1. 简介：brief

```js
brief: '玩家收集资源、修建道路和城镇，争取率先达到目标分。'
```

显示为简介段落：玩家收集资源、修建道路和城镇，争取率先达到目标分。

`RulesContent` 默认显示简介；GameMenu 使用 `showBrief={false}`，因为简介已在菜单介绍区展示。

## 2. 正文：body

```js
{ title: '普通段落', body: '每回合先掷骰，结算资源，再进行交易和建造。' }
```

显示为标题下方的普通段落：每回合先掷骰，结算资源，再进行交易和建造。

## 3. 标题与小标签：title / label

```js
{ label: '回合流程', title: '掷骰 → 产出 → 自由行动' }
```

显示为上方较小的「回合流程」标签、下方加粗的「掷骰 → 产出 → 自由行动」标题。目录优先使用 `label`，否则使用 `title`。两者相同则不重复显示标签。

标题对应 `<h2>` / `.rr-section h2`；标签对应 `.rr-label`。这两个字段按普通文字显示，不解析加粗或图标标记。

## 4. 章节图标：emoji

```js
{ emoji: '🎲', title: '掷骰' }
```

显示为 🎲 + 掷骰，图标位于标题旁。代码样式名是 `.rr-icon`；它是装饰，规则含义仍需写在文字里。

## 5. 局部加粗：**重点**

```js
{ title: '强调限制', body: '胜利点**仅在自己回合内检查**。' }
```

显示：胜利点**仅在自己回合内检查**。

`RulesText` 输出 `<strong>`。适用于 `brief`、`body`、列表文字、`note` 和 `examples`；建议用于成本、胜负条件和容易误解的限制，避免整段加粗。

## 6. 行内游戏图标：{{glyph}}

```js
{ title: '建造成本', body: '道路消耗 **1 {{wood}} + 1 {{brick}}**。' }
```

显示为加粗的「1 木材图标 + 1 砖块图标」，与文字共享行内基线；真实 SVG 效果见开发预览。`parseInlineTokens` 解析标记，`InlineGlyph` 渲染已注册的图标，例如 `wood`、`brick`、`sheep`、`wheat`、`ore`。

图标可与加粗组合。未注册的 token 保留原文，例如 `{{unknown}}` 不会变成图标。

Catan 的五种资源直接复用 `ResGlyph`，道路／村庄／城市／强盗复用棋盘的 `Road`／`Settlement`／`City`／`Robber`，骑士复用发展卡的 `KnightGlyph`。图标随正文字号缩放，保留可访问名称与悬停标题；`{{settlement:blue}}` 等棋子颜色写法继续可用。同一 token 在聊天与统计中的外观也同步更新。

## 7. 无序列表／bullets：list

```js
{ title: '可选行动', list: ['与其他玩家交易。', '建造道路或村庄。'] }
```

显示：

- 与其他玩家交易。
- 建造道路或村庄。

`RuleList` 默认输出 `<ul>`，样式为 `.rr-list` / `ul.rr-list`。无需在字符串里手写 `-` 或圆点。

## 8. 有序列表／number list：ordered

```js
{ title: '回合顺序', ordered: true, list: ['掷骰。', '结算资源。', '进行自由行动。'] }
```

显示：

1. 掷骰。
2. 结算资源。
3. 进行自由行动。

`RuleList` 输出 `<ol>`，样式为 `ol.rr-list`。适用于步骤和排名；数字由浏览器生成，不要把 `1.` 写进列表字符串。

## 9. 嵌套列表：text / list / ordered

```js
{
  title: '行动分类',
  list: [
    { text: '建造道路', ordered: true, list: ['支付 1 {{wood}} 和 1 {{brick}}。', '放置道路。'] },
    { text: '其他行动', list: ['交易资源。', '购买发展卡。'] }
  ]
}
```

显示为无序外层列表，内部可分别使用编号或圆点：

- 建造道路
  1. 支付 1 木和 1 砖。
  2. 放置道路。
- 其他行动
  - 交易资源。
  - 购买发展卡。

列表项既可写字符串，也可写对象；对象的 `ordered` 控制它的子列表，不改变外层列表。

## 10. 注意事项：note

```js
{ title: '使用发展卡', note: '本回合刚购买的行动卡，**不能立即使用**。' }
```

显示为带「注意」标签及主题背景的独立块：本回合刚购买的行动卡，**不能立即使用**。

对应 `<aside className="rr-note">`。章节顶层可写一个 `note`；需要多个独立注意块并交错示例时使用第 14 节的 `callouts`。原有字符串写法保留，无需手写「注意：」前缀。需要分条时可改为对象：

```js
{
  title: '注意事项列表',
  note: {
    body: '以下为格式示例：',
    list: [
      '**无序条目**可以包含 {{wood}} 图标。',
      { text: '嵌套流程', ordered: true, list: ['第一步。', '第二步。'] }
    ]
  }
}
```

显示为「注意」块里的正文与 bullets；第二项下方有编号子列表。`body` 与 `list` 都可单独使用，正文和列表文字支持同样的加粗／glyph。`note.ordered: true` 将注意事项的外层列表改为编号，不继承章节的 `ordered`。

```js
{ title: '只有编号列表', note: { ordered: true, list: ['确认资源。', '完成操作。'] } }
```

以上只显示编号列表，不生成空正文段落。开发预览的「注意事项」包含原字符串、正文加嵌套列表、仅编号列表三种实际展示。

## 11. 示例：examples

```js
{ title: '胜利点示例', examples: ['2 个村庄和 1 个城市合计 4 VP：2 × 1 + 1 × 2 = **4 VP**。'] }
```

显示为带「示例」标签和独立背景的说明块：2 个村庄和 1 个城市合计 4 VP：2 × 1 + 1 × 2 = **4 VP**。

对应 `<aside className="rr-example">`。`examples` 是字符串数组，每一项独立展示，可放多个示例。

## 12. 原文 PDF：rulebook

```js
rulebook: { href: rulebookUrl, label: 'For Sale · IELLO 2020 英文规则书' }
```

显示为「规则原文 · PDF ↗」链接、规则书名称及声明「如与规则书有出入，以网站规则为准。」。菜单与局内面板共用此声明；没有规则书链接时不显示。预览中使用仓库已有 For Sale PDF，可实际打开。

对应 `.rr-rulebook`；`href` 是 URL，使用 `target="_blank"` 和 `rel="noopener noreferrer"`。例如前端可用 `import rulebookUrl from '@games/for-sale/For-Sale_Rulebook_EN_IELLO_2020.pdf?url'` 获取 URL。For Sale 共享数据中的 `rulebook.file` 由现有菜单接入转换为 `href`；渲染器本身不解析文件名。

## 13. 来源：source

```js
source: '展示用来源文本：Catan，由 Klaus Teuber 设计。'
```

显示为底部「游戏来源」和来源文字，对应 `.rr-source`。此字段按普通文字显示，不解析加粗和图标。

## 14. 交错注意与示例：callouts

```js
{
  title: '支付税金',
  callouts: [
    { note: '只有不足额支付才破产。' },
    { examples: ['应付 5，正好有 5 时仍继续游戏。'] },
    { note: { list: ['两种颜色分别计算区域。'] } },
    { examples: ['新蓝毯不连接其他蓝毯，算 2 格。'] }
  ]
}
```

显示顺序为「注意 → 示例 → 注意 → 示例」，位于章节正文与列表之后。
每项仍使用原来的 `note`（字符串或对象）和 `examples`（字符串数组）；
每个示例独立显示。一项同时包含两者时，先注意、后该项所有示例。

有 `callouts` 时，以它替代章节顶层 `note`／`examples`，不要混用。
原有章节没有 `callouts` 时，继续先注意、后示例，无需修改其他游戏。
注意：同一 JavaScript 对象不能靠重复 `note` 字段表达多个块；后值会覆盖前值。
数组的每一项是独立对象，因此能重复使用 `note` 并保留顺序。

## 完整组合示例

```js
export const rules = {
  brief: '收集资源，发展城镇。',
  sections: [{
    emoji: '🛤️',
    label: '建造',
    title: '建造道路',
    body: '道路消耗 **1 {{wood}} + 1 {{brick}}**。',
    ordered: true,
    list: ['支付资源。', '在合法位置放置道路。'],
    note: '位置必须符合当前地图的连接限制。',
    examples: ['建造 2 条道路，需要 **2 木 + 2 砖**。']
  }],
  source: '填写实际采用的规则来源。'
};
```

这个例子的目录显示「规则目录 1」。示例仅用于介绍格式，实际游戏内容仍须与当前引擎一致。

## 当前不支持与原型功能

- 这是专用标记，不是完整 Markdown：不解析 `*斜体*`、`~~删除线~~`、Markdown 表格或正文内 `[文字](链接)`。
- HTML 按普通文字显示，例如 `<b>重点</b>` 不会变成 HTML 标签；加粗请使用 `**重点**`。
- 任意图片、颜色标记和行内 highlight 没有数据字段。
- 原型的 `emphasis: 'highlight'` 通过 CSS 给已有 `<strong>` 加背景；它不是正式规则数据语法。搜索、单章布局、密度和字号选择同样是原型比较功能。
- 同一菜单／游戏页面内保留阅读位置、目录展开状态和选中卡片的强调描边；点击章节会收起目录。卡片描边仅表示选中状态，A → B 时同步切换。再次点击选中卡片／目录条目或按 Escape 取消选择，阅读位置不变；Escape 保留原焦点，不给目录增加焦点框。切换页签后仍保持取消。手机局内有选择时 Escape 先取消、再次按才关闭 Hub。恢复选中标记不抢键盘焦点。跨刷新或离开页面保存尚未实现。

契约入口：[游戏开发指南](game-development.md#规则阅读数据)。视觉与交互规范：[规则阅读](ui-ux.md#41-规则阅读)。实现：`platform/web/src/components/game/RulesContent.jsx`、`RulesText.jsx`、`InlineGlyph.jsx`、`rules.css`。
