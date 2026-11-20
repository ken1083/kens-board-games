# Treasure Hunt feedback localization

Continue the reviewed board work in the bilingual worktree. This batch covers
engine rejections and existing system records. The complete rules follow later.

- Save current sources and representative before screenshots. Document the
  established For Sale design and reuse the existing history and toast paths.
- Define stable error codes and an allowlisted public record descriptor in
  `games/treasure-hunt/shared/feedback.js`. Confirmed setup records contain
  names only. A public obstacle attempt can include the attempted square, but
  cannot identify the blocked player's secret. Winner letters and deadlock
  distances are terminal data.
- Attach the descriptor beside the legacy `state.message`. Keep the current
  `recordStateMessage` arrival and deduplication behavior for other games.
  Feed the same descriptor through frozen View scenes and real room history.
- Add three dictionaries under `treasure-hunt.json`. Render the active locale
  in the existing toast and chat components without restarting an active toast,
  replaying history, or parsing nickname text as inline glyphs.
- Test representative errors, redaction, fallback, history replay/deduplication
  and locale switches. Supply actual before and three-language screenshots,
  source lines and resizable links, including simulated rare states. Run the
  full suite, lint, and build before user review.
