# 全站中英文切换实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking. 按 AGENTS 的默认委派规则执行；共享契约先完成，各游戏后迁移。用户保留的练习不得代写。

**Goal:** 平台与全部七款游戏支持个人独立选择简体中文、台湾繁体中文或英文，切换即时生效，系统历史记录随之重绘，对局和输入状态保持连续。

**Architecture:** 浏览器管理语言偏好和翻译；服务器产生语言无关的消息键与参数，沿现有权限、投影和历史链路传输。公共词典归平台，各游戏词典与规则译本归游戏目录；分批兼容旧字符串，最终所有新产生的产品消息使用新协议。

**Tech Stack:** 现有 React/Vite/Tailwind、Express/Socket.IO、Vitest；推荐使用 i18next + react-i18next 处理翻译、插值和复数，实施前核对官方当前 API 与 React 19 兼容性并锁定版本。

**Spec:** [设计与范围](../specs/2026-11-03-bilingual-i18n-design.md)。设计中的默认选择是本计划的建议基线，不能记录为用户逐项批准。

## 状态与使用方式

- 2026-11-05 基础统一已接入 i18next26.7.1/react-i18next17.1.12，现有批准词条转为六个namespace的三语JSON，正式调用使用语义key。LocaleContext继续管理偏好，旧P01/P04仅作开发审阅/练习兼容。详见[基础迁移计划](2026-11-05-i18next-foundation.md)与[验证记录](../../i18n/reviews/007-i18next-foundation.md)。这不表示后端消息、Room剩余词条或完整T1–T9已完成。

- 2026-11-04 用户确认本轮平台完整流程，含对局公共导航、聊天和规则外壳；范围与阶段以 [平台范围](../../i18n/platform-scope.md) 为准。新译文仍逐批确认；本次先整合 main `72ad1f2`，准备 P04 Lobby/Menu 草稿。

- 2026-11-03：计划基线 `f232ef4`；用户已授权 P01 v2 应用，现完成该批对应控件与逐项预览；完整 T0–T9 尚未完成。
- 工作目录：`D:/OnlineGames/.worktrees/bilingual-i18n`；分支：`codex/bilingual-i18n`。
- 主 checkout 未提交的学习文档不复制到本分支。开发前重新读取主目录学习进度，并检查本分支与最新主线的差异。
- 本文件是本功能的执行清单；代码和现行契约文档仍是已实现行为的依据。每次完成任务记录提交、测试命令、浏览器场景、已知缺口，不只勾选。
- P01 的临时作用域 provider 只承载已确认文案；不替代 T1 的 i18next/偏好设计。正式默认 zh-CN，开发预览可选三语，不持久化语言，不新增依赖。应用与验证状态见 docs/i18n-inventory.md。
- 上条是 P01 首轮状态。用户随后批准共享设置功能：设置齿轮替换 Lobby/Menu/Room 的主题按钮，对局 More 新增“设置”，保留“房间设置”名称。现接入持久化 LocaleProvider，P01Provider 默认跟随它；正式语言不再固定 zh-CN。语言/主题保存本地，无服务器 cookie，见 docs/i18n.md。完整 i18next、后端消息与其余文案仍待后续批次。

## 用户追加要求（2026-11-03，适用于所有阶段）

- 支持 `zh-CN`、`zh-TW`、`en` 三个独立 locale。zh-TW 是台湾繁体本地化，不是简体转字形；术语、语序、句式、标点、规则和错误提示均独立校对。语义自然相同的句子无需故意改写。
- 例如候选简体“连接失败，请检查网络后重试”，台湾繁体可为“連線失敗，請檢查網路後再試一次”。“设置／設定”“加载／載入”等先纳入三语术语表，由用户 review 定稿。自动繁简转换只能辅助起草，不能当成完成的译本。
- 字体按 locale 检查台湾繁体字形、缺字、字体回退和排版；保留游戏主题，必要的字体调整先提供预览，不为繁体版自动更换全站字体。
- **用户要求每次先 review，再应用（2026-12-02 起 Catan 改为先应用、再按 before/after 对照 review，见 i18n-inventory）。** T0–T9 每批先提交明确范围与可审查结果：文案批次列出当前文字、zh-CN/zh-TW/en 草稿、key、使用场景和差异；涉及布局/卡面/字体时提供隔离开发预览。基础设施/协议批次先提交接口、行为示例和测试计划。
- 等待用户明确确认该批次后，才修改正式产品实现或接入该批译文；总计划确认、测试通过、代理审查通过都不能替代逐批用户确认。可以准备文档、测试方案和隔离预览，不得提前替换正式页面或词典。用户未回复不视为同意。
- 在 `docs/i18n-inventory.md` 记录批次、草稿版本、待审/需修改/已确认/已应用/已验证状态，以及用户确认范围。已确认文字发生实质变化或新增范围，重新送审；同一已确认版本无需重复确认。
- 批次按公共界面或单个游戏的连贯流程组织，规则按章节拆分；T5 的三款、T6 的两款分别送审。子代理仅准备所属批次的材料，不能绕过 review 接入。正式发布仍须用户授权。

