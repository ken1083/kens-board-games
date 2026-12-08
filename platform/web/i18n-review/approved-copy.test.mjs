import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { readApprovedCopy, formatApprovedCopy } from './approved-copy.mjs';
import { collectCopySources } from './copy-sources.mjs';
import { p04Keys } from './review-keys.js';
import { resources, supportedLanguages } from '../src/i18n/resources.js';
import { translate } from '../src/i18n/runtime.js';
import { getLocalizedGame, localizeGameRules } from '../src/i18n/gameCopy.js';
import { GAME_REGISTRY } from '../../../shared/game-registry.js';

const read = relative => readFileSync(new URL(relative, import.meta.url), 'utf8');
const markdown = read('../../../docs/i18n/reviews/004-lobby-menu-draft.md');
const data = readApprovedCopy(markdown);

test('manual table edits accept ASCII and full-width name separators without changing copy', () => {
    expect(readApprovedCopy(markdown.replaceAll(' / ', '／')).games).toEqual(data.games);
});

test('approved data preserves all reviewed tables, plural counts and literal user parameters', () => {
    expect(Object.keys(data.entries)).toHaveLength(22);
    expect(Object.keys(data.games)).toHaveLength(7);
    expect(formatApprovedCopy(data, 'M12', 'en', { count: 1 })).toBe('You have joined 1 room for this game');
    expect(formatApprovedCopy(data, 'M12', 'en', { count: 2 })).toBe('You have joined 2 rooms for this game');
    expect(formatApprovedCopy(data, 'M16', 'en', { roomCode: '<A$&>' })).toBe('Return to room <A$&>');
    expect(data.games['for-sale']['zh-TW'].name).toBe('地產達人');
    expect(() => readApprovedCopy('')).toThrow('Incomplete');
});

test('semantic translations match approved platform copy and plural rows', () => {
    expect(Object.keys(p04Keys)).toEqual(Object.keys(data.entries));
    const interpolation = text => text.replace(/\{(\w+)\}/g, '{{$1}}');
    for (const [id, key] of Object.entries(p04Keys)) {
        for (const locale of supportedLanguages) {
            // The approved table retains a historical room(s) label; runtime uses plural rows.
            if (id === 'M12' && locale === 'en') continue;
            expect(translate(key, locale, { skipInterpolation: true })).toBe(interpolation(data.entries[id][locale]));
        }
    }
    for (const count of [1, 2]) {
        expect(translate('menu:savedRooms.summary', 'en', { count }))
            .toBe(formatApprovedCopy(data, 'M12', 'en', { count }));
    }
    expect(translate('menu:room.createdMissing', 'en', { roomCode: '$&/$`/$\'/$1' }))
        .toBe(formatApprovedCopy(data, 'M11', 'en', { roomCode: '$&/$`/$\'/$1' }));
});

test('locale resources retain approved game names, descriptions and translated briefs', () => {
    expect(Object.keys(resources.en.games).filter(key => key !== 'glyphs')).toEqual(Object.keys(data.games));
    for (const [id, locales] of Object.entries(data.games)) {
        for (const locale of supportedLanguages) {
            expect(resources[locale].games[id].name).toBe(locales[locale].name);
            expect(resources[locale].games[id].description).toBe(locales[locale].description);
        }
        // Every game reads its brief from its own rule catalog.
        const game = GAME_REGISTRY.find(item => item.id === id);
        for (const locale of supportedLanguages) {
            expect(getLocalizedGame(game, locale).rules.brief).toBe(resources[locale][id].rules.brief);
        }
    }
});

test('localized game presentation preserves registry objects and original rules', () => {
    const original = GAME_REGISTRY.find(item => item.id === 'catan');
    const snapshot = { ...original, rules: { ...original.rules } };
    const localized = getLocalizedGame(original, 'zh-TW');
    expect(localized).not.toBe(original);
    expect(localized).toEqual({ ...original,
        name_ch: data.games.catan['zh-TW'].name,
        description: data.games.catan['zh-TW'].description,
        rules: { ...original.rules, brief: data.briefs.catan['zh-TW'] },
    });
    expect(localized.rules).not.toBe(original.rules);
    expect(original).toEqual(snapshot);
    expect(getLocalizedGame(original, 'zh-CN').rules.brief).toContain('2–4 人用木材 {{wood}}');
    expect(getLocalizedGame({ id: 'unlisted-game' }, 'en')).toEqual({ id: 'unlisted-game' });
    const layout = { sections: [{ id: 'overview' }] };
    expect(localizeGameRules('unlisted-game', layout, 'en')).toBe(layout);   // no catalog: rules unchanged
    expect(getLocalizedGame(undefined, 'en')).toBeUndefined();
});

test('copy references identify editable rows and real source positions', async () => {
    const sources = await collectCopySources();
    expect(new Set(sources.map(item => item.id)).size).toBe(sources.length);
    for (const item of sources) {
        const lines = readFileSync(item.edit.absolute, 'utf8').split(/\r?\n/);
        expect(lines[item.edit.line - 1]?.trim()).toBeTruthy();
        for (const use of [...item.uses, ...(item.edits || [])]) expect(readFileSync(use.absolute, 'utf8').split(/\r?\n/)[use.line - 1]?.trim()).toBeTruthy();
    }
    const hint = sources.find(item => item.id === 'M03');
    expect(readFileSync(hint.edit.absolute, 'utf8').split(/\r?\n/)[hint.edit.line - 1]).toContain('A0B8');
    expect(sources.some(item => item.id === 'M12.one')).toBe(true);
    expect(sources.some(item => item.id === 'M04.layout')).toBe(true);
    expect(hint.edit.file).toBe('platform/web/src/i18n/locales/zh-CN/menu.json');
    for (const id of ['for-sale', 'treasure-hunt']) {
        const brief = sources.find(item => item.id === 'brief-' + id);
        expect(brief.edit.file).toBe('platform/web/src/i18n/locales/zh-CN/' + id + '.json');
        expect(brief.edits).toHaveLength(2);
        expect(readFileSync(brief.edit.absolute, 'utf8').split(/\r?\n/)[brief.edit.line - 1]).toContain('"brief":');
    }
});
