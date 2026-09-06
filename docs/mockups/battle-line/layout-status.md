# Battle Line layout status

Update this table after each layout-design pass. Sizes are CSS viewport pixels,
not physical device pixels. Desktop changes remain in the integration worktree.

| Layout | Range | Representative viewport | Status |
| --- | --- | --- | --- |
| Standard desktop | Width >=1280, height >800 | 1280x900, 1440x900 | Current desktop pass accepted for checkpoint; banner overlap fixed; 18-card discard scrolling checked |
| Short desktop | Width >=1280, height <=800 | 1280x720, 1366x768 | Banner overlap fixed; dense board requires about 44px vertical scrolling at 1280x720 |
| Large-desktop override | Width >=1600, height >=900 | 1920x1080 | Banner clearance and overflowing discard pile checked |
| Tablet landscape | Width 900–<1280, landscape | 1024x768, 1180x820 | NEXT: 1024x768 baseline measured; introduction/review only, implementation pending |
| Small landscape | Width <900, landscape, height >500 | 896x600 | Baseline only; pending |
| Very short landscape | Width <900, landscape, height <=500 | 844x390, 740x360 | Baseline only; pending |
| Tablet portrait | Width 820–<1280, portrait | 834x1194, 1024x1366 | Baseline only; pending |
| Narrow tablet portrait | Width 768–<820, portrait | 768x1024, 800x1280 | Scrollable-board baseline; pending |
| Phone portrait | Width <768, portrait | 390x844, 430x932 | Two-row-dock baseline; pending |

Landscape widths below 1280 also have a compact-height override at height <=820.
The large-desktop row is an override, not a separate mutually exclusive range.

## Current verification scope

- Banner overlap from the swapped Mud lane is fixed: each side's maximum
  card count independently adds one stack gap per card above three to all
  nine deployment zones on that side. Flag centers remain aligned.
- Desktop discards now scroll in a bounded region below the fixed title;
  they do not determine board height. The 18-card fixture overflows, the final
  card can be fully scrolled into view, and wheel scrolling stays in this region.
  Native thin scrollbar uses `#8a6a49` thumb and transparent track.

- Hand selection keeps the existing 16px lift and 110% scale. A desktop-only
  scroll wrapper reserves 24px transparent space with a compensating negative
  margin; the hand background, card rest positions and dock size stay unchanged
  in the sampled before/after comparisons.
- At widths below 1280 the wrapper uses `display: contents`; measured 1024x768
  and 390x844 card positions and dock geometry match the prior layout.
- Scout remains horizontally scrollable. The scroll owner on desktop is now
  `.hand-slot-scroll`; on compact layouts it remains `.hand-slot-inner`.
- View scenarios: `fresh-tactics`, `scout-nine-cards`, `scout-eight-cards`, and
  `dense-battlefield`. The dense fixture is a composed layout stress state,
  not a complete legal-match replay. It contains Mud 4/4 on flag 7, red-claimed
  Fog 3/3 on flag 2, blue-claimed ordinary 3/3 on flag 3, ordinary
  3/3, 3/1 and 1/3 lanes, partial/empty lanes, seven-card hands and 18 discards.
- This is not a claim that every tactical interaction or arbitrary viewport
  has been verified. Reuse the dense and Scout cases for every next layout pass.

## Next baseline: 1024x768 tablet landscape

- Nav: 48px high; no permanent desktop Hub column.
- Dock: 1024x93px, columns 126px / 704px / 166px, gaps 6px.
- Dock padding: 4px top, 8px sides, 6px bottom.
- Hand: 704x82.33px; cards 54x75px; padding 3px / 6px, card gap 6px.
- Deck: 28x39px; count text 9px. Button: 166x44px, text 16px.
- Action status text is hidden. Discard overflow is still visible rather than
  independently scrollable. Desktop stack-height and hand-clearance fixes are
  currently scoped to >=1280 and must be evaluated for tablet, not blindly copied.
