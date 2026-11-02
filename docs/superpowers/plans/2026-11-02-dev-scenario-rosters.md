# Variable dev scenario rosters

**Goal:** Expand ordinary scenarios in engine order to their supported player ranges,
preserving defaults, coherent engine state, privacy and existing mode capabilities.

**Approved spec:** The user approved ordinary scenarios supporting registered min–max
players, preserving the old default count; focused fixtures may be fixed or narrower
when their purpose depends on particular roles/results, with an explicit reason.
Spectator counts use the existing shared 20-member cap. Continue in engine order.
The first batch established shared support and adapted Treasure Hunt/Marrakech;
continue through the remaining registered games with the same accepted contract.
No gameplay/rules changes or new Live modes.

**Architecture:** `playerCount: { min, max, default?, reason? }` uses max-sized seat
templates; URL normalization uses `default` when players is omitted/invalid. Existing
scenarios without it stay fixed. `seed.replay.actions` may be an array or a factory
`({ ids, seats, seed }) => actions`, evaluated once before replay with the effective
seed after URL/default resolution. Preserve existing prepare,
per-frame privacy, animation, action errors, and Live authoritative seeding.

**Stack/constraints:** React/Vite, existing engines and Socket.IO; Node22.22; apply_patch;
no dependencies. User allowed this checkout/main earlier in this session. Preserve all
unrelated dirty changes and save current originals before edits. After verification,
the user requested atomic local commits. Per repository instructions use bounded
SDD tasks with explicit models.

## Tasks

- [x] Shared contract — devRegistry.js/tests, engineRunner.js/tests,
  DevScenarioControls.jsx/tests. Validate optional integer default in min–max;
  retain fixed-count reason in controls. Prove array replays unchanged and factories
  receive selected IDs/seats, maintain redaction and errors. Leave user-reserved
  devRegistry.defaults.test.mjs untouched. Standard implementer and scoped review.
- [x] Treasure Hunt — only its devScenarios.js + new scenario tests. Support 2–3
  for opening, partial-setup, playing, moving with valid full selected-roster setup;
  preserve default2 and existing action phase. Preserve the exact two-player terminal
  replay as a focused fixed fixture with reason. Real-engine min/max and spectator tests.
- [x] Marrakech — only its devScenarios.js + new scenario tests. Opening,
  ready-to-roll and dice-roll-animation support 2–4/default2. Adapt ordinary payment
  and midgame/final-board fixtures where their roles can remain coherent; narrower
  ranges/fixed reasons must describe real fixture constraints, not implementation effort.
  Keep explicitly numbered Player Intel cases as fixed regression presets. Generate
  ownership and 2p assigned colors/inventories consistently with engine initialization.
  Preserve phase/payment/winner intent, defaults, and current modes.
- [x] Battle Line — explicitly explain intrinsic fixed2 across its fixtures;
  shared observer selection stays available. Small coordinator metadata-only hunk.
- [x] Catan — inspect all33 fixtures, open ordinary cases to2–4 with original
  defaults, preserve targeted role/board regressions with genuine narrower/fixed reasons.
  Reuse initialized state/helpers, preserve hidden state and counts, no orphan IDs.
- [x] No Thanks — ordinary cases3–7, preserve defaults and special exact-result
  fixtures. Keep numbered layout presets as explicit regression cases with reasons;
  ensure a populated variable layout fixture exists using the current mockup helper.
- [x] High Society — opening and generic scenarios3–5, exact bid/pass/green-card/
  tie/empty-wallet replays retain justified fixed participants; no blanket truncation.
- [x] For Sale — ordinary cases3–6, preserve default3 and named4/5/6 regression
  presets where needed; playable replays conserve hands/markets/decks and ranks.
  Synthetic View boards preserve visible default values and disclose their limits.
- [x] Integration — DevWorkbench badge/test shows range + original default,
  owning DEV_SCENARIOS docs + scoped lesson/progress updates;
  full tests, zero-warning frontend lint, browser min/max/default reload, spectator
  bounds and Animate. Check relevant Live scenes only if already supported.
  Final review on strongest available model; report model unavailability if applicable.

**Acceptance examples:** Treasure Hunt defaults to2, `players=3` yields three real IDs
and completes setup before playing. Marrakech defaults to2 with two assigned colors
each, `players=4` yields four one-color participants. Fixed scenes expose why locked.
Decreasing player count resets removed perspective. Every frame is properly projected.

**Learning:** user delegated lesson031's default-count test; it is implemented.
No code remains reserved. No snapshot/recovery restoration of source files.
