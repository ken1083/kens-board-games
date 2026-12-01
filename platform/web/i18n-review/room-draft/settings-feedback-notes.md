# Room settings and platform feedback draft

Status: proposed copy only, baseline 4398e3a. No production catalog, source, backend, game rules or event/protocol value has been changed. This file and settings-feedback.json are author output, not independent review or user approval.

## Actual Room data flow and ownership

Room.jsx resolves the enabled game by route gameId, displays player-count settings (642–661), shows a mode selector only when gameModes.length > 1 (663–680), and maps registry variants (683–691) into VariantRow. Registry exposes CATAN_VARIANTS at shared/game-registry.js:84 and NO_THANKS_VARIANTS at :100. All other games have no variants property.

VariantRow renders label and hint (Room.jsx:865–867), uses the same translated label for select/toggle/slider ARIA (809, 853, 859, 893, 926), and displays option.label (816, 907). HelpHint renders VariantDescription (978), which renders body/list/after through RulesText. Static **bold** markers are retained. The hint is currently a separate English secondary line; draft hints are localized, and a preview may hide that repetitive line only if clearly documented as a preview choice. That choice is not approval to remove it in production.

Generic labels, player-count option templates, mode row label, default button, reset ARIA, help ARIA and Room-local fallback messages belong to frontend.json. This file owns external schema strings and generated mode display values, with keys room:settings.<gameId>.*. Source lines name the actual literal or expression; enum keys, numeric values, null, event names and namespace bag IDs are internal and must remain unchanged.

## Seven-game settings matrix

| gameId | Count range (gameSpec source) | Mode selector | Additional Room settings / conditions |
| --- | --- | --- | --- |
| treasure-hunt | 2–3 (gameSpec.json:10–11) | Hidden (CLASSIC only) | None |
| marrakech | 2–4 (gameSpec.json:10–11) | Hidden (CLASSIC only) | None |
| battle-line | 2 only (gameSpec.json:10–11) | CLASSIC / TACTICS | Two localized display labels. gamePlay.modeDescriptions (:19–20) are not consumed by Room and are deferred. |
| catan | 2–4 (gameSpec.json:10–11) | Hidden (CLASSIC only) | All 8 variants always shown: map, redTokensNotAdjacent, friendlyRobber, balancedDice, hiddenBank, discardLimit, goalVp, turnLimitSec |
| no-thanks | 3–7 (gameSpec.json:11–12) | Hidden (CLASSIC only) | hiddenTokens boolean and cardScoreVisibility enum always shown |
| high-society | 3–5 (gameSpec.json:11–12) | Hidden (CLASSIC only) | None; engine fauxPasDiscard is not registered in Room |
| for-sale | 3–6 (gameSpec.json:10–11) | Hidden (CLASSIC only) | None |

All controls are visible to non-hosts; canEditSettings is host && lobby. Existing handlers preserve permission enforcement. No per-variant visibility conditions exist.

Catan map values CLASSIC / FOG_ISLAND / MALAYSIA / POND map to classic / fogIsland / malaysia / pond display keys; hiddenBank values off / half-hidden / fully-hidden map to public / halfHidden / hidden keys. Never translate these values. discardLimit is 5–20, default 7. goalVp is nullable 5–20: null resolves to 15 for 2 players or 10 for 3–4; reset remains null. Warning lowWarning appears for explicit values <10, highWarning for >15; null and 10–15 have no warning. turnLimitSec is an enum slider, values 30/60/120/300/600/900/null, default null (unlimited). All seven option labels and detailed phase timing explanation are drafted.

No Thanks cardScoreVisibility values are the constants PUBLIC/SELF/HIDDEN, not their display labels. hiddenTokens defaults true, cardScoreVisibility defaults HIDDEN. Counts and engine privacy behavior remain untouched.

RoomSettingsList is not imported in Room.jsx; its actual game UI consumers are outside this batch. It has no own static copy. Its label/description/value references are included as data-flow evidence, not justification to migrate every in-game settings summary.

## Backend acknowledgement preview mapping

All room:feedback.* entries are proposals, with source kind proposed-backend-feedback. The deployed backend sends raw string error fields. It does not emit these keys or {key, params}. Root may provide a browser-local acknowledgement fixture with a descriptor so Dialog re-renders when the locale changes; label that fixture as proposed localized feedback. Do not claim a protocol migration.

- roomHandlers JOIN_OR_CREATE_ROOM: rateLimited, invalidRequest, gameUnavailable, invalidGameType, invalidRoomCode, roomCapacity, roomCodeFormat; RoomManager.joinRoom: memberCapacity and joinGameInProgress. These originate in the menu boundary and are inventoried for platform consistency.
- roomHandlers REJOIN_ROOM: invalidRejoin, gameUnavailable, roomOrMemberMissing. Last error also emits REJOIN_FAILED; Room's own handler may navigate/show its local message before the acknowledgement error can remain visible. A preview must distinguish the ack fixture from that real event branch.
- RoomManager TAKE_SEAT: roomMissing, seatGameStarted, invalidSeat, memberMissing, seatOccupied. LEAVE_SEAT: roomMissing, leaveSeatGameStarted, memberMissing, alreadyUnseated.
- context safeOn: serverRequestFailed when an exception occurs and the final argument is a callback; onWithSession: notConnectedToRoom for missing or stale session with callback. RENAME/CHANGE_SETTINGS/LEAVE_ROOM are silent and have no new error/result text to invent.
- gameHandlers START_GAME: roomMissing, hostOnlyStart, gameAlreadyPlaying, seatsRequired, serverRequestFailed (preflight projection failure). seatsRequired has numeric required/count params and a full sentence, so no English singular/plural fragment assembly is needed.
- Platform restart and player reentry system lines are recorded with clear future common-shell boundary (restarted / playerReentered). Room has no chat UI. Room lifecycle log records like room.created/room.joined/room.left/room.host_transferred are structured logs, not chat strings; do not invent notifications for them.

Raw literal variants with leading ❌ are normalized in this proposed draft; source text preserves the original. The playful join rejection is rewritten as a direct explanation. Both are review choices, not silently approved wording changes.

Examples for preview: TAKE_SEAT with {seatIndex:-1} returns invalidSeat; {seatIndex:0} is valid when seat 0 is empty. A racing request for an occupied seat returns seatOccupied. START_GAME with 2 seated players and maxPlayers=3 maps seatsRequired {required:3,count:2}. Existing raw backend errors are returned as strings today.

Dynamic playerName, names, room code and user chat remain ordinary escaped text. Never feed parameters such as <img src=x onerror=...> or {{wood}} into RulesText/InlineGlyph, HTML or token parsers. Static schema description markup alone uses RulesText. Preview locale switching should preserve dialog identity/lifetime and its numeric/string parameters.

## Deferred boundaries and checks

The JSON deferred array records eight explicit boundaries, including unused Battle Line descriptions, unregistered High Society settings, full rules, game actions/engine records, common chat errors, generated nicknames and shared-shell state synchronization. Full game rulebooks are not translated simply because Room has a help popover.

Validation must parse JSON, require unique semantic keys and three non-empty locales, and verify every sources[].text against the one-based source line. No mirrored-copy unit tests are added. Author validation is not browser verification, user review, production integration or independent review.
