# Room copy implementation plan

The user accepted the revised three-language Room screenshots on 2026-11-09.
The approved wording and source inventory are in the Room draft record. Work in
`codex/bilingual-i18n`. Keep the independent omission and language reviews gated
by the user's separate permission.

1. Move approved copy into the existing i18next catalogs. Keep `room:settings`
   for existing callers and use `room:configuration.*` for Room setting controls.
   Put game-specific settings under `games:<game>.roomSettings`, keyed by the
   existing variant and option values. Keep full rulebooks and game chat in their
   own batches. Check locale parity and interpolation against the approved copy.
2. Render the approved strings in Room and Dialog. Keep names as arrays until
   rendering. Store semantic descriptors in error/notice state and use existing
   locale context for updates. Keep Room membership, settings, and start guards
   and the existing socket payloads. The name-list regression test is reserved
   for the user in `platform/web/src/i18n/roomNameLists.test.js`.
3. For Room request failures and the associated menu entry errors, add stable
   codes and parameters where the server only returns prose. Keep the legacy
   error field for existing consumers. Map known responses to approved frontend
   copy and preserve legacy fallback behavior for unknown responses. The two
   separately previewed rejoin failure paths use the same copy key.
4. Keep the 5190 scenario runner for isolated browser verification of the actual
   Room and Dialog code. Update its screenshot and source index to point at the
   production translations. Verify the current screenshots, locale continuity,
   real socket contracts in tests, and the full test/lint/build checks. Report
   any remaining gaps before asking to start independent review.
