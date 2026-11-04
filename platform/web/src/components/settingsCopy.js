const copy = {
    'zh-CN': { title: '设置', language: '语言', appearance: '主题', close: '关闭', light: '浅色', dark: '深色', shortcut: '按 S 打开设置面板', fixedTheme: '此游戏使用固定外观。此设置仍适用于其他页面。' },
    'zh-TW': { title: '設定', language: '語言', appearance: '主題', close: '關閉', light: '淺色', dark: '深色', shortcut: '按 S 開啟設定面板', fixedTheme: '此遊戲使用固定外觀。此設定仍適用於其他頁面。' },
    en: { title: 'Settings', language: 'Language', appearance: 'Theme', close: 'Close', light: 'Light', dark: 'Dark', shortcut: 'Press S to open settings', fixedTheme: 'This game uses a fixed appearance. This preference still applies to other pages.' },
};

export function settingsCopy(locale) { return copy[locale] ?? copy.en; }
