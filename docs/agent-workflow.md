# 代理开发流程与配置（Codex / Claude Code）

本仓库同时使用 Codex 和 Claude Code 开发，两者共用 `AGENTS.md`（`CLAUDE.md` 通过 `@AGENTS.md` 导入）。下文未特别标注的流程对两者都适用；工具专属的配置分别标出。Claude Code 部分于 **2026-12-02** 迁移时补充。

本页负责代理工作流和配置维护；强制工程规则仍以 [AGENTS.md](../AGENTS.md) 为准，游戏契约见[开发指南](game-development.md)，界面要求见 [UI/UX 规范](ui-ux.md)。工具审计状态是 **2026-10-03 本地快照**；下方多 agent 与模型策略于 **2026-11-01** 更新。审计快照不代表其他机器、账号或后续版本。

下文涉及的本地 MCP 配置、索引、个人技能改动及其检查数字属于这份审计快照，并非仓库默认配置或本次 Catan 合并的交付项。`.codex/config.toml` 未随文档整合提交；其他机器需按自身已批准配置核实工具状态。

## 目前具备什么

仓库已有工程约束、Superpowers 流程技能、简化实现指导、测试、Git pre-push hook、GitHub CI 和可复现浏览器局面。已经具备成熟个人开发流程的主要组成部分；工具数量不能证明效率或交付质量。

仍需靠实际任务衡量：返工原因、漏掉的回归、检查是否执行、每次改动耗时，以及验证结果能否复现。本轮没有性能或成本对照实验，不能量化相对“专业团队”的差距。

## 配置放在哪里

| 层级 | 权威入口 | 责任 |
| --- | --- | --- |
| 项目规则 | `AGENTS.md` | 工程护栏、必跑检查、技能选择边界 |
| 项目文档 | `docs/`、`DEV_SCENARIOS.md` | 架构、契约、界面要求、场景和操作说明 |
| 项目技能 | `.agents/skills/board-game-uiux/SKILL.md` | 按任务选择已有设计技能 |
| 项目工具配置 | `.codex/config.toml` | 仓库特有的 MCP 启动方式 |
| 个人技能 | 当前安装的 `~/.codex/skills/` | 跨项目的个人方法；本会话已发现这些技能 |
| 个人设置 | `~/.codex/config.toml` | 模型默认值、个人 MCP、插件开关 |
| 上游插件 | 插件自己的包与更新机制 | Superpowers、Ponytail、浏览器、文档等能力 |

Claude Code 对应的位置：

| 层级 | 权威入口 | 说明 |
| --- | --- | --- |
| 项目规则 | `CLAUDE.md` → `@AGENTS.md` | 只做导入，不复制规则 |
| 项目工具配置 | `.mcp.json`（已提交） | `codegraph` 与使用锁定依赖的 `playwright` |
| 项目技能入口 | `.claude/skills/board-game-uiux/SKILL.md`（已提交；`.claude/` 只共享 `skills/`、`agents/`、`settings.json`，其余如 `settings.local.json`、`worktrees/` 仍被忽略） | 仅指向 `.agents/skills/` 原文件，不复制内容 |
| 项目本地设置 | `.claude/settings.local.json` | 本机权限与已批准的 MCP；不放共享规则 |
| 个人技能 | `~/.claude/skills/` | UI 技能是指向 `~/.codex/skills/` 的目录链接（junction），两个工具共用一份 |
| 个人设置 | `~/.claude/settings.json` | 默认模型、effort、插件开关 |

共用技能只在 `~/.codex/skills/` 修改，内容保持与工具无关（不写死某个工具的工具名或模型名）。`image-to-code` 依赖 Codex 的图像生成，未接入 Claude Code。

Codex 原生项目技能目录是 `.agents/skills`，项目配置需项目受信任才加载。个人技能当前旧目录已能被本会话发现，不为统一目录名重复安装一份。插件缓存不作为用户配置的编辑入口，升级时会被替换。

