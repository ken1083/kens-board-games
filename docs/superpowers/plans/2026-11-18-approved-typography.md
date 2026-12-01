# Approved typography and menu hints implementation plan

> Use subagent-driven-development for the independent menu task. The coordinator integrates typography and verifies the complete result. User-required visual review precedes any reviewer dispatch.

**Goal:** Apply the approved system-font hierarchy and persistent menu hints to production React/CSS.

**Architecture:** Reuse current components, semantic i18next keys and native system fonts. Shared font tokens provide platform/language fallbacks. Existing game CSS retains themes, card numerals and intentional emphasis. Render menu hints in React with unique accessible associations for desktop and mobile forms.

**Spec:** `docs/i18n-reviews/017-for-sale-draft.md`, the accepted behavior in `docs/i18n-reviews/018-typography-applied.md`, and the follow-ups in `019-typography-review.md`. Historical candidate screenshots remain under `.browser-check`, and obsolete candidate-only generators were retired after application.

## Constraints and review focus

- Worktree `D:/OnlineGames/.worktrees/bilingual-i18n`, branch `codex/bilingual-i18n`, Node 22.23.5. No new dependencies or downloaded fonts.
- Scope is the approved typography and menu hints. For Sale board-copy migration, game records, errors and full rules stay in the existing subsequent phase.
- Preserve existing dirty edits, particularly `ChatPanel.jsx`. Apply chat input typography through CSS.
- Preserve game themes, shared rules body 15px / 1.75 and headings 18px / 700, For Sale highest bidder 16px / 750 and highest amount 16px / 900.
- Guard internal placeholder clipping, unique hint IDs, accessibility associations, language/input retention and theme inheritance. Test representative 300px, 320px, 390px and desktop layouts.
- No reviewer agents until the user's review of applied screens and separate permission, overriding SDD's automatic review timing. Do not commit without a request.

## Task 1 — React menu hints

- [x] Delegate `GameMenu.jsx`, `GameMenu.test.js` and the three `locales/*/menu.json` files.
- [x] Move each existing placeholder instruction verbatim to a semantic `hint` key. Use the approved short examples for `placeholder`.
- [x] Render helper text below its field with unique desktop/mobile IDs and `aria-describedby`. Preserve controlled input state, existing labels, validation and room requests.
- [x] Apply approved input 16px / 400 / 1.5 and auxiliary 13px styling in the form. Follow the candidate appearance without runtime DOM manipulation.
- [x] Run focused existing tests. Reserve the explicitly named Traditional Chinese hint association test for the user.

## Task 2 — Typography integration

- [x] Coordinator owns `src/typography.css`, `src/main.jsx`, Tailwind font-family configuration, Lobby/Room typography, shared settings/members/keybindings/chrome CSS and For Sale/High Society CSS.
- [x] Move the candidate's exact role values into existing CSS owners, with shared font/role tokens where reused. Use stable components/classes instead of preview attributes.
- [x] Preserve No Thanks' themed fonts and card-face typography. No production preview toolbar, MutationObserver, copy-transform plugin or candidate CSS.
- [x] Update owning UI/copy documentation with approved implemented behavior and narrow scope.

## Task 3 — Applied verification and user handoff

- [x] Reuse the twelve existing scenarios through an isolated review server serving production styles. Only Room fixtures remain isolated.
- [x] Generate actual three-language screenshots and links, source locations, computed role checks, narrow-input measurements and locale/input/panel checks. Clearly mark untranslated game-specific content.
- [x] Run npm test, zero-warning web lint and build. Verify no changes outside task ownership were reverted.
- [x] User accepted the applied scenes and authorized both reviewer agents. Results and follow-ups are in `docs/i18n-reviews/019-typography-review.md`.
