# For Sale Light Wood Mockup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the downloaded HTML's pale horizontal wood-grain direction into the real For Sale playfield as a reversible visual mockup.

**Architecture:** Extract the sample's inline SVG into one external asset under the existing For Sale asset directory. Replace only the `.fs-table` background stack with that asset plus a pale oak fallback color; all React structure, game state, and interactions remain unchanged.

**Tech Stack:** React + Vite, existing For Sale CSS, standalone SVG filter asset, existing dev scenarios.

## Global Constraints

- Preserve React/Vite/Tailwind, routes, game rules, Socket.IO behavior, server authority, hidden-information redaction, and game-specific themes.
- Preserve UTF-8 and edit source files with `apply_patch`.
- Do not edit `C:\Users\User\Downloads\wood-grain-final.html`.
- Preserve the existing dirty `for-sale.css` and `wood-grain-honey.svg` changes; only layer this mockup on top.

---

### Task 1: Add the light wood texture mockup

**Files:**
- Create: `games/for-sale/frontend/assets/wood-grain-light.svg`
- Modify: `games/for-sale/frontend/for-sale.css:36-44`
- Verify: `games/for-sale/frontend/devScenarios.js` via the existing `buying-turn` scenario

**Interfaces:**
- Consumes: the visual structure of `C:\Users\User\Downloads\wood-grain-final.html`.
- Produces: an external SVG background referenced by `.fs-table`.

- [ ] **Step 1: Add the external SVG asset**

  Copy the sample's SVG texture composition into `wood-grain-light.svg`: a `480 300` viewBox, pale `#e6cd98` base, the horizontal `feTurbulence`/color treatment, and the subtle diagonal sheen. Keep all filter IDs scoped to this external asset and do not add script or interactivity.

- [ ] **Step 2: Replace only the table background stack**

  Update `.fs-table` so its background uses the new asset with `center / cover no-repeat` and a pale oak fallback. Leave the existing panel and card declarations untouched.

- [ ] **Step 3: Run the focused browser check**

  Open `/dev/for-sale/buying-turn` and confirm at desktop and mobile widths that the grain fills only the playfield, the offer and dock remain in their existing positions, and the bid amount, bidder name, cards, and controls are readable. Check for horizontal overflow.

- [ ] **Step 4: Run repository verification**

  Run `npm.cmd run lint --workspace platform/web`, `npm.cmd test`, and `npm.cmd run build`. Expected result: all commands exit 0 with no frontend lint warnings.

- [ ] **Step 5: Review the final diff**

  Run `git -c safe.directory=D:/OnlineGames diff -- games/for-sale/frontend/for-sale.css games/for-sale/frontend/assets/wood-grain-light.svg` and confirm no unrelated files are changed by the implementation.
