import { describe, it, expect } from 'vitest';
import { scorePlayer, moneyLeft, highestLuxury, endGame } from './scoring.js';

const lux = (v) => ({ id: `lux${v}`, type: 'LUXURY', value: v, green: false });
const prestige = () => ({ id: 'p', type: 'PRESTIGE', green: true });
const passe = () => ({ id: 'passe', type: 'DISGRACE', disgrace: 'PASSE', green: false });
const scandale = () => ({ id: 'scandale', type: 'DISGRACE', disgrace: 'SCANDALE', green: true });

describe('scorePlayer', () => {
    it('sums luxury values', () => {
        expect(scorePlayer({ tableau: [lux(10), lux(8)] })).toBe(18);
    });
    it('prestige doubles per copy', () => {
        expect(scorePlayer({ tableau: [lux(10), lux(8), prestige()] })).toBe(36);       // (10+8)*2
        expect(scorePlayer({ tableau: [lux(10), prestige(), prestige()] })).toBe(40);   // 10*2*2
    });
    it('passe subtracts 5 each (before doubling)', () => {
        expect(scorePlayer({ tableau: [lux(10), passe()] })).toBe(5);                   // 10-5
        expect(scorePlayer({ tableau: [lux(10), passe(), prestige()] })).toBe(10);      // (10-5)*2
    });
    it('scandale halves the total', () => {
        expect(scorePlayer({ tableau: [lux(10), lux(8), scandale()] })).toBe(9);        // 18*0.5
    });
    it('empty tableau scores 0', () => {
        expect(scorePlayer({ tableau: [] })).toBe(0);
    });
});

describe('moneyLeft / highestLuxury', () => {
    it('moneyLeft sums the money array', () => {
        expect(moneyLeft({ money: [1, 2, 25] })).toBe(28);
        expect(moneyLeft({ money: [] })).toBe(0);
    });
    it('highestLuxury returns the top luxury value (0 if none)', () => {
        expect(highestLuxury({ tableau: [lux(3), lux(9), prestige()] })).toBe(9);
        expect(highestLuxury({ tableau: [prestige()] })).toBe(0);
    });
});

describe('endGame', () => {
    it('casts out the single poorest player and they cannot win', () => {
        const s = {
            players: [
                { id: 'A', money: [1, 2], tableau: [lux(10)] },
                { id: 'B', money: [25], tableau: [lux(4)] },
                { id: 'C', money: [20], tableau: [lux(6)] },
            ],
        };
        endGame(s);
        expect(s.phase).toBe('ENDED');
        expect(s.players.find(p => p.id === 'A').castOut).toBe(true);
        expect(s.winnerIds).toEqual(['C']);
    });
    it('casts out ALL players tied for poorest', () => {
        const s = {
            players: [
                { id: 'A', money: [5], tableau: [lux(10)] },
                { id: 'B', money: [5], tableau: [lux(2)] },
                { id: 'C', money: [25], tableau: [lux(1)] },
            ],
        };
        endGame(s);
        expect(s.players.find(p => p.id === 'A').castOut).toBe(true);
        expect(s.players.find(p => p.id === 'B').castOut).toBe(true);
        expect(s.winnerIds).toEqual(['C']);
    });
    it('tiebreak: equal status -> more money wins', () => {
        const s = {
            players: [
                { id: 'A', money: [1], tableau: [lux(8)] },
                { id: 'B', money: [20], tableau: [lux(5)] },
                { id: 'C', money: [25], tableau: [lux(5)] },
            ],
        };
        endGame(s);
        expect(s.winnerIds).toEqual(['C']);
    });
    it('degenerate: everyone tied as poorest -> nobody wins', () => {
        const s = {
            players: [
                { id: 'A', money: [10], tableau: [lux(8)] },
                { id: 'B', money: [10], tableau: [lux(2)] },
            ],
        };
        endGame(s);
        expect(s.allCastOut).toBe(true);
        expect(s.winnerIds).toEqual([]);
    });
    it('marks non-poorest players castOut=false', () => {
        const s = {
            players: [
                { id: 'A', money: [1], tableau: [lux(5)] },
                { id: 'B', money: [25], tableau: [lux(5)] },
                { id: 'C', money: [20], tableau: [lux(5)] },
            ],
        };
        endGame(s);
        expect(s.players.find(p => p.id === 'B').castOut).toBe(false);
        expect(s.players.find(p => p.id === 'C').castOut).toBe(false);
    });
    it('tiebreak: equal status and money -> higher single luxury wins', () => {
        const s = {
            players: [
                { id: 'A', money: [1], tableau: [lux(2)] },        // poorest, out
                { id: 'B', money: [20], tableau: [lux(9)] },       // status 9, money 20, hiLux 9
                { id: 'C', money: [20], tableau: [lux(6), lux(3)] }, // status 9, money 20, hiLux 6
            ],
        };
        endGame(s);
        expect(s.winnerIds).toEqual(['B']);
    });
    it('returns multiple winnerIds when survivors tie on every criterion', () => {
        const s = {
            players: [
                { id: 'A', money: [1], tableau: [lux(4)] },   // poorest, out
                { id: 'B', money: [20], tableau: [lux(7)] },  // status 7, money 20, hiLux 7
                { id: 'C', money: [20], tableau: [lux(7)] },  // identical -> tie
            ],
        };
        endGame(s);
        expect(s.winnerIds).toEqual(['B', 'C']);
    });
});
