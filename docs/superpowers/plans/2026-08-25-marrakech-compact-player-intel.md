# Marrakech Compact Player Intel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign Marrakech tablet/mobile player intel around compact player identity, icon-led Dirhams, direct rug SVG counts, and bankruptcy coverage for 2/3/4-player layouts.

**Architecture:** Keep the existing `compact` branch and shared board-first responsive grid. Replace only its markup and Marrakech-scoped CSS; derive per-color counts from already-public `assignedColors`, `currentRugColor`, and `rugCountsRemaining`. Add three frozen scenario states because one game state cannot simultaneously have three player counts.

**Tech Stack:** React, scoped CSS, Lucide React, Vitest, existing dev-scenario runner.

**Spec:** User-approved design in this conversation (2026-08-25).

## Global Constraints

- Tablet/mobile compact intel only; desktop sidebar intel stays unchanged.
- Preserve server authority and never read private `rugInventory`.
- Dirhams use an installed icon with visible value, hover title, and accessible name.
- Rug resources use imported SVGs as `<img>` elements.
- Resource area has two rows: centered Dirhams, then rugs; 2P uses two rug columns.
- BANKRUPT uses the YOU/HOST badge language and sits across the ring center.
- Preserve existing mobile 2/3/4-player grid behavior and tablet one-row behavior.
- No new dependency or reusable abstraction.

---

### Task 1: Compact Player Intel

**Files:**
- Modify: `games/marrakech/frontend/ui.test.js`
- Modify: `games/marrakech/frontend/components/PlayerIntel.jsx`
- Modify: `platform/web/src/components/game/chromeTheme.css`

**Interfaces:**
- Consumes: public player fields `assignedColors`, `currentRugColor`, `rugCountsRemaining`, `dirhams`, and `isBankrupt`.
- Produces: existing `PlayerIntel({ ..., compact: true })` with direct rug images and accessible resource labels.

- [ ] Add a failing compact-intel test asserting coin title/accessibility, 2P per-color counts `5` and `2`, direct `<img>` SVGs, and centered bankruptcy badge structure.
- [ ] Run `npx vitest run games/marrakech/frontend/ui.test.js` and confirm failure comes from the old textual compact markup.
- [ ] Replace the compact markup with the minimum ring/name/resource structure while leaving the full branch untouched.
- [ ] Replace the Marrakech compact CSS rules with centered identity/resource styling and existing phone/tablet grid breakpoints.
- [ ] Re-run the focused test and confirm it passes.

### Task 2: Responsive Bankruptcy Scenarios

**Files:**
- Modify: `games/marrakech/frontend/ui.test.js`
- Modify: `games/marrakech/frontend/devScenarios.js`

**Interfaces:**
- Consumes: existing frozen-state scenario contract `seed.state({ ids })`.
- Produces: scenario IDs `player-intel-2p-bankrupt`, `player-intel-3p-bankrupt`, and `player-intel-4p-bankrupt`.

- [ ] Add a failing scenario test that resolves each literal state and expects player counts `[2, 3, 4]` with one bankrupt player in every state.
- [ ] Run the focused test and confirm it fails because the three scenarios are absent.
- [ ] Add the three minimal deterministic PLACE_RUG scenarios, giving the 2P players two assigned colors and public per-color counts.
- [ ] Re-run the focused test and confirm it passes.

### Task 3: Verification

**Files:**
- Verify only; no new production files.

**Interfaces:**
- Consumes: the modified compact UI and scenario URLs.
- Produces: test, lint, build, and browser evidence.

- [ ] Run `npm test`.
- [ ] Run `npm run lint --workspace platform/web` with zero warnings.
- [ ] Run `npm run build`.
- [ ] Open all three view-mode scenarios at phone and tablet widths; verify direct rug art, two-row resources, centered bankruptcy badge, no overflow, and zero console errors/warnings.
- [ ] Report every changed file and all three direct local links.
