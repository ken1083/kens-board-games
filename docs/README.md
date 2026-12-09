# 文档导航

[项目首页](../README.md)

## 开始开发

| 文档 | 用途 |
| --- | --- |
| [游戏开发指南](game-development.md) | 架构、注册、引擎与前端契约、安全、测试、交付清单 |
| [UI/UX 规范](ui-ux.md) | 移动优先、导航与 More、布局、滚动、交互及视口验收 |
| [界面文案规范](copy-style.md) | 三语用词、标点、共用词条和快捷键写法 |
| [AGENTS.md](../AGENTS.md) | 代理必须遵守的规则；CLAUDE.md 引用同一入口 |
| [代理开发流程与配置（Codex / Claude Code）](agent-workflow.md) | skills 分工、MCP 选择、配置归属、维护与审计记录 |
| [Learning partnership](learn/README.md) | 边开发边学习、练习约定、学习笔记与进度 |
| [前端工作区](../platform/web/README.md) | 前端目录、共享组件与开发环境注意事项 |
| [Dev Scenarios](dev-scenarios.md) | 可复现局面、view/animate/live、浏览器验证 |
| [Dev Scenarios 分游戏说明](dev-scenarios/platform.md) | 每款游戏一份 `docs/dev-scenarios/<game-id>.md`；`platform.md` 为共享界面与 i18n 检查 |

新增游戏先读开发指南，再按 UI/UX 规范设计。修改共享行为时同时检查所有受影响游戏，不只检查最初报告问题的那一个。

## 专题与运行维护

| 文档 | 类型 / 状态 |
| --- | --- |
| [通用游戏 Timer](game-timer.md) | 共享计时与加时、服务器同步、引擎接入、各游戏规则文档要求；首个接入为 [Catan](../games/catan/TIMER.md) |
| [Render 部署](deploy-render.md) | 当前仓库部署配置与操作入口 |
| [游戏页面滚动](game-page-scroll.md) | 已实施的共享行为及当时的验证记录 |
| [规则面板格式与示例](rules-format-guide.md) | 当前支持的数据字段、逐项例子与可运行的渲染预览 |
| [键盘控制路线图](keyboard-controls-roadmap.md) | 七款游戏均已交付各自约定操作；共享键盘框架仍延后 |
| [语言与外观设置](i18n/README.md) | i18next词典、语义key、语言偏好、三语验收与迁移记录 |
| [三语术语表](i18n/glossary.md) | 2026-11 初稿术语候选，实际用词以 locales 词典和文案规范为准 |
| [i18n 清点与批次记录](i18n/inventory.md) | 各批次 review 状态与历史 |
| [平台 i18n 范围](i18n/platform-scope.md) | 平台界面迁移范围（已完成，历史记录） |
| [问题与后续工作](problems.md) | 按优先级和类别统一管理安全、可靠性、容量、规则与 UI/UX 待办 |

## 游戏资料

| 游戏 | 文档 / 代码入口 |
| --- | --- |
| Battle Line | [规则与操作](../games/battle-line/README.md)、[响应式布局基线](../games/battle-line/RESPONSIVE_UI.md) |
| For Sale | [规则与实现范围](../games/for-sale/README.md)、[当前布局差异与验证](../games/for-sale/RESPONSIVE_UI.md) |
| Marrakech | [规则说明](../games/marrakech/README.md) |
| Treasure Hunt | [规则说明](../games/treasure-hunt/README.md) |
| Catan | [前端结构](../games/catan/frontend/README.md)、[响应式布局与验收](../games/catan/RESPONSIVE_UI.md)、[游戏规则数据](../games/catan/shared/rules.js) |
| No Thanks | [规则、动作协议与场景](../games/no-thanks/README.md)、[游戏规则数据](../games/no-thanks/shared/rules.js) |
| High Society | [规则、设置、engine 合同与场景](../games/high-society/README.md) · [前端设计提案](../games/high-society/UI_DESIGN.md) |

已有游戏的旧规则说明不等于已做完整规则复审；发现与实现不一致时记录差异，不能通过改文档悄悄改变玩法。

## 构想与历史

- [候选游戏](future-games.md)：未承诺实现的灵感清单，不是当前游戏列表或权威规则来源。
- [Spyfall 草案](../games/spyfall/README.md)：未注册，保留探索材料。
- [历史设计与实施计划](superpowers/README.md)：按日期保留，不作为现行规范或未完成任务清单。

## 维护规则

- 命名采用约定式混合：根目录只放工具约定的入口文件，用全大写（`README.md`、`AGENTS.md`、`CLAUDE.md`）；其他仓库级文档都放在 `docs/`，用小写 kebab-case（如 `game-development.md`、`problems.md`），同一主题的多份文档放进子目录（如 `i18n/`）。各目录入口仍用 `README.md`；已有工具文件与游戏文档保留约定，不为统一大小写批量重命名。链接必须与实际文件名大小写一致。

- 一个主题一个权威入口：README 导航，AGENTS 约束代理，开发指南解释契约，UI/UX 规范规定共享体验，游戏文档记录特例。
- 写清“当前实现 / 交付要求 / 待做 / 历史”，不要把候选方案写成已上线功能。
- 命令以 `package.json`、部署以 `render.yaml`、接口以实际代码为准；变更时同步所属文档与相对链接。
- 历史验证结果保留日期和范围；不要改一个测试数字来暗示所有旧结论已重新验证。
- 不提交临时截图和一次性 mockup；用户明确要求保留的开发原型按代码管理。生产素材、规则原件及用户创作草稿不是清理目标。
