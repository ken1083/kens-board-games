import { expect, test } from 'vitest';
import { rules } from '../../../../games/catan/shared/rules.js';
import { localizeGameRules } from './gameCopy.js';

test('localizes the Catan map chapter without mutating the original rulebook', () => {
    const mapChapter = rulebook => rulebook.sections.find(section => section.id === 'map-composition');
    const english = localizeGameRules('catan', rules, 'en');

    expect(mapChapter(english).title).toBe('Map composition');
    expect(mapChapter(rules).title).toBe('经典地图 · 19 格');
    expect(english.sections[0]).toBe(rules.sections[0]);
});
