import { describe, it, expect } from 'vitest';
import { bucketize, BANK_BUCKETS, BANK_BUCKET_PIPS_MAX } from './bankVisibility.js';

describe('bucketize · maps exact counts to discrete ranges', () => {
    it('0 → bucket 0 / "空" / not available', () => {
        const b = bucketize(0);
        expect(b).toEqual({ idx: 0, min: 0, max: 0, label: '空', pips: 0, available: false });
    });

    it('1–4 → bucket 1 / "1-4"', () => {
        expect(bucketize(1).label).toBe('1-4');
        expect(bucketize(4).label).toBe('1-4');
        expect(bucketize(1).pips).toBe(1);
        expect(bucketize(1).available).toBe(true);
    });

    it('5–9 → bucket 2 / "5-9"', () => {
        expect(bucketize(5).label).toBe('5-9');
        expect(bucketize(9).label).toBe('5-9');
        expect(bucketize(9).pips).toBe(2);
    });

    it('10–14 → bucket 3 / "10-14"', () => {
        expect(bucketize(10).label).toBe('10-14');
        expect(bucketize(14).label).toBe('10-14');
        expect(bucketize(14).pips).toBe(3);
    });

    it('15–19 → bucket 4 / "15-19"', () => {
        expect(bucketize(15).label).toBe('15-19');
        expect(bucketize(19).label).toBe('15-19');
        expect(bucketize(19).pips).toBe(4);
    });

    it('20–25 → bucket 5 / "20-25" (dev-deck full range)', () => {
        expect(bucketize(20).label).toBe('20-25');
        expect(bucketize(25).label).toBe('20-25');
        expect(bucketize(25).pips).toBe(5);
    });

    it('clamps anything beyond 25 into the top bucket', () => {
        expect(bucketize(100).label).toBe('20-25');
    });

    it('treats negatives / non-numeric as 0', () => {
        expect(bucketize(-1).idx).toBe(0);
        expect(bucketize(undefined).idx).toBe(0);
        expect(bucketize(NaN).idx).toBe(0);
    });

    it('exposes 6 buckets and a pip max of 5', () => {
        expect(BANK_BUCKETS).toHaveLength(6);
        expect(BANK_BUCKET_PIPS_MAX).toBe(5);
    });
});
