# For Sale feedback localization implementation plan

**Goal:** Apply the approved nine error messages and nine categories of public records in three languages.
**Spec:** `docs/i18n-reviews/022-for-sale-feedback-draft.md`, user-approved `platform/web/i18n-review/for-sale-feedback/copy-draft.json`.
**Architecture:** Reuse existing i18next resources, error descriptors, system-message validation and room history. Engines retain English text fallbacks alongside structured public records. No parsing of old strings.

## Ownership and order

The coordinator owns the shared contract and the coupled server/frontend integration.
After the contract is stable, one bounded implementation task owns For Sale engine
emission and engine tests. A mechanical catalog task may run independently.
No commits or independent review agents before the user's applied-screen review.
The user explicitly changed the workflow to apply first and retain before screenshots.

- [x] Back up affected current files and before screenshots. Preserve user ChatPanel formatting.
- [x] Define and test `games/for-sale/shared/feedback.js`: stable error/record codes, semantic key maps, sanitized public record reader. Structured amounts use $1,000 units, names remain strings/arrays, sale rows become public only on resolution.
- [x] Engine task emits `{text, message:{code,params}}` log entries and coded failures, preserving legacy log strings when loading old state. Initial logs contain game-start and first property reveal. No game-rule changes.
- [x] Add approved dictionaries to existing `for-sale.json` and a frontend formatter using the existing name-list convention. The user delegated the tied-winner exercise, which is implemented and passing.
- [x] Forward safe error codes, deliver validated typed records through existing history, and publish new-game initial records once on start/restart. Preserve legacy strings, other games and restart separators.
- [x] Localize known game errors in useGameState and records in ChatPanel at render time, retaining unknown/legacy fallback and literal nicknames.
- [x] Apply production copy, preserve original screenshots, generate actual three-language before/after links and AST source lines. Verify hidden submissions, locale switching without resetting toasts/history, real error/action flows and replay deduplication.
- [x] Verify all 2,926 tests / 189 files, zero-warning lint, build and browser checks. Update owning docs and provide the applied review gallery.
- [x] User accepted the applied screens and requested the next copy phase first.
- [x] After the full-rule phase, user authorized the two combined Astra reviewers on 2026-11-20.
- [x] Complete and consolidate both review reports in [record 025](../../i18n/reviews/025-for-sale-combined-review.md).

## Review focus

Malformed descriptors must fall back to text and strip unexpected parameters.
No submitted property is public before all players submit. Names containing
commas, `和`, glyph markers or template syntax remain literal. Old string-only
history is not parsed or rewritten. Initial records must not duplicate on rejoin.
The delegated learning exercise is complete in `platform/web/src/i18n/forSaleWinnerNames.test.js`.
ChatPanel contains unrelated user formatting, so later commits must select only localization hunks.
