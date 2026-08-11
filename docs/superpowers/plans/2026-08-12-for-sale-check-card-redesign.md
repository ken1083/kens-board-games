# For Sale Check Card Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the CSS-only For Sale Check face with an optimized engraved WebP background and live one-line value text that stays readable in the central offer and the smaller hand.

**Architecture:** Keep `CheckCard` as the single rendering path for central and hand Checks. Import one denomination-free WebP asset in `Board.jsx`, render `formatCheckValue(value)` as live text over it, and use container-relative CSS sizing so the same markup adapts to the existing 5:7 board and hand cards. Do not change game state, value formatting, server visibility, or action behavior.

**Tech Stack:** React, Vite asset imports, plain CSS, Vitest, existing For Sale dev scenarios, Playwright browser verification.

## Global Constraints

- The value is live text and must use the existing `formatCheckValue(value)` helper.
- The visible value is one line: `$0`, `$2,000`, or `$15,000`; do not abbreviate or split the currency mark.
- The value has no background fill, border, white plate, or CSS medallion.
- The value sits approximately 32% from the top of the card in the open upper field.
- The approved face uses engraved property-deed artwork with continuous center engraving and house imagery below the value.
- The bitmap contains no denomination-specific text, numbers, currency symbols, or labels.
- Prefer WebP at approximately 512×716 px and keep the compressed face around 150 KB or less when quality allows.
- Keep the existing 5:7 aspect ratio and support both central Selling cards and smaller local hand cards.
- Do not modify `model.js`, game engines, shared contracts, server visibility, Socket.IO events, routes, or card-back UI.

---

## File map

- Create: `games/for-sale/frontend/assets/check-face.webp` — final denomination-free D-face bitmap.
- Modify: `games/for-sale/frontend/Board.jsx` — import the asset and replace the old Check face markup.
- Modify: `games/for-sale/frontend/for-sale.css` — replace the CSS medallion/ornament treatment with full-bleed art and live value styling.
- Modify: `games/for-sale/frontend/Board.test.js` — lock the value markup, exact labels, asset usage, and no-box contract.
- Reference only: `games/for-sale/frontend/model.js` — keep `formatCheckValue` unchanged.
- Reference only: `games/for-sale/frontend/devScenarios.js` — use `selling-partial` for browser verification.

## Task 1: Prepare and verify the production face asset

**Files:**
- Create: `games/for-sale/frontend/assets/check-face.webp`
- Source: `.superpowers/brainstorm/388-1786464150/content/check-d-v2.png`

**Interfaces:**
- Produces the file imported by `Board.jsx` as the full Check face.
- The bitmap has no value text; all denominations remain rendered by React.

- [ ] **Step 1: Convert the approved D v2 source to WebP.**

Run from `D:\OnlineGames`:

```powershell
magick ".superpowers\brainstorm\388-1786464150\content\check-d-v2.png" `
  -resize 512x716^ -gravity center -extent 512x716 -strip -quality 80 `
  "games\for-sale\frontend\assets\check-face.webp"
```

Expected: `games/for-sale/frontend/assets/check-face.webp` exists and preserves the engraved border, continuous center engraving, and lower house imagery.

- [ ] **Step 2: Verify dimensions and file size.**

Run:

```powershell
magick identify -format "%m %wx%h %b\n" "games\for-sale\frontend\assets\check-face.webp"
$checkFaceSize = (Get-Item "games\for-sale\frontend\assets\check-face.webp").Length
if ($checkFaceSize -ge 153600) { throw "Check face is larger than 150 KB: $checkFaceSize bytes" }
```

Expected: WebP output at `512x716` and a file smaller than 150 KB.

- [ ] **Step 3: Inspect the bitmap before wiring it.**

Use the image viewer on `games/for-sale/frontend/assets/check-face.webp` and confirm there is no readable `$`, `0`, `2,000`, `15,000`, or other denomination copy in the pixels. The only value in the finished card must come from the live DOM text.

- [ ] **Step 4: Commit the asset only.**

```bash
git add games/for-sale/frontend/assets/check-face.webp
git commit -m "feat(for-sale): add engraved check face asset"
```

## Task 2: Add the failing Check rendering contract

**Files:**
- Modify: `games/for-sale/frontend/Board.test.js`

