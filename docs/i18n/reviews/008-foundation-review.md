# 基础迁移独立审查（2026-11-05）

用户明确要求“p01还有在用欸这个名字？开启reviewers吧”。A使用gpt-6-astra/medium，B使用gpt-6-astra/low，独立只读审查worktree当前HEAD `b432c24`；基础迁移比较范围 `ec48988..31a39bd`。保留最新Settings旗帜/主题及兼容性修改。协调者核对报告与当前源码，未修复产品。

后续状态（2026-11-06）：用户明确要求“fix 1,2,3,4”，已授权并实施下列全部修订；原始发现保留为历史记录，当前修复与验证见[修订记录](009-foundation-fixes.md)。

## 需处理的发现

| 编号 | 发现 | 当前来源 | 建议 |
| --- | --- | --- | --- |
| A1 / P2 | 复制失败通知收到时先翻译成字符串，随后切语言不会更新。浏览器复现：英文复制失败后立即切繁体，通知仍是英文 | `platform/web/src/pages/Room.jsx:330`、`platform/web/src/components/game/GameTopNav.jsx:32` | 两处改传已有 `{ key: 'common:copyFailed' }` 描述符，复用Dialog，并补通知显示期间切语言的行为检查。没有新增文案 |
| B1 / P3 | 繁体大厅字幕写成“和朋友一起玩游戲吧” | `platform/web/src/i18n/locales/zh-TW/lobby.json:3` | 建议“和朋友一起玩遊戲吧”。`src/i18n/p01.test.js:18`固定了旧字幕，后续须协调期望值与用户练习所有权，不静默代写 |
| A2 / P3维护 | 早期浏览器脚本仍依赖formatP01，并等待已不存在的“⚠ 共需要4个字母/数字”；当前场景文档仍列出该命令 | `platform/web/src/i18n/platform-copy.browser-check.mjs:6`、`:100`；`DEV_SCENARIOS.md:48` | 迁移其仍有用的Room/加载/容量等额外检查到统一审阅工具，或明确停用历史命令。不能当作完全重复文件直接删除。已纠正文档“只为练习保留”的不准确说明，脚本尚未改 |

## 可选润色（未应用）

B2：`platform/web/src/i18n/locales/zh-TW/games.json:20` 的Catan简介末句“地圖與可選規則依房間設定為準。”可改为“地圖與可選規則以房間設定為準。”，使“以…為準”搭配更自然。含义清楚，不列为阻断问题；其余段落保留。

## P01名称的实际用途

- 正式产品组件使用useCopy/语义key，没有找到p01.js或P01Provider的正式调用。
- `App.jsx:66` 的 `p01locale` 是DEV限定的初始语言参数，仍有实际开发用途；改名为通用名称属于维护选择，须同步脚本与链接。
- p01.js同时服务用户保留的p01.test.js及早期浏览器脚本；P01Provider仅找到练习调用。本轮不删除或代写练习。
- i18n-review/review-keys.js中的P01/P04映射用于历史批准记录和截图来源索引；编号不等于另一份词典，历史文档无需批量改名。

## 独立验证与证据

A独立Chrome检查：三语输入保留、校验、进入中/超时、可用性、房间单复数/ARIA、跨标签/刷新、主题、五种资源图标hover/ARIA、回退与特殊字符参数。新建通知换语言后保留原DOM节点，并在原约5秒期限到期；复制失败通知的语言冻结由真实Room组件及浏览器本地fixture复现，GameTopNav同类问题由源码调用链确认。七款大厅卡片、连接状态及300/1440px边界另有检查。

B逐条检查全部18份JSON的267个字符串叶节点和七份简体brief，共274条，完整保留每条语言、语义key、原文、源码行号与判断。独立Chrome生成25场景×三语共75张截图，覆盖所有游戏菜单、Settings及代表性表单/错误/等待状态和既有RoomPanel场景；浏览器无pageerror。

- [A完整报告](../../../.browser-check/foundation-review-a/report.md)、[A结果](../../../.browser-check/foundation-review-a/results.json)、[复制失败复现截图](../../../.browser-check/foundation-review-a/copy-failure-stale-tw.png)。复现脚本为同目录probe.mjs与lobby.mjs。
- [B完整逐条记录](../../../.browser-check/foundation-review-b/report.md)、[结构化清单](../../../.browser-check/foundation-review-b/ledger.json)、[三语实际截图集](../../../.browser-check/foundation-review-b/index.html)。复现脚本为同目录probe.mjs。

上述证据位于本机Git忽略目录，不是生产资源。两个reviewer均未创建真实房间、未访问RA93、未修改产品源码；初始开发服务未运行，由协调者启动本worktree的5180/3180后完成浏览器验证。本次没有重新跑全量测试/lint/build，不把历史结果冒充本轮新执行。未宣称真机、读屏、所有游戏对局或完整Room/规则正文已审完；已登记后续范围与用户延后的包大小优化不列为本批新漏项。

结论：先处理A1，再结束通知迁移验收；B1需用户确认措辞，B2可选，A2与P01开发命名作为维护项。审查授权不等于批准新措辞，当前产品保持原样。