原 `.agents/rules/skill.md` 和 `frontend-design.md` 是其他工具风格的 `always_on` Markdown，不是 Codex 的命令审批 `.rules` 文件，也不在已核实的原生技能发现路径内。它们已删除：简化与定向编辑要求由 AGENTS/Ponytail 承接，界面规则归项目协调技能，避免维护两套冲突设计指令。

## 每次怎么开发

本项目默认同时采用 [learning partnership](learn/README.md)：简短解释、用户尝试、即时反馈。学习进度见 [progress](learn/progress.md)；留给用户的代码必须等待其尝试，相关功能集成并完成工程验收后才算交付。用户可明确暂停某次任务的练习。

1. 描述目标和验收例子：例如“Room 的按钮在 320px 溢出，保留主题，按钮可点击且不产生横向滚动”。
2. 代理读取项目入口、相关文件和实际数据流，判断是小修复、行为变更还是新功能。
3. 只加载有用的技能。小修复按既有约定直接处理；需要设计或多步实施时才展开讨论和计划。已有批准范围和设计可继续使用。
4. 修改最小必要范围。行为变更使用能暴露问题的回归检查；文字/配置调整检查结构、路径和实际命令，不制造与实现逐行对应的应用测试。
5. 执行 AGENTS 的验收要求。前端修改必须 lint、全量测试和相关浏览器场景；没有场景就明确缺口。
6. 汇报改动、执行过的检查及限制。记录持久决策到所属文档，任务结束不依赖代理继续驻留。

### 先参考成熟方法，再结合项目实施

所有任务在选择方案前，先了解项目已有模式，再参考相关的官方文档、标准、维护良好的库，以及有可核实生产使用背景的工程实践。用户希望学习经过大量实际使用验证的方法，包括成熟商业团队的经验；引用时给出来源，不凭团队规模、收入或“大家都这样做”作结论。

- 先查标准库、现有依赖和成熟方案能否解决问题，再决定是否需要自写机制。新增依赖仍必须有本次任务的具体用途。
- 根据本项目的栈、规模、复杂度、部署和维护成本比较选择。小修复只需核对相应模式或文档；已有批准方案可直接沿用，不为满足形式重做发现流程。
- 用简明解释与具体例子带用户理解：方案怎样工作，数据经过哪些文件，框架负责什么、项目仍负责什么，以及选用或偏离成熟方法的理由。技术选择的说明和学习过程随工作进行，不全部留到最后。
- 将可证实的事实、参考建议和代理推断分开。缺少来源时说明不确定性；自定义基础设施或偏离既有原则时记录原因与代价。

