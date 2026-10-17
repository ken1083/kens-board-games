import { expect, it } from 'vitest';
import { nextMapTarget } from './mapNavigation.js';

const center = { id: 'center', x: 0, y: 0 };
const right = { id: 'right', x: 10, y: 0 };
const diagonal = { id: 'diagonal', x: 4, y: 9 };
const above = { id: 'above', x: 0, y: -10 };
it('prefers positions in the requested direction and does not wrap at edges', () => {
    const targets = [center, right, diagonal, above];
    expect(nextMapTarget(targets, center, 'ArrowRight')).toBe(right);
    expect(nextMapTarget(targets, center, 'ArrowUp')).toBe(above);
    expect(nextMapTarget(targets, right, 'ArrowRight')).toBe(right);
    expect(nextMapTarget(targets, center, 'Tab')).toBe(center);
});
