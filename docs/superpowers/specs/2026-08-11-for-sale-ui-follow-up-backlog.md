# For Sale UI follow-up backlog

These items are recorded for later design and implementation. They are not yet an approved implementation spec.

## Ready to solve

| ID | Requirement | Status |
| --- | --- | --- |
| FS-UI-01 | Prevent long player names from overflowing the Player Intel container. The final wrap/truncate behavior still needs to be chosen. | Ready for discussion |
| FS-UI-02 | Keep the main board's phase guidance and deck-count information anchored at the top of the board instead of vertically centering it with the cards. | Design approved |
| FS-UI-03 | During Buying, show the current highest bid inside the main board, below the cards, center-aligned. | Design approved |
| FS-UI-04 | Center the cards within the main board. | Design approved |

## Deferred

| ID | Requirement | Status |
| --- | --- | --- |
| FS-UI-05 | Redesign Player Intel after its desired direction is decided. | Deferred — direction TBD |
| FS-UI-06 | Redesign the Check and Property assets after their desired direction is decided. | Deferred — direction TBD |
| FS-UI-07 | Refine visual details such as the background, section ornaments, textures, and colors after structure and assets are settled. | Deferred — do last |

## Suggested batching

1. Handle FS-UI-01 as a small responsive bug fix.
2. Handle FS-UI-02, FS-UI-03, and FS-UI-04 together because they all change the same main-board layout.
3. Revisit FS-UI-05 and FS-UI-06 only after their visual direction is chosen, then finish with FS-UI-07.
