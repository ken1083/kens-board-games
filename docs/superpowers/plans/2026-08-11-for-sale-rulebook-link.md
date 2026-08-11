# For Sale rulebook link Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a visible, keyboard-accessible For Sale rulebook card to the Game Menu and use the same readable link copy in the in-game rules panel.

**Architecture:** Keep the existing PDF asset and Vite URL import. `GameMenu` adds the asset URL to a local copy of For Sale's rulebook metadata and renders one semantic anchor card inside the existing shared `RulesSection`; `RulesPanel` keeps its optional link behavior and prefixes the existing label with the agreed call to action.

**Tech Stack:** React 19, Vite, Tailwind CSS 3, Vitest, existing `lucide-react` icons.

## Global Constraints

- Preserve the existing React/Vite/Tailwind stack, routes, game rules, Socket.IO behavior, and For Sale theme.
- Use the existing `games/for-sale/For-Sale_Rulebook_EN_IELLO_2020.pdf`; do not add a copy, server route, viewer, dependency, or download manager.
- Open the PDF with `target="_blank"` and `rel="noopener noreferrer"`.
- Keep games without `rules.rulebook.href` unchanged.
- Use semantic links, visible focus states, and a touch-sized card.
- Run focused tests before implementation-wide verification; do not claim completion without passing test, lint, build, and browser checks.

---

### Task 1: Add failing rulebook-link coverage

**Files:**
- Modify: `platform/web/src/pages/GameMenu.test.js`
- Modify: `platform/web/src/components/game/RulesPanel.test.js`

**Interfaces:**
- Consumes: the existing `GameMenu` test harness, `RulesPanel` renderer, and For Sale rulebook label.
- Produces: failing assertions for the Game Menu asset link and the shared in-game call-to-action copy.

- [ ] **Step 1: Make the Game Menu fixture represent For Sale**

In `GameMenu.test.js`, change the mocked route to `gameId: 'for-sale'` and the mocked enabled game to include one rule section plus:

```js
rulebook: {
    label: 'IELLO 2020 English Rulebook (PDF)',
    file: 'For-Sale_Rulebook_EN_IELLO_2020.pdf',
},
```

Keep the existing room form and timeout test behavior intact.

- [ ] **Step 2: Add the failing Game Menu link test**

Add this test after the existing timeout test:

```js
test('renders the For Sale rulebook card in both responsive rules sections', () => {
    const tree = renderMenu();
    const links = findAll(tree, node => (
        node.type === 'a'
        && String(node.props?.href ?? '').includes('For-Sale_Rulebook_EN_IELLO_2020.pdf')
    ));

    expect(links).toHaveLength(2);
    expect(links.every(link => link.props.target === '_blank')).toBe(true);
    expect(links.every(link => link.props.rel === 'noopener noreferrer')).toBe(true);
    expect(findAll(tree, node => (
        node.type === 'span'
        && node.props?.children?.join?.('') === 'Click here to read the IELLO 2020 English Rulebook (PDF)'
    )))
        .toHaveLength(2);
});
```

- [ ] **Step 3: Change the in-game expectation to the agreed copy**

In `RulesPanel.test.js`, keep the test URL and label metadata as `IELLO 2020 English Rulebook (PDF)` and change the rendered-text assertion to:

```js
expect(html).toContain('Click here to read the IELLO 2020 English Rulebook (PDF)');
```

- [ ] **Step 4: Run the focused tests and verify RED**

Run:

```text
npx vitest run platform/web/src/pages/GameMenu.test.js platform/web/src/components/game/RulesPanel.test.js
```

Expected: the new Game Menu test fails because no For Sale PDF URL is attached to `gameDef.rules`, and the RulesPanel test fails because it still renders only the metadata label.

- [ ] **Step 5: Commit the failing coverage**

```text
git add platform/web/src/pages/GameMenu.test.js platform/web/src/components/game/RulesPanel.test.js
git commit -m "test: cover For Sale rulebook links"
```

### Task 2: Implement the two rulebook cards

**Files:**
- Modify: `platform/web/src/pages/GameMenu.jsx`
- Modify: `platform/web/src/components/game/RulesPanel.jsx`

