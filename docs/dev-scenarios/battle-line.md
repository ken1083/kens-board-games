# Battle Line dev scenarios

[Dev scenarios guide](../dev-scenarios.md) · [Documentation index](../README.md)

## Scenario inventory

| Game | Scenarios |
|---|---|
| Battle Line | `fresh-tactics` · `endgame-winner` · `scout-two-cards-left` · `scout-nine-cards` · `scout-eight-cards` · `dense-battlefield` · `redeploy-long-status` |

## Three-language checks

The per-batch review servers and scripts that used to live in
`platform/web/i18n-review/` were removed on 2026-12-09 after every batch was
approved, together with their review-only URL parameters. Results are recorded in
the [batch inventory](../i18n/inventory.md) and [review records](../i18n/reviews/).
The checks below run on the regular dev server; add `locale=en`, `locale=zh-TW`
or `locale=zh-CN` to switch language.

Battle Line 三语规则可从 `/battle-line?locale=zh-TW` 的规则页签或
`/dev/battle-line/keyboard-classic?mode=view&seat=0&locale=en` 的局内规则面板打开。
两个入口共用十三章；GMT 没有官方英文 PDF，所以不显示规则书链接。Review records:
[feedback](../i18n/reviews/031-battle-line-feedback-applied.md),
[deck exhaustion](../i18n/reviews/032-battle-line-exhaustion-review.md).

## Keyboard controls

Battle Line keyboard controls (implemented, 2026-10-12): run
`node games/battle-line/frontend/keyboard.browser-check.mjs` from the root,
using `BATTLE_LINE_DEV_URL` to override the default `http://127.0.0.1:5191`.
Existing dev URLs accept `?mode=view&seat=0`, `seat=1` or `seat=spectator`.
New conserved-card static fixtures: `keyboard-tactics`, `keyboard-classic`,
`keyboard-claiming`, `keyboard-discard`, `keyboard-redeploy`,
`keyboard-deserter`, `keyboard-traitor`, `keyboard-scout-drawing`. They are
individual phase fixtures, not full-match replays; scenario tests check card
uniqueness/counts and engine acceptance. Existing Scout return/short-deck and
endgame fixtures are also used.

The runner covers 51 cases at 300×650, 568×320 and 1440×900: keyboard-only
Classic/Tactics turns, morale/Fog/Mud deployment, deck choice, discard,
claim/end-turn, Scout draw/return, Redeploy move/discard, Deserter and Traitor,
including keyboard hand activation of each Guile card before resolution.
It captures real frontend action payloads and applies them to the real engine,
then injects only `getStateForPlayer` projections. Navigation/selection do not
submit; Escape clears previews without reversing committed guile steps.
It also checks native modifier/repeat/IME guards, chat and panel priority,
waiting/spectator/finished controls, panel guide reachability and focus styling;
an injected phase change preserves chat focus. Full suite: 1,954 / 128 files;
web/changed-game lint had zero warnings and the production build passed with
the existing >500 kB chunk advisory. After final guide/display-prop cleanup,
the 41 focused frontend tests and production build passed again.
Phone/desktop screenshots were inspected. Frozen previews with engine injection
do not verify real Socket.IO delivery; physical devices and Safari remain separate.

Battle Line confirmation follow-up (2026-10-14): `keyboard.browser-check.mjs`
keeps focus on hand/flag/deck/discard/tactic-target choices when pressing Enter,
captures exactly one expected action and validates it with the real engine.
Space selects; Enter confirms the available main action without moving focus.
Disabled confirmation does not select or cancel the focused choice. The runner
also retains input/IME/modifier/overlay/inactive checks and verifies native
Enter on the overview navigation button. Mud Live checks confirm directly from
the selected flag.

## Layout and hand tray

Battle Line follow-up (implemented, 2026-10-10): `dense-battlefield` (TACTICS)
and `endgame-winner` (CLASSIC) at 320×568 / 568×320 / 1440×900 verify the
light parchment palette and expanded current-mode descriptions without resizing
the shell. The user's Board slot exercise is integrated: both players and
spectators have Members / Settings / Keyboard, with only the existing controls
documented. Eighteen mode / viewport / role cases passed, as did the formal
seven-game More matrix. Updated copy names the selected action and gives placement
and claiming/end-turn examples. Full tests: 1,800 / 120 files; zero-warning web
and guide-component lint and production build passed. Formal phone screenshots
were inspected. Additional whole-Board lint found 2 errors / 12 warnings already
present at HEAD (Hook dependencies/manual memoization and an unused handler).
Physical devices and Safari were not checked.

Empty hand-tray follow-up: `node games/battle-line/frontend/hand-tray.browser-check.mjs`
compares the existing `endgame-draw` fixture with an injected one-card view at
20 sizes spanning phone, wide phone, tablet and large portrait, short landscape,
bottom dock and desktop. Phone portrait zero/one/seven/nine-card trays fill the same
allocated column, including 450–750×750 and the square viewport. Empty trays
retain one card row in Grid and phone Flex layouts; the existing Scout-nine
replay checks that local arrow-key scrolling reveals the ninth card. No phantom
card or keyboard stop is added.

Battle Line dock follow-up (2026-11-28): run
`node games/battle-line/frontend/deck-centering.browser-check.mjs` with
`BATTLE_LINE_DEV_URL` set to the preview origin. The Classic single deck should
stay within 1px of the center of its section across the portrait, side-dock and
desktop checks. In short viewports, the playfield and side-dock hand scroll
independently. The main action and its guidance size their own row and stay
visible together. For the short-phone example, open
`/dev/battle-line/scout-nine-cards?mode=view&seat=0&locale=en` at 300×650 and 533×300.

