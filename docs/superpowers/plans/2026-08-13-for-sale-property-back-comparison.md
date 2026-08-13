# For Sale Property-Back Comparison Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate two same-composition 5:7 property-card back previews—crisp screen-print and watercolor paper—so the user can choose one before game integration.

**Architecture:** Use the supplied C-style screenshot as the visual reference and the existing property art as the face-style reference. Generate two independent raster assets, normalize both to identical 1080×1512 WebP files beside the existing property art, and validate them without changing `Board.jsx` or the current CSS back.

**Tech Stack:** Built-in image generation, existing repository image tooling, browser dev scenario.

## Global Constraints

- Preserve the existing React/Vite/Tailwind stack, game rules, Socket.IO behavior, server authority, routes, and For Sale theme.
- Both previews use the same 5:7 composition: double-line border, centered house/estate beneath a restrained sunburst, and rotationally neutral symmetry.
- No text, numerals, denomination, logos, watermark, photographic mockup, cast shadow, or background outside the card.
- Do not replace or integrate the current `.fs-property-back` until the user selects a preview.
- Do not add dependencies.

---

### Task 1: Generate and validate the comparison previews

**Files:**
- Create: `games/for-sale/frontend/assets/property-back-screenprint-preview.webp`
- Create: `games/for-sale/frontend/assets/property-back-watercolor-preview.webp`
- Reference: `raster-check-revision-v2.png`
- Reference: `games/for-sale/frontend/assets/property-low.png`
- Reference: `games/for-sale/frontend/assets/property-mid.png`
- Reference: `games/for-sale/frontend/assets/property-high.png`

**Interfaces:**
- Consumes: the approved design in `docs/superpowers/specs/2026-08-13-for-sale-property-back-design.md`.
- Produces: two 1080×1512 WebP preview assets with identical composition and distinct rendering styles.

- [ ] **Step 1: Generate the screen-print preview**

Use the built-in image generator with the supplied C screenshot as a style/composition reference. Generate a single isolated 5:7 card-back artwork with a forest-green field, antique-gold and parchment flat inks, crisp symmetrical architectural linework, an inset double border, restrained corner flourishes, and a centered house/estate beneath a sunburst. Require no text, numbers, denomination, logos, watermark, mockup, external background, perspective, or cast shadow.

- [ ] **Step 2: Inspect the screen-print preview**

Open the result at original resolution. Reject and regenerate once if the border is cropped, the central emblem is off-axis, any prohibited text appears, or the artwork does not remain legible when visually reduced to roughly 84×118px.

- [ ] **Step 3: Generate the watercolor preview**

Use the C screenshot as the composition reference and the three property face assets as rendering references. Generate the same isolated 5:7 composition with warm parchment paper grain, softly imperfect forest-green watercolor washes, ochre ink linework, restrained architectural corner ornament, and a centered house/estate beneath a sunburst. Require no text, numbers, denomination, logos, watermark, mockup, external background, perspective, or cast shadow.

- [ ] **Step 4: Inspect the watercolor preview**

Open the result at original resolution. Reject and regenerate once if the border is cropped, the central emblem is off-axis, any prohibited text appears, the hidden state lacks contrast beside the property faces, or the artwork does not remain legible when visually reduced to roughly 84×118px.

- [ ] **Step 5: Normalize and save both previews**

Use existing local image tooling to crop only if needed, resize both without distortion to exactly 1080×1512, and save optimized WebP copies at the two declared asset paths. Preserve the generated source files until validation finishes.

- [ ] **Step 6: Verify asset dimensions and decoding**

Run:

```powershell
magick identify games/for-sale/frontend/assets/property-back-*-preview.webp
```

Expected: both files decode as WebP and report `1080x1512`.

- [ ] **Step 7: Verify the existing scenario without source changes**

Run the existing dev server and open:

```text
/dev/for-sale/selling-partial?mode=view
```

Use browser-only style injection to preview each asset in `.fs-property-back`. Capture desktop and mobile screenshots, checking the 84px played-card rendering, rounded crop, hidden-information clarity, and contrast beside face-up watercolor properties. Do not persist the injection.

- [ ] **Step 8: Present both previews for selection**

Render both final WebP assets inline, label them `A — screen-print` and `B — watercolor paper`, and report their repository paths. Stop before integration and ask the user to choose A or B.
