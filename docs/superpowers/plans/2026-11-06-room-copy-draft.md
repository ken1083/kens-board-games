# Room 三语文案审阅准备

> **For agentic workers:** 按已有全站计划执行这一审阅准备批次；采用隔离上下文的独立实现任务整理词条，协调者负责真实组件预览与验证。用户要求先看三语页面、再批准应用；独立Astra审查须用户视觉review后另行询问，本批不自动启动。

**Goal:** 清点Room全部可见文案及非常见状态，提供zh-CN/zh-TW/en草稿、真实组件预览、并排截图及每条词典与原始来源行号，等待用户确认后才接入正式系统。

**Architecture:** 正式i18next/useCopy、LocaleContext、房间逻辑与Socket协议保持原样。审阅词条放在platform/web/i18n-review/room-draft；隔离Vite预览只在编译时对当前真实组件接入草稿，使用已有i18next插值/复数机制，不替换DOM文字。受控浏览器Socket/网络fixtures展示实际分支，不操作真实用户房间。来源锚点失配须报错，不能静默漏项。

**Tech Stack:** 现有React/Vite/i18next、Babel AST工具、Playwright Chrome；不安装新依赖。

**Spec:** docs/i18n-platform-scope.md、2026-11-03-bilingual-i18n.md中Room范围及既有截图/逐批审批要求。用户在“Room清点→三语草稿和实际截图→review后应用”的明确说明后回复start，授权本次准备。

## 约束与基线

- worktree: D:/OnlineGames/.worktrees/bilingual-i18n，codex/bilingual-i18n，基线4398e3a；main已提交基线仍72ad1f2。主目录其他未提交学习资料保留。
- 不修改正式src、shared、games、server或生产词典，不变更权限/会话/玩法/主题/网络协议。不把预览完成等同于实现完成。
- 房间成员、座位、改名、人数与设置、确认、离线/重连、加载/失败、动态反馈、hover/ARIA均有清单。昵称、房号和玩家聊天不翻译。
- 各游戏在Room实际展示的设置标签/选项/说明纳入清点；完整规则、棋盘操作与引擎记录保持后续游戏批次。服务端来源明确登记，不能假装所有旧错误协议已迁移。
- zh-TW采用自然台湾用语；沿用已经批准的暱稱/房間代碼/建立/觀戰者等。保持语义参数，英文按需要提供单复数，不拼接中英碎片。
- 修改现有文档前重读与备份。临时产物、恢复副本放.browser-check；Node22.22.0，TEMP/TMP使用本worktree .tmp。

## 独立任务与文件所有权

### 1. Room前端清点和草稿

- 作者只写platform/web/i18n-review/room-draft/frontend.json及frontend-notes.md。
- 读Room.jsx和实际调用的组件/测试，记录每个用户可见文字、属性与动态分支。
- JSON结构：{ entries: [{ key, zhCN, zhTW, en, sources: [{file,line,text,kind}], params?: [name], en_one?: string,en_other?: string, notes?: string }], deferred: [] }。key使用room:语义路径；模板参数统一{{name}}；来源行号真实且可回查。
- 验收：普通与隐藏分支有归属；原始动态表达式和参数含义明确；纯内部标识和注释排除，不能遗漏hover/ARIA。

### 2. 设置、共享控件及服务端来源清点

- 作者只写platform/web/i18n-review/room-draft/settings-feedback.json及settings-feedback-notes.md，结构同上；设置使用room:settings.*，反馈使用room:feedback.*。
- 追踪RoomSettingsList、VariantDescription、gameSpec、shared/variants、RoomManager及roomHandlers中的实际Room消息。
- 验收：七款房间设置的可显示标签/选项/描述有清单；平台错误与游戏规则/引擎消息清楚区分；不更改这些生产源文件。

### 3. 协调整合与实际预览

- 创建platform/web/i18n-review/room-draft的编译预览/运行入口和浏览器场景，不复制静态仿造产品页、不替换DOM。
- 词条/原始来源和草稿文件逐行可定位；草稿明确未应用；默认390px并包含桌面、窄屏与深色检查。
- 场景至少覆盖房主/非房主、入座/观战/空位、离线、改名/校验、人数变更确认/取消/结果、开始确认、恢复等待/失败/重试及拒绝反馈；游戏设置覆盖七款。
- 动态反馈切语言时保留参数、输入、选择和通知身份/寿命。名单按语言格式化；普通字符串参数不可被解释成HTML或图标。
- 更新docs/i18n-reviews/010-room-draft.md、清单与DEV_SCENARIOS，执行适当工具检查和浏览器验证，提供截图及局限。正式源文件与基线一致。

## 准备执行结果（2026-11-07）

任务1–3已完成：152条草稿及来源索引，54组场景共162张三语截图；完整测试2,867项通过，前端lint零警告、生产构建通过。另检查了真实组件中的切语言状态保留、通知寿命与窄屏布局。代表性房间页、缩减人数确认框及Catan设置截图已人工查看。正式产品源码、生产词典与依赖未改动；草稿尚未批准应用，两位Astra reviewer尚未启动。结果与限制见docs/i18n-reviews/010-room-draft.md。

## 审批后才做

用户确认本批新词后，将批准词条接入生产room/games等namespace，完成行为回归；再按用户规定询问是否启动两位Astra reviewer。正式开发的小练习在开始该实施步骤时按最新学习进度指定，不在本次草稿准备中预先代写。
