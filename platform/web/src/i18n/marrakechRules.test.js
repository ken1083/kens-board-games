import { expect, it } from 'vitest';
import { rules } from '../../../../games/marrakech/shared/rules.js';
import { localizeGameRules } from './gameCopy.js';

it('explains exact payment and bankruptcy in the same chapter across languages', () => {
    const english = localizeGameRules('marrakech', rules, 'en').sections.find(chapter => chapter.id === 'payment');
    const traditionalChinese = localizeGameRules('marrakech', rules, 'zh-TW').sections.find(chapter => chapter.id === 'payment');

    expect(english?.title).toBe('Pay for landing on an opponent’s rug');
    expect(traditionalChinese?.title).toBe('落在對手的地毯上時付款');
    expect(english.callouts[0].note).toContain('0 dirhams left');
    expect(english.callouts[0].note).toContain('only if you can’t pay in full');
    expect(traditionalChinese.callouts[0].note).toContain('剩下 0 迪拉姆');
    expect(traditionalChinese.callouts[0].note).toContain('只有付不清才會破產');
});
