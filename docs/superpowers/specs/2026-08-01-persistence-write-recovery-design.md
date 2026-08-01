# Persistence Write Recovery Design

**Date:** 2026-08-01  
**Status:** Approved

## Goal

Fix issue 14 in `CODEBASE_SECURITY_REVIEW.md`: one failed room-snapshot write
must reject and be logged, without preventing later writes from running after
storage recovers.

## Design

Keep the existing debounced, serialized, atomic `.tmp` plus rename snapshot
flow. In `saveNow()`, return the promise for the current write so its caller
still observes failure, but store a caught version as the internal queue tail.
The caught tail allows the next write to execute.

Do not add retries, backoff, a new logger, or success logs. The existing
scheduled-save and shutdown call sites already log failures. A later state
change or graceful shutdown naturally supplies the next write attempt.

## Example

1. A snapshot fails because its parent path is temporarily a file.
2. The returned promise rejects and the existing caller logs the error.
3. The path is repaired.
4. The next `saveNow()` executes and writes the latest complete snapshot.

## Testing

Use the real filesystem in the existing temporary test directory. Obstruct the
snapshot parent with a file, assert that the first save rejects, replace the
file with a directory, then assert that the second save creates the snapshot.