## Global Constraints

### 2026-11-04 用户指定的截图与遗漏审查流程

- 每次逐项检查先给真实页面的 zh-CN/zh-TW/en 截图，按相同页面、身份、数据、视口和主题并排；文字表只作定位/对照，不能代替截图。明确标出已实现、尚未翻译、仅在 main 存在的状态；不能用 DOM 替换伪造已实现译文。
- 状态清单必须覆盖默认、输入为空/部分/完整、提交中、成功、失败、超时、断线、重连、权限/容量/空状态、加载与加载失败；对正常不易触发的状态使用受控本地网络/Socket/模块模拟，记录触发方式、断言和截图。缺场景先登记，不能从正常页面通过推断异常已覆盖。
- **每批实现与截图 → 用户 review → 询问是否启动两位 reviewer → 得到用户明确许可 → 两位 Astra low/medium 独立审查。** 不在用户 review 前自动启动或用旧授权替代本次询问。本用户流程优先于技能默认自动复审次序。
- Reviewer A 保持原职责，首要目标：发现本批受影响流程的遗漏（source、JSX/属性/模板、状态分支、后台消息来源与实际模拟浏览）；次要目标：已实现译文的含义、区域用语、参数、hover/ARIA 和布局正确性。对照本批范围与清单，区分本批漏项、已登记后续任务、main 尚未合入功能、未知验证缺口，不用全站未翻译项淹没报告。
- Reviewer B 专门逐条检查本批每一条现有三语文案，包括正文、placeholder、hover、ARIA、动态反馈与单复数分支；检查 grammar、语句自然度、别扭表达、冗余、术语一致性与台湾繁体地区用语，并结合实际页面上下文判断。逐条记录已检查 ID/来源文件行号；改写建议注明理由，不擅自应用。两份报告按文案 ID 汇总去重，不额外增加同范围第三位 reviewer。
- 普通批次明确指定 gpt-6-astra/low；动态消息、跨层或复杂稀有状态用 gpt-6-astra/medium。提供具体提交/文件、截图、可运行触发步骤与验收；reviewer 独立模拟关键状态，不能只照抄截图或只看 diff。不承诺一次审查找尽所有漏项。
- 两位 reviewer 均只读、不部署、不自动改新译文。新增文案/语义变化先反馈给用户 review 后应用；相同已批准文案的漏接可修复并回归。用户要求的这两份 Astra review 作为本批独立审查。

- Node.js `>=22.22.0 <23`；命令均在当前 worktree 根目录执行。
- 使用现有 React/Vite/Tailwind；游戏 ID、动作代码、Socket 事件名、状态枚举和玩法规则保持稳定。
- 所有权威状态继续通过 `GameDispatcher.getStateForPlayer()` 或 `viewRoomForPlayer()`；消息参数不得附带对手手牌等隐私数据。
- Socket 继续使用事件常量和安全处理器；语言切换不发游戏动作，不重连、不重建房间、不重新挂载棋盘。
- UTF-8，apply_patch，改前重读文件；用户编辑按 AGENTS 保存恢复副本并在验收后比较。
- 每项开发任务预留一个小型用户练习，实施前结合最新 progress 指定文件与验收；本计划不预先提供练习答案。

## Review Focus

