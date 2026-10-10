import { expect, it } from 'vitest';
import { searchRuleSections } from './rulesMockupSearch.js';

it('searches authored rule text, including nested lists, notes and examples', () => {
    const sections = [
        { title: '建造', list: [{ text: '城市', list: ['**3 矿** + 2 麦'] }], note: '替换村庄', examples: ['花费资源'] },
        { title: '回合', body: 'ROLL', ordered: true },
    ];
    for (const query of ['3 矿', '替换', '资源']) expect(searchRuleSections(sections, query)).toEqual([sections[0]]);
    expect(searchRuleSections(sections, ' roll ')).toEqual([sections[1]]);
    expect(searchRuleSections(sections, 'ordered')).toEqual([]);
    expect(searchRuleSections(sections, '   ')).toBe(sections);
});

it('searches structured note body and nested lists without indexing object metadata', () => {
    const sections = [
        { title: '库存', note: { body: '先发**普通资源**', list: [{ text: '金矿', list: ['剩余库存'] }] } },
        { title: '注意', note: { list: ['不能立即使用'] } },
    ];
    for (const query of ['普通资源', '金矿', '剩余']) expect(searchRuleSections(sections, query)).toEqual([sections[0]]);
    expect(searchRuleSections(sections, '立即')).toEqual([sections[1]]);
    expect(searchRuleSections(sections, 'object')).toEqual([]);
});
