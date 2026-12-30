// The last nickname this browser submitted, so the menu can fill it in. Never sent on its own.
const STORAGE_KEY = 'boardgames.nickname';

export function readNickname() {
    try { return window.localStorage.getItem(STORAGE_KEY) ?? ''; } catch { return ''; /* Storage can be blocked. */ }
}

export function saveNickname(name) {
    try {
        if (name) window.localStorage.setItem(STORAGE_KEY, name);
        else window.localStorage.removeItem(STORAGE_KEY);
    } catch { /* Storage can be blocked: the name still works for this room. */ }
}
