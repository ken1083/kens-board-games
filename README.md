# OnlineGames 🎮

极简、高可扩展的**实时多人在线棋牌游戏平台** - 为朋友间娱乐而生。

## 项目初衷

- **快速部署**：一键启动，朋友圈分享链接
- **无缝扩展**：新游戏接入只需新增目录，无需改核心代码
- **实时交互**：WebSocket 双向通信，毫秒级延迟

---

## 项目结构

```text
OnlineGames/
├── README.md
├── games/                     #游戏独立目录
│   ├── treasure-hunt/         
│   └── [otherGames]/            
├── shared/                    #前后端共享代码
└── platform/                  #平台基础服务
    ├── server/                
    └── web/                   
```

---

## 当前游戏

| 游戏 | 路径 | 状态 | 玩家数 | 说明 |
|------|------|------|--------|------|
| 寻宝之战 | `games/treasure-hunt/` | ✓ 可玩 | 2-3人 | 回合制棋盘策略 |
| 地毯商人 | `games/marrakech/` | ✓ 可玩 | 2-4人 | 回合制棋盘策略 |
| 战线 | `games/battle-line/` | ✓ 可玩 | 2人 | 回合制卡牌策略 |
| 卡坦岛 | `games/catan/` | 🚧 开发中 | 2-4人 | 资源管理与建设策略 |

---

## 快速启动

本项目使用 NPM Workspaces 统一管理前后端依赖。

### 环境要求
- Node.js 18+

### 安装与运行

```bash
# 1. 在项目根目录安装所有依赖
npm install

# 2. 一键启动前后端本地开发服务器
npm run dev

# （可选）若需在局域网内游玩，可使用此命令运行：
npm run dev:lan

# （可选）运行后端测试
npm test
npm run test:watch    # 监视模式
```

前端应用默认运行在 `http://localhost:5173`，后端 WebSocket 服务器运行在 `http://localhost:3000`。

---

## 架构设计

系统设计为**插拔式游戏框架**，分为“基础平台层”与“独立游戏模块”：

- **基础平台层 (`platform/`)**：处理统一的功能如大厅、房间匹配、WebSocket生命周期管理，不涉及具体游戏规则。
- **游戏模块层 (`games/`)**：每个游戏自成一派。服务端基于房间动态挂载游戏引擎，客户端通过路由懒加载游戏 UI 组件。通过修改 `shared/game-registry.js` 注册新游戏即可实现无缝前后端接入。

---

## 添加新游戏

如需开发自己的游戏并接入平台，请查阅完整指南：[ADD_NEW_GAME.md](./ADD_NEW_GAME.md)。

---

## 开发工具

### Dev Preview Panel（开发预览面板）

在开发模式下，可以在大厅直接预览游戏中期局面，无需启动完整的服务器和房间：

1. 在游戏的 `frontend/previewState.js` 中定义预览场景
2. 大厅中会自动显示"预览"面板，可选择不同的游戏和场景
3. 支持 A/B 视角切换（不同玩家的视角对比）

详见 [DEV_PREVIEW.md](./DEV_PREVIEW.md)。

---

## 基础约定

1. **统一的源**：前后端复用的事件与常量应放置于 `shared/` 目录下。
2. **命名规范**：
   - 游戏ID、Socket 事件等常量统一使用 `UPPER_SNAKE_CASE`。
   - React 组件采用 `PascalCase` 规范。
3. **隐藏信息过滤**：服务端在广播游戏状态前必须通过 `GameDispatcher.getStateForPlayer()` 过滤，避免向客户端泄露对手的隐藏信息。
