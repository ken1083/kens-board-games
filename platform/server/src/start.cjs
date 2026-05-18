// CJS bootstrap. The server itself is ESM (see index.js), but ESM static
// imports are hoisted above any in-file top-level code, so an
// `uncaughtException` handler in index.js would register too late to surface
// import-time failures. This file registers the handler first, THEN
// dynamic-imports the ESM entry — guaranteeing the hint fires on missing
// dependencies (the common case after a fresh clone without `npm install`).

process.on('uncaughtException', (err) => {
    if (err && (err.code === 'MODULE_NOT_FOUND' || err.code === 'ERR_MODULE_NOT_FOUND')) {
        console.error('\n❌ Missing server dependency: ' + err.message);
        console.error('   Run `npm install` at the repository root, then retry.\n');
        process.exit(1);
    }
    throw err;
});

import('./index.js')
    .then((mod) => mod.start())
    .catch((err) => {
        if (err && (err.code === 'MODULE_NOT_FOUND' || err.code === 'ERR_MODULE_NOT_FOUND')) {
            console.error('\n❌ Missing server dependency: ' + err.message);
            console.error('   Run `npm install` at the repository root, then retry.\n');
            process.exit(1);
        }
        throw err;
    });
