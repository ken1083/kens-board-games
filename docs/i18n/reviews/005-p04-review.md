# P04 独立审查结果（2026-11-05）

历史审查状态：两位 reviewer 当时确认1项漏项、提出4类可选建议，审查本身没有修改源码。用户随后授权的修订及验证见 [后续记录](006-p04-followup.md)；以下保留原始发现。

授权：用户于 2026-11-05 明确要求“你先开启 reviewers”。A 使用 gpt-6-astra / medium，B 使用 gpt-6-astra / low，独立只读审查当前 worktree（含未提交和未跟踪文件）。范围及批准记录见 [P04](004-lobby-menu-draft.md#应用记录2026-11-04)。协调者对照实际源码核对发现，审查前后记录的16份源代码、测试与规则文件 hash 全部一致。

## A — 遗漏与流程

### P2：Catan 菜单简介的资源图标 hover / ARIA 没有随语言切换

- 触发：打开 `/catan`，在 Settings 切换 English 或繁体，检查简介内五个资源 SVG 的 `<title>` 和 `aria-label`。
- 实际：两种语言仍读到 `木 / 砖 / 羊 / 麦 / 矿`；繁体下 `砖 / 麦 / 矿` 还保留简体字形。简介正文已翻译，图标描述未翻译。
- 来源：`platform/web/src/pages/GameMenu.jsx:309`、`:352` 经 RulesText 渲染 token；`platform/web/src/components/game/InlineGlyph.jsx:30` 起定义资源名称，`:153` 赋给 ARIA，`:164` 赋给原生 hover title。
- 判定：这是本批漏项。菜单顶部 brief 以及图标说明、hover、ARIA 已在范围内，不属于后续完整规则正文。
- 建议方向：为本批简介中的五个资源图标提供当前语言的标签；具体三语文案与影响范围先交用户确认，不能因复用组件而静默扩大到全部规则/游戏内容。
- 独立浏览器证据：`.browser-check/p04-review-a/results.json`、`catan-brief-en.png`、`catan-brief-zh-TW.png`；复现脚本 `probe.mjs`。

其余独立检查未确认新增流程问题：七款菜单的中英文副标题显隐、三语大厅连接/不可用状态、保存房间状态/行入口ARIA、300/390/844/1440宽度、输入过滤与保留、本地校验/提交中/超时提示切换。源码还检查了本地通知描述符、去重和到期逻辑。

验证限制：A 的独立 M11 探针先确认了切语言后通知 DOM 节点保留，随后因为 locator 绑定旧英文文字而失配，未独立完成通知到期检查。该探针失败不作为产品 bug；此前应用检查及 reducer 测试的证据保留。

清理缺口：探针异常退出并关闭了隔离浏览器，留下本地测试房间 `RA93` 和一个离线 reviewer。没有保留该隔离会话的 cookies/storageState，无法经原会话正常退出；未重启后台、绕过会话或修改其他房间来清理。后续修订浏览器探针应在 finally 中执行自己的房间清理，并使用不绑定文案的稳定通知 locator。

## B — 逐条文案质量

没有发现必须修正的语法错误。下列均是可选润色，不自动替换已确认内容：

| 项目 | 当前表达 / 建议 | 来源 |
| --- | --- | --- |
| Battle Line 英文 brief | `form formations` 可改为 `build formations`；减少相同词根重复 | `platform/web/src/i18n/p04.js:81` |
| High Society 英文 brief | `Bid your money for status` 可简化为 `Bid for status`；`eliminated and not qualified to win` 可改为 `disqualified from winning` | `platform/web/src/i18n/p04.js:93` |
| M12 简体房间汇总 | `你在本游戏有 {count} 个已加入的房间` 可改为 `你已加入本游戏的 {count} 个房间` | `platform/web/src/i18n/p04.js:17` |
| 两款简体 brief 人数排版 | `3-5人` / `3-7人` 可统一为 `3–5 人` / `3–7 人` | `games/high-society/shared/rules.js:2`、`games/no-thanks/shared/rules.js:2`；仍按用户要求留到各游戏规则批次 |

保留用户已经确认的简短 placeholder、繁体“位”、A0B8 示例、进入/创建页签，以及项目游戏名称。不因为繁体和简体表达相同而判错。

### 内容覆盖记录

- P04 全部22个 ID 均逐项检查三语：L01–L03、M01–M19；另检查 M12.one / M12.other 英文单复数。来源为 `p04.js:2`–`:29`，M12 单复数在`:20` / `:21`。
- 七款名称和卡片简介均检查三语：Treasure Hunt `p04.js:34` / `:35` / `:36`，Marrakech `:39` / `:40` / `:41`，Battle Line `:44` / `:45` / `:46`，Catan `:49` / `:50` / `:51`，No Thanks `:54` / `:55` / `:56`，High Society `:59` / `:60` / `:61`，For Sale `:64` / `:65` / `:66`。
- 七款顶部简介均检查三语：简体分别来自各游戏 `shared/rules.js:2`；繁体/英文分别为 `p04.js:72` / `:73`、`:76` / `:77`、`:80` / `:81`、`:84` / `:85`、`:88` / `:89`、`:92` / `:93`、`:96` / `:97`。
- 当前 Lobby/Menu 可见 P01 01–09（`p01.js:3`–`:11`）逐条检查三语；P01其余条目仅作术语扫描，未宣称完成其Room/对局上下文审查。
- P02 `settingsCopy.js:2` / `:3` / `:4` 中 title、language、appearance、close、light、dark、shortcut、fixedTheme 三语逐项检查；语言自称在 SettingsPanel.jsx:8。固定主题说明仅查源码，因为本次页面不触发。
- B 独立使用实际 Chrome，逐语言访问大厅、七款菜单和 Settings，生成27张当前截图与可见文本/可访问属性提取；代表性截图作视觉检查，其余页面提取文本检查。另参考现有 invalid/saved-room/valid-code 截图核对状态文案上下文，没有把已有截图冒充独立触发。
- 逐项通过/建议与细分来源完整记录：`.browser-check/p04-review-b/report.md`；提取结果 `results.json`、复现脚本 `probe.mjs` 位于同目录。

## 已登记后续内容

后台原始错误及 fallback、通知外壳 ARIA、完整规则/规则阅读器内部内容、其余 Room/对局和引擎记录仍按原计划后续迁移，不重复列为此次新漏项。完整 rules.js 正文的详细改动仍留到 per-game support；上述可选人数排版建议同样不在本次擅自修改。

下一步：用户确认需要采纳的漏项修复文案与可选润色，随后只应用批准项并回归。本报告不代表代码已经修复，也不代表平台剩余范围完成。
