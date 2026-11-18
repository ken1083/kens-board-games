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
