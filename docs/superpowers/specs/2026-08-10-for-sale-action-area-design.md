# For Sale Action Area Design

## Scope

Refine the existing For Sale action dock without changing game rules, server authority, pending-action locking, or the desktop 70/30 Hand/Play split.

## Structure

The dock contains two stable sections:

- **Hand:** heading reads `Your hand · N properties · M checks`, followed by the player's property cards.
- **Play:** heading reads `Your play`, followed by controls and a live status line.

The two headings align on desktop. On mobile, Hand stacks above Play.

`Your hand` remains the muted uppercase label. The property count is larger and bold in the existing wood-brown palette; the check count uses the existing sage-green palette. Singular labels are used for a count of one.

## Buying Controls

The bid selector is one five-part row:

`MIN | − | amount | + | MAX`

- The amount stays visually centered.
- `MIN` sets the amount to the current legal minimum.
- `MAX` sets the amount to the current legal maximum.
- `−` and `+` change the amount by one within those limits.
- Bid and Pass remain a second row.
- Status remains a third row below the buttons.

For example, with a legal range of 6–18, MIN selects 6, MAX selects 18, and the amount cannot move outside that range.

When it is another player's turn, the selector and Bid/Pass buttons remain visible but disabled; only the status changes to `Waiting for <player>…`. While an action awaits the server, the same controls remain disabled and status shows `Waiting for server…`.

## Selling Controls

The Play section keeps the same heading and stable position. Buying controls are replaced by the existing full-width `Play Card` action and its status text. Property selection behavior is unchanged.

## Responsive Behavior

- Desktop: Hand uses 70% and Play uses 30% of the dock.
- Mobile: Hand and Play stack vertically. Buying Play uses three rows below its heading: selector, Bid/Pass, and status.
- Ten property cards remain visible without horizontal scrolling at the existing tested mobile width.

## Accessibility And Verification

- MIN and MAX are real buttons with accessible names and normal keyboard focus.
- Disabled state remains native `disabled` behavior.
- Existing live status announcements remain in place.
- Focused frontend tests cover MIN/MAX actions and persistent off-turn controls.
- Run the full test suite, zero-warning frontend lint, production build, and browser checks at desktop and mobile widths.

## Handoff

After implementation, provide a concise customization guide identifying the relevant JSX and CSS selectors and explaining the effect of layout, color, spacing, sizing, and grid properties so the user can adjust the action area manually.
