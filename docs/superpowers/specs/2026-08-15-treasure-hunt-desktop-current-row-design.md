# Treasure Hunt desktop current row

## Goal

Make the desktop full Player Intel panel show the current position across the
full details row, aligned to the left, without changing compact phone, tablet,
or landscape layouts.

## Design

The desktop Player Intel details already use a two-column grid for start and
treasure. Add `col-span-2` to the current-position item so it occupies both
columns and remains left-aligned. Compact Player Intel already has this
behavior and is unchanged.

## Verification

Add a focused render-shape assertion for the desktop current row, then run the
Treasure Hunt UI tests, frontend lint, and production build. Report the active
responsive breakpoints and layout for phone, tablet, landscape, and desktop.
