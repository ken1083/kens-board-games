# For Sale Rulebook Link Design

## Goal

Let players open the existing IELLO 2020 English For Sale rulebook PDF from the in-game rules panel without leaving the game.

## Design

- Import the existing PDF from the For Sale frontend with Vite's asset URL handling.
- Add the generated URL to the existing `rules.rulebook` metadata before passing the rules to the shared game hub.
- Teach the shared `RulesPanel` to render an optional rulebook link when `rules.rulebook.href` is present.
- Open the link in a new tab with `target="_blank"` and `rel="noopener noreferrer"`.
- Leave games without rulebook metadata unchanged.

## Scope

This change covers the in-game rules panel only. It does not add a PDF viewer, download manager, server route, or links to other games.

## Verification

- Component test: the optional link renders with the expected label, URL, target, and rel attributes.
- Regression test: no link renders when a game has no rulebook URL.
- Frontend lint and production build.
- Browser check: the For Sale rules panel link opens the bundled PDF in a new tab.
