# 三语文案清单与 review 记录

日期：2026-11-03。阶段：T0 进行中。**这是初始批次登记，不是完整全站清单。**

计划：[实施计划](superpowers/plans/2026-11-03-bilingual-i18n.md)。

| 批次 | 范围 | 草稿版本 | Review 状态 | 用户确认范围 | 应用 / 验证 |
| --- | --- | --- | --- | --- | --- |
| [P01](i18n-reviews/001-platform-basics.md) | 32 项平台基础文案，含来源、key、导航短标签/title/aria 配套 | v2 | 已批准应用，待逐项视觉反馈 | 2026-11-03 明确授权 apply；保留 02/05 | catalog 32 条；对应独立控件已接入，16 仅预览；测试/lint/build/浏览器通过，见批次记录 |
| [P02](i18n-reviews/002-settings.md) | 共用设置面板与全站入口，三语/主题本地偏好 | v1 + 用户细节修订 | 已完成本批范围，2026-11-04 用户要求提交收尾 | 保留 Room settings 名称；设置替换主题按钮；S 与纯文字提示 | 已实现并验证；后续全站文案迁移另批审核 |
| [P03](i18n-reviews/003-platform-followup.md) | 两个 placeholder、四位提示、availability/错误、main 新增 Room/Menu 状态；实际页面三语截图 | v1 | 新译文待审；先看截图，再询问是否启动 Astra | 仅 P01-22 英文获本轮直接修改授权 | 63 张真实截图/21 场景；其余译文未应用；main 未合并；模块请求失败空白已确认 |
| [P04](i18n-reviews/004-lobby-menu-draft.md) | Lobby/Menu 已批准词条、七款入口名称/简介、菜单顶部 brief；后台反馈另批 | v3＋审查后修订 | 指定修订已应用，待用户检查 | 用户自行修改前两项，授权修图标和后两项；保留Catan简介精简 | 图标hover/ARIA、M12和人数排版已修订；2858测试/lint/build及三语浏览器通过；字体仅诊断、正式样式未变，见[后续记录](i18n-reviews/006-p04-followup.md) |
| [基础统一](i18n-reviews/007-i18next-foundation.md) | i18next接入、语义key、六个业务namespace/三语JSON、已有调用迁移 | 2026-11-06修订与收尾 | 两位独立审查完成；四项修订已验证；用户要求提交收尾 | 用户要求fix 1,2,3,4后，明确委派练习并要求提交；此前审查274文案及75截图 | 加练习后2863测试/179文件、零警告lint/build；上轮21场景/63图与27场景/81图通过；导航复制错误与locale旧别名补查通过；见[修订记录](i18n-reviews/009-foundation-fixes.md)。包大小优化由用户延后 |
| [Room](i18n-reviews/010-room-draft.md) | Room前端状态、七款房间设置、房间请求反馈与通知ARIA | 2026-11-09 | 用户确认三语截图，两位 Astra 已完成[独立审查](i18n-reviews/011-room-independent-review.md) | 名单、恢复反馈与设置说明修订均获确认 | 正式词典及请求反馈已接入 worktree，练习与回归见批次记录，审查建议待确认 |
| [Battle Line 棋盘和反馈](i18n-reviews/031-battle-line-feedback-applied.md) | 经典与战术模式、卡面、错误 toast、公开和私人记录 | 2026-11-29 | 用户检查后完成双人审核 | 已应用批准的审核修订，包括申领失败计数与记录 | 三语截图和回归检查通过，完整规则另批 |
| [Battle Line 完整规则](../games/battle-line/README.md) | 菜单与局内十三章、简介、PDF、来源 | 2026-11-29 | 用户检查及两位独立 reviewer 完成 | 已接入简中、繁中和英文，应用申领两章的确认稿 | 三语截图、PDF 链接与章节切换通过浏览器检查 |

2026-11-04 范围确认与整合：用户同意加入对局公共导航、聊天和规则外壳。[本轮范围](i18n-platform-scope.md) 负责边界。P03 的“main 未合并”与截图是整合前历史记录；当前已将 main 72ad1f2 的行为整合进此 worktree，后续以新基线重新截图，不覆盖旧证据来假装历史已翻译。

