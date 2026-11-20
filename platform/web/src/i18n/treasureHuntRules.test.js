import { expect, it } from 'vitest';
import { rules } from '../../../../games/treasure-hunt/shared/rules.js';
import { localizeGameRules } from './gameCopy.js';

it('translates the setup chapter while retaining its ID and structure', () => {
    const original = structuredClone(rules);
    const chapterIds = original.sections.map(section => section.id);
    const english = localizeGameRules('treasure-hunt', rules, 'en');
    const traditionalChinese = localizeGameRules('treasure-hunt', rules, 'zh-TW');

    expect(english.sections.map(section => section.id)).toEqual(chapterIds);
    expect(traditionalChinese.sections.map(section => section.id)).toEqual(chapterIds);
    expect(english.sections.find(section => section.id === 'setup')).toMatchObject({
        title: 'Secretly choose cells for the next player', ordered: true,
    });
    expect(traditionalChinese.sections.find(section => section.id === 'setup')).toMatchObject({
        title: '同時替下一位玩家秘密選點', ordered: true,
    });
    expect(rules).toEqual(original);
});
