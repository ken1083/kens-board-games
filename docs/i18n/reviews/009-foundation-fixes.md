# 基础审查四项修订（2026-11-06）

授权：用户明确要求“fix 1,2,3,4”，对应[独立审查记录](008-foundation-review.md)中的通知、繁体字幕、旧工具及Catan繁体润色。工作目录仍为 `D:/OnlineGames/.worktrees/bilingual-i18n`。本批不扩大到Room剩余正文、引擎消息、完整规则或用户已延后的包大小优化。

## 已实施

1. `platform/web/src/pages/Room.jsx:330`、`platform/web/src/components/game/GameTopNav.jsx:32` 保存 `{ key: 'common:copyFailed' }`，由既有Dialog显示时翻译；不增加新状态或翻译机制。
2. `platform/web/src/i18n/locales/zh-TW/lobby.json:3` 字幕“游戲”改为“遊戲”；批准表同步。p01.test.js只同步已有字幕期望，保留的unsupported-locale学习练习未代写。
3. 旧 `src/i18n/platform-copy.browser-check.mjs` 移至 `platform/web/i18n-review/platform-states.browser-check.mjs`，移除formatP01依赖，使用现有translate和语义key，修正过期的提示/超时/提交中断言，保留21个场景。新增同一复制失败通知的三语切换、节点及原始寿命检查。finally通过自己的会话/UI离开本次测试房间；失败时保存自己的会话供恢复，不操作其他房间。新的63图输出在 `.browser-check/platform-states/`，旧dated截图保留历史记录；新图集包含JSON来源行号。
4. `platform/web/src/i18n/locales/zh-TW/games.json:20` Catan简介末句采用“地圖與可選規則以房間設定為準。”，批准表同步，其他句子不改。

当前开发入口使用 `?locale=zh-CN|zh-TW|en`；App保留 `?p01locale` 旧链接别名，新审阅脚本和链接使用通用名称。P01适配器现在只由保留的学习测试使用；历史审批ID和文档不批量改名。

## 验证记录

- 先加入两个真实调用行为回归，并更新既有字幕期望；修复前3项按预期失败（两项收到已翻译字符串，一项读到旧字形），修复后相关4文件59项通过。没有新增与单字替换逐行对应的测试。
- 迁移后的广义检查已实际运行：21场景/63图，非预期pageerror为0。同一复制失败通知三语轮换后节点保持，分别约5243/5219/5171ms到期；本次房间JZLK已通过自己的会话离开，结果记录cleanup=left-own-room。调试首轮选择器遗漏提示前缀“⚠ ”时，finally也清理了该轮自己的2FTH房间。
- [本次修正三语对照](../../../.browser-check/foundation-fixes/index.html)、[平台状态图集](../../../.browser-check/platform-states/index.html)、[结果](../../../.browser-check/platform-states/results.json)；[Lobby/Menu图集](../../../.browser-check/p04-applied/index.html)已刷新27场景/81图，无pageerror。九张修正对照图均实际加载并检查，含当前JSON编辑行号；代表性三语字幕、复制错误和Catan简介截图已视觉检查。
- Node22.22.0下 `npm test -- --maxWorkers=2` 全量2862测试/179文件通过；web lint零警告；生产build通过。当前入口538.96kB/gzip174.52kB，已登记的大小提示保留，未提高阈值。
- 独立补查实际/dev/for-sale/members场景的More菜单复制失败：同一通知从英文切繁体后正确重绘。通用locale参数优先于旧别名、旧p01locale单独使用仍可用，均通过。[补查结果](../../../.browser-check/foundation-fixes/results.json)，复现脚本为同目录probe.mjs。
- 对照恢复副本，p01.test.js只包含已批准字幕期望的一处替换，没有代写fallback练习。其余用户规则文本未修改。

广义检查仍记录既有模块请求失败导致React root清空的缺口；这是已登记的后续加载失败工作，不是本次四项的修复目标。未宣称全Room、全部玩法或全部异常已三语化。独立reviewer未在本次修订后再次启动；未来启动仍先询问用户。

## 学习练习与提交收尾（2026-11-06）

用户随后明确要求解释练习、由代理完成并提交。代理在p01.test.js新增一个测试：同一昵称key传入不支持的fr时，结果与zh-CN相同；昵称/暱稱/Nickname能区分三条路径。原formatP01实现未改，正式系统的英文缺译回退未改。这是用户委派的示例，不代表用户独立完成或熟练度提升；当前不再有该练习的保留代码。

上述“未代写”的记录描述四项修复当时的状态，本次明确委派已解除该限制。共享学习笔记在主目录更新，不把主目录其余未提交资料混入feature worktree。收尾仅创建本地逻辑提交，保留worktree；不push、合并或发布。

本次新增测试后重新运行：p01.test.js的4项通过；全量2863测试/179文件在maxWorkers=2下通过；web lint零警告；生产build通过，入口及大小提示保持538.96kB/gzip174.52kB。本次只增加测试和记录，产品实现与上轮浏览器验证一致，未重复执行144张截图矩阵。仅与本练习有关的学习说明和完成记录进入feature提交，其余主目录学习资料保留。
