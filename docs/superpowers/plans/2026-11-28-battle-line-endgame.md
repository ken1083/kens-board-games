# Battle Line endgame implementation plan

**Goal.** Replace the result banner with a dismissible result and flag analysis dialog for players and spectators.

**Design.** Reuse `RankingDialog` and the existing Enter shortcut. Put the result first and let the viewer open the final public cards and ruling for each of the nine flags. Keep the current visual theme and use the established three-language catalogs. The action dock provides the visible reopen button.

**Data.** The engine records the victory condition and decisive flag when known. It records a compact ruling on each claimed flag. The dialog uses public positions for final flag ownership, card faces and formation comparisons. Existing saves can show the position and any victory or comparison it supports. The order in which flags were taken is outside this implementation.

- [x] Add engine and viewer tests for victory type, decisive flag, claim ruling and public-only projection. Keep game actions and records intact.
- [x] Build the two result views and hook them into `Board.jsx`. Test close, reopen, focus return, replay reset and the same result for players and spectators.
- [x] Update the scenario links and UI requirements. Capture winner, draw and flag details in all three languages. Verify narrow portrait and short landscape alongside desktop, then run all tests, lint and build.
