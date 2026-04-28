# Mobile Phone UI Redesign for Battle Line

The current UI uses a strict 10-column grid tailored for desktop monitors. On a phone screen, this horizontal layout becomes severely compressed, leading to microscopic cards and a poor user experience. 

This plan introduces a **Responsive Hybrid Layout** that completely adapts the game structure to mobile's native vertical orientation, while preserving the existing, highly-polished desktop experience. 

## Proposed Changes

### 1. Battlefield Component (`Battlefield.jsx`)

On desktop, the game will remain as a horizontal lineup of 9 flags + 1 discard pile. On mobile, we will transform the layout into a **Vertical Scrollable List of Battlefronts**:

- **Mobile Lane Layout**: Each of the 9 flags becomes a stacked horizontal block. 
  - **Top Row (Opponent)**: Up to 3 cards placed horizontally.
  - **Middle Divider (The Flag)**: The flag icon and its current status, acting as a visual separator between the two sides.
  - **Bottom Row (Me)**: Up to 3 cards placed horizontally.
  - *Why this works:* A phone screen is typically ~390px wide. Three cards at 76px width (228px total) fit perfectly side-by-side, allowing cards to be displayed at a legible size without horizontal scrolling.

- **Responsive Classes**: We will use Tailwind's `md:` prefix to toggle between the grid layout on desktop and the flex-col layout on mobile.
  ```html
  <div className="w-full grid grid-cols-1 md:grid-cols-10 gap-x-1 gap-y-4 px-2 relative z-10">
  ```
- **Discard Pile**: On mobile, the discard pile will be moved to the very bottom of the vertical lane list (or exist as a sticky toggle), stylized as an expanded row.

### 2. Player Hand and Action Bar (`Board.jsx`)

The action bar at the bottom needs to become highly compact to save vertical screen real estate for the game board.

- **Swipeable Hand**: The player's hand (up to 7 cards) will be placed in a horizontally scrollable container (`overflow-x-auto snap-x`). Users can swipe left/right to browse and select their cards. Selected cards will be visually elevated.
- **Compact Action Stack**: The action buttons ("Confirm Placement", "End Turn") will be moved to a floating or firmly docked bar positioned directly above the player's hand.
- **Deck Info**: The deck size visually takes up too much room on mobile. It will be condensed into a polished badge or icon that floats near the action stack, retaining its "vintage/premium" aesthetic.

### 3. Polish and Aesthetics

We will strictly adhere to the `frontend-design` rule by maintaining the **Rich Desert Brown / Tabletop Premium** aesthetic:
- Cards will maintain their high-quality SVGs.
- We will add subtle CSS micro-animations to the vertical scroll and horizontal hand swiping (snapping effects, bounce scroll).
- We'll ensure shadows and highlights give depth, making the interactive layers (action bar, floating buttons) feel tactile and distinct from the background battlefield.

## Verification Plan

### Manual Verification
1. I will provide updated markup using standard Tailwind CSS breakpoints (`sm`, `md`, `lg`).
2. We will resize the browser window or use mobile device simulation (e.g., iPhone dimensions) to ensure the 10 columns gracefully collapse into a vertical list without overflow or overlapping clipping bugs.
3. We will verify that interactive elements like card selection and flag claiming work properly on both form factors.
