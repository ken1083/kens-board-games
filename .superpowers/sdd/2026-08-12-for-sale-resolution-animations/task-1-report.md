Task 1 report: publish factual, public resolution records

Implementation
- Added `games/for-sale/backend/resolution.js` with `recordResolution(gameState, kind, awards)`. It only mutates `resolutionId` and `lastResolution`, and clones each award object before storing it.
- Added `RESOLUTION_KINDS` to `games/for-sale/shared/constants.js` with `PROPERTY_AWARDS` and `SALE`.
- Initialized `resolutionId: 0` and `lastResolution: null` in `games/for-sale/backend/engine.js`.
- Updated `games/for-sale/backend/buying.js` so every `handlePass` records factual property awards:
  - a normal pass records the low property award immediately;
  - the final pass collects the low award, appends the winner's high award in actual award order, and writes one combined resolution record.
- Updated `games/for-sale/backend/selling.js` so sale resolution records are published from `lastSale` after `lastSale` is built and before `playedProperty` values are cleared.
- Left `games/for-sale/backend/visibility.js` unchanged because it already forwards `lastResolution` as part of public state by copying the non-deck top-level fields unchanged.

Files changed
- Created: `games/for-sale/backend/resolution.js`
- Modified: `games/for-sale/shared/constants.js`
- Modified: `games/for-sale/backend/engine.js`
- Modified: `games/for-sale/backend/buying.js`
- Modified: `games/for-sale/backend/selling.js`
- Modified: `games/for-sale/backend/engine.test.js`
- Modified: `games/for-sale/backend/buying.test.js`
- Modified: `games/for-sale/backend/selling.test.js`
- Modified: `games/for-sale/backend/visibility.test.js`

Tests added/updated
- Engine initialization now asserts `resolutionId === 0` and `lastResolution === null`.
- Engine player-view coverage now asserts a public `lastResolution` record is returned unchanged.
- Buying tests now cover:
  - ordinary pass records resolution id 1 with one property award;
  - final pass sequence records resolution id 2 with low award first, high award second.
- Selling tests now cover sale resolution id 1 and assert `lastResolution.awards` matches `lastSale`.
- Visibility tests now include `resolutionId`/`lastResolution` fixture data and assert a factual property-award resolution stays visible without redaction changes.

RED evidence
- Ran:
  `npx.cmd vitest run games/for-sale/backend/engine.test.js games/for-sale/backend/buying.test.js games/for-sale/backend/selling.test.js games/for-sale/backend/visibility.test.js`
- Result: failed as expected before implementation.
- Relevant failures:
  - missing `resolutionId` / `lastResolution` on initialized state;
  - missing `RESOLUTION_KINDS`;
  - no resolution records written from buying or selling resolution paths.

GREEN evidence
- Re-ran the same focused command after implementation:
  `npx.cmd vitest run games/for-sale/backend/engine.test.js games/for-sale/backend/buying.test.js games/for-sale/backend/selling.test.js games/for-sale/backend/visibility.test.js`
- Result: 4 test files passed, 33 tests passed, exit code 0.

Self-review
- Server authority preserved: this change only publishes factual records already derived on the authoritative backend.
- Hidden-information redaction preserved: award records contain only public facts (`playerId`, `property`, `check`) and the public-state redaction path already leaves those top-level facts untouched.
- No new event, timing, wait, or rules changes were introduced.
- The change is minimal and stays on the shared backend paths that later frontend animation work can consume.

Concerns
- None functionally from the focused scope.
- Git reported line-ending warnings (`LF` -> `CRLF`) on touched files; no content-level issue was introduced, but those warnings remain environment-local.
