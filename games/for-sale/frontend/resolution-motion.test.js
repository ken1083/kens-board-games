import { describe, expect, it } from 'vitest';
import { RESOLUTION_KINDS } from '../shared/constants.js';
import { buildResolutionSteps } from './resolution-motion.js';

const propertyByValue = new Map([
    [3, { x: 3, y: 30 }],
    [30, { x: 30, y: 300 }],
]);

const checkByIndex = [
    { x: 10, y: 100 },
    { x: 30, y: 300 },
    { x: 50, y: 500 },
];

const playerById = new Map([
    ['mira', { x: 700, y: 70 }],
    ['jon', { x: 900, y: 90 }],
]);

describe('For Sale resolution motion', () => {
    it('keeps property awards in record order and skips missing endpoints', () => {
        expect(buildResolutionSteps({
            id: 7,
            kind: RESOLUTION_KINDS.PROPERTY_AWARDS,
            awards: [
                { playerId: 'mira', property: 30 },
                { playerId: 'ghost', property: 3 },
                { playerId: 'jon', property: 3 },
                { playerId: 'mira', property: 99 },
            ],
        }, { propertyByValue, checkByIndex, playerById })).toEqual([
            {
                id: '7-0',
                kind: 'property',
                value: 30,
                playerId: 'mira',
                from: { x: 30, y: 300 },
                to: { x: 700, y: 70 },
            },
            {
                id: '7-2',
                kind: 'property',
                value: 3,
                playerId: 'jon',
                from: { x: 3, y: 30 },
                to: { x: 900, y: 90 },
            },
        ]);
    });

    it('sorts sales by property and pairs each sorted award to its check index', () => {
        expect(buildResolutionSteps({
            id: 9,
            kind: RESOLUTION_KINDS.SALE,
            awards: [
                { playerId: 'jon', property: 30, check: 50 },
                { playerId: 'mira', property: 3, check: 10 },
                { playerId: 'jon', property: 15, check: 30 },
            ],
        }, { propertyByValue, checkByIndex, playerById })).toEqual([
            {
                id: '9-0',
                kind: 'check',
                value: 10,
                playerId: 'mira',
                from: { x: 10, y: 100 },
                to: { x: 700, y: 70 },
            },
            {
                id: '9-1',
                kind: 'check',
                value: 30,
                playerId: 'jon',
                from: { x: 30, y: 300 },
                to: { x: 900, y: 90 },
            },
            {
                id: '9-2',
                kind: 'check',
                value: 50,
                playerId: 'jon',
                from: { x: 50, y: 500 },
                to: { x: 900, y: 90 },
            },
        ]);
    });

    it('skips sale steps when a sale anchor is unavailable', () => {
        expect(buildResolutionSteps({
            id: 11,
            kind: RESOLUTION_KINDS.SALE,
            awards: [
                { playerId: 'mira', property: 3, check: 10 },
            ],
        }, {
            propertyByValue,
            checkByIndex: [],
            playerById,
        })).toEqual([]);

        expect(buildResolutionSteps({
            id: 12,
            kind: RESOLUTION_KINDS.SALE,
            awards: [
                { playerId: 'ghost', property: 3, check: 10 },
            ],
        }, {
            propertyByValue,
            checkByIndex,
            playerById,
        })).toEqual([]);
    });
});
