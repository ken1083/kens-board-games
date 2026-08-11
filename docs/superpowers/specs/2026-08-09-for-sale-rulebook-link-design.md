# For Sale Rulebook Link Design

## Goal

Make the existing IELLO 2020 English For Sale rulebook easy to find from both
the pre-game Game Menu rules view and the in-game rules panel.

## Current context

The PDF already lives at
`games/for-sale/For-Sale_Rulebook_EN_IELLO_2020.pdf`. The For Sale board already
imports it as a Vite asset URL and passes that URL to the shared in-game
`RulesPanel`. The Game Menu reuses the same `gameDef.rules` data but currently
renders only the brief, rule sections, and source note, so its `rulebook.file`
metadata is not actionable.

## Design

- Keep the existing PDF and Vite `?url` asset handling.
- Reuse the For Sale asset URL in `GameMenu.jsx` and add it to the local
  `rules.rulebook` object without mutating the registry data.
- Render one semantic anchor card in the shared `RulesSection`, before the
  numbered rule cards. Because `RulesSection` is used by both responsive
  layouts, the card appears on desktop and mobile without duplicate markup.
- Use the copy `Click here to read the IELLO 2020 English rulebook (PDF)` in
  both the Game Menu and in-game card.
- Open the PDF in a new tab with `target="_blank"` and
  `rel="noopener noreferrer"`. Keep the existing conditional behavior so games
  without a rulebook URL render no link.
- Preserve the current React/Vite/Tailwind stack, routes, game rules, socket
  behavior, and For Sale theme. No viewer, server route, download manager, or
  new dependency is needed.

## Data flow and states

`GameMenu` imports the static PDF URL only for the For Sale game, merges it into
the existing rulebook metadata, and renders the link card when that URL exists.
The For Sale board continues to pass its imported URL through `GameHub` to
`RulesPanel`. A missing URL leaves the optional card absent, matching the
existing behavior for other games. The anchor's native focus and browser link
behavior provide keyboard access and a clear failure boundary if the asset is
unavailable.

## Scope

This change updates the Game Menu card and standardizes the existing in-game
card copy. It does not add a PDF viewer, server endpoint, persistence change,
or rulebook links to other games.

## Verification

- Add a Game Menu test that proves a supplied For Sale rulebook URL renders as a
  new-tab link with the requested copy.
- Keep the existing RulesPanel tests for URL, target, rel, and no-URL behavior,
  updating the expected label only.
- Run the focused tests first, then the full test suite and frontend lint.
- Run the production build to verify the PDF asset is bundled.
- Use the existing browser/dev verification path to confirm the card is visible
  in the Game Menu and the in-game rules panel opens the bundled PDF in a new
  tab.
