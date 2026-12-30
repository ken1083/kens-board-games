/**
 * Room.jsx - 房间大厅：座位 / 观战制
 * 
 * 设计要点：
 * 1. 玩家加入房间时 默认是观战 (seated: false)
 * 2. 点击空座位即可入座；已入座的玩家也可点击其他空座位换座
 * 3. 观战中的自己 (未入座) 显示在头像圈下方的提示卡片中，可改名 / 入座
 * 4. 房主在所有座位都坐满后可开始游戏
 * 5. 共享语言 / 外观设置
 * 6. 顶部栏：[离开] [大厅]  ·  [ROOM CODE] [Settings]
 */

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useSocketConnected } from '@hooks/useSocketConnected';
import { copyText } from '../lib/copyText';
import { saveNickname } from '../lib/nickname.js';
import { useCopy } from '../i18n/useCopy.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import {
    socket,
    setLastRoomContext,
    clearLastRoomContext,
    SOCKET_ACK_TIMEOUT_MS,
} from '../core/services/socket';
import { CLIENT_EVENTS, SERVER_EVENTS } from '@shared/events';
import { cn } from '../lib/utils';
import {
    Crown, Play, Pencil, Home, LogOut, ArrowLeft, Copy, Check,
    UserPlus, Eye, Settings2, HelpCircle, WifiOff
} from 'lucide-react';
import { useParams, useNavigate } from 'react-router';
import { getEnabledGames } from '@shared/game-registry';
import { PLAYER_COLORS } from '@shared/constants';
import { isValidRoomId } from '@shared/validators';
import { useDialog } from '../core/contexts/DialogContext';
import { useIdentity } from '@hooks/useIdentity';
import { useRoom } from '../core/contexts/RoomContext';
import SettingsButton from '../components/SettingsButton.jsx';
import { VariantDescription } from '../components/game/VariantDescription.jsx';
import { useLocale } from '../core/contexts/LocaleContext.jsx';
import { formatRoomNames, localizeRoomVariant, renderRoomMessage, roomRequestFailure } from '../i18n/roomCopy.js';
import './Room.css';

