import { translate } from './runtime.js';

const fullRuleCatalogs = new Set(['for-sale', 'treasure-hunt', 'marrakech', 'no-thanks', 'high-society', 'battle-line', 'catan']);

export function getLocalizedGameName(game, t) {
    const name = game?.name_ch || game?.name_en;
    return game?.id ? t(`games:${game.id}.name`, { defaultValue: name || '' }) : name;
}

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
            brief: fullRuleCatalogs.has(game.id) ? translate(`${game.id}:rules.brief`, locale, { skipInterpolation: true })
                : locale === 'zh-CN' ? game.rules.brief : translate(`games:${game.id}.brief`, locale, { skipInterpolation: true }),
        },
    };
}

export function getGlyphLabels(locale) {
    return translate('games:glyphs', locale, { returnObjects: true });
}

export function localizeGameRules(gameId, rules, locale) {
    if (fullRuleCatalogs.has(gameId) && rules?.sections) {
        const copy = translate(`${gameId}:rules`, locale, { returnObjects: true, skipInterpolation: true });
        return {
            ...rules,
            brief: copy.brief,
            source: copy.source,
            ...(rules.rulebook && { rulebook: { ...rules.rulebook, label: copy.rulebookLabel } }),
            sections: rules.sections.map(section => ({ ...section, ...copy.chapters[section.id] })),
        };
    }
    return rules;
}