1. localStorage 禁用、损坏值或不支持的浏览器语言：仍可启动和切换（T1）。
2. 同房不同语言、历史重放与私人消息：只变显示，不重复记录、不改变接收人（T3/T4）。
3. 交易弹窗、输入法、选牌或倒计时期间切换：保留草稿、焦点、选择和权威时间（T2/T6/T8）。
4. 用户名含 HTML、花括号或规则标记：作为普通数据，不能解释为 HTML、翻译键或行内图标（T1/T3）。
5. 新旧客户端混用、未知消息键和参数遗漏：显示可理解回退，不抛错、不显示 undefined（T3/T9）。

## 文件与接口约定（拟新增文件均标为 Create）

| 对象 | 文件 | 职责 |
| --- | --- | --- |
| Create | `platform/web/src/i18n/index.js`、`locale.js`、`useLocale.js` | 初始化、偏好解析/保存、稳定的语言切换接口 |
| Create | `platform/web/src/i18n/locales/zh-CN.json`、`zh-TW.json`、`en.json` | 平台文案，common/platform 命名空间 |
| Create | `platform/web/src/components/LanguageSwitcher.jsx` | 可键盘操作的中文/English 选择入口 |
| Create | `shared/localized-message.js` | MessageDescriptor 验证和兼容规范；无 React 或浏览器依赖 |
| Create | `platform/web/src/i18n/formatMessage.js` | 将描述符按当前语言渲染，处理旧文字和回退 |
| Create | `games/<id>/shared/locales/zh-CN.json`、`zh-TW.json`、`en.json` | 该游戏 UI、错误、事件、术语；每个游戏独立 namespace |
| Create | `games/<id>/shared/rules.en.js`、`rules.zh-TW.js` | 保留规则章节 ID 的英文及台湾繁体规则对象 |
| Modify | `shared/game-registry.js`、各 `gameSpec.json`、`shared/rules.js`、`shared/variants.js` | 选择显示文案；原始模式值、验证值不本地化 |
| Modify | `platform/server/src/handlers/{context,roomHandlers,gameHandlers}.js`、`core/{ChatHistory,RoomManager,gameCompletion}.js` | 平台错误、系统消息、历史、结算链路 |
| Modify | `platform/web/src/hooks/useGameState.js`、`core/contexts/DialogContext.jsx`、`components/Dialog.jsx`、`components/game/ChatPanel.jsx` | 保存描述符，在渲染时翻译而非收到时定格文字 |
| Modify | 各游戏 backend/frontend | 状态消息、公开/私密记录和全部显示字符串 |

接口建议：`resolveLocale(saved, browserLanguages) -> 'zh-CN' | 'zh-TW' | 'en'`；`useLocale() -> {locale, setLocale}`；`formatMessage(message, locale) -> string`。React 组件使用 `useTranslation(namespace)`；非 React 路径显式传 locale，服务器不读取全局当前语言。

`MessageDescriptor = { key: string, params?: Record<string, string | number | boolean> }`，key 使用 `gameId:event.name` 或 `platform:event.name`。参数白名单按消息键定义，领域值用稳定 ID；名单类数据先定义显式受支持数组格式再加入，不能随意 JSON.stringify。示例：`{key:'for-sale:event.passed', params:{playerName:'Alice', property:12}}`。这不是 Socket 事件名，不新增同义事件通道。

## 实施顺序与依赖

`T0 → T1 → T2 → T3 → T4 → T5/T6/T7 → T8 → T9`。

T4 用 For Sale 做完整纵向试点：它同时覆盖英文操作、中文规则、后端记录、错误、金额、隐藏选择及历史，能尽早验证设计。T5/T6/T7 在契约稳定后可独立迁移，优先次序为轻量游戏 → Battle Line/High Society → Catan。并行任务只能写自己游戏目录，共享文件由协调者负责。

### T0 — 建立基线、文案清单与术语表

**对象：** package.json、DEV_SCENARIOS.md、全部注册游戏；Create `docs/i18n-inventory.md`、`docs/i18n-glossary.md`。

