# For Sale Pilot Assets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add three representative property illustrations and the approved check, card-back, and coin treatments to the standalone For Sale layout draft.

**Architecture:** Keep the pilot inside the existing standalone HTML. Store only the three property paintings as raster files; render frames, exact values, check ornament, card backs, and the coin with HTML/CSS. Preserve all existing preview toggles and interaction JavaScript.

**Tech Stack:** HTML, CSS, browser-native JavaScript, and three generated PNG assets.

## Global Constraints

- Scope is only `games/for-sale/layout-draft.html` plus three files under `games/for-sale/frontend/assets/`.
- Do not modify React, the server, shared contracts, game rules, or Socket.IO behavior.
- Do not generate the full property deck. Reuse the three pilot paintings for nearby values in this draft.
- Property raster files contain illustration only: no number, border, title, icon, UI, or watermark.
- Keep property/check values as text in the HTML so they stay exact and responsive.
- Preserve Computer/Mobile and Buying/Selling toggles, direct-submit behavior, pending locks, selection behavior, and mobile horizontal scrolling.
- Preserve `games/for-sale/Fram.png` unchanged.
- Add no dependency and no reusable component abstraction for this one-file pilot.
- Before editing frontend code, invoke `frontend-change-workflow`; if it remains unavailable, report that and perform lint plus browser verification directly.
- Preserve unrelated dirty-worktree changes.

---

### Task 1: Generate the three property paintings

**Files:**
- Create: `games/for-sale/frontend/assets/property-3.png`
- Create: `games/for-sale/frontend/assets/property-18.png`
- Create: `games/for-sale/frontend/assets/property-30.png`

**Interfaces:**
- Consumes: the approved warm hand-painted storybook direction in `docs/superpowers/specs/2026-08-09-for-sale-pilot-assets-design.md`.
- Produces: three borderless portrait illustrations that CSS can crop with `object-fit: cover`.

- [ ] **Step 1: Confirm the destination is safe**

Run:

```powershell
git -c safe.directory=D:/OnlineGames status --short
Get-ChildItem games/for-sale -Force
if (Test-Path games/for-sale/frontend/assets) { Get-ChildItem games/for-sale/frontend/assets -Force }
```

Expected: no target file already exists. `games/for-sale/Fram.png` may be present and must remain untouched.

- [ ] **Step 2: Generate Property 3 as one standalone image**

Invoke the `imagegen` skill, then call image generation once with this prompt:

```text
A single portrait 3:4 illustration for a tabletop property card: a humble weathered cottage, slightly crooked timber and plaster, a modest worn roof, tiny garden and simple path. Warm hand-painted storybook architecture, watercolor and gouache texture on cream paper, warm brown linework, muted beige, ochre, terracotta and sage accents, gentle daylight, inviting rather than gloomy. The building is centered with comfortable breathing room and reads clearly at small card size. Illustration only: absolutely no card frame, border, property number, currency, words, symbols, UI, mockup, hands, or watermark.
```

Inspect the result at original detail. Accept it only if the cottage remains recognizable as a small card thumbnail and contains no printed text or frame. Copy the accepted PNG to `games/for-sale/frontend/assets/property-3.png`.

- [ ] **Step 3: Generate Property 18 as one standalone image**

Call image generation once with this prompt:

```text
A single portrait 3:4 illustration for a tabletop property card: a charming well-kept townhouse, two to three stories, narrow facade, warm windows, neat front steps and small planted details. Warm hand-painted storybook architecture, watercolor and gouache texture on cream paper, warm brown linework, muted beige, ochre, terracotta and sage accents, gentle daylight. It should feel clearly more desirable than a humble cottage but not palatial. The building is centered with comfortable breathing room and reads clearly at small card size. Illustration only: absolutely no card frame, border, property number, currency, words, symbols, UI, mockup, hands, or watermark.
```

Inspect at original detail, reject any result containing text or a card frame, then copy the accepted PNG to `games/for-sale/frontend/assets/property-18.png`.

- [ ] **Step 4: Generate Property 30 as one standalone image**