P01 每行 ID 对应具体清单项；不得将“草稿已生成”视为“翻译完成”。审核后再补齐其余平台流程、错误/系统记录、七款游戏 UI/规则/卡面清单。T0 的测试基线、全站提取、游戏术语与全部来源归属尚未完成。

状态流转：草稿 → 待审 → 需修改或已确认 → 已应用 → 已验证。每次记录版本、用户反馈和确认范围，保留旧版本的决定，新增范围另送审。

清点粒度：每个控件分别检查正文/短标签、hover title、aria-label/description、alt/SVG title、sr-only 及动态反馈，明确现有与建议新增的属性；同叫“返回”的按钮须按实际目的地分别处理。P01 v2 已用导航控件示范，后续批次沿用此要求。

2026-11-04：P01-22 按用户要求改为 `Copy failed. Please copy it manually`，无末尾句号。另有带房号版本 P01-28，未擅自套用该修订。新流程：实际三语截图为主要用户 review 材料；用户 review 后先询问，获许可才启动 Astra low/medium，只读审查首先找漏项、其次检查已译文案。具体范围、复现与已排期/main-only 状态见 P03。

2026-11-04 追加：每批拆分两位 Astra low/medium reviewer：A 保留原遗漏优先、实际模拟浏览的职责；B 逐条检查本批所有现有三语文案的 grammar、自然度、别扭/冗余表达和术语/地区用法。两者只读，均在用户视觉 review 后先询问并获明确许可才启动；报告附文案 ID、文件与行号，协调者汇总去重。rules.js 正文的具体修改与三语支持留到各游戏批次；现有用户修改原样保留。

2026-12-02 流程调整（Catan 起适用）：不再先交草稿待审。每批直接接入代码，再交 before（修改前的提交）/ after 同页面、同场景、同视口的 zh-CN/zh-TW/en 截图对照和文案 diff，由用户 review 已应用的结果；需修改的再改。之后是否启动两位 reviewer 仍先询问。Catan 页面阶段拆为 C1 棋盘与 HUD、C2 操作弹窗、C3 终局统计。

2026-12-02 Catan C1（棋盘与 HUD）：已接入代码，未提交。用户第一轮文案反馈已改：金矿/弃牌等待原因改为「等待所有玩家领完金矿 / 弃完牌」，「存货已用完」改为「棋子已用完」。对照页（.browser-check/catan-c1，36 个局面 × 三语，含场景链接与悬停/读屏文字）待用户 review。新增 hud-* 场景覆盖开局、掷骰前、强盗、偷牌、发展卡和库存状态。第二轮反馈：轮到别人时按钮「等待」改为「等待中」；回合横幅、房间设置摘要和手机玩家面板在所有布局中被 CSS 隐藏，按用户决定删除；新增 simultaneous-victory-result 场景展示共同获胜终局。已提交（be0db01）。

2026-12-03 Catan C2（操作弹窗）：弃牌、偷牌、玩家/银行交易、丰收/垄断/金矿面板与金矿 toast 已接入代码，未提交，对照页 .browser-check/catan-c2 待用户 review。简中改了三处：面板标题去掉括号英文、交易面板金矿等待句改为「等待所有玩家领完金矿。」、拖动提示改用 common:roomPanel.drag。新增 hud-trade-sent、hud-trade-received、hud-monopoly 场景。已随第 3 轮反馈提交（f6e3fad）。

2026-12-03 Catan C3（终局统计）：EndGameStats 已接入代码，未提交，对照页 .browser-check/catan-c3 待用户 review。简中统一了四处措辞：最长路/最大军团悬停改用「最长道路」「最大军队」，经济页「合计」改为「总计」，拖动提示改用 common:roomPanel.drag；关闭按钮读屏名由英文 Close 改为「关闭战绩」。英文「弃牌」列显示短词 Disc.，悬停显示 Discarded。end-game 场景补了经济与冲突页数据。RES_LABEL_CH 已删除。第 2 轮反馈：最长道路/最大军队表头加皇冠；引擎新增 tradeOutCards（银行交易记换出张数，玩家交易双方各记自己给出的张数，旧存档按 0），出账表多一列交易换出，面板内容宽度 504→552px、6 列页签每列最宽 64→72px，568px 手机横屏的经济页需横向滚动；交易表写明次数；开局/弃牌/金矿改为图标；end-game 场景数字由场景自身数据推算，进账−出账=手牌数。第 3 轮：图标自身的悬停改为这一列的含义（最大军队、垄断掠取/被夺走、丰收卡领取、打出的 X 卡、持有的胜利点卡），去掉皇冠；弃牌用资源卡背面，金矿改为正面金条；赢家名字去掉 180px 上限；视口≥700px 时玩家名列 150px；可横向滚动时表格右边缘渐隐。第 4 轮：标题动词改为 wins/win（中文获胜/共同获胜）；表格滚动条平时隐藏，悬停、聚焦或滚动时出现；弃牌卡背与发展卡同为 16×21；金矿改为两块交叠的上色金条。已提交（67df7ba）。

