# Approved Room P2 integration

Scope: implement approved member-feedback mockup (P2-4/5/6) and nickname IME
guard (P2-7). Preserve Lobby (P2-8/9 declined), GameMenu pending changes, server
rules, events and persistence. No new dependencies. The user subsequently
requested logical local commits; no push was requested.

The changes share Room state and event handlers; keep implementation together.
1. Add focused regression tests and observe failures for offline start warning,
   host badges, shrink confirmation/cancel, affected-member notification and IME.
2. Integrate status/badges, native confirmation dialog and authoritative-snapshot
   notifications in Room.jsx; use existing Room.css for scoped dialog styling.
   Recheck latest state when confirming; stale confirmation must not act.
3. Integrate the reserved test assertion only after the user's attempt/delegation.
4. Run full tests, zero-warning lint, build and real waiting-room browser checks;
   inspect narrow/dark/short screens and real multi-session updates. Update docs.
5. Independent focused review of production delta and fixes, if any.

No frozen waiting-room scenario exists. The approved dev preview plus temporary
real development rooms provide visual/interaction checks; clean only own rooms.

Completed: all five steps, including delegated exercise. Focused tests17/17,
suite2,810/168 files, zero-warning lint and build passed. Real seven-session Room
checks passed and temporary room/contexts removed. Review's two findings were
reproduced with red tests, fixed and re-reviewed clean. Implementation was
initially left uncommitted; the follow-up groups member feedback, IME guard,
development previews and documentation into separate local commits.
