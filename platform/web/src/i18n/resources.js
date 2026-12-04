import zh_TW_for_sale from './locales/zh-TW/for-sale.json' with { type: 'json' };
import zh_CN_for_sale from './locales/zh-CN/for-sale.json' with { type: 'json' };
import en_for_sale from './locales/en/for-sale.json' with { type: 'json' };
import zh_CN_treasure_hunt from './locales/zh-CN/treasure-hunt.json' with { type: 'json' };
import zh_TW_treasure_hunt from './locales/zh-TW/treasure-hunt.json' with { type: 'json' };
import en_treasure_hunt from './locales/en/treasure-hunt.json' with { type: 'json' };
import zh_CN_marrakech from './locales/zh-CN/marrakech.json' with { type: 'json' };
import zh_TW_marrakech from './locales/zh-TW/marrakech.json' with { type: 'json' };
import en_marrakech from './locales/en/marrakech.json' with { type: 'json' };
import zh_CN_no_thanks from './locales/zh-CN/no-thanks.json' with { type: 'json' };
import zh_TW_no_thanks from './locales/zh-TW/no-thanks.json' with { type: 'json' };
import en_no_thanks from './locales/en/no-thanks.json' with { type: 'json' };
import zh_CN_high_society from './locales/zh-CN/high-society.json' with { type: 'json' };
import zh_TW_high_society from './locales/zh-TW/high-society.json' with { type: 'json' };
import en_high_society from './locales/en/high-society.json' with { type: 'json' };
import zh_CN_battle_line from './locales/zh-CN/battle-line.json' with { type: 'json' };
import zh_TW_battle_line from './locales/zh-TW/battle-line.json' with { type: 'json' };
import en_battle_line from './locales/en/battle-line.json' with { type: 'json' };
import zh_CN_catan from './locales/zh-CN/catan.json' with { type: 'json' };
import zh_TW_catan from './locales/zh-TW/catan.json' with { type: 'json' };
import en_catan from './locales/en/catan.json' with { type: 'json' };
import zh_CN_common from './locales/zh-CN/common.json' with { type: 'json' };
import zh_CN_lobby from './locales/zh-CN/lobby.json' with { type: 'json' };
import zh_CN_menu from './locales/zh-CN/menu.json' with { type: 'json' };
import zh_CN_room from './locales/zh-CN/room.json' with { type: 'json' };
import zh_CN_settings from './locales/zh-CN/settings.json' with { type: 'json' };
import zh_CN_games from './locales/zh-CN/games.json' with { type: 'json' };
import zh_CN_shortcuts from './locales/zh-CN/shortcuts.json' with { type: 'json' };
import zh_CN_chat from './locales/zh-CN/chat.json' with { type: 'json' };
import zh_TW_common from './locales/zh-TW/common.json' with { type: 'json' };
import zh_TW_lobby from './locales/zh-TW/lobby.json' with { type: 'json' };
import zh_TW_menu from './locales/zh-TW/menu.json' with { type: 'json' };
import zh_TW_room from './locales/zh-TW/room.json' with { type: 'json' };
import zh_TW_settings from './locales/zh-TW/settings.json' with { type: 'json' };
import zh_TW_games from './locales/zh-TW/games.json' with { type: 'json' };
import zh_TW_shortcuts from './locales/zh-TW/shortcuts.json' with { type: 'json' };
import zh_TW_chat from './locales/zh-TW/chat.json' with { type: 'json' };
import en_common from './locales/en/common.json' with { type: 'json' };
import en_lobby from './locales/en/lobby.json' with { type: 'json' };
import en_menu from './locales/en/menu.json' with { type: 'json' };
import en_room from './locales/en/room.json' with { type: 'json' };
import en_settings from './locales/en/settings.json' with { type: 'json' };
import en_games from './locales/en/games.json' with { type: 'json' };
import en_shortcuts from './locales/en/shortcuts.json' with { type: 'json' };
import en_chat from './locales/en/chat.json' with { type: 'json' };

export const resources = {
    'zh-CN': { common: zh_CN_common, lobby: zh_CN_lobby, menu: zh_CN_menu, room: zh_CN_room, settings: zh_CN_settings, games: zh_CN_games, shortcuts: zh_CN_shortcuts, chat: zh_CN_chat, 'for-sale': zh_CN_for_sale, 'treasure-hunt': zh_CN_treasure_hunt, marrakech: zh_CN_marrakech, 'no-thanks': zh_CN_no_thanks, 'high-society': zh_CN_high_society, 'battle-line': zh_CN_battle_line, catan: zh_CN_catan },
    'zh-TW': { common: zh_TW_common, lobby: zh_TW_lobby, menu: zh_TW_menu, room: zh_TW_room, settings: zh_TW_settings, games: zh_TW_games, shortcuts: zh_TW_shortcuts, chat: zh_TW_chat, 'for-sale': zh_TW_for_sale, 'treasure-hunt': zh_TW_treasure_hunt, marrakech: zh_TW_marrakech, 'no-thanks': zh_TW_no_thanks, 'high-society': zh_TW_high_society, 'battle-line': zh_TW_battle_line, catan: zh_TW_catan },
    'en': { common: en_common, lobby: en_lobby, menu: en_menu, room: en_room, settings: en_settings, games: en_games, shortcuts: en_shortcuts, chat: en_chat, 'for-sale': en_for_sale, 'treasure-hunt': en_treasure_hunt, marrakech: en_marrakech, 'no-thanks': en_no_thanks, 'high-society': en_high_society, 'battle-line': en_battle_line, catan: en_catan },
};

export const supportedLanguages = ['zh-CN', 'zh-TW', 'en'];
