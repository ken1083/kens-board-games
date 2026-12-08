# 统一 i18next 基础迁移

> **For agentic workers:** Use subagent-driven-development for independent catalog extraction, coordinator integration for runtime/callers; user requires visual acceptance before permission to launch the two Astra reviewers.

**Goal:** 将已批准 P01/P02/P04 文案迁入语义命名的词典，使用 i18next/react-i18next 统一取词，保持当前三语显示与交互。

**Architecture:** LocaleContext 继续唯一管理选语言、持久化、html.lang 和跨标签页同步。useCopy 是薄适配：将当前 locale 通过 react-i18next 官方 lng 选项交给 useTranslation。字典随前端同步加载，i18next不增加另一套自动检测或网络后端。非React调用使用同一实例的固定语言翻译。简介查询显式 skipInterpolation，避免 {{wood}} 图标与插值语法冲突。

**Tech Stack:** 现有 React19/Vite，i18next + react-i18next 精确锁定版本；无额外插件。

**Spec / authorization:** 用户在了解“统一语义key/按业务语言拆词典/迁移现有已确认文案/验证后再Room”的四步建议后回复 ok。此文件具体化该已授权基础迁移；不改文案措辞，不开始Room新文案或后台消息迁移。

## 约束

- worktree: D:/OnlineGames/.worktrees/bilingual-i18n；不得改main文件或撤销现有用户编辑。
- 所有现有文字按开始时磁盘快照保留；包括用户改过的简体图标全称、卡片简介和两款英文brief。
- 词典按语言目录和 common/lobby/menu/room/settings/games 六个 namespace 划分。点号表示结构，冒号表示namespace，采用语义key。
- P01/M01等编号只保留为文档/开发审阅映射；正式App组件不再依赖这些编号或批次模块。
- 保留p01.test.js及其用户练习；旧导出可作为开发审阅/练习兼容适配，只有一份新词典文字源。
- 通用参数统一使用i18next默认 {{name}}；英文房间汇总使用标准_one/_other和count。富文本简介跳过插值，交给既有RulesText解析图标与强调。
- 简体brief仍读取各游戏当前rules.js；其余brief/卡片/图标进入games namespace。原始后台错误保持既有待迁移状态。
- 现有通知改为本地语义key+params描述符；不能误称后台协议已迁移。

## 实施与验收

1. 提取快照并备份用户编辑；生成十八份JSON、resources.js和开发审阅key映射。通过逐条对照证明文本相同。
2. 验证并安装精确版本依赖；新增统一实例、translate、useCopy、游戏显示辅助函数。先写失败测试，再验证插值、单复数、缺key回退、React转义、简介token和并发固定语言互不影响。
3. 迁移App/provider及所有已接入P01/P02/P04的实际组件。旧批次格式器仅作开发审阅兼容，取词委托统一实例；移除自写复数/插值分支。
4. 更新测试中的取词mock、review来源索引、开发场景与架构说明。运行全量测试、lint、build、现有三语页面/异常模拟，并验证输入/通知/主题/跨标签同步不变。
5. 提供新词典行号和三语截图，等待用户检查；获本次许可后才启动两位Astra审查。

## 独立实现任务

目录与所有权：catalog提取者仅写locales/**、resources.js和审阅key映射（现为i18n-review/review-keys.js）；协调者负责其他文件与整合。无嵌套委派，不自动派reviewer。

## 风险关注

- 图标{{wood}}不得被插值吃掉；参数中的$&、HTML和用户名称保持普通React文本。
- 异步库初始化不得引入短暂错误语言或新加载文案；资源同步可用后才对外提供取词。
- 语言切换不得重挂载页面、清空输入、延长通知或发送Socket动作。
- 回退语言保持当前偏好解析；旧练习对unsupported locale的简体行为只由兼容适配维持，不代写其测试。
- 共享node_modules是既有junction，依赖安装不能破坏main的安装；优先隔离新增依赖并更新本worktree清单/lock。

## 执行结果（2026-11-05）

1–4已实施并通过当前检查；完整记录见[基础统一](../../i18n/reviews/007-i18next-foundation.md)。文字逐项比对快照一致，生产组件使用语义key，旧编号只保留开发审阅/练习适配。全量2863测试/180文件、零警告lint、build、81张三语截图、跨标签/刷新和原始输入保留均通过。入口约534.3kB触发构建大小提示；未隐藏。步骤5处于等待用户检查阶段，本次尚未启动独立reviewer，不把实现验证当作独立审查。

后续清理：删除不再使用的批次/Settings适配器、重复审阅页面及对应重复测试，工具改名并移至 `platform/web/i18n-review/`。清理后全部2860测试/179文件在 `--maxWorkers=2` 下通过；默认并发观战超时与其余复验详情见上述记录。文案及用户练习与清理前一致。用户已授权按逻辑分组创建本地commit，未授权push或合并。
