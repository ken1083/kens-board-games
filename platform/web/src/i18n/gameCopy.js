import { translate } from './runtime.js';

export function getLocalizedGame(game, locale) {
    if (!game || !game.rules) return game;
    const name = translate(`games:${game.id}.name`, locale);
    if (name === `${game.id}.name`) return game;
    return {
        ...game,
        name_ch: name,
        description: translate(`games:${game.id}.description`, locale),
        rules: {
            ...game.rules,
            // Rule glyphs use {{wood}} syntax and must remain literal for RulesText.
            brief: locale === 'zh-CN' ? game.rules.brief : translate(`games:${game.id}.brief`, locale, { skipInterpolation: true }),
        },
    };
}

export function getGlyphLabels(locale) {
    return translate('games:glyphs', locale, { returnObjects: true });
}
