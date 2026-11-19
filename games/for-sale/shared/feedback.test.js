import { describe, expect, it } from 'vitest';

describe('For Sale public feedback contract', () => {
    it('exposes stable codes and sanitizes without retaining aliases', async () => {
        const { FOR_SALE_RECORD_CODES: codes, FOR_SALE_ERROR_CODES: errors, FOR_SALE_ERROR_KEYS: keys, readForSaleRecord: read } = await import('./feedback.js');
        expect(errors.INVALID_BID).toBe('for_sale_invalid_bid');
        expect(keys[errors.INVALID_BID]).toBe('errors.invalidBid');
        const rows = [{ name: 'Lee, 和 {{name}}', property: 30, amount: 15, secret: 17 }];
        const result = read({ code: codes.SALE_RESULTS, params: { rows, secret: 12 }, secret: 3 });
        expect(result).toEqual({ code: 'forSaleSaleResults', params: { rows: [{ name: 'Lee, 和 {{name}}', property: 30, amount: 15 }] } });
        rows[0].property = 2;
        expect(result.params.rows[0].property).toBe(30);
        expect(read({ code: codes.GAME_STARTED, params: { secret: 30 } })).toEqual({ code: codes.GAME_STARTED });
    });

    it('rejects malformed public descriptors rather than parsing legacy text', async () => {
        const { FOR_SALE_RECORD_CODES: codes, readForSaleRecord: read } = await import('./feedback.js');
        for (const value of [null, 'Game started.', {}, { code: 'unknown' }, { code: { toString: null } },
            { code: codes.WINNER, params: { name: '  ' } },
            { code: codes.PROPERTIES_REVEALED, params: { properties: [31] } },
            { code: codes.PROPERTIES_REVEALED, params: { properties: Array(3) } },
            { code: codes.CHECKS_REVEALED, params: { checks: [] } },
            { code: codes.CHECKS_REVEALED, params: { checks: [0, 1, 15] } },
            { code: codes.CHECKS_REVEALED, params: { checks: [0, 2, 16] } },
            { code: codes.CHECKS_REVEALED, params: { checks: Array(7).fill(1) } },
            { code: codes.BID_PLACED, params: { name: '', amount: 1 } },
            { code: codes.BID_PLACED, params: { name: 'A', amount: Number.MAX_SAFE_INTEGER } },
            { code: codes.BID_PLACED, params: { name: 'A', amount: '1' } },
            { code: codes.PLAYER_PASSED, params: { name: 'A', property: 1, refund: -1, paid: 0 } },
            { code: codes.PROPERTY_WON, params: { name: 'A', property: 1.5, paid: 0 } },
            { code: codes.SALE_RESULTS, params: { rows: [{ name: 'A', property: 1 }] } },
            { code: codes.SALE_RESULTS, params: { rows: [{ name: 'A', property: 1, amount: 1 }] } },
            { code: codes.TIED_WINNERS, params: { names: ['A'] } }]) expect(read(value)).toBeNull();
    });

    it('accepts every public record schema with literal names and copied arrays', async () => {
        const { readForSaleRecord: read } = await import('./feedback.js');
        const samples = [
            { code: 'forSaleGameStarted' },
            { code: 'forSaleSellingStarted' },
            { code: 'forSalePropertiesRevealed', params: { properties: [1, 15, 30] } },
            { code: 'forSaleBidPlaced', params: { name: ' {{A}} 和 B, Jr ', amount: 3 } },
            { code: 'forSalePlayerPassed', params: { name: 'A', property: 1, refund: 1, paid: 2 } },
            { code: 'forSalePropertyWon', params: { name: 'B', property: 30, paid: 3 } },
            { code: 'forSaleChecksRevealed', params: { checks: [0, 2, 15] } },
            { code: 'forSaleSaleResults', params: { rows: [{ name: 'A', property: 1, amount: 0 }] } },
            { code: 'forSaleWinner', params: { name: 'A' } },
            { code: 'forSaleTiedWinners', params: { names: ['Lee, Jr', '{{B}} 和 C'] } },
        ];
        for (const sample of samples) {
            const result = read(sample);
            expect(result).toEqual(sample);
            for (const [key, value] of Object.entries(sample.params ?? {})) {
                if (Array.isArray(value)) expect(result.params[key]).not.toBe(value);
            }
        }
    });
});
