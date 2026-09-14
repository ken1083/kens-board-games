import { expect, test } from 'vitest';
import { hiddenHandEdges } from './HandScroll';

test('hand hints track both axes, scroll endpoints and fractional rounding', () => {
    const row = { scrollLeft: 0, clientWidth: 300, scrollWidth: 500 };
    expect(hiddenHandEdges(row, false)).toBe('right');
    expect(hiddenHandEdges({ ...row, scrollLeft: 80 }, false)).toBe('left right');
    expect(hiddenHandEdges({ ...row, scrollLeft: 199.5 }, false)).toBe('left');
    expect(hiddenHandEdges({ ...row, scrollWidth: 300 }, false)).toBe('');
    expect(hiddenHandEdges({ scrollTop: 0, clientHeight: 100, scrollHeight: 250 }, true)).toBe('bottom');
    expect(hiddenHandEdges({ scrollTop: 60, clientHeight: 100, scrollHeight: 250 }, true)).toBe('top bottom');
    expect(hiddenHandEdges({ scrollTop: 150, clientHeight: 100, scrollHeight: 250 }, true)).toBe('top');
});
