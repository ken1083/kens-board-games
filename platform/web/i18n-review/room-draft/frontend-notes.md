# Room frontend copy draft — not approved or applied

Baseline: `4398e3a`, `codex/bilingual-i18n`. Scope is the current actual `platform/web/src/pages/Room.jsx`, including its local helper components. The accompanying JSON contains 52 proposed messages, each with all three locales and exact one-based source anchors. Sources and behavior remain untouched.

Applied the project-local board-game-uiux routing for a small label/state inventory: preserve existing themes, layout and interactions; no redesign. Read Room.jsx, Room.test.js, existing common/room/menu dictionaries, gameCopy.js, DialogContext.jsx, RoomSettingsList.jsx and the broader existing platform-state browser flow. This is draft authoring, not review or production integration.

## Existing approved copy to reuse

These are inventory items without duplicate draft entries:

| Room.jsx line | Existing item | Integration |
| --- | --- | --- |
| 91 | 连接服务器超时，请检查网络后重试 | Reuse `menu:request.timeout`; preserve the timeout callback and render descriptor via rejoinError at 344. |
| 330 | Clipboard failure | Already `common:copyFailed` descriptor. Preserve existing notice identity/expiry. |
| 359, 397–398 | Back to game menu, including title/ARIA | Already `common:navigation.backToGameMenu`. |
| 372 | 正在进入房间... | Reuse approved `menu:request.entering`. |
| 401 | Back label | Already `common:back`. |
| 406–407, 411 | Leave title/ARIA/compact label | Already `room:leave` and `room:leaveShort`. |
| 415–416, 420 | Lobby navigation title/ARIA/label | Already `common:navigation.backToLobby` / `lobbyShort`. |
| 424–425 | Room code title/named ARIA | Already `room:copyCode` / `copyCodeNamed`. Keep actual room.id untouched. |
| 433 | Personal SettingsButton | Existing shared approved Settings copy remains with its own component. |
| 440–441 | Game names | Reuse approved `games:<gameId>.name` for primary title; retain original English name in secondary title. `getLocalizedGame` is existing metadata pattern; it expects a game with rules, so verify actual getEnabledGames output. Do not make the primary title a new hand-translated Room key per game. Only missing-game fallbacks are drafted. |
| 498 | Self badge | Already `common:you`. |
| 539 | Nickname input placeholder | `myName` is user content; do not translate. |
| 559 | Rename cancel | Already `common:cancel`. |
| 625 | Room settings heading | Already `room:settings`. |
| 750 | Shrink dialog cancel literal 取消 | Reuse `common:cancel`; start dialog uses draft `room:confirmation.keepWaiting`. |

## Dynamic source mapping

JSON source text contains the complete meaningful sentence (not sentence fragments) and preserves exact current expressions. For example line 737 is `需要 {maxSeats} 人就座 (当前 {seatedCount} 人)`: replace the complete JSX text/expression group with `t('room:seats.required', { count: maxSeats, seated: seatedCount })`, retaining all surrounding element/condition logic. The same applies to lines 598, 610, 628 and 715. Keep icons separate.

The draft keys starting `room:settings.*` cover literals inside Room.jsx only: permissions, seated summary, player count, mode row labels/hints, number options, restore-default ARIA/button and help ARIA. External variant/gameSpec labels, descriptions, warnings, options and display mode values are owned by settings-feedback.json. The two drafts must not create duplicate keys.

