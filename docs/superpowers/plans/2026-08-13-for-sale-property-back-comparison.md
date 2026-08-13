# For Sale Property-Back Comparison Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate two same-composition 5:7 property-card back previews—crisp screen-print and watercolor paper—so the user can choose one before game integration.

**Architecture:** Use the supplied C-style screenshot as the visual reference and the existing property art as the face-style reference. Generate two independent raster assets, normalize both to identical 1080×1512 WebP files beside the existing property art, and validate them without changing `Board.jsx` or the current CSS back.

**Tech Stack:** Built-in image generation, existing repository image tooling, browser dev scenario.

## Global Constraints

- Preserve the existing stack, game rules, Socket.IO behavior, server authority, routes, and For Sale theme.
- Both previews use the same 5:7 composition: double-line border, centered house/estate beneath a restrained sunburst, and rotationally neutral symmetry.
- No text, numerals, denomination, logos, watermark, photographic mockup, cast shadow, or background outside the card.
- Do not replace or integrate the current `.fs-property-back` until the user selects a preview.
- Do not add dependencies.

### Task 1: Generate and validate the comparison previews

**Files:**
- Create: `games/for-sale/frontend/assets/property-back-screenprint-preview.webp`
- Create: `games/for-sale/frontend/assets/property-back-watercolor-preview.webp`

- [x] Generate and inspect the screen-print preview from the C-style reference.
- [x] Generate and inspect the watercolor preview from the C-style and property-face references.
- [x] Normalize both previews to 1080×1512 WebP.
- [x] Verify decoding and dimensions.
- [x] Preview both in `/dev/for-sale/selling-partial?mode=view` through non-persistent browser style injection.
- [x] Present both previews and stop before integration.