2026-12-03 Catan 错误提示与公开记录：25 个引擎错误码改为 catan:errors（原来 NO_PENDING_GOLD、INVALID_GOLD_PICK、FRIENDLY_ROBBER_PROTECTED 直接显示代码）；48 种聊天记录改为 catan.<key> 描述 + 原简中文字，按看的人的语言渲染。用户已 review（对照页 .browser-check/catan-records）。按反馈，记录开头图标改为：买卡用发展卡背面，出卡用对应卡面，银行交易用银行，玩家交易用交易图标，金矿用金条，揭开迷雾用揭开者颜色的道路；被挡产出里的金矿改为金条图标。已提交（3b51482）。

2026-12-04 Catan 规则书：rules.js 只留章节顺序和图标，简介、出处与 14 章移入 catan:rules 三语目录；原 games:catan.rules（地图构成、地图设置）与 games:catan.brief 搬入同一目录，内容不变。简中统一为「最长道路」「最大军队」，去掉几处多余空格。房间设置早已三语（games:catan.roomSettings）。第 2 轮反馈：去掉分号（docs/copy-style.md）；规则文字组件默认按界面语言显示图标悬停文字，games:glyphs 补齐全部图标；弃牌「向下取整」改用括号（房间设置说明同步，繁中统一为「無條件捨去」）；地图构成「共用」加资源图标；章节顺序改为胜利条件、开局摆放、回合流程、资源产出、骰出 7、建造、交易、发展卡、成就、地图构成、迷雾岛、房间设置。第 3 轮：房间设置「地图」补冒号；规则书链接官网 CATAN GmbH 2025 基础规则 PDF（rules.js 的 rulebook.href，不存文件）；金矿图标改用用户提供的 goldbar.svg 图形。用户已 review（对照页 .browser-check/catan-rules）。

2026-12-04 补做双人审查（每批一轮）：Battle Line 牌耗尽结算与结果分析（e154271、35f2835）见 [032](i18n-reviews/032-battle-line-exhaustion-review.md)，7 项发现已全部采用并接入。Catan C1（be0db01）见 [033](i18n-reviews/033-catan-c1-review.md)，17 项已全部采用并接入。Catan C2（f6e3fad）见 [034](i18n-reviews/034-catan-c2-review.md)，17 项已全部采用并接入。Catan C3（67df7ba）见 [035](i18n-reviews/035-catan-c3-review.md)，12 项已全部采用并接入。错误与记录由另一会话审查（036）。规则书由另一会话审查（037）。

2026-12-04 Catan 规则书双人审查（c3ffeed、c5b42e5）见 [037](i18n-reviews/037-catan-rules-review.md)，12 项发现已全部采用并接入。规则文字里的图标不再与前面的数字或单词分到两行。第 12 项去掉英文开局记录的句号，与其余 Catan 记录一致。

2026-12-04 Catan 错误提示与公开记录双人审查（3b51482）见 [036](i18n-reviews/036-catan-errors-records-review.md)，18 项发现已全部采用并接入。整批决定：Catan 错误提示和记录的完整句补上句末标点，与 copy-style 和其他游戏一致，037 第 12 项去掉的英文开局记录句号随之恢复。银行缺货改用新错误码 BANK_OUT_OF_RESOURCE。

2026-12-04 Catan 地图落点读屏位置标签见 [038](i18n-reviews/038-catan-map-target-labels.md)：强盗落点读出地形、点数和可偷对手，村庄、城市和道路位置读出周围地形和点数，新词条在 `map.*`。用户已审阅，决定不做双人审查。
