import { useSyncExternalStore } from 'react';
import { socket } from '@services/socket';

function subscribe(notify) {
    socket.on('connect', notify);
    socket.on('disconnect', notify);
    return () => {
        socket.off('connect', notify);
        socket.off('disconnect', notify);
    };
}

export function useSocketConnected() {
    return useSyncExternalStore(subscribe, () => socket.connected, () => false);
}

function subscribeConnectionStatus(notify) {
    const unsubscribe = subscribe(notify);
    socket.on('connect_error', notify);
    socket.io.on('open', notify);
    return () => {
        unsubscribe();
        socket.off('connect_error', notify);
        socket.io.off('open', notify);
    };
}

export function useSocketConnectionStatus() {
    return useSyncExternalStore(
        subscribeConnectionStatus,
        () => socket.connected ? 'connected' : socket.active ? 'reconnecting' : 'disconnected',
        () => 'disconnected',
    );
}
