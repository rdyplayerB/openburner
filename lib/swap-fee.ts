// Both price and executable quote requests collect the fee in the sell token.
export const AFFILIATE_FEE_RECIPIENT = '0x084A66020a0CAc73a7161dD473740C82295683Fb';
export const AFFILIATE_FEE_BPS = 88;
export const SWAP_FEE_RATE = (AFFILIATE_FEE_BPS / 100).toFixed(2) + '%';
