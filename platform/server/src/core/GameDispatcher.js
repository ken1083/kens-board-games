// ═══════════════════════════════════════════════════════════════════════════════════
// GameDispatcher - 游戏路由转发器
// ═══════════════════════════════════════════════════════════════════════════════════
// 目的：根据游戏类型(gameType)路由到相应的游戏引擎
// 设计模式：策略模式(Strategy Pattern)
// 优点：
//   1. 支持多种游戏类型，易于扩展
//   2. 解耦Socket层和游戏引擎层
//   3. 封装游戏调用逻辑
// ═══════════════════════════════════════════════════════════════════════════════════

import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import logger from '../utils/logger.js';
import { GAME_REGISTRY, normalizeGameId } from '../../../../shared/game-registry.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export class GameDispatcher {
    // 构造函数：初始化游戏引擎映射表
    constructor() {
        this.engines = {};
    }
    
    async initialize() {
        const startedAt = performance.now();
        this.engines = {};
        const gameTypes = [];
        const rejectedGameTypes = [];
        for (const game of GAME_REGISTRY) {
            if (!game.enabled) continue;
            try {
                if (!game.backend?.enginePath) throw new Error('Missing engine path');
                const sharedDir = path.resolve(__dirname, '../../../../shared');
                const fullPath = path.resolve(sharedDir, game.backend.enginePath);
                const engineModule = await import(pathToFileURL(fullPath).href);
                this.registerGameEngine(game.id, engineModule.default || engineModule);
                gameTypes.push(game.id);
            } catch (err) {
                rejectedGameTypes.push(game.id);
                // Registration already records missing projections; import errors may contain private details.
                if (err?.code !== 'MISSING_STATE_PROJECTION') {
                    logger.error({
                        event: 'game_engine.rejected', result: 'rejected',
                        gameType: game.id, reason: 'engine_load_failed',
                    });
                }
            }
        }
        if (!gameTypes.length) throw new Error('No available game engines');
        logger.info({
            event: 'game_engines.loaded', result: 'success', count: gameTypes.length,
            gameTypes, rejectedGameTypes, durationMs: Math.round(performance.now() - startedAt),
        });
    }

    // ═══════════════════════════════════════════════════════════════════════════════════
    // 【方法1】getGameEngine(gameType) - 获取游戏引擎
    // 目的：根据游戏类型获取对应的引擎实例
    // 参数：gameType - 游戏类型(如'treasure-hunt')
    // 返回值：引擎实例 或 null(如果游戏类型不存在)
    // ═══════════════════════════════════════════════════════════════════════════════════
    getGameEngine(gameType) {
        return this.engines[normalizeGameId(gameType)] || null;
    }

    // ═══════════════════════════════════════════════════════════════════════════════════
    // 【方法2】initializeGame(gameType, players) - 初始化游戏
    // 目的：调用对应游戏引擎的初始化方法
    // 参数：
    //   - gameType: 游戏类型
    //   - players: 参与游戏的玩家数组
    // 返回值：gameState - 游戏状态对象
    // ═══════════════════════════════════════════════════════════════════════════════════
    initializeGame(gameType, players, roomData) {
        const engine = this.getGameEngine(gameType);
        if (!engine) {
            throw new Error(`Unknown game type: ${gameType}`);
        }
        // 调用引擎的 initializeGame 方法，返回初始化后的游戏状态
        return engine.initializeGame(players, roomData);
    }

    // ═══════════════════════════════════════════════════════════════════════════════════
    // 【方法3】processGameAction(gameType, gameState, playerId, actionData) - 处理游戏动作
    // 目的：调用对应游戏引擎处理玩家的操作
    // 参数：
    //   - gameType: 游戏类型
    //   - gameState: 当前游戏状态
    //   - playerId: 执行动作的玩家ID
    //   - actionData: 动作数据({type, payload})
    // 返回值：{success: true} 或 {error: "错误信息"}
    // ═══════════════════════════════════════════════════════════════════════════════════
    /** Forward the accepted action timestamp and game options to the registered engine. */
    processGameAction(gameType, gameState, playerId, actionData, opts = {}) {
        const engine = this.getGameEngine(gameType);
        if (!engine) {
            return { error: `Unknown game type: ${gameType}` };
        }
        // 调用引擎的 processAction 方法处理玩家动作
        return engine.processAction(gameState, playerId, actionData, opts);
    }

    // ═══════════════════════════════════════════════════════════════════════════════════
    // 【方法4】getStateForPlayer(gameType, gameState, viewerPlayerId) - 按玩家视角的状态视图
    // 目的：C1-C6 修复 — 防止把对手隐藏信息(手牌/牌库/目标/库存)广播给所有玩家
    // 行为：必须经过引擎投影；缺失或失败时拒绝返回状态。
    // 参数：
    //   - gameType: 游戏类型
    //   - gameState: 原始（"完整"）游戏状态
    //   - viewerPlayerId: 视角属于哪个玩家 (null = spectator)
    // 返回值：可能 redacted 过的 state（结构与原状态兼容）
    // ═══════════════════════════════════════════════════════════════════════════════════
    getStateForPlayer(gameType, gameState, viewerPlayerId) {
        if (gameState == null) return gameState;
        const engine = this.getGameEngine(gameType);
        if (!engine || typeof engine.getStateForPlayer !== 'function') {
            logger.error({
                event: 'game_state.rejected', result: 'rejected', gameType,
                reason: engine ? 'missing_state_projection' : 'unknown_game_engine',
            });
            throw new Error(`State projection unavailable for ${gameType}`);
        }
        try {
            const view = engine.getStateForPlayer(gameState, viewerPlayerId);
            if (!view || typeof view !== 'object' || Array.isArray(view)) throw new Error('Invalid projection');
            return view;
        } catch {
            logger.error({
                event: 'game_state.rejected', result: 'rejected', gameType,
                reason: 'state_projection_failed',
            });
            throw new Error(`State projection failed for ${gameType}`);
        }
    }

    // ── Turn-timer hooks (optional per engine) ─────────────────────────────
    // The platform arms a setTimeout from gameState.turnDeadline; these let it
    // refresh the deadline after an action and resolve a timeout generically.
    /** Ask an engine to reconcile its budget, with an optional deterministic clock. */
    refreshTurnDeadline(gameType, gameState, opts = {}) {
        if (!gameState) return;
        const engine = this.getGameEngine(gameType);
        if (engine && typeof engine.refreshTurnDeadline === 'function') {
            engine.refreshTurnDeadline(gameState, opts);
        }
    }

    /** Dispatch an optional game-specific automatic operation after platform expiry. */
    processTimeout(gameType, gameState, opts = {}) {
        if (!gameState) return null;
        const engine = this.getGameEngine(gameType);
        if (engine && typeof engine.processTimeout === 'function') {
            return engine.processTimeout(gameState, opts);
        }
        return null;
    }

    // ═══════════════════════════════════════════════════════════════════════════════════
    // 【方法5】registerGameEngine(gameType, engine) - 注册新游戏引擎(未来扩展)
    // 目的：动态注册新的游戏引擎，支持游戏插件化
    // 参数：
    //   - gameType: 新游戏的类型标识符
    //   - engine: 游戏引擎实例
    // 用途：未来添加新游戏时，可以在运行时注册而不需要修改此文件
    // ═══════════════════════════════════════════════════════════════════════════════════
    registerGameEngine(gameType, engine) {
        if (typeof engine?.getStateForPlayer !== 'function') {
            logger.error({
                event: 'game_engine.rejected', result: 'rejected', gameType,
                reason: 'missing_state_projection', missingMethod: 'getStateForPlayer',
            });
            throw Object.assign(new Error(`Missing getStateForPlayer for ${gameType}`), {
                code: 'MISSING_STATE_PROJECTION',
            });
        }
        this.engines[gameType] = engine;
    }
}

// ═══════════════════════════════════════════════════════════════════════════════════
// 导出 GameDispatcher 的单例实例
// 整个应用共享一个 GameDispatcher 实例用于路由所有游戏请求
// ═══════════════════════════════════════════════════════════════════════════════════
export default new GameDispatcher();