- [ ] 检查 worktree、Node 版本和主线变化，安装锁文件依赖；运行 `npm test`、`npm run lint --workspace platform/web`、`npm run build`，记录现存失败。
- [ ] 对运行时 JSX/JS/JSON/SVG/CSS/HTML 做提取；人工追踪 props 到实际显示，排除内部标识、注释、开发原型。例如 Catan 的 Road 参数已经映射为中文，不能误算为英文按钮。
- [ ] 清单逐项记录源文件、用途、语言、目标 key、所属任务、翻译/迁移/验证状态；覆盖启动失败与无法进入 React 时的消息。
- [ ] 固定“房间号、房主、观众、观战中、战术牌、房产、支票”等三语术语；区别游戏专名、可翻译玩法名、装饰性品牌文字。
- [ ] 验收：所有生产入口、七款游戏与后端消息生产者有归属，未知来源单独列出；提交 `docs: inventory bilingual product copy`。

### T1 — 语言服务与翻译资源

**依赖/产出：** T0 术语；产出上述 locale/useLocale/formatMessage 基础接口及资源加载约定。

- [ ] Create `platform/web/src/i18n/locale.test.js`：保存的 en 优先于浏览器 zh；zh-Hans/zh-CN/zh-SG/裸 zh 映射 zh-CN；zh-TW/zh-Hant/zh-HK/zh-MO 映射 zh-TW（后二者使用台湾用语，不提供港澳专属译本），匹配忽略大小写并保存规范标签；按 browserLanguages 顺序选择首个支持项，均不支持时回退 en；无存储权限可运行；缺 key 不崩溃；1/2 players 正确复数。
- [ ] 运行 `npm test -- platform/web/src/i18n/locale.test.js`，确认行为测试先失败。
- [ ] 安装并锁定上述两项翻译依赖；实现 localStorage 键 `boardgames.locale`、保存优先→浏览器语言→en 的解析；同源其他标签页监听 storage 更新，写失败仅保留当前会话选择。
- [ ] main.jsx 在 session bootstrap 前解析语言，使启动错误可翻译；App 接入单一 provider；更新 document.lang/title。切换只更新语言状态，不以 locale 作组件 key。
- [ ] 游戏词典跟随游戏懒加载，避免首页加载七款全部规则；当前游戏缺资源先加载再切换，失败保留可用语言并提示。
- [ ] 新增 key 对齐、占位参数一致、空译文检查；验证用户参数 `Alice <img> {{wood}}` 按普通文本显示，富文本仅允许受控规则模板。
- [ ] 运行上述测试及全量检查；提交 `feat: add locale and translation infrastructure`。

### T2 — 平台全部界面与切换入口

**Files：** main.jsx/App.jsx；pages/{Lobby,GameMenu,Room,Game}.jsx；components/{Dialog,ThemeToggle,InactiveTabOverlay,GameMount}.jsx；components/game/{GameTopNav,RoomPanel,RoomSettingsList,GameHub,ChatPanel,RulesContent,RulesPanel,KeyBindingsList,OfflinePlayersBanner,InlineGlyph}.jsx；相关 contexts/hooks；platform/web/index.html。

- [ ] Create `platform/web/src/i18n/platform.test.js`：三语言大厅/房间/确认弹窗；切换保留房间号和昵称草稿；已打开 toast/确认框即时换语言且不重新计时。
- [ ] 运行目标测试确认失败；语言选择放入已批准的共享 SettingsPanel，不新增独立 LanguageSwitcher 入口；Lobby/Menu/Room 用设置齿轮，对局 More 提供设置。选项使用“简体中文 / 繁體中文（台灣） / English”，不使用国旗表示语言。
- [ ] 提取全部公共文案、空状态、重连提示、title/aria、默认玩家名称显示策略；已生成昵称作为玩家数据保留，不能切换后改人名。
- [ ] 元数据保留已有 name_ch/name_en 兼容字段，增加独立 zh-TW 显示名及对应读取逻辑；补齐简介、模式显示名、variants hint/说明和通用规则外壳。操作值仍为 CLASSIC 等原始值。
- [ ] 去除依赖中文 aria-label 的 DOM 查询，用 ref 或稳定 data 属性定位；CSS 文案如“拖动强盗”移入可翻译 DOM/data 属性。
- [ ] 平台浏览器检查三语言下输入、弹窗、焦点、More、断线恢复及复制反馈；运行目标测试、全量测试/lint/build；提交 `feat: localize platform surfaces`。

