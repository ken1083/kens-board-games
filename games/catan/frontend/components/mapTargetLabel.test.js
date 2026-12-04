import { describe, expect, it } from 'vitest';
import { translate } from '@/i18n/runtime.js';
import { mapTargetPlace } from './mapTargetLabel.js';

const state = {
    map: [
        { q: 0, r: 0, terrain: 'MOUNTAINS', number: 8 },
        { q: 1, r: 0, terrain: 'DESERT', number: null },
        { q: 0, r: 1, terrain: 'FOREST', number: 6 },
        { q: 1, r: -1, terrain: 'FOG', number: null },
    ],
    players: [
        { id: 'me', name: 'Ann', color: 'red', cardCount: 3 },
        { id: 'k', name: 'Ken', color: 'blue', cardCount: 2 },
        { id: 'm', name: 'Mira', color: 'white', cardCount: 1 },
        { id: 'z', name: 'Zed', color: 'orange', cardCount: 0 },
    ],
    // Ken, Mira, Zed (no cards) and the current player all touch (0,0).
    settlements: [
        { q: 0, r: 0, vertex: 0, color: 'blue' },
        { q: 0, r: 0, vertex: 2, color: 'red' },
        { q: 0, r: 0, vertex: 4, color: 'orange' },
    ],
    cities: [{ q: 0, r: 0, vertex: 3, color: 'white' }],
};
const place = (target, locale) => mapTargetPlace(target, state, 'me',
    (key, options) => translate(`catan:${key}`, locale, options), locale);
const aria = (target, locale) => translate('catan:map.targetAria', locale, {
    place: place(target, locale), label: translate(`catan:map.target.${target.kind}`, locale), index: 3, total: 18 });

describe('map target location labels', () => {
    it('names terrain, number and robbable opponents, skipping self and empty hands', () => {
        const robber = { kind: 'robber', q: 0, r: 0 };
        expect(aria(robber, 'zh-CN')).toBe('山脉 8，可偷 Ken 和 Mira，强盗落点 3，共 18 个位置');
        expect(aria(robber, 'zh-TW')).toBe('山脈 8，可偷 Ken 和 Mira，強盜落點 3，共 18 個位置');
        expect(aria(robber, 'en')).toBe('Mountains 8, can rob Ken and Mira, robber hex 3 of 18');
    });

    it('says the desert has no number and no one to rob', () => {
        expect(place({ kind: 'robber', q: 1, r: 0 }, 'zh-CN')).toBe('沙漠，无点数，无人可偷');
        expect(place({ kind: 'robber', q: 1, r: 0 }, 'en')).toBe('Desert, no number, no one to rob');
    });

    it('lists the land hexes around a corner and hides fog numbers', () => {
        // Vertex 1 of (0,0) touches (1,-1) fog and (1,0) desert.
        expect(place({ kind: 'settlement', q: 0, r: 0, vertex: 1 }, 'zh-CN')).toBe('山脉 8、迷雾、沙漠');
        expect(place({ kind: 'city', q: 0, r: 0, vertex: 1 }, 'en')).toBe('Mountains 8, Fog, Desert');
    });

    it('places a road between two hexes or on the coast', () => {
        expect(place({ kind: 'road', q: 0, r: 0, edge: 1 }, 'zh-CN')).toBe('山脉 8 和沙漠 之间');
        expect(place({ kind: 'road', q: 0, r: 0, edge: 4 }, 'zh-TW')).toBe('山脈 8 海邊');
        expect(place({ kind: 'road', q: 0, r: 0, edge: 2 }, 'en')).toBe('Between Mountains 8 and Forest 6');
    });
});
