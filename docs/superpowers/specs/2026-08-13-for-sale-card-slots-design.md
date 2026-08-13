# For Sale Card Slots Design

## Goal

Simplify the Selling-phase played-card area so it reads as a row of player names and card slots, without a surrounding panel or redundant empty-state text.

## Structure

- Keep `SellingPlayStrip` in its current position between the offer board and the hand/action area.
- Remove the visible section heading.
- Remove the section-level background, border, radius, shadow, and panel padding.
- Each player entry contains a centered player name followed by one card slot.
- The dashed border belongs only to the card slot, not to the player name or the combined player entry.
- An unplayed slot stays visually empty. It does not render `Waiting` or another placeholder label.

## Overflow and Responsive Behavior

- Reuse the player-intel name behavior: constrain the name to its entry width, center it, keep it on one line, and allow horizontal scrolling when the name is too long.
- Keep the existing responsive holder grid so the slots adapt across desktop and mobile without introducing a second horizontal scrolling region.
- Preserve compact property-card sizing at the existing mobile breakpoint.

## Game State and Accessibility

- The local player continues to see their submitted property face.
- Other players continue to show only the hidden card back before resolution.
- During public sale resolution, all resolved property faces remain visible and the active property still enlarges.
- Keep the existing holder `aria-label` values, including the unplayed state, so removing visible `Waiting` does not remove screen-reader state information.
- No server state, redaction, Socket.IO, action availability, animation order, or timing changes are included.

## Verification

- Update the focused Board rendering test to prove the heading and visible `Waiting` text are absent while safe holder labels and hidden-card redaction remain.
- Add focused CSS assertions for the borderless section, slot-only dashed border, and scrolling centered player names.
- Run the For Sale Board test, full test suite, zero-warning frontend lint, and the existing `resolution-motion` browser scenario at desktop and mobile widths.
