import { expect, it } from 'vitest';
import { rules } from '../../../../games/treasure-hunt/shared/rules.js';
import { localizeGameRules } from './gameCopy.js';

it('translates the setup chapter while retaining its ID, steps, and notes', () => {
    const original = structuredClone(rules);
    const chapterIds = original.sections.map(section => section.id);
    const english = localizeGameRules('treasure-hunt', rules, 'en');
    const traditionalChinese = localizeGameRules('treasure-hunt', rules, 'zh-TW');

    expect(english.sections.map(section => section.id)).toEqual(chapterIds);
    expect(traditionalChinese.sections.map(section => section.id)).toEqual(chapterIds);
    const englishSetup = english.sections.find(section => section.id === 'setup');
    const traditionalChineseSetup = traditionalChinese.sections.find(section => section.id === 'setup');
    expect(englishSetup).toMatchObject({ title: 'Choose two cells for the next player', ordered: true });
    expect(traditionalChineseSetup).toMatchObject({ title: '替下一位玩家選兩格', ordered: true });
    expect(englishSetup.note.list).toHaveLength(3);
    expect(traditionalChineseSetup.note.list).toHaveLength(3);
    expect(rules).toEqual(original);
});