## Claims and tactics

Mud claim fixtures (2026-10-14):

- `/dev/battle-line/mud-claim-blocked?mode=live&seat=0`: select flag 1 and confirm.
  Green 2/5/7/9 is flush 23; Black 1 can be completed with unseen Black 6/8/10
  into flush 25. The claim fails, the flag remains unclaimed, chances go 3→2.
- `/dev/battle-line/mud-claim-valid?mode=live&seat=0`: the same proof pool with
  Green 2/5/9/10, flush 26. The claim succeeds and chances remain 3.

Both support View and Live, conserve seventy unique cards and have exactly one
Mud flag. They are static fixtures, not full-match replays. Bots pause; refresh
resets the fixture. Run `node games/battle-line/frontend/mud-claim.browser-check.mjs`
for real-server keyboard checks at 300, 600 and 1440px.

`/dev/battle-line/morale-claim-proof?mode=live&seat=0` checks the resolved morale
name in the proof message. Select flag 1 with Space and confirm with Enter, then
open chat. Alexander is already deployed; the real Black 5 is publicly discarded.
The opposing possible wedge is Black 2/3/4 plus `Black 5（ALEXANDER）`, so the
host's flush-23 claim fails. Parentheses contain only the printed morale name.
Refresh resets the conserved seventy-card static fixture; the bot pauses.
The same browser checker covers this third Live fixture at all three widths,
checks its actual chat message, and explicitly removes its own test rooms.

Battle Line tactics lab (2026-10-13):
`/dev/battle-line/tactics-lab?mode=live&seat=0` is one Live midgame fixture
with Alexander, Fog, Mud, Scout, Redeploy, Deserter and Traitor in the host's
seven-card hand. Both sides own one flag; public troops provide tactic targets
and two lanes remain empty. The opponent pauses. Refresh creates a new room
and restores this fixture, so each card can be tested independently. It is a
conserved-card static seed, not a match replay. `npm run dev` enables the needed
development bot sessions; manual server startup requires
`--enable-development-sessions`. Run
`node games/battle-line/frontend/tactics-lab.browser-check.mjs` to verify
all seven card effects, normal draw/end-turn and refresh reset through real
Socket.IO. `BATTLE_LINE_DEV_URL` overrides the default port 5191.
2026-10-13 verification: all seven Live card flows and refresh resets passed;
1,966 tests / 129 files, zero-warning web/scenario lint and production build
passed. The existing large-chunk advisory remains. Physical devices and Safari
were not checked.

## Endgame and card exhaustion

Battle Line exhausted-card endings (2026-10-14):

- `/dev/battle-line/empty-hand-claim?mode=live&seat=0`: click End Turn;
  the bot plays one troop and ends its turn, then the empty host receives a
  private system notification and enters claiming. Open the game center to
  inspect the private chat record. The user action starts the bot deterministically
  instead of depending on whether its listener catches the initial seed push.
- `/dev/battle-line/exhaustion-win?mode=live&seat=0`: select the single hand
  card and discard it. Red has a complete Mud formation at flag 9 and Blue has
  three cards, so settlement awards flag 9 to Red, who wins with five flags.
- `/dev/battle-line/exhaustion-draw?mode=live&seat=0`: the same discard with
  neither formation complete at flag 9. The flag stays unclaimed and the game
  ends in a draw.

Four scenarios cover the result dialog. Use `seat=0`, `seat=1`, or
`seat=spectator` to check each perspective and `locale` to switch languages.

- `/dev/battle-line/endgame-winner?mode=view&seat=0`: three adjacent flags
  with victory metadata inferred from the older state. Flag 4 is empty.
- `/dev/battle-line/endgame-fifth-flag?mode=view&seat=0`: the last card
  completes the Mud formation and the normal award of flag 9 wins the game.
  Flags 1–4 cover formation rank, Fog totals, completion order, and a morale
  card in a manual claim; flag 4's toggle shows the projected three 7s.
  Flag 9 shows two four-card formations.
- `/dev/battle-line/endgame-draw?mode=view&seat=spectator`: exhausted draw.
  Flag 9 stays unclaimed with three cards on each side of a Mud flag. Flags
  1–8 reuse the fifth-flag explanations. A test matches the frozen result
  against the Live fixture.
- `/dev/battle-line/endgame-claim-proof?mode=view&seat=0`: replay a successful
  early claim of Mud flag 9. Open flag 9 from Overview and switch the losing
  side between three played cards and the four-card proof. Only Green 4
  has a dashed outline.

Close with Escape and reopen with the result button or Enter from the board.

Run `node games/battle-line/frontend/exhaustion.browser-check.mjs` from the
root. It verifies actual Socket recipient filtering and reconnect histories for
both players and a spectator, the public draw, and private chat / draw dialogs /
keyboard Live actions at 300px and 1440px. It cleans up its own rooms.
All modes share the engine's exhaustion check; Classic boundary states are
covered by unit tests, without claiming those states are normally reachable.

## Spectator checks

Battle Line spectator checks use `dense-battlefield`, `scout-nine-cards`,
`scout-eight-cards` and `endgame-winner` with `mode=view&seat=spectator`.
At 320×568, 568×320 and 1440×900, check the centered themed status in the
action-slot location (bottom: deck backs/counts left, text right; landscape H<=600px
side dock: decks above text, centered), no hand/game
controls and the existing winner banner. Both hands and decks are server-masked,
including Scout returns and the finished view. Compare seat 0 for the original
hand tray and enabled main action.