Call image generation once with this prompt:

```text
A single portrait 3:4 illustration for a tabletop property card: a grand hilltop estate with elegant wings, terraces and landscaped grounds, stately but whimsical rather than photorealistic. Warm hand-painted storybook architecture, watercolor and gouache texture on cream paper, warm brown linework, muted beige, ochre, terracotta and sage accents, luminous gentle daylight. It must read instantly as the most valuable of the three properties at small card size. The estate is centered with comfortable breathing room. Illustration only: absolutely no card frame, border, property number, currency, words, symbols, UI, mockup, hands, or watermark.
```

Inspect at original detail, reject any result containing text or a card frame, then copy the accepted PNG to `games/for-sale/frontend/assets/property-30.png`.

- [ ] **Step 5: Check the project-bound assets**

Run:

```powershell
Get-Item games/for-sale/frontend/assets/property-3.png, games/for-sale/frontend/assets/property-18.png, games/for-sale/frontend/assets/property-30.png | Select-Object FullName,Length
git -c safe.directory=D:/OnlineGames diff --stat
git -c safe.directory=D:/OnlineGames status --short
```

Expected: all three files exist and are non-empty; no existing file changed.

- [ ] **Step 6: Commit the independently reviewable assets**

```powershell
git -c safe.directory=D:/OnlineGames add -- games/for-sale/frontend/assets/property-3.png games/for-sale/frontend/assets/property-18.png games/for-sale/frontend/assets/property-30.png
git -c safe.directory=D:/OnlineGames commit -m "assets: add For Sale pilot properties"
```

---

### Task 2: Integrate the pilot pieces into the standalone draft

**Files:**
- Modify: `games/for-sale/layout-draft.html`

**Interfaces:**
- Consumes: property values already present in the draft and the three new PNG paths.
- Produces: `.property-card`, `.property-art`, `.property-number`, `.check-card`, `.check-medallion`, `.check-value-major`, `.check-value-suffix`, `.property-back`, and `.coin` presentation hooks.
- Preserves: `[data-property]`, `[data-action]`, `[data-phase]`, and `[data-viewport]` selectors used by the existing script.

- [ ] **Step 1: Record a failing presentation-contract check**

Run:

```powershell
$draft = Get-Content -Raw games/for-sale/layout-draft.html
$required = 'property-3.png','property-18.png','property-30.png','property-art','property-number','check-medallion','check-value-major','check-value-suffix','property-back','coin'
$missing = $required | Where-Object { -not $draft.Contains($_) }
if ($missing.Count -eq 0) { throw 'Expected the pilot presentation contract to be absent before implementation.' }
$missing
```

Expected: the command prints missing markers, proving the current draft does not yet satisfy the pilot contract.

- [ ] **Step 2: Add the minimum card, check, back, and coin styles**

Use `apply_patch` on `games/for-sale/layout-draft.html` to:

- Keep `.card` as the shared 3:4 shell and add an illustrated `.property-card` treatment with an inner `.property-art` layer and a small, high-contrast `.property-number` badge.
- Map `.property-art.low`, `.property-art.mid`, and `.property-art.high` to `./frontend/assets/property-3.png`, `property-18.png`, and `property-30.png` respectively. Use `background-size: cover` and `background-position: center`.
- Render checks as pale-sage `.check-card` elements with dark-green ornament around a central cream `.check-medallion`. Use CSS borders/pseudo-elements or simple text ornament; do not add SVG or another image.
- Baseline-align `.check-value-major` with `.check-value-suffix`; set the suffix to about `0.4em`. Keep the dollar sign inside the medallion, immediately left of the major value.
- Replace the current dark question-mark back with a cream `.property-back`, terracotta double border, and centered house emblem. Keep its existing accessible label.
- Add a small honey-brass `.coin` with the same house emblem and an accessible label beside the local player's available amount.
- Preserve selected, disabled, responsive, and overflow rules. Extend existing selectors instead of creating a parallel card system.

Use this semantic shape for property cards while retaining existing values and button attributes:

```html
<button type="button" class="card property-card" data-property="18" aria-pressed="false">
    <span class="property-art mid" aria-hidden="true"></span>
    <span class="property-number">18</span>
</button>
```

Use this shape for non-zero checks:

```html
<div class="card check-card" aria-label="$15,000">
    <span class="check-medallion"><span aria-hidden="true">$</span><strong class="check-value-major">15</strong><span class="check-value-suffix">,000</span></span>
</div>
```

For zero, omit `.check-value-suffix` entirely so its visible value is exactly `$0`.

- [ ] **Step 3: Replace the pilot markup without changing behavior**

Use the three tiers only for layout testing:

- Low art: properties `3`, `5`, and `12`.
- Mid art: properties `11`, `17`, `18`, and `24`.
- High art: properties `23`, `27`, and `29`.

Keep every visible property number as its real value even when an illustration is reused. Convert the five selling checks to `$0`, `$3,000`, `$7,000`, `$10,000`, and `$15,000`. Keep `data-property` only on selectable selling-hand buttons so the current JavaScript behavior is unchanged.

Replace each submitted opponent marker with:

```html
<span class="card-back property-back" aria-label="Hidden property">&#8962;</span>
```

Add one coin only beside `10` in the local buying-hand label; do not add a counter component or coin animation.

- [ ] **Step 4: Make the presentation-contract check pass**

Run:

```powershell
$draft = Get-Content -Raw games/for-sale/layout-draft.html
$required = 'property-3.png','property-18.png','property-30.png','property-art','property-number','check-medallion','check-value-major','check-value-suffix','property-back','coin'
$missing = $required | Where-Object { -not $draft.Contains($_) }
if ($missing.Count) { throw "Missing pilot markers: $($missing -join ', ')" }
```

Expected: exit code 0 with no output.

- [ ] **Step 5: Confirm the inline script still parses**

Run:

```powershell
node -e "const fs=require('node:fs'); const html=fs.readFileSync('games/for-sale/layout-draft.html','utf8'); const script=html.match(/<script>([\s\S]*?)<\/script>/)?.[1]; if (!script) throw new Error('Inline script not found'); new Function(script);"
```

Expected: exit code 0.

- [ ] **Step 6: Run repository checks**

```powershell
npm.cmd run lint --workspace platform/web
npm.cmd test
```

Expected: frontend lint exits with zero warnings and the repository test suite passes.

- [ ] **Step 7: Verify the draft in a browser**

Invoke the browser-use skill and use the existing browser verification route. If the in-app browser bridge is unavailable, use the already-installed local Playwright/system-Chrome fallback without adding a dependency.

Verify both Computer and Mobile previews in Buying and Selling:

- All three PNG requests load with non-zero natural dimensions.
- Property numbers remain exact and readable over their frames.
- Checks visibly read `$0`, `$3,000`, `$7,000`, `$10,000`, and `$15,000`.
- Selecting property `18` still raises it and enables `Play Card`.
- `Bid`, `Pass`, and `Play Card` submit on first click and disable while pending.
- The mobile hand scrolls horizontally and the page has no horizontal overflow.
- The opponent back and the coin remain recognizable at their small rendered sizes.

Capture one computer and one mobile screenshot for review. Delete any temporary browser test file after the run.

- [ ] **Step 8: Review and commit the integration**

```powershell
git -c safe.directory=D:/OnlineGames diff --check
git -c safe.directory=D:/OnlineGames diff -- games/for-sale/layout-draft.html
git -c safe.directory=D:/OnlineGames status --short
git -c safe.directory=D:/OnlineGames add -- games/for-sale/layout-draft.html
git -c safe.directory=D:/OnlineGames commit -m "feat: integrate For Sale pilot assets"
```

Expected: only the intended HTML is staged for this commit; `Fram.png` and unrelated dirty files remain untouched.

---

## Completion Gate

Before claiming completion, invoke `superpowers:verification-before-completion` and rerun its required fresh checks. Do not expand this pilot into unique art for all 30 properties unless the user approves the integrated computer and mobile result.
