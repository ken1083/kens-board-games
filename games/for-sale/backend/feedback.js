import { ERRORS } from '../shared/constants.js';
import { FOR_SALE_ERROR_CODES, readForSaleRecord } from '../shared/feedback.js';

export const failure = key => ({ error: ERRORS[key], code: FOR_SALE_ERROR_CODES[key] });

export function publicRecord(text, code, params) {
    return { text, message: readForSaleRecord({ code, params }) };
}
