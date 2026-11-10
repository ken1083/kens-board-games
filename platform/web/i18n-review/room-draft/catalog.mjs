import frontend from './frontend.json' with { type: 'json' };
import settings from './settings-feedback.json' with { type: 'json' };
import notices from './common-notices.json' with { type: 'json' };
import { GAME_REGISTRY } from '../../../../shared/game-registry.js';

export const entries = [...frontend.entries, ...settings.entries, ...notices.entries];
export const locales = ['zh-CN', 'zh-TW', 'en'];
export const localeFields = { 'zh-CN': 'zhCN', 'zh-TW': 'zhTW', en: 'en' };

function descriptionPath(description, literal) {
    if (description === literal) return 'description';
    if (description?.body === literal) return 'description.body';
    if (description?.after === literal) return 'description.after';
    const index = description?.list?.indexOf(literal) ?? -1;
    if (index >= 0) return `description.list.${index}`;
    throw new Error('No description source for ' + literal);
}

// Bridge historical review IDs to production source lines. Only the review
// tools use the old literals. The Room component looks up stable setting IDs.
export function productionKey(entry) {
    const { key } = entry;
    if (key === 'room:feedback.restarted' || key === 'room:feedback.playerReentered') return null;
    if (key === 'room:recovery.membershipLost') return 'room:feedback.roomOrMemberMissing';
    if (!key.startsWith('room:settings.')) return key;

    const [, gameId, variantId, ...parts] = key.split('.');
    if (gameId === 'battle-line') return `games:${gameId}.roomModes.${parts[0].toUpperCase()}`;
    const variant = GAME_REGISTRY.find(game => game.id === gameId)?.variants?.find(item => item.key === variantId);
    if (!variant) return key.replace('room:settings.', 'room:configuration.');

    const prefix = `games:${gameId}.roomSettings.${variantId}.`;
    if (['label', 'hint', 'lowWarning', 'highWarning'].includes(parts[0])) return prefix + parts[0];
    const literal = entry.sources.find(source => source.literal)?.literal;
    if (parts[0] === 'description') return prefix + descriptionPath(variant.description, literal);
    const option = variant.options.find(item => item.label === literal);
    if (!option) throw new Error('No option source for ' + key);
    return prefix + 'options.' + String(option.value);
}
