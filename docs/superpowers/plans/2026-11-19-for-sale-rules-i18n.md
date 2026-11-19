# For Sale full-rule localization plan

**Goal:** Localize the six existing rule chapters, brief, source credit and English-PDF label on GameMenu and the in-game reader.
**Approach:** Use the existing `localizeGameRules` adapter and i18next catalogs. Shared game rules retain only stable section IDs, emoji/order and the original PDF file. Text lives once per language in `for-sale.json` under semantic chapter keys.

- [x] Back up the current rule source/catalogs and capture the Chinese original as the before baseline on both reader surfaces.
- [x] Add natural EN/TW catalogs in bounded independent tasks and CN copy with consistent 现金/現金, Property, 观战者/觀戰者. Preserve numeric rules and callout structure.
- [x] Move For Sale shared rule data to structural metadata, extend the adapter without mutating input, and wire the Board reader plus existing GameMenu path. Preserve PDF URL/file, six-chapter order and original document language. Remove superseded briefs and update the source index.
- [x] Complete the PDF-link exercise after explicit user delegation, with the real adapter/catalog.
- [x] Capture actual three-language chapters, including scroll parts for long chapters, plus 300px/desktop checks. Check directory selection, scroll not resetting to the top, open directory and local game selection across locale changes.
- [x] Verify 2,931 tests / 191 files, zero-warning lint, build, browser checks and edit preservation. Update owning docs and provide the actual comparison gallery.
- [x] User accepted the revised applied visual review on 2026-11-20.
- [x] User authorized combined reviewers for this batch and the preceding feedback batch on 2026-11-20.
- [x] Complete and consolidate both review reports in [record 025](../../i18n-reviews/025-for-sale-combined-review.md).

The user postponed reviewers for the previous feedback phase until after this copy phase. Do not launch review agents or commit without instruction. Preserve the mixed user/feature ChatPanel changes from the preceding task. Do not change game rules, socket behavior or PDF contents.