- Line 450 derives one of two title hints; line 460 still clears the title for disabled seats.
- Lines 117/121 store `seatNotice.message`, displayed at 510. Store a descriptor with count and raw affected-name array in isolated preview; translate at render. Keep capacity/ownSeat flags and dismissal logic unchanged.
- Lines 221/281 currently store `names: …map(p => p.name).join('、')` in confirmation. Preserve raw arrays/counts for locale-sensitive list formatting. Current IDs in `players`/`offline` strings remain unchanged and untranslated.
- English plural keys use `count`. For shrink **title**, count is target capacity. For shrink **body**, count is affected-player length, not target capacity. For offline warning/body it is offline-player length. JSON provides en_one/en_other where needed. Chinese templates are the base message; no split nouns.
- Use a locale-aware list formatter on raw name arrays at render time. A nickname containing `、` or `,` cannot safely be recovered by splitting a saved joined string. For example the literal nickname `Lee、Jr` must remain one name.
- Local state values `renameError` (251/563), `rejoinError` (91/95/344) and local toasts should hold semantic descriptors in preview so an active language switch updates text without resetting entered text, selections, confirmation snapshot, toast ID or deadline.
- All `res?.error` and `response?.error` precedence remains. Their server sources are inventoried by the other author. Do not match arbitrary backend text by DOM replacement or pretend the protocol already sends descriptors.
- Local helper functions VariantRow/HelpHint currently have no `t` in scope. Preview must give them their own useCopy access (or existing isolated module translation access), rather than referencing Room's lexical `t`.
- EnumSlider, NumberSlider and Toggle use passed localized label for ARIA. VariantRow select uses `variant.label`, option uses `o.label`, and warning uses `variant.warn(current)`. Their copy is external inventory. SettingRow hint at 1002 is currently visible; all original English hints remain inventoried. The coordinator proposes hiding the duplicate secondary hint in the isolated preview, explicitly presented as an unapproved display proposal. If retained, it must receive localized text even though its class uppercases it.
- The formatModeLabel helper at 762–765 returns fallback `Classic` or title-cased mode enums; external mode-label entries must replace display behavior in preview while submitted mode values remain CLASSIC/TACTICS. No additional frontend key duplicates that mapping.

## Branch inventory and boundaries

| State | Source coverage |
| --- | --- |
| No room, recovery in progress | 338–376, approved entering reuse |
| No room, timeout/refused/fallback, retry/back | 81–99 and 339–364; raw backend refusal separately owned |
| Rejoin failed event and redirect | 148–150 local toast |
| Room disconnected/reconnected | 387–392 persistent status |
| Empty seat, seated user switching, disabled during play | 447–468 titles/label |
| Occupied seat, host/self, offline | 470–503, names untouched |
| Capacity reduced, own lost seat or host result | 109–125, 509–511; no invented success toast when no affected players |
| Spectator own card, name edit/save/cancel/empty validation | 514–580; maxLength 15 and IME behavior unchanged |
| Seated leave-seat action and fallback failure | 234–238, 583–591 |
| Other spectators, self/host/offline badges and count | 595–617 |
| Settings host/nonhost/playing, seated/online summary | 619–695 and 273–283 |
| Playing, seated return vs spectator status | 698–710 |
| Lobby offline-seat warning, start enabled/disabled, host/nonhost waiting | 713–739 |
| Shrink dialog, cancel/confirm, stale room/seats feedback | 278–313, 743–752 |
| Offline-start dialog, keep waiting/start anyway, stale state feedback | 216–222, 285–313, 743–752 |
| Start/take/leave server refusal/fallback | 211–238; fallback frontend-owned, server refusal backend-owned |
| Copy succeeds/fails | 323–331, 424–430; approved copy and success check icon unchanged |
| Shared setting helpers, default/help/title/ARIA | 762–1008; external content separately owned |

No new rename success/failure messages exist in Room: RENAME emits the trimmed string without ack at 262. Server-emitted failures are outside this file and must stay with the platform error consumer inventory. Empty/no-change rename behavior must not be changed by the draft.

Non-translatable data intentionally excluded: game/room/player IDs, Socket.IO and application event names, lobby/playing state values, mode/variant values, names and name initials, room code, numeric slider bounds/current values, CSS classes, icons, comments, and punctuation-only `?` fallback avatar. Nicknames and interpolation parameters render as ordinary React text; do not feed them into VariantDescription or HTML.

The shared Dialog shell's existing close/notification ARIA and global RoomContext capacity/error/replaced-session notices belong to the later public-shell/feedback batch unless the coordinator explicitly includes a backend-origin example. Game engine messages and full rules remain deferred to game batches; none is silently translated here.

## Validation and review limits

Author validation checks JSON syntax, key uniqueness, presence of all three locales, placeholder parity (with count allowed only as English plural selector), and source line anchors. This does not establish visual fit, browser behavior, user approval or independent review. The coordinator owns the actual component compile-time preview, screenshots, integration checks and final source-consistency verification. No production dictionary, component, shared contract, package or git file was edited.
