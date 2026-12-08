# P04 审查后修订与字体诊断（2026-11-05）

状态：用户明确要求修复图标标签、应用后两项建议、检查繁体字重，并解释语言数据流；本次已实施指定修订，未改变正式字体，未再次启动 reviewer。

后续基础迁移已将词条移入JSON并清理旧适配器；以下源码行号记录本次修订时的位置。当前路径与94项实时来源索引见 [基础统一记录](007-i18next-foundation.md)。

## 已实施

- 用户自己修改的 Battle Line 英文、High Society 英文原样保留。用户还精简了 Catan 的三语卡片简介，同样保留并同步到批准对照表；没有重构或重写用户文本。
- M12 简体采用“你已加入本游戏的 {count} 个房间”，来源 `platform/web/src/i18n/p04.js:17`。
- High Society、No Thanks 的简体 brief 人数统一为 `3–5 人`、`3–7 人`，各 `games/<id>/shared/rules.js:2`；这次用户已明确授权该两项，因此仅修改人数标点/空格，规则正文仍留到 per-game support。
- 图标标签位于 `p04GlyphLabels`（`platform/web/src/i18n/p04.js:102`）。简体沿原有短标签；繁体为“木材／磚塊／羊毛／小麥／礦石”，英文为“Wood / Brick / Wool / Grain / Ore”。
- `GameMenu.jsx:309`、`:352` 显式将当前语言的 `glyphLabels` 传给 `RulesText`，后者交给 `parseInlineTokens`，再使用 InlineGlyph 既有 `title` 参数。SVG `<title>` 与 `aria-label` 继续共享同一个 label。
- 新增的是可选参数；其他 RulesText、完整规则和 InlineGlyph 调用继续使用既有名称，不自动扩大游戏规则迁移范围。
- 所有截图 HTML 的来源索引已增加三语图标标签行；当前86项来源、81张实际截图。Catan 场景图片下方同时列出从实际 DOM 提取的 hover / ARIA 名称，避免静态截图无法展示原生 tooltip 的问题。

## 字体诊断

在当前 Windows Chrome，CDP 的实际渲染字体检查证明：简体使用 `MicrosoftYaHei-Bold`，繁体使用 `MicrosoftJhengHeiBold`，英文标题/按钮使用 Segoe UI 的对应粗体。各语言请求的 CSS 字重与字号相同，例如 GameMenu 标题 `700/20px`、提交按钮 `700/16px`；繁体不是遗漏了 `font-bold`。

完全相同的文字仅改变 lang，中文实际字体会在 YaHei 和 JhengHei 间切换，粗细观感差异仍可复现。中文请求600/700/800/900在本机仍选择相同家族的 Bold 文件，单纯增加数字不能保证更粗。正式 CSS 未更换字体或字重。

来源：`index.css:6` 的 body 字体栈、Tailwind 默认 font-sans（Lobby/GameMenu 自己声明并覆盖继承栈），以及 `LocaleContext.jsx:23` 的 html.lang。诊断只覆盖此 Windows Chrome，不推广为所有平台结论。

对照：`http://127.0.0.1:5180/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/p04-font-diagnosis/index.html`。包含实际三语页面、同字样字重对照和明确标记的仅浏览器 YaHei 试验；详细证据为同目录 `report.md`、`evidence.json`。采用其他字体是另一个需要视觉确认的选择。

## 当前语言数据流

1. 服务器提供前端静态文件；P01/P04 字典随前端代码加载，不按每条文案发送翻译请求。
2. LocaleProvider 初始化优先级：仅开发时的显式 p01locale 参数、有效保存偏好、navigator.languages 中首个支持项、英文回退。
3. Settings 调用 setLocale；LocaleContext 更新 React state、html.lang、本地 boardgames.locale，并监听其他同站标签页的 storage 变化。
4. 固定文案由 P01Provider/formatP01 或 GameMenu 的 formatP04 按 key+locale 取词；动态值通过 params 插入。页面组件共享 locale，切换语言保留独立的昵称/房号输入状态。
5. 房间成功路径：浏览器发送 JOIN_OR_CREATE_ROOM（roomId/playerName/gameType，没有 locale）；服务器验证并返回经过 viewRoomForPlayer 的 room/isNew；GameMenu 根据 isNew 创建本地 M11 key+params；Dialog 在显示时翻译。当前 M11 描述符由浏览器创建，不是服务器消息协议。
6. 游戏简介由 localizeP04Game 选择三语元数据；简体 brief 继续读取原 rules.js，另两语读取 p04Briefs。简介 token 再经 glyphLabels 生成对应语言的 SVG title/ARIA。
7. 原始服务器错误仍直接作为字符串显示，没有 key 时不会进入字典查询。服务器统一返回语言无关消息描述符、客户端翻译的迁移属于后续计划，不能误称已完成。

交互流程图位于本 chat 的持久可视化目录 `language-data-flow.html`，演示固定文案、创建通知、简介图标、原始后台错误四条路径，可切换语言与房号参数；它是按源码建立的教学演示，不发送真实 Socket/API 请求。

## 验证

- 全量2,858测试/179文件通过；web lint零警告；production build通过。
- 新的 RulesText 回归先复现英文/繁体标签失败，再通过；覆盖普通文字、强调文字以及不传参数时保留原标签。
- 应用检查27场景/81张三语截图无pageerror；Catan 五个 title/ARIA 与实时语言一致，切语言后更新。独立补查1440px三语桌面简介，同样通过。
- 教学图的语言、场景、参数与步骤切换已实际测试，并检查320/390/800px不横向溢出。证据在 `.browser-check/p04-fixes-2026-11-05/`。
- 与恢复副本逐字比较：p04.js 除授权的M12和新增glyphLabels外完全保留用户编辑；两个rules.js除授权的人数排版外内容相同。保留的P01 fallback练习未修改。
- [首次两位审查报告](005-p04-review.md)保留为历史发现；本次是按用户授权修订与回归，不伪称完成了另一轮独立review。原报告记录的RA93测试清理缺口未在本次修改中处理。