**Interfaces:**
- Consumes: `gameDef.id`, `gameDef.rules.rulebook`, the existing PDF asset, and the failing assertions from Task 1.
- Produces: a For Sale-only `rules.rulebook.href` in GameMenu and the same call-to-action text in both rule surfaces.

- [ ] **Step 1: Import the existing PDF as a Vite URL**

Add this import to `GameMenu.jsx`:

```js
import forSaleRulebookUrl from '@games/for-sale/For-Sale_Rulebook_EN_IELLO_2020.pdf?url';
```

- [ ] **Step 2: Attach the URL without mutating registry data**

Replace the current `const rules = gameDef.rules;` with:

```js
const rules = gameDef.id === 'for-sale' && gameDef.rules?.rulebook
    ? {
        ...gameDef.rules,
        rulebook: { ...gameDef.rules.rulebook, href: forSaleRulebookUrl },
    }
    : gameDef.rules;
```

- [ ] **Step 3: Render the new Game Menu anchor card**

Inside `RulesSection`, after the optional brief and before `rules.sections.map(...)`, render the card only when `rules.rulebook?.href` exists:

```jsx
{rules.rulebook?.href && (
    <a
        href={rules.rulebook.href}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-[52px] items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50/70 p-4 text-sm font-semibold text-blue-700 transition-colors hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-950/70"
    >
        <span>Click here to read the {rules.rulebook.label}</span>
        <ArrowRight size={16} aria-hidden="true" />
    </a>
)}
```

The existing `RulesSection` is reused by desktop and mobile, so do not add a second responsive copy of this card.

- [ ] **Step 4: Use the same copy in the in-game RulesPanel**

Change the existing link content in `RulesPanel.jsx` from:

```jsx
{rules.rulebook.label}
```

to:

```jsx
Click here to read the {rules.rulebook.label}
```

Give the existing in-game link a `min-h-[44px]` class while preserving its current colors and focus treatment.

- [ ] **Step 5: Run focused tests and verify GREEN**

Run:

```text
npx vitest run platform/web/src/pages/GameMenu.test.js platform/web/src/components/game/RulesPanel.test.js
```

Expected: both files pass with no warnings.

- [ ] **Step 6: Commit the implementation**

```text
git add platform/web/src/pages/GameMenu.jsx platform/web/src/components/game/RulesPanel.jsx
git commit -m "feat: add For Sale rulebook card"
```

### Task 3: Verify the finished UI

**Files:**
- Verify: `platform/web/src/pages/GameMenu.jsx`
- Verify: `platform/web/src/components/game/RulesPanel.jsx`
- Verify: `games/for-sale/For-Sale_Rulebook_EN_IELLO_2020.pdf`

**Interfaces:**
- Consumes: the implementation from Task 2 and the repository's existing dev scenario routes.
- Produces: evidence that tests, lint, build, asset bundling, desktop/mobile menu rendering, and in-game rendering all work.

- [ ] **Step 1: Run the full automated checks**

Run:

```text
npm test
npm run lint --workspace platform/web
npm run build
```

Expected: all tests pass, frontend lint exits with zero warnings/errors, and the production build succeeds with the rulebook PDF present under `platform/web/dist/assets/`.

- [ ] **Step 2: Verify the Game Menu in a browser**

Start the existing development server with `npm run dev`, open `http://localhost:5173/for-sale`, and confirm the rules area contains the card text `Click here to read the IELLO 2020 English Rulebook (PDF)`. Activate the link and confirm the bundled PDF opens in a new tab.

- [ ] **Step 3: Verify the in-game rules panel**

Open the existing deterministic view scenario at `http://localhost:5173/dev/for-sale/buying-turn?mode=view`, open the rules panel if it is collapsed, and confirm the same card text and new-tab PDF behavior.

- [ ] **Step 4: Check the final diff and status**

Run:

```text
git diff --check HEAD~2..HEAD
git status --short
```

Expected: no whitespace errors; only the intended feature commits and any pre-existing user changes remain in the worktree.
