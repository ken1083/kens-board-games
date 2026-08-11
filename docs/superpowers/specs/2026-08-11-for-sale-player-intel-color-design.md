# For Sale Player Intel Color Design

## Scope

Update only the existing For Sale `PlayerStrip` visual styling. Preserve the
current ring geometry, player order, spacing, labels, counts/status markup,
responsive behavior, accessibility attributes, game rules, and server state.
Do not redesign the main board or Check card form in this pass.

## Approved direction

Use the B “sage tabletop” palette from the color-only mockup:

| Token | Value | Use |
| --- | --- | --- |
| `player-ring` | `#7f9a83` | Inactive player ring border |
| `player-ring-ink` | `#365947` | Initial inside the ring |
| `player-name` | `#2b352f` | Player name |
| `player-counts` | `#617063` | Property/Check count text |
| `player-status` | `#365947` | Waiting, bid, and status text |
| `player-active` | `#244a3a` | Current-player ring and emphasis |
| `player-active-glow` | `rgb(36 74 58 / 0.2)` | Current-player focus ring |
| `player-badge` | `#365947` | Existing `YOU` and submitted markers |

The palette keeps the wood surface warm while moving player information toward
dark ink and muted sage. The current player remains distinguishable through
the existing ring and glow, not through a new card or layout treatment.

## Count emphasis

Keep the existing count font size and compact mobile text. Set the existing
`.fs-player-counts` text to `font-weight: 650` so values such as
`2 Properties · 0 Checks` and `2 P · 1 C` survive the wood texture without
competing with the player name or status.

## Verification

- Add a focused CSS contract assertion for the B palette and count weight.
- Run the For Sale tests and full repository tests.
- Run frontend lint and production build.
- Check Buying and Selling scenarios at desktop and mobile widths.
- Confirm no horizontal overflow and no changes outside PlayerStrip styling.
