// ─────────────────────────────────────────────────────────────────────────
// Catan · bank-stock bucketing for the `hiddenBank` variant
// ─────────────────────────────────────────────────────────────────────────
// One source of truth for how exact bank counts collapse into discrete
// ranges. The engine uses BUCKETS in getStateForPlayer (so the broadcast
// itself is redacted — no leak via dev tools); the BankCard / BankTradeBody
// use the same labels so tooltip text and stock-availability gating match.
//
// `pips` is the visual fill (0..5) used by the BankCard badge for the
// "filled-pips" indicator. `available` distinguishes "empty" (bucket 0)
// from "we know there's some, count hidden" — bank-trade UX gates on it.

export const BANK_BUCKETS = [
    { idx: 0, min: 0,  max: 0,  label: '空',     pips: 0, available: false },
    { idx: 1, min: 1,  max: 4,  label: '1-4',   pips: 1, available: true  },
    { idx: 2, min: 5,  max: 9,  label: '5-9',   pips: 2, available: true  },
    { idx: 3, min: 10, max: 14, label: '10-14', pips: 3, available: true  },
    { idx: 4, min: 15, max: 19, label: '15-19', pips: 4, available: true  },
    { idx: 5, min: 20, max: 25, label: '20-25', pips: 5, available: true  },
];

/** Collapse an exact count into a bucket. Values > 25 fall into the last bucket. */
export function bucketize(n) {
    const v = Number.isFinite(n) ? n : 0;
    if (v <= 0) return BANK_BUCKETS[0];
    for (const b of BANK_BUCKETS) {
        if (v >= b.min && v <= b.max) return b;
    }
    return BANK_BUCKETS[BANK_BUCKETS.length - 1];
}

/** Total number of pips used by the visual indicator. */
export const BANK_BUCKET_PIPS_MAX = 5;
