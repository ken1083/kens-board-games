# For Sale board localization implementation plan

**Goal:** Apply the already-reviewed board copy in English, Simplified Chinese and Traditional Chinese through production i18next resources.

**Spec:** `docs/i18n-reviews/017-for-sale-draft.md` and `platform/web/i18n-review/for-sale/copy-draft.json`. Typography/menu work is committed as 865a990, 7bab702 and d8b0668.

**Approach:** One bounded implementation agent owns Board, dictionaries, resource registration and focused unit tests. Coordinator owns browser verification, learning exercise integration and documentation. User review of applied screens comes before asking for the two reviewers.

## Constraints

- Worktree `D:/OnlineGames/.worktrees/bilingual-i18n`, branch `codex/bilingual-i18n`. Node22.23.5. No dependencies, font downloads, route, action payload or engine changes.
- Use the existing `useCopy` API with a game namespace `for-sale`, semantic grouped keys and named interpolation parameters. Preserve reviewed wording. Avoid locale conditionals in components.
- Match the approved draft UI follow-ups: ring badge stays anchored, buying status shows Bid amount or Waiting, compact Deck · N, highest-bidder prefix removed while accessible text remains complete. Keep 16px/750 bidder and 16px/900 amount.
- Translate visible and accessible board copy, cards, control states, ranking dialog, spectator and missing-data fallback. Full game records, rule errors and full rulebook remain deferred.
- Keyboard help's references to visible controls must match the approved translated button labels. Game rules, authoritative state, privacy projection and keyboard actions remain unchanged.
- Preserve unrelated dirty ChatPanel.jsx and the local untracked `disabled` file. No commits during implementation. Resource pressure requires sequential local checks, not parallel full tests/build/browser runs.

## Tasks

- [x] Agent implements board/resources/tests using the dedicated brief.
- [x] Coordinator integrates the hidden-card test after the user explicitly requests a worked example.
- [x] Production browser check covers thirteen three-language states with scenario links and JSON source positions.
- [x] Twelve locale checks preserve selected property, bid, pending feedback and ranking-panel state. Forty-eight screenshots include the rare-state and viewport checks.
- [x] All 2,902 tests, zero-warning lint, build and browser checks pass with sequential resource limits.
- [x] User approved the applied screens and authorized the two reviewer agents on 2026-11-19.
- [x] Complete independent omission and copy reviews, then report findings before changing reviewed wording.
- [x] Apply the user's approved items 1, 2, 4, 5 and optional Traditional Chinese wording, keeping item 3 unchanged.
- [x] Repair and run both maintained browser scripts. Refresh actual screenshots/source positions and verify all 2,908 tests, lint and build.

## Review focus

Hidden submitted values must stay absent from labels and DOM, nicknames remain literal, translated text must not change machine values or action legality, English plurals remain correct, and a language change must not reset gameplay state. Existing server projections are unchanged and still tested.
