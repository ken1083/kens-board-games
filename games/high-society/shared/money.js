// Engine values stay in thousands; only presentation expands the amount.
export const formatAmount = value => (value * 1000).toLocaleString('en-US');
