import { describe, expect, it } from 'vitest';
import { PHASES, RESOLUTION_KINDS } from '../shared/constants.js';
import {
    buildResolutionSnapshot,
    buildResolutionSteps,
    resolutionWatchdogMs,
    shouldPresentResolution,
} from './resolution-motion.js';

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
    it('admits only a consecutive visible resolution with a frozen snapshot', () => {
        const ready = {
            previousId: 20,
            nextId: 21,
            hasSnapshot: true,
            hidden: false,
            reducedMotion: false,
            active: false,
        };

        expect(shouldPresentResolution(ready)).toBe(true);
        expect(shouldPresentResolution({ ...ready, nextId: 23 })).toBe(false);
        expect(shouldPresentResolution({ ...ready, nextId: 0 })).toBe(false);
        expect(shouldPresentResolution({ ...ready, hidden: true })).toBe(false);
        expect(shouldPresentResolution({ ...ready, reducedMotion: true })).toBe(false);
        expect(shouldPresentResolution({ ...ready, active: true })).toBe(false);
        expect(shouldPresentResolution({ ...ready, hasSnapshot: false })).toBe(false);
    });

    it('derives one total watchdog from the ordered steps', () => {
        expect(resolutionWatchdogMs(3)).toBe(3700);
        expect(resolutionWatchdogMs(6)).toBe(7150);
    });

    it('moves the viewers resolved sale property from the frozen hand to the slot', () => {
        const state = {
            phase: PHASES.SELLING,
            players: [
                { id: 'mira', properties: [3, 18], playedProperty: null },
                { id: 'jon', propertyCount: 2, hasPlayedProperty: false },
            ],
        };
        const resolution = {
            kind: RESOLUTION_KINDS.SALE,
            awards: [
                { playerId: 'mira', property: 18, check: 10 },
                { playerId: 'jon', property: 30, check: 15 },
            ],
        };

        const frozen = buildResolutionSnapshot(state, resolution, 'mira');

        expect(frozen.players[0]).toMatchObject({ properties: [3], playedProperty: 18 });
        expect(frozen.players[1]).toBe(state.players[1]);
        expect(state.players[0]).toMatchObject({ properties: [3, 18], playedProperty: null });
        expect(buildResolutionSnapshot(state, { ...resolution, kind: RESOLUTION_KINDS.PROPERTY_AWARDS }, 'mira')).toBe(state);
    });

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
                sourceIndex: 0,
                from: { x: 10, y: 100 },
                to: { x: 700, y: 70 },
            },
            {
                id: '9-1',
                kind: 'check',
                value: 30,
                playerId: 'jon',
                sourceIndex: 1,
                from: { x: 30, y: 300 },
                to: { x: 900, y: 90 },
            },
            {
                id: '9-2',
                kind: 'check',
                value: 50,
                playerId: 'jon',
                sourceIndex: 2,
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