### T3 — 消息协议、错误和历史迁移

**Files：** shared/localized-message.js；server handlers/context.js、roomHandlers.js、gameHandlers.js；core/ChatHistory.js、RoomManager.js、gameCompletion.js；web hooks/useGameState.js、i18n/formatMessage.js、DialogContext.jsx、ChatPanel.jsx、lib/chat-history.js。

- [ ] Create `shared/localized-message.test.js` 与 `platform/server/src/i18n.integration.test.mjs`：描述符校验、三语同房、历史去重、私密接收人、未知 key/缺参数及旧 payload；先运行确认失败。
- [ ] 定义增量字段：错误保留 `error` 兼容文字，新增 `errorMessage` 描述符；聊天保留 `text`，新增 `message` 描述符；状态保留 `message` 旧字符串，新增 `messageDescriptor`。字段是迁移合同，不能把同名旧字段直接改为 object。
- [ ] 服务器按固定中文生成兼容回退文字；新客户端优先描述符，未知 key 回退现有文字，再回退当前语言通用错误。迁移中尚无描述符的旧消息原样显示，记录为未迁移项。
- [ ] 修改 appendChatMessage、recordStateMessage、sendSystemChat、公开/私密 chatMessages 接入：只含描述符时也能记录；比较消息身份/参数而非翻译结果，保持 seq/id、去重、折叠、未读数量稳定。
- [ ] 结构化参数在产生时捕获姓名和金额，避免重命名使历史改写；隐私参数在服务端按接收人约束，不发送完整状态作为参数。玩家聊天保持纯文本路径。
- [ ] 前端保存原始描述符；切换时重绘历史、toast 和错误，不重新广播、追加或重置通知寿命。迁移平台所有生产者及结算记录。
- [ ] 考虑已保存旧快照：读取旧字符串可正常恢复；新增描述符字段通过投影测试；不依赖当前生产禁用快照而省略兼容测试。
- [ ] 集成验收：三种语言的玩家/观众客户端，公开内容同义，私密消息不泄漏，重连历史无重复；全量检查后提交 `feat: support localized system message descriptors`。

### T4 — For Sale 完整纵向试点

**实施结果：** For Sale 三语试点已完成。实际实现使用共用 i18next 词典，
棋盘、公共记录与错误、完整规则分批交付。验收结果和最终修订见
[For Sale 合审记录](../../i18n/reviews/025-for-sale-combined-review.md)。
下面保留当时的实施草案供参考。下一批为 T5 Treasure Hunt。

**Files：** games/for-sale/frontend/{Board,KeyBindingsContent}.jsx、model.js、for-sale.css、卡面渲染组件；backend/{engine,buying,selling}.js；shared/{constants,rules}.js、gameSpec.json；Create locales 三文件与 rules.en.js、rules.zh-TW.js。

- [ ] Create `games/for-sale/frontend/i18n.test.js` 与 `games/for-sale/backend/i18n.test.js`：竞拍、退出、出售、结算及非法出价均产生正确描述符；切换中保留出价/选中房产；先失败再实现。
- [ ] 统一 Property/House 为术语表定义；完整翻译 UI、卡面、aria、键盘说明、规则及错误，不把 Bid/Pass 字面替换到动作 ID。
- [ ] 迁移 log/state message/chatMessages；金额参数用数值，格式化在浏览器；规则英文和台湾繁体版本保留原有章节/模式关联与 {{icon}} 标记。
- [ ] 通过既有 buying/selling 场景验证双方不同语言、玩家与观众、提交前后及终局；测试不只断言译文，还断言余额、出牌可见性与排名不变。
- [ ] 全量测试/lint/build；记录完整试点并提交 `feat: localize For Sale end to end`。未通过前不复制方案到六款游戏。

### T5 — 三款较小游戏

**对象：** 按 Treasure Hunt → Marrakech → No Thanks 顺序；每款作为独立提交与验收单元。

