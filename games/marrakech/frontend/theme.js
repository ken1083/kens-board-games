import rugCrimson from './assets/rug-crimson.svg';
import rugGreen from './assets/rug-green.svg';
import rugNavy from './assets/rug-navy.svg';
import rugPurple from './assets/rug-purple.svg';
import rugTexture from './assets/rug-texture.svg';

export const THEME = {
    // 棋盘整体背景色 (萨满利坎特日落色调 - 升级为渐变 + 摩洛哥 Zellige 几何暗纹)
    // bg: 'bg-gradient-to-br from-[#E76F51] via-[#F4A261] to-[#E9C46A] bg-[url("data:image/svg+xml,%3Csvg width=\'60\' height=\'60\' viewBox=\'0 0 60 60\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cpath d=\'M30 0l30 30-30 30-30-30z\' fill=\'%23ffffff\' fill-opacity=\'0.1\'/%3E%3C/svg%3E")]',
    bg: 'bg-gradient-to-br from-[#EACDA3] to-[#D6AE7B]',// bg-[url("data:image/svg+xml,%3Csvg width=\'60\' height=\'60\' viewBox=\'0 0 60 60\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cpath d=\'M30 0l30 30-30 30-30-30z\' fill=\'%23ffffff\' fill-opacity=\'0.1\'/%3E%3C/svg%3E")]',

    // 棋盘底座 (仿木基座)
    boardSpace: 'bg-[#A65E2E] shadow-[inset_0_-6px_0_rgba(0,0,0,0.3),_0_15px_25px_-5px_rgba(0,0,0,0.5)]',

    // 棋盘包裹/边框层
    boardBorder: 'border-[6px] border-[#5A3114]',

    // 普通棋盘格 (石版地砖)
    cell: 'bg-[#D2B48C] border-none shadow-[inset_0_1px_3px_rgba(0,0,0,0.2),inset_0_-1px_1px_rgba(255,255,255,0.2)]',

    // 鼠标悬停时的可交互格子
    activeCell: 'hover:bg-[#EEDCAE] hover:shadow-[inset_0_0_15px_rgba(245,158,11,0.6)] cursor-pointer transition-all',

    // 阿萨姆的颜色 (不再主要依赖CSS class，改为行内SVG渲染更复杂的木头人)
    assam: '',

    // 针对每个玩家颜色的地毯高级样式映射
    rugThemes: {
        '#ff3b30': { base: '#7f1d1d', pattern: '#ef4444', hue: '0deg', nameKey: 'color.red' },
        '#007aff': { base: '#1e3a8a', pattern: '#3b82f6', hue: '210deg', nameKey: 'color.blue' },
        '#8d30ff': { base: '#4c1d95', pattern: '#8b5cf6', hue: '270deg', nameKey: 'color.purple' },
        '#34c759': { base: '#14532d', pattern: '#22c55e', hue: '140deg', nameKey: 'color.green' },
        '#5856d6': { base: '#312e81', pattern: '#6366f1', hue: '240deg', nameKey: 'color.indigo' },
        '#5ac8fa': { base: '#0891b2', pattern: '#06b6d4', hue: '190deg', nameKey: 'color.lightBlue' },
    },

    // 地毯资源映射
    rugAssets: {
        '#ff3b30': rugCrimson,
        '#007aff': rugNavy,
        '#8d30ff': rugPurple,
        '#34c759': rugGreen,
        '#5856d6': rugNavy,
        '#5ac8fa': rugNavy,
        'texture': rugTexture
    }
};