**Interfaces:**
- Consumes the existing `Board` renderer and `formatCheckValue` behavior.
- Produces a test contract for the JSX and CSS changes in the next tasks.

- [ ] **Step 1: Add a selling-state markup test.**

Add this test after the existing Check total test:

```js
it('renders one live full-value Check face in the offer and hand', () => {
    harness.gameState = {
        ...harness.gameState,
        phase: PHASES.SELLING,
        currentPlayerIndex: null,
        checksInPlay: [2, 8, 15],
        players: harness.gameState.players.map((player, index) => index === 0
            ? { ...player, properties: [3], checks: [0, 15] }
            : player),
    };

    const html = renderToStaticMarkup(createElement(Board, props));

    expect(html.match(/class="fs-check"/g)).toHaveLength(5);
    expect(html.match(/class="fs-check-art"/g)).toHaveLength(5);
    expect(html.match(/class="fs-check-value" aria-hidden="true"/g)).toHaveLength(5);
    for (const value of ['$2,000', '$8,000', '$15,000', '$0', '$15,000']) {
        expect(html).toContain(`>${value}</span>`);
    }
    expect(html).toContain('check-face.webp');
    expect(html).not.toContain('fs-check-medallion');
    expect(html).not.toContain('fs-check-ornament');
});
```

- [ ] **Step 2: Add the CSS contract assertions.**

Add this test after the existing property CSS tests:

```js
it('uses a full-bleed Check image and text-only value styling', () => {
    expect(propertyCardStyles).toContain('.fs-check-art');
    expect(propertyCardStyles).toContain('object-fit: cover;');
    expect(propertyCardStyles).toContain('.fs-check-value');
    expect(propertyCardStyles).toContain('top: 32%;');
    expect(propertyCardStyles).toContain('white-space: nowrap;');
    expect(propertyCardStyles).not.toContain('.fs-check-medallion');
    expect(propertyCardStyles).not.toContain('.fs-check-ornament');
});
```

- [ ] **Step 3: Run the focused test and confirm it fails for the old implementation.**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js
```

Expected: FAIL because the current markup has no Check image/value classes and still contains the old medallion/ornament CSS.

- [ ] **Step 4: Commit the failing contract.**

```bash
git add games/for-sale/frontend/Board.test.js
git commit -m "test(for-sale): define redesigned check face contract"
```

## Task 3: Replace the Check JSX face

**Files:**
- Modify: `games/for-sale/frontend/Board.jsx:11-16,56-67`

**Interfaces:**
- Consumes `formatCheckValue(value)` and the imported `checkFaceArt` URL.
- Produces the same `<CheckCard value={value} />` interface used by `OfferArea` and the local hand.

- [ ] **Step 1: Import the final asset beside the existing property assets.**

Add:

```jsx
import checkFaceArt from './assets/check-face.webp';
```

- [ ] **Step 2: Replace `CheckCard` with one live value element.**

Replace the current ornament/medallion implementation with:

```jsx
function CheckCard({ value }) {
    const label = formatCheckValue(value);
    return (
        <div className="fs-check" aria-label={label}>
            <img className="fs-check-art" src={checkFaceArt} alt="" />
            <span className="fs-check-value" aria-hidden="true">{label}</span>
        </div>
    );
}
```

Do not change the two existing call sites. This keeps the central offer and local hand on the same rendering path and preserves the exact accessible label.

- [ ] **Step 3: Run the focused renderer test.**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js
```

Expected: JSX/value assertions pass; the CSS assertions remain failing until Task 4 removes the old face styles.

- [ ] **Step 4: Commit the JSX change.**

```bash
git add games/for-sale/frontend/Board.jsx
git commit -m "feat(for-sale): render live check value over face art"
```

## Task 4: Replace the Check CSS face treatment

**Files:**
- Modify: `games/for-sale/frontend/for-sale.css:390-442`

**Interfaces:**
- Consumes the existing `.fs-check` sizing rules and the new `.fs-check-art` / `.fs-check-value` elements.
- Produces a full-bleed image with one-line live text for both board and hand card widths.

- [ ] **Step 1: Remove the old Check-only ornament and medallion rules.**