例如本项目三语取词采用 [i18next](https://www.i18next.com/translation-function/essentials) 的语义key、插值和单复数机制，按业务划分 [namespace](https://www.i18next.com/principles/namespaces)，通过 [react-i18next](https://react.i18next.com/latest/usetranslation-hook) 适配React；现有LocaleContext继续负责偏好和跨标签同步。解释时展示 `menu:nickname.placeholder` 怎样从当前语言JSON流向组件，而不是只说“使用了专业库”。实际实现以 [i18n文档](i18n.md) 为准。

### 保留用户正在修改的文件

用户在代理工作期间修改的磁盘内容是当前基线。旧消息、压缩摘要、上一次读取结果和 Git HEAD 都不能覆盖它。

1. 用户告知完成编辑后，重新读取相关文件与 Git 差异；将涉及本次工作的用户文件复制到 Git 忽略的 `.browser-check/recovery/<时间>/`。副本只用于恢复，不进入构建；后续快照另存，不覆盖旧副本。
2. 每次补丁前重读目标文件，只改已授权的局部；若内容与先前读取不同，先按最新文件重新计算补丁。不要整份重写、checkout/restore 或从旧快照回填未经授权的内容。
3. 测试与浏览器验证结束后，再与用户基线对照。未授权修改的用户文件应保持一致；需要修改的文件应只包含已授权差异。通过测试不能替代这项核对，因为旧文案也可能通过测试。
4. 发现意外变化时，保存当前版本、停止向该文件写入并核对来源。用户已要求恢复时，按最新可证实版本恢复并复核；不能把推测写成已查明的原因。

这项流程能够发现变化并保留恢复材料，不能阻止其他编辑器、程序或任务稍后写入同一文件。同一文件需要并行修改时，先协调范围或采用独立 worktree。

### Superpowers、Ponytail 和项目规范

- **Superpowers** 提供诊断、设计、计划、实现、复审和验证的方法。按任务选技能；用户已提供的设计/计划无需反复重做。
- **Ponytail** 帮助避免不必要的依赖、抽象和额外改动。它不会降低输入验证、错误处理、可访问性或项目验收要求。
- **项目规范** 决定实际架构、游戏规则和检查命令。技能里的 Next.js、Canvas、营销配色等默认值不能替代这个仓库的 React/Vite、DOM 棋盘和语义颜色。
- 用户的任务授权与选择持续有效。仅当缺少必要输入、存在真正无法判断的选择，或操作本身需要授权时再询问；不可因流程模板反复索取同一批准。

## 多 agent 怎么用

小改动直接执行。项目授权将范围明确、可独立完成且有清晰验收的任务委派给子代理，但先判断是否值得交接。已有批准计划、任务大多独立且用户未选择 inline 时，使用 `subagent-driven-development`（SDD）；不能只因过去常用单代理就自行将计划写成 inline。任务高度耦合时由主代理处理。主代理负责协调、教学、集成与最终验证，子代理不是常驻员工。

普通委派与完整 SDD 是不同流程。完整 SDD 按当前 skill 执行逐任务复审和最终全分支复审，不静默省略，也不额外叠加同范围的重复复审。留给用户的学习练习不得委派或代写。

分工需要说清目标、可写文件、禁止触碰的范围、验收结果和依赖。并行写作应分配不重叠的文件；同一个文件由一个实现者修改。需要独立分支或同时开发时使用 worktree，并在集成后执行最终验证。

委派使用独立上下文（Codex 当前接口支持 `fork_turns="none"`；Claude Code 使用非 fork 的子代理），提供任务说明、必要代码入口、约束和验收，不复制整段聊天。合并同类小改动；报告简明返回结果、改动与检查证据，较长材料按文件传递。避免主代理重复实现、子代理继续分派，以及对未变化代码反复执行相同检查；项目最终验收要求仍须满足。

例子：修改抽牌输入验证时，实现者检查前端发出的 `{ count: 2 }` 和服务端上限；复审者检查 `{ count: 999 }` 是否拒绝且不部分修改状态，以及广播是否暴露对手手牌。简单按钮文案没有必要安排四个角色。

任务内子代理与用户创建的独立聊天是两种形式。查看子代理用当前会话提供的 agent 状态能力；独立聊天出现在侧栏。不要把旧插件里某个 CLI 参数或 `agent_type` 示例当成所有 Codex App 版本都支持的工具参数。

### 模型与成本

以下是 2026-11-01 的任务映射，委派前仍须核对当前工具允许的模型和推理强度；模型不可用时说明替代选择，不照抄过期名称。每次委派显式选择两者，配置默认值只是兜底。主代理在 App 中选择，项目不强制覆盖用户的主模型。

| 工作 | 当前建议 | 边界 |
| --- | --- | --- |
| 单文件机械改动、已完整定义的独立实现 | `gpt-6-luna` / `high` | 仍需实际验收；不能只因文件少就忽略复杂逻辑 |
| 跨文件整合、调试、普通复审 | `gpt-6.1-sol` / `medium` 起步 | 按复杂度提高推理；不让低成本模型反复盲试 |
| 重大未决取舍 | `gpt-6-astra` / `low` 起步 | 提供候选方案、证据与约束；主代理整合，产品选择由用户决定 |

Claude Code 对应映射（2026-12-02）：

| 工作 | 子代理模型 | 主会话建议 |
| --- | --- | --- |
| 大范围检索、单文件机械改动 | Haiku | 文档、课程记录、文案：Sonnet / `medium` |
| 跨文件整合、调试、普通复审 | Sonnet | 一般功能与 bug：Opus / `high`（日常默认） |
| 重大未决取舍、SDD 最终全分支复审 | Opus | 难调 bug、规则引擎、隐私投影：Opus / `xhigh`；`max` 仅在 `xhigh` 不足时 |

主会话的模型和 effort 在 App 中选择，长期默认值在 `~/.claude/settings.json` 的 `model` 与 `effortLevel`。同一问题两次未解决时再提高一档，而不是让低档模型反复盲试。

不设常驻架构师；架构事实和已接受决策写在所属文档。更换持久化方案等高影响取舍适合咨询；按既有契约添加游戏选项通常无需咨询。完整 SDD 当前还要求最终全分支复审使用最强可用模型，因此其调用成本高于普通委派；不能把日常委派的模型建议用于绕过该要求。

并发上限 `2` 是主代理之外最多两个子代理，不是总调用数或 token 预算。当前安装的 SDD 顺序派发实现者，通常无需提高；确实需要三个以上独立调查同时运行时再调整配置。增加上限本身不会自动调用更多代理。

TOML 默认值、项目指令和当前会话工具是不同层。用户当前的 `.codex/config.toml` 控制默认值，显式委派值可以覆盖；修改文件不证明当前会话已重新加载。应在新会话核对实际调用模型与行为，不为验证配置额外制造无用任务。依据：[OpenAI Subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents)。

## UI 技能分工

具体路由见[项目协调技能](../.agents/skills/board-game-uiux/SKILL.md)。

| 技能 | 适合的工作 | 边界 |
| --- | --- | --- |
| `redesign-existing-projects` | 审计和演进已有界面 | 保留事实内容、玩家/地形/状态颜色、棋盘空间；装饰建议按场景取舍 |
| `ui-ux-pro-max` | 未解决的 UX、颜色、字体、响应式和可访问性决策 | 搜索脚本路径从 skill 自身位置解析；现有设计系统不需每次重建 |
| `game-ui-frontend` | 棋盘、HUD、回合操作、覆盖层 | 保留现有渲染器；3D 摄像机和指针锁规则只适用于实际 3D 游戏 |
| `design-taste-frontend` | Lobby、GameMenu、营销式入口的视觉方向 | 不用于玩法界面；保留已有 stack 和设计输入 |
| `image-to-code` | 用生成图片建立营销网站参考再实现 | 保留分区大图、分析和忠实实现；小修复、玩法界面和已有 Figma 稿不生成替代方案 |

引入或替换新的 UI 技能仍需遵循 AGENTS 的用户选择规则。这里整理已有技能，不建立第二套协调框架。

本轮个人技能修改：`image-to-code` 入口从 1,228 行精简为 70 行，保留核心生成/分析/实现流程；`design-taste-frontend` 入口从 1,206 行整理为 50 行，原详细正文完整保存在其 `references/design-guide.md`，按需读取。入口变短能减少无关指令被加载，但本轮未测量实际 token 或耗时节省。

## Plugins 与 MCP 的选择

| 能力 | 使用情形 | 审计结果或边界 |
| --- | --- | --- |
| Codex 原生文件、终端、补丁 | 读取、实现、运行项目检查 | 优先使用；无需额外 MCP 才能写代码 |
| Superpowers / Ponytail | 流程方法 / 实现范围控制 | 已在当前会话可用；保留，不修改上游缓存 |
| Browser + Node REPL | App 浏览器检视、截图、交互验收 | 上一轮已成功检视共享对话及 HTML；运行环境由 App 管理 |
| Playwright MCP | 需要独立 Playwright 浏览器能力的任务 | 项目启动改为本地锁定依赖；与 App 浏览器选一个适合的后端执行同一验收 |
| CodeGraph MCP | 符号关系、调用方和影响范围 | 本轮修复未初始化问题；已建立本地索引并成功读取状态。索引不替代测试，修改后留意同步状态 |
| GitHub / Code Review | 仓库、PR 和独立复审 | 配置/会话能力可见；本轮未验证远程登录和 PR 权限 |
| Notion / Figma | 用户要求使用相应资料或设计 | 会话工具可见；个人 Notion MCP 也配置了入口。本轮未读私有文档或测试远程登录，不认定两条入口均健康 |
| Documents、PDF、Spreadsheets、Presentations、Templates、Visualize | 相应交付物 | 保留跨任务用途，不因这次游戏任务用不到就卸载 |
| Sites / Work Pets / Computer Use | 用户需要网站托管、宠物或桌面操作时 | 不引入日常游戏开发流程 |

个人配置中有 12 个显式启用的 plugin 条目；本会话同时暴露其他插件技能。缓存包、启用设置、会话工具和远程服务认证是不同证据，不能把缓存目录数量写成可用连接数量。

个人 MCP 条目包括 `codegraph`、`playwright`、`notion`、`node_repl` 和已禁用的 `cua_repl`。App 的运行时、令牌、OAuth、审批和沙箱设置保持由其所属设置管理；本轮没有放宽权限或修改凭据。

Claude Code（2026-12-02）：用户级插件为 Superpowers、Ponytail（来自 `DietrichGebert/ponytail` marketplace）、code-simplifier、security-guidance、frontend-design；karpathy-skills 已停用（2026-12-02，内容是 Ponytail + AGENTS 的子集）。`frontend-design` 与项目 UI 技能重叠，已由项目 `.claude/settings.json` 在本仓库停用（其他项目仍可用）；UI 工作以 `board-game-uiux` 路由为准。浏览器验收可用 App 内置浏览器或项目 Playwright MCP。Notion、Node REPL 未配置，等实际任务需要时再添加。

### Playwright 版本管理

个人配置原来通过 `npx -y @playwright/mcp@latest` 启动，可能自动下载与仓库不同的版本。项目覆盖为 `cmd /c npx --no-install @playwright/mcp`，使用 `package-lock.json` 锁定的包。检查确认版本为 `0.0.79`，且 `codex mcp get playwright` 显示项目参数已生效。其他项目的个人默认值没有改动。

先按项目要求安装依赖。升级 MCP 时修改仓库依赖和锁文件，验证启动，再提交；不要只改成 `@latest`。

`@playwright/mcp` 依赖自己的 alpha 版 `playwright`。根 `package.json` 因此直接声明
`playwright`，版本与 `@playwright/test` 相同，让 `node_modules/.bin/playwright`（`npm run test:e2e`
使用的 CLI）和测试 API 来自同一份包；MCP 的 alpha 版放在它自己的嵌套目录。否则本地会报
“two different versions of @playwright/test”，找不到任何测试。升级 `@playwright/test` 时同时升级 `playwright`。新会话加载新配置；本轮已连接的 MCP 进程不能因此宣称自动重启过。

### 依赖 overrides 与锁定

根 `package.json` 的 `overrides` 强制上游尚未接受的版本：`ws` 8.23.1（GHSA-37g9-w4hg-h9qr，Socket.IO 仍声明 `~8.21.0`）和 `minimatch@10` → 11.0.8（nodemon 仍声明 `^10.2.1`）。[dependency-overrides.test.mjs](../dependency-overrides.test.mjs) 记录这些上游范围，并检查 `playwright` 与 `@playwright/test` 同版本。上游升级改变范围时该测试会故意失败：确认新范围已包含修复版本后，从 `overrides` 删除对应条目，再运行 `npm install`、`npm audit --omit=dev` 与 `npm test`；仍需要时只更新测试里记录的范围。

### Node 版本

日常终端在仓库根目录运行 `fnm use`，让 fnm 读取 [`.node-version`](../.node-version)，再用
`node --version` 确认。首次使用该版本时先运行 `fnm install`。
已打开的终端需要重新执行 `fnm use` 才会更新当前进程的 PATH。

2026-11-03 本机补充：PowerShell 7 的
`C:/Users/User/Documents/PowerShell/Microsoft.PowerShell_profile.ps1` 原先缺失，
已按用户要求创建并加入
`fnm env --use-on-cd --shell powershell | Out-String | Invoke-Expression`。
正常加载 profile 的新 PowerShell 进程在仓库目录实测选中了当时锁定的 `22.22.0`。
旧 Windows PowerShell 的初始化文件保持原样。跳过 profile 的自动化命令仍可能
继承旧 PATH，不能只凭文件存在认定已切换；先运行 `node --version`。
自动化命令可先用 `(Get-Content -Raw .node-version).Trim()` 读取锁定版本，再用
`fnm exec --using=<版本> node node_modules/vitest/vitest.mjs run` 显式运行测试。
调用 npm 时也可在当前进程 PATH 前置该版本的安装目录。
`fnm exec ... npm` 在本机曾无法找到 npm 启动程序。

2026-12-02 本机补充：Claude Code 的 shell 不加载 PowerShell profile，而系统（Machine）PATH
写死了 fnm 的 `v22.13.0` 安装目录，因此曾拿到错误版本。已在 Machine PATH 最前面加入
`%APPDATA%\fnm\aliases\default`（需要管理员终端），`node` 跟随 fnm 默认版本。`v22.13.0` 那一项保留，
因为 `claude` CLI 安装在那里。升级锁定版本时同时运行 `fnm default <版本>`，再用 `node --version` 确认。

## 维护频率

- **每次任务：** 看改动范围和验收结果，不需重新配置所有技能或启动常驻主代理。
- **增加新工具/更新插件后：** 检查 skill 描述、相对参考路径、脚本和实际工具 schema；跑一个适合它的真实例子。
- **MCP 启动失败时：** 分清依赖未安装、工作目录错误、索引未建和认证失效。配置存在不等于服务可用。
- **反复返工时：** 把真实失败例子用于改技能，先观察旧规则如何误导，再复查新规则；不要同时堆进几个功能相似的新技能。
- **项目契约变化时：** 更新 owning document 和相关测试；历史计划不充当当前行为证据。

## 本轮验证与限制

- Node `22.22.0` 下 `npm test`：90 个测试文件、1,228 项测试通过。
- CodeGraph：初始化后 MCP 状态读取成功，285 文件、2,426 节点、4,615 边；这是初始化时的数量，不保证之后恒定。
- Playwright：本地版本命令成功，CLI 读到项目覆盖参数。未重新连接当前会话的 Playwright 进程。
- UI/UX 搜索：实际命令返回焦点、触摸尺寸和键盘导航三项结果。
- 修改技能进行了修改前后的只读场景检查；这是规则一致性检查，不是多轮生产任务 benchmark。
- 六个修改后的 skill 入口、项目 TOML、Node 标记、文档链接和保留的详细 guide 通过只读结构检查。Skill Creator 自带 Python 校验器因现有环境缺少 PyYAML 未运行成功；使用无额外依赖的检查替代，未安装新的库。
- 本轮没有修改产品前端或游戏行为，未做新的游戏浏览器验收或构建。
- CI 文件包含测试、lint、build 和生产依赖审计；本地 `core.hooksPath` 为 `.githooks`。GitHub branch protection 未核实，不能声称失败 PR 一定无法合并；相关 CI 注释已纠正。
- 个人 skills 原文件备份在 `~/.codex/backups/agent-audit-2026-10-03/`。仓库文件可通过 Git diff 检查；未提交、推送或卸载插件。

## 官方配置依据

- [Build skills](https://learn.chatgpt.com/docs/build-skills)：原生技能结构、发现范围和渐进加载。
- [Advanced configuration](https://learn.chatgpt.com/docs/config-file/config-advanced)：受信任项目的 `.codex/config.toml` 覆盖层。
- [Rules](https://learn.chatgpt.com/docs/agent-configuration/rules)：命令执行规则与普通 Markdown 指令的区别。
