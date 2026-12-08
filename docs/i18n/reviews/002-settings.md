# P02 — Shared settings feature

2026-11-03. User approved the shared panel design and explicitly requested:
“no need to change the room setting text … let's do the setting feature”.

Applied scope: gear entry on Lobby/Menu/Room, Settings entry in in-game More,
removal of in-game theme buttons, one shared language/appearance modal, immediate
browser-local preference storage and approved-copy rerendering. Existing Room
settings wording is preserved. No new game-copy translation was approved by this.

| Purpose | zh-CN | zh-TW | en |
| --- | --- | --- | --- |
| Title / entry / tooltip | 设置 | 設定 | Settings |
| Theme row (first) | 主题 | 主題 | Theme |
| Language row (second) | 语言 | 語言 | Language |
| Light | 浅色 | 淺色 | Light |
| Dark | 深色 | 深色 | Dark |
| Close / accessible name | 关闭 | 關閉 | Close |
| Fixed-game notice | 此游戏使用固定外观。此设置仍适用于其他页面。 | 此遊戲使用固定外觀。此設定仍適用於其他頁面。 | This game uses a fixed appearance. This preference still applies to other pages. |

Language labels use their own language: 简体中文 / 繁體中文 / English.
Next: user visual review in the real worktree pages; new wording changes remain
subject to the existing per-batch review agreement.

Verification: Node 22.22.0, 2,821 tests / 174 files pass; web lint has zero
warnings, production build passes with the pre-existing large-chunk advisory.
Browser script passes 36 lobby viewport/language/theme cases and 21 game/viewport
cases across seven games; saved selection/reload, cross-tab language, menu draft,
room identity, dialog containment and More focus return pass with no page errors.
The first browser pass exposed native Tab focus escape; explicit focus wrapping
was regression-tested, independently re-reviewed and browser-verified.
Physical devices and real screen readers were not checked. No commit or deployment.

User layout revision (2026-11-03): use compact rows matching the in-game panel.
Theme comes first, with a keyboard-operable switch containing sun/moon icons;
Language comes second, with a native dropdown. This replaces the initial stacked
radio lists. The existing persistence, entrypoints and dismissal/focus behavior
continue to apply. The browser matrix was rerun against these controls.

User polish revision (2026-11-03): dropdown uses intrinsic native-select sizing
across all options plus padding/arrow, replacing the fixed 180px right column.
Chrome initially measured 146px with the regional suffix; this is a
measurement, not a hardcoded width. Browser checks measure longest-option text
and assert it fits without unnecessary width. Surface polish adds an icon-led
header, inset grouped rows, lighter close affordance, controlled shadow and
coordinated light/dark surfaces. No new UI dependency or setting is introduced.
Reference patterns: [Radix Dialog](https://www.radix-ui.com/themes/docs/components/dialog),
[shadcn Dialog](https://ui.shadcn.com/docs/components/base/dialog), and
[Fluent Dialog](https://fluent2.microsoft.design/components/web/react/core/dialog/usage).

User detail revision (2026-11-03): display 繁體中文 without the regional suffix;
the zh-TW locale and its vocabulary policy remain unchanged. Center the selected
language and option text; retain native select keyboard behavior. All personal
settings entrypoints and the panel header use the same Lucide Settings gear,
at context-appropriate sizes. With the shorter labels, intrinsic dropdown width
now measures 94px in Chrome, without hardcoding that measurement.

User shortcut approval (2026-11-03): `S` opens Settings globally, with reminder
at the bottom outside the settings box. Footer copy is 打开设置 / 開啟設定 /
Open settings, with a shared S keycap. Settings tooltips add the key and entries
expose aria-keyshortcuts. Guards preserve input, composition, menu/modal and
modifier behavior; repeated presses do not open multiple panels. Tested through
the actual existing entrypoints rather than a separate keyboard-only modal.

2026-11-04 checkpoint: user requested committing this approved work. Fresh
verification passes 2,831 tests / 175 files, zero-warning web lint, production
build (existing chunk advisory), and the 36-lobby / 21-game-viewport browser
matrix. The local frontend and backend were restarted and checked. This remains
a partial localization release on the feature branch; other copy batches,
main-branch integration and deployment are still outstanding.

User reminder revision (2026-11-04): replace the split action/keycap footer
with plain text outside the settings box: 按 S 打开设置面板 /
按 S 開啟設定面板 / Press S to open settings. The S binding stays unchanged.

2026-11-04 acceptance checkpoint: user requested committing the final reminder
revision and closing the settings-panel feature. The agreed panel scope is
complete: all entrypoints, theme toggle, three-language dropdown, local
preferences, S shortcut and plain-text footer. The final revision passes all
2,831 tests, zero-warning lint, build and the 36/21 browser matrix. Full-site
translation, branch integration and deployment remain separate work.