export default function Room() {
    const t = useCopy();
    const { locale } = useLocale();
    const roomMessage = message => renderRoomMessage(message, t, locale);
    const { gameId, roomId } = useParams();
    const navigate = useNavigate();
    const { removeActiveRoom, updateActiveRoom } = useRoom();
    const gameDef = getEnabledGames().find(g => g.id === gameId);
    useDocumentTitle(gameDef && t(`games:${gameId}.name`), roomId && t('menu:savedRooms.code', { roomCode: roomId.trim().toUpperCase() }));
    const { showToast } = useDialog();
    const myPlayerId = useIdentity();
    const isConnected = useSocketConnected();

    // ═══════════════════════════════════════════════════════════════════════════
    // 状态
    // ═══════════════════════════════════════════════════════════════════════════

    const [room, setRoom] = useState(null);
    const [isRenaming, setIsRenaming] = useState(false);
    const [newName, setNewName] = useState('');
    const [renameError, setRenameError] = useState('');
    const [copied, setCopied] = useState(false);
    const [rejoinError, setRejoinError] = useState('');
    const [confirmation, setConfirmation] = useState(null);
    const [seatNotice, setSeatNotice] = useState(null);
    const [isRejoining, setIsRejoining] = useState(false);
    const confirmationRef = useRef(null);
    useEffect(() => {
        const dialog = confirmationRef.current;
        if (!dialog) return;
        if (confirmation) dialog.showModal();
        else dialog.close();
    }, [confirmation]);

    // handleGameStarted 的兜底需要"当前"room，但把 room 放进 effect 依赖
    // 会导致每次 ROOM_UPDATED 都重新订阅所有监听器。用 ref 镜像最新值，
    // 监听器只注册一次。
    const roomRef = useRef(null);
    const rejoinAttempt = useRef(0);
    useEffect(() => { roomRef.current = room; }, [room]);

    const requestRejoin = useCallback(function rejoin() {
        const normalizedRoomId = roomId?.trim().toUpperCase();
        if (!normalizedRoomId) return;

        const attempt = ++rejoinAttempt.current;
        if (roomRef.current) {
            setIsRejoining(true);
            setConfirmation(null);
        }
        setRejoinError('');
        socket.timeout(SOCKET_ACK_TIMEOUT_MS).emit(
            CLIENT_EVENTS.REJOIN_ROOM,
            { roomId: normalizedRoomId, gameId },
            (timeoutError, response) => {
                if (attempt !== rejoinAttempt.current) return;
                setIsRejoining(false);
                if (timeoutError) {
                    setRejoinError({ key: 'menu:request.timeout' });
                } else if (response?.success) {
                    setLastRoomContext({ roomId: normalizedRoomId, gameId }, rejoin);
                } else {
                    setRejoinError(roomRequestFailure(response, 'room:recovery.unavailable'));
                }
            },
        );
    }, [roomId, gameId]);

    // ═══════════════════════════════════════════════════════════════════════════
    // Socket 事件订阅
    // ═══════════════════════════════════════════════════════════════════════════

    useEffect(() => {
        const normalizedRoomId = roomId?.trim().toUpperCase();
        if (!normalizedRoomId) return;

        const applyRoomSnapshot = (updatedRoom) => {
            const previous = roomRef.current;
            const me = updatedRoom.players.find(p => p.playerId === myPlayerId);
            const previousMe = previous?.players.find(p => p.playerId === myPlayerId);
            const capacity = updatedRoom.settings?.maxPlayers;
            const reduced = previous?.id === updatedRoom.id && previous.status === 'lobby'
                && updatedRoom.status === 'lobby' && capacity < previous.settings?.maxPlayers;
            if (reduced && previousMe?.seated && me && !me.seated) {
                setSeatNotice({ capacity, ownSeat: true, message: { key: 'room:seats.capacityReducedOwn', params: { count: capacity } } });
            } else if (reduced && previous.hostId === myPlayerId) {
                const affected = previous.players.filter(p => p.seated && p.seatIndex >= capacity
                    && updatedRoom.players.some(next => next.playerId === p.playerId && !next.seated));
                setSeatNotice(affected.length ? { capacity, message: { key: 'room:seats.capacityReducedHost', params: { count: capacity, names: affected.map(p => p.name) } } } : null);
            } else {
                setSeatNotice(current => (current?.ownSeat && me?.seated) || current?.capacity !== capacity
                    || updatedRoom.status !== 'lobby' || previous?.id !== updatedRoom.id ? null : current);
            }
            if (previous && (previous.id !== updatedRoom.id || previous.gameType !== updatedRoom.gameType)) setConfirmation(null);
            roomRef.current = updatedRoom;
            setRoom(updatedRoom);
            updateActiveRoom(updatedRoom);
        };
        const handleRoomUpdated = (updatedRoom) => {
            if (updatedRoom.id === normalizedRoomId) {
                applyRoomSnapshot(updatedRoom);
            }
        };
        const handleActiveRooms = (rooms) => {
            const currentRoom = rooms.find(r => r.id === normalizedRoomId);
            if (currentRoom) {
                applyRoomSnapshot(currentRoom);
            }
        };
        const handleGameStarted = (data) => {
            const targetRoomId = data.room?.id || data.roomId || data.id;
            if (targetRoomId === normalizedRoomId) {
                navigate(`/${gameId}/${normalizedRoomId}/play`, { state: { gameState: data.gameState, room: data.room || roomRef.current } });
            }
        };
        const handleRejoinFailed = () => {
            // replace: Back must not return to the refused link.
            if (isValidRoomId(normalizedRoomId)) {
                showToast({ key: 'menu:room.codePrefilled', params: { roomCode: normalizedRoomId } }, 'info');
                navigate(`/${gameId}`, { replace: true, state: { roomCode: normalizedRoomId } });
            } else {
                showToast({ key: 'room:feedback.roomOrMemberMissing' }, 'error');
                navigate(`/${gameId}`, { replace: true });
            }
        };

        socket.on(SERVER_EVENTS.ROOM_UPDATED, handleRoomUpdated);
        socket.on(SERVER_EVENTS.ACTIVE_ROOMS_INFO, handleActiveRooms);
        socket.on(SERVER_EVENTS.GAME_STARTED, handleGameStarted);
        socket.on(SERVER_EVENTS.REJOIN_FAILED, handleRejoinFailed);

        requestRejoin();

        return () => {
            rejoinAttempt.current += 1;
            socket.off(SERVER_EVENTS.ROOM_UPDATED, handleRoomUpdated);
            socket.off(SERVER_EVENTS.ACTIVE_ROOMS_INFO, handleActiveRooms);
            socket.off(SERVER_EVENTS.GAME_STARTED, handleGameStarted);
            socket.off(SERVER_EVENTS.REJOIN_FAILED, handleRejoinFailed);
            clearLastRoomContext();
        };
    }, [roomId, gameId, myPlayerId, navigate, showToast, updateActiveRoom, requestRejoin]);

    // ═══════════════════════════════════════════════════════════════════════════
    // 状态派生
    // ═══════════════════════════════════════════════════════════════════════════

    const isMeHost = room?.hostId === myPlayerId;
    const canEditSettings = isMeHost && room?.status === 'lobby';
    const maxSeats = room?.settings?.maxPlayers || 2;

    const myPlayer = useMemo(
        () => room?.players?.find(p => p.playerId === myPlayerId),
        [room, myPlayerId]
    );
    const isSeated = !!myPlayer?.seated;
    const myName = myPlayer?.name || '';
    const mySeatIndex = myPlayer?.seatIndex;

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
    const offlineSeats = seats.filter(s => s && !s.online);
    const canStart = isMeHost && seatedCount === maxSeats;

    // ═══════════════════════════════════════════════════════════════════════════
    // 操作
    // ═══════════════════════════════════════════════════════════════════════════

    const startGame = () => {
        socket.emit(CLIENT_EVENTS.START_GAME, {}, (res) => {
            if (!res?.success) showToast(roomRequestFailure(res, 'room:actions.startFailed'), "error");
        });
    };
    const handleStartGame = () => {
        if (!canStart || room.status !== 'lobby') return;
        if (offlineSeats.length) {
            setConfirmation({ kind: 'start', roomId: room.id, gameId, players: seats.map(p => p.playerId).sort().join(','),
                offline: offlineSeats.map(p => p.playerId).sort().join(','),
                names: offlineSeats.map(p => p.name) });
        } else startGame();
    };

    // 入座 / 换座：已入座的玩家点击其他空座位即可换座
    const handleTakeSeat = (seatIndex) => {
        if (room?.status !== 'lobby') return;
        if (isSeated && mySeatIndex === seatIndex) return; // 点的是自己的座位，no-op
        socket.emit(CLIENT_EVENTS.TAKE_SEAT, { seatIndex }, (res) => {
            if (!res?.success) showToast(roomRequestFailure(res, 'room:actions.takeSeatFailed'), "error");
        });
    };

    const handleLeaveSeat = () => {
        if (!isSeated) return;
        socket.emit(CLIENT_EVENTS.LEAVE_SEAT, {}, (res) => {
            if (!res?.success) showToast(roomRequestFailure(res, 'room:actions.leaveSeatFailed'), "error");
        });
    };

    // 改名：进入编辑时预填当前名字；提交空 / 未改动则不发送，直接关闭
    const handleStartRename = () => {
        setNewName(myName);
        setRenameError('');
        setIsRenaming(true);
    };

    const handleRename = () => {
        const trimmed = newName.trim();
        if (!trimmed) {
            setRenameError({ key: 'room:rename.empty' });
            return;
        }
        // 未改动 → 直接关闭，不发请求
        if (trimmed === myName) {
            setIsRenaming(false);
            setNewName('');
            setRenameError('');
            return;
        }
        setRenameError('');
        socket.emit(CLIENT_EVENTS.RENAME, trimmed);
        saveNickname(trimmed);
        setIsRenaming(false);
        setNewName('');
    };

    const handleCancelRename = () => {
        setIsRenaming(false);
        setNewName('');
        setRenameError('');
    };

    const changeSetting = (key, value) => {
        if (!canEditSettings) {
            showToast(isMeHost ? { key: 'room:configuration.lockedDuringGame' } : { key: 'room:configuration.hostOnlyError' }, 'error');
            return;
        }
        const affected = key === 'maxPlayers' ? room.players.filter(p => p.seated && p.seatIndex >= value) : [];
        if (affected.length && value < maxSeats) {
            setConfirmation({ kind: 'shrink', roomId: room.id, gameId, count: value, players: affected.map(p => p.playerId).sort().join(','),
                names: affected.map(p => p.name) });
        } else socket.emit(CLIENT_EVENTS.CHANGE_SETTINGS, { [key]: value });
    };

    const handleConfirm = () => {
        if (!confirmation) return;
        setConfirmation(null);
        const latest = roomRef.current;
        if (!socket.connected || confirmation.gameId !== gameId || confirmation.roomId !== roomId?.trim().toUpperCase()
            || latest?.id !== confirmation.roomId || latest?.hostId !== myPlayerId || latest?.status !== 'lobby') {
            showToast({ key: 'room:confirmation.stateChanged' }, 'error');
            return;
        }
        if (confirmation.kind === 'shrink') {
            const affected = latest.players.filter(p => p.seated && p.seatIndex >= confirmation.count);
            if (confirmation.count >= latest.settings.maxPlayers
                || affected.map(p => p.playerId).sort().join(',') !== confirmation.players) {
                showToast({ key: 'room:confirmation.seatsChanged' }, 'error');
                return;
            }
            socket.emit(CLIENT_EVENTS.CHANGE_SETTINGS, { maxPlayers: confirmation.count });
        } else {
            const seated = latest.players.filter(p => p.seated);
            const offline = seated.filter(p => !p.online).map(p => p.playerId).sort().join(',');
            if (seated.length !== latest.settings.maxPlayers
                || seated.map(p => p.playerId).sort().join(',') !== confirmation.players
                || (offline && offline !== confirmation.offline)) {
                showToast({ key: 'room:confirmation.startStateChanged' }, 'error');
                return;
            }
            startGame();
        }
    };

    const handleLeaveToLobby = () => navigate('/');

    const handleHardLeaveRoom = () => {
        socket.emit(CLIENT_EVENTS.LEAVE_ROOM);
        removeActiveRoom(roomId?.trim().toUpperCase(), gameId);
        navigate(`/${gameId}`);
    };

    const handleCopyInvite = async () => {
        if (!room?.id) return;
        try {
            await copyText(`${window.location.origin}/${gameId}/${room.id}`);
            // The button only shows the code, so say that a link was copied.
            showToast({ key: 'room:inviteCopied' }, 'success');
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch {
            showToast({ key: 'common:copyFailed' }, 'error');
        }
    };

    // ═══════════════════════════════════════════════════════════════════════════
    // 渲染：加载中
    // ═══════════════════════════════════════════════════════════════════════════

    if (!room || isRejoining || rejoinError) {
        if (rejoinError) {
            return (
                <div className="min-h-screen flex items-center justify-center bg-neutral-100 dark:bg-neutral-950 px-5">
                    <div className="max-w-sm text-center space-y-4">
                        <p role="alert" className="text-red-600 dark:text-red-400 font-semibold">
                            {roomMessage(rejoinError)}
                        </p>
                        <div className="flex justify-center gap-3">
                            <button
                                type="button"
                                onClick={requestRejoin}
                                className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold"
                            >{t('room:recovery.retry')}</button>
                            <button
                                type="button"
                                onClick={() => navigate(`/${gameId}`)}
                                className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 font-bold"
                            >
                                {t('common:navigation.backToGameMenu')}
                            </button>
                        </div>
                    </div>
                </div>
            );
        }

        return (
            <>
                <div className="min-h-screen flex items-center justify-center bg-neutral-100 dark:bg-neutral-950">
                    <div className="text-center">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 dark:border-blue-400 mx-auto mb-4"></div>
                        <p className="text-neutral-600 dark:text-neutral-400 font-medium">{t('menu:request.entering')}</p>
                    </div>
                </div>
            </>
        );
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // 渲染：主界面
    // ═══════════════════════════════════════════════════════════════════════════

    return (
        <>
            <div className="min-h-screen bg-neutral-100 dark:bg-neutral-950 font-sans transition-colors">
            <div className="max-w-xl mx-auto px-5 pb-12">
                {!isConnected && <div className="pt-3">
                    <div role="status" data-room-connection-status="" className="flex min-h-11 items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                        <WifiOff size={16} className="shrink-0" aria-hidden="true" />
                        <span>{t('room:connection.reconnecting')}</span>
                    </div>
                </div>}
                {/* 顶部栏：[← 返回]   [离开] [大厅] [ROOM CODE] [Theme] */}
                <div className="room-nav py-4 flex items-center justify-between">
                    <button
                        onClick={() => navigate(`/${gameId}`)}
                        title={t('common:navigation.backToGameMenu')}
                        aria-label={t('common:navigation.backToGameMenu')}
                        className="flex items-center gap-1.5 text-sm font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
                    >
                        <ArrowLeft size={15} aria-hidden="true" /><span className="room-back-label">{t('common:back')}</span>
                    </button>
                    <div className="room-nav-actions flex items-center">
                        <button
                            onClick={handleHardLeaveRoom}
                            title={t('room:leave')}
                            aria-label={t('room:leave')}
                            className="h-9 flex items-center gap-1.5 px-3 rounded-xl border border-red-200 dark:border-red-950/60 bg-white dark:bg-neutral-900 text-red-500 dark:text-red-400 text-xs font-bold hover:border-red-400 dark:hover:border-red-800 transition-colors"
                        >
                            <LogOut size={13} />
                            <span className="hidden min-[400px]:inline">{t('room:leaveShort')}</span>
                        </button>
                        <button
                            onClick={handleLeaveToLobby}
                            title={t('common:navigation.backToLobby')}
                            aria-label={t('common:navigation.backToLobby')}
                            className="h-9 flex items-center gap-1.5 px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 text-xs font-bold hover:border-neutral-400 dark:hover:border-neutral-700 transition-colors"
                        >
                            <Home size={13} />
                            <span className="hidden min-[400px]:inline">{t('common:navigation.lobbyShort')}</span>
                        </button>
                        <button
                            onClick={handleCopyInvite}
                            title={t('room:copyInvite', { roomCode: room.id })}
                            aria-label={t('room:copyInvite', { roomCode: room.id })}
                            className="room-nav-code h-9 flex items-center gap-1.5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 px-3 rounded-xl shadow-sm hover:shadow-md transition-shadow"
                        >
                            <span className="room-nav-code-text text-base font-bold text-blue-600 dark:text-blue-400 tracking-widest">{room.id}</span>
                            <span className="text-neutral-400 dark:text-neutral-500">
                                {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                            </span>
                        </button>
                        <SettingsButton className="min-h-11 min-w-11" />
                    </div>
                </div>

                {/* 游戏头部 */}
                <div className="text-center pt-3 pb-7">
                    <span className="text-5xl">{gameDef?.icon || '🎮'}</span>
                    <h1 className="text-2xl font-bold mt-2 text-neutral-900 dark:text-neutral-50">{gameDef ? t(`games:${gameId}.name`, { defaultValue: gameDef.name_ch ?? t('room:heading.waitingRoom') }) : t('room:heading.waitingRoom')}</h1>
                    {locale !== 'en' && gameDef?.name_en && <p className="text-sm text-neutral-600 dark:text-neutral-400 font-medium">{gameDef.name_en}</p>}
                </div>

                {/* 头像圈 (座位)：每个座位固定 72px 宽，标签和长名字不会改变头像间距 */}
                <div className="flex justify-center gap-x-1 gap-y-5 flex-wrap mb-4">
                    {seats.map((seat, i) => {
                        if (!seat) {
                            // 空座 — 任何人 (观战 or 已入座想换座) 都可在 lobby 状态下点击
                            const disabled = room.status !== 'lobby';
                            const hint = isSeated ? t('room:seats.switchHint') : t('room:seats.takeHint');
                            return (
                                <button
                                    key={`seat-${i}`}
                                    onClick={() => handleTakeSeat(i)}
                                    disabled={disabled}
                                    className={cn(
                                        "w-[72px] flex flex-col items-center gap-1.5 transition-all p-0 bg-transparent border-0",
                                        disabled ? "opacity-40 cursor-not-allowed" : "cursor-pointer hover:scale-105 active:scale-95"
                                    )}
                                    title={disabled ? '' : hint}
                                >
                                    <div className="w-14 h-14 rounded-full border-2 border-dashed border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 flex items-center justify-center text-neutral-400 dark:text-neutral-600">
                                        <UserPlus size={20} />
                                    </div>
                                    <div className="text-xs font-medium text-neutral-600 dark:text-neutral-400">{t('room:seats.empty')}</div>
                                    <div className="h-5"></div>
                                </button>
                            );
                        }
                        const isMe = seat.playerId === myPlayerId;
                        const seatColor = PLAYER_COLORS[i % PLAYER_COLORS.length];
                        return (
                            <div key={seat.playerId} className="w-[72px] flex flex-col items-center gap-1.5">
                                <div
                                    className={cn(
                                        "w-14 h-14 rounded-full flex items-center justify-center text-xl font-bold text-white shadow-md transition-all",
                                        // 所有已入座玩家：内圈 = 玩家颜色 (由 --tw-ring-color 注入)
                                        "ring-2 ring-offset-2 ring-offset-neutral-100 dark:ring-offset-neutral-950",
                                        // 房主：外圈 amber outline (与内圈形成双层)
                                        seat.isHost && "outline outline-2 outline-amber-400 outline-offset-[6px]",
                                        // 我自己且不是房主：外圈 dashed blue outline
                                        isMe && !seat.isHost && "outline outline-2 outline-dashed outline-blue-500 dark:outline-blue-400 outline-offset-[6px]",
                                        !seat.online && "opacity-60 grayscale"
                                    )}
                                    style={{ backgroundColor: seatColor, '--tw-ring-color': seatColor }}
                                    title={seat.name}
                                >
                                    {([...(seat.name || '')][0] || '?').toUpperCase()}
                                </div>
                                <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 max-w-full truncate" title={seat.name}>{seat.name}</div>
                                <div className="flex flex-wrap justify-center gap-1 min-h-5 w-[100px]">
                                    {seat.isHost && (
                                        <span className="text-xs font-extrabold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 flex items-center gap-0.5">
                                            <Crown size={9} />{t('room:identity.host')}</span>
                                    )}
                                    {isMe && (
                                        <span className="text-xs font-extrabold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">{t('common:you')}</span>
                                    )}
                                    {!seat.online && <span className="text-xs leading-[1.4] font-bold text-neutral-600 dark:text-neutral-300 flex items-center gap-1">
                                        <WifiOff size={11} aria-hidden="true" /><span>{t('room:connection.offline')}</span>
                                    </span>}
                                </div>
                            </div>
                        );
                    })}
                </div>

                {seatNotice && <p role="status" data-room-seat-notice="" className="mb-4 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950 px-3 py-3 text-sm text-blue-800 dark:text-blue-200 break-words">
                    {roomMessage(seatNotice.message)}
                </p>}

                {/* 观战中（未入座）的我：改名 + 入座提示 */}
                {!isSeated && room.status === 'lobby' && (
                    <div className="bg-white dark:bg-neutral-900 rounded-2xl p-4 border-2 border-blue-100 dark:border-zinc-500 mb-4 text-center">
                        <div className="flex items-center justify-center gap-1.5 mb-3 text-blue-700 dark:text-blue-400">
                            <Eye size={14} />
                            <span className="text-xs font-semibold">{t('room:seats.spectatingHint')}</span>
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
                                        onKeyDown={e => {
                                            if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                                            if (e.key === 'Enter') handleRename();
                                            if (e.key === 'Escape') handleCancelRename();
                                        }}
                                        aria-label={t('room:nickname')} placeholder={myName}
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
                                    >{t('room:rename.save')}</button>
                                    <button
                                        onClick={handleCancelRename}
                                        className="bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-600 dark:text-neutral-300 px-3 py-2 rounded-lg text-sm font-semibold transition-colors"
                                    >
                                        {t('common:cancel')}
                                    </button>
                                </div>
                                {renameError && (
                                    <p className="text-xs text-red-500 font-semibold">{roomMessage(renameError)}</p>
                                )}
                            </div>
                        ) : (
                            <div className="flex items-center justify-center gap-2">
                                <span className="text-base font-bold text-neutral-900 dark:text-neutral-100">{myName}</span>
                                {isMeHost && <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-400"><Crown size={13} aria-hidden="true" /><span>{t('room:identity.host')}</span></span>}
                                <button
                                    onClick={handleStartRename}
                                    className="min-h-11 min-w-11 inline-flex items-center justify-center p-1.5 text-neutral-500 dark:text-neutral-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-md transition-colors"
                                    title={t('room:rename.edit')}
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
                            className="min-h-11 px-4 rounded-xl border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-900 text-sm font-semibold text-neutral-700 dark:text-neutral-200 hover:border-neutral-400 dark:hover:border-neutral-500 transition-colors"
                        >{t('room:seats.leave')}</button>
                    </div>
                )}

                {/* 观战玩家列表 (其他观战的人) */}
                {spectators.length > 0 && (spectators.some(p => p.playerId !== myPlayerId) || (isMeHost && !isSeated)) && (
                    <div className="bg-white/60 dark:bg-neutral-900/60 rounded-xl p-3 border border-neutral-200 dark:border-zinc-500 mb-4">
                        <div className="text-xs leading-[1.4] font-bold text-neutral-600 dark:text-neutral-300 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                            <Eye size={11} /> {t('room:spectators.summary', { count: spectators.length })}
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {spectators.map(p => (
                                <span
                                    key={p.playerId}
                                    className={cn(
                                        "text-xs font-semibold px-2.5 py-1 rounded-md border-2 border-neutral-300 dark:border-zinc-500",
                                        "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400",
                                        !p.online && "opacity-50"
                                    )}
                                >
                                    {p.playerId === myPlayerId ? t('room:identity.selfName', { name: p.name }) : p.name}
                                    {p.playerId === room.hostId && <span className="ml-1 text-amber-700 dark:text-amber-400">{t('room:identity.host')}</span>}
                                    {!p.online && <span className="ml-1">{t('room:connection.offline')}</span>}
                                </span>
                            ))}
                        </div>
                    </div>
                )}

                {/* 房间设置面板：所有设置统一显示 (面板内 row-per-setting，方便扩展) */}
                <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-zinc-500 rounded-2xl mb-4">
                    {/* 面板头部 */}
                    <div className="px-4 py-3 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                            <Settings2 size={13} className="text-neutral-400 dark:text-neutral-500" />
                            <span className="text-xs leading-[1.4] font-bold text-neutral-600 dark:text-neutral-300 uppercase tracking-widest">{t('room:settings')}</span>
                        </div>
                        <span className="text-xs leading-[1.4] font-semibold text-neutral-600 dark:text-neutral-300">
                            {t('room:configuration.seatSummary', { seated: seatedCount, capacity: maxSeats, online: seatedCount - offlineSeats.length })}
                        </span>
                    </div>

                    {!canEditSettings && (
                        <p className="px-4 pt-3 text-xs text-neutral-500 dark:text-neutral-400">
                            {room.status === 'lobby' ? t('room:configuration.hostOnlyHint') : t('room:configuration.lockedHint')}
                        </p>
                    )}

                    {/* 设置行 */}
                    <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                        {/* 玩家人数 */}
                        <SettingRow
                            label={t('room:configuration.playerCount')}
                            editor={
                                <select
                                    aria-label={t('room:configuration.playerCount')}
                                    aria-readonly={!canEditSettings}
                                    value={maxSeats}
                                    onChange={(e) => changeSetting('maxPlayers', parseInt(e.target.value))}
                                    className={SELECT_CLASS}
                                >
                                    {(() => {
                                        const min = gameDef?.gamePlay?.minPlayers || 2;
                                        const max = gameDef?.gamePlay?.maxPlayers || 2;
                                        const opts = [];
                                        for (let i = min; i <= max; i++) opts.push(<option key={i} value={i}>{t('room:configuration.playerCountOption', { count: i })}</option>);
                                        return opts;
                                    })()}
                                </select>
                            }
                        />
                        {/* 游戏模式 — 仅在游戏支持多种模式时显示 */}
                        {(gameDef?.gamePlay?.gameModes?.length || 0) > 1 && (
                            <SettingRow
                                label={t('room:configuration.mode')}
                                editor={
                                    <select
                                        aria-label={t('room:configuration.mode')}
                                        aria-readonly={!canEditSettings}
                                        value={room.settings?.mode || gameDef?.gamePlay?.defaultMode || 'CLASSIC'}
                                        onChange={(e) => changeSetting('mode', e.target.value)}
                                        className={SELECT_CLASS}
                                    >
                                        {gameDef.gamePlay.gameModes.map(mode => (
                                            <option key={mode} value={mode}>{t(`games:${gameId}.roomModes.${mode}`, { defaultValue: formatModeLabel(mode) })}</option>
                                        ))}
                                    </select>
                                }
                            />
                        )}
                        {/* 游戏专属变体设置 — 由 registry 的 variants schema 自动渲染 */}
                        {(gameDef?.variants || []).map(v => (
                            <VariantRow
                                key={v.key}
                                variant={localizeRoomVariant(v, gameId, t)}
                                current={room.settings?.[gameId]?.[v.key] ?? v.default}
                                playerCount={room.settings?.maxPlayers ?? gameDef?.gamePlay?.maxPlayers ?? 4}
                                canEdit={canEditSettings}
                                onChange={(value) => changeSetting(gameId, { [v.key]: value })}
                            />
                        ))}
                        {/* 未来扩展位：在此添加更多 <SettingRow ... /> 即可，无需改动整体布局 */}
                    </div>
                </div>

                {/* 开始游戏 / 重连游戏 */}
                {room.status === 'playing' ? (
                    isSeated ? (
                        <button
                            onClick={() => navigate(`/${gameId}/${roomId}/play`, { state: { gameState: room.gameState, room } })}
                            className="w-full py-3.5 rounded-2xl font-bold text-base flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white shadow-lg shadow-blue-500/30 animate-pulse"
                        >
                            <Play size={18} className="fill-white" />{t('room:actions.returnToGame')}</button>
                    ) : (
                        <div className="w-full py-3.5 rounded-2xl font-semibold text-sm text-center bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 flex items-center justify-center gap-2">
                            <Eye size={14} />{t('room:status.spectatingInProgress')}</div>
                    )
                ) : (
                    <>
                        {offlineSeats.length > 0 && <p className="mb-3 flex items-start gap-2 text-xs text-amber-700 dark:text-amber-400 break-words">
                            <WifiOff size={15} className="shrink-0" aria-hidden="true" />
                            <span>{t('room:connection.offlineSeatWarning', { names: formatRoomNames(offlineSeats.map(p => p.name), locale), count: offlineSeats.length })}</span>
                        </p>}
                        <button
                            onClick={handleStartGame}
                            disabled={!canStart}
                            className={cn(
                                "w-full py-3.5 rounded-2xl font-bold text-base flex items-center justify-center gap-2 transition-all",
                                canStart
                                    ? "bg-emerald-500 hover:bg-emerald-600 text-white shadow-lg shadow-emerald-500/30"
                                    : "bg-neutral-200 text-neutral-400 dark:bg-neutral-800 dark:text-neutral-600 cursor-not-allowed"
                            )}
                        >
                            <Play size={18} className={canStart ? "fill-white" : ""} />{t('room:actions.startGame')}</button>
                        {!isMeHost && (
                            <p className="text-center text-xs font-semibold text-neutral-600 dark:text-neutral-400 mt-2">
                                {isSeated ? t('room:status.waitForHost') : t('room:status.takeSeatThenWait')}
                            </p>
                        )}
                        {isMeHost && seatedCount !== maxSeats && (
                            <p className="text-center text-xs font-semibold text-amber-800 dark:text-amber-400 mt-2">
                                {t('room:seats.required', { count: maxSeats, seated: seatedCount })}
                            </p>
                        )}
                    </>
                )}
            </div>
            <dialog ref={confirmationRef} className="room-confirm-dialog" aria-labelledby="room-confirm-title"
                onCancel={() => setConfirmation(null)}>
                <h2 id="room-confirm-title">{confirmation?.kind === 'shrink' ? t('room:confirmation.shrinkTitle', { count: confirmation.count }) : t('room:confirmation.offlineTitle')}</h2>
                <p>{confirmation?.kind === 'shrink'
                    ? t('room:confirmation.shrinkBody', { names: formatRoomNames(confirmation.names, locale), count: confirmation.names.length })
                    : t('room:confirmation.offlineBody', { names: formatRoomNames(confirmation?.names || [], locale), count: confirmation?.names?.length || 0 })}</p>
                <div className="room-confirm-actions">
                    <button type="button" onClick={() => setConfirmation(null)}>{confirmation?.kind === 'start' ? t('room:confirmation.keepWaiting') : t('common:cancel')}</button>
                    <button type="button" onClick={handleConfirm}>{confirmation?.kind === 'shrink' ? t('room:confirmation.confirmChange') : t('room:confirmation.startAnyway')}</button>
                </div>
            </dialog>
        </div>
        </>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// formatModeLabel - 把后端的 mode 枚举值 (CLASSIC / TACTICS) 转成显示文字
// ═══════════════════════════════════════════════════════════════════════════
function formatModeLabel(mode) {
    return mode.charAt(0) + mode.slice(1).toLowerCase();
}

// 44px 高，负 margin 抵消多出的高度，行高不变
const SELECT_CLASS = "min-h-11 -my-[5px] bg-neutral-50 dark:bg-neutral-800 text-sm font-semibold text-neutral-900 dark:text-neutral-100 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30";

// ═══════════════════════════════════════════════════════════════════════════
// Toggle - 左右滑动开关 (用于 boolean 变体设置)
// ═══════════════════════════════════════════════════════════════════════════
function Toggle({ checked, onChange, readOnly, label }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            aria-readonly={readOnly}
            onClick={() => onChange(!checked)}
            className={cn(
                "relative before:absolute before:content-[''] before:-inset-y-2.5 before:inset-x-0 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/40",
                checked ? "bg-blue-600" : "bg-neutral-300 dark:bg-neutral-600"
            )}
        >
            <span
                className={cn(
                    "inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform",
                    checked ? "translate-x-6" : "translate-x-1"
                )}
            />
        </button>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// VariantRow - 渲染单个游戏变体设置 (由 registry 的 variants schema 驱动)
//   enum    → <select> 选项；boolean → 开关
//   每行带一个 "?" 帮助图标，点击展开 description 说明
// ═══════════════════════════════════════════════════════════════════════════
function VariantRow({ variant, current, playerCount, canEdit, onChange }) {
    const t = useCopy();
    let editor;
    if (variant.type === 'enum') {
        editor = variant.slider
            ? <EnumSlider options={variant.options} value={current} onChange={onChange} readOnly={!canEdit} label={variant.label} />
            : (
                <select
                    aria-label={variant.label}
                    aria-readonly={!canEdit}
                    value={current}
                    onChange={(e) => onChange(e.target.value)}
                    className={SELECT_CLASS}
                >
                    {variant.options.map(o => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                </select>
            );
    } else if (variant.type === 'number') {
        // Default state: null for nullable variants (engine resolves per player
        // count), else the static `default`. The slider always shows a concrete
        // number; the "默认" button snaps back to default.
        const defaultTarget = variant.nullable ? null : variant.default;
        const resolvedDefault = variant.resolveDefault
            ? variant.resolveDefault(playerCount)
            : variant.default;
        const displayValue = current != null ? current : resolvedDefault;
        const atDefault = current === defaultTarget;
        editor = (
            <div className="flex items-center gap-2">
                <button
                    type="button"
                    aria-label={t('room:configuration.restoreDefaultLabel', { label: variant.label })}
                    aria-disabled={!canEdit}
                    onClick={() => onChange(defaultTarget)}
                    className={cn(
                        "relative before:absolute before:content-[''] before:-inset-y-3 before:-inset-x-1 px-2 py-0.5 rounded-md text-xs font-bold border transition-colors",
                        atDefault
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-neutral-50 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400 border-neutral-200 dark:border-neutral-700 hover:border-blue-400 hover:text-blue-500"
                    )}
                >{t('room:configuration.default')}</button>
                <NumberSlider
                    value={displayValue}
                    min={variant.min}
                    max={variant.max}
                    step={variant.step ?? 1}
                    onChange={onChange}
                    readOnly={!canEdit}
                    label={variant.label}
                />
            </div>
        );
    } else {
        // boolean → sliding toggle
        editor = <Toggle checked={!!current} onChange={onChange} readOnly={!canEdit} label={variant.label} />;
    }
    const warnMsg = variant.warn ? variant.warn(current) : null;
    return (
        <>
            <SettingRow
                label={variant.label}
                help={variant.description}
                editor={editor}
            />
            {warnMsg && (
                <div className="px-4 pb-2 -mt-1.5 text-xs font-semibold text-amber-800 dark:text-amber-400">
                    ⚠️ {warnMsg}
                </div>
            )}
        </>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// EnumSlider - 离散档位拖动条 (用于 slider:true 的 enum 变体，如回合时限)
//   在预设选项间吸附滑动，显示当前档位标签
// ═══════════════════════════════════════════════════════════════════════════
function EnumSlider({ options, value, onChange, readOnly, label }) {
    const idxFromValue = Math.max(0, options.findIndex(o => o.value === value));
    // Local state so the thumb tracks the user instantly instead of fighting the
    // async server round-trip; re-sync when the confirmed value changes.
    const [idx, setIdx] = useState(idxFromValue);
    useEffect(() => { setIdx(idxFromValue); }, [idxFromValue]);
    const selectedIndex = readOnly ? idxFromValue : idx;
    const selectedLabel = options[selectedIndex].label;
    return (
        <div className="flex items-center gap-2">
            <input
                type="range"
                aria-label={label}
                aria-valuetext={selectedLabel}
                aria-readonly={readOnly}
                min={0}
                max={options.length - 1}
                step={1}
                value={selectedIndex}
                onChange={(e) => {
                    const i = Number(e.target.value);
                    if (!readOnly) setIdx(i);
                    onChange(options[i].value);
                }}
                className="relative h-11 -my-3.5 w-24 accent-blue-600 cursor-pointer"
            />
            <span className="min-w-[3.5rem] text-right text-sm font-black tabular-nums text-blue-600 dark:text-blue-400 whitespace-nowrap">
                {selectedLabel}
            </span>
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// NumberSlider - 数字轴拖动条 (用于 number 变体设置)
//   [min] ──○────── [max]  value
// ═══════════════════════════════════════════════════════════════════════════
function NumberSlider({ value, min, max, step = 1, onChange, readOnly, label }) {
    // Local state for an instantly-responsive thumb; re-sync on confirmed value.
    const [v, setV] = useState(value);
    useEffect(() => { setV(value); }, [value]);
    return (
        <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400 tabular-nums">{min}</span>
            <input
                type="range"
                aria-label={label}
                aria-readonly={readOnly}
                min={min}
                max={max}
                step={step}
                value={readOnly ? value : v}
                onChange={(e) => {
                    const n = Number(e.target.value);
                    if (!readOnly) setV(n);
                    onChange(n);
                }}
                className="relative h-11 -my-3.5 w-24 accent-blue-600 cursor-pointer"
            />
            <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400 tabular-nums">{max}</span>
            <span className="min-w-[2.5ch] text-center text-sm font-black tabular-nums text-blue-600 dark:text-blue-400">{readOnly ? value : v}</span>
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// HelpHint - "?" 图标，点击展开/收起一段说明文字
// ═══════════════════════════════════════════════════════════════════════════
function HelpHint({ text }) {
    const t = useCopy();
    const [open, setOpen] = useState(false);
    const popoverRef = useRef(null);
    useEffect(() => {
        if (!open) return;
        // Too close to the right edge: move left and below the icon instead of getting narrower.
        const keepInView = () => {
            const popover = popoverRef.current;
            popover.style.left = popover.style.top = '';
            const overflow = popover.getBoundingClientRect().right - (document.documentElement.clientWidth - 12);
            if (overflow <= 0) return;
            popover.style.left = `${popover.offsetLeft - overflow}px`;
            popover.style.top = '24px';
        };
        keepInView();
        window.addEventListener('resize', keepInView);
        return () => window.removeEventListener('resize', keepInView);
    }, [open]);
    return (
        <span className="relative inline-flex">
            <button
                type="button"
                aria-label={t('room:configuration.help')}
                aria-expanded={open}
                onClick={() => setOpen(o => !o)}
                className="p-3.5 -m-3.5 text-neutral-600 hover:text-blue-600 dark:text-neutral-300 dark:hover:text-blue-400 transition-colors"
            >
                <HelpCircle size={16} />
            </button>
            {open && (
                <>
                    {/* click-away catcher */}
                    <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
                    <div ref={popoverRef} className="absolute left-5 top-0 z-30 w-56 break-words rounded-xl bg-neutral-900 dark:bg-neutral-700 text-neutral-50 text-xs leading-relaxed font-medium px-3 py-2 shadow-xl">
                        <VariantDescription description={text} />
                    </div>
                </>
            )}
        </span>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// SettingRow - 房间设置面板的单行组件
//   props:
//     label   - 中文显示
//     editor  - 所有人共用的控件，修改权限由 changeSetting 与滑杆保护
//     help    - (可选) 帮助说明文字，存在时在 label 旁渲染 "?" 图标
// ═══════════════════════════════════════════════════════════════════════════
function SettingRow({ label, editor, help }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-7 px-4 py-3">
            <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                    {label}
                    {help && <HelpHint text={help} />}
                </div>
            </div>
            <div className="shrink-0 ml-auto">
                {editor}
            </div>
        </div>
    );
}
