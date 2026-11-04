# i18next 基础统一（2026-11-05）

状态：用户同意统一命名、接入成熟库、迁移现有词条后再进入Room。基础迁移已实施并验证，等待用户视觉检查；本批两位Astra reviewer尚未获许可、未启动。

## 当前实现

- 固定版本：i18next 26.7.1、react-i18next 17.1.12。已查询npm元数据核对React19兼容范围，package.json和lockfile精确记录。
- `i18n/locales/zh-CN`、`zh-TW`、`en` 各含 common/lobby/menu/room/settings/games 六份JSON。文字逐项保留当前磁盘快照，包括用户最新改过的简体图标全称。
- `runtime.js` 使用库的同步资源初始化、固定语言查询、英文译文回退和标准插值/复数；`useCopy.js` 将LocaleContext当前语言传给官方useTranslation的lng选项。没有增加另一套语言检测、偏好存储或翻译网络后端。
- App用I18nextProvider；已接入的Lobby/Menu、Dialog、Settings、ThemeToggle、Room基础词条、GameTopNav、RoomPanel统一调用语义key。只迁移已有词条，不新增Room正文翻译。
- 例子：M01对应 `menu:nickname.placeholder`，M12对应 `menu:savedRooms.summary`，新建通知对应 `menu:room.createdMissing`。P01旧 `platform:room.enter` 对应 `room:enter`。
- 游戏显示辅助在gameCopy.js；简体brief仍读rules.js，繁体/英文brief使用 `skipInterpolation:true`，避免{{wood}}被插值。图标名称读games:glyphs，字形/字重未改。
- 本地通知现在保存语义key+params，去重与到期规则保留；后台原始错误/协议仍属于后续批次。

## 审阅编号与练习

P01/M01等继续作为文档和开发审阅索引。清理后只保留练习所需的p01.js、P01Provider.jsx；已删除无生产用途的p04.js、settingsCopy.js及重复P01审阅页。译文全部从JSON取，不存在两份维护源。旧P01练习及其unsupported-locale约定保留，不代写练习；p01.test.js与迁移前副本逐字相同。

生产包检查没有旧 `platform:lobby.title` key，也没有历史 `room(s)` 占位说明。生产组件源码不再import批次适配器；当前审阅统一使用截图与来源索引。历史P01页面已删除，其专用locale覆盖参数随之移除。

## 编辑和验证入口

- 实际页面仍在5180，5183便利服务使用同一源码。
- 81张三语截图和94项来源索引：`http://127.0.0.1:5180/@fs/D:/OnlineGames/.worktrees/bilingual-i18n/.browser-check/p04-applied/index.html`。每条JSON字段的位置由AST计算，英文单复数分别列出。
- 主检查：`node platform/web/i18n-review/platform-copy.browser-check.mjs`，27场景覆盖输入保留、错误/提交中、通知语言、列表单复数、深色/桌面、三语图标等。
- 本地补查：`.browser-check/i18next-migration/probe.mjs` 检查跨标签页同步、刷新后的偏好、输入保留、旧审阅入口的移除及更新后的交互数据流图。此脚本是本机审查材料，非生产源码。
- 当前C盘临时空间不足，验证命令将TEMP/TMP临时指向本worktree的 `.tmp`；未删除用户文件。Node版本22.22.0。
- 对开始时快照完整比对：P01全部字段、P04全部字段/单复数、七款名称/描述、14份繁体英文brief、15个图标标签和全部Settings字段均逐项相同。占位符仅从{参数}改为库标准{{参数}}，最终显示保持一致。
- 已通过全量2,863测试/180文件、零警告web lint、生产build与上述浏览器检查，浏览器无pageerror。新增依赖后入口约534.3kB（gzip173kB），触发Vite默认500kB提示；没有改阈值隐藏提示，也没有为此扩大本批分包重构。

## 清理后复验（2026-11-05）

移除旧适配器及重复测试，审阅工具统一移至 `platform/web/i18n-review/`；保留历史审批文档、截图和用户练习。十八份JSON、五份用户编辑过的rules.js及p01.test.js与清理前副本逐字相同。

`npm test` 默认并发两次出现观战场景的5秒超时（第一次Catan与High Society，第二次Catan），无文案断言失败。保持源码及超时配置不变，以 `npm test -- --maxWorkers=2` 运行全部测试：2,860测试/179文件通过。此结果支持本机并发负载影响计时的判断，不宣称已解决默认并发的不稳定性。web lint零警告、build通过，入口534.28kB/gzip172.96kB，大小提示保留。27场景/81截图、跨标签/刷新、输入保留、交互图和94项来源索引均复验通过。

## 依赖隔离

既有node_modules曾是指向main的junction。新增库安装到本worktree的隔离目录，并将本worktree平台依赖入口调整为本地目录，旧依赖继续只读链接；main的root/web均没有新增i18next目录。可复现安装依赖以本worktreepackage-lock为准，临时安装目录不是提交内容。

## 尚未实施

Room剩余文案、完整游戏规则、后台消息描述符、引擎日志、公共通知外壳及其他已登记缺口继续按原计划分批审核。用户视觉检查之后，先询问并获本次许可，才启动两位Astra独立审查。首次P04审查报告中的RA93测试清理遗留仍如实记录；本次没有处理该旧临时会话。
