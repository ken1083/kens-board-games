# Shared game feedback and system messages

The user approved the two batches for a combined omission and copy review.
The worktree is `D:/OnlineGames/.worktrees/bilingual-i18n`. The reviews compare
the working changes with `43da2cf`.

The implementation covers the 18 shared feedback scenarios and the host restart
and legacy player-return records. Full system sentences end with `。` in both
Chinese locales and `.` in English. The requirement is recorded in
[copy style](../../copy-style.md).

The post-fix implementation verification passed 2,886 tests across 185 files,
zero-warning frontend lint and the production build. The build retains the
previously accepted chunk-size advisory. Browser checks produced 54 shared
feedback screenshots and 18 system-message screenshots. Their scripts and
entry points are recorded in [Dev Scenarios](../../dev-scenarios.md).

## Copy review

The reviewer used `gpt-6.2-astra` with low reasoning effort. The earlier
`gpt-6-astra` review attempt failed at the model usage limit and produced no
usable findings.

The user approved both wording changes and the optional Chinese refinement.
The user then removed the comma from the Simplified Chinese unavailable-page
instruction. Its final text is `请返回大厅选择其他游戏。`.

- Site bootstrap fails before the router mounts, including when opening the
  lobby. Use a route-neutral sentence instead of saying the game could not
  start. The current string is `common:gameFeedback.bootstrapFailed`.
- The unavailable-game page repeats its title in the body. Add a page-specific
  recovery instruction and keep the complete room error for standalone use.

The reviewer also suggested optional Chinese refinement of
`common:gameFeedback.errors.invalid_action` to avoid repeating the word for
an action.

The before and after review screenshots are available in
`.browser-check/shared-feedback-review/index.html`. The approved wording is
now in the formal catalogs. Current screenshots and file locations are in
`.browser-check/game-feedback-applied/index.html`.

The reviewer checked the source for each new string and its trigger, and
visually sampled the Traditional Chinese unavailable page, Traditional Chinese
chat history and English multiple-player offline banner.

## Omission review

The reviewer used `gpt-6.2-astra` with medium reasoning effort and found two
source-verified recovery defects. Its independent browser attempt timed out
before reaching the reproduction. The coordinator added these cases to the
existing browser check.

- An acknowledgement with `success: false` could be discarded if no
  `REJOIN_FAILED` event accompanied it. The hook now displays the existing
  translated room-request failure.
- The recovery callback was registered only after the first successful
  acknowledgement. The hook now registers it when mounting. If the transport
  is disconnected, the central connection handler starts the request. This
  avoids queuing a duplicate initial request and permits recovery after a
  disconnect before the first acknowledgement. Obsolete callbacks are ignored.

Focused hook tests cover the rejected acknowledgement, the early disconnect,
obsolete callbacks, and one initial request from a disconnected mount. The
browser gallery includes the new acknowledgement-only and early-disconnect
cases as items 17 and 18.

The omission reviewer confirmed both fixes by checking the source and test
cases. Its follow-up did not independently rerun the browser checks.