Delete the `.fs-check` face override and the `.fs-check-ornament`, `.fs-check-medallion`, `.fs-check-currency`, and `.fs-check-suffix` rules. Keep the shared card sizing block near `.fs-property, .fs-check` so the existing 5:7 layout and hand grid remain unchanged.

- [ ] **Step 2: Add the full-bleed art and upper-field value rules.**

Add this replacement block:

```css
.fs-check {
    display: block;
    container-type: inline-size;
    background: var(--fs-panel);
}

.fs-check-art {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
}

.fs-check-value {
    position: absolute;
    top: 32%;
    left: 50%;
    z-index: 1;
    max-width: calc(100% - 8px);
    color: #183525;
    font-family: Arial, Helvetica, sans-serif;
    font-size: clamp(0.55rem, 22cqw, 1.45rem);
    font-variant-numeric: tabular-nums;
    font-weight: 900;
    letter-spacing: -0.075em;
    line-height: 0.82;
    text-align: center;
    text-shadow:
        0 1px 0 rgb(255 250 240 / 0.92),
        1px 0 0 rgb(255 250 240 / 0.55),
        -1px 0 0 rgb(255 250 240 / 0.55);
    transform: translate(-50%, -50%);
    white-space: nowrap;
}
```

There must be no `background`, `border`, or opaque value container on `.fs-check-value`.

- [ ] **Step 3: Run the focused test until the full contract passes.**

Run:

```powershell
npx.cmd vitest run games/for-sale/frontend/Board.test.js
```

Expected: PASS, including the absence of the old medallion/ornament selectors.

- [ ] **Step 4: Commit the CSS change.**

```bash
git add games/for-sale/frontend/for-sale.css
git commit -m "feat(for-sale): style engraved check face responsively"
```

## Task 5: Run the full verification pass

**Files:**
- Test: `games/for-sale/frontend/Board.test.js`
- Verify: `games/for-sale/frontend/Board.jsx`, `games/for-sale/frontend/for-sale.css`, `games/for-sale/frontend/assets/check-face.webp`

**Interfaces:**
- Verifies that the redesign is visual-only and does not alter the existing game contract.

- [ ] **Step 1: Run the complete test suite.**

Run:

```powershell
npm.cmd test
```

Expected: all existing game, shared, server, and frontend tests pass.

- [ ] **Step 2: Run frontend lint.**

Run:

```powershell
npm.cmd run lint --workspace platform/web
```

Expected: zero warnings and zero errors.

- [ ] **Step 3: Run the production build.**

Run:

```powershell
npm.cmd run build
```

Expected: Vite completes and includes `check-face.webp` in the generated web assets.

- [ ] **Step 4: Verify the live Selling scenarios in the browser.**

Run the existing dev scenario and inspect `selling-partial` at a desktop viewport of `1440×900` and a narrow viewport of `390×844`.

Verify all of the following:

1. The central offer shows the exact live values from state, for example `$2,000`, `$8,000`, and `$15,000`.
2. The local hand shows its exact values, including `$0` when present.
3. Every value is one line with `$` attached, sits in the upper open field, and does not use a white rectangle.
4. The hand value does not clip, wrap, or become ambiguous at the smaller card size.
5. The accessible snapshot exposes exact labels such as `aria-label="$15,000"`.
6. Selling actions, selection, Socket.IO updates, and the rest of the board remain unchanged.

- [ ] **Step 5: Commit the verified implementation.**

```bash
git add games/for-sale/frontend/Board.test.js games/for-sale/frontend/Board.jsx games/for-sale/frontend/for-sale.css games/for-sale/frontend/assets/check-face.webp
git commit -m "feat(for-sale): redesign check card face"
```

## Plan self-review

- Spec coverage: asset, JSX, CSS, accessible labels, live exact values, board/hand sizing, no white box, WebP budget, unchanged game behavior, tests, lint, build, and browser scenarios all have explicit tasks.
- Completeness scan: every code change has a target file and concrete snippet; no implementation step is left unspecified.
- Type/interface consistency: `CheckCard({ value })` remains unchanged, `checkFaceArt` is the imported asset URL, and `formatCheckValue(value)` supplies the exact string used in both markup and accessibility.
- Scope check: this is one frontend asset/component subsystem; no server, shared contract, or gameplay changes are required.
