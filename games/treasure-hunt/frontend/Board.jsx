/**
 * games/treasure-hunt/Board.jsx - 寻宝之战游戏主界面
 * 
 * 职责（复杂度：高 ⚠️）：
 * 1. 显示9×9的游戏棋盘
 * 2. 处理游戏的两个阶段：SETUP_POSITIONS（战前准备）和MOVE_PHASE（游戏进行中）
 * 3. 监听Socket事件：游戏状态更新、游戏错误、聊天消息
 * 4. 显示胜利画面、玩家信息、错误提示
 * 5. 右侧边栏：聊天面板和玩家列表
 * 
 * 重要概念：
 * - Game State（游戏状态）：包含棋盘、玩家、当前阶段、消息等
 * - Socket实时更新：通过GAME_STATE_UPDATED事件实时同步游戏状态
 * - Turn System（回合制）：gameState.turnIndex指示当前玩家
 * - UI分条件渲染：根据phase、winner、isMyTurn显示不同内容
 * 
 * 代码结构：
 * 1. 状态管理（useState）
 * 2. Socket事件注册（useEffect）
 * 3. 加载状态检查
 * 4. 错误状态检查
 * 5. 事件处理函数（handleCellClick、handleEndGame、sendChat）
 * 6. JSX渲染（棋盘、导航、侧栏等）
 */