**Files：** 每款 frontend/Board.jsx、KeyBindingsContent.jsx、components 下操作/玩家/排名组件（No Thanks 的内容在 Board.jsx/assets.jsx/responsiveLayout.js）；backend/engine.js；shared/rules.js、constants.js、存在的 validator.js/variants.js；gameSpec.json；Create 各自 locales、rules.en.js、rules.zh-TW.js、frontend/i18n.test.js、backend/i18n.test.js。

- [ ] 每款先增加测试：简体／台湾繁体／英文操作与观战文案、非法操作描述符、回合及结算历史；运行目标测试确认失败。
- [ ] 完整迁移该款所有清单项，包括 YOU、You are spectating、Assam/阿萨姆、胜者广播、规则及设置说明。
- [ ] No Thanks 的布局测量文字必须采用实际当前语言，验证最长提示和人数变化；Marrakech 检查破产/支付/铺毯；Treasure Hunt 检查秘密目标与观战投影。
- [ ] 每款完成三语既有场景、全量测试/lint/build并单独提交，更新清单状态。三款之间不共享可变全局语言。

### T6 — Battle Line 与 High Society

**对象/文件：** Battle Line frontend/Board.jsx、components/{Card,Battlefield,Flag}.jsx、KeyBindingsContent.jsx、assets 中 SVG 模板、backend/engine.js、shared/{constants,rules}.js；High Society frontend/{Board,HighSocietyTable,CardAssets,RankingModal,KeyBindingsContent}.jsx、backend/{engine,auction}.js、shared/{constants,rules,money}.js；各自新增词典、英文及台湾繁体规则及前后端 i18n.test.js。

- [ ] 先测试 Battle Line CLASSIC/TACTICS、抽牌/声明/战术牌/终局，以及 High Society 出价/退出/弃牌相关提示、最穷者失格和并列；确认失败。
- [ ] Battle Line 显示名与 card.type 等逻辑 ID 分离；SVG 插值正确转义，不能注入用户名或未经处理的译文 HTML。
- [ ] High Society 卡面玩法名/效果跟随语言；HIGH SOCIETY 等品牌装饰按清单保留，英文/法文装饰不得承担唯一规则说明。
- [ ] 验证切换时选牌、主操作权限、抽牌选择、出价组合及排名弹窗焦点；检查卡面三语长度、繁体字形和字体回退。
- [ ] 两款分别运行既有场景、全量检查和提交，更新术语表及翻译覆盖。

### T7 — Catan 完整迁移

**Files：** frontend/Board.jsx、components/hud 下全部组件、DevCard.jsx、ResourceCard.jsx、resources.jsx、棋盘/地图交互提示；backend/{engine,engineHelpers,setupPhase,turnLoop,turnTimer,buildDev,trading,fogGold,longestRoad,largestArmy}.js；shared/{rules,variants,bankVisibility}.js、gameSpec.json；新增词典、英文及台湾繁体规则、前后端 i18n.test.js。

- [ ] 先测现有错误码的三语映射、普通/私密日志、缺资源/非法交易、地图和变体说明；运行目标测试确认失败。
- [ ] 将 ERROR_MESSAGES 移至词典；所有动态提示保留数据参数，包含银行交易、偷牌、发展卡、强盗、金矿和自动超时。
- [ ] 翻译规则及全部设置说明；保护 `{{wood}}` 等图标 token、稳定资源 ID、数字和规则算法。牌面不再固定同时显示两种玩法名称。
- [ ] 检查 pendingPanel/resourceError 等保存的错误使用描述符，交易/弃牌/领取金矿中途切换保留草稿和选择；计时器不重新启动、监听器不重复注册。
- [ ] 覆盖 setup/掷骰/建造/交易/弃牌/强盗/发展卡/金矿/终局，含玩家、观众、不同地图与计时变体；复用已有场景，缺场景补入正式 devScenarios 并记录。
- [ ] 全量测试/lint/build；提交 `feat: localize Catan end to end`。

### T8 — 全站三语验收与文案校对

**Create：** `platform/web/src/i18n/catalog.test.js`、`platform/web/src/i18n/i18n.browser-check.mjs`、`docs/i18n-verification.md`。**Modify：** DEV_SCENARIOS.md、受影响浏览器检查脚本。

