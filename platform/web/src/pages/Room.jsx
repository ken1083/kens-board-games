/**
 * Room.jsx - 房间大厅：座位 / 观战制
 * 
 * 设计要点：
 * 1. 玩家加入房间时 默认是观战 (seated: false)
 * 2. 点击空座位即可入座；已入座的玩家会出现在顶部的头像圈中
 * 3. 观战中的自己 (未入座) 显示在头像圈下方的提示卡片中，可改名 / 入座
 * 4. 房主在所有座位都坐满后可开始游戏
 * 5. 主题切换 (亮 / 暗) 支持
 */

import { useState, useEffect, useMemo } from 'react';
import { socket } from '../core/services/socket';
import { cn } from '../lib/utils';
import {
    Crown, Settings, Play, Pencil, Home, LogOut, ArrowLeft, Info, Copy, Check,
    UserPlus, Eye, X
} from 'lucide-react';
import { useParams, useNavigate } from 'react-router-dom';
import { getEnabledGames } from '@shared/game-registry';
import { useDialog } from '../core/contexts/DialogContext';
import { useIdentity } from '@hooks/useIdentity';
import { useRoom } from '../core/contexts/RoomContext';
import ThemeToggle from '../components/ThemeToggle';

// 座位颜色 (每座一种颜色)
const SEAT_COLORS = [
    'bg-blue-500',     // 0
    'bg-orange-500',   // 1
    'bg-emerald-500',  // 2
    'bg-pink-500',     // 3
    'bg-purple-500',   // 4
    'bg-cyan-500',     // 5
];