import { useEffect, useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { socket } from '@services/socket';
import { cn } from '@utils/utils';
import { THEME } from './theme';
import { Trophy, AlertTriangle, Info, Home, XCircle, Send, MessageSquare, LogOut, RotateCcw, Book, X, ScrollText } from 'lucide-react';
import { useIdentity } from '../../../platform/web/src/hooks/useIdentity'
import { useDialog } from '../../../platform/web/src/core/contexts/DialogContext';
import { rules } from '../shared/rules';
import Cell from './Cell';

export default function TreasureHuntBoard({ gameDef, initialRoomData, initialGameState, onBackToLobby, onBackToRoom }) {
    const { roomId } = useParams();
    // ═══════════════════════════════════════════════════════════════════════════════
    // 状态管理
    // ═══════════════════════════════════════════════════════════════════════════════

    /**
     * 游戏状态
     * 包含：board、players、phase、turnIndex、winner、playerConfigCount、message等
     */
    const { showToast, confirm } = useDialog();
    const playerId = useIdentity();
    const [gameState, setGameState] = useState(initialGameState);

    /**
     * 错误消息（显示在页面顶端，3秒后自动消失）
     */
    const [errorMsg, setErrorMsg] = useState('');

    /**
     * 聊天日志：[{ playerName, message, timestamp }, ...]
     */
    const [chatLog, setChatLog] = useState([]);

    /**
     * 聊天输入框当前内容
     */
    const [chatInput, setChatInput] = useState('');

    /**
     * 聊天窗口的容器ref，用于自动滚动到最新消息
     */
    const chatContainerRef = useRef(null);

    /**
     * 右侧面板Tab状态: 'chat' | 'rules'
     */
    const [activeRightTab, setActiveRightTab] = useState('chat');

    /**
     * 移动端右侧面板/聊天/规则Modal状态
     */
    const [mobileModalOpen, setMobileModalOpen] = useState(false);

    // ═══════════════════════════════════════════════════════════════════════════════
    // Socket事件监听（useEffect）
    // ═══════════════════════════════════════════════════════════════════════════════

    useEffect(() => {
        /**
         * GAME_STATE_UPDATED：服务器派发的游戏状态更新
         * 每当有玩家操作时都会触发，用于实时同步所有客户端的游戏状态
         */
        const handleUpdate = (state) => {
            // 校验房间 ID，防止旧房间消息干扰
            if (state.roomId && state.roomId !== roomId) return;

            setGameState(state);
            setErrorMsg('');  // 新状态到达时清除旧错误消息
        };

        /**
         * GAME_ERROR：游戏操作失败（如非法移动、死门判定等）
         * msg：错误描述文本
         */
        const handleError = (msg) => {
            setErrorMsg(msg);
            // 4秒后自动消除错误提示
            setTimeout(() => setErrorMsg(''), 4000);
        };

        /**
         * NEW_CHAT_MESSAGE：新聊天消息到达
         * msgObj：{ playerName, message, timestamp }
         */
        const handleChat = (msgObj) => {
            setChatLog(prev => [...prev, msgObj]);
            // 使用 direct scroll 替代 scrollIntoView 以防止浏览器窗口跳转
            setTimeout(() => {
                if (chatContainerRef.current) {
                    chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
                }
            }, 100);
        };

        /**
         * GAME_STARTED：服务器派发游戏重开
         */
        const handleGameRestart = ({ gameState: newState, roomId: incomingRoomId }) => {
            if (incomingRoomId && incomingRoomId !== roomId) return;

            setGameState(newState);
            setInGameSelection(null);   // 清空当前预选
            setErrorMsg('');            // 清空错误信息
        };

        /**
         * FORCE_BACK_TO_ROOM：游戏被强制终止（如房主结束游戏）
         */
        const handleForceBack = (room) => {
            if (room && room.id !== roomId) return;

            if (onBackToRoom) {
                onBackToRoom(room);
            } else {
                onBackToLobby();
            }
        };

        // 注册所有socket事件监听器
        socket.on('GAME_STATE_UPDATED', handleUpdate);
        socket.on('GAME_STARTED', handleGameRestart);
        socket.on('GAME_ERROR', handleError);
        socket.on('NEW_CHAT_MESSAGE', handleChat);
        socket.on('FORCE_BACK_TO_ROOM', handleForceBack);

        if (!socket.connected) socket.connect();
        socket.emit('REJOIN_ROOM', { roomId: roomId?.trim().toUpperCase() });

        // cleanup函数：组件卸载时移除监听，防止内存泄漏
        return () => {
            socket.off('GAME_STATE_UPDATED', handleUpdate);
            socket.off('GAME_STARTED', handleGameRestart);
            socket.off('GAME_ERROR', handleError);
            socket.off('NEW_CHAT_MESSAGE', handleChat);
            socket.off('FORCE_BACK_TO_ROOM', handleForceBack);
        };
    }, [roomId, onBackToLobby, onBackToRoom]);

    /**
     * 将服务器的系统消息注入到聊天室中
     */
    useEffect(() => {
        if (gameState?.message) {
            setChatLog(prev => {
                // 避免重复连续推送相同的系统消息
                const lastMsg = prev[prev.length - 1];
                if (lastMsg && lastMsg.isSystem && lastMsg.text === gameState.message) {
                    return prev;
                }
                return [...prev, {
                    sender: '系统',
                    text: gameState.message,
                    time: Date.now(),
                    isSystem: true
                }];
            });
            setTimeout(() => {
                if (chatContainerRef.current) {
                    chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
                }
            }, 100);
        }
    }, [gameState?.message]);

    // ═══════════════════════════════════════════════════════════════════════════════
    // 加载状态检查  
    // ═══════════════════════════════════════════════════════════════════════════════

    // 如果游戏状态还在加载中，显示加载界面
    if (!gameState) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-neutral-100">
                <div className="text-center p-8 bg-white rounded-2xl shadow-lg">
                    <p className="text-2xl font-bold text-neutral-900">⏳ Loading game...</p>
                </div>
            </div>
        );
    }

    // ═══════════════════════════════════════════════════════════════════════════════
    // 错误状态检查
    // ═══════════════════════════════════════════════════════════════════════════════

    // 如果游戏状态不完整（缺少棋盘或玩家），显示错误
    if (!gameState.board || !gameState.players) {
        console.error('Invalid game state:', gameState);
        return (
            <div className="min-h-screen flex items-center justify-center bg-neutral-100">
                <div className="text-center p-8 bg-white rounded-2xl shadow-lg">
                    <p className="text-2xl font-bold text-red-600">❌ Game Error</p>
                    <p className="mt-2 text-neutral-600">Invalid game state received</p>
                    <button
                        onClick={onBackToLobby}
                        className="mt-4 px-6 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700"
                    >
                        Back to Lobby
                    </button>
                </div>
            </div>
        );
    }

    // ═══════════════════════════════════════════════════════════════════════════════
    // 计算辅助变量
    // ═══════════════════════════════════════════════════════════════════════════════

    /**
     * 判断当前是否在战前准备阶段
     * SETUP_POSITIONS：所有玩家配置各自的出发点和藏宝点
     * MOVE_PHASE：游戏正式进行，轮流放置障碍和移动
     */
    const isSetupPhase = gameState.phase === 'SETUP_POSITIONS';

    /**
     * 获取当前回合的玩家
     * turnIndex是当前玩家在players数组中的索引
     */
    const currentPlayer = gameState.turnIndex !== undefined && gameState.turnIndex !== null
        ? gameState.players[gameState.turnIndex]
        : null;

    /**
     * 条件渲染：非战前准备阶段 且 currentPlayer的ID等于当前 playerId
     */
    const isMyTurn = !isSetupPhase && currentPlayer && currentPlayer.id === playerId;

    /**
     * 判断是否是房间主持人
     * 只有主持人有权强制终止游戏
     */
    const isHost = initialRoomData?.hostId === playerId;

    /**
     * inGameSelection：记录玩家在游戏进行阶段预选的格子
     * 格式：{r, c}
     */
    const [inGameSelection, setInGameSelection] = useState(null);

    // ═══════════════════════════════════════════════════════════════════════════════
    // 事件处理函数
    // ═══════════════════════════════════════════════════════════════════════════════

    /**
     * 处理棋盘格子点击事件
     * @param {number} r - 行号（0-8）
     * @param {number} c - 列号（0-8）
     */
    const handleCellClick = (r, c) => {
        // 游戏已结束，禁止操作
        if (gameState.winner) return;

        // 战前准备阶段：预选操作由服务器或前端状态处理
        if (isSetupPhase) {
            socket.emit('GAME_ACTION', {
                payload: { r, c }
            });
            return;
        }

        // 游戏阶段：只有当前玩家能执行操作
        if (!isMyTurn) {
            setErrorMsg("不要着急，目前尚未轮到你的回合！");
            setTimeout(() => setErrorMsg(''), 3000);
            return;
        }

        // 游戏进行阶段：仅在本地记录预选的格子，不直接发送给服务器
        setInGameSelection({ r, c });
    };

    /**
     * 确认游戏进行中的操作（放置障碍/移动）
     */
    const handleConfirmInGameAction = () => {
        if (!inGameSelection) return;

        socket.emit('GAME_ACTION', {
            type: gameState.phase,
            payload: inGameSelection
        });

        // 确认后清空预选状态
        setInGameSelection(null);
    };

    /**
     * 处理游戏结束（房主权限）
     * 强制结束游戏并让所有玩家返回房间
     */
    const handleEndGame = async () => {
        // 确认对话框：防止误点
        if (await confirm("确定要终止游戏吗？")) {
            socket.emit('END_GAME');
        }
    };

    /**
     * 处理重开游戏（房主权限）
     * 即刻重置游戏状态并开始新的一局
     */
    const handleRestartGame = async () => {
        if (await confirm("确定要重开吗？当前游戏进度将丢失。")) {
            socket.emit('RESTART_GAME');
        }
    };

    /**
     * 处理聊天消息发送
     * @param {Event} e - 表单提交事件
     */
    const sendChat = (e) => {
        e.preventDefault();  // 防止表单提交的默认行为（页面刷新）
        if (chatInput.trim()) {  // 如果输入不为空
            socket.emit('CHAT_MESSAGE', chatInput);
            setChatInput('');  // 清空输入框
        }
    };

    const renderChat = () => (
        <div className="flex flex-col h-full bg-white/50 backdrop-blur-md">
            <div className="flex-1 overflow-y-auto mb-3 space-y-3 p-4" ref={chatContainerRef}>
                {chatLog.length === 0 && (
                    <div className="h-full flex items-center justify-center text-xs text-neutral-400 text-center">暂无通讯</div>
                )}
                {chatLog.map((msg, i) => (
                    <div key={i} className="text-sm">
                        {msg.isSystem ? (
                            <div className="bg-blue-50 border border-blue-100 rounded-xl p-2.5 my-1.5 text-start shadow-sm flex gap-1">
                                <span className="text-blue-600 font-extrabold text-xs whitespace-nowrap mt-0.5">{msg.sender}：</span>
                                <span className="text-blue-800 text-sm font-base leading-relaxed">{msg.text}</span>
                            </div>
                        ) : (
                            <div className="bg-neutral-50 border border-neutral-100 rounded-2xl p-3 shadow-sm">
                                <div className="text-xs font-bold text-neutral-500 mb-1">{msg.sender}</div>
                                <div className="text-neutral-700 text-sm leading-relaxed">{msg.text}</div>
                            </div>
                        )}
                    </div>
                ))}
            </div>
            <form onSubmit={sendChat} className="flex gap-2 p-4 pt-1 border-t border-neutral-100/60 shrink-0">
                <input type="text" value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="输入消息..." className="flex-1 px-3 py-2.5 bg-white border border-neutral-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-sm shadow-sm" />
                <button type="submit" className="p-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 shadow-sm transition-colors"><Send size={18} /></button>
            </form>
        </div>
    );

    const renderRules = () => (
        <div className="flex-1 overflow-y-auto w-full p-4 space-y-4 pb-8">
            <div className="text-xs text-[#7d6b55] leading-relaxed bg-[#f4ebd8] p-3 rounded-xl border border-[#e3d7c1] shadow-sm tracking-wide font-medium">{rules.brief}</div>
            {rules.sections.map((sec, idx) => (
                <div key={idx} className="bg-white/80 backdrop-blur-sm p-4 rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.02)] border border-neutral-200/60 flex flex-col gap-2 transition-transform hover:-translate-y-0.5">
                    <div className="flex items-center gap-3">
                        <span className="text-xl bg-white w-10 h-10 rounded-xl flex items-center justify-center shadow-sm border border-neutral-100">{sec.emoji}</span>
                        <div>
                            <div className="text-[10px] font-black tracking-widest text-[#a89574] uppercase mb-0.5">{sec.label}</div>
                            <div className="text-sm font-bold text-[#5D4037]">{sec.title}</div>
                        </div>
                    </div>
                    <div className="flex-1 text-xs text-neutral-600 leading-relaxed mt-2 p-1">
                        {sec.body}
                        {sec.list && (
                            <ul className="mt-2.5 pl-5 list-decimal space-y-1.5 marker:text-[#a89574] marker:font-bold">
                                {sec.list.map((li, i) => <li key={i}>{li}</li>)}
                            </ul>
                        )}
                    </div>
                </div>
            ))}
        </div>
    );

    const renderIntelBody = () => (
        <>
            {isSetupPhase && (
                <div className="bg-white/80 p-5 rounded-[2rem] shadow-sm border border-neutral-100 flex-1 flex flex-col min-h-0">
                    <div className="space-y-4 text-sm text-neutral-600">
                        <div className="p-4 bg-blue-50/80 rounded-2xl border border-blue-200">
                            <p className="font-bold text-blue-900">配置进度</p>
                            <div className="mt-3 space-y-3">
                                <p className="text-sm">
                                    {(() => {
                                        const myIdx = gameState.players.findIndex(p => p.id === playerId);
                                        const targetPlayer = myIdx !== -1 ? gameState.players[(myIdx + 1) % gameState.players.length] : null;
                                        const targetName = targetPlayer ? targetPlayer.name : '玩家';
                                        const myConfig = (gameState.playerConfigCount && gameState.playerConfigCount[playerId]) ?? 0;
                                        if (myConfig === 0) return (
                                            <span>
                                                👉 请为 <span style={{ color: targetPlayer?.color }} className="font-bold text-base">{targetName}</span> 预选<span className="font-black"> 藏宝点</span>
                                            </span>
                                        );
                                        if (myConfig === 1) return (
                                            <span>
                                                👉 请为 <span style={{ color: targetPlayer?.color }} className="font-bold text-base">{targetName}</span> 预选<span className="font-black"> 出发点</span>
                                            </span>
                                        );
                                        if (myConfig == 2) return "✅ 当前配置已完成，等待其他玩家...";
                                        return "❌ 异常状态";
                                    })()}
                                </p>
                                {((gameState.playerConfigCount && gameState.playerConfigCount[playerId]) ?? 0) < 2 && (
                                    <button
                                        onClick={() => {
                                            const myTempSel = gameState.setupTempSelection && gameState.setupTempSelection[playerId];
                                            if (!myTempSel) {
                                                showToast("请先在棋盘上预选！", "warning"); return;
                                            }
                                            socket.emit('GAME_ACTION', { type: 'CONFIRM_SETUP_SELECTION', payload: {} });
                                        }}
                                        className={cn("w-full py-3 rounded-xl font-bold transition-all shadow-sm text-center block text-sm", (gameState.setupTempSelection && gameState.setupTempSelection[playerId]) ? "bg-green-500 hover:bg-green-600 text-white shadow-[0_4px_14px_rgba(34,197,94,0.39)]" : "bg-neutral-200/80 text-neutral-400")}
                                    >确认选择</button>
                                )}
                            </div>
                        </div>

                        {/* 已保存配置日志 */}
                        {(() => {
                            const myConfig = (gameState.playerConfigCount && gameState.playerConfigCount[playerId]) ?? 0;
                            if (myConfig === 0) return null;
                            const pIdx = gameState.players.findIndex(p => p.id === playerId);
                            if (pIdx === -1) return null;
                            const targetP = gameState.players[(pIdx + 1) % gameState.players.length];
                            return (
                                <div className="space-y-2 pt-3 border-t border-neutral-100">
                                    <h4 className="text-[10px] font-black text-neutral-400 uppercase tracking-widest pl-1 mb-2">你的进度...</h4>
                                    {myConfig >= 1 && (
                                        <div className="flex items-start gap-2 text-xs font-bold text-blue-800 bg-blue-50/50 p-3 rounded-xl border border-blue-100">
                                            <span className="text-blue-500">✅</span>
                                            <span>你已为 <span style={{ color: targetP.color }}>{targetP.name}</span> 选择字母 <span className="text-[13px]">{targetP.targetName}</span> 作为<span className="font-black"> 藏宝点</span></span>
                                        </div>
                                    )}
                                    {myConfig >= 2 && targetP.startPos && (
                                        <div className="flex items-start gap-2 text-xs font-bold text-blue-800 bg-blue-50/50 p-3 rounded-xl border border-blue-100">
                                            <span className="text-blue-500">✅</span>
                                            <span>你已为 <span style={{ color: targetP.color }}>{targetP.name}</span> 选择字母 <span className="text-[13px]">{gameState.board[targetP.startPos.r][targetP.startPos.c]}</span> 作为<span className="font-black"> 出发点</span></span>
                                        </div>
                                    )}
                                </div>
                            );
                        })()}
                    </div>
                </div>
            )}
            {!isSetupPhase && (
                <div className="bg-white/80 p-5 rounded-[2rem] shadow-sm border border-neutral-100 flex-1 flex flex-col min-h-0">
                    <div className="space-y-3 flex-1 overflow-y-auto pl-1 pr-1 pt-1 pb-1">
                        {gameState.players.map((p, idx) => {
                            const isMyNext = idx === ((gameState.players.findIndex(pl => pl.id === playerId) + 1) % gameState.players.length);
                            return (
                                <div key={p.id} className={cn("p-3 rounded-2xl border-2 transition-all relative overflow-hidden", gameState.turnIndex === idx ? "border-blue-500 bg-blue-50/50 shadow-[0_0_15px_rgba(37,99,235,0.1)] scale-[1.02]" : "border-neutral-100 bg-neutral-50/50")}>
                                    <div className="flex items-center justify-between mb-2.5">
                                        <div className="flex items-center gap-2">
                                            <div className="w-3.5 h-3.5 rounded-full shadow-sm" style={{ backgroundColor: p.color }}></div>
                                            <span className="font-bold text-sm text-neutral-800 truncate max-w-[100px]">{p.name}</span>
                                        </div>
                                        <div className="flex gap-1.5 flex-wrap justify-end pl-2">
                                            {p.id === playerId && <span className="text-[10px] bg-blue-100/80 border border-blue-200/80 text-blue-600 px-1.5 py-0.5 rounded font-black tracking-wide">YOU</span>}
                                            {p.id === initialRoomData?.hostId && <span className="text-[10px] bg-amber-100/80 border border-amber-200/80 text-amber-700 px-1.5 py-0.5 rounded font-black tracking-wide">HOST</span>}
                                        </div>
                                    </div>
                                    <div className="rounded-xl text-xs font-bold grid grid-cols-2 gap-y-2 mt-5">
                                        <div className="text-stone-500 flex items-center"><span className="inline-flex items-center justify-start text-[13px] rounded text-stone-500 font-black">出发点：</span> {p.startPos ? p.startName : '?'}</div>
                                        <div className="text-orange-900 flex justify-end"><span className="inline-flex items-center justify-start text-[13px] rounded text-orange-900 font-black">藏宝点：{(isMyNext || gameState.winner) ? p.targetName : '?'}</span></div>
                                        {p.currentPos && <div className="text-orange-700 pt-1 pb-1 flex items-center justify-start font-black"><span className="text-orange-700 text-[13px] font-black">当前位置：</span> [{p.currentPos.r},{p.currentPos.c}]</div>}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </>
    );

    return (
        <div className={`h-[100dvh] overflow-hidden flex flex-col lg:grid lg:grid-cols-[370px_1fr_370px] ${THEME.bg} font-sans transition-colors duration-500`}>
            {/* 顶层错误提示 */}
            {errorMsg && (
                <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-neutral-900 border border-neutral-700 shadow-2xl text-white px-6 py-3 rounded-[2rem] font-bold animate-in slide-in-from-top-4 fade-in duration-300">
                    <AlertTriangle className="text-red-400 shrink-0" size={20} />
                    <span>{errorMsg}</span>
                </div>
            )}

            {/* COLUMN 1: INTEL */}
            <div className="hidden lg:flex flex-col h-full overflow-hidden min-h-0 bg-white/50 backdrop-blur-md border-r border-[#e3d7c1]/50 z-10 shadow-[4px_0_24px_rgba(0,0,0,0.03)]">
                <div className="h-20 flex items-center justify-between px-6 shrink-0 border-b border-[#e3d7c1]/50 bg-white/30 gap-2">
                    <span className="font-bold text-xl text-neutral-800 tracking-wide px-5">
                        {isSetupPhase ? '⏳ 准备中' : 'Player Intel'}
                    </span>
                </div>
                <div className="flex-1 overflow-hidden flex flex-col relative w-full h-full p-5 pb-8">
                    {renderIntelBody()}
                </div>
            </div>

            {/* COLUMN 2: MAIN BOARD */}
            <div className="flex-1 flex flex-col h-full min-h-0 bg-neutral-50/50 relative overflow-hidden shadow-inner">
                {/* Mobile Top Nav */}
                <div className="lg:hidden h-16 flex justify-between items-center px-4 shrink-0 border-b border-[#e3d7c1]/50 bg-white/50 backdrop-blur-md z-10 w-full mb-1">
                    <div className="flex items-center gap-3">
                        <span className="text-2xl drop-shadow-sm">{gameDef?.icon || '🎮'}</span>
                        <div className="font-black text-[#8d7c67]/60 tracking-widest uppercase text-[10px] pt-1">
                            // Room {initialRoomData?.id}
                        </div>
                    </div>
                    <div className="flex gap-2">
                        {isHost && <button onClick={handleEndGame} className="p-2 text-red-500 bg-red-50 hover:bg-red-100 rounded-xl transition-colors"><XCircle size={18} /></button>}
                        <button onClick={async () => { if (await confirm("回到大厅？")) onBackToLobby(); }} className="p-2 text-[#a89574] bg-[#f4ebd8] hover:bg-[#eadecc] rounded-xl transition-colors"><Home size={18} /></button>
                    </div>
                </div>

                {/* Desktop Top Nav */}
                <div className="hidden lg:flex h-20 justify-between items-center px-6 shrink-0 border-b border-[#e3d7c1]/50 bg-white/50 backdrop-blur-md z-10 w-full">
                    <div className="flex items-center gap-6">
                        <div className="flex items-center gap-3">
                            <span className="text-3xl drop-shadow-sm">{gameDef?.icon || '🎮'}</span>
                            <div>
                                <h1 className="text-xl font-black text-[#5D4037] tracking-tight leading-none mt-3.5 mb-1">
                                    {gameDef?.name_ch || 'In Game'}
                                </h1>
                                <div className="text-[10px] text-[#8d7c67] font-black uppercase tracking-widest">{gameDef?.name_en || ''}</div>
                            </div>
                        </div>
                        <div className="font-black text-[#8d7c67]/75 tracking-[0.1em] uppercase text-xs -mt-0.5 pl-2">
                            Room // {initialRoomData?.id}
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        {isHost && (
                            <>
                                <button onClick={handleRestartGame} className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 rounded-xl font-bold text-sm transition-all border border-emerald-200 shadow-sm hover:shadow-md hover:-translate-y-0.5">
                                    <RotateCcw size={16} /> 重开一局
                                </button>
                                <button onClick={handleEndGame} className="flex items-center gap-1.5 px-4 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl font-bold text-sm transition-all border border-red-200 shadow-sm hover:shadow-md hover:-translate-y-0.5">
                                    <XCircle size={16} /> 终止游戏
                                </button>
                            </>
                        )}
                        <button onClick={async () => {
                            if (await confirm("确定要回到大厅吗？（游戏不会停止）")) onBackToLobby();
                        }} className="p-2.5 text-[#8d7c67] hover:text-[#5D4037] transition-all bg-[#f4ebd8] hover:bg-[#eadecc] rounded-xl border border-[#e3d7c1] shadow-sm hover:shadow-md hover:-translate-y-0.5" title="返回大厅">
                            <Home size={20} />
                        </button>
                    </div>
                </div>

                {/* Main Content Area */}
                <div className="flex-1 overflow-y-auto p-4 md:p-6 flex flex-col items-center relative w-full h-full">
                    {gameState.winner && (
                        <div className="w-full max-w-[550px] text-center mb-6 min-h-[44px] flex items-center justify-center shrink-0 animate-in fade-in slide-in-from-top-4 duration-500">
                            <div className="inline-block bg-yellow-400 text-yellow-900 px-8 py-3 rounded-2xl font-black text-xl shadow-lg border border-yellow-500/50">
                                👑 {gameState.winner} 成为了海贼王！ 👑
                            </div>
                        </div>
                    )}

                    <div className="w-full max-w-[540px] aspect-square flex justify-center shrink-0 mb-6 lg:mb-4 relative z-0 mt-6">
                        <div className={`w-full h-full aspect-square grid grid-cols-11 gap-[2px] sm:gap-[2px] p-2 sm:p-2 overflow-hidden rounded-2xl sm:rounded-[2rem] ${THEME.boardSpace} shadow-[inset_0_4px_24px_rgba(0,0,0,0.1),0_0_0_1px_rgba(255,255,255,0.4)]`}>
                            {(() => {
                                const myIdx = gameState.players.findIndex(p => p.id === playerId);
                                const playerIConfigured = myIdx !== -1 ? gameState.players[(myIdx + 1) % gameState.players.length] : null;
                                const visibleTargetId = playerIConfigured?.id;

                                return gameState.board.map((row, r) =>
                                    row.map((cellValue, c) => (
                                        <Cell
                                            key={`${r}-${c}`}
                                            r={r}
                                            c={c}
                                            value={cellValue}
                                            gameState={gameState}
                                            isSetupPhase={isSetupPhase}
                                            isMyTurn={isMyTurn}
                                            isGameOver={!!gameState.winner}
                                            myTempSelection={isSetupPhase ? (gameState.setupTempSelection && gameState.setupTempSelection[playerId]) : inGameSelection}
                                            visibleTargetId={visibleTargetId}
                                            onClick={handleCellClick}
                                        />
                                    ))
                                );
                            })()}
                        </div>
                    </div>

                    {/* 玩家操作与提示区 */}
                    <div className="w-full max-w-[550px] flex flex-col items-center justify-center shrink-0 pb-20 lg:pb-6 gap-4">
                        {!gameState.winner && (
                            <div className="w-full flex justify-center">
                                {isSetupPhase ? (
                                    <div className="text-sm font-bold text-neutral-500 bg-white/80 px-6 py-2.5 rounded-xl shadow-sm border border-neutral-200/50 backdrop-blur-md">
                                        {(() => {
                                            const myIdx = gameState.players.findIndex(p => p.id === playerId);
                                            const targetPlayer = myIdx !== -1 ? gameState.players[(myIdx + 1) % gameState.players.length] : null;
                                            const targetName = targetPlayer ? targetPlayer.name : '未知玩家';
                                            const myConfig = (gameState.playerConfigCount && gameState.playerConfigCount[playerId]) ?? 0;
                                            if (myConfig === 0) return (
                                                <span>
                                                    👉 请点击字母格预选 <span style={{ color: targetPlayer?.color }} className="px-1 text-base">{targetName}</span> 的<span className="font-black"> 藏宝点</span>
                                                </span>
                                            );
                                            if (myConfig === 1) return (
                                                <span>
                                                    👉 请点击字母格预选 <span style={{ color: targetPlayer?.color }} className="px-1 text-base">{targetName}</span> 的<span className="font-black"> 出发点</span>
                                                </span>
                                            );
                                            return "等待其他玩家完成配置...";
                                        })()}
                                    </div>
                                ) : isMyTurn ? (
                                    <div className="text-sm font-bold text-neutral-700 bg-white/80 px-6 py-2.5 rounded-xl shadow-sm border border-neutral-200/50 backdrop-blur-md animate-pulse">
                                        👉 {currentPlayer?.name}，请选择{gameState.phase === 'PLACE_X' ? '要放置障碍的格子' : '要移动的格子'}
                                    </div>
                                ) : (
                                    <div className="text-sm font-bold text-neutral-400 bg-white/50 px-6 py-2.5 rounded-xl border border-neutral-100">
                                        ⏳ 等待 {currentPlayer?.name} 行动...
                                    </div>
                                )}
                            </div>
                        )}
                        {/* 确认按钮 */}
                        {isMyTurn && inGameSelection && !isSetupPhase && !gameState.winner && (
                            <button
                                onClick={handleConfirmInGameAction}
                                className="px-6 py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-black text-md rounded-xl shadow-[0_8px_24px_rgba(16,185,129,0.4)] transition-all flex items-center gap-2 animate-bounce cursor-pointer border-[2px] border-emerald-400 active:scale-95"
                            >
                                确认{gameState.phase === 'PLACE_X' ? '放置障碍' : '移动至此'}
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* COLUMN 3: RIGHT SIDEBAR (HUB) */}
            <div className="hidden lg:flex flex-col h-full overflow-hidden min-h-0 bg-white/50 backdrop-blur-md border-l border-[#e3d7c1]/50 z-10 shadow-[-4px_0_24px_rgba(0,0,0,0.03)]">
                <div className="h-20 flex items-center justify-between px-6 shrink-0 border-b border-[#e3d7c1]/50 bg-white/30 gap-2">
                    <span className="font-bold text-lg text-neutral-800 tracking-wide">
                        {activeRightTab === 'chat' ? '通讯频道' : '游戏规则'}
                    </span>
                    <div className="flex bg-neutral-200/50 p-1 rounded-xl border border-neutral-200/50">
                        <button
                            onClick={() => setActiveRightTab('chat')}
                            className={cn("p-2 rounded-lg transition-all", activeRightTab === 'chat' ? "bg-white shadow-sm text-blue-600" : "text-neutral-500 hover:text-neutral-700")}
                            title="通讯频道"
                        >
                            <MessageSquare size={18} />
                        </button>
                        <button
                            onClick={() => setActiveRightTab('rules')}
                            className={cn("p-2 rounded-lg transition-all", activeRightTab === 'rules' ? "bg-white shadow-sm text-[#a89574]" : "text-neutral-500 hover:text-neutral-700")}
                            title="游戏规则"
                        >
                            <ScrollText size={18} />
                        </button>
                    </div>
                </div>
                <div className="flex-1 overflow-hidden flex flex-col relative w-full h-full">
                    {activeRightTab === 'chat' ? renderChat() : renderRules()}
                </div>
            </div>

            {/* MOBILE FAB & MODAL */}
            <button
                className={cn("lg:hidden fixed bottom-6 right-6 w-14 h-14 bg-blue-600 border-[3px] border-white text-white rounded-full flex items-center justify-center shadow-[0_8px_24px_rgba(37,99,235,0.4)] z-40  hover:bg-blue-700 active:scale-95 transition-transform", !mobileModalOpen && "animate-bounce")}
                onClick={() => setMobileModalOpen(true)}
            >
                <div className="relative">
                    <MessageSquare size={24} />
                    <div className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 border-2 border-blue-600 rounded-full"></div>
                </div>
            </button>

            {mobileModalOpen && (
                <div className="lg:hidden fixed inset-0 z-50 flex flex-col bg-neutral-100/95 backdrop-blur-xl transition-all animate-in fade-in zoom-in-95 duration-200">
                    <div className="h-16 flex items-center justify-between px-4 border-b border-neutral-200 shrink-0 bg-white shadow-sm">
                        <div className="flex gap-2 bg-neutral-100 p-1 rounded-xl border border-neutral-200">
                            <button onClick={() => setActiveRightTab('chat')} className={cn("px-4 py-1.5 rounded-lg font-bold text-sm flex gap-1.5 items-center transition-colors", activeRightTab === 'chat' ? "bg-white text-blue-600 shadow-sm border border-neutral-200/50" : "text-neutral-500")}><MessageSquare size={14} />通讯</button>
                            <button onClick={() => setActiveRightTab('rules')} className={cn("px-4 py-1.5 rounded-lg font-bold text-sm flex gap-1.5 items-center transition-colors", activeRightTab === 'rules' ? "bg-white text-[#a89574] shadow-sm border border-[#e3d7c1]/50" : "text-neutral-500")}><ScrollText size={14} />规则</button>
                        </div>
                        <button onClick={() => setMobileModalOpen(false)} className="p-2 bg-neutral-100 text-neutral-600 hover:text-neutral-900 rounded-full active:scale-95 transition-transform"><X size={20} /></button>
                    </div>
                    <div className="flex-1 overflow-hidden flex flex-col relative w-full h-full bg-neutral-50">
                        {activeRightTab === 'chat' ? renderChat() : renderRules()}
                    </div>
                </div>
            )}
        </div>
    );
}