- [ ] 词典自动检查三语言 key、占位符、复数形式、规则章节 ID、图标 token、缺译和空译文；扫描新硬编码文案并人工核对，例外名单必须说明品牌/用户数据原因。
- [ ] 对七款游戏各运行玩家/观众及主要阶段的三语矩阵；基础视口 320×568、390×844、844×390、820×1180、1440×900；300px 和其他游戏既定最小尺寸按现有布局契约补充。
- [ ] 检查最长英文、简体和台湾繁体文字、长昵称、最大人数、弹窗、More、帮助和排名；亮/暗主题在支持的页面覆盖。保持棋盘空间和最小 44px 操作目标。
- [ ] 实际 Live 两位玩家和一名观众分别使用 zh-CN、zh-TW、en，操作、错误、历史、私人记录、重连、切换及新标签页偏好；检查既有 systemType/restart 分隔、seq/unread 行为。
- [ ] 改用稳定控件选择器；保留专门的文字断言，不为让测试通过而删掉错误、权限或玩法断言。
- [ ] 简体、台湾繁体、英文规则逐段人工校对，以项目当前实现和规则契约为准；不因翻译修改游戏规则。记录真机/浏览器未覆盖项。
- [ ] 全量检查后提交 `test: verify bilingual platform and seven games`。

### T9 — 发布、回退和后续维护

**Modify：** docs/game-development.md、docs/ui-ux.md、docs/README.md、DEV_SCENARIOS.md；Create `docs/i18n.md`。

- [ ] 检查所有新产生的 UI/错误/系统消息均已迁移；旧历史字符串只允许作为明确的兼容读路径，不能宣称其可回译。
- [ ] 保留旧 error/text/message 字段至少一个兼容发布周期；新旧客户端分别验证新版服务器，降级服务器时新客户端回退旧字符串。后续删除兼容字段另立任务，不在本次末尾仓促删除。
- [ ] 分阶段提交可独立回退；隐藏未完成的正式语言入口或在开发环境验收，T8 完成前不向用户宣称完整三语。最终上线前启用正式入口。
- [ ] 检查 lazy chunks 与词典加载失败、unknown key 诊断不记录私人参数；确认生产构建资源与 Render 同源部署路径。
- [ ] 更新新增游戏要求：三套词典和规则、稳定 key、参数契约、语言无关状态与测试；翻译状态表链接到清单和验收报告。
- [ ] 完成独立全分支审查、修复、所需复验；按用户后续授权合并/发布。记录版本及兼容范围，不承诺 Render 重启后房间存活。

## 每项任务的完成标准

0. 已记录本批次用户确认，应用内容与确认版本一致；每个任务开始先执行上方逐批 review 流程。
1. 行为修改先有能失败的针对性测试，再实现；纯译文不编造逐行镜像测试。
2. 目标测试、`npm test`、`npm run lint --workspace platform/web` 零警告、`npm run build` 通过；确有并发资源问题时记录原因后使用 `npm test -- --maxWorkers=4`，不降低断言或掩盖超时。
3. 前端使用既有 dev 场景做真实浏览器验收；新增缺失场景时同步文档；失败/未覆盖必须记明。
4. 用户练习已尝试并集成，或用户明确委派；不可因计划完成而勾选产品任务。
5. 提交范围只包含本任务授权文件；每款游戏至少一个独立可审查提交。

## 协作与后续续接

共享契约阶段串行；T5/T6/T7 可按目录委派，最多两个子代理，不嵌套。普通实现/整合使用当时支持的 gpt-6.1-sol/medium 起步；机械清单整理可用 gpt-6-luna/high；重大未决设计才咨询更强模型。完整 SDD 必须执行其任务复审和最终审查，不再叠加同范围审查。

后续聊天先读取本计划、设计、最新 AGENTS、清单/验收报告和学习进度，然后检查当前 git diff。按第一项未完成且依赖已满足的任务推进；若实现发现设计需调整，更新设计与本计划的变更记录，不静默偏离接口。

## 工作量判断

这是跨平台和七款游戏的中大型功能。T1/T3 是技术契约关键路径，T4 验证方案；Catan、Battle Line 以及全规则英文校对是主要内容工作。完成 T4 后再据实际迁移数量估算剩余人时，避免把扫描行数当独立翻译条数。阶段验收比一次性大提交更可靠。
