// DEV-only list of standalone design pages (outside the scenario catalog).
// devDesignPages.test.mjs fails when App.jsx adds a /dev-ui route that is missing here.
const names = (en, zhCN, zhTW) => ({ en, 'zh-CN': zhCN, 'zh-TW': zhTW });

export const designPages = [
    { path: '/dev-ui/rules/formats', name: names('Rules · text formats', '规则 · 文本格式', '規則 · 文字格式'),
        hint: names('Every rule format beside its source data', '每种规则格式与原始数据对照', '每種規則格式與原始資料對照') },
    { path: '/dev-ui/shared/toasts', name: names('Shared · toasts', '共享 · 提示消息', '共用 · 提示訊息'),
        hint: names('Toast stacking and dismissal', '提示消息的堆叠与关闭', '提示訊息的堆疊與關閉') },
];
