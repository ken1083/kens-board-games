# For Sale Frontend Layout and Interaction Design

## Scope

Define the first-pass in-game layout and interaction model for For Sale on computer and mobile. The immediate deliverable is an updated standalone draft at `games/for-sale/layout-draft.html`; production integration comes after that draft is approved.

This pass intentionally defers final card illustrations, wood texture, animation polish, typography tuning, and exact color tuning.

## Direction

Use a light physical-tabletop presentation: beige surfaces, light wooden framing, and cards arranged as objects on a table. Keep the structure clear enough to play without decorative detail.

The previously explored compact-dashboard direction is discarded.

## Layout

### Computer

- Keep the phase, room information, and secondary controls in a narrow top bar.
- Place player summaries around the upper edge of the play area.
- Make the current property or check offer the visual center of the table.
- Keep the local player's hand and action area along the bottom.

### Mobile

- Stack status, players, table, hand, and actions vertically.
- Make opponent summaries horizontally scrollable.
- Make the local hand a horizontally scrollable row; do not use an overlapping fan.
- Raise and outline the selected property card.
- Keep the active action area fixed at the bottom.

## Buying Phase

- Show a bid stepper as `- / amount / +`.
- Default the amount to the current highest bid plus one and prevent values above the player's available coins.
- Show exactly two action buttons: `Bid` and `Pass`.
- Clicking either button sends the action immediately; there is no confirmation step or modal.
- Disable both buttons while waiting for the server's authoritative response.
- When it is another player's turn, replace the action controls with `Waiting for [player]...` instead of showing disabled buttons.

Example: with a highest bid of 6, the stepper starts at 7. Clicking `Bid` sends 7 and locks `Bid` and `Pass` until updated state arrives.

## Selling Phase

- Replace the buying controls with one `Play Card` button.
- Disable `Play Card` until the player selects a property from their hand.
- Clicking `Play Card` sends the selected property immediately and locks the control until the server responds.
- The submitting player continues to see their chosen property after submission.
- Other players see only a card back and a submitted status until everyone has submitted.
- Once all submissions are present, reveal all properties together, pause briefly, and then show each property-to-check pairing.

Example: selecting property 24 raises and outlines that card. Clicking `Play Card` submits 24; the owner still sees 24 while opponents see a card back.

## Server and Error States

The server remains authoritative. Pending UI state only prevents duplicate input; it does not predict or finalize a result locally.

If the server rejects an action:

- Unlock the relevant controls.
- Preserve the current bid amount or selected property.
- Show a short inline message immediately above the action area.

Example: a rejected bid can show `Bid must be higher than 8` while leaving the entered amount available for correction.

## Standalone Draft

The draft will include:

- Computer and mobile preview toggles.
- Buying and selling phase toggles.
- The approved layout for each phase.
- Simple selection and button states sufficient to communicate the interaction.

It will not connect to Socket.IO, implement game rules, or add final visual assets.

## Production Verification

When the approved draft is later integrated into the React frontend:

- Reuse the existing shared events and authoritative redacted game state.
- Verify buying and selling payloads against the server handlers and tests.
- Add focused UI checks for direct submission, pending-button locking, waiting state, selection, reveal privacy, and rejected-action recovery.
- Run the repository test suite, zero-warning frontend lint, and browser verification through an existing development scenario.
