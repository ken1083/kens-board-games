# 添加新游戏完全指南

OnlineGames 平台采用可插拔架构，添加新游戏不需要修改平台核心的网络层和框架代码。你只需要三步：**创建目录**、**实现逻辑**、**注册联调**。

---

## 第一步：创建游戏目录

在 `games/` 目录下按以下结构创建你的游戏文件夹：

```text
games/[你的游戏ID]/
├── gameSpec.json          # 游戏元数据
├── shared/                # 前后端共享数据 
│   ├── constants.js       # 常量及事件（可选）
│   └── rules.js           # 游戏规则声明（可选）
├── backend/               # 后端逻辑
│   └── engine.js          # 核心游戏引擎
└── frontend/              # 前端组件
    ├── index.js           # 前端统一导出入口
    ├── Board.jsx          # 游戏主UI面板
    └── devScenarios.js    # 开发场景（建议）
```

**命名约定（强制）**：文件夹名称使用小写 `kebab-case`（如 `my-awesome-game`），
且 `gameSpec.json` 的 `id` 必须与文件夹名**完全一致**。这是由
`shared/game-registry.test.mjs` 强制执行的测试门禁 —— id 与目录名不一致时
`npm test` 会失败（`treasure_hunt`/`battle_line` 是约定确立前的历史豁免，豁免表
不允许增长）。

---

## 第二步：填充必要的文件

### 1. 完善 `gameSpec.json`

此文件用于大厅列表展示和基础参数配置：

```json
{
    "id": "my-awesome-game",
    "name_ch": "我的游戏",
    "name_en": "My Game",
    "icon": "🎲",
    "description": "游戏描述简介",
    "version": "1.0.0",
    "author": "Your Name",
    "gamePlay": {
        "maxPlayers": 4,
        "minPlayers": 2
    }
}
```

### 2. 实现后端引擎 `backend/engine.js`

后端引擎是一个类，必须包含并**默认导出**一个实例，其中实现两个必须的方法：

```javascript
class MyGameEngine {
    /**
     * 游戏初始化
     * @param {Array} players - { playerId, name } 等玩家数据
     * @returns {Object} 初始 gameState
     */
    initializeGame(players) {
        return {
            phase: 'READY',
            board: [],
            players: players.map(p => ({ id: p.playerId, name: p.name, score: 0 })),
            message: "游戏开始！"
        };
    }

    /**
     * 处理玩家动作与核心逻辑运转
     * @param {Object} gameState - 当前状态
     * @param {String} socketId - 发出动作的真实玩家 ID
     * @param {Object} action - { type, payload }
     * @returns {Object} 成功返回 {success: true}，失败返回 {error: "失败理由"}
     */
    processAction(gameState, socketId, action) {
        if (action.type !== 'MY_ACTION') return { error: '非法操作' };
        
        // ...状态处理和校验逻辑...
        gameState.message = "处理完毕";
        
        return { success: true };
    }
}

export default new MyGameEngine();
```

### 3. 提供前端入口 `frontend/index.js`

前端必须通过**默认导出**的形式提供一个根 React 组件（通常是 `Board.jsx`）。平台在 `platform/web/src/pages/Game.jsx` 通过 `React.lazy` 挂载该组件，**注入的 props 是 `{ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }`** —— 不包含 live `gameState` / `sendAction` / `currentPlayerId`，这些需要游戏组件自己用 hooks + socket 接通。

```javascript
// frontend/index.js
export { default } from './Board.jsx';
```

```jsx
// frontend/Board.jsx
import React from 'react';
import { useParams } from 'react-router-dom';
import { socket } from '@services/socket';
import { useIdentity } from '@hooks/useIdentity';
import { useGameState } from '@hooks/useGameState';

export default function Board({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
    const { roomId } = useParams();
    const currentPlayerId = useIdentity();

    // useGameState 订阅 GAME_STATE_UPDATED / GAME_STARTED / GAME_ERROR / NEW_CHAT_MESSAGE
    // / FORCE_BACK_TO_ROOM 等事件，回吐 live gameState、错误、聊天记录。
    const { gameState, errorMsg } = useGameState({
        roomId, gameId: gameDef.id, initialGameState, onBackToLobby, onBackToRoom,
    });

    // 动作通过共享 socket 发出，固定格式 { type, payload }。
    const sendAction = (type, payload = {}) => {
        socket.emit('GAME_ACTION', { type, payload });
    };

    if (!gameState) return <p>游戏加载中…</p>;

    return (
        <div className="w-full flex flex-col items-center">
            <h2>我的游戏面板</h2>
            <p>当前阶段：{gameState.phase}</p>
            <p>系统通知：{gameState.message}</p>
            <button onClick={() => sendAction('MY_ACTION', { target: 1 })}>
                执行动作
            </button>
        </div>
    );
}
```

> 进阶：可选择用 `platform/web/src/components/game/GameLayout` 包装，获得标准三栏布局（intel / board / action）+ 顶栏返回按钮 + 聊天面板。参考 `games/marrakech/frontend/Board.jsx`。

### 4. 添加开发场景 `frontend/devScenarios.js`（建议）

至少提供一个可复现的 opening 场景，并把游戏显式加入
`platform/web/src/lib/dev/devScenarios.drift.test.mjs`。场景格式、可用模式和浏览器验证流程见
[DEV_SCENARIOS.md](./DEV_SCENARIOS.md)。

---

## 第三步：注册游戏

最后一步，进入 `shared/game-registry.js`，将你的游戏注册到平台注册中心：

```javascript
// 1. 引入你的配置参数（注意保留 with { type: 'json' }）
import myGameSpec from '../games/my-awesome-game/gameSpec.json' with { type: 'json' };

export const GAME_REGISTRY = [
    // ...之前存在的游戏
    
    // 2. 将你的游戏挂载进数组
    {
        ...myGameSpec,
        enabled: true,           // 设为 true 即可在大厅中展示
        backend: {
            // 提供相对路径给后端运行时扫描加载
            enginePath: '../games/my-awesome-game/backend/engine.js'
        },
        frontend: {
            // 提供动态 import 委托给前端按需懒加载
            componentPath: () => import('../games/my-awesome-game/frontend/index.js')
        }
    }
];
```

🎉 **大功告成！** 
完成以上步骤后，重新启动开发服务器（`npm run dev`），即可在游戏大厅看到并游玩你的新游戏。
