// P01 review wiring only; language preferences and the full i18n API await T1 review.
export const p01Entries = [
    ['platform:lobby.title', '游戏大厅', '遊戲大廳', 'Game lobby'],
    ['platform:lobby.subtitle', "Ken's Board Games · 和朋友一起玩游戏吧", "Ken's Board Games · 和朋友一起玩游戲吧", "Ken's Board Games · Play with your friends"],
    ['platform:room.nickname', '昵称', '暱稱', 'Nickname'],
    ['platform:room.code', '房间号', '房間代碼', 'Room code'],
    ['platform:room.codeFormatValid', '✓ 房间号格式正确', '✓ 房間代碼格式正確', '✓ Room code format is valid'],
    ['platform:room.enter', '进入房间', '進入房間', 'Enter room'],
    ['platform:room.create', '创建房间', '建立房間', 'Create room'],
    ['common:back', '返回', '返回', 'Back'],
    ['platform:navigation.backToLobby', '返回大厅', '返回大廳', 'Back to lobby'],
    ['platform:room.leave', '离开房间', '離開房間', 'Leave room'],
    ['platform:room.settings', '房间设置', '房間設定', 'Room settings'],
    ['platform:room.members', '成员', '房間成員', 'Members'],
    ['platform:room.player', '玩家', '玩家', 'Player'],
    ['platform:room.spectator', '观众', '觀戰者', 'Spectator'],
    ['common:you', '你', '你', 'You'],
    ['platform:room.spectating', '观战中', '觀戰中', 'Spectating'],
    ['platform:help.keyboard', '快捷键', '快速鍵', 'Keyboard shortcuts'],
    ['common:confirm', '确定', '確定', 'Confirm'],
    ['common:cancel', '取消', '取消', 'Cancel'],
    ['platform:room.copyCode', '复制房间号', '複製房間代碼', 'Copy room code'],
    ['common:copied', '已复制', '已複製', 'Copied'],
    ['common:copyFailed', '复制失败，请手动复制', '複製失敗，請手動複製', 'Could not copy. Please copy it manually.'],
    ['platform:navigation.backToGameMenu', '返回游戏菜单', '返回遊戲選單', 'Back to game menu'],
    ['platform:navigation.lobbyShort', '大厅', '大廳', 'Lobby'],
    ['platform:room.leaveShort', '离开', '離開', 'Leave'],
    ['platform:room.copyCodeNamed', '复制房间号 {roomCode}', '複製房間代碼 {roomCode}', 'Copy room code {roomCode}'],
    ['platform:room.codeCopied', '房间号已复制', '已複製房間代碼', 'Room code copied'],
    ['platform:room.copyFailedNamed', '复制失败，请手动复制：{roomCode}', '複製失敗，請手動複製：{roomCode}', 'Could not copy. Please copy this room code manually: {roomCode}'],
    ['platform:theme.toLight', '切换到浅色模式', '切換為淺色模式', 'Switch to light mode'],
    ['platform:theme.toDark', '切换到深色模式', '切換為深色模式', 'Switch to dark mode'],
    ['platform:navigation.more', '更多操作', '更多操作', 'More actions'],
    ['platform:room.openPanelShortcut', '打开房间面板（O）', '開啟房間面板（O）', 'Open room panel (O)'],
].map(([key, zhCN, zhTW, en], index) => ({ id: String(index + 1).padStart(2, '0'), key, zhCN, zhTW, en }));

const catalog = new Map(p01Entries.map(entry => [entry.key, entry]));
const localeFields = { 'zh-CN': 'zhCN', 'zh-TW': 'zhTW', en: 'en' };

export function formatP01(key, locale = 'zh-CN', params = {}) {
    const field = Object.hasOwn(localeFields, locale) ? localeFields[locale] : 'zhCN';
    const text = catalog.get(key)?.[field] ?? key;
    return text.replace(/\{(\w+)\}/g, (placeholder, name) => Object.hasOwn(params, name) ? String(params[name]) : placeholder);
}
