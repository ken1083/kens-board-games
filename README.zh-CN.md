# <picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg"><img src="docs/images/logo.svg" width="46" alt="Ken's Board Games 标志"></picture> Ken's Board Games

[English](README.md) · **[简体中文](README.zh-CN.md)**

**为朋友聚会打造的实时多人桌游平台：分享链接、加入房间，手机电脑都能玩。**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg"><img src="docs/images/logo.svg" height="14" alt=""></picture> **[立即试玩：kens-board-game.onrender.com](https://kens-board-game.onrender.com)**<br>
<sub>使用免费主机，闲置时会休眠，首次打开可能需要约一分钟唤醒服务器。</sub>

![React 19](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white) ![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?logo=socketdotio) ![Node.js 22](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white) ![Tests](https://img.shields.io/badge/tests-Vitest_%2B_Playwright-6e9f18?logo=vitest&logoColor=white) ![i18n](https://img.shields.io/badge/i18n-EN_·_简中_·_繁中-blue)

<details open>
<summary><b>对局预览</b> · 战线</summary>
<br>
<img src="docs/images/battle-line.webp" alt="战线对局中：九面旗帜两侧叠放部队牌，底部是玩家手牌">
</details>

## 亮点

- **一个平台，7 款游戏**：每款游戏是独立模块（引擎 + 界面），在注册表登记一次即可接入，前端按需加载。
- **服务端裁决**：所有操作由服务端校验，客户端不持有权威状态。
- **看不到别人的牌**：每条下发状态都经过按玩家的视图投影，对玩家和观战者都遮蔽对手手牌；投影缺失时拒绝发送，而不是退回原始状态。
- **断线可续**：会话绑定稳定的玩家 ID，刷新或掉线后保留座位；还能同时在多个房间保留座位并来回切换。
- **手机优先**：每款游戏都通过从手机到桌面的响应式验收，支持键盘操作，提供三种界面语言。
- **有测试兜底**：Vitest 单元/集成测试、基于生产构建的 Playwright 端到端测试，CI 运行 lint、构建与依赖审计。

## 截图

<details open>
<summary>大厅、游戏菜单、房间与手机画面</summary>
<br>
<table>
  <tr><th>大厅</th><th>游戏菜单</th></tr>
  <tr>
    <td><img src="docs/images/lobby.webp" alt="列出七款游戏的大厅"></td>
    <td><img src="docs/images/menu.webp" alt="地毯商人的游戏菜单：昵称、房间号与规则阅读"></td>
  </tr>
  <tr><th>房间（深色主题）</th><th>手机上的卡坦岛</th></tr>
  <tr>
    <td align="center"><img src="docs/images/room.webp" width="270" alt="卡坦岛等待房间 KEN3：三名玩家已入座，下方是房间设置"></td>
    <td align="center"><img src="docs/images/catan-phone.webp" width="194" alt="手机上的卡坦岛：上方是玩家面板，中间是六边形地图，下方是建造操作"></td>
  </tr>
</table>
</details>

## 游戏

| 游戏 | 人数 | 模块 |
| --- | --- | --- |
| 寻宝之战 | 2–3 | [`treasure-hunt`](games/treasure-hunt/) |
| 地毯商人 | 2–4 | [`marrakech`](games/marrakech/) |
| 战线 | 2 | [`battle-line`](games/battle-line/) |
| 卡坦岛 | 2–4 | [`catan`](games/catan/) |
| 不了，谢谢！ | 3–7 | [`no-thanks`](games/no-thanks/) |
| 上流社会 | 3–5 | [`high-society`](games/high-society/) |
| 地产达人 | 3–6 | [`for-sale`](games/for-sale/) |

## 架构

```mermaid
flowchart LR
    subgraph client["浏览器 · React + Vite"]
        ui["大厅 · 房间 · 棋盘<br/>按需加载的游戏界面"]
    end
    subgraph server["服务端 · Express + Socket.IO"]
        engine["校验 → 游戏引擎"]
        view["getStateForPlayer()<br/>按玩家遮蔽隐藏信息"]
        engine --> view
    end
    ui -- 玩家操作 --> engine
    view -- 各自的视图 --> ui
```

| 目录 | 职责 |
| --- | --- |
| `platform/web` | React 客户端：路由、大厅、房间与共享游戏 UI |
| `platform/server` | Express / Socket.IO：会话、房间、调度与持久化 |
| `games/<id>` | 单款游戏：引擎、规则、前端与开发场景 |
| `shared` | 游戏注册表、事件名与前后端共享契约 |

## 快速开始

需要 Node.js `>=22.23.5 <23`，所有命令在仓库根目录运行。

```bash
npm install
npm run dev        # 前端 http://localhost:5173 · 后端 http://localhost:3000
```

| 用途 | 命令 |
| --- | --- |
| 局域网开发、手机实机检查 | `npm run dev:lan` |
| 单元/集成测试（监听模式） | `npm test`（`npm run test:watch`） |
| 端到端测试 | `npm run test:e2e` |
| 前端 lint（零警告） | `npm run lint --workspace platform/web` |
| 生产构建 / 启动 | `npm run build` / `npm start` |

打开 `/dev` 可载入可复现的游戏局面，见 [Dev Scenarios](docs/dev-scenarios.md)。

生产环境是单个 Render Web Service（[部署指南](docs/deploy-render.md)）。当前关闭房间快照，服务休眠、重启或重新部署后房间不会保留。

## 文档

[文档导航](docs/README.md) · [游戏开发指南](docs/game-development.md) · [UI/UX 规范](docs/ui-ux.md) · [本地化](docs/i18n/README.md) · [代理工作规则](AGENTS.md)

## 免责声明

Ken's Board Games 是非官方、非商业的粉丝项目，与任何游戏出版商或设计师均无关联，也未获得其认可。Catan、For Sale、No Thanks!、Marrakech、Battle Line 和 High Society 是各自权利人的商标。本站规则文字是本项目自己的摘要；局内规则书链接在有官方文件时指向出版商自己托管的版本。