export default function Room() {
    const { gameId, roomId } = useParams();
    const navigate = useNavigate();
    const { removeActiveRoom, updateActiveRoom } = useRoom();
    const gameDef = getEnabledGames().find(g => g.id === gameId);
    const { showToast } = useDialog();
    const myPlayerId = useIdentity();

    // ═══════════════════════════════════════════════════════════════════════════
    // 状态
    // ═══════════════════════════════════════════════════════════════════════════

    const [room, setRoom] = useState(null);
    const [isRenaming, setIsRenaming] = useState(false);
    const [newName, setNewName] = useState('');
    const [renameError, setRenameError] = useState('');
    const [copied, setCopied] = useState(false);

    // ═══════════════════════════════════════════════════════════════════════════
    // Socket 事件订阅
    // ═══════════════════════════════════════════════════════════════════════════

    useEffect(() => {
        const normalizedRoomId = roomId?.trim().toUpperCase();
        if (!normalizedRoomId) return;

        if (!socket.connected) socket.connect();
        socket.emit('REJOIN_ROOM', { roomId: normalizedRoomId, gameId });

        const handleRoomUpdated = (updatedRoom) => {
            if (updatedRoom.id === normalizedRoomId) {
                setRoom(updatedRoom);
                updateActiveRoom(updatedRoom);
            }
        };
        const handleActiveRooms = (rooms) => {
            const currentRoom = rooms.find(r => r.id === normalizedRoomId);
            if (currentRoom) {
                setRoom(currentRoom);
                updateActiveRoom(currentRoom);
            }
        };
        const handleGameStarted = (data) => {
            const targetRoomId = data.room?.id || data.roomId || data.id;
            if (targetRoomId === normalizedRoomId) {
                navigate(`/${gameId}/${normalizedRoomId}/play`, { state: { gameState: data.gameState, room: data.room || room } });
            }
        };
        const handleRejoinFailed = () => {
            showToast("房间不存在或您不在该房间中", "error");
            navigate(`/${gameId}`);
        };

        socket.on('ROOM_UPDATED', handleRoomUpdated);
        socket.on('ACTIVE_ROOMS_INFO', handleActiveRooms);
        socket.on('GAME_STARTED', handleGameStarted);
        socket.on('REJOIN_FAILED', handleRejoinFailed);

        return () => {
            socket.off('ROOM_UPDATED', handleRoomUpdated);
            socket.off('ACTIVE_ROOMS_INFO', handleActiveRooms);
            socket.off('GAME_STARTED', handleGameStarted);
            socket.off('REJOIN_FAILED', handleRejoinFailed);
        };
    }, [roomId, gameId, navigate, showToast, updateActiveRoom]);

    // ═══════════════════════════════════════════════════════════════════════════
    // 状态派生
    // ═══════════════════════════════════════════════════════════════════════════

    const isMeHost = room?.hostId === myPlayerId;
    const maxSeats = room?.settings?.maxPlayers || 2;

    const myPlayer = useMemo(
        () => room?.players?.find(p => p.playerId === myPlayerId),
        [room, myPlayerId]
    );
    const isSeated = !!myPlayer?.seated;
    const myName = myPlayer?.name || '';

    // 构建 N 个座位 (index 0..maxSeats-1)，每个要么有玩家要么是空座
    const seats = useMemo(() => {
        if (!room) return [];
        const arr = Array.from({ length: maxSeats }, () => null);
        for (const p of room.players) {
            if (p.seated && typeof p.seatIndex === 'number' && p.seatIndex >= 0 && p.seatIndex < maxSeats) {
                arr[p.seatIndex] = p;
            }
        }
        return arr;
    }, [room, maxSeats]);

    // 观战玩家 (未入座)
    const spectators = useMemo(
        () => (room?.players || []).filter(p => !p.seated),
        [room]
    );

    const seatedCount = seats.filter(s => s !== null).length;
    const canStart = isMeHost && seatedCount === maxSeats;

    // ═══════════════════════════════════════════════════════════════════════════
    // 操作
    // ═══════════════════════════════════════════════════════════════════════════

    const handleStartGame = () => {
        socket.emit('START_GAME', {}, (res) => {
            if (!res?.success) showToast(res?.error || "无法开始游戏", "error");
        });
    };

    const handleTakeSeat = (seatIndex) => {
        if (isSeated) return;
        if (room?.status !== 'lobby') return;
        socket.emit('TAKE_SEAT', { seatIndex }, (res) => {
            if (!res?.success) showToast(res?.error || "入座失败", "error");
        });
    };

    const handleLeaveSeat = () => {
        if (!isSeated) return;
        socket.emit('LEAVE_SEAT', {}, (res) => {
            if (!res?.success) showToast(res?.error || "离座失败", "error");
        });
    };

    const handleRename = () => {
        if (!newName.trim()) {
            setRenameError('❌ 昵称不能为空');
            return;
        }
        setRenameError('');
        socket.emit('RENAME', newName.trim());
        setIsRenaming(false);
        setNewName('');
    };

    const changeSetting = (key, value) => {
        if (isMeHost) socket.emit('CHANGE_SETTINGS', { [key]: value });
    };

    const handleLeaveToLobby = () => navigate('/');

    const handleHardLeaveRoom = () => {
        socket.emit('LEAVE_ROOM');
        removeActiveRoom(roomId);
        navigate(`/${gameId}`);
    };

    const handleCopyRoomCode = async () => {
        if (!room?.id) return;
        try {
            await navigator.clipboard.writeText(room.id);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch (e) {
            showToast('复制失败，请手动复制', 'error');
        }
    };

    // ═══════════════════════════════════════════════════════════════════════════
    // 渲染：加载中
    // ═══════════════════════════════════════════════════════════════════════════

    if (!room) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-neutral-100 dark:bg-neutral-950">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 dark:border-blue-400 mx-auto mb-4"></div>
                    <p className="text-neutral-600 dark:text-neutral-400 font-medium">正在进入房间...</p>
                </div>
            </div>
        );
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // 渲染：主界面
    // ═══════════════════════════════════════════════════════════════════════════

    return (
        <div className="min-h-screen bg-neutral-100 dark:bg-neutral-950 font-sans transition-colors">
            <div className="max-w-xl mx-auto px-5 pb-12">
                {/* 顶部栏 */}
                <div className="py-4 flex items-center justify-between gap-3">
                    <button
                        onClick={handleLeaveToLobby}
                        className="flex items-center gap-1.5 text-sm font-medium text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
                    >
                        <ArrowLeft size={15} /> 返回
                    </button>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleCopyRoomCode}
                            title="复制房间号"
                            className="flex items-center gap-1.5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 px-3 py-1.5 rounded-xl shadow-sm hover:shadow-md transition-shadow"
                        >
                            <span className="text-[10px] font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-widest">ROOM</span>
                            <span className="text-base font-black text-blue-600 dark:text-blue-400 tracking-widest">{room.id}</span>
                            <span className="text-neutral-400 dark:text-neutral-500 ml-0.5">
                                {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                            </span>
                        </button>
                        <ThemeToggle />
                    </div>
                </div>

                {/* 游戏头部 */}
                <div className="text-center pt-3 pb-7">
                    <span className="text-5xl">{gameDef?.icon || '🎮'}</span>
                    <h1 className="text-2xl font-bold mt-2 text-neutral-900 dark:text-neutral-50">{gameDef?.name_ch || '等待大厅'}</h1>
                    <p className="text-sm text-neutral-500 dark:text-neutral-400 font-medium">{gameDef?.name_en || 'Waiting Room'}</p>
                </div>

                {/* 头像圈 (座位) */}
                <div className="flex justify-center gap-5 flex-wrap mb-4">
                    {seats.map((seat, i) => {
                        if (!seat) {
                            const disabled = isSeated || room.status !== 'lobby';
                            return (
                                <button
                                    key={`seat-${i}`}
                                    onClick={() => handleTakeSeat(i)}
                                    disabled={disabled}
                                    className={cn(
                                        "flex flex-col items-center gap-1.5 transition-all p-0 bg-transparent border-0",
                                        disabled ? "opacity-40 cursor-not-allowed" : "cursor-pointer hover:scale-105 active:scale-95"
                                    )}
                                    title={disabled ? '' : '点击入座'}
                                >
                                    <div className="w-14 h-14 rounded-full border-2 border-dashed border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 flex items-center justify-center text-neutral-400 dark:text-neutral-600">
                                        <UserPlus size={20} />
                                    </div>
                                    <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-500">空位</div>
                                    <div className="h-[18px]"></div>
                                </button>
                            );
                        }
                        const isMe = seat.playerId === myPlayerId;
                        const colorClass = SEAT_COLORS[i % SEAT_COLORS.length];
                        return (
                            <div key={seat.playerId} className="flex flex-col items-center gap-1.5">
                                <div className={cn(
                                    "w-14 h-14 rounded-full flex items-center justify-center text-xl font-bold text-white shadow-md transition-all",
                                    colorClass,
                                    seat.isHost && "ring-2 ring-amber-400 ring-offset-2 ring-offset-neutral-100 dark:ring-offset-neutral-950",
                                    isMe && "ring-2 ring-offset-2 ring-offset-neutral-100 dark:ring-offset-neutral-950 ring-blue-500 dark:ring-blue-400",
                                    !seat.online && "opacity-60 grayscale"
                                )}>
                                    {seat.name?.[0]?.toUpperCase() || '?'}
                                </div>
                                <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 max-w-[80px] truncate">{seat.name}</div>
                                <div className="flex gap-1 min-h-[18px]">
                                    {seat.isHost && (
                                        <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 flex items-center gap-0.5">
                                            <Crown size={9} /> HOST
                                        </span>
                                    )}
                                    {isMe && (
                                        <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">YOU</span>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* 观战中（未入座）的我：改名 + 入座提示 */}
                {!isSeated && room.status === 'lobby' && (
                    <div className="bg-white dark:bg-neutral-900 rounded-2xl p-4 border-2 border-blue-100 dark:border-blue-950 mb-4 text-center">
                        <div className="flex items-center justify-center gap-1.5 mb-3 text-blue-700 dark:text-blue-400">
                            <Eye size={14} />
                            <span className="text-xs font-semibold">你正在观战中 — 点击上方空位入座</span>
                        </div>

                        {/* 名称编辑 */}
                        {isRenaming ? (
                            <div className="space-y-2">
                                <div className="flex items-center justify-center gap-2 flex-wrap">
                                    <input
                                        type="text"
                                        autoFocus
                                        maxLength={15}
                                        value={newName}
                                        onChange={e => {
                                            setNewName(e.target.value);
                                            if (e.target.value.trim()) setRenameError('');
                                        }}
                                        onKeyDown={e => e.key === 'Enter' && handleRename()}
                                        placeholder={myName}
                                        className={cn(
                                            "px-3 py-2 rounded-lg text-sm font-semibold text-center w-36",
                                            "bg-neutral-50 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100",
                                            "border focus:outline-none focus:ring-2",
                                            renameError
                                                ? "border-red-400 focus:ring-red-500/30"
                                                : "border-neutral-200 dark:border-neutral-700 focus:ring-blue-500/30"
                                        )}
                                    />
                                    <button
                                        onClick={handleRename}
                                        className="bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white px-3 py-2 rounded-lg text-sm font-bold transition-colors"
                                    >
                                        保存
                                    </button>
                                    <button
                                        onClick={() => { setIsRenaming(false); setNewName(''); setRenameError(''); }}
                                        className="bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-600 dark:text-neutral-300 px-3 py-2 rounded-lg text-sm font-semibold transition-colors"
                                    >
                                        取消
                                    </button>
                                </div>
                                {renameError && (
                                    <p className="text-xs text-red-500 font-semibold">{renameError}</p>
                                )}
                            </div>
                        ) : (
                            <div className="flex items-center justify-center gap-2">
                                <span className="text-base font-bold text-neutral-900 dark:text-neutral-100">{myName}</span>
                                <button
                                    onClick={() => { setIsRenaming(true); setNewName(''); setRenameError(''); }}
                                    className="p-1.5 text-neutral-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-md transition-colors"
                                    title="修改昵称"
                                >
                                    <Pencil size={15} />
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {/* 已入座：离座按钮 */}
                {isSeated && room.status === 'lobby' && (
                    <div className="text-center mb-4">
                        <button
                            onClick={handleLeaveSeat}
                            className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 px-3 py-1 transition-colors"
                        >
                            离开座位 (回到观战)
                        </button>
                    </div>
                )}

                {/* 观战玩家列表 (其他观战的人) */}
                {spectators.length > 0 && spectators.some(p => p.playerId !== myPlayerId) && (
                    <div className="bg-white/60 dark:bg-neutral-900/60 rounded-xl p-3 border border-neutral-200 dark:border-neutral-800 mb-4">
                        <div className="text-[10px] font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                            <Eye size={11} /> 观战中 ({spectators.length})
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {spectators.map(p => (
                                <span
                                    key={p.playerId}
                                    className={cn(
                                        "text-xs font-semibold px-2.5 py-1 rounded-md",
                                        "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400",
                                        !p.online && "opacity-50"
                                    )}
                                >
                                    {p.name}{p.playerId === myPlayerId && ' (你)'}
                                </span>
                            ))}
                        </div>
                    </div>
                )}

                {/* 状态卡片：人数 + 模式 */}
                <div className="grid grid-cols-2 gap-3 mb-4">
                    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4">
                        <div className="text-[10px] font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-widest mb-1">座位</div>
                        <div className="flex items-baseline gap-1">
                            <span className="text-xl font-extrabold text-neutral-900 dark:text-neutral-100">{seatedCount}</span>
                            <span className="text-sm text-neutral-400 dark:text-neutral-500">/ {maxSeats}</span>
                        </div>
                        {isMeHost && room.status === 'lobby' && (
                            <select
                                value={maxSeats}
                                onChange={(e) => changeSetting('maxPlayers', parseInt(e.target.value))}
                                className="mt-2 w-full bg-neutral-50 dark:bg-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-300 px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                            >
                                {(() => {
                                    const min = gameDef?.gamePlay?.minPlayers || 2;
                                    const max = gameDef?.gamePlay?.maxPlayers || 2;
                                    const opts = [];
                                    for (let i = min; i <= max; i++) opts.push(<option key={i} value={i}>{i} 人</option>);
                                    return opts;
                                })()}
                            </select>
                        )}
                    </div>
                    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4">
                        <div className="text-[10px] font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-widest mb-1">模式</div>
                        {isMeHost && room.status === 'lobby' ? (
                            <select
                                value={room.settings?.mode || 'CLASSIC'}
                                onChange={(e) => changeSetting('mode', e.target.value)}
                                className="w-full bg-transparent text-base font-extrabold text-neutral-900 dark:text-neutral-100 -ml-0.5 appearance-none focus:outline-none cursor-pointer"
                            >
                                <option value="CLASSIC">Classic</option>
                                {gameDef?.id === 'battle_line' && <option value="TACTICS">Tactics</option>}
                            </select>
                        ) : (
                            <div className="text-base font-extrabold text-neutral-900 dark:text-neutral-100">
                                {room.settings?.mode === 'TACTICS' ? 'Tactics' : 'Classic'}
                            </div>
                        )}
                    </div>
                </div>

                {/* 开始游戏 / 重连游戏 */}
                {room.status === 'playing' ? (
                    isSeated ? (
                        <button
                            onClick={() => navigate(`/${gameId}/${roomId}/play`, { state: { gameState: room.gameState, room } })}
                            className="w-full py-3.5 rounded-2xl font-black text-base flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white shadow-lg shadow-blue-500/30 animate-pulse"
                        >
                            <Play size={18} className="fill-white" /> 回到游戏
                        </button>
                    ) : (
                        <div className="w-full py-3.5 rounded-2xl font-semibold text-sm text-center bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 flex items-center justify-center gap-2">
                            <Eye size={14} /> 游戏进行中 — 你在观战
                        </div>
                    )
                ) : (
                    <>
                        <button
                            onClick={handleStartGame}
                            disabled={!canStart}
                            className={cn(
                                "w-full py-3.5 rounded-2xl font-black text-base flex items-center justify-center gap-2 transition-all",
                                canStart
                                    ? "bg-emerald-500 hover:bg-emerald-600 text-white shadow-lg shadow-emerald-500/30"
                                    : "bg-neutral-200 text-neutral-400 dark:bg-neutral-800 dark:text-neutral-600 cursor-not-allowed"
                            )}
                        >
                            <Play size={18} className={canStart ? "fill-white" : ""} />
                            START GAME
                        </button>
                        {!isMeHost && (
                            <p className="text-center text-xs font-semibold text-neutral-400 dark:text-neutral-500 mt-2">
                                {isSeated ? '等待房主开始游戏...' : '入座后等待房主开始游戏'}
                            </p>
                        )}
                        {isMeHost && seatedCount !== maxSeats && (
                            <p className="text-center text-xs font-semibold text-amber-600 dark:text-amber-400 mt-2">
                                需要 {maxSeats} 人就座 (当前 {seatedCount} 人)
                            </p>
                        )}
                    </>
                )}

                {/* 底部操作：离开 / 回大厅 */}
                <div className="flex gap-2 mt-4">
                    <button
                        onClick={handleHardLeaveRoom}
                        className="flex-1 py-3 rounded-xl border border-red-200 dark:border-red-950 bg-white dark:bg-neutral-900 text-red-500 dark:text-red-400 text-sm font-bold flex items-center justify-center gap-1.5 hover:border-red-400 dark:hover:border-red-800 transition-colors"
                    >
                        <LogOut size={14} /> 离开房间
                    </button>
                    <button
                        onClick={handleLeaveToLobby}
                        className="flex-1 py-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 text-sm font-bold flex items-center justify-center gap-1.5 hover:border-neutral-400 dark:hover:border-neutral-700 transition-colors"
                    >
                        <Home size={14} /> 回到大厅
                    </button>
                </div>
            </div>
        </div>
    );
}
