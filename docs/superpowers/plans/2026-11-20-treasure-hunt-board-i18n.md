# Treasure Hunt board localization

Continue T5 in the existing bilingual worktree. Apply the first Treasure Hunt
batch directly after saving the current sources and screenshots. Use the
existing `useCopy` hook and a `treasure-hunt` namespace. Whole prompts and
accessible labels belong in the catalogs. Keep coordinates, player names,
phase IDs, actions and the authoritative visibility rules intact.

- Cover setup, turn prompts, player information, cell labels and tooltips,
  end-game rankings and board fallbacks. Reuse shared loading and lobby labels.
- Check existing opening, partial setup, active/waiting turns, moving,
  spectator and terminal scenes. Exercise 2 and 3 players, personal selection,
  300px and desktop, and locale changes with a selection or ranking still open.
- Provide the four-column before/zh-CN/zh-TW/en gallery with source lines and
  resizable scenario links. Ask before independent review after user inspection.

Later batches cover engine rejections and player-facing state messages,
including setup progress, blocked paths, deadlock and winners, then the six
full rule chapters and credit. Shared menu/room/shortcuts are already localized.
Developer-only diagnostics and scenario toolbar copy are separate.
