# For Sale Rulebook Link Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a new-tab link from the in-game For Sale rules panel to the bundled IELLO 2020 English rulebook PDF.

**Architecture:** Vite will turn the existing PDF import into a deployable asset URL. The For Sale board adds that URL to its existing rulebook metadata, while the shared `RulesPanel` renders the metadata only when a URL exists.

**Tech Stack:** React 19, Vite 8 asset URLs, Vitest, React server rendering

## Global Constraints

- Open the PDF in a new tab without leaving the active game.
- Use `target="_blank"` with `rel="noopener noreferrer"`.
- Do not add a PDF viewer, download manager, server route, dependency, or links for other games.
- Games without `rules.rulebook.href` must remain unchanged.

---

### Task 1: Link the For Sale rulebook from the shared rules panel

**Files:**
- Create: `platform/web/src/components/game/RulesPanel.test.jsx`
- Modify: `platform/web/src/components/game/RulesPanel.jsx`
- Modify: `games/for-sale/frontend/Board.jsx`

**Interfaces:**
- Consumes: `rules.rulebook = { label: string, href?: string }` and the existing `For-Sale_Rulebook_EN_IELLO_2020.pdf` file.
- Produces: an optional anchor in `RulesPanel`; For Sale supplies the bundled PDF URL as `rules.rulebook.href`.

- [ ] **Step 1: Write the failing RulesPanel tests**

```jsx
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { RulesPanel } from './RulesPanel.jsx';

it('renders a safe new-tab rulebook link when a URL is provided', () => {
    const html = renderToStaticMarkup(createElement(RulesPanel, {
        rules: {
            brief: 'Rules summary',
            rulebook: {
                label: 'IELLO 2020 English Rulebook (PDF)',
                href: '/assets/for-sale-rulebook.pdf',
            },
        },
    }));

    expect(html).toContain('href="/assets/for-sale-rulebook.pdf"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('IELLO 2020 English Rulebook (PDF)');
});

it('does not render a rulebook link without a URL', () => {
    const html = renderToStaticMarkup(createElement(RulesPanel, {
        rules: { brief: 'Rules summary' },
    }));

    expect(html).not.toContain('target="_blank"');
});
```

- [ ] **Step 2: Run the focused test and verify it fails**

Run: `npx vitest run platform/web/src/components/game/RulesPanel.test.jsx`

Expected: FAIL because `RulesPanel` does not render the rulebook label or anchor.

- [ ] **Step 3: Add the optional link to RulesPanel**

Render this block immediately after the brief summary:

```jsx
{rules.rulebook?.href && (
    <a
        href={rules.rulebook.href}
        target="_blank"
        rel="noopener noreferrer"
        className="block rounded-xl border border-[#d7c5a5] bg-white/80 px-3 py-2 text-xs font-bold text-[#5D4037] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5D4037]"
    >
        {rules.rulebook.label}
    </a>
)}
```

- [ ] **Step 4: Supply the bundled PDF URL from For Sale**

Add the Vite asset import:

```jsx
import rulebookUrl from '../For-Sale_Rulebook_EN_IELLO_2020.pdf?url';
```

Pass the URL through the existing `GameHub` call:

```jsx
rules={{
    ...gameDef.rules,
    rulebook: { ...gameDef.rules.rulebook, href: rulebookUrl },
}}
```

- [ ] **Step 5: Run focused and full automated verification**

Run: `npx vitest run platform/web/src/components/game/RulesPanel.test.jsx games/for-sale/frontend/Board.test.js`

Expected: both test files PASS.

Run: `npm test`

Expected: all test files PASS.

Run: `npm run lint --workspace platform/web`

Expected: exit 0 with no warnings.

Run: `npm run build`

Expected: exit 0 and the PDF appears in the Vite asset output.

- [ ] **Step 6: Verify the browser behavior**

Open a For Sale game, switch the game hub to Rules, click `IELLO 2020 English Rulebook (PDF)`, and confirm a new tab opens a successful PDF response while the original game tab remains open.

- [ ] **Step 7: Commit**

```bash
git add platform/web/src/components/game/RulesPanel.test.jsx platform/web/src/components/game/RulesPanel.jsx games/for-sale/frontend/Board.jsx
git commit -m "feat: link For Sale rulebook"
```
