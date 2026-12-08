# OnlineGames

面向朋友聚会的实时多人桌游平台。React 客户端与 Express / Socket.IO 服务端使用 npm workspaces 管理，由服务端裁决游戏规则与隐藏信息。

## 文档

- [文档导航](docs/README.md)：开发、设计、测试、部署与历史资料。
- [游戏开发指南](docs/game-development.md)：新增或维护游戏的完整接入与交付要求。
- [UI/UX 规范](docs/ui-ux.md)：响应式布局、共享导航、交互与验收标准。
- [代理工作规则](AGENTS.md)：代码修改与验证必须遵守的约束。

## 快速开始

需要 **Node.js 22.23.5 或更高的 22.x**（`>=22.23.5 <23`）及 npm。所有命令在仓库根目录运行。

```bash
npm install
npm run dev
```

前端默认 `http://localhost:5173`，后端默认 `http://localhost:3000`。Vite 将 `/api` 与 `/socket.io` 代理到后端；应用启动需要 `/api/session`，包括开发场景页面。

| 用途 | 命令 |
| --- | --- |
| 局域网开发、手机实机检查 | `npm run dev:lan` |
| 全量测试 / 监听测试 | `npm test` / `npm run test:watch` |
| 前端 lint（零警告要求） | `npm run lint --workspace platform/web` |
| 生产构建 | `npm run build` |
| 启动已构建应用 | `npm start` |

通过 `/dev` 打开可复现的游戏局面，详见 [Dev Scenarios](docs/dev-scenarios.md)。已有开发服务器时先复用，不要重复启动。

## 已注册游戏

以下为当前启用的游戏，人数取自各自 `gameSpec.json`，不代表所有布局均已完成响应式验收。

| 游戏 | 注册 ID | 配置人数 | 模块 |
| --- | --- | --- | --- |
| 寻宝之战 · Treasure Hunt | `treasure-hunt` | 2–3 | [treasure-hunt](games/treasure-hunt/) |
| 地毯商人 · Marrakech | `marrakech` | 2–4 | [marrakech](games/marrakech/) |
| 战线 · Battle Line | `battle-line` | 2 | [battle-line](games/battle-line/) |
| 卡坦岛 · Catan | `catan` | 2–4 | [catan](games/catan/) |
| 不了，谢谢！ · No Thanks! | `no-thanks` | 3–7 | [no-thanks](games/no-thanks/) |
| 上流社会 · High Society | `high-society` | 3–5 | [high-society](games/high-society/) |
| 地产达人 · For Sale | `for-sale` | 3–6 | [for-sale](games/for-sale/) |

配置人数不等于实体桌游规则说明。未注册的游戏目录和构想不属于已发布游戏列表。

## 代码结构

| 目录 | 职责 |
| --- | --- |
| `platform/web` | Vite / React 客户端、路由、房间与共享游戏 UI |
| `platform/server` | Express / Socket.IO、会话、房间、调度与持久化 |
| `games/<game-id>` | 游戏引擎、规则、前端与开发场景 |
| `shared` | 注册表、事件、验证与跨端契约 |
| `docs` | 开发与设计规范、专题说明和历史方案 |

游戏在 [注册表](shared/game-registry.js) 中声明一次；前端按需加载组件，后端启动时加载所有启用引擎。所有注册 ID 使用小写 kebab-case，并与目录名一致；旧名称 `treasure_hunt`、`battle_line` 仅用于读取兼容，不再用于新注册或房间状态。

玩家可以保留同一游戏的多个房间成员身份；切换后，其他房间中的本人显示离线，座位与房主身份保留。每个玩家只有一个当前操作房间。例如从 Battle Line AB01 切到 AC02 后，可以返回 AB01 继续使用原座位。容量与离线回收规则见[房间成员与当前会话](docs/game-development.md#房间成员与当前会话)。

## 部署与质量门禁

[Render 部署指南](docs/deploy-render.md) 说明单服务、同源部署；[render.yaml](render.yaml) 是配置源。当前部署关闭房间快照，不保证重启或重新部署后保留房间。

本地 pre-push hook 运行测试；[CI](.github/workflows/test.yml) 运行测试、lint、构建及生产依赖审计。完整要求见 [游戏开发指南](docs/game-development.md#交付清单)。
