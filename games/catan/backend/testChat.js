// Test helper: the legacy text of each chat entry. Every descriptor the engine emits must pass the
// shared schema, so each engine test that reads chat also checks its records.
import { readCatanRecord } from '../shared/feedback.js';

export const chatText = entries => (entries || []).map(entry => {
    if (typeof entry === 'string') return entry;
    if (!readCatanRecord(entry.message)) throw new Error(`Invalid Catan record: ${JSON.stringify(entry.message)}`);
    return entry.text;
});
